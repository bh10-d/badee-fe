import { Box, Download, FileVideo, Play, RefreshCw, Send, Trash2 } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TableViewSkeleton, Viewport3DSkeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
  PrinterHardwareSpecs,
  PrinterHistoryResponse,
  PrinterRecord,
  PrinterSdFileEntry,
  UnifiedPrinterState,
} from '@/types';
import { type BottomTab, formatSec, type TempPoint } from './console-helpers';

const BuildPlate3D = lazy(() => import('@/components/devices/BuildPlate3D'));

interface Props {
  bottomTab: BottomTab;
  printerId: string;
  printer: PrinterRecord | null;
  live: UnifiedPrinterState | null | undefined;
  specs: PrinterHardwareSpecs | null | undefined;
  isStaff: boolean;
  isPrintActive: boolean;
  controlsLocked: boolean;
  busy: boolean;
  activeGcode: { filename: string; text: string } | null;
  printHistory: PrinterHistoryResponse | null;
  thermalHistory: TempPoint[];
  buildPolyline: (key: 'nozzle' | 'bed') => string;
  sdFiles: PrinterSdFileEntry[];
  sdFilesLoading: boolean;
  sdFilter: 'all' | 'model' | 'timelapse';
  sdError: string | null;
  gcodeCmdInput: string;
  gcodeLog: Array<{ ts: string; cmd: string; ok: boolean; note: string }>;
  onChangeSdFilter: (f: 'all' | 'model' | 'timelapse') => void;
  onRefreshSdFiles: () => Promise<void>;
  onDownloadSdFile: (entry: PrinterSdFileEntry) => Promise<void>;
  onSetSdError: (msg: string | null) => void;
  onChangeGcodeCmdInput: (val: string) => void;
  onSendRawGcode: (overrideLine?: string) => Promise<void>;
  runAction: (fn: () => Promise<unknown>, refreshAfter?: boolean) => Promise<void>;
}

