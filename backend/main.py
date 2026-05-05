from fastapi import FastAPI, UploadFile, File, BackgroundTasks, Depends, HTTPException, Form, Header
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List
import shutil
import os
import uuid
import pandas as pd

from database import engine, get_db, Base
from models.template import Template, TemplateField
from processor.coordinate_extractor import extract_fields

Base.metadata.create_all(bind=engine)

app = FastAPI(title="PDF Template Extractor")

_raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://192.168.0.9:3000")
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",")]
_wildcard = ALLOWED_ORIGINS == ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=not _wildcard,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok"}

UPLOAD_FOLDER = "uploads"
OUTPUT_FOLDER = "outputs"

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(OUTPUT_FOLDER, exist_ok=True)

# ── Schemas ────────────────────────────────────────────────────────────────────

class FieldSchema(BaseModel):
    field_name: str
    page: int
    x0: float
    y0: float
    x1: float
    y1: float
    pdf_scale: float


class TemplateCreate(BaseModel):
    name: str
    fields: List[FieldSchema]


# ── Templates CRUD ─────────────────────────────────────────────────────────────

@app.post("/templates", status_code=201)
def create_template(
    data: TemplateCreate,
    db: Session = Depends(get_db),
    x_user_id: str | None = Header(default=None),
):
    conflict = db.query(Template).filter(
        Template.name == data.name,
        Template.user_id == x_user_id,
    ).first()
    if conflict:
        raise HTTPException(status_code=400, detail="Ya existe una plantilla con ese nombre")

    template = Template(name=data.name, user_id=x_user_id)
    db.add(template)
    db.flush()

    for f in data.fields:
        db.add(TemplateField(template_id=template.id, **f.model_dump()))

    db.commit()
    db.refresh(template)
    return {"id": template.id, "name": template.name}


@app.get("/templates")
def list_templates(
    db: Session = Depends(get_db),
    x_user_id: str | None = Header(default=None),
):
    templates = (
        db.query(Template)
        .filter(Template.user_id == x_user_id)
        .order_by(Template.created_at.desc())
        .all()
    )
    return [{"id": t.id, "name": t.name, "fields_count": len(t.fields)} for t in templates]


@app.get("/templates/{template_id}")
def get_template(
    template_id: int,
    db: Session = Depends(get_db),
    x_user_id: str | None = Header(default=None),
):
    template = db.query(Template).filter(
        Template.id == template_id,
        Template.user_id == x_user_id,
    ).first()
    if not template:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")

    return {
        "id": template.id,
        "name": template.name,
        "fields": [
            {
                "field_name": f.field_name,
                "page": f.page,
                "x0": f.x0, "y0": f.y0,
                "x1": f.x1, "y1": f.y1,
                "pdf_scale": f.pdf_scale,
            }
            for f in template.fields
        ],
    }


@app.delete("/templates/{template_id}")
def delete_template(template_id: int, db: Session = Depends(get_db)):
    template = db.query(Template).filter(Template.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")
    db.delete(template)
    db.commit()
    return {"ok": True}


# ── Upload para previsualización ───────────────────────────────────────────────

@app.post("/upload-preview")
async def upload_preview(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Solo se aceptan archivos PDF")

    file_id = str(uuid.uuid4())
    path = os.path.join(UPLOAD_FOLDER, f"preview_{file_id}.pdf")

    with open(path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return {"file_id": file_id}


@app.get("/preview-pdf/{file_id}")
def serve_preview_pdf(file_id: str):
    path = os.path.join(UPLOAD_FOLDER, f"preview_{file_id}.pdf")
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Archivo no encontrado")
    return FileResponse(path, media_type="application/pdf")


# ── Test de plantilla sobre un PDF ─────────────────────────────────────────────

@app.post("/templates/{template_id}/test")
async def test_template(
    template_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    template = db.query(Template).filter(Template.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")

    file_id = str(uuid.uuid4())
    path = os.path.join(UPLOAD_FOLDER, f"test_{file_id}.pdf")

    with open(path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    fields = [
        {
            "field_name": f.field_name,
            "page": f.page,
            "x0": f.x0, "y0": f.y0,
            "x1": f.x1, "y1": f.y1,
            "pdf_scale": f.pdf_scale,
        }
        for f in template.fields
    ]

    result = extract_fields(path, fields)
    os.remove(path)
    return result


# ── Procesamiento en lote ──────────────────────────────────────────────────────

batch_jobs: dict = {}


def _run_batch(job_id: str, pdf_paths: list, fields: list, output_path: str):
    try:
        rows = []
        for pdf_path in pdf_paths:
            extracted = extract_fields(pdf_path, fields)
            # Recuperar nombre original del archivo (guardado como batch_{uuid}_{filename})
            extracted["archivo"] = "_".join(os.path.basename(pdf_path).split("_")[2:])
            rows.append(extracted)
            os.remove(pdf_path)

        df = pd.DataFrame(rows)
        cols = ["archivo"] + [c for c in df.columns if c != "archivo"]
        df[cols].to_excel(output_path, index=False)

        batch_jobs[job_id]["status"] = "done"
        batch_jobs[job_id]["output"] = output_path
    except Exception as e:
        batch_jobs[job_id]["status"] = "error"
        batch_jobs[job_id]["error"] = str(e)


@app.post("/batch")
async def batch_process(
    background_tasks: BackgroundTasks,
    template_id: int = Form(...),
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
):
    template = db.query(Template).filter(Template.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")

    fields = [
        {
            "field_name": f.field_name,
            "page": f.page,
            "x0": f.x0, "y0": f.y0,
            "x1": f.x1, "y1": f.y1,
            "pdf_scale": f.pdf_scale,
        }
        for f in template.fields
    ]

    pdf_paths = []
    job_id = str(uuid.uuid4())

    for f in files:
        if not f.filename.lower().endswith(".pdf"):
            continue
        fid = str(uuid.uuid4())
        path = os.path.join(UPLOAD_FOLDER, f"batch_{fid}_{f.filename}")
        with open(path, "wb") as buf:
            shutil.copyfileobj(f.file, buf)
        pdf_paths.append(path)

    if not pdf_paths:
        raise HTTPException(status_code=400, detail="No se recibieron archivos PDF válidos")

    output_path = os.path.join(OUTPUT_FOLDER, f"resultado_{job_id}.xlsx")
    batch_jobs[job_id] = {"status": "processing"}

    background_tasks.add_task(_run_batch, job_id, pdf_paths, fields, output_path)

    return {"job_id": job_id}


@app.get("/batch/{job_id}/status")
def batch_status(job_id: str):
    job = batch_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job no encontrado")
    return job


@app.get("/batch/{job_id}/download")
def batch_download(job_id: str):
    job = batch_jobs.get(job_id)
    if not job or job["status"] != "done":
        raise HTTPException(status_code=400, detail="Archivo no disponible")
    return FileResponse(
        job["output"],
        filename=f"resultado_{job_id}.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
