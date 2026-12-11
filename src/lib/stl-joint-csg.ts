import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg';
import { encodePositionsToBinaryStl, normalizePositions } from './stl-mesh-ops';

export type CutAxis = 'z' | 'x' | 'y';

export type JointType =
  | 'none'
  | 'plug'
  | 'square_key'
  | 'triangle_key'
  | 'dowel'
  | 'dovetail'
  | 'ball_socket'
  | 'hinge';

export interface JointCutOptions {
  axis: CutAxis;
  /** Cut plane position in mm along the chosen axis (in normalized STL coordinates) */
  positionMm: number;
  jointType: JointType;
  /** Main joint diameter / width in mm (e.g. 8mm) */
  sizeMm: number;
  /** Insertion depth / protrusion length in mm (e.g. 8mm) */
  depthMm: number;
  /** 3D printing fit clearance in mm (e.g. 0.2mm for PLA) */
  toleranceMm: number;
  /** Optional offset along the 2 in-plane axes (mm) from cross-section centroid */
  offsetUMm?: number;
  offsetVMm?: number;
  /** Flip male/female direction (swap which half gets the peg vs socket) */
  flipDirection?: boolean;
  /** When > 0, performs a Local Region Cut (radius mm around cut point) so arms/noses detach without slicing the torso */
  localRadiusMm?: number;
}

export interface PairJointOptions {
  axis: CutAxis;
  jointType: Exclude<JointType, 'none'>;
  sizeMm: number;
  depthMm: number;
  toleranceMm: number;
  offsetUMm?: number;
  offsetVMm?: number;
  offsetNormalMm?: number;
  flipDirection?: boolean;
}

export interface JointCutPart {
  suffix: string;
  label: string;
  positions: Float32Array;
  stlBuffer: ArrayBuffer;
}

export interface JointCutResult {
  parts: JointCutPart[];
  durationMs: number;
  centroid: [number, number, number];
}

export interface DecimateResult {
  originalTriangles: number;
  simplifiedTriangles: number;
  stlBuffer: ArrayBuffer;
  durationMs: number;
}

export const MAX_CSG_TRIANGLES = 500_000;

/**
 * High-speed WASM Mesh Decimation (meshoptimizer QEM) for ultra-dense AI-generated STLs
 * (Tripo3D, Meshy, Rodin, Hunyuan3D). Preserves sharp edges & watertightness while reducing
 * 500k -> 50k triangles in < 0.5s inside the Web Worker.
 */
export async function decimateStlMesh(
  positions: Float32Array,
  targetRatio: number,
  targetTriangles?: number,
): Promise<DecimateResult> {
  const t0 = performance.now();
  await MeshoptSimplifier.ready;

  const origTris = Math.floor(positions.length / 9);
  if (origTris < 12) {
    throw new Error('Model has too few triangles to decimate.');
  }

  // 1. Weld identical vertices via spatial hash (STL soup -> indexed mesh)
  const vertCount = origTris * 3;
  const remap = MeshoptSimplifier.generatePositionRemap(positions, 3);
  const rawIndices = new Uint32Array(vertCount);
  let maxUnique = 0;
  for (let i = 0; i < vertCount; i++) {
    const idx = remap[i];
    rawIndices[i] = idx;
    if (idx > maxUnique) maxUnique = idx;
  }

  // Build compacted unique vertex buffer
  const uniqueMap = new Int32Array(maxUnique + 1).fill(-1);
  const uniquePositions: number[] = [];
  let nextId = 0;
  for (let i = 0; i < vertCount; i++) {
    const oldIdx = rawIndices[i];
    let mapped = uniqueMap[oldIdx];
    if (mapped === -1) {
      mapped = nextId++;
      uniqueMap[oldIdx] = mapped;
      const b = oldIdx * 3;
      uniquePositions.push(positions[b], positions[b + 1], positions[b + 2]);
    }
    rawIndices[i] = mapped;
  }
  const vertexBuf = new Float32Array(uniquePositions);

  // 2. Compute target index count (multiple of 3)
  const desiredTris = targetTriangles
    ? Math.max(100, Math.min(origTris, Math.round(targetTriangles)))
    : Math.max(100, Math.round(origTris * Math.max(0.05, Math.min(0.95, targetRatio))));
  const targetIndexCount = desiredTris * 3;

  // 3. Run QEM simplification (try LockBorder first for watertight preservation, then Permissive if needed)
  let [simplifiedIndices] = MeshoptSimplifier.simplify(rawIndices, vertexBuf, 3, targetIndexCount, 0.05, [
    'LockBorder',
  ]);

  // If LockBorder was too conservative on a non-manifold AI mesh, relax with Permissive
  if (simplifiedIndices.length > targetIndexCount * 1.35) {
    const [relaxed] = MeshoptSimplifier.simplify(rawIndices, vertexBuf, 3, targetIndexCount, 0.12, [
      'Permissive',
    ]);
    if (relaxed.length >= 12 && relaxed.length < simplifiedIndices.length) {
      simplifiedIndices = relaxed;
    }
  }

  // 4. Re-expand indexed mesh back to non-indexed STL triangle soup
  const outPositions = new Float32Array(simplifiedIndices.length * 3);
  for (let i = 0; i < simplifiedIndices.length; i++) {
    const vi = simplifiedIndices[i] * 3;
    const oi = i * 3;
    outPositions[oi] = vertexBuf[vi];
    outPositions[oi + 1] = vertexBuf[vi + 1];
    outPositions[oi + 2] = vertexBuf[vi + 2];
  }

  const norm = normalizePositions(outPositions);
  return {
    originalTriangles: origTris,
    simplifiedTriangles: Math.floor(norm.length / 9),
    stlBuffer: encodePositionsToBinaryStl(norm),
    durationMs: Math.round(performance.now() - t0),
  };
}

/**
 * Strips NaN/non-finite and zero-area degenerate triangles (e.g. embossed bottom text slivers on 3DBenchy)
 * that can destabilize BVH-CSG boolean evaluations.
 */
