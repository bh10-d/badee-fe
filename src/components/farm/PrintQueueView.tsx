import {
  ArrowDown,
  ArrowUp,
  Bot,
  Clock,
  ExternalLink,
  History,
  ListOrdered,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { BrandBadge } from '@/components/ui/brand-badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState } from '@/components/ui/cad-blueprint';
import { Input, Label, Select } from '@/components/ui/input';
import { SubTabBar } from '@/components/ui/sub-tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { PrinterRecord, PrintJobRecord } from '@/types';

interface Props {
  queue: PrintJobRecord[];
  printers: PrinterRecord[];
  onChanged: () => void;
  onOpenConsole: (printerId: string) => void;
  onError: (msg: string) => void;
}

function formatSec(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return '--';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function PrintQueueView({ queue, printers, onChanged, onOpenConsole, onError }: Props) {
  const { bi } = useI18n();
  const [subTab, setSubTab] = useState<'active' | 'history'>('active');
  const [showEnqueue, setShowEnqueue] = useState(false);
  const [newFilename, setNewFilename] = useState('');
  const [newPrinterId, setNewPrinterId] = useState('');
  const [newPriority, setNewPriority] = useState('0');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [autoDispatch, setAutoDispatch] = useState<{
    enabled: boolean;
    intervalSec: number;
    lastRunAt: string | null;
    dispatchedCount: number;
  } | null>(null);
  const [togglingAuto, setTogglingAuto] = useState(false);

  const loadAutoDispatch = useCallback(async () => {
    try {
      setAutoDispatch(await api.getAutoDispatchState());
    } catch {
      /* optional status */
    }
  }, []);

  useEffect(() => {
    void loadAutoDispatch();
    const timer = setInterval(() => void loadAutoDispatch(), 15_000);
    return () => clearInterval(timer);
  }, [loadAutoDispatch]);

  const handleToggleAutoDispatch = async () => {
    if (!autoDispatch) return;
    setTogglingAuto(true);
    try {
      const next = await api.setAutoDispatchState(!autoDispatch.enabled);
      setAutoDispatch(next);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setTogglingAuto(false);
    }
  };

  const activeJobs = useMemo(
    () => queue.filter((j) => j.status === 'printing' || j.status === 'dispatched' || j.status === 'paused'),
    [queue],
  );
  const pendingJobs = useMemo(() => queue.filter((j) => j.status === 'queued'), [queue]);
  const historyJobs = useMemo(
    () => queue.filter((j) => j.status === 'completed' || j.status === 'failed' || j.status === 'cancelled'),
    [queue],
  );

  const handleEnqueue = async (e: FormEvent) => {
    e.preventDefault();
    if (!newFilename.trim()) return;
    try {
      await api.enqueueJob({
        filename: newFilename.trim(),
        printerId: newPrinterId || null,
        priority: Number(newPriority) || 0,
      });
      setNewFilename('');
      setShowEnqueue(false);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    }
  };

  const runJobAction = async (jobId: string, fn: () => Promise<unknown>) => {
    setBusyId(jobId);
    try {
      await fn();
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Clean Open Auto-Dispatcher Control Bar */}
      <section
        aria-label={bi('Điều phối tự động', 'Auto-dispatcher controls')}
        className="flex flex-col justify-between gap-3 border-b border-border/75 pb-4 sm:flex-row sm:items-center"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Bot
              className={cn(
                'h-4 w-4 shrink-0',
                autoDispatch?.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
              )}
              aria-hidden="true"
            />
            <span className="text-sm font-semibold text-foreground">
              {bi('Tự động đẩy lệnh in (Auto-Dispatcher)', 'Auto-Dispatcher')}
            </span>
            <Badge variant={autoDispatch?.enabled ? 'success' : 'secondary'}>
              {autoDispatch?.enabled ? bi('Đang bật', 'Active') : bi('Đang tắt', 'Paused')}
            </Badge>
            {autoDispatch && (
              <span className="text-xs text-muted-foreground tabular">
                {bi('Quét mỗi', 'Every')} {autoDispatch.intervalSec}s · {bi('Đã đẩy', 'Dispatched')}:{' '}
                {autoDispatch.dispatchedCount}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {bi(
              'Tự động gửi file G-code ưu tiên cao nhất đến máy Pool đang rảnh và đã xác nhận bàn sạch.',
              'Automatically dispatches the highest-priority queued job to any idle Pool printer with a confirmed clean bed.',
            )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(autoDispatch?.enabled)}
            aria-label={bi('Bật hoặc tắt Auto-Dispatcher', 'Toggle Auto-Dispatcher')}
            disabled={togglingAuto || !autoDispatch}
            onClick={() => void handleToggleAutoDispatch()}
            className={cn(
              'relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45 cursor-pointer',
              autoDispatch?.enabled ? 'bg-emerald-500' : 'bg-muted-foreground/30',
            )}
          >
            <span
              className={cn(
                'inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150',
                autoDispatch?.enabled ? 'translate-x-5' : 'translate-x-0.5',
              )}
            />
          </button>

          <Button type="button" size="sm" onClick={() => setShowEnqueue((v) => !v)}>
            {showEnqueue ? (
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {showEnqueue ? bi('Đóng', 'Close') : bi('Thêm lệnh in', 'Enqueue Job')}
          </Button>
        </div>
      </section>

      {/* Collapsible Labeled Enqueue Form — flat hairline drafting band */}
      {showEnqueue && (
        <form
          onSubmit={handleEnqueue}
          className="grid grid-cols-1 gap-3 border-y border-border/75 bg-sidebar/45 px-4 py-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_0.7fr_auto] lg:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="queue-filename">{bi('Tên file G-code / 3MF', 'File name')}</Label>
            <Input
              id="queue-filename"
              className="h-8 text-xs tabular"
              placeholder="benchy.gcode / part.3mf…"
              value={newFilename}
              onChange={(e) => setNewFilename(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="queue-printer">{bi('Máy in đích', 'Target printer')}</Label>
            <Select
              id="queue-printer"
              className="h-8 text-xs"
              value={newPrinterId}
              onChange={(e) => setNewPrinterId(e.target.value)}
            >
              <option value="">{bi('Bất kỳ máy Pool nào', 'Any Pool Printer')}</option>
              {printers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="queue-priority">{bi('Độ ưu tiên', 'Priority')}</Label>
            <Select
              id="queue-priority"
              className="h-8 text-xs"
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value)}
            >
              <option value="0">{bi('Thường (0)', 'Normal (0)')}</option>
              <option value="10">{bi('Gấp (+10)', 'Express (+10)')}</option>
              <option value="20">{bi('Khẩn (+20)', 'Urgent (+20)')}</option>
            </Select>
          </div>
          <Button type="submit" size="sm">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {bi('Đưa vào hàng đợi', 'Add to Queue')}
          </Button>
        </form>
      )}

      {/* Segmented Queue Tabs */}
      <SubTabBar
        ariaLabel={bi('Phân mục hàng đợi', 'Queue sections')}
        value={subTab}
        onChange={setSubTab}
        items={[
          {
            id: 'active',
            label: bi('Đang chạy & Chờ in', 'Active & Queued'),
            count: activeJobs.length + pendingJobs.length,
            icon: ListOrdered,
          },
          {
            id: 'history',
            label: bi('Lịch sử gần đây', 'Recent History'),
            count: historyJobs.length,
            icon: History,
          },
        ]}
        rightSlot={
          <span className="text-xs text-muted-foreground tabular">
            <strong className="font-semibold text-foreground">{activeJobs.length}</strong>{' '}
            {bi('đang chạy', 'running')} ·{' '}
            <strong className="font-semibold text-foreground">{pendingJobs.length}</strong>{' '}
            {bi('đang chờ', 'queued')}
          </span>
        }
      />

      {subTab === 'active' ? (
        <div className="space-y-4">
          {/* Currently Running Strip */}
          {activeJobs.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-semibold text-foreground">
                {bi('Đang chạy trên máy', 'Running now')} ({activeJobs.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {activeJobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/80 bg-card px-4 py-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 motion-safe:animate-pulse"
                          aria-hidden="true"
                        />
                        <span className="truncate text-xs font-semibold tabular text-foreground">
                          {job.filename}
                        </span>
                        {job.loopTarget && job.loopTarget > 1 && (
                          <Badge variant="outline" className="text-[10px]">
                            Loop {job.loopCompleted ?? 0}/{job.loopTarget}
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular">
                        {job.printer ? (
                          <BrandBadge brand={job.printer.brand} model={job.printer.name} />
                        ) : (
                          <span>{bi('Chưa gán máy', 'Unassigned')}</span>
                        )}
                        {job.estimatedSec && (
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {formatSec(job.estimatedSec)}
                          </span>
                        )}
                        {job.filamentGrams && <span>· {job.filamentGrams.toFixed(1)}g</span>}
                      </div>
                    </div>
                    {job.printerId && (
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        className="text-foreground"
                        onClick={() => onOpenConsole(job.printerId!)}
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Console
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pending Queue Table (Clean open hairline list) */}
          {pendingJobs.length === 0 ? (
            <CadEmptyState
              variant="queue"
              title={bi('Hàng đợi chờ in đang trống', 'Print queue is empty')}
              description={bi(
                'Đẩy file mới từ Slicer Studio hoặc bấm "Thêm lệnh in" ở góc phải phía trên.',
                'Send sliced jobs from Slicer Studio or click "Enqueue Job" above.',
              )}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bi('Ưu tiên', 'Priority')}</TableHead>
                  <TableHead>{bi('File in', 'Filename')}</TableHead>
                  <TableHead>{bi('Ước tính', 'Est.')}</TableHead>
                  <TableHead>{bi('Máy được gán', 'Assigned Printer')}</TableHead>
                  <TableHead className="text-right">{bi('Thao tác', 'Actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingJobs.map((job) => {
                  const busy = busyId === job.id;
                  return (
                    <TableRow key={job.id}>
                      <TableCell className="tabular">
                        <div className="flex items-center gap-1">
                          <Badge variant={job.priority >= 10 ? 'warning' : 'secondary'}>
                            P{job.priority}
                          </Badge>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            disabled={busy}
                            aria-label={bi('Tăng ưu tiên +5', 'Increase priority +5')}
                            title={bi('Tăng ưu tiên +5', 'Increase priority +5')}
                            onClick={() =>
                              void runJobAction(job.id, () =>
                                api.updateJobPriority(job.id, Math.min(100, job.priority + 5)),
                              )
                            }
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            disabled={busy}
                            aria-label={bi('Giảm ưu tiên -5', 'Decrease priority -5')}
                            title={bi('Giảm ưu tiên -5', 'Decrease priority -5')}
                            onClick={() =>
                              void runJobAction(job.id, () =>
                                api.updateJobPriority(job.id, Math.max(-10, job.priority - 5)),
                              )
                            }
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium tabular">
                        <div className="flex items-center gap-1.5">
                          <span>{job.filename}</span>
                          {job.loopTarget && job.loopTarget > 1 && (
                            <Badge variant="outline" className="text-[10px]">
                              ×{job.loopTarget} ({job.loopCompleted ?? 0}/{job.loopTarget})
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular">
                        {formatSec(job.estimatedSec)}
                        {job.filamentGrams ? ` · ${job.filamentGrams.toFixed(1)}g` : ''}
                      </TableCell>
                      <TableCell>
                        <Select
                          className="h-7 w-44 text-xs"
                          disabled={busy}
                          aria-label={`${bi('Gán máy cho', 'Assign printer for')} ${job.filename}`}
                          value={job.printerId ?? ''}
                          onChange={(e) =>
                            void runJobAction(job.id, () =>
                              api.assignJobPrinter(job.id, e.target.value || null),
                            )
                          }
                        >
                          <option value="">{bi('Bất kỳ máy Pool nào', 'Any Pool Printer')}</option>
                          {printers.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.bedStatus})
                            </option>
                          ))}
                        </Select>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="xs"
                            disabled={busy || !job.printerId}
                            title={
                              job.printerId
                                ? bi('Gửi in ngay lên máy đã chọn', 'Dispatch to assigned printer')
                                : bi('Chọn máy in ở cột bên trái trước', 'Assign a printer first')
                            }
                            onClick={() =>
                              void runJobAction(job.id, () => api.dispatchJob(job.id, job.printerId!))
                            }
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            {bi('In ngay', 'Start')}
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            disabled={busy}
                            aria-label={`${bi('Hủy lệnh', 'Cancel job')} ${job.filename}`}
                            title={bi('Hủy lệnh', 'Cancel job')}
                            onClick={() => void runJobAction(job.id, () => api.cancelJob(job.id))}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      ) : historyJobs.length === 0 ? (
        <CadEmptyState
          variant="queue"
          title={bi('Chưa có lịch sử hàng đợi nào.', 'No queue history recorded yet.')}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{bi('File in', 'Filename')}</TableHead>
              <TableHead>{bi('Máy in', 'Printer')}</TableHead>
              <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
              <TableHead>{bi('Thời gian', 'Time')}</TableHead>
              <TableHead className="text-right">{bi('Thao tác', 'Action')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {historyJobs.slice(0, 30).map((job) => {
              const busy = busyId === job.id;
              return (
                <TableRow key={job.id}>
                  <TableCell className="text-xs font-medium tabular">{job.filename}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{job.printer?.name ?? '--'}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        job.status === 'completed'
                          ? 'success'
                          : job.status === 'failed'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {job.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular">
                    {new Date(job.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void runJobAction(job.id, () => api.retryJob(job.id))}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      {bi('In lại', 'Retry')}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
