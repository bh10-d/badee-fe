import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

/**
 * Pure-TypeScript 3D STL Geometry Operations for the Web Slicer 19-Tool Plater Toolbar:
 * - Binary STL encoder (so every edit produces a real sliceable .STL!)
 * - Planar Z-Cut (`Cut (C)`) with exact triangle clipping
 * - Mirror X/Y/Z with winding-order preservation
 * - Connected-component Split to Objects
 * - 6-Axis Auto-Orient (maximizes flat bed contact)
 * - Watertight Primitive Generators (Cube, Cylinder, Disc) & 3D Text Emboss Plaque
 */

export function encodePositionsToBinaryStl(positions: Float32Array): ArrayBuffer {
  const triCount = Math.floor(positions.length / 9);
  const buffer = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buffer);
  const header = 'Badee Web Slicer Binary STL';
  for (let i = 0; i < header.length; i++) view.setUint8(i, header.charCodeAt(i));
  view.setUint32(80, triCount, true);

  let offset = 84;
  for (let i = 0; i < triCount; i++) {
    const b = i * 9;
    const x1 = positions[b],
      y1 = positions[b + 1],
      z1 = positions[b + 2];
    const x2 = positions[b + 3],
      y2 = positions[b + 4],
      z2 = positions[b + 5];
    const x3 = positions[b + 6],
      y3 = positions[b + 7],
      z3 = positions[b + 8];

    const ux = x2 - x1,
      uy = y2 - y1,
      uz = z2 - z1;
    const vx = x3 - x1,
      vy = y3 - y1,
      vz = z3 - z1;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);
    view.setFloat32(offset + 12, x1, true);
    view.setFloat32(offset + 16, y1, true);
    view.setFloat32(offset + 20, z1, true);
    view.setFloat32(offset + 24, x2, true);
    view.setFloat32(offset + 28, y2, true);
    view.setFloat32(offset + 32, z2, true);
    view.setFloat32(offset + 36, x3, true);
    view.setFloat32(offset + 40, y3, true);
    view.setFloat32(offset + 44, z3, true);
    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }
  return buffer;
}

