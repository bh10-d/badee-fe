export interface StlParseResult {
  kind: 'stl';
  positions: Float32Array;
  triangleCount: number;
  sizeMm: { x: number; y: number; z: number };
  volumeCm3: number;
  estimatedPlaGrams: number;
}

export interface GcodeFeatureRole {
  id: number;
  label: string;
  color: string;
  rgb: [number, number, number];
}

/** Authentic OrcaSlicer / Anycubic Slicer Next / ElegooSlicer GCodeViewer feature palette */
export const GCODE_FEATURE_ROLES: GcodeFeatureRole[] = [
  { id: 0, label: 'Outer wall', color: '#ff8a3d', rgb: [1.0, 0.54, 0.24] },
  { id: 1, label: 'Inner wall', color: '#ffd447', rgb: [1.0, 0.83, 0.28] },
  { id: 2, label: 'Overhang wall', color: '#3b82f6', rgb: [0.23, 0.51, 0.96] },
  { id: 3, label: 'Sparse infill', color: '#ef4444', rgb: [0.94, 0.27, 0.27] },
  { id: 4, label: 'Internal solid infill', color: '#a855f7', rgb: [0.66, 0.33, 0.97] },
  { id: 5, label: 'Top surface', color: '#f43f5e', rgb: [0.96, 0.25, 0.37] },
  { id: 6, label: 'Bottom surface', color: '#06b6d4', rgb: [0.02, 0.71, 0.83] },
  { id: 7, label: 'Bridge', color: '#38bdf8', rgb: [0.22, 0.74, 0.97] },
  { id: 8, label: 'Internal Bridge', color: '#0284c7', rgb: [0.01, 0.52, 0.78] },
  { id: 9, label: 'Gap infill', color: '#e5e7eb', rgb: [0.9, 0.91, 0.92] },
  { id: 10, label: 'Support', color: '#22c55e', rgb: [0.13, 0.77, 0.37] },
  { id: 11, label: 'Support interface', color: '#15803d', rgb: [0.08, 0.5, 0.24] },
  { id: 12, label: 'Brim / Skirt', color: '#14b8a6', rgb: [0.08, 0.72, 0.65] },
  { id: 13, label: 'Other', color: '#60a5fa', rgb: [0.38, 0.65, 0.98] },
];

export const GCODE_OTHER_ROLE_ID = GCODE_FEATURE_ROLES.length - 1;

export interface GcodeFeatureStat {
  roleId: number;
  label: string;
  color: string;
  segments: number;
  lengthMm: number;
  filamentMeters: number;
  filamentGrams: number;
  estimatedSec: number;
  percent: number;
}

export interface GcodeExcludeObject {
  id: number;
  name: string;
  centerMm: [number, number];
  bboxMm?: [number, number, number, number];
}

export interface GcodeParseResult {
  kind: 'gcode';
  /** Flat XYZ vertex pairs per layer (6 floats per line segment). */
  layers: Float32Array[];
  /** Per-layer Z height in mm */
  layerZ: number[];
  /** Per-layer true ΔZ layer height in mm */
  layerHeights: number[];
  /** Per-layer estimated duration in seconds */
  layerTimesSec: number[];
  /** Per-layer role ID per segment (1 byte per segment) */
  layerRoleIds: Uint8Array[];
  /** Per-layer extruder/tool index (0..15) per segment */
  layerToolIds: Uint8Array[];
  /** Per-layer feedrate in mm/s per segment */
  layerSpeeds: Float32Array[];
  /** Per-layer true volumetric flow (mm³/s) per segment */
  layerFlows: Float32Array[];
  /** Per-layer true nozzle target temperature (°C) per segment */
  layerTemps: Uint16Array[];
  /** Per-layer true part cooling fan speed (0..100%) per segment */
  layerFans: Uint8Array[];
  /** Per-layer true physical extrusion width in mm (`;WIDTH:`) per segment */
  layerWidths?: Float32Array[];
  /** Per-layer travel moves (6 floats per travel line segment) */
  travelLayers: Float32Array[];
  /** Per-layer outer-wall seam positions (3 floats per point) */
  seamPoints: Float32Array[];
  /** Per-layer retraction positions (3 floats per point) */
  retractionPoints: Float32Array[];
  /** Per-layer toolchange positions (3 floats per point) */
  toolchangePoints: Float32Array[];
  /** Line number ranges in the raw G-code text for each layer */
  layerLineRanges: Array<{ startLine: number; endLine: number }>;
  /** Breakdown per feature type matching OrcaSlicer / Anycubic Slicer Next Line Type legend */
  featureStats: GcodeFeatureStat[];
  /** Per-tool filament usage (T0..T15) */
  filamentUsage: Array<{ toolId: number; filamentMeters: number; filamentGrams: number }>;
  /** Non-extrusion travel time & share */
  travelStat: { estimatedSec: number; percent: number };
  /** Min/Max extrusion speed (mm/s) */
  speedRangeMmS: { min: number; max: number };
  /** True physical min/max ranges for heatmap color schemes */
  metricRanges: {
    flowMm3S: { min: number; max: number };
    tempC: { min: number; max: number };
    layerHeightMm: { min: number; max: number };
    layerTimeSec: { min: number; max: number };
  };
  /** Full-resolution flag indicating whether each layer contains object extrusions */
  layerHasObject?: boolean[];
  /** Full-resolution top-surface stats per layer (pre-decimation) */
  layerTopSurfaceFull?: Array<{ segs: number; shortSegs: number; lenSum: number }>;
  objectLayerCount?: number;
  supportOnlyLayerCount?: number;
  /** Objects defined in G-code for Skip Objects mid-print */
  excludeObjects: GcodeExcludeObject[];
  totalSegments: number;
  sizeMm: { x: number; y: number; z: number };
  completeBoundsSizeMm?: { x: number; y: number; z: number };
  truncated: boolean;
}

