import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { formatSec, type LoadedStl, type StudioPlate } from './slicer-studio.helpers';

interface SliceAllSummaryItem {
  plateName: string;
  grams: number;
  estimatedSec: number | null;
  layers: number;
  status: string;
}

interface Props {
  plates: StudioPlate[];
  activePlateId: string | undefined;
  stlFiles: LoadedStl[];
  buildVolume: { x: number; y: number; z: number };
  sliceAllBusy: boolean;
  canSliceAll: boolean;
  sliceAllSummary: SliceAllSummaryItem[];
  onSliceAllPlates: () => void;
  onAddPlate: () => void;
  onRemovePlate: (plateId: string) => void;
  onOpenPlateInPrepare: (plateId: string) => void;
}

export function SlicerPlatesView({
  plates,
  activePlateId,
  stlFiles,
  buildVolume,
  sliceAllBusy,
  canSliceAll,
  sliceAllSummary,
  onSliceAllPlates,
  onAddPlate,
  onRemovePlate,
  onOpenPlateInPrepare,
}: Props) {
  const { bi } = useI18n();

  return (
    <div className="flex min-h-0 flex-1 overflow-y-auto bg-studio-bg p-5 text-studio-fg">
      <div className="w-full space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-studio-fg">
              {bi('Bàn in dự án', 'Project Plates')} ({plates.length})
            </h2>
            <p className="text-xs text-studio-fg-muted">
              {bi(
                'Quản lý nhiều bàn in trong một dự án Badee Slicer. Chọn bàn in để chuẩn bị hoặc cắt lớp.',
                'Organize multiple build plates in one Badee Slicer project. Select a plate to prepare or slice.',
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={sliceAllBusy || !canSliceAll}
              onClick={onSliceAllPlates}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {sliceAllBusy
                ? bi('Đang cắt tất cả bàn…', 'Slicing All…')
                : bi('Cắt tất cả bàn (Slice All)', 'Slice All Plates')}
            </button>
            <button
              type="button"
              onClick={onAddPlate}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:brightness-110 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Thêm bàn in', 'Add Build Plate')}
            </button>
          </div>
        </div>

        {sliceAllSummary.length > 0 && (
          <div className="rounded-md border border-emerald-500/35 bg-emerald-500/12 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            <div className="mb-1.5 font-semibold">
              {bi('Kết quả cắt hàng loạt (Slice All Plates):', 'Batch Slice All Plates Summary:')}
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {sliceAllSummary.map((r) => (
                <div
                  key={`${r.plateName}-${r.layers}-${r.grams}`}
                  className="rounded border border-emerald-500/25 bg-studio-panel px-2.5 py-1.5 font-mono text-[11px] text-studio-fg tabular"
                >
                  <strong>{r.plateName}</strong>: {r.grams.toFixed(1)}g · ~{formatSec(r.estimatedSec)} ·{' '}
                  {r.layers}L ({r.status})
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {plates.map((pl) => {
            const pFiles = stlFiles.filter((f) => pl.stlIds.includes(f.id));
            const grams = Math.round(pFiles.reduce((s, f) => s + f.parsed.estimatedPlaGrams, 0) * 10) / 10;
            const isAct = pl.id === activePlateId;
            return (
              <div
                key={pl.id}
                className={cn(
                  'flex flex-col rounded-lg border bg-studio-panel p-4 transition-colors',
                  isAct ? 'border-primary ring-1 ring-primary/25' : 'border-studio-border',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-studio-fg">{pl.name}</span>
                  {plates.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemovePlate(pl.id)}
                      aria-label={`Remove ${pl.name}`}
                      className="rounded p-1 text-studio-fg-muted hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="mt-2.5 space-y-1 text-xs text-studio-fg-muted tabular">
                  <div>
                    {bi('Số vật thể:', 'Objects:')}{' '}
                    <strong className="font-semibold text-studio-fg">{pFiles.length}</strong>
                  </div>
                  <div>
                    {bi('Nhựa ước tính:', 'Est. filament:')}{' '}
                    <strong className="font-semibold text-studio-fg">~{grams}g</strong>
                  </div>
                  <div>
                    {bi('Kích thước bàn:', 'Bed:')} {buildVolume.x}×{buildVolume.y}mm
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPlateInPrepare(pl.id)}
                  className="mt-3.5 w-full rounded-md border border-studio-border bg-studio-surface py-1.5 text-xs font-medium text-studio-fg hover:border-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                >
                  {bi('Mở trong Chuẩn bị', 'Open in Prepare')}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
