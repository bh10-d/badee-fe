import {
  Box,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
  FarmLoopModelGeometry,
  FarmLoopSettings,
  PrinterEjectionKinematics,
  SimulatedSweepSegment,
} from '@/types';
import { EjectionViewport3D } from './EjectionViewport3D';
import {
  buildEjectionTimeline,
  type EjectionTimeline,
  type SimFrameState,
  sampleSimulationFrame,
} from './ejection-timeline';

interface Props {
  kinematics: PrinterEjectionKinematics;
  geometry: FarmLoopModelGeometry | null;
  settings: FarmLoopSettings;
  simulatedPaths: SimulatedSweepSegment[];
}

type ViewMode = '3d' | '2d' | 'split';

function buildSideSteppedPolygonPoints(
  geometry: FarmLoopModelGeometry | null,
  by: number,
  sideViewMaxZ: number,
  offsetY: number,
  dropZ: number,
): string {
  const slices =
    geometry?.zProfileSlices && geometry.zProfileSlices.length > 0
      ? geometry.zProfileSlices
      : [
          {
            zMin: 0,
            zMax: geometry?.maxZ ?? 24,
            minX: geometry?.minX ?? 90,
            maxX: geometry?.maxX ?? 140,
            minY: geometry?.minY ?? by * 0.35,
            maxY: geometry?.maxY ?? by * 0.65,
          },
        ];

  const leftPts: string[] = [];
  const rightPts: string[] = [];
  const floorZ = sideViewMaxZ;

  for (const sl of slices) {
    const yBack = by - (sl.maxY + offsetY);
    const yFront = by - (sl.minY + offsetY);
    const zBot = Math.max(0, floorZ - (sl.zMin + dropZ));
    const zTop = Math.max(0, floorZ - (sl.zMax + dropZ));
    leftPts.push(`${yBack.toFixed(1)},${zBot.toFixed(1)}`, `${yBack.toFixed(1)},${zTop.toFixed(1)}`);
    rightPts.unshift(`${yFront.toFixed(1)},${zBot.toFixed(1)}`, `${yFront.toFixed(1)},${zTop.toFixed(1)}`);
  }

  return [...leftPts, ...rightPts].join(' ');
}