function cleanTriangleSoup(positions: Float32Array): Float32Array {
  const out = new Float32Array(positions.length);
  let writeIdx = 0;
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const ax = positions[i],
      ay = positions[i + 1],
      az = positions[i + 2];
    const bx = positions[i + 3],
      by = positions[i + 4],
      bz = positions[i + 5];
    const cx = positions[i + 6],
      cy = positions[i + 7],
      cz = positions[i + 8];
    if (
      !Number.isFinite(ax) ||
      !Number.isFinite(ay) ||
      !Number.isFinite(az) ||
      !Number.isFinite(bx) ||
      !Number.isFinite(by) ||
      !Number.isFinite(bz) ||
      !Number.isFinite(cx) ||
      !Number.isFinite(cy) ||
      !Number.isFinite(cz)
    ) {
      continue;
    }
    const abX = bx - ax,
      abY = by - ay,
      abZ = bz - az;
    const acX = cx - ax,
      acY = cy - ay,
      acZ = cz - az;
    const crX = abY * acZ - abZ * acY;
    const crY = abZ * acX - abX * acZ;
    const crZ = abX * acY - abY * acX;
    if (crX * crX + crY * crY + crZ * crZ < 1e-12) continue;

    out[writeIdx++] = ax;
    out[writeIdx++] = ay;
    out[writeIdx++] = az;
    out[writeIdx++] = bx;
    out[writeIdx++] = by;
    out[writeIdx++] = bz;
    out[writeIdx++] = cx;
    out[writeIdx++] = cy;
    out[writeIdx++] = cz;
  }
  return out.subarray(0, writeIdx);
}

/**
 * Removes microscopic floating CSG sliver shards (< 16 tris and < 1.2mm extent) from cut output
 * while preserving every real cut half and separate pin/dowel/hinge part.
 */
function pruneTinyDetachedShells(positions: Float32Array): Float32Array {
  const clean = cleanTriangleSoup(positions);
  const triCount = Math.floor(clean.length / 9);
  if (triCount <= 16) return clean;

  const vertMap = new Map<string, number>();
  const parent = new Int32Array(triCount);
  for (let t = 0; t < triCount; t++) parent[t] = t;

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let t = 0; t < triCount; t++) {
    const base = t * 9;
    for (let v = 0; v < 3; v++) {
      const vi = base + v * 3;
      const key = `${Math.round(clean[vi] * 200)},${Math.round(clean[vi + 1] * 200)},${Math.round(clean[vi + 2] * 200)}`;
      const owner = vertMap.get(key);
      if (owner === undefined) vertMap.set(key, t);
      else unite(owner, t);
    }
  }

  const stats = new Map<
    number,
    { count: number; minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
  >();
  for (let t = 0; t < triCount; t++) {
    const root = find(t);
    let st = stats.get(root);
    if (!st) {
      st = {
        count: 0,
        minX: Infinity,
        maxX: -Infinity,
        minY: Infinity,
        maxY: -Infinity,
        minZ: Infinity,
        maxZ: -Infinity,
      };
      stats.set(root, st);
    }
    st.count++;
    const base = t * 9;
    for (let v = 0; v < 3; v++) {
      const x = clean[base + v * 3],
        y = clean[base + v * 3 + 1],
        z = clean[base + v * 3 + 2];
      if (x < st.minX) st.minX = x;
      if (x > st.maxX) st.maxX = x;
      if (y < st.minY) st.minY = y;
      if (y > st.maxY) st.maxY = y;
      if (z < st.minZ) st.minZ = z;
      if (z > st.maxZ) st.maxZ = z;
    }
  }

  const keepRoot = new Set<number>();
  for (const [root, st] of stats.entries()) {
    const maxDim = Math.max(st.maxX - st.minX, st.maxY - st.minY, st.maxZ - st.minZ);
    if (st.count >= 16 || maxDim >= 1.2) keepRoot.add(root);
  }
  if (keepRoot.size === 0 || keepRoot.size === stats.size) return clean;

  const kept = new Float32Array(clean.length);
  let writeIdx = 0;
  for (let t = 0; t < triCount; t++) {
    if (!keepRoot.has(find(t))) continue;
    const base = t * 9;
    for (let k = 0; k < 9; k++) kept[writeIdx++] = clean[base + k];
  }
  return kept.subarray(0, writeIdx);
}

/**
 * Ensures a BufferGeometry has non-indexed position, normal, and uv attributes
 * as required by three-bvh-csg's Brush evaluator.
 */
function prepareForBrush(inputGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = inputGeo.index ? inputGeo.toNonIndexed() : inputGeo.clone();
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const pos = geo.getAttribute('position');
  if (!geo.getAttribute('uv')) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  for (const key of Object.keys(geo.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      geo.deleteAttribute(key);
    }
  }
  return geo;
}

function makeBrush(geo: THREE.BufferGeometry, matrix?: THREE.Matrix4): Brush {
  const prepared = prepareForBrush(geo);
  if (matrix) prepared.applyMatrix4(matrix);
  const brush = new Brush(prepared);
  brush.updateMatrixWorld(true);
  return brush;
}

function disposeBrush(brush: Brush | null | undefined): void {
  if (!brush) return;
  try {
    (brush.geometry as THREE.BufferGeometry & { disposeBoundsTree?: () => void }).disposeBoundsTree?.();
  } catch {
    /* ignore */
  }
  brush.geometry.dispose();
}

function extractPositions(brush: Brush): Float32Array {
  const geo = brush.geometry.index ? brush.geometry.toNonIndexed() : brush.geometry;
  const pos = geo.getAttribute('position');
  if (!pos || pos.count < 3) return new Float32Array(0);
  return new Float32Array(pos.array as Float32Array);
}

interface CutSiteAnalysis {
  centroid: [number, number, number];
  wallRadiusMm: number;
  availNegativeMm: number;
  availPositiveMm: number;
}

