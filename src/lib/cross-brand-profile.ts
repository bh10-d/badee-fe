import type { ParamMap, ParamValue } from '@/data/slicer-schema.types';
import type { PrinterBrandId } from '@/data/presets/preset.types';
import type { BrandSchemaFilter, PrinterCapabilityProfile } from './slicer-config-logic';

export interface TargetPrinterEnvelope {
  brand: PrinterBrandId;
  model: string;
  nozzleDiameterMm: number;
  printableHeightMm: number;
  maxNozzleTemp: number;
  maxBedTemp: number;
  maxChamberTemp: number;
  maxAccelMmS2: number;
  maxVolumetricMm3S: number;
  defaultRetractionMm: number;
}

export type TransferActionKind = 'preserved' | 'adapted' | 'stripped';

export interface CrossBrandTransferItem {
  scope: 'process' | 'filament' | 'printer';
  key: string;
  action: TransferActionKind;
  fromValue?: ParamValue;
  toValue?: ParamValue;
  reason: string;
}

export interface CrossBrandTransferReport {
  sourceBrand?: string;
  targetBrand: PrinterBrandId;
  targetModel: string;
  fromNozzleMm: number;
  toNozzleMm: number;
  materialCode: string;
  preserved: CrossBrandTransferItem[];
  adapted: CrossBrandTransferItem[];
  stripped: CrossBrandTransferItem[];
}

const ACCEL_PROCESS_KEYS = [
  'default_acceleration',
  'outer_wall_acceleration',
  'inner_wall_acceleration',
  'initial_layer_acceleration',
  'top_surface_acceleration',
  'sparse_infill_acceleration',
  'internal_solid_infill_acceleration',
  'travel_acceleration',
  'bridge_acceleration',
] as const;

const SPEED_PROCESS_KEYS = [
  'outer_wall_speed',
  'inner_wall_speed',
  'sparse_infill_speed',
  'internal_solid_infill_speed',
  'top_surface_speed',
] as const;

const BED_TEMP_KEYS = [
  'hot_plate_temp',
  'hot_plate_temp_initial_layer',
  'textured_plate_temp',
  'textured_plate_temp_initial_layer',
  'cool_plate_temp',
  'cool_plate_temp_initial_layer',
  'eng_plate_temp',
  'eng_plate_temp_initial_layer',
  'supertack_plate_temp',
  'supertack_plate_temp_initial_layer',
] as const;

const NOZZLE_TEMP_KEYS = [
  'nozzle_temperature',
  'nozzle_temperature_initial_layer',
  'nozzle_temperature_range_low',
  'nozzle_temperature_range_high',
] as const;

/** Filament keys tied to specific printer mechanics rather than intrinsic polymer chemistry */
export const PRINTER_SPECIFIC_FILAMENT_KEYS = new Set<string>([
  'pressure_advance',
  'enable_pressure_advance',
  'adaptive_pressure_advance',
  'filament_retraction_length',
  'filament_retraction_speed',
  'filament_deretraction_speed',
  'filament_retract_lift_below',
  'filament_z_hop',
  'filament_z_hop_types',
  'filament_max_volumetric_speed',
  'activate_chamber_temp_control',
  'chamber_temperature',
  'chamber_minimal_temperature',
  'additional_cooling_fan_speed',
]);

function roundTo(n: number, step: number): number {
  return Math.round(n / step) * step;
}

function toFiniteNum(v: ParamValue | undefined): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const trimmed = v.trim().replace(/%$/, '');
    if (!trimmed || trimmed.toLowerCase() === 'nil') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Strips keys that are hidden/unsupported on the target printer brand/model so they never leak into slicing payloads.
 */
export function stripHiddenKeys(values: ParamMap, hiddenKeys: Iterable<string>): ParamMap {
  const hiddenSet = hiddenKeys instanceof Set ? hiddenKeys : new Set(hiddenKeys);
  if (hiddenSet.size === 0) return { ...values };
  const cleaned: ParamMap = {};
  for (const [k, v] of Object.entries(values)) {
    if (!hiddenSet.has(k)) cleaned[k] = v;
  }
  return cleaned;
}

