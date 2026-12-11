import { describe, expect, it } from 'vitest';
import { createPrimitiveStl } from '@/lib/stl-mesh-ops';
import { buildTriangleAdjacency, computePaintTriangleUpdates } from './paint-bfs';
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
});