function pointToSegDist2D(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Intersects mesh with the cut plane to build exact 2D cross-section contours, detects hollow
 * cavities (e.g. 3DBenchy cabin interior) via even-odd ray parity, snaps the default joint site
 * onto the thickest solid region (Pole of Inaccessibility), and measures local radial/axial clearance
 * so sockets never punch holes through thin hull/cabin walls.
 */
function analyzeCutCrossSection(
  positions: Float32Array,
  axis: CutAxis,
  posMm: number,
  desiredRadiusMm: number,
  offsetU: number,
  offsetV: number,
): CutSiteAnalysis {
  const nIdx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  const uIdx = axis === 'x' ? 1 : 0;
  const vIdx = axis === 'z' ? 1 : 2;

  const segs: number[] = [];
  let segSumU = 0,
    segSumV = 0,
    segCount = 0;
  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity;

  for (let i = 0; i + 8 < positions.length; i += 9) {
    const p = [
      [positions[i], positions[i + 1], positions[i + 2]],
      [positions[i + 3], positions[i + 4], positions[i + 5]],
      [positions[i + 6], positions[i + 7], positions[i + 8]],
    ];
    let d0 = p[0][nIdx] - posMm;
    let d1 = p[1][nIdx] - posMm;
    let d2 = p[2][nIdx] - posMm;
    if (d0 === 0) d0 = 1e-9;
    if (d1 === 0) d1 = 1e-9;
    if (d2 === 0) d2 = 1e-9;

    const ds = [d0, d1, d2];
    const pts: number[] = [];
    for (let e = 0; e < 3; e++) {
      const a = e;
      const b = (e + 1) % 3;
      if (ds[a] > 0 !== ds[b] > 0) {
        const t = ds[a] / (ds[a] - ds[b]);
        pts.push(p[a][uIdx] + t * (p[b][uIdx] - p[a][uIdx]), p[a][vIdx] + t * (p[b][vIdx] - p[a][vIdx]));
      }
    }
    if (pts.length === 4) {
      const [u0, v0, u1, v1] = pts;
      segs.push(u0, v0, u1, v1);
      const mu = (u0 + u1) * 0.5;
      const mv = (v0 + v1) * 0.5;
      segSumU += mu;
      segSumV += mv;
      segCount++;
      if (u0 < minU) minU = u0;
      if (u0 > maxU) maxU = u0;
      if (u1 < minU) minU = u1;
      if (u1 > maxU) maxU = u1;
      if (v0 < minV) minV = v0;
      if (v0 > maxV) maxV = v0;
      if (v1 < minV) minV = v1;
      if (v1 > maxV) maxV = v1;
    }
  }

  const isInside = (u: number, v: number): boolean => {
    let inside = false;
    for (let s = 0; s < segs.length; s += 4) {
      const av = segs[s + 1],
        bv = segs[s + 3];
      if (av > v !== bv > v) {
        const uHit = segs[s] + ((v - av) * (segs[s + 2] - segs[s])) / (bv - av);
        if (u < uHit) inside = !inside;
      }
    }
    return inside;
  };

  const minWallDist = (u: number, v: number): number => {
    let minD = Infinity;
    for (let s = 0; s < segs.length; s += 4) {
      const d = pointToSegDist2D(u, v, segs[s], segs[s + 1], segs[s + 2], segs[s + 3]);
      if (d < minD) minD = d;
    }
    return minD;
  };

  let siteU = 0,
    siteV = 0;
  if (segCount > 0) {
    siteU = segSumU / segCount;
    siteV = segSumV / segCount;

    const avgInside = isInside(siteU, siteV);
    const avgDist = avgInside ? minWallDist(siteU, siteV) : 0;

    // Relocate off hollow air (or ultra-thin bridge) to thickest solid interior when user didn't pick a manual offset
    if (
      offsetU === 0 &&
      offsetV === 0 &&
      (!avgInside || avgDist < desiredRadiusMm * 0.9) &&
      maxU > minU &&
      maxV > minV
    ) {
      const grid = 22;
      let bestU = siteU,
        bestV = siteV,
        bestDist = avgDist;
      const stepU = (maxU - minU) / grid;
      const stepV = (maxV - minV) / grid;
      for (let gx = 0; gx < grid; gx++) {
        const cu = minU + (gx + 0.5) * stepU;
        for (let gy = 0; gy < grid; gy++) {
          const cv = minV + (gy + 0.5) * stepV;
          if (!isInside(cu, cv)) continue;
          const d = minWallDist(cu, cv);
          if (d > bestDist) {
            bestDist = d;
            bestU = cu;
            bestV = cv;
          }
        }
      }
      if (bestDist > 0) {
        // Local refinement pass around best solid candidate
        const fineR = Math.max(stepU, stepV);
        for (let fx = -2; fx <= 2; fx++) {
          const cu = bestU + (fx * fineR) / 2.5;
          for (let fy = -2; fy <= 2; fy++) {
            const cv = bestV + (fy * fineR) / 2.5;
            if (!isInside(cu, cv)) continue;
            const d = minWallDist(cu, cv);
            if (d > bestDist) {
              bestDist = d;
              bestU = cu;
              bestV = cv;
            }
          }
        }
        siteU = bestU;
        siteV = bestV;
      }
    }
  } else {
    let minA = Infinity,
      maxA = -Infinity,
      minB = Infinity,
      maxB = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      const u = positions[i + uIdx],
        v = positions[i + vIdx];
      if (u < minA) minA = u;
      if (u > maxA) maxA = u;
      if (v < minB) minB = v;
      if (v > maxB) maxB = v;
    }
    siteU = (minA + maxA) * 0.5;
    siteV = (minB + maxB) * 0.5;
  }

  const centroid: [number, number, number] = [0, 0, 0];
  centroid[nIdx] = posMm;
  centroid[uIdx] = siteU;
  centroid[vIdx] = siteV;

  // Measure actual solid radius & vertical span along cut normal at final joint location (site + user offset)
  const targetU = siteU + offsetU;
  const targetV = siteV + offsetV;
  const wallRadiusMm = segCount > 0 && isInside(targetU, targetV) ? minWallDist(targetU, targetV) : Infinity;

  // Vertical normal ray intersections at (targetU, targetV)
  const nHits: number[] = [];
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const au = positions[i + uIdx],
      av = positions[i + vIdx],
      an = positions[i + nIdx];
    const bu = positions[i + 3 + uIdx],
      bv = positions[i + 3 + vIdx],
      bn = positions[i + 3 + nIdx];
    const cu = positions[i + 6 + uIdx],
      cv = positions[i + 6 + vIdx],
      cn = positions[i + 6 + nIdx];
    const v0u = cu - au,
      v0v = cv - av;
    const v1u = bu - au,
      v1v = bv - av;
    const v2u = targetU - au,
      v2v = targetV - av;
    const d00 = v0u * v0u + v0v * v0v;
    const d01 = v0u * v1u + v0v * v1v;
    const d02 = v0u * v2u + v0v * v2v;
    const d11 = v1u * v1u + v1v * v1v;
    const d12 = v1u * v2u + v1v * v2v;
    const denom = d00 * d11 - d01 * d01;
    if (Math.abs(denom) < 1e-12) continue;
    const inv = 1 / denom;
    const bw = (d11 * d02 - d01 * d12) * inv;
    const bvCoord = (d00 * d12 - d01 * d02) * inv;
    const buCoord = 1 - bvCoord - bw;
    if (buCoord >= -1e-6 && bvCoord >= -1e-6 && bw >= -1e-6) {
      nHits.push(buCoord * an + bvCoord * bn + bw * cn);
    }
  }
  nHits.sort((a, b) => a - b);

  let availNegativeMm = Infinity;
  let availPositiveMm = Infinity;
  for (let k = 0; k + 1 < nHits.length; k += 2) {
    if (posMm >= nHits[k] && posMm <= nHits[k + 1]) {
      availNegativeMm = posMm - nHits[k];
      availPositiveMm = nHits[k + 1] - posMm;
      break;
    }
  }

  return { centroid, wallRadiusMm, availNegativeMm, availPositiveMm };
}

