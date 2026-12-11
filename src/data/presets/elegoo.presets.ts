import type { ParamMap } from '@/data/slicer-schema.types';
import elegooPresetsRaw from './elegoo.presets.json';
import {
  type BrandPresetPack,
  type BuiltInFilamentPreset,
  type BuiltInMachinePreset,
  type BuiltInProcessPreset,
  createBrandPresetPack,
} from './preset.types';

interface RawElegooPresetsJson {
  processPresets: Array<{ name: string; nozzle: string; values: ParamMap }>;
  filamentPresets: Array<{ name: string; filamentType: string; values: ParamMap }>;
  machinePresets: Array<{ name: string; values: ParamMap }>;
}

const RAW_ELEGOO = elegooPresetsRaw as unknown as RawElegooPresetsJson;

export const ELEGOO_MACHINE_PRESETS: BuiltInMachinePreset<'elegoo'>[] = RAW_ELEGOO.machinePresets.map(
  (m) => ({
    ...m,
    brand: 'elegoo' as const,
  }),
);

export const ELEGOO_FILAMENT_PRESETS: BuiltInFilamentPreset<'elegoo'>[] = RAW_ELEGOO.filamentPresets.map(
  (f) => ({
    ...f,
    brand: 'elegoo' as const,
  }),
);

export const ELEGOO_PROCESS_PRESETS: BuiltInProcessPreset<'elegoo'>[] = RAW_ELEGOO.processPresets.map(
  (p) => ({
    ...p,
    brand: 'elegoo' as const,
  }),
);

export const ELEGOO_PRESET_PACK: BrandPresetPack<'elegoo'> = createBrandPresetPack({
  brand: 'elegoo',
  displayName: 'Elegoo',
  machinePresets: ELEGOO_MACHINE_PRESETS,
  filamentPresets: ELEGOO_FILAMENT_PRESETS,
  processPresets: ELEGOO_PROCESS_PRESETS,
  supportedQuickMaterials: ['PLA', 'PETG', 'ABS', 'TPU'],
  defaultFilamentByMaterial: {
    PLA: 'Elegoo PLA+ @ECC',
    PETG: 'Elegoo PETG @ECC',
    ABS: 'Elegoo ABS @ECC',
    TPU: 'Generic TPU',
  },
});
