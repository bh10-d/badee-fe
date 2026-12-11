import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { BrandBadge, getBrandVisual } from '@/components/ui/brand-badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState } from '@/components/ui/cad-blueprint';
import { AnalyticsSkeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { FarmAnalyticsResponse } from '@/types';

export function FarmAnalyticsPanel({ onError }: { onError: (msg: string) => void }) {
  const { bi } = useI18n();
  const [data, setData] = useState<FarmAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getFarmAnalytics();
      setData(res);
    } catch (err) {
      onErrorRef.current((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const s = data?.summary;
  const maxHours = Math.max(1, ...(data?.byPrinter.map((p) => p.printHours) ?? [1]));
  const maxMatRevenue = Math.max(1, ...(data?.byMaterial.map((m) => m.revenueVnd || m.totalGrams) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {bi(
            'Số liệu tổng hợp trực tiếp từ lịch sử lệnh in, đơn hàng sản xuất và tồn kho cuộn nhựa.',
            'Aggregated directly from print jobs, production orders, and filament inventory.',
          )}
        </p>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={loading}
          onClick={() => void loadAnalytics()}
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
          {bi('Làm mới', 'Refresh')}
        </Button>
      </div>

      {loading && !data ? (
        <AnalyticsSkeleton />
      ) : s ? (
        <>
          {/* Flat 5-Column Typographic KPI Strip */}
          <section
            aria-label={bi('Chỉ số vận hành chính', 'Key performance indicators')}
            className="grid grid-cols-2 gap-y-4 border-b border-border/75 pb-5 lg:grid-cols-5 lg:divide-x lg:divide-border/65"
          >
            <div className="pr-4 lg:pr-5">
              <div className="text-xs text-muted-foreground">
                {bi('Tổng giờ chạy máy', 'Total Print Hours')}
              </div>
              <div className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-[-0.03em] tabular">
                {s.totalPrintHours}h
              </div>
              <div className="mt-1.5 text-[11px] text-muted-foreground tabular">
                {s.totalPrints} {bi('lượt in đã ghi nhận', 'total jobs')}
              </div>
            </div>

            <div className="px-3 lg:px-5">
              <div className="text-xs text-muted-foreground">{bi('Tỉ lệ thành công', 'Success Rate')}</div>
              <div className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-[-0.03em] text-success tabular">
                {s.successRatePct}%
              </div>
              <div className="mt-2 space-y-1">
                <div className="flex h-1.5 w-full max-w-[140px] bg-border/60">
                  <div className="h-full bg-emerald-500" style={{ width: `${s.successRatePct}%` }} />
                  {s.failedPrints > 0 && (
                    <div
                      className="h-full bg-rose-500"
                      style={{ width: `${Math.max(2, 100 - s.successRatePct)}%` }}
                    />
                  )}
                </div>
                <div className="font-mono text-[11px] text-muted-foreground tabular">
                  {s.completedPrints} OK · {s.failedPrints} {bi('lỗi', 'failed')}
                </div>
              </div>
            </div>

            <div className="pr-4 lg:px-5">
              <div className="text-xs text-muted-foreground">{bi('Nhựa tiêu thụ', 'Filament Used')}</div>
              <div className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-[-0.03em] tabular">
                {(s.totalFilamentGrams / 1000).toFixed(2)} kg
              </div>
              <div className="mt-1.5 font-mono text-[11px] text-muted-foreground tabular">
                ~{s.estimatedMaterialCostVnd.toLocaleString('vi-VN')} ₫
              </div>
            </div>

            <div className="px-3 lg:px-5">
              <div className="text-xs text-muted-foreground">{bi('Doanh thu đơn hàng', 'Order Revenue')}</div>
              <div className="mt-1.5 font-mono text-[22px] font-semibold leading-none tracking-[-0.03em] tabular">
                {s.totalOrderRevenueVnd.toLocaleString('vi-VN')} ₫
              </div>
              <div className="mt-1.5 text-[11px] text-muted-foreground tabular">
                {s.totalOrders} {bi('đơn hợp lệ', 'active orders')}
              </div>
            </div>

            <div className="col-span-2 lg:col-span-1 lg:pl-5">
              <div className="text-xs text-muted-foreground">{bi('Kho cuộn nhựa', 'Spool Health')}</div>
              <div className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-[-0.03em] tabular">
                {s.activeSpoolsCount}
              </div>
              <div
                className={cn(
                  'mt-1.5 text-[11px] tabular',
                  s.lowSpoolsCount > 0 ? 'font-medium text-warning' : 'text-muted-foreground',
                )}
              >
                {s.lowSpoolsCount} {bi('cuộn sắp hết (<200g)', 'low stock (<200g)')}
              </div>
            </div>
          </section>

          {/* Open Two-Column Breakdown (Zero card walls) */}
          <div className="grid grid-cols-1 gap-8 xl:grid-cols-3">
            <section className="space-y-3 xl:col-span-2">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                {bi('Hiệu suất theo từng máy in', 'Per-Printer Utilization & Reliability')}
              </h2>
              {data.byPrinter.length === 0 ? (
                <CadEmptyState
                  variant="plate"
                  className="py-8"
                  title={bi('Chưa có dữ liệu máy in.', 'No printer data yet.')}
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{bi('Máy in', 'Printer')}</TableHead>
                      <TableHead>{bi('Giờ in', 'Hours')}</TableHead>
                      <TableHead>{bi('Lượt in (OK / Lỗi)', 'Jobs (OK / Fail)')}</TableHead>
                      <TableHead className="text-right">{bi('Nhựa tiêu thụ', 'Filament')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.byPrinter.map((p) => {
                      const barPct = Math.round((p.printHours / maxHours) * 100);
                      const done = p.completedPrints + p.failedPrints;
                      const rate = done > 0 ? Math.round((p.completedPrints / done) * 100) : 100;
                      const bv = getBrandVisual(p.brand);
                      return (
                        <TableRow key={p.printerId}>
                          <TableCell>
                            <div className="font-medium text-foreground">{p.name}</div>
                            <div className="mt-0.5">
                              <BrandBadge brand={p.brand} model={p.model} className="text-[11px]" />
                            </div>
                          </TableCell>
                          <TableCell className="min-w-[180px] tabular">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-foreground">{p.printHours}h</span>
                              <span className="text-[11px] text-success">{rate}% OK</span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full bg-border/60">
                              <div
                                className={cn('h-full', bv.barClass)}
                                style={{
                                  width: `${Math.max(p.printHours > 0 ? 5 : 0, barPct)}%`,
                                }}
                              />
                            </div>
                          </TableCell>
                          <TableCell className="text-xs tabular">
                            <span className="font-medium text-success">{p.completedPrints}</span>
                            <span className="text-muted-foreground"> / </span>
                            <span
                              className={cn(
                                p.failedPrints > 0 ? 'font-medium text-destructive' : 'text-muted-foreground',
                              )}
                            >
                              {p.failedPrints}
                            </span>
                          </TableCell>
                          <TableCell className="text-right text-xs font-medium tabular text-foreground">
                            {p.filamentGrams.toFixed(1)} g
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                {bi('Doanh thu & Nhựa theo vật liệu', 'Breakdown by Material')}
              </h2>
              {data.byMaterial.length === 0 ? (
                <CadEmptyState
                  variant="spool"
                  className="py-8"
                  title={bi('Chưa có đơn hàng theo vật liệu nào.', 'No material breakdown data yet.')}
                />
              ) : (
                <div className="divide-y divide-border/60 border-t border-border/80">
                  {data.byMaterial.map((m) => {
                    const sharePct = Math.round(((m.revenueVnd || m.totalGrams) / maxMatRevenue) * 100);
                    return (
                      <div key={m.materialCode} className="space-y-2 py-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary">{m.materialCode}</Badge>
                            <span className="text-muted-foreground tabular">
                              {m.ordersCount} {bi('đơn', 'orders')} · {m.totalGrams}g
                            </span>
                          </div>
                          <span className="shrink-0 font-medium text-foreground tabular">
                            {m.revenueVnd.toLocaleString('vi-VN')} ₫
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-border/60">
                          <div className="h-full bg-primary" style={{ width: `${Math.max(4, sharePct)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      ) : (
        <div className="py-12 text-center text-sm text-muted-foreground">
          {bi('Không thể tải dữ liệu thống kê.', 'Unable to load analytics data.')}
        </div>
      )}
    </div>
  );
}
