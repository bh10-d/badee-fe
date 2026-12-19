export interface AdaptiveLayerParams {
  minLayerHeight: number;
  baseLayerHeight: number;
  maxLayerHeight: number;
  firstLayerHeight: number;
  objectHeightMm: number;
}

/**
 * Even-indexed entries are Z heights (mm), odd-indexed entries are layer heights (mm):
 * [z0, h0, z1, h1, ...] — exact format of BambuStudio / OrcaSlicer / Anycubic Slicer Next
 * `ModelObject::layer_height_profile`.
 */
export type LayerHeightProfile = number[];

const EPSILON = 1e-4;
const LAYER_HEIGHT_CHANGE_STEP = 0.04;

interface FaceZ {
  zMin: number;
  zMax: number;
  nCos: number; // |normal.z|
  nSin: number; // sqrt(nx^2 + ny^2)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Exact port of Vojtech's formula in `SlicingAdaptive.cpp::layer_height_from_slope`.
 */
function layerHeightFromSlope(face: FaceZ, maxSurfaceDeviation: number): number {
  const cap = maxSurfaceDeviation / 0.184;
  if (face.nCos <= 1e-5) return cap;
  const h = 1.44 * maxSurfaceDeviation * Math.sqrt(face.nSin / face.nCos);
  return Math.min(cap, h);
}

/**
 * Computes signed mesh volume in mm³ using the divergence theorem on triangle vertices.
 */
export function computeMeshVolumeMm3(
  positions: Float32Array,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1,
): number {
  const triCount = Math.floor(positions.length / 9);
  let sum6 = 0;
  for (let i = 0; i < triCount; i++) {
    const b = i * 9;
    const x0 = positions[b] * scaleX;
    const y0 = positions[b + 1] * scaleY;
    const z0 = positions[b + 2] * scaleZ;
    const x1 = positions[b + 3] * scaleX;
    const y1 = positions[b + 4] * scaleY;
    const z1 = positions[b + 5] * scaleZ;
    const x2 = positions[b + 6] * scaleX;
    const y2 = positions[b + 7] * scaleY;
    const z2 = positions[b + 8] * scaleZ;
    sum6 +=
      x0 * (y1 * z2 - y2 * z1) -
      y0 * (x1 * z2 - x2 * z1) +
      z0 * (x1 * y2 - x2 * y1);
  }
  return Math.abs(sum6) / 6;
}

/**
 * Port of `Slicing.cpp::layer_height_profile_adaptive` + `SlicingAdaptive.cpp::next_layer_height`.
 * `positions` are STL Z-up coordinates `[x0,y0,z0, x1,y1,z1, x2,y2,z2, ...]`.
 * `qualityFactor`: 0.00 = highest quality (finest layers) .. 1.00 = highest speed (coarsest layers).
 */
export function computeAdaptiveLayerProfile(
  positions: Float32Array,
  scaleZ: number,
  params: AdaptiveLayerParams,
  qualityFactor = 0.5,
): LayerHeightProfile {
  const minH = Math.max(0.04, params.minLayerHeight);
  const maxH = Math.max(minH + 0.02, params.maxLayerHeight);
  const baseH = clamp(params.baseLayerHeight, minH, maxH);
  const firstH = clamp(params.firstLayerHeight || baseH, minH, maxH);
  const objH = Math.max(firstH, params.objectHeightMm);
  const qf = clamp(qualityFactor, 0, 1);

  const triCount = Math.floor(positions.length / 9);
  if (triCount === 0 || objH <= firstH + EPSILON) {
    return [0, firstH, objH, baseH];
  }

  // Find minZ to normalize object bottom to 0
  let globalMinZ = Infinity;
  for (let i = 0; i < triCount; i++) {
    const b = i * 9;
    const z0 = positions[b + 2];
    const z1 = positions[b + 5];
    const z2 = positions[b + 8];
    if (z0 < globalMinZ) globalMinZ = z0;
    if (z1 < globalMinZ) globalMinZ = z1;
    if (z2 < globalMinZ) globalMinZ = z2;
  }
  const sz = Math.max(0.01, scaleZ);

  // Collect faces with Z-span and normal slope (subsample gently only for >250k tris to keep <25ms)
  const stride = triCount > 250_000 ? 2 : 1;
  const faces: FaceZ[] = [];
  for (let i = 0; i < triCount; i += stride) {
    const b = i * 9;
    const x0 = positions[b];
    const y0 = positions[b + 1];
    const z0 = (positions[b + 2] - globalMinZ) * sz;
    const x1 = positions[b + 3];
    const y1 = positions[b + 4];
    const z1 = (positions[b + 5] - globalMinZ) * sz;
    const x2 = positions[b + 6];
    const y2 = positions[b + 7];
    const z2 = (positions[b + 8] - globalMinZ) * sz;

    const ux = x1 - x0;
    const uy = y1 - y0;
    const uz = z1 - z0;
    const vx = x2 - x0;
    const vy = y2 - y0;
    const vz = z2 - z0;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len <= 1e-8) continue;

    const inv = 1 / len;
    const nCos = Math.abs(nz * inv);
    const nSin = Math.hypot(nx * inv, ny * inv);
    const zMin = Math.min(z0, z1, z2);
    const zMax = Math.max(z0, z1, z2);
    faces.push({ zMin, zMax, nCos, nSin });
  }

