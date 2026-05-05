"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { Zone } from "@/lib/types";
import { generateId } from "@/lib/types";

interface Props {
  file: File;
  zones: Zone[];
  currentPage: number;
  onZoneAdd: (zone: Zone) => void;
  onZoneDelete: (id: string) => void;
}

const SCALE = 1.5;
const COLORS = [
  "#3B82F6", "#10B981", "#F59E0B", "#EF4444",
  "#8B5CF6", "#EC4899", "#06B6D4", "#84CC16",
];

export default function PdfZoneEditor({ file, zones, currentPage, onZoneAdd, onZoneDelete }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [labelPrompt, setLabelPrompt] = useState(false);
  const [pendingRect, setPendingRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [labelInput, setLabelInput] = useState("");
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  // Render PDF page to canvas
  useEffect(() => {
    let cancelled = false;
    async function render() {
      if (!canvasRef.current || !file) return;
      const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
      GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const ab = await file.arrayBuffer();
      const pdf = await getDocument({ data: ab }).promise;
      const page = await pdf.getPage(currentPage);
      const vp = page.getViewport({ scale: SCALE });
      if (cancelled) return;
      const canvas = canvasRef.current;
      canvas.width = vp.width;
      canvas.height = vp.height;
      setCanvasSize({ width: vp.width, height: vp.height });
      const ctx = canvas.getContext("2d")!;
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    }
    render();
    return () => { cancelled = true; };
  }, [file, currentPage]);

  const getPos = (e: React.MouseEvent) => {
    const overlay = overlayRef.current!;
    const r = overlay.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onMouseDown = (e: React.MouseEvent) => {
    const pos = getPos(e);
    setStartPos(pos);
    setIsDrawing(true);
    setRect(null);
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing) return;
    const pos = getPos(e);
    setRect({
      x: Math.min(pos.x, startPos.x),
      y: Math.min(pos.y, startPos.y),
      w: Math.abs(pos.x - startPos.x),
      h: Math.abs(pos.y - startPos.y),
    });
  };

  const onMouseUp = () => {
    if (!isDrawing || !rect || rect.w < 5 || rect.h < 5) {
      setIsDrawing(false);
      setRect(null);
      return;
    }
    setIsDrawing(false);
    setPendingRect(rect);
    setRect(null);
    setLabelInput("");
    setLabelPrompt(true);
  };

  const confirmZone = () => {
    if (!pendingRect || !labelInput.trim()) return;
    const zone: Zone = {
      id: generateId(),
      label: labelInput.trim(),
      page: currentPage,
      x: pendingRect.x,
      y: pendingRect.y,
      width: pendingRect.w,
      height: pendingRect.h,
    };
    onZoneAdd(zone);
    setLabelPrompt(false);
    setPendingRect(null);
    setLabelInput("");
  };

  const pageZones = zones.filter((z) => z.page === currentPage);

  return (
    <div className="relative select-none">
      <canvas ref={canvasRef} className="block shadow-lg rounded" />

      {/* Interaction overlay */}
      <div
        ref={overlayRef}
        className="absolute inset-0 cursor-crosshair"
        style={{ width: canvasSize.width, height: canvasSize.height }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
      >
        {/* Live drawing rect */}
        {rect && (
          <div
            className="absolute border-2 border-blue-500 bg-blue-200/20 pointer-events-none"
            style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
          />
        )}

        {/* Saved zones for this page */}
        {pageZones.map((z, i) => (
          <div
            key={z.id}
            className="absolute group"
            style={{ left: z.x, top: z.y, width: z.width, height: z.height }}
          >
            <div
              className="absolute inset-0 border-2 rounded"
              style={{
                borderColor: COLORS[i % COLORS.length],
                backgroundColor: COLORS[i % COLORS.length] + "22",
              }}
            />
            <span
              className="absolute -top-5 left-0 text-xs font-semibold text-white px-1 rounded whitespace-nowrap"
              style={{ backgroundColor: COLORS[i % COLORS.length] }}
            >
              {z.label}
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); onZoneDelete(z.id); }}
              className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-red-500 text-white text-xs hidden group-hover:flex items-center justify-center"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      {/* Label modal */}
      {labelPrompt && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 z-10">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-72">
            <p className="text-sm font-semibold text-gray-700 mb-3">Nombre del campo</p>
            <input
              autoFocus
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="ej: Número de factura"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") confirmZone(); if (e.key === "Escape") { setLabelPrompt(false); setPendingRect(null); } }}
            />
            <div className="flex gap-2 mt-4">
              <button onClick={confirmZone} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2 text-sm font-medium">
                Confirmar
              </button>
              <button onClick={() => { setLabelPrompt(false); setPendingRect(null); }} className="flex-1 border border-gray-300 hover:bg-gray-50 text-gray-600 rounded-lg py-2 text-sm">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
