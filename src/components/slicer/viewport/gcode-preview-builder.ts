import * as THREE from 'three';
import { GCODE_FEATURE_ROLES, GCODE_OTHER_ROLE_ID, type GcodeParseResult } from '@/lib/plate-parser';
import type { GcodePreviewCacheEntry, PreviewColorScheme } from './viewport.types';
import { speedToRgb } from './viewport-assets';

export function buildGcodePreviewEntry(opts: {
  gcodeParsed: GcodeParseResult;
  colorScheme: PreviewColorScheme;
  projectFilaments: Array<{ id: number; colorHex: string; material?: string }>;
  hiddenRoles: number[];
  buildVolume: { x: number; y: number; z: number };
  activeOffset: { x: number; z: number };
}): GcodePreviewCacheEntry {
  const { gcodeParsed, colorScheme, projectFilaments, hiddenRoles, buildVolume, activeOffset } = opts;
  const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

  const DEFAULT_FIL_PALETTE = [
    '#00AE42',
    '#3B82F6',
    '#EF4444',
    '#F59E0B',
    '#8B5CF6',
    '#EC4899',
    '#06B6D4',
    '#F8FAFC',
  ];
  const filPaletteRgb: Array<[number, number, number]> = Array.from({ length: 16 }, (_, idx) => {
    const hex = projectFilaments[idx]?.colorHex || DEFAULT_FIL_PALETTE[idx % DEFAULT_FIL_PALETTE.length];
    const c = new THREE.Color(hex);
    const linToSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
    return [linToSrgb(c.r), linToSrgb(c.g), linToSrgb(c.b)];
  });

  const ranges = gcodeParsed.metricRanges;
  const minFlow = ranges?.flowMm3S.min ?? 1;
  const maxFlow = Math.max(minFlow + 1, ranges?.flowMm3S.max ?? 20);
  const minTemp = ranges?.tempC.min ?? 190;
  const maxTemp = Math.max(minTemp + 5, ranges?.tempC.max ?? 230);
  const minLh = ranges?.layerHeightMm.min ?? 0.08;
  const maxLh = Math.max(minLh + 0.02, ranges?.layerHeightMm.max ?? 0.28);
  const minLt = ranges?.layerTimeSec.min ?? 1;
  const maxLt = Math.max(minLt + 2, ranges?.layerTimeSec.max ?? 60);

  const resolveSegmentRgb = (
    roleId: number,
    spd: number,
    layerIdx: number,
    toolId: number,
    flowMm3S: number,
    tempC: number,
    fanPct: number,
  ): [number, number, number] => {
    if (colorScheme === 'filament') {
      if (roleId === 10 || roleId === 11) return [0.35, 0.42, 0.48];
      return filPaletteRgb[toolId % filPaletteRgb.length] ?? filPaletteRgb[0];
    }
    if (colorScheme === 'realistic') {
      if (roleId === 10 || roleId === 11 || roleId === 12) {
        return [0.33, 0.38, 0.43];
      }
      const base =
        projectFilaments.length > 1
          ? filPaletteRgb[toolId % filPaletteRgb.length]
          : ([0.84, 0.81, 0.76] as [number, number, number]);
      const speedNorm = Math.max(0, Math.min(1, (spd - minS) / Math.max(1, maxS - minS)));
      const sheen = 1.04 - speedNorm * 0.09;
      return [Math.min(1, base[0] * sheen), Math.min(1, base[1] * sheen), Math.min(1, base[2] * sheen)];
    }
    if (colorScheme === 'quality') {
      if (roleId === 2 || roleId === 7 || roleId === 8) return [0.95, 0.24, 0.24];
      if (roleId === 9 || ((roleId === 4 || roleId === 5) && layerIdx >= 3 && layerIdx < total - 3)) {
        return [0.96, 0.65, 0.12];
      }
      if (roleId === 10 || roleId === 11 || roleId === 12 || roleId === 3) {
        return [0.28, 0.32, 0.38];
      }
      if (roleId === 0 && maxS > minS + 60 && spd < minS + (maxS - minS) * 0.28) {
        return [0.95, 0.78, 0.18];
      }
      return [0.16, 0.78, 0.45];
    }
    if (colorScheme === 'speed') return speedToRgb(spd, minS, maxS);
    if (colorScheme === 'layer_height') {
      const lh = gcodeParsed.layerHeights?.[layerIdx] ?? 0.2;
      return speedToRgb(lh, minLh, maxLh);
    }
    if (colorScheme === 'flow') return speedToRgb(flowMm3S, minFlow, maxFlow);
    if (colorScheme === 'temperature') return speedToRgb(tempC, minTemp, maxTemp);
    if (colorScheme === 'fan_speed') return speedToRgb(fanPct, 0, 100);
    if (colorScheme === 'layer_time') {
      const lt = gcodeParsed.layerTimesSec?.[layerIdx] ?? 10;
      return speedToRgb(lt, minLt, maxLt);
    }
    return (GCODE_FEATURE_ROLES[roleId] ?? GCODE_FEATURE_ROLES[GCODE_OTHER_ROLE_ID]).rgb;
  };

  const total = gcodeParsed.layers.length;
  const ox = activeOffset.x - buildVolume.x / 2;
  const oz = -activeOffset.z - buildVolume.y / 2;
  const hiddenSet = new Set(hiddenRoles);
  const minS = gcodeParsed.speedRangeMmS?.min ?? 30;
  const maxS = gcodeParsed.speedRangeMmS?.max ?? 200;

  // Pass 1: count total visible segments across all layers
  let totalSegs = 0;
  for (let i = 0; i < total; i++) {
    const layerSegs = gcodeParsed.layers[i].length / 6;
    const roles = gcodeParsed.layerRoleIds?.[i];
    if (hiddenSet.size === 0 || !roles) {
      totalSegs += layerSegs;
    } else {
      for (let s = 0; s < layerSegs; s++) {
        if (!hiddenSet.has(roles[s])) totalSegs++;
      }
    }
  }

  // Use 3D shaded cylindrical extrusion strands up to 360k visible segments (~60 FPS on modern GPU);
  // gracefully fall back to directional-shaded lines for gigantic files.
  const MAX_MESH_SEGS = 360_000;
  const useMesh = totalSegs > 0 && totalSegs <= MAX_MESH_SEGS;
  const segEnds = new Float32Array(totalSegs * 3);
  const layerRanges: Array<{ startDraw: number; drawCount: number; startSeg: number; segCount: number }> = [];

  let renderObj: THREE.Mesh | THREE.LineSegments;

  if (useMesh) {
    // 3-vertex rounded filament bead cross-section per segment endpoint:
    // Left-bottom skirt (L), Top crown (T), Right-bottom skirt (R) => 6 verts, 12 indices (4 tris) per segment.
    const positions = new Float32Array(totalSegs * 18);
    const normals = new Float32Array(totalSegs * 18);
    const colors = new Float32Array(totalSegs * 18);
    const indices = new Uint32Array(totalSegs * 12);

    const DEFAULT_HALF_W = 0.21; // ~0.42mm fallback extrusion width when G-code omits ;WIDTH:
    const TOP_AO = 1.03;
    const GROOVE_AO = 0.8;

    let vIdx = 0;
    let iOff = 0;
    let segCursor = 0;

    for (let i = 0; i < total; i++) {
      const layer = gcodeParsed.layers[i];
      const roles = gcodeParsed.layerRoleIds?.[i];
      const tools = gcodeParsed.layerToolIds?.[i];
      const speeds = gcodeParsed.layerSpeeds?.[i];
      const flows = gcodeParsed.layerFlows?.[i];
      const temps = gcodeParsed.layerTemps?.[i];
      const fans = gcodeParsed.layerFans?.[i];
      const widths = gcodeParsed.layerWidths?.[i];
      const layerSegs = layer.length / 6;
      const startDraw = iOff;
      const startSeg = segCursor;
      const layerShade = (i & 1) === 0 ? 1.0 : 0.97;
      // Use actual physical layer thickness (e.g. 0.08, 0.12, 0.16, 0.20mm) so fine layers never z-fight
      const prevZ = i > 0 ? (gcodeParsed.layerZ?.[i - 1] ?? 0) : 0;
      const curZ = gcodeParsed.layerZ?.[i] ?? (i + 1) * 0.2;
      const rawThick = curZ - prevZ;
      const dropH = Math.max(
        0.06,
        Math.min(0.32, rawThick > 0.03 && rawThick < 0.5 ? rawThick * 0.98 : 0.19),
      );

      for (let s = 0; s < layerSegs; s++) {
        const roleId = roles ? roles[s] : GCODE_OTHER_ROLE_ID;
        if (hiddenSet.size > 0 && hiddenSet.has(roleId)) continue;

        const b = s * 6;
        const gx0 = layer[b];
        const gy0 = layer[b + 1];
        const x0 = gx0 + ox;
        const y0 = layer[b + 2];
        const z0 = -(gy0 + oz);
        const gx1 = layer[b + 3];
        const gy1 = layer[b + 4];
        const x1 = gx1 + ox;
        const y1 = layer[b + 5];
        const z1 = -(gy1 + oz);

        segEnds[segCursor * 3] = x1;
        segEnds[segCursor * 3 + 1] = y1;
        segEnds[segCursor * 3 + 2] = z1;
        segCursor++;

        const dx = x1 - x0;
        const dz = z1 - z0;
        const len2d = Math.hypot(dx, dz);
        const sx = len2d > 1e-5 ? -dz / len2d : 1;
        const sz = len2d > 1e-5 ? dx / len2d : 0;

        // Continuous mitered corner joins with previous & next connected segments (eliminates V-shaped corner notches!)
        let sx0 = sx;
        let sz0 = sz;
        let m0 = 1.0;
        if (s > 0) {
          const prevRole = roles ? roles[s - 1] : GCODE_OTHER_ROLE_ID;
          if (prevRole === roleId) {
            const pb = b - 6;
            if (Math.abs(layer[pb + 3] - gx0) < 0.02 && Math.abs(layer[pb + 4] - gy0) < 0.02) {
              const pdx = layer[pb + 3] - layer[pb];
              const pdz = -(layer[pb + 4] - layer[pb + 1]);
              const plen = Math.hypot(pdx, pdz);
              if (plen > 1e-5) {
                const psx = -pdz / plen;
                const psz = pdx / plen;
                if (psx * sx + psz * sz > -0.55) {
                  const ax = psx + sx;
                  const az = psz + sz;
                  const alen = Math.hypot(ax, az);
                  if (alen > 1e-4) {
                    sx0 = ax / alen;
                    sz0 = az / alen;
                    m0 = Math.min(1.36, 1 / Math.max(0.55, sx0 * sx + sz0 * sz));
                  }
                }
              }
            }
          }
        }

        let sx1 = sx;
        let sz1 = sz;
        let m1 = 1.0;
        if (s + 1 < layerSegs) {
          const nextRole = roles ? roles[s + 1] : GCODE_OTHER_ROLE_ID;
          if (nextRole === roleId) {
            const nb = b + 6;
            if (Math.abs(layer[nb] - gx1) < 0.02 && Math.abs(layer[nb + 1] - gy1) < 0.02) {
              const ndx = layer[nb + 3] - layer[nb];
              const ndz = -(layer[nb + 4] - layer[nb + 1]);
              const nlen = Math.hypot(ndx, ndz);
              if (nlen > 1e-5) {
                const nsx = -ndz / nlen;
                const nsz = ndx / nlen;
                if (nsx * sx + nsz * sz > -0.55) {
                  const ax = sx + nsx;
                  const az = sz + nsz;
                  const alen = Math.hypot(ax, az);
                  if (alen > 1e-4) {
                    sx1 = ax / alen;
                    sz1 = az / alen;
                    m1 = Math.min(1.36, 1 / Math.max(0.55, sx1 * sx + sz1 * sz));
                  }
                }
              }
            }
          }
        }

        const segHalfW = widths ? Math.max(0.14, Math.min(0.45, (widths[s] || 0.42) * 0.5)) : DEFAULT_HALF_W;
        const wx0 = sx0 * segHalfW * m0;
        const wz0 = sz0 * segHalfW * m0;
        const wx1 = sx1 * segHalfW * m1;
        const wz1 = sz1 * segHalfW * m1;
        const y0Bot = Math.max(0.01, y0 - dropH);
        const y1Bot = Math.max(0.01, y1 - dropH);

        // Smooth outward cylindrical normals interpolated seamlessly across mitered joints
        const lnx0 = -0.92 * sx0;
        const lnz0 = -0.92 * sz0;
        const rnx0 = 0.92 * sx0;
        const rnz0 = 0.92 * sz0;
        const lnx1 = -0.92 * sx1;
        const lnz1 = -0.92 * sz1;
        const rnx1 = 0.92 * sx1;
        const rnz1 = 0.92 * sz1;
        const bny = -0.39;

        const rgb = resolveSegmentRgb(
          roleId,
          speeds ? speeds[s] : 80,
          i,
          tools ? tools[s] : 0,
          flows ? flows[s] : 8,
          temps ? temps[s] : 210,
          fans ? fans[s] : 0,
        );

        const lr = srgbToLinear(rgb[0]) * layerShade;
        const lg = srgbToLinear(rgb[1]) * layerShade;
        const lb = srgbToLinear(rgb[2]) * layerShade;

        const topR = Math.min(1, lr * TOP_AO);
        const topG = Math.min(1, lg * TOP_AO);
        const topB = Math.min(1, lb * TOP_AO);
        const botR = lr * GROOVE_AO;
        const botG = lg * GROOVE_AO;
        const botB = lb * GROOVE_AO;

        const baseV = vIdx;
        let p = baseV * 3;

        // V0: L0
        positions[p] = x0 - wx0;
        positions[p + 1] = y0Bot;
        positions[p + 2] = z0 - wz0;
        normals[p] = lnx0;
        normals[p + 1] = bny;
        normals[p + 2] = lnz0;
        colors[p] = botR;
        colors[p + 1] = botG;
        colors[p + 2] = botB;
        p += 3;

        // V1: T0
        positions[p] = x0;
        positions[p + 1] = y0;
        positions[p + 2] = z0;
        normals[p] = 0;
        normals[p + 1] = 1;
        normals[p + 2] = 0;
        colors[p] = topR;
        colors[p + 1] = topG;
        colors[p + 2] = topB;
        p += 3;

        // V2: R0
        positions[p] = x0 + wx0;
        positions[p + 1] = y0Bot;
        positions[p + 2] = z0 + wz0;
        normals[p] = rnx0;
        normals[p + 1] = bny;
        normals[p + 2] = rnz0;
        colors[p] = botR;
        colors[p + 1] = botG;
        colors[p + 2] = botB;
        p += 3;

        // V3: L1
        positions[p] = x1 - wx1;
        positions[p + 1] = y1Bot;
        positions[p + 2] = z1 - wz1;
        normals[p] = lnx1;
        normals[p + 1] = bny;
        normals[p + 2] = lnz1;
        colors[p] = botR;
        colors[p + 1] = botG;
        colors[p + 2] = botB;
        p += 3;

        // V4: T1
        positions[p] = x1;
        positions[p + 1] = y1;
        positions[p + 2] = z1;
        normals[p] = 0;
        normals[p + 1] = 1;
        normals[p + 2] = 0;
        colors[p] = topR;
        colors[p + 1] = topG;
        colors[p + 2] = topB;
        p += 3;

        // V5: R1
        positions[p] = x1 + wx1;
        positions[p + 1] = y1Bot;
        positions[p + 2] = z1 + wz1;
        normals[p] = rnx1;
        normals[p + 1] = bny;
        normals[p + 2] = rnz1;
        colors[p] = botR;
        colors[p + 1] = botG;
        colors[p + 2] = botB;

        vIdx += 6;

        // Outward CCW triangles: Left quad (L0, T0, L1), (T0, T1, L1); Right quad (T0, R0, T1), (R0, R1, T1)
        indices[iOff++] = baseV;
        indices[iOff++] = baseV + 1;
        indices[iOff++] = baseV + 3;
        indices[iOff++] = baseV + 1;
        indices[iOff++] = baseV + 4;
        indices[iOff++] = baseV + 3;

        indices[iOff++] = baseV + 1;
        indices[iOff++] = baseV + 2;
        indices[iOff++] = baseV + 4;
        indices[iOff++] = baseV + 2;
        indices[iOff++] = baseV + 5;
        indices[iOff++] = baseV + 4;
      }

      layerRanges.push({
        startDraw,
        drawCount: iOff - startDraw,
        startSeg,
        segCount: segCursor - startSeg,
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));

    renderObj = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: colorScheme === 'realistic' ? 0.28 : 0.34,
        metalness: colorScheme === 'realistic' ? 0.04 : 0.05,
        side: THREE.DoubleSide,
      }),
    );
  } else {
    // Fallback for huge files (>280k segments): Directional-shaded lines with linear color space
    const positions = new Float32Array(totalSegs * 6);
    const colors = new Float32Array(totalSegs * 6);
    let pOff = 0;
    let cOff = 0;
    let vertexCursor = 0;
    let segCursor = 0;

    for (let i = 0; i < total; i++) {
      const layer = gcodeParsed.layers[i];
      const roles = gcodeParsed.layerRoleIds?.[i];
      const tools = gcodeParsed.layerToolIds?.[i];
      const speeds = gcodeParsed.layerSpeeds?.[i];
      const flows = gcodeParsed.layerFlows?.[i];
      const temps = gcodeParsed.layerTemps?.[i];
      const fans = gcodeParsed.layerFans?.[i];
      const layerSegs = layer.length / 6;
      const startDraw = vertexCursor;
      const startSeg = segCursor;
      const layerMod = (i & 1) === 0 ? 1.0 : 0.9;

      for (let s = 0; s < layerSegs; s++) {
        const roleId = roles ? roles[s] : GCODE_OTHER_ROLE_ID;
        if (hiddenSet.size > 0 && hiddenSet.has(roleId)) continue;
        const b = s * 6;
        const x0 = layer[b] + ox;
        const y0 = layer[b + 2];
        const z0 = -(layer[b + 1] + oz);
        const x1 = layer[b + 3] + ox;
        const y1 = layer[b + 5];
        const z1 = -(layer[b + 4] + oz);

        positions[pOff++] = x0;
        positions[pOff++] = y0;
        positions[pOff++] = z0;
        positions[pOff++] = x1;
        positions[pOff++] = y1;
        positions[pOff++] = z1;

        segEnds[segCursor * 3] = x1;
        segEnds[segCursor * 3 + 1] = y1;
        segEnds[segCursor * 3 + 2] = z1;
        segCursor++;

        const dx = x1 - x0;
        const dz = z1 - z0;
        const len2d = Math.hypot(dx, dz);
        const sx = len2d > 1e-5 ? -dz / len2d : 1;
        const sz = len2d > 1e-5 ? dx / len2d : 0;
        // Pseudo directional shading against key light (0.48, 0.72, 0.50)
        const ndotl = Math.abs(sx * 0.48 + sz * 0.5);
        const shade = (0.64 + 0.36 * ndotl) * layerMod;

        const rgb = resolveSegmentRgb(
          roleId,
          speeds ? speeds[s] : 80,
          i,
          tools ? tools[s] : 0,
          flows ? flows[s] : 8,
          temps ? temps[s] : 210,
          fans ? fans[s] : 0,
        );

        const lr = srgbToLinear(rgb[0]) * shade;
        const lg = srgbToLinear(rgb[1]) * shade;
        const lb = srgbToLinear(rgb[2]) * shade;

        colors[cOff++] = lr;
        colors[cOff++] = lg;
        colors[cOff++] = lb;
        colors[cOff++] = lr;
        colors[cOff++] = lg;
        colors[cOff++] = lb;
        vertexCursor += 2;
      }
      layerRanges.push({
        startDraw,
        drawCount: vertexCursor - startDraw,
        startSeg,
        segCount: segCursor - startSeg,
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    renderObj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true }));
  }

  const nozzleMesh = new THREE.Mesh(
    new THREE.ConeGeometry(2.4, 9.5, 16),
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x92400e,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.78,
    }),
  );
  nozzleMesh.rotation.x = Math.PI;
  nozzleMesh.visible = false;
  return { renderObj, isMesh: useMesh, nozzleMesh, segEnds, layerRanges };
}
