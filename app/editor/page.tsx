"use client";

import { useState, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import type { Zone } from "@/lib/types";
import { zoneToField, generateId } from "@/lib/types";
import { createTemplate, uploadPreview } from "@/lib/api";
import AuthButton from "@/components/AuthButton";
import { useAuth } from "@/context/AuthContext";

const PdfZoneEditor = dynamic(() => import("@/components/PdfZoneEditor"), { ssr: false });

export default function EditorPage() {
  const { user } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [templateName, setTemplateName] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (f: File) => {
    setLoadError(null);
    setSavedId(null);
    setZones([]);
    setCurrentPage(1);
    setFile(f);
    try {
      const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
      GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const ab = await f.arrayBuffer();
      const pdf = await getDocument({ data: ab }).promise;
      setTotalPages(pdf.numPages);
    } catch (err) {
      setLoadError(String(err));
      setFile(null);
    }
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f?.type === "application/pdf") handleFile(f);
  };

  const addZone = (zone: Zone) => { setZones((z) => [...z, zone]); setSavedId(null); };
  const deleteZone = (id: string) => { setZones((z) => z.filter((z) => z.id !== id)); setSavedId(null); };

  const saveTemplate = async () => {
    if (!templateName.trim() || zones.length === 0) return;
    setSaving(true);
    setSaveError(null);
    try {
      const fields = zones.map(zoneToField);
      const result = await createTemplate(templateName.trim(), fields);
      setSavedId(result.id);
    } catch (err) {
      setSaveError(String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center gap-4">
        <a href="/" className="text-gray-400 hover:text-gray-600 text-sm">← Inicio</a>
        <h1 className="text-lg font-bold text-gray-800">Editor de plantilla</h1>
        <div className="ml-auto flex items-center gap-3">
          <AuthButton />
          <input
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-48"
            placeholder="Nombre de la plantilla"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
          />
          <button
            onClick={saveTemplate}
            disabled={!templateName.trim() || zones.length === 0 || saving}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white px-4 py-1.5 rounded-lg text-sm font-medium"
          >
            {saving ? "Guardando..." : savedId ? "✓ Guardada" : "Guardar plantilla"}
          </button>
          {savedId && (
            <a href="/process" className="bg-green-600 hover:bg-green-700 text-white px-4 py-1.5 rounded-lg text-sm font-medium">
              Procesar lote →
            </a>
          )}
        </div>
      </header>

      {!user && (
        <div className="bg-yellow-50 border-b border-yellow-200 px-6 py-2 text-sm text-yellow-700">
          Iniciá sesión para guardar tus plantillas en la nube.
        </div>
      )}
      {saveError && (
        <div className="bg-red-50 border-b border-red-200 px-6 py-2 text-sm text-red-700">
          {saveError}
        </div>
      )}

      <div className="flex h-[calc(100vh-65px)]">
        {/* Sidebar */}
        <aside className="w-64 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-100">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Campos definidos</p>
            {zones.length === 0 && (
              <p className="text-xs text-gray-400 italic">Dibuja recuadros en el PDF para definir campos</p>
            )}
            <ul className="space-y-1">
              {zones.map((z, i) => (
                <li key={z.id} className="flex items-center justify-between group">
                  <span className="text-sm text-gray-700 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ["#3B82F6","#10B981","#F59E0B","#EF4444","#8B5CF6","#EC4899","#06B6D4","#84CC16"][i % 8] }} />
                    {z.label}
                    <span className="text-xs text-gray-400">p.{z.page}</span>
                  </span>
                  <button onClick={() => deleteZone(z.id)} className="text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 text-xs">✕</button>
                </li>
              ))}
            </ul>
          </div>

          {totalPages > 1 && (
            <div className="p-4 border-b border-gray-100">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Página</p>
              <div className="flex items-center gap-2">
                <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} className="w-8 h-8 rounded border border-gray-200 disabled:opacity-30 hover:bg-gray-50 text-sm">‹</button>
                <span className="text-sm text-gray-600">{currentPage} / {totalPages}</span>
                <button onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="w-8 h-8 rounded border border-gray-200 disabled:opacity-30 hover:bg-gray-50 text-sm">›</button>
              </div>
            </div>
          )}

          <div className="p-4 mt-auto">
            <div className="bg-blue-50 rounded-lg p-3 text-xs text-blue-700">
              <p className="font-semibold mb-1">Cómo usar:</p>
              <ol className="list-decimal list-inside space-y-0.5">
                <li>Sube un PDF de ejemplo</li>
                <li>Dibuja recuadros sobre los datos</li>
                <li>Ponle nombre a cada campo</li>
                <li>Guarda la plantilla</li>
              </ol>
            </div>
          </div>
        </aside>

        {/* Main canvas area */}
        <main className="flex-1 overflow-auto bg-gray-100 p-6 flex flex-col items-center">
          {loadError && (
            <div className="mt-4 bg-red-50 border border-red-200 rounded-xl p-4 max-w-md w-full text-sm text-red-700">
              <p className="font-semibold mb-1">Error al cargar el PDF</p>
              <p className="font-mono text-xs break-all">{loadError}</p>
            </div>
          )}
          {!file ? (
            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-300 rounded-2xl p-16 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50/50 transition-colors mt-12 max-w-md w-full"
            >
              <div className="text-5xl mb-4">📄</div>
              <p className="text-gray-600 font-medium">Arrastra un PDF aquí</p>
              <p className="text-sm text-gray-400 mt-1">o haz clic para seleccionar</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
              />
            </div>
          ) : (
            <PdfZoneEditor
              file={file}
              zones={zones}
              currentPage={currentPage}
              onZoneAdd={addZone}
              onZoneDelete={deleteZone}
            />
          )}
        </main>
      </div>
    </div>
  );
}
