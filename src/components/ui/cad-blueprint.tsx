import type * as React from 'react';
import { cn } from '@/lib/utils';
import {
  CAD_DURATION_MS,
  CadReveal,
  cadBracketOffset,
  cadDelay,
  cadDuration,
  cadMotion,
  cadStagger,
  cadSvgOrigin,
} from '@/motion';

export type CadSchematicVariant = 'plate' | 'queue' | 'order' | 'spool' | 'rental' | 'dataset' | 'device';

/**
 * Full-scale isometric 256×256×256 mm build-plate CAD wireframe with stacked FDM layer contours
 * and active nozzle reticle (used on LoginView).
 */
export function BuildPlateBlueprintSvg({ className }: { className?: string }) {
  const gridSteps = [0.25, 0.5, 0.75];
  const slices = [0, 1, 2, 3, 4, 5];

  return (
    <svg
      viewBox="0 0 460 300"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('w-full max-w-[440px] select-none text-foreground', className)}
      aria-hidden="true"
    >
      <g className={cadMotion.fadeIn}>
        <line
          x1="230"
          y1="86"
          x2="230"
          y2="24"
          stroke="currentColor"
          strokeOpacity="0.14"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <line
          x1="70"
          y1="166"
          x2="70"
          y2="104"
          stroke="currentColor"
          strokeOpacity="0.11"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <line
          x1="390"
          y1="166"
          x2="390"
          y2="104"
          stroke="currentColor"
          strokeOpacity="0.11"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <path
          d="M70 104 L230 24 L390 104"
          stroke="currentColor"
          strokeOpacity="0.11"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
      </g>

      <polygon
        points="230,86 390,166 230,246 70,166"
        pathLength={100}
        fill="currentColor"
        fillOpacity="0.025"
        stroke="currentColor"
        strokeOpacity="0.26"
        strokeWidth="1.25"
        className={cadMotion.draw}
      />
      <g className={cadMotion.fadeIn} style={cadDelay(100)}>
        <path
          d="M70 166 L70 172 L230 252 L390 172 L390 166"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1"
        />
        <line
          x1="230"
          y1="246"
          x2="230"
          y2="252"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1"
        />

        {gridSteps.map((t) => {
          const x1 = 230 + 160 * t;
          const y1 = 86 + 80 * t;
          const x2 = 70 + 160 * t;
          const y2 = 166 + 80 * t;
          const u1 = 230 - 160 * t;
          const v1 = 86 + 80 * t;
          const u2 = 390 - 160 * t;
          const v2 = 166 + 80 * t;
          return (
            <g key={t}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="currentColor"
                strokeOpacity="0.1"
                strokeWidth="1"
              />
              <line
                x1={u1}
                y1={v1}
                x2={u2}
                y2={v2}
                stroke="currentColor"
                strokeOpacity="0.1"
                strokeWidth="1"
              />
            </g>
          );
        })}
      </g>

      {slices.map((idx) => {
        const lift = idx * 8.5;
        const shrink = 1 - idx * 0.085;
        const rx = 74 * shrink;
        const ry = 37 * shrink;
        const cy = 166 - lift;
        const isTop = idx === slices.length - 1;
        return (
          <g key={idx} className={cadMotion.layerRise} style={cadStagger(idx, 75, 100)}>
            <polygon
              points={`230,${cy - ry} ${230 + rx},${cy} 230,${cy + ry} ${230 - rx},${cy}`}
              stroke="var(--primary)"
              strokeOpacity={isTop ? 0.95 : 0.22 + idx * 0.1}
              strokeWidth={isTop ? 1.6 : 1}
              fill={isTop ? 'var(--primary)' : 'none'}
              fillOpacity={isTop ? 0.08 : 0}
            />
            {isTop && (
              <polygon
                points={`230,${cy - ry * 0.56} ${230 + rx * 0.56},${cy} 230,${cy + ry * 0.56} ${230 - rx * 0.56},${cy}`}
                pathLength={100}
                stroke="var(--primary)"
                strokeOpacity="0.55"
                strokeWidth="1"
                className={cadMotion.draw}
                style={cadDelay(500)}
              />
            )}
          </g>
        );
      })}

      <g className={cadMotion.fadeIn} style={cadDelay(460)}>
        <line
          x1="146"
          y1="60.2"
          x2="314"
          y2="144.2"
          stroke="var(--primary)"
          strokeOpacity="0.28"
          strokeWidth="1"
          strokeDasharray="2 4"
          className={cadMotion.dashFlowSlow}
        />
      </g>
      <line
        x1="230"
        y1="54"
        x2="230"
        y2="102.2"
        pathLength={100}
        stroke="var(--primary)"
        strokeOpacity="0.6"
        strokeWidth="1.25"
        className={cadMotion.draw}
        style={cadDelay(480)}
      />
      <circle
        cx="230"
        cy="102.2"
        r="6"
        stroke="var(--primary)"
        strokeOpacity="0.45"
        strokeWidth="1"
        className={cadMotion.reticlePulse}
        style={cadSvgOrigin(230, 102.2, cadDelay(720))}
      />
      <circle
        cx="230"
        cy="102.2"
        r="6"
        stroke="var(--primary)"
        strokeOpacity="0.35"
        strokeWidth="1"
        className={cadMotion.popIn}
        style={cadSvgOrigin(230, 102.2, cadDelay(540))}
      />
      <circle
        cx="230"
        cy="102.2"
        r="2.5"
        fill="var(--primary)"
        className={cadMotion.popIn}
        style={cadSvgOrigin(230, 102.2, cadDelay(520))}
      />

      <g className={cadMotion.fadeIn} style={cadDelay(320)}>
        <text
          x="104"
          y="218"
          textAnchor="middle"
          fill="currentColor"
          fillOpacity="0.45"
          fontSize="10"
          fontFamily="JetBrains Mono, ui-monospace, monospace"
        >
          X 256 mm
        </text>
        <text
          x="356"
          y="218"
          textAnchor="middle"
          fill="currentColor"
          fillOpacity="0.45"
          fontSize="10"
          fontFamily="JetBrains Mono, ui-monospace, monospace"
        >
          Y 256 mm
        </text>
        <text
          x="238"
          y="34"
          fill="currentColor"
          fillOpacity="0.45"
          fontSize="10"
          fontFamily="JetBrains Mono, ui-monospace, monospace"
        >
          Z 256
        </text>
      </g>
    </svg>
  );
}

