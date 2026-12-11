import type { CSSProperties } from 'react';

/**
 * Calibrated easing curves for CAD / CNC precision motion (zero elastic bounce).
 */
export const CAD_EASING = {
  expoOut: 'cubic-bezier(0.16, 1, 0.3, 1)',
  linear: 'linear',
  inOut: 'ease-in-out',
} as const;

/**
 * Standardized motion durations in milliseconds.
 */
export const CAD_DURATION_MS = {
  feedback: 140,
  state: 240,
  popIn: 360,
  fadeIn: 440,
  scaleY: 460,
  bracketIn: 480,
  layerRise: 500,
  draw: 580,
  dashFlowLoading: 850,
  dashFlowIdle: 1350,
  nozzleBobLoading: 1300,
  nozzleBobIdle: 2600,
  reticleLoading: 1600,
  reticleIdle: 2800,
  radarLoading: 1650,
  radarIdle: 2800,
  scanYLoading: 1800,
  scanYIdle: 3600,
  scanXLoading: 2100,
  scanXIdle: 4400,
  layerCycle: 2100,
  spoolLoading: 3200,
  spoolIdle: 16000,
} as const;

/**
 * Typed CSS class dictionary paired 1-to-1 with `cad-motion.css`.
 * Use these constants instead of raw strings so refactors stay type-safe.
 */
export const cadMotion = {
  skeleton: 'cad-skeleton',
  svgCenter: 'cad-svg-center',
  fadeIn: 'cad-fade-in',
  draw: 'cad-draw',
  layerRise: 'cad-layer-rise',
  layerFloat: 'cad-layer-float',
  layerCycle: 'cad-layer-cycle',
  popIn: 'cad-pop-in',
  scaleY: 'cad-scale-y',
  bracketIn: 'cad-bracket-in',
  dashFlow: 'cad-dash-flow',
  dashFlowSlow: 'cad-dash-flow-slow',
  reticlePulse: 'cad-reticle-pulse',
  radarWave: 'cad-radar-wave',
  radarWaveFast: 'cad-radar-wave-fast',
  spoolSpin: 'cad-spool-spin',
  spoolSpinFast: 'cad-spool-spin-fast',
  scanX: 'cad-scan-x',
  scanY: 'cad-scan-y',
  nozzleBob: 'cad-nozzle-bob',
} as const;

export type CadMotionPreset = keyof typeof cadMotion;

export type CadCssVarStyle = CSSProperties & {
  '--cad-dx'?: string;
  '--cad-dy'?: string;
};

/**
 * Returns an inline `animationDelay` style in milliseconds.
 */
export function cadDelay(ms: number): CSSProperties {
  return { animationDelay: `${Math.max(0, Math.round(ms))}ms` };
}

/**
 * Computes deterministic stagger delay for ordered elements (layers, nodes, rows).
 */
export function cadStagger(index: number, stepMs = 80, baseMs = 0): CSSProperties {
  const safeIdx = Math.max(0, index);
  return cadDelay(baseMs + safeIdx * stepMs);
}

/**
 * Returns an inline `animationDuration` (and optional `animationDelay`) style.
 */
export function cadDuration(ms: number, delayMs?: number): CSSProperties {
  const style: CSSProperties = { animationDuration: `${Math.max(1, Math.round(ms))}ms` };
  if (delayMs !== undefined) {
    style.animationDelay = `${Math.max(0, Math.round(delayMs))}ms`;
  }
  return style;
}

/**
 * Returns CSS custom-property offsets for inward-focusing viewfinder brackets (`cadMotion.bracketIn`).
 */
export function cadBracketOffset(dxPx: number, dyPx: number, delayMs = 60): CadCssVarStyle {
  return {
    '--cad-dx': `${dxPx}px`,
    '--cad-dy': `${dyPx}px`,
    animationDelay: `${Math.max(0, Math.round(delayMs))}ms`,
  };
}

/**
 * Pins SVG rotation/scale pivot to exact viewBox coordinates (`transformBox: 'view-box'`)
 * to prevent subpixel bounding-box wobble on stroked `<circle>` elements across browsers.
 */
export function cadSvgOrigin(cx: number, cy: number, extra?: CSSProperties): CSSProperties {
  return {
    transformBox: 'view-box',
    transformOrigin: `${cx}px ${cy}px`,
    ...extra,
  };
}

/**
 * Zero-dependency class name joiner for portable usage outside Tailwind/clsx setups.
 */
export function cadCx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
