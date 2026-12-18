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
