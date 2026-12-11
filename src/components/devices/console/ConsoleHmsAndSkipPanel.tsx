import { AlertTriangle, Ban, ExternalLink, X } from 'lucide-react';
import { api } from '@/api';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import type { GcodeExcludeObject } from '@/lib/plate-parser';
import { cn } from '@/lib/utils';
import type { PrinterHardwareSpecs, UnifiedPrinterState } from '@/types';

export function ConsoleHmsBanner({ live }: { live: UnifiedPrinterState | null | undefined }) {
  const { bi } = useI18n();
  if (!live?.hmsAlerts || live.hmsAlerts.length === 0) return null;

  return (
    <div className="space-y-1.5 rounded-lg border border-destructive/45 bg-destructive/10 p-3 text-xs">
      <div className="flex items-center gap-1.5 font-semibold text-destructive">
        <AlertTriangle className="h-4 w-4" />
        {bi(
          `Cảnh báo phần cứng HMS (${live.hmsAlerts.length})`,
          `HMS Hardware Alerts (${live.hmsAlerts.length})`,
        )}
      </div>
      {live.hmsAlerts.map((a) => (
        <div
          key={a.code}
          className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/60 bg-background/80 px-2.5 py-1.5"
        >
          <div className="min-w-0 flex-1">
            <span className="mr-2 font-mono text-[11px] font-bold text-destructive">[{a.code}]</span>
            <span className="text-foreground">{a.message}</span>
          </div>
          {a.wikiUrl && (
            <a
              href={a.wikiUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              Wiki <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

interface SkipObjectsProps {
  printerId: string;
  live: UnifiedPrinterState | null | undefined;
  specs: PrinterHardwareSpecs | null | undefined;
  parsedExcludeObjects: GcodeExcludeObject[];
  selectedSkipIds: number[];
  manualSkipIdInput: string;
  busy: boolean;
  onChangeSelectedSkipIds: (updater: (prev: number[]) => number[]) => void;
  onChangeManualSkipIdInput: (val: string) => void;
  onClose: () => void;
  onSkipConfirm: (ids: number[]) => Promise<void>;
}

export function ConsoleSkipObjectsPanel({
  printerId,
  live,
  specs,
  parsedExcludeObjects,
  selectedSkipIds,
  manualSkipIdInput,
  busy,
  onChangeSelectedSkipIds,
  onChangeManualSkipIdInput,
  onClose,
  onSkipConfirm,
}: SkipObjectsProps) {
  const { bi } = useI18n();

  const toggleId = (id: number) =>
    onChangeSelectedSkipIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <div className="space-y-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-foreground">
          {bi('Bỏ qua vật thể lỗi khi đang in (Skip Objects)', 'Skip Failed Objects Mid-Print')}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={bi('Đóng bảng bỏ qua mẫu', 'Close skip objects panel')}
          className="rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {live?.skippedObjectIds && live.skippedObjectIds.length > 0 && (
        <div className="text-[11px] text-amber-600 dark:text-amber-300">
          {bi('Đã bỏ qua trên máy:', 'Already skipped on printer:')}{' '}
          <span className="font-mono font-semibold">[{live.skippedObjectIds.join(', ')}]</span>
        </div>
      )}
      {parsedExcludeObjects.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="relative h-36 w-full rounded border border-border bg-muted/70">
            {parsedExcludeObjects.map((obj) => {
              const bw = specs?.buildVolumeMm.x ?? 256;
              const bd = specs?.buildVolumeMm.y ?? 256;
              const leftPct = Math.max(5, Math.min(90, (obj.centerMm[0] / bw) * 100));
              const topPct = Math.max(5, Math.min(90, (1 - obj.centerMm[1] / bd) * 100));
              const already = live?.skippedObjectIds?.includes(obj.id);
              const ticked = selectedSkipIds.includes(obj.id);
              return (
                <button
                  key={obj.id}
                  type="button"
                  disabled={already}
                  onClick={() => toggleId(obj.id)}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className={cn(
                    'absolute -translate-x-1/2 -translate-y-1/2 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer',
                    already
                      ? 'border-muted-foreground bg-muted text-muted-foreground line-through opacity-50'
                      : ticked
                        ? 'border-destructive bg-destructive text-white shadow'
                        : 'border-primary bg-primary/15 text-primary hover:bg-primary/25',
                  )}
                >
                  #{obj.id}
                </button>
              );
            })}
          </div>
          <div className="max-h-36 space-y-1 overflow-y-auto">
            {parsedExcludeObjects.map((obj) => {
              const already = live?.skippedObjectIds?.includes(obj.id);
              const ticked = selectedSkipIds.includes(obj.id);
              return (
                <div
                  key={obj.id}
                  className="flex items-center justify-between rounded border border-border bg-background/80 px-2 py-1"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Checkbox
                      disabled={already}
                      checked={Boolean(already || ticked)}
                      onCheckedChange={() => toggleId(obj.id)}
                      aria-label={`Skip object #${obj.id} ${obj.name}`}
                    />
                    <span className={cn('truncate', already && 'line-through opacity-50')}>
                      #{obj.id} {obj.name}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Input
            value={manualSkipIdInput}
            onChange={(e) => onChangeManualSkipIdInput(e.target.value)}
            placeholder={bi(
              'Nhập Object ID cần bỏ qua (vd: 101, 102)',
              'Enter Object IDs to skip (e.g. 101, 102)',
            )}
            className="h-8 text-xs font-mono"
          />
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={busy}
          onClick={() => {
            const manualIds = manualSkipIdInput
              .split(/[,\s]+/)
              .map((s) => Number(s.trim()))
              .filter((n) => Number.isInteger(n) && n >= 0);
            const ids = Array.from(new Set([...selectedSkipIds, ...manualIds]));
            if (ids.length === 0) return;
            if (
              window.confirm(
                bi(
                  `Xác nhận bỏ qua vật thể [${ids.join(', ')}] trong lệnh đang in? (Không thể hoàn tác)`,
                  `Skip object(s) [${ids.join(', ')}] in active print? (Cannot be undone)`,
                ),
              )
            ) {
              void onSkipConfirm(ids).catch(() => void api.getPrinter(printerId));
            }
          }}
        >
          <Ban className="h-3.5 w-3.5" /> {bi('Xác nhận bỏ qua', 'Confirm Skip')}
        </Button>
      </div>
    </div>
  );
}
