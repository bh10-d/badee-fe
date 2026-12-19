import { describe, expect, it } from 'vitest';
import { createPrimitiveStl } from '@/lib/stl-mesh-ops';
import {
  buildMeshSpatialGrid,
  buildTriangleAdjacency,
  computePaintTriangleUpdates,
  raycastMeshGrid,
} from './paint-bfs';
import type { PaintToolConfig } from './viewport.types';

const baseCfg: PaintToolConfig = {
  mode: 'smart_fill',
  brushRadiusMm: 6,
  smartAngleDeg: 25,
  heightRangeMm: 4,
  activeFilamentId: 2,
  supportState: 1,
  seamState: 1,
};

describe('paint-bfs', () => {
  it('builds manifold triangle adjacency for a 12-triangle cube (3 edge neighbors per face)', () => {
    const cube = createPrimitiveStl('cube', 20);
    const cache = buildTriangleAdjacency(cube);
    expect(cache.adj).toHaveLength(12);
    for (const neighbors of cache.adj) {
      expect(neighbors.length).toBe(3);
    }
  });

  it('smart_fill floods only the coplanar cube face (2 triangles) and stops at 90-degree edges', () => {
    const cube = createPrimitiveStl('cube', 20);
    const cache = buildTriangleAdjacency(cube);
    const updates = computePaintTriangleUpdates({
      cache,
      faceIdx: 0,
      localPt: { x: 0, y: 0, z: 0 },
      cfg: { ...baseCfg, mode: 'smart_fill', smartAngleDeg: 30 },
      targetVal: 2,
      isErase: false,
    });
    expect(Object.keys(updates)).toHaveLength(2);
    expect(Object.values(updates).every((v) => v === 2)).toBe(true);
  });

  it('bucket floods all connected unpainted triangles across the entire cube', () => {
    const cube = createPrimitiveStl('cube', 20);
    const cache = buildTriangleAdjacency(cube);
    const updates = computePaintTriangleUpdates({
      cache,
      faceIdx: 0,
      localPt: { x: 0, y: 0, z: 0 },
      cfg: { ...baseCfg, mode: 'bucket' },
      targetVal: 3,
      isErase: false,
      existingMap: {},
    });
    expect(Object.keys(updates)).toHaveLength(12);
  });

  it('height_range selects only triangles whose Z centroid falls inside the horizontal band', () => {
    const cube = createPrimitiveStl('cube', 20);
    const cache = buildTriangleAdjacency(cube);
    // Top face has centroid Z = 20; bottom face Z = 0; side faces Z = 6.67 or 13.33
    const updates = computePaintTriangleUpdates({
      cache,
      faceIdx: 2,
      localPt: { x: 0, y: 0, z: 20 },
      cfg: { ...baseCfg, mode: 'height_range', heightRangeMm: 2 },
      targetVal: 4,
      isErase: false,
    });
    expect(Object.keys(updates)).toHaveLength(2);
  });

  it('erase overrides active mode and clears only triangles within brushRadiusMm', () => {
    const cube = createPrimitiveStl('cube', 20);
    const cache = buildTriangleAdjacency(cube);
    const updates = computePaintTriangleUpdates({
      cache,
      faceIdx: 0,
      localPt: { x: cache.centroids[0], y: cache.centroids[1], z: cache.centroids[2] },
      cfg: { ...baseCfg, mode: 'bucket', brushRadiusMm: 2 },
      targetVal: 0,
      isErase: true,
    });
    expect(updates[0]).toBe(0);
    expect(Object.keys(updates).length).toBeLessThan(12);
  });

  it('raycasts a grid mesh accurately via 3D DDA spatial grid', () => {
    // 20x20 subdivided plane at z=0 spanning [0..40, 0..40]
    const quads = 20;
    const step = 2;
    const pos = new Float32Array(quads * quads * 18);
    let p = 0;
    for (let y = 0; y < quads; y++) {
      for (let x = 0; x < quads; x++) {
        const x0 = x * step;
        const y0 = y * step;
        const x1 = x0 + step;
        const y1 = y0 + step;
        pos.set([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0], p);
        p += 18;
      }
    }
    const grid = buildMeshSpatialGrid(pos, 8);
    // Cast ray straight down from (10.5, 10.5, 50)
    const hit = raycastMeshGrid(grid, pos, 10.5, 10.5, 50, 0, 0, -1);
    expect(hit).not.toBeNull();
    expect(hit!.dist).toBeCloseTo(50, 2);
    expect(hit!.lx).toBeCloseTo(10.5, 2);
    expect(hit!.ly).toBeCloseTo(10.5, 2);
    expect(hit!.lz).toBeCloseTo(0, 2);

    // Ray outside bounds should miss
    const miss = raycastMeshGrid(grid, pos, 200, 200, 50, 0, 0, -1);
    expect(miss).toBeNull();
  });
});
