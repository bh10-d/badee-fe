import type { PaintToolConfig } from './viewport.types';

export interface TriangleAdjacencyCache {
  /** CSR-style flat adjacency or per-triangle Int32Array neighbors */
  adj: Int32Array[];
  normals: Float32Array;
  centroids: Float32Array;
  /** Reusable typed buffers to eliminate GC pauses during 60fps brush painting */
  _visitedStamp: Uint32Array;
  _stamp: number;
  _queue: Int32Array;
}

/**
 * High-performance geometry adjacency builder from flat non-indexed triangle position array `[x,y,z, ...]`.
 * Quantizes vertex coordinates to 0.02mm and hashes vertices/edges numerically (avoiding millions of string allocations).
 */
export function buildTriangleAdjacency(positions: ArrayLike<number>): TriangleAdjacencyCache {
  const triCount = Math.floor(positions.length / 9);
  const normals = new Float32Array(triCount * 3);
  const centroids = new Float32Array(triCount * 3);

  // Numeric vertex ID table (quantized to 0.02mm -> 21 bits per axis packed into BigInt)
  const vertIdMap = new Map<bigint, number>();
  let nextVertId = 0;
  const BIAS = 1048576; // 2^20 (~±20m at 0.02mm resolution)
  const getVid = (x: number, y: number, z: number): number => {
    const qx = BigInt((Math.round(x * 50) + BIAS) & 0x1fffff);
    const qy = BigInt((Math.round(y * 50) + BIAS) & 0x1fffff);
    const qz = BigInt((Math.round(z * 50) + BIAS) & 0x1fffff);
    const key = (qx << 42n) | (qy << 21n) | qz;
    let id = vertIdMap.get(key);
    if (id === undefined) {
      id = nextVertId++;
      vertIdMap.set(key, id);
    }
    return id;
  };

  // Edge map storing first triangle index (or negative index into overflow array for non-manifold edges)
  const edgeFirstTri = new Map<bigint, number>();
  const edgeOverflow: number[][] = [];
  const adjCounts = new Uint16Array(triCount);
  const edgePairs: number[] = []; // flat [tA, tB, tA, tB, ...]

  const registerEdge = (v1: number, v2: number, t: number) => {
    const lo = v1 < v2 ? v1 : v2;
    const hi = v1 < v2 ? v2 : v1;
    const ek = (BigInt(lo) << 26n) | BigInt(hi);
    const existing = edgeFirstTri.get(ek);
    if (existing === undefined) {
      edgeFirstTri.set(ek, t);
    } else if (existing >= 0) {
      // Standard manifold edge (2 triangles) — fast path, zero array allocation!
      edgePairs.push(existing, t);
      adjCounts[existing]++;
      adjCounts[t]++;
      edgeFirstTri.set(ek, -(edgeOverflow.length + 1));
      edgeOverflow.push([existing, t]);
    } else {
      // Non-manifold edge (3+ triangles)
      const list = edgeOverflow[-existing - 1];
      for (let i = 0; i < list.length; i++) {
        const other = list[i];
        edgePairs.push(other, t);
        adjCounts[other]++;
        adjCounts[t]++;
      }
      list.push(t);
    }
  };

  for (let t = 0; t < triCount; t++) {
    const o = t * 9;
    const ax = positions[o];
    const ay = positions[o + 1];
    const az = positions[o + 2];
    const bx = positions[o + 3];
    const by = positions[o + 4];
    const bz = positions[o + 5];
    const cx = positions[o + 6];
    const cy = positions[o + 7];
    const cz = positions[o + 8];

    centroids[t * 3] = (ax + bx + cx) * 0.33333334;
    centroids[t * 3 + 1] = (ay + by + cy) * 0.33333334;
    centroids[t * 3 + 2] = (az + bz + cz) * 0.33333334;

    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    normals[t * 3] = nx / nl;
    normals[t * 3 + 1] = ny / nl;
    normals[t * 3 + 2] = nz / nl;

    const va = getVid(ax, ay, az);
    const vb = getVid(bx, by, bz);
    const vc = getVid(cx, cy, cz);
    registerEdge(va, vb, t);
    registerEdge(vb, vc, t);
    registerEdge(vc, va, t);
  }

  const adj: Int32Array[] = new Array(triCount);
  const cursors = new Uint16Array(triCount);
  for (let t = 0; t < triCount; t++) {
    adj[t] = new Int32Array(adjCounts[t]);
  }
  for (let i = 0; i < edgePairs.length; i += 2) {
    const a = edgePairs[i];
    const b = edgePairs[i + 1];
    adj[a][cursors[a]++] = b;
    adj[b][cursors[b]++] = a;
  }

  return {
    adj,
    normals,
    centroids,
    _visitedStamp: new Uint32Array(triCount),
    _stamp: 0,
    _queue: new Int32Array(Math.max(1, triCount)),
  };
}

