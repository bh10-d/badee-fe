import type { InspectedGcodeModel, PackedGcodePlacement, PackedGcodePlate } from './gcode-plate-packer';

export interface MergedPlateGcodeResult {
  filename: string;
  gcodeText: string;
  layerCount: number;
  partCount: number;
  totalGrams: number;
  totalEstimatedSec: number;
  warnings: string[];
}

interface ParsedBody {
  startLines: string[];
  endLines: string[];
  /** Extrusion & travel commands grouped by rounded Z height (mm * 100 integer key). */
  layersByZ: Map<number, string[]>;
}

function formatDurationComment(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0 || h > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

function fmtCoord(v: number): string {
  return Number(v.toFixed(3)).toString();
}

const THUMB_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

/**
 * Renders a composite PNG preview of ALL packed models on the build plate using an offscreen
 * HTML5 Canvas, formatted as AnycubicSlicerNext / OrcaSlicer `; thumbnail begin ...` comments
 * so the printer LCD, Slicer, and PrintFarm UI display all merged models instead of only Part #1.
 */
function buildCompositeThumbnailBlock(plate: PackedGcodePlate, sizePx: number, extraTag?: string): string[] {
  if (typeof document === 'undefined') return [];
  try {
    const canvas = document.createElement('canvas');
    canvas.width = sizePx;
    canvas.height = sizePx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    // Dark PEI background
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 0, sizePx, sizePx);

    const pad = Math.round(sizePx * 0.08);
    const drawSize = sizePx - pad * 2;
    const scaleX = drawSize / plate.plateWidthMm;
    const scaleY = drawSize / plate.plateDepthMm;
    const scale = Math.min(scaleX, scaleY);
    const ox = (sizePx - plate.plateWidthMm * scale) / 2;
    const oy = (sizePx - plate.plateDepthMm * scale) / 2;

    // Subtle 20mm grid
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= plate.plateWidthMm; gx += 20) {
      const px = ox + gx * scale;
      ctx.beginPath();
      ctx.moveTo(px, oy);
      ctx.lineTo(px, oy + plate.plateDepthMm * scale);
      ctx.stroke();
    }
    for (let gy = 0; gy <= plate.plateDepthMm; gy += 20) {
      const py = oy + gy * scale;
      ctx.beginPath();
      ctx.moveTo(ox, py);
      ctx.lineTo(ox + plate.plateWidthMm * scale, py);
      ctx.stroke();
    }

    // Build plate border
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(1.5, sizePx / 180);
    ctx.strokeRect(ox, oy, plate.plateWidthMm * scale, plate.plateDepthMm * scale);

    // Draw every packed model's footprint + real 2D toolpath silhouette
    plate.items.forEach((item, idx) => {
      const color = THUMB_COLORS[idx % THUMB_COLORS.length];
      const rx = ox + item.xMm * scale;
      // Flip Y so front of bed (Y=0) is at bottom of thumbnail
      const ry = oy + (plate.plateDepthMm - (item.yMm + item.depthMm)) * scale;
      const rw = item.widthMm * scale;
      const rh = item.depthMm * scale;

      ctx.fillStyle = `${color}38`;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, sizePx / 160);
      ctx.strokeRect(rx, ry, rw, rh);

      if (item.previewSegments.length > 0) {
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, sizePx / 220);
        ctx.beginPath();
        for (const [x1, y1, x2, y2] of item.previewSegments) {
          const sx1 = ox + (item.xMm + x1) * scale;
          const sy1 = oy + (plate.plateDepthMm - (item.yMm + y1)) * scale;
          const sx2 = ox + (item.xMm + x2) * scale;
          const sy2 = oy + (plate.plateDepthMm - (item.yMm + y2)) * scale;
          ctx.moveTo(sx1, sy1);
          ctx.lineTo(sx2, sy2);
        }
        ctx.stroke();
      }
    });

    const dataUrl = canvas.toDataURL('image/png');
    const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    if (!b64) return [];

    const header = extraTag
      ? `; thumbnail begin ${sizePx}x${sizePx} ${b64.length} ${extraTag}`
      : `; thumbnail begin ${sizePx}x${sizePx} ${b64.length}`;
    const out = ['; THUMBNAIL_BLOCK_START', header];
    for (let i = 0; i < b64.length; i += 78) {
      out.push(`; ${b64.slice(i, i + 78)}`);
    }
    out.push('; thumbnail end', '; THUMBNAIL_BLOCK_END', '');
    return out;
  } catch {
    return [];
  }
}

