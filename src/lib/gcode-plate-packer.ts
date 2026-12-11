export interface InspectedGcodeModel {
  id: string;
  filename: string;
  rawText: string;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  minX: number;
  minY: number;
  layerCount: number;
  maxNozzleTemp: number;
  maxBedTemp: number;
  estimatedSec: number | null;
  filamentGrams: number;
  filamentMeters: number;
  /** Normalized 2D outline points [x, y] in mm relative to (0, 0) for SVG silhouette rendering. */
  previewSegments: Array<[number, number, number, number]>;
}

export interface GcodePackInput {
  model: InspectedGcodeModel;
  quantity: number;
  enabled: boolean;
}

export interface PackedGcodePlacement {
  modelId: string;
  filename: string;
  copyIndex: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  rotated: boolean;
  estimatedSec: number | null;
  filamentGrams: number;
  filamentMeters: number;
  previewSegments: Array<[number, number, number, number]>;
}

export interface PackedGcodePlate {
  plateIndex: number;
  plateWidthMm: number;
  plateDepthMm: number;
  marginMm: number;
  utilizationPercent: number;
  totalGrams: number;
  totalMeters: number;
  totalEstimatedSec: number;
  targetNozzleTemp: number;
  targetBedTemp: number;
  items: PackedGcodePlacement[];
}

export interface GcodePackResult {
  plates: PackedGcodePlate[];
  oversized: Array<{ modelId: string; filename: string; widthMm: number; depthMm: number }>;
}

function parseDurationSec(raw: string): number | null {
  let total = 0;
  let matched = false;
  const d = /(\d+)\s*d/i.exec(raw);
  const h = /(\d+)\s*h/i.exec(raw);
  const m = /(\d+)\s*m(?!m)/i.exec(raw);
  const s = /(\d+)\s*s/i.exec(raw);
  if (d) {
    total += Number(d[1]) * 86400;
    matched = true;
  }
  if (h) {
    total += Number(h[1]) * 3600;
    matched = true;
  }
  if (m) {
    total += Number(m[1]) * 60;
    matched = true;
  }
  if (s) {
    total += Number(s[1]);
    matched = true;
  }
  return matched ? total : null;
}

/**
 * Fast client-side G-code inspector (< 25ms):
 * Extracts true extrusion XY/Z bounding box (ignoring negative-coordinate purge lines),
 * temps, estimated time, filament weight, and a downsampled 2D top-down silhouette.
 */