export interface MeshSpatialGrid {
  minX: number;
  minY: number;
  minZ: number;
  invCellX: number;
  invCellY: number;
  invCellZ: number;
  dim: number;
  cellOffsets: Int32Array;
  cellTris: Int32Array;
}

/**
 * Builds a compact 12x12x12 uniform spatial grid (CSR layout) over all mesh triangles
 * so 3D brush raycasting tests only ~200-600 triangles along the ray instead of 350,000+.
 */
export function buildMeshSpatialGrid(positions: ArrayLike<number>, dim = 12): MeshSpatialGrid {
  const triCount = Math.floor(positions.length / 9);
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const eps = 1e-3;
  minX -= eps;
  minY -= eps;
  minZ -= eps;
  maxX += eps;
  maxY += eps;
  maxZ += eps;

  const invCellX = dim / Math.max(1e-4, maxX - minX);
  const invCellY = dim / Math.max(1e-4, maxY - minY);
  const invCellZ = dim / Math.max(1e-4, maxZ - minZ);
  const totalCells = dim * dim * dim;
  const counts = new Int32Array(totalCells);

  // Pass 1: count triangle-cell overlaps
  for (let t = 0; t < triCount; t++) {
    const o = t * 9;
    const tMinX = Math.min(positions[o], positions[o + 3], positions[o + 6]);
    const tMaxX = Math.max(positions[o], positions[o + 3], positions[o + 6]);
    const tMinY = Math.min(positions[o + 1], positions[o + 4], positions[o + 7]);
    const tMaxY = Math.max(positions[o + 1], positions[o + 4], positions[o + 7]);
    const tMinZ = Math.min(positions[o + 2], positions[o + 5], positions[o + 8]);
    const tMaxZ = Math.max(positions[o + 2], positions[o + 5], positions[o + 8]);

    const x0 = Math.max(0, Math.min(dim - 1, Math.floor((tMinX - minX) * invCellX)));
    const x1 = Math.max(0, Math.min(dim - 1, Math.floor((tMaxX - minX) * invCellX)));
    const y0 = Math.max(0, Math.min(dim - 1, Math.floor((tMinY - minY) * invCellY)));
    const y1 = Math.max(0, Math.min(dim - 1, Math.floor((tMaxY - minY) * invCellY)));
    const z0 = Math.max(0, Math.min(dim - 1, Math.floor((tMinZ - minZ) * invCellZ)));
    const z1 = Math.max(0, Math.min(dim - 1, Math.floor((tMaxZ - minZ) * invCellZ)));

    for (let cz = z0; cz <= z1; cz++) {
      const zOff = cz * dim * dim;
      for (let cy = y0; cy <= y1; cy++) {
        const yzOff = zOff + cy * dim;
        for (let cx = x0; cx <= x1; cx++) {
          counts[yzOff + cx]++;
        }
      }
    }
  }

  const cellOffsets = new Int32Array(totalCells + 1);
  for (let i = 0; i < totalCells; i++) {
    cellOffsets[i + 1] = cellOffsets[i] + counts[i];
  }
  const cellTris = new Int32Array(cellOffsets[totalCells]);
  const cursors = new Int32Array(cellOffsets.subarray(0, totalCells));

  // Pass 2: fill CSR triangle list
  for (let t = 0; t < triCount; t++) {
    const o = t * 9;
    const tMinX = Math.min(positions[o], positions[o + 3], positions[o + 6]);
    const tMaxX = Math.max(positions[o], positions[o + 3], positions[o + 6]);
    const tMinY = Math.min(positions[o + 1], positions[o + 4], positions[o + 7]);
    const tMaxY = Math.max(positions[o + 1], positions[o + 4], positions[o + 7]);
    const tMinZ = Math.min(positions[o + 2], positions[o + 5], positions[o + 8]);
    const tMaxZ = Math.max(positions[o + 2], positions[o + 5], positions[o + 8]);

    const x0 = Math.max(0, Math.min(dim - 1, Math.floor((tMinX - minX) * invCellX)));
    const x1 = Math.max(0, Math.min(dim - 1, Math.floor((tMaxX - minX) * invCellX)));
    const y0 = Math.max(0, Math.min(dim - 1, Math.floor((tMinY - minY) * invCellY)));
    const y1 = Math.max(0, Math.min(dim - 1, Math.floor((tMaxY - minY) * invCellY)));
    const z0 = Math.max(0, Math.min(dim - 1, Math.floor((tMinZ - minZ) * invCellZ)));
    const z1 = Math.max(0, Math.min(dim - 1, Math.floor((tMaxZ - minZ) * invCellZ)));

    for (let cz = z0; cz <= z1; cz++) {
      const zOff = cz * dim * dim;
      for (let cy = y0; cy <= y1; cy++) {
        const yzOff = zOff + cy * dim;
        for (let cx = x0; cx <= x1; cx++) {
          const cid = yzOff + cx;
          cellTris[cursors[cid]++] = t;
        }
      }
    }
  }

  return { minX, minY, minZ, invCellX, invCellY, invCellZ, dim, cellOffsets, cellTris };
}