/** Strips old single-model thumbnail blocks and EXCLUDE_OBJECT_DEFINE lines from Part #1's start G-code. */
function stripSingleModelHeaderBlocks(lines: string[]): string[] {
  const out: string[] = [];
  let inThumb = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^;\s*THUMBNAIL_BLOCK_START/i.test(trimmed) || /^;\s*thumbnail begin\b/i.test(trimmed)) {
      inThumb = true;
      continue;
    }
    if (inThumb) {
      if (/^;\s*THUMBNAIL_BLOCK_END/i.test(trimmed) || /^;\s*thumbnail end\b/i.test(trimmed)) {
        inThumb = false;
      }
      continue;
    }
    if (
      /^EXCLUDE_OBJECT_DEFINE\b/i.test(trimmed) ||
      /^;\s*(exclude_object|model_instances|total layer number)\s*:/i.test(trimmed)
    ) {
      continue;
    }
    out.push(line);
  }
  return out;
}

/**
 * Splits a single `.gcode` file into:
 *  - `startLines`: heating, homing, bed leveling, purge line (before first real part extrusion)
 *  - `layersByZ`: per-Z-height part moves normalized to absolute XY (`G90`) + relative E (`M83`)
 *    and translated/rotated onto the target placement `(placement.xMm, placement.yMm)`
 *  - `endLines`: cooldown & park sequence (after last part extrusion)
 */
