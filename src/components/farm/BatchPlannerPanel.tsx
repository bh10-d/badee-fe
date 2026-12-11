import { CheckCircle2, Crosshair, LayoutGrid, RefreshCw, Scissors, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CadSchematicGraphic } from '@/components/ui/cad-blueprint';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { BatchPlanResponse, BatchPlatePlan, PrinterRecord } from '@/types';

interface Props {
  printers: PrinterRecord[];
  ordersSignature: string;
  onApproved: () => void;
  onError: (msg: string) => void;
}

const ITEM_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316'];

function PlateCard({
  plate,
  poolPrinters,
  defaultPrinterId,
  onApprove,
  onSliceBatch,
  busy,
}: {
  plate: BatchPlatePlan;
  poolPrinters: PrinterRecord[];
  defaultPrinterId: string;
  onApprove: (orderIds: string[], printerId: string) => Promise<void>;
  onSliceBatch: (orderIds: string[], printerId: string) => Promise<void>;
  busy: boolean;
}) {
  const { bi } = useI18n();
  const uniqueOrders = Array.from(
    new Map(
      plate.items.map((item) => [
        item.orderId,
        {
          orderId: item.orderId,
          orderCode: item.orderCode,
          filename: item.filename,
          priority: item.priority,
          count: plate.items.filter((i) => i.orderId === item.orderId).length,
        },
      ]),
    ).values(),
  );

  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const [hoveredOrderId, setHoveredOrderId] = useState<string | null>(null);
  const [targetPrinterId, setTargetPrinterId] = useState('');

  const colorByOrder = new Map<string, string>();
  uniqueOrders.forEach((o, idx) => {
    colorByOrder.set(o.orderId, ITEM_COLORS[idx % ITEM_COLORS.length]);
  });

  const selectedOrderIds = uniqueOrders.filter((o) => !excluded.has(o.orderId)).map((o) => o.orderId);

  const toggleOrder = (orderId: string, nextChecked: boolean) => {
    setExcluded((prev) => {
      const next = new Set(prev);
      if (nextChecked) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const centerX = plate.plateWidthMm / 2;
  const centerY = plate.plateDepthMm / 2;
  const gridPatternId = `pei-grid-${plate.plateIndex}-${plate.plateWidthMm}`;

  return (
    <div className="flex flex-col justify-between gap-3.5 rounded-lg border border-border bg-card p-4 shadow-xs transition-colors hover:border-foreground/20">
      <div className="space-y-3">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold tracking-tight tabular">
              {bi('Bàn in', 'Plate')} #{plate.plateIndex}
            </span>
            <Badge variant="default">{plate.materialCode}</Badge>
            <Badge variant={plate.isolated ? 'warning' : 'success'}>
              {plate.isolated ? bi('Tách riêng', 'Isolated') : bi('Gom tâm bàn', 'Centered Batch')}
            </Badge>
          </div>
          <span className="text-[11px] font-medium text-muted-foreground tabular">~{plate.totalGrams}g</span>
        </div>

        {/* Utilization meter */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular">
            <span className="flex items-center gap-1">
              <Crosshair className="h-3 w-3 text-primary" /> Center-balanced · 15mm margin
            </span>
            <span className="font-medium text-foreground">{plate.utilizationPercent}% bed</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-300',
                plate.isolated ? 'bg-warning' : 'bg-primary',
              )}
              style={{ width: `${Math.min(100, plate.utilizationPercent)}%` }}
            />
          </div>
        </div>

        {/* Slicer-grade 2D PEI Build Plate Preview */}
        <div className="relative flex flex-col items-center justify-center rounded-md border border-border bg-muted p-3">
          <svg
            viewBox={`0 0 ${plate.plateWidthMm} ${plate.plateDepthMm}`}
            className="h-48 w-48 max-w-full rounded-[4px] shadow-inner"
            role="img"
            aria-label={`Build plate ${plate.plateIndex} center-balanced layout`}
          >
            <defs>
              <pattern id={gridPatternId} width={20} height={20} patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1f2533" strokeWidth={0.75} />
              </pattern>
            </defs>

            {/* Textured PEI sheet background + 20mm grid */}
            <rect x={0} y={0} width={plate.plateWidthMm} height={plate.plateDepthMm} fill="#141821" />
            <rect
              x={0}
              y={0}
              width={plate.plateWidthMm}
              height={plate.plateDepthMm}
              fill={`url(#${gridPatternId})`}
              stroke="#2c3445"
              strokeWidth={2}
            />

            {/* Safe printable inset (15mm margin away from cold edges) */}
            <rect
              x={15}
              y={15}
              width={plate.plateWidthMm - 30}
              height={plate.plateDepthMm - 30}
              fill="none"
              stroke="#334155"
              strokeWidth={1}
              strokeDasharray="4 4"
            />

            {/* Bed thermal center crosshair */}
            <line
              x1={centerX - 10}
              y1={centerY}
              x2={centerX + 10}
              y2={centerY}
              stroke="#475569"
              strokeWidth={1}
            />
            <line
              x1={centerX}
              y1={centerY - 10}
              x2={centerX}
              y2={centerY + 10}
              stroke="#475569"
              strokeWidth={1}
            />

            {/* Front purge-line indicator */}
            <line
              x1={25}
              y1={plate.plateDepthMm - 6}
              x2={plate.plateWidthMm - 25}
              y2={plate.plateDepthMm - 6}
              stroke="#3b82f6"
              strokeOpacity={0.35}
              strokeWidth={2}
              strokeLinecap="round"
            />

            {/* Placed parts */}
            {plate.items.map((item) => {
              const isExcluded = excluded.has(item.orderId);
              const isHovered = hoveredOrderId === item.orderId;
              const color = colorByOrder.get(item.orderId) ?? '#3b82f6';
              return (
                <g
                  key={`${item.orderId}-${item.unitIndex}`}
                  onMouseEnter={() => setHoveredOrderId(item.orderId)}
                  onMouseLeave={() => setHoveredOrderId(null)}
                  className="cursor-pointer"
                  onClick={() => toggleOrder(item.orderId, isExcluded)}
                >
                  <rect
                    x={item.xMm}
                    y={item.yMm}
                    width={item.widthMm}
                    height={item.depthMm}
                    rx={4}
                    fill={color}
                    fillOpacity={isExcluded ? 0.1 : isHovered ? 0.9 : 0.72}
                    stroke={isHovered ? '#ffffff' : color}
                    strokeWidth={isHovered ? 2.5 : isExcluded ? 1 : 1.5}
                    strokeDasharray={isExcluded ? '3 3' : undefined}
                  />
                  {item.widthMm >= 34 && item.depthMm >= 22 && (
                    <text
                      x={item.xMm + item.widthMm / 2}
                      y={item.yMm + item.depthMm / 2 + 3.5}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={600}
                      fill={isExcluded ? '#64748b' : '#ffffff'}
                      fontFamily="monospace"
                    >
                      {item.orderCode.slice(-4)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <div className="mt-2 flex w-full items-center justify-between text-[10px] text-muted-foreground tabular">
            <span>
              {plate.plateWidthMm}×{plate.plateDepthMm}mm PEI
            </span>
            <span>Front / Purge Edge</span>
          </div>
        </div>

        {/* Manual Override Checklist */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>{bi('Chọn thủ công', 'Manual Override')}</span>
            <span className="tabular">
              {selectedOrderIds.length}/{uniqueOrders.length} {bi('đã chọn', 'active')}
            </span>
          </div>
          <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
            {uniqueOrders.map((o) => {
              const checked = !excluded.has(o.orderId);
              const color = colorByOrder.get(o.orderId) ?? '#3b82f6';
              return (
                <div
                  key={o.orderId}
                  onMouseEnter={() => setHoveredOrderId(o.orderId)}
                  onMouseLeave={() => setHoveredOrderId(null)}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors',
                    hoveredOrderId === o.orderId
                      ? 'border-primary/60 bg-accent/60'
                      : 'border-border bg-muted/40',
                    !checked && 'opacity-60',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) => toggleOrder(o.orderId, v)}
                      aria-label={`Include order ${o.orderCode} on plate ${plate.plateIndex}`}
                    />
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-background"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium tabular">{o.orderCode}</span>
                    <span className="truncate text-muted-foreground">{o.filename}</span>
                  </div>
                  <Badge variant="outline" className="shrink-0 tabular">
                    ×{o.count}
                  </Badge>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dispatch / Approve Footer */}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <div className="min-w-0 flex-1">
          <Select
            className="h-8 text-xs"
            value={targetPrinterId}
            onChange={(e) => setTargetPrinterId(e.target.value)}
            aria-label={`Target printer for plate ${plate.plateIndex}`}
          >
            <option value="">{bi('Bất kỳ máy Pool rảnh', 'Any Pool Printer')}</option>
            {poolPrinters.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.brand}/{p.model})
              </option>
            ))}
          </Select>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={busy || selectedOrderIds.length === 0 || !(targetPrinterId || defaultPrinterId)}
          title={bi(
            'Gộp các file .STL gốc của các đơn đã chọn lên 1 bàn in và cắt lớp ngay bằng OrcaSlicer',
            'Combine stored .STL files of selected orders onto one plate and slice with OrcaSlicer',
          )}
          onClick={() => void onSliceBatch(selectedOrderIds, targetPrinterId || defaultPrinterId)}
        >
          <Scissors className="h-3.5 w-3.5" />
          {bi('Cắt lớp gộp', 'Batch Slice')}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={busy || selectedOrderIds.length === 0}
          onClick={() => void onApprove(selectedOrderIds, targetPrinterId)}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {bi('Duyệt in', 'Approve')} ({selectedOrderIds.length})
        </Button>
      </div>
    </div>
  );
}

/**
 * Semi-Auto 2D Plate Batcher Panel with center-balanced layout & Manual Override.
 */
export function BatchPlannerPanel({ printers, ordersSignature, onApproved, onError }: Props) {
  const { bi } = useI18n();
  const enabledPrinters = printers.filter((p) => p.isEnabled);
  const poolPrinters = enabledPrinters.filter((p) => p.mode === 'pool');

  const [selectedPrinterId, setSelectedPrinterId] = useState<string>('');
  const effectivePrinterId =
    selectedPrinterId && enabledPrinters.some((p) => p.id === selectedPrinterId)
      ? selectedPrinterId
      : (poolPrinters[0]?.id ?? enabledPrinters[0]?.id ?? '');
  const selectedPrinter = enabledPrinters.find((p) => p.id === effectivePrinterId);
  const plateW = selectedPrinter?.specs?.buildVolumeMm.x ?? 256;
  const plateD = selectedPrinter?.specs?.buildVolumeMm.y ?? 256;

  const [plan, setPlan] = useState<BatchPlanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [batchSliceBanner, setBatchSliceBanner] = useState<{
    jobId: string;
    status: string;
    filename?: string;
    grams?: number;
    missingCodes: string[];
  } | null>(null);

  const loadPlan = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getBatchPlan(plateW, plateD);
      setPlan(data);
    } catch (err) {
      onErrorRef.current((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [plateW, plateD]);

  useEffect(() => {
    void ordersSignature;
    void loadPlan();
  }, [loadPlan, ordersSignature]);

  const handleApprovePlate = async (orderIds: string[], printerId: string) => {
    if (orderIds.length === 0) return;
    setBusy(true);
    try {
      await api.approveBatch(orderIds, printerId || null);
      onApproved();
      await loadPlan();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSliceBatch = async (orderIds: string[], printerId: string) => {
    if (orderIds.length === 0 || !printerId) return;
    setBusy(true);
    setBatchSliceBanner(null);
    try {
      const res = await api.sliceBatchOrders({ orderIds, printerId });
      let current = res.sliceJob;
      setBatchSliceBanner({
        jobId: current.id,
        status: current.status,
        filename: current.result?.filename,
        grams: current.result?.filamentGrams,
        missingCodes: res.missingStlOrderCodes,
      });

      for (let i = 0; i < 45 && (current.status === 'queued' || current.status === 'slicing'); i++) {
        await new Promise((r) => setTimeout(r, 1000));
        current = await api.getSliceJob(current.id);
        setBatchSliceBanner({
          jobId: current.id,
          status: current.status,
          filename: current.result?.filename,
          grams: current.result?.filamentGrams,
          missingCodes: res.missingStlOrderCodes,
        });
      }
      if (current.status === 'failed') {
        onError(current.error || 'Batch slice job failed');
      }
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleQueueBatchSlice = async (jobId: string) => {
    setBusy(true);
    try {
      await api.queueSliceJob(jobId);
      setBatchSliceBanner(null);
      onApproved();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex-col items-stretch gap-3 border-b border-border sm:flex-row sm:items-center">
        <div className="space-y-0.5">
          <CardTitle className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-primary" />{' '}
            {bi(
              'Gom bàn in tự động (Cân tâm + Chọn tay)',
              'Auto Plate Batcher (Center-Balanced + Manual Override)',
            )}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {bi(
              'Gom các đơn nhỏ cùng loại nhựa vào vùng giữa bàn nhiệt (cách lề 15mm, khoảng cách 8mm) & tách riêng chi tiết lớn.',
              'Centers small same-material orders in the heated bed sweet spot (15mm edge margin, 8mm spacing) & isolates large parts. Click any part or checkbox to exclude.',
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-56">
            <Select
              className="h-8 text-xs"
              value={effectivePrinterId}
              onChange={(e) => setSelectedPrinterId(e.target.value)}
              aria-label="Target printer build plate size"
            >
              {enabledPrinters.length === 0 ? (
                <option value="">{bi('Bàn in mặc định (256×256mm)', 'Default Plate (256×256mm)')}</option>
              ) : (
                enabledPrinters.map((p) => {
                  const vol = p.specs?.buildVolumeMm;
                  const dims = vol ? `${vol.x}×${vol.y}mm` : '256×256mm';
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} ({dims})
                    </option>
                  );
                })
              )}
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void loadPlan()}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />{' '}
            {bi('Tính lại', 'Recompute')}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {batchSliceBanner && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/10 px-3 py-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-foreground">
                {bi('Cắt lớp gộp bàn in', 'Combined Batch Slice')}:{' '}
                <span className="uppercase text-primary">{batchSliceBanner.status}</span>
                {batchSliceBanner.filename ? ` · ${batchSliceBanner.filename}` : ''}
                {batchSliceBanner.grams ? ` (~${batchSliceBanner.grams.toFixed(1)}g)` : ''}
              </div>
              {batchSliceBanner.missingCodes.length > 0 && (
                <div className="text-[11px] text-warning">
                  {bi('Các đơn thiếu file STL gốc (bị bỏ qua):', 'Orders missing stored STL (skipped):')}{' '}
                  {batchSliceBanner.missingCodes.join(', ')}
                </div>
              )}
            </div>
            {batchSliceBanner.status === 'completed' && (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void handleQueueBatchSlice(batchSliceBanner.jobId)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {bi('Đưa G-code gộp vào hàng đợi in', 'Enqueue Combined G-code')}
              </Button>
            )}
          </div>
        )}
        {loading && !plan ? (
          <div
            role="status"
            aria-busy="true"
            aria-label={bi(
              'Đang tính toán bố cục bàn in 2D cân tâm',
              'Calculating center-balanced 2D plate layout',
            )}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          >
            {['plate-sk-1', 'plate-sk-2', 'plate-sk-3'].map((key) => (
              <div key={key} className="flex flex-col gap-3 rounded-lg border border-border/75 bg-card p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-4 w-12 rounded-sm" />
                  </div>
                  <Skeleton className="h-3.5 w-14" />
                </div>
                <div className="relative aspect-square w-full overflow-hidden rounded-md border border-border/70 bg-muted/25 p-3">
                  <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-2.5 opacity-45">
                    <Skeleton className="h-full w-full rounded-sm" />
                    <Skeleton className="h-4/5 w-4/5 self-end rounded-sm" />
                    <Skeleton className="h-3/4 w-full rounded-sm" />
                    <Skeleton className="h-full w-3/4 rounded-sm" />
                  </div>
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <CadSchematicGraphic
                      variant="plate"
                      mode="loading"
                      className="h-[72px] w-[120px] opacity-90"
                    />
                  </div>
                </div>
                <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Skeleton className="h-7 flex-1 rounded-md" />
                  <Skeleton className="h-7 w-24 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : !plan || plan.plates.length === 0 ? (
          <div className="flex items-center justify-center gap-2 rounded-md border border-dashed border-border py-8 text-xs text-muted-foreground">
            <ShieldAlert className="h-4 w-4 opacity-60" />
            {bi(
              'Chưa có đơn hàng chờ duyệt để gom bàn in.',
              'No pending quoted/paid orders to batch right now.',
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plan.plates.map((plate) => (
              <PlateCard
                key={`${plate.plateIndex}-${plate.materialCode}-${plate.items.length}`}
                plate={plate}
                poolPrinters={poolPrinters}
                defaultPrinterId={effectivePrinterId}
                onApprove={handleApprovePlate}
                onSliceBatch={handleSliceBatch}
                busy={busy}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