/**
 * Compact isometric build-plate schematic for Fleet printer cells and loading skeletons.
 * Set `loading` for continuous bottom-to-top FDM layer-deposition animation.
 */
export function MiniBuildPlateSchematic({
  active = false,
  online = false,
  dirty = false,
  loading = false,
  progress = 0,
  className,
}: {
  active?: boolean;
  online?: boolean;
  dirty?: boolean;
  loading?: boolean;
  progress?: number;
  className?: string;
}) {
  const showLayers = loading || active;
  const layerCount = loading ? 4 : active ? Math.max(1, Math.min(4, Math.ceil((progress || 25) / 25))) : 0;
  const strokeAccent = dirty ? 'var(--warning)' : showLayers ? 'var(--primary)' : 'currentColor';
  const topNozzleY = 30 - (layerCount - 1) * 4 - 9 * (1 - (layerCount - 1) * 0.12);

  return (
    <svg
      viewBox="0 0 88 54"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-[46px] w-[76px] shrink-0 select-none text-foreground', className)}
      aria-hidden="true"
    >
      {/* Plate diamond: top(44,12), right(80,30), bottom(44,48), left(8,30) */}
      <polygon
        points="44,12 80,30 44,48 8,30"
        fill="currentColor"
        fillOpacity={online || loading ? 0.03 : 0.015}
        stroke="currentColor"
        strokeOpacity={online || loading ? 0.28 : 0.16}
        strokeWidth="1"
      />
      <path d="M8 30 L8 33 L44 51 L80 33 L80 30" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" />
      {/* Center axis crosshairs */}
      <line x1="26" y1="21" x2="62" y2="39" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" />
      <line x1="62" y1="21" x2="26" y2="39" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" />

      {/* Dirty-part outline */}
      {dirty && !showLayers && (
        <polygon
          points="44,21 58,28 44,35 30,28"
          fill="var(--warning)"
          fillOpacity="0.14"
          stroke="var(--warning)"
          strokeOpacity="0.85"
          strokeWidth="1.2"
          className={cadMotion.layerRise}
        />
      )}

      {/* Active print layers or continuous loading layer deposition */}
      {showLayers &&
        [0, 1, 2, 3].slice(0, layerCount).map((layerIdx) => {
          const lift = layerIdx * 4;
          const shrink = 1 - layerIdx * 0.12;
          const rx = 18 * shrink;
          const ry = 9 * shrink;
          const cy = 30 - lift;
          const isTop = layerIdx === layerCount - 1;
          return (
            <polygon
              key={layerIdx}
              points={`44,${cy - ry} ${44 + rx},${cy} 44,${cy + ry} ${44 - rx},${cy}`}
              stroke={strokeAccent}
              strokeOpacity={isTop ? 0.95 : 0.35 + layerIdx * 0.15}
              strokeWidth={isTop ? 1.35 : 0.9}
              fill={isTop ? strokeAccent : 'none'}
              fillOpacity={isTop ? 0.1 : 0}
              className={loading ? cadMotion.layerCycle : cadMotion.layerRise}
              style={cadStagger(layerIdx, loading ? 240 : 75)}
            />
          );
        })}

      {showLayers && (
        <g className={loading ? cadMotion.nozzleBob : undefined}>
          <line
            x1="44"
            y1="5"
            x2="44"
            y2={topNozzleY}
            stroke="var(--primary)"
            strokeOpacity="0.55"
            strokeWidth="1"
            strokeDasharray={loading ? '2 2' : undefined}
            className={loading ? cadMotion.dashFlow : undefined}
          />
          <circle
            cx="44"
            cy={topNozzleY}
            r="3.2"
            stroke="var(--primary)"
            strokeOpacity="0.55"
            strokeWidth="0.9"
            className={cadMotion.reticlePulse}
            style={cadSvgOrigin(44, topNozzleY)}
          />
          <circle cx="44" cy={topNozzleY} r="2" fill="var(--primary)" />
        </g>
      )}

      {!showLayers && !dirty && online && (
        <circle cx="44" cy="30" r="2" fill="var(--success)" fillOpacity="0.75" />
      )}
    </svg>
  );
}

