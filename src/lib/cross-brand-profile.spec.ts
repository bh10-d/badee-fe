import { describe, expect, it } from 'vitest';
import slicerSchemaRaw from '@/data/slicer-schema.json';
import type { SlicerSchemaBundle } from '@/data/slicer-schema.types';
import { SLICER_PRESETS, resolveDefaultBrandPresets } from '@/data/presets';
import {
  adaptProcessForNozzle,
  adaptProfileCrossBrand,
  buildTargetPrinterEnvelope,
} from './cross-brand-profile';
import { getBrandSchemaFilter, getPrinterCapabilityProfile } from './slicer-config-logic';
import { buildSchemaScopeSets, buildSlicerNativeJson, parseSharedProfileInput } from './slicer-profile-io';

const SCHEMA = slicerSchemaRaw as unknown as SlicerSchemaBundle;
const SETS = buildSchemaScopeSets(SCHEMA);

const FLASHFORGE_QADA_PETG_JSON = JSON.stringify({
  activate_chamber_temp_control: ['1'],
  chamber_temperature: ['40'],
  filament_extruder_variant: ['Direct Drive Standard'],
  filament_ironing_flow: ['10%'],
  filament_ironing_speed: ['30'],
  filament_retract_lift_below: ['255'],
  filament_retraction_length: ['3'],
  filament_retraction_minimum_travel: ['3'],
  filament_settings_id: ['Generic PETG @FF C5P - QaDa'],
  filament_vendor: ['DaQa'],
  from: 'User',
  inherits: 'Generic PETG @FF C5P',
  name: 'Generic PETG @FF C5P - QaDa',
  nozzle_temperature: ['235'],
  nozzle_temperature_range_high: ['255'],
  textured_plate_temp: ['60'],
  textured_plate_temp_initial_layer: ['70'],
  version: '2.4.0.10',
});