export function inspectGcodeMetadata(id: string, filename: string, text: string): InspectedGcodeModel {
  const lines = text.split(/\r?\n/);

  let absPos = true;
  let absE = true;
  let x = 0;
  let y = 0;
  let z = 0;
  let e = 0;
  let lastLayerZ = -1;
  let layerCount = 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let maxZ = 0;

  let maxNozzleTemp = 0;
  let maxBedTemp = 0;
  let estimatedSec: number | null = null;
  let filamentGrams: number | null = null;
  let filamentMmComment: number | null = null;
  let filamentDensity = /petg/i.test(filename)
    ? 1.27
    : /abs|asa/i.test(filename)
      ? 1.04
      : /tpu/i.test(filename)
        ? 1.21
        : 1.24;
  let totalExtrudedMm = 0;

  const rawSegments: Array<[number, number, number, number]> = [];
  const maxRawSegs = 2500;
  let segCounter = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith(';')) {
      if (estimatedSec === null && /estimated printing time/i.test(line)) {
        const rhs = line.split('=')[1];
        if (rhs) estimatedSec = parseDurationSec(rhs);
      } else if (filamentGrams === null && /filament used \[g\]/i.test(line)) {
        const rhs = line.split('=')[1];
        if (rhs) {
          // Multi-extruder slicers may list comma-separated values (e.g. "12.4, 3.1")
          const sum = rhs
            .split(',')
            .map((part) => Number.parseFloat(part.trim()))
            .filter((v) => Number.isFinite(v) && v > 0)
            .reduce((acc, v) => acc + v, 0);
          if (sum > 0) filamentGrams = Math.round(sum * 10) / 10;
        }
      } else if (filamentMmComment === null && /filament used \[mm\]/i.test(line)) {
        const rhs = line.split('=')[1];
        if (rhs) {
          const sum = rhs
            .split(',')
            .map((part) => Number.parseFloat(part.trim()))
            .filter((v) => Number.isFinite(v) && v > 0)
            .reduce((acc, v) => acc + v, 0);
          if (sum > 0) filamentMmComment = sum;
        }
      } else if (/filament_density/i.test(line)) {
        const rhs = line.split(/[=:]/)[1];
        const val = rhs ? Number.parseFloat(rhs.trim()) : Number.NaN;
        if (Number.isFinite(val) && val >= 0.8 && val <= 2.5) filamentDensity = val;
      }
      continue;
    }

    const code = line.split(';')[0].trim();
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
    if (cmd === 'M104' || cmd === 'M109') {
      const sTok = tokens.find((t) => t.toUpperCase().startsWith('S'));
      const val = sTok ? Number(sTok.slice(1)) : Number.NaN;
      if (Number.isFinite(val) && val > maxNozzleTemp) maxNozzleTemp = Math.round(val);
      continue;
    }
    if (cmd === 'M140' || cmd === 'M190') {
      const sTok = tokens.find((t) => t.toUpperCase().startsWith('S'));
      const val = sTok ? Number(sTok.slice(1)) : Number.NaN;
      if (Number.isFinite(val) && val > maxBedTemp) maxBedTemp = Math.round(val);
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
    if (deltaE > 0 && deltaE < 500) {
      totalExtrudedMm += deltaE;
    }
    const extruded = deltaE > 0.0001;
    // Ignore front/side purge lines (usually Z <= 0.45 and X < 5 or Y < 5) when Z > 0.45 is present
    const inPartArea = nx >= 2 && ny >= 2;
    if (extruded && inPartArea && (nx !== x || ny !== y)) {
      if (nz > lastLayerZ + 0.02) {
        lastLayerZ = nz;
        layerCount++;
      }
      if (nx < minX) minX = nx;
      if (nx > maxX) maxX = nx;
      if (ny < minY) minY = ny;
      if (ny > maxY) maxY = ny;
      if (nz > maxZ) maxZ = nz;

      segCounter++;
      // Keep a uniform sample of top-down extrusion segments for SVG silhouette preview
      if (rawSegments.length < maxRawSegs) {
        rawSegments.push([x, y, nx, ny]);
      } else if (segCounter % 12 === 0) {
        const idx = (segCounter / 12) % maxRawSegs;
        rawSegments[idx] = [x, y, nx, ny];
      }
    }

    x = nx;
    y = ny;
    z = nz;
    e = ne;
  }

  const hasBounds =
    Number.isFinite(minX) && Number.isFinite(maxX) && Number.isFinite(minY) && Number.isFinite(maxY);
  const widthMm = hasBounds ? Math.max(5, Math.round((maxX - minX) * 10) / 10) : 40;
  const depthMm = hasBounds ? Math.max(5, Math.round((maxY - minY) * 10) / 10) : 40;
  const heightMm = Math.max(1, Math.round(maxZ * 10) / 10);
  const ox = hasBounds ? minX : 0;
  const oy = hasBounds ? minY : 0;

  // Downsample preview segments to ~320 max for buttery-smooth SVG rendering
  const step = Math.max(1, Math.floor(rawSegments.length / 320));
  const previewSegments: Array<[number, number, number, number]> = [];
  for (let i = 0; i < rawSegments.length; i += step) {
    const [x1, y1, x2, y2] = rawSegments[i];
    if (x1 >= ox - 1 && x2 >= ox - 1 && y1 >= oy - 1 && y2 >= oy - 1) {
      previewSegments.push([
        Math.max(0, x1 - ox),
        Math.max(0, y1 - oy),
        Math.max(0, x2 - ox),
        Math.max(0, y2 - oy),
      ]);
    }
  }

  // Compute filament length (m) & weight (g) using 1.75mm cross-section (2.4053 mm²)
  // Prefer slicer comment when present, fall back to exact integrated E-axis extrusion length.
  const crossSectionMm2 = Math.PI * (1.75 / 2) * (1.75 / 2);
  const effectiveMm =
    filamentMmComment !== null && filamentMmComment > 0
      ? filamentMmComment
      : totalExtrudedMm > 0
        ? totalExtrudedMm
        : filamentGrams !== null
          ? ((filamentGrams / filamentDensity) * 1000) / crossSectionMm2
          : 0;
  const computedGrams =
    filamentGrams !== null
      ? filamentGrams
      : Math.round(((effectiveMm * crossSectionMm2) / 1000) * filamentDensity * 10) / 10;
  const computedMeters = Math.round((effectiveMm / 1000) * 100) / 100;

  return {
    id,
    filename,
    rawText: text,
    widthMm,
    depthMm,
    heightMm,
    minX: ox,
    minY: oy,
    layerCount,
    maxNozzleTemp,
    maxBedTemp,
    estimatedSec,
    filamentGrams: computedGrams,
    filamentMeters: computedMeters,
    previewSegments,
  };
}