/**
 * Resolves a realistic TargetPrinterEnvelope for the 4 core printer families (and fallbacks).
 */
export function buildTargetPrinterEnvelope(
  brand: PrinterBrandId,
  model: string,
  nozzleDiameterMm: number,
  capability: PrinterCapabilityProfile,
  machineValues?: ParamMap,
): TargetPrinterEnvelope {
  const m = model.toLowerCase().trim();
  const printableHeightMm = toFiniteNum(machineValues?.printable_height) ?? (m === 'a1-mini' ? 180 : m === 'kobra-x' ? 260 : 256);
  const defaultRetractionMm = toFiniteNum(machineValues?.retraction_length) ?? 0.8;

  let maxNozzleTemp = 300;
  let maxBedTemp = 110;
  let maxChamberTemp = 0;

  if (brand === 'flashforge') {
    maxNozzleTemp = 320;
    maxBedTemp = 120;
    maxChamberTemp = capability.hasChamberControl ? 65 : 0;
  } else if (brand === 'elegoo') {
    maxNozzleTemp = 320;
    maxBedTemp = 110;
    maxChamberTemp = m === 'cc2' && capability.hasChamberControl ? 65 : 0;
  } else if (brand === 'bambu') {
    maxNozzleTemp = 300;
    maxBedTemp = m === 'a1-mini' ? 80 : m === 'a1' || m === 'a2l' ? 100 : 110;
    maxChamberTemp = capability.hasChamberControl ? 65 : 0;
  } else if (brand === 'anycubic') {
    maxNozzleTemp = 300;
    maxBedTemp = 110;
    maxChamberTemp = 0;
  }

  // Scale volumetric ceiling down for fine nozzles (0.2 / 0.25mm)
  const nozzleFlowFactor =
    nozzleDiameterMm <= 0.22 ? 0.35 : nozzleDiameterMm <= 0.28 ? 0.45 : nozzleDiameterMm >= 0.6 ? 1.15 : 1.0;

  return {
    brand,
    model: m || capability.model,
    nozzleDiameterMm,
    printableHeightMm,
    maxNozzleTemp,
    maxBedTemp,
    maxChamberTemp,
    maxAccelMmS2: capability.maxAccelMmS2,
    maxVolumetricMm3S: Math.max(4, Math.round(capability.maxVolumetricMm3S * nozzleFlowFactor)),
    defaultRetractionMm,
  };
}

/**
 * Adapts a Process ParamMap cleanly when changing nozzle diameter (e.g. 0.4 -> 0.2 / 0.25 / 0.6 / 0.8mm)
 * without wiping user overrides (infill, supports, seam, brim, ironing, etc.).
 */
