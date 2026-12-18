import {
  ArrowLeft,
  Box,
  Download,
  Eye,
  FolderKanban,
  Gauge,
  History,
  Lock,
  Moon,
  Play,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Trash2,
} from 'lucide-react';
import { LanguageToggle, useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { PrinterRecord, SliceJobRecord, SlicerWorkerStatus } from '@/types';
import type { StudioPlate } from './slicer-studio.helpers';

export type StudioStageMode = 'prepare' | 'preview' | 'project' | 'calibration';

interface Props {
  stageMode: StudioStageMode;
  plates: StudioPlate[];
  activePlateId: string | undefined;
  gcodeAvailable: boolean;
  theme: 'light' | 'dark';
  workerStatus: SlicerWorkerStatus | null;
  slicingInProgress: boolean;
  sliceJob: SliceJobRecord | null;
  sliceDirty: boolean;
  canSlice: boolean;
  slicedGcodeLoaded: boolean;
  loadedStampTag: string | null;
  gcodeTargetMismatch: boolean;
  activeCapabilityTag: string;
  selectedPrinter: PrinterRecord | undefined;
  actionBusy: boolean;
  printerBusy: boolean;
  externalGcodeUnsafe: boolean;
  onBack?: () => void;
  onToggleTheme?: () => void;
  onSelectStageMode: (mode: StudioStageMode) => void;
  onSelectPlate: (plateId: string) => void;
  onAddPlate: () => void;
  onRefreshWorkerStatus: () => void;
  onClearCache: () => void;
  onSlicePlate: () => void;
  onOpenHistory: () => void;
  onDownloadGcode: () => void;
  onPrintSliced: () => void;
}

export function SlicerTopBar({
  stageMode,
  plates,
  activePlateId,
  gcodeAvailable,
  theme,
  workerStatus,
  slicingInProgress,
  sliceJob,
  sliceDirty,
  canSlice,
  slicedGcodeLoaded,
  loadedStampTag,
  gcodeTargetMismatch,
  activeCapabilityTag,
  selectedPrinter,
  actionBusy,
  printerBusy,
  externalGcodeUnsafe,
  onBack,
  onToggleTheme,
  onSelectStageMode,
  onSelectPlate,
  onAddPlate,
  onRefreshWorkerStatus,
  onClearCache,
  onSlicePlate,
  onOpenHistory,
  onDownloadGcode,
  onPrintSliced,
}: Props) {
  const { bi } = useI18n();

  return (
    <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-studio-border bg-studio-panel px-2.5 text-xs text-studio-fg">
      <div className="no-scrollbar flex h-full items-center gap-1 overflow-x-auto overflow-y-hidden">
        {onBack && (
          <>
            <button
              type="button"
              onClick={onBack}
              title="Back to Badee Dashboard"
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-studio-border bg-studio-surface px-2.5 text-[11px] font-medium text-studio-fg transition-colors hover:border-primary hover:text-studio-fg cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Badee</span>
            </button>
            <span className="mx-1 h-4 w-px bg-studio-elevated" />
          </>
        )}

        {(
          [
            { id: 'prepare', label: bi('Chuẩn bị', 'Prepare'), icon: Box, disabled: false },
            { id: 'preview', label: bi('Xem trước', 'Preview'), icon: Eye, disabled: !gcodeAvailable },
            {
              id: 'project',
              label: `${bi('Bàn in', 'Plates')} (${plates.length})`,
              icon: FolderKanban,
              disabled: false,
            },
            { id: 'calibration', label: bi('Hiệu chuẩn', 'Calibration'), icon: Gauge, disabled: false },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = stageMode === t.id;
          return (
            <button
              key={t.id}
              type="button"
              disabled={t.disabled}
              onClick={() => onSelectStageMode(t.id)}
              className={cn(
                'inline-flex h-full items-center gap-1.5 border-b-2 px-3 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-35',
                active
                  ? 'border-primary bg-studio-panel text-studio-fg'
                  : 'border-transparent text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg',
              )}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="hidden items-center gap-1 text-[11px] text-studio-fg md:flex tabular">
        {plates.map((pl) => (
          <button
            key={pl.id}
            type="button"
            onClick={() => onSelectPlate(pl.id)}
            className={cn(
              'rounded-[3px] px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
              pl.id === activePlateId
                ? 'bg-primary text-white'
                : 'bg-studio-surface text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg',
            )}
          >
            {pl.name} ({pl.stlIds.length})
          </button>
        ))}
        <button
          type="button"
          title="Add Build Plate"
          onClick={onAddPlate}
          className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] bg-studio-surface text-studio-fg-muted hover:bg-primary hover:text-white cursor-pointer"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <LanguageToggle compact className="border-studio-border-strong bg-studio-surface" />
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            title={bi('Đổi giao diện Sáng / Tối', 'Toggle Light / Dark theme')}
            aria-label={bi('Đổi giao diện Sáng / Tối', 'Toggle Light / Dark theme')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-studio-border-strong bg-studio-surface text-studio-fg transition-colors hover:border-primary hover:text-studio-fg cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        )}
        <button
          type="button"
          onClick={onRefreshWorkerStatus}
          title={
            workerStatus?.hint ??
            bi('Nhấn để làm mới trạng thái Slicer Worker', 'Click to refresh Docker Slicer Worker status')
          }
          className={cn(
            'hidden h-7 items-center gap-1 rounded-[4px] border px-2 text-[10px] tabular md:inline-flex cursor-pointer',
            workerStatus?.online
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
          )}
        >
          <Server className="h-3 w-3" />
          {workerStatus?.online ? `Cache ${workerStatus.cacheEntries}` : 'Offline'}
          <RefreshCw className="h-2.5 w-2.5 opacity-70" />
        </button>
        {workerStatus?.online && workerStatus.cacheEntries > 0 && (
          <button
            type="button"
            title={bi('Xóa sạch cache G-code cũ (RAM + ổ đĩa)', 'Clear G-code cache (RAM + disk)')}
            onClick={onClearCache}
            className="hidden h-7 items-center justify-center rounded-[4px] border border-studio-border-strong bg-studio-surface px-1.5 text-studio-fg-muted hover:border-rose-500/50 hover:text-rose-800 dark:hover:text-rose-300 md:inline-flex cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}

        <button
          type="button"
          disabled={!canSlice}
          onClick={onSlicePlate}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium text-white transition-colors disabled:opacity-40 cursor-pointer',
            sliceDirty && gcodeAvailable
              ? 'bg-studio-orange hover:brightness-110'
              : 'bg-primary hover:brightness-110',
          )}
        >
          <Sliders className={cn('h-3.5 w-3.5', slicingInProgress && 'animate-spin')} />
          {slicingInProgress
            ? sliceJob?.status === 'queued'
              ? sliceJob.queuePosition && sliceJob.queuePosition > 0
                ? `${bi('Đang chờ', 'Queued')} (#${sliceJob.queuePosition}${sliceJob.estimatedWaitSec ? ` • ~${sliceJob.estimatedWaitSec}s` : ''})`
                : bi('Đang chờ...', 'Queued...')
              : bi('Đang cắt lớp...', 'Slicing...')
            : sliceDirty && gcodeAvailable
              ? bi('Cắt lại', 'Re-slice')
              : bi('Cắt lớp (Slice)', 'Slice plate')}
        </button>

        {slicedGcodeLoaded && loadedStampTag && (
          <span
            title={
              gcodeTargetMismatch
                ? bi(
                    `File G-code này được cắt cho ${loadedStampTag}, không khớp với máy đang chọn (${activeCapabilityTag}) — đã khóa nút In để bảo vệ máy!`,
                    `This G-code was sliced for ${loadedStampTag}, mismatching selected printer (${activeCapabilityTag}) — Print locked for hardware safety!`,
                  )
                : bi(
                    `File G-code khớp chuẩn máy đích ${activeCapabilityTag}`,
                    `G-code target stamp verified for ${activeCapabilityTag}`,
                  )
            }
            className={cn(
              'hidden h-7 items-center gap-1 rounded-[4px] border px-2 text-[10px] font-semibold tabular lg:inline-flex',
              gcodeTargetMismatch
                ? 'border-rose-500/60 bg-rose-500/20 text-rose-700 dark:text-rose-200 animate-pulse'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
            )}
          >
            {gcodeTargetMismatch ? (
              <>
                <ShieldAlert className="h-3.5 w-3.5" />
                {bi(
                  `Sai máy: ${loadedStampTag} ≠ ${activeCapabilityTag}`,
                  `Mismatch: ${loadedStampTag} ≠ ${activeCapabilityTag}`,
                )}
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                {activeCapabilityTag}
              </>
            )}
          </span>
        )}

        <button
          type="button"
          onClick={onOpenHistory}
          title={bi('Xem lịch sử các lần cắt G-code đã lưu', 'View saved G-code slice history')}
          className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-studio-border-strong bg-studio-surface px-2.5 text-xs font-medium text-studio-fg transition-colors hover:bg-studio-elevated cursor-pointer"
        >
          <History className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{bi('Lịch sử cắt', 'History')}</span>
        </button>

        <button
          type="button"
          disabled={!slicedGcodeLoaded}
          onClick={onDownloadGcode}
          title={bi('Xuất file .GCODE đã cắt lớp', 'Export sliced .GCODE file')}
          className="hidden h-7 items-center gap-1 rounded-[4px] border border-studio-border-strong bg-studio-surface px-2.5 text-xs font-medium text-studio-fg transition-colors hover:bg-studio-elevated disabled:opacity-35 sm:inline-flex cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          {bi('Xuất', 'Export')}
        </button>

        <button
          type="button"
          disabled={
            (!slicedGcodeLoaded && sliceJob?.status !== 'completed') ||
            actionBusy ||
            printerBusy ||
            externalGcodeUnsafe ||
            gcodeTargetMismatch ||
            (sliceJob?.status === 'completed' && !sliceJob.result?.validation.safe) ||
            selectedPrinter?.bedStatus !== 'clean'
          }
          onClick={onPrintSliced}
          className="inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-emerald-600 px-3 text-xs font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-35 cursor-pointer"
        >
          {printerBusy ? <Lock className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {bi('In ngay', 'Print')}
        </button>
      </div>
    </div>
  );
}
