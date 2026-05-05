import type { Zone, ExtractionResult } from "./types";

export async function extractTextFromZones(
  file: File,
  zones: Zone[]
): Promise<ExtractionResult> {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await getDocument({ data: arrayBuffer }).promise;
  const data: Record<string, string> = {};

  for (const zone of zones) {
    const page = await pdf.getPage(zone.page);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    // Convert zone coords (CSS pixels at scale=1.5) back to PDF units
    const scale = 1.5;
    const pdfX1 = zone.x / scale;
    const pdfX2 = (zone.x + zone.width) / scale;
    // PDF y-axis is bottom-up; zone.y is from top of rendered page
    const pdfY1 = viewport.height - (zone.y + zone.height) / scale;
    const pdfY2 = viewport.height - zone.y / scale;

    const words: string[] = [];
    for (const item of textContent.items as { str: string; transform: number[] }[]) {
      const [, , , , tx, ty] = item.transform;
      if (tx >= pdfX1 && tx <= pdfX2 && ty >= pdfY1 && ty <= pdfY2) {
        words.push(item.str);
      }
    }

    data[zone.label] = words.join(" ").trim();
  }

  return { fileName: file.name, data };
}