/**
 * Returns a local-to-world Matrix4 whose origin is the joint center on the cut plane
 * and whose local +Z axis points along the positive cut normal (from Part A toward Part B).
 */
function buildJointFrame(
  centroid: [number, number, number],
  axis: CutAxis,
  offsetU: number,
  offsetV: number,
  flip = false,
): THREE.Matrix4 {
  const origin = new THREE.Vector3(centroid[0], centroid[1], centroid[2]);
  const basis = new THREE.Matrix4();

  if (axis === 'z') {
    origin.x += offsetU;
    origin.y += offsetV;
    basis.identity();
  } else if (axis === 'x') {
    origin.y += offsetU;
    origin.z += offsetV;
    basis.makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0));
  } else {
    origin.x += offsetU;
    origin.z += offsetV;
    basis.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0));
  }

  if (flip) {
    basis.multiply(new THREE.Matrix4().makeRotationX(Math.PI));
  }
  basis.setPosition(origin);
  return basis;
}

/** Builds a trapezoidal dovetail prism along local +Z (sliding direction along local Y). */
function createDovetailGeometry(
  widthMm: number,
  depthMm: number,
  lengthMm: number,
  clearanceMm: number,
): THREE.BufferGeometry {
  const neckW = Math.max(2, widthMm * 0.62) + clearanceMm * 2;
  const tipW = widthMm + clearanceMm * 2;
  const h = depthMm + clearanceMm;
  const shape = new THREE.Shape();
  shape.moveTo(-neckW / 2, -0.4);
  shape.lineTo(neckW / 2, -0.4);
  shape.lineTo(tipW / 2, h);
  shape.lineTo(-tipW / 2, h);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: lengthMm + clearanceMm * 2,
    bevelEnabled: false,
  });
  extrude.translate(0, 0, -(lengthMm + clearanceMm * 2) / 2);
  extrude.rotateX(Math.PI / 2);
  return extrude;
}

