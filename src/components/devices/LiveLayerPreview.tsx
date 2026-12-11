import { Box } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface Props {
  workState: string;
  filename: string | null;
  progress: number;
  currentLayer: number | null;
  totalLayers: number | null;
  thumbnailDataUrl?: string | null;
  has3dGcode: boolean;
  onOpen3dPlate: () => void;
}

/**
 * Clean Print Progress Card:
 * - Displays the printer's sliced model thumbnail cleanly on a neutral studio plate
 * - Pairs it with a crisp vertical Z-height Layer Gauge (`0 → currentLayer → totalLayers`)
 * - Links directly to the full 3D G-code Live Simulation (`BuildPlate3D`) for real layer-by-layer 3D view.
 */
export function LiveLayerPreview({
  workState,
  filename,
  progress,
  currentLayer,
  totalLayers,
  thumbnailDataUrl,
  has3dGcode,
  onOpen3dPlate,
}: Props) {
  const { bi } = useI18n();
  const isActive = workState === 'printing' || workState === 'paused' || workState === 'busy';
  const ratio =
    totalLayers && totalLayers > 0 && currentLayer != null
      ? Math.max(0, Math.min(1, currentLayer / totalLayers))
      : Math.max(0, Math.min(1, progress / 100));

  const pct = Math.round(ratio * 100);

  return (
    <div className="flex flex-col gap-3 border-y border-border/55 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3.5">
        {/* Crisp Model Thumbnail */}
        <div className="relative flex h-18 w-18 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
          {thumbnailDataUrl ? (
            <img
              src={thumbnailDataUrl}
              alt={filename ?? 'Active print model'}
              className="h-full w-full scale-110 object-contain"
            />
          ) : (
            <Box className="h-7 w-7 text-muted-foreground/50" aria-hidden="true" />
          )}
        </div>

        {/* Vertical Z-Height Layer Gauge */}
        <div
          className="flex h-20 flex-col items-center justify-between py-0.5"
          title={`Z-axis build height ${pct}%`}
        >
          <span className="sr-only">{`Z-axis build height ${pct}%`}</span>
          <span className="text-[9px] font-medium text-muted-foreground tabular">
            {totalLayers ?? '100%'}
          </span>
          <div className="relative my-1 w-2.5 flex-1 overflow-hidden rounded-full bg-secondary">
            <div
              className="absolute inset-x-0 bottom-0 rounded-full bg-primary transition-[height] duration-300"
              style={{ height: `${Math.max(isActive ? 4 : 0, pct)}%` }}
            />
            {isActive && (
              <div
                className="absolute inset-x-0 h-[2px] bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]"
                style={{ bottom: `${Math.max(4, pct)}%` }}
              />
            )}
          </div>
          <span className="text-[9px] font-medium text-muted-foreground tabular">Z0</span>
        </div>

        {/* Print & Layer Summary */}
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold tracking-tight">
              {bi('Tiến độ bản in', 'Build Progress')}
            </span>
            <span
              className={cn(
                'inline-block h-2 w-2 rounded-full',
                workState === 'printing'
                  ? 'bg-success animate-pulse'
                  : workState === 'paused'
                    ? 'bg-warning'
                    : 'bg-muted-foreground/40',
              )}
            />
          </div>
          <div className="text-xs text-muted-foreground tabular">
            {currentLayer != null && totalLayers != null ? (
              <>
                {bi('Lớp', 'Layer')} <strong className="text-foreground">{currentLayer}</strong> /{' '}
                {totalLayers} <span className="opacity-70">({pct}%)</span>
              </>
            ) : (
              <>
                {bi('Tiến độ:', 'Progress:')} <strong className="text-foreground">{pct}%</strong>
              </>
            )}
          </div>
          <div className="max-w-[220px] truncate text-[11px] text-muted-foreground">
            {filename || bi('Đang chờ lệnh in', 'Waiting for print job')}
          </div>
        </div>
      </div>

      <Button type="button" variant="outline" size="sm" onClick={onOpen3dPlate}>
        <Box className="h-3.5 w-3.5" />
        {has3dGcode ? bi('Đường chạy 3D', '3D Live Path') : bi('Bàn in 3D', '3D Plate')}
      </Button>
    </div>
  );
}