const PLA_DENSITY_G_CM3 = 1.24;

function mapCommentToRoleId(typeText: string): number {
  const t = typeText.toLowerCase().trim();
  if (t.includes('external perimeter') || t.includes('outer wall')) return 0;
  if (t.includes('overhang')) return 2;
  if (t.includes('inner wall') || t.includes('perimeter')) return 1;
  if (t.includes('support') && t.includes('interface')) return 11;
  if (t.includes('support')) return 10;
  if (t.includes('internal') && t.includes('bridge')) return 8;
  if (t.includes('bridge')) return 7;
  if (t.includes('gap')) return 9;
  if (t.includes('top solid') || t.includes('top surface') || t.includes('ironing')) return 5;
  if (t.includes('bottom surface') || t.includes('bottom solid')) return 6;
  if (t.includes('solid infill')) return 4;
  if (t.includes('infill') || t.includes('sparse')) return 3;
  if (t.includes('skirt') || t.includes('brim') || t.includes('prime') || t.includes('wipe tower')) return 12;
  return GCODE_OTHER_ROLE_ID;
}

function isBinaryStl(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 84) return false;
  const view = new DataView(buffer);
  const triCount = view.getUint32(80, true);
  return 84 + triCount * 50 === buffer.byteLength;
}

/**
 * Parses Binary or ASCII `.stl` into a single flat Float32Array (centered on X/Y, resting on Z=0),
 * computes exact bounding box (mm) and signed-tetrahedron mesh volume (cm³).
 */