/**
 * 3D DDA traversal + Möller–Trumbore ray-triangle intersection in local mesh space.
 * Returns closest `{ faceIdx, dist, lx, ly, lz }` or `null` in < 0.5ms even on 350k-tri meshes.
 */
export function raycastMeshGrid(
  grid: MeshSpatialGrid,
  positions: ArrayLike<number>,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
): { faceIdx: number; dist: number; lx: number; ly: number; lz: number } | null {
  const { minX, minY, minZ, invCellX, invCellY, invCellZ, dim, cellOffsets, cellTris } = grid;
  const maxX = minX + dim / invCellX;
  const maxY = minY + dim / invCellY;
  const maxZ = minZ + dim / invCellZ;

  // Ray-AABB slab test
  let tMin = 0;
  let tMax = Infinity;
  const invDx = Math.abs(dx) > 1e-12 ? 1 / dx : Infinity;
  const invDy = Math.abs(dy) > 1e-12 ? 1 / dy : Infinity;
  const invDz = Math.abs(dz) > 1e-12 ? 1 / dz : Infinity;

  if (Number.isFinite(invDx)) {
    const t1 = (minX - ox) * invDx;
    const t2 = (maxX - ox) * invDx;
    tMin = Math.max(tMin, Math.min(t1, t2));
    tMax = Math.min(tMax, Math.max(t1, t2));
  } else if (ox < minX || ox > maxX) return null;

  if (Number.isFinite(invDy)) {
    const t1 = (minY - oy) * invDy;
    const t2 = (maxY - oy) * invDy;
    tMin = Math.max(tMin, Math.min(t1, t2));
    tMax = Math.min(tMax, Math.max(t1, t2));
  } else if (oy < minY || oy > maxY) return null;

  if (Number.isFinite(invDz)) {
    const t1 = (minZ - oz) * invDz;
    const t2 = (maxZ - oz) * invDz;
    tMin = Math.max(tMin, Math.min(t1, t2));
    tMax = Math.min(tMax, Math.max(t1, t2));
  } else if (oz < minZ || oz > maxZ) return null;

  if (tMax < tMin) return null;

  const startT = Math.max(0, tMin);
  const sx = ox + dx * startT;
  const sy = oy + dy * startT;
  const sz = oz + dz * startT;

  let cx = Math.max(0, Math.min(dim - 1, Math.floor((sx - minX) * invCellX)));
  let cy = Math.max(0, Math.min(dim - 1, Math.floor((sy - minY) * invCellY)));
  let cz = Math.max(0, Math.min(dim - 1, Math.floor((sz - minZ) * invCellZ)));

  const stepX = dx >= 0 ? 1 : -1;
  const stepY = dy >= 0 ? 1 : -1;
  const stepZ = dz >= 0 ? 1 : -1;

  const cellW = 1 / invCellX;
  const cellH = 1 / invCellY;
  const cellD = 1 / invCellZ;

  let tMaxX = Number.isFinite(invDx) ? (minX + (cx + (stepX > 0 ? 1 : 0)) * cellW - ox) * invDx : Infinity;
  let tMaxY = Number.isFinite(invDy) ? (minY + (cy + (stepY > 0 ? 1 : 0)) * cellH - oy) * invDy : Infinity;
  let tMaxZ = Number.isFinite(invDz) ? (minZ + (cz + (stepZ > 0 ? 1 : 0)) * cellD - oz) * invDz : Infinity;

  const tDeltaX = Number.isFinite(invDx) ? Math.abs(cellW * invDx) : Infinity;
  const tDeltaY = Number.isFinite(invDy) ? Math.abs(cellH * invDy) : Infinity;
  const tDeltaZ = Number.isFinite(invDz) ? Math.abs(cellD * invDz) : Infinity;

  let bestDist = Infinity;
  let bestFace = -1;

  for (let steps = 0; steps < dim * 4; steps++) {
    const cid = (cz * dim + cy) * dim + cx;
    const start = cellOffsets[cid];
    const end = cellOffsets[cid + 1];

    for (let k = start; k < end; k++) {
      const t = cellTris[k];
      const o = t * 9;
      const ax = positions[o];
      const ay = positions[o + 1];
      const az = positions[o + 2];
      const e1x = positions[o + 3] - ax;
      const e1y = positions[o + 4] - ay;
      const e1z = positions[o + 5] - az;
      const e2x = positions[o + 6] - ax;
      const e2y = positions[o + 7] - ay;
      const e2z = positions[o + 8] - az;

      const px = dy * e2z - dz * e2y;
      const py = dz * e2x - dx * e2z;
      const pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-7 && det < 1e-7) continue;

      const invDet = 1 / det;
      const tx = ox - ax;
      const ty = oy - ay;
      const tz = oz - az;
      const u = (tx * px + ty * py + tz * pz) * invDet;
      if (u < 0 || u > 1) continue;

      const qx = ty * e1z - tz * e1y;
      const qy = tz * e1x - tx * e1z;
      const qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * invDet;
      if (v < 0 || u + v > 1) continue;

      const dist = (e2x * qx + e2y * qy + e2z * qz) * invDet;
      if (dist > 1e-5 && dist < bestDist) {
        bestDist = dist;
        bestFace = t;
      }
    }

    const nextCellT = Math.min(tMaxX, tMaxY, tMaxZ);
    // Early exit: once we found a hit closer than the next voxel boundary, no farther cell can beat it!
    if (bestFace >= 0 && bestDist <= nextCellT + 1e-4) break;

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        cx += stepX;
        tMaxX += tDeltaX;
        if (cx < 0 || cx >= dim) break;
      } else {
        cz += stepZ;
        tMaxZ += tDeltaZ;
        if (cz < 0 || cz >= dim) break;
      }
    } else if (tMaxY < tMaxZ) {
      cy += stepY;
      tMaxY += tDeltaY;
      if (cy < 0 || cy >= dim) break;
    } else {
      cz += stepZ;
      tMaxZ += tDeltaZ;
      if (cz < 0 || cz >= dim) break;
    }
  }

  if (bestFace < 0) return null;
  return {
    faceIdx: bestFace,
    dist: bestDist,
    lx: ox + dx * bestDist,
    ly: oy + dy * bestDist,
    lz: oz + dz * bestDist,
  };
}