function TechnicalSideElevation2D({
  kinematics,
  geometry,
  settings,
  timeline,
  frame,
  compact = false,
}: {
  kinematics: PrinterEjectionKinematics;
  geometry: FarmLoopModelGeometry | null;
  settings: FarmLoopSettings;
  timeline: EjectionTimeline;
  frame: SimFrameState;
  compact?: boolean;
}) {
  const { bi } = useI18n();
  const by = kinematics.buildVolumeMm.y;
  const pushZ = settings.pushHeightMm;
  const safeClearZ = timeline.safeClearZ;
  const sideViewMaxZ = Math.max(
    45,
    Math.min(kinematics.buildVolumeMm.z, Math.ceil((safeClearZ + 18) / 10) * 10),
  );

  // Add extra chute width (+45mm) on the right side (Y < 0 -> svgX > by) so chute & falling part are visible!
  const chuteMargin = 48;
  const floorDepth = 46;
  const totalSvgW = by + chuteMargin;
  const totalSvgH = sideViewMaxZ + floorDepth;

  const modelMaxY = geometry?.maxY ?? by * 0.65;
  const stagingY = Math.min(kinematics.safeSweepBoxMm.maxY, modelMaxY + kinematics.toolheadBackClearanceMm);
  const rearGapMm = Math.max(0, Math.round((stagingY - modelMaxY) * 10) / 10);

  const thSvgX = by - frame.toolhead.y;
  const thSvgZ = sideViewMaxZ - frame.toolhead.z;
  const partPoly = buildSideSteppedPolygonPoints(
    geometry,
    by,
    sideViewMaxZ,
    frame.part.offsetY,
    frame.part.dropZ,
  );
  const partPivotX = by - ((timeline.modelMinY + timeline.modelMaxY) * 0.5 + frame.part.offsetY);
  const partPivotY = sideViewMaxZ - frame.part.dropZ;
  const tiltDeg = (frame.part.tiltRad * 180) / Math.PI;

  const pushColor = pushZ < 2.0 ? '#ef4444' : geometry && pushZ >= geometry.maxZ ? '#f59e0b' : '#10b981';

  return (
    <div className="flex flex-col rounded-md border border-border bg-[#0d111a] p-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-300 tabular">
        <span className="font-medium">
          {bi(
            'Mặt cắt ngang Y → Z (Sau máy bên trái · Cửa trước bên phải)',
            'Side Elevation Y → Z (Rear Left · Front Chute Right)',
          )}
        </span>
        <span className="text-slate-400">
          Rear gap: <strong className="text-cyan-300">{rearGapMm}mm</strong>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${totalSvgW} ${totalSvgH}`}
        className={cn('w-full rounded bg-[#0a0e16]', compact ? 'h-56' : 'h-[310px]')}
        role="img"
        aria-label={bi('Mặt cắt kỹ thuật chiều đẩy Y-Z', 'Technical side elevation Y-Z')}
      >
        {/* Background height grid lines */}
        {[20, 40, 60, 80, 100, 120, 140, 160].map((hz) => {
          if (hz >= sideViewMaxZ) return null;
          const gy = sideViewMaxZ - hz;
          return (
            <g key={hz}>
              <line x1={0} y1={gy} x2={by} y2={gy} stroke="#1e293b" strokeWidth={0.6} />
              <text x={3} y={gy - 1.5} fill="#475569" fontSize={6.5}>
                {hz}
              </text>
            </g>
          );
        })}

        {/* PEI Bed Surface (0 .. by) */}
        <rect x={0} y={sideViewMaxZ} width={by} height={4} fill="#334155" />
        <line x1={0} y1={sideViewMaxZ} x2={by} y2={sideViewMaxZ} stroke="#94a3b8" strokeWidth={1.6} />

        {/* Front Ejection Chute Ramp & Collection Bin at x > by */}
        <polygon
          points={`${by},${sideViewMaxZ} ${by + 36},${sideViewMaxZ + 28} ${by + 36},${sideViewMaxZ + 32} ${by},${sideViewMaxZ + 4}`}
          fill="#1e293b"
          stroke="#475569"
          strokeWidth={1}
        />
        <rect
          x={by + 20}
          y={sideViewMaxZ + 32}
          width={26}
          height={10}
          fill="#0f172a"
          stroke="#334155"
          strokeWidth={1}
        />
        <text x={by + 24} y={sideViewMaxZ - 5} fill="#10b981" fontSize={7} fontWeight="600">
          CHUTE
        </text>

        {/* Minimum 2.0mm PEI Danger Floor Line */}
        <line
          x1={0}
          y1={sideViewMaxZ - 2}
          x2={by}
          y2={sideViewMaxZ - 2}
          stroke="#ef4444"
          strokeWidth={0.9}
          strokeDasharray="2 2"
        />

        {/* Safe Clear Z Ceiling Line */}
        <line
          x1={0}
          y1={sideViewMaxZ - safeClearZ}
          x2={by}
          y2={sideViewMaxZ - safeClearZ}
          stroke="#94a3b8"
          strokeWidth={1}
          strokeDasharray="4 3"
        />
        <text x={by - 4} y={sideViewMaxZ - safeClearZ - 2.5} textAnchor="end" fill="#cbd5e1" fontSize={7}>
          Safe Clear Z = {safeClearZ.toFixed(1)}mm
        </text>

        {/* Push Z Height Line */}
        <line
          x1={0}
          y1={sideViewMaxZ - pushZ}
          x2={by}
          y2={sideViewMaxZ - pushZ}
          stroke={pushColor}
          strokeWidth={1.3}
          strokeDasharray="6 3"
        />
        <text
          x={by - 4}
          y={sideViewMaxZ - pushZ - 2.5}
          textAnchor="end"
          fill={pushColor}
          fontSize={7}
          fontWeight="600"
        >
          Push Z = {pushZ.toFixed(1)}mm
        </text>

        {/* Rear Clearance Bracket between stagingY and modelMaxY */}
        {rearGapMm > 0 && (
          <g>
            <line
              x1={by - stagingY}
              y1={sideViewMaxZ - pushZ + 6}
              x2={by - modelMaxY}
              y2={sideViewMaxZ - pushZ + 6}
              stroke="#22d3ee"
              strokeWidth={1}
            />
            <line
              x1={by - stagingY}
              y1={sideViewMaxZ - pushZ + 2}
              x2={by - stagingY}
              y2={sideViewMaxZ - pushZ + 10}
              stroke="#22d3ee"
              strokeWidth={1}
            />
            <line
              x1={by - modelMaxY}
              y1={sideViewMaxZ - pushZ + 2}
              x2={by - modelMaxY}
              y2={sideViewMaxZ - pushZ + 10}
              stroke="#22d3ee"
              strokeWidth={1}
            />
          </g>
        )}

        {/* Stepped Multi-Layer Part Silhouette (coupled slide + pitch into chute) */}
        <g transform={`rotate(${tiltDeg.toFixed(2)} ${partPivotX.toFixed(1)} ${partPivotY.toFixed(1)})`}>
          <polygon points={partPoly} fill="#38bdf8" fillOpacity={0.32} stroke="#7dd3fc" strokeWidth={1.3} />
        </g>

        {/* Animated Toolhead + Nozzle + Emerald TPU Pusher Icon */}
        <g transform={`translate(${thSvgX.toFixed(1)}, ${thSvgZ.toFixed(1)})`}>
          {/* Vertical PEI clearance laser */}
          <line
            x1={0}
            y1={0}
            x2={0}
            y2={Math.max(0, frame.toolhead.z)}
            stroke="#34d399"
            strokeOpacity={0.5}
            strokeWidth={0.9}
            strokeDasharray="2 2"
          />
          {/* Shroud */}
          <rect
            x={-14}
            y={-38}
            width={28}
            height={28}
            rx={2}
            fill="#1e293b"
            stroke="#64748b"
            strokeWidth={1.1}
          />
          {/* Heatblock + Nozzle tip at (0, 0) */}
          <rect x={-6} y={-10} width={12} height={5} fill="#94a3b8" />
          <polygon points="-3,-5 3,-5 0,0" fill={frame.nozzleTempC > 65 ? '#f97316' : '#d97706'} />
          {/* Emerald TPU Pusher Bumper Pad on front (+X in side view toward chute) */}
          <rect
            x={5}
            y={-15}
            width={6}
            height={13}
            rx={1}
            fill="#10b981"
            stroke="#a7f3d0"
            strokeWidth={0.9}
          />
        </g>

        {/* Bottom Axis Labels */}
        <text x={4} y={totalSvgH - 5} fill="#94a3b8" fontSize={7}>
          ◀ REAR (Y={by})
        </text>
        <text x={by - 4} y={totalSvgH - 5} textAnchor="end" fill="#10b981" fontSize={7} fontWeight="600">
          FRONT DOOR (Y=0) ▶
        </text>
      </svg>
    </div>
  );
}

function TechnicalTopPlate2D({
  kinematics,
  geometry,
  simulatedPaths,
  frame,
  showClearings,
  compact = false,
}: {
  kinematics: PrinterEjectionKinematics;
  geometry: FarmLoopModelGeometry | null;
  simulatedPaths: SimulatedSweepSegment[];
  frame: SimFrameState;
  showClearings: boolean;
  compact?: boolean;
}) {
  const { bi } = useI18n();
  const bx = kinematics.buildVolumeMm.x;
  const by = kinematics.buildVolumeMm.y;

  const pushPaths = useMemo(
    () => simulatedPaths.filter((s) => s.passType === 'push' || (showClearings && s.passType === 'clearing')),
    [simulatedPaths, showClearings],
  );

  return (
    <div className="flex flex-col rounded-md border border-border bg-[#0d111a] p-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-300 tabular">
        <span className="font-medium">
          {bi('Nhìn từ trên xuống X-Y (Tấm PEI)', 'Top-Down X-Y PEI Plate')}
        </span>
        <span className="text-slate-400">
          {bx}×{by}mm
        </span>
      </div>

      <svg
        viewBox={`0 0 ${bx} ${by + 22}`}
        className={cn('mx-auto w-full max-w-[330px] rounded bg-[#0a0e16]', compact ? 'h-56' : 'h-[310px]')}
        role="img"
        aria-label={bi('Bản đồ đẩy mẫu X-Y', 'Top-down X-Y ejection plate')}
      >
        <defs>
          <pattern id="fl2-grid-20" width={20} height={20} patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1e293b" strokeWidth={0.8} />
          </pattern>
          <pattern
            id="fl2-keepout"
            width={8}
            height={8}
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="8" stroke="#ef4444" strokeWidth="1.5" strokeOpacity="0.45" />
          </pattern>
          <marker id="fl2-arrow-green" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="#10b981" />
          </marker>
        </defs>

        <rect x={0} y={0} width={bx} height={by} fill="#121722" />
        <rect x={0} y={0} width={bx} height={by} fill="url(#fl2-grid-20)" stroke="#334155" strokeWidth={2} />

        {/* Keep-Out Zones */}
        {kinematics.keepOutZonesMm.map((kz) => {
          const x1 = Math.max(0, kz.minX);
          const x2 = Math.min(bx, kz.maxX);
          const y1 = Math.max(0, kz.minY);
          const y2 = Math.min(by, kz.maxY);
          if (x2 <= x1 || y2 <= y1) return null;
          return (
            <rect
              key={kz.id}
              x={x1}
              y={by - y2}
              width={x2 - x1}
              height={y2 - y1}
              fill="url(#fl2-keepout)"
              stroke="#ef4444"
              strokeOpacity={0.75}
              strokeWidth={1}
            />
          );
        })}

        {/* Model footprint + 2D toolpath silhouette (slides toward Y=0 during push!) */}
        {geometry && (
          <g
            transform={`translate(0, ${(-frame.part.offsetY).toFixed(1)})`}
            opacity={frame.part.ejected ? 0.3 : 1}
          >
            <rect
              x={geometry.minX}
              y={by - geometry.maxY}
              width={geometry.widthMm}
              height={geometry.depthMm}
              rx={2}
              fill="#38bdf8"
              fillOpacity={0.2}
              stroke="#60a5fa"
              strokeWidth={1.3}
            />
            {geometry.previewSegments.length > 0 && (
              <path
                d={geometry.previewSegments
                  .map(
                    ([x1, y1, x2, y2]) =>
                      `M${x1.toFixed(1)} ${(by - y1).toFixed(1)}L${x2.toFixed(1)} ${(by - y2).toFixed(1)}`,
                  )
                  .join('')}
                stroke="#93c5fd"
                strokeWidth={0.9}
                strokeOpacity={0.9}
                fill="none"
              />
            )}
          </g>
        )}

        {/* Sweep Lanes + Pusher Swath */}
        {pushPaths.map((seg) => {
          const svgY1 = by - seg.y1;
          const svgY2 = by - seg.y2;
          const isClearing = seg.passType === 'clearing';
          return (
            <g key={`${seg.laneIndex}-${seg.passType}-${seg.x1}-${seg.y1}`}>
              <rect
                x={seg.x1 - kinematics.toolheadPusherWidthMm / 2}
                y={Math.min(svgY1, svgY2)}
                width={kinematics.toolheadPusherWidthMm}
                height={Math.abs(svgY2 - svgY1)}
                fill={isClearing ? '#f59e0b' : '#10b981'}
                fillOpacity={isClearing ? 0.06 : 0.12}
              />
              <line
                x1={seg.x1}
                y1={svgY1}
                x2={seg.x2}
                y2={svgY2}
                stroke={isClearing ? '#f59e0b' : '#10b981'}
                strokeWidth={isClearing ? 1.4 : 2.1}
                strokeDasharray={isClearing ? '4 3' : undefined}
                markerEnd="url(#fl2-arrow-green)"
              />
              <circle cx={seg.x1} cy={svgY1} r={3} fill="#10b981" />
            </g>
          );
        })}

        {/* Live Toolhead + Emerald TPU Pusher Bar */}
        <g transform={`translate(${frame.toolhead.x.toFixed(1)}, ${(by - frame.toolhead.y).toFixed(1)})`}>
          <rect
            x={-kinematics.toolheadPusherWidthMm / 2}
            y={5}
            width={kinematics.toolheadPusherWidthMm}
            height={7}
            rx={1.5}
            fill="#10b981"
            stroke="#ffffff"
            strokeWidth={1}
          />
          <circle cx={0} cy={0} r={4.5} fill="#fbbf24" stroke="#ffffff" strokeWidth={1.1} />
        </g>

        {/* Clean label band OUTSIDE the PEI build plate (zero overlap with arrows!) */}
        <rect x={0} y={by} width={bx} height={22} fill="#0f172a" />
        <text x={bx / 2} y={by + 14} textAnchor="middle" fill="#10b981" fontSize={9.5} fontWeight="600">
          ▼ CỬA TRƯỚC / FRONT CHUTE (Y=0) ▼
        </text>
      </svg>
    </div>
  );
}

export function EjectionPathVisualizer({ kinematics, geometry, settings, simulatedPaths }: Props) {
  const { bi } = useI18n();
  const [viewMode, setViewMode] = useState<ViewMode>('3d');
  const [showClearings, setShowClearings] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [speedMult, setSpeedMult] = useState<number>(1);
  const [progress, setProgress] = useState<number>(0);

  const timeline = useMemo(
    () => buildEjectionTimeline(kinematics, geometry, settings, simulatedPaths, showClearings),
    [kinematics, geometry, settings, simulatedPaths, showClearings],
  );

  const frame = useMemo(() => sampleSimulationFrame(timeline, progress), [timeline, progress]);

  // Smooth 60fps requestAnimationFrame playback loop
  const lastTsRef = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) {
      lastTsRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      if (lastTsRef.current !== null) {
        const dtSec = Math.min(0.1, (now - lastTsRef.current) / 1000);
        setProgress((prev) => {
          const next = prev + (dtSec * speedMult) / timeline.totalDuration;
          if (next >= 1) {
            setPlaying(false);
            return 1;
          }
          return next;
        });
      }
      lastTsRef.current = now;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speedMult, timeline.totalDuration]);

  // Safety & clearance metrics for the 4-card readout strip
  const pushZ = settings.pushHeightMm;
  const modelMaxZ = geometry?.maxZ ?? 24;
  const modelMaxY = geometry?.maxY ?? kinematics.buildVolumeMm.y * 0.65;
  const stagingY = Math.min(kinematics.safeSweepBoxMm.maxY, modelMaxY + kinematics.toolheadBackClearanceMm);
  const rearGapMm = Math.round((stagingY - modelMaxY) * 10) / 10;
  const topClearGapMm = Math.round((timeline.safeClearZ - modelMaxZ) * 10) / 10;
  const pushContactPct = modelMaxZ > 0 ? Math.min(100, Math.round((pushZ / modelMaxZ) * 100)) : 0;

  const pushState =
    pushZ < 2.0 || (geometry && geometry.heightMm < 3.0)
      ? 'blocked'
      : geometry && pushZ >= geometry.maxZ
        ? 'warn'
        : 'safe';

  const handleJumpStep = (delta: -1 | 1) => {
    setPlaying(false);
    const nextIdx = Math.max(0, Math.min(timeline.steps.length - 1, frame.stepIndex + delta));
    const targetStep = timeline.steps[nextIdx];
    setProgress(Math.min(1, (targetStep.startTime + targetStep.duration * 0.5) / timeline.totalDuration));
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
      {/* Top Toolbar: Title, View Mode Switcher & Clearing Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-foreground">
            {bi('Buồng Mô Phỏng Đẩy Mẫu Động Học', 'Kinematic Ejection Simulator')}
          </span>
          <Badge
            variant={pushState === 'safe' ? 'success' : pushState === 'warn' ? 'warning' : 'destructive'}
          >
            Push Z = {pushZ.toFixed(1)}mm
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="fl-show-clearings"
            className="flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground select-none"
          >
            <Checkbox
              id="fl-show-clearings"
              checked={showClearings}
              onCheckedChange={(checked) => setShowClearings(Boolean(checked))}
            />
            {bi('Hiện lượt dọn', 'Show Clearings')}
          </label>

          <div className="inline-flex rounded-md border border-border bg-muted/60 p-0.5">
            {(
              [
                { id: '3d', label: '3D', icon: Box },
                { id: '2d', label: '2D', icon: Layers },
                { id: 'split', label: bi('Chia đôi', 'Split'), icon: Columns2 },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const active = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Clickable 6-Phase Stepper Bar */}
      <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
        {timeline.milestones.map((m) => {
          const isCurrent = frame.phase === m.phase;
          const isPassed = frame.progress > m.endProgress;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setPlaying(false);
                setProgress(Math.min(0.999, m.startProgress + (m.endProgress - m.startProgress) * 0.45));
              }}
              className={cn(
                'flex items-center gap-1.5 rounded border px-2 py-1.5 text-left text-[11px] transition-colors cursor-pointer',
                isCurrent
                  ? 'border-primary bg-primary/12 font-semibold text-foreground'
                  : isPassed
                    ? 'border-emerald-500/35 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300'
                    : 'border-border/75 bg-muted/35 text-muted-foreground hover:bg-muted/70',
              )}
            >
              <span
                className={cn(
                  'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold',
                  isCurrent
                    ? 'bg-primary text-primary-foreground'
                    : isPassed
                      ? 'bg-emerald-500 text-white'
                      : 'bg-muted-foreground/25 text-foreground',
                )}
              >
                {m.stepNumber}
              </span>
              <span className="truncate">{bi(m.labelVi, m.labelEn)}</span>
            </button>
          );
        })}
      </div>

      {/* Main Viewport Area (3D / 2D / Split) */}
      {viewMode === '3d' && (
        <EjectionViewport3D
          kinematics={kinematics}
          geometry={geometry}
          simulatedPaths={simulatedPaths}
          frame={frame}
          showClearings={showClearings}
        />
      )}

      {viewMode === '2d' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <TechnicalTopPlate2D
            kinematics={kinematics}
            geometry={geometry}
            simulatedPaths={simulatedPaths}
            frame={frame}
            showClearings={showClearings}
          />
          <TechnicalSideElevation2D
            kinematics={kinematics}
            geometry={geometry}
            settings={settings}
            timeline={timeline}
            frame={frame}
          />
        </div>
      )}

      {viewMode === 'split' && (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <EjectionViewport3D
              kinematics={kinematics}
              geometry={geometry}
              simulatedPaths={simulatedPaths}
              frame={frame}
              showClearings={showClearings}
            />
          </div>
          <div className="xl:col-span-5">
            <TechnicalSideElevation2D
              kinematics={kinematics}
              geometry={geometry}
              settings={settings}
              timeline={timeline}
              frame={frame}
            />
          </div>
        </div>
      )}

      {/* Playback Controls & Timeline Scrubber */}
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="xs"
            variant={playing ? 'destructive' : 'default'}
            onClick={() => {
              if (!playing && progress >= 0.995) setProgress(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? bi('Tạm dừng', 'Pause') : bi('Chạy mô phỏng', 'Play')}
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            title={bi('Về đầu', 'Restart')}
            onClick={() => {
              setPlaying(false);
              setProgress(0);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            title={bi('Bước trước', 'Previous step')}
            onClick={() => handleJumpStep(-1)}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            title={bi('Bước tiếp', 'Next step')}
            onClick={() => handleJumpStep(1)}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          aria-label={bi('Thanh tua mô phỏng đẩy mẫu', 'Ejection simulation scrubber')}
          onChange={(e) => {
            setPlaying(false);
            setProgress(Number(e.target.value) / 1000);
          }}
          className="h-1.5 min-w-[140px] flex-1 cursor-pointer accent-primary"
        />

        <div className="flex items-center gap-1">
          {[0.5, 1, 2, 4].map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setSpeedMult(spd)}
              className={cn(
                'rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer',
                speedMult === spd
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              {spd}×
            </button>
          ))}
        </div>

        <span className="font-mono text-[11px] text-muted-foreground tabular">
          {Math.round(progress * 100)}%
        </span>
      </div>

      {/* Live Telemetry & Executing G-code HUD */}
      <div className="grid grid-cols-1 gap-2 rounded-md border border-border bg-muted/30 p-3 md:grid-cols-12 md:items-center">
        <div className="space-y-0.5 md:col-span-7">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <span>{bi(frame.step.titleVi, frame.step.titleEn)}</span>
            <Badge variant="outline" className="font-mono text-[10px]">
              {frame.stepIndex + 1}/{timeline.steps.length}
            </Badge>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {bi(frame.step.explainVi, frame.step.explainEn)}
          </p>
        </div>

        <div className="space-y-1 md:col-span-5 md:text-right">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-foreground tabular md:justify-end">
            <Badge variant="outline" className="font-mono text-[10px]">
              X:{frame.toolhead.x.toFixed(1)} Y:{frame.toolhead.y.toFixed(1)} Z:{frame.toolhead.z.toFixed(1)}
            </Badge>
            {frame.step.feedrateMmS > 0 && (
              <Badge variant="secondary" className="font-mono text-[10px]">
                {frame.step.feedrateMmS}mm/s · {frame.step.accelMmS2}mm/s²
              </Badge>
            )}
          </div>
          <div className="inline-flex items-center gap-1 rounded bg-background px-2 py-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
            <Terminal className="h-3 w-3 shrink-0" />
            <span className="truncate">{frame.step.gcodeHint}</span>
          </div>
        </div>
      </div>

      {/* 4-Card Kinematic Safety Readout Strip */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-md border border-border/80 bg-muted/25 p-2.5 text-[11px] tabular">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>{bi('Hở mũi in → PEI', 'Nozzle → PEI')}</span>
            {pushZ >= 2.0 ? (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-destructive" />
            )}
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-foreground">
            {pushZ.toFixed(1)} mm{' '}
            <span className="text-[10px] font-normal text-muted-foreground">(min 2.0)</span>
          </div>
          <div className="text-[10px] text-muted-foreground">
            {bi(`Tì ở ${pushContactPct}% chiều cao mẫu`, `Contacts ${pushContactPct}% height`)}
          </div>
        </div>

        <div className="rounded-md border border-border/80 bg-muted/25 p-2.5 text-[11px] tabular">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>{bi('Trống hạ sau mẫu', 'Rear Drop Gap')}</span>
            {rearGapMm >= 12 ? (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
            )}
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-foreground">{rearGapMm} mm</div>
          <div className="text-[10px] text-muted-foreground">
            {bi('Hạ trong không khí trước khi đẩy', 'Descends clear behind part')}
          </div>
        </div>

        <div className="rounded-md border border-border/80 bg-muted/25 p-2.5 text-[11px] tabular">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>{bi('Vượt đỉnh khi bay', 'Top Fly Clear')}</span>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-foreground">+{topClearGapMm} mm</div>
          <div className="text-[10px] text-muted-foreground">
            Safe Clear Z = {timeline.safeClearZ.toFixed(1)}mm
          </div>
        </div>

        <div className="rounded-md border border-border/80 bg-muted/25 p-2.5 text-[11px] tabular">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>{bi('Lực & Nhiệt đẩy', 'Force & Thermal')}</span>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-foreground">
            M204 S{settings.sweepConfig.pushAccelMmS2}
          </div>
          <div className="text-[10px] text-muted-foreground">
            M104 S0 · Bed &lt;= {timeline.targetCooldownTempC}°C
          </div>
        </div>
      </div>
    </div>
  );
}
