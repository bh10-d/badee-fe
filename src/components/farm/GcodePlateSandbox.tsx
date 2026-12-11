import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Download,
  FileCode2,
  Layers,
  Lock,
  Minus,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Select } from '@/components/ui/input';
import { mergePlateGcode } from '@/lib/gcode-merger';
import {
  type InspectedGcodeModel,
  inspectGcodeMetadata,
  packGcodeModelsOntoPlates,
} from '@/lib/gcode-plate-packer';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { GcodeValidationResult, PrinterRecord } from '@/types';

interface Props {
  printers: PrinterRecord[];
  onEnqueued: () => void;
  onError: (msg: string) => void;
}

interface SandboxEntry {
  model: InspectedGcodeModel;
  quantity: number;
  enabled: boolean;
  validation?: GcodeValidationResult | null;
}

const MODEL_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316'];

function formatDuration(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return '--';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function isPrinterBusy(p: PrinterRecord | undefined): boolean {
  const w = p?.live?.workState;
  return w === 'printing' || w === 'paused' || w === 'busy';
}

/**
 * Interactive Multi-Gcode Plate Auto-Fill Sandbox:
 * Upload multiple real `.gcode` files, select a target printer (auto-reads its real build volume & safety limits),
 * and watch them auto-pack onto center-balanced 2D PEI plates with live silhouette outlines.
 * Printers currently printing are strictly locked so active jobs are never disturbed.
 */
export function GcodePlateSandbox({ printers, onEnqueued, onError }: Props) {
  const { bi } = useI18n();
  const enabledPrinters = useMemo(() => printers.filter((p) => p.isEnabled), [printers]);

  // Default to the first IDLE printer — never auto-select a printer currently printing
  const defaultPrinterId = useMemo(() => {
    const idle = enabledPrinters.find((p) => !isPrinterBusy(p));
    return idle?.id ?? enabledPrinters[0]?.id ?? '';
  }, [enabledPrinters]);

  const [selectedPrinterId, setSelectedPrinterId] = useState<string>('');
  const effectivePrinterId = selectedPrinterId || defaultPrinterId;
  const selectedPrinter = enabledPrinters.find((p) => p.id === effectivePrinterId);
  const selectedBusy = isPrinterBusy(selectedPrinter);

  const plateW = selectedPrinter?.specs?.buildVolumeMm.x ?? 256;
  const plateD = selectedPrinter?.specs?.buildVolumeMm.y ?? 256;
  const plateH = selectedPrinter?.specs?.buildVolumeMm.z ?? 256;

  const [entries, setEntries] = useState<SandboxEntry[]>([]);
  const [marginMm, setMarginMm] = useState<number>(15);
  const [gapMm, setGapMm] = useState<number>(18);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [printingPlate, setPrintingPlate] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const modelsById = useMemo(() => {
    const map = new Map<string, InspectedGcodeModel>();
    for (const e of entries) map.set(e.model.id, e.model);
    return map;
  }, [entries]);

  const packResult = useMemo(
    () =>
      packGcodeModelsOntoPlates(
        entries.map((e) => ({ model: e.model, quantity: e.quantity, enabled: e.enabled })),
        plateW,
        plateD,
        { marginMm, gapMm },
      ),
    [entries, plateW, plateD, marginMm, gapMm],
  );

  const colorById = useMemo(() => {
    const map = new Map<string, string>();
    entries.forEach((e, idx) => {
      map.set(e.model.id, MODEL_COLORS[idx % MODEL_COLORS.length]);
    });
    return map;
  }, [entries]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setParsing(true);
    setStatusMsg(null);
    try {
      const added: SandboxEntry[] = [];
      for (const file of Array.from(fileList)) {
        if (!/\.(gcode|gco)$/i.test(file.name)) {
          onError(`Skipped "${file.name}": only .gcode / .gco files are supported.`);
          continue;
        }
        if (file.size > 50 * 1024 * 1024) {
          onError(`Skipped "${file.name}": exceeds 50MB limit.`);
          continue;
        }
        const text = await file.text();
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const model = inspectGcodeMetadata(id, file.name, text);
        added.push({ model, quantity: 1, enabled: true, validation: null });
      }
      if (added.length > 0) {
        setEntries((prev) => [...prev, ...added]);
        setStatusMsg(
          `Loaded ${added.length} G-code model(s) and auto-filled onto ${plateW}×${plateD}mm plate.`,
        );
      }
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setParsing(false);
    }
  };

  const handleVerifyAllSafety = async () => {
    if (!selectedPrinter || entries.length === 0) return;
    setVerifying(true);
    setStatusMsg(null);
    try {
      const updated = await Promise.all(
        entries.map(async (entry) => {
          if (!entry.enabled) return entry;
          const res = await api.validateGcode(selectedPrinter.id, entry.model.filename, entry.model.rawText);
          return { ...entry, validation: res };
        }),
      );
      setEntries(updated);
      const unsafeCount = updated.filter((e) => e.enabled && e.validation && !e.validation.safe).length;
      setStatusMsg(
        unsafeCount === 0
          ? `All enabled G-code files passed safety limits for ${selectedPrinter.name}.`
          : `${unsafeCount} file(s) violated hardware limits on ${selectedPrinter.name} — inspect badges below.`,
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setVerifying(false);
    }
  };

  const handleDownloadMergedPlate = (plateIdx: number) => {
    const plate = packResult.plates.find((p) => p.plateIndex === plateIdx);
    if (!plate || plate.items.length === 0) return;
    try {
      const merged = mergePlateGcode(plate, modelsById);
      const blob = new Blob([merged.gcodeText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = merged.filename;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg(
        `Exported merged 1-plate G-code "${merged.filename}" (${merged.partCount} parts · ${merged.layerCount} layers · ~${merged.totalGrams}g).` +
          (merged.warnings.length > 0 ? ` Warning: ${merged.warnings.join(' ')}` : ''),
      );
    } catch (err) {
      onError((err as Error).message);
    }
  };

  const handlePrintMergedPlate = async (plateIdx: number) => {
    if (!selectedPrinter) return;
    if (selectedBusy) {
      onError(
        `Printer "${selectedPrinter.name}" is currently ${selectedPrinter.live?.workState}. Cannot print on an active printer.`,
      );
      return;
    }
    const plate = packResult.plates.find((p) => p.plateIndex === plateIdx);
    if (!plate || plate.items.length === 0) return;

    setPrintingPlate(plateIdx);
    setStatusMsg(null);
    try {
      const merged = mergePlateGcode(plate, modelsById);
      const warnText = merged.warnings.length > 0 ? `\n\nWARNINGS:\n- ${merged.warnings.join('\n- ')}` : '';
      if (
        !window.confirm(
          `Merge & print ${merged.partCount} parts together as 1 job ("${merged.filename}") on "${selectedPrinter.name}"?\n\nLayers: ${merged.layerCount} · Filament: ~${merged.totalGrams}g${warnText}`,
        )
      ) {
        return;
      }
      const res = await api.uploadAndPrint(selectedPrinter.id, {
        filename: merged.filename,
        gcodeText: merged.gcodeText,
        startNow: true,
        autoLevel: true,
      });
      onEnqueued();
      setStatusMsg(
        `Uploaded & started 1 merged job "${res.filename}" (${merged.partCount} parts together) on ${selectedPrinter.name}!`,
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setPrintingPlate(null);
    }
  };

  const handleEnqueuePlate = async (plateIdx: number) => {
    if (!selectedPrinter) return;
    if (selectedBusy) {
      onError(
        `Printer "${selectedPrinter.name}" is currently ${selectedPrinter.live?.workState}. Cannot dispatch to an active printer.`,
      );
      return;
    }
    const plate = packResult.plates.find((p) => p.plateIndex === plateIdx);
    if (!plate || plate.items.length === 0) return;

    setQueueing(true);
    setStatusMsg(null);
    try {
      const merged = mergePlateGcode(plate, modelsById);
      await api.enqueueJob({
        filename: merged.filename,
        printerId: selectedPrinter.id,
        gcodeText: merged.gcodeText,
        estimatedSec: merged.totalEstimatedSec > 0 ? merged.totalEstimatedSec : undefined,
        filamentGrams: merged.totalGrams > 0 ? merged.totalGrams : undefined,
      });
      onEnqueued();
      setStatusMsg(
        `Queued 1 combined plate job "${merged.filename}" (${merged.partCount} parts · ~${merged.totalGrams}g) for ${selectedPrinter.name}.`,
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setQueueing(false);
    }
  };

  return (
    <Card className="border-primary/35">
      <CardHeader className="flex-col items-stretch gap-3 border-b border-border sm:flex-row sm:items-center">
        <div className="space-y-0.5">
          <CardTitle className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-primary" />{' '}
            {bi('Ghép nhiều file G-code lên 1 bàn in (Sandbox)', 'Multi-Gcode Plate Auto-Fill Tester')}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {bi(
              <>
                Tải lên 2–3+ file <code className="text-foreground">.gcode</code> đã cắt lớp, chọn máy in đích
                và tự động sắp xếp kích thước thực lên bàn in. Máy đang in sẽ luôn bị khóa.
              </>,
              <>
                Upload 2–3+ sliced <code className="text-foreground">.gcode</code> files, pick a target
                printer, and auto-arrange their real footprints onto the build plate. Active printing printers
                stay strictly locked.
              </>,
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="h-8 w-60 text-xs"
            value={effectivePrinterId}
            onChange={(e) => {
              setSelectedPrinterId(e.target.value);
              setEntries((prev) => prev.map((it) => ({ ...it, validation: null })));
            }}
            aria-label="Select target printer for plate auto-fill"
          >
            {enabledPrinters.map((p) => {
              const busy = isPrinterBusy(p);
              const vol = p.specs?.buildVolumeMm;
              const sizeStr = vol ? `${vol.x}×${vol.y}` : '256×256';
              return (
                <option key={p.id} value={p.id}>
                  {p.name} ({sizeStr}mm){' '}
                  {busy ? bi('— ĐANG IN (KHÓA)', '— PRINTING (LOCKED)') : bi('— Sẵn sàng', '— Ready')}
                </option>
              );
            })}
          </Select>

          <label
            className={cn(
              'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90',
              parsing && 'pointer-events-none opacity-60',
            )}
          >
            <Upload className="h-3.5 w-3.5" />
            {parsing ? bi('Đang đọc...', 'Scanning...') : bi('Tải nhiều .GCODE', 'Upload .GCODE (Multi)')}
            <input
              type="file"
              accept=".gcode,.gco"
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
        {/* Selected Printer Hardware Specs & Lock Banner */}
        {selectedPrinter && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 tabular">
              <span className="font-semibold text-foreground">{selectedPrinter.name}</span>
              <Badge variant="outline">
                Build: {plateW}×{plateD}×{plateH}mm
              </Badge>
              {selectedPrinter.specs && (
                <Badge variant="outline">
                  Max {selectedPrinter.specs.thermalLimits.maxNozzleTemp}° /{' '}
                  {selectedPrinter.specs.thermalLimits.maxBedTemp}°C
                </Badge>
              )}
              {selectedBusy ? (
                <Badge variant="warning">
                  <Lock className="h-3 w-3" />{' '}
                  {bi('Đang in — Chỉ xem trước (Được bảo vệ)', 'Printing — Preview Only (Protected)')}
                </Badge>
              ) : (
                <Badge variant="success">{bi('Rảnh — Sẵn sàng', 'Idle — Ready')}</Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground tabular">
              <label className="inline-flex items-center gap-1.5">
                {bi('Lề bàn', 'Margin')}
                <Input
                  type="number"
                  min={5}
                  max={40}
                  value={marginMm}
                  onChange={(e) => setMarginMm(Number(e.target.value) || 15)}
                  className="h-7 w-14 text-xs tabular"
                />
                mm
              </label>
              <label className="inline-flex items-center gap-1.5">
                {bi('Khe hở', 'Gap')}
                <Input
                  type="number"
                  min={2}
                  max={30}
                  value={gapMm}
                  onChange={(e) => setGapMm(Number(e.target.value) || 8)}
                  className="h-7 w-14 text-xs tabular"
                />
                mm
              </label>
              {entries.length > 0 && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={verifying}
                    onClick={() => void handleVerifyAllSafety()}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {verifying
                      ? bi('Đang kiểm tra...', 'Verifying...')
                      : bi('Kiểm tra an toàn', 'Verify All Safety')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEntries([]);
                      setStatusMsg(null);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> {bi('Xóa hết', 'Clear All')}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="rounded-sm border border-primary/35 bg-primary/10 px-3 py-2 text-xs text-foreground">
            {statusMsg}
          </div>
        )}

        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
            <Layers className="h-6 w-6 opacity-60" />
            <p>
              {bi(
                <>
                  Bấm <strong className="text-foreground">Tải nhiều .GCODE</strong> ở trên và chọn 2–3 file{' '}
                  <code className="text-foreground">.gcode</code> để kiểm tra kích thước thực tế và xếp tự
                  động lên bàn in.
                </>,
                <>
                  Click <strong className="text-foreground">Upload .GCODE (Multi)</strong> above and select
                  2–3 sliced <code className="text-foreground">.gcode</code> files to inspect their real XY
                  footprints and auto-fill onto the build plate.
                </>,
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Uploaded G-code Model List */}
            <div className="space-y-2 lg:col-span-5">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>
                  {bi('Mẫu đã tải lên', 'Uploaded Models')} ({entries.length})
                </span>
                <span className="tabular">
                  {bi('Tổng số lượng:', 'Total copies:')}{' '}
                  {entries.filter((e) => e.enabled).reduce((s, e) => s + e.quantity, 0)}
                </span>
              </div>

              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {entries.map((entry) => {
                  const color = colorById.get(entry.model.id) ?? '#3b82f6';
                  const isHovered = hoveredId === entry.model.id;
                  return (
                    <div
                      key={entry.model.id}
                      onMouseEnter={() => setHoveredId(entry.model.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      className={cn(
                        'space-y-1.5 rounded-md border p-2.5 text-xs transition-colors',
                        !entry.enabled
                          ? 'border-border/50 bg-muted/20 opacity-55'
                          : isHovered
                            ? 'border-primary bg-primary/10'
                            : 'border-border bg-muted/40',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Checkbox
                            checked={entry.enabled}
                            onCheckedChange={(checked) =>
                              setEntries((prev) =>
                                prev.map((it) =>
                                  it.model.id === entry.model.id ? { ...it, enabled: checked } : it,
                                ),
                              )
                            }
                            aria-label={`Include ${entry.model.filename}`}
                          />
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <span className="truncate font-semibold" title={entry.model.filename}>
                            {entry.model.filename}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-6 w-6"
                            disabled={entry.quantity <= 1}
                            onClick={() =>
                              setEntries((prev) =>
                                prev.map((it) =>
                                  it.model.id === entry.model.id
                                    ? { ...it, quantity: Math.max(1, it.quantity - 1) }
                                    : it,
                                ),
                              )
                            }
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <span className="w-6 text-center font-semibold tabular">×{entry.quantity}</span>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-6 w-6"
                            disabled={entry.quantity >= 12}
                            onClick={() =>
                              setEntries((prev) =>
                                prev.map((it) =>
                                  it.model.id === entry.model.id
                                    ? { ...it, quantity: Math.min(12, it.quantity + 1) }
                                    : it,
                                ),
                              )
                            }
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              setEntries((prev) => prev.filter((it) => it.model.id !== entry.model.id))
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-6 text-[11px] text-muted-foreground tabular">
                        <span>
                          {entry.model.widthMm} × {entry.model.depthMm} × {entry.model.heightMm}mm
                        </span>
                        <span>· {entry.model.layerCount} layers</span>
                        {entry.model.maxNozzleTemp > 0 && (
                          <span>
                            · {entry.model.maxNozzleTemp}°/{entry.model.maxBedTemp}°C
                          </span>
                        )}
                        <span className="font-medium text-foreground">
                          · ~{Math.round(entry.model.filamentGrams * entry.quantity * 10) / 10}g (
                          {Math.round(entry.model.filamentMeters * entry.quantity * 10) / 10}m)
                        </span>
                        {entry.model.estimatedSec && (
                          <span>· ~{formatDuration(entry.model.estimatedSec * entry.quantity)}</span>
                        )}
                      </div>

                      {entry.validation && (
                        <div className="pl-6">
                          {entry.validation.safe ? (
                            <Badge variant="success" className="text-[10px]">
                              <ShieldCheck className="h-3 w-3" /> Passed Safety Policy
                            </Badge>
                          ) : (
                            <div className="rounded-sm border border-destructive/40 bg-destructive/10 p-1.5 text-[11px] text-destructive">
                              <div className="flex items-center gap-1 font-semibold">
                                <ShieldAlert className="h-3 w-3" /> Blocked by Safety Policy
                              </div>
                              <ul className="mt-0.5 list-disc pl-4">
                                {entry.validation.violations.slice(0, 3).map((v) => (
                                  <li key={v}>{v}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {packResult.oversized.length > 0 && (
                <div className="rounded-md border border-warning/50 bg-warning/10 p-2.5 text-xs text-warning">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5" /> Oversized for {plateW}×{plateD}mm plate
                  </div>
                  <ul className="mt-1 list-disc pl-4 text-[11px]">
                    {packResult.oversized.map((o) => (
                      <li key={o.modelId}>
                        {o.filename} ({o.widthMm}×{o.depthMm}mm) exceeds usable printable area (
                        {plateW - marginMm * 2}×{plateD - marginMm * 2}mm)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Right: Auto-Filled 2D PEI Build Plates */}
            <div className="space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-muted-foreground tabular">
                <span>Auto-Filled Plate Preview ({packResult.plates.length} plate(s))</span>
                <span>
                  Total Filament:{' '}
                  <strong className="text-foreground">
                    ~{Math.round(packResult.plates.reduce((s, p) => s + p.totalGrams, 0) * 10) / 10}g (
                    {Math.round(packResult.plates.reduce((s, p) => s + p.totalMeters, 0) * 100) / 100}
                    m)
                  </strong>{' '}
                  · Usable: {plateW - marginMm * 2}×{plateD - marginMm * 2}mm
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {packResult.plates.map((plate) => {
                  const gridId = `sandbox-pei-${plate.plateIndex}-${plate.plateWidthMm}`;
                  const cx = plate.plateWidthMm / 2;
                  const cy = plate.plateDepthMm / 2;
                  return (
                    <div
                      key={plate.plateIndex}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-3.5"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">
                              {bi('Bàn in', 'Plate')} #{plate.plateIndex}
                            </span>
                            <Badge variant="success">
                              {plate.items.length} {bi('chi tiết', 'parts')}
                            </Badge>
                            {plate.targetNozzleTemp > 0 && (
                              <Badge variant="default">
                                {plate.targetNozzleTemp}°/{plate.targetBedTemp}°C
                              </Badge>
                            )}
                            <Badge variant="outline">
                              ~{plate.totalGrams}g ({plate.totalMeters}m)
                            </Badge>
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {plate.utilizationPercent}% bed
                            {plate.totalEstimatedSec > 0
                              ? ` · ~${formatDuration(plate.totalEstimatedSec)}`
                              : ''}
                          </span>
                        </div>

                        {/* 2D PEI Build Plate SVG with real model silhouettes */}
                        <div className="relative flex flex-col items-center justify-center rounded-md border border-border bg-muted p-3">
                          <svg
                            viewBox={`0 0 ${plate.plateWidthMm} ${plate.plateDepthMm}`}
                            className="h-56 w-56 max-w-full rounded-[4px]"
                            role="img"
                            aria-label={`Auto-filled G-code plate ${plate.plateIndex}`}
                          >
                            <defs>
                              <pattern id={gridId} width={20} height={20} patternUnits="userSpaceOnUse">
                                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1f2533" strokeWidth={0.75} />
                              </pattern>
                            </defs>

                            <rect
                              x={0}
                              y={0}
                              width={plate.plateWidthMm}
                              height={plate.plateDepthMm}
                              fill="#141821"
                            />
                            <rect
                              x={0}
                              y={0}
                              width={plate.plateWidthMm}
                              height={plate.plateDepthMm}
                              fill={`url(#${gridId})`}
                              stroke="#2c3445"
                              strokeWidth={2}
                            />
                            <rect
                              x={plate.marginMm}
                              y={plate.marginMm}
                              width={plate.plateWidthMm - plate.marginMm * 2}
                              height={plate.plateDepthMm - plate.marginMm * 2}
                              fill="none"
                              stroke="#334155"
                              strokeWidth={1}
                              strokeDasharray="4 4"
                            />
                            <line
                              x1={cx - 10}
                              y1={cy}
                              x2={cx + 10}
                              y2={cy}
                              stroke="#475569"
                              strokeWidth={1}
                            />
                            <line
                              x1={cx}
                              y1={cy - 10}
                              x2={cx}
                              y2={cy + 10}
                              stroke="#475569"
                              strokeWidth={1}
                            />

                            {plate.items.map((item) => {
                              const color = colorById.get(item.modelId) ?? '#3b82f6';
                              const isHov = hoveredId === item.modelId;
                              return (
                                <g
                                  key={`${item.modelId}-${item.copyIndex}`}
                                  className="cursor-pointer"
                                  onMouseEnter={() => setHoveredId(item.modelId)}
                                  onMouseLeave={() => setHoveredId(null)}
                                >
                                  <rect
                                    x={item.xMm}
                                    y={item.yMm}
                                    width={item.widthMm}
                                    height={item.depthMm}
                                    rx={2}
                                    fill={color}
                                    fillOpacity={isHov ? 0.3 : 0.16}
                                    stroke={isHov ? '#ffffff' : color}
                                    strokeWidth={isHov ? 2 : 1.2}
                                  />
                                  {/* Real 2D toolpath silhouette inside footprint */}
                                  {item.previewSegments.length > 0 && (
                                    <path
                                      d={item.previewSegments
                                        .map(
                                          ([x1, y1, x2, y2]) =>
                                            `M${(item.xMm + x1).toFixed(1)} ${(item.yMm + y1).toFixed(1)}L${(item.xMm + x2).toFixed(1)} ${(item.yMm + y2).toFixed(1)}`,
                                        )
                                        .join('')}
                                      stroke={color}
                                      strokeWidth={0.9}
                                      strokeOpacity={0.9}
                                      fill="none"
                                    />
                                  )}
                                  <text
                                    x={item.xMm + item.widthMm / 2}
                                    y={item.yMm + item.depthMm / 2 + 2}
                                    textAnchor="middle"
                                    fill="#f8fafc"
                                    fontSize={Math.max(7, Math.min(11, item.widthMm * 0.16))}
                                    fontWeight="600"
                                  >
                                    {item.widthMm}×{item.depthMm}
                                  </text>
                                </g>
                              );
                            })}
                          </svg>

                          <div className="mt-1.5 flex w-full items-center justify-between text-[10px] text-muted-foreground tabular">
                            <span className="inline-flex items-center gap-1">
                              <Crosshair className="h-3 w-3 text-primary" />{' '}
                              {bi('Cân tâm', 'Center-balanced')}
                            </span>
                            <span>
                              {plate.plateWidthMm}×{plate.plateDepthMm}mm PEI
                            </span>
                          </div>
                        </div>

                        {/* Coordinates breakdown */}
                        <div className="space-y-1 text-[11px] tabular">
                          {plate.items.map((it) => (
                            <div
                              key={`${it.modelId}-${it.copyIndex}-coord`}
                              className="flex items-center justify-between gap-2 text-muted-foreground"
                            >
                              <span className="truncate text-foreground">
                                {it.filename} #{it.copyIndex}
                                {it.rotated ? ' (90°)' : ''}
                              </span>
                              <span className="shrink-0">
                                X:{it.xMm} Y:{it.yMm}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5 border-t border-border pt-2.5">
                        <Button
                          type="button"
                          size="sm"
                          className="w-full"
                          disabled={
                            printingPlate !== null ||
                            queueing ||
                            selectedBusy ||
                            !selectedPrinter ||
                            selectedPrinter.bedStatus !== 'clean'
                          }
                          title={
                            selectedBusy
                              ? `Locked while ${selectedPrinter?.name} is actively printing`
                              : selectedPrinter?.bedStatus !== 'clean'
                                ? `Confirm Bed Clear on ${selectedPrinter?.name} before printing`
                                : 'Merge all parts layer-by-layer into 1 G-code file and print together'
                          }
                          onClick={() => void handlePrintMergedPlate(plate.plateIndex)}
                        >
                          {selectedBusy ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />{' '}
                              {bi('Máy bận (Đã khóa)', 'Printer Busy (Locked)')}
                            </>
                          ) : printingPlate === plate.plateIndex ? (
                            <>
                              <Play className="h-3.5 w-3.5 animate-pulse" />{' '}
                              {bi('Đang ghép & gửi...', 'Merging & Sending...')}
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" />{' '}
                              {bi('In bàn đã ghép (1 Lệnh)', 'Print Merged Plate (1 Job)')}
                            </>
                          )}
                        </Button>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownloadMergedPlate(plate.plateIndex)}
                          >
                            <Download className="h-3.5 w-3.5" /> .GCODE
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={queueing || selectedBusy || !selectedPrinter}
                            onClick={() => void handleEnqueuePlate(plate.plateIndex)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> {bi('Đưa vào hàng đợi', 'Queue 1 Job')}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
