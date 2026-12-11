import { describe, expect, it } from 'vitest';
import { resolveMachineEnvelope } from './print-quality-analyzer';
import {
  normalizeSceneOrientationSignals,
  type SurfaceDiagnosticSignals,
  synthesizeRefinementStrategies,
} from './refinement-strategy-advisor';

function makeStatueSignals(overrides: Partial<SurfaceDiagnosticSignals> = {}): SurfaceDiagnosticSignals {
  return {
    geometryClass: 'organic_curved',
    layerHeightMm: 0.2,
    wallLoops: 3,
    sizeMm: { x: 42, y: 40, z: 99 },
    slendernessRatio: 2.48,
    supportRatio: 0.18,
    hasTreeSupport: true,
    supportStyle: 'default',
    supportOnBuildPlateOnly: false,
    supportTopZDistanceMm: 0.2,
    brimType: 'no_brim',
    brimWidthMm: 0,
    onlyOneWallTop: true,
    preciseOuterWall: true,
    topSurfacePattern: 'monotonicline',
    infillWallOverlapPct: 15,
    exposedMidTopSurfaceLayers: 14,
    midTopSurfaceSegCount: 380,
    midTopShortStrokeRatio: 0.78,
    exposedTopZones: [
      {
        startLayer: 284,
        endLayer: 297,
        zStartMm: 56.8,
        zEndMm: 59.4,
        layerCount: 14,
        topSegments: 290,
        shortStrokeRatio: 0.8,
        avgStrokeMm: 1.85,
      },
    ],
    slopeOverlapAnalysis: {
      layerHeightMm: 0.2,
      outerWallLineWidthMm: 0.42,
      wallLoops: 3,
      onlyOneWallTop: true,
      topSurfacePattern: 'monotonicline',
      infillWallOverlapPct: 15,
      singleWallCoveredAngleDeg: 25,
      stepOverAt12DegMm: 0.94,
      geometryClass: 'organic_curved',
      hasTreeSupport: true,
    },
    activeIssueCategories: ['shallow_slope_top_exposure'],
    ...overrides,
  };
}

describe('frontend refinement-strategy-advisor mirror', () => {
  const envelope = resolveMachineEnvelope('anycubic', 'kobra-x', { nozzle_diameter: 0.4 });

  it('produces both local_fine_z_bands (0.10mm + Normal Snug) and tilt_statue_reorient (-30°)', () => {
    const strategies = synthesizeRefinementStrategies({
      surfaceSignals: makeStatueSignals(),
      knowledgeSignals: { hasCriticalHardwareAlerts: false, citations: [] },
      sceneSignals: normalizeSceneOrientationSignals({
        objectCount: 1,
        maxTiltDeg: 0,
        buildVolumeMm: { x: 260, y: 260, z: 260 },
      }),
      machineEnvelope: envelope,
      hiddenKeysFilter: {
        process: new Set<string>(),
        filament: new Set<string>(),
        machine: new Set<string>(),
      },
      lang: 'vi',
    });

    expect(strategies.map((s) => s.id)).toEqual(['local_fine_z_bands', 'tilt_statue_reorient']);
    expect(strategies[0].heightRanges[0].overrides.layer_height).toBe(0.1);
    expect(strategies[0].parameterPatches.find((p) => p.key === 'support_type')?.to).toBe('normal(auto)');
    expect(strategies[1].transformIntent?.angleDeg).toBe(-30);
  });

  it('blocks tilt strategy when model exceeds printer bed envelope after 30° tilt', () => {
    const strategies = synthesizeRefinementStrategies({
      surfaceSignals: makeStatueSignals({ sizeMm: { x: 110, y: 110, z: 210 } }),
      knowledgeSignals: { hasCriticalHardwareAlerts: false, citations: [] },
      sceneSignals: normalizeSceneOrientationSignals({
        objectCount: 1,
        maxTiltDeg: 0,
        buildVolumeMm: { x: 180, y: 180, z: 180 },
      }),
      machineEnvelope: resolveMachineEnvelope('bambu', 'a1-mini', { nozzle_diameter: 0.4 }),
      lang: 'vi',
    });

    expect(strategies.some((s) => s.id === 'tilt_statue_reorient')).toBe(false);
    expect(strategies.some((s) => s.id === 'local_fine_z_bands')).toBe(true);
  });
});
