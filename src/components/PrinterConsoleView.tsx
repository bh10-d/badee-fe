import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Fan,
  Gauge,
  Home,
  Layers,
  Lightbulb,
  Maximize2,
  OctagonAlert,
  Pause,
  Play,
  Square,
  Thermometer,
  Trash2,
  Video,
  Wrench,
} from 'lucide-react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { PrinterRecord, UserRole } from '@/types';

interface Props {
  printerId: string;
  liveOverride: PrinterRecord['live'];
  userRole: UserRole;
  onBack: () => void;
  onChanged: () => void;
}

interface TempPoint {
  nozzle: number;
  bed: number;
}

const BuildPlate3D = lazy(() => import('@/components/BuildPlate3D'));

type BottomTab = 'events' | 'plate3d' | 'thermal' | 'maintenance';

const TEMP_PRESETS = [
  { label: 'PLA', nozzle: 210, bed: 60 },
  { label: 'PETG', nozzle: 240, bed: 80 },
  { label: 'ABS', nozzle: 250, bed: 100 },
  { label: 'TPU', nozzle: 230, bed: 70 },
  { label: 'Cool', nozzle: 0, bed: 0 },
] as const;

const STEP_SIZES = [0.1, 1, 10, 30] as const;

const SPEED_MODES = [
  { label: 'Silent', mode: 50 },
  { label: 'Balanced', mode: 100 },
  { label: 'Sport', mode: 130 },
  { label: 'Ludicrous', mode: 160 },
] as const;

const DEFAULT_SLOTS = [
  { slot: 1, material: 'Empty', colorHex: '#3f4451', status: 'empty' as const },
  { slot: 2, material: 'Empty', colorHex: '#3f4451', status: 'empty' as const },
  { slot: 3, material: 'Empty', colorHex: '#3f4451', status: 'empty' as const },
  { slot: 4, material: 'Empty', colorHex: '#3f4451', status: 'empty' as const },
];