export function adaptProcessForNozzle(
  process: ParamMap,
  fromNozzleMm: number,
  toNozzleMm: number,
  maxVolumetricMm3S?: number,
): { values: ParamMap; adapted: CrossBrandTransferItem[] } {
  const fromD = Math.max(0.15, fromNozzleMm || 0.4);
  const toD = Math.max(0.15, toNozzleMm || 0.4);
  const next: ParamMap = { ...process };
  const adapted: CrossBrandTransferItem[] = [];

  if (Math.abs(fromD - toD) < 0.01) {
    return { values: next, adapted };
  }

  const ratio = toD / fromD;
  const minLH = Number(roundTo(Math.max(0.04, toD * 0.2), 0.02).toFixed(2));
  const maxLH = Number(roundTo(toD * 0.75, 0.02).toFixed(2));

  // 1. Layer height (preserve relative quality intent: fine/standard/draft)
  const curLH = toFiniteNum(next.layer_height) ?? fromD * 0.5;
  const scaledLH = Number(Math.min(maxLH, Math.max(minLH, roundTo(curLH * ratio, 0.02))).toFixed(2));
  if (scaledLH !== curLH) {
    next.layer_height = scaledLH;
    adapted.push({
      scope: 'process',
      key: 'layer_height',
      action: 'adapted',
      fromValue: curLH,
      toValue: scaledLH,
      reason: `Scaled for ${toD}mm nozzle (${minLH}–${maxLH}mm range)`,
    });
  }

  // 2. Initial layer print height (never > 75% of nozzle diameter, min 0.10mm for 0.2mm nozzle)
  const curInitLH = toFiniteNum(next.initial_layer_print_height) ?? curLH;
  const minInitLH = Number(Math.max(0.1, roundTo(toD * 0.5, 0.02)).toFixed(2));
  const scaledInitLH = Number(Math.min(maxLH, Math.max(minInitLH, roundTo(curInitLH * ratio, 0.02))).toFixed(2));
  if (scaledInitLH !== curInitLH) {
    next.initial_layer_print_height = scaledInitLH;
    adapted.push({
      scope: 'process',
      key: 'initial_layer_print_height',
      action: 'adapted',
      fromValue: curInitLH,
      toValue: scaledInitLH,
      reason: `Clamped first layer for ${toD}mm nozzle`,
    });
  }

  // 3. All 8 line widths (Orca/Bambu/Elegoo standard ~105%–112% nozzle diameter)
  const lineWidthTargets: Record<string, number> = {
    line_width: Number(roundTo(toD * 1.05, 0.02).toFixed(2)),
    initial_layer_line_width: Number(roundTo(toD * 1.25, 0.02).toFixed(2)),
    outer_wall_line_width: Number(roundTo(toD * 1.05, 0.02).toFixed(2)),
    inner_wall_line_width: Number(roundTo(toD * 1.12, 0.02).toFixed(2)),
    top_surface_line_width: Number(roundTo(toD * 1.05, 0.02).toFixed(2)),
    sparse_infill_line_width: Number(roundTo(toD * 1.12, 0.02).toFixed(2)),
    internal_solid_infill_line_width: Number(roundTo(toD * 1.05, 0.02).toFixed(2)),
    support_line_width: Number(roundTo(toD * 1.05, 0.02).toFixed(2)),
  };
  for (const [key, targetWidth] of Object.entries(lineWidthTargets)) {
    const prev = next[key];
    if (String(prev) !== String(targetWidth)) {
      next[key] = targetWidth;
      adapted.push({
        scope: 'process',
        key,
        action: 'adapted',
        fromValue: prev,
        toValue: targetWidth,
        reason: `Nozzle ${toD}mm line width`,
      });
    }
  }

  // 4. Preserve physical shell thickness (~0.8–1.0mm top, ~0.6–0.8mm bottom)
  const curTopLayers = toFiniteNum(next.top_shell_layers);
  if (curTopLayers !== null) {
    const targetTopMm = Math.max(0.6, curTopLayers * curLH);
    const nextTopLayers = Math.max(3, Math.min(12, Math.round(targetTopMm / scaledLH)));
    if (nextTopLayers !== curTopLayers) {
      next.top_shell_layers = nextTopLayers;
      adapted.push({
        scope: 'process',
        key: 'top_shell_layers',
        action: 'adapted',
        fromValue: curTopLayers,
        toValue: nextTopLayers,
        reason: `Preserved ~${targetTopMm.toFixed(2)}mm top shell thickness`,
      });
    }
  }
  const curBotLayers = toFiniteNum(next.bottom_shell_layers);
  if (curBotLayers !== null) {
    const targetBotMm = Math.max(0.4, curBotLayers * curLH);
    const nextBotLayers = Math.max(2, Math.min(10, Math.round(targetBotMm / scaledLH)));
    if (nextBotLayers !== curBotLayers) {
      next.bottom_shell_layers = nextBotLayers;
      adapted.push({
        scope: 'process',
        key: 'bottom_shell_layers',
        action: 'adapted',
        fromValue: curBotLayers,
        toValue: nextBotLayers,
        reason: `Preserved ~${targetBotMm.toFixed(2)}mm bottom shell thickness`,
      });
    }
  }

  // 5. Support Z-distance
  for (const zKey of ['support_top_z_distance', 'support_bottom_z_distance'] as const) {
    const curZ = toFiniteNum(next[zKey]);
    if (curZ !== null && curZ > 0) {
      const nextZ = Number(roundTo(Math.max(0.08, scaledLH), 0.02).toFixed(2));
      if (nextZ !== curZ) {
        next[zKey] = nextZ;
        adapted.push({
          scope: 'process',
          key: zKey,
          action: 'adapted',
          fromValue: curZ,
          toValue: nextZ,
          reason: `Matched 1× layer height (${scaledLH}mm)`,
        });
      }
    }
  }

  // 6. Volumetric speed ceiling cap for print speeds (critical for 0.6/0.8mm or fine 0.2mm nozzles)
  if (maxVolumetricMm3S && maxVolumetricMm3S > 0) {
    const crossSection = scaledLH * lineWidthTargets.line_width;
    const maxSafeSpeed = Math.max(25, Math.floor(maxVolumetricMm3S / Math.max(0.01, crossSection)));
    for (const sKey of SPEED_PROCESS_KEYS) {
      const curSpeed = toFiniteNum(next[sKey]);
      if (curSpeed !== null && curSpeed > maxSafeSpeed) {
        next[sKey] = maxSafeSpeed;
        adapted.push({
          scope: 'process',
          key: sKey,
          action: 'adapted',
          fromValue: curSpeed,
          toValue: maxSafeSpeed,
          reason: `Capped to ${maxVolumetricMm3S} mm³/s volumetric limit`,
        });
      }
    }
  }

  return { values: next, adapted };
}

