import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileUp,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label, Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { buildAiIngestionPrompt } from '@/lib/knowledge-spec-helpers';
import { cn } from '@/lib/utils';
import type {
  KnowledgeImportCommitResponse,
  KnowledgeImportPreviewResponse,
  KnowledgeSchemaResponse,
} from '@/types';

interface Props {
  open: boolean;
  schema: KnowledgeSchemaResponse;
  onClose: () => void;
  onImported: (result: KnowledgeImportCommitResponse, goToPending: boolean) => Promise<void>;
}

export function DatasetKnowledgeImportDrawer({ open, schema, onClose, onImported }: Props) {
  const { bi, lang } = useI18n();
  const [activeTab, setActiveTab] = useState<'import' | 'ai_guide'>('import');
  const [rawText, setRawText] = useState('');
  const [defaultTrustLevel, setDefaultTrustLevel] = useState<'unverified' | 'community'>('unverified');
  const [onDuplicate, setOnDuplicate] = useState<'skip' | 'update_draft' | 'create_new'>('update_draft');
  const [preview, setPreview] = useState<KnowledgeImportPreviewResponse | null>(null);
  const [commitResult, setCommitResult] = useState<KnowledgeImportCommitResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleFilePicked = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      setRawText(text);
      setPreview(null);
      setCommitResult(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDryRun = async () => {
    if (!rawText.trim()) {
      setError(
        bi(
          'Vui lòng dán nội dung JSON / Markdown Spec v1 hoặc chọn file để kiểm tra.',
          'Paste Spec v1 JSON / Markdown or pick a file first.',
        ),
      );
      return;
    }
    setBusy(true);
    setError(null);
    setCommitResult(null);
    try {
      const res = await api.importKnowledge({
        format: 'auto',
        rawText: rawText.trim(),
        dryRun: true,
        defaultTrustLevel,
        onDuplicate,
      });
      setPreview(res);
    } catch (err) {
      setError((err as Error).message);
      setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!rawText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.importKnowledge({
        format: 'auto',
        rawText: rawText.trim(),
        dryRun: false,
        defaultTrustLevel,
        onDuplicate,
      });
      setCommitResult(res);
      setPreview(null);
      await onImported(res, defaultTrustLevel === 'unverified');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copyAiPrompt = () => {
    const prompt = buildAiIngestionPrompt(schema, lang);
    void navigator.clipboard?.writeText(prompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2200);
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="knowledge-import-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
    >
      <button
        type="button"
        aria-label={bi('Đóng khung nạp chuẩn', 'Close import drawer')}
        onClick={onClose}
        className="h-full flex-1 cursor-default"
      />

      <aside className="flex h-full w-full max-w-[760px] flex-col border-l border-border bg-card shadow-2xl">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <div className="min-w-0">
            <h2 id="knowledge-import-title" className="truncate text-sm font-semibold text-foreground">
              {bi('Nạp tri thức chuẩn Spec v1 & Luồng AI', 'Import Knowledge Spec v1 & AI Flow')}
            </h2>
            <p className="text-[11px] text-muted-foreground">
              {bi(
                'Nhận gói JSON hoặc Markdown Frontmatter do AI trích từ PDF/ảnh/video → kiểm tra trước → đưa vào Hàng Chờ duyệt.',
                'Accepts AI-extracted JSON or Markdown Frontmatter → dry-run preview → Pending Review queue.',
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

        {/* Mode Switcher Bar */}
        <div className="flex items-center gap-1.5 border-b border-border bg-muted/35 px-5 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'import'
                ? 'border-border bg-card text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            <FileUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{bi('Nạp gói JSON / Markdown', 'Import JSON / Markdown')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ai_guide')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'ai_guide'
                ? 'border-border bg-card text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            <Bot className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{bi('Chuẩn Spec v1 & Prompt cho AI', 'Spec v1 & AI Prompt')}</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {activeTab === 'import' ? (
            <>
              {error && (
                <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {commitResult && (
                <div className="space-y-2 rounded-md border border-success/40 bg-success/10 px-3.5 py-3 text-xs text-foreground">
                  <div className="flex items-center gap-2 font-semibold text-success">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {bi(
                        `Đã nạp xong: ${commitResult.createdCount} mới · ${commitResult.updatedCount} cập nhật · ${commitResult.skippedCount} bỏ qua`,
                        `Import complete: ${commitResult.createdCount} created · ${commitResult.updatedCount} updated · ${commitResult.skippedCount} skipped`,
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {bi(
                      'Các bài vừa nạp đã nằm ở mục Chờ duyệt. Bạn có thể đóng khung này để xem bảng thông số và bấm Xác thực.',
                      'Imported entries are ready in Pending Review. Close this drawer to inspect and verify them.',
                    )}
                  </p>
                </div>
              )}

              {/* File upload & quick example bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-accent">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{bi('Chọn file .md hoặc .json', 'Load .md or .json file')}</span>
                  <input
                    type="file"
                    accept=".md,.markdown,.json,.txt"
                    className="hidden"
                    onChange={(e) => void handleFilePicked(e.target.files?.[0] ?? null)}
                  />
                </label>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      setRawText(schema.examples.markdown);
                      setPreview(null);
                      setCommitResult(null);
                      setError(null);
                    }}
                  >
                    <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
                    {bi('Chèn mẫu Markdown', 'Load MD example')}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      setRawText(JSON.stringify(schema.examples.json, null, 2));
                      setPreview(null);
                      setCommitResult(null);
                      setError(null);
                    }}
                  >
                    <FileCode2 className="h-3 w-3 text-primary" aria-hidden="true" />
                    {bi('Chèn mẫu JSON', 'Load JSON example')}
                  </Button>
                </div>
              </div>

              {/* Raw input box */}
              <div className="space-y-1.5">
                <Label htmlFor="kb-import-text">
                  {bi(
                    'Dán kết quả từ AI (Markdown có YAML Frontmatter hoặc JSON Spec v1 — tách nhiều bài bằng dòng ===)',
                    'Paste AI output (Markdown with YAML Frontmatter or Spec v1 JSON — separate multiple docs with ===)',
                  )}
                </Label>
                <textarea
                  id="kb-import-text"
                  rows={10}
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    setPreview(null);
                    setCommitResult(null);
                  }}
                  placeholder={schema.examples.markdown}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-[11.5px] leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35"
                />
              </div>

              {/* Import policy options */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="kb-import-trust">
                    {bi('Trạng thái sau khi nạp', 'Initial review status')}
                  </Label>
                  <Select
                    id="kb-import-trust"
                    value={defaultTrustLevel}
                    onChange={(e) => {
                      setDefaultTrustLevel(e.target.value as 'unverified' | 'community');
                      setPreview(null);
                    }}
                    className="h-8 text-xs"
                  >
                    <option value="unverified">
                      {bi('Đưa vào Chờ duyệt (Khuyến nghị)', 'Pending Review queue (Recommended)')}
                    </option>
                    <option value="community">
                      {bi('Lưu mức Tham khảo (Chỉ đọc)', 'Community Reference (Read-only)')}
                    </option>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="kb-import-dup">
                    {bi('Khi gặp bài trùng tiêu đề', 'Duplicate title handling')}
                  </Label>
                  <Select
                    id="kb-import-dup"
                    value={onDuplicate}
                    onChange={(e) => {
                      setOnDuplicate(e.target.value as 'skip' | 'update_draft' | 'create_new');
                      setPreview(null);
                    }}
                    className="h-8 text-xs"
                  >
                    <option value="update_draft">
                      {bi(
                        'Chỉ cập nhật bài Chờ duyệt (bảo vệ bài đã xác thực)',
                        'Update unverified drafts only (protect verified)',
                      )}
                    </option>
                    <option value="skip">
                      {bi('Bỏ qua mọi bài trùng tiêu đề', 'Skip all duplicate titles')}
                    </option>
                    <option value="create_new">
                      {bi('Vẫn tạo bản mới riêng biệt', 'Create separate new entry')}
                    </option>
                  </Select>
                </div>
              </div>

              {/* Dry-run Preview Table */}
              {preview && (
                <div className="space-y-2.5 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">
                      {bi('Kết quả kiểm tra trước khi nạp', 'Dry-Run Validation Preview')}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      <Badge variant="secondary">{preview.detectedFormat.toUpperCase()}</Badge>
                      <Badge variant="success">
                        {preview.validCount} {bi('hợp lệ', 'valid')}
                      </Badge>
                      {preview.invalidCount > 0 && (
                        <Badge variant="destructive">
                          {preview.invalidCount} {bi('lỗi', 'invalid')}
                        </Badge>
                      )}
                      {preview.duplicateCount > 0 && (
                        <Badge variant="warning">
                          {preview.duplicateCount} {bi('trùng', 'dup')}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="divide-y divide-border/70 rounded-md border border-border bg-muted/20">
                    {preview.items.map((item) => (
                      <div key={item.index} className="space-y-1.5 px-3 py-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              #{item.index + 1}
                            </span>
                            {item.valid && item.entry ? (
                              <>
                                <Badge variant="outline" className="text-[10px]">
                                  {item.entry.template}
                                </Badge>
                                <span className="truncate font-semibold text-foreground">
                                  {item.entry.title}
                                </span>
                              </>
                            ) : (
                              <span className="font-semibold text-destructive">
                                {bi('Không hợp lệ', 'Invalid item')}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.duplicate.status === 'db_match' ? (
                              <Badge variant="warning" className="text-[10px]">
                                {bi('Trùng trong kho', 'Exists in DB')}
                              </Badge>
                            ) : item.duplicate.status === 'batch_duplicate' ? (
                              <Badge variant="warning" className="text-[10px]">
                                {bi('Trùng trong gói', 'Batch dup')}
                              </Badge>
                            ) : item.valid ? (
                              <Badge variant="success" className="text-[10px]">
                                {bi('Mới', 'New')}
                              </Badge>
                            ) : null}
                          </div>
                        </div>

                        {item.entry && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                            <span>
                              {bi('Máy:', 'Models:')}{' '}
                              <strong className="font-mono font-medium text-foreground">
                                {item.entry.appliesToModels.join(', ') || bi('Mọi máy', 'All')}
                              </strong>
                            </span>
                            <span>·</span>
                            <span>
                              {bi('Nhựa:', 'Mats:')}{' '}
                              <strong className="font-mono font-medium text-foreground">
                                {item.entry.appliesToMaterials.join(', ') || '—'}
                              </strong>
                            </span>
                            <span>·</span>
                            <span>
                              {item.entry.paramCount} {bi('thông số', 'params')}
                            </span>
                          </div>
                        )}

                        {item.errors.length > 0 && (
                          <div className="text-[11px] text-destructive">{item.errors.join(' · ')}</div>
                        )}

                        {item.warnings.length > 0 && (
                          <div className="space-y-0.5 text-[11px] text-warning">
                            {item.warnings.map((w) => (
                              <div
                                key={`${item.index}-${w.code}-${w.field}-${w.message}`}
                                className="flex items-start gap-1.5"
                              >
                                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>{w.message}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Tab 2: Spec v1 & AI Workflow Guide */
            <div className="space-y-4 text-xs">
              <div className="space-y-2 rounded-md border border-border bg-muted/25 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-foreground">
                    <Bot className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>
                      {bi(
                        'Luồng AI chuẩn hóa PDF / Ảnh nhựa / Video (0 gõ tay)',
                        'Zero-Typing AI Ingestion Flow',
                      )}
                    </span>
                  </div>
                  <Badge variant="info">Spec v{schema.specVersion}</Badge>
                </div>
                <ol className="list-decimal space-y-1.5 pl-4 leading-relaxed text-muted-foreground">
                  <li>
                    <strong className="text-foreground">
                      {bi('Cách 1 (Trực tiếp bằng AI Agent):', 'Option 1 (Direct AI Agent):')}
                    </strong>{' '}
                    {bi(
                      'Đưa PDF, ảnh chụp bảng thông số nhựa hoặc video cho Antigravity và nhắn "chuẩn hóa theo Knowledge Spec v1 rồi đẩy qua propose_knowledge_entry". Bài sẽ tự động vào mục Chờ duyệt.',
                      'Hand your PDF, datasheet photo, or video to Antigravity and ask to standardize via propose_knowledge_entry. Drafts land straight in Pending Review.',
                    )}
                  </li>
                  <li>
                    <strong className="text-foreground">
                      {bi('Cách 2 (Copy Prompt cho mọi AI):', 'Option 2 (Copy Prompt for any AI):')}
                    </strong>{' '}
                    {bi(
                      'Bấm nút Copy Prompt bên dưới, dán kèm ảnh/PDF vào bất kỳ AI nào → copy kết quả dán sang Tab "Nạp gói JSON / Markdown" → bấm Kiểm tra & Nạp.',
                      'Click Copy Prompt below, paste with your file into any AI → paste the output in the Import tab → preview & commit.',
                    )}
                  </li>
                  <li>
                    <strong className="text-foreground">
                      {bi('Kiểm soát an toàn 100%:', '100% Human-in-the-Loop Safety:')}
                    </strong>{' '}
                    {bi(
                      'Mọi bài từ AI đều bị khóa ở mức Chờ duyệt — tuyệt đối không tự kích hoạt sửa thông số cho đến khi bạn bấm Xác thực lên Chuẩn xưởng.',
                      'All AI proposals are locked to Pending Review and never alter slicer settings until you click Verify.',
                    )}
                  </li>
                </ol>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button type="button" size="sm" onClick={copyAiPrompt}>
                    {copiedPrompt ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {bi('Đã copy Prompt chuẩn!', 'Prompt Copied!')}
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        {bi('Copy Prompt chuẩn cho AI', 'Copy AI Ingestion Prompt')}
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadFile(
                        'knowledge-spec-v1-template.md',
                        schema.examples.markdown,
                        'text/markdown;charset=utf-8',
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {bi('Tải mẫu .md', 'Download .md')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadFile(
                        'knowledge-spec-v1-template.json',
                        JSON.stringify(schema.examples.json, null, 2),
                        'application/json;charset=utf-8',
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {bi('Tải mẫu .json', 'Download .json')}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-foreground">
                  {bi(
                    'Mẫu Markdown + YAML Frontmatter (chuẩn dễ đọc & dễ duyệt nhất)',
                    'Markdown + YAML Frontmatter Format',
                  )}
                </div>
                <pre className="overflow-x-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-[11px] leading-relaxed text-foreground">
                  {schema.examples.markdown}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/25 px-5 py-3">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            {bi('Đóng', 'Close')}
          </Button>
          {activeTab === 'import' && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || !rawText.trim()}
                onClick={() => void handleDryRun()}
              >
                {busy && !preview && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {bi('Kiểm tra & Xem trước', 'Validate & Preview')}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy || !rawText.trim() || (preview !== null && preview.validCount === 0)}
                onClick={() => void handleCommit()}
              >
                {busy && preview && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {preview
                  ? bi(
                      `Nạp ${preview.validCount} bài vào ${defaultTrustLevel === 'unverified' ? 'Chờ duyệt' : 'Tham khảo'}`,
                      `Import ${preview.validCount} entries`,
                    )
                  : bi('Nạp ngay', 'Import Now')}
              </Button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