  faces.sort((a, b) => a.zMin - b.zMin || a.zMax - b.zMax);

  const maxSurfaceDeviation =
    qf < 0.5 ? lerp(minH, baseH, 2 * qf) : lerp(maxH, baseH, 2 * (1 - qf));

  const profile: LayerHeightProfile = [0, firstH, firstH, firstH];
  let printZ = firstH;
  let currentFacet = 0;

  while (printZ + EPSILON < objH) {
    let height = maxH;
    let orderedId = currentFacet;
    let firstHit = false;

    for (; orderedId < faces.length; orderedId++) {
      const f = faces[orderedId];
      if (f.zMin >= printZ) break;
      if (f.zMax > printZ) {
        if (!firstHit) {
          firstHit = true;
          currentFacet = orderedId;
        }
        if (f.zMax < printZ + EPSILON) continue;
        height = Math.min(height, layerHeightFromSlope(f, maxSurfaceDeviation));
      }
    }

    height = Math.max(height, minH);

    if (height > minH) {
      for (; orderedId < faces.length; orderedId++) {
        const f = faces[orderedId];
        if (f.zMin >= printZ + height) break;
        if (f.zMax < printZ + EPSILON) continue;
        const reduced = layerHeightFromSlope(f, maxSurfaceDeviation);
        const zDiff = f.zMin - printZ;
        if (reduced < zDiff) {
          height = zDiff;
        } else if (reduced < height) {
          height = reduced;
        }
      }
      height = Math.max(height, minH);
    }

    height = clamp(height, minH, maxH);

    // BambuStudio/OrcaSlicer steep-step limiter
    const prevH = profile[profile.length - 1];
    if (prevH < height && height - prevH > LAYER_HEIGHT_CHANGE_STEP) {
      height = prevH + LAYER_HEIGHT_CHANGE_STEP;
    } else if (prevH > height && prevH - height > LAYER_HEIGHT_CHANGE_STEP) {
      height = prevH - LAYER_HEIGHT_CHANGE_STEP;
    }

    profile.push(Number(printZ.toFixed(3)), Number(height.toFixed(4)));
    printZ += height;
    if (profile.length > 16_000) break;
  }

  const lastZ = profile[profile.length - 2];
  const zGap = objH - lastZ;
  if (zGap > 0) {
    profile.push(Number(objH.toFixed(3)), Number(clamp(zGap, minH, maxH).toFixed(4)));
  }

  return profile;
}

/**
 * Port of `Slicing.cpp::smooth_height_profile` using Gaussian kernel `sigma = 0.3 * (radius - 1) + 0.8`.
 */