/** Recenter X/Y and seat minZ = 0 */
export function normalizePositions(positions: Float32Array): Float32Array {
  const out = new Float32Array(positions);
  let minX = Infinity,
    maxX = -Infinity;
  let minY = Infinity,
    maxY = -Infinity;
  let minZ = Infinity;
  for (let i = 0; i < out.length; i += 3) {
    if (out[i] < minX) minX = out[i];
    if (out[i] > maxX) maxX = out[i];
    if (out[i + 1] < minY) minY = out[i + 1];
    if (out[i + 1] > maxY) maxY = out[i + 1];
    if (out[i + 2] < minZ) minZ = out[i + 2];
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  for (let i = 0; i < out.length; i += 3) {
    out[i] -= cx;
    out[i + 1] -= cy;
    out[i + 2] -= minZ;
  }
  return out;
}

/** Mirror along X, Y, or Z axis while reversing triangle winding order so normals remain outward */
export function mirrorStlAxis(positions: Float32Array, axis: 'x' | 'y' | 'z'): Float32Array {
  const out = new Float32Array(positions.length);
  const flipX = axis === 'x' ? -1 : 1;
  const flipY = axis === 'y' ? -1 : 1;
  const flipZ = axis === 'z' ? -1 : 1;
  for (let i = 0; i < positions.length; i += 9) {
    // Swap v2 and v3 to preserve outward winding after reflection
    out[i] = positions[i] * flipX;
    out[i + 1] = positions[i + 1] * flipY;
    out[i + 2] = positions[i + 2] * flipZ;

    out[i + 3] = positions[i + 6] * flipX;
    out[i + 4] = positions[i + 7] * flipY;
    out[i + 5] = positions[i + 8] * flipZ;

    out[i + 6] = positions[i + 3] * flipX;
    out[i + 7] = positions[i + 4] * flipY;
    out[i + 8] = positions[i + 5] * flipZ;
  }
  return normalizePositions(out);
}

/** Exact Planar Z-Cut: splits mesh at `cutZMm` into Lower and Upper triangle soups */
export function cutStlAtZ(
  positions: Float32Array,
  cutZMm: number,
): { lower: Float32Array; upper: Float32Array } {
  const lower: number[] = [];
  const upper: number[] = [];

  type V3 = [number, number, number];
  const lerp = (a: V3, b: V3, t: number): V3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const pushTri = (arr: number[], a: V3, b: V3, c: V3) => {
    arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let i = 0; i < positions.length; i += 9) {
    const verts: V3[] = [
      [positions[i], positions[i + 1], positions[i + 2]],
      [positions[i + 3], positions[i + 4], positions[i + 5]],
      [positions[i + 6], positions[i + 7], positions[i + 8]],
    ];
    const d = verts.map((v) => v[2] - cutZMm);
    const above = [0, 1, 2].filter((idx) => d[idx] >= 0);
    const below = [0, 1, 2].filter((idx) => d[idx] < 0);

    if (above.length === 3) {
      pushTri(upper, verts[0], verts[1], verts[2]);
    } else if (below.length === 3) {
      pushTri(lower, verts[0], verts[1], verts[2]);
    } else if (above.length === 1) {
      const a = verts[above[0]],
        b1 = verts[below[0]],
        b2 = verts[below[1]];
      const t1 = d[above[0]] / (d[above[0]] - d[below[0]]);
      const t2 = d[above[0]] / (d[above[0]] - d[below[1]]);
      const p1 = lerp(a, b1, t1);
      const p2 = lerp(a, b2, t2);
      pushTri(upper, a, p1, p2);
      pushTri(lower, b1, b2, p2);
      pushTri(lower, b1, p2, p1);
    } else {
      const b = verts[below[0]],
        a1 = verts[above[0]],
        a2 = verts[above[1]];
      const t1 = d[below[0]] / (d[below[0]] - d[above[0]]);
      const t2 = d[below[0]] / (d[below[0]] - d[above[1]]);
      const p1 = lerp(b, a1, t1);
      const p2 = lerp(b, a2, t2);
      pushTri(lower, b, p1, p2);
      pushTri(upper, a1, a2, p2);
      pushTri(upper, a1, p2, p1);
    }
  }

  return {
    lower: lower.length >= 9 ? normalizePositions(new Float32Array(lower)) : new Float32Array(0),
    upper: upper.length >= 9 ? normalizePositions(new Float32Array(upper)) : new Float32Array(0),
  };
}

/** Splits a multi-island STL into separate connected-component objects */
export function splitStlToObjects(positions: Float32Array): Float32Array[] {
  const triCount = Math.floor(positions.length / 9);
  if (triCount === 0) return [];

  const parent = new Int32Array(triCount);
  for (let i = 0; i < triCount; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a),
      rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const vertMap = new Map<string, number>();
  for (let t = 0; t < triCount; t++) {
    const b = t * 9;
    for (let v = 0; v < 3; v++) {
      const key = `${Math.round(positions[b + v * 3] * 100)}_${Math.round(
        positions[b + v * 3 + 1] * 100,
      )}_${Math.round(positions[b + v * 3 + 2] * 100)}`;
      const prev = vertMap.get(key);
      if (prev === undefined) vertMap.set(key, t);
      else union(prev, t);
    }
  }

  const buckets = new Map<number, number[]>();
  for (let t = 0; t < triCount; t++) {
    const r = find(t);
    let arr = buckets.get(r);
    if (!arr) {
      arr = [];
      buckets.set(r, arr);
    }
    const b = t * 9;
    for (let k = 0; k < 9; k++) arr.push(positions[b + k]);
  }

  return Array.from(buckets.values())
    .filter((a) => a.length >= 9)
    .map((a) => normalizePositions(new Float32Array(a)));
}

/** 6-Axis Auto-Orient: selects the cardinal orientation with maximum flat bed contact area */
export function autoOrientStlFlattestBase(positions: Float32Array): Float32Array {
  const rotations: Array<(x: number, y: number, z: number) => [number, number, number]> = [
    (x, y, z) => [x, y, z],
    (x, y, z) => [x, -y, -z],
    (x, y, z) => [x, -z, y],
    (x, y, z) => [x, z, -y],
    (x, y, z) => [-z, y, x],
    (x, y, z) => [z, y, -x],
  ];

  let bestScore = -1;
  let bestPos = positions;

  for (const rot of rotations) {
    const cand = new Float32Array(positions.length);
    let minZ = Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      const [rx, ry, rz] = rot(positions[i], positions[i + 1], positions[i + 2]);
      cand[i] = rx;
      cand[i + 1] = ry;
      cand[i + 2] = rz;
      if (rz < minZ) minZ = rz;
    }

    let contactArea = 0;
    for (let i = 0; i < cand.length; i += 9) {
      const z1 = cand[i + 2] - minZ;
      const z2 = cand[i + 5] - minZ;
      const z3 = cand[i + 8] - minZ;
      if (z1 < 0.4 && z2 < 0.4 && z3 < 0.4) {
        const ux = cand[i + 3] - cand[i],
          uy = cand[i + 4] - cand[i + 1],
          uz = cand[i + 5] - cand[i + 2];
        const vx = cand[i + 6] - cand[i],
          vy = cand[i + 7] - cand[i + 1],
          vz = cand[i + 8] - cand[i + 2];
        // Cross product Z component: negative means downward-facing outer base triangle
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-6 && nz / len < -0.5) {
          contactArea += Math.abs(nz) * 0.5;
        }
      }
    }
    if (contactArea > bestScore) {
      bestScore = contactArea;
      bestPos = cand;
    }
  }

  return normalizePositions(bestPos);
}

