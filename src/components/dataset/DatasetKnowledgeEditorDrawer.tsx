import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Eye,
  type FileText,
  Film,
  Flame,
  PenLine,
  ShieldCheck,
  Sparkles,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/api';
import { DefectTagInput } from '@/components/dataset/DefectTagInput';
import { KnowledgeMarkdownView } from '@/components/dataset/KnowledgeMarkdownView';
import { KnowledgeParamBuilder } from '@/components/dataset/KnowledgeParamBuilder';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Label } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { extractUserParams, inferEntryTemplate } from '@/lib/knowledge-spec-helpers';
import { splitTitleKicker } from '@/lib/markdown-blocks';
import { cn } from '@/lib/utils';
import type {
  KnowledgeDraftSeed,
  KnowledgeEntryRecord,
  KnowledgeEntryType,
  KnowledgeSchemaResponse,
  KnowledgeSourceKind,
  KnowledgeTemplateId,
  KnowledgeTrustLevel,
  PrinterRecord,
} from '@/types';

interface Props {
  open: boolean;
  schema: KnowledgeSchemaResponse;
  printers: PrinterRecord[];
  suggestedTags: string[];
  customTags: string[];
  /** Existing entry to edit, or null when creating a new entry */
  editingEntry?: KnowledgeEntryRecord | null;
  /** Optional pre-populated draft (e.g. promoted from a reviewed QC sample) */
  seedDraft?: KnowledgeDraftSeed | null;
  onClose: () => void;
  onSaved: (savedEntry: KnowledgeEntryRecord, isEdit: boolean) => Promise<void>;
}

const TEMPLATE_ICONS: Record<KnowledgeTemplateId, typeof FileText> = {
  quick_note: Film,
  filament_spec: Flame,
  machine_profile: Cpu,
  troubleshooting: Wrench,
};

