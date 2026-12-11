import { describe, expect, it } from 'vitest';
import {
  BAMBU_FILAMENT_PRESETS,
  BAMBU_MACHINE_PRESETS,
  BAMBU_PROCESS_PRESETS,
} from '@/data/presets/bambu.presets';
import type { SlicerSettings } from '@/types';
import { derivePatchedSlicerSettings, numVal, sanitizeParamMap } from './slicer-studio.helpers';

describe('slicer-studio.helpers', () => {
  it('numVal rejects empty/whitespace/boolean inputs and preserves numeric strings and zero', () => {
    expect(numVal(undefined, 30)).toBe(30);
    expect(numVal('', 30)).toBe(30);
    expect(numVal('   ', 30)).toBe(30);
    expect(numVal('%', 30)).toBe(30);
    expect(numVal(true, 30)).toBe(30);
    expect(numVal(false, 30)).toBe(30);
    expect(numVal('not-a-number', 30)).toBe(30);

    expect(numVal(0, 30)).toBe(0);
    expect(numVal('0', 30)).toBe(0);
    expect(numVal('15%', 10)).toBe(15);
    expect(numVal('0.16', 0.2)).toBe(0.16);
  });

  it('sanitizeParamMap strips undefined, null, objects, and non-finite numbers', () => {
    const dirty = {
      okStr: 'classic',
      okNum: 60,
      okBool: true,
      badNan: Number.NaN,
      badInf: Number.POSITIVE_INFINITY,
      badNull: null,
      badUndefined: undefined,
    } as unknown as Record<string, string | number | boolean>;

    expect(sanitizeParamMap(dirty)).toEqual({
      okStr: 'classic',
      okNum: 60,
      okBool: true,
    });
  });

  it('derivePatchedSlicerSettings preserves base overhangThresholdDeg and brimWidthMm on Bambu presets during Nhanh & Min', () => {
    const nextProcess = {
      ...BAMBU_PROCESS_PRESETS[0].values,
      outer_wall_speed: 60,
      wall_loops: 3,
      sparse_infill_density: '10%',
      sparse_infill_pattern: 'cubic',
    };
    const nextFilament = {
      ...BAMBU_FILAMENT_PRESETS[0].values,
      nozzle_temperature: 205,
      hot_plate_temp: 55,
      fan_max_speed: 100,
    };
    const nextPrinter = {
      ...BAMBU_MACHINE_PRESETS[0].values,
    };

    const base: SlicerSettings = {
      materialCode: 'PLA',
      layerHeightMm: 0.2,
      firstLayerHeightMm: 0.2,
      seamPosition: 'aligned',
      wallLoops: 2,
      topShellLayers: 5,
      bottomShellLayers: 3,
      infillPercent: 15,
      infillPattern: 'gyroid',
      nozzleTemp: 220,
      bedTemp: 65,
      printSpeedMmS: 200,
      fanSpeedPercent: 80,
      supportEnabled: true,
      supportType: 'tree',
      overhangThresholdDeg: 30,
      supportOnBuildPlateOnly: true,
      brimType: 'none',
      brimWidthMm: 5,
      autoOrient: false,
      autoArrange: true,
    };

    const derived = derivePatchedSlicerSettings({
      base,
      nextProcess,
      nextFilament,
      nextPrinter,
      maxNozzle: 300,
      maxBed: 100,
    });

    expect(derived.overhangThresholdDeg).toBe(30);
    expect(derived.brimWidthMm).toBe(5);
    expect(derived.infillPercent).toBe(10);
    expect(derived.infillPattern).toBe('cubic');
    expect(derived.wallLoops).toBe(3);
    expect(derived.printSpeedMmS).toBe(60);
    expect(derived.nozzleTemp).toBe(205);
    expect(derived.fanSpeedPercent).toBe(100);
  });
});
