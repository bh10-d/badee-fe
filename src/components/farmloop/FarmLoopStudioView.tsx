import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Download,
  FileCode2,
  ListPlus,
  Minus,
  Play,
  Plus,
  Repeat,
  Save,
  ScanEye,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/api';
import { BedVisionLabPanel } from '@/components/farmloop/BedVisionLabPanel';
import { EjectionPathVisualizer } from '@/components/farmloop/EjectionPathVisualizer';
import { FarmLoopSettingsPanel } from '@/components/farmloop/FarmLoopSettingsPanel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
import { SubTabBar } from '@/components/ui/sub-tabs';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
  DetachmentRiskWarning,
  EjectionProfileRecord,
  FarmLoopCooldownType,
  FarmLoopDetachmentMode,
  FarmLoopInspectResponse,
  FarmLoopPreviewResponse,
  FarmLoopSettings,
  FarmLoopStage,
  FarmLoopSweepSpeed,
  PrinterBrand,
  PrinterRecord,
} from '@/types';

interface Props {
  printers: PrinterRecord[];
  onChanged: () => void;
  onError: (msg: string) => void;
}

interface QueuedLoopItem {
  id: string;
  filename: string;
  fileBase64: string;
  copies: number;
  inspect: FarmLoopInspectResponse;
  settings: FarmLoopSettings;
}