/** Shared CSG Joint applicator for both Planar/Local Cut AND Pair-wise (Part A <-> Part B) Join */
function applyJointToBrushes(
  initialA: Brush,
  initialB: Brush,
  frame: THREE.Matrix4,
  jointType: JointType,
  size: number,
  depth: number,
  tol: number,
  evaluator: Evaluator,
): { partA: Brush; partB: Brush; extraParts: Array<{ suffix: string; label: string; brush: Brush }> } {
  let partA = initialA;
  let partB = initialB;
  const extraParts: Array<{ suffix: string; label: string; brush: Brush }> = [];

  if (jointType === 'plug') {
    const rTop = Math.max(1, size / 2 - 0.15);
    const rBot = size / 2;
    const pegGeo = new THREE.CylinderGeometry(rTop, rBot, depth + 1.0, 24);
    pegGeo.rotateX(Math.PI / 2);
    pegGeo.translate(0, 0, (depth - 1.0) / 2);
    const pegBrush = makeBrush(pegGeo, frame);
    pegGeo.dispose();

    const holeGeo = new THREE.CylinderGeometry(rBot + tol, rBot + tol, depth + tol * 2 + 1.0, 24);
    holeGeo.rotateX(Math.PI / 2);
    holeGeo.translate(0, 0, (depth + tol * 2 - 1.0) / 2);
    const holeBrush = makeBrush(holeGeo, frame);
    holeGeo.dispose();

    const nextA = evaluator.evaluate(partA, pegBrush, ADDITION);
    const nextB = evaluator.evaluate(partB, holeBrush, SUBTRACTION);
    disposeBrush(partA);
    disposeBrush(partB);
    disposeBrush(pegBrush);
    disposeBrush(holeBrush);
    partA = nextA;
    partB = nextB;
  } else if (jointType === 'square_key') {
    const keyGeo = new THREE.BoxGeometry(size, size, depth + 1.0);
    keyGeo.translate(0, 0, (depth - 1.0) / 2);
    const keyBrush = makeBrush(keyGeo, frame);
    keyGeo.dispose();

    const holeGeo = new THREE.BoxGeometry(size + tol * 2, size + tol * 2, depth + tol * 2 + 1.0);
    holeGeo.translate(0, 0, (depth + tol * 2 - 1.0) / 2);
    const holeBrush = makeBrush(holeGeo, frame);
    holeGeo.dispose();

    const nextA = evaluator.evaluate(partA, keyBrush, ADDITION);
    const nextB = evaluator.evaluate(partB, holeBrush, SUBTRACTION);
    disposeBrush(partA);
    disposeBrush(partB);
    disposeBrush(keyBrush);
    disposeBrush(holeBrush);
    partA = nextA;
    partB = nextB;
  } else if (jointType === 'triangle_key') {
    // Anti-rotation triangular prism key (just like Olaf's lower belly joint!)
    const r = size * 0.62;
    const keyGeo = new THREE.CylinderGeometry(r * 0.96, r, depth + 1.0, 3);
    keyGeo.rotateX(Math.PI / 2);
    keyGeo.translate(0, 0, (depth - 1.0) / 2);
    const keyBrush = makeBrush(keyGeo, frame);
    keyGeo.dispose();

    const holeR = r + tol * 1.4;
    const holeGeo = new THREE.CylinderGeometry(holeR, holeR, depth + tol * 2 + 1.0, 3);
    holeGeo.rotateX(Math.PI / 2);
    holeGeo.translate(0, 0, (depth + tol * 2 - 1.0) / 2);
    const holeBrush = makeBrush(holeGeo, frame);
    holeGeo.dispose();

    const nextA = evaluator.evaluate(partA, keyBrush, ADDITION);
    const nextB = evaluator.evaluate(partB, holeBrush, SUBTRACTION);
    disposeBrush(partA);
    disposeBrush(partB);
    disposeBrush(keyBrush);
    disposeBrush(holeBrush);
    partA = nextA;
    partB = nextB;
  } else if (jointType === 'dowel') {
    const holeR = size / 2 + tol;
    const holeLen = depth * 2 + tol * 2;
    const holeGeo = new THREE.CylinderGeometry(holeR, holeR, holeLen, 24);
    holeGeo.rotateX(Math.PI / 2);
    const holeBrush = makeBrush(holeGeo, frame);
    holeGeo.dispose();

    const nextA = evaluator.evaluate(partA, holeBrush, SUBTRACTION);
    const nextB = evaluator.evaluate(partB, holeBrush, SUBTRACTION);
    disposeBrush(partA);
    disposeBrush(partB);
    disposeBrush(holeBrush);
    partA = nextA;
    partB = nextB;

    const pinGeo = new THREE.CylinderGeometry(size / 2, size / 2, depth * 2, 24);
    pinGeo.rotateX(Math.PI / 2);
    const pinBrush = makeBrush(pinGeo);
    pinGeo.dispose();
    extraParts.push({ suffix: 'dowel', label: 'Dowel Pin', brush: pinBrush });
  } else if (jointType === 'dovetail') {
    const slideLen = Math.max(size * 1.4, depth * 1.4);
    const tenonGeo = createDovetailGeometry(size, depth, slideLen, 0);
    const tenonBrush = makeBrush(tenonGeo, frame);
    tenonGeo.dispose();

    const mortiseGeo = createDovetailGeometry(size, depth, slideLen + 4, tol);
    const mortiseBrush = makeBrush(mortiseGeo, frame);
    mortiseGeo.dispose();

    const nextA = evaluator.evaluate(partA, tenonBrush, ADDITION);
    const nextB = evaluator.evaluate(partB, mortiseBrush, SUBTRACTION);
    disposeBrush(partA);
    disposeBrush(partB);
    disposeBrush(tenonBrush);
    disposeBrush(mortiseBrush);
    partA = nextA;
    partB = nextB;
  } else if (jointType === 'ball_socket') {
    const ballR = size / 2;
    const neckR = Math.max(1.2, ballR * 0.56);
    const ballCenterZ = Math.max(ballR * 1.15, depth * 0.75);

    const neckGeo = new THREE.CylinderGeometry(neckR, neckR * 1.15, ballCenterZ + 1.2, 20);
    neckGeo.rotateX(Math.PI / 2);
    neckGeo.translate(0, 0, (ballCenterZ - 1.2) / 2);
    const neckBrush = makeBrush(neckGeo, frame);
    neckGeo.dispose();

    const ballGeo = new THREE.SphereGeometry(ballR, 24, 18);
    ballGeo.translate(0, 0, ballCenterZ);
    const ballBrush = makeBrush(ballGeo, frame);
    ballGeo.dispose();

    const a1 = evaluator.evaluate(partA, neckBrush, ADDITION);
    disposeBrush(partA);
    disposeBrush(neckBrush);
    partA = evaluator.evaluate(a1, ballBrush, ADDITION);
    disposeBrush(a1);
    disposeBrush(ballBrush);

    const socketGeo = new THREE.SphereGeometry(ballR + tol, 24, 18);
    socketGeo.translate(0, 0, ballCenterZ);
    const socketBrush = makeBrush(socketGeo, frame);
    socketGeo.dispose();

    const coneH = ballCenterZ + 0.6;
    const flareGeo = new THREE.CylinderGeometry(ballR * 0.88 + tol, ballR * 1.05 + tol, coneH, 24);
    flareGeo.rotateX(Math.PI / 2);
    flareGeo.translate(0, 0, coneH / 2 - 0.5);
    const flareBrush = makeBrush(flareGeo, frame);
    flareGeo.dispose();

    const b1 = evaluator.evaluate(partB, socketBrush, SUBTRACTION);
    disposeBrush(partB);
    disposeBrush(socketBrush);
    partB = evaluator.evaluate(b1, flareBrush, SUBTRACTION);
    disposeBrush(b1);
    disposeBrush(flareBrush);
  } else if (jointType === 'hinge') {
    const knuckleR = size / 2;
    const knuckleW = Math.max(4, size * 0.9);
    const earW = Math.max(2.5, size * 0.48);
    const pinR = Math.max(1.0, knuckleR * 0.42);
    const centerZ = knuckleR * 0.75;

    const barrelGeo = new THREE.CylinderGeometry(knuckleR, knuckleR, knuckleW, 24);
    barrelGeo.rotateZ(Math.PI / 2);
    barrelGeo.translate(0, 0, centerZ);
    const barrelBrush = makeBrush(barrelGeo, frame);
    barrelGeo.dispose();

    const bridgeGeo = new THREE.BoxGeometry(knuckleW, knuckleR * 1.6, centerZ + 1.2);
    bridgeGeo.translate(0, 0, (centerZ - 1.2) / 2);
    const bridgeBrush = makeBrush(bridgeGeo, frame);
    bridgeGeo.dispose();

    const totalW = knuckleW + earW * 2 + tol * 4;
    const pinHoleGeo = new THREE.CylinderGeometry(pinR + tol, pinR + tol, totalW + 6, 20);
    pinHoleGeo.rotateZ(Math.PI / 2);
    pinHoleGeo.translate(0, 0, centerZ);
    const pinHoleBrush = makeBrush(pinHoleGeo, frame);
    pinHoleGeo.dispose();

    const swingClearGeo = new THREE.CylinderGeometry(
      knuckleR + tol * 2,
      knuckleR + tol * 2,
      knuckleW + tol * 3,
      24,
    );
    swingClearGeo.rotateZ(Math.PI / 2);
    swingClearGeo.translate(0, 0, centerZ);
    const swingClearBrush = makeBrush(swingClearGeo, frame);
    swingClearGeo.dispose();

    const earOffsetX = knuckleW / 2 + tol * 1.5 + earW / 2;
    const earGeoL = new THREE.CylinderGeometry(knuckleR, knuckleR, earW, 24);
    earGeoL.rotateZ(Math.PI / 2);
    earGeoL.translate(-earOffsetX, 0, centerZ);
    const earBrushL = makeBrush(earGeoL, frame);
    earGeoL.dispose();

    const earGeoR = new THREE.CylinderGeometry(knuckleR, knuckleR, earW, 24);
    earGeoR.rotateZ(Math.PI / 2);
    earGeoR.translate(earOffsetX, 0, centerZ);
    const earBrushR = makeBrush(earGeoR, frame);
    earGeoR.dispose();

    const earClearGeoL = new THREE.CylinderGeometry(
      knuckleR + tol * 2,
      knuckleR + tol * 2,
      earW + tol * 2,
      24,
    );
    earClearGeoL.rotateZ(Math.PI / 2);
    earClearGeoL.translate(-earOffsetX, 0, centerZ);
    const earClearBrushL = makeBrush(earClearGeoL, frame);
    earClearGeoL.dispose();

    const earClearGeoR = new THREE.CylinderGeometry(
      knuckleR + tol * 2,
      knuckleR + tol * 2,
      earW + tol * 2,
      24,
    );
    earClearGeoR.rotateZ(Math.PI / 2);
    earClearGeoR.translate(earOffsetX, 0, centerZ);
    const earClearBrushR = makeBrush(earClearGeoR, frame);
    earClearGeoR.dispose();

    let curA = evaluator.evaluate(partA, bridgeBrush, ADDITION);
    disposeBrush(partA);
    disposeBrush(bridgeBrush);
    let nextA = evaluator.evaluate(curA, barrelBrush, ADDITION);
    disposeBrush(curA);
    disposeBrush(barrelBrush);
    curA = evaluator.evaluate(nextA, earClearBrushL, SUBTRACTION);
    disposeBrush(nextA);
    disposeBrush(earClearBrushL);
    nextA = evaluator.evaluate(curA, earClearBrushR, SUBTRACTION);
    disposeBrush(curA);
    disposeBrush(earClearBrushR);
    partA = evaluator.evaluate(nextA, pinHoleBrush, SUBTRACTION);
    disposeBrush(nextA);

    let curB = evaluator.evaluate(partB, earBrushL, ADDITION);
    disposeBrush(partB);
    disposeBrush(earBrushL);
    const nextB = evaluator.evaluate(curB, earBrushR, ADDITION);
    disposeBrush(curB);
    disposeBrush(earBrushR);
    curB = evaluator.evaluate(nextB, swingClearBrush, SUBTRACTION);
    disposeBrush(nextB);
    disposeBrush(swingClearBrush);
    partB = evaluator.evaluate(curB, pinHoleBrush, SUBTRACTION);
    disposeBrush(curB);
    disposeBrush(pinHoleBrush);

    const axleGeo = new THREE.CylinderGeometry(pinR, pinR, totalW, 20);
    const axleBrush = makeBrush(axleGeo);
    axleGeo.dispose();
    extraParts.push({ suffix: 'hinge_pin', label: 'Hinge Pin', brush: axleBrush });
  }

  return { partA, partB, extraParts };
}

