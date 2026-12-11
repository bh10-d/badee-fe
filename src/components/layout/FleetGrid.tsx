import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Droplets,
  Flame,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Thermometer,
  Video,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '@/api';
import type { FleetStatusFilter } from '@/components/layout/FleetKpiStrip';
import { Badge } from '@/components/ui/badge';
import { BrandBadge, getBrandVisual } from '@/components/ui/brand-badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState, MiniBuildPlateSchematic, ThermalScaleBar } from '@/components/ui/cad-blueprint';
import { Input } from '@/components/ui/input';
import { FleetGridSkeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { PrinterRecord } from '@/types';

interface Props {
  printers: PrinterRecord[];
  loading: boolean;
  isStaff: boolean;
  statusFilter: FleetStatusFilter;
  onClearStatusFilter: () => void;
  onAddPrinter: () => void;
  onSelectPrinter: (printerId: string) => void;
  onRefresh: () => void;
}

function formatRuntime(sec: number): string {
  if (sec <= 0) return '0m';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatEta(updatedAt: number | undefined, remainingSec: number | null | undefined): string | null {
  if (!remainingSec || remainingSec <= 0) return null;
  const eta = new Date((updatedAt ?? Date.now()) + remainingSec * 1000);
  const hh = String(eta.getHours()).padStart(2, '0');
  const mm = String(eta.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function FilamentSlotDot({
  title,
  colorHex,
  active,
  empty,
}: {
  title: string;
  colorHex: string;
  active: boolean;
  empty?: boolean;
}) {
  if (active) {
    return (
      <span
        title={title}
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-[1.5px] border-primary p-[2px]"
      >
        <span
          className="h-full w-full rounded-full ring-1 ring-inset ring-black/12 dark:ring-white/20"
          style={{ backgroundColor: colorHex }}
        />
      </span>
    );
  }
  return (
    <span
      title={title}
      className={cn(
        'h-3 w-3 shrink-0 rounded-full ring-1 ring-inset ring-black/15 dark:ring-white/20',
        empty && 'opacity-30',
      )}
      style={{ backgroundColor: colorHex }}
    />
  );
}

export function FleetGrid({
  printers,
  loading,
  isStaff,
  statusFilter,
  onClearStatusFilter,
  onAddPrinter,
  onSelectPrinter,
  onRefresh,
}: Props) {
  const { bi } = useI18n();
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() =>
    localStorage.getItem('badee-fleet-view') === 'list' ? 'list' : 'grid',
  );
  const [clearingId, setClearingId] = useState<string | null>(null);

  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const p of printers) set.add(p.brand);
    return Array.from(set).sort();
  }, [printers]);

  const filteredPrinters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return printers.filter((p) => {
      if (brandFilter !== 'all' && p.brand !== brandFilter) return false;
      const work = p.live?.workState ?? 'offline';
      const active = work === 'printing' || work === 'paused' || work === 'busy';
      if (statusFilter === 'printing' && work !== 'printing') return false;
      if (statusFilter === 'bed_dirty' && (active || p.bedStatus === 'clean')) return false;
      if (statusFilter === 'alerts') {
        const hasFault =
          work === 'error' ||
          work === 'estop' ||
          (p.live?.hmsAlerts?.some((a) => a.severity === 'error' || a.severity === 'warn') ?? false);
        if (!hasFault) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.ip.toLowerCase().includes(q) ||
        (p.live?.print?.filename?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [printers, search, brandFilter, statusFilter]);

  const switchViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem('badee-fleet-view', mode);
    } catch {
      /* ignore storage errors */
    }
  };

  const handleConfirmBedClear = async (id: string) => {
    setClearingId(id);
    try {
      await api.confirmBedClear(id);
      onRefresh();
    } finally {
      setClearingId(null);
    }
  };

  const modeLabel = (mode: PrinterRecord['mode']) => {
    if (mode === 'pool') return bi('Pool xưởng', 'Farm pool');
    if (mode === 'rental') return bi('Cho thuê', 'Rental');
    return bi('Bảo trì', 'Maintenance');
  };

  if (loading) {
    return <FleetGridSkeleton viewMode={viewMode} />;
  }

  if (printers.length === 0) {
    return (
      <CadEmptyState
        variant="plate"
        className="py-16"
        title={
          isStaff
            ? bi('Chưa có máy in nào trong xưởng', 'No printers registered yet')
            : bi('Bạn chưa có phiên thuê máy in nào', 'No active printer rentals')
        }
        description={
          isStaff
            ? bi(
                'Thêm máy Elegoo, Anycubic hoặc Bambu Lab qua LAN để bắt đầu giám sát nhiệt độ, camera và hàng đợi in.',
                'Add an Elegoo, Anycubic, or Bambu Lab printer over LAN to start monitoring telemetry, camera feeds, and print jobs.',
              )
            : bi(
                'Khi quản trị viên cấp phiên thuê, máy in được gán sẽ xuất hiện trực tiếp tại đây.',
                'Assigned printers will appear here once an operator starts your rental session.',
              )
        }
        action={
          isStaff ? (
            <Button type="button" size="sm" onClick={onAddPrinter}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {bi('Thêm máy in đầu tiên', 'Add first printer')}
            </Button>
          ) : undefined
        }
      />
    );
  }

  const hasFilters = Boolean(search.trim()) || brandFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="space-y-4">
      {/* Clean Borderless Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={bi('Tìm tên máy, IP, file đang in…', 'Search printer, IP, job…')}
              aria-label={bi('Tìm kiếm máy in', 'Search printers')}
              className="h-8 pl-8 pr-7 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={bi('Xóa tìm kiếm', 'Clear search')}
                className="absolute right-1.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>

          {brands.length > 1 && (
            <fieldset
              aria-label={bi('Lọc theo hãng máy', 'Filter by brand')}
              className="m-0 flex flex-wrap items-center gap-1 border-0 p-0"
            >
              <button
                type="button"
                onClick={() => setBrandFilter('all')}
                className={cn(
                  'h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer',
                  brandFilter === 'all'
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )}
              >
                {bi('Tất cả', 'All')}
              </button>
              {brands.map((b) => {
                const bv = getBrandVisual(b);
                const active = brandFilter === b;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBrandFilter(b)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer',
                      active
                        ? 'bg-accent text-foreground'
                        : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 rounded-full', bv.dotClass)} aria-hidden="true" />
                    <span>{bv.label}</span>
                  </button>
                );
              })}
            </fieldset>
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setBrandFilter('all');
                onClearStatusFilter();
              }}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {bi('Xóa lọc', 'Reset')}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground tabular">
            {filteredPrinters.length}/{printers.length} {bi('máy', 'printers')}
          </span>
          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              aria-pressed={viewMode === 'grid'}
              aria-label={bi('Dạng thẻ', 'Card grid view')}
              title={bi('Dạng thẻ', 'Card grid')}
              onClick={() => switchViewMode('grid')}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer',
                viewMode === 'grid'
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              aria-label={bi('Dạng bảng gọn', 'Compact list view')}
              title={bi('Dạng bảng gọn', 'Compact list')}
              onClick={() => switchViewMode('list')}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer',
                viewMode === 'list'
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {filteredPrinters.length === 0 ? (
        <CadEmptyState
          variant="plate"
          title={bi('Không có máy in nào khớp bộ lọc hiện tại.', 'No printers match the current filter.')}
          action={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('');
                setBrandFilter('all');
                onClearStatusFilter();
              }}
            >
              {bi('Hiển thị toàn bộ máy', 'Show all printers')}
            </Button>
          }
        />
      ) : viewMode === 'list' ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{bi('Máy in', 'Printer')}</TableHead>
              <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
              <TableHead>{bi('Lệnh hiện tại', 'Current Job')}</TableHead>
              <TableHead>{bi('Nhiệt độ', 'Temps')}</TableHead>
              <TableHead>{bi('Nhựa nạp', 'Filaments')}</TableHead>
              <TableHead className="text-right">{bi('Thao tác', 'Action')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredPrinters.map((p) => {
              const work = p.live?.workState ?? 'offline';
              const isActivePrint = work === 'printing' || work === 'paused' || work === 'busy';
              const isBedDirty = !isActivePrint && p.bedStatus !== 'clean';
              const rawProgress = p.live?.print?.progress ?? 0;
              const layerProgress =
                p.live?.print?.currentLayer != null &&
                p.live?.print?.totalLayers != null &&
                p.live.print.totalLayers > 0
                  ? Math.round((p.live.print.currentLayer / p.live.print.totalLayers) * 100)
                  : 0;
              const progress = Math.min(100, rawProgress > 0 ? rawProgress : layerProgress);
              const etaStr = formatEta(p.live?.updatedAt, p.live?.print?.remainingSec);
              const badgeVariant = !p.isEnabled
                ? 'secondary'
                : work === 'printing'
                  ? 'success'
                  : work === 'error' || work === 'estop'
                    ? 'destructive'
                    : isBedDirty
                      ? 'warning'
                      : 'secondary';
              const slots = p.live?.filamentSlots ?? [];

              return (
                <TableRow key={p.id} className={cn(!p.isEnabled && 'opacity-60')}>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{p.name}</span>
                      <BrandBadge brand={p.brand} model={p.model} />
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground tabular">
                      {p.ip} · {modeLabel(p.mode)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={badgeVariant}>
                        {!p.isEnabled
                          ? bi('Đang tắt', 'Excluded')
                          : isBedDirty
                            ? bi('Chờ dọn bàn', 'Bed dirty')
                            : (p.live?.statusText ?? 'Offline')}
                      </Badge>
                      {p.live?.hmsAlerts && p.live.hmsAlerts.length > 0 && (
                        <Badge
                          variant="destructive"
                          title={p.live.hmsAlerts.map((a) => a.message).join('\n')}
                        >
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {p.live.hmsAlerts.length}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[260px]">
                    {isActivePrint ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-foreground">
                            {p.live?.print?.filename || bi('Đang chạy lệnh', 'Printing')}
                          </span>
                          <span className="shrink-0 font-semibold text-primary tabular">
                            {progress}%{etaStr ? ` · ${etaStr}` : ''}
                          </span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full bg-primary transition-[width] duration-300"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {isBedDirty
                          ? bi('Cần dọn bàn in', 'Needs bed clear')
                          : bi('Sẵn sàng nhận lệnh', 'Ready')}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs tabular whitespace-nowrap">
                    <span className="font-medium text-foreground">
                      {p.live?.temperatures.nozzle.actual ?? 0}°
                    </span>
                    <span className="text-muted-foreground">
                      /{p.live?.temperatures.nozzle.target ?? 0}° ·{' '}
                    </span>
                    <span className="font-medium text-foreground">
                      {p.live?.temperatures.bed.actual ?? 0}°
                    </span>
                    <span className="text-muted-foreground">/{p.live?.temperatures.bed.target ?? 0}°C</span>
                  </TableCell>
                  <TableCell>
                    {slots.length > 0 ? (
                      <div className="flex items-center gap-1.5">
                        {slots.slice(0, 6).map((s) => (
                          <FilamentSlotDot
                            key={s.slot}
                            title={`${s.label ?? `S${s.slot}`}: ${s.material}`}
                            colorHex={s.colorHex}
                            active={s.status === 'active'}
                            empty={s.material.toLowerCase() === 'empty'}
                          />
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">--</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {isStaff && isBedDirty && (
                        <Button
                          type="button"
                          variant="warning"
                          size="xs"
                          disabled={clearingId === p.id}
                          onClick={() => void handleConfirmBedClear(p.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {bi('Dọn bàn', 'Clear')}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="text-foreground"
                        onClick={() => onSelectPrinter(p.id)}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                        {bi('Điều khiển', 'Console')}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        <section
          className={cn(
            'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3',
            filteredPrinters.length >= 4 && '2xl:grid-cols-4',
          )}
          aria-label={bi('Danh sách máy in', 'Printer fleet')}
        >
          {filteredPrinters.map((p) => {
            const work = p.live?.workState ?? 'offline';
            const isConnected = p.live?.connectionState === 'connected';
            const isActivePrint = work === 'printing' || work === 'paused' || work === 'busy';
            const isBedDirty = !isActivePrint && p.bedStatus !== 'clean';
            const isFault = work === 'error' || work === 'estop';

            const nozzleActual = p.live?.temperatures.nozzle.actual ?? 0;
            const nozzleTarget = p.live?.temperatures.nozzle.target ?? 0;
            const bedActual = p.live?.temperatures.bed.actual ?? 0;
            const bedTarget = p.live?.temperatures.bed.target ?? 0;
            const maxNozzle = p.specs?.thermalLimits.maxNozzleTemp ?? 300;
            const maxBed = p.specs?.thermalLimits.maxBedTemp ?? 110;

            const statusDotClass = !p.isEnabled
              ? 'bg-muted-foreground/35'
              : isFault
                ? 'bg-rose-500'
                : work === 'printing'
                  ? 'bg-emerald-500'
                  : isBedDirty
                    ? 'bg-amber-500'
                    : isConnected
                      ? 'bg-emerald-500'
                      : 'bg-muted-foreground/40';

            const badgeVariant = !p.isEnabled
              ? 'secondary'
              : work === 'printing'
                ? 'success'
                : isFault
                  ? 'destructive'
                  : isBedDirty
                    ? 'warning'
                    : 'secondary';

            const rawProgress = p.live?.print?.progress ?? 0;
            const layerProgress =
              p.live?.print?.currentLayer != null &&
              p.live?.print?.totalLayers != null &&
              p.live.print.totalLayers > 0
                ? Math.round((p.live.print.currentLayer / p.live.print.totalLayers) * 100)
                : 0;
            const progress = Math.min(100, rawProgress > 0 ? rawProgress : layerProgress);
            const etaStr = formatEta(p.live?.updatedAt, p.live?.print?.remainingSec);
            const slots = p.live?.filamentSlots ?? [];
            const rack = p.live?.filamentRack;
            const thumb = p.live?.print?.thumbnailDataUrl;
            const specs = p.specs;

            const statusText = !p.isEnabled
              ? bi('Đang tắt', 'Excluded')
              : isBedDirty
                ? bi('Chờ dọn bàn', 'Bed dirty')
                : (p.live?.statusText ?? 'Offline');

            return (
              <article
                key={p.id}
                className={cn(
                  'group flex flex-col justify-between rounded-lg border border-border/80 bg-card p-5 transition-colors duration-150 hover:border-border-strong',
                  !p.isEnabled && 'opacity-65',
                )}
              >
                <div className="space-y-4">
                  {/* Architectural Header — sharp tracking, crisp 2-line rhythm */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'h-2 w-2 shrink-0 rounded-full',
                            statusDotClass,
                            work === 'printing' && 'motion-safe:animate-pulse',
                          )}
                          aria-hidden="true"
                        />
                        <h2 className="truncate text-[15px] font-semibold tracking-[-0.02em] text-foreground">
                          {p.name}
                        </h2>
                      </div>
                      <div className="mt-1 flex items-center gap-2 overflow-hidden text-[11px] text-muted-foreground">
                        <BrandBadge brand={p.brand} model={p.model} className="shrink-0 text-[11px]" />
                        <span className="truncate font-mono tabular opacity-80">{p.ip}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {p.live?.hmsAlerts && p.live.hmsAlerts.length > 0 && (
                        <Badge
                          variant={
                            p.live.hmsAlerts.some((a) => a.severity === 'error') ? 'destructive' : 'warning'
                          }
                          title={p.live.hmsAlerts.map((a) => `${a.code}: ${a.message}`).join('\n')}
                        >
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {p.live.hmsAlerts.length}
                        </Badge>
                      )}
                      <Badge variant={badgeVariant} title={statusText} className="max-w-[165px] truncate">
                        <span className="truncate">{statusText}</span>
                      </Badge>
                    </div>
                  </div>

                  {/* CAD Build-Plate Stage — isometric vector schematic or live thumbnail */}
                  <div className="flex items-center gap-3.5 border-y border-border/55 py-3">
                    {isActivePrint && thumb ? (
                      <img
                        src={thumb}
                        alt={p.live?.print?.filename ?? 'Print preview'}
                        width={68}
                        height={48}
                        className="h-[48px] w-[68px] shrink-0 rounded border border-border/60 bg-muted object-cover"
                      />
                    ) : (
                      <MiniBuildPlateSchematic
                        active={isActivePrint}
                        online={isConnected}
                        dirty={isBedDirty}
                        progress={progress}
                      />
                    )}

                    {isActivePrint ? (
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-foreground">
                            {p.live?.print?.filename || bi('Đang chạy lệnh in', 'Active job')}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-primary tabular">
                            {progress}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-border/60">
                          <div
                            className="h-full bg-primary transition-[width] duration-300"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular">
                          <span>
                            {p.live?.print?.currentLayer != null && p.live?.print?.totalLayers
                              ? `L${p.live.print.currentLayer}/${p.live.print.totalLayers}`
                              : bi('Đang in', 'Printing')}
                          </span>
                          <span>{etaStr ? `ETA ${etaStr}` : '--'}</span>
                        </div>
                      </div>
                    ) : isBedDirty ? (
                      <div className="flex min-w-0 flex-1 items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-amber-700 dark:text-amber-300">
                            {bi('Bàn in chờ dọn', 'Bed clear required')}
                          </div>
                          <div className="truncate text-[11px] text-muted-foreground">
                            {bi('Xác nhận đã lấy mẫu để in tiếp', 'Confirm plate is clear')}
                          </div>
                        </div>
                        {isStaff && (
                          <Button
                            type="button"
                            variant="warning"
                            size="xs"
                            disabled={clearingId === p.id}
                            onClick={() => void handleConfirmBedClear(p.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {bi('Đã dọn', 'Clear')}
                          </Button>
                        )}
                      </div>
                    ) : (
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="truncate text-xs font-medium text-foreground/85">
                          {!p.isEnabled
                            ? bi('Tạm ngưng khỏi hàng đợi', 'Excluded from pool')
                            : isConnected
                              ? bi('Sẵn sàng nhận lệnh in', 'Ready for next print')
                              : bi('Mất kết nối LAN', 'Unreachable on LAN')}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] text-muted-foreground tabular">
                          {specs && (
                            <span>
                              {specs.buildVolumeMm.x}×{specs.buildVolumeMm.y}×{specs.buildVolumeMm.z}mm
                            </span>
                          )}
                          {p.live?.camera.available && (
                            <span className="inline-flex items-center gap-1 font-sans text-emerald-600 dark:text-emerald-400">
                              <Video className="h-3 w-3" aria-hidden="true" />
                              CAM
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Calibrated CAD Thermal Scales with Setpoint Notches */}
                  <div className="grid grid-cols-2 gap-4">
                    <ThermalScaleBar
                      icon={
                        <Flame
                          className={cn(
                            'h-3 w-3',
                            nozzleActual >= 60 ? 'text-orange-500' : 'text-muted-foreground/60',
                          )}
                          aria-hidden="true"
                        />
                      }
                      label={bi('Đầu phun', 'Nozzle')}
                      actual={nozzleActual}
                      target={nozzleTarget}
                      max={maxNozzle}
                      hotThreshold={170}
                    />
                    <ThermalScaleBar
                      icon={
                        <Thermometer
                          className={cn(
                            'h-3 w-3',
                            bedActual >= 45 ? 'text-amber-500' : 'text-muted-foreground/60',
                          )}
                          aria-hidden="true"
                        />
                      }
                      label={bi('Bàn nhiệt', 'Hotbed')}
                      actual={bedActual}
                      target={bedTarget}
                      max={maxBed}
                      hotThreshold={55}
                    />
                  </div>

                  {/* Clean Bare Filament Dots (Zero mini-boxes, zero ring clipping) */}
                  {slots.length > 0 && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <div className="flex shrink-0 items-center gap-1.5">
                          {slots.slice(0, 8).map((s) => (
                            <FilamentSlotDot
                              key={s.slot}
                              title={`${s.label ?? `Bay ${s.slot}`}: ${s.material}`}
                              colorHex={s.colorHex}
                              active={s.status === 'active'}
                              empty={s.material.toLowerCase() === 'empty'}
                            />
                          ))}
                        </div>
                        <span className="min-w-0 truncate text-[11px] text-muted-foreground/85 tabular">
                          {(() => {
                            const loaded = slots.filter((s) => s.material.toLowerCase() !== 'empty');
                            if (loaded.length === 0) return bi('Chưa nạp nhựa', 'No spools');
                            const mats = Array.from(new Set(loaded.map((s) => s.material)));
                            return `${loaded.length}/${slots.length} · ${mats.slice(0, 2).join(', ')}`;
                          })()}
                        </span>
                      </div>
                      {rack?.humidityPct != null && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] tabular">
                          <Droplets className="h-3 w-3 text-sky-500" aria-hidden="true" />
                          {rack.humidityPct}%
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Whisper Hairline Footer */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/55 pt-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground tabular">
                    <span>{modeLabel(p.mode)}</span>
                    <span>·</span>
                    <span>
                      {formatRuntime(p.totalPrintSeconds ?? 0)} ({p.totalPrintsCount ?? 0})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectPrinter(p.id)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground/85 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                  >
                    <span>{bi('Điều khiển', 'Console')}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
