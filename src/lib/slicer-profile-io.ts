import type {
  ParamMap,
  ParamValue,
  SlicerOptionMeta,
  SlicerPageSchema,
  SlicerSchemaBundle,
} from '@/data/slicer-schema.types';
import { biStatic } from '@/lib/i18n';

export type ProfileScope = 'process' | 'filament' | 'printer';

export interface SavedCustomPreset {
  id: string;
  scope: ProfileScope;
  name: string;
  basePresetName?: string;
  brand?: string;
  model?: string;
  nozzleDiameterMm?: number;
  materialCode?: string;
  values: ParamMap;
  updatedAt: number;
}

export interface CustomPresetStore {
  process: SavedCustomPreset[];
  filament: SavedCustomPreset[];
  printer: SavedCustomPreset[];
}

export interface SlicerDraftState {
  processPresetName: string;
  filamentPresetName: string;
  machinePresetName: string;
  plateSurface?: 'textured_pei' | 'smooth_pei' | 'cool_plate' | 'engineering' | 'supertack';
  processValues: ParamMap;
  filamentValues: ParamMap;
  printerValues: ParamMap;
  updatedAt: number;
}

export interface ParsedProfileImport {
  formatLabel: string;
  suggestedName: string;
  inferredScope?: ProfileScope | null;
  inferredMaterial?: string;
  sourceBrand?: 'elegoo' | 'bambu' | 'anycubic' | 'flashforge';
  basePresets?: {
    process?: string;
    filament?: string;
    machine?: string;
  };
  process: ParamMap;
  filament: ParamMap;
  printer: ParamMap;
  matchedCount: number;
  unknownKeysCount: number;
  unknownKeys?: string[];
  aliasedKeys?: Array<{ from: string; to: string }>;
}

export interface ProfileDiffItem {
  scope: ProfileScope;
  key: string;
  label: string;
  oldValue: string;
  newValue: ParamValue;
}

const CUSTOM_PRESETS_KEY = 'badee.slicer.customPresets.v1';
const DRAFT_KEY = 'badee.slicer.draft.v1';
const SHARE_PREFIX = 'BADEE1:';

/** Cross-brand aliases (PrusaSlicer / BambuStudio / Orca-FlashForge / AnycubicSlicerNext -> Canonical Orca/Elegoo schema) */
const KEY_ALIASES: Record<string, string> = {
  // PrusaSlicer / SuperSlicer legacy aliases
  perimeters: 'wall_loops',
  top_solid_layers: 'top_shell_layers',
  bottom_solid_layers: 'bottom_shell_layers',
  fill_density: 'sparse_infill_density',
  fill_pattern: 'sparse_infill_pattern',
  first_layer_height: 'initial_layer_print_height',
  first_layer_speed: 'initial_layer_speed',
  perimeter_speed: 'inner_wall_speed',
  external_perimeter_speed: 'outer_wall_speed',
  infill_speed: 'sparse_infill_speed',
  solid_infill_speed: 'internal_solid_infill_speed',
  top_solid_infill_speed: 'top_surface_speed',
  support_material: 'enable_support',
  support_material_threshold: 'support_threshold_angle',
  support_material_buildplate_only: 'support_on_build_plate_only',
  temperature: 'nozzle_temperature',
  first_layer_temperature: 'nozzle_temperature_initial_layer',
  bed_temperature: 'hot_plate_temp',
  first_layer_bed_temperature: 'hot_plate_temp_initial_layer',
  max_fan_speed: 'fan_max_speed',
  min_fan_speed: 'fan_min_speed',
  spiral_vase: 'spiral_mode',
  retract_length: 'retraction_length',
  retract_speed: 'retraction_speed',
  extrusion_multiplier: 'filament_flow_ratio',
  // BambuStudio <-> Orca / Elegoo / FlashForge / Anycubic cross-brand aliases
  chamber_temperatures: 'chamber_temperature',
  initial_layer_flow_ratio: 'first_layer_flow_ratio',
  effect_plate_temp: 'hot_plate_temp',
  effect_plate_temp_initial_layer: 'hot_plate_temp_initial_layer',
  textured_cool_plate_temp: 'cool_plate_temp',
  textured_cool_plate_temp_initial_layer: 'cool_plate_temp_initial_layer',
  long_retractions_when_ec: 'filament_long_retractions_when_cut',
  retraction_distances_when_ec: 'filament_retraction_distances_when_cut',
  filament_adaptive_pressure_advance: 'adaptive_pressure_advance',
};

