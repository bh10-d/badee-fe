export interface TempPoint {
  nozzle: number;
  bed: number;
}

export type BottomTab = 'events' | 'history' | 'plate3d' | 'thermal' | 'files' | 'terminal' | 'maintenance';

export const TEMP_PRESETS = [
  { label: 'PLA', nozzle: 210, bed: 60 },
  { label: 'PETG', nozzle: 240, bed: 80 },
  { label: 'ABS', nozzle: 250, bed: 100 },
  { label: 'TPU', nozzle: 230, bed: 70 },
  { label: 'Cool', nozzle: 0, bed: 0 },
] as const;

export const STEP_SIZES = [0.1, 1, 10, 30] as const;

export const SPEED_MODES = [
  { label: 'Silent', mode: 50 },
  { label: 'Balanced', mode: 100 },
  { label: 'Sport', mode: 130 },
  { label: 'Ludicrous', mode: 160 },
] as const;

export const FILAMENT_MATERIALS = ['PLA', 'PLA+', 'PETG', 'ABS', 'ASA', 'TPU'] as const;

export const SPOOL_COLOR_SWATCHES = [
  { label: 'Black', hex: '#212721' },
  { label: 'White', hex: '#eff0f1' },
  { label: 'Gray', hex: '#6f6f6f' },
  { label: 'Red', hex: '#dc2626' },
  { label: 'Amber', hex: '#f2a900' },
  { label: 'Blue', hex: '#2563eb' },
  { label: 'Green', hex: '#16a34a' },
  { label: 'Orange', hex: '#f97316' },
] as const;

export function formatSec(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return '--';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function formatClockFromOffset(offsetSec: number | null | undefined, refMs: number): string | null {
  if (offsetSec === null || offsetSec === undefined || !Number.isFinite(offsetSec)) return null;
  const now = new Date(refMs);
  const target = new Date(refMs + offsetSec * 1000);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  const sameDay =
    now.getFullYear() === target.getFullYear() &&
    now.getMonth() === target.getMonth() &&
    now.getDate() === target.getDate();
  if (sameDay) return `${hh}:${mm}`;
  const dd = String(target.getDate()).padStart(2, '0');
  const mo = String(target.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm}`;
}
