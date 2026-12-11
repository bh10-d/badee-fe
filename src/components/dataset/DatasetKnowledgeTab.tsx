import {
  AlertTriangle,
  Archive,
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileUp,
  Film,
  Flame,
  Layers,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/api';
import { DatasetKnowledgeEditorDrawer } from '@/components/dataset/DatasetKnowledgeEditorDrawer';
import { DatasetKnowledgeImportDrawer } from '@/components/dataset/DatasetKnowledgeImportDrawer';
import { DatasetKnowledgeReaderDrawer } from '@/components/dataset/DatasetKnowledgeReaderDrawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState } from '@/components/ui/cad-blueprint';
import { Input, Select } from '@/components/ui/input';
import { TableViewSkeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n';
import { FALLBACK_KNOWLEDGE_SCHEMA, inferEntryTemplate } from '@/lib/knowledge-spec-helpers';
import { splitTitleKicker } from '@/lib/markdown-blocks';
import { cn } from '@/lib/utils';
import type {
  KnowledgeDraftSeed,
  KnowledgeEntryRecord,
  KnowledgeEntryType,
  KnowledgeSchemaResponse,
  KnowledgeScope,
  KnowledgeTrustLevel,
  PrinterRecord,
} from '@/types';

interface Props {
  printers: PrinterRecord[];
  suggestedTags: string[];
  customTags: string[];
  requestedTrustFilter?: KnowledgeTrustLevel | '' | null;
  onConsumeTrustFilter?: () => void;
  pendingSeedDraft?: KnowledgeDraftSeed | null;
  onConsumeSeedDraft?: () => void;
  onStatsRefresh: () => Promise<void>;
}

type GroupMode = 'flat' | 'type';

export function DatasetKnowledgeTab({
  printers,
  suggestedTags,
  customTags,
  requestedTrustFilter = null,
  onConsumeTrustFilter,
  pendingSeedDraft = null,
  onConsumeSeedDraft,
  onStatsRefresh,
}: Props) {
  const { bi } = useI18n();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const detailCacheRef = useRef<Map<string, KnowledgeEntryRecord>>(new Map());

  // Dynamic Knowledge Spec v1 catalog from Backend Single Source of Truth
  const [schema, setSchema] = useState<KnowledgeSchemaResponse>(FALLBACK_KNOWLEDGE_SCHEMA);

  // Server-backed filters & pagination
  const [filterScope, setFilterScope] = useState<KnowledgeScope>('farm');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterBrand, setFilterBrand] = useState('');
  const [filterModel, setFilterModel] = useState('');
  const [filterMaterial, setFilterMaterial] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterTrust, setFilterTrust] = useState('');
  const [groupMode, setGroupMode] = useState<GroupMode>('flat');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Server list state
  const [items, setItems] = useState<KnowledgeEntryRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [scopeCounts, setScopeCounts] = useState<{ all: number; farm: number; archive: number }>({
    all: 0,
    farm: 0,
    archive: 0,
  });
  const [typeCounts, setTypeCounts] = useState<Record<string, number>>({});
  const [trustCounts, setTrustCounts] = useState<Record<string, number>>({});
  const [loadingList, setLoadingList] = useState(false);

  // Slide-over Drawers state
  const [openId, setOpenId] = useState<string | null>(null);
  const [activeEntry, setActiveEntry] = useState<KnowledgeEntryRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KnowledgeEntryRecord | null>(null);
  const [activeSeedDraft, setActiveSeedDraft] = useState<KnowledgeDraftSeed | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  // Load Knowledge Spec v1 schema once
  useEffect(() => {
    let active = true;
    void api
      .getKnowledgeSchema()
      .then((res) => {
        if (active && res?.specVersion) setSchema(res);
      })
      .catch(() => {
        /* keep fallback catalog cleanly */
      });
    return () => {
      active = false;
    };
  }, []);

  // Honor external jump-to-pending-review signal from DatasetHubView
  useEffect(() => {
    if (requestedTrustFilter === null || requestedTrustFilter === undefined) return;
    setFilterTrust(requestedTrustFilter);
    setFilterType('');
    setPage(1);
    onConsumeTrustFilter?.();
  }, [requestedTrustFilter, onConsumeTrustFilter]);

  // Honor external "Promote QC Sample to Knowledge" seed draft
  useEffect(() => {
    if (!pendingSeedDraft) return;
    setEditingEntry(null);
    setActiveSeedDraft(pendingSeedDraft);
    setEditorOpen(true);
    onConsumeSeedDraft?.();
  }, [pendingSeedDraft, onConsumeSeedDraft]);

  // Debounce search input (220ms) and reset to page 1
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Press `/` anywhere outside inputs to focus Knowledge search instantly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !openId &&
        !editorOpen &&
        !importOpen &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId, editorOpen, importOpen]);

  const fetchList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await api.listKnowledgeEntries({
        scope: filterScope,
        entryType: filterType || undefined,
        brand: filterBrand || undefined,
        model: filterModel || undefined,
        material: filterMaterial || undefined,
        trustLevel: filterTrust || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
        summaryOnly: true,
      });
      setItems(res.items);
      setTotalCount(res.totalCount);
      setTotalPages(res.totalPages ?? Math.max(1, Math.ceil(res.totalCount / pageSize)));
      if (res.scopeCounts) {
        setScopeCounts(res.scopeCounts);
      }
      if (res.typeCounts) {
        setTypeCounts(res.typeCounts);
      } else {
        const fallback: Record<string, number> = { all: res.totalCount };
        for (const r of res.items) {
          fallback[r.entryType] = (fallback[r.entryType] ?? 0) + 1;
        }
        setTypeCounts(fallback);
      }
      if (res.trustCounts) {
        setTrustCounts(res.trustCounts);
      }
    } catch {
      /* transient error */
    } finally {
      setLoadingList(false);
    }
  }, [
    filterScope,
    filterType,
    filterBrand,
    filterModel,
    filterMaterial,
    filterTrust,
    debouncedSearch,
    page,
    pageSize,
  ]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  // Unique real farm printers for 1-click scope filtering
  const farmPresets = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ key: string; label: string; brand: string; model: string }> = [];
    for (const p of printers) {
      const brand = p.brand.toLowerCase();
      const model = p.model.toLowerCase();
      const key = `${brand}:${model}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push({
          key,
          label: `${p.brand.toUpperCase()} ${p.model.toUpperCase()}`,
          brand,
          model,
        });
      }
    }
    return list;
  }, [printers]);

  const loadFullEntry = useCallback(async (row: KnowledgeEntryRecord) => {
    const cached = detailCacheRef.current.get(row.id);
    if (cached && cached.content.length > 0) return cached;
    if (row.content && row.content.length > 0) {
      detailCacheRef.current.set(row.id, row);
      return row;
    }
    const full = await api.getKnowledgeDetail(row.id);
    detailCacheRef.current.set(row.id, full);
    return full;
  }, []);

  const openDocument = useCallback(
    async (row: KnowledgeEntryRecord) => {
      setOpenId(row.id);
      const cached = detailCacheRef.current.get(row.id);
      if (cached && cached.content.length > 0) {
        setActiveEntry(cached);
        setLoadingDetail(false);
        return;
      }
      setActiveEntry(row);
      setLoadingDetail(true);
      try {
        const full = await loadFullEntry(row);
        setActiveEntry(full);
      } catch {
        /* keep summary preview if detail fetch fails */
      } finally {
        setLoadingDetail(false);
      }
    },
    [loadFullEntry],
  );

  const openEditorForEntry = useCallback(
    async (row: KnowledgeEntryRecord) => {
      try {
        const full = await loadFullEntry(row);
        setOpenId(null);
        setActiveEntry(null);
        setActiveSeedDraft(null);
        setEditingEntry(full);
        setEditorOpen(true);
      } catch {
        setEditingEntry(row);
        setEditorOpen(true);
      }
    },
    [loadFullEntry],
  );

  const handleChangeTrust = async (entry: KnowledgeEntryRecord, nextTrust: KnowledgeTrustLevel) => {
    const updated = await api.updateKnowledgeTrust(entry.id, { trustLevel: nextTrust });
    detailCacheRef.current.set(updated.id, updated);
    if (openId === updated.id) {
      setActiveEntry(updated);
    }
    await Promise.all([fetchList(), onStatsRefresh()]);
  };

  const openIndex = openId ? items.findIndex((x) => x.id === openId) : -1;
  const hasPrev = openIndex > 0;
  const hasNext = openIndex >= 0 && openIndex < items.length - 1;

  const handleDelete = async (entry: KnowledgeEntryRecord) => {
    if (!window.confirm(bi(`Xóa tài liệu "${entry.title}"?`, `Delete "${entry.title}"?`))) return;
    await api.deleteKnowledgeEntry(entry.id);
    detailCacheRef.current.delete(entry.id);
    if (openId === entry.id) {
      setOpenId(null);
      setActiveEntry(null);
    }
    await Promise.all([fetchList(), onStatsRefresh()]);
  };

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setFilterBrand('');
    setFilterModel('');
    setFilterMaterial('');
    setFilterType('');
    setFilterTrust('');
    setPage(1);
  };

  const hasFilters = Boolean(
    searchInput.trim() || filterBrand || filterModel || filterMaterial || filterType || filterTrust,
  );

  const entryIcon = (entry: KnowledgeEntryRecord) => {
    const tpl = inferEntryTemplate(entry);
    if (entry.entryType === 'video_guide') return Film;
    if (tpl === 'filament_spec') return Flame;
    if (tpl === 'machine_profile') return Cpu;
    if (tpl === 'troubleshooting') return Wrench;
    if (entry.entryType === 'community_preset') return Sliders;
    return BookOpen;
  };

  const typeLabel = (t: KnowledgeEntryType) => {
    if (t === 'video_guide') return bi('Video', 'Video');
    if (t === 'community_preset') return bi('Cấu hình', 'Preset');
    if (t === 'troubleshooting') return bi('Sửa lỗi', 'Fix');
    return bi('Kinh nghiệm', 'Guide');
  };

  const groupedRows = useMemo(() => {
    if (groupMode === 'flat') return [{ key: 'all', label: null as string | null, rows: items }];
    const order: KnowledgeEntryType[] = ['community_preset', 'troubleshooting', 'tip_advice', 'video_guide'];
    return order
      .map((t) => ({
        key: t,
        label:
          t === 'community_preset'
            ? bi('Công thức nhựa & Hồ sơ máy', 'Filament & Machine Specs')
            : t === 'troubleshooting'
              ? bi('Chẩn đoán & Xử lý lỗi', 'Troubleshooting Playbooks')
              : t === 'tip_advice'
                ? bi('Kinh nghiệm & Ghi chú', 'Guides & Notes')
                : bi('Video hướng dẫn', 'Video Guides'),
        rows: items.filter((r) => r.entryType === t),
      }))
      .filter((g) => g.rows.length > 0);
  }, [groupMode, items, bi]);

  const startRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRow = Math.min(totalCount, page * pageSize);
  const pendingCount = trustCounts.unverified ?? 0;

  const formatModelsSummary = (models: string[]) => {
    if (models.length === 0) return bi('Mọi dòng', 'All');
    if (models.length <= 3) return models.join(', ');
    return `${models.slice(0, 2).join(', ')} +${models.length - 2}`;
  };

  const renderTableRow = (entry: KnowledgeEntryRecord) => {
    const Icon = entryIcon(entry);
    const { kicker, title } = splitTitleKicker(entry.title);
    const matsText =
      entry.appliesToMaterials.length <= 3
        ? entry.appliesToMaterials.join(', ')
        : `${entry.appliesToMaterials.slice(0, 3).join(', ')} +${entry.appliesToMaterials.length - 3}`;

    return (
      <tr
        key={entry.id}
        onClick={() => void openDocument(entry)}
        className="group cursor-pointer border-b border-border/70 transition-colors last:border-b-0 hover:bg-accent/45"
      >
        <td className="py-2.5 pl-1 pr-3 align-middle">
          <div className="flex items-center gap-2.5 min-w-0">
            <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                  {kicker ?? typeLabel(entry.entryType)}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void openDocument(entry);
                  }}
                  className="truncate text-left text-[12.5px] font-semibold text-foreground group-hover:text-primary cursor-pointer focus-visible:outline-none focus-visible:underline"
                >
                  {title}
                </button>
                {entry.isArchive && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-sm border border-border bg-muted/80 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    <Archive className="h-2.5 w-2.5" aria-hidden="true" />
                    {bi('Mở rộng', 'Archive')}
                  </span>
                )}
                {entry.isAiGenerated && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-sm border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    <Bot className="h-2.5 w-2.5" aria-hidden="true" />
                    AI
                  </span>
                )}
                {entry.hasMedia && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    <Film className="h-2.5 w-2.5" aria-hidden="true" />
                    Media
                  </span>
                )}
                {(entry.paramCount ?? 0) > 0 && (
                  <span className="hidden shrink-0 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums lg:inline-flex">
                    {entry.paramCount} {bi('thông số', 'params')}
                  </span>
                )}
              </div>
              {entry.summary && (
                <div className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">{entry.summary}</div>
              )}
            </div>
          </div>
        </td>

        <td className="hidden whitespace-nowrap px-3 py-2.5 align-middle md:table-cell">
          {entry.isArchive ? (
            <>
              <div className="text-[11px] font-medium text-muted-foreground">
                {bi('Thư viện tra cứu', 'Reference library')}
              </div>
              <div className="font-mono text-[10.5px] text-muted-foreground/80">
                {bi('Không tác động G-code', 'Read-only archive')}
              </div>
            </>
          ) : (
            <>
              <div className="text-[11px] font-semibold uppercase text-foreground/85">
                {entry.appliesToBrands.join(' · ') || bi('Chung', 'All')}
              </div>
              <div className="font-mono text-[10.5px] text-muted-foreground">
                {formatModelsSummary(entry.appliesToModels)}
              </div>
            </>
          )}
        </td>

        <td className="hidden whitespace-nowrap px-3 py-2.5 align-middle sm:table-cell">
          <span className="font-mono text-[11px] text-foreground/85">{matsText || '—'}</span>
        </td>

        <td className="hidden whitespace-nowrap px-3 py-2.5 align-middle xl:table-cell">
          {entry.trustLevel === 'factory_verified' ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {bi('Chuẩn xưởng', 'Verified')}
            </span>
          ) : entry.trustLevel === 'unverified' ? (
            <Badge variant="warning" className="gap-1 py-0 text-[10.5px]">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {bi('Chờ duyệt', 'Pending')}
            </Badge>
          ) : (
            <span className="text-[11px] text-muted-foreground">{bi('Tham khảo', 'Community')}</span>
          )}
        </td>

        <td className="whitespace-nowrap py-2.5 pl-2 pr-1 text-right align-middle">
          <div className="inline-flex items-center gap-1">
            {entry.trustLevel === 'unverified' && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  void openDocument(entry);
                }}
                className="h-6 px-2 text-[11px]"
              >
                {bi('Duyệt', 'Review')}
              </Button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void openEditorForEntry(entry);
              }}
              aria-label={bi('Chỉnh sửa tài liệu', 'Edit entry')}
              className="rounded-sm p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleDelete(entry);
              }}
              aria-label={bi('Xóa tài liệu', 'Delete entry')}
              className="rounded-sm p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <ChevronRight
              className="h-4 w-4 text-muted-foreground/60 group-hover:text-foreground"
              aria-hidden="true"
            />
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-3">
      {/* Row 0: Knowledge Scope Switcher (FDM Farm Optimizer vs Extended Reference Library) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/75 pb-2.5">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-md border border-border/80 bg-muted/40 p-0.5">
          {(
            [
              {
                id: 'farm' as const,
                label: bi('Tối ưu xưởng FDM', 'FDM Farm Active'),
                count: scopeCounts.farm,
              },
              {
                id: 'archive' as const,
                label: bi('Thư viện mở rộng (Resin · Scan · Review)', 'Extended Library'),
                count: scopeCounts.archive,
              },
              {
                id: 'all' as const,
                label: bi('Tất cả', 'All'),
                count: scopeCounts.all,
              },
            ] as const
          ).map((sc) => {
            const active = filterScope === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setFilterScope(sc.id);
                  if (sc.id === 'archive') {
                    setFilterBrand('');
                    setFilterModel('');
                    setFilterMaterial('');
                  }
                  setPage(1);
                }}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {sc.id === 'archive' && <Archive className="h-3 w-3 shrink-0" aria-hidden="true" />}
                <span>{sc.label}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">{sc.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => setImportOpen(true)}>
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            {bi('Import / AI Spec', 'Import / AI Spec')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingEntry(null);
              setActiveSeedDraft(null);
              setEditorOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {bi('Thêm tri thức', 'Add Entry')}
          </Button>
        </div>
      </div>

      {/* Row 1: 1-Click Farm Machine Filter Bar (hidden when browsing Extended Library) */}
      {filterScope !== 'archive' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            {bi('Lọc nhanh theo máy xưởng:', 'Quick machine scope:')}
          </span>
          <button
            type="button"
            onClick={() => {
              setFilterBrand('');
              setFilterModel('');
              setPage(1);
            }}
            className={cn(
              'h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              !filterBrand && !filterModel
                ? 'bg-accent text-foreground'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
          >
            {bi('Tất cả máy', 'All printers')}
          </button>
          {farmPresets.map((fp) => {
            const active = filterBrand === fp.brand && filterModel === fp.model;
            return (
              <button
                key={fp.key}
                type="button"
                onClick={() => {
                  if (active) {
                    setFilterBrand('');
                    setFilterModel('');
                  } else {
                    setFilterScope('farm');
                    setFilterBrand(fp.brand);
                    setFilterModel(fp.model);
                  }
                  setPage(1);
                }}
                className={cn(
                  'h-7 rounded-md px-2.5 font-mono text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )}
              >
                {fp.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Row 2: Open Borderless Knowledge Index (Flat Facets + Filters + Hairline Table) */}
      <div className="space-y-3">
        {/* Category Facets & Pending Review */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/75 pb-2">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: '', label: bi('Tất cả', 'All'), count: typeCounts.all ?? totalCount },
                {
                  id: 'community_preset',
                  label: bi('Nhựa & Máy', 'Specs'),
                  count: typeCounts.community_preset ?? 0,
                },
                {
                  id: 'troubleshooting',
                  label: bi('Xử lý lỗi', 'Troubleshooting'),
                  count: typeCounts.troubleshooting ?? 0,
                },
                {
                  id: 'tip_advice',
                  label: bi('Kinh nghiệm', 'Guides'),
                  count: typeCounts.tip_advice ?? 0,
                },
                {
                  id: 'video_guide',
                  label: bi('Video', 'Videos'),
                  count: typeCounts.video_guide ?? 0,
                },
              ] as const
            ).map((tab) => {
              const active = filterType === tab.id && filterTrust !== 'unverified';
              return (
                <button
                  key={tab.id || 'all'}
                  type="button"
                  onClick={() => {
                    setFilterType(tab.id);
                    if (filterTrust === 'unverified') setFilterTrust('');
                    setPage(1);
                  }}
                  className={cn(
                    'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'bg-accent text-foreground'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'font-mono text-[11px] leading-none tabular-nums',
                      active ? 'text-foreground/75' : 'text-muted-foreground/75',
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}

            {/* Dedicated Pending Review Inbox Filter */}
            <button
              type="button"
              onClick={() => {
                if (filterTrust === 'unverified') {
                  setFilterTrust('');
                } else {
                  setFilterTrust('unverified');
                  setFilterType('');
                }
                setPage(1);
              }}
              className={cn(
                'ml-1 inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                filterTrust === 'unverified'
                  ? 'bg-amber-500/18 text-amber-700 dark:text-amber-300 font-semibold'
                  : pendingCount > 0
                    ? 'bg-amber-500/10 text-amber-700 hover:bg-amber-500/16 dark:text-amber-300'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{bi('Chờ duyệt', 'Pending Review')}</span>
              <span className="font-mono text-[11px] leading-none tabular-nums">{pendingCount}</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setGroupMode('flat')}
              aria-label={bi('Danh sách phẳng', 'Flat table')}
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium cursor-pointer',
                groupMode === 'flat'
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{bi('Phẳng', 'Flat')}</span>
            </button>
            <button
              type="button"
              onClick={() => setGroupMode('type')}
              aria-label={bi('Nhóm theo loại', 'Group by category')}
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium cursor-pointer',
                groupMode === 'type'
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{bi('Nhóm', 'Grouped')}</span>
            </button>
          </div>
        </div>

        {/* Search & Secondary Filters Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              ref={searchInputRef}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={bi(
                'Tìm nhanh trong toàn bộ kho tri thức (nhấn /)...',
                'Search all knowledge docs (press /)...',
              )}
              className="h-8 pl-8 text-xs"
            />
          </div>

          <Select
            value={filterBrand}
            onChange={(e) => {
              setFilterBrand(e.target.value);
              setFilterModel('');
              setPage(1);
            }}
            className="h-8 w-32 text-xs"
            aria-label={bi('Hãng máy', 'Brand')}
          >
            <option value="">{bi('Mọi hãng', 'All brands')}</option>
            {schema.brands.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.label}
              </option>
            ))}
          </Select>

          <Select
            value={filterMaterial}
            onChange={(e) => {
              setFilterMaterial(e.target.value);
              setPage(1);
            }}
            className="h-8 w-28 text-xs"
            aria-label={bi('Nhựa', 'Material')}
          >
            <option value="">{bi('Mọi nhựa', 'All mats')}</option>
            {schema.materials.map((m) => (
              <option key={m.code} value={m.code}>
                {m.label}
              </option>
            ))}
          </Select>

          <Select
            value={filterTrust}
            onChange={(e) => {
              setFilterTrust(e.target.value);
              setPage(1);
            }}
            className="h-8 w-40 text-xs"
            aria-label={bi('Trạng thái duyệt', 'Review status')}
          >
            <option value="">{bi('Mọi trạng thái', 'All statuses')}</option>
            <option value="unverified">
              {bi(`Chờ duyệt (${trustCounts.unverified ?? 0})`, `Pending (${trustCounts.unverified ?? 0})`)}
            </option>
            <option value="factory_verified">
              {bi(
                `Chuẩn xưởng (${trustCounts.factory_verified ?? 0})`,
                `Verified (${trustCounts.factory_verified ?? 0})`,
              )}
            </option>
            <option value="community">
              {bi(`Tham khảo (${trustCounts.community ?? 0})`, `Community (${trustCounts.community ?? 0})`)}
            </option>
          </Select>

          {hasFilters && (
            <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {bi('Xóa lọc', 'Reset')}
            </Button>
          )}
        </div>

        {/* Dense High-Capacity Table */}
        {loadingList && items.length === 0 ? (
          <TableViewSkeleton rows={6} showTabs={false} className="p-4" />
        ) : items.length === 0 ? (
          filterTrust === 'unverified' ? (
            <CadEmptyState
              variant="dataset"
              title={bi('Hàng Chờ duyệt đang sạch bóng', 'Pending review queue is clear')}
              description={bi(
                'Đưa PDF, ảnh bảng nhựa hoặc video cho AI chuẩn hóa theo Knowledge Spec v1 rồi nạp vào đây để bạn kiểm tra & bấm duyệt 1 chạm.',
                'Hand PDFs, filament datasheets, or videos to AI using Knowledge Spec v1 to stage drafts here for 1-click approval.',
              )}
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button type="button" size="sm" onClick={() => setImportOpen(true)}>
                    <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {bi('Mở Import & Prompt cho AI', 'Open Import & AI Prompt')}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
                    {bi('Xem toàn bộ kho', 'View all docs')}
                  </Button>
                </div>
              }
            />
          ) : (
            <CadEmptyState
              variant="dataset"
              title={bi('Không có tài liệu nào khớp bộ lọc', 'No matching documents')}
              description={
                hasFilters
                  ? bi(
                      'Thử đổi từ khóa hoặc xóa bộ lọc máy/nhựa.',
                      'Try adjusting search terms or machine filters.',
                    )
                  : bi(
                      'Bấm "Import / AI Spec" để nạp hàng loạt từ AI hoặc "Thêm tri thức" để ghi nhanh.',
                      'Click "Import / AI Spec" for batch AI ingestion or "Add Entry" for quick capture.',
                    )
              }
              action={
                hasFilters ? (
                  <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
                    {bi('Xóa bộ lọc', 'Clear filters')}
                  </Button>
                ) : undefined
              }
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border/80 text-[11px] font-medium text-muted-foreground">
                  <th className="py-2 pr-3 pl-1">
                    {bi('Tài liệu (bấm dòng để đọc & duyệt)', 'Document (click to read & review)')}
                  </th>
                  <th className="hidden px-3 py-2 md:table-cell">{bi('Máy áp dụng', 'Machine Scope')}</th>
                  <th className="hidden px-3 py-2 sm:table-cell">{bi('Vật liệu', 'Materials')}</th>
                  <th className="hidden px-3 py-2 xl:table-cell">{bi('Trạng thái', 'Status')}</th>
                  <th className="w-28 py-2 pr-1 text-right">{bi('Thao tác', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {groupedRows.map((group) => (
                  <FragmentGroup
                    key={group.key}
                    label={group.label}
                    count={group.rows.length}
                    rows={group.rows.map(renderTableRow)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Server Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 pt-3 text-xs text-muted-foreground tabular-nums">
          <div className="flex items-center gap-3">
            <span>
              {bi('Hiển thị', 'Showing')}{' '}
              <strong className="font-medium text-foreground">
                {startRow}–{endRow}
              </strong>{' '}
              / <strong className="font-medium text-foreground">{totalCount}</strong> {bi('tài liệu', 'docs')}
            </span>
            <Select
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-7 w-24 text-[11px]"
              aria-label={bi('Số dòng mỗi trang', 'Rows per page')}
            >
              <option value="15">15 / {bi('trang', 'pg')}</option>
              <option value="20">20 / {bi('trang', 'pg')}</option>
              <option value="50">50 / {bi('trang', 'pg')}</option>
            </Select>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page <= 1 || loadingList}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {bi('Trước', 'Prev')}
            </Button>
            <span className="px-2 font-mono text-[11px] text-foreground">
              {page} / {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page >= totalPages || loadingList}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              {bi('Sau', 'Next')}
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      {/* Spacious Slide-Over Document Reader + 1-Click Approval */}
      <DatasetKnowledgeReaderDrawer
        entry={activeEntry}
        loading={loadingDetail}
        hasPrev={hasPrev}
        hasNext={hasNext}
        onPrev={() => {
          if (hasPrev) void openDocument(items[openIndex - 1]);
        }}
        onNext={() => {
          if (hasNext) void openDocument(items[openIndex + 1]);
        }}
        onClose={() => {
          setOpenId(null);
          setActiveEntry(null);
        }}
        onEdit={(entry) => {
          void openEditorForEntry(entry);
        }}
        onChangeTrust={handleChangeTrust}
        onDelete={handleDelete}
        onSelectTag={(tag) => {
          setSearchInput(tag);
          setPage(1);
        }}
      />

      {/* Template-Driven Create & Edit Drawer (Zero Raw JSON!) */}
      <DatasetKnowledgeEditorDrawer
        open={editorOpen}
        schema={schema}
        printers={printers}
        suggestedTags={suggestedTags}
        customTags={customTags}
        editingEntry={editingEntry}
        seedDraft={activeSeedDraft}
        onClose={() => {
          setEditorOpen(false);
          setEditingEntry(null);
          setActiveSeedDraft(null);
        }}
        onSaved={async (savedEntry) => {
          setEditorOpen(false);
          setEditingEntry(null);
          setActiveSeedDraft(null);
          detailCacheRef.current.set(savedEntry.id, savedEntry);
          setPage(1);
          await Promise.all([fetchList(), onStatsRefresh()]);
          setOpenId(savedEntry.id);
          setActiveEntry(savedEntry);
        }}
      />

      {/* Smart Batch Import (JSON / Markdown Frontmatter) & AI Prompt Drawer */}
      <DatasetKnowledgeImportDrawer
        open={importOpen}
        schema={schema}
        onClose={() => setImportOpen(false)}
        onImported={async (_res, goToPending) => {
          detailCacheRef.current.clear();
          if (goToPending) {
            setFilterTrust('unverified');
            setFilterType('');
          }
          setPage(1);
          await Promise.all([fetchList(), onStatsRefresh()]);
        }}
      />
    </div>
  );
}

function FragmentGroup({
  label,
  count,
  rows,
}: {
  label: string | null;
  count: number;
  rows: React.ReactNode[];
}) {
  if (!label) return <>{rows}</>;
  return (
    <>
      <tr className="border-b border-border bg-muted/50">
        <td
          colSpan={5}
          className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground tabular-nums"
        >
          {label} ({count})
        </td>
      </tr>
      {rows}
    </>
  );
}
