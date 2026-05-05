export interface Zone {
  id: string;
  label: string;
  page: number;   // 1-indexed (frontend)
  x: number;
  y: number;
  width: number;
  height: number;
}

// API shapes from FastAPI
export interface ApiField {
  field_name: string;
  page: number;       // 0-indexed (backend)
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  pdf_scale: number;
}

export interface ApiTemplate {
  id: number;
  name: string;
  fields_count?: number;
  fields?: ApiField[];
}

export interface ExtractionResult {
  fileName: string;
  data: Record<string, string>;
}

export const SCALE = 1.5;

export function zoneToField(zone: Zone): ApiField {
  return {
    field_name: zone.label,
    page: zone.page - 1,
    x0: zone.x,
    y0: zone.y,
    x1: zone.x + zone.width,
    y1: zone.y + zone.height,
    pdf_scale: SCALE,
  };
}

export function fieldToZone(field: ApiField, idx: number): Zone {
  return {
    id: `field-${idx}`,
    label: field.field_name,
    page: field.page + 1,
    x: field.x0,
    y: field.y0,
    width: field.x1 - field.x0,
    height: field.y1 - field.y0,
  };
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
