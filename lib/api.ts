import type { ApiTemplate, ApiField } from "./types";
import { auth } from "./firebase";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function userHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) return {};
  return { "X-User-Id": user.uid };
}

export async function listTemplates(): Promise<ApiTemplate[]> {
  const res = await fetch(`${BASE}/templates`, { headers: await userHeaders() });
  if (!res.ok) throw new Error("Error al cargar plantillas");
  return res.json();
}

export async function getTemplate(id: number): Promise<ApiTemplate> {
  const res = await fetch(`${BASE}/templates/${id}`, { headers: await userHeaders() });
  if (!res.ok) throw new Error("Plantilla no encontrada");
  return res.json();
}

export async function createTemplate(name: string, fields: ApiField[]): Promise<ApiTemplate> {
  const res = await fetch(`${BASE}/templates`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await userHeaders()) },
    body: JSON.stringify({ name, fields }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail ?? "Error al guardar plantilla");
  }
  return res.json();
}

export async function deleteTemplate(id: number): Promise<void> {
  await fetch(`${BASE}/templates/${id}`, { method: "DELETE", headers: await userHeaders() });
}

export async function uploadPreview(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE}/upload-preview`, { method: "POST", body: form });
  if (!res.ok) throw new Error("Error al subir PDF");
  const data = await res.json();
  return data.file_id as string;
}

export function previewUrl(fileId: string): string {
  return `${BASE}/preview-pdf/${fileId}`;
}

export async function startBatch(templateId: number, files: File[]): Promise<string> {
  const form = new FormData();
  form.append("template_id", String(templateId));
  for (const f of files) form.append("files", f);
  const res = await fetch(`${BASE}/batch`, {
    method: "POST",
    body: form,
    headers: await userHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail ?? "Error al iniciar lote");
  }
  const data = await res.json();
  return data.job_id as string;
}

export async function getBatchStatus(jobId: string): Promise<{ status: "processing" | "done" | "error"; error?: string }> {
  const res = await fetch(`${BASE}/batch/${jobId}/status`);
  if (!res.ok) throw new Error("Job no encontrado");
  return res.json();
}

export function batchDownloadUrl(jobId: string): string {
  return `${BASE}/batch/${jobId}/download`;
}