/**
 * Transfers user-tuned Process & Filament deltas safely onto a target printer's baseline presets
 * across FlashForge Creator 5 Pro, Bambu Lab A1, Elegoo Centauri Carbon, and Anycubic Kobra X.
 */
export function adaptProfileCrossBrand(params: {
  sourceBrand?: string;
  fromNozzleMm: number;
  materialCode: string;
  processDelta: ParamMap;
  filamentDelta: ParamMap;
  targetBaseMachine: ParamMap;
  targetBaseFilament: ParamMap;
  targetBaseProcess: ParamMap;
  targetEnvelope: TargetPrinterEnvelope;
  targetFilter: BrandSchemaFilter;
}): {
  machine: ParamMap;
  filament: ParamMap;
  process: ParamMap;
  report: CrossBrandTransferReport;
} {
  const {
    sourceBrand,
    fromNozzleMm,
    materialCode,
    processDelta,
    filamentDelta,
    targetBaseMachine,
    targetBaseFilament,
    targetBaseProcess,
    targetEnvelope,
    targetFilter,
  } = params;

  const hiddenProc = new Set(targetFilter.process);
  const hiddenFil = new Set(targetFilter.filament);
  const hiddenMach = new Set(targetFilter.printer);

  const preserved: CrossBrandTransferItem[] = [];
  const adapted: CrossBrandTransferItem[] = [];
  const stripped: CrossBrandTransferItem[] = [];

  const nextMachine = stripHiddenKeys(targetBaseMachine, hiddenMach);
  const nextFilament: ParamMap = stripHiddenKeys(targetBaseFilament, hiddenFil);
  let nextProcess: ParamMap = stripHiddenKeys(targetBaseProcess, hiddenProc);

  // 1. Apply Filament Delta with hardware capability & safety guards
  for (const [k, rawVal] of Object.entries(filamentDelta)) {
    if (rawVal === undefined || rawVal === null) continue;

    // Strip keys unsupported on target hardware (e.g., chamber temp on Bambu A1 / Kobra X / Elegoo CC1)
    if (hiddenFil.has(k)) {
      stripped.push({
        scope: 'filament',
        key: k,
        action: 'stripped',
        fromValue: rawVal,
        reason: `Unsupported on ${targetEnvelope.brand.toUpperCase()} ${targetEnvelope.model}`,
      });
      continue;
    }

    // Map filament_ironing_* -> Process ironing_* when targeting BambuStudio (process-only ironing)
    if (
      targetEnvelope.brand === 'bambu' &&
      (k === 'filament_ironing_flow' ||
        k === 'filament_ironing_speed' ||
        k === 'filament_ironing_spacing' ||
        k === 'filament_ironing_inset')
    ) {
      if (String(rawVal).toLowerCase() !== 'nil') {
        const procKey = k.replace(/^filament_/, '');
        nextProcess[procKey] = rawVal;
        adapted.push({
          scope: 'process',
          key: procKey,
          action: 'adapted',
          fromValue: rawVal,
          toValue: rawVal,
          reason: `Mapped from ${k} (BambuStudio keeps ironing in Process)`,
        });
      }
      continue;
    }

    // Clamp chamber_temperature
    if (k === 'chamber_temperature' || k === 'chamber_minimal_temperature') {
      const n = toFiniteNum(rawVal);
      if (n !== null && targetEnvelope.maxChamberTemp <= 0) {
        stripped.push({
          scope: 'filament',
          key: k,
          action: 'stripped',
          fromValue: rawVal,
          reason: 'No active chamber heater on target printer',
        });
        continue;
      }
      if (n !== null && n > targetEnvelope.maxChamberTemp) {
        nextFilament[k] = targetEnvelope.maxChamberTemp;
        adapted.push({
          scope: 'filament',
          key: k,
          action: 'adapted',
          fromValue: rawVal,
          toValue: targetEnvelope.maxChamberTemp,
          reason: `Clamped to max chamber temp (${targetEnvelope.maxChamberTemp}°C)`,
        });
        continue;
      }
    }

    // Clamp nozzle temperatures
    if ((NOZZLE_TEMP_KEYS as readonly string[]).includes(k)) {
      const n = toFiniteNum(rawVal);
      if (n !== null && n > targetEnvelope.maxNozzleTemp) {
        nextFilament[k] = targetEnvelope.maxNozzleTemp;
        adapted.push({
          scope: 'filament',
          key: k,
          action: 'adapted',
          fromValue: rawVal,
          toValue: targetEnvelope.maxNozzleTemp,
          reason: `Clamped to max nozzle temp (${targetEnvelope.maxNozzleTemp}°C)`,
        });
        continue;
      }
    }

    // Clamp bed temperatures
    if ((BED_TEMP_KEYS as readonly string[]).includes(k)) {
      const n = toFiniteNum(rawVal);
      if (n !== null && n > targetEnvelope.maxBedTemp) {
        nextFilament[k] = targetEnvelope.maxBedTemp;
        adapted.push({
          scope: 'filament',
          key: k,
          action: 'adapted',
          fromValue: rawVal,
          toValue: targetEnvelope.maxBedTemp,
          reason: `Clamped to max bed temp (${targetEnvelope.maxBedTemp}°C)`,
        });
        continue;
      }
    }

    // Clamp volumetric flow (critical when moving from FF 32 mm³/s or Elegoo 28 mm³/s -> Anycubic Kobra X 13 mm³/s)
    if (k === 'filament_max_volumetric_speed') {
      const n = toFiniteNum(rawVal);
      if (n !== null && n > targetEnvelope.maxVolumetricMm3S) {
        nextFilament[k] = targetEnvelope.maxVolumetricMm3S;
        adapted.push({
          scope: 'filament',
          key: k,
          action: 'adapted',
          fromValue: rawVal,
          toValue: targetEnvelope.maxVolumetricMm3S,
          reason: `Clamped to target hotend ceiling (${targetEnvelope.maxVolumetricMm3S} mm³/s)`,
        });
        continue;
      }
    }

    // Clamp filament_retract_lift_below to printable Z height - 1mm
    if (k === 'filament_retract_lift_below') {
      const n = toFiniteNum(rawVal);
      const maxLiftZ = Math.max(10, targetEnvelope.printableHeightMm - 1);
      if (n !== null && n > maxLiftZ) {
        nextFilament[k] = maxLiftZ;
        adapted.push({
          scope: 'filament',
          key: k,
          action: 'adapted',
          fromValue: rawVal,
          toValue: maxLiftZ,
          reason: `Clamped to printable Z height (${maxLiftZ}mm)`,
        });
        continue;
      }
    }

    // Guard excessive retraction when transferring across direct-drive brands (e.g. 3mm -> 1.5mm max safe)
    if (k === 'filament_retraction_length') {
      const n = toFiniteNum(rawVal);
      const maxSafeRetract = targetEnvelope.brand === 'anycubic' ? 1.8 : 1.5;
      if (n !== null && sourceBrand && sourceBrand !== targetEnvelope.brand && n > maxSafeRetract) {
        const safeRetract = Number(Math.min(maxSafeRetract, Math.max(targetEnvelope.defaultRetractionMm, 1.0)).toFixed(2));
        nextFilament[k] = safeRetract;
        adapted.push({
          scope: 'filament',
          key: k,
          action: 'adapted',
          fromValue: rawVal,
          toValue: safeRetract,
          reason: `Adapted direct-drive retraction for ${targetEnvelope.brand.toUpperCase()} (was ${n}mm)`,
        });
        continue;
      }
    }

    // Pressure Advance is machine-kinematics specific: keep target machine's PA when switching brands
    if (k === 'pressure_advance' && sourceBrand && sourceBrand !== targetEnvelope.brand) {
      adapted.push({
        scope: 'filament',
        key: k,
        action: 'adapted',
        fromValue: rawVal,
        toValue: nextFilament[k],
        reason: `Kept target printer PA (${nextFilament[k] ?? 'default'}) instead of ${sourceBrand} PA`,
      });
      continue;
    }

    nextFilament[k] = rawVal;
    preserved.push({
      scope: 'filament',
      key: k,
      action: 'preserved',
      fromValue: rawVal,
      toValue: rawVal,
      reason: 'Preserved filament tuning',
    });
  }

  // 2. Apply Process Delta with acceleration & hardware guards
  for (const [k, rawVal] of Object.entries(processDelta)) {
    if (rawVal === undefined || rawVal === null) continue;
    if (hiddenProc.has(k)) {
      stripped.push({
        scope: 'process',
        key: k,
        action: 'stripped',
        fromValue: rawVal,
        reason: `Unsupported on ${targetEnvelope.brand.toUpperCase()} ${targetEnvelope.model}`,
      });
      continue;
    }

    if ((ACCEL_PROCESS_KEYS as readonly string[]).includes(k)) {
      const n = toFiniteNum(rawVal);
      if (n !== null && n > targetEnvelope.maxAccelMmS2) {
        nextProcess[k] = targetEnvelope.maxAccelMmS2;
        adapted.push({
          scope: 'process',
          key: k,
          action: 'adapted',
          fromValue: rawVal,
          toValue: targetEnvelope.maxAccelMmS2,
          reason: `Clamped to max acceleration (${targetEnvelope.maxAccelMmS2} mm/s²)`,
        });
        continue;
      }
    }

    nextProcess[k] = rawVal;
    preserved.push({
      scope: 'process',
      key: k,
      action: 'preserved',
      fromValue: rawVal,
      toValue: rawVal,
      reason: 'Preserved process tuning',
    });
  }

  // 3. Nozzle Diameter Adaptation if nozzle changed
  const effectiveMaxFlow =
    toFiniteNum(nextFilament.filament_max_volumetric_speed) ?? targetEnvelope.maxVolumetricMm3S;
  if (Math.abs(fromNozzleMm - targetEnvelope.nozzleDiameterMm) >= 0.01) {
    const nozzleRes = adaptProcessForNozzle(
      nextProcess,
      fromNozzleMm,
      targetEnvelope.nozzleDiameterMm,
      effectiveMaxFlow,
    );
    nextProcess = nozzleRes.values;
    adapted.push(...nozzleRes.adapted);
  }

  return {
    machine: nextMachine,
    filament: nextFilament,
    process: nextProcess,
    report: {
      sourceBrand,
      targetBrand: targetEnvelope.brand,
      targetModel: targetEnvelope.model,
      fromNozzleMm,
      toNozzleMm: targetEnvelope.nozzleDiameterMm,
      materialCode,
      preserved,
      adapted,
      stripped,
    },
  };
}
