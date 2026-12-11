import { AlertTriangle, LayoutGrid, List, Plus, RefreshCw, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState } from '@/components/ui/cad-blueprint';
import { Input, Label, Select } from '@/components/ui/input';
import { SpoolRackSkeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { FilamentSpoolRecord, PrinterRecord } from '@/types';

const MATERIALS = ['PLA', 'PLA+', 'PETG', 'ABS', 'ASA', 'TPU', 'PA-CF', 'PETG-CF'] as const;

function SpoolGaugeSvg({ colorHex, pct }: { colorHex: string; pct: number }) {
  const r = 21;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const dashOffset = circ * (1 - clamped / 100);
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(colorHex) ? colorHex : '#2f81f7';

  return (
    <div className="relative flex h-13 w-13 shrink-0 items-center justify-center">
      <svg width="52" height="52" viewBox="0 0 52 52" className="-rotate-90" aria-hidden="true">
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          className="text-muted"
        />
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke={safeColor}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-semibold text-foreground tabular-nums">
        {clamped}%
      </span>
    </div>
  );
}

export function FilamentSpoolsPanel({
  printers,
  onError,
}: {
  printers: PrinterRecord[];
  onError: (msg: string) => void;
}) {
  const { bi } = useI18n();
  const [spools, setSpools] = useState<FilamentSpoolRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [search, setSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'rack' | 'table'>(() =>
    localStorage.getItem('badee-spools-view') === 'table' ? 'table' : 'rack',
  );

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('Bambu Lab');
  const [materialCode, setMaterialCode] = useState('PLA');
  const [colorHex, setColorHex] = useState('#1677FF');
  const [initialGrams, setInitialGrams] = useState('1000');
  const [remainingGrams, setRemainingGrams] = useState('1000');
  const [costVndPerKg, setCostVndPerKg] = useState('350000');
  const [assignedPrinterId, setAssignedPrinterId] = useState('');
  const [assignedSlot, setAssignedSlot] = useState('0');
  const [notes, setNotes] = useState('');

  const loadSpools = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.getSpools();
      setSpools(list);
    } catch (err) {
      onErrorRef.current((err as Error).message);
    } finally {
      setLoading(false);
      setInitialLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadSpools();
  }, [loadSpools]);

  const switchView = (next: 'rack' | 'table') => {
    setViewMode(next);
    try {
      localStorage.setItem('badee-spools-view', next);
    } catch {
      /* ignore */
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusyId('create');
    try {
      const initG = Math.max(50, Number(initialGrams) || 1000);
      const remG = Math.max(0, Number(remainingGrams) || initG);
      await api.createSpool({
        name: name.trim(),
        brand: brand.trim(),
        materialCode,
        colorHex,
        initialGrams: initG,
        remainingGrams: remG,
        costVndPerKg: Math.max(0, Math.round(Number(costVndPerKg) || 350000)),
        assignedPrinterId: assignedPrinterId || null,
        assignedSlot: assignedPrinterId ? Math.max(0, Math.min(15, Number(assignedSlot) || 0)) : null,
        notes: notes.trim() || null,
      });
      setName('');
      setNotes('');
      setShowAdd(false);
      await loadSpools();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdate = async (id: string, patch: Partial<FilamentSpoolRecord>) => {
    setBusyId(id);
    try {
      await api.updateSpool(id, patch);
      await loadSpools();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await api.deleteSpool(id);
      await loadSpools();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const availableMaterials = useMemo(() => {
    const set = new Set<string>();
    for (const sp of spools) set.add(sp.materialCode);
    return Array.from(set).sort();
  }, [spools]);

  const filteredSpools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return spools.filter((sp) => {
      if (materialFilter !== 'all' && sp.materialCode !== materialFilter) return false;
      if (!q) return true;
      return (
        sp.name.toLowerCase().includes(q) ||
        (sp.brand?.toLowerCase().includes(q) ?? false) ||
        sp.materialCode.toLowerCase().includes(q) ||
        (sp.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [spools, search, materialFilter]);

  const totalRemainingGrams = spools.reduce((s, sp) => s + sp.remainingGrams, 0);
  const lowSpools = spools.filter((sp) => sp.remainingGrams > 0 && sp.remainingGrams < 200);
  const emptySpools = spools.filter((sp) => sp.remainingGrams <= 0);
  const totalValueVnd = spools.reduce(
    (s, sp) => s + Math.round((sp.remainingGrams / 1000) * sp.costVndPerKg),
    0,
  );

  return (
    <div className="space-y-5">
      {/* Flat Typographic KPI Band (Zero floating boxes) */}
      <section
        aria-label={bi('Tổng quan kho nhựa', 'Spool inventory summary')}
        className="grid grid-cols-2 border-b border-border/75 pb-4 lg:grid-cols-4 lg:divide-x lg:divide-border/65"
      >
        <div className="pr-4 lg:pr-6">
          <div className="text-xs text-muted-foreground">{bi('Tổng số cuộn', 'Total Spools')}</div>
          <div className="mt-1.5 font-mono text-[26px] font-semibold leading-none tracking-[-0.03em] tabular">
            {spools.length}
          </div>
        </div>
        <div className="px-3 lg:px-6">
          <div className="text-xs text-muted-foreground">{bi('Nhựa tồn kho', 'Total Stock')}</div>
          <div className="mt-1.5 font-mono text-[26px] font-semibold leading-none tracking-[-0.03em] tabular">
            {(totalRemainingGrams / 1000).toFixed(2)} kg
          </div>
        </div>
        <div className="px-3 pt-3 lg:px-6 lg:pt-0">
          <div className="text-xs text-muted-foreground">{bi('Sắp hết (<200g) / Hết', 'Low / Empty')}</div>
          <div
            className={cn(
              'mt-1.5 font-mono text-[26px] font-semibold leading-none tracking-[-0.03em] tabular',
              lowSpools.length + emptySpools.length > 0 && 'text-warning',
            )}
          >
            {lowSpools.length} / {emptySpools.length}
          </div>
        </div>
        <div className="px-3 pt-3 lg:px-6 lg:pt-0">
          <div className="text-xs text-muted-foreground">{bi('Giá trị tồn kho', 'Est. Value')}</div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-[-0.03em] tabular">
            {totalValueVnd.toLocaleString('vi-VN')} ₫
          </div>
        </div>
      </section>

      {/* Borderless Filter & Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-60">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={bi('Tìm tên cuộn, hãng, ghi chú…', 'Search spool, brand, note…')}
              aria-label={bi('Tìm kiếm cuộn nhựa', 'Search spools')}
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

          {availableMaterials.length > 1 && (
            <fieldset
              aria-label={bi('Lọc theo vật liệu', 'Filter by material')}
              className="m-0 flex flex-wrap items-center gap-1 border-0 p-0"
            >
              <button
                type="button"
                onClick={() => setMaterialFilter('all')}
                className={cn(
                  'h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer',
                  materialFilter === 'all'
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )}
              >
                {bi('Tất cả', 'All')}
              </button>
              {availableMaterials.map((mat) => (
                <button
                  key={mat}
                  type="button"
                  onClick={() => setMaterialFilter(mat)}
                  className={cn(
                    'h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer',
                    materialFilter === mat
                      ? 'bg-accent text-foreground'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  {mat}
                </button>
              ))}
            </fieldset>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              aria-pressed={viewMode === 'rack'}
              aria-label={bi('Dạng kệ màu trực quan', 'Visual spool rack')}
              title={bi('Dạng kệ màu', 'Visual rack')}
              onClick={() => switchView('rack')}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer',
                viewMode === 'rack'
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'table'}
              aria-label={bi('Dạng bảng', 'Table view')}
              title={bi('Dạng bảng', 'Table view')}
              onClick={() => switchView('table')}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer',
                viewMode === 'table'
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={loading}
            onClick={() => void loadSpools()}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
            {bi('Làm mới', 'Refresh')}
          </Button>
          <Button type="button" size="sm" onClick={() => setShowAdd((v) => !v)}>
            {showAdd ? (
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {showAdd ? bi('Đóng', 'Close') : bi('Thêm cuộn nhựa', 'Add Spool')}
          </Button>
        </div>
      </div>

      {/* Collapsible Add Spool Form — flat hairline drafting band */}
      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 border-y border-border/75 bg-sidebar/45 px-4 py-4 md:grid-cols-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="spool-name">{bi('Tên cuộn nhựa *', 'Spool Name *')}</Label>
            <Input
              id="spool-name"
              className="h-8 text-xs"
              placeholder="PLA Matte Black #1…"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="spool-brand">{bi('Hãng', 'Brand')}</Label>
            <Input
              id="spool-brand"
              className="h-8 text-xs"
              placeholder="Bambu Lab / eSUN / Elegoo…"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="spool-material">{bi('Vật liệu', 'Material')}</Label>
              <Select
                id="spool-material"
                className="h-8 text-xs"
                value={materialCode}
                onChange={(e) => setMaterialCode(e.target.value)}
              >
                {MATERIALS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="spool-color">{bi('Màu', 'Color')}</Label>
              <div className="flex h-8 items-center gap-1.5 rounded-md border border-input bg-card px-2">
                <input
                  id="spool-color"
                  type="color"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value)}
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                />
                <span className="font-mono text-[11px] uppercase">{colorHex}</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="spool-init">{bi('Gốc (g)', 'Initial (g)')}</Label>
              <Input
                id="spool-init"
                type="number"
                min={50}
                max={25000}
                className="h-8 text-xs tabular"
                value={initialGrams}
                onChange={(e) => {
                  setInitialGrams(e.target.value);
                  setRemainingGrams(e.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="spool-rem">{bi('Còn lại (g)', 'Remaining (g)')}</Label>
              <Input
                id="spool-rem"
                type="number"
                min={0}
                max={25000}
                className="h-8 text-xs tabular"
                value={remainingGrams}
                onChange={(e) => setRemainingGrams(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="spool-cost">{bi('Giá nhập (VNĐ/kg)', 'Cost (VND/kg)')}</Label>
            <Input
              id="spool-cost"
              type="number"
              min={0}
              step={10000}
              className="h-8 text-xs tabular"
              value={costVndPerKg}
              onChange={(e) => setCostVndPerKg(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="spool-printer">{bi('Gắn lên máy in', 'Assigned Printer')}</Label>
            <Select
              id="spool-printer"
              className="h-8 text-xs"
              value={assignedPrinterId}
              onChange={(e) => setAssignedPrinterId(e.target.value)}
            >
              <option value="">{bi('Để trong kho', 'In Storage')}</option>
              {printers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="spool-slot">{bi('Khe AMS / ACE', 'AMS / ACE Slot')}</Label>
            <Select
              id="spool-slot"
              className="h-8 text-xs"
              disabled={!assignedPrinterId}
              value={assignedSlot}
              onChange={(e) => setAssignedSlot(e.target.value)}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((slotIdx) => (
                <option key={slotIdx} value={slotIdx}>
                  Slot #{slotIdx + 1}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="spool-notes">{bi('Ghi chú', 'Notes')}</Label>
              <Input
                id="spool-notes"
                className="h-8 text-xs"
                placeholder={bi('Kệ A2 / đã sấy…', 'Shelf A2 / dried…')}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm" disabled={busyId === 'create'}>
              {bi('Lưu', 'Save')}
            </Button>
          </div>
        </form>
      )}

      {/* Main Content: Visual Spool Rack OR Flat Table */}
      {!initialLoaded && loading && spools.length === 0 ? (
        <SpoolRackSkeleton viewMode={viewMode} />
      ) : filteredSpools.length === 0 ? (
        <CadEmptyState
          variant="spool"
          title={
            spools.length === 0
              ? bi('Chưa có cuộn nhựa nào trong kho', 'No filament spools registered yet')
              : bi('Không có cuộn nhựa nào khớp bộ lọc', 'No spools match your filter')
          }
          description={
            spools.length === 0
              ? bi(
                  'Bấm "Thêm cuộn nhựa" và gắn khe AMS/ACE để tự động trừ gram sau mỗi bản in.',
                  'Click "Add Spool" and assign an AMS/ACE slot for automatic post-print deduction.',
                )
              : bi('Thử đổi từ khóa hoặc chọn lại vật liệu.', 'Try adjusting your search or material filter.')
          }
          action={
            spools.length === 0 ? (
              <Button type="button" size="sm" onClick={() => setShowAdd(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {bi('Thêm cuộn nhựa', 'Add Spool')}
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === 'rack' ? (
        <div
          className={cn(
            'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3',
            filteredSpools.length >= 4 && '2xl:grid-cols-4',
          )}
        >
          {filteredSpools.map((sp) => {
            const pct =
              sp.initialGrams > 0
                ? Math.min(100, Math.round((sp.remainingGrams / sp.initialGrams) * 100))
                : 0;
            const isLow = sp.remainingGrams > 0 && sp.remainingGrams < 200;
            const isEmpty = sp.remainingGrams <= 0;
            const busy = busyId === sp.id;

            return (
              <article
                key={sp.id}
                className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-4 transition-colors hover:border-border-strong"
              >
                <div className="flex items-start gap-3.5">
                  <SpoolGaugeSvg colorHex={sp.colorHex} pct={pct} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate text-sm font-semibold text-foreground">{sp.name}</h3>
                      <Badge variant="secondary">{sp.materialCode}</Badge>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {sp.brand || '--'}
                      {sp.notes ? ` · ${sp.notes}` : ''}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs tabular">
                      <span className="font-medium text-foreground">
                        {sp.remainingGrams.toFixed(0)}g
                        <span className="font-normal text-muted-foreground">/{sp.initialGrams}g</span>
                      </span>
                      <span className="text-muted-foreground">
                        · {sp.costVndPerKg.toLocaleString('vi-VN')} ₫/kg
                      </span>
                    </div>
                    {(isLow || isEmpty) && (
                      <div
                        className={cn(
                          'inline-flex items-center gap-1 pt-0.5 text-[11px] font-medium',
                          isEmpty ? 'text-destructive' : 'text-warning',
                        )}
                      >
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {isEmpty
                          ? bi('Đã hết nhựa', 'Empty spool')
                          : bi('Sắp hết (<200g)', 'Low stock (<200g)')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/55 pt-3">
                  <div className="flex items-center gap-1.5">
                    <Select
                      className="h-7 w-36 text-xs"
                      disabled={busy}
                      aria-label={`${bi('Gắn máy cho cuộn', 'Assign printer for')} ${sp.name}`}
                      value={sp.assignedPrinterId ?? ''}
                      onChange={(e) =>
                        void handleUpdate(sp.id, {
                          assignedPrinterId: e.target.value || null,
                          assignedSlot: e.target.value ? (sp.assignedSlot ?? 0) : null,
                        })
                      }
                    >
                      <option value="">{bi('Trong kho', 'In Storage')}</option>
                      {printers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                    {sp.assignedPrinterId && (
                      <Select
                        className="h-7 w-16 text-xs tabular"
                        disabled={busy}
                        aria-label={`${bi('Chọn khe cho cuộn', 'Select slot for')} ${sp.name}`}
                        value={String(sp.assignedSlot ?? 0)}
                        onChange={(e) => void handleUpdate(sp.id, { assignedSlot: Number(e.target.value) })}
                      >
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((slotIdx) => (
                          <option key={slotIdx} value={slotIdx}>
                            #{slotIdx + 1}
                          </option>
                        ))}
                      </Select>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      disabled={busy || sp.remainingGrams <= 0}
                      title={bi('Trừ nhanh 50g thủ công', 'Manual deduct 50g')}
                      onClick={() =>
                        void handleUpdate(sp.id, {
                          remainingGrams: Math.max(0, Math.round((sp.remainingGrams - 50) * 10) / 10),
                        })
                      }
                    >
                      -50g
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      disabled={busy}
                      aria-label={`${bi('Nạp đầy lại cuộn', 'Refill spool')} ${sp.name}`}
                      title={bi('Thay cuộn mới (đầy lại 100%)', 'Refill to initial weight')}
                      onClick={() => void handleUpdate(sp.id, { remainingGrams: sp.initialGrams })}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      disabled={busy}
                      aria-label={`${bi('Xóa cuộn nhựa', 'Delete spool')} ${sp.name}`}
                      title={bi('Xóa cuộn nhựa', 'Delete spool')}
                      onClick={() => void handleDelete(sp.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{bi('Cuộn nhựa', 'Spool')}</TableHead>
              <TableHead>{bi('Vật liệu', 'Material')}</TableHead>
              <TableHead>{bi('Còn lại', 'Remaining')}</TableHead>
              <TableHead>{bi('Đơn giá', 'Cost / kg')}</TableHead>
              <TableHead>{bi('Gắn máy / Khe', 'Printer & Slot')}</TableHead>
              <TableHead className="text-right">{bi('Thao tác', 'Actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredSpools.map((sp) => {
              const pct =
                sp.initialGrams > 0
                  ? Math.min(100, Math.round((sp.remainingGrams / sp.initialGrams) * 100))
                  : 0;
              const isLow = sp.remainingGrams > 0 && sp.remainingGrams < 200;
              const isEmpty = sp.remainingGrams <= 0;
              const busy = busyId === sp.id;

              return (
                <TableRow key={sp.id}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                        style={{ backgroundColor: sp.colorHex }}
                        title={sp.colorHex}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="font-medium text-foreground">{sp.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {sp.brand || '--'}
                          {sp.notes ? ` · ${sp.notes}` : ''}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{sp.materialCode}</Badge>
                  </TableCell>
                  <TableCell className="min-w-[180px]">
                    <div className="flex items-center justify-between text-xs tabular">
                      <span className="font-medium text-foreground">
                        {sp.remainingGrams.toFixed(1)}g / {sp.initialGrams}g
                      </span>
                      <span
                        className={cn(
                          'text-[11px] font-medium',
                          isEmpty ? 'text-destructive' : isLow ? 'text-warning' : 'text-muted-foreground',
                        )}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isEmpty
                            ? 'var(--destructive)'
                            : isLow
                              ? 'var(--warning)'
                              : sp.colorHex,
                        }}
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-xs tabular whitespace-nowrap">
                    {sp.costVndPerKg.toLocaleString('vi-VN')} ₫
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <Select
                        className="h-7 w-40 text-xs"
                        disabled={busy}
                        aria-label={`${bi('Gắn máy cho cuộn', 'Assign printer for')} ${sp.name}`}
                        value={sp.assignedPrinterId ?? ''}
                        onChange={(e) =>
                          void handleUpdate(sp.id, {
                            assignedPrinterId: e.target.value || null,
                            assignedSlot: e.target.value ? (sp.assignedSlot ?? 0) : null,
                          })
                        }
                      >
                        <option value="">{bi('Trong kho', 'In Storage')}</option>
                        {printers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                      {sp.assignedPrinterId && (
                        <Select
                          className="h-7 w-20 text-xs tabular"
                          disabled={busy}
                          aria-label={`${bi('Chọn khe cho cuộn', 'Select slot for')} ${sp.name}`}
                          value={String(sp.assignedSlot ?? 0)}
                          onChange={(e) => void handleUpdate(sp.id, { assignedSlot: Number(e.target.value) })}
                        >
                          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((slotIdx) => (
                            <option key={slotIdx} value={slotIdx}>
                              #{slotIdx + 1}
                            </option>
                          ))}
                        </Select>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        disabled={busy || sp.remainingGrams <= 0}
                        title={bi('Trừ nhanh 50g thủ công', 'Manual deduct 50g')}
                        onClick={() =>
                          void handleUpdate(sp.id, {
                            remainingGrams: Math.max(0, Math.round((sp.remainingGrams - 50) * 10) / 10),
                          })
                        }
                      >
                        -50g
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={busy}
                        aria-label={`${bi('Nạp đầy lại cuộn', 'Refill spool')} ${sp.name}`}
                        title={bi('Thay cuộn mới (đầy lại 100%)', 'Refill to initial weight')}
                        onClick={() => void handleUpdate(sp.id, { remainingGrams: sp.initialGrams })}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        disabled={busy}
                        aria-label={`${bi('Xóa cuộn nhựa', 'Delete spool')} ${sp.name}`}
                        title={bi('Xóa cuộn nhựa', 'Delete spool')}
                        onClick={() => void handleDelete(sp.id)}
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
  );
}