function formatSec(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return '--';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * ElegooSlicer / Anycubic Slicer Next "Device Tab" Console rebuilt in React + shadcn/ui.
 * Left stage (~58%): Large 16:9 Live Camera + Print Progress Bar + Thermal/Maintenance/Events.
 * Right deck (~42%): Nozzle/Bed/Chamber Controls + Concentric XY/Z Motion Pad + Extruder + Fans + 4-Slot AMS/Canvas/ACE Pro Rack.
 */
export function PrinterConsoleView({
  printerId,
  liveOverride,
  userRole,
  onBack,
  onChanged,
}: Props) {
  const isStaff = userRole === 'admin' || userRole === 'operator';
  const cameraBoxRef = useRef<HTMLDivElement | null>(null);
  const [printer, setPrinter] = useState<PrinterRecord | null>(null);
  const [nozzleInput, setNozzleInput] = useState('210');
  const [bedInput, setBedInput] = useState('60');
  const [stepMm, setStepMm] = useState<number>(10);
  const [speedMode, setSpeedMode] = useState<50 | 100 | 130 | 160>(100);
  const [bottomTab, setBottomTab] = useState<BottomTab>('events');
  const [history, setHistory] = useState<TempPoint[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const data = await api.getPrinter(printerId);
      setPrinter(data);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    void load();
  }, [printerId]);

  const live = liveOverride ?? printer?.live ?? null;

  useEffect(() => {
    if (!live) return;
    setHistory((prev) =>
      [
        ...prev,
        { nozzle: live.temperatures.nozzle.actual, bed: live.temperatures.bed.actual },
      ].slice(-60),
    );
  }, [live?.updatedAt]);

  const runAction = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggleFullscreen = () => {
    const el = cameraBoxRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  const progress = Math.min(100, live?.print?.progress ?? 0);
  const work = live?.workState ?? 'offline';
  const statusVariant =
    work === 'printing'
      ? 'success'
      : work === 'error' || work === 'estop'
        ? 'destructive'
        : printer?.bedStatus !== 'clean'
          ? 'warning'
          : 'outline';

  const slots = live?.filamentSlots && live.filamentSlots.length > 0 ? live.filamentSlots : DEFAULT_SLOTS;
  const rackName = printer?.brand === 'anycubic' ? 'ACE Pro / Filament Slots' : 'Canvas / AMS Slots';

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

  return (
    <div className="space-y-4">
      {/* Device Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="h-3.5 w-3.5" /> Fleet
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight">
                {printer?.name ?? 'Loading device...'}
              </h1>
              <Badge variant={statusVariant}>{live?.statusText ?? 'Offline'}</Badge>
              {printer && (
                <Badge variant={printer.bedStatus !== 'clean' ? 'warning' : 'outline'}>
                  Bed: {printer.bedStatus}
                </Badge>
              )}
            </div>
            {printer && (
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground tabular">
                <span>
                  {printer.brand.toUpperCase()} / {printer.model}
                </span>
                <span>•</span>
                <span>{printer.ip}</span>
                {printer.serialNumber && (
                  <>
                    <span>•</span>
                    <span>SN {printer.serialNumber}</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isStaff && printer && printer.bedStatus !== 'clean' && (
            <Button
              type="button"
              variant="warning"
              size="sm"
              disabled={busy}
              onClick={() => runAction(() => api.confirmBedClear(printer.id))}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Bed Clear
            </Button>
          )}
          {userRole === 'admin' && printer && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => {
                if (!window.confirm(`Remove ${printer.name} from farm?`)) return;
                void runAction(async () => {
                  await api.deletePrinter(printer.id);
                  onBack();
                });
              }}
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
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

      {/* ElegooSlicer / Anycubic Slicer Next Device Tab Split */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.35fr_1fr]">
        {/* LEFT STAGE: Large Camera + Print Progress + Lower Utility Tabs */}
        <div className="space-y-4">
          {/* Camera Stage */}
          <Card className="overflow-hidden">
            <div
              ref={cameraBoxRef}
              className="relative flex aspect-video w-full items-center justify-center bg-black/90 text-xs text-muted-foreground"
            >
              {live?.camera.available &&
              live.camera.protocol === 'mjpeg' &&
              live.camera.streamUrl ? (
                <img
                  src={live.camera.streamUrl}
                  alt={`${printer?.name ?? 'Printer'} live camera`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                  <Video className="h-8 w-8 opacity-40" />
                  <span>
                    {live?.camera.streamUrl
                      ? `Camera ready (${live.camera.protocol.toUpperCase()} via MediaMTX)`
                      : 'No live camera signal'}
                  </span>
                </div>
              )}

              {/* Minimal top-left live badge */}
              <div className="absolute left-3 top-3 flex items-center gap-1.5">
                <Badge variant={live?.camera.available ? 'success' : 'outline'}>
                  {live?.camera.available ? 'LIVE' : 'OFFLINE'}
                </Badge>
                <Badge variant="default">{live?.camera.protocol.toUpperCase() ?? 'CAM'}</Badge>
              </div>
            </div>

            {/* Camera toolbar */}
            <div className="flex items-center justify-between border-t border-border bg-card px-3 py-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground tabular">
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
                  variant="outline"
                  size="sm"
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
                  <Lightbulb className="h-3.5 w-3.5" /> {live?.lightOn ? 'Light On' : 'Light Off'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleFullscreen}
                  title="Fullscreen camera"
                  aria-label="Fullscreen camera"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </Card>

          {/* Print Progress & Playback Bar */}
          <Card>
            <CardContent className="space-y-3 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Active Job
                  </div>
                  <div className="truncate text-sm font-semibold tabular">
                    {live?.print?.filename || 'Idle — Ready for next print'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => runAction(() => api.sendCommand(printerId, { action: 'pause' }))}
                  >
                    <Pause className="h-3.5 w-3.5" /> Pause
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => runAction(() => api.sendCommand(printerId, { action: 'resume' }))}
                  >
                    <Play className="h-3.5 w-3.5" /> Resume
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={busy}
                    onClick={() => runAction(() => api.sendCommand(printerId, { action: 'stop' }))}
                  >
                    <Square className="h-3.5 w-3.5" /> Stop
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={busy}
                    title="Emergency Stop"
                    onClick={() =>
                      window.confirm('Trigger EMERGENCY STOP immediately?') &&
                      void runAction(() =>
                        api.sendCommand(printerId, { action: 'emergency_stop' }),
                      )
                    }
                  >
                    <OctagonAlert className="h-3.5 w-3.5" /> E-Stop
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary transition-[width] duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular">
                  <span>
                    Progress: <strong className="text-foreground">{progress}%</strong>
                  </span>
                  <span>
                    Layer:{' '}
                    <strong className="text-foreground">
                      {live?.print?.currentLayer ?? '--'}/{live?.print?.totalLayers ?? '--'}
                    </strong>
                  </span>
                  <span>
                    Elapsed:{' '}
                    <strong className="text-foreground">{formatSec(live?.print?.elapsedSec)}</strong>
                  </span>
                  <span>
                    Remaining:{' '}
                    <strong className="text-foreground">
                      {formatSec(live?.print?.remainingSec)}
                    </strong>
                  </span>
                </div>
              </div>

              {isStaff && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Gauge className="h-3.5 w-3.5" /> Print Speed
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {SPEED_MODES.map((m) => (
                      <Button
                        key={m.mode}
                        type="button"
                        variant={speedMode === m.mode ? 'default' : 'outline'}
                        size="sm"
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
            </CardContent>
          </Card>

          {/* Lower Sub-Tabs: Events | Thermal Chart | Maintenance */}
          <Card>
            <CardHeader className="items-center border-b border-border py-2.5">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'events', label: 'Events', icon: Activity },
                    { id: 'plate3d', label: '3D Plate', icon: Box },
                    { id: 'thermal', label: 'Thermal Chart', icon: Thermometer },
                    ...(isStaff ? [{ id: 'maintenance', label: 'Calibration', icon: Wrench }] : []),
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setBottomTab(t.id as BottomTab)}
                      className={cn(
                        'inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        bottomTab === t.id
                          ? 'bg-secondary text-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" /> {t.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-muted-foreground tabular">
                {bottomTab === 'events'
                  ? `${printer?.events?.length ?? 0} entries`
                  : bottomTab === 'thermal'
                    ? `${history.length} samples`
                    : 'Hardware routines'}
              </span>
            </CardHeader>

            <CardContent className="pt-3">
              {bottomTab === 'events' &&
                (printer?.events && printer.events.length > 0 ? (
                  <div className="max-h-52 divide-y divide-border overflow-y-auto rounded-sm border border-border bg-muted">
                    {printer.events.map((ev) => (
                      <div key={ev.id} className="flex items-center gap-2.5 px-3 py-2 text-xs">
                        <span className="shrink-0 text-muted-foreground tabular">
                          {new Date(ev.createdAt).toLocaleTimeString()}
                        </span>
                        <Badge
                          variant={
                            ev.level === 'error'
                              ? 'destructive'
                              : ev.level === 'warn'
                                ? 'warning'
                                : 'outline'
                          }
                        >
                          {ev.level}
                        </Badge>
                        <span className="text-foreground">{ev.message}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No events recorded yet.</p>
                ))}

              {bottomTab === 'plate3d' && (
                <Suspense
                  fallback={
                    <div className="flex h-64 items-center justify-center text-xs text-muted-foreground">
                      Loading 3D Build Plate engine...
                    </div>
                  }
                >
                  <BuildPlate3D
                    printerId={printerId}
                    brand={printer?.brand ?? 'elegoo'}
                    model={printer?.model ?? 'cc2'}
                    liveLayer={live?.print?.currentLayer ?? null}
                  />
                </Suspense>
              )}

              {bottomTab === 'thermal' && (
                <div className="rounded-sm border border-border bg-muted p-3">
                  <svg viewBox="0 0 400 90" className="h-24 w-full" aria-label="Thermal chart">
                    <line x1="0" y1="30" x2="400" y2="30" stroke="var(--border)" strokeDasharray="3" />
                    <line x1="0" y1="60" x2="400" y2="60" stroke="var(--border)" strokeDasharray="3" />
                    {history.length >= 2 && (
                      <>
                        <polyline
                          fill="none"
                          stroke="var(--destructive)"
                          strokeWidth="2"
                          points={buildPolyline('nozzle')}
                        />
                        <polyline
                          fill="none"
                          stroke="var(--warning)"
                          strokeWidth="2"
                          points={buildPolyline('bed')}
                        />
                      </>
                    )}
                  </svg>
                  <div className="mt-1 flex justify-between text-[11px] text-muted-foreground tabular">
                    <span>Red: Nozzle (°C) · Amber: Bed (°C)</span>
                    <span>Scale 0–300°C</span>
                  </div>
                </div>
              )}

              {bottomTab === 'maintenance' && isStaff && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: 'self_check', label: 'Self-Check' },
                      { id: 'auto_level', label: 'Auto Level' },
                      { id: 'vibration', label: 'Vibration' },
                      { id: 'pid', label: 'PID Tune' },
                    ] as const
                  ).map((m) => (
                    <Button
                      key={m.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        window.confirm(`Run ${m.label} on ${printer?.name}?`) &&
                        void runAction(() =>
                          api.sendCommand(printerId, { action: 'maintenance', task: m.id }),
                        )
                      }
                    >
                      {m.label}
                    </Button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT CONTROL DECK: Temps + Concentric XY/Z Jog + Extruder + Fans + 4-Slot AMS/Canvas/ACE Pro */}
        <div className="space-y-4">
          {/* Temperature Control Panel */}
          <Card>
            <CardHeader className="border-b border-border py-2.5">
              <CardTitle className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                <Thermometer className="h-3.5 w-3.5" /> Thermal Control
              </CardTitle>
              <div className="flex flex-wrap gap-1">
                {TEMP_PRESETS.map((preset) => (
                  <Button
                    key={preset.label}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      runAction(() =>
                        api.sendCommand(printerId, {
                          action: 'temperature',
                          nozzle: preset.nozzle,
                          bed: preset.bed,
                        }),
                      )
                    }
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-3">
              <div className="grid grid-cols-3 divide-x divide-border rounded-sm border border-border bg-muted text-center">
                <div className="p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Nozzle
                  </div>
                  <div className="mt-0.5 text-sm font-semibold tabular">
                    {live?.temperatures.nozzle.actual ?? 0}°
                    <span className="text-xs font-normal text-muted-foreground">
                      /{live?.temperatures.nozzle.target ?? 0}°
                    </span>
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Hotbed
                  </div>
                  <div className="mt-0.5 text-sm font-semibold tabular">
                    {live?.temperatures.bed.actual ?? 0}°
                    <span className="text-xs font-normal text-muted-foreground">
                      /{live?.temperatures.bed.target ?? 0}°
                    </span>
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Chamber
                  </div>
                  <div className="mt-0.5 text-sm font-semibold tabular">
                    {live?.temperatures.chamber.actual ?? '--'}°C
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    min={0}
                    max={300}
                    className="h-8 text-xs tabular"
                    value={nozzleInput}
                    onChange={(e) => setNozzleInput(e.target.value)}
                    aria-label="Nozzle temperature target"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      runAction(() =>
                        api.sendCommand(printerId, {
                          action: 'temperature',
                          nozzle: Number(nozzleInput),
                        }),
                      )
                    }
                  >
                    Nozzle
                  </Button>
                </div>
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    min={0}
                    max={110}
                    className="h-8 text-xs tabular"
                    value={bedInput}
                    onChange={(e) => setBedInput(e.target.value)}
                    aria-label="Bed temperature target"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      runAction(() =>
                        api.sendCommand(printerId, {
                          action: 'temperature',
                          bed: Number(bedInput),
                        }),
                      )
                    }
                  >
                    Bed
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ElegooSlicer-style Concentric XY/Z Motion & Extruder Deck */}
          <Card>
            <CardHeader className="border-b border-border py-2.5">
              <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
                Control — Axis &amp; Extruder
              </CardTitle>
              {isStaff && (
                <div className="flex gap-1">
                  {STEP_SIZES.map((s) => (
                    <Button
                      key={s}
                      type="button"
                      variant={stepMm === s ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setStepMm(s)}
                    >
                      {s}
                    </Button>
                  ))}
                </div>
              )}
            </CardHeader>
            <CardContent className="pt-4">
              {isStaff ? (
                <div className="flex flex-wrap items-center justify-around gap-4">
                  {/* Concentric Circular XY Ring */}
                  <div
                    className="relative flex h-40 w-40 items-center justify-center rounded-full border border-border bg-muted"
                    aria-label="XY axis jog ring"
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      title={`Y +${stepMm}mm`}
                      className="absolute top-1.5"
                      onClick={() =>
                        runAction(() =>
                          api.sendCommand(printerId, { action: 'move', axis: 'y', deltaMm: stepMm }),
                        )
                      }
                    >
                      <ChevronUp className="h-5 w-5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      title={`Y -${stepMm}mm`}
                      className="absolute bottom-1.5"
                      onClick={() =>
                        runAction(() =>
                          api.sendCommand(printerId, {
                            action: 'move',
                            axis: 'y',
                            deltaMm: -stepMm,
                          }),
                        )
                      }
                    >
                      <ChevronDown className="h-5 w-5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      title={`X -${stepMm}mm`}
                      className="absolute left-1.5"
                      onClick={() =>
                        runAction(() =>
                          api.sendCommand(printerId, {
                            action: 'move',
                            axis: 'x',
                            deltaMm: -stepMm,
                          }),
                        )
                      }
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      title={`X +${stepMm}mm`}
                      className="absolute right-1.5"
                      onClick={() =>
                        runAction(() =>
                          api.sendCommand(printerId, { action: 'move', axis: 'x', deltaMm: stepMm }),
                        )
                      }
                    >
                      <ChevronRight className="h-5 w-5" />
                    </Button>

                    {/* Center Home Button */}
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      disabled={busy}
                      title="Home All Axes"
                      className="h-12 w-12 rounded-full border-border"
                      onClick={() => runAction(() => api.sendCommand(printerId, { action: 'home' }))}
                    >
                      <Home className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Z-Axis Column */}
                  <div className="flex flex-col items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Z Axis
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-16"
                      disabled={busy}
                      onClick={() =>
                        runAction(() =>
                          api.sendCommand(printerId, { action: 'move', axis: 'z', deltaMm: stepMm }),
                        )
                      }
                    >
                      <ChevronUp className="h-3.5 w-3.5" /> Z+
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-16"
                      disabled={busy}
                      onClick={() =>
                        runAction(() => api.sendCommand(printerId, { action: 'home', axes: 'Z' }))
                      }
                    >
                      Home
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-16"
                      disabled={busy}
                      onClick={() =>
                        runAction(() =>
                          api.sendCommand(printerId, {
                            action: 'move',
                            axis: 'z',
                            deltaMm: -stepMm,
                          }),
                        )
                      }
                    >
                      <ChevronDown className="h-3.5 w-3.5" /> Z-
                    </Button>
                  </div>

                  {/* Extruder Load / Unload */}
                  <div className="flex flex-col items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Extruder
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-24"
                      disabled={busy}
                      onClick={() =>
                        runAction(() =>
                          api.sendCommand(printerId, { action: 'filament', op: 'load' }),
                        )
                      }
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" /> Load
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-24"
                      disabled={busy}
                      onClick={() =>
                        runAction(() =>
                          api.sendCommand(printerId, { action: 'filament', op: 'unload' }),
                        )
                      }
                    >
                      <ArrowUpFromLine className="h-3.5 w-3.5" /> Unload
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Axis jog, extruder load/unload, and hardware calibration are locked to workshop
                  operators during remote rental sessions.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Fans Strip */}
          {isStaff && (
            <Card>
              <CardHeader className="border-b border-border py-2.5">
                <CardTitle className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                  <Fan className="h-3.5 w-3.5" /> Cooling Fans
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-2 pt-3">
                {(
                  [
                    { key: 'model', label: 'Part', val: live?.fans.model },
                    { key: 'aux', label: 'Aux', val: live?.fans.aux },
                    { key: 'case', label: 'Chamber', val: live?.fans.case },
                  ] as const
                ).map((f) => (
                  <div
                    key={f.key}
                    className="flex flex-col gap-1.5 rounded-sm border border-border bg-muted p-2 text-center"
                  >
                    <div className="text-[11px] text-muted-foreground">
                      {f.label}{' '}
                      <strong className="tabular text-foreground">{f.val ?? '--'}%</strong>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {[0, 50, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(() =>
                              api.sendCommand(printerId, {
                                action: 'fan',
                                fan: f.key,
                                speedPercent: pct,
                              }),
                            )
                          }
                          className="rounded-sm border border-border bg-card py-1 text-[10px] font-medium tabular hover:bg-accent cursor-pointer disabled:opacity-45"
                        >
                          {pct}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* 4-Slot Multi-Filament Rack (Canvas / ACE Pro) */}
          <Card>
            <CardHeader className="border-b border-border py-2.5">
              <CardTitle className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                <Layers className="h-3.5 w-3.5" /> {rackName}
              </CardTitle>
              <Badge variant="outline">4 Bays</Badge>
            </CardHeader>
            <CardContent className="grid grid-cols-4 gap-2 pt-3">
              {slots.map((s) => (
                <div
                  key={s.slot}
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-sm border p-2.5 text-center',
                    s.status === 'active'
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-muted',
                  )}
                >
                  <span className="text-[10px] font-semibold text-muted-foreground tabular">
                    A{s.slot}
                  </span>
                  <span
                    className="h-7 w-7 rounded-full border border-border"
                    style={{ backgroundColor: s.colorHex }}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[11px] font-medium">{s.material}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
