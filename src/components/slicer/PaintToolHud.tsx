import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useState } from 'react';
import type { GizmoTool, PaintToolConfig } from '@/components/slicer/viewport/SlicerViewport3D';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { ProjectFilament } from '@/types';

export function PaintToolHud({
  gizmoTool,
  paintConfig,
  projectFilaments,
  paintedCount,
  flattenMode = 'convex_hull',
  onChangeFlattenMode,
  onChangeConfig,
  onClearPaint,
  onClose,
}: {
  gizmoTool: GizmoTool;
  paintConfig: PaintToolConfig;
  projectFilaments: ProjectFilament[];
  paintedCount: number;
  flattenMode?: 'convex_hull' | 'triangle';
  onChangeFlattenMode?: (mode: 'convex_hull' | 'triangle') => void;
  onChangeConfig: (patch: Partial<PaintToolConfig>) => void;
  onClearPaint: () => void;
  onClose: () => void;
}) {
  const { bi } = useI18n();
  const [collapsed, setCollapsed] = useState(false);

  if (
    gizmoTool !== 'paint_color' &&
    gizmoTool !== 'paint_support' &&
    gizmoTool !== 'paint_seam' &&
    gizmoTool !== 'paint_fuzzy' &&
    gizmoTool !== 'lay_face'
  ) {
    return null;
  }

  if (gizmoTool === 'lay_face') {
    return (
      <div className="pointer-events-auto absolute top-12 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 rounded-md border border-primary/45 bg-studio-panel/96 px-3 py-2 text-[11px] text-studio-fg shadow-xl backdrop-blur-md">
        <span className="font-semibold text-primary">Mode:</span>
        <label className="flex items-center gap-1 cursor-pointer select-none">
          <input
            type="radio"
            name="flatten-mode"
            checked={flattenMode === 'convex_hull'}
            onChange={() => onChangeFlattenMode?.('convex_hull')}
            className="accent-primary cursor-pointer"
          />
          <span>Convex hull</span>
        </label>
        <label className="flex items-center gap-1 cursor-pointer select-none">
          <input
            type="radio"
            name="flatten-mode"
            checked={flattenMode === 'triangle'}
            onChange={() => onChangeFlattenMode?.('triangle')}
            className="accent-primary cursor-pointer"
          />
          <span>{bi('Tam giác (Triangle)', 'Triangular facet')}</span>
        </label>
        <span className="text-[10px] text-studio-fg-muted hidden sm:inline">
          · {bi('Click mảng trắng để úp mặt xuống bàn', 'Click any white patch to lay flat')}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const title =
    gizmoTool === 'paint_color'
      ? bi('Tô Màu 3D', 'Color Painting')
      : gizmoTool === 'paint_support'
        ? bi('Tô Support 3D', 'Support Painting')
        : gizmoTool === 'paint_fuzzy'
          ? bi('Tô Nhám Bề Mặt (Fuzzy Skin)', 'Fuzzy Skin Painting')
          : bi('Tô Đường Seam 3D', 'Seam Painting');

  return (
    <div className="pointer-events-auto absolute top-12 right-3 z-20 w-[288px] max-w-[calc(100%-24px)] rounded-md border border-studio-border-strong bg-studio-panel/95 p-2.5 text-xs text-studio-fg shadow-xl backdrop-blur-md">
      <div className={cn('flex items-center justify-between gap-1', !collapsed && 'mb-2')}>
        <div className="flex min-w-0 items-center gap-1.5 font-semibold">
          <span className="truncate">{title}</span>
          {paintedCount > 0 && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {paintedCount}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {paintedCount > 0 && !collapsed && (
            <button
              type="button"
              onClick={onClearPaint}
              className="rounded border border-rose-500/40 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300 cursor-pointer"
            >
              {bi('Xóa nét', 'Clear')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand' : 'Collapse'}
            className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
          >
            {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="space-y-2">
          {/* Filament swatch selector OR Clean Enforcer/Blocker 2-segment toggle */}
          {gizmoTool === 'paint_color' ? (
            <div className="flex flex-wrap items-center gap-1">
              {projectFilaments.map((f, idx) => {
                const active = paintConfig.activeFilamentId === idx + 1;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeConfig({ activeFilamentId: idx + 1 })}
                    className={cn(
                      'flex items-center gap-1 rounded border px-1.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer',
                      active
                        ? 'border-primary bg-primary/15 text-studio-fg'
                        : 'border-studio-border bg-studio-surface text-studio-fg-secondary hover:border-studio-border-strong',
                    )}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-studio-border-strong"
                      style={{ backgroundColor: f.colorHex }}
                      aria-hidden="true"
                    />
                    #{idx + 1} {f.material}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() =>
                  onChangeConfig(
                    gizmoTool === 'paint_support'
                      ? { supportState: 1 }
                      : gizmoTool === 'paint_fuzzy'
                        ? { fuzzyState: 1 }
                        : { seamState: 1 },
                  )
                }
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded border py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  (gizmoTool === 'paint_support'
                    ? paintConfig.supportState
                    : gizmoTool === 'paint_fuzzy'
                      ? (paintConfig.fuzzyState ?? 1)
                      : paintConfig.seamState) === 1
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-studio-border bg-studio-surface text-studio-fg-secondary hover:border-studio-border-strong',
                )}
              >
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    gizmoTool === 'paint_fuzzy' ? 'bg-purple-500' : 'bg-emerald-500',
                  )}
                />
                Enforcer
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeConfig(
                    gizmoTool === 'paint_support'
                      ? { supportState: 2 }
                      : gizmoTool === 'paint_fuzzy'
                        ? { fuzzyState: 2 }
                        : { seamState: 2 },
                  )
                }
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded border py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  (gizmoTool === 'paint_support'
                    ? paintConfig.supportState
                    : gizmoTool === 'paint_fuzzy'
                      ? (paintConfig.fuzzyState ?? 1)
                      : paintConfig.seamState) === 2
                    ? 'border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : 'border-studio-border bg-studio-surface text-studio-fg-secondary hover:border-studio-border-strong',
                )}
              >
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Blocker
              </button>
            </div>
          )}

          {/* Clean text-only segmented mode strip (zero noisy icons) */}
          <div className="grid grid-cols-5 gap-0.5 rounded bg-studio-input p-0.5">
            {(
              [
                ['brush', bi('Cọ vẽ', 'Brush')],
                ['smart_fill', 'Smart'],
                ['bucket', bi('Đổ vùng', 'Fill')],
                ['height_range', bi('Theo Z', 'Z-Band')],
                ['erase', bi('Tẩy', 'Erase')],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeConfig({ mode: m })}
                className={cn(
                  'rounded py-1 text-[10px] font-semibold transition-colors cursor-pointer',
                  paintConfig.mode === m
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-studio-fg-secondary hover:text-studio-fg',
                )}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Mode-specific compact slider */}
          {(paintConfig.mode === 'brush' || paintConfig.mode === 'erase') && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-studio-fg-muted">{bi('Cỡ cọ', 'Size')}</span>
              <input
                type="range"
                min={1}
                max={25}
                step={0.5}
                aria-label="Brush radius"
                value={paintConfig.brushRadiusMm}
                onChange={(e) => onChangeConfig({ brushRadiusMm: Number(e.target.value) })}
                className="flex-1 accent-primary"
              />
              <span className="w-10 text-right font-mono text-[10.5px] tabular-nums">
                {paintConfig.brushRadiusMm}mm
              </span>
            </div>
          )}
          {paintConfig.mode === 'smart_fill' && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-studio-fg-muted">{bi('Góc cạnh', 'Angle')}</span>
              <input
                type="range"
                min={5}
                max={75}
                step={1}
                aria-label="Smart fill angle"
                value={paintConfig.smartAngleDeg}
                onChange={(e) => onChangeConfig({ smartAngleDeg: Number(e.target.value) })}
                className="flex-1 accent-primary"
              />
              <span className="w-10 text-right font-mono text-[10.5px] tabular-nums">
                {paintConfig.smartAngleDeg}°
              </span>
            </div>
          )}
          {paintConfig.mode === 'height_range' && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-studio-fg-muted">{bi('Dải Z', 'Z-Band')}</span>
              <input
                type="range"
                min={0.6}
                max={30}
                step={0.2}
                aria-label="Height range"
                value={paintConfig.heightRangeMm}
                onChange={(e) => onChangeConfig({ heightRangeMm: Number(e.target.value) })}
                className="flex-1 accent-primary"
              />
              <span className="w-10 text-right font-mono text-[10.5px] tabular-nums">
                {paintConfig.heightRangeMm}mm
              </span>
            </div>
          )}

          <p className="text-[10px] text-studio-fg-muted">
            {bi('Giữ Shift + kéo để tẩy · Chuột phải xoay camera', 'Hold Shift to erase · Right-drag to orbit')}
          </p>
        </div>
      )}
    </div>
  );
}