export function parseStlBuffer(buffer: ArrayBuffer, maxTriangles: number): StlParseResult {
  let rawPositions: Float32Array;
  let triangleCount = 0;

  if (isBinaryStl(buffer)) {
    const view = new DataView(buffer);
    triangleCount = view.getUint32(80, true);
    if (triangleCount > maxTriangles) {
      throw new Error(
        `Model has ${triangleCount.toLocaleString()} triangles, exceeding your GPU tier limit (${maxTriangles.toLocaleString()}). Switch GPU Quality higher or use a lighter mesh.`,
      );
    }
    rawPositions = new Float32Array(triangleCount * 9);
    let offset = 84;
    let out = 0;
    for (let i = 0; i < triangleCount; i++) {
      offset += 12; // skip normal
      for (let v = 0; v < 9; v++) {
        rawPositions[out++] = view.getFloat32(offset, true);
        offset += 4;
      }
      offset += 2; // attribute byte count
    }
  } else {
    const text = new TextDecoder().decode(buffer);
    const matches = text.matchAll(
      /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g,
    );
    const coords: number[] = [];
    for (const m of matches) {
      coords.push(Number(m[1]), Number(m[2]), Number(m[3]));
      if (coords.length / 9 > maxTriangles) {
        throw new Error(
          `ASCII STL exceeds your GPU tier limit (${maxTriangles.toLocaleString()} triangles).`,
        );
      }
    }
    triangleCount = Math.floor(coords.length / 9);
    rawPositions = new Float32Array(coords.slice(0, triangleCount * 9));
  }

  if (triangleCount === 0) {
    throw new Error('No triangles found in STL file');
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let signedVolMm3 = 0;

  for (let i = 0; i < rawPositions.length; i += 9) {
    const x1 = rawPositions[i];
    const y1 = rawPositions[i + 1];
    const z1 = rawPositions[i + 2];
    const x2 = rawPositions[i + 3];
    const y2 = rawPositions[i + 4];
    const z2 = rawPositions[i + 5];
    const x3 = rawPositions[i + 6];
    const y3 = rawPositions[i + 7];
    const z3 = rawPositions[i + 8];

    minX = Math.min(minX, x1, x2, x3);
    maxX = Math.max(maxX, x1, x2, x3);
    minY = Math.min(minY, y1, y2, y3);
    maxY = Math.max(maxY, y1, y2, y3);
    minZ = Math.min(minZ, z1, z2, z3);
    maxZ = Math.max(maxZ, z1, z2, z3);

    signedVolMm3 += (x1 * (y2 * z3 - y3 * z2) - y1 * (x2 * z3 - x3 * z2) + z1 * (x2 * y3 - x3 * y2)) / 6;
  }

  // Center on build plate X/Y and sit flush on Z = 0
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  for (let i = 0; i < rawPositions.length; i += 3) {
    rawPositions[i] -= cx;
    rawPositions[i + 1] -= cy;
    rawPositions[i + 2] -= minZ;
  }

  const volumeCm3 = Math.abs(signedVolMm3) / 1000;
  return {
    kind: 'stl',
    positions: rawPositions,
    triangleCount,
    sizeMm: {
      x: Math.round((maxX - minX) * 10) / 10,
      y: Math.round((maxY - minY) * 10) / 10,
      z: Math.round((maxZ - minZ) * 10) / 10,
    },
    volumeCm3: Math.round(volumeCm3 * 100) / 100,
    estimatedPlaGrams: Math.max(1, Math.round(volumeCm3 * 0.38 * PLA_DENSITY_G_CM3 * 10) / 10),
  };
}

/**
 * Parses `.gcode` extrusion & travel moves into compact per-layer Float32Arrays
 * with per-segment feature role (`;TYPE:...`), feedrate (mm/s), Z height, and line ranges.
 */
export function parseGcodeText(text: string, maxSegments: number): GcodeParseResult {
  const lines = text.split(/\r?\n/);

  // Fast pre-count splitting visible shell moves (Outer/Inner/Overhang wall, Top/Bottom surface)
  // vs Support/Infill moves so Support/Infill are coalesced FIRST and visible curved walls stay
  // 100% lossless whenever shell moves alone fit inside the GPU budget.
  let estimatedExtrudeMoves = 0;
  let estimatedShellMoves = 0;
  let preRoleId = 9;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith(';TYPE:')) {
      preRoleId = mapCommentToRoleId(l.slice(6));
      continue;
    }
    if (
      (l.startsWith('G1 ') || l.startsWith('G0 ')) &&
      l.includes(' E') &&
      (l.includes(' X') || l.includes(' Y'))
    ) {
      estimatedExtrudeMoves++;
      if (preRoleId === 0 || preRoleId === 1 || preRoleId === 2 || preRoleId === 5 || preRoleId === 6) {
        estimatedShellMoves++;
      }
    }
  }
  const safeMaxSegments = Math.max(100, maxSegments);
  const needsVisualDecimation = estimatedExtrudeMoves > safeMaxSegments;
  const decimationRatio = needsVisualDecimation ? estimatedExtrudeMoves / safeMaxSegments : 1;
  // Coalesce Support & Infill aggressively first; keep Shell (Outer/Inner/Top) 100% lossless
  // unless shell moves alone exceed 90% of GPU budget.
  const nonShellMinSegMm = needsVisualDecimation
    ? Math.min(2.2, Math.max(0.45, (decimationRatio - 1) * 1.1 + 0.5))
    : 0;
  const shellMinSegMm =
    estimatedShellMoves > safeMaxSegments * 0.9
      ? Math.min(1.2, Math.max(0.22, (estimatedShellMoves / safeMaxSegments - 0.9) * 0.65 + 0.22))
      : 0;
  const hardSegmentCap = Math.round(safeMaxSegments * 1.25);

  const layerBuckets: number[][] = [];
  const layerRoles: number[][] = [];
  const layerTools: number[][] = [];
  const layerSpeedsRaw: number[][] = [];
  const layerFlowsRaw: number[][] = [];
  const layerTempsRaw: number[][] = [];
  const layerFansRaw: number[][] = [];
  const layerWidthsRaw: number[][] = [];
  const travelBuckets: number[][] = [];
  const seamBuckets: number[][] = [];
  const retractBuckets: number[][] = [];
  const toolchangeBuckets: number[][] = [];
  const layerZ: number[] = [];
  const layerTimesSec: number[] = [];
  const layerLineRanges: Array<{ startLine: number; endLine: number }> = [];

  let currentBucket: number[] = [];
  let currentRoles: number[] = [];
  let currentTools: number[] = [];
  let currentSpeeds: number[] = [];
  let currentFlows: number[] = [];
  let currentTemps: number[] = [];
  let currentFans: number[] = [];
  let currentWidths: number[] = [];
  let currentTravel: number[] = [];
  let currentSeams: number[] = [];
  let currentRetracts: number[] = [];
  let currentToolchanges: number[] = [];
  let pendingToolchanges: number[] = [];
  let currentLayerSec = 0;
  let currentStartLine = 0;

  let x = 0;
  let y = 0;
  let z = 0;
  let offsetX = 0;
  let offsetY = 0;
  let offsetZ = 0;
  let e = 0;
  let retractDebt = 0;
  let feedMmS = 60;
  let currentRoleId = GCODE_OTHER_ROLE_ID; // Default untyped = Other/Purge (NEVER Gap infill!)
  let currentToolId = 0;
  let currentTempC = 210;
  let currentFanPct = 0;
  let currentWidthMm = 0.42;
  let wasExtruding = false;
  let absPos = true;
  let absE = true;
  let lastLayerZ = -1;
  let totalSegments = 0;
  let rawExtrudeIndex = 0;
  let truncated = needsVisualDecimation;
  let seenLayerChangeMarker = false;
  let pendingMarkerZ: number | null = null;
  let currentLayerHasObj = false;
  let currentLayerHasSup = false;
  let currentLayerTopSegs = 0;
  let currentLayerTopShortSegs = 0;
  let currentLayerTopLenSum = 0;
  const layerHasObject: boolean[] = [];
  const layerTopSurfaceFull: Array<{ segs: number; shortSegs: number; lenSum: number }> = [];
  let objectLayerCount = 0;
  let supportOnlyLayerCount = 0;

  // Pending polyline segment for geometry-preserving micro-segment coalescing when over GPU budget
  let pendActive = false;
  let pendX0 = 0;
  let pendY0 = 0;
  let pendZ = 0;
  let pendX1 = 0;
  let pendY1 = 0;
  let pendLen = 0;
  let pendRole = 9;
  let pendTool = 0;
  let pendSpeed = 60;
  let pendFlow = 5;
  let pendTemp = 210;
  let pendFan = 0;
  let pendWidth = 0.42;

  const pushVisualSegment = (
    sx0: number,
    sy0: number,
    sz: number,
    sx1: number,
    sy1: number,
    sz1: number,
    roleId: number,
    toolId: number,
    spd: number,
    flw: number,
    tmp: number,
    fan: number,
    wid: number,
  ) => {
    // Under extreme >1.25x hard budget, thin only non-silhouette internal/support segments;
    // NEVER drop Outer Wall (role 0), Inner Wall (role 1), Overhang (role 2), or Top Surface (role 5)!
    if (totalSegments >= hardSegmentCap && roleId !== 0 && roleId !== 1 && roleId !== 2 && roleId !== 5) {
      truncated = true;
      if ((rawExtrudeIndex & 1) === 1) return;
    }
    currentBucket.push(sx0, sy0, sz, sx1, sy1, sz1);
    currentRoles.push(roleId);
    currentTools.push(toolId);
    currentSpeeds.push(spd);
    currentFlows.push(flw);
    currentTemps.push(tmp);
    currentFans.push(fan);
    currentWidths.push(wid);
    totalSegments++;
  };

  const flushPending = () => {
    if (!pendActive) return;
    pushVisualSegment(
      pendX0,
      pendY0,
      pendZ,
      pendX1,
      pendY1,
      pendZ,
      pendRole,
      pendTool,
      pendSpeed,
      pendFlow,
      pendTemp,
      pendFan,
      pendWidth,
    );
    pendActive = false;
  };

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let maxZ = 0;
  let objMinX = Infinity;
  let objMaxX = -Infinity;
  let objMinY = Infinity;
  let objMaxY = -Infinity;
  let objMaxZ = 0;
  let minSpeed = Infinity;
  let maxSpeed = 0;
  let minFlow = Infinity;
  let maxFlow = 0;
  let minTemp = Infinity;
  let maxTemp = 0;

  // Read effective filament density & diameter from G-code header/footer metadata
  const tailMetaSample = text.length > 131072 ? text.slice(-131072) : text;
  const densMatch =
    /;\s*filament_density\s*=\s*([0-9.]+)/i.exec(tailMetaSample) ??
    /;\s*filament_density\s*=\s*([0-9.]+)/i.exec(text.slice(0, 65536));
  const diaMatch =
    /;\s*filament_diameter\s*=\s*([0-9.]+)/i.exec(tailMetaSample) ??
    /;\s*filament_diameter\s*=\s*([0-9.]+)/i.exec(text.slice(0, 65536));
  const effDensity =
    densMatch && Number(densMatch[1]) > 0.5 && Number(densMatch[1]) < 5
      ? Number(densMatch[1])
      : PLA_DENSITY_G_CM3;
  const effDiameter =
    diaMatch && Number(diaMatch[1]) > 0.5 && Number(diaMatch[1]) < 4 ? Number(diaMatch[1]) : 1.75;
  const FILAMENT_AREA_MM2 = Math.PI * (effDiameter / 2) * (effDiameter / 2);
  const EFF_FILAMENT_G_PER_MM = FILAMENT_AREA_MM2 * (effDensity / 1000);
  const toolFilamentMm = new Map<number, number>();
  const excludeObjects: GcodeExcludeObject[] = [];
  const seenExcludeIds = new Set<string>();

  const roleAcc = GCODE_FEATURE_ROLES.map((r) => ({
    roleId: r.id,
    label: r.label,
    color: r.color,
    segments: 0,
    lengthMm: 0,
    filamentMm: 0,
    estimatedSec: 0,
  }));
  let travelSec = 0;

  const flushLayer = (endLine: number) => {
    flushPending();
    if (currentBucket.length > 0) {
      layerBuckets.push(currentBucket);
      layerRoles.push(currentRoles);
      layerTools.push(currentTools);
      layerSpeedsRaw.push(currentSpeeds);
      layerFlowsRaw.push(currentFlows);
      layerTempsRaw.push(currentTemps);
      layerFansRaw.push(currentFans);
      layerWidthsRaw.push(currentWidths);
      travelBuckets.push(currentTravel);
      seamBuckets.push(currentSeams);
      retractBuckets.push(currentRetracts);
      toolchangeBuckets.push(currentToolchanges);
      layerZ.push(Math.round(Math.max(0, lastLayerZ) * 100) / 100);
      layerTimesSec.push(Math.round(currentLayerSec * 10) / 10);
      layerHasObject.push(currentLayerHasObj);
      layerTopSurfaceFull.push({
        segs: currentLayerTopSegs,
        shortSegs: currentLayerTopShortSegs,
        lenSum: Math.round(currentLayerTopLenSum * 100) / 100,
      });
      if (currentLayerHasObj) objectLayerCount++;
      else if (currentLayerHasSup) supportOnlyLayerCount++;
      layerLineRanges.push({ startLine: currentStartLine, endLine });
    }
  };

  const resetLayerState = (startLine: number, nextZ: number) => {
    currentBucket = [];
    currentRoles = [];
    currentTools = [];
    currentSpeeds = [];
    currentFlows = [];
    currentTemps = [];
    currentFans = [];
    currentWidths = [];
    currentTravel = [];
    currentSeams = [];
    currentRetracts = [];
    currentToolchanges = pendingToolchanges;
    pendingToolchanges = [];
    currentLayerSec = 0;
    currentLayerHasObj = false;
    currentLayerHasSup = false;
    currentLayerTopSegs = 0;
    currentLayerTopShortSegs = 0;
    currentLayerTopLenSum = 0;
    currentStartLine = startLine;
    lastLayerZ = nextZ;
    wasExtruding = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const fullLine = lines[i];
    const semiIdx = fullLine.indexOf(';');
    if (semiIdx !== -1) {
      const comment = fullLine.slice(semiIdx + 1).trim();
      if (comment.startsWith('LAYER_CHANGE')) {
        seenLayerChangeMarker = true;
        pendingMarkerZ = null;
        flushLayer(i - 1);
        resetLayerState(i, Math.max(0, z));
      } else if (comment.startsWith('Z:') && seenLayerChangeMarker && pendingMarkerZ === null) {
        const mz = Number(comment.slice(2).trim());
        if (Number.isFinite(mz) && mz >= 0) {
          pendingMarkerZ = mz;
          lastLayerZ = mz;
        }
      } else if (comment.startsWith('TYPE:')) {
        currentRoleId = mapCommentToRoleId(comment.slice(5));
      } else if (comment.startsWith('FEATURE:')) {
        currentRoleId = mapCommentToRoleId(comment.slice(8));
      } else if (comment.startsWith('WIDTH:')) {
        const w = Number.parseFloat(comment.slice(6));
        if (Number.isFinite(w) && w >= 0.14 && w <= 1.2) {
          currentWidthMm = w;
        }
      } else if (comment.startsWith('printing object ')) {
        const mObj = /printing object\s+(.+?)\s+id:(\d+)/i.exec(comment);
        if (mObj && !seenExcludeIds.has(mObj[2])) {
          seenExcludeIds.add(mObj[2]);
          excludeObjects.push({
            id: Number(mObj[2]),
            name: mObj[1].trim(),
            centerMm: [Math.round(x * 10) / 10, Math.round(y * 10) / 10],
          });
        }
      }
    }

    const raw = (semiIdx === -1 ? fullLine : fullLine.slice(0, semiIdx)).trim();
    if (!raw) continue;

    if (raw.startsWith('EXCLUDE_OBJECT_DEFINE')) {
      const mName = /NAME=([^\s]+)/i.exec(raw);
      const mCenter = /CENTER=([-+]?\d*\.?\d+),([-+]?\d*\.?\d+)/i.exec(raw);
      const mPoly = /POLYGON=\[\[(.+)\]\]/i.exec(raw);
      const name = mName ? mName[1] : `Object_${excludeObjects.length + 1}`;
      if (!seenExcludeIds.has(name)) {
        seenExcludeIds.add(name);
        let bboxMm: [number, number, number, number] | undefined;
        if (mPoly) {
          const pts = Array.from(mPoly[1].matchAll(/([-+]?\d*\.?\d+),([-+]?\d*\.?\d+)/g)).map((m) => [
            Number(m[1]),
            Number(m[2]),
          ]);
          if (pts.length > 0) {
            const xs = pts.map((p) => p[0]);
            const ys = pts.map((p) => p[1]);
            bboxMm = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
          }
        }
        excludeObjects.push({
          id: 101 + excludeObjects.length,
          name,
          centerMm: mCenter ? [Number(mCenter[1]), Number(mCenter[2])] : [128, 128],
          bboxMm,
        });
      }
      continue;
    }

    // Track tool changes (T0..T15 or Bambu M620 S<n>A)
    const bambuToolMatch = /^M620\s+S(\d+)A?\b/i.exec(raw);
    if (/^T(\d+)$/i.test(raw) || bambuToolMatch) {
      const tIdx = parseInt(bambuToolMatch ? bambuToolMatch[1] : raw.slice(1), 10);
      if (tIdx >= 0 && tIdx < 16) {
        if (tIdx !== currentToolId && lastLayerZ >= 0) {
          if (z > lastLayerZ + 0.01) {
            if (pendingToolchanges.length < 300) pendingToolchanges.push(x, y, z);
          } else if (currentToolchanges.length < 300) {
            currentToolchanges.push(x, y, z);
          }
        }
        currentToolId = tIdx;
      }
      continue;
    }

    // Track nozzle temperature M104 / M109
    if (raw.startsWith('M104') || raw.startsWith('M109')) {
      const mS = /S(\d+(?:\.\d+)?)/i.exec(raw);
      if (mS) {
        const t = Math.round(Number(mS[1]));
        if (t >= 150 && t <= 350) currentTempC = t;
      }
      continue;
    }

    // Track cooling fan M106 / M107
    if (raw.startsWith('M106')) {
      const mP = /P(\d+)/i.exec(raw);
      if (!mP || mP[1] === '0' || mP[1] === '1') {
        const mS = /S(\d+(?:\.\d+)?)/i.exec(raw);
        if (mS) currentFanPct = Math.max(0, Math.min(100, Math.round((Number(mS[1]) / 255) * 100)));
      }
      continue;
    }
    if (raw.startsWith('M107')) {
      currentFanPct = 0;
      continue;
    }

    if (raw.startsWith('G90')) {
      absPos = true;
      continue;
    }
    if (raw.startsWith('G91')) {
      absPos = false;
      continue;
    }
    if (raw.startsWith('M82')) {
      absE = true;
      continue;
    }
    if (raw.startsWith('M83')) {
      absE = false;
      continue;
    }
    if (raw.startsWith('G92')) {
      const mX = /\bX([-+]?\d*\.?\d+)/i.exec(raw);
      const mY = /\bY([-+]?\d*\.?\d+)/i.exec(raw);
      const mZ = /\bZ([-+]?\d*\.?\d+)/i.exec(raw);
      const mE = /\bE([-+]?\d*\.?\d+)/i.exec(raw);
      if (mX) offsetX = x - Number(mX[1]);
      if (mY) offsetY = y - Number(mY[1]);
      if (mZ) offsetZ = z - Number(mZ[1]);
      if (mE) e = Number(mE[1]);
      continue;
    }

    const isLinear =
      raw.startsWith('G0 ') || raw.startsWith('G1 ') || raw.startsWith('G00 ') || raw.startsWith('G01 ');
    const isArc =
      raw.startsWith('G2 ') || raw.startsWith('G3 ') || raw.startsWith('G02 ') || raw.startsWith('G03 ');
    if (!isLinear && !isArc) continue;
    const isCw = raw.startsWith('G2 ') || raw.startsWith('G02 ');

    let nx = x;
    let ny = y;
    let nz = z;
    let ne = e;
    let hasE = false;
    let iOff = 0;
    let jOff = 0;

    const parts = raw.split(/\s+/);
    for (let p = 1; p < parts.length; p++) {
      const code = parts[p][0]?.toUpperCase();
      const val = Number(parts[p].slice(1));
      if (!Number.isFinite(val)) continue;
      if (code === 'X') nx = absPos ? val + offsetX : x + val;
      else if (code === 'Y') ny = absPos ? val + offsetY : y + val;
      else if (code === 'Z') nz = absPos ? val + offsetZ : z + val;
      else if (code === 'I') iOff = val;
      else if (code === 'J') jOff = val;
      else if (code === 'F' && val > 0) feedMmS = val / 60;
      else if (code === 'E') {
        hasE = true;
        ne = absE ? val : e + val;
      }
    }

    const dE = hasE ? ne - e : 0;
    let depositedE = 0;
    if (dE < 0) {
      retractDebt -= dE;
    } else if (dE > 0) {
      depositedE = Math.max(0, dE - retractDebt);
      retractDebt = Math.max(0, retractDebt - dE);
    }
    const movedXY = nx !== x || ny !== y;
    const arcRadius = isArc ? Math.hypot(iOff, jOff) : 0;
    const isFullCircle = isArc && !movedXY && arcRadius > 1e-6;
    const movedXYZ = movedXY || nz !== z || isFullCircle;
    const extruding = hasE && depositedE > 1e-6 && movedXYZ;

    // Retraction marker (negative dE)
    if (hasE && dE < -0.15 && lastLayerZ >= 0 && currentRetracts.length < 1800) {
      flushPending();
      currentRetracts.push(x, y, z);
    }

    if (extruding && isArc && arcRadius > 1e-6) {
      if (!seenLayerChangeMarker && nz > lastLayerZ + 0.01) {
        flushLayer(i - 1);
        resetLayerState(i, nz);
      } else if (lastLayerZ < 0) {
        lastLayerZ = nz;
      }
      if (!wasExtruding && currentRoleId === 0 && currentSeams.length < 900) {
        currentSeams.push(x, y, z);
      }
      wasExtruding = true;
      flushPending();

      const cx = x + iOff;
      const cy = y + jOff;
      const TWO_PI = Math.PI * 2;
      const a0 = Math.atan2(y - cy, x - cx);
      const a1 = Math.atan2(ny - cy, nx - cx);
      let sweep = isFullCircle ? TWO_PI : isCw ? ((a0 - a1) % TWO_PI + TWO_PI) % TWO_PI : ((a1 - a0) % TWO_PI + TWO_PI) % TWO_PI;
      if (sweep <= 1e-9) sweep = TWO_PI;
      const signedSweep = isCw ? -sweep : sweep;
      const arcLen = Math.hypot(arcRadius * sweep, nz - z);
      const dtSec = arcLen / Math.max(5, feedMmS);
      const flowMm3S = Math.min(45, (depositedE * FILAMENT_AREA_MM2) / Math.max(0.0005, dtSec));
      currentLayerSec += dtSec;
      if (currentRoleId <= 9) currentLayerHasObj = true;
      else if (currentRoleId === 10 || currentRoleId === 11) currentLayerHasSup = true;

      const stepAngle = Math.max(0.05, 2 * Math.acos(Math.max(-1, 1 - 0.05 / Math.max(0.06, arcRadius))));
      const steps = Math.max(4, Math.min(96, Math.ceil(sweep / stepAngle)));
      let px = x;
      let py = y;
      let pz = z;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const ang = a0 + signedSweep * t;
        const qx = s === steps ? nx : cx + Math.cos(ang) * arcRadius;
        const qy = s === steps ? ny : cy + Math.sin(ang) * arcRadius;
        const qz = z + (nz - z) * t;
        pushVisualSegment(
          px,
          py,
          pz,
          qx,
          qy,
          qz,
          currentRoleId,
          currentToolId,
          feedMmS,
          flowMm3S,
          currentTempC,
          currentFanPct,
          currentWidthMm,
        );
        minX = Math.min(minX, px, qx);
        maxX = Math.max(maxX, px, qx);
        minY = Math.min(minY, py, qy);
        maxY = Math.max(maxY, py, qy);
        maxZ = Math.max(maxZ, pz, qz);
        if (currentRoleId <= 9) {
          objMinX = Math.min(objMinX, px, qx);
          objMaxX = Math.max(objMaxX, px, qx);
          objMinY = Math.min(objMinY, py, qy);
          objMaxY = Math.max(objMaxY, py, qy);
          objMaxZ = Math.max(objMaxZ, pz, qz);
        }
        px = qx;
        py = qy;
        pz = qz;
      }
      rawExtrudeIndex++;
      x = nx;
      y = ny;
      z = nz;
      e = ne;
      continue;
    }

    if (extruding) {
      if (!seenLayerChangeMarker && nz > lastLayerZ + 0.01) {
        flushLayer(i - 1);
        resetLayerState(i, nz);
      } else if (lastLayerZ < 0) {
        lastLayerZ = nz;
      }
      // Seam detection: first extrusion start of an outer wall loop after travel/retract
      if (!wasExtruding && currentRoleId === 0 && currentSeams.length < 900) {
        currentSeams.push(x, y, z);
      }
      wasExtruding = true;

      const dist = Math.hypot(nx - x, ny - y, nz - z);
      const dtSec = dist / Math.max(5, feedMmS);
      const flowMm3S = Math.min(45, (depositedE * FILAMENT_AREA_MM2) / Math.max(0.0005, dtSec));
      currentLayerSec += dtSec;
      if (currentRoleId <= 9) {
        currentLayerHasObj = true;
        if (currentRoleId === 5) {
          currentLayerTopSegs++;
          currentLayerTopLenSum += dist;
          if (dist > 0.01 && dist < 2.5) currentLayerTopShortSegs++;
        }
      } else if (currentRoleId === 10 || currentRoleId === 11) {
        currentLayerHasSup = true;
      }
      rawExtrudeIndex++;

      const isShellRole =
        currentRoleId === 0 ||
        currentRoleId === 1 ||
        currentRoleId === 2 ||
        currentRoleId === 5 ||
        currentRoleId === 6;
      const segMinMm = isShellRole ? shellMinSegMm : nonShellMinSegMm;

      // Non-planar micro-segments must retain their Z profile through decimation.
      if (segMinMm <= 0 || nz !== z) {
        flushPending();
        pushVisualSegment(
          x,
          y,
          z,
          nx,
          ny,
          nz,
          currentRoleId,
          currentToolId,
          feedMmS,
          flowMm3S,
          currentTempC,
          currentFanPct,
          currentWidthMm,
        );
      } else {
        const canMerge =
          pendActive &&
          pendRole === currentRoleId &&
          pendTool === currentToolId &&
          pendZ === z &&
          Math.abs(pendWidth - currentWidthMm) <= 0.06 &&
          Math.hypot(x - pendX1, y - pendY1) <= 0.05;
        if (canMerge) {
          const nextLen = pendLen + dist;
          const chord = Math.hypot(nx - pendX0, ny - pendY0);
          // Flush before sharp turns so silhouettes and corners stay crisp
          if (nextLen > segMinMm && chord < nextLen * 0.94) {
            flushPending();
            pendActive = true;
            pendX0 = x;
            pendY0 = y;
            pendZ = nz;
            pendX1 = nx;
            pendY1 = ny;
            pendLen = dist;
            pendRole = currentRoleId;
            pendTool = currentToolId;
            pendSpeed = feedMmS;
            pendFlow = flowMm3S;
            pendTemp = currentTempC;
            pendFan = currentFanPct;
            pendWidth = currentWidthMm;
          } else {
            pendX1 = nx;
            pendY1 = ny;
            pendLen = nextLen;
            pendSpeed = feedMmS;
            pendFlow = flowMm3S;
            pendTemp = currentTempC;
            pendFan = currentFanPct;
            pendWidth = Math.max(pendWidth, currentWidthMm);
            if (chord >= segMinMm) {
              flushPending();
            }
          }
        } else {
          flushPending();
          if (dist >= segMinMm) {
            pushVisualSegment(
              x,
              y,
              nz,
              nx,
              ny,
              nz,
              currentRoleId,
              currentToolId,
              feedMmS,
              flowMm3S,
              currentTempC,
              currentFanPct,
              currentWidthMm,
            );
          } else {
            pendActive = true;
            pendX0 = x;
            pendY0 = y;
            pendZ = nz;
            pendX1 = nx;
            pendY1 = ny;
            pendLen = dist;
            pendRole = currentRoleId;
            pendTool = currentToolId;
            pendSpeed = feedMmS;
            pendFlow = flowMm3S;
            pendTemp = currentTempC;
            pendFan = currentFanPct;
            pendWidth = currentWidthMm;
          }
        }
      }

      const acc = roleAcc[currentRoleId] ?? roleAcc[GCODE_OTHER_ROLE_ID];
      acc.segments++;
      acc.lengthMm += dist;
      acc.filamentMm += dE;
      acc.estimatedSec += dtSec;
      toolFilamentMm.set(currentToolId, (toolFilamentMm.get(currentToolId) ?? 0) + dE);

      if (feedMmS < minSpeed) minSpeed = feedMmS;
      if (feedMmS > maxSpeed) maxSpeed = feedMmS;
      if (flowMm3S < minFlow) minFlow = flowMm3S;
      if (flowMm3S > maxFlow) maxFlow = flowMm3S;
      if (currentTempC < minTemp) minTemp = currentTempC;
      if (currentTempC > maxTemp) maxTemp = currentTempC;

      minX = Math.min(minX, x, nx);
      maxX = Math.max(maxX, x, nx);
      minY = Math.min(minY, y, ny);
      maxY = Math.max(maxY, y, ny);
      maxZ = Math.max(maxZ, z, nz);
      if (currentRoleId <= 9) {
        objMinX = Math.min(objMinX, x, nx);
        objMaxX = Math.max(objMaxX, x, nx);
        objMinY = Math.min(objMinY, y, ny);
        objMaxY = Math.max(objMaxY, y, ny);
        objMaxZ = Math.max(objMaxZ, z, nz);
      }
    } else if (movedXYZ && lastLayerZ >= 0) {
      flushPending();
      wasExtruding = false;
      const dtTravel = Math.hypot(nx - x, ny - y, nz - z) / Math.max(15, feedMmS);
      travelSec += dtTravel;
      currentLayerSec += dtTravel;
      if (currentTravel.length < 3000) {
        currentTravel.push(x, y, z, nx, ny, nz);
      }
    }

    x = nx;
    y = ny;
    z = nz;
    e = ne;
  }

  flushLayer(lines.length - 1);

  const layers = layerBuckets.map((b) => new Float32Array(b));
  const layerRoleIds = layerRoles.map((r) => new Uint8Array(r));
  const layerToolIds = layerTools.map((t) => new Uint8Array(t));
  const layerSpeeds = layerSpeedsRaw.map((s) => new Float32Array(s));
  const layerFlows = layerFlowsRaw.map((f) => new Float32Array(f));
  const layerTemps = layerTempsRaw.map((t) => new Uint16Array(t));
  const layerFans = layerFansRaw.map((f) => new Uint8Array(f));
  const layerWidths = layerWidthsRaw.map((w) => new Float32Array(w));
  const travelLayers = travelBuckets.map((t) => new Float32Array(t));
  const seamPoints = seamBuckets.map((s) => new Float32Array(s));
  const retractionPoints = retractBuckets.map((r) => new Float32Array(r));
  const toolchangePoints = toolchangeBuckets.map((tc) => new Float32Array(tc));

  const layerHeights = layerZ.map((lz, idx) => {
    const rawH = idx === 0 ? lz : lz - layerZ[idx - 1];
    return Math.round(Math.max(0.04, Math.min(0.6, rawH || 0.2)) * 1000) / 1000;
  });
  const lhMin = layerHeights.length > 0 ? Math.min(...layerHeights) : 0.08;
  const lhMax = layerHeights.length > 0 ? Math.max(...layerHeights) : 0.28;
  const ltMin = layerTimesSec.length > 0 ? Math.min(...layerTimesSec) : 1;
  const ltMax = layerTimesSec.length > 0 ? Math.max(...layerTimesSec) : 60;

  const filamentUsage = Array.from(toolFilamentMm.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([toolId, mm]) => ({
      toolId,
      filamentMeters: Math.round((mm / 1000) * 100) / 100,
      filamentGrams: Math.round(mm * EFF_FILAMENT_G_PER_MM * 100) / 100,
    }));

  const validObjBounds = Number.isFinite(objMinX) && Number.isFinite(objMaxX);
  const validBounds = Number.isFinite(minX) && Number.isFinite(maxX);
  const completeBoundsSizeMm = validBounds
    ? {
        x: Math.round((maxX - minX) * 10) / 10,
        y: Math.round((maxY - minY) * 10) / 10,
        z: Math.round(maxZ * 10) / 10,
      }
    : { x: 0, y: 0, z: 0 };

  const totalSec = roleAcc.reduce((s, r) => s + r.estimatedSec, 0) + travelSec || 1;
  const featureStats: GcodeFeatureStat[] = roleAcc
    .filter((r) => r.segments > 0)
    .map((r) => ({
      roleId: r.roleId,
      label: r.label,
      color: r.color,
      segments: r.segments,
      lengthMm: Math.round(r.lengthMm * 10) / 10,
      filamentMeters: Math.round((r.filamentMm / 1000) * 100) / 100,
      filamentGrams: Math.round(r.filamentMm * EFF_FILAMENT_G_PER_MM * 100) / 100,
      estimatedSec: Math.round(r.estimatedSec),
      percent: Math.round((r.estimatedSec / totalSec) * 1000) / 10,
    }));

  return {
    kind: 'gcode',
    layers,
    layerZ,
    layerHeights,
    layerTimesSec,
    layerHasObject,
    layerTopSurfaceFull,
    objectLayerCount,
    supportOnlyLayerCount,
    layerRoleIds,
    layerToolIds,
    layerSpeeds,
    layerFlows,
    layerTemps,
    layerFans,
    layerWidths,
    travelLayers,
    seamPoints,
    retractionPoints,
    toolchangePoints,
    layerLineRanges,
    featureStats,
    filamentUsage,
    travelStat: {
      estimatedSec: Math.round(travelSec),
      percent: Math.round((travelSec / totalSec) * 1000) / 10,
    },
    speedRangeMmS: {
      min: Number.isFinite(minSpeed) ? Math.round(minSpeed) : 30,
      max: maxSpeed > 0 ? Math.round(maxSpeed) : 200,
    },
    metricRanges: {
      flowMm3S: {
        min: Number.isFinite(minFlow) ? Math.round(minFlow * 10) / 10 : 1,
        max: maxFlow > 0 ? Math.round(maxFlow * 10) / 10 : 20,
      },
      tempC: {
        min: Number.isFinite(minTemp) ? minTemp : 190,
        max: maxTemp > 0 ? maxTemp : 230,
      },
      layerHeightMm: { min: lhMin, max: lhMax },
      layerTimeSec: { min: ltMin, max: ltMax },
    },
    excludeObjects,
    totalSegments,
    sizeMm: validObjBounds
      ? {
          x: Math.round((objMaxX - objMinX) * 10) / 10,
          y: Math.round((objMaxY - objMinY) * 10) / 10,
          z: Math.round(objMaxZ * 10) / 10,
        }
      : completeBoundsSizeMm,
    completeBoundsSizeMm,
    truncated,
  };
}