export function ConsoleBottomTabs({
  bottomTab,
  printerId,
  printer,
  live,
  specs,
  isStaff,
  isPrintActive,
  controlsLocked,
  busy,
  activeGcode,
  printHistory,
  thermalHistory,
  buildPolyline,
  sdFiles,
  sdFilesLoading,
  sdFilter,
  sdError,
  gcodeCmdInput,
  gcodeLog,
  onChangeSdFilter,
  onRefreshSdFiles,
  onDownloadSdFile,
  onSetSdError,
  onChangeGcodeCmdInput,
  onSendRawGcode,
  runAction,
}: Props) {
  const { bi } = useI18n();

  if (bottomTab === 'events') {
    return printer?.events && printer.events.length > 0 ? (
      <div className="max-h-56 divide-y divide-border/55 overflow-y-auto">
        {printer.events.map((ev) => (
          <div key={ev.id} className="flex items-center gap-2.5 py-2 text-xs">
            <span className="shrink-0 text-muted-foreground tabular">
              {new Date(ev.createdAt).toLocaleTimeString()}
            </span>
            <Badge
              variant={ev.level === 'error' ? 'destructive' : ev.level === 'warn' ? 'warning' : 'secondary'}
            >
              {ev.level}
            </Badge>
            <span className="text-foreground">{ev.message}</span>
          </div>
        ))}
      </div>
    ) : (
      <p className="py-4 text-xs text-muted-foreground">
        {bi('Chưa có sự kiện nào được ghi nhận.', 'No events recorded yet.')}
      </p>
    );
  }

  if (bottomTab === 'history') {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 divide-x divide-border/65 border-b border-border/65 pb-2.5 tabular">
          <div className="pr-3">
            <div className="text-[11px] text-muted-foreground">{bi('Tổng giờ chạy', 'Total Runtime')}</div>
            <div className="mt-0.5 text-base font-semibold text-foreground">
              {formatSec(printHistory?.totalPrintSeconds)}
            </div>
          </div>
          <div className="px-3">
            <div className="text-[11px] text-muted-foreground">{bi('Tổng lượt in', 'Total Prints')}</div>
            <div className="mt-0.5 text-base font-semibold text-foreground">
              {printHistory?.totalPrintsCount ?? 0}
            </div>
          </div>
          <div className="pl-3">
            <div className="text-[11px] text-muted-foreground">{bi('Hoàn tất', 'Completed')}</div>
            <div className="mt-0.5 text-base font-semibold text-emerald-600 dark:text-emerald-400">
              {printHistory?.completedPrintsCount ?? 0}
            </div>
          </div>
        </div>

        {printHistory && printHistory.jobs.length > 0 ? (
          <div className="max-h-56 divide-y divide-border/55 overflow-y-auto">
            {printHistory.jobs.map((job) => (
              <div key={job.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-foreground">{job.filename}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular">
                    <span>{new Date(job.startedAt ?? job.createdAt).toLocaleString()}</span>
                    {job.durationSec > 0 && <span>· {formatSec(job.durationSec)}</span>}
                    {job.filamentGrams != null && <span>· {job.filamentGrams.toFixed(1)}g</span>}
                  </div>
                </div>
                <Badge
                  variant={
                    job.status === 'completed'
                      ? 'success'
                      : job.status === 'failed' || job.status === 'cancelled'
                        ? 'destructive'
                        : job.status === 'printing'
                          ? 'warning'
                          : 'secondary'
                  }
                >
                  {job.status}
                </Badge>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-4 text-xs text-muted-foreground">
            {bi(
              'Chưa có lịch sử in nào được ghi nhận cho máy này.',
              'No print history recorded for this printer yet.',
            )}
          </p>
        )}
      </div>
    );
  }

  if (bottomTab === 'plate3d') {
    return (
      <Suspense
        fallback={
          <Viewport3DSkeleton
            label={bi('Đang tải engine bàn in 3D...', 'Loading 3D Build Plate engine...')}
          />
        }
      >
        <BuildPlate3D
          printerId={printerId}
          brand={printer?.brand ?? 'elegoo'}
          model={printer?.model ?? 'cc2'}
          liveLayer={live?.print?.currentLayer ?? null}
          autoGcode={activeGcode}
          isPrintActive={isPrintActive}
          buildVolume={specs?.buildVolumeMm ?? null}
        />
      </Suspense>
    );
  }

  if (bottomTab === 'thermal') {
    return (
      <div className="py-1">
        <svg viewBox="0 0 400 90" className="h-24 w-full" aria-label="Thermal chart">
          <line x1="0" y1="30" x2="400" y2="30" stroke="var(--border)" strokeDasharray="3" />
          <line x1="0" y1="60" x2="400" y2="60" stroke="var(--border)" strokeDasharray="3" />
          {thermalHistory.length >= 2 && (
            <>
              <polyline
                fill="none"
                stroke="var(--destructive)"
                strokeWidth="2"
                points={buildPolyline('nozzle')}
              />
              <polyline fill="none" stroke="var(--warning)" strokeWidth="2" points={buildPolyline('bed')} />
            </>
          )}
        </svg>
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground tabular">
          <span>{bi('Đỏ: Đầu phun (°C) · Cam: Bàn nhiệt (°C)', 'Red: Nozzle (°C) · Amber: Bed (°C)')}</span>
          <span>{bi('Thang 0–300°C', 'Scale 0–300°C')}</span>
        </div>
      </div>
    );
  }

  if (bottomTab === 'files' && isStaff) {
    const filtered = sdFiles.filter((f) => sdFilter === 'all' || f.kind === sdFilter);
    return (
      <div className="space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {(
              [
                ['all', bi('Tất cả', 'All')],
                ['model', bi('File In (.3mf/.gcode)', 'Prints')],
                ['timelapse', bi('Timelapse (.mp4)', 'Timelapse')],
              ] as const
            ).map(([k, lbl]) => (
              <Button
                key={k}
                type="button"
                size="sm"
                variant={sdFilter === k ? 'default' : 'outline'}
                onClick={() => onChangeSdFilter(k)}
              >
                {lbl}
              </Button>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={sdFilesLoading}
            onClick={() => void onRefreshSdFiles()}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', sdFilesLoading && 'animate-spin')} />{' '}
            {bi('Tải lại SD', 'Refresh SD')}
          </Button>
        </div>

        {sdError && (
          <div className="rounded border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-destructive">
            {sdError}
          </div>
        )}

        {sdFilesLoading ? (
          <TableViewSkeleton rows={4} showTabs={false} />
        ) : (
          <div className="max-h-60 divide-y divide-border/55 overflow-y-auto">
            {filtered.map((entry) => (
              <div key={entry.path} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-medium text-foreground">
                    {entry.kind === 'timelapse' ? (
                      <FileVideo className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                    ) : (
                      <Box className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    )}
                    <span className="truncate">{entry.name}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground tabular">
                    {(entry.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                    {entry.modifiedAt ? ` · ${entry.modifiedAt}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {entry.kind === 'model' && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={controlsLocked || printer?.bedStatus !== 'clean'}
                      onClick={() =>
                        window.confirm(
                          bi(
                            `In lại file "${entry.name}" từ thẻ nhớ SD?`,
                            `Reprint "${entry.name}" from SD card?`,
                          ),
                        ) &&
                        void runAction(
                          () => api.startPrinterLocalFile(printerId, { filename: entry.path }),
                          true,
                        )
                      }
                    >
                      <Play className="h-3 w-3" /> {bi('In lại', 'Reprint')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void onDownloadSdFile(entry)}
                  >
                    <Download className="h-3 w-3" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      window.confirm(
                        bi(`Xóa vĩnh viễn "${entry.name}" khỏi thẻ SD?`, `Delete "${entry.name}" from SD?`),
                      ) &&
                      void api
                        .deletePrinterFile(printerId, entry.path)
                        .then(() => onRefreshSdFiles())
                        .catch((e) => onSetSdError((e as Error).message))
                    }
                  >
                    <Trash2 className="h-3 w-3 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="py-6 text-center text-muted-foreground">
                {bi('Không có file nào trên thẻ SD.', 'No files found on SD card.')}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (bottomTab === 'terminal' && isStaff) {
    return (
      <div className="space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {['G28', 'M105', 'M114', 'M400', 'M84'].map((cmd) => (
            <Button
              key={cmd}
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void onSendRawGcode(cmd)}
              className="font-mono"
            >
              {cmd}
            </Button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <Input
            value={gcodeCmdInput}
            onChange={(e) => onChangeGcodeCmdInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void onSendRawGcode();
            }}
            placeholder={bi(
              'Nhập dòng lệnh G-code (vd: M106 P1 S128)...',
              'Enter G-code command (e.g. M106 P1 S128)...',
            )}
            className="h-8 font-mono text-xs"
          />
          <Button
            type="button"
            size="sm"
            disabled={busy || !gcodeCmdInput.trim()}
            onClick={() => void onSendRawGcode()}
          >
            <Send className="h-3.5 w-3.5" /> {bi('Gửi', 'Send')}
          </Button>
        </div>
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-sm border border-border bg-muted p-2 font-mono text-[11px]">
          {gcodeLog.length === 0 ? (
            <div className="text-muted-foreground">
              {bi(
                'Sẵn sàng gửi G-code trực tiếp (đã bật lớp bảo vệ nhiệt độ & chống lệnh nguy hiểm).',
                'Ready to send guarded raw G-code commands.',
              )}
            </div>
          ) : (
            gcodeLog.map((l) => (
              <div key={`${l.ts}-${l.cmd}`} className="flex items-center justify-between gap-2">
                <span>
                  <span className="text-muted-foreground">[{l.ts}]</span>{' '}
                  <strong className="text-foreground">{l.cmd}</strong>
                </span>
                <span className={l.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'}>
                  {l.note}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (bottomTab === 'maintenance' && isStaff) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            { id: 'self_check', label: 'Self-Check' },
            { id: 'auto_level', label: 'Auto Level' },
            { id: 'vibration', label: 'Vibration' },
            { id: 'pid', label: 'PID Tune' },
          ] as const
        ).map((m) => (
          <Button
            key={m.id}
            type="button"
            variant="outline"
            size="sm"
            disabled={controlsLocked}
            onClick={() =>
              window.confirm(`Run ${m.label} on ${printer?.name}?`) &&
              void runAction(() => api.sendCommand(printerId, { action: 'maintenance', task: m.id }))
            }
          >
            {m.label}
          </Button>
        ))}
      </div>
    );
  }

  return null;
}
