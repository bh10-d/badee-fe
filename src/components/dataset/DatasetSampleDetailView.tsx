import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ImagePlus,
  MessageSquarePlus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/api';
import { DefectTagInput, formatDefectTagLabel } from '@/components/dataset/DefectTagInput';
import { ParameterSpecTable } from '@/components/dataset/KnowledgeMarkdownView';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import type { DatasetMediaAngle, DatasetSampleDetail } from '@/types';

interface Props {
  sample: DatasetSampleDetail;
  suggestedTags: string[];
  customTags: string[];
  onBack: () => void;
  onRefresh: (id: string) => Promise<void>;
  onDeleted: () => Promise<void>;
  onPromoteToKnowledge?: (sample: DatasetSampleDetail) => void;
}

export function DatasetSampleDetailView({
  sample,
  suggestedTags,
  customTags,
  onBack,
  onRefresh,
  onDeleted,
  onPromoteToKnowledge,
}: Props) {
  const { bi, lang } = useI18n();
  const [uploadAngle, setUploadAngle] = useState<DatasetMediaAngle>('overall');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [addingNote, setAddingNote] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteTags, setNoteTags] = useState<string[]>([]);
  const [noteRec, setNoteRec] = useState('');
  const [copiedHint, setCopiedHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!lightboxUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxUrl(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxUrl]);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      for (const f of Array.from(files)) {
        await api.uploadDatasetMedia(sample.id, f, { angleTag: uploadAngle });
      }
      await onRefresh(sample.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddHumanNote = async () => {
    if (!noteText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.addDatasetAnnotation(sample.id, {
        authorType: 'qc',
        defectTags: noteTags,
        observations: noteText.trim(),
        recommendedChanges: noteRec.trim() || null,
      });
      setNoteText('');
      setNoteTags([]);
      setNoteRec('');
      setAddingNote(false);
      await onRefresh(sample.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAi = async (annotationId: string, status: 'agreed' | 'rejected') => {
    setBusy(true);
    setError(null);
    try {
      await api.verifyAiAnnotation(annotationId, { humanVerification: status });
      await onRefresh(sample.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSample = async () => {
    const ok = window.confirm(
      bi(
        `Xóa vĩnh viễn mẫu "${sample.title}" cùng toàn bộ ảnh/video/G-code?`,
        `Permanently delete sample "${sample.title}" and all its files?`,
      ),
    );
    if (!ok) return;
    setBusy(true);
    try {
      await api.deleteDatasetSample(sample.id);
      await onDeleted();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const copyAntigravityPrompt = () => {
    const prompt = `Soi ảnh và phân tích thông số mẫu dataset ${sample.id} (${sample.title}) rồi ghi nhận định AI Vision vào hệ thống.`;
    void navigator.clipboard?.writeText(prompt);
    setCopiedHint(true);
    setTimeout(() => setCopiedHint(false), 2000);
  };

  const outcomeBadge =
    sample.outcome === 'pass'
      ? { variant: 'success' as const, label: bi('Đạt', 'Pass') }
      : sample.outcome === 'minor_issues'
        ? { variant: 'warning' as const, label: bi('Lỗi nhẹ', 'Minor') }
        : sample.outcome === 'fail'
          ? { variant: 'destructive' as const, label: bi('Hỏng', 'Failed') }
          : { variant: 'outline' as const, label: bi('Chưa đánh giá', 'Unreviewed') };

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-center gap-3">
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
            {bi('Quay lại', 'Back')}
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">{sample.title}</h2>
              <Badge variant={outcomeBadge.variant}>{outcomeBadge.label}</Badge>
              <Badge variant="outline" className="uppercase">
                {sample.printerBrand} {sample.printerModel}
              </Badge>
              <Badge variant="secondary">{sample.materialCode}</Badge>
            </div>
            <div className="mt-0.5 flex flex-wrap gap-3 text-xs text-muted-foreground tabular-nums">
              <span>Nozzle {sample.nozzleMm}mm</span>
              {sample.layerHeightMm && <span>Layer {sample.layerHeightMm}mm</span>}
              {sample.nozzleTempC && (
                <span>
                  {sample.nozzleTempC}°C / {sample.bedTempC ?? '--'}°C
                </span>
              )}
              {sample.outerWallSpeedMmS && <span>Outer {sample.outerWallSpeedMmS} mm/s</span>}
              {sample.filamentBrand && <span>{sample.filamentBrand}</span>}
              <span className="font-mono text-[11px] opacity-75">ID: {sample.id}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onPromoteToKnowledge && (
            <Button type="button" variant="secondary" size="sm" onClick={() => onPromoteToKnowledge(sample)}>
              <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {bi('Lưu thành Tri thức', 'Save as Knowledge')}
            </Button>
          )}
          {sample.hasGcode && (
            <a
              href={api.datasetGcodeDownloadUrl(sample.id)}
              className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-accent"
            >
              <Download className="h-3.5 w-3.5" />
              G-code
            </a>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void handleDeleteSample()}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {bi('Xóa mẫu', 'Delete')}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-sm border-l-2 border-l-destructive bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Flat Workspace Container (1px structural hairlines, zero nested cards-in-cards) */}
      <div className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
        {/* Media Gallery */}
        <section className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {bi('Hình ảnh & Video thực tế', 'Photos & Videos')} ({sample.media.length})
            </h3>
            <div className="flex items-center gap-2">
              <Select
                value={uploadAngle}
                onChange={(e) => setUploadAngle(e.target.value as DatasetMediaAngle)}
                className="h-8 w-36 text-xs"
                aria-label={bi('Góc chụp', 'Angle')}
              >
                <option value="overall">{bi('Toàn cảnh', 'Overall')}</option>
                <option value="top_surface">{bi('Mặt trên', 'Top surface')}</option>
                <option value="overhang">{bi('Gầm / Overhang', 'Overhang')}</option>
                <option value="seam">Seam</option>
                <option value="first_layer">{bi('Lớp đáy', 'First layer')}</option>
                <option value="defect_closeup">{bi('Cận cảnh lỗi', 'Closeup')}</option>
                <option value="timelapse">Video / Timelapse</option>
              </Select>
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-accent">
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{bi('Thêm ảnh / video', 'Add media')}</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/mp4,video/webm,video/quicktime,.gcode,.3mf"
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => {
                    void handleUpload(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {sample.media.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              {bi('Chưa có ảnh hoặc video cho mẫu này.', 'No photos or videos attached yet.')}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {sample.media.map((m) => (
                <div key={m.id} className="overflow-hidden rounded-sm border border-border bg-muted/40">
                  {m.kind === 'photo' ? (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(api.datasetMediaUrl(m.id))}
                      className="block w-full cursor-pointer overflow-hidden"
                    >
                      <img
                        src={api.datasetMediaUrl(m.id)}
                        alt={m.filename}
                        className="aspect-video w-full object-cover"
                      />
                    </button>
                  ) : m.kind === 'video' ? (
                    <video
                      controls
                      preload="metadata"
                      src={api.datasetMediaUrl(m.id)}
                      className="aspect-video w-full bg-black"
                    >
                      <track kind="captions" />
                    </video>
                  ) : (
                    <div className="flex aspect-video items-center justify-center text-xs text-muted-foreground">
                      {m.filename}
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-border bg-card px-2.5 py-1.5 text-[11px] text-muted-foreground">
                    <span className="truncate font-medium text-foreground/80">{m.angleTag}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteDatasetMedia(m.id);
                        await onRefresh(sample.id);
                      }}
                      aria-label="Delete media"
                      className="hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Side-by-Side Comparison: QC vs AI Vision */}
        <section className="grid divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {/* Left: Human / QC Notes */}
          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <UserCheck className="h-4 w-4 text-primary" />
                <span>{bi('Nhận định QC & Vận hành', 'QC & Operator Notes')}</span>
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={() => setAddingNote((v) => !v)}>
                <MessageSquarePlus className="h-3.5 w-3.5" />
                {bi('Thêm note', 'Add note')}
              </Button>
            </div>

            {addingNote && (
              <div className="space-y-2.5 border-y border-border py-3">
                <DefectTagInput
                  value={noteTags}
                  suggestedTags={suggestedTags}
                  customTags={customTags}
                  onChange={setNoteTags}
                  compact
                />
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder={bi('Ghi chú quan sát thực tế...', 'Real-world observations...')}
                  className="w-full rounded-sm border border-input bg-background px-2.5 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <textarea
                  rows={2}
                  value={noteRec}
                  onChange={(e) => setNoteRec(e.target.value)}
                  placeholder={bi('Gợi ý điều chỉnh (tùy chọn)...', 'Recommended adjustments (optional)...')}
                  className="w-full rounded-sm border border-input bg-background px-2.5 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setAddingNote(false)}>
                    {bi('Hủy', 'Cancel')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || !noteText.trim()}
                    onClick={() => void handleAddHumanNote()}
                  >
                    {bi('Lưu ghi chú', 'Save note')}
                  </Button>
                </div>
              </div>
            )}

            {sample.humanAnnotations.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {bi('Chưa có ghi chú từ QC.', 'No human QC notes yet.')}
              </p>
            ) : (
              <div className="divide-y divide-border/70">
                {sample.humanAnnotations.map((a) => (
                  <div key={a.id} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {a.authorName || a.authorType.toUpperCase()}
                      </span>
                      <span className="tabular-nums">{new Date(a.createdAt).toLocaleString()}</span>
                    </div>
                    {a.defectTags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {a.defectTags.map((t) => (
                          <span
                            key={t}
                            className="rounded-sm bg-muted px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
                          >
                            #{formatDefectTagLabel(t, lang)}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                      {a.observations}
                    </p>
                    {a.suspectedCauses && (
                      <p className="text-xs text-muted-foreground">
                        <strong className="text-foreground/80">{bi('Nguyên nhân:', 'Cause:')}</strong>{' '}
                        {a.suspectedCauses}
                      </p>
                    )}
                    {a.recommendedChanges && (
                      <p className="text-xs text-muted-foreground">
                        <strong className="text-foreground/80">{bi('Đề xuất:', 'Action:')}</strong>{' '}
                        {a.recommendedChanges}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: AI Vision Perspective */}
          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Bot className="h-4 w-4 text-primary" />
                <span>{bi('Góc nhìn AI Vision', 'AI Vision Analysis')}</span>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={copyAntigravityPrompt}>
                {copiedHint ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedHint
                  ? bi('Đã copy lệnh', 'Copied')
                  : bi('Copy mã cho Antigravity', 'Copy for Antigravity')}
              </Button>
            </div>

            {sample.aiAnnotations.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {bi(
                  'Chưa có nhận định AI Vision. Bấm nút trên để copy mã mẫu và gửi cho Antigravity soi ảnh đối chiếu với thông số in.',
                  'No AI Vision review yet. Copy the sample ID and ask Antigravity to inspect the photos against the G-code config.',
                )}
              </p>
            ) : (
              <div className="divide-y divide-border/70">
                {sample.aiAnnotations.map((a) => (
                  <div key={a.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-medium text-foreground tabular-nums">
                        {a.modelName || 'antigravity-vision'}
                        {a.confidence != null ? ` · ${Math.round(a.confidence * 100)}%` : ''}
                      </span>
                      <Badge
                        variant={
                          a.humanVerification === 'agreed'
                            ? 'success'
                            : a.humanVerification === 'rejected'
                              ? 'destructive'
                              : 'outline'
                        }
                      >
                        {a.humanVerification === 'agreed'
                          ? bi('QC đồng ý', 'QC Verified')
                          : a.humanVerification === 'rejected'
                            ? bi('QC từ chối', 'Rejected')
                            : bi('Chờ QC kiểm chứng', 'Pending QC check')}
                      </Badge>
                    </div>

                    {a.defectTags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {a.defectTags.map((t) => (
                          <span
                            key={t}
                            className="rounded-sm bg-muted px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
                          >
                            #{formatDefectTagLabel(t, lang)}
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                      {a.observations}
                    </p>
                    {a.suspectedCauses && (
                      <p className="text-xs text-muted-foreground">
                        <strong className="text-foreground/80">{bi('Nguyên nhân:', 'Cause:')}</strong>{' '}
                        {a.suspectedCauses}
                      </p>
                    )}
                    {a.recommendedChanges && (
                      <p className="text-xs text-muted-foreground">
                        <strong className="text-foreground/80">{bi('Đề xuất:', 'Suggestion:')}</strong>{' '}
                        {a.recommendedChanges}
                      </p>
                    )}
                    {a.suggestedPatches.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {a.suggestedPatches.map((p) => (
                          <span
                            key={`${p.scope}:${p.key}`}
                            className="rounded-sm border border-border bg-muted/50 px-2 py-0.5 font-mono text-[10.5px] text-foreground tabular-nums"
                          >
                            {p.key}: {String(p.from)} →{' '}
                            <strong>
                              {String(p.to)}
                              {p.unit ?? ''}
                            </strong>
                          </span>
                        ))}
                      </div>
                    )}

                    {a.humanVerification === 'unreviewed' && (
                      <div className="flex items-center justify-end gap-2 pt-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void handleVerifyAi(a.id, 'rejected')}
                        >
                          <X className="h-3.5 w-3.5" /> {bi('Không đúng', 'Reject')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void handleVerifyAi(a.id, 'agreed')}
                        >
                          <Check className="h-3.5 w-3.5" /> {bi('Đồng ý với AI', 'Agree')}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Collapsible Structured G-code Specs (human table first, JSON optional) */}
        <section>
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="flex w-full items-center justify-between px-5 py-3 text-xs font-semibold text-foreground hover:bg-accent/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span>
              {bi(
                'Thông số G-code trích xuất & Feature Vector',
                'Extracted G-code Parameters & Feature Vector',
              )}
            </span>
            {showConfig ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {showConfig && (
            <div className="space-y-4 border-t border-border px-5 pb-5">
              <ParameterSpecTable
                data={sample.effectiveConfig}
                title={bi('Cấu hình cắt lớp trích xuất (effectiveConfig)', 'Effective Slicer Config')}
              />
              {sample.featureVector && (
                <ParameterSpecTable
                  data={sample.featureVector}
                  title={bi('Chỉ số phân tích toolpath (featureVector)', 'Toolpath Feature Vector')}
                />
              )}
            </div>
          )}
        </section>
      </div>

      {/* Photo Lightbox */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={bi('Xem ảnh phóng lớn', 'Full image preview')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label={bi('Đóng', 'Close')}
            className="absolute top-4 right-4 rounded-sm border border-border bg-card p-2 text-foreground shadow-lg hover:bg-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full resolution preview"
            className="max-h-[90vh] max-w-[92vw] rounded-sm object-contain"
          />
        </div>
      )}
    </div>
  );
}
