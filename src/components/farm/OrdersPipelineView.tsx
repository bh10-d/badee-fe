import { CheckCircle2, Layers, Package, Plus, RotateCcw, ShieldCheck, X, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '@/api';
import { BatchPlannerPanel } from '@/components/farm/BatchPlannerPanel';
import { GcodePlateSandbox } from '@/components/farm/GcodePlateSandbox';
import { StlDfmIntakePanel } from '@/components/farm/StlDfmIntakePanel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState } from '@/components/ui/cad-blueprint';
import { SubTabBar } from '@/components/ui/sub-tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { PrinterRecord, PrintOrderRecord } from '@/types';

interface Props {
  orders: PrintOrderRecord[];
  printers: PrinterRecord[];
  onChanged: () => void;
  onError: (msg: string) => void;
}

const PIPELINE_STAGES: Array<{
  id: PrintOrderRecord['status'];
  vi: string;
  en: string;
}> = [
  { id: 'quoted', vi: 'Báo giá', en: 'Quoted' },
  { id: 'paid', vi: 'Đã cọc', en: 'Paid' },
  { id: 'queued', vi: 'Hàng đợi', en: 'Queued' },
  { id: 'printing', vi: 'Đang in', en: 'Printing' },
  { id: 'qc', vi: 'Kiểm tra QC', en: 'QC Check' },
  { id: 'completed', vi: 'Hoàn tất', en: 'Completed' },
];

export function OrdersPipelineView({ orders, printers, onChanged, onError }: Props) {
  const { bi } = useI18n();
  const [stageFilter, setStageFilter] = useState<'all' | PrintOrderRecord['status']>('all');
  const [openTool, setOpenTool] = useState<'none' | 'intake' | 'batch' | 'sandbox'>('none');
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: orders.length };
    for (const o of orders) {
      map[o.status] = (map[o.status] ?? 0) + 1;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (stageFilter === 'all') return orders;
    return orders.filter((o) => o.status === stageFilter);
  }, [orders, stageFilter]);

  const transition = async (orderId: string, next: PrintOrderRecord['status']) => {
    setBusyId(orderId);
    try {
      await api.updateOrderStatus(orderId, next);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const approveDfm = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await api.approveOrderDfm(orderId);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const statusBadgeVariant = (st: PrintOrderRecord['status']) => {
    if (st === 'completed') return 'success';
    if (st === 'qc' || st === 'printing') return 'warning';
    if (st === 'cancelled') return 'destructive';
    return 'outline';
  };

  const statusLabel = (st: PrintOrderRecord['status']) => {
    const found = PIPELINE_STAGES.find((s) => s.id === st);
    if (found) return bi(found.vi, found.en);
    return bi('Đã hủy', 'Cancelled');
  };

  const stageTabs: Array<{
    id: 'all' | PrintOrderRecord['status'];
    vi: string;
    en: string;
    dotClass?: string;
  }> = [
    { id: 'all', vi: 'Tất cả', en: 'All' },
    { id: 'quoted', vi: 'Báo giá', en: 'Quoted', dotClass: 'bg-slate-400' },
    { id: 'paid', vi: 'Đã cọc', en: 'Paid', dotClass: 'bg-blue-500' },
    { id: 'queued', vi: 'Hàng đợi', en: 'Queued', dotClass: 'bg-sky-500' },
    { id: 'printing', vi: 'Đang in', en: 'Printing', dotClass: 'bg-emerald-500' },
    { id: 'qc', vi: 'Kiểm tra QC', en: 'QC Check', dotClass: 'bg-amber-500' },
    { id: 'completed', vi: 'Hoàn tất', en: 'Completed', dotClass: 'bg-emerald-600' },
    { id: 'cancelled', vi: 'Đã hủy', en: 'Cancelled', dotClass: 'bg-rose-500' },
  ];

  return (
    <div className="space-y-4">
      {/* Segmented Pipeline Tabs + Tool Actions */}
      <SubTabBar
        ariaLabel={bi('Lọc theo trạng thái đơn hàng', 'Filter orders by stage')}
        value={stageFilter}
        onChange={setStageFilter}
        compact
        items={stageTabs.map((st) => ({
          id: st.id,
          label: bi(st.vi, st.en),
          count: counts[st.id] ?? 0,
          dotClass: st.dotClass,
          highlightCount: (st.id === 'qc' || st.id === 'paid') && (counts[st.id] ?? 0) > 0,
        }))}
        rightSlot={
          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              size="xs"
              variant={openTool === 'batch' ? 'secondary' : 'ghost'}
              onClick={() => setOpenTool((t) => (t === 'batch' ? 'none' : 'batch'))}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              {bi('Gộp bàn', 'Batch Planner')}
            </Button>
            <Button
              type="button"
              size="xs"
              variant={openTool === 'sandbox' ? 'secondary' : 'ghost'}
              onClick={() => setOpenTool((t) => (t === 'sandbox' ? 'none' : 'sandbox'))}
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              {bi('G-code Sandbox', 'Sandbox')}
            </Button>
            <Button
              type="button"
              size="xs"
              variant={openTool === 'intake' ? 'secondary' : 'default'}
              onClick={() => setOpenTool((t) => (t === 'intake' ? 'none' : 'intake'))}
            >
              {openTool === 'intake' ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {bi('Tạo đơn STL', 'New STL Order')}
            </Button>
          </div>
        }
      />

      {/* Collapsible Tool Workspace */}
      {openTool !== 'none' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {openTool === 'intake'
                ? bi('Tạo đơn hàng & Báo giá STL', 'New STL Quote Order')
                : openTool === 'batch'
                  ? bi('Gộp bàn in tự động (Auto Batch Planner)', 'Auto Batch Planner')
                  : bi('Kiểm tra G-code Sandbox', 'G-code Plate Sandbox')}
            </span>
            <Button type="button" size="xs" variant="ghost" onClick={() => setOpenTool('none')}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {bi('Đóng công cụ', 'Close')}
            </Button>
          </div>
          {openTool === 'intake' && <StlDfmIntakePanel onOrderCreated={onChanged} onError={onError} />}
          {openTool === 'batch' && (
            <BatchPlannerPanel
              printers={printers}
              ordersSignature={orders.map((o) => `${o.id}:${o.status}`).join('|')}
              onApproved={onChanged}
              onError={onError}
            />
          )}
          {openTool === 'sandbox' && (
            <GcodePlateSandbox printers={printers} onEnqueued={onChanged} onError={onError} />
          )}
        </div>
      )}

      {/* Main Orders Table (Clean open hairline list) */}
      {filteredOrders.length === 0 ? (
        <CadEmptyState
          variant="order"
          title={bi('Không có đơn hàng nào ở trạng thái này', 'No orders in this stage')}
          description={
            stageFilter !== 'all'
              ? bi('Chọn tab "Tất cả" để xem toàn bộ danh sách đơn.', 'Select "All" to view all orders.')
              : bi(
                  'Bấm "Tạo đơn STL" để khởi tạo báo giá và đơn sản xuất mới.',
                  'Click "New STL Order" to create an order.',
                )
          }
          action={
            stageFilter === 'all' ? (
              <Button type="button" size="sm" onClick={() => setOpenTool('intake')}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {bi('Tạo đơn STL', 'New STL Order')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{bi('Mã đơn', 'Order')}</TableHead>
              <TableHead>{bi('Khách hàng', 'Customer')}</TableHead>
              <TableHead>{bi('File & Vật liệu', 'File & Material')}</TableHead>
              <TableHead>{bi('SL / Giá trị', 'Qty / Total')}</TableHead>
              <TableHead>{bi('Tiến độ', 'Progress')}</TableHead>
              <TableHead className="text-right">{bi('Bước tiếp theo', 'Next Step')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredOrders.map((order) => {
              const stageIdx = PIPELINE_STAGES.findIndex((s) => s.id === order.status);
              const busy = busyId === order.id;

              return (
                <TableRow key={order.id}>
                  <TableCell className="tabular">
                    <div className="font-mono text-xs font-semibold text-foreground">{order.orderCode}</div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{order.customerName}</div>
                    <div className="text-xs text-muted-foreground">{order.customerEmail}</div>
                  </TableCell>
                  <TableCell>
                    <div
                      className="max-w-[220px] truncate text-xs font-medium tabular text-foreground"
                      title={order.filename}
                    >
                      {order.filename}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      <span>{order.material.name}</span>
                      {order.presetCode && <Badge variant="outline">{order.presetCode}</Badge>}
                      {order.priority === 'express' && <Badge variant="warning">Express</Badge>}
                      {order.riskLevel === 'needs_review' && <Badge variant="destructive">DFM Review</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs tabular">
                    <div className="text-muted-foreground">
                      ×{order.quantity} · {order.estimatedGrams}g
                    </div>
                    <div className="font-semibold text-foreground">
                      {order.totalPriceVnd.toLocaleString('vi-VN')} ₫
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1.5">
                      <Badge variant={statusBadgeVariant(order.status)}>{statusLabel(order.status)}</Badge>
                      {order.status !== 'cancelled' && (
                        <div
                          className="flex items-center gap-1"
                          title={PIPELINE_STAGES.map((s) => bi(s.vi, s.en)).join(' → ')}
                        >
                          {PIPELINE_STAGES.map((st, idx) => (
                            <span
                              key={st.id}
                              className={cn(
                                'h-1.5 w-5 transition-colors',
                                idx <= stageIdx ? 'bg-primary' : 'bg-border/70',
                              )}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {order.riskLevel === 'needs_review' &&
                        (order.status === 'quoted' || order.status === 'paid') && (
                          <Button
                            type="button"
                            variant="warning"
                            size="xs"
                            disabled={busy}
                            onClick={() => void approveDfm(order.id)}
                          >
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            DFM OK
                          </Button>
                        )}

                      {order.status === 'quoted' && (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="xs"
                            disabled={busy}
                            onClick={() => void transition(order.id, 'paid')}
                          >
                            {bi('Xác nhận cọc', 'Mark Paid')}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            disabled={busy}
                            onClick={() => void transition(order.id, 'queued')}
                          >
                            {bi('Đưa hàng đợi', 'Queue')}
                          </Button>
                        </>
                      )}

                      {order.status === 'paid' && (
                        <Button
                          type="button"
                          size="xs"
                          disabled={busy}
                          onClick={() => void transition(order.id, 'queued')}
                        >
                          {bi('Đưa hàng đợi', 'Send to Queue')}
                        </Button>
                      )}

                      {order.status === 'queued' && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          disabled={busy}
                          onClick={() => void transition(order.id, 'printing')}
                        >
                          {bi('Bắt đầu in', 'Mark Printing')}
                        </Button>
                      )}

                      {order.status === 'printing' && (
                        <Button
                          type="button"
                          variant="warning"
                          size="xs"
                          disabled={busy}
                          onClick={() => void transition(order.id, 'qc')}
                        >
                          {bi('Chuyển QC', 'Move to QC')}
                        </Button>
                      )}

                      {order.status === 'qc' && (
                        <>
                          <Button
                            type="button"
                            size="xs"
                            disabled={busy}
                            onClick={() => void transition(order.id, 'completed')}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {bi('Đạt QC', 'Pass QC')}
                          </Button>
                          <Button
                            type="button"
                            variant="warning"
                            size="xs"
                            disabled={busy}
                            onClick={() => void transition(order.id, 'queued')}
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            {bi('In lại', 'Reprint')}
                          </Button>
                        </>
                      )}

                      {order.status === 'cancelled' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={busy}
                          onClick={() => void transition(order.id, 'quoted')}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          {bi('Mở lại', 'Reopen')}
                        </Button>
                      )}

                      {order.status !== 'completed' && order.status !== 'cancelled' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          disabled={busy}
                          aria-label={`${bi('Hủy đơn', 'Cancel order')} ${order.orderCode}`}
                          title={bi('Hủy đơn', 'Cancel order')}
                          onClick={() => void transition(order.id, 'cancelled')}
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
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