function isBoolSchemaType(t?: string): boolean {
  return t === 'bool' || t === 'coBool' || t === 'coBools';
}

function isIntSchemaType(t?: string): boolean {
  return t === 'int' || t === 'coInt' || t === 'coInts';
}

function isFloatSchemaType(t?: string): boolean {
  return t === 'float' || t === 'coFloat' || t === 'coFloats';
}

function isPercentSchemaType(t?: string): boolean {
  return t === 'percent' || t === 'coPercent' || t === 'coPercents' || t === 'coFloatOrPercent';
}

function isStringSchemaType(t?: string): boolean {
  return t === 'string' || t === 'coString' || t === 'coStrings';
}

function isArraySchemaType(t?: string): boolean {
  return (
    t === 'coBools' ||
    t === 'coInts' ||
    t === 'coFloats' ||
    t === 'coStrings' ||
    t === 'coPercents' ||
    t === 'coEnums' ||
    t === 'coPoints'
  );
}

export function inferBrandFromText(text?: string | null): 'elegoo' | 'bambu' | 'anycubic' | 'flashforge' | undefined {
  if (!text) return undefined;
  const s = text.toLowerCase();
  if (s.includes('@ff') || s.includes('flashforge') || s.includes('creator 5') || s.includes('c5p') || s.includes('ad5')) {
    return 'flashforge';
  }
  if (s.includes('@bbl') || s.includes('bambu')) return 'bambu';
  if (s.includes('kobra') || s.includes('anycubic')) return 'anycubic';
  if (s.includes('elegoo') || s.includes('centauri')) return 'elegoo';
  return undefined;
}

export function inferMaterialFromText(text?: string | null): string | undefined {
  if (!text) return undefined;
  const s = text.toUpperCase();
  if (/\bPETG\b|PETG-CF|PETG/.test(s)) return 'PETG';
  if (/\bTPU\b/.test(s)) return 'TPU';
  if (/\bASA\b/.test(s)) return 'ASA';
  if (/\bABS\b/.test(s)) return 'ABS';
  if (/\bPA-CF\b|\bPA6\b|\bPA12\b|\bNYLON\b|\bPA\b/.test(s)) return 'PA';
  if (/\bPC\b/.test(s)) return 'PC';
  if (/\bPLA\b/.test(s)) return 'PLA';
  return undefined;
}

export interface SchemaScopeSets {
  processKeys: Set<string>;
  filamentKeys: Set<string>;
  printerKeys: Set<string>;
}

function collectKeys(pages: SlicerPageSchema[]): Set<string> {
  const set = new Set<string>();
  for (const p of pages) {
    for (const g of p.groups) {
      for (const k of g.options) set.add(k);
    }
  }
  return set;
}

export function buildSchemaScopeSets(schema: SlicerSchemaBundle): SchemaScopeSets {
  return {
    processKeys: collectKeys(schema.processPages),
    filamentKeys: collectKeys(schema.filamentPages),
    printerKeys: collectKeys(schema.printerPages),
  };
}

