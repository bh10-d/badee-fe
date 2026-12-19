import { describe, expect, it } from 'vitest';
import {
  computeAdaptiveLayerProfile,
  computeMeshVolumeMm3,
  createUniformLayerProfile,
  layerHeightToRgb,
  paintLayerHeightBand,
  sampleLayerHeightAtZ,
  smoothLayerHeightProfile,
} from './variable-layer-height';
import { createPrimitiveStl, createSphereStl } from './stl-mesh-ops';

describe('variable-layer-height OEM port', () => {
  it('computes accurate cube volume in mm³', () => {
    const cube20 = createPrimitiveStl('cube', 20);
    const vol = computeMeshVolumeMm3(cube20, 1, 1, 1);
    expect(vol).toBeGreaterThan(7990);
    expect(vol).toBeLessThan(8010);
  });

  it('computes finer layers on sloped sphere poles and coarser layers near equator', () => {
    const sphere20 = createSphereStl(20);
    const params = {
      minLayerHeight: 0.08,
      baseLayerHeight: 0.2,
      maxLayerHeight: 0.28,
      firstLayerHeight: 0.2,
      objectHeightMm: 20,
    };
    const profile = computeAdaptiveLayerProfile(sphere20, 1, params, 0.5);
    expect(profile.length).toBeGreaterThan(20);

    const midH = sampleLayerHeightAtZ(profile, 10, 0.2);
    const topH = sampleLayerHeightAtZ(profile, 19.2, 0.2);
    expect(topH).toBeLessThan(midH);
    expect(topH).toBeGreaterThanOrEqual(0.08);
    expect(midH).toBeLessThanOrEqual(0.28);
  });

  it('smooths spiky profile with Gaussian kernel and respects keepMin', () => {
    const base = createUniformLayerProfile({
      minLayerHeight: 0.08,
      baseLayerHeight: 0.2,
      maxLayerHeight: 0.28,
      firstLayerHeight: 0.2,
      objectHeightMm: 40,
    });
    // Introduce a sharp dip at Z=20
    const painted = paintLayerHeightBand(base, 20, -0.1, 3, 0.08, 0.28);
    const smoothed = smoothLayerHeightProfile(
      painted,
      { minLayerHeight: 0.08, maxLayerHeight: 0.28 },
      5,
      false,
    );
    const smoothedKeepMin = smoothLayerHeightProfile(
      painted,
      { minLayerHeight: 0.08, maxLayerHeight: 0.28 },
      5,
      true,
    );

    const dipPainted = sampleLayerHeightAtZ(painted, 20, 0.2);
    const dipSmoothed = sampleLayerHeightAtZ(smoothed, 20, 0.2);
    const dipKeepMin = sampleLayerHeightAtZ(smoothedKeepMin, 20, 0.2);
    expect(dipSmoothed).toBeGreaterThan(dipPainted);
    expect(dipKeepMin).toBeLessThanOrEqual(dipPainted + 1e-4);
  });

  it('maps fine/nominal/coarse heights to green/gray/orange RGB', () => {
    const [fr, fg, fb] = layerHeightToRgb(0.08, 0.08, 0.2, 0.28);
    expect(fg).toBeGreaterThan(fr);
    expect(fg).toBeGreaterThan(fb);

    const [cr, cg, cb] = layerHeightToRgb(0.28, 0.08, 0.2, 0.28);
    expect(cr).toBeGreaterThan(cg);
    expect(cr).toBeGreaterThan(cb);
  });
});
