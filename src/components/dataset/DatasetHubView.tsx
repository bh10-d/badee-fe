import {
  AlertTriangle,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileCode2,
  Film,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/api';
import { DatasetDraftsQueue } from '@/components/dataset/DatasetDraftsQueue';
import { DatasetKnowledgeTab } from '@/components/dataset/DatasetKnowledgeTab';
import { DatasetSampleDetailView } from '@/components/dataset/DatasetSampleDetailView';
import { DefectTagInput, formatDefectTagLabel } from '@/components/dataset/DefectTagInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState } from '@/components/ui/cad-blueprint';
import { Input, Select } from '@/components/ui/input';
import { DatasetSamplesSkeleton } from '@/components/ui/skeleton';
import { SubTabBar } from '@/components/ui/sub-tabs';
import { useI18n } from '@/lib/i18n';
import { buildKnowledgeSeedFromSample } from '@/lib/knowledge-spec-helpers';
import type {
  DatasetOutcome,
  DatasetSampleDetail,
  DatasetSampleSummary,
  DatasetStatsResponse,
  KnowledgeDraftSeed,
  KnowledgeTrustLevel,
  PrinterRecord,
} from '@/types';

type DatasetSubTab = 'drafts' | 'samples' | 'knowledge';

interface DatasetHubViewProps {
  printers: PrinterRecord[];
  onStatsUpdated?: (stats: DatasetStatsResponse) => void;
}

export function DatasetHubView({ printers, onStatsUpdated }: DatasetHubViewProps) {
  const { bi, lang } = useI18n();
  const [subTab, setSubTab] = useState<DatasetSubTab>('drafts');
  const didAutoSelectTab = useRef(false);
  const onStatsUpdatedRef = useRef(onStatsUpdated);
  onStatsUpdatedRef.current = onStatsUpdated;
  const [stats, setStats] = useState<DatasetStatsResponse | null>(null);
  const [suggestedTags, setSuggestedTags] = useState<string[]>([]);
  const [customTags, setCustomTags] = useState<string[]>([]);

  const [drafts, setDrafts] = useState<DatasetSampleSummary[]>([]);
  const [samples, setSamples] = useState<DatasetSampleSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [samplesTotal, setSamplesTotal] = useState(0);
  const [samplesPage, setSamplesPage] = useState(1);
  const [samplesTotalPages, setSamplesTotalPages] = useState(1);
  const [selectedDetail, setSelectedDetail] = useState<DatasetSampleDetail | null>(null);
  const [requestedKnowledgeTrust, setRequestedKnowledgeTrust] = useState<KnowledgeTrustLevel | '' | null>(
    null,
  );
  const [knowledgeSeedDraft, setKnowledgeSeedDraft] = useState<KnowledgeDraftSeed | null>(null);

  // Filters for Kho mẫu
  const [search, setSearch] = useState('');
  const [filterBrand, setFilterBrand] = useState('');
  const [filterMaterial, setFilterMaterial] = useState('');
  const [filterOutcome, setFilterOutcome] = useState('');
  const [onlyNeedsAi, setOnlyNeedsAi] = useState(false);

  // Add external sample modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBrand, setNewBrand] = useState('bambu');
  const [newModel, setNewModel] = useState('a1');
  const [newMaterial, setNewMaterial] = useState('PLA');
  const [newOutcome, setNewOutcome] = useState<DatasetOutcome>('pass');
  const [newTags, setNewTags] = useState<string[]>([]);
  const [newNote, setNewNote] = useState('');
  const [newGcodeFile, setNewGcodeFile] = useState<File | null>(null);
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [st, tagsRes, draftRes, sampleRes] = await Promise.all([
        api.getDatasetStats(),
        api.getDatasetTags(),
        api.listDatasetSamples({ status: 'draft', limit: 40 }),
        api.listDatasetSamples({
          status: 'reviewed',
          brand: filterBrand || undefined,
          material: filterMaterial || undefined,
          outcome: filterOutcome || undefined,
          needsAiReview: onlyNeedsAi || undefined,
          search: search.trim() || undefined,
          page: samplesPage,
          limit: 18,
        }),
      ]);
      setStats(st);
      onStatsUpdatedRef.current?.(st);
      setSuggestedTags(tagsRes.suggested.map((t) => t.tag));
      setCustomTags(tagsRes.customUsed.map((t) => t.tag));
      setDrafts(draftRes.items);
      setSamples(sampleRes.items);
      setSamplesTotal(sampleRes.totalCount);
      setSamplesTotalPages(sampleRes.totalPages ?? Math.max(1, Math.ceil(sampleRes.totalCount / 18)));

      if (!didAutoSelectTab.current) {
        didAutoSelectTab.current = true;
        if (st.draftCount === 0) {
          if (st.reviewedCount > 0) setSubTab('samples');
          else if (st.knowledgeCount > 0) setSubTab('knowledge');
        }
      }
    } catch {
      /* handled silently on transient disconnect */
    } finally {
      setLoadingList(false);
    }
  }, [filterBrand, filterMaterial, filterOutcome, onlyNeedsAi, search, samplesPage]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!createOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCreateOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [createOpen]);

  const openSampleDetail = async (id: string) => {
    const detail = await api.getDatasetSampleDetail(id);
    setSelectedDetail(detail);
  };

  const handleCreateManualSample = async () => {
    if (!newTitle.trim()) {
      setCreateError(bi('Nhập tên mẫu in trước khi lưu.', 'Please enter a sample title.'));
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const gcodeText = newGcodeFile ? await newGcodeFile.text() : undefined;
      const created = await api.createDatasetSample({
        title: newTitle.trim(),
        sourceType: newGcodeFile ? 'customer_gcode' : 'manual_import',
        status: newOutcome === 'unreviewed' && !newNote.trim() ? 'draft' : 'reviewed',
        outcome: newOutcome,
        printerBrand: newBrand,
        printerModel: newModel.trim() || 'generic',
        materialCode: newMaterial.trim().toUpperCase() || 'PLA',
        gcodeFilename: newGcodeFile?.name ?? null,
        gcodeText,
        defectTags: newTags,
        observations: newNote.trim(),
      });
      for (const file of newPhotos) {
        await api.uploadDatasetMedia(created.id, file, { angleTag: 'overall' });
      }
      setCreateOpen(false);
      setNewTitle('');
      setNewTags([]);
      setNewNote('');
      setNewGcodeFile(null);
      setNewPhotos([]);
      await loadAll();
      setSubTab('samples');
      await openSampleDetail(created.id);
    } catch (err) {
      setCreateError((err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  if (selectedDetail) {
    return (
      <DatasetSampleDetailView
        sample={selectedDetail}
        suggestedTags={suggestedTags}
        customTags={customTags}
        onBack={() => {
          setSelectedDetail(null);
          void loadAll();
        }}
        onRefresh={openSampleDetail}
        onDeleted={async () => {
          setSelectedDetail(null);
          await loadAll();
        }}
        onPromoteToKnowledge={(sample) => {
          setKnowledgeSeedDraft(buildKnowledgeSeedFromSample(sample));
          setSelectedDetail(null);
          didAutoSelectTab.current = true;
          setSubTab('knowledge');
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Segmented Dataset navigation bar */}
      <SubTabBar
        ariaLabel={bi('Phân mục Dataset', 'Dataset sections')}
        value={subTab}
        onChange={(next) => {
          didAutoSelectTab.current = true;
          setSubTab(next);
        }}
        items={[
          {
            id: 'drafts',
            label: bi('Chờ QC', 'QC Queue'),
            count: stats?.draftCount ?? drafts.length,
            icon: ClipboardCheck,
            highlightCount: (stats?.draftCount ?? drafts.length) > 0,
          },
          {
            id: 'samples',
            label: bi('Kho mẫu', 'Samples'),
            count: stats?.reviewedCount ?? samples.length,
            icon: Database,
          },
          {
            id: 'knowledge',
            label: bi('Tri thức & Video', 'Knowledge'),
            count: stats?.knowledgeCount ?? 0,
            icon: BookOpen,
            highlightCount: (stats?.pendingKnowledgeCount ?? 0) > 0,
          },
        ]}
        rightSlot={
          <div className="flex flex-wrap items-center gap-1.5">
            {stats && (stats.pendingKnowledgeCount ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => {
                  didAutoSelectTab.current = true;
                  setSubTab('knowledge');
                  setRequestedKnowledgeTrust('unverified');
                }}
                className="inline-flex h-7 items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {stats.pendingKnowledgeCount} {bi('tri thức chờ duyệt', 'knowledge pending')}
              </button>
            )}
            {stats && stats.needsAiReviewCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  didAutoSelectTab.current = true;
                  setSubTab('samples');
                  setOnlyNeedsAi(true);
                }}
                className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary/18 cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                {stats.needsAiReviewCount} {bi('mẫu chờ AI soi', 'awaiting AI Vision')}
              </button>
            )}
            <Button type="button" size="xs" variant="secondary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {bi('Thêm mẫu ngoài', 'Import sample')}
            </Button>
          </div>
        }
      />

      {/* Sub-tab 1: Chờ QC */}
      {subTab === 'drafts' &&
        (loadingList && drafts.length === 0 ? (
          <DatasetSamplesSkeleton count={3} />
        ) : (
          <DatasetDraftsQueue
            drafts={drafts}
            suggestedTags={suggestedTags}
            customTags={customTags}
            onChanged={loadAll}
          />
        ))}

      {/* Sub-tab 2: Kho mẫu đã QC */}
      {subTab === 'samples' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search
                className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setSamplesPage(1);
                }}
                placeholder={bi('Tìm tên mẫu, ghi chú QC...', 'Search samples or notes...')}
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Select
              value={filterBrand}
              onChange={(e) => {
                setFilterBrand(e.target.value);
                setSamplesPage(1);
              }}
              className="h-8 w-32 text-xs"
              aria-label={bi('Hãng máy', 'Brand')}
            >
              <option value="">{bi('Mọi hãng', 'All brands')}</option>
              <option value="bambu">Bambu Lab</option>
              <option value="elegoo">Elegoo</option>
              <option value="anycubic">Anycubic</option>
            </Select>
            <Select
              value={filterMaterial}
              onChange={(e) => {
                setFilterMaterial(e.target.value);
                setSamplesPage(1);
              }}
              className="h-8 w-28 text-xs"
              aria-label={bi('Nhựa', 'Material')}
            >
              <option value="">{bi('Mọi nhựa', 'All mats')}</option>
              <option value="PLA">PLA</option>
              <option value="PETG">PETG</option>
              <option value="ABS">ABS</option>
              <option value="TPU">TPU</option>
            </Select>
            <Select
              value={filterOutcome}
              onChange={(e) => {
                setFilterOutcome(e.target.value);
                setSamplesPage(1);
              }}
              className="h-8 w-32 text-xs"
              aria-label={bi('Kết quả', 'Outcome')}
            >
              <option value="">{bi('Mọi kết quả', 'All outcomes')}</option>
              <option value="pass">{bi('Đạt', 'Pass')}</option>
              <option value="minor_issues">{bi('Lỗi nhẹ', 'Minor')}</option>
              <option value="fail">{bi('Hỏng', 'Failed')}</option>
            </Select>
            <Button
              type="button"
              size="sm"
              variant={onlyNeedsAi ? 'default' : 'outline'}
              onClick={() => {
                setOnlyNeedsAi((v) => !v);
                setSamplesPage(1);
              }}
            >
              <Bot className="h-3.5 w-3.5" />
              {bi('Chưa có AI soi', 'Needs AI Vision')}
            </Button>
          </div>

          {loadingList && samples.length === 0 ? (
            <DatasetSamplesSkeleton count={6} />
          ) : samples.length === 0 ? (
            <CadEmptyState
              variant="dataset"
              title={bi('Chưa có mẫu in nào khớp bộ lọc', 'No matching samples yet')}
              description={bi(
                'Duyệt mẫu ở tab "Chờ QC" hoặc bấm "Thêm mẫu ngoài" để nạp G-code và ảnh thực tế.',
                'Review pending drafts or import an external G-code sample.',
              )}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {samples.map((item) => {
                const firstPhoto = item.media.find((m) => m.kind === 'photo');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void openSampleDetail(item.id)}
                    className="flex flex-col overflow-hidden rounded-lg border border-border/80 bg-card text-left transition-colors hover:border-border-strong cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="relative h-36 w-full bg-muted">
                      {firstPhoto ? (
                        <img
                          src={api.datasetMediaUrl(firstPhoto.id)}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-muted-foreground/45">
                          <FileCode2 className="h-7 w-7" aria-hidden="true" />
                        </div>
                      )}
                      <div className="absolute top-2 left-2 flex gap-1">
                        <Badge
                          variant={
                            item.outcome === 'pass'
                              ? 'success'
                              : item.outcome === 'minor_issues'
                                ? 'warning'
                                : item.outcome === 'fail'
                                  ? 'destructive'
                                  : 'outline'
                          }
                        >
                          {item.outcome === 'pass'
                            ? bi('Đạt', 'Pass')
                            : item.outcome === 'minor_issues'
                              ? bi('Lỗi nhẹ', 'Minor')
                              : bi('Hỏng', 'Fail')}
                        </Badge>
                        {item.hasAiReview && (
                          <Badge variant="secondary" className="gap-1">
                            <Bot className="h-3 w-3 text-primary" /> AI
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
                      <div>
                        <div className="truncate text-sm font-semibold text-foreground">{item.title}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                          <span className="font-medium uppercase text-foreground/80">
                            {item.printerBrand} {item.printerModel}
                          </span>
                          <span>·</span>
                          <span>{item.materialCode}</span>
                          {item.layerHeightMm && <span>· {item.layerHeightMm}mm</span>}
                          {item.nozzleTempC && <span>· {item.nozzleTempC}°C</span>}
                        </div>
                        {item.defectTags.length > 0 && (
                          <div className="mt-2 truncate text-[11px] text-muted-foreground">
                            {item.defectTags
                              .slice(0, 3)
                              .map((t) => `#${formatDefectTagLabel(t, lang)}`)
                              .join('  ')}
                            {item.defectTags.length > 3 && ` +${item.defectTags.length - 3}`}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted-foreground tabular-nums">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex items-center gap-1">
                            <Camera className="h-3 w-3" /> {item.photoCount}
                          </span>
                          {item.videoCount > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Film className="h-3 w-3" /> {item.videoCount}
                            </span>
                          )}
                          {item.hasGcode && (
                            <span className="inline-flex items-center gap-1 text-success">
                              <CheckCircle2 className="h-3 w-3" /> G-code
                            </span>
                          )}
                        </div>
                        <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {samplesTotalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground tabular-nums">
              <span>
                {bi('Tổng', 'Total')} <strong className="text-foreground">{samplesTotal}</strong>{' '}
                {bi('mẫu', 'samples')}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={samplesPage <= 1}
                  onClick={() => setSamplesPage((p) => Math.max(1, p - 1))}
                  className="h-7 px-2 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  {bi('Trước', 'Prev')}
                </Button>
                <span className="px-2 font-mono text-[11px] text-foreground">
                  {samplesPage} / {samplesTotalPages}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={samplesPage >= samplesTotalPages}
                  onClick={() => setSamplesPage((p) => Math.min(samplesTotalPages, p + 1))}
                  className="h-7 px-2 text-xs"
                >
                  {bi('Sau', 'Next')}
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 3: Tri thức & Video */}
      {subTab === 'knowledge' && (
        <DatasetKnowledgeTab
          printers={printers}
          suggestedTags={suggestedTags}
          customTags={customTags}
          onStatsRefresh={loadAll}
          requestedTrustFilter={requestedKnowledgeTrust}
          onConsumeTrustFilter={() => setRequestedKnowledgeTrust(null)}
          pendingSeedDraft={knowledgeSeedDraft}
          onConsumeSeedDraft={() => setKnowledgeSeedDraft(null)}
        />
      )}

      {/* Modal: Import External / Customer Sample */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-sample-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-md border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h3 id="import-sample-title" className="text-sm font-semibold text-foreground">
                {bi('Thêm mẫu in từ file G-code ngoài / khách gửi', 'Import External Print Sample')}
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label={bi('Đóng', 'Close')}
                className="rounded-sm p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {createError && (
                <div className="rounded-sm border-l-2 border-l-destructive bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {createError}
                </div>
              )}

              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={bi('Tên mẫu in (vd: Tượng Olaf PLA mờ 0.16mm)', 'Sample name...')}
                className="h-9 text-xs"
              />

              <div className="grid gap-2.5 sm:grid-cols-4">
                <Select
                  value={newBrand}
                  onChange={(e) => setNewBrand(e.target.value)}
                  className="h-9 text-xs"
                  aria-label="Brand"
                >
                  <option value="bambu">Bambu</option>
                  <option value="elegoo">Elegoo</option>
                  <option value="anycubic">Anycubic</option>
                </Select>
                <Input
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                  placeholder={printers[0]?.model || 'a1 / cc1 / kobra-x'}
                  className="h-9 font-mono text-xs"
                />
                <Input
                  value={newMaterial}
                  onChange={(e) => setNewMaterial(e.target.value)}
                  placeholder="PLA / PETG"
                  className="h-9 text-xs"
                />
                <Select
                  value={newOutcome}
                  onChange={(e) => setNewOutcome(e.target.value as DatasetOutcome)}
                  className="h-9 text-xs"
                  aria-label="Outcome"
                >
                  <option value="pass">{bi('Đạt', 'Pass')}</option>
                  <option value="minor_issues">{bi('Lỗi nhẹ', 'Minor')}</option>
                  <option value="fail">{bi('Hỏng', 'Failed')}</option>
                  <option value="unreviewed">{bi('Để ở Chờ QC', 'Keep as Draft')}</option>
                </Select>
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-accent">
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {newGcodeFile
                      ? newGcodeFile.name
                      : bi('Nạp file .gcode (tự đọc thông số)', 'Attach .gcode (auto-parse config)')}
                  </span>
                  <input
                    type="file"
                    accept=".gcode,.gco"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setNewGcodeFile(f);
                      if (f && !newTitle.trim()) setNewTitle(f.name.replace(/\.(gcode|gco)$/i, ''));
                    }}
                  />
                </label>

                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-accent">
                  <Camera className="h-3.5 w-3.5" />
                  <span>
                    {newPhotos.length > 0
                      ? `${newPhotos.length} ${bi('ảnh/video đã chọn', 'files selected')}`
                      : bi('Chọn ảnh / video thành phẩm', 'Attach photos / videos')}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    onChange={(e) => setNewPhotos(Array.from(e.target.files ?? []))}
                  />
                </label>
              </div>

              <DefectTagInput
                value={newTags}
                suggestedTags={suggestedTags}
                customTags={customTags}
                onChange={setNewTags}
                compact
              />

              <textarea
                rows={3}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder={bi(
                  'Ghi chú QC / khách hàng (tùy chọn)...',
                  'QC or customer notes (optional)...',
                )}
                className="w-full rounded-sm border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
              <Button type="button" size="sm" variant="ghost" onClick={() => setCreateOpen(false)}>
                {bi('Hủy', 'Cancel')}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={creating}
                onClick={() => void handleCreateManualSample()}
              >
                {creating
                  ? bi('Đang phân tích & lưu...', 'Parsing & saving...')
                  : bi('Lưu mẫu', 'Save sample')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