/** Normalizes raw Orca/Elegoo/Bambu/FlashForge/Anycubic/INI values into Badee ParamValue matching schema metadata */
export function coerceParamValue(raw: unknown, meta?: SlicerOptionMeta): ParamValue | undefined {
  if (raw === undefined || raw === null) return undefined;
  const unwrapped = Array.isArray(raw) ? raw[0] : raw;
  if (unwrapped === undefined || unwrapped === null) return undefined;

  // Preserve Orca/Bambu nullable filament override sentinel ("nil")
  if (typeof unwrapped === 'string' && unwrapped.trim().toLowerCase() === 'nil') {
    return 'nil';
  }

  if (isBoolSchemaType(meta?.type)) {
    if (typeof unwrapped === 'boolean') return unwrapped;
    if (typeof unwrapped === 'number') return unwrapped !== 0;
    const str = String(unwrapped).trim().toLowerCase();
    if (str === '1' || str === 'true' || str === 'yes') return true;
    if (str === '0' || str === 'false' || str === 'no') return false;
    return Boolean(str);
  }

  if (isPercentSchemaType(meta?.type)) {
    if (typeof unwrapped === 'number') return Number.isFinite(unwrapped) ? unwrapped : undefined;
    const str = String(unwrapped).trim();
    if (str.endsWith('%')) return str;
    const num = Number(str);
    return Number.isFinite(num) ? num : str;
  }

  if (isIntSchemaType(meta?.type) || isFloatSchemaType(meta?.type)) {
    if (typeof unwrapped === 'number') return Number.isFinite(unwrapped) ? unwrapped : undefined;
    const cleaned = String(unwrapped).trim().replace(/%$/, '');
    if (cleaned === '') return '';
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : String(unwrapped);
  }

  if (typeof unwrapped === 'boolean' || typeof unwrapped === 'number') {
    return unwrapped;
  }

  const s = String(unwrapped).trim();
  if (s === '') return '';
  if (!isStringSchemaType(meta?.type) && !s.endsWith('%') && /^-?\d+(\.\d+)?$/.test(s)) {
    // Keep enum string codes intact if option is enum
    if (meta?.enumValues?.includes(s)) return s;
    return Number(s);
  }
  return s;
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeUtf8Base64(b64Url: string): string {
  const std = b64Url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = std.length % 4 === 0 ? '' : '='.repeat(4 - (std.length % 4));
  const bin = atob(std + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Computes only the modified keys relative to a baseline preset map */
export function extractModifiedDelta(
  values: ParamMap,
  baseValues: ParamMap,
  options: Record<string, SlicerOptionMeta>,
): ParamMap {
  const diff: ParamMap = {};
  for (const [k, v] of Object.entries(values)) {
    const base = baseValues[k] !== undefined ? baseValues[k] : options[k]?.defaultValue;
    if (base === undefined || String(v) !== String(base)) {
      diff[k] = v;
    }
  }
  return diff;
}

/** Creates a compact BADEE1 share code containing base preset names + only modified delta parameters */
export function buildBadeeShareCode(params: {
  name: string;
  processPresetName: string;
  filamentPresetName: string;
  machinePresetName: string;
  processDelta: ParamMap;
  filamentDelta: ParamMap;
  printerDelta: ParamMap;
}): string {
  const payload = {
    v: 1,
    n: params.name.trim() || 'Shared Badee Profile',
    b: {
      p: params.processPresetName,
      f: params.filamentPresetName,
      m: params.machinePresetName,
    },
    d: {
      p: params.processDelta,
      f: params.filamentDelta,
      m: params.printerDelta,
    },
  };
  return `${SHARE_PREFIX}${encodeUtf8Base64(JSON.stringify(payload))}`;
}

export function buildBadeeBundleJson(params: {
  name: string;
  processPresetName: string;
  filamentPresetName: string;
  machinePresetName: string;
  process: ParamMap;
  filament: ParamMap;
  printer: ParamMap;
}): string {
  return JSON.stringify(
    {
      format: 'badee-slicer-bundle',
      version: 1,
      name: params.name.trim() || 'Badee Studio Profile',
      exportedAt: new Date().toISOString(),
      basePresets: {
        process: params.processPresetName,
        filament: params.filamentPresetName,
        machine: params.machinePresetName,
      },
      process: params.process,
      filament: params.filament,
      machine: params.printer,
    },
    null,
    2,
  );
}

/** Exports a single scope in OrcaSlicer / Bambu Studio / ElegooSlicer / FlashForge / Anycubic compatible JSON format */
export function buildSlicerNativeJson(
  scope: ProfileScope,
  name: string,
  inherits: string,
  values: ParamMap,
  options?: Record<string, SlicerOptionMeta>,
): string {
  const typeField = scope === 'printer' ? 'machine' : scope;
  const out: Record<string, unknown> = {
    type: typeField,
    name: name.trim() || `Custom ${typeField}`,
    inherits: inherits || undefined,
    from: 'User',
    is_custom_defined: '1',
  };
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined || v === null) continue;
    const meta = options?.[k];
    const strVal = typeof v === 'boolean' ? (v ? '1' : '0') : String(v);
    const shouldBeArray = meta ? isArraySchemaType(meta.type) : scope === 'filament';
    out[k] = shouldBeArray ? [strVal] : strVal;
  }
  return JSON.stringify(out, null, 2);
}

function assignKeyToScopes(
  rawKey: string,
  rawVal: unknown,
  preferredScope: ProfileScope | null,
  schema: SlicerSchemaBundle,
  sets: SchemaScopeSets,
  out: { process: ParamMap; filament: ParamMap; printer: ParamMap },
  aliasedKeys?: Array<{ from: string; to: string }>,
): boolean {
  const isDirectMatch =
    sets.processKeys.has(rawKey) || sets.filamentKeys.has(rawKey) || sets.printerKeys.has(rawKey);
  const key = isDirectMatch ? rawKey : (KEY_ALIASES[rawKey] ?? rawKey);
  if (!isDirectMatch && key !== rawKey && aliasedKeys) {
    aliasedKeys.push({ from: rawKey, to: key });
  }

  const meta = schema.options[key];
  const val = coerceParamValue(rawVal, meta);
  if (val === undefined) return false;

  if (preferredScope === 'process' && sets.processKeys.has(key)) {
    out.process[key] = val;
    return true;
  }
  if (preferredScope === 'filament' && sets.filamentKeys.has(key)) {
    out.filament[key] = val;
    return true;
  }
  if (preferredScope === 'printer' && sets.printerKeys.has(key)) {
    out.printer[key] = val;
    return true;
  }

  let matched = false;
  if (sets.processKeys.has(key)) {
    out.process[key] = val;
    matched = true;
  } else if (sets.filamentKeys.has(key)) {
    out.filament[key] = val;
    matched = true;
  } else if (sets.printerKeys.has(key)) {
    out.printer[key] = val;
    matched = true;
  }
  return matched;
}

/**
 * Parses shared profiles from:
 * - Badee Share Code (`BADEE1:...`)
 * - Badee Studio Bundle JSON (`format: "badee-slicer-bundle"`)
 * - Native ElegooSlicer / OrcaSlicer / Bambu Studio JSON profile
 * - INI / Orca / PrusaSlicer `key = value` or G-code `; key = value` config text
 */
export function parseSharedProfileInput(
  rawInput: string,
  schema: SlicerSchemaBundle,
  sets: SchemaScopeSets,
): ParsedProfileImport {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error(biStatic('Nội dung cấu hình trống.', 'Profile input is empty.'));
  }

  const out = { process: {} as ParamMap, filament: {} as ParamMap, printer: {} as ParamMap };
  let matchedCount = 0;
  let unknownKeysCount = 0;

  // 1. BADEE1:... compact Share Code
  if (trimmed.startsWith(SHARE_PREFIX)) {
    let parsed: {
      n?: string;
      b?: { p?: string; f?: string; m?: string };
      d?: { p?: Record<string, unknown>; f?: Record<string, unknown>; m?: Record<string, unknown> };
    };
    try {
      parsed = JSON.parse(decodeUtf8Base64(trimmed.slice(SHARE_PREFIX.length).trim()));
    } catch {
      throw new Error(
        biStatic(
          'Mã chia sẻ BADEE1 không hợp lệ hoặc bị thiếu ký tự.',
          'Invalid or truncated BADEE1 share code.',
        ),
      );
    }
    for (const [k, v] of Object.entries(parsed.d?.p ?? {})) {
      if (assignKeyToScopes(k, v, 'process', schema, sets, out)) matchedCount++;
      else unknownKeysCount++;
    }
    for (const [k, v] of Object.entries(parsed.d?.f ?? {})) {
      if (assignKeyToScopes(k, v, 'filament', schema, sets, out)) matchedCount++;
      else unknownKeysCount++;
    }
    for (const [k, v] of Object.entries(parsed.d?.m ?? {})) {
      if (assignKeyToScopes(k, v, 'printer', schema, sets, out)) matchedCount++;
      else unknownKeysCount++;
    }
    return {
      formatLabel: 'Badee Share Code',
      suggestedName: parsed.n || 'Shared Badee Preset',
      basePresets: {
        process: parsed.b?.p,
        filament: parsed.b?.f,
        machine: parsed.b?.m,
      },
      ...out,
      matchedCount,
      unknownKeysCount,
    };
  }

  // 2. Try JSON (Badee Bundle OR OrcaSlicer / ElegooSlicer / Bambu JSON)
  if (trimmed.startsWith('{')) {
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      throw new Error(
        biStatic(
          'JSON không hợp lệ — kiểm tra lại dấu ngoặc nhọn `{ }` hoặc dấu phẩy.',
          'Invalid JSON — please check braces `{ }` or trailing commas.',
        ),
      );
    }

    if (obj.format === 'badee-slicer-bundle' || obj.process || obj.filament || obj.machine || obj.printer) {
      const pMap = (obj.process ?? {}) as Record<string, unknown>;
      const fMap = (obj.filament ?? {}) as Record<string, unknown>;
      const mMap = (obj.machine ?? obj.printer ?? {}) as Record<string, unknown>;
      for (const [k, v] of Object.entries(pMap)) {
        if (assignKeyToScopes(k, v, 'process', schema, sets, out)) matchedCount++;
        else unknownKeysCount++;
      }
      for (const [k, v] of Object.entries(fMap)) {
        if (assignKeyToScopes(k, v, 'filament', schema, sets, out)) matchedCount++;
        else unknownKeysCount++;
      }
      for (const [k, v] of Object.entries(mMap)) {
        if (assignKeyToScopes(k, v, 'printer', schema, sets, out)) matchedCount++;
        else unknownKeysCount++;
      }
      const base = (obj.basePresets ?? {}) as { process?: string; filament?: string; machine?: string };
      return {
        formatLabel: 'Badee Studio Bundle JSON',
        suggestedName: typeof obj.name === 'string' ? obj.name : 'Imported Bundle',
        basePresets: base,
        ...out,
        matchedCount,
        unknownKeysCount,
      };
    }

    // Native ElegooSlicer / OrcaSlicer / Bambu / FlashForge / Anycubic single JSON preset
    const rawType = String(obj.type ?? '').toLowerCase();
    let preferred: ProfileScope | null =
      rawType === 'process'
        ? 'process'
        : rawType === 'filament'
          ? 'filament'
          : rawType === 'machine' || rawType === 'printer'
            ? 'printer'
            : null;
    if (!preferred) {
      if (obj.filament_settings_id !== undefined || obj.filament_vendor !== undefined || obj.filament_type !== undefined) {
        preferred = 'filament';
      } else if (obj.print_settings_id !== undefined) {
        preferred = 'process';
      } else if (obj.printer_settings_id !== undefined || obj.printer_model !== undefined) {
        preferred = 'printer';
      }
    }
    const META_KEYS = new Set([
      'type',
      'name',
      'from',
      'instantiation',
      'inherits',
      'is_custom_defined',
      'version',
      'setting_id',
      'filament_settings_id',
      'print_settings_id',
      'printer_settings_id',
      'printer_model',
      'printer_variant',
      'filament_extruder_variant',
      'default_filament_profile',
      'default_print_profile',
      'filament_colour',
      'filament_ids',
      'compatible_printers',
      'compatible_prints',
      'compatible_printers_condition',
    ]);
    const unknownKeys: string[] = [];
    const aliasedKeys: Array<{ from: string; to: string }> = [];
    for (const [k, v] of Object.entries(obj)) {
      if (META_KEYS.has(k)) continue;
      if (assignKeyToScopes(k, v, preferred, schema, sets, out, aliasedKeys)) matchedCount++;
      else {
        unknownKeysCount++;
        unknownKeys.push(k);
      }
    }
    if (matchedCount === 0) {
      throw new Error(
        biStatic(
          'Không tìm thấy thông số slicer hợp lệ nào trong file JSON.',
          'No valid slicer parameters found in the JSON file.',
        ),
      );
    }
    // Fallback scope inference by dominant matched scope
    if (!preferred) {
      const fLen = Object.keys(out.filament).length;
      const pLen = Object.keys(out.process).length;
      const mLen = Object.keys(out.printer).length;
      if (fLen >= pLen && fLen >= mLen && fLen > 0) preferred = 'filament';
      else if (pLen >= fLen && pLen >= mLen && pLen > 0) preferred = 'process';
      else if (mLen > 0) preferred = 'printer';
    }
    const nameStr = typeof obj.name === 'string' ? obj.name : 'Imported Slicer Profile';
    const inheritsStr = typeof obj.inherits === 'string' ? obj.inherits : undefined;
    const settingsIdStr = Array.isArray(obj.filament_settings_id)
      ? String(obj.filament_settings_id[0] ?? '')
      : typeof obj.filament_settings_id === 'string'
        ? obj.filament_settings_id
        : '';
    const hintText = [nameStr, inheritsStr ?? '', settingsIdStr, String(obj.printer_model ?? '')].join(' ');
    const inferredMaterial =
      (typeof out.filament.filament_type === 'string' && out.filament.filament_type) ||
      inferMaterialFromText(hintText);
    const sourceBrand = inferBrandFromText(hintText);

    return {
      formatLabel: `Orca / Bambu / Elegoo / FF / Anycubic JSON${preferred ? ` (${preferred})` : ''}`,
      suggestedName: nameStr,
      inferredScope: preferred,
      inferredMaterial,
      sourceBrand,
      basePresets: inheritsStr
        ? {
            process: preferred === 'process' ? inheritsStr : undefined,
            filament: preferred === 'filament' ? inheritsStr : undefined,
            machine: preferred === 'printer' ? inheritsStr : undefined,
          }
        : undefined,
      ...out,
      matchedCount,
      unknownKeysCount,
      unknownKeys,
      aliasedKeys,
    };
  }

  // 3. INI / PrusaSlicer / G-code footer `; key = value` text
  const lines = trimmed.split(/\r?\n/);
  for (const rawLine of lines) {
    const cleaned = rawLine.trim().replace(/^;\s*/, '');
    if (!cleaned || cleaned.startsWith('#') || cleaned.startsWith('[')) continue;
    const eq = cleaned.indexOf('=');
    if (eq <= 0) continue;
    const k = cleaned.slice(0, eq).trim();
    let v = cleaned.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (assignKeyToScopes(k, v, null, schema, sets, out)) matchedCount++;
    else unknownKeysCount++;
  }
  if (matchedCount === 0) {
    throw new Error(
      biStatic(
        'Không nhận dạng được định dạng cấu hình. Hãy dán JSON từ ElegooSlicer/OrcaSlicer, mã BADEE1:..., hoặc text dạng "key = value".',
        'Unrecognized profile format. Paste JSON from ElegooSlicer/OrcaSlicer, a BADEE1:... share code, or INI "key = value" text.',
      ),
    );
  }
  return {
    formatLabel: 'INI / G-code Config Snippet',
    suggestedName: 'Imported INI Profile',
    ...out,
    matchedCount,
    unknownKeysCount,
  };
}