function extractAndTransformPart(model: InspectedGcodeModel, placement: PackedGcodePlacement): ParsedBody {
  const lines = model.rawText.split(/\r?\n/);

  let absPos = true;
  let absE = true;
  let x = 0;
  let y = 0;
  let z = 0;
  let e = 0;

  // Pass 1: find first and last line indices belonging to the actual part extrusion
  let firstPartIdx = -1;
  let lastPartIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    const code = lines[i].split(';')[0].trim();
    if (!code) continue;
    const tokens = code.split(/\s+/);
    const cmd = tokens[0].toUpperCase();

    if (cmd === 'G90') {
      absPos = true;
      continue;
    }
    if (cmd === 'G91') {
      absPos = false;
      continue;
    }
    if (cmd === 'M82') {
      absE = true;
      continue;
    }
    if (cmd === 'M83') {
      absE = false;
      continue;
    }
    if (cmd === 'G92') {
      for (let t = 1; t < tokens.length; t++) {
        if (tokens[t][0]?.toUpperCase() === 'E') {
          const val = Number(tokens[t].slice(1));
          if (Number.isFinite(val)) e = val;
        }
      }
      continue;
    }
    if (cmd !== 'G0' && cmd !== 'G1') continue;

    let nx = x;
    let ny = y;
    let nz = z;
    let ne = e;
    let hasE = false;

    for (let t = 1; t < tokens.length; t++) {
      const axis = tokens[t][0]?.toUpperCase();
      const val = Number(tokens[t].slice(1));
      if (!Number.isFinite(val)) continue;
      if (axis === 'X') nx = absPos ? val : x + val;
      else if (axis === 'Y') ny = absPos ? val : y + val;
      else if (axis === 'Z') nz = absPos ? val : z + val;
      else if (axis === 'E') {
        ne = absE ? val : e + val;
        hasE = true;
      }
    }

    const deltaE = hasE ? ne - e : 0;
    const inPartArea = nx >= 2 && ny >= 2;
    if (deltaE > 0.0001 && inPartArea && (nx !== x || ny !== y)) {
      if (firstPartIdx === -1) firstPartIdx = i;
      lastPartIdx = i;
    }

    x = nx;
    y = ny;
    z = nz;
    e = ne;
  }

  if (firstPartIdx === -1 || lastPartIdx === -1) {
    return { startLines: [], endLines: [], layersByZ: new Map() };
  }

  // Include the travel positioning move right before the first extrusion if it's G0/G1
  let bodyStart = firstPartIdx;
  for (let k = Math.max(0, firstPartIdx - 4); k < firstPartIdx; k++) {
    const c = lines[k].split(';')[0].trim().toUpperCase();
    if (c.startsWith('G0 ') || c.startsWith('G1 ')) {
      bodyStart = k;
      break;
    }
  }

  const startLines = lines.slice(0, bodyStart);
  const endLines = lines.slice(lastPartIdx + 1);

  // Pass 2: replay state up to bodyStart, then transform body moves into per-Z buckets (M83 relative E)
  absPos = true;
  absE = true;
  x = 0;
  y = 0;
  z = 0;
  e = 0;

  for (let i = 0; i < bodyStart; i++) {
    const code = lines[i].split(';')[0].trim();
    if (!code) continue;
    const tokens = code.split(/\s+/);
    const cmd = tokens[0].toUpperCase();
    if (cmd === 'G90') absPos = true;
    else if (cmd === 'G91') absPos = false;
    else if (cmd === 'M82') absE = true;
    else if (cmd === 'M83') absE = false;
    else if (cmd === 'G92') {
      for (let t = 1; t < tokens.length; t++) {
        if (tokens[t][0]?.toUpperCase() === 'E') {
          const val = Number(tokens[t].slice(1));
          if (Number.isFinite(val)) e = val;
        }
      }
    } else if (cmd === 'G0' || cmd === 'G1') {
      for (let t = 1; t < tokens.length; t++) {
        const axis = tokens[t][0]?.toUpperCase();
        const val = Number(tokens[t].slice(1));
        if (!Number.isFinite(val)) continue;
        if (axis === 'X') x = absPos ? val : x + val;
        else if (axis === 'Y') y = absPos ? val : y + val;
        else if (axis === 'Z') z = absPos ? val : z + val;
        else if (axis === 'E') e = absE ? val : e + val;
      }
    }
  }

  const layersByZ = new Map<number, string[]>();
  let activeZKey = Math.max(1, Math.round(z * 100));

  const pushToZ = (zKey: number, outLine: string) => {
    let bucket = layersByZ.get(zKey);
    if (!bucket) {
      bucket = [];
      layersByZ.set(zKey, bucket);
    }
    bucket.push(outLine);
  };

  const mapXY = (rawX: number, rawY: number): [number, number] => {
    const localX = rawX - model.minX;
    const localY = rawY - model.minY;
    if (placement.rotated) {
      return [placement.xMm + localY, placement.yMm + localX];
    }
    return [placement.xMm + localX, placement.yMm + localY];
  };

  for (let i = bodyStart; i <= lastPartIdx; i++) {
    const code = lines[i].split(';')[0].trim();
    if (!code) continue;
    const tokens = code.split(/\s+/);
    const cmd = tokens[0].toUpperCase();

    if (cmd === 'G90') {
      absPos = true;
      continue;
    }
    if (cmd === 'G91') {
      absPos = false;
      continue;
    }
    if (cmd === 'M82') {
      absE = true;
      continue;
    }
    if (cmd === 'M83') {
      absE = false;
      continue;
    }
    if (cmd === 'G92') {
      for (let t = 1; t < tokens.length; t++) {
        if (tokens[t][0]?.toUpperCase() === 'E') {
          const val = Number(tokens[t].slice(1));
          if (Number.isFinite(val)) e = val;
        }
      }
      continue;
    }
    // Skip progress / layer-counter macros from individual files to avoid confusing the printer
    if (
      cmd === 'M73' ||
      cmd === 'SET_PRINT_STATS_INFO' ||
      cmd === 'EXCLUDE_OBJECT_START' ||
      cmd === 'EXCLUDE_OBJECT_END'
    ) {
      continue;
    }

    if (cmd === 'G0' || cmd === 'G1') {
      let nx = x;
      let ny = y;
      let nz = z;
      let ne = e;
      let hasX = false;
      let hasY = false;
      let hasZ = false;
      let hasE = false;
      let feedToken: string | null = null;

      for (let t = 1; t < tokens.length; t++) {
        const axis = tokens[t][0]?.toUpperCase();
        const val = Number(tokens[t].slice(1));
        if (!Number.isFinite(val)) continue;
        if (axis === 'X') {
          nx = absPos ? val : x + val;
          hasX = true;
        } else if (axis === 'Y') {
          ny = absPos ? val : y + val;
          hasY = true;
        } else if (axis === 'Z') {
          nz = absPos ? val : z + val;
          hasZ = true;
        } else if (axis === 'E') {
          ne = absE ? val : e + val;
          hasE = true;
        } else if (axis === 'F') {
          feedToken = tokens[t];
        }
      }

      const dE = hasE ? ne - e : 0;
      if (hasZ && nz > 0) {
        activeZKey = Math.max(1, Math.round(nz * 100));
      }

      const outTokens: string[] = [cmd];
      if (hasX || hasY) {
        const [tx, ty] = mapXY(nx, ny);
        outTokens.push(`X${fmtCoord(tx)}`, `Y${fmtCoord(ty)}`);
      }
      if (hasZ) {
        outTokens.push(`Z${fmtCoord(nz)}`);
      }
      if (hasE && Math.abs(dE) > 0.00001) {
        outTokens.push(`E${Number(dE.toFixed(5))}`);
      }
      if (feedToken) outTokens.push(feedToken);

      if (outTokens.length > 1) {
        pushToZ(activeZKey, outTokens.join(' '));
      }

      x = nx;
      y = ny;
      z = nz;
      e = ne;
      continue;
    }

    if (cmd === 'G2' || cmd === 'G3') {
      let nx = x;
      let ny = y;
      let ne = e;
      let hasE = false;
      let rawI = 0;
      let rawJ = 0;
      let hasIJ = false;
      let feedToken: string | null = null;

      for (let t = 1; t < tokens.length; t++) {
        const axis = tokens[t][0]?.toUpperCase();
        const val = Number(tokens[t].slice(1));
        if (!Number.isFinite(val)) continue;
        if (axis === 'X') nx = absPos ? val : x + val;
        else if (axis === 'Y') ny = absPos ? val : y + val;
        else if (axis === 'I') {
          rawI = val;
          hasIJ = true;
        } else if (axis === 'J') {
          rawJ = val;
          hasIJ = true;
        } else if (axis === 'E') {
          ne = absE ? val : e + val;
          hasE = true;
        } else if (axis === 'F') {
          feedToken = tokens[t];
        }
      }

      const dE = hasE ? ne - e : 0;
      const [tx, ty] = mapXY(nx, ny);
      // Mirroring/90° transpose swaps CW/CCW arc direction (G2 <-> G3) and (I <-> J)
      const outCmd = placement.rotated ? (cmd === 'G2' ? 'G3' : 'G2') : cmd;
      const outTokens = [outCmd, `X${fmtCoord(tx)}`, `Y${fmtCoord(ty)}`];
      if (hasIJ) {
        const outI = placement.rotated ? rawJ : rawI;
        const outJ = placement.rotated ? rawI : rawJ;
        outTokens.push(`I${fmtCoord(outI)}`, `J${fmtCoord(outJ)}`);
      }
      if (hasE && Math.abs(dE) > 0.00001) {
        outTokens.push(`E${Number(dE.toFixed(5))}`);
      }
      if (feedToken) outTokens.push(feedToken);
      pushToZ(activeZKey, outTokens.join(' '));

      x = nx;
      y = ny;
      e = ne;
      continue;
    }

    // Preserve fan speed, acceleration, and Part #1 layer-2+ thermal transitions (M104/M140)
    // so the hotend properly cools from first-layer temp (e.g. 220°C -> 205°C) and avoids stringing.
    if (cmd === 'M106' || cmd === 'M107' || cmd === 'M204' || cmd === 'M104' || cmd === 'M140') {
      pushToZ(activeZKey, code);
    }
  }

  return { startLines, endLines, layersByZ };
}