export function DatasetKnowledgeEditorDrawer({
  open,
  schema,
  printers,
  suggestedTags,
  customTags,
  editingEntry = null,
  seedDraft = null,
  onClose,
  onSaved,
}: Props) {
  const { bi, lang } = useI18n();
  const isEdit = Boolean(editingEntry);

  const [template, setTemplate] = useState<KnowledgeTemplateId>('quick_note');
  const [kicker, setKicker] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [contentTab, setContentTab] = useState<'write' | 'preview'>('write');
  const [sourceUrl, setSourceUrl] = useState('');
  const [authorCredit, setAuthorCredit] = useState('');
  const [sourceKind, setSourceKind] = useState<KnowledgeSourceKind | undefined>(undefined);
  const [sourceRef, setSourceRef] = useState<string | undefined>(undefined);

  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [defectTags, setDefectTags] = useState<string[]>([]);
  const [params, setParams] = useState<Record<string, string | number | boolean>>({});

  // Structured hardware safety flags
  const [requiresEnclosure, setRequiresEnclosure] = useState(false);
  const [requiresHardenedNozzle, setRequiresHardenedNozzle] = useState(false);
  const [forbidAms, setForbidAms] = useState(false);
  const [forbiddenMaterials, setForbiddenMaterials] = useState<string[]>([]);
  const [hardwareWarning, setHardwareWarning] = useState('');

  const [trustLevel, setTrustLevel] = useState<KnowledgeTrustLevel>('community');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Unique real farm printers
  const farmModelSlugs = useMemo(() => {
    const set = new Set<string>();
    for (const p of printers) {
      if (p.model) set.add(p.model.toLowerCase());
    }
    return set;
  }, [printers]);

  const farmBrandSlugs = useMemo(() => {
    const set = new Set<string>();
    for (const p of printers) {
      if (p.brand) set.add(p.brand.toLowerCase());
    }
    return set;
  }, [printers]);

  const modelBySlug = useMemo(() => new Map(schema.models.map((m) => [m.slug, m])), [schema.models]);
  const materialByCode = useMemo(() => new Map(schema.materials.map((m) => [m.code, m])), [schema.materials]);

  // Initialize drawer state when opened or target changes
  useEffect(() => {
    if (!open) return;
    setError(null);
    setMediaFile(null);
    setContentTab('write');

    if (editingEntry) {
      const parts = splitTitleKicker(editingEntry.title);
      setTemplate(inferEntryTemplate(editingEntry));
      setKicker(parts.kicker ?? '');
      setTitle(parts.title);
      setSummary(editingEntry.summary ?? '');
      setContent(editingEntry.content ?? '');
      setSourceUrl(editingEntry.sourceUrl ?? '');
      setAuthorCredit(editingEntry.authorCredit ?? '');
      setSourceKind(editingEntry.sourceKind ?? undefined);
      setSourceRef(editingEntry.sourceRef ?? undefined);
      setSelectedBrands(editingEntry.appliesToBrands ?? []);
      setSelectedModels(editingEntry.appliesToModels ?? []);
      setSelectedMaterials(editingEntry.appliesToMaterials ?? []);
      setDefectTags(editingEntry.defectTags ?? []);
      setParams(extractUserParams(editingEntry.parameterPatch));
      const hf = editingEntry.hardwareFlags;
      setRequiresEnclosure(Boolean(hf?.requiresEnclosure));
      setRequiresHardenedNozzle(Boolean(hf?.requiresHardenedNozzle));
      setForbidAms(Boolean(hf?.forbidAms));
      setForbiddenMaterials(hf?.forbiddenMaterials ?? []);
      setHardwareWarning(hf?.warning ?? '');
      setTrustLevel(editingEntry.trustLevel);
      return;
    }

    if (seedDraft) {
      setTemplate(seedDraft.template);
      setKicker(seedDraft.kicker ?? '');
      setTitle(seedDraft.title);
      setSummary(seedDraft.summary ?? '');
      setContent(seedDraft.content);
      setSourceUrl('');
      setAuthorCredit(seedDraft.authorCredit ?? '');
      setSourceKind(seedDraft.sourceKind);
      setSourceRef(seedDraft.sourceRef);
      setSelectedBrands(seedDraft.appliesToBrands);
      setSelectedModels(seedDraft.appliesToModels);
      setSelectedMaterials(seedDraft.appliesToMaterials);
      setDefectTags(seedDraft.defectTags);
      setParams(extractUserParams(seedDraft.parameterPatch));
      setRequiresEnclosure(false);
      setRequiresHardenedNozzle(false);
      setForbidAms(false);
      setForbiddenMaterials([]);
      setHardwareWarning('');
      setTrustLevel(seedDraft.trustLevel ?? 'unverified');
      return;
    }

    // Fresh quick create
    setTemplate('quick_note');
    setKicker('');
    setTitle('');
    setSummary('');
    setContent('');
    setSourceUrl('');
    setAuthorCredit('');
    setSourceKind('manual');
    setSourceRef(undefined);
    setSelectedBrands(Array.from(farmBrandSlugs));
    setSelectedModels(Array.from(farmModelSlugs));
    setSelectedMaterials([]);
    setDefectTags([]);
    setParams({});
    setRequiresEnclosure(false);
    setRequiresHardenedNozzle(false);
    setForbidAms(false);
    setForbiddenMaterials([]);
    setHardwareWarning('');
    setTrustLevel('community');
  }, [open, editingEntry, seedDraft, farmBrandSlugs, farmModelSlugs]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const activeTemplateDef = useMemo(
    () => schema.templates.find((t) => t.id === template) ?? schema.templates[0],
    [schema.templates, template],
  );

  // Detect ABS/ASA/PC/PA-CF selected alongside open-frame printers
  const openFrameConflictModels = useMemo(() => {
    if (selectedMaterials.length === 0) return [];
    const allHighTemp = selectedMaterials.every((code) => materialByCode.get(code)?.enclosedOnly);
    if (!allHighTemp) return [];
    return selectedModels.filter((slug) => modelBySlug.get(slug)?.enclosed === false);
  }, [selectedMaterials, selectedModels, materialByCode, modelBySlug]);

  if (!open) return null;

  const toggleModel = (slug: string) => {
    const exists = selectedModels.includes(slug);
    const nextModels = exists ? selectedModels.filter((m) => m !== slug) : [...selectedModels, slug];
    setSelectedModels(nextModels);
    const brandSet = new Set(
      nextModels.map((m) => modelBySlug.get(m)?.brand).filter((b): b is string => Boolean(b)),
    );
    setSelectedBrands(Array.from(brandSet));
  };

  const applyMachinePreset = (mode: 'farm' | 'enclosed' | 'open' | 'all') => {
    if (mode === 'all') {
      setSelectedBrands([]);
      setSelectedModels([]);
      return;
    }
    if (mode === 'farm') {
      const models = Array.from(farmModelSlugs);
      const brands = Array.from(farmBrandSlugs);
      setSelectedModels(models);
      setSelectedBrands(brands);
      return;
    }
    const filtered = schema.models.filter((m) => (mode === 'enclosed' ? m.enclosed : !m.enclosed));
    setSelectedModels(filtered.map((m) => m.slug));
    setSelectedBrands(Array.from(new Set(filtered.map((m) => m.brand))));
  };

  const removeOpenFrameModels = () => {
    const safeModels = selectedModels.filter((slug) => modelBySlug.get(slug)?.enclosed !== false);
    setSelectedModels(safeModels);
    setSelectedBrands(
      Array.from(
        new Set(safeModels.map((m) => modelBySlug.get(m)?.brand).filter((b): b is string => Boolean(b))),
      ),
    );
    setRequiresEnclosure(true);
  };

  const toggleMaterial = (code: string) => {
    const exists = selectedMaterials.includes(code);
    const next = exists ? selectedMaterials.filter((m) => m !== code) : [...selectedMaterials, code];
    setSelectedMaterials(next);
    if (!exists) {
      const meta = materialByCode.get(code);
      if (meta?.abrasive) setRequiresHardenedNozzle(true);
      if (meta?.forbidAms) setForbidAms(true);
      if (meta?.enclosedOnly) setRequiresEnclosure(true);
    }
  };

  const toggleForbiddenMaterial = (code: string) => {
    setForbiddenMaterials((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const insertTemplateSkeleton = () => {
    const skel = lang === 'vi' ? activeTemplateDef.markdownSkeletonVi : activeTemplateDef.markdownSkeletonEn;
    setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${skel}` : skel));
    setContentTab('write');
  };

  const handleSubmit = async () => {
    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    const cleanUrl = sourceUrl.trim();

    if (!cleanTitle) {
      setError(bi('Vui lòng nhập tiêu đề tài liệu.', 'Please enter a title.'));
      return;
    }
    if (!cleanContent && !cleanUrl && !mediaFile) {
      setError(
        bi(
          'Vui lòng nhập nội dung (hoặc dán link / đính kèm video).',
          'Please enter content (or attach a video / source link).',
        ),
      );
      return;
    }

    const finalContent =
      cleanContent ||
      (cleanUrl ? `Nguồn tham khảo: ${cleanUrl}` : `Tài liệu media đính kèm: ${mediaFile?.name ?? 'video'}`);

    const entryType: KnowledgeEntryType =
      template === 'quick_note'
        ? cleanUrl ||
          mediaFile?.type.startsWith('video/') ||
          editingEntry?.mediaMimeType?.startsWith('video/')
          ? 'video_guide'
          : 'tip_advice'
        : activeTemplateDef.defaultEntryType;

    setBusy(true);
    setError(null);
    try {
      const payload = {
        template,
        entryType,
        kicker: kicker.trim() || undefined,
        title: cleanTitle,
        summary: summary.trim(),
        content: finalContent,
        sourceUrl: cleanUrl || null,
        authorCredit: authorCredit.trim(),
        sourceKind,
        sourceRef,
        appliesToBrands: selectedBrands,
        appliesToModels: selectedModels,
        appliesToMaterials: selectedMaterials,
        defectTags,
        parameterPatchJson: Object.keys(params).length > 0 ? params : {},
        hardwareFlags: {
          requiresEnclosure,
          requiresHardenedNozzle,
          forbidAms,
          forbiddenMaterials,
          warning: hardwareWarning.trim(),
        },
        trustLevel,
      };

      const saved = editingEntry
        ? await api.updateKnowledgeEntry(editingEntry.id, payload)
        : await api.createKnowledgeEntry(payload);

      if (mediaFile) {
        await api.uploadKnowledgeMedia(saved.id, mediaFile);
      }

      const fresh = await api.getKnowledgeDetail(saved.id);
      await onSaved(fresh, isEdit);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const activeTrustInfo = schema.trustLevels.find((t) => t.value === trustLevel);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="knowledge-editor-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
    >
      <button
        type="button"
        aria-label={bi('Đóng khung soạn thảo', 'Close editor')}
        onClick={onClose}
        className="h-full flex-1 cursor-default"
      />

      <aside className="flex h-full w-full max-w-[780px] flex-col border-l border-border bg-card shadow-2xl">
        {/* Sticky Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <div className="min-w-0">
            <h2 id="knowledge-editor-title" className="truncate text-sm font-semibold text-foreground">
              {isEdit
                ? bi('Chỉnh sửa tài liệu tri thức', 'Edit Knowledge Entry')
                : seedDraft
                  ? bi('Đúc kết Tri thức từ Mẫu QC', 'Create Knowledge from QC Sample')
                  : bi('Thêm vào Kho Tri thức', 'Add to Knowledge Base')}
            </h2>
            <p className="text-[11px] text-muted-foreground">
              {bi(
                'Chuẩn Knowledge Spec v1.0 — chọn khuôn mẫu trước, hệ thống chỉ hiện đúng các mục cần thiết.',
                'Knowledge Spec v1.0 — choose a template first to show only relevant fields.',
              )}
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={onClose}
            aria-label={bi('Đóng (Esc)', 'Close (Esc)')}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Template Mode Selector (4 clear horizontal modes) */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-foreground">
              {bi('Chọn khuôn mẫu tri thức', 'Knowledge Template')}
            </legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {schema.templates.map((tpl) => {
                const Icon = TEMPLATE_ICONS[tpl.id];
                const active = template === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplate(tpl.id)}
                    className={cn(
                      'flex flex-col items-start gap-1 rounded-md border px-3 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'border-border bg-muted/25 text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          active ? 'text-primary' : 'text-muted-foreground',
                        )}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-foreground">
                        {lang === 'vi' ? tpl.labelVi : tpl.labelEn}
                      </span>
                    </div>
                    <span className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                      {lang === 'vi' ? tpl.descriptionVi : tpl.descriptionEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 2. Core Identity: Kicker (optional) + Title + Summary + Author */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="grid gap-3 sm:grid-cols-12">
              {template !== 'quick_note' && (
                <div className="space-y-1.5 sm:col-span-4">
                  <Label htmlFor="kb-kicker">
                    {template === 'filament_spec'
                      ? bi('Hãng / Dòng nhựa', 'Filament Series')
                      : template === 'machine_profile'
                        ? bi('Nhóm máy', 'Machine Family')
                        : bi('Nhóm chủ đề', 'Topic Prefix')}
                  </Label>
                  <Input
                    id="kb-kicker"
                    value={kicker}
                    onChange={(e) => setKicker(e.target.value)}
                    placeholder={
                      template === 'filament_spec'
                        ? 'vd: CAILAB PETG'
                        : template === 'machine_profile'
                          ? 'vd: Bambu Dòng A'
                          : 'vd: Xử lý Support'
                    }
                    className="h-8 text-xs"
                  />
                </div>
              )}

              <div
                className={cn('space-y-1.5', template === 'quick_note' ? 'sm:col-span-12' : 'sm:col-span-8')}
              >
                <Label htmlFor="kb-title">{bi('Tiêu đề rõ ràng *', 'Title *')}</Label>
                <Input
                  id="kb-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    template === 'quick_note'
                      ? bi(
                          'vd: Mẹo sấy PETG trên bàn nhiệt 65°C trước khi in',
                          'e.g. Quick PETG bed-drying tip',
                        )
                      : template === 'filament_spec'
                        ? bi(
                            'vd: Thông số chuẩn 0.4mm cho PLA+, PLA Matte',
                            'e.g. 0.4mm Standard Settings for PLA+',
                          )
                        : template === 'machine_profile'
                          ? bi(
                              'vd: Hồ sơ phần cứng, vòi & quạt làm mát chuẩn',
                              'e.g. Hardware limits, nozzle & cooling spec',
                            )
                          : bi(
                              'vd: Khử kéo tơ & rỗ seam khi in PETG',
                              'e.g. Eliminate PETG stringing & seam pitting',
                            )
                  }
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="space-y-1.5 sm:col-span-8">
                <Label htmlFor="kb-summary">
                  {bi(
                    'Tóm tắt 1 dòng (tùy chọn — tự lấy từ dòng đầu nếu bỏ trống)',
                    '1-line summary (optional)',
                  )}
                </Label>
                <Input
                  id="kb-summary"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder={bi(
                    'vd: Vòi 235°C, bàn 75°C, quạt 30–60%, sấy 65°C 6h.',
                    'Short takeaway for fast scanning',
                  )}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-4">
                <Label htmlFor="kb-author">{bi('Nguồn / Tác giả', 'Source / Author')}</Label>
                <Input
                  id="kb-author"
                  value={authorCredit}
                  onChange={(e) => setAuthorCredit(e.target.value)}
                  placeholder={bi('vd: CAILAB, Tony Swift, Xưởng', 'e.g. CAILAB, Shop QC')}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </div>

          {/* 3. Visual Machine & Material Scope Pickers (ZERO comma typing!) */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                {bi('Phạm vi máy áp dụng', 'Machine Scope')}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {farmModelSlugs.size > 0 && (
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    onClick={() => applyMachinePreset('farm')}
                  >
                    {bi('Máy xưởng', 'Farm printers')}
                  </Button>
                )}
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => applyMachinePreset('enclosed')}
                >
                  {bi('Chỉ buồng kín', 'Enclosed only')}
                </Button>
                <Button type="button" size="xs" variant="outline" onClick={() => applyMachinePreset('open')}>
                  {bi('Khung hở', 'Open frame')}
                </Button>
                <Button type="button" size="xs" variant="ghost" onClick={() => applyMachinePreset('all')}>
                  {bi('Mọi máy', 'All machines')}
                </Button>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
              {schema.brands.map((brand) => {
                const brandModels = schema.models.filter((m) => m.brand === brand.slug);
                return (
                  <div key={brand.slug} className="flex flex-wrap items-center gap-1.5">
                    <span className="w-20 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {brand.label}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {brandModels.map((m) => {
                        const active = selectedModels.includes(m.slug);
                        const inFarm = farmModelSlugs.has(m.slug);
                        return (
                          <button
                            key={m.slug}
                            type="button"
                            onClick={() => toggleModel(m.slug)}
                            title={
                              m.enclosed
                                ? bi('Buồng kín CoreXY', 'Enclosed')
                                : bi('Khung hở (không in ABS/ASA)', 'Open frame')
                            }
                            className={cn(
                              'inline-flex h-7 items-center gap-1.5 rounded-sm border px-2 font-mono text-[11px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              active
                                ? 'border-primary bg-primary text-primary-foreground font-medium'
                                : 'border-border bg-card text-foreground/85 hover:border-foreground/35',
                            )}
                          >
                            {inFarm && (
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 rounded-full',
                                  active ? 'bg-primary-foreground' : 'bg-primary',
                                )}
                                aria-hidden="true"
                              />
                            )}
                            <span>{m.slug}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                <span>
                  {selectedModels.length === 0
                    ? bi('Đang áp dụng chung cho mọi dòng máy.', 'Applies to all printer models.')
                    : bi(
                        `Đã chọn ${selectedModels.length} dòng máy (${selectedBrands.join(', ').toUpperCase()}).`,
                        `Selected ${selectedModels.length} models (${selectedBrands.join(', ').toUpperCase()}).`,
                      )}
                </span>
                {farmModelSlugs.size > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                    {bi('Chấm xanh = máy có tại xưởng', 'Dot = in your farm')}
                  </span>
                )}
              </div>
            </div>

            {/* Materials chip picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  {bi('Vật liệu áp dụng', 'Materials')}
                </span>
                {selectedMaterials.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedMaterials([])}
                    className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {bi('Bỏ chọn nhựa', 'Clear materials')}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {schema.materials.map((mat) => {
                  const active = selectedMaterials.includes(mat.code);
                  return (
                    <button
                      key={mat.code}
                      type="button"
                      onClick={() => toggleMaterial(mat.code)}
                      className={cn(
                        'inline-flex h-7 items-center gap-1 rounded-sm border px-2 font-mono text-[11px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'border-primary bg-primary text-primary-foreground font-medium'
                          : 'border-border bg-card text-foreground/85 hover:border-foreground/35',
                      )}
                    >
                      <span>{mat.label}</span>
                      {mat.enclosedOnly && (
                        <span
                          className={cn(
                            'text-[9.5px] font-sans',
                            active ? 'text-primary-foreground/80' : 'text-warning',
                          )}
                        >
                          {bi('Kín', 'Enc')}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live hardware conflict warning with 1-click fix */}
            {openFrameConflictModels.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning/45 bg-warning/10 px-3 py-2 text-xs text-foreground">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                  <span>
                    {bi(
                      `Nhựa ${selectedMaterials.join('/')} cần buồng kín nhưng đang chọn máy khung hở (${openFrameConflictModels.join(', ')}).`,
                      `${selectedMaterials.join('/')} requires an enclosure, but open-frame models (${openFrameConflictModels.join(', ')}) are selected.`,
                    )}
                  </span>
                </div>
                <Button type="button" size="xs" variant="warning" onClick={removeOpenFrameModels}>
                  {bi('Bỏ máy khung hở', 'Remove open-frame')}
                </Button>
              </div>
            )}
          </div>

          {/* 4. Visual Parameter Builder (Hidden on Quick Note to keep capture effortless!) */}
          {activeTemplateDef.showParamsBuilder && (
            <div className="border-t border-border pt-4">
              <KnowledgeParamBuilder
                params={params}
                catalog={schema.parameters}
                recommendedKeys={activeTemplateDef.recommendedParams}
                onChange={setParams}
              />
            </div>
          )}

          {/* 5. Hardware Safety Flags (Shown for Filament Spec & Machine Profile) */}
          {activeTemplateDef.showHardwareFlags && (
            <div className="space-y-3 border-t border-border pt-4">
              <span className="text-xs font-semibold text-foreground">
                {bi('Ràng buộc & Cảnh báo an toàn phần cứng', 'Hardware Safety Constraints')}
              </span>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="flex items-center gap-2 rounded-md border border-border bg-muted/20 px-3 py-2 text-xs text-foreground">
                  <Checkbox
                    id="kb-hw-enclosure"
                    checked={requiresEnclosure}
                    onCheckedChange={setRequiresEnclosure}
                    aria-label={bi('Cần buồng kín', 'Requires enclosure')}
                  />
                  <label htmlFor="kb-hw-enclosure" className="cursor-pointer select-none">
                    {bi('Cần buồng kín', 'Requires enclosure')}
                  </label>
                </div>
                <div className="flex items-center gap-2 rounded-md border border-border bg-muted/20 px-3 py-2 text-xs text-foreground">
                  <Checkbox
                    id="kb-hw-nozzle"
                    checked={requiresHardenedNozzle}
                    onCheckedChange={setRequiresHardenedNozzle}
                    aria-label={bi('Cần vòi thép cứng', 'Hardened nozzle')}
                  />
                  <label htmlFor="kb-hw-nozzle" className="cursor-pointer select-none">
                    {bi('Cần vòi thép cứng', 'Hardened nozzle')}
                  </label>
                </div>
                <div className="flex items-center gap-2 rounded-md border border-border bg-muted/20 px-3 py-2 text-xs text-foreground">
                  <Checkbox
                    id="kb-hw-ams"
                    checked={forbidAms}
                    onCheckedChange={setForbidAms}
                    aria-label={bi('Cấm nạp AMS / ACE', 'No AMS / ACE')}
                  />
                  <label htmlFor="kb-hw-ams" className="cursor-pointer select-none">
                    {bi('Cấm nạp AMS / ACE', 'Forbid AMS / ACE')}
                  </label>
                </div>
              </div>

              {template === 'machine_profile' && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {bi(
                      'Vật liệu CẤM in trên máy này (kích hoạt cảnh báo đỏ Tầng 1):',
                      'Forbidden materials on this machine (Tier 1 alert):',
                    )}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {['ABS', 'ASA', 'PC', 'PA-CF', 'PLA-CF', 'PETG-CF', 'PLA-GLOW'].map((code) => {
                      const active = forbiddenMaterials.includes(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => toggleForbiddenMaterial(code)}
                          className={cn(
                            'h-6 rounded-sm border px-2 font-mono text-[11px] transition-colors cursor-pointer',
                            active
                              ? 'border-destructive bg-destructive text-destructive-foreground font-medium'
                              : 'border-border bg-card text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="kb-hw-warning">
                  {bi('Lời cảnh báo nổi bật (tùy chọn)', 'Highlight safety warning (optional)')}
                </Label>
                <Input
                  id="kb-hw-warning"
                  value={hardwareWarning}
                  onChange={(e) => setHardwareWarning(e.target.value)}
                  placeholder={bi(
                    'vd: Chỉ in bằng cuộn ngoài, cấm nạp qua AMS Lite / ACE Pro.',
                    'e.g. Feed from external spool only; do not load via AMS/ACE Pro.',
                  )}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}

          {/* 6. Content Editor (Write / Live Preview + 1-click Template Skeleton) */}
          <div className="space-y-2 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Label htmlFor="kb-content" className="font-semibold text-foreground">
                  {template === 'quick_note'
                    ? bi('Nội dung ghi chú / Mẹo', 'Notes / Takeaways')
                    : bi('Nội dung chi tiết (Markdown)', 'Detailed Guide (Markdown)')}
                </Label>
                <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => setContentTab('write')}
                    className={cn(
                      'inline-flex h-6 items-center gap-1 rounded-sm px-2 text-[11px] font-medium cursor-pointer',
                      contentTab === 'write'
                        ? 'bg-card text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <PenLine className="h-3 w-3" aria-hidden="true" />
                    {bi('Soạn thảo', 'Write')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setContentTab('preview')}
                    className={cn(
                      'inline-flex h-6 items-center gap-1 rounded-sm px-2 text-[11px] font-medium cursor-pointer',
                      contentTab === 'preview'
                        ? 'bg-card text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    {bi('Xem trước', 'Preview')}
                  </button>
                </div>
              </div>

              <Button type="button" size="xs" variant="ghost" onClick={insertTemplateSkeleton}>
                <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
                {bi('Chèn khung gợi ý', 'Insert template')}
              </Button>
            </div>

            {contentTab === 'write' ? (
              <textarea
                id="kb-content"
                rows={template === 'quick_note' ? 4 : 7}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={
                  template === 'quick_note'
                    ? bi(
                        'Viết vài gạch đầu dòng ngắn gọn hoặc dán link video bên dưới là đủ...',
                        'A few concise bullet points or paste a video link below...',
                      )
                    : bi(
                        'Hỗ trợ tiêu đề ##, danh sách -, bảng | ... | và khung cảnh báo > CẢNH BÁO: ...',
                        'Supports ## headings, bullet lists, | tables |, and > WARNING: callouts...',
                      )
                }
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35"
              />
            ) : (
              <div className="min-h-[120px] rounded-md border border-border bg-muted/20 p-3.5">
                {content.trim() ? (
                  <KnowledgeMarkdownView content={content} />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {bi('Chưa có nội dung để xem trước.', 'Nothing to preview yet.')}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 7. Video / Link / Attachment */}
          <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="kb-source-url">
                {bi('Link nguồn / Video (YouTube, FB, Wiki…)', 'Source / Video URL')}
              </Label>
              <Input
                id="kb-source-url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://youtube.com/..."
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label>{bi('Đính kèm Video (MP4/WebM) hoặc Ảnh', 'Attach Video or Image')}</Label>
              <label className="inline-flex h-8 w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-accent">
                <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {mediaFile
                    ? mediaFile.name
                    : editingEntry?.mediaFilename
                      ? bi(
                          `Đang có: ${editingEntry.mediaFilename} (bấm để thay)`,
                          `Attached: ${editingEntry.mediaFilename}`,
                        )
                      : bi('Chọn file Video / Ảnh...', 'Choose Video / Image...')}
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,image/*"
                  className="hidden"
                  onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          </div>

          {/* 8. Defect Tags (when relevant) */}
          {activeTemplateDef.showDefectTags && (
            <div className="space-y-1.5 border-t border-border pt-4">
              <span className="text-xs font-semibold text-foreground">
                {bi('Nhãn lỗi & từ khóa tra cứu', 'Defect & Topic Tags')}
              </span>
              <DefectTagInput
                value={defectTags}
                suggestedTags={suggestedTags}
                customTags={customTags}
                onChange={setDefectTags}
                compact
              />
            </div>
          )}

          {/* 9. Trust Level Lifecycle Selector with explicit engine effect */}
          <fieldset className="space-y-2 border-t border-border pt-4">
            <legend className="text-xs font-semibold text-foreground">
              {bi('Trạng thái duyệt & Mức kích hoạt Engine', 'Review Status & Engine Activation')}
            </legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {schema.trustLevels.map((tl) => {
                const active = trustLevel === tl.value;
                return (
                  <button
                    key={tl.value}
                    type="button"
                    onClick={() => setTrustLevel(tl.value)}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? tl.value === 'factory_verified'
                          ? 'border-success bg-success/12 text-foreground font-semibold'
                          : tl.value === 'unverified'
                            ? 'border-warning bg-warning/12 text-foreground font-semibold'
                            : 'border-primary bg-primary/12 text-foreground font-semibold'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {tl.value === 'factory_verified' ? (
                        <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                      ) : tl.value === 'unverified' ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      )}
                      {lang === 'vi' ? tl.labelVi : tl.labelEn}
                    </span>
                    {active && (
                      <Badge
                        variant={
                          tl.value === 'factory_verified'
                            ? 'success'
                            : tl.value === 'unverified'
                              ? 'warning'
                              : 'info'
                        }
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {bi('Đang chọn', 'Active')}
                      </Badge>
                    )}
                  </button>
                );
              })}
            </div>
            {activeTrustInfo && (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {lang === 'vi' ? activeTrustInfo.engineEffectVi : activeTrustInfo.engineEffectEn}
              </p>
            )}
          </fieldset>
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/25 px-5 py-3">
          <div className="text-[11px] text-muted-foreground">
            {Object.keys(params).length > 0 && (
              <span className="tabular-nums">
                {bi(`${Object.keys(params).length} thông số`, `${Object.keys(params).length} params`)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={onClose}>
              {bi('Hủy', 'Cancel')}
            </Button>
            <Button type="button" size="sm" disabled={busy} onClick={() => void handleSubmit()}>
              {busy
                ? bi('Đang lưu...', 'Saving...')
                : isEdit
                  ? bi('Lưu thay đổi', 'Save Changes')
                  : trustLevel === 'unverified'
                    ? bi('Lưu vào Chờ duyệt', 'Save to Review Queue')
                    : bi('Lưu tài liệu', 'Save Entry')}
            </Button>
          </div>
        </div>
      </aside>
    </div>
  );
}
