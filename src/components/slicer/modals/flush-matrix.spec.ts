import { describe, expect, it } from 'vitest';
import type { ProjectFilament } from '@/types';
import { colorLuminance, computeAutoFlushMatrix } from './flush-matrix.util';

describe('flush-matrix.util', () => {
  it('computes perceptual luminance between 0 (black) and 1 (white)', () => {
    expect(colorLuminance('#000000')).toBeCloseTo(0, 4);
    expect(colorLuminance('#FFFFFF')).toBeCloseTo(1, 4);
    expect(colorLuminance('#22C55E')).toBeGreaterThan(colorLuminance('#1D4ED8'));
  });

  it('allocates higher purge volume for dark-to-light than light-to-dark and 0 on diagonal', () => {
    const filaments: ProjectFilament[] = [
      { id: 1, material: 'PLA', colorHex: '#111111', nozzleTemp: 220, bedTemp: 60 },
      { id: 2, material: 'PLA', colorHex: '#FFFFFF', nozzleTemp: 220, bedTemp: 60 },
    ];
    const mat = computeAutoFlushMatrix(filaments, 1.0);
    expect(mat).toHaveLength(4);
    expect(mat[0]).toBe(0); // black -> black
    expect(mat[3]).toBe(0); // white -> white
    const blackToWhite = mat[1];
    const whiteToBlack = mat[2];
    expect(blackToWhite).toBeGreaterThan(whiteToBlack * 3);
    expect(blackToWhite).toBeLessThanOrEqual(800);
    expect(whiteToBlack).toBeGreaterThanOrEqual(60);
  });

  it('respects flush multiplier while clamping to [60, 800] mm3', () => {
    const filaments: ProjectFilament[] = [
      { id: 1, material: 'PLA', colorHex: '#000000', nozzleTemp: 220, bedTemp: 60 },
      { id: 2, material: 'PLA', colorHex: '#FFFFFF', nozzleTemp: 220, bedTemp: 60 },
    ];
    const boosted = computeAutoFlushMatrix(filaments, 2.0);
    expect(boosted[1]).toBe(800);
    const minimal = computeAutoFlushMatrix(filaments, 0.1);
    expect(minimal[2]).toBe(60);
  });
});
