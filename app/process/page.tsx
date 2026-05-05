"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { ApiTemplate } from "@/lib/types";
import { fieldToZone } from "@/lib/types";
import { listTemplates, startBatch, getBatchStatus, batchDownloadUrl } from "@/lib/api";
import AuthButton from "@/components/AuthButton";
import { useAuth } from "@/context/AuthContext";

interface FileStatus {
  file: File;
  status: "pending" | "processing" | "done" | "error";
}

type JobStatus = "idle" | "submitting" | "processing" | "done" | "error";

export default function ProcessPage() {
  const [templates, setTemplates] = useState<ApiTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<ApiTemplate | null>(null);
  const [files, setFiles] = useState<FileStatus[]>([]);
  const [jobStatus, setJobStatus] = useState<JobStatus>("idle");
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    listTemplates()
      .then((list) => {
        setTemplates(list);
        if (list.length > 0) setSelectedTemplate(list[list.length - 1]);
      })
      .catch(() => {})
      .finally(() => setLoadingTemplates(false));
  }, []);

  const handleFiles = (fileList: FileList) => {
    const pdfs = Array.from(fileList).filter((f) => f.type === "application/pdf");
    setFiles((prev) => [...prev, ...pdfs.map((f) => ({ file: f, status: "pending" as const }))]);
    setJobStatus("idle");
    setJobId(null);
    setJobError(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  const removeFile = (idx: number) => {
    setFiles((f) => f.filter((_, i) => i !== idx));
  };

  const startPolling = useCallback((id: string) => {
    pollRef.current = setInterval(async () => {
      try {
        const s = await getBatchStatus(id);
        if (s.status === "done") {
          clearInterval(pollRef.current!);
          setFiles((prev) => prev.map((f) => ({ ...f, status: "done" })));
          setJobStatus("done");
        } else if (s.status === "error") {
          clearInterval(pollRef.current!);
          setJobError(s.error ?? "Error desconocido");
          setJobStatus("error");
        }
      } catch {
        clearInterval(pollRef.current!);
        setJobStatus("error");
      }
    }, 2000);
  }, []);

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const process = async () => {
    if (!selectedTemplate || files.length === 0) return;
    setJobStatus("submitting");
    setJobError(null);
    setFiles((prev) => prev.map((f) => ({ ...f, status: "pending" })));
    try {
      const id = await startBatch(selectedTemplate.id, files.map((f) => f.file));
      setJobId(id);
      setJobStatus("processing");
      setFiles((prev) => prev.map((f) => ({ ...f, status: "processing" })));
      startPolling(id);
    } catch (err) {
      setJobError(String(err));
      setJobStatus("error");
    }
  };

  const download = () => {
    if (!jobId) return;
    window.open(batchDownloadUrl(jobId), "_blank");
  };

  const clearAll = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    setFiles([]);
    setJobStatus("idle");
    setJobId(null);
    setJobError(null);
  };

  const doneCount = files.filter((f) => f.status === "done").length;
  const progress = files.length > 0 ? (doneCount / files.length) * 100 : 0;

  const selectedZones = selectedTemplate?.fields?.map((f, i) => fieldToZone(f, i)) ?? [];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center gap-4">
        <a href="/" className="text-gray-400 hover:text-gray-600 text-sm">← Inicio</a>
        <h1 className="text-lg font-bold text-gray-800">Procesamiento por lotes</h1>
        <div className="ml-auto"><AuthButton /></div>
      </header>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        {/* Template selector */}
        <section className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">1. Selecciona una plantilla</h2>
          {loadingTemplates ? (
            <p className="text-sm text-gray-400">Cargando plantillas...</p>
          ) : templates.length === 0 ? (
            <div className="text-sm text-gray-500">
              No hay plantillas guardadas.{" "}
              <a href="/editor" className="text-blue-600 underline">Crear una plantilla</a>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {templates.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTemplate(t)}
                  className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                    selectedTemplate?.id === t.id
                      ? "bg-blue-600 border-blue-600 text-white"
                      : "border-gray-300 text-gray-600 hover:border-blue-400"
                  }`}
                >
                  {t.name}
                  <span className="ml-2 opacity-60 text-xs">{t.fields_count} campos</span>
                </button>
              ))}
            </div>
          )}
          {selectedTemplate && selectedZones.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {selectedZones.map((z) => (
                <span key={z.id} className="bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded-full">{z.label}</span>
              ))}
            </div>
          )}
        </section>

        {/* File upload */}
        <section className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">2. Sube los PDFs a procesar</h2>
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 transition-colors"
          >
            <div className="text-3xl mb-2">📂</div>
            <p className="text-gray-600 text-sm font-medium">Arrastra PDFs aquí o haz clic</p>
            <p className="text-xs text-gray-400 mt-1">Puedes seleccionar múltiples archivos</p>
            <input ref={fileInputRef} type="file" accept=".pdf" multiple className="hidden"
              onChange={(e) => { if (e.target.files) handleFiles(e.target.files); }} />
          </div>

          {files.length > 0 && (
            <div className="mt-4 space-y-2 max-h-48 overflow-y-auto pr-1">
              {files.map((f, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <span className="text-lg">
                    {f.status === "pending" && "📄"}
                    {f.status === "processing" && "⏳"}
                    {f.status === "done" && "✅"}
                    {f.status === "error" && "❌"}
                  </span>
                  <span className="flex-1 text-gray-700 truncate">{f.file.name}</span>
                  <span className="text-xs text-gray-400">{(f.file.size / 1024).toFixed(0)} KB</span>
                  {f.status === "pending" && jobStatus === "idle" && (
                    <button onClick={() => removeFile(i)} className="text-gray-400 hover:text-red-500 text-xs">✕</button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Error */}
        {jobError && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
            <p className="font-semibold">Error: {jobError}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={process}
            disabled={!selectedTemplate || files.length === 0 || jobStatus === "processing" || jobStatus === "submitting"}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl py-3 font-semibold text-sm"
          >
            {jobStatus === "submitting" ? "Enviando..." :
             jobStatus === "processing" ? `Procesando... ${doneCount}/${files.length}` :
             "Procesar documentos"}
          </button>
          {jobStatus === "done" && (
            <button onClick={download} className="flex-1 bg-green-600 hover:bg-green-700 text-white rounded-xl py-3 font-semibold text-sm">
              ↓ Descargar Excel
            </button>
          )}
          {files.length > 0 && jobStatus === "idle" && (
            <button onClick={clearAll} className="px-4 border border-gray-300 hover:bg-gray-50 rounded-xl text-sm text-gray-600">
              Limpiar
            </button>
          )}
        </div>

        {/* Progress bar */}
        {jobStatus === "processing" && (
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div className="bg-blue-600 h-2 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
        )}

        {jobStatus === "done" && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-700 text-center">
            ✓ Procesamiento completado — {files.length} documento{files.length !== 1 ? "s" : ""}. Haz clic en "Descargar Excel" para obtener los resultados.
          </div>
        )}
      </div>
    </div>
  );
}