/** Creates a watertight box primitive (used for Cube, Calibration blocks, and 3D Text voxels) */
function appendBox(arr: number[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const t = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const q = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
  ) => {
    t(a, b, c);
    t(a, c, d);
  };
  // Bottom (-Z)
  q([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);
  // Top (+Z)
  q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  // Front (-Y)
  q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  // Back (+Y)
  q([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);
  // Left (-X)
  q([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);
  // Right (+X)
  q([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
}

export function createPrimitiveStl(shape: 'cube' | 'cylinder' | 'disc', sizeMm = 20): Float32Array {
  const arr: number[] = [];
  const h = shape === 'disc' ? 3 : sizeMm;
  if (shape === 'cube') {
    const half = sizeMm / 2;
    appendBox(arr, -half, -half, 0, half, half, h);
  } else {
    const r = sizeMm / 2;
    const segs = 36;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const x0 = Math.cos(a0) * r,
        y0 = Math.sin(a0) * r;
      const x1 = Math.cos(a1) * r,
        y1 = Math.sin(a1) * r;
      // Top
      arr.push(0, 0, h, x0, y0, h, x1, y1, h);
      // Bottom
      arr.push(0, 0, 0, x1, y1, 0, x0, y0, 0);
      // Side
      arr.push(x0, y0, 0, x1, y1, 0, x1, y1, h);
      arr.push(x0, y0, 0, x1, y1, h, x0, y0, h);
    }
  }
  return normalizePositions(new Float32Array(arr));
}

/** Creates a 3D embossed text plaque using canvas rasterization into crisp extruded bars */
export function createTextPlaqueStl(text: string, heightMm = 4): Float32Array {
  const clean = (text.trim() || 'ELEGOO').slice(0, 14).toUpperCase();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(48, clean.length * 14);
  canvas.height = 18;
  const ctx = canvas.getContext('2d');
  const arr: number[] = [];
  const cell = 1.4;
  const plaqueW = canvas.width * cell + 6;
  const plaqueH = canvas.height * cell + 6;

  // Base plaque
  appendBox(arr, -plaqueW / 2, -plaqueH / 2, 0, plaqueW / 2, plaqueH / 2, 1.8);

  if (ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(clean, canvas.width / 2, canvas.height / 2);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    for (let y = 0; y < canvas.height; y++) {
      let runStart = -1;
      for (let x = 0; x <= canvas.width; x++) {
        const on = x < canvas.width && img[(y * canvas.width + x) * 4] > 110;
        if (on && runStart === -1) runStart = x;
        if (!on && runStart !== -1) {
          const x0 = -plaqueW / 2 + 3 + runStart * cell;
          const x1 = -plaqueW / 2 + 3 + x * cell;
          const y0 = plaqueH / 2 - 3 - (y + 1) * cell;
          const y1 = plaqueH / 2 - 3 - y * cell;
          appendBox(arr, x0, y0, 1.8, x1, y1, 1.8 + Math.max(1, heightMm));
          runStart = -1;
        }
      }
    }
  }
  return normalizePositions(new Float32Array(arr));
}

export interface StlTransformParams {
  rotX: number;
  rotY: number;
  rotZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

/**
 * Bakes viewport rotation (°) and scale (%) into STL Z-up coordinates before cutting/decimating
 * so cutPlaneZ and joint dimensions match the transformed 3D mesh visible on the build plate.
 */
export function bakeStlTransform(
  positions: Float32Array,
  transform: StlTransformParams | null | undefined,
): Float32Array {
  if (!transform) return new Float32Array(positions);
  const { rotX, rotY, rotZ, scaleX, scaleY, scaleZ } = transform;
  const nearIdentityRot = Math.abs(rotX) < 0.05 && Math.abs(rotY) < 0.05 && Math.abs(rotZ) < 0.05;
  const nearIdentityScale =
    Math.abs(scaleX - 100) < 0.05 && Math.abs(scaleY - 100) < 0.05 && Math.abs(scaleZ - 100) < 0.05;
  if (nearIdentityRot && nearIdentityScale) {
    return new Float32Array(positions);
  }

  const degToRad = Math.PI / 180;
  const sx = Math.max(0.01, scaleX / 100);
  const sy = Math.max(0.01, scaleY / 100);
  const sz = Math.max(0.01, scaleZ / 100);

  const finalMatrix = new Matrix4().compose(
    new Vector3(0, 0, 0),
    new Quaternion().setFromEuler(new Euler(rotX * degToRad, rotY * degToRad, rotZ * degToRad, 'XYZ')),
    new Vector3(sx, sy, sz),
  );

  const out = new Float32Array(positions.length);
  const v = new Vector3();
  for (let i = 0; i + 2 < positions.length; i += 3) {
    v.set(positions[i], positions[i + 1], positions[i + 2]).applyMatrix4(finalMatrix);
    out[i] = v.x;
    out[i + 1] = v.y;
    out[i + 2] = v.z;
  }
  return normalizePositions(out);
}

/**
 * Splits an STL into connected components while preserving each part's exact 3D position
 * relative to the original assembly bounding box (for Multi-Color Split to Parts).
 */
export function splitStlToParts(positions: Float32Array): Array<{
  positions: Float32Array;
  localOffsetMm: { x: number; y: number; z: number };
}> {
  const triCount = Math.floor(positions.length / 9);
  if (triCount === 0) return [];

  const parent = new Int32Array(triCount);
  for (let i = 0; i < triCount; i++) parent[i] = i;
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

  const vertMap = new Map<string, number>();
  for (let t = 0; t < triCount; t++) {
    const b = t * 9;
    for (let v = 0; v < 3; v++) {
      const key = `${Math.round(positions[b + v * 3] * 100)}_${Math.round(
        positions[b + v * 3 + 1] * 100,
      )}_${Math.round(positions[b + v * 3 + 2] * 100)}`;
      const prev = vertMap.get(key);
      if (prev === undefined) vertMap.set(key, t);
      else unite(prev, t);
    }
  }

  const buckets = new Map<number, number[]>();
  for (let t = 0; t < triCount; t++) {
    const r = find(t);
    let arr = buckets.get(r);
    if (!arr) {
      arr = [];
      buckets.set(r, arr);
    }
    const b = t * 9;
    for (let k = 0; k < 9; k++) arr.push(positions[b + k]);
  }

  // Compute parent bounding center & minZ
  let pMinX = Infinity,
    pMaxX = -Infinity,
    pMinY = Infinity,
    pMaxY = -Infinity,
    pMinZ = Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    if (positions[i] < pMinX) pMinX = positions[i];
    if (positions[i] > pMaxX) pMaxX = positions[i];
    if (positions[i + 1] < pMinY) pMinY = positions[i + 1];
    if (positions[i + 1] > pMaxY) pMaxY = positions[i + 1];
    if (positions[i + 2] < pMinZ) pMinZ = positions[i + 2];
  }
  const pCx = Number.isFinite(pMinX) ? (pMinX + pMaxX) / 2 : 0;
  const pCy = Number.isFinite(pMinY) ? (pMinY + pMaxY) / 2 : 0;
  const pZ0 = Number.isFinite(pMinZ) ? pMinZ : 0;

  return Array.from(buckets.values())
    .filter((a) => a.length >= 9)
    .map((arr) => {
      const raw = new Float32Array(arr);
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity,
        minZ = Infinity;
      for (let i = 0; i < raw.length; i += 3) {
        if (raw[i] < minX) minX = raw[i];
        if (raw[i] > maxX) maxX = raw[i];
        if (raw[i + 1] < minY) minY = raw[i + 1];
        if (raw[i + 1] > maxY) maxY = raw[i + 1];
        if (raw[i + 2] < minZ) minZ = raw[i + 2];
      }
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const centered = new Float32Array(raw.length);
      for (let i = 0; i < raw.length; i += 3) {
        centered[i] = raw[i] - cx;
        centered[i + 1] = raw[i + 1] - cy;
        centered[i + 2] = raw[i + 2] - minZ;
      }
      return {
        positions: centered,
        localOffsetMm: {
          x: Number((cx - pCx).toFixed(3)),
          y: Number((cy - pCy).toFixed(3)),
          z: Number((minZ - pZ0).toFixed(3)),
        },
      };
    });
}

/** Watertight UV sphere primitive (for negative volumes & modifier regions). */
export function createSphereStl(diameterMm = 20, segs = 20): Float32Array {
  const r = Math.max(2, diameterMm / 2);
  const arr: number[] = [];
  const rings = Math.max(8, Math.floor(segs * 0.75));
  const pt = (i: number, j: number): [number, number, number] => {
    const phi = (i / rings) * Math.PI;
    const theta = (j / segs) * Math.PI * 2;
    return [r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r + r * Math.cos(phi)];
  };
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const p00 = pt(i, j);
      const p10 = pt(i + 1, j);
      const p11 = pt(i + 1, j + 1);
      const p01 = pt(i, j + 1);
      if (i > 0) arr.push(...p00, ...p10, ...p01);
      if (i < rings - 1) arr.push(...p10, ...p11, ...p01);
    }
  }
  return normalizePositions(new Float32Array(arr));
}

/**
 * 2D Bin-Packing Auto-Arrange (Next-Fit Decreasing Height shelf packing centered on build plate).
 * Avoids edges and keeps spacing `gapMm` between items.
 */
export function compute2dAutoArrange(
  items: Array<{ id: string; widthMm: number; depthMm: number }>,
  bedWidthMm: number,
  bedDepthMm: number,
  gapMm = 8,
): Array<{ id: string; posX: number; posY: number; fits: boolean }> {
  if (items.length === 0) return [];
  const usableW = Math.max(40, bedWidthMm - 24);
  const usableD = Math.max(40, bedDepthMm - 24);

  const sorted = [...items].sort((a, b) => Math.max(b.depthMm, b.widthMm) - Math.max(a.depthMm, a.widthMm));

  interface Placed {
    id: string;
    x: number;
    y: number;
    w: number;
    d: number;
    fits: boolean;
  }
  const placed: Placed[] = [];
  let cursorX = 0;
  let cursorY = 0;
  let rowH = 0;

  for (const it of sorted) {
    const w = Math.max(4, it.widthMm);
    const d = Math.max(4, it.depthMm);
    if (cursorX > 0 && cursorX + w > usableW) {
      cursorX = 0;
      cursorY += rowH + gapMm;
      rowH = 0;
    }
    const fits = cursorX + w <= usableW && cursorY + d <= usableD;
    placed.push({ id: it.id, x: cursorX + w / 2, y: cursorY + d / 2, w, d, fits });
    cursorX += w + gapMm;
    if (d > rowH) rowH = d;
  }

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of placed) {
    if (p.x - p.w / 2 < minX) minX = p.x - p.w / 2;
    if (p.x + p.w / 2 > maxX) maxX = p.x + p.w / 2;
    if (p.y - p.d / 2 < minY) minY = p.y - p.d / 2;
    if (p.y + p.d / 2 > maxY) maxY = p.y + p.d / 2;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return placed.map((p) => ({
    id: p.id,
    posX: Number((p.x - cx).toFixed(1)),
    posY: Number((p.y - cy).toFixed(1)),
    fits: p.fits,
  }));
}

/**
 * Computes Euler rotation (degrees, XYZ) in STL Z-up space that rotates `faceNormalStl`
 * so the clicked face lies completely flat against the build plate (-Z).
 */
export function computeLayOnFaceRotation(
  faceNormalStl: [number, number, number],
  currentEulerDeg?: { rotX: number; rotY: number; rotZ: number },
): { rotX: number; rotY: number; rotZ: number } {
  const n = new Vector3(faceNormalStl[0], faceNormalStl[1], faceNormalStl[2]);
  if (n.lengthSq() < 1e-8) return currentEulerDeg ?? { rotX: 0, rotY: 0, rotZ: 0 };
  n.normalize();

  const targetDown = new Vector3(0, 0, -1);
  const deltaQ = new Quaternion();
  const dot = n.dot(targetDown);
  if (dot < -0.9999) {
    // Flip 180° around X axis
    deltaQ.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
  } else if (dot > 0.9999) {
    deltaQ.identity();
  } else {
    deltaQ.setFromUnitVectors(n, targetDown);
  }

  const deg2rad = Math.PI / 180;
  const curQ = currentEulerDeg
    ? new Quaternion().setFromEuler(
        new Euler(
          currentEulerDeg.rotX * deg2rad,
          currentEulerDeg.rotY * deg2rad,
          currentEulerDeg.rotZ * deg2rad,
          'XYZ',
        ),
      )
    : new Quaternion();

  const finalQ = deltaQ.multiply(curQ);
  const outEuler = new Euler().setFromQuaternion(finalQ, 'XYZ');
  const rad2deg = 180 / Math.PI;
  const cleanZero = (v: number) => (Object.is(v, -0) ? 0 : v);
  return {
    rotX: cleanZero(Math.round(outEuler.x * rad2deg * 10) / 10),
    rotY: cleanZero(Math.round(outEuler.y * rad2deg * 10) / 10),
    rotZ: cleanZero(Math.round(outEuler.z * rad2deg * 10) / 10),
  };
}