/**
 * Client-side BVH-CSG Cut & Joint Splitter (Global Planar Cut OR Local Region Cut).
 */
export function cutStlWithJoint(positions: Float32Array, options: JointCutOptions): JointCutResult {
  const t0 = performance.now();
  const cleanedInput = cleanTriangleSoup(positions);
  const triCount = Math.floor(cleanedInput.length / 9);
  if (triCount < 4) throw new Error('Model has too few valid triangles to cut.');
  if (triCount > MAX_CSG_TRIANGLES) {
    throw new Error(
      `Model has ${triCount.toLocaleString()} triangles (CSG limit: ${MAX_CSG_TRIANGLES.toLocaleString()}). Run Mesh Decimate (WASM) first!`,
    );
  }

  let size = Math.max(2, Math.min(80, options.sizeMm));
  let depth = Math.max(2, Math.min(60, options.depthMm));
  const tol = Math.max(0.05, Math.min(1.0, options.toleranceMm));

  const srcGeo = new THREE.BufferGeometry();
  srcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cleanedInput), 3));
  srcGeo.computeVertexNormals();
  srcGeo.computeBoundingBox();
  const bbox = srcGeo.boundingBox!;
  const extent = Math.max(bbox.max.x - bbox.min.x, bbox.max.y - bbox.min.y, bbox.max.z - bbox.min.z, 100) * 3;

  // Deterministic sub-micron jitter avoids coplanar degeneracy on stepped CAD horizontal surfaces (e.g. 3DBenchy deck/roof)
  const axisMin = options.axis === 'x' ? bbox.min.x : options.axis === 'y' ? bbox.min.y : bbox.min.z;
  const axisMax = options.axis === 'x' ? bbox.max.x : options.axis === 'y' ? bbox.max.y : bbox.max.z;
  const rawPos = Math.max(axisMin + 0.05, Math.min(axisMax - 0.05, options.positionMm));
  const safeCutPosMm = rawPos + 0.00037 <= axisMax - 0.01 ? rawPos + 0.00037 : rawPos - 0.00037;

  const site = analyzeCutCrossSection(
    cleanedInput,
    options.axis,
    safeCutPosMm,
    size * 0.5,
    options.offsetUMm ?? 0,
    options.offsetVMm ?? 0,
  );
  const centroid = site.centroid;

  // Clamp joint diameter/depth when cutting through thin/hollow walls (prevents socket piercing outer hull)
  if (options.jointType !== 'none' && options.jointType !== 'hinge') {
    if (Number.isFinite(site.wallRadiusMm) && site.wallRadiusMm > 0) {
      const maxFitDiameter = Math.max(2.0, (site.wallRadiusMm - Math.max(0.4, tol * 1.5)) * 2);
      if (size > maxFitDiameter) {
        size = Number(maxFitDiameter.toFixed(2));
      }
    }
    const minAxial = Math.min(site.availNegativeMm, site.availPositiveMm);
    if (Number.isFinite(minAxial) && minAxial > 1.2) {
      const maxFitDepth = Math.max(1.8, minAxial - 0.8);
      if (depth > maxFitDepth) {
        depth = Number(maxFitDepth.toFixed(2));
      }
    }
  }

  const splitFrame = buildJointFrame(
    centroid,
    options.axis,
    options.offsetUMm ?? 0,
    options.offsetVMm ?? 0,
    false,
  );
  const jointFrame = buildJointFrame(
    centroid,
    options.axis,
    options.offsetUMm ?? 0,
    options.offsetVMm ?? 0,
    Boolean(options.flipDirection),
  );

  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  const modelBrush = makeBrush(srcGeo);
  srcGeo.dispose();

  let rawA: Brush;
  let rawB: Brush;
  const localR = options.localRadiusMm && options.localRadiusMm > 0 ? options.localRadiusMm : 0;

  if (localR > 0) {
    // LOCAL REGION CUT: detaches ONLY the arm/nose/button inside cylinder(radius=localR, Z >= 0) without slicing the torso!
    const regionGeo = new THREE.CylinderGeometry(localR, localR, extent / 2, 32);
    regionGeo.rotateX(Math.PI / 2);
    regionGeo.translate(0, 0, extent / 4);
    const regionBrush = makeBrush(regionGeo, splitFrame);
    regionGeo.dispose();

    rawB = evaluator.evaluate(modelBrush, regionBrush, INTERSECTION);
    rawA = evaluator.evaluate(modelBrush, regionBrush, SUBTRACTION);
    disposeBrush(regionBrush);
  } else {
    const halfBoxGeoA = new THREE.BoxGeometry(extent, extent, extent);
    halfBoxGeoA.translate(0, 0, -extent / 2);
    const halfBrushA = makeBrush(halfBoxGeoA, splitFrame);
    halfBoxGeoA.dispose();

    const halfBoxGeoB = new THREE.BoxGeometry(extent, extent, extent);
    halfBoxGeoB.translate(0, 0, extent / 2);
    const halfBrushB = makeBrush(halfBoxGeoB, splitFrame);
    halfBoxGeoB.dispose();

    rawA = evaluator.evaluate(modelBrush, halfBrushA, INTERSECTION);
    rawB = evaluator.evaluate(modelBrush, halfBrushB, INTERSECTION);
    disposeBrush(halfBrushA);
    disposeBrush(halfBrushB);
  }
  disposeBrush(modelBrush);

  // If flipped, swap roles so Part B gets the male peg and Part A gets the female socket
  const applied = options.flipDirection
    ? applyJointToBrushes(rawB, rawA, jointFrame, options.jointType, size, depth, tol, evaluator)
    : applyJointToBrushes(rawA, rawB, jointFrame, options.jointType, size, depth, tol, evaluator);

  const finalA = options.flipDirection ? applied.partB : applied.partA;
  const finalB = options.flipDirection ? applied.partA : applied.partB;

  const labelA =
    localR > 0 ? 'body' : options.axis === 'z' ? 'lower' : options.axis === 'x' ? 'left' : 'front';
  const labelB =
    localR > 0 ? 'detached' : options.axis === 'z' ? 'upper' : options.axis === 'x' ? 'right' : 'back';

  const rawParts: Array<{ suffix: string; label: string; brush: Brush }> = [
    { suffix: labelA, label: `Part A (${labelA})`, brush: finalA },
    { suffix: labelB, label: `Part B (${labelB})`, brush: finalB },
    ...applied.extraParts,
  ];

  const parts: JointCutPart[] = [];
  for (const item of rawParts) {
    const rawPosOut = extractPositions(item.brush);
    disposeBrush(item.brush);
    const filteredPos = pruneTinyDetachedShells(rawPosOut);
    if (filteredPos.length >= 9) {
      const norm = normalizePositions(filteredPos);
      parts.push({
        suffix: item.suffix,
        label: item.label,
        positions: norm,
        stlBuffer: encodePositionsToBinaryStl(norm),
      });
    }
  }

  return { parts, durationMs: Math.round(performance.now() - t0), centroid };
}

