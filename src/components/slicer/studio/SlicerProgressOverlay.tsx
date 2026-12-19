import { Check, Layers, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type SliceStage = 'uploading' | 'queued' | 'slicing' | 'loading_gcode';

interface SlicerProgressOverlayProps {
  active: boolean;
  stage: SliceStage;
  printerName: string;
  plateName: string;
  layerHeightMm: number;
  objectCount: number;
  onCancel?: () => void;
}

const STAGE_ORDER: SliceStage[] = ['uploading', 'queued', 'slicing', 'loading_gcode'];

export function SlicerProgressOverlay({
  active,
  stage,
  printerName,
  plateName,
  layerHeightMm,
  objectCount,
  onCancel,
}: SlicerProgressOverlayProps) {
  const { bi } = useI18n();
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!active) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const t = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 250);
    return () => clearInterval(t);
  }, [active]);

  if (!active) return null;

  const curIdx = STAGE_ORDER.indexOf(stage);
  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  // Smooth asymptotic visual progress bar that advances cleanly across stages
  const stageBasePct =
    stage === 'uploading' ? 14 : stage === 'queued' ? 28 : stage === 'slicing' ? 42 : 88;
  const stageSpanPct =
    stage === 'uploading' ? 14 : stage === 'queued' ? 12 : stage === 'slicing' ? 44 : 10;
  const smoothPct = Math.min(
    98,
    Math.round(stageBasePct + stageSpanPct * (1 - Math.exp(-elapsedSec / 18))),
  );

  const stageTitle =
    stage === 'uploading'
      ? bi('Đang gửi mô hình 3D lên máy chủ...', 'Uploading 3D model to slicer...')
      : stage === 'queued'
        ? bi('Đang chờ hàng đợi Worker...', 'Waiting in slicer worker queue...')
        : stage === 'slicing'
          ? bi('Đang cắt lớp G-code (OrcaSlicer)...', 'Slicing toolpaths (OrcaSlicer)...')
          : bi('Đang dựng đường in 3D Preview...', 'Building 3D toolpath preview...');

  const steps: Array<{ key: SliceStage; label: string }> = [
    { key: 'uploading', label: bi('Tải lên', 'Upload') },
    { key: 'queued', label: bi('Hàng đợi', 'Queue') },
    { key: 'slicing', label: bi('Cắt lớp', 'Slice') },
    { key: 'loading_gcode', label: bi('Dựng 3D', 'Preview') },
  ];

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-14 z-30 flex justify-center px-4">
      <div className="pointer-events-auto w-full max-w-[430px] overflow-hidden rounded-xl border border-primary/40 bg-studio-surface/96 p-3.5 text-studio-fg shadow-2xl backdrop-blur-md">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/14 text-primary">
              <Layers className="h-4.5 w-4.5 animate-pulse" />
              <span className="absolute inset-0 rounded-lg border border-primary/40 animate-ping opacity-25" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[12px] font-semibold text-studio-fg">{stageTitle}</div>
              <div className="truncate text-[10.5px] text-studio-fg-muted">
                {printerName} · {plateName} · {objectCount} {bi('mẫu', 'obj')} · {layerHeightMm}mm
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded bg-studio-panel px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-primary tabular-nums">
              {mins}:{secs}
            </span>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                title={bi('Hủy chờ cắt lớp', 'Cancel slicing')}
                className="rounded p-1 text-studio-fg-muted hover:bg-rose-500/15 hover:text-rose-500 transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Sleek animated progress track */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-studio-elevated">
          <div
            className="relative h-full rounded-full bg-gradient-to-r from-primary via-sky-400 to-emerald-400 transition-[width] duration-500 ease-out"
            style={{ width: `${smoothPct}%` }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-pulse" />
          </div>
        </div>

        {/* 4-step pipeline indicator */}
        <div className="mt-2.5 grid grid-cols-4 gap-1.5">
          {steps.map((s, idx) => {
            const done = idx < curIdx;
            const activeStep = idx === curIdx;
            return (
              <div
                key={s.key}
                className={cn(
                  'flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-medium transition-colors',
                  done
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : activeStep
                      ? 'bg-primary/15 text-primary font-semibold'
                      : 'bg-studio-panel/60 text-studio-fg-muted',
                )}
              >
                {done ? (
                  <Check className="h-3 w-3 shrink-0" />
                ) : (
                  <span
                    className={cn(
                      'h-1.5 w-1.5 shrink-0 rounded-full',
                      activeStep ? 'bg-primary animate-pulse' : 'bg-studio-fg-muted/40',
                    )}
                  />
                )}
                <span className="truncate">{s.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
