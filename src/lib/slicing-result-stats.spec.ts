import { describe, expect, it } from 'vitest';
import type { GcodeParseResult } from './plate-parser';
import { buildSlicingResultSummary } from './slicing-result-stats';

const mockParsed: GcodeParseResult = {
  layers: [[], [], []],
  layerZ: [0.2, 0.4, 0.6],
  speedRangeMmS: { min: 30, max: 250 },
  metricRanges: {
    flowMm3S: { min: 1.5, max: 14.8 },
    tempC: { min: 215, max: 220 },
    layerHeightMm: { min: 0.2, max: 0.2 },
    layerTimeSec: { min: 12, max: 45 },
  },
  featureStats: [
    { roleId: 1, label: 'Outer wall', color: '#f97316', estimatedSec: 1200, percent: 45, filamentMeters: 6.2, filamentGrams: 18.5 },
    { roleId: 10, label: 'Support', color: '#22c55e', estimatedSec: 400, percent: 15, filamentMeters: 1.4, filamentGrams: 4.2 },
    { roleId: 12, label: 'Prime tower', color: '#38bdf8', estimatedSec: 180, percent: 7, filamentMeters: 0.8, filamentGrams: 2.4 },
  ],
  filamentUsage: [
    { toolId: 0, filamentGrams: 20.0, filamentMeters: 6.7 },
    { toolId: 1, filamentGrams: 10.0, filamentMeters: 3.35 },
  ],
  truncated: false,
} as unknown as GcodeParseResult;

describe('buildSlicingResultSummary', () => {
  it('extracts OEM Slicing Result breakdown (Model, Support, Flushed, Tower, Temps, Cost)', () => {
    const gcode = `; estimated printing time (normal mode) = 2h 15m 30s
; estimated first layer printing time (normal mode) = 3m 20s
; filament used [cm3] = 16.2, 8.1
; nozzle_temperature = 220
; textured_plate_temp = 60
; total_toolchanges = 12
`;
    const summary = buildSlicingResultSummary({
      gcodeText: gcode,
      gcodeParsed: mockParsed,
      sliceJob: null,
      projectFilaments: [
        { id: 1, material: 'PLA', colorHex: '#111111', nozzleTemp: 220, bedTemp: 60 },
        { id: 2, material: 'PLA', colorHex: '#ff5500', nozzleTemp: 220, bedTemp: 60 },
      ],
      defaultMaterialCode: 'PLA',
    });

    expect(summary.estimatedSec).toBe(2 * 3600 + 15 * 60 + 30);
    expect(summary.firstLayerSec).toBe(200);
    expect(summary.nozzleTempC).toBe(220);
    expect(summary.bedTempC).toBe(60);
    expect(summary.toolchangeCount).toBe(12);
    expect(summary.hasSupport).toBe(true);
    expect(summary.hasTower).toBe(true);
    expect(summary.hasFlushed).toBe(true);
    expect(summary.filaments.length).toBe(2);
    expect(summary.totalGrams).toBeGreaterThan(30);
    expect(summary.estimatedCostVnd).toBeGreaterThan(5000);
    expect(summary.maxSpeedMmS).toBe(250);
    expect(summary.maxFlowMm3S).toBe(14.8);
  });
});
