import {
  Activity,
  ArrowLeft,
  Ban,
  Box,
  CheckCircle2,
  Clock,
  FolderOpen,
  Gauge,
  History,
  Lightbulb,
  Maximize2,
  OctagonAlert,
  Pause,
  Play,
  Square,
  Terminal,
  Thermometer,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, getAuthToken } from '@/api';
import { CameraPlayer } from '@/components/devices/CameraPlayer';
import { LiveLayerPreview } from '@/components/devices/LiveLayerPreview';
import { Badge } from '@/components/ui/badge';
import { BrandBadge } from '@/components/ui/brand-badge';
import { Button } from '@/components/ui/button';
import { PrinterConsoleSkeleton } from '@/components/ui/skeleton';
import { SubTabBar } from '@/components/ui/sub-tabs';
import { useI18n } from '@/lib/i18n';
import { parseGcodeText } from '@/lib/plate-parser';
import { cn } from '@/lib/utils';
import type { PrinterHistoryResponse, PrinterRecord, PrinterSdFileEntry, UserRole } from '@/types';
import { ConsoleBottomTabs } from './ConsoleBottomTabs';
import { ConsoleFilamentRack } from './ConsoleFilamentRack';
import { ConsoleHmsBanner, ConsoleSkipObjectsPanel } from './ConsoleHmsAndSkipPanel';
import { ConsoleMotionAndFansDeck } from './ConsoleMotionAndFansDeck';
import {
  type BottomTab,
  formatClockFromOffset,
  formatSec,
  SPEED_MODES,
  STEP_SIZES,
  type TempPoint,
} from './console-helpers';

interface Props {
  printerId: string;
  liveOverride: PrinterRecord['live'];
  userRole: UserRole;
  onBack: () => void;
  onChanged: () => void;
}

/**
 * ElegooSlicer / Anycubic Slicer Next "Device Tab" Console rebuilt in React + shadcn/ui.
 * Left stage (~58%): Large 16:9 Live Camera + Print Progress Bar + Thermal/Maintenance/Events.
 * Right deck (~42%): Nozzle/Bed/Chamber Controls + Concentric XY/Z Motion Pad + Extruder + Fans + 4-Slot AMS/Canvas/ACE Pro Rack.
 */
