import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/api';
import { formatDefectTagLabel } from '@/components/dataset/DefectTagInput';
import { KnowledgeMarkdownView, ParameterSpecTable } from '@/components/dataset/KnowledgeMarkdownView';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DocumentReaderSkeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n';
import { exportEntryToSpecMarkdown, inferEntryTemplate } from '@/lib/knowledge-spec-helpers';
import { splitTitleKicker } from '@/lib/markdown-blocks';
import type { KnowledgeEntryRecord, KnowledgeTemplateId, KnowledgeTrustLevel } from '@/types';

interface Props {
  entry: KnowledgeEntryRecord | null;
  loading: boolean;
  hasPrev?: boolean;
  hasNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
  onEdit?: (entry: KnowledgeEntryRecord) => void;
  onChangeTrust?: (entry: KnowledgeEntryRecord, nextTrust: KnowledgeTrustLevel) => Promise<void>;
  onDelete?: (entry: KnowledgeEntryRecord) => Promise<void>;
  onSelectTag?: (tag: string) => void;
}

export function DatasetKnowledgeReaderDrawer({
  entry,
  loading,
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
  onClose,
  onEdit,
  onChangeTrust,
  onDelete,
  onSelectTag,
}: Props) {
  const { bi, lang } = useI18n();
  const [trustBusy, setTrustBusy] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  useEffect(() => {
    if (!entry && !loading) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (
        e.key === 'ArrowLeft' &&
        hasPrev &&
        onPrev &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        onPrev();
      } else if (
        e.key === 'ArrowRight' &&
        hasNext &&
        onNext &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entry, loading, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!entry && !loading) return null;

  const templateLabel = (t: KnowledgeTemplateId) => {
    if (t === 'filament_spec') return bi('Công thức nhựa', 'Filament Spec');
    if (t === 'machine_profile') return bi('Hồ sơ máy', 'Machine Profile');
    if (t === 'troubleshooting') return bi('Xử lý lỗi', 'Troubleshooting');
    return bi('Ghi chú / Video', 'Note / Video');
  };

  const parts = entry ? splitTitleKicker(entry.title) : null;
  const tpl = entry ? inferEntryTemplate(entry) : null;

  const handleTrustUpdate = async (next: KnowledgeTrustLevel) => {
    if (!entry || !onChangeTrust) return;
    setTrustBusy(true);
    try {
      await onChangeTrust(entry, next);
    } finally {
      setTrustBusy(false);
    }
  };

  const handleCopySpecMd = () => {
    if (!entry) return;
    const md = exportEntryToSpecMarkdown(entry);
    void navigator.clipboard?.writeText(md);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  const hf = entry?.hardwareFlags;
  const hasSafetyBadges = Boolean(
    hf &&
      (hf.requiresEnclosure || hf.requiresHardenedNozzle || hf.forbidAms || hf.forbiddenMaterials.length > 0),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="knowledge-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
    >
      <button
        type="button"
        aria-label={bi('Đóng khung đọc', 'Close reader')}
        onClick={onClose}
        className="h-full flex-1 cursor-default"
      />

      <aside className="flex h-full w-full max-w-[820px] flex-col border-l border-border bg-card shadow-2xl">
        {/* Top Utility Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-2.5">
          <div className="flex items-center gap-1.5">
            {onPrev && onNext && (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={!hasPrev}
                  onClick={onPrev}
                  aria-label={bi('Bài trước (←)', 'Previous doc')}
                  className="h-7 w-7"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={!hasNext}
                  onClick={onNext}
                  aria-label={bi('Bài tiếp (→)', 'Next doc')}
                  className="h-7 w-7"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </>
            )}
            {tpl && (
              <span className="ml-1 text-[11px] font-medium text-muted-foreground">{templateLabel(tpl)}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {entry && (
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={handleCopySpecMd}
                title={bi('Copy bài viết theo chuẩn Markdown Spec v1', 'Copy as Spec v1 Markdown')}
              >
                {copiedMd ? (
                  <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedMd ? bi('Đã copy', 'Copied') : 'MD'}</span>
              </Button>
            )}
            {entry && onEdit && (
              <Button type="button" size="xs" variant="secondary" onClick={() => onEdit(entry)}>
                <Pencil className="h-3 w-3" aria-hidden="true" />
                <span>{bi('Sửa', 'Edit')}</span>
              </Button>
            )}
            {entry?.sourceUrl && (
              <a
                href={entry.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-secondary px-2.5 text-xs font-medium text-secondary-foreground hover:bg-accent"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span>{bi('Nguồn', 'Source')}</span>
              </a>
            )}
            {entry && onDelete && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => void onDelete(entry)}
                aria-label={bi('Xóa tài liệu', 'Delete document')}
                className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={onClose}
              aria-label={bi('Đóng (Esc)', 'Close (Esc)')}
              className="h-7 w-7"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Scrollable Document Body */}
        {loading && !entry?.content ? (
          <DocumentReaderSkeleton />
        ) : (
          entry &&
          parts && (
            <div className="flex-1 overflow-y-auto">
              {/* Document Header (heading leads directly — clean inline metadata underneath) */}
              <header className="space-y-2 border-b border-border px-6 py-4">
                <h2
                  id="knowledge-drawer-title"
                  className="text-lg font-semibold leading-snug tracking-tight text-foreground"
                >
                  {parts.title}
                </h2>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {parts.kicker && (
                      <Badge variant="secondary" className="font-mono text-[10.5px]">
                        {parts.kicker}
                      </Badge>
                    )}
                    {entry.trustLevel === 'factory_verified' ? (
                      <Badge variant="success" className="gap-1">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {bi('Chuẩn xưởng', 'Factory Verified')}
                      </Badge>
                    ) : entry.trustLevel === 'unverified' ? (
                      <Badge variant="warning" className="gap-1">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {bi('Chờ duyệt', 'Pending Review')}
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="gap-1">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {bi('Tham khảo', 'Community')}
                      </Badge>
                    )}
                    {entry.isAiGenerated && (
                      <Badge variant="info" className="gap-1">
                        <Bot className="h-3 w-3" aria-hidden="true" />
                        {bi('AI chuẩn hóa', 'AI Drafted')}
                      </Badge>
                    )}
                  </div>

                  {/* Quick promotion/demotion for already-reviewed entries */}
                  {onChangeTrust && entry.trustLevel !== 'unverified' && (
                    <div className="flex items-center gap-1">
                      {entry.trustLevel === 'community' ? (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={trustBusy}
                          onClick={() => void handleTrustUpdate('factory_verified')}
                        >
                          <ShieldCheck className="h-3 w-3 text-success" aria-hidden="true" />
                          {bi('Nâng lên Chuẩn xưởng', 'Promote to Verified')}
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={trustBusy}
                          onClick={() => void handleTrustUpdate('community')}
                        >
                          {bi('Hạ về Tham khảo', 'Set Community')}
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {entry.summary && (
                  <p className="text-xs leading-relaxed text-muted-foreground">{entry.summary}</p>
                )}
              </header>

              {/* Pending Review Action Bar (Human-in-the-Loop Gate) */}
              {entry.trustLevel === 'unverified' && onChangeTrust && (
                <div className="border-b border-border bg-warning/10 px-6 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2 text-xs">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                      <div>
                        <div className="font-semibold text-foreground">
                          {bi('Bản nháp đang chờ bạn duyệt', 'Pending your review')}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {bi(
                            'Bài ở trạng thái này chưa chạy vào bộ chẩn đoán G-code. Kiểm tra thông số bên dưới rồi chọn mức duyệt:',
                            'Inactive in G-code analysis until approved. Inspect parameters below and approve:',
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {onEdit && (
                        <Button type="button" size="xs" variant="outline" onClick={() => onEdit(entry)}>
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          {bi('Sửa trước', 'Edit first')}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="xs"
                        variant="secondary"
                        disabled={trustBusy}
                        onClick={() => void handleTrustUpdate('community')}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {bi('Duyệt → Tham khảo', 'Approve (Reference)')}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        disabled={trustBusy}
                        onClick={() => void handleTrustUpdate('factory_verified')}
                      >
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {bi('Xác thực → Chuẩn xưởng', 'Verify (Engine Active)')}
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Machine Scope Strip */}
              <div className="grid gap-3 border-b border-border bg-muted/35 px-6 py-2.5 text-xs sm:grid-cols-3">
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground">
                    {bi('Hãng áp dụng', 'Brands')}
                  </div>
                  <div className="mt-0.5 font-medium uppercase text-foreground">
                    {entry.appliesToBrands.join(', ') || bi('Tất cả', 'All')}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground">
                    {bi('Dòng máy cụ thể', 'Models')}
                  </div>
                  <div className="mt-0.5 font-mono text-[11.5px] text-foreground">
                    {entry.appliesToModels.length > 0
                      ? entry.appliesToModels.join(', ')
                      : bi('Mọi dòng máy', 'Any model')}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground">
                    {bi('Vật liệu', 'Materials')}
                  </div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-medium text-foreground">
                    {entry.appliesToMaterials.join(', ') || bi('Chung', 'General')}
                  </div>
                </div>
              </div>

              {/* Structured Hardware Constraints Strip */}
              {hasSafetyBadges && hf && (
                <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-destructive/6 px-6 py-2">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden="true" />
                  {hf.requiresEnclosure && (
                    <Badge variant="warning">{bi('Bắt buộc buồng kín', 'Requires enclosure')}</Badge>
                  )}
                  {hf.requiresHardenedNozzle && (
                    <Badge variant="warning">
                      {bi('Bắt buộc vòi thép cứng', 'Hardened nozzle required')}
                    </Badge>
                  )}
                  {hf.forbidAms && (
                    <Badge variant="destructive">{bi('Cấm nạp AMS / ACE Pro', 'No AMS / ACE Pro')}</Badge>
                  )}
                  {hf.forbiddenMaterials.length > 0 && (
                    <Badge variant="destructive">
                      {bi('Cấm nhựa:', 'Forbidden:')} {hf.forbiddenMaterials.join(', ')}
                    </Badge>
                  )}
                </div>
              )}

              {/* Rendered Content + Parameter Table */}
              <div className="space-y-5 px-6 py-5">
                {entry.hasMedia && entry.mediaUrl && (
                  <div className="overflow-hidden rounded-md border border-border bg-black/90">
                    {entry.mediaMimeType?.startsWith('video/') ? (
                      <video
                        controls
                        preload="metadata"
                        src={api.knowledgeMediaUrl(entry.id)}
                        className="max-h-80 w-full"
                      >
                        <track kind="captions" />
                      </video>
                    ) : (
                      <img
                        src={api.knowledgeMediaUrl(entry.id)}
                        alt={parts.title}
                        className="max-h-80 w-full object-contain"
                      />
                    )}
                  </div>
                )}

                <KnowledgeMarkdownView content={entry.content} />

                <ParameterSpecTable data={entry.parameterPatch} />

                <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5 text-[11px] text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {entry.defectTags.map((tag) =>
                      onSelectTag ? (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            onSelectTag(tag);
                            onClose();
                          }}
                          className="rounded-sm bg-muted px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                        >
                          #{formatDefectTagLabel(tag, lang)}
                        </button>
                      ) : (
                        <span
                          key={tag}
                          className="rounded-sm bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                        >
                          #{formatDefectTagLabel(tag, lang)}
                        </span>
                      ),
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {entry.sourceRef && (
                      <span className="font-mono text-[10.5px] opacity-80">{entry.sourceRef}</span>
                    )}
                    {entry.authorCredit && <span>{entry.authorCredit}</span>}
                  </div>
                </footer>
              </div>
            </div>
          )
        )}
      </aside>
    </div>
  );
}
