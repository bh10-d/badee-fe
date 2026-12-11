import { Skeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type FleetStatusFilter = 'all' | 'printing' | 'bed_dirty' | 'alerts';

interface Props {
  online: number;
  total: number;
  printing: number;
  awaitingBed: number;
  alerts: number;
  loading?: boolean;
  activeFilter: FleetStatusFilter;
  onSelectFilter: (filter: FleetStatusFilter) => void;
}

/**
 * Flat borderless Linear/Vercel-style typographic KPI band.
 * Separates metrics with whisper hairlines + active bottom underline — zero floating KPI boxes.
 */
export function FleetKpiStrip({
  online,
  total,
  printing,
  awaitingBed,
  alerts,
  loading = false,
  activeFilter,
  onSelectFilter,
}: Props) {
  const { bi } = useI18n();
  const safeTotal = Math.max(1, total);

  const items: Array<{
    id: FleetStatusFilter;
    label: string;
    value: string;
    sub: string;
    dotClass: string;
    valueClass?: string;
    hint: string;
  }> = [
    {
      id: 'all',
      label: bi('Máy trực tuyến', 'Printers Online'),
      value: `${online}/${total}`,
      sub:
        total > 0
          ? `${Math.round((online / safeTotal) * 100)}% ${bi('kết nối LAN', 'LAN connected')}`
          : bi('Chưa có thiết bị', 'No devices yet'),
      dotClass: online > 0 ? 'bg-emerald-500' : 'bg-muted-foreground/40',
      hint: bi('Hiện toàn bộ máy trong xưởng', 'Show all printers'),
    },
    {
      id: 'printing',
      label: bi('Đang in', 'Printing Now'),
      value: String(printing),
      sub:
        printing > 0
          ? `${Math.round((printing / safeTotal) * 100)}% ${bi('công suất xưởng', 'utilization')}`
          : bi('Chưa có máy đang chạy', 'Idle floor'),
      dotClass: printing > 0 ? 'bg-primary' : 'bg-muted-foreground/35',
      valueClass: printing > 0 ? 'text-primary' : undefined,
      hint: bi('Lọc các máy đang chạy lệnh in', 'Filter actively printing machines'),
    },
    {
      id: 'bed_dirty',
      label: bi('Chờ dọn bàn', 'Awaiting Bed Clear'),
      value: String(awaitingBed),
      sub:
        awaitingBed > 0
          ? bi('Cần xác nhận bàn sạch', 'Needs bed clear')
          : bi('Tất cả bàn đều sạch', 'All idle beds clean'),
      dotClass: awaitingBed > 0 ? 'bg-amber-500' : 'bg-muted-foreground/35',
      valueClass: awaitingBed > 0 ? 'text-warning' : undefined,
      hint: bi('Lọc các máy cần dọn bàn in', 'Filter printers awaiting bed clear'),
    },
    {
      id: 'alerts',
      label: bi('Cảnh báo lỗi', 'Active Alerts'),
      value: String(alerts),
      sub:
        alerts > 0
          ? bi('Phát hiện lỗi / HMS', 'Fault or HMS alert')
          : bi('Hệ thống ổn định', 'All systems nominal'),
      dotClass: alerts > 0 ? 'bg-rose-500' : 'bg-muted-foreground/35',
      valueClass: alerts > 0 ? 'text-destructive' : undefined,
      hint: bi('Lọc các máy có lỗi hoặc cảnh báo HMS', 'Filter printers with faults or HMS alerts'),
    },
  ];

  return (
    <section
      className="grid grid-cols-2 border-b border-border/75 lg:grid-cols-4 lg:divide-x lg:divide-border/65"
      aria-label={bi('Tổng quan trạng thái xưởng', 'Fleet summary filters')}
    >
      {items.map((item, idx) => {
        const selected = activeFilter === item.id;
        return (
          <button
            key={item.id}
            type="button"
            title={item.hint}
            aria-pressed={selected}
            onClick={() => onSelectFilter(selected && item.id !== 'all' ? 'all' : item.id)}
            className={cn(
              'group relative flex flex-col items-start pb-4 pt-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
              idx === 0 ? 'pr-4 lg:pr-6' : 'px-3 lg:px-6',
              selected ? 'text-foreground' : 'hover:bg-muted/40',
            )}
          >
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', item.dotClass)} aria-hidden="true" />
              <span className={cn(selected && 'font-medium text-foreground')}>{item.label}</span>
            </div>
            {loading ? (
              <>
                <Skeleton className="mt-2 h-6 w-14" />
                <Skeleton className="mt-2 h-3 w-24" />
              </>
            ) : (
              <>
                <div
                  className={cn(
                    'mt-1.5 font-mono text-[26px] font-semibold leading-none tracking-[-0.03em] tabular',
                    item.valueClass ?? 'text-foreground',
                  )}
                >
                  {item.value}
                </div>
                <div className="mt-1.5 truncate text-[11px] text-muted-foreground/85">{item.sub}</div>
              </>
            )}
            {selected && (
              <span
                aria-hidden="true"
                className={cn(
                  'pointer-events-none absolute bottom-0 h-[2px] rounded-full bg-foreground',
                  idx === 0 ? 'left-0 right-4 lg:right-6' : 'inset-x-3 lg:inset-x-6',
                )}
              />
            )}
          </button>
        );
      })}
    </section>
  );
}