export function PrinterConsoleView({ printerId, liveOverride, userRole, onBack, onChanged }: Props) {
  const { bi } = useI18n();
  const isStaff = userRole === 'admin' || userRole === 'operator';
  const cameraBoxRef = useRef<HTMLDivElement | null>(null);
  const bottomCardRef = useRef<HTMLDivElement | null>(null);
  const [printer, setPrinter] = useState<PrinterRecord | null>(null);
  const [nozzleInput, setNozzleInput] = useState('210');
  const [bedInput, setBedInput] = useState('60');
  const [chamberInput, setChamberInput] = useState('45');
  const [stepMm, setStepMm] = useState<number>(10);
  const [speedMode, setSpeedMode] = useState<50 | 100 | 130 | 160>(100);
  const [bottomTab, setBottomTab] = useState<BottomTab>('events');
  const [history, setHistory] = useState<TempPoint[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [slotMaterial, setSlotMaterial] = useState<string>('PLA');
  const [slotColor, setSlotColor] = useState<string>('#212721');
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [activeGcode, setActiveGcode] = useState<{ filename: string; text: string } | null>(null);
  const [printHistory, setPrintHistory] = useState<PrinterHistoryResponse | null>(null);
  const activeGcodeKeyRef = useRef<string>('');

  // Phase 3 DeviceCore Pro state: Skip Objects, SD Card / Timelapse Browser, Raw G-code Terminal
  const [skipPanelOpen, setSkipPanelOpen] = useState(false);
  const [selectedSkipIds, setSelectedSkipIds] = useState<number[]>([]);
  const [manualSkipIdInput, setManualSkipIdInput] = useState('');
  const [sdFiles, setSdFiles] = useState<PrinterSdFileEntry[]>([]);
  const [sdFilesLoading, setSdFilesLoading] = useState(false);
  const [sdFilter, setSdFilter] = useState<'all' | 'model' | 'timelapse'>('all');
  const [sdError, setSdError] = useState<string | null>(null);
  const [gcodeCmdInput, setGcodeCmdInput] = useState('');
  const [gcodeLog, setGcodeLog] = useState<Array<{ ts: string; cmd: string; ok: boolean; note: string }>>([]);

  const parsedExcludeObjects = useMemo(() => {
    if (!activeGcode?.text) return [];
    try {
      return parseGcodeText(activeGcode.text, 50_000).excludeObjects ?? [];
    } catch {
      return [];
    }
  }, [activeGcode?.text]);

  const loadSdFiles = async () => {
    setSdFilesLoading(true);
    setSdError(null);
    try {
      const res = await api.getPrinterFiles(printerId, '/');
      setSdFiles(res.items ?? []);
    } catch (err) {
      setSdError((err as Error).message);
    } finally {
      setSdFilesLoading(false);
    }
  };

  const handleDownloadSdFile = async (entry: PrinterSdFileEntry) => {
    const token = getAuthToken();
    try {
      const res = await fetch(
        `/api/printers/${encodeURIComponent(printerId)}/files/download?path=${encodeURIComponent(entry.path)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = entry.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setSdError((err as Error).message);
    }
  };

  const handleSendRawGcode = async (overrideLine?: string) => {
    const line = (overrideLine ?? gcodeCmdInput).trim();
    if (!line) return;
    if (!overrideLine) setGcodeCmdInput('');
    const ts = new Date().toLocaleTimeString();
    try {
      await api.sendCommand(printerId, { action: 'raw_gcode', gcode: line });
      setGcodeLog((prev) => [{ ts, cmd: line, ok: true, note: 'Dispatched' }, ...prev.slice(0, 49)]);
    } catch (err) {
      setGcodeLog((prev) => [
        { ts, cmd: line, ok: false, note: (err as Error).message },
        ...prev.slice(0, 49),
      ]);
    }
  };

  const handleUploadGcodeFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadMsg(null);
    setError(null);
    if (!/\.(gcode|gco)$/i.test(file.name)) {
      setError('Direct print requires a sliced .gcode or .gco file (STL must be sliced first).');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError('G-code file exceeds 50MB upload limit.');
      return;
    }
    setUploading(true);
    try {
      const gcodeText = await file.text();
      const res = await api.uploadAndPrint(printerId, {
        filename: file.name,
        gcodeText,
        startNow: true,
        autoLevel: true,
        slotIndex: 0,
      });
      setActiveGcode({ filename: res.filename, text: gcodeText });
      setUploadMsg(
        res.started
          ? `Uploaded & started printing "${res.filename}"`
          : `Uploaded "${res.filename}" to printer`,
      );
      void load();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const load = async () => {
    try {
      const data = await api.getPrinter(printerId);
      setPrinter(data);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const loadHistory = async () => {
    try {
      const hist = await api.getPrinterHistory(printerId, 40);
      setPrintHistory(hist);
    } catch {
      /* ignore transient errors */
    }
  };

  useEffect(() => {
    setActiveGcode(null);
    activeGcodeKeyRef.current = '';
    void load();
    void loadHistory();
  }, [printerId]);

  const live = liveOverride ?? printer?.live ?? null;

  // Auto-load active G-code from backend (persisted when sent from Slicer Studio or Console)
  // so Live Layer Preview & 3D Plate work automatically without manual file re-upload.
  useEffect(() => {
    const key = `${printerId}:${live?.print?.filename ?? ''}`;
    if (activeGcodeKeyRef.current === key) return;
    activeGcodeKeyRef.current = key;
    let cancelled = false;
    void api
      .getPrinterActiveGcode(printerId)
      .then((res) => {
        if (cancelled) return;
        if (res.available && res.gcodeText && res.filename) {
          setActiveGcode({ filename: res.filename, text: res.gcodeText });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [printerId, live?.print?.filename]);

  useEffect(() => {
    if (bottomTab === 'history') {
      void loadHistory();
    } else if (bottomTab === 'files' && isStaff) {
      void loadSdFiles();
    }
  }, [bottomTab, printerId]);

  useEffect(() => {
    if (!live) return;
    setHistory((prev) =>
      [...prev, { nozzle: live.temperatures.nozzle.actual, bed: live.temperatures.bed.actual }].slice(-60),
    );
  }, [live?.updatedAt]);

  /**
   * Dispatches a printer command without freezing the UI or triggering a 6-request `refreshAll()` storm.
   * WebSocket already streams live state updates; pass `refreshFleet: true` only for DB mutations (bed-clear/delete).
   */
  const runAction = async (fn: () => Promise<unknown>, refreshFleet = false) => {
    setError(null);
    if (refreshFleet) setBusy(true);
    try {
      await fn();
      void load();
      if (refreshFleet) {
        onChanged();
      }
    } catch (err) {
      setError((err as Error).message);
      void load();
    } finally {
      if (refreshFleet) setBusy(false);
    }
  };

  const toggleFullscreen = () => {
    const el = cameraBoxRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  const rawProgress = live?.print?.progress ?? 0;
  const layerFallbackProgress =
    live?.print?.currentLayer != null && live?.print?.totalLayers != null && live.print.totalLayers > 0
      ? Math.round((live.print.currentLayer / live.print.totalLayers) * 100)
      : 0;
  const progress = Math.min(100, rawProgress > 0 ? rawProgress : layerFallbackProgress);
  const work = live?.workState ?? 'offline';
  const isPrintActive = work === 'printing' || work === 'paused' || work === 'busy';
  const controlsLocked = busy || isPrintActive;

  // Capability & Hardware Safety Limit resolution
  const caps = printer?.capabilities ?? null;
  const specs = printer?.specs ?? null;
  const hasMultiMaterial = caps ? caps.multiMaterial : false;
  const hasFilamentLoadUnload = caps ? caps.filamentLoadUnload : true;
  const hasCalibration = caps ? caps.calibration : true;
  const hasSpeedMode = caps ? caps.speedMode : true;
  const hasChamberSensor = caps ? caps.chamberSensor : true;
  const hasHome = caps ? caps.home : true;
  const hasAxisJog = caps ? (caps.axisJog ?? true) : true;
  const maxNozzleTemp = specs?.thermalLimits.maxNozzleTemp ?? 300;
  const maxBedTemp = specs?.thermalLimits.maxBedTemp ?? 110;
  const maxChamberTemp = specs?.thermalLimits.maxChamberTemp ?? 0;
  const maxJogStepMm = specs?.motionLimits.maxJogStepMm ?? 50;
  const allowedStepSizes = STEP_SIZES.filter((s) => s <= maxJogStepMm);
  const visibleFans = (
    [
      { key: 'model', label: 'Part', val: live?.fans.model, supported: true },
      { key: 'aux', label: 'Aux', val: live?.fans.aux, supported: caps ? caps.auxFan : true },
      { key: 'case', label: 'Chamber', val: live?.fans.case, supported: caps ? caps.caseFan : true },
    ] as const
  ).filter((f) => f.supported);

  const statusVariant =
    work === 'printing'
      ? 'success'
      : work === 'error' || work === 'estop'
        ? 'destructive'
        : printer?.bedStatus !== 'clean'
          ? 'warning'
          : 'outline';

  const rack = live?.filamentRack;
  const fallbackSlots =
    printer?.brand === 'anycubic'
      ? [1, 2, 3, 4].map((n) => ({
          slot: n,
          label: `A${n}`,
          material: n === 1 ? 'PLA' : 'Empty',
          colorHex: n === 1 ? '#1677ff' : '#3f4451',
          status: n === 1 ? ('active' as const) : ('empty' as const),
        }))
      : [
          {
            slot: 1,
            label: 'Ext',
            material: hasMultiMaterial ? 'External' : 'Single',
            colorHex: '#1677ff',
            status: 'active' as const,
          },
        ];
  const slots = live?.filamentSlots && live.filamentSlots.length > 0 ? live.filamentSlots : fallbackSlots;
  const totalSlots = rack?.totalSlots ?? slots.length;
  const canEditSlots =
    isStaff &&
    !isPrintActive &&
    (rack ? rack.supportsSlotEdit : printer?.brand === 'anycubic' && slots.length >= 2);
  const rackName =
    printer?.brand === 'anycubic'
      ? totalSlots > 4
        ? `ACE Pro ×${rack?.detectedBoxes ?? Math.ceil(totalSlots / 4)} (${totalSlots} ${bi('Khe', 'Slots')})`
        : totalSlots > 1
          ? `ACE Pro (${totalSlots} ${bi('Khe', 'Slots')})`
          : bi('Đầu đùn Anycubic (1 Khe)', 'Anycubic Extruder (1 Slot)')
      : printer?.brand === 'flashforge'
        ? `Creator 5 Toolchanger (${totalSlots} ${bi('Đầu in', 'Tools')})`
        : totalSlots > 1
          ? `Canvas / AMS (${totalSlots} ${bi('Khe', 'Slots')})`
          : bi('Cuộn Elegoo (1 Khe)', 'Elegoo Spool (1 Slot)');

  const buildPolyline = (key: 'nozzle' | 'bed') => {
    if (history.length < 2) return '';
    return history
      .map((pt, i) => {
        const x = (i / (history.length - 1)) * 400;
        const y = 90 - Math.min(300, Math.max(0, pt[key])) * (90 / 300);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  if (!printer && !live) {
    return <PrinterConsoleSkeleton />;
  }

  return (
    <div className="space-y-4">
      {/* Clean Borderless Device Identity & Safety Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/75 pb-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="ghost" size="xs" onClick={onBack}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Quay lại', 'Back')}
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-foreground">
                {printer?.name ?? bi('Đang tải thiết bị…', 'Loading device…')}
              </span>
              <Badge variant={statusVariant}>{live?.statusText ?? 'Offline'}</Badge>
              {printer && !isPrintActive && printer.bedStatus !== 'clean' && (
                <Badge variant="warning">{bi('Chờ dọn bàn', 'Bed dirty')}</Badge>
              )}
              {specs && (
                <span className="text-xs text-muted-foreground tabular">
                  {specs.buildVolumeMm.x}×{specs.buildVolumeMm.y}×{specs.buildVolumeMm.z}mm · Max{' '}
                  {maxNozzleTemp}°/{maxBedTemp}°C
                </span>
              )}
            </div>
            {printer && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular">
                <BrandBadge brand={printer.brand} model={printer.model} />
                <span>{printer.ip}</span>
                {printer.serialNumber && (
                  <>
                    <span>·</span>
                    <span>SN {printer.serialNumber}</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isStaff && printer && !isPrintActive && printer.bedStatus !== 'clean' && (
            <Button
              type="button"
              variant="warning"
              size="xs"
              disabled={busy}
              onClick={() => runAction(() => api.confirmBedClear(printer.id), true)}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />{' '}
              {bi('Xác nhận đã dọn bàn', 'Confirm Bed Clear')}
            </Button>
          )}
          {userRole === 'admin' && printer && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-muted-foreground hover:bg-destructive/12 hover:text-destructive"
              disabled={busy}
              onClick={() => {
                if (
                  !window.confirm(
                    bi(`Xóa máy ${printer.name} khỏi xưởng?`, `Remove ${printer.name} from farm?`),
                  )
                )
                  return;
                void runAction(async () => {
                  await api.deletePrinter(printer.id);
                  onBack();
                }, true);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Xóa máy', 'Remove')}
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/15 px-3.5 py-2 text-xs text-destructive"
        >
          {error}
        </div>
      )}

      {/* CAD Precision 2-Plane Split: Open Main Stage (Left) + Unified Sidebar Instrument Deck (Right) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_1fr] xl:items-start">
        {/* LEFT STAGE: Large Camera + Open Print Progress + Lower Utility Tabs */}
        <div className="space-y-5">
          {/* Camera Viewport */}
          <div className="overflow-hidden rounded-lg border border-border/80 bg-card">
            <div
              ref={cameraBoxRef}
              className="relative flex aspect-video w-full items-center justify-center bg-black/90 text-xs text-muted-foreground"
            >
              <CameraPlayer
                printerId={printerId}
                printerName={printer?.name ?? 'Printer'}
                protocol={live?.camera.protocol ?? 'none'}
                available={Boolean(live?.camera.available && live?.camera.streamUrl)}
              />

              {/* Minimal top-left live badge */}
              <div className="absolute left-3 top-3 flex items-center gap-1.5">
                <Badge variant={live?.camera.available ? 'success' : 'outline'}>
                  {live?.camera.available ? 'LIVE' : 'OFFLINE'}
                </Badge>
                <Badge variant="default">{live?.camera.protocol.toUpperCase() ?? 'CAM'}</Badge>
              </div>
            </div>

            {/* Camera telemetry & controls strip */}
            <div className="flex items-center justify-between border-t border-border/75 bg-card px-3.5 py-2">
              <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground tabular">
                <span>Nozzle {live?.temperatures.nozzle.actual ?? 0}°C</span>
                <span>·</span>
                <span>Bed {live?.temperatures.bed.actual ?? 0}°C</span>
                {live?.temperatures.chamber.actual != null && (
                  <>
                    <span>·</span>
                    <span>Chamber {live.temperatures.chamber.actual}°C</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={busy}
                  onClick={() =>
                    runAction(() =>
                      api.sendCommand(printerId, {
                        action: 'light',
                        on: !(live?.lightOn ?? false),
                      }),
                    )
                  }
                >
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />{' '}
                  {live?.lightOn ? bi('Đèn Bật', 'Light On') : bi('Đèn Tắt', 'Light Off')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleFullscreen}
                  title={bi('Phóng to camera', 'Fullscreen camera')}
                  aria-label={bi('Phóng to camera', 'Fullscreen camera')}
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </div>

          {/* Bambu HMS & Firmware Health Alerts Banner */}
          <ConsoleHmsBanner live={live} />

          {/* Open Borderless Print Progress & Playback Section */}
          <section className="space-y-3.5 border-b border-border/75 pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-xs text-muted-foreground">{bi('Lệnh đang chạy', 'Active Job')}</div>
                <div className="truncate text-sm font-semibold tabular text-foreground">
                  {live?.print?.filename || bi('Rảnh — Sẵn sàng nhận lệnh in', 'Idle — Ready for next print')}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {!isPrintActive && (
                  <label
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground',
                      uploading ? 'cursor-not-allowed opacity-45' : 'cursor-pointer hover:brightness-110',
                    )}
                    title={bi('Tải lên và in file .gcode', 'Upload & start a sliced .gcode')}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploading ? bi('Đang tải…', 'Uploading…') : bi('In .GCODE', 'Print .GCODE')}
                    <input
                      type="file"
                      accept=".gcode,.gco"
                      disabled={uploading}
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadGcodeFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}

                {work === 'paused' ? (
                  <Button
                    type="button"
                    size="xs"
                    disabled={busy}
                    onClick={() => runAction(() => api.sendCommand(printerId, { action: 'resume' }))}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Tiếp tục', 'Resume')}
                  </Button>
                ) : (
                  isPrintActive && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      disabled={busy}
                      onClick={() => runAction(() => api.sendCommand(printerId, { action: 'pause' }))}
                    >
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Tạm dừng', 'Pause')}
                    </Button>
                  )
                )}

                {isStaff && isPrintActive && (
                  <Button
                    type="button"
                    variant={skipPanelOpen ? 'default' : 'outline'}
                    size="xs"
                    disabled={busy}
                    title={bi(
                      'Bỏ qua vật thể bị lỗi đang in (Skip Objects)',
                      'Skip failed objects mid-print',
                    )}
                    onClick={() => setSkipPanelOpen((v) => !v)}
                  >
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Bỏ qua mẫu lỗi', 'Skip Objects')}
                  </Button>
                )}

                {isPrintActive && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={busy}
                    onClick={() => runAction(() => api.sendCommand(printerId, { action: 'stop' }))}
                  >
                    <Square className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Dừng in', 'Stop')}
                  </Button>
                )}

                <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />

                <Button
                  type="button"
                  variant="destructive"
                  size="xs"
                  disabled={busy}
                  title={bi('Dừng khẩn cấp lập tức', 'Emergency Stop immediately')}
                  onClick={() =>
                    window.confirm(
                      bi('Kích hoạt DỪNG KHẨN CẤP ngay lập tức?', 'Trigger EMERGENCY STOP immediately?'),
                    ) && void runAction(() => api.sendCommand(printerId, { action: 'emergency_stop' }))
                  }
                >
                  <OctagonAlert className="h-3.5 w-3.5" aria-hidden="true" /> E-Stop
                </Button>
              </div>
            </div>

            {uploadMsg && (
              <div className="rounded-sm border border-success/40 bg-success/10 px-3 py-1.5 text-xs text-success">
                {uploadMsg}
              </div>
            )}

            {/* Interactive Skip Objects Panel (mid-print recovery!) */}
            {skipPanelOpen && isStaff && (
              <ConsoleSkipObjectsPanel
                printerId={printerId}
                live={live}
                specs={specs}
                parsedExcludeObjects={parsedExcludeObjects}
                selectedSkipIds={selectedSkipIds}
                manualSkipIdInput={manualSkipIdInput}
                busy={busy}
                onChangeSelectedSkipIds={setSelectedSkipIds}
                onChangeManualSkipIdInput={setManualSkipIdInput}
                onClose={() => setSkipPanelOpen(false)}
                onSkipConfirm={async (ids) => {
                  await runAction(async () => {
                    await api.sendCommand(printerId, { action: 'skip_objects', objectIds: ids });
                    setSelectedSkipIds([]);
                    setManualSkipIdInput('');
                    setSkipPanelOpen(false);
                  });
                }}
              />
            )}

            <LiveLayerPreview
              workState={work}
              filename={live?.print?.filename ?? activeGcode?.filename ?? null}
              progress={progress}
              currentLayer={live?.print?.currentLayer ?? null}
              totalLayers={live?.print?.totalLayers ?? null}
              thumbnailDataUrl={live?.print?.thumbnailDataUrl ?? null}
              has3dGcode={Boolean(activeGcode)}
              onOpen3dPlate={() => {
                setBottomTab('plate3d');
                requestAnimationFrame(() => {
                  bottomCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                });
              }}
            />

            <div className="space-y-2">
              <div className="relative h-1.5 w-full bg-border/60">
                <span
                  className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-background/70"
                  aria-hidden="true"
                />
                <span
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-background/70"
                  aria-hidden="true"
                />
                <span
                  className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-background/70"
                  aria-hidden="true"
                />
                <div
                  className="h-full bg-primary transition-[width] duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular">
                <span>
                  {bi('Tiến độ', 'Progress')}: <strong className="text-foreground">{progress}%</strong>
                </span>
                <span>
                  {bi('Lớp', 'Layer')}:{' '}
                  <strong className="text-foreground">
                    {live?.print?.currentLayer ?? '--'}/{live?.print?.totalLayers ?? '--'}
                  </strong>
                </span>
                <span>
                  {bi('Đã chạy', 'Elapsed')}:{' '}
                  <strong className="text-foreground">{formatSec(live?.print?.elapsedSec)}</strong>
                </span>
                <span>
                  {bi('Còn lại', 'Remaining')}:{' '}
                  <strong className="text-foreground">{formatSec(live?.print?.remainingSec)}</strong>
                </span>
              </div>
              {(() => {
                const refMs = live?.updatedAt ?? Date.now();
                const elapsed = live?.print?.elapsedSec ?? null;
                const remaining = live?.print?.remainingSec ?? null;
                const startedAtStr =
                  elapsed !== null && elapsed > 0 ? formatClockFromOffset(-elapsed, refMs) : null;
                const finishAtStr =
                  remaining !== null && remaining > 0 ? formatClockFromOffset(remaining, refMs) : null;
                const totalSec =
                  elapsed !== null && remaining !== null && elapsed + remaining > 0
                    ? elapsed + remaining
                    : null;
                if (!startedAtStr && !finishAtStr) return null;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs tabular text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-primary" />
                      {bi('Bắt đầu:', 'Started:')}{' '}
                      <strong className="font-medium text-foreground">{startedAtStr ?? '--'}</strong>
                    </span>
                    {totalSec !== null && (
                      <span className="text-[11px]">
                        {bi('Tổng ~', 'Total ~')}
                        {formatSec(totalSec)}
                      </span>
                    )}
                    <span>
                      {bi('Dự kiến xong:', 'Est. Finish:')}{' '}
                      <strong className="font-medium text-primary">{finishAtStr ?? '--'}</strong>
                    </span>
                  </div>
                );
              })()}
            </div>

            {isStaff && hasSpeedMode && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Gauge className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Tốc độ in', 'Print Speed')}
                </span>
                <div className="flex flex-wrap gap-1">
                  {SPEED_MODES.map((m) => (
                    <Button
                      key={m.mode}
                      type="button"
                      variant={speedMode === m.mode ? 'default' : 'ghost'}
                      size="xs"
                      disabled={busy}
                      onClick={() => {
                        setSpeedMode(m.mode);
                        void runAction(() =>
                          api.sendCommand(printerId, { action: 'speed_mode', mode: m.mode }),
                        );
                      }}
                    >
                      {m.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Lower Sub-Tabs: Clean Open Section (Zero nested card box) */}
          <div ref={bottomCardRef} className="space-y-3 pt-1">
            <SubTabBar
              ariaLabel={bi('Công cụ máy in', 'Printer console sections')}
              value={bottomTab}
              onChange={setBottomTab}
              compact
              items={[
                { id: 'events', label: bi('Sự kiện', 'Events'), icon: Activity },
                { id: 'history', label: bi('Lịch sử in', 'Print History'), icon: History },
                { id: 'plate3d', label: bi('Bàn in 3D', '3D Plate'), icon: Box },
                { id: 'thermal', label: bi('Biểu đồ nhiệt', 'Thermal Chart'), icon: Thermometer },
                ...(isStaff && (printer?.brand === 'bambu' || printer?.brand === 'flashforge')
                  ? [
                      {
                        id: 'files' as const,
                        label: bi('Thẻ SD / Bộ nhớ', 'Storage & Files'),
                        icon: FolderOpen,
                      },
                    ]
                  : []),
                ...(isStaff && printer?.brand === 'bambu'
                  ? [{ id: 'terminal' as const, label: bi('G-code', 'Terminal'), icon: Terminal }]
                  : []),
                ...(isStaff && hasCalibration
                  ? [{ id: 'maintenance' as const, label: bi('Hiệu chuẩn', 'Calibration'), icon: Wrench }]
                  : []),
              ]}
              rightSlot={
                <span className="hidden shrink-0 text-[11px] text-muted-foreground tabular sm:inline">
                  {bottomTab === 'events'
                    ? `${printer?.events?.length ?? 0} ${bi('mục', 'entries')}`
                    : bottomTab === 'history'
                      ? `${formatSec(printHistory?.totalPrintSeconds)} · ${printHistory?.totalPrintsCount ?? 0} ${bi('lượt', 'jobs')}`
                      : bottomTab === 'thermal'
                        ? `${history.length} ${bi('mẫu', 'samples')}`
                        : bi('Quy trình phần cứng', 'Hardware routines')}
                </span>
              }
            />

            <ConsoleBottomTabs
              bottomTab={bottomTab}
              printerId={printerId}
              printer={printer}
              live={live}
              specs={specs}
              isStaff={isStaff}
              isPrintActive={isPrintActive}
              controlsLocked={controlsLocked}
              busy={busy}
              activeGcode={activeGcode}
              printHistory={printHistory}
              thermalHistory={history}
              buildPolyline={buildPolyline}
              sdFiles={sdFiles}
              sdFilesLoading={sdFilesLoading}
              sdFilter={sdFilter}
              sdError={sdError}
              gcodeCmdInput={gcodeCmdInput}
              gcodeLog={gcodeLog}
              onChangeSdFilter={setSdFilter}
              onRefreshSdFiles={loadSdFiles}
              onDownloadSdFile={handleDownloadSdFile}
              onSetSdError={setSdError}
              onChangeGcodeCmdInput={setGcodeCmdInput}
              onSendRawGcode={handleSendRawGcode}
              runAction={runAction}
            />
          </div>
        </div>

        {/* RIGHT TECHNICAL INSTRUMENT DECK — unified bg-sidebar plane divided by 1px hairlines */}
        <aside className="divide-y divide-border/75 rounded-lg border border-border/80 bg-sidebar">
          <ConsoleMotionAndFansDeck
            printerId={printerId}
            live={live}
            isStaff={isStaff}
            isPrintActive={isPrintActive}
            busy={busy}
            maxNozzleTemp={maxNozzleTemp}
            maxBedTemp={maxBedTemp}
            maxChamberTemp={maxChamberTemp}
            hasChamberSensor={hasChamberSensor}
            hasFilamentLoadUnload={hasFilamentLoadUnload}
            hasHome={hasHome}
            hasAxisJog={hasAxisJog}
            nozzleInput={nozzleInput}
            bedInput={bedInput}
            chamberInput={chamberInput}
            stepMm={stepMm}
            allowedStepSizes={allowedStepSizes}
            editingSlot={editingSlot}
            slots={slots}
            visibleFans={visibleFans}
            onChangeNozzleInput={setNozzleInput}
            onChangeBedInput={setBedInput}
            onChangeChamberInput={setChamberInput}
            onChangeStepMm={setStepMm}
            runAction={runAction}
          />

          {(hasMultiMaterial || (live?.filamentSlots && live.filamentSlots.length > 0)) && (
            <ConsoleFilamentRack
              printerId={printerId}
              rackName={rackName}
              rack={rack}
              slots={slots}
              totalSlots={totalSlots}
              isPrintActive={isPrintActive}
              canEditSlots={canEditSlots}
              busy={busy}
              editingSlot={editingSlot}
              slotMaterial={slotMaterial}
              slotColor={slotColor}
              onChangeEditingSlot={setEditingSlot}
              onChangeSlotMaterial={setSlotMaterial}
              onChangeSlotColor={setSlotColor}
              runAction={runAction}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