/**
 * Center-balanced 2D shelf bin-packer for real uploaded `.gcode` models.
 * Packs largest footprints first with configurable thermal edge margin & inter-part spacing,
 * supports automatic 90° rotation if needed, and centers each packed cluster on the heated bed.
 */
export function packGcodeModelsOntoPlates(
  inputs: GcodePackInput[],
  plateWidthMm: number,
  plateDepthMm: number,
  opts?: { marginMm?: number; gapMm?: number; separateByTemp?: boolean },
): GcodePackResult {
  const marginMm = Math.max(5, Math.min(40, opts?.marginMm ?? 15));
  const gapMm = Math.max(4, Math.min(40, opts?.gapMm ?? 18));
  const separateByTemp = opts?.separateByTemp !== false;
  const usableW = Math.max(40, plateWidthMm - marginMm * 2);
  const usableD = Math.max(40, plateDepthMm - marginMm * 2);

  const oversized: GcodePackResult['oversized'] = [];
  const units: Array<{ model: InspectedGcodeModel; copyIndex: number }> = [];

  for (const entry of inputs) {
    if (!entry.enabled || entry.quantity <= 0) continue;
    const { model } = entry;
    const fitsNormal = model.widthMm <= usableW && model.depthMm <= usableD;
    const fitsRotated = model.depthMm <= usableW && model.widthMm <= usableD;
    if (!fitsNormal && !fitsRotated) {
      oversized.push({
        modelId: model.id,
        filename: model.filename,
        widthMm: model.widthMm,
        depthMm: model.depthMm,
      });
      continue;
    }
    const qty = Math.min(20, Math.max(1, entry.quantity));
    for (let c = 1; c <= qty; c++) {
      units.push({ model, copyIndex: c });
    }
  }

  // Group units into compatible thermal buckets (Δnozzle <= 15°C AND Δbed <= 15°C)
  // so incompatible materials (e.g. PLA 210°/60° vs PETG 250°/80°) NEVER corrupt each other on 1 plate.
  interface ThermalBucket {
    refNozzle: number;
    refBed: number;
    units: Array<{ model: InspectedGcodeModel; copyIndex: number }>;
  }
  const buckets: ThermalBucket[] = [];
  for (const u of units) {
    const n = u.model.maxNozzleTemp;
    const b = u.model.maxBedTemp;
    let target = separateByTemp
      ? buckets.find(
          (bk) =>
            (n === 0 || bk.refNozzle === 0 || Math.abs(bk.refNozzle - n) <= 15) &&
            (b === 0 || bk.refBed === 0 || Math.abs(bk.refBed - b) <= 15),
        )
      : buckets[0];
    if (!target) {
      target = { refNozzle: n, refBed: b, units: [] };
      buckets.push(target);
    }
    target.units.push(u);
  }

  interface Shelf {
    y: number;
    height: number;
    cursorX: number;
  }
  interface OpenPlate {
    shelves: Shelf[];
    usedY: number;
    refNozzle: number;
    refBed: number;
    items: PackedGcodePlacement[];
  }

  const allOpenPlates: OpenPlate[] = [];

  const tryPlaceOnPlate = (plate: OpenPlate, model: InspectedGcodeModel, copyIndex: number): boolean => {
    const orientations: Array<{ w: number; d: number; rotated: boolean }> = [
      { w: model.widthMm, d: model.depthMm, rotated: false },
    ];
    if (Math.abs(model.widthMm - model.depthMm) > 1) {
      orientations.push({ w: model.depthMm, d: model.widthMm, rotated: true });
    }

    // 1. Try existing shelves first
    for (const shelf of plate.shelves) {
      for (const ori of orientations) {
        if (ori.d <= shelf.height && shelf.cursorX + ori.w <= usableW) {
          const placedSegs = ori.rotated
            ? model.previewSegments.map(
                ([x1, y1, x2, y2]) => [y1, x1, y2, x2] as [number, number, number, number],
              )
            : model.previewSegments;
          plate.items.push({
            modelId: model.id,
            filename: model.filename,
            copyIndex,
            xMm: shelf.cursorX,
            yMm: shelf.y,
            widthMm: ori.w,
            depthMm: ori.d,
            heightMm: model.heightMm,
            rotated: ori.rotated,
            estimatedSec: model.estimatedSec,
            filamentGrams: model.filamentGrams,
            filamentMeters: model.filamentMeters,
            previewSegments: placedSegs,
          });
          shelf.cursorX += ori.w + gapMm;
          return true;
        }
      }
    }

    // 2. Open a new shelf if vertical room remains
    for (const ori of orientations) {
      const nextY = plate.shelves.length === 0 ? 0 : plate.usedY + gapMm;
      if (ori.w <= usableW && nextY + ori.d <= usableD) {
        const placedSegs = ori.rotated
          ? model.previewSegments.map(
              ([x1, y1, x2, y2]) => [y1, x1, y2, x2] as [number, number, number, number],
            )
          : model.previewSegments;
        plate.shelves.push({ y: nextY, height: ori.d, cursorX: ori.w + gapMm });
        plate.usedY = nextY + ori.d;
        plate.items.push({
          modelId: model.id,
          filename: model.filename,
          copyIndex,
          xMm: 0,
          yMm: nextY,
          widthMm: ori.w,
          depthMm: ori.d,
          heightMm: model.heightMm,
          rotated: ori.rotated,
          estimatedSec: model.estimatedSec,
          filamentGrams: model.filamentGrams,
          filamentMeters: model.filamentMeters,
          previewSegments: placedSegs,
        });
        return true;
      }
    }

    return false;
  };

  for (const bucket of buckets) {
    bucket.units.sort(
      (a, b) =>
        b.model.widthMm * b.model.depthMm - a.model.widthMm * a.model.depthMm ||
        b.model.depthMm - a.model.depthMm,
    );
    const bucketPlates: OpenPlate[] = [];
    for (const unit of bucket.units) {
      let placed = false;
      for (const p of bucketPlates) {
        if (tryPlaceOnPlate(p, unit.model, unit.copyIndex)) {
          placed = true;
          break;
        }
      }
      if (!placed) {
        const fresh: OpenPlate = {
          shelves: [],
          usedY: 0,
          refNozzle: bucket.refNozzle,
          refBed: bucket.refBed,
          items: [],
        };
        tryPlaceOnPlate(fresh, unit.model, unit.copyIndex);
        if (fresh.items.length > 0) bucketPlates.push(fresh);
      }
    }
    allOpenPlates.push(...bucketPlates);
  }

  // Center-balance every plate's packed cluster onto the heated bed sweet spot
  const plates: PackedGcodePlate[] = allOpenPlates.map((p, idx) => {
    let clusterMaxX = 0;
    let clusterMaxY = 0;
    let usedArea = 0;
    let totalGrams = 0;
    let totalMeters = 0;
    let rawSumSec = 0;
    let maxPartSec = 0;

    for (const it of p.items) {
      if (it.xMm + it.widthMm > clusterMaxX) clusterMaxX = it.xMm + it.widthMm;
      if (it.yMm + it.depthMm > clusterMaxY) clusterMaxY = it.yMm + it.depthMm;
      usedArea += it.widthMm * it.depthMm;
      totalGrams += it.filamentGrams;
      totalMeters += it.filamentMeters;
      const sec = it.estimatedSec ?? 0;
      rawSumSec += sec;
      if (sec > maxPartSec) maxPartSec = sec;
    }

    // Deduct duplicated heat-up/auto-leveling overhead (~4m per extra part)
    const savedOverheadSec = Math.max(0, (p.items.length - 1) * 240);
    const totalEstimatedSec = rawSumSec > 0 ? Math.max(maxPartSec, rawSumSec - savedOverheadSec) : 0;

    const shiftX = Math.max(marginMm, (plateWidthMm - clusterMaxX) / 2);
    const shiftY = Math.max(marginMm, (plateDepthMm - clusterMaxY) / 2);

    const centeredItems = p.items.map((it) => ({
      ...it,
      xMm: Math.round((it.xMm + shiftX) * 10) / 10,
      yMm: Math.round((it.yMm + shiftY) * 10) / 10,
    }));

    const usableArea = usableW * usableD;
    return {
      plateIndex: idx + 1,
      plateWidthMm,
      plateDepthMm,
      marginMm,
      utilizationPercent: Math.min(100, Math.round((usedArea / usableArea) * 100)),
      totalGrams: Math.round(totalGrams * 10) / 10,
      totalMeters: Math.round(totalMeters * 100) / 100,
      totalEstimatedSec,
      targetNozzleTemp: p.refNozzle,
      targetBedTemp: p.refBed,
      items: centeredItems,
    };
  });

  return { plates, oversized };
}