/**
 * Merges all placed `.gcode` models on a single auto-packed plate into ONE unified
 * layer-by-layer `.gcode` file (zero gantry collision, single heat-up & bed level).
 */
export function mergePlateGcode(
  plate: PackedGcodePlate,
  modelsById: Map<string, InspectedGcodeModel>,
): MergedPlateGcodeResult {
  if (plate.items.length === 0) {
    throw new Error('Plate has no items to merge');
  }

  const warnings: string[] = [];

  // Check thermal compatibility across all parts on this plate
  const nozzleTemps = plate.items
    .map((it) => modelsById.get(it.modelId)?.maxNozzleTemp ?? 0)
    .filter((t) => t > 0);
  const bedTemps = plate.items.map((it) => modelsById.get(it.modelId)?.maxBedTemp ?? 0).filter((t) => t > 0);
  if (nozzleTemps.length >= 2) {
    const diffN = Math.max(...nozzleTemps) - Math.min(...nozzleTemps);
    if (diffN > 15) {
      warnings.push(
        `Nozzle temperature mismatch (${Math.min(...nozzleTemps)}°C vs ${Math.max(...nozzleTemps)}°C) — verify materials are compatible!`,
      );
    }
  }
  if (bedTemps.length >= 2) {
    const diffB = Math.max(...bedTemps) - Math.min(...bedTemps);
    if (diffB > 15) {
      warnings.push(
        `Hotbed temperature mismatch (${Math.min(...bedTemps)}°C vs ${Math.max(...bedTemps)}°C) — verify materials are compatible!`,
      );
    }
  }

  const parsedParts: Array<{ placement: PackedGcodePlacement; body: ParsedBody }> = [];
  for (const placement of plate.items) {
    const model = modelsById.get(placement.modelId);
    if (!model) continue;
    parsedParts.push({
      placement,
      body: extractAndTransformPart(model, placement),
    });
  }

  if (parsedParts.length === 0) {
    throw new Error('No valid G-code models found for merging');
  }

  // Collect all unique sorted Z heights across all parts
  const zSet = new Set<number>();
  for (const p of parsedParts) {
    for (const zKey of p.body.layersByZ.keys()) {
      zSet.add(zKey);
    }
  }
  const sortedZ = Array.from(zSet).sort((a, b) => a - b);

  const out: string[] = [];
  out.push('; HEADER_BLOCK_START');
  out.push('; PrintFarm Auto-Merged Multi-Part Plate G-code (Layer-by-Layer)');
  out.push(
    `; Plate #${plate.plateIndex} — ${parsedParts.length} parts on ${plate.plateWidthMm}x${plate.plateDepthMm}mm`,
  );
  out.push(`; total layer number: ${sortedZ.length}`);
  out.push(`; exclude_object: 1`);
  out.push(`; model_instances: ${parsedParts.length}`);
  if (plate.totalEstimatedSec > 0) {
    out.push(`; estimated printing time (normal mode) = ${formatDurationComment(plate.totalEstimatedSec)}`);
  }
  if (plate.totalGrams > 0) {
    out.push(`; filament used [g] = ${plate.totalGrams}`);
  }
  if (plate.totalMeters > 0) {
    out.push(`; filament used [mm] = ${Math.round(plate.totalMeters * 1000)}`);
  }
  out.push('; HEADER_BLOCK_END');
  out.push('');

  // Inject composite multi-model PNG thumbnails (260x260 LCD + 512x512 top view)
  out.push(...buildCompositeThumbnailBlock(plate, 260));
  out.push(...buildCompositeThumbnailBlock(plate, 512, 'top'));

  // 1. Start G-code from Part #1 (cleaned of old single-part thumbnails & exclude definitions)
  out.push(...stripSingleModelHeaderBlocks(parsedParts[0].body.startLines));

  // Define all merged objects for Klipper/Anycubic Exclude-Object & LCD multi-part visibility
  const partObjNames = parsedParts.map((p, idx) => {
    const clean = p.placement.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    return `${clean}_id_${idx}_copy_${p.placement.copyIndex}`;
  });
  parsedParts.forEach((p, idx) => {
    const { xMm, yMm, widthMm, depthMm } = p.placement;
    const cx = fmtCoord(xMm + widthMm / 2);
    const cy = fmtCoord(yMm + depthMm / 2);
    const x1 = fmtCoord(xMm);
    const y1 = fmtCoord(yMm);
    const x2 = fmtCoord(xMm + widthMm);
    const y2 = fmtCoord(yMm + depthMm);
    out.push(
      `EXCLUDE_OBJECT_DEFINE NAME=${partObjNames[idx]} CENTER=${cx},${cy} POLYGON=[[${x1},${y1}],[${x2},${y1}],[${x2},${y2}],[${x1},${y2}]]`,
    );
  });

  out.push('; --- Begin Merged Multi-Part Body (G90 Absolute XY + M83 Relative E) ---');
  out.push('G90');
  out.push('M83');
  out.push('G92 E0');

  // Helper: check if the last extrusion command already retracted so we never double-retract
  const endedWithRetract = (cmds: string[]): boolean => {
    for (let k = cmds.length - 1; k >= Math.max(0, cmds.length - 6); k--) {
      const m = /\bE([-+]?\d*\.?\d+)/.exec(cmds[k]);
      if (m) return Number(m[1]) < -0.05;
    }
    return false;
  };

  // 2. Interleave parts layer-by-layer by Z height with anti-stringing retract + Z-hop between parts
  const totalEstMin = plate.totalEstimatedSec > 0 ? Math.ceil(plate.totalEstimatedSec / 60) : 0;
  for (let li = 0; li < sortedZ.length; li++) {
    const zKey = sortedZ[li];
    const zMm = zKey / 100;
    const layerPct = Math.min(99, Math.round((li / Math.max(1, sortedZ.length)) * 100));
    const remMin = totalEstMin > 0 ? Math.max(1, Math.round((totalEstMin * (100 - layerPct)) / 100)) : 0;
    out.push(`;LAYER_CHANGE`);
    out.push(`;Z:${fmtCoord(zMm)}`);
    out.push(totalEstMin > 0 ? `M73 P${layerPct} R${remMin}` : `M73 P${layerPct}`);
    out.push(`G0 Z${fmtCoord(zMm)} F3000`);

    let printedOnThisLayer = 0;
    let prevPartRetracted = false;
    for (let pi = 0; pi < parsedParts.length; pi++) {
      const part = parsedParts[pi];
      const rawCmds = part.body.layersByZ.get(zKey);
      if (!rawCmds || rawCmds.length === 0) continue;

      // Only honor M104/M140 thermal transitions from Part #1 to avoid conflicting temps mid-layer
      const cmds =
        pi === 0 ? rawCmds : rawCmds.filter((c) => !c.startsWith('M104 ') && !c.startsWith('M140 '));
      if (cmds.length === 0) continue;

      if (printedOnThisLayer > 0) {
        // Anti-stringing inter-part hop: retract only if previous part didn't already retract
        if (!prevPartRetracted) {
          out.push('G1 E-1.0 F2700');
        }
        out.push(`G0 Z${fmtCoord(zMm + 0.6)} F4800`);
        const firstMove = cmds.find((c) => c.includes('X') && c.includes('Y'));
        if (firstMove) {
          const xMatch = /X([-+]?\d*\.?\d+)/.exec(firstMove);
          const yMatch = /Y([-+]?\d*\.?\d+)/.exec(firstMove);
          if (xMatch && yMatch) {
            out.push(`G0 X${xMatch[1]} Y${yMatch[1]} F12000`);
          }
        }
        out.push(`G0 Z${fmtCoord(zMm)} F4800`);
        if (!prevPartRetracted) {
          out.push('G1 E1.0 F2400');
        }
      }

      out.push(`EXCLUDE_OBJECT_START NAME=${partObjNames[pi]}`);
      out.push(...cmds);
      out.push(`EXCLUDE_OBJECT_END NAME=${partObjNames[pi]}`);
      prevPartRetracted = endedWithRetract(cmds);
      printedOnThisLayer++;
    }
  }

  // 3. End G-code from Part #1 (retract, park, heaters off)
  out.push('; --- End Merged Multi-Part Body ---');
  out.push('G90');
  out.push(...parsedParts[0].body.endLines);

  const filename = `plate${plate.plateIndex}_${parsedParts.length}parts_${Math.round(plate.totalGrams)}g.gcode`;
  return {
    filename,
    gcodeText: out.join('\n'),
    layerCount: sortedZ.length,
    partCount: parsedParts.length,
    totalGrams: plate.totalGrams,
    totalEstimatedSec: plate.totalEstimatedSec,
    warnings,
  };
}