export function smoothLayerHeightProfile(
  profile: LayerHeightProfile,
  params: Pick<AdaptiveLayerParams, 'minLayerHeight' | 'maxLayerHeight'>,
  radius = 5,
  keepMin = false,
): LayerHeightProfile {
  const count = Math.floor(profile.length / 2);
  if (count <= 3) return [...profile];

  const r = clamp(Math.round(radius), 1, 15);
  const sigma = 0.3 * (r - 1) + 0.8;
  const kernel: number[] = [];
  let sumK = 0;
  for (let i = -r; i <= r; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel.push(w);
    sumK += w;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sumK;

  const out = [...profile];
  const minH = Math.max(0.04, params.minLayerHeight);
  const maxH = Math.max(minH + 0.02, params.maxLayerHeight);

  // Keep index 0 (first layer) intact
  for (let i = 1; i < count; i++) {
    let acc = 0;
    let wAcc = 0;
    for (let k = -r; k <= r; k++) {
      const idx = clamp(i + k, 0, count - 1);
      const w = kernel[k + r];
      acc += profile[idx * 2 + 1] * w;
      wAcc += w;
    }
    let smoothed = wAcc > 0 ? acc / wAcc : profile[i * 2 + 1];
    if (keepMin) {
      smoothed = Math.min(smoothed, profile[i * 2 + 1]);
    }
    out[i * 2 + 1] = Number(clamp(smoothed, minH, maxH).toFixed(4));
  }
  return out;
}

/**
 * Creates a uniform (flat) profile sampled across the object height so interactive painting works immediately.
 */
export function createUniformLayerProfile(params: AdaptiveLayerParams): LayerHeightProfile {
  const baseH = clamp(params.baseLayerHeight, params.minLayerHeight, params.maxLayerHeight);
  const objH = Math.max(baseH, params.objectHeightMm);
  const steps = clamp(Math.ceil(objH / Math.max(0.4, baseH * 3)), 24, 240);
  const profile: LayerHeightProfile = [];
  for (let i = 0; i <= steps; i++) {
    const z = (i / steps) * objH;
    profile.push(Number(z.toFixed(3)), Number(baseH.toFixed(4)));
  }
  return profile;
}

/**
 * Interactively refines/coarsens/smooths a Gaussian band around `targetZ` on the right-edge curve bar.
 */
export function paintLayerHeightBand(
  profile: LayerHeightProfile,
  targetZ: number,
  deltaMm: number,
  bandRadiusMm: number,
  minH: number,
  maxH: number,
): LayerHeightProfile {
  const count = Math.floor(profile.length / 2);
  if (count < 2) return [...profile];
  const out = [...profile];
  const rad = Math.max(1, bandRadiusMm);
  for (let i = 1; i < count; i++) {
    const z = out[i * 2];
    const dist = Math.abs(z - targetZ);
    if (dist > rad) continue;
    const falloff = 0.5 * (1 + Math.cos((Math.PI * dist) / rad));
    const nextH = clamp(out[i * 2 + 1] + deltaMm * falloff, minH, maxH);
    out[i * 2 + 1] = Number(nextH.toFixed(4));
  }
  return out;
}

/**
 * Binary-search lookup of layer height at arbitrary Z height (mm).
 */
export function sampleLayerHeightAtZ(
  profile: LayerHeightProfile,
  zMm: number,
  fallbackH: number,
): number {
  const count = Math.floor(profile.length / 2);
  if (count === 0) return fallbackH;
  if (zMm <= profile[0]) return profile[1];
  if (zMm >= profile[(count - 1) * 2]) return profile[(count - 1) * 2 + 1];

  let lo = 0;
  let hi = count - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (profile[mid * 2] <= zMm) lo = mid;
    else hi = mid;
  }
  const z0 = profile[lo * 2];
  const z1 = profile[hi * 2];
  const h0 = profile[lo * 2 + 1];
  const h1 = profile[hi * 2 + 1];
  if (z1 <= z0 + 1e-6) return h0;
  const t = (zMm - z0) / (z1 - z0);
  return h0 + (h1 - h0) * t;
}

/**
 * Exact OEM color mapping from `GLCanvas3D` Variable Layer Height:
 * - Fine (minH): vivid green (#16a34a)
 * - Nominal (baseH): neutral light gray (#b8bdc4)
 * - Coarse (maxH): warm orange (#d97736)
 */
export function layerHeightToRgb(
  h: number,
  minH: number,
  baseH: number,
  maxH: number,
): [number, number, number] {
  const fineR = 0.12;
  const fineG = 0.62;
  const fineB = 0.22;
  const midR = 0.72;
  const midG = 0.74;
  const midB = 0.76;
  const coarseR = 0.84;
  const coarseG = 0.44;
  const coarseB = 0.18;

  if (h <= baseH) {
    const span = Math.max(0.005, baseH - minH);
    const t = clamp((baseH - h) / span, 0, 1);
    return [lerp(midR, fineR, t), lerp(midG, fineG, t), lerp(midB, fineB, t)];
  }
  const span = Math.max(0.005, maxH - baseH);
  const t = clamp((h - baseH) / span, 0, 1);
  return [lerp(midR, coarseR, t), lerp(midG, coarseG, t), lerp(midB, coarseB, t)];
}