describe('4-Brand Canonical Profile & Nozzle Matrix', () => {
  it('accurately imports FlashForge Creator 5 Pro QaDa PETG JSON without dropping inherits or mangling booleans', () => {
    const parsed = parseSharedProfileInput(FLASHFORGE_QADA_PETG_JSON, SCHEMA, SETS);
    expect(parsed.inferredScope).toBe('filament');
    expect(parsed.inferredMaterial).toBe('PETG');
    expect(parsed.sourceBrand).toBe('flashforge');
    expect(parsed.basePresets?.filament).toBe('Generic PETG @FF C5P');
    expect(parsed.filament.activate_chamber_temp_control).toBe(true);
    expect(parsed.filament.chamber_temperature).toBe(40);
    expect(parsed.filament.nozzle_temperature).toBe(235);
    expect(parsed.filament.textured_plate_temp).toBe(60);
    expect(parsed.filament.textured_plate_temp_initial_layer).toBe(70);
    expect(parsed.filament.filament_ironing_flow).toBe('10%');
    expect(parsed.filament.filament_ironing_speed).toBe(30);
    expect(parsed.unknownKeysCount).toBe(0);
  });

  it('safely transfers FlashForge Creator 5 Pro PETG profile to Bambu Lab A1', () => {
    const parsed = parseSharedProfileInput(FLASHFORGE_QADA_PETG_JSON, SCHEMA, SETS);
    const defaults = resolveDefaultBrandPresets('bambu', 'a1', 'PETG');
    const cap = getPrinterCapabilityProfile('bambu', 'a1');
    const filter = getBrandSchemaFilter(cap);
    const env = buildTargetPrinterEnvelope('bambu', 'a1', 0.4, cap, defaults.machine?.values);

    const res = adaptProfileCrossBrand({
      sourceBrand: 'flashforge',
      fromNozzleMm: 0.4,
      materialCode: 'PETG',
      processDelta: { default_acceleration: 20000, wall_loops: 3 },
      filamentDelta: parsed.filament,
      targetBaseMachine: defaults.machine!.values,
      targetBaseFilament: defaults.filament!.values,
      targetBaseProcess: defaults.process!.values,
      targetEnvelope: env,
      targetFilter: filter,
    });

    // Chamber temp stripped for open-frame Bambu A1
    expect(res.filament.activate_chamber_temp_control).toBeUndefined();
    expect(res.filament.chamber_temperature).toBeUndefined();
    expect(res.report.stripped.some((i) => i.key === 'chamber_temperature')).toBe(true);
    // Filament ironing mapped to Process ironing for BambuStudio
    expect(res.process.ironing_flow).toBe('10%');
    expect(res.process.ironing_speed).toBe(30);
    // Core tuning preserved & hardware clamped
    expect(res.filament.nozzle_temperature).toBe(235);
    expect(res.filament.textured_plate_temp).toBe(60);
    expect(res.process.wall_loops).toBe(3);
    expect(res.process.default_acceleration).toBe(12000);
    // Direct-drive retraction adapted from 3mm
    expect(Number(res.filament.filament_retraction_length)).toBeLessThanOrEqual(1.5);
  });

  it('clamps high-flow FlashForge profile safely for Anycubic Kobra X (15 mm³/s & 10,000 mm/s²)', () => {
    const defaults = resolveDefaultBrandPresets('anycubic', 'kobra-x', 'PETG');
    const cap = getPrinterCapabilityProfile('anycubic', 'kobra-x');
    const filter = getBrandSchemaFilter(cap);
    const env = buildTargetPrinterEnvelope('anycubic', 'kobra-x', 0.4, cap, defaults.machine?.values);

    const res = adaptProfileCrossBrand({
      sourceBrand: 'flashforge',
      fromNozzleMm: 0.4,
      materialCode: 'PETG',
      processDelta: { default_acceleration: 25000 },
      filamentDelta: { filament_max_volumetric_speed: 28, chamber_temperature: 50, nozzle_temperature: 240 },
      targetBaseMachine: defaults.machine!.values,
      targetBaseFilament: defaults.filament!.values,
      targetBaseProcess: defaults.process!.values,
      targetEnvelope: env,
      targetFilter: filter,
    });

    expect(res.filament.filament_max_volumetric_speed).toBeLessThanOrEqual(15);
    expect(res.process.default_acceleration).toBe(10000);
    expect(res.filament.chamber_temperature).toBeUndefined();
    expect(res.filament.nozzle_temperature).toBe(240);
  });

  it('distinguishes Elegoo Centauri Carbon CC1 (passive) vs CC2 (active chamber)', () => {
    const capCc1 = getPrinterCapabilityProfile('elegoo', 'cc1');
    const capCc2 = getPrinterCapabilityProfile('elegoo', 'cc2');
    expect(capCc1.hasChamberControl).toBe(false);
    expect(capCc2.hasChamberControl).toBe(true);
  });

  it('scales layer height, first layer, line widths, and shell layers across nozzle diameters', () => {
    const adapted02 = adaptProcessForNozzle(
      { layer_height: 0.2, initial_layer_print_height: 0.2, top_shell_layers: 4, outer_wall_speed: 200 },
      0.4,
      0.2,
      8,
    );
    expect(adapted02.values.layer_height).toBe(0.1);
    expect(Number(adapted02.values.initial_layer_print_height)).toBeLessThanOrEqual(0.15);
    expect(adapted02.values.line_width).toBe(0.22);
    expect(Number(adapted02.values.top_shell_layers)).toBeGreaterThanOrEqual(6);

    const adapted08 = adaptProcessForNozzle(
      { layer_height: 0.2, initial_layer_print_height: 0.2, outer_wall_speed: 200 },
      0.4,
      0.8,
      20,
    );
    expect(adapted08.values.layer_height).toBe(0.4);
    expect(adapted08.values.line_width).toBe(0.84);
    expect(Number(adapted08.values.outer_wall_speed)).toBeLessThanOrEqual(65);
  });

  it('has complete 4-brand nozzle presets and valid Bambu ABS/TPU defaults', () => {
    for (const brand of ['elegoo', 'bambu', 'anycubic', 'flashforge'] as const) {
      const machines = SLICER_PRESETS.machinePresets.filter((m) => m.brand === brand);
      const processes = SLICER_PRESETS.processPresets.filter((p) => p.brand === brand);
      expect(machines.length).toBeGreaterThanOrEqual(4);
      expect(processes.length).toBeGreaterThanOrEqual(4);
    }
    const bambuAbs = resolveDefaultBrandPresets('bambu', 'a1', 'ABS');
    const bambuTpu = resolveDefaultBrandPresets('bambu', 'a1', 'TPU');
    expect(bambuAbs.filament?.name).toBe('Bambu ABS @BBL CoreXY');
    expect(bambuTpu.filament?.name).toBe('Bambu TPU 95A @BBL A1');
  });

  it('exports schema-compliant Orca/Bambu native JSON (array for coBools, scalar for process)', () => {
    const filJson = JSON.parse(
      buildSlicerNativeJson('filament', 'Test PETG', 'Generic PETG', { activate_chamber_temp_control: true, nozzle_temperature: 235 }, SCHEMA.options),
    );
    expect(filJson.activate_chamber_temp_control).toEqual(['1']);
    expect(filJson.nozzle_temperature).toEqual(['235']);

    const machJson = JSON.parse(
      buildSlicerNativeJson('printer', 'Test Machine', '', { gcode_flavor: 'klipper', printable_height: 256 }, SCHEMA.options),
    );
    expect(machJson.gcode_flavor).toBe('klipper');
    expect(machJson.printable_height).toBe('256');
  });
});
