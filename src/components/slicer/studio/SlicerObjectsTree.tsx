import { Layers, Palette, Trash2 } from 'lucide-react';
import { Select } from '@/components/ui/input';
import type { ParamMap } from '@/data/slicer-schema.types';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { ProjectFilament } from '@/types';
import type { LoadedStl } from './slicer-studio.helpers';

interface Props {
  activePlateName: string;
  plateStlFiles: LoadedStl[];
  selectedStlId: string | null;
  selectedStlIds?: string[];
  objectOverrides: Record<string, ParamMap>;
  projectFilaments: ProjectFilament[];
  onSelectStl: (id: string, opts?: { additive?: boolean; range?: boolean }) => void;
  onSelectAll?: () => void;
  onClearSelection?: () => void;
  onSplitToParts: () => void;
  onAssemblePlateParts: () => void;
  onAddVolumePrimitive: (shape: 'cube' | 'cylinder' | 'sphere', role: 'negative' | 'modifier') => void;
  onOpenHeightRangeModal: () => void;
  onAssignExtruder: (stlId: string, extruder: number) => void;
  onDeleteObject: (stlId: string) => void;
}

export function SlicerObjectsTree({
  activePlateName,
  plateStlFiles,
  selectedStlId,
  selectedStlIds,
  objectOverrides,
  projectFilaments,
  onSelectStl,
  onSelectAll,
  onClearSelection,
  onSplitToParts,
  onAssemblePlateParts,
  onAddVolumePrimitive,
  onOpenHeightRangeModal,
  onAssignExtruder,
  onDeleteObject,
}: Props) {
  const { bi } = useI18n();
  const selectedSet = new Set(
    selectedStlIds && selectedStlIds.length > 0 ? selectedStlIds : selectedStlId ? [selectedStlId] : [],
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-1 border-b border-studio-border bg-studio-panel px-2 py-1.5 text-[10px]">
        <button
          type="button"
          disabled={!selectedStlId}
          onClick={onSplitToParts}
          title={bi(
            'Tách mẫu thành nhiều bộ phận giữ nguyên vị trí ghép để chọn từng màu nhựa',
            'Split into aligned Parts for multi-color assignment',
          )}
          className="rounded border border-studio-border-strong bg-studio-surface px-1.5 py-0.5 text-studio-fg hover:border-primary disabled:opacity-35 cursor-pointer"
        >
          Tách Part
        </button>
        <button
          type="button"
          disabled={plateStlFiles.length < 2}
          onClick={onAssemblePlateParts}
          title={bi(
            'Gộp các vật thể trên bàn thành 1 cụm Assembly đa màu',
            'Assemble plate objects into one multi-part assembly',
          )}
          className="rounded border border-studio-border-strong bg-studio-surface px-1.5 py-0.5 text-studio-fg hover:border-primary disabled:opacity-35 cursor-pointer"
        >
          Gộp cụm
        </button>
        <button
          type="button"
          onClick={() => onAddVolumePrimitive('cube', 'negative')}
          title={bi('Thêm khối khoét lỗ (Negative Volume)', 'Add Negative Cutout Volume')}
          className="rounded border border-rose-500/40 bg-rose-500/10 px-1.5 py-0.5 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
        >
          + Khoét lỗ
        </button>
        <button
          type="button"
          onClick={() => onAddVolumePrimitive('cube', 'modifier')}
          title={bi('Thêm khối Modifier (Infill/Wall riêng)', 'Add Modifier Volume')}
          className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
        >
          + Modifier
        </button>
        <button
          type="button"
          disabled={!selectedStlId}
          onClick={onOpenHeightRangeModal}
          title={bi('Đổi màu / Infill theo độ cao Z (Height Range Modifier)', 'Height Range Modifiers')}
          className="inline-flex items-center gap-0.5 rounded border border-sky-500/40 bg-sky-500/10 px-1.5 py-0.5 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 disabled:opacity-35 cursor-pointer"
        >
          <Layers className="h-2.5 w-2.5" />
          Dải Z
        </button>
        {plateStlFiles.length > 1 && onSelectAll && (
          <button
            type="button"
            onClick={() => {
              if (selectedSet.size === plateStlFiles.length && onClearSelection) onClearSelection();
              else onSelectAll();
            }}
            title={bi(
              'Chọn tất cả vật thể trên bàn (Ctrl+A) · Giữ Ctrl+Click để chọn nhiều vật thể',
              'Select all objects on plate (Ctrl+A) · Hold Ctrl+Click to multi-select',
            )}
            className={cn(
              'ml-auto rounded border px-1.5 py-0.5 cursor-pointer',
              selectedSet.size > 1
                ? 'border-primary/50 bg-primary/15 text-primary font-semibold'
                : 'border-studio-border-strong bg-studio-surface text-studio-fg-secondary hover:border-primary',
            )}
          >
            {selectedSet.size > 1
              ? `${selectedSet.size}/${plateStlFiles.length} ${bi('đã chọn', 'sel')}`
              : bi('Chọn hết', 'All')}
          </button>
        )}
      </div>

      <div className="max-h-52 space-y-1.5 overflow-y-auto border-b border-studio-border p-2.5">
        {plateStlFiles.length === 0 ? (
          <div className="rounded-[4px] border border-dashed border-studio-border-strong p-4 text-center text-[11px] text-studio-fg-muted">
            {activePlateName} is empty. Click <strong>STL / 3MF / OBJ</strong> on the floating toolbar to load
            3D files.
          </div>
        ) : (
          plateStlFiles.map((f) => {
            const isSel = selectedSet.has(f.id);
            const ovCount = Object.keys(objectOverrides[f.id] ?? {}).length;
            const paintColCount = Object.keys(f.paintColor ?? {}).length;
            const hrCount = f.layerRanges?.length ?? 0;
            const extId = Math.max(1, Math.min(projectFilaments.length, f.extruder ?? 1));
            const role = f.role ?? 'normal';
            return (
              <div
                key={f.id}
                onClick={(e) =>
                  onSelectStl(f.id, {
                    additive: e.ctrlKey || e.metaKey,
                    range: e.shiftKey,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onSelectStl(f.id, {
                      additive: e.ctrlKey || e.metaKey,
                      range: e.shiftKey,
                    });
                  }
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-1.5 rounded-[4px] border px-2 py-1.5 text-[11px]',
                  isSel
                    ? 'border-primary bg-primary/15'
                    : 'border-studio-border bg-studio-panel hover:bg-studio-elevated',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-studio-border-strong"
                      style={{ backgroundColor: f.color }}
                    />
                    <span className="truncate font-medium text-studio-fg">{f.filename}</span>
                    {role !== 'normal' && (
                      <span
                        className={cn(
                          'rounded px-1 text-[9px] font-bold uppercase',
                          role === 'negative'
                            ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
                        )}
                      >
                        {role === 'negative' ? 'NEG' : 'MOD'}
                      </span>
                    )}
                    {ovCount > 0 && (
                      <span className="rounded bg-studio-orange/18 px-1 text-[9px] font-semibold text-studio-orange tabular">
                        +{ovCount}
                      </span>
                    )}
                    {paintColCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300 tabular">
                        <Palette className="h-2.5 w-2.5" />
                        {paintColCount}
                      </span>
                    )}
                    {hrCount > 0 && (
                      <span className="rounded bg-sky-500/20 px-1 text-[9px] font-semibold text-sky-700 dark:text-sky-300 tabular">
                        Z×{hrCount}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 pl-4 text-[10px] text-studio-fg-muted tabular">
                    {f.parsed.sizeMm.x}×{f.parsed.sizeMm.y}×{f.parsed.sizeMm.z}mm · ~
                    {f.parsed.estimatedPlaGrams}g
                    {f.objectGroupId && <span className="ml-1 text-sky-700 dark:text-sky-400">· Cụm</span>}
                  </div>
                </div>
                {role !== 'negative' && (
                  <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <Select
                      value={String(extId)}
                      onChange={(e) => onAssignExtruder(f.id, Number(e.target.value))}
                      aria-label={`Assign filament to ${f.filename}`}
                      className="h-6 w-24 border-studio-border-strong bg-studio-surface px-1 text-[10px] font-semibold text-studio-fg"
                    >
                      {projectFilaments.map((pf, fi) => (
                        <option key={pf.id} value={fi + 1}>
                          #{fi + 1} {pf.material}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteObject(f.id);
                  }}
                  aria-label={`Delete ${f.filename}`}
                  className="rounded p-1 text-studio-fg-muted hover:bg-rose-500/20 hover:text-rose-800 dark:hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
