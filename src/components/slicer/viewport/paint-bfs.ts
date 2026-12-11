import type { PaintToolConfig } from './viewport.types';

export interface TriangleAdjacencyCache {
  adj: Int32Array[];
  normals: Float32Array;
  centroids: Float32Array;
}

/**
 * Pure geometry adjacency builder from flat non-indexed triangle position array `[x,y,z, ...]`.
 * Quantizes vertex coordinates to 0.02mm so shared STL edges weld reliably.
 */
export function buildTriangleAdjacency(positions: ArrayLike<number>): TriangleAdjacencyCache {
  const triCount = Math.floor(positions.length / 9);
  const normals = new Float32Array(triCount * 3);
  const centroids = new Float32Array(triCount * 3);
  const edgeMap = new Map<string, number[]>();
  const adj: Int32Array[] = new Array(triCount);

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

    centroids[t * 3] = (ax + bx + cx) / 3;
    centroids[t * 3 + 1] = (ay + by + cy) / 3;
    centroids[t * 3 + 2] = (az + bz + cz) / 3;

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

    const vk = [
      `${Math.round(ax * 50)},${Math.round(ay * 50)},${Math.round(az * 50)}`,
      `${Math.round(bx * 50)},${Math.round(by * 50)},${Math.round(bz * 50)}`,
      `${Math.round(cx * 50)},${Math.round(cy * 50)},${Math.round(cz * 50)}`,
    ];
    for (let ei = 0; ei < 3; ei++) {
      const k1 = vk[ei];
      const k2 = vk[(ei + 1) % 3];
      const ek = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      const list = edgeMap.get(ek);
      if (list) list.push(t);
      else edgeMap.set(ek, [t]);
    }
  }

  const adjLists: number[][] = Array.from({ length: triCount }, () => []);
  for (const tris of edgeMap.values()) {
    if (tris.length < 2) continue;
    for (let i = 0; i < tris.length; i++) {
      for (let j = i + 1; j < tris.length; j++) {
        adjLists[tris[i]].push(tris[j]);
        adjLists[tris[j]].push(tris[i]);
      }
    }
  }
  for (let t = 0; t < triCount; t++) adj[t] = new Int32Array(adjLists[t]);
  return { adj, normals, centroids };
}

/**
 * Pure triangle selection engine for 3D Brush, Smart-Fill (dihedral angle BFS),
 * Bucket (same-state flood), Height-Range, and Erase painting.
 */
export function computePaintTriangleUpdates(opts: {
  cache: TriangleAdjacencyCache;
  faceIdx: number;
  localPt: { x: number; y: number; z: number };
  cfg: PaintToolConfig;
  targetVal: number;
  isErase: boolean;
  existingMap?: Record<number, number>;
}): Record<number, number> {
  const { cache, faceIdx, localPt, cfg, targetVal, isErase, existingMap } = opts;
  const { adj, normals, centroids } = cache;
  const triCount = adj.length;
  const updates: Record<number, number> = {};
  if (faceIdx < 0 || faceIdx >= triCount) return updates;

  if (cfg.mode === 'brush' || isErase) {
    const r2 = Math.max(0.5, cfg.brushRadiusMm) ** 2;
    updates[faceIdx] = targetVal;
    for (let t = 0; t < triCount; t++) {
      const dx = centroids[t * 3] - localPt.x;
      const dy = centroids[t * 3 + 1] - localPt.y;
      const dz = centroids[t * 3 + 2] - localPt.z;
      if (dx * dx + dy * dy + dz * dz <= r2) {
        updates[t] = targetVal;
      }
    }
  } else if (cfg.mode === 'smart_fill') {
    const cosThresh = Math.cos((Math.max(2, Math.min(89, cfg.smartAngleDeg)) * Math.PI) / 180);
    const seedNx = normals[faceIdx * 3];
    const seedNy = normals[faceIdx * 3 + 1];
    const seedNz = normals[faceIdx * 3 + 2];
    const visited = new Uint8Array(triCount);
    const queue: number[] = [faceIdx];
    visited[faceIdx] = 1;
    let head = 0;
    while (head < queue.length && queue.length < 60000) {
      const cur = queue[head++];
      updates[cur] = targetVal;
      const curNx = normals[cur * 3];
      const curNy = normals[cur * 3 + 1];
      const curNz = normals[cur * 3 + 2];
      for (const nb of adj[cur]) {
        if (visited[nb]) continue;
        const dotEdge = curNx * normals[nb * 3] + curNy * normals[nb * 3 + 1] + curNz * normals[nb * 3 + 2];
        const dotSeed =
          seedNx * normals[nb * 3] + seedNy * normals[nb * 3 + 1] + seedNz * normals[nb * 3 + 2];
        if (dotEdge >= cosThresh && dotSeed >= cosThresh * 0.7) {
          visited[nb] = 1;
          queue.push(nb);
        }
      }
    }
  } else if (cfg.mode === 'bucket') {
    const seedState = existingMap?.[faceIdx] ?? 0;
    const visited = new Uint8Array(triCount);
    const queue: number[] = [faceIdx];
    visited[faceIdx] = 1;
    let head = 0;
    while (head < queue.length && queue.length < 100000) {
      const cur = queue[head++];
      updates[cur] = targetVal;
      for (const nb of adj[cur]) {
        if (visited[nb]) continue;
        if ((existingMap?.[nb] ?? 0) === seedState) {
          visited[nb] = 1;
          queue.push(nb);
        }
      }
    }
  } else if (cfg.mode === 'height_range') {
    const halfBand = Math.max(0.4, cfg.heightRangeMm / 2);
    const zTarget = localPt.z;
    for (let t = 0; t < triCount; t++) {
      if (Math.abs(centroids[t * 3 + 2] - zTarget) <= halfBand) {
        updates[t] = targetVal;
      }
    }
  }

  return updates;
}
