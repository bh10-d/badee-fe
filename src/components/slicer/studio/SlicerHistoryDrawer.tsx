import { Box, Clock, Eye, History, RefreshCw, Trash2, X } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { SliceHistoryRecord } from '@/types';
import { formatSec } from './slicer-studio.helpers';

interface Props {
  open: boolean;
  loading: boolean;
  busyId: string | null;
  records: SliceHistoryRecord[];
  onClose: () => void;
  onRefresh: () => void;
  onLoadRecord: (rec: SliceHistoryRecord) => void;
  onDeleteRecord: (id: string) => void;
}

export function SlicerHistoryDrawer({
  open,
  loading,
  busyId,
  records,
  onClose,
  onRefresh,
  onLoadRecord,
  onDeleteRecord,
}: Props) {
  const { bi } = useI18n();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-border bg-card text-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">
              {bi('Lịch sử cắt lớp (Đã lưu vĩnh viễn)', 'Slice History (Saved)')}
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-border text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              title={bi('Làm mới', 'Refresh')}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-border text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
          {loading && records.length === 0 ? (
            <div
              role="status"
              aria-busy="true"
              aria-label={bi('Đang tải lịch sử cắt', 'Loading slice history')}
              className="space-y-2.5"
            >
              {['sh1', 'sh2', 'sh3', 'sh4'].map((k) => (
                <div key={k} className="flex gap-3 rounded-md border border-border/80 bg-muted/25 p-2.5">
                  <Skeleton className="h-16 w-16 shrink-0 rounded" />
                  <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-3/4" />
                      <Skeleton className="h-2.5 w-1/2" />
                    </div>
                    <div className="flex items-center justify-between pt-2">
                      <Skeleton className="h-3 w-24" />
                      <div className="flex gap-1.5">
                        <Skeleton className="h-6 w-14 rounded" />
                        <Skeleton className="h-6 w-6 rounded" />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : records.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              {bi('Chưa có bản cắt lớp nào được lưu.', 'No saved slice records yet.')}
            </div>
          ) : (
            records.map((rec) => {
              const busy = busyId === rec.id;
              return (
                <div
                  key={rec.id}
                  className="flex gap-3 rounded-md border border-border bg-muted/40 p-2.5 transition-colors hover:border-primary/40"
                >
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted">
                    {rec.thumbnailBase64 ? (
                      <img
                        src={rec.thumbnailBase64}
                        alt={rec.filename}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Box className="h-6 w-6 text-muted-foreground/60" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="truncate text-xs font-semibold" title={rec.filename}>
                      {rec.filename}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular">
                      <span>{rec.printerName}</span>
                      <span>·</span>
                      <span>{rec.layerCount}L</span>
                      <span>·</span>
                      <span>{rec.filamentGrams.toFixed(1)}g</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="h-3 w-3" /> {formatSec(rec.estimatedSec)}
                      </span>
                    </div>
                    <div className="text-[10px] text-muted-foreground tabular">
                      {new Date(rec.createdAt).toLocaleString()}
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onLoadRecord(rec)}
                        className="inline-flex h-6 items-center gap-1 rounded bg-primary px-2 text-[11px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40 cursor-pointer"
                      >
                        <Eye className="h-3 w-3" /> {bi('Nạp Preview', 'Load Preview')}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onDeleteRecord(rec.id)}
                        className="inline-flex h-6 items-center gap-1 rounded border border-border px-2 text-[11px] text-muted-foreground hover:border-destructive/50 hover:text-destructive disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> {bi('Xóa', 'Delete')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
