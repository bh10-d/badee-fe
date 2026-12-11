import type { ProjectFilament } from '@/types';

/** Computes perceptual luminance (0..1) of a CSS hex color for auto purge estimation (BambuStudio heuristic). */
export function colorLuminance(hex: string): number {
  const clean = (hex || '#888888').replace(/^#/, '');
  const r = Number.parseInt(clean.slice(0, 2) || '88', 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4) || '88', 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6) || '88', 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Auto-calculates BambuStudio-style N×N flushing volume matrix (mm³) from filament colors. */
export function computeAutoFlushMatrix(filaments: ProjectFilament[], multiplier = 1.0): number[] {
  const n = filaments.length;
  const mat: number[] = [];
  for (let from = 0; from < n; from++) {
    const lFrom = colorLuminance(filaments[from]?.colorHex || '#888888');
    for (let to = 0; to < n; to++) {
      if (from === to) {
        mat.push(0);
        continue;
      }
      const lTo = colorLuminance(filaments[to]?.colorHex || '#888888');
      const diff = lTo - lFrom;
      let base = 240;
      if (diff > 0.35) base = 480 + Math.round(diff * 220);
      else if (diff > 0.05) base = 280 + Math.round(diff * 350);
      else if (diff < -0.35) base = 140;
      else base = 210;
      mat.push(Math.max(60, Math.min(800, Math.round(base * multiplier))));
    }
  }
  return mat;
}
