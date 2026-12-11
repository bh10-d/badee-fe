import type { ObjectTransform, StudioStlItem } from '@/components/slicer/viewport/SlicerViewport3D';
import {
  ALL_FILAMENT_PRESETS,
  ALL_MACHINE_PRESETS,
  ALL_PROCESS_PRESETS,
  getBrandPresetPack,
  resolveDefaultBrandPresets,
  resolveQuickSpoolPresetName,
  SLICER_PRESETS,
} from '@/data/presets';
import slicerSchemaRaw from '@/data/slicer-schema.json';
import type { ParamMap, ParamValue, SlicerSchemaBundle } from '@/data/slicer-schema.types';
import type { BedType, HeightRangeModifier, SlicerSettings } from '@/types';

export {
  ALL_FILAMENT_PRESETS,
  ALL_MACHINE_PRESETS,
  ALL_PROCESS_PRESETS,
  getBrandPresetPack,
  resolveDefaultBrandPresets,
  resolveQuickSpoolPresetName,
  SLICER_PRESETS,
};

export const SLICER_SCHEMA = slicerSchemaRaw as unknown as SlicerSchemaBundle;

export interface LoadedStl extends StudioStlItem {
  stlBase64: string;
  objectGroupId?: string | null;
  groupName?: string;
  localOffsetMm?: { x: number; y: number; z: number };
  layerRanges?: HeightRangeModifier[];
}

export interface StudioPlate {
  id: string;
  name: string;
  stlIds: string[];
}

export interface SceneUndoSnapshot {
  stlFiles: LoadedStl[];
  plates: StudioPlate[];
  objectTransforms: Record<string, ObjectTransform>;
  objectOverrides: Record<string, ParamMap>;
}

export const BED_SURFACE_TO_TYPE: Record<string, BedType> = {
  textured_pei: 'Textured PEI Plate',
  smooth_pei: 'High Temp Plate',
  cool_plate: 'Cool Plate',
  supertack: 'SuperTack Plate',
  engineering: 'Engineering Plate',
};

export const MODEL_COLORS = ['#1677ff', '#10b981', '#f59e0b', '#06b6d4', '#ec4899', '#84cc16'];

export const QUICK_SPOOLS: Array<{
  code: SlicerSettings['materialCode'];
  color: string;
}> = [
  { code: 'PLA', color: '#1677ff' },
  { code: 'PETG', color: '#10b981' },
  { code: 'ABS', color: '#f59e0b' },
  { code: 'TPU', color: '#ef4444' },
];

export function numVal(v: ParamValue | undefined, fallback: number): number {
  if (v === undefined || v === null || typeof v === 'boolean') return fallback;
  const cleaned = String(v).trim().replace(/%$/, '').trim();
  if (!cleaned) return fallback;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export function sanitizeParamMap(map: ParamMap | undefined): Record<string, string | number | boolean> {
  if (!map) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(map)) {
    if (typeof v === 'string' || typeof v === 'boolean') {
      out[k] = v;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v;
    }
  }
  return out;
}