export function computeProfileDiff(
  parsed: ParsedProfileImport,
  current: { process: ParamMap; filament: ParamMap; printer: ParamMap },
  options: Record<string, SlicerOptionMeta>,
): ProfileDiffItem[] {
  const diffs: ProfileDiffItem[] = [];
  const collect = (scope: ProfileScope, incoming: ParamMap, cur: ParamMap) => {
    for (const [key, newValue] of Object.entries(incoming)) {
      const oldRaw = cur[key] !== undefined ? cur[key] : (options[key]?.defaultValue ?? '');
      if (String(oldRaw) !== String(newValue)) {
        diffs.push({
          scope,
          key,
          label: options[key]?.label || key,
          oldValue: oldRaw === '' ? biStatic('(mặc định)', '(default)') : String(oldRaw),
          newValue,
        });
      }
    }
  };
  collect('process', parsed.process, current.process);
  collect('filament', parsed.filament, current.filament);
  collect('printer', parsed.printer, current.printer);
  return diffs;
}

export function loadCustomPresets(): CustomPresetStore {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return { process: [], filament: [], printer: [] };
    const parsed = JSON.parse(raw) as Partial<CustomPresetStore>;
    return {
      process: Array.isArray(parsed.process) ? parsed.process : [],
      filament: Array.isArray(parsed.filament) ? parsed.filament : [],
      printer: Array.isArray(parsed.printer) ? parsed.printer : [],
    };
  } catch {
    return { process: [], filament: [], printer: [] };
  }
}

export function saveCustomPresets(store: CustomPresetStore): void {
  try {
    localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(store));
  } catch {
    /* ignore storage quota errors */
  }
}

export function loadSlicerDraft(): SlicerDraftState | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SlicerDraftState>;
    if (!parsed.processValues || !parsed.filamentValues || !parsed.printerValues) return null;
    return parsed as SlicerDraftState;
  } catch {
    return null;
  }
}

export function saveSlicerDraft(draft: SlicerDraftState): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

export function clearSlicerDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
