import os
import pdfplumber
import fitz  # pymupdf
import pytesseract
from PIL import Image

# Auto-detectar Tesseract en Windows
_TESSERACT_PATHS = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]
for _p in _TESSERACT_PATHS:
    if os.path.exists(_p):
        pytesseract.pytesseract.tesseract_cmd = _p
        break

OCR_SCALE = 3.0  # escala de renderizado para OCR (mayor = mejor calidad)


def _ocr_region(pdf_path: str, page_num: int, x0: float, y0: float, x1: float, y1: float) -> str:
    doc = fitz.open(pdf_path)
    page = doc[page_num]
    mat = fitz.Matrix(OCR_SCALE, OCR_SCALE)
    clip = fitz.Rect(x0, y0, x1, y1)
    pix = page.get_pixmap(matrix=mat, clip=clip)
    img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
    doc.close()

    # Intentar con español primero, fallback a inglés
    try:
        return pytesseract.image_to_string(img, lang="spa+eng", config="--psm 6").strip()
    except pytesseract.pytesseract.TesseractError:
        return pytesseract.image_to_string(img, config="--psm 6").strip()


def extract_fields(pdf_path: str, fields: list) -> dict:
    result = {}

    with pdfplumber.open(pdf_path) as pdf:
        for field in fields:
            field_name = field["field_name"]
            page_num = field["page"]
            scale = field["pdf_scale"]

            if page_num >= len(pdf.pages):
                result[field_name] = ""
                continue

            page = pdf.pages[page_num]

            x0 = max(0, min(field["x0"] / scale, page.width))
            y0 = max(0, min(field["y0"] / scale, page.height))
            x1 = max(0, min(field["x1"] / scale, page.width))
            y1 = max(0, min(field["y1"] / scale, page.height))

            text = ""
            try:
                cropped = page.crop((x0, y0, x1, y1))
                text = (cropped.extract_text() or "").strip()
            except Exception:
                pass

            # Fallback a OCR si no se encontró texto nativo
            if not text:
                try:
                    text = _ocr_region(pdf_path, page_num, x0, y0, x1, y1)
                except Exception:
                    pass

            result[field_name] = text

    return result