export function derivePatchedSlicerSettings(opts: {
  base: SlicerSettings;
  nextProcess: ParamMap;
  nextFilament: ParamMap;
  nextPrinter: ParamMap;
  maxNozzle: number;
  maxBed: number;
}): SlicerSettings {
  const { base, nextProcess, nextFilament, nextPrinter, maxNozzle, maxBed } = opts;

  const supTypeRaw = String(nextProcess.support_type ?? 'tree(auto)').toLowerCase();
  const supportType: SlicerSettings['supportType'] = supTypeRaw.includes('normal') ? 'normal' : 'tree';
  const brimRaw = String(nextProcess.brim_type ?? '').toLowerCase();
  const brimWidth = Math.max(0, Math.min(30, numVal(nextProcess.brim_width, base.brimWidthMm)));
  const brimType: SlicerSettings['brimType'] =
    brimRaw === 'no_brim'
      ? 'none'
      : brimRaw === 'auto_brim'
        ? 'auto'
        : brimRaw === 'outer_only' || brimRaw === 'outer_and_inner' || brimRaw === 'inner_only'
          ? 'outer'
          : brimWidth > 0
            ? 'outer'
            : base.brimType;
  const seamRaw = String(nextProcess.seam_position ?? '');
  const seamPosition: SlicerSettings['seamPosition'] =
    seamRaw === 'aligned' || seamRaw === 'rear' || seamRaw === 'random' || seamRaw === 'nearest'
      ? seamRaw
      : base.seamPosition;

  return {
    ...base,
    nozzleTemp: Math.min(
      350,
      maxNozzle,
      Math.max(170, Math.round(numVal(nextFilament.nozzle_temperature, base.nozzleTemp))),
    ),
    bedTemp: Math.min(
      130,
      maxBed,
      Math.max(
        0,
        Math.round(numVal(nextFilament.textured_plate_temp ?? nextFilament.hot_plate_temp, base.bedTemp)),
      ),
    ),
    fanSpeedPercent: Math.max(
      0,
      Math.min(100, Math.round(numVal(nextFilament.fan_max_speed, base.fanSpeedPercent))),
    ),
    layerHeightMm: Math.max(0.04, Math.min(0.6, numVal(nextProcess.layer_height, base.layerHeightMm))),
    firstLayerHeightMm: Math.max(
      0.08,
      Math.min(0.6, numVal(nextProcess.initial_layer_print_height, base.firstLayerHeightMm)),
    ),
    wallLoops: Math.max(1, Math.min(16, Math.round(numVal(nextProcess.wall_loops, base.wallLoops)))),
    topShellLayers: Math.max(
      0,
      Math.min(16, Math.round(numVal(nextProcess.top_shell_layers, base.topShellLayers))),
    ),
    bottomShellLayers: Math.max(
      0,
      Math.min(16, Math.round(numVal(nextProcess.bottom_shell_layers, base.bottomShellLayers))),
    ),
    infillPercent: Math.max(
      0,
      Math.min(100, Math.round(numVal(nextProcess.sparse_infill_density, base.infillPercent))),
    ),
    infillPattern:
      nextProcess.sparse_infill_pattern === 'gyroid' ||
      nextProcess.sparse_infill_pattern === 'grid' ||
      nextProcess.sparse_infill_pattern === 'cubic' ||
      nextProcess.sparse_infill_pattern === 'triangles' ||
      nextProcess.sparse_infill_pattern === 'rectilinear'
        ? nextProcess.sparse_infill_pattern
        : base.infillPattern,
    printSpeedMmS: Math.max(
      15,
      Math.min(600, Math.round(numVal(nextProcess.outer_wall_speed, base.printSpeedMmS))),
    ),
    supportEnabled: boolVal(nextProcess.enable_support, base.supportEnabled),
    supportType,
    overhangThresholdDeg: Math.max(
      10,
      Math.min(80, Math.round(numVal(nextProcess.support_threshold_angle, base.overhangThresholdDeg))),
    ),
    supportOnBuildPlateOnly: boolVal(nextProcess.support_on_build_plate_only, base.supportOnBuildPlateOnly),
    brimWidthMm: brimWidth,
    brimType,
    seamPosition,
    elegooProfiles: {
      process: sanitizeParamMap(nextProcess),
      filament: sanitizeParamMap(nextFilament),
      machine: sanitizeParamMap(nextPrinter),
    },
  };
}

export function boolVal(v: ParamValue | undefined, fallback: boolean): boolean {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'boolean') return v;
  return v === '1' || v === 1 || v === 'true';
}

export function inferMaterialCode(filamentType: string): SlicerSettings['materialCode'] {
  const t = filamentType.toUpperCase();
  if (t.includes('PETG') || t.includes('PET')) return 'PETG';
  if (t.includes('ABS') || t.includes('ASA') || t.includes('PC')) return 'ABS';
  if (t.includes('TPU')) return 'TPU';
  return 'PLA';
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function formatSec(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return '--';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
