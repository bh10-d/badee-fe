import type { ParamMap } from '@/data/slicer-schema.types';

export type PrinterBrandId = 'elegoo' | 'anycubic' | 'bambu' | 'flashforge';

export type BuiltInMaterialCode = 'PLA' | 'PETG' | 'ABS' | 'TPU';

export interface BuiltInMachinePreset<B extends PrinterBrandId = PrinterBrandId> {
  name: string;
  brand: B;
  values: ParamMap;
}

export interface BuiltInFilamentPreset<B extends PrinterBrandId = PrinterBrandId> {
  name: string;
  brand: B;
  filamentType: string;
  values: ParamMap;
}

export interface BuiltInProcessPreset<B extends PrinterBrandId = PrinterBrandId> {
  name: string;
  brand: B;
  nozzle: string;
  values: ParamMap;
}

export interface BrandPresetPackInput<B extends PrinterBrandId = PrinterBrandId> {
  brand: B;
  displayName: string;
  machinePresets: BuiltInMachinePreset<B>[];
  filamentPresets: BuiltInFilamentPreset<B>[];
  processPresets: BuiltInProcessPreset<B>[];
  /** Material codes shown in quick-spool selectors for this brand */
  supportedQuickMaterials?: BuiltInMaterialCode[];
  /** Recommended built-in filament preset name per material code */
  defaultFilamentByMaterial: Partial<Record<BuiltInMaterialCode, string>>;
  /** Optional model-aware default resolvers (override when a brand has multiple printer families) */
  resolveDefaultMachine?: (
    modelSlug: string,
    machines: BuiltInMachinePreset<B>[],
  ) => BuiltInMachinePreset<B> | undefined;
  resolveDefaultProcess?: (
    modelSlug: string,
    processes: BuiltInProcessPreset<B>[],
  ) => BuiltInProcessPreset<B> | undefined;
  resolveDefaultFilament?: (
    materialCode: BuiltInMaterialCode,
    filaments: BuiltInFilamentPreset<B>[],
  ) => BuiltInFilamentPreset<B> | undefined;
}

export interface BrandPresetPack<B extends PrinterBrandId = PrinterBrandId> {
  readonly brand: B;
  readonly displayName: string;
  readonly machinePresets: BuiltInMachinePreset<B>[];
  readonly filamentPresets: BuiltInFilamentPreset<B>[];
  readonly processPresets: BuiltInProcessPreset<B>[];
  readonly supportedQuickMaterials: BuiltInMaterialCode[];
  readonly defaultFilamentByMaterial: Partial<Record<BuiltInMaterialCode, string>>;
  resolveDefaultMachine: (modelSlug?: string) => BuiltInMachinePreset<B> | undefined;
  resolveDefaultProcess: (modelSlug?: string) => BuiltInProcessPreset<B> | undefined;
  resolveDefaultFilament: (materialCode?: BuiltInMaterialCode) => BuiltInFilamentPreset<B> | undefined;
}

const DEFAULT_QUICK_MATERIALS: BuiltInMaterialCode[] = ['PLA', 'PETG', 'ABS', 'TPU'];

/**
 * Factory creating a standardized BrandPresetPack with default inheritance/fallback behavior.
 * Adding a new printer brand only requires defining a pack via `createBrandPresetPack(...)`
 * and registering it in `presets/index.ts`.
 */
export function createBrandPresetPack<B extends PrinterBrandId>(
  input: BrandPresetPackInput<B>,
): BrandPresetPack<B> {
  const supportedQuickMaterials = input.supportedQuickMaterials ?? DEFAULT_QUICK_MATERIALS;

  return {
    brand: input.brand,
    displayName: input.displayName,
    machinePresets: input.machinePresets,
    filamentPresets: input.filamentPresets,
    processPresets: input.processPresets,
    supportedQuickMaterials,
    defaultFilamentByMaterial: input.defaultFilamentByMaterial,
    resolveDefaultMachine(modelSlug = ''): BuiltInMachinePreset<B> | undefined {
      const normalized = modelSlug.toLowerCase().trim();
      return (
        input.resolveDefaultMachine?.(normalized, input.machinePresets) ??
        input.machinePresets.find((m) => m.name.includes('0.4')) ??
        input.machinePresets[0]
      );
    },
    resolveDefaultProcess(modelSlug = ''): BuiltInProcessPreset<B> | undefined {
      const normalized = modelSlug.toLowerCase().trim();
      return (
        input.resolveDefaultProcess?.(normalized, input.processPresets) ??
        input.processPresets.find((p) => p.name.includes('0.20mm Standard')) ??
        input.processPresets[0]
      );
    },
    resolveDefaultFilament(materialCode: BuiltInMaterialCode = 'PLA'): BuiltInFilamentPreset<B> | undefined {
      const explicit = input.resolveDefaultFilament?.(materialCode, input.filamentPresets);
      if (explicit) return explicit;
      const mappedName = input.defaultFilamentByMaterial[materialCode];
      if (mappedName) {
        const byName = input.filamentPresets.find((f) => f.name === mappedName);
        if (byName) return byName;
      }
      return (
        input.filamentPresets.find((f) => f.filamentType.toUpperCase() === materialCode) ??
        input.filamentPresets[0]
      );
    },
  };
}
