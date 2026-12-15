import { Droplets, Pencil, Plus, RefreshCw, Sparkles, X } from 'lucide-react';
import { Select } from '@/components/ui/input';
import type { BuiltInFilamentPreset } from '@/data/presets';
import { useI18n } from '@/lib/i18n';
import type { SavedCustomPreset } from '@/lib/slicer-profile-io';
import type { ProjectFilament } from '@/types';

const GENERIC_MATERIAL_DEFAULTS: Array<{ code: string; nozzleTemp: number; bedTemp: number }> = [
  { code: 'PLA', nozzleTemp: 220, bedTemp: 60 },
  { code: 'PLA+', nozzleTemp: 220, bedTemp: 60 },
  { code: 'PLA-CF', nozzleTemp: 230, bedTemp: 60 },
  { code: 'PETG', nozzleTemp: 245, bedTemp: 75 },
  { code: 'PETG-CF', nozzleTemp: 255, bedTemp: 80 },
  { code: 'ABS', nozzleTemp: 260, bedTemp: 100 },
  { code: 'ASA', nozzleTemp: 265, bedTemp: 100 },
  { code: 'TPU', nozzleTemp: 225, bedTemp: 45 },
  { code: 'PA', nozzleTemp: 275, bedTemp: 95 },
  { code: 'PA-CF', nozzleTemp: 280, bedTemp: 100 },
  { code: 'PC', nozzleTemp: 275, bedTemp: 105 },
  { code: 'PVA', nozzleTemp: 205, bedTemp: 55 },
  { code: 'HIPS', nozzleTemp: 240, bedTemp: 95 },
];

interface Props {
  projectFilaments: ProjectFilament[];
  defaultNozzleTemp: number;
  customFilamentPresets?: SavedCustomPreset[];
  systemFilamentPresets?: BuiltInFilamentPreset[];
  onSyncFromPrinter: () => void;
  onOpenFlushModal: () => void;
  onAddFilament: () => void;
  onUpdateFilament: (idx: number, patch: Partial<ProjectFilament>) => void;
  onAssignSlotPreset?: (idx: number, presetName: string) => void;
  onEditSlotFilament?: (idx: number) => void;
  onCreateFilamentProfile?: () => void;
  onRemoveFilament: (idx: number) => void;
}