/**
 * Tab 2 ("Tạo Khớp A <-> B"): Applies a CSG joint directly between two already-separated STL meshes!
 * Uses Part A's top/side contact face (along `axis`) aligned with Part B's opposite face.
 */
export function applyJointBetweenTwoParts(
  positionsA: Float32Array,
  positionsB: Float32Array,
  options: PairJointOptions,
): JointCutResult {
  const t0 = performance.now();
  const cleanA = cleanTriangleSoup(positionsA);
  const cleanB = cleanTriangleSoup(positionsB);
  const trisTotal = Math.floor(cleanA.length / 9) + Math.floor(cleanB.length / 9);
  if (trisTotal > MAX_CSG_TRIANGLES) {
    throw new Error(
      `Combined parts have ${trisTotal.toLocaleString()} triangles (limit ${MAX_CSG_TRIANGLES.toLocaleString()}). Decimate first.`,
    );
  }

  const geoA = new THREE.BufferGeometry();
  geoA.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cleanA), 3));
  geoA.computeVertexNormals();
  geoA.computeBoundingBox();

  const geoB = new THREE.BufferGeometry();
  geoB.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cleanB), 3));
  geoB.computeVertexNormals();
  geoB.computeBoundingBox();

  const boxA = geoA.boundingBox!;
  const boxB = geoB.boundingBox!;
  const centerA = boxA.getCenter(new THREE.Vector3());

  // Place Part B right against Part A's positive face along `axis` so the CSG joint aligns cleanly
  const shiftB = new THREE.Vector3(0, 0, 0);
  const contactOrigin: [number, number, number] = [centerA.x, centerA.y, centerA.z];
  if (options.axis === 'z') {
    shiftB.set(
      centerA.x - boxB.getCenter(new THREE.Vector3()).x,
      centerA.y - boxB.getCenter(new THREE.Vector3()).y,
      boxA.max.z - boxB.min.z,
    );
    contactOrigin[2] = boxA.max.z + (options.offsetNormalMm ?? 0);
  } else if (options.axis === 'x') {
    shiftB.set(
      boxA.max.x - boxB.min.x,
      centerA.y - boxB.getCenter(new THREE.Vector3()).y,
      centerA.z - boxB.getCenter(new THREE.Vector3()).z,
    );
    contactOrigin[0] = boxA.max.x + (options.offsetNormalMm ?? 0);
  } else {
    shiftB.set(
      centerA.x - boxB.getCenter(new THREE.Vector3()).x,
      boxA.max.y - boxB.min.y,
      centerA.z - boxB.getCenter(new THREE.Vector3()).z,
    );
    contactOrigin[1] = boxA.max.y + (options.offsetNormalMm ?? 0);
  }
  geoB.translate(shiftB.x, shiftB.y, shiftB.z);

  const brushA = makeBrush(geoA);
  const brushB = makeBrush(geoB);
  geoA.dispose();
  geoB.dispose();

  const frame = buildJointFrame(
    contactOrigin,
    options.axis,
    options.offsetUMm ?? 0,
    options.offsetVMm ?? 0,
    Boolean(options.flipDirection),
  );
  const evaluator = new Evaluator();
  evaluator.useGroups = false;

  const size = Math.max(2, Math.min(80, options.sizeMm));
  const depth = Math.max(2, Math.min(60, options.depthMm));
  const tol = Math.max(0.05, Math.min(1.0, options.toleranceMm));

  const applied = options.flipDirection
    ? applyJointToBrushes(brushB, brushA, frame, options.jointType, size, depth, tol, evaluator)
    : applyJointToBrushes(brushA, brushB, frame, options.jointType, size, depth, tol, evaluator);

  const finalA = options.flipDirection ? applied.partB : applied.partA;
  const finalB = options.flipDirection ? applied.partA : applied.partB;

  const rawParts: Array<{ suffix: string; label: string; brush: Brush }> = [
    { suffix: 'jointA', label: 'Part A (Jointed)', brush: finalA },
    { suffix: 'jointB', label: 'Part B (Jointed)', brush: finalB },
    ...applied.extraParts,
  ];

  const parts: JointCutPart[] = [];
  for (const item of rawParts) {
    const rawPos = extractPositions(item.brush);
    disposeBrush(item.brush);
    const filteredPos = pruneTinyDetachedShells(rawPos);
    if (filteredPos.length >= 9) {
      const norm = normalizePositions(filteredPos);
      parts.push({
        suffix: item.suffix,
        label: item.label,
        positions: norm,
        stlBuffer: encodePositionsToBinaryStl(norm),
      });
    }
  }

  return { parts, durationMs: Math.round(performance.now() - t0), centroid: contactOrigin };
}