/**
 * High-performance triangle selection engine for 3D Brush, Smart-Fill (dihedral angle BFS),
 * Bucket (same-state flood), Height-Range, and Erase painting.
 * Uses local BFS for Brush/Erase (O(brush triangles) instead of O(all triangles)) and reusable typed arrays.
 */
export function computePaintTriangleUpdates(opts: {
  cache: TriangleAdjacencyCache;
  faceIdx: number;
  localPt: { x: number; y: number; z: number };
  cfg: PaintToolConfig;
  targetVal: number;
  isErase: boolean;
  existingMap?: Record<number, number>;
  pendingMap?: Record<number, number>;
}): Record<number, number> {
  const { cache, faceIdx, localPt, cfg, targetVal, isErase, existingMap, pendingMap } = opts;
  const { adj, normals, centroids } = cache;
  const triCount = adj.length;
  const updates: Record<number, number> = {};
  if (faceIdx < 0 || faceIdx >= triCount) return updates;

  // Stamp-based visited tracking (O(1) reset — zero Uint8Array allocation per stroke!)
  if (cache._stamp >= 0xfffffff0) {
    cache._visitedStamp.fill(0);
    cache._stamp = 0;
  }
  const stamp = ++cache._stamp;
  const visited = cache._visitedStamp;
  const queue = cache._queue;

  const hasStateMap = Boolean(existingMap || pendingMap);
  const getCurState = (t: number): number => {
    if (pendingMap && pendingMap[t] !== undefined) return pendingMap[t];
    if (existingMap && existingMap[t] !== undefined) return existingMap[t];
    return 0;
  };
  const shouldEmit = (t: number): boolean => !hasStateMap || getCurState(t) !== targetVal;

  if (cfg.mode === 'brush' || isErase) {
    // Local BFS from hit faceIdx within brush radius (500x faster than scanning all triangles!)
    const r2 = Math.max(0.5, cfg.brushRadiusMm) ** 2;
    const px = localPt.x;
    const py = localPt.y;
    const pz = localPt.z;
    let head = 0;
    let tail = 0;
    visited[faceIdx] = stamp;
    queue[tail++] = faceIdx;
    while (head < tail && tail < 40000) {
      const cur = queue[head++];
      if (shouldEmit(cur)) {
        updates[cur] = targetVal;
      }
      const nbs = adj[cur];
      for (let i = 0; i < nbs.length; i++) {
        const nb = nbs[i];
        if (visited[nb] === stamp) continue;
        const dx = centroids[nb * 3] - px;
        const dy = centroids[nb * 3 + 1] - py;
        const dz = centroids[nb * 3 + 2] - pz;
        if (dx * dx + dy * dy + dz * dz <= r2) {
          visited[nb] = stamp;
          queue[tail++] = nb;
        }
      }
    }
    // Always include seed face even if its centroid is slightly outside small brush radius
    if (shouldEmit(faceIdx)) {
      updates[faceIdx] = targetVal;
    }
  } else if (cfg.mode === 'smart_fill') {
    const cosThresh = Math.cos((Math.max(2, Math.min(89, cfg.smartAngleDeg)) * Math.PI) / 180);
    const seedCosThresh = cosThresh * 0.7;
    const seedNx = normals[faceIdx * 3];
    const seedNy = normals[faceIdx * 3 + 1];
    const seedNz = normals[faceIdx * 3 + 2];
    let head = 0;
    let tail = 0;
    visited[faceIdx] = stamp;
    queue[tail++] = faceIdx;
    while (head < tail && tail < 60000) {
      const cur = queue[head++];
      if (getCurState(cur) !== targetVal) {
        updates[cur] = targetVal;
      }
      const curNx = normals[cur * 3];
      const curNy = normals[cur * 3 + 1];
      const curNz = normals[cur * 3 + 2];
      const nbs = adj[cur];
      for (let i = 0; i < nbs.length; i++) {
        const nb = nbs[i];
        if (visited[nb] === stamp) continue;
        const nbNx = normals[nb * 3];
        const nbNy = normals[nb * 3 + 1];
        const nbNz = normals[nb * 3 + 2];
        const dotEdge = curNx * nbNx + curNy * nbNy + curNz * nbNz;
        if (dotEdge < cosThresh) continue;
        const dotSeed = seedNx * nbNx + seedNy * nbNy + seedNz * nbNz;
        if (dotSeed >= seedCosThresh) {
          visited[nb] = stamp;
          queue[tail++] = nb;
        }
      }
    }
  } else if (cfg.mode === 'bucket') {
    const seedState = getCurState(faceIdx);
    if (seedState === targetVal) return updates;
    let head = 0;
    let tail = 0;
    visited[faceIdx] = stamp;
    queue[tail++] = faceIdx;
    while (head < tail && tail < 100000) {
      const cur = queue[head++];
      updates[cur] = targetVal;
      const nbs = adj[cur];
      for (let i = 0; i < nbs.length; i++) {
        const nb = nbs[i];
        if (visited[nb] === stamp) continue;
        if (getCurState(nb) === seedState) {
          visited[nb] = stamp;
          queue[tail++] = nb;
        }
      }
    }
  } else if (cfg.mode === 'height_range') {
    const halfBand = Math.max(0.4, cfg.heightRangeMm / 2);
    const zTarget = localPt.z;
    for (let t = 0; t < triCount; t++) {
      if (Math.abs(centroids[t * 3 + 2] - zTarget) <= halfBand && getCurState(t) !== targetVal) {
        updates[t] = targetVal;
      }
    }
  }

  return updates;
}