export function SlicerProjectFilamentsBar({
  projectFilaments,
  defaultNozzleTemp,
  customFilamentPresets = [],
  systemFilamentPresets = [],
  onSyncFromPrinter,
  onOpenFlushModal,
  onAddFilament,
  onUpdateFilament,
  onAssignSlotPreset,
  onEditSlotFilament,
  onCreateFilamentProfile,
  onRemoveFilament,
}: Props) {
  const { bi } = useI18n();

  const knownPresetNames = new Set<string>([
    ...customFilamentPresets.map((p) => p.name),
    ...systemFilamentPresets.map((p) => p.name),
  ]);

  return (
    <div className="space-y-1.5 border-t border-studio-border/80 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
        <span className="font-semibold text-studio-fg">
          {bi('Cuộn nhựa Dự án', 'Project Filaments')} ({projectFilaments.length})
        </span>
        <div className="flex items-center gap-1">
          {onCreateFilamentProfile && (
            <button
              type="button"
              onClick={onCreateFilamentProfile}
              title={bi('Tạo & lưu profile nhựa in mới', 'Create & save a new filament profile')}
              className="inline-flex items-center gap-0.5 rounded bg-primary/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-primary hover:bg-primary hover:text-white cursor-pointer"
            >
              <Sparkles className="h-2.5 w-2.5" /> {bi('Tạo Profile', 'New Profile')}
            </button>
          )}
          <button
            type="button"
            onClick={onSyncFromPrinter}
            title={bi(
              'Đồng bộ cuộn nhựa thật từ AMS / ACE Pro trên máy in',
              'Sync spools from live AMS / ACE Pro',
            )}
            className="inline-flex items-center gap-0.5 rounded bg-emerald-500/12 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
          >
            <RefreshCw className="h-2.5 w-2.5" /> Sync AMS
          </button>
          {projectFilaments.length > 1 && (
            <button
              type="button"
              onClick={onOpenFlushModal}
              title={bi('Ma trận xả nhựa & Prime Tower', 'Flushing Volumes & Prime Tower')}
              className="inline-flex items-center gap-0.5 rounded bg-sky-500/12 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 cursor-pointer"
            >
              <Droplets className="h-2.5 w-2.5" /> Xả màu
            </button>
          )}
          <button
            type="button"
            disabled={projectFilaments.length >= 16}
            onClick={onAddFilament}
            title={bi('Thêm cuộn nhựa vào dự án (tối đa 16)', 'Add project filament slot (up to 16)')}
            className="inline-flex h-5 w-5 items-center justify-center rounded bg-studio-surface text-studio-fg hover:bg-studio-elevated disabled:opacity-35 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="space-y-1">
        {projectFilaments.map((pf, idx) => {
          const selectVal =
            pf.presetName && knownPresetNames.has(pf.presetName)
              ? `preset:${pf.presetName}`
              : `mat:${pf.material}`;
          return (
            <div
              key={pf.id}
              className="flex items-center gap-1 rounded-[3px] bg-studio-surface/75 px-1.5 py-1 text-[10px]"
            >
              <span className="w-4 shrink-0 font-mono font-bold text-studio-fg-muted tabular">
                #{idx + 1}
              </span>
              <input
                type="color"
                value={pf.colorHex}
                onChange={(e) => onUpdateFilament(idx, { colorHex: e.target.value })}
                title={bi('Đổi màu hiển thị', 'Pick filament color')}
                className="h-4 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <Select
                value={selectVal}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('preset:')) {
                    onAssignSlotPreset?.(idx, val.slice(7));
                    return;
                  }
                  const mat = val.slice(4);
                  const def = GENERIC_MATERIAL_DEFAULTS.find((m) => m.code === mat) ?? {
                    code: mat,
                    nozzleTemp: 220,
                    bedTemp: 60,
                  };
                  onUpdateFilament(idx, {
                    material: mat,
                    presetName: undefined,
                    nozzleTemp: def.nozzleTemp,
                    bedTemp: def.bedTemp,
                    profileValues: {
                      ...(pf.profileValues ?? {}),
                      filament_type: mat,
                      nozzle_temperature: def.nozzleTemp,
                      nozzle_temperature_initial_layer: def.nozzleTemp,
                      hot_plate_temp: def.bedTemp,
                      hot_plate_temp_initial_layer: def.bedTemp,
                      textured_plate_temp: def.bedTemp,
                      textured_plate_temp_initial_layer: def.bedTemp,
                    },
                  });
                }}
                aria-label={`Filament ${idx + 1} profile`}
                className="h-6 min-w-0 flex-1 border-studio-border-strong bg-studio-panel px-1.5 text-[10px] text-studio-fg"
              >
                {customFilamentPresets.length > 0 && (
                  <optgroup label={bi('Profile tự tạo ([My])', 'My Custom Profiles')}>
                    {customFilamentPresets.map((cp) => (
                      <option key={`c-${cp.id}`} value={`preset:${cp.name}`}>
                        [My] {cp.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {systemFilamentPresets.length > 0 && (
                  <optgroup label={bi('Profile hệ thống', 'System Presets')}>
                    {systemFilamentPresets.map((fp) => (
                      <option key={`s-${fp.name}`} value={`preset:${fp.name}`}>
                        {fp.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label={bi('Vật liệu nhanh', 'Quick Materials')}>
                  {GENERIC_MATERIAL_DEFAULTS.map((m) => (
                    <option key={`m-${m.code}`} value={`mat:${m.code}`}>
                      {m.code} ({m.nozzleTemp}°/{m.bedTemp}°)
                    </option>
                  ))}
                </optgroup>
              </Select>
              <span
                className="shrink-0 font-mono text-[9.5px] text-studio-fg-muted tabular"
                title={bi('Nhiệt đầu phun / Bàn nhiệt', 'Nozzle / Bed temp')}
              >
                {pf.nozzleTemp ?? defaultNozzleTemp}°
              </span>
              {onEditSlotFilament && (
                <button
                  type="button"
                  onClick={() => onEditSlotFilament(idx)}
                  title={bi(
                    `Chỉnh thông số & lưu profile cho cuộn #${idx + 1}`,
                    `Edit parameters & save profile for slot #${idx + 1}`,
                  )}
                  className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-primary cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
              {projectFilaments.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemoveFilament(idx)}
                  aria-label={`Remove filament ${idx + 1}`}
                  className="rounded p-0.5 text-studio-fg-muted hover:bg-rose-500/20 hover:text-rose-800 dark:hover:text-rose-300 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
