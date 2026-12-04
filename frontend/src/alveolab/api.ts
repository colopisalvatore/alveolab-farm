import { request, type LibraryFileUploadResponse, type PresetRef } from '../api/client';

// ALVEOLAB Farm provider layer (backend/app/alveolab/routes.py).
export type PrinterProviderId = 'bambu' | 'elegoo';

/** What the farm can do with a printer; `notes` say why a capability is missing. */
export interface PrinterCapabilities {
  provider: PrinterProviderId;
  model: string | null;
  supported: string[];
  notes: Record<string, string>;
}

export interface MultiColorSlot {
  unit_id: number;
  slot_index: number;
  loaded: boolean | null;
  material: string | null;
  color_hex: string | null;  // "RRGGBB", no leading '#'
  name: string | null;
  vendor: string | null;
  // Whether the printer read the spool (RFID) or the operator declared it.
  // CC2 does not say, so it reports "unknown".
  source: 'detected' | 'declared' | 'unknown';
  active: boolean;
}

/** A fault as reported by the printer itself (code + the SDK's English description). */
export interface PrinterFault {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string | null;
}

/** Provider-neutral telemetry snapshot (backend NormalizedTelemetry). */
export interface PrinterTelemetry {
  provider: PrinterProviderId;
  connection: string;
  job_state: string;
  firmware_version?: string | null;
  multicolor_slots?: MultiColorSlot[];
  /** CANVAS auto-refill as the printer reports it; null/absent = not reported. */
  multicolor_auto_refill?: boolean | null;
  faults?: PrinterFault[];
}

/** A filament a CANVAS slot can be set to (ELEGOO's own table, backend elegoo/canvas.py). */
export interface CanvasFilament {
  name: string;
  type: string;
  code: string;
  min_temp: number;
  max_temp: number;
  elegoo: boolean;
  generic: boolean;
}

export interface CanvasFilamentCatalogue {
  brands: string[];
  filaments: CanvasFilament[];
}

export interface CanvasSlotUpdate {
  filament_name: string;
  color: string; // "#RRGGBB"
  brand: string;
}

export interface ElegooDiscoveredPrinter {
  ip_address: string;
  serial_number: string;
  name: string | null;
  model: string | null;
  access_code_required: boolean;
  lan_only: boolean;
  provider: 'elegoo';
}

/** A finished print no queue row owns (slicer, touchscreen, reprint button). */
export interface OutsideQueuePrint {
  archive_id: number;
  printer_id: number | null;
  printer_name: string | null;
  name: string;
  /** Archive status: completed, failed, cancelled or aborted. */
  status: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string | null;
  print_time_seconds: number | null;
  filament_used_grams: number | null;
  filament_type: string | null;
  filament_color: string | null;
  failure_reason: string | null;
  has_thumbnail: boolean;
}

// Copies of a plate laid out on one bed (backend/app/alveolab/plates).
export interface PlateLayoutRequest {
  items: { file_id: number; plate: number; copies?: number }[];
  sets?: number | null;
  printer_preset?: PresetRef | null;
  // Lower-left corner [x, y] in bed mm of every piece, in the order the layout returns them.
  positions?: [number, number][] | null;
}

export interface PlateLayoutPiece {
  name: string;
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface PlateLayout {
  // [x0, y0, x1, y1] in bed mm.
  area: number[];
  excluded: number[][];
  edge_mm: number;
  sets: number;
  max_sets: number | null;
  pieces: PlateLayoutPiece[];
}

export interface BuildPlateRequest extends PlateLayoutRequest {
  filename: string;
  folder_id?: number | null;
}

export interface BuildPlateResponse {
  file: LibraryFileUploadResponse;
  sets: number;
  pieces: number;
}

export const farmApi = {
  getPlateLayout: (body: PlateLayoutRequest) =>
    request<PlateLayout>('/alveolab/library/plate-layout', { method: 'POST', body: JSON.stringify(body) }),
  buildPlate: (body: BuildPlateRequest) =>
    request<BuildPlateResponse>('/alveolab/library/build-plate', { method: 'POST', body: JSON.stringify(body) }),
  getOutsideQueuePrints: (printerId?: number, limit = 100) => {
    const params = new URLSearchParams();
    if (printerId) params.set('printer_id', String(printerId));
    params.set('limit', String(limit));
    return request<OutsideQueuePrint[]>(`/alveolab/queue/outside-prints?${params}`);
  },
  getPrinterCapabilities: (id: number) =>
    request<PrinterCapabilities>(`/printer-providers/printers/${id}/capabilities`),
  getPrinterTelemetry: (id: number) =>
    request<PrinterTelemetry>(`/printer-providers/printers/${id}/telemetry`),
  getCanvasFilaments: () => request<CanvasFilamentCatalogue>('/printer-providers/elegoo/canvas-filaments'),
  setCanvasSlot: (printerId: number, canvasId: number, trayId: number, data: CanvasSlotUpdate) =>
    request<{ success: boolean }>(`/printer-providers/printers/${printerId}/canvas/${canvasId}/slots/${trayId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  loadCanvasSlot: (printerId: number, canvasId: number, trayId: number) =>
    request<{ success: boolean }>(`/printer-providers/printers/${printerId}/canvas/${canvasId}/slots/${trayId}/load`, {
      method: 'POST',
    }),
  unloadCanvasSlot: (printerId: number, canvasId: number, trayId: number) =>
    request<{ success: boolean }>(
      `/printer-providers/printers/${printerId}/canvas/${canvasId}/slots/${trayId}/unload`,
      { method: 'POST' },
    ),
  setCanvasAutoRefill: (printerId: number, enabled: boolean) =>
    request<{ success: boolean }>(`/printer-providers/printers/${printerId}/canvas/auto-refill`, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    }),
  discoverElegooPrinters: (targets: string[] = [], timeout: number = 5) =>
    request<ElegooDiscoveredPrinter[]>('/printer-providers/elegoo/discover', {
      method: 'POST',
      body: JSON.stringify({ targets, timeout }),
    }),
};
