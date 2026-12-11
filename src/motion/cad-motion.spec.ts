import { describe, expect, it } from 'vitest';
import {
  CAD_DURATION_MS,
  CAD_EASING,
  cadBracketOffset,
  cadCx,
  cadDelay,
  cadDuration,
  cadMotion,
  cadStagger,
  cadSvgOrigin,
} from './cad-motion.tokens';

describe('cad-motion module', () => {
  it('exposes unique kebab-case cad-* class names across all motion presets', () => {
    const classNames = Object.values(cadMotion);
    const unique = new Set(classNames);

    expect(unique.size).toBe(classNames.length);
    for (const className of classNames) {
      expect(className).toMatch(/^cad-[a-z0-9-]+$/);
    }
  });

  it('keeps loading durations faster than their corresponding idle durations', () => {
    expect(CAD_DURATION_MS.dashFlowLoading).toBeLessThan(CAD_DURATION_MS.dashFlowIdle);
    expect(CAD_DURATION_MS.nozzleBobLoading).toBeLessThan(CAD_DURATION_MS.nozzleBobIdle);
    expect(CAD_DURATION_MS.reticleLoading).toBeLessThan(CAD_DURATION_MS.reticleIdle);
    expect(CAD_DURATION_MS.radarLoading).toBeLessThan(CAD_DURATION_MS.radarIdle);
    expect(CAD_DURATION_MS.scanXLoading).toBeLessThan(CAD_DURATION_MS.scanXIdle);
    expect(CAD_DURATION_MS.scanYLoading).toBeLessThan(CAD_DURATION_MS.scanYIdle);
    expect(CAD_DURATION_MS.spoolLoading).toBeLessThan(CAD_DURATION_MS.spoolIdle);
  });

  it('computes safe non-negative animation delays and staggers', () => {
    expect(cadDelay(120)).toEqual({ animationDelay: '120ms' });
    expect(cadDelay(-50)).toEqual({ animationDelay: '0ms' });
    expect(cadDelay(85.6)).toEqual({ animationDelay: '86ms' });

    expect(cadStagger(0, 75, 100)).toEqual({ animationDelay: '100ms' });
    expect(cadStagger(3, 85)).toEqual({ animationDelay: '255ms' });
    expect(cadStagger(-2, 80, 40)).toEqual({ animationDelay: '40ms' });
  });

  it('builds animationDuration styles with optional delay', () => {
    expect(cadDuration(CAD_DURATION_MS.reticleLoading)).toEqual({
      animationDuration: '1600ms',
    });
    expect(cadDuration(1800, 120)).toEqual({
      animationDuration: '1800ms',
      animationDelay: '120ms',
    });
    expect(cadDuration(0)).toEqual({ animationDuration: '1ms' });
  });

  it('builds CSS variable offsets for inward viewfinder brackets and joins class names', () => {
    expect(cadBracketOffset(-5, 5, 60)).toEqual({
      '--cad-dx': '-5px',
      '--cad-dy': '5px',
      animationDelay: '60ms',
    });
    expect(cadCx(cadMotion.fadeIn, false, undefined, null, 'mt-2')).toBe('cad-fade-in mt-2');
    expect(cadSvgOrigin(90, 54, cadDelay(200))).toEqual({
      transformBox: 'view-box',
      transformOrigin: '90px 54px',
      animationDelay: '200ms',
    });
    expect(CAD_EASING.expoOut).toContain('cubic-bezier');
  });
});
