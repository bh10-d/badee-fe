import { Eraser, PaintBucket, Paintbrush, Ruler, ShieldAlert, Sparkles, X } from 'lucide-react';
import type { GizmoTool, PaintToolConfig } from '@/components/slicer/viewport/SlicerViewport3D';
import { cn } from '@/lib/utils';
import type { ProjectFilament } from '@/types';

export function PaintToolHud({
  gizmoTool,
  paintConfig,
  projectFilaments,
  paintedCount,
  onChangeConfig,
  onClearPaint,
  onClose,
}: {
  gizmoTool: GizmoTool;
  paintConfig: PaintToolConfig;
  projectFilaments: ProjectFilament[];
  paintedCount: number;
  onChangeConfig: (patch: Partial<PaintToolConfig>) => void;
  onClearPaint: () => void;
  onClose: () => void;
}) {
  if (
    gizmoTool !== 'paint_color' &&
    gizmoTool !== 'paint_support' &&
    gizmoTool !== 'paint_seam' &&
    gizmoTool !== 'lay_face'
  ) {
    return null;
  }

  if (gizmoTool === 'lay_face') {
    return (
      <div className="pointer-events-auto absolute top-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-primary/40 bg-studio-panel/95 px-3.5 py-2 text-xs text-studio-fg shadow-lg backdrop-blur-md">
        <span className="font-semibold text-primary">Đặt phẳng lên mặt bất kỳ (Lay on Face)</span>
        <span className="text-[11px] text-studio-fg-secondary">
          Click trực tiếp vào bề mặt phẳng của mẫu 3D để xoay mặt đó úp xuống bàn in.
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng công cụ đặt mặt phẳng"
          className="rounded p-1 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const title =
    gizmoTool === 'paint_color'
      ? 'Tô Màu 3D (Color Painting)'
      : gizmoTool === 'paint_support'
        ? 'Tô Support 3D (Enforcer / Blocker)'
        : 'Tô Đường Seam 3D (Enforcer / Blocker)';

  return (
    <div className="pointer-events-auto absolute top-14 left-1/2 z-20 w-[440px] max-w-[92vw] -translate-x-1/2 rounded-lg border border-studio-border-strong bg-studio-panel/95 p-3 text-xs text-studio-fg shadow-xl backdrop-blur-md">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold">
          <Paintbrush className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>{title}</span>
          {paintedCount > 0 && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {paintedCount} mặt
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {paintedCount > 0 && (
            <button
              type="button"
              onClick={onClearPaint}
              className="rounded border border-rose-500/40 bg-rose-500/12 px-2 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300 cursor-pointer"
            >
              Xóa toàn bộ nét tô
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng công cụ tô 3D"
            className="rounded p-1 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Filament swatch selector OR Enforcer/Blocker selector */}
      {gizmoTool === 'paint_color' ? (
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold text-studio-fg-muted">Chọn màu tô:</span>
          {projectFilaments.map((f, idx) => {
            const active = paintConfig.activeFilamentId === idx + 1;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onChangeConfig({ activeFilamentId: idx + 1 })}
                className={cn(
                  'flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  active
                    ? 'border-primary bg-primary/15 text-studio-fg'
                    : 'border-studio-border bg-studio-surface text-studio-fg-secondary hover:border-studio-border-strong',
                )}
              >
                <span
                  className="h-3 w-3 rounded-full border border-studio-border-strong"
                  style={{ backgroundColor: f.colorHex }}
                  aria-hidden="true"
                />
                #{idx + 1} {f.material}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mb-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChangeConfig(gizmoTool === 'paint_support' ? { supportState: 1 } : { seamState: 1 })
            }
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-md border py-1.5 text-[11px] font-semibold transition-colors cursor-pointer',
              (gizmoTool === 'paint_support' ? paintConfig.supportState : paintConfig.seamState) === 1
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-studio-border bg-studio-surface text-studio-fg-secondary hover:border-studio-border-strong',
            )}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {gizmoTool === 'paint_support' ? 'Bắt buộc Support (Enforcer)' : 'Ép đường Seam (Enforcer)'}
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeConfig(gizmoTool === 'paint_support' ? { supportState: 2 } : { seamState: 2 })
            }
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-md border py-1.5 text-[11px] font-semibold transition-colors cursor-pointer',
              (gizmoTool === 'paint_support' ? paintConfig.supportState : paintConfig.seamState) === 2
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : 'border-studio-border bg-studio-surface text-studio-fg-secondary hover:border-studio-border-strong',
            )}
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            {gizmoTool === 'paint_support' ? 'Cấm Support (Blocker)' : 'Tránh Seam (Blocker)'}
          </button>
        </div>
      )}

      {/* Painting Tool Modes */}
      <div className="mb-2.5 grid grid-cols-5 gap-1">
        {(
          [
            ['brush', 'Cọ vẽ', Paintbrush],
            ['smart_fill', 'Smart Fill', Sparkles],
            ['bucket', 'Đổ vùng', PaintBucket],
            ['height_range', 'Theo Z', Ruler],
            ['erase', 'Tẩy', Eraser],
          ] as const
        ).map(([m, lbl, Icon]) => (
          <button
            key={m}
            type="button"
            onClick={() => onChangeConfig({ mode: m })}
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 rounded-md border py-1.5 text-[10px] font-semibold transition-colors cursor-pointer',
              paintConfig.mode === m
                ? 'border-primary bg-primary/15 text-primary'
                : 'border-studio-border bg-studio-surface text-studio-fg-secondary hover:border-studio-border-strong',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {lbl}
          </button>
        ))}
      </div>

      {/* Mode-specific slider */}
      {(paintConfig.mode === 'brush' || paintConfig.mode === 'erase') && (
        <div className="flex items-center gap-2 text-[11px]">
          <span className="w-24 text-studio-fg-muted">Bán kính cọ:</span>
          <input
            type="range"
            min={1}
            max={25}
            step={0.5}
            aria-label="Bán kính cọ"
            value={paintConfig.brushRadiusMm}
            onChange={(e) => onChangeConfig({ brushRadiusMm: Number(e.target.value) })}
            className="flex-1 accent-primary"
          />
          <span className="w-12 text-right font-mono tabular-nums">{paintConfig.brushRadiusMm}mm</span>
        </div>
      )}
      {paintConfig.mode === 'smart_fill' && (
        <div className="flex items-center gap-2 text-[11px]">
          <span className="w-24 text-studio-fg-muted">Góc gấp khúc:</span>
          <input
            type="range"
            min={5}
            max={75}
            step={1}
            aria-label="Góc gấp khúc"
            value={paintConfig.smartAngleDeg}
            onChange={(e) => onChangeConfig({ smartAngleDeg: Number(e.target.value) })}
            className="flex-1 accent-primary"
          />
          <span className="w-12 text-right font-mono tabular-nums">{paintConfig.smartAngleDeg}°</span>
        </div>
      )}
      {paintConfig.mode === 'height_range' && (
        <div className="flex items-center gap-2 text-[11px]">
          <span className="w-24 text-studio-fg-muted">Bề dày dải Z:</span>
          <input
            type="range"
            min={0.6}
            max={30}
            step={0.2}
            aria-label="Bề dày dải Z"
            value={paintConfig.heightRangeMm}
            onChange={(e) => onChangeConfig({ heightRangeMm: Number(e.target.value) })}
            className="flex-1 accent-primary"
          />
          <span className="w-12 text-right font-mono tabular-nums">{paintConfig.heightRangeMm}mm</span>
        </div>
      )}
      <p className="mt-1.5 text-[10px] text-studio-fg-muted">
        Mẹo: Giữ{' '}
        <kbd className="rounded border border-studio-border bg-studio-surface px-1 font-mono text-studio-fg">
          Shift + Click
        </kbd>{' '}
        để tẩy nhanh; kéo chuột phải để xoay camera.
      </p>
    </div>
  );
}
