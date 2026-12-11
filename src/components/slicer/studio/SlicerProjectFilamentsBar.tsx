import { Droplets, Plus, RefreshCw, X } from 'lucide-react';
import { Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import type { ProjectFilament } from '@/types';

interface Props {
  projectFilaments: ProjectFilament[];
  defaultNozzleTemp: number;
  onSyncFromPrinter: () => void;
  onOpenFlushModal: () => void;
  onAddFilament: () => void;
  onUpdateFilament: (idx: number, patch: Partial<ProjectFilament>) => void;
  onRemoveFilament: (idx: number) => void;
}

export function SlicerProjectFilamentsBar({
  projectFilaments,
  defaultNozzleTemp,
  onSyncFromPrinter,
  onOpenFlushModal,
  onAddFilament,
  onUpdateFilament,
  onRemoveFilament,
}: Props) {
  const { bi } = useI18n();

  return (
    <div className="space-y-1.5 border-t border-studio-border/80 pt-2">
      <div className="flex items-center justify-between gap-1 text-[10px]">
        <span className="font-semibold text-studio-fg">
          {bi('Màu Dự Án (Multi-Color)', 'Project Filaments')} ({projectFilaments.length})
        </span>
        <div className="flex items-center gap-1">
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
            title={bi('Thêm màu nhựa vào dự án (tối đa 16)', 'Add project filament (up to 16)')}
            className="inline-flex h-5 w-5 items-center justify-center rounded bg-studio-surface text-studio-fg hover:bg-studio-elevated disabled:opacity-35 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="space-y-1">
        {projectFilaments.map((pf, idx) => (
          <div
            key={pf.id}
            className="flex items-center gap-1.5 rounded-[3px] bg-studio-surface/75 px-1.5 py-1 text-[10px]"
          >
            <span className="w-4 shrink-0 font-mono font-bold text-studio-fg-muted tabular">#{idx + 1}</span>
            <input
              type="color"
              value={pf.colorHex}
              onChange={(e) => onUpdateFilament(idx, { colorHex: e.target.value })}
              title={bi('Đổi màu hiển thị', 'Pick filament color')}
              className="h-4 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            <Select
              value={pf.material}
              onChange={(e) => {
                const mat = e.target.value;
                onUpdateFilament(idx, {
                  material: mat,
                  nozzleTemp: mat === 'ABS' ? 260 : mat === 'PETG' ? 245 : mat === 'TPU' ? 225 : 220,
                  bedTemp: mat === 'ABS' ? 100 : mat === 'PETG' ? 75 : mat === 'TPU' ? 45 : 60,
                });
              }}
              aria-label={`Filament ${idx + 1} material`}
              className="h-6 min-w-0 flex-1 border-studio-border-strong bg-studio-panel px-1.5 text-[10px] text-studio-fg"
            >
              <option value="PLA">PLA</option>
              <option value="PETG">PETG</option>
              <option value="ABS">ABS</option>
              <option value="TPU">TPU</option>
            </Select>
            <span className="font-mono text-[9.5px] text-studio-fg-muted tabular">
              {pf.nozzleTemp ?? defaultNozzleTemp}°
            </span>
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
        ))}
      </div>
    </div>
  );
}