/**
 * Calibrated 1px CAD thermal scale bar with target setpoint notch.
 */
export function ThermalScaleBar({
  icon,
  label,
  actual,
  target,
  max,
  hotThreshold,
  className,
}: {
  icon?: React.ReactNode;
  label: string;
  actual: number;
  target: number;
  max: number;
  hotThreshold: number;
  className?: string;
}) {
  const safeMax = Math.max(max, target, 1);
  const actualPct = Math.min(100, Math.max(0, (actual / safeMax) * 100));
  const targetPct = target > 0 ? Math.min(100, Math.max(0, (target / safeMax) * 100)) : 0;
  const fillClass =
    actual >= hotThreshold ? 'bg-orange-500' : actual >= 45 ? 'bg-amber-500' : 'bg-muted-foreground/35';

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          {icon}
          <span>{label}</span>
        </span>
        <span className="font-mono text-[11px] font-medium text-foreground tabular-nums">
          {Math.round(actual)}°
          <span className="font-normal text-muted-foreground">/{Math.round(target)}°</span>
        </span>
      </div>
      <div className="relative h-1.5 w-full bg-border/60">
        {/* Calibrated quartile ticks */}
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
        {/* Actual fill */}
        <div
          className={cn('h-full transition-[width] duration-300', fillClass)}
          style={{ width: `${actual > 25 ? Math.max(4, actualPct) : 0}%` }}
        />
        {/* Target setpoint tick notch */}
        {target > 0 && (
          <span
            className="pointer-events-none absolute -top-[2px] h-[10px] w-[1.5px] bg-foreground/85"
            style={{ left: `calc(${targetPct}% - 1px)` }}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}

/**
 * Animated CAD-Precision vector schematic used in empty states (`mode="idle"`)
 * and active loading indicators (`mode="loading"`).
 */
export function CadSchematicGraphic({
  variant,
  mode = 'idle',
  className,
}: {
  variant: CadSchematicVariant;
  mode?: 'idle' | 'loading';
  className?: string;
}) {
  const isLoading = mode === 'loading';

  return (
    <svg
      viewBox="0 0 180 108"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-[88px] w-[148px] select-none text-foreground', className)}
      aria-hidden="true"
    >
      {variant === 'plate' && (
        <>
          <polygon
            points="90,22 152,53 90,84 28,53"
            pathLength={100}
            fill="currentColor"
            fillOpacity="0.025"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1.2"
            className={cadMotion.draw}
          />
          <g className={cadMotion.fadeIn} style={cadDelay(120)}>
            <path
              d="M28 53 L28 58 L90 89 L152 58 L152 53"
              stroke="currentColor"
              strokeOpacity="0.16"
              strokeWidth="1"
            />
            <line
              x1="59"
              y1="37.5"
              x2="121"
              y2="68.5"
              stroke="currentColor"
              strokeOpacity="0.12"
              strokeWidth="1"
            />
            <line
              x1="121"
              y1="37.5"
              x2="59"
              y2="68.5"
              stroke="currentColor"
              strokeOpacity="0.12"
              strokeWidth="1"
            />
          </g>
          {isLoading && (
            <polygon
              points="90,36 122,52 90,68 58,52"
              stroke="var(--primary)"
              strokeOpacity="0.55"
              strokeWidth="1"
              fill="var(--primary)"
              fillOpacity="0.07"
              className={cadMotion.layerCycle}
            />
          )}
          <circle
            cx="90"
            cy="53"
            r="4.5"
            stroke="var(--primary)"
            strokeOpacity="0.55"
            strokeWidth="1"
            className={cadMotion.reticlePulse}
            style={cadSvgOrigin(
              90,
              53,
              cadDuration(isLoading ? CAD_DURATION_MS.reticleLoading : CAD_DURATION_MS.reticleIdle),
            )}
          />
          <circle
            cx="90"
            cy="53"
            r="4"
            stroke="var(--primary)"
            strokeOpacity="0.7"
            strokeWidth="1.2"
            className={cadMotion.popIn}
            style={cadSvgOrigin(90, 53, cadDelay(220))}
          />
          <circle
            cx="90"
            cy="53"
            r="1.5"
            fill="var(--primary)"
            className={cadMotion.popIn}
            style={cadSvgOrigin(90, 53, cadDelay(200))}
          />
        </>
      )}

      {variant === 'queue' && (
        <>
          {[0, 1, 2, 3].map((i) => {
            const y = 74 - i * 13;
            const isTop = i === 3;
            return (
              <g
                key={i}
                className={isLoading ? cadMotion.layerCycle : cadMotion.layerRise}
                style={cadStagger(i, isLoading ? 260 : 85)}
              >
                <polygon
                  points={`90,${y - 14} 138,${y} 90,${y + 14} 42,${y}`}
                  fill={isTop ? 'var(--primary)' : 'none'}
                  fillOpacity={isTop ? 0.08 : 0}
                  stroke={isTop ? 'var(--primary)' : 'currentColor'}
                  strokeOpacity={isTop ? 0.9 : 0.16 + i * 0.06}
                  strokeWidth={isTop ? 1.35 : 1}
                  className={!isLoading && isTop ? cadMotion.layerFloat : undefined}
                />
              </g>
            );
          })}
          <line
            x1="90"
            y1="8"
            x2="90"
            y2="21"
            stroke="var(--primary)"
            strokeOpacity="0.65"
            strokeWidth="1.1"
            strokeDasharray="2 2"
            className={cadMotion.dashFlow}
            style={cadDuration(isLoading ? CAD_DURATION_MS.dashFlowLoading : CAD_DURATION_MS.dashFlowIdle)}
          />
        </>
      )}

      {variant === 'order' && (
        <>
          <polygon
            points="90,22 126,40 126,74 90,92 54,74 54,40"
            pathLength={100}
            fill="currentColor"
            fillOpacity="0.025"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1.2"
            className={cadMotion.draw}
          />
          <path
            d="M54 40 L90 58 L126 40"
            pathLength={100}
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1"
            className={cadMotion.draw}
            style={cadDelay(130)}
          />
          <line
            x1="90"
            y1="58"
            x2="90"
            y2="92"
            pathLength={100}
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1"
            className={cadMotion.draw}
            style={cadDelay(190)}
          />
          {/* Caliper dimension gauge */}
          <line
            x1="36"
            y1="40"
            x2="36"
            y2="74"
            stroke="var(--primary)"
            strokeOpacity="0.7"
            strokeWidth="1"
            className={cadMotion.scaleY}
            style={cadDelay(220)}
          />
          <g className={cadMotion.fadeIn} style={cadDelay(340)}>
            <line
              x1="32"
              y1="40"
              x2="40"
              y2="40"
              stroke="var(--primary)"
              strokeOpacity="0.7"
              strokeWidth="1"
            />
            <line
              x1="32"
              y1="74"
              x2="40"
              y2="74"
              stroke="var(--primary)"
              strokeOpacity="0.7"
              strokeWidth="1"
            />
            <circle
              cx="36"
              cy="57"
              r="1.8"
              fill="var(--primary)"
              className={cadMotion.nozzleBob}
              style={cadDuration(
                isLoading ? CAD_DURATION_MS.nozzleBobLoading : CAD_DURATION_MS.nozzleBobIdle,
              )}
            />
          </g>
        </>
      )}

      {variant === 'spool' && (
        <>
          <circle
            cx="90"
            cy="54"
            r="34"
            pathLength={100}
            fill="currentColor"
            fillOpacity="0.025"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1.2"
            className={cadMotion.draw}
          />
          <circle
            cx="90"
            cy="54"
            r="24"
            stroke="var(--primary)"
            strokeOpacity="0.6"
            strokeWidth="1.25"
            strokeDasharray="4 3"
            className={isLoading ? cadMotion.spoolSpinFast : cadMotion.spoolSpin}
            style={cadSvgOrigin(90, 54)}
          />
          <g className={cadMotion.fadeIn} style={cadDelay(120)}>
            <circle cx="90" cy="54" r="11" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.1" />
            <line x1="90" y1="12" x2="90" y2="96" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" />
            <line
              x1="48"
              y1="54"
              x2="132"
              y2="54"
              stroke="currentColor"
              strokeOpacity="0.1"
              strokeWidth="1"
            />
          </g>
          <path
            d="M114 30 L144 30"
            pathLength={100}
            stroke="var(--primary)"
            strokeOpacity="0.75"
            strokeWidth="1.2"
            className={cadMotion.draw}
            style={cadDelay(220)}
          />
          <circle
            cx="144"
            cy="30"
            r="2"
            fill="var(--primary)"
            className={cadMotion.popIn}
            style={cadDelay(400)}
          />
          {isLoading && (
            <circle
              cx="144"
              cy="30"
              r="3.2"
              stroke="var(--primary)"
              strokeOpacity="0.55"
              strokeWidth="0.9"
              className={cadMotion.reticlePulse}
              style={cadSvgOrigin(144, 30, cadDuration(CAD_DURATION_MS.reticleLoading))}
            />
          )}
        </>
      )}

      {variant === 'rental' && (
        <>
          <rect
            x="34"
            y="26"
            width="112"
            height="56"
            rx="2"
            fill="currentColor"
            fillOpacity="0.02"
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="1.1"
            className={cadMotion.fadeIn}
          />
          <line
            x1="34"
            y1="44"
            x2="146"
            y2="44"
            pathLength={100}
            stroke="currentColor"
            strokeOpacity="0.14"
            strokeWidth="1"
            className={cadMotion.draw}
            style={cadDelay(80)}
          />
          <line
            x1="56"
            y1="62"
            x2="124"
            y2="62"
            pathLength={100}
            stroke="var(--primary)"
            strokeOpacity="0.85"
            strokeWidth="1.5"
            className={cadMotion.draw}
            style={cadDelay(180)}
          />
          <circle
            cx="56"
            cy="62"
            r="2.5"
            fill="var(--primary)"
            className={cadMotion.popIn}
            style={cadDelay(160)}
          />
          <circle
            cx="124"
            cy="62"
            r="2.5"
            fill="var(--primary)"
            className={cadMotion.popIn}
            style={cadDelay(480)}
          />
          <line
            x1="90"
            y1="44"
            x2="90"
            y2="82"
            stroke="var(--primary)"
            strokeOpacity="0.32"
            strokeWidth="1"
            strokeDasharray="2 3"
            className={cadMotion.scanX}
            style={cadDuration(isLoading ? CAD_DURATION_MS.scanXLoading : CAD_DURATION_MS.scanXIdle)}
          />
        </>
      )}

      {variant === 'dataset' && (
        <>
          <rect
            x="44"
            y="20"
            width="92"
            height="68"
            stroke="currentColor"
            strokeOpacity="0.24"
            strokeWidth="1.1"
            className={cadMotion.fadeIn}
          />
          {/* Optical viewfinder corners lock inward on load */}
          <path
            d="M54 36 L54 28 L62 28"
            stroke="var(--primary)"
            strokeOpacity="0.85"
            strokeWidth="1.4"
            className={cadMotion.bracketIn}
            style={cadBracketOffset(-5, -5, 60)}
          />
          <path
            d="M118 28 L126 28 L126 36"
            stroke="var(--primary)"
            strokeOpacity="0.85"
            strokeWidth="1.4"
            className={cadMotion.bracketIn}
            style={cadBracketOffset(5, -5, 60)}
          />
          <path
            d="M54 72 L54 80 L62 80"
            stroke="var(--primary)"
            strokeOpacity="0.85"
            strokeWidth="1.4"
            className={cadMotion.bracketIn}
            style={cadBracketOffset(-5, 5, 60)}
          />
          <path
            d="M118 80 L126 80 L126 72"
            stroke="var(--primary)"
            strokeOpacity="0.85"
            strokeWidth="1.4"
            className={cadMotion.bracketIn}
            style={cadBracketOffset(5, 5, 60)}
          />
          {/* Subtle calibrated optical scan beam */}
          <line
            x1="56"
            y1="54"
            x2="124"
            y2="54"
            stroke="var(--primary)"
            strokeOpacity="0.45"
            strokeWidth="1"
            className={cadMotion.scanY}
            style={cadDuration(isLoading ? CAD_DURATION_MS.scanYLoading : CAD_DURATION_MS.scanYIdle)}
          />
          <g className={cadMotion.fadeIn} style={cadDelay(180)}>
            <circle cx="90" cy="54" r="12" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" />
            <line
              x1="72"
              y1="54"
              x2="108"
              y2="54"
              stroke="currentColor"
              strokeOpacity="0.18"
              strokeWidth="1"
            />
            <line
              x1="90"
              y1="36"
              x2="90"
              y2="72"
              stroke="currentColor"
              strokeOpacity="0.18"
              strokeWidth="1"
            />
          </g>
        </>
      )}

      {variant === 'device' && (
        <>
          <g className={cadMotion.fadeIn}>
            <line
              x1="48"
              y1="54"
              x2="132"
              y2="54"
              stroke="currentColor"
              strokeOpacity="0.18"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <line
              x1="90"
              y1="24"
              x2="90"
              y2="84"
              stroke="currentColor"
              strokeOpacity="0.18"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          </g>
          <circle
            cx="90"
            cy="54"
            r="24"
            stroke="var(--primary)"
            strokeOpacity="0.32"
            strokeWidth="1"
            strokeDasharray="3 3"
            className={isLoading ? cadMotion.spoolSpinFast : cadMotion.spoolSpin}
            style={cadSvgOrigin(90, 54)}
          />
          <circle
            cx="90"
            cy="54"
            r="24"
            stroke="var(--primary)"
            strokeOpacity="0.55"
            strokeWidth="1"
            className={isLoading ? cadMotion.radarWaveFast : cadMotion.radarWave}
            style={cadSvgOrigin(90, 54)}
          />
          {isLoading && (
            <circle
              cx="90"
              cy="54"
              r="24"
              stroke="var(--primary)"
              strokeOpacity="0.45"
              strokeWidth="1"
              className={cadMotion.radarWaveFast}
              style={cadSvgOrigin(90, 54, cadDelay(820))}
            />
          )}
          <circle
            cx="90"
            cy="54"
            r="7"
            fill="var(--primary)"
            fillOpacity="0.12"
            stroke="var(--primary)"
            strokeWidth="1.3"
            className={cadMotion.popIn}
            style={cadDelay(80)}
          />
          <circle
            cx="48"
            cy="54"
            r="4"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="1.1"
            className={cadMotion.popIn}
            style={cadDelay(180)}
          />
          <circle
            cx="132"
            cy="54"
            r="4"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="1.1"
            className={cadMotion.popIn}
            style={cadDelay(250)}
          />
          <circle
            cx="90"
            cy="24"
            r="4"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="1.1"
            className={cadMotion.popIn}
            style={cadDelay(320)}
          />
        </>
      )}
    </svg>
  );
}

/**
 * Unified CAD-Precision Empty State — replaces plain text or generic boxes across all screens.
 */
export function CadEmptyState({
  variant,
  title,
  description,
  action,
  className,
}: {
  variant: CadSchematicVariant;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <CadSchematicGraphic key={`${variant}:${title}`} variant={variant} />
      <CadReveal
        as="p"
        delayMs={120}
        className="mt-2 text-sm font-medium tracking-[-0.015em] text-foreground"
      >
        {title}
      </CadReveal>
      {description && (
        <CadReveal
          as="p"
          delayMs={180}
          className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground"
        >
          {description}
        </CadReveal>
      )}
      {action && (
        <CadReveal delayMs={240} className="mt-4">
          {action}
        </CadReveal>
      )}
    </div>
  );
}
