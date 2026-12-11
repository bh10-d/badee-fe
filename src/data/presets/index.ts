import { ANYCUBIC_PRESET_PACK } from './anycubic.presets';
import { BAMBU_PRESET_PACK } from './bambu.presets';
import { ELEGOO_PRESET_PACK } from './elegoo.presets';
import { FLASHFORGE_PRESET_PACK } from './flashforge.presets';
import type {
  BrandPresetPack,
  BuiltInFilamentPreset,
  BuiltInMachinePreset,
  BuiltInMaterialCode,
  BuiltInProcessPreset,
  PrinterBrandId,
} from './preset.types';

export {
  ANYCUBIC_FILAMENT_PRESETS,
  ANYCUBIC_MACHINE_PRESETS,
  ANYCUBIC_PRESET_PACK,
  ANYCUBIC_PROCESS_PRESETS,
} from './anycubic.presets';
export {
  BAMBU_FILAMENT_PRESETS,
  BAMBU_MACHINE_PRESETS,
  BAMBU_PRESET_PACK,
  BAMBU_PROCESS_PRESETS,
} from './bambu.presets';
export {
  ELEGOO_FILAMENT_PRESETS,
  ELEGOO_MACHINE_PRESETS,
  ELEGOO_PRESET_PACK,
  ELEGOO_PROCESS_PRESETS,
} from './elegoo.presets';
export {
  FLASHFORGE_FILAMENT_PRESETS,
  FLASHFORGE_MACHINE_PRESETS,
  FLASHFORGE_PRESET_PACK,
  FLASHFORGE_PROCESS_PRESETS,
} from './flashforge.presets';
export * from './preset.types';

/**
 * Central Brand Preset Registry.
 * To onboard a new printer vendor (e.g. Creality, Prusa, Qidi), create `<brand>.presets.ts`
 * via `createBrandPresetPack(...)` and add it to `BRAND_PRESET_PACKS` below.
 */
export const BRAND_PRESET_PACKS: readonly BrandPresetPack[] = [
  ELEGOO_PRESET_PACK,
  ANYCUBIC_PRESET_PACK,
  BAMBU_PRESET_PACK,
  FLASHFORGE_PRESET_PACK,
];

const PACK_BY_BRAND = new Map<string, BrandPresetPack>(BRAND_PRESET_PACKS.map((pack) => [pack.brand, pack]));

export const ALL_MACHINE_PRESETS: BuiltInMachinePreset[] = BRAND_PRESET_PACKS.flatMap(
  (pack) => pack.machinePresets,
);

export const ALL_PROCESS_PRESETS: BuiltInProcessPreset[] = BRAND_PRESET_PACKS.flatMap(
  (pack) => pack.processPresets,
);

export const ALL_FILAMENT_PRESETS: BuiltInFilamentPreset[] = BRAND_PRESET_PACKS.flatMap(
  (pack) => pack.filamentPresets,
);

export const SLICER_PRESETS = {
  processPresets: ALL_PROCESS_PRESETS,
  filamentPresets: ALL_FILAMENT_PRESETS,
  machinePresets: ALL_MACHINE_PRESETS,
};

export function getBrandPresetPack(brand?: string | null): BrandPresetPack {
  const key = (brand ?? '').toLowerCase().trim();
  return PACK_BY_BRAND.get(key) ?? ELEGOO_PRESET_PACK;
}

export function resolveDefaultBrandPresets(
  brand: PrinterBrandId | string,
  modelSlug = '',
  materialCode: BuiltInMaterialCode = 'PLA',
): {
  machine: BuiltInMachinePreset | undefined;
  process: BuiltInProcessPreset | undefined;
  filament: BuiltInFilamentPreset | undefined;
} {
  const pack = getBrandPresetPack(brand);
  return {
    machine: pack.resolveDefaultMachine(modelSlug),
    process: pack.resolveDefaultProcess(modelSlug),
    filament: pack.resolveDefaultFilament(materialCode),
  };
}

export function resolveQuickSpoolPresetName(
  brand: PrinterBrandId | string,
  materialCode: BuiltInMaterialCode,
): string | undefined {
  const pack = getBrandPresetPack(brand);
  return pack.defaultFilamentByMaterial[materialCode] ?? pack.resolveDefaultFilament(materialCode)?.name;
}