export type MeshBooleanOp = 'union' | 'subtract' | 'intersect';

/**
 * True CSG Mesh Boolean (Union / Subtract / Intersect) between two STL triangle soups
 * positioned at `offsetA` and `offsetB` on the build plate (powered by `three-bvh-csg`).
 */
export function booleanStlMeshes(
  positionsA: Float32Array,
  offsetA: { x: number; y: number; z: number },
  positionsB: Float32Array,
  offsetB: { x: number; y: number; z: number },
  op: MeshBooleanOp,
): { stlBuffer: ArrayBuffer; triangles: number; durationMs: number } {
  const t0 = performance.now();
  const cleanA = cleanTriangleSoup(positionsA);
  const cleanB = cleanTriangleSoup(positionsB);
  if (cleanA.length < 27 || cleanB.length < 27) {
    throw new Error('Both meshes must have valid triangles for Mesh Boolean');
  }
  if (cleanA.length / 9 + cleanB.length / 9 > MAX_CSG_TRIANGLES) {
    throw new Error('Meshes exceed maximum triangle budget for Mesh Boolean — decimate first');
  }

  const geoA = new THREE.BufferGeometry();
  geoA.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cleanA), 3));
  geoA.translate(offsetA.x, offsetA.y, offsetA.z);
  geoA.computeVertexNormals();

  const geoB = new THREE.BufferGeometry();
  geoB.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cleanB), 3));
  geoB.translate(offsetB.x, offsetB.y, offsetB.z);
  geoB.computeVertexNormals();

  const brushA = makeBrush(geoA);
  const brushB = makeBrush(geoB);
  geoA.dispose();
  geoB.dispose();

  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  const csgOp = op === 'union' ? ADDITION : op === 'subtract' ? SUBTRACTION : INTERSECTION;
  const resultBrush = evaluator.evaluate(brushA, brushB, csgOp);
  disposeBrush(brushA);
  disposeBrush(brushB);

  const rawPos = extractPositions(resultBrush);
  disposeBrush(resultBrush);
  const filtered = pruneTinyDetachedShells(rawPos);
  if (filtered.length < 9) {
    throw new Error(`Boolean "${op}" produced an empty mesh — ensure the two objects overlap!`);
  }
  const norm = normalizePositions(filtered);
  return {
    stlBuffer: encodePositionsToBinaryStl(norm),
    triangles: Math.floor(norm.length / 9),
    durationMs: Math.round(performance.now() - t0),
  };
}