const DEFAULT_FALLBACK_SETTINGS: FarmLoopSettings = {
  stage: 'push_only',
  detachmentMode: 'push',
  materialCode: 'PLA',
  cooldownType: 'temperature',
  cooldownTargetTempC: 30,
  cooldownDurationSec: 240,
  naturalCooldownMin: 0,
  cooldownFansOff: false,
  cooldownPlateLift: false,
  pushHeightMm: 4.0,
  sweepConfig: {
    pushes: [{ xPositions: [128], heightMm: 4.0, speed: 'medium', startY: 235, endY: 10 }],
    clearings: 1,
    pushAccelMmS2: 800,
    approachClearanceZMm: 25,
  },
  bedTempOverrideC: null,
  zOffsetMm: 0,
  bottomSurfaceFlow: 0.97,
  triggerCalibrationMm: 0,
  rehomeXYAfterEject: true,
};

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function downloadBase64File(base64: string, filename: string, isZip: boolean): void {
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  const blob = new Blob([arr], {
    type: isZip ? 'application/octet-stream' : 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function formatSec(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return '--';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function FarmLoopStudioView({ printers, onChanged, onError }: Props) {
  const { bi } = useI18n();
  const [subTab, setSubTab] = useState<'looper' | 'vision' | 'policies'>('looper');

  const [selectedPrinterId, setSelectedPrinterId] = useState<string>(() => printers[0]?.id ?? '');
  const [fallbackBrand, setFallbackBrand] = useState<PrinterBrand>('elegoo');
  const [fallbackModel, setFallbackModel] = useState<string>('cc1');

  const selectedPrinter = useMemo(
    () => printers.find((p) => p.id === selectedPrinterId) ?? null,
    [printers, selectedPrinterId],
  );
  const targetBrand: PrinterBrand = selectedPrinter?.brand ?? fallbackBrand;
  const targetModel: string = selectedPrinter?.model ?? fallbackModel;

  const [presets, setPresets] = useState<EjectionProfileRecord[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [items, setItems] = useState<QueuedLoopItem[]>([]);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [settings, setSettings] = useState<FarmLoopSettings>(DEFAULT_FALLBACK_SETTINGS);
  const [preview, setPreview] = useState<FarmLoopPreviewResponse | null>(null);
  const [showAdvancedSweep, setShowAdvancedSweep] = useState(false);
  const [showGcodeInspector, setShowGcodeInspector] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [showSavePreset, setShowSavePreset] = useState(false);

  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const activeItem = useMemo(
    () => items.find((it) => it.id === activeItemId) ?? items[0] ?? null,
    [items, activeItemId],
  );

  const loadPresets = useCallback(async () => {
    try {
      const list = await api.listFarmLoopPresets();
      setPresets(list);
    } catch {
      /* ignore optional load */
    }
  }, []);

  useEffect(() => {
    void loadPresets();
  }, [loadPresets]);

  // Refresh 2D path & G-code preview whenever target machine, active geometry, or settings change
  useEffect(() => {
    const timer = setTimeout(() => {
      void api
        .previewFarmLoopGcode({
          ...(selectedPrinter ? { printerId: selectedPrinter.id } : {}),
          brand: targetBrand,
          model: targetModel,
          settings,
          ...(activeItem
            ? {
                geometry: {
                  minX: activeItem.inspect.geometry.minX,
                  maxX: activeItem.inspect.geometry.maxX,
                  minY: activeItem.inspect.geometry.minY,
                  maxY: activeItem.inspect.geometry.maxY,
                  maxZ: activeItem.inspect.geometry.maxZ,
                  hasBrimOrRaft: activeItem.inspect.geometry.hasBrimOrRaft,
                },
              }
            : {}),
        })
        .then((res) => setPreview(res))
        .catch(() => undefined);
    }, 180);
    return () => clearTimeout(timer);
  }, [selectedPrinter, targetBrand, targetModel, settings, activeItem]);

  const syncActiveSettings = (updater: (prev: FarmLoopSettings) => FarmLoopSettings) => {
    setSettings((prev) => {
      const next = updater(prev);
      if (activeItem) {
        setItems((list) => list.map((it) => (it.id === activeItem.id ? { ...it, settings: next } : it)));
      }
      return next;
    });
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusy('inspect');
    setStatusMsg(null);
    try {
      const added: QueuedLoopItem[] = [];
      for (const file of Array.from(fileList)) {
        if (!/\.(gcode|gco|3mf)$/i.test(file.name)) {
          onError(`Skipped "${file.name}": only .gcode, .gco, .3mf / .gcode.3mf supported.`);
          continue;
        }
        const buf = await file.arrayBuffer();
        const fileBase64 = arrayBufferToBase64(buf);
        const inspect = await api.inspectFarmLoopFile({
          filename: file.name,
          fileBase64,
          ...(selectedPrinter
            ? { printerId: selectedPrinter.id }
            : { brand: targetBrand, model: targetModel }),
          materialCode: settings.materialCode,
        });
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        added.push({
          id,
          filename: file.name,
          fileBase64,
          copies: 3,
          inspect,
          settings: inspect.recommendedSettings,
        });
      }
      if (added.length > 0) {
        setItems((prev) => [...prev, ...added]);
        setActiveItemId(added[0].id);
        setSettings(added[0].settings);
        setStatusMsg(
          bi(
            `Đã phân tích ${added.length} file và tự động tính làn đẩy an toàn cho ${targetBrand.toUpperCase()} ${targetModel.toUpperCase()}.`,
            `Inspected ${added.length} file(s) and computed safe auto-push lanes for ${targetBrand.toUpperCase()} ${targetModel.toUpperCase()}.`,
          ),
        );
      }
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleApplyPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const pr = presets.find((p) => p.id === presetId);
    if (!pr) return;
    syncActiveSettings((prev) => ({
      ...prev,
      stage: pr.stage,
      detachmentMode: pr.detachmentMode,
      materialCode: pr.materialCode,
      cooldownType: pr.cooldownType,
      cooldownTargetTempC: pr.cooldownTargetTempC,
      cooldownDurationSec: pr.cooldownDurationSec,
      naturalCooldownMin: pr.naturalCooldownMin,
      cooldownFansOff: pr.cooldownFansOff,
      cooldownPlateLift: pr.cooldownPlateLift,
      pushHeightMm: pr.pushHeightMm,
      sweepConfig: pr.sweepConfigJson,
      bedTempOverrideC: pr.bedTempOverrideC,
      zOffsetMm: pr.zOffsetMm,
      bottomSurfaceFlow: pr.bottomSurfaceFlow,
      triggerCalibrationMm: pr.triggerCalibrationMm,
    }));
  };

  const handleApplyToAll = () => {
    setItems((prev) => prev.map((it) => ({ ...it, settings })));
    setStatusMsg(
      bi(
        `Đã áp dụng cấu hình đẩy mẫu hiện tại cho cả ${items.length} file trong hàng đợi.`,
        `Applied current detachment settings to all ${items.length} queued file(s).`,
      ),
    );
  };

  const handleSavePreset = async () => {
    if (!newPresetName.trim()) return;
    setBusy('preset');
    try {
      const created = await api.createFarmLoopPreset({
        name: newPresetName.trim(),
        brand: targetBrand,
        model: targetModel,
        materialCode: settings.materialCode,
        stage: settings.stage,
        detachmentMode: settings.detachmentMode,
        cooldownType: settings.cooldownType,
        cooldownTargetTempC: settings.cooldownTargetTempC,
        cooldownDurationSec: settings.cooldownDurationSec,
        naturalCooldownMin: settings.naturalCooldownMin,
        cooldownFansOff: settings.cooldownFansOff,
        cooldownPlateLift: settings.cooldownPlateLift,
        pushHeightMm: settings.pushHeightMm,
        sweepConfig: settings.sweepConfig,
        bedTempOverrideC: settings.bedTempOverrideC,
        zOffsetMm: settings.zOffsetMm,
        bottomSurfaceFlow: settings.bottomSurfaceFlow,
        triggerCalibrationMm: settings.triggerCalibrationMm,
      });
      await loadPresets();
      setSelectedPresetId(created.id);
      setNewPresetName('');
      setShowSavePreset(false);
      setStatusMsg(bi(`Đã lưu preset "${created.name}".`, `Saved preset "${created.name}".`));
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleProcess = async (
    outputAction: 'download' | 'enqueue' | 'upload_and_print',
    loopMode: 'single_file' | 'queue_cycle' = 'single_file',
  ) => {
    if (items.length === 0) return;
    if (outputAction === 'upload_and_print' && !selectedPrinter) {
      onError(bi('Vui lòng chọn máy in cụ thể để tải lên và in ngay.', 'Select a target printer first.'));
      return;
    }
    if (
      outputAction === 'upload_and_print' &&
      !window.confirm(
        bi(
          `Xác nhận gửi file lặp tự đẩy mẫu (${totalLoops} vòng) lên máy "${selectedPrinter?.name}"?\nHãy chắc chắn đã gắn đệm đẩy TPU và dọn sạch bàn in.`,
          `Confirm sending looped auto-eject job (${totalLoops} cycles) to "${selectedPrinter?.name}"? Ensure TPU pusher is mounted and bed is clear.`,
        ),
      )
    ) {
      return;
    }

    setBusy(outputAction);
    setStatusMsg(null);
    try {
      const res = await api.processFarmLoopBatch({
        ...(selectedPrinter ? { printerId: selectedPrinter.id } : {}),
        brand: targetBrand,
        model: targetModel,
        items: items.map((it) => ({
          filename: it.filename,
          fileBase64: it.fileBase64,
          copies: it.copies,
          settings: it.settings,
        })),
        settings,
        outputAction,
        loopMode,
        ...(selectedPresetId ? { ejectionProfileId: selectedPresetId } : {}),
      });

      if (outputAction === 'download') {
        downloadBase64File(res.fileBase64, res.outputFilename, res.outputFormat === 'threemf');
        setStatusMsg(
          bi(
            `Đã xuất "${res.outputFilename}" (${res.totalLoops} vòng · ~${res.totalFilamentGrams}g · ${formatSec(res.totalEstimatedSec)})${res.md5Hex ? ` · MD5: ${res.md5Hex.slice(0, 8)}…` : ''}`,
            `Exported "${res.outputFilename}" (${res.totalLoops} loops · ~${res.totalFilamentGrams}g · ${formatSec(res.totalEstimatedSec)})${res.md5Hex ? ` · MD5: ${res.md5Hex.slice(0, 8)}…` : ''}`,
          ),
        );
      } else if (outputAction === 'enqueue') {
        onChanged();
        setStatusMsg(
          bi(
            `Đã đưa "${res.outputFilename}" (${res.totalLoops} vòng, chế độ ${loopMode === 'queue_cycle' ? 'Queue + Camera' : '1 file'}) vào Hàng đợi in.`,
            `Queued "${res.outputFilename}" (${res.totalLoops} loops, ${loopMode}) into Print Queue.`,
          ),
        );
      } else {
        onChanged();
        setStatusMsg(
          bi(
            `Đã tải lên & bắt đầu in "${res.outputFilename}" (${res.totalLoops} vòng) trên ${selectedPrinter?.name}.`,
            `Uploaded & started "${res.outputFilename}" (${res.totalLoops} loops) on ${selectedPrinter?.name}.`,
          ),
        );
      }
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadDryRun = () => {
    if (!preview?.dryRunGcodeText) return;
    const blob = new Blob([preview.dryRunGcodeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FL_DRY_RUN_${targetBrand}_${targetModel}.gcode`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalLoops = items.reduce((s, it) => s + it.copies, 0);
  const totalGrams =
    Math.round(items.reduce((s, it) => s + it.inspect.geometry.filamentGrams * it.copies, 0) * 10) / 10;
  const totalEstSec = items.reduce(
    (s, it) => s + ((it.inspect.geometry.estimatedSec ?? 0) + 180) * it.copies,
    0,
  );

  const combinedWarnings: DetachmentRiskWarning[] = useMemo(() => {
    const map = new Map<string, DetachmentRiskWarning>();
    for (const w of activeItem?.inspect.warnings ?? []) map.set(w.code, w);
    for (const w of preview?.warnings ?? []) map.set(w.code, w);
    return Array.from(map.values());
  }, [activeItem, preview]);

  const hasCriticalBlock = combinedWarnings.some((w) => w.severity === 'critical');

  return (
    <div className="space-y-4">
      <SubTabBar
        ariaLabel={bi('Phân mục FarmLoop', 'FarmLoop sections')}
        value={subTab}
        onChange={setSubTab}
        items={[
          {
            id: 'looper',
            label: bi('1. Bùa G-code & Đẩy mẫu (Looper)', '1. Loop & Push Preprocessor'),
            count: items.length > 0 ? totalLoops : null,
            icon: Repeat,
          },
          {
            id: 'vision',
            label: bi('2. Camera soi bàn dơ & Quét lại', '2. Camera Dirty-Bed Vision'),
            icon: ScanEye,
          },
          {
            id: 'policies',
            label: bi('3. Chính sách máy & Presets', '3. Policies & Presets'),
            count: presets.length > 0 ? presets.length : null,
            icon: Settings2,
          },
        ]}
      />

      {subTab === 'vision' ? (
        <BedVisionLabPanel printers={printers} onChanged={onChanged} onError={onError} />
      ) : subTab === 'policies' ? (
        <FarmLoopSettingsPanel
          printers={printers}
          presets={presets}
          onChanged={() => {
            void loadPresets();
            onChanged();
          }}
          onError={onError}
        />
      ) : (
        <div className="space-y-4">
          {/* Top Machine & Upload Header */}
          <Card>
            <CardHeader className="flex-col items-stretch justify-between gap-3 border-b border-border sm:flex-row sm:items-center">
              <div className="space-y-0.5">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sliders className="h-4 w-4 text-primary" />
                  {bi(
                    'Tiền xử lý G-code / .gcode.3mf Tự đẩy mẫu bằng Đầu in',
                    'FarmLoop G-code / .gcode.3mf Toolhead Push Preprocessor',
                  )}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {bi(
                    'Tự đọc kích thước thực của mẫu, hạ nhiệt bàn, tiêm chuỗi đẩy an toàn 5 bước (Push Z >= 2mm, gia tốc thấp) và lặp 1–99 vòng.',
                    'Inspects real 3D part bounds, enforces cold-bed cooldown, injects 5-step low-accel push sweeps (Z >= 2mm), and loops 1–99 cycles.',
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  className="h-8 w-56 text-xs"
                  value={selectedPrinterId}
                  onChange={(e) => setSelectedPrinterId(e.target.value)}
                  aria-label="Target printer"
                >
                  <option value="">
                    {bi('-- Chọn cấu hình máy thủ công --', '-- Manual Machine Profile --')}
                  </option>
                  {printers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.brand}/{p.model})
                    </option>
                  ))}
                </Select>

                {!selectedPrinter && (
                  <>
                    <Select
                      className="h-8 w-28 text-xs"
                      value={fallbackBrand}
                      onChange={(e) => {
                        const b = e.target.value as PrinterBrand;
                        setFallbackBrand(b);
                        setFallbackModel(b === 'elegoo' ? 'cc1' : b === 'bambu' ? 'a1' : 'kobra-x');
                      }}
                    >
                      <option value="elegoo">Elegoo</option>
                      <option value="bambu">Bambu</option>
                      <option value="anycubic">Anycubic</option>
                    </Select>
                    <Select
                      className="h-8 w-28 text-xs"
                      value={fallbackModel}
                      onChange={(e) => setFallbackModel(e.target.value)}
                    >
                      {fallbackBrand === 'elegoo' && (
                        <>
                          <option value="cc1">CC1</option>
                          <option value="cc2">CC2</option>
                        </>
                      )}
                      {fallbackBrand === 'bambu' && (
                        <>
                          <option value="a1">A1</option>
                          <option value="a1-mini">A1 mini</option>
                          <option value="p1s">P1S</option>
                          <option value="x1c">X1C</option>
                        </>
                      )}
                      {fallbackBrand === 'anycubic' && <option value="kobra-x">Kobra X</option>}
                    </Select>
                  </>
                )}

                <label
                  className={cn(
                    'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/90',
                    busy === 'inspect' && 'pointer-events-none opacity-60',
                  )}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {busy === 'inspect'
                    ? bi('Đang đọc...', 'Inspecting...')
                    : bi('Tải .GCODE / .3MF', 'Upload .GCODE / .3MF')}
                  <input
                    type="file"
                    accept=".gcode,.gco,.3mf"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-4">
              {statusMsg && (
                <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {combinedWarnings.length > 0 && (
                <div className="space-y-1.5">
                  {combinedWarnings.map((w) => (
                    <div
                      key={w.code}
                      className={cn(
                        'flex items-start gap-2 rounded-md border px-3 py-2 text-xs',
                        w.severity === 'critical'
                          ? 'border-destructive/50 bg-destructive/10 text-destructive'
                          : w.severity === 'warn'
                            ? 'border-amber-500/45 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            : 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300',
                      )}
                    >
                      {w.severity === 'critical' ? (
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      )}
                      <span>{bi(w.messageVi, w.messageEn)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Left Column: Step 1 Queue + Step 2 Detachment Tuning */}
                <div className="space-y-4 lg:col-span-5 xl:col-span-4">
                  {/* Queued Plates */}
                  <div className="space-y-2 rounded-lg border border-border bg-card p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">
                        {bi('Bước 1 · Hàng đợi lặp', 'Step 1 · Loop Queue')} ({items.length})
                      </span>
                      {items.length > 1 && (
                        <Button type="button" size="xs" variant="ghost" onClick={handleApplyToAll}>
                          {bi('Áp dụng cho tất cả', 'Apply to all')}
                        </Button>
                      )}
                    </div>

                    {items.length === 0 ? (
                      <div className="rounded-md border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                        <FileCode2 className="mx-auto mb-1.5 h-5 w-5 opacity-60" />
                        {bi(
                          'Chưa có file. Tải lên .gcode hoặc .gcode.3mf để bắt đầu.',
                          'No files yet. Upload a sliced .gcode or .gcode.3mf above.',
                        )}
                      </div>
                    ) : (
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                        {items.map((it) => {
                          const isActive = activeItem?.id === it.id;
                          const tooThin = it.inspect.geometry.heightMm < 3.0;
                          return (
                            <div
                              key={it.id}
                              className={cn(
                                'space-y-1.5 rounded-md border p-2.5 text-xs transition-colors',
                                isActive
                                  ? 'border-primary bg-primary/8'
                                  : 'border-border bg-muted/35 hover:bg-muted/60',
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveItemId(it.id);
                                    setSettings(it.settings);
                                  }}
                                  className="min-w-0 flex-1 truncate text-left font-semibold hover:text-primary cursor-pointer"
                                >
                                  {it.filename}
                                </button>
                                <div className="flex shrink-0 items-center gap-1">
                                  <Badge
                                    variant={tooThin ? 'destructive' : 'success'}
                                    className="text-[10px]"
                                  >
                                    {tooThin ? 'BLOCKED' : 'READY'}
                                  </Badge>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="outline"
                                    className="h-6 w-6"
                                    disabled={it.copies <= 1}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setItems((prev) =>
                                        prev.map((x) =>
                                          x.id === it.id ? { ...x, copies: Math.max(1, x.copies - 1) } : x,
                                        ),
                                      );
                                    }}
                                  >
                                    <Minus className="h-3 w-3" />
                                  </Button>
                                  <span className="w-7 text-center font-mono font-semibold tabular">
                                    ×{it.copies}
                                  </span>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="outline"
                                    className="h-6 w-6"
                                    disabled={it.copies >= 99}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setItems((prev) =>
                                        prev.map((x) =>
                                          x.id === it.id ? { ...x, copies: Math.min(99, x.copies + 1) } : x,
                                        ),
                                      );
                                    }}
                                  >
                                    <Plus className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setItems((prev) => prev.filter((x) => x.id !== it.id));
                                    }}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular">
                                <span>
                                  {it.inspect.geometry.widthMm}×{it.inspect.geometry.depthMm}×
                                  {it.inspect.geometry.heightMm}mm
                                </span>
                                <span>· {it.inspect.geometry.filamentGrams}g/loop</span>
                                {it.inspect.geometry.estimatedSec && (
                                  <span>· {formatSec(it.inspect.geometry.estimatedSec)}/loop</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Step 2: Detachment Tuning */}
                  <div className="space-y-3 rounded-lg border border-border bg-card p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {bi('Bước 2 · Tinh chỉnh tách mẫu', 'Step 2 · Detachment Tuning')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Select
                          className="h-7 w-44 text-[11px]"
                          value={selectedPresetId}
                          onChange={(e) => handleApplyPreset(e.target.value)}
                        >
                          <option value="">{bi('-- Nạp Preset --', '-- Load Preset --')}</option>
                          {presets.map((pr) => (
                            <option key={pr.id} value={pr.id}>
                              {pr.name}
                            </option>
                          ))}
                        </Select>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => setShowSavePreset((v) => !v)}
                        >
                          <Save className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>

                    {showSavePreset && (
                      <div className="flex gap-2 rounded border border-border bg-muted/50 p-2">
                        <Input
                          className="h-7 text-xs"
                          placeholder={bi('Tên preset mới...', 'New preset name...')}
                          value={newPresetName}
                          onChange={(e) => setNewPresetName(e.target.value)}
                        />
                        <Button
                          type="button"
                          size="xs"
                          disabled={!newPresetName.trim() || busy !== null}
                          onClick={() => void handleSavePreset()}
                        >
                          {bi('Lưu', 'Save')}
                        </Button>
                      </div>
                    )}

                    {/* Stage & Mode */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-[11px]">{bi('Cấp phần cứng', 'Hardware Stage')}</Label>
                        <Select
                          className="h-8 text-xs"
                          value={settings.stage}
                          onChange={(e) =>
                            syncActiveSettings((p) => ({
                              ...p,
                              stage: e.target.value as FarmLoopStage,
                            }))
                          }
                        >
                          <option value="push_only">
                            {bi('Push-Only (Đệm TPU đầu in)', 'Push-Only (Toolhead TPU)')}
                          </option>
                          <option value="stage_1">
                            {bi('Stage 1 (Ngàm bẻ thụ động)', 'Stage 1 (Passive Bender)')}
                          </option>
                          <option value="stage_2">
                            {bi('Stage 2 (Motor + Limit Switch)', 'Stage 2 (Motorized Kit)')}
                          </option>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px]">{bi('Kiểu tách mẫu', 'Detachment Mode')}</Label>
                        <Select
                          className="h-8 text-xs"
                          value={settings.detachmentMode}
                          onChange={(e) =>
                            syncActiveSettings((p) => ({
                              ...p,
                              detachmentMode: e.target.value as FarmLoopDetachmentMode,
                            }))
                          }
                        >
                          <option value="push">Push Mode</option>
                          {preview?.kinematics.supportsLiftMode && (
                            <option value="lift">Lift Mode (A-Series)</option>
                          )}
                        </Select>
                      </div>
                    </div>

                    {/* Push Height & Accel */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-[11px]">
                          {bi('Độ cao đẩy Z (mm >= 2.0)', 'Push Height Z (mm >= 2.0)')}
                        </Label>
                        <Input
                          type="number"
                          min={2}
                          max={250}
                          step={0.5}
                          className="h-8 text-xs tabular"
                          value={settings.pushHeightMm}
                          onChange={(e) => {
                            const h = Math.max(2, Number(e.target.value) || 4);
                            syncActiveSettings((p) => ({
                              ...p,
                              pushHeightMm: h,
                              sweepConfig: {
                                ...p.sweepConfig,
                                pushes: p.sweepConfig.pushes.map((pass) => ({
                                  ...pass,
                                  heightMm: h,
                                })),
                              },
                            }));
                          }}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px]">
                          {bi('Gia tốc đẩy (mm/s²)', 'Push Accel (mm/s²)')}
                        </Label>
                        <Input
                          type="number"
                          min={300}
                          max={2000}
                          step={100}
                          className="h-8 text-xs tabular"
                          value={settings.sweepConfig.pushAccelMmS2}
                          onChange={(e) => {
                            const acc = Math.max(300, Math.min(2000, Number(e.target.value) || 800));
                            syncActiveSettings((p) => ({
                              ...p,
                              sweepConfig: { ...p.sweepConfig, pushAccelMmS2: acc },
                            }));
                          }}
                        />
                      </div>
                    </div>

                    {/* Cooldown Settings */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-[11px]">{bi('Kiểu làm nguội', 'Cooldown Type')}</Label>
                        <Select
                          className="h-8 text-xs"
                          value={settings.cooldownType}
                          onChange={(e) =>
                            syncActiveSettings((p) => ({
                              ...p,
                              cooldownType: e.target.value as FarmLoopCooldownType,
                            }))
                          }
                        >
                          <option value="temperature">
                            {bi('Chờ nhiệt độ bàn (°C)', 'Bed Temperature (°C)')}
                          </option>
                          <option value="time">{bi('Đếm ngược thời gian (s)', 'Cooldown Timer (s)')}</option>
                        </Select>
                      </div>

                      {settings.cooldownType === 'temperature' ? (
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            {bi('Ngưỡng nguội bàn (°C)', 'Target Cool Temp (°C)')}
                          </Label>
                          <Input
                            type="number"
                            min={20}
                            max={65}
                            className="h-8 text-xs tabular"
                            value={settings.cooldownTargetTempC}
                            onChange={(e) =>
                              syncActiveSettings((p) => ({
                                ...p,
                                cooldownTargetTempC: Math.max(20, Math.min(65, Number(e.target.value) || 30)),
                              }))
                            }
                          />
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <Label className="text-[11px]">{bi('Thời gian chờ (giây)', 'Cooldown Sec')}</Label>
                          <Input
                            type="number"
                            min={0}
                            max={86400}
                            className="h-8 text-xs tabular"
                            value={settings.cooldownDurationSec}
                            onChange={(e) =>
                              syncActiveSettings((p) => ({
                                ...p,
                                cooldownDurationSec: Math.max(0, Number(e.target.value) || 240),
                              }))
                            }
                          />
                        </div>
                      )}
                    </div>

                    {/* Bottom Layer Detachment Tuning */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">{bi('Nhiệt bàn (°C)', 'Bed Override')}</Label>
                        <Input
                          type="number"
                          min={0}
                          max={120}
                          placeholder="Auto"
                          className="h-8 text-xs tabular"
                          value={settings.bedTempOverrideC ?? ''}
                          onChange={(e) =>
                            syncActiveSettings((p) => ({
                              ...p,
                              bedTempOverrideC: e.target.value === '' ? null : Number(e.target.value),
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Z-Offset (mm)</Label>
                        <Input
                          type="number"
                          min={-0.1}
                          max={0.1}
                          step={0.02}
                          className="h-8 text-xs tabular"
                          value={settings.zOffsetMm}
                          onChange={(e) =>
                            syncActiveSettings((p) => ({
                              ...p,
                              zOffsetMm: Math.max(-0.1, Math.min(0.1, Number(e.target.value) || 0)),
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">{bi('Flow lớp đáy', 'Bottom Flow')}</Label>
                        <Input
                          type="number"
                          min={0.9}
                          max={1.0}
                          step={0.01}
                          className="h-8 text-xs tabular"
                          value={settings.bottomSurfaceFlow}
                          onChange={(e) =>
                            syncActiveSettings((p) => ({
                              ...p,
                              bottomSurfaceFlow: Math.max(
                                0.88,
                                Math.min(1.02, Number(e.target.value) || 0.97),
                              ),
                            }))
                          }
                        />
                      </div>
                    </div>

                    {/* Advanced Sweep Controls */}
                    <div className="border-t border-border/70 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowAdvancedSweep((v) => !v)}
                        className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        {showAdvancedSweep
                          ? bi('Ẩn tùy chỉnh làn quét nâng cao', 'Hide Advanced Custom Sweep')
                          : bi(
                              'Mở tùy chỉnh làn quét nâng cao (Custom Sweep)',
                              'Show Advanced Custom Sweep Controls',
                            )}
                      </button>

                      {showAdvancedSweep && (
                        <div className="mt-2.5 space-y-2 rounded border border-border bg-muted/35 p-2.5">
                          <div className="grid grid-cols-3 gap-2">
                            <div className="space-y-1">
                              <Label className="text-[10px]">
                                {bi('Làn X (cách dấu phẩy)', 'X Lanes (mm)')}
                              </Label>
                              <Input
                                className="h-7 text-xs tabular"
                                value={(settings.sweepConfig.pushes[0]?.xPositions ?? [128]).join(', ')}
                                onChange={(e) => {
                                  const xs = e.target.value
                                    .split(',')
                                    .map((s) => Number(s.trim()))
                                    .filter((n) => Number.isFinite(n));
                                  if (xs.length === 0) return;
                                  syncActiveSettings((p) => ({
                                    ...p,
                                    sweepConfig: {
                                      ...p.sweepConfig,
                                      pushes: p.sweepConfig.pushes.map((pass, idx) =>
                                        idx === 0 ? { ...pass, xPositions: xs.slice(0, 6) } : pass,
                                      ),
                                    },
                                  }));
                                }}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px]">{bi('Tốc độ đẩy', 'Sweep Speed')}</Label>
                              <Select
                                className="h-7 text-xs"
                                value={settings.sweepConfig.pushes[0]?.speed ?? 'medium'}
                                onChange={(e) => {
                                  const sp = e.target.value as FarmLoopSweepSpeed;
                                  syncActiveSettings((p) => ({
                                    ...p,
                                    sweepConfig: {
                                      ...p.sweepConfig,
                                      pushes: p.sweepConfig.pushes.map((pass, idx) =>
                                        idx === 0 ? { ...pass, speed: sp } : pass,
                                      ),
                                    },
                                  }));
                                }}
                              >
                                <option value="slow">Slow (15mm/s)</option>
                                <option value="medium">Medium (25mm/s)</option>
                                <option value="fast">Fast (40mm/s)</option>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px]">
                                {bi('Lượt quét dọn (0-5)', 'Clearings (0-5)')}
                              </Label>
                              <Input
                                type="number"
                                min={0}
                                max={5}
                                className="h-7 text-xs tabular"
                                value={settings.sweepConfig.clearings}
                                onChange={(e) =>
                                  syncActiveSettings((p) => ({
                                    ...p,
                                    sweepConfig: {
                                      ...p.sweepConfig,
                                      clearings: Math.max(0, Math.min(5, Number(e.target.value) || 0)),
                                    },
                                  }))
                                }
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <Label className="text-[10px]">
                                {bi('Natural Cooldown (phút)', 'Natural Cooldown (min)')}
                              </Label>
                              <Input
                                type="number"
                                min={0}
                                max={120}
                                className="h-7 text-xs tabular"
                                value={settings.naturalCooldownMin}
                                onChange={(e) =>
                                  syncActiveSettings((p) => ({
                                    ...p,
                                    naturalCooldownMin: Math.max(
                                      0,
                                      Math.min(120, Number(e.target.value) || 0),
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px]">
                                {bi('Trigger Calibration (mm)', 'Trigger Cal (mm)')}
                              </Label>
                              <Input
                                type="number"
                                min={0}
                                max={3}
                                step={0.2}
                                className="h-7 text-xs tabular"
                                value={settings.triggerCalibrationMm}
                                onChange={(e) =>
                                  syncActiveSettings((p) => ({
                                    ...p,
                                    triggerCalibrationMm: Math.max(
                                      0,
                                      Math.min(3, Number(e.target.value) || 0),
                                    ),
                                  }))
                                }
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: 2D/3D Simulator Cockpit + Output Actions + G-code Inspector */}
                <div className="space-y-4 lg:col-span-7 xl:col-span-8">
                  {preview && (
                    <EjectionPathVisualizer
                      kinematics={preview.kinematics}
                      geometry={activeItem?.inspect.geometry ?? null}
                      settings={settings}
                      simulatedPaths={preview.simulatedPaths}
                    />
                  )}

                  {/* Summary & Action Bar */}
                  <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">
                          {bi('Tổng batch:', 'Batch Summary:')} {totalLoops} {bi('vòng', 'loops')}
                        </span>
                        <Badge variant="outline">~{totalGrams}g</Badge>
                        {totalEstSec > 0 && <Badge variant="outline">~{formatSec(totalEstSec)}</Badge>}
                        {preview?.validation.safe && (
                          <Badge variant="success">
                            <ShieldCheck className="h-3 w-3" /> Hardware Safety Gate OK
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => setShowGcodeInspector((v) => !v)}
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          {bi('Soi G-code tiêm vào', 'Inspect G-code')}
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={!preview?.dryRunGcodeText}
                          onClick={handleDownloadDryRun}
                        >
                          <Download className="h-3.5 w-3.5" />
                          {bi('Tải Dry-Run (0°C)', 'Download Dry-Run (0°C)')}
                        </Button>
                      </div>
                    </div>

                    {showGcodeInspector && preview && (
                      <pre className="max-h-52 overflow-auto rounded border border-border bg-muted p-2.5 font-mono text-[10px] leading-relaxed">
                        {preview.ejectionBlockText}
                      </pre>
                    )}

                    <div className="flex flex-wrap items-center gap-2 border-t border-border/75 pt-3">
                      <Button
                        type="button"
                        size="sm"
                        disabled={items.length === 0 || hasCriticalBlock || busy !== null}
                        onClick={() => void handleProcess('download', 'single_file')}
                      >
                        <Download className="h-3.5 w-3.5" />
                        {busy === 'download'
                          ? bi('Đang đóng gói...', 'Processing...')
                          : bi(`Xuất file lặp (×${totalLoops})`, `Download Looped (×${totalLoops})`)}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={items.length === 0 || hasCriticalBlock || busy !== null}
                        onClick={() => void handleProcess('enqueue', 'queue_cycle')}
                      >
                        <ListPlus className="h-3.5 w-3.5" />
                        {bi('Đẩy vào Hàng đợi + Camera Check', 'Queue Cycle + Camera Check')}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={items.length === 0 || !selectedPrinter || hasCriticalBlock || busy !== null}
                        onClick={() => void handleProcess('upload_and_print', 'single_file')}
                      >
                        <Play className="h-3.5 w-3.5" />
                        {bi('Gửi máy & In ngay', 'Upload & Print Now')}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
