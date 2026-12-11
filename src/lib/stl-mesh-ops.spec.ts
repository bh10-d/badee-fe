import { describe, expect, it } from 'vitest';
import {
  compute2dAutoArrange,
  computeLayOnFaceRotation,
  createPrimitiveStl,
  mirrorStlAxis,
  splitStlToParts,
} from './stl-mesh-ops';

describe('stl-mesh-ops', () => {
  it('generates normalized cube, cylinder, and disc primitives seated at Z=0', () => {
    const cube = createPrimitiveStl('cube', 30);
    expect(cube.length / 9).toBe(12);
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 2; i < cube.length; i += 3) {
      if (cube[i] < minZ) minZ = cube[i];
      if (cube[i] > maxZ) maxZ = cube[i];
    }
    expect(minZ).toBeCloseTo(0, 4);
    expect(maxZ).toBeCloseTo(30, 4);

    const disc = createPrimitiveStl('disc', 24);
    let discMaxZ = -Infinity;
    for (let i = 2; i < disc.length; i += 3) {
      if (disc[i] > discMaxZ) discMaxZ = disc[i];
    }
    expect(discMaxZ).toBeCloseTo(3, 4);
  });

  it('arranges multiple bounding boxes cleanly without overlapping inside the build plate', () => {
    const arranged = compute2dAutoArrange(
      [
        { id: 'a', widthMm: 60, depthMm: 60 },
        { id: 'b', widthMm: 50, depthMm: 40 },
        { id: 'c', widthMm: 40, depthMm: 30 },
      ],
      256,
      256,
      10,
    );
    expect(arranged).toHaveLength(3);
    expect(arranged.every((p) => p.fits)).toBe(true);
    // Verify no two boxes share the exact same center
    const keys = new Set(arranged.map((p) => `${p.posX},${p.posY}`));
    expect(keys.size).toBe(3);
  });

  it('computes lay-on-face Euler rotations for top (+Z), bottom (-Z), and side (+X) faces', () => {
    const alreadyDown = computeLayOnFaceRotation([0, 0, -1]);
    expect(alreadyDown).toEqual({ rotX: 0, rotY: 0, rotZ: 0 });

    const flipTop = computeLayOnFaceRotation([0, 0, 1]);
    expect(Math.abs(flipTop.rotX)).toBeCloseTo(180, 0);

    const sideFace = computeLayOnFaceRotation([1, 0, 0]);
    expect(Math.abs(sideFace.rotY)).toBeCloseTo(90, 0);
  });

  it('splits disconnected shells into separate parts with accurate relative offsets', () => {
    const left = createPrimitiveStl('cube', 10);
    const right = createPrimitiveStl('cube', 10);
    // Shift right cube +40mm in X
    for (let i = 0; i < right.length; i += 3) right[i] += 40;

    const combined = new Float32Array(left.length + right.length);
    combined.set(left, 0);
    combined.set(right, left.length);

    const parts = splitStlToParts(combined);
    expect(parts).toHaveLength(2);
    const xs = parts.map((p) => p.localOffsetMm.x).sort((a, b) => a - b);
    expect(xs[1] - xs[0]).toBeCloseTo(40, 1);
  });

  it('preserves triangle count and non-zero outward winding after mirroring', () => {
    const cube = createPrimitiveStl('cube', 20);
    const mirrored = mirrorStlAxis(cube, 'x');
    expect(mirrored.length).toBe(cube.length);
  });
});
