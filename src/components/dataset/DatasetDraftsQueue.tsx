import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileCode2,
  Film,
  ImagePlus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/api';
import { DefectTagInput } from '@/components/dataset/DefectTagInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState } from '@/components/ui/cad-blueprint';
import { Input, Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { DatasetMediaAngle, DatasetSampleSummary } from '@/types';

interface DatasetDraftsQueueProps {
  drafts: DatasetSampleSummary[];
  suggestedTags: string[];
  customTags: string[];
  onChanged: () => Promise<void>;
}

export function DatasetDraftsQueue({
  drafts,
  suggestedTags,
  customTags,
  onChanged,
}: DatasetDraftsQueueProps) {
  const { bi } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(drafts[0]?.id ?? null);
  const [outcome, setOutcome] = useState<'pass' | 'minor_issues' | 'fail'>('pass');
  const [defectTags, setDefectTags] = useState<string[]>([]);
  const [observations, setObservations] = useState('');
  const [suspectedCauses, setSuspectedCauses] = useState('');
  const [recommendedChanges, setRecommendedChanges] = useState('');
  const [filamentBrand, setFilamentBrand] = useState('');
  const [uploadAngle, setUploadAngle] = useState<DatasetMediaAngle>('overall');
  const [showAdvancedNotes, setShowAdvancedNotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = drafts.find((d) => d.id === selectedId) ?? drafts[0] ?? null;
  const activeDraftId = selected?.id ?? null;
  const loadedDraftIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeDraftId) {
      loadedDraftIdRef.current = null;
      setSelectedId(null);
      return;
    }
    if (loadedDraftIdRef.current === activeDraftId) return;
    const current = drafts.find((d) => d.id === activeDraftId);
    if (!current) return;
    loadedDraftIdRef.current = activeDraftId;
    setSelectedId(current.id);
    setOutcome('pass');
    setDefectTags(current.defectTags);
    setObservations('');
    setSuspectedCauses('');
    setRecommendedChanges('');
    setFilamentBrand(current.filamentBrand || '');
    setShowAdvancedNotes(false);
    setError(null);
  }, [activeDraftId, drafts]);

  const handleUploadMedia = async (files: FileList | null) => {
    if (!selected || !files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        await api.uploadDatasetMedia(selected.id, file, { angleTag: uploadAngle });
      }
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMedia = async (mediaId: string) => {
    setBusy(true);
    setError(null);
    try {
      await api.deleteDatasetMedia(mediaId);
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReview = async () => {
    if (!selected) return;
    if (!observations.trim()) {
      setError(bi('Vui lòng nhập nhận xét thực tế của QC trước khi lưu.', 'Please enter QC observations.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.reviewDatasetSample(selected.id, {
        outcome,
        filamentBrand: filamentBrand.trim() || undefined,
        defectTags,
        observations: observations.trim(),
        suspectedCauses: suspectedCauses.trim() || null,
        recommendedChanges: recommendedChanges.trim() || null,
      });
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDiscard = async () => {
    if (!selected) return;
    const ok = window.confirm(
      bi(
        `Bỏ qua bản nháp "${selected.title}" và xóa vĩnh viễn file .gcode.gz + ảnh tạm trên ổ cứng?`,
        `Discard draft "${selected.title}" and permanently delete its .gcode.gz and temporary media from disk?`,
      ),
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await api.discardDatasetSample(selected.id);
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (drafts.length === 0) {
    return (
      <CadEmptyState
        variant="dataset"
        className="py-16"
        title={bi('Không có mẫu in nào đang chờ QC', 'No prints awaiting QC review')}
        description={bi(
          'Khi máy in hoàn tất hoặc dừng lỗi, hệ thống sẽ tự tạo bản nháp kèm file G-code và 1 ảnh camera tại đây để bạn gắn thêm ảnh thật và ghi chú.',
          'Completed or failed print jobs automatically appear here with their G-code config and camera snapshot.',
        )}
      />
    );
  }

  return (
    <div className="grid overflow-hidden rounded-lg border border-border/80 bg-card lg:grid-cols-[310px_minmax(0,1fr)]">
      {/* Left rail: CAD bg-sidebar surface matching LoginView split */}
      <div className="border-b border-border/80 bg-sidebar lg:border-r lg:border-b-0">
        <div className="border-b border-border/75 px-3.5 py-2 font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
          {drafts.length} {bi('bản nháp chờ duyệt', 'pending drafts')}
        </div>
        <div className="max-h-[300px] divide-y divide-border/80 overflow-y-auto lg:max-h-[calc(100vh-228px)]">
          {drafts.map((item) => {
            const active = item.id === selected?.id;
            const firstPhoto = item.media.find((m) => m.kind === 'photo');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={cn(
                  'flex w-full items-start gap-3 border-l-2 px-3.5 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  active ? 'border-l-primary bg-accent/65' : 'border-l-transparent hover:bg-accent/35',
                )}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border bg-muted">
                  {firstPhoto ? (
                    <img
                      src={api.datasetMediaUrl(firstPhoto.id)}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <FileCode2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-foreground">{item.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                    <span>{item.printerName || `${item.printerBrand} ${item.printerModel}`}</span>
                    <span>·</span>
                    <span>{item.materialCode}</span>
                    {item.layerHeightMm && <span>· {item.layerHeightMm}mm</span>}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground tabular-nums">
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                    {item.photoCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-foreground/80">
                        <Camera className="h-3 w-3" /> {item.photoCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right pane: Focused QC review workspace */}
      {selected && (
        <div className="divide-y divide-border">
          <div className="flex flex-wrap items-start justify-between gap-3 px-6 py-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-semibold text-foreground">{selected.title}</h3>
                <Badge variant="outline" className="uppercase">
                  {selected.printerBrand} {selected.printerModel}
                </Badge>
                <Badge variant="secondary">{selected.materialCode}</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                {selected.layerHeightMm && <span>Layer {selected.layerHeightMm}mm</span>}
                {selected.nozzleTempC && (
                  <span>
                    {selected.nozzleTempC}°C / {selected.bedTempC ?? '--'}°C
                  </span>
                )}
                {selected.outerWallSpeedMmS && <span>Outer {selected.outerWallSpeedMmS} mm/s</span>}
                {selected.filamentGrams && <span>{selected.filamentGrams}g</span>}
                {selected.hasGcode && (
                  <span className="inline-flex items-center gap-1 text-success">
                    <FileCode2 className="h-3.5 w-3.5" /> G-code đã lưu
                  </span>
                )}
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void handleDiscard()}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {bi('Bỏ qua & xóa file', 'Discard & purge')}
            </Button>
          </div>

          <div className="space-y-5 px-6 py-5">
            {error && (
              <div className="rounded-sm border-l-2 border-l-destructive bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </div>
            )}

            {/* Media section */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  {bi('Ảnh & Video thành phẩm', 'Product Photos & Videos')} ({selected.media.length})
                </span>
                <div className="flex items-center gap-2">
                  <Select
                    value={uploadAngle}
                    onChange={(e) => setUploadAngle(e.target.value as DatasetMediaAngle)}
                    className="h-8 w-40 text-xs"
                    aria-label={bi('Góc chụp', 'Capture angle')}
                  >
                    <option value="overall">{bi('Toàn cảnh', 'Overall')}</option>
                    <option value="top_surface">{bi('Mặt trên', 'Top surface')}</option>
                    <option value="overhang">{bi('Gầm / Overhang', 'Overhang')}</option>
                    <option value="seam">{bi('Đường Seam', 'Seam')}</option>
                    <option value="first_layer">{bi('Lớp đáy', 'First layer')}</option>
                    <option value="defect_closeup">{bi('Cận cảnh lỗi', 'Defect closeup')}</option>
                    <option value="timelapse">Timelapse / Video</option>
                  </Select>
                  <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-accent">
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>{bi('Tải ảnh / video', 'Upload media')}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,video/mp4,video/webm,video/quicktime"
                      className="hidden"
                      disabled={busy}
                      onChange={(e) => {
                        void handleUploadMedia(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {selected.media.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {selected.media.map((m) => (
                    <div key={m.id} className="overflow-hidden rounded-sm border border-border bg-muted">
                      {m.kind === 'photo' ? (
                        <img
                          src={api.datasetMediaUrl(m.id)}
                          alt={m.filename}
                          className="aspect-square w-full object-cover"
                        />
                      ) : m.kind === 'video' ? (
                        <div className="flex aspect-square flex-col items-center justify-center gap-1 p-2 text-center">
                          <Film className="h-6 w-6 text-primary" />
                          <span className="line-clamp-2 text-[11px] text-muted-foreground">{m.filename}</span>
                        </div>
                      ) : (
                        <div className="flex aspect-square flex-col items-center justify-center gap-1 p-2">
                          <FileCode2 className="h-6 w-6 text-muted-foreground" />
                          <span className="line-clamp-2 text-[11px] text-muted-foreground">{m.filename}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between border-t border-border bg-card px-2 py-1 text-[10px] text-muted-foreground">
                        <span className="truncate">{m.angleTag}</span>
                        <button
                          type="button"
                          onClick={() => void handleRemoveMedia(m.id)}
                          aria-label="Delete media"
                          className="text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-sm border border-dashed border-border px-4 py-4 text-center text-xs text-muted-foreground">
                  {bi(
                    'Chưa có ảnh. Tải ảnh chụp điện thoại hoặc video sản phẩm lên để AI Vision có dữ liệu soi.',
                    'No photos attached yet. Upload phone photos or videos for richer AI Vision review.',
                  )}
                </div>
              )}
            </div>

            {/* Outcome + Filament Brand */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-foreground">
                  {bi('Kết quả mẫu in', 'Print Outcome')}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        id: 'pass',
                        label: bi('Đạt', 'Pass'),
                        icon: CheckCircle2,
                        cls: 'border-success/60 bg-success/15 text-success',
                      },
                      {
                        id: 'minor_issues',
                        label: bi('Lỗi nhẹ', 'Minor'),
                        icon: AlertTriangle,
                        cls: 'border-warning/60 bg-warning/15 text-warning',
                      },
                      {
                        id: 'fail',
                        label: bi('Hỏng', 'Failed'),
                        icon: XCircle,
                        cls: 'border-destructive/60 bg-destructive/15 text-destructive',
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = outcome === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setOutcome(opt.id)}
                        className={cn(
                          'inline-flex h-9 items-center justify-center gap-1.5 rounded-sm border text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          active
                            ? opt.cls
                            : 'border-border bg-muted/50 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-foreground">
                  {bi('Hãng nhựa thực tế (tùy chọn)', 'Filament Brand (optional)')}
                </div>
                <Input
                  value={filamentBrand}
                  onChange={(e) => setFilamentBrand(e.target.value)}
                  placeholder="CAILAB PLA+, RMERME Matte, Bambu Basic..."
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Defect tags */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-foreground">
                {bi('Nhãn đặc điểm / lỗi (chọn nhanh hoặc gõ tự do)', 'Defect & Surface Tags')}
              </div>
              <DefectTagInput
                value={defectTags}
                suggestedTags={suggestedTags}
                customTags={customTags}
                onChange={setDefectTags}
              />
            </div>

            {/* QC Observations */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-foreground">
                {bi('Ghi chú QC thực tế', 'QC Observations')}
              </div>
              <textarea
                rows={3}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder={bi(
                  'Mô tả bề mặt, độ bám bàn, chi tiết gầm/seam, chỗ nào đẹp hoặc chỗ nào cần cải thiện...',
                  'Describe surface finish, bed adhesion, overhangs, seams, and real-world defects...',
                )}
                className="w-full rounded-sm border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <button
                type="button"
                onClick={() => setShowAdvancedNotes((v) => !v)}
                className="text-xs text-primary hover:underline cursor-pointer"
              >
                {showAdvancedNotes
                  ? bi('Ẩn nguyên nhân & đề xuất chỉnh', 'Hide root cause & recommendations')
                  : bi(
                      '+ Thêm nguyên nhân nghi ngờ & hướng chỉnh',
                      '+ Add suspected cause & adjustment notes',
                    )}
              </button>
              {showAdvancedNotes && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <textarea
                    rows={2}
                    value={suspectedCauses}
                    onChange={(e) => setSuspectedCauses(e.target.value)}
                    placeholder={bi('Nguyên nhân nghi ngờ...', 'Suspected causes...')}
                    className="w-full rounded-sm border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <textarea
                    rows={2}
                    value={recommendedChanges}
                    onChange={(e) => setRecommendedChanges(e.target.value)}
                    placeholder={bi('Đề xuất chỉnh lần sau...', 'Recommended changes next time...')}
                    className="w-full rounded-sm border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-6 py-3.5">
            <Button type="button" disabled={busy} onClick={() => void handleSaveReview()}>
              <CheckCircle2 className="h-4 w-4" />
              {bi('Lưu vào Kho Dataset', 'Save to Dataset')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
