/**
 * Procedural Low-Waste Calibration STL Generator (~5–6g per test, ~22g full suite).
 * Generates watertight binary STL files directly in the browser — zero external asset fetches,
 * compatible with every FDM brand (Anycubic Kobra X, Elegoo Centauri Carbon, Bambu, Prusa, etc.).
 */

export type LowWasteCalibrationTestId =
  | 'temp_stringing_dual'
  | 'top_flow_9tile'
  | 'retract_pa_corner'
  | 'mini_aio_vfa';

export interface CalibrationTestSpec {
  id: LowWasteCalibrationTestId;
  titleVi: string;
  titleEn: string;
  badgeVi: string;
  badgeEn: string;
  estGrams: number;
  estMinutes: number;
  descVi: string;
  descEn: string;
  inspectGuideVi: string;
  inspectGuideEn: string;
  /** Target winning fields this test tunes */
  tunesFields: Array<
    | 'optimalNozzleTemp'
    | 'optimalFlowRatio'
    | 'optimalTopFlowRatio'
    | 'optimalPaK'
    | 'optimalRetractLen'
    | 'optimalRetractSpeed'
    | 'optimalOuterSpeed'
    | 'optimalOuterAccel'
    | 'optimalJerk'
  >;
}

export const LOW_WASTE_CALIBRATION_TESTS: CalibrationTestSpec[] = [
  {
    id: 'temp_stringing_dual',
    titleVi: 'Tháp Nhiệt & Chống Tơ Mini',
    titleEn: 'Mini Temp & Stringing Dual Tower',
    badgeVi: '~5.5g · 14 phút',
    badgeEn: '~5.5g · 14 min',
    estGrams: 5.5,
    estMinutes: 14,
    descVi:
      '2 trụ cầu nối siêu gọn (44×14×26mm) kiểm tra đồng thời độ bóng bề mặt, cầu nối (bridge) và tơ nhện giữa 2 trụ.',
    descEn:
      'Compact twin-pillar bridge tower (44×14×26mm) testing gloss, bridging, and inter-pillar stringing simultaneously.',
    inspectGuideVi:
      'Chụp ảnh góc ngang giữa 2 trụ: chọn mức nhiệt không còn tơ mảnh, cầu nối thẳng và bề mặt bóng mịn đều.',
    inspectGuideEn:
      'Photograph the gap between pillars: pick the temperature with zero wisps, flat bridges, and even sheen.',
    tunesFields: ['optimalNozzleTemp', 'optimalRetractLen'],
  },
  {
    id: 'top_flow_9tile',
    titleVi: 'Bảng 9 Ô Lưu Lượng Mặt Trên (0.80 → 1.20)',
    titleEn: '9-Tile Top Surface Flow Sweep (0.80 → 1.20)',
    badgeVi: '~6.0g · 16 phút',
    badgeEn: '~6.0g · 16 min',
    estGrams: 6.0,
    estMinutes: 16,
    descVi:
      '9 miếng mỏng 22×22×2.6mm xếp lưới 3×3 với lưu lượng mặt trên tăng dần 0.80, 0.85, 0.90, 0.95, 1.00, 1.05, 1.10, 1.15, 1.20 trong 1 lần in duy nhất.',
    descEn:
      '9 thin 22×22×2.6mm tiles in a 3×3 grid sweeping top_surface_flow_ratio from 0.80 to 1.20 in a single 16-min print.',
    inspectGuideVi:
      'Sờ tay & chụp ảnh nghiêng dưới ánh đèn: chọn ô láng mịn như kính, không có khe hở (thiếu nhựa) và không có gờ nổi (thừa nhựa).',
    inspectGuideEn:
      'Inspect under angled light: pick the glass-smooth tile with neither micro-gaps (under-extrusion) nor raised ridges (over-extrusion).',
    tunesFields: ['optimalTopFlowRatio', 'optimalFlowRatio'],
  },
  {
    id: 'retract_pa_corner',
    titleVi: 'Góc Sắc PA & Cặp Nón Rút Nhựa',
    titleEn: 'PA Sharp Corner & Retraction Cones',
    badgeVi: '~4.5g · 11 phút',
    badgeEn: '~4.5g · 11 min',
    estGrams: 4.5,
    estMinutes: 11,
    descVi:
      'Khối chữ V góc sắc 90°/60° kết hợp 2 chóp rút nhựa trên cùng 1 đế mỏng (46×24mm) để chốt PA K-Factor & Retraction.',
    descEn:
      'Sharp 90°/60° chevron paired with twin retraction cones on one thin base (46×24mm) to lock in PA K-factor & Retraction.',
    inspectGuideVi:
      'Kiểm tra cạnh góc 90° không bị phình tròn hay lõm khuyết, và khoảng trống giữa 2 chóp sạch hoàn toàn không tơ.',
    inspectGuideEn:
      'Check 90° corners for crisp edges (no bulging/gaps) and verify zero stringing between the two cones.',
    tunesFields: ['optimalPaK', 'optimalRetractLen', 'optimalRetractSpeed'],
  },
  {
    id: 'mini_aio_vfa',
    titleVi: 'Mẫu Kiểm Chứng Mini AIO (VFA + Gầm 45–65°)',
    titleEn: 'Mini All-in-One Verification (VFA + 45–65°)',
    badgeVi: '~6.0g · 15 phút',
    badgeEn: '~6.0g · 15 min',
    estGrams: 6.0,
    estMinutes: 15,
    descVi:
      'Mẫu xác thực cuối cùng (48×28×14mm) gồm vách phẳng soi vân rung VFA, dốc gầm 45°/55°/65° và khe dung sai 0.2mm.',
    descEn:
      'Final verification piece (48×28×14mm) with VFA flat wall, 45°/55°/65° overhang ramp, and 0.2mm tolerance slot.',
    inspectGuideVi:
      'Soi ánh sáng xiên vào vách phẳng để kiểm tra vân rung VFA; nếu sạch vân & gầm mịn, chốt tốc độ / gia tốc trần cho máy.',
    inspectGuideEn:
      'Shine raking light across the flat wall to inspect VFA ripples; once clean, lock in outer speed, accel, and jerk.',
    tunesFields: ['optimalOuterSpeed', 'optimalOuterAccel', 'optimalJerk'],
  },
];

export const TOP_FLOW_TILE_RATIOS = [0.8, 0.85, 0.9, 0.95, 1.0, 1.05, 1.1, 1.15, 1.2] as const;

type Tri = [[number, number, number], [number, number, number], [number, number, number]];

function pushBox(tris: Tri[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
  // Bottom (-Z)
  tris.push([
    [x0, y0, z0],
    [x1, y1, z0],
    [x1, y0, z0],
  ]);
  tris.push([
    [x0, y0, z0],
    [x0, y1, z0],
    [x1, y1, z0],
  ]);
  // Top (+Z)
  tris.push([
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
  ]);
  tris.push([
    [x0, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ]);
  // Front (-Y)
  tris.push([
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y0, z1],
  ]);
  tris.push([
    [x0, y0, z0],
    [x1, y0, z1],
    [x0, y0, z1],
  ]);
  // Back (+Y)
  tris.push([
    [x0, y1, z0],
    [x1, y1, z1],
    [x1, y1, z0],
  ]);
  tris.push([
    [x0, y1, z0],
    [x0, y1, z1],
    [x1, y1, z1],
  ]);
  // Left (-X)
  tris.push([
    [x0, y0, z0],
    [x0, y0, z1],
    [x0, y1, z1],
  ]);
  tris.push([
    [x0, y0, z0],
    [x0, y1, z1],
    [x0, y1, z0],
  ]);
  // Right (+X)
  tris.push([
    [x1, y0, z0],
    [x1, y1, z1],
    [x1, y0, z1],
  ]);
  tris.push([
    [x1, y0, z0],
    [x1, y1, z0],
    [x1, y1, z1],
  ]);
}

function pushTruncatedCone(
  tris: Tri[],
  cx: number,
  cy: number,
  z0: number,
  z1: number,
  r0: number,
  r1: number,
  segs = 18,
): void {
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const b0: [number, number, number] = [cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0, z0];
    const b1: [number, number, number] = [cx + Math.cos(a1) * r0, cy + Math.sin(a1) * r0, z0];
    const t0: [number, number, number] = [cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1, z1];
    const t1: [number, number, number] = [cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1, z1];
    // Side
    tris.push([b0, b1, t1]);
    tris.push([b0, t1, t0]);
    // Bottom cap
    tris.push([[cx, cy, z0], b1, b0]);
    // Top cap
    tris.push([[cx, cy, z1], t0, t1]);
  }
}

function encodeTrianglesToBinaryStl(tris: Tri[], headerLabel: string): Uint8Array {
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const hdr = `Badee Calibration STL: ${headerLabel}`.slice(0, 79);
  for (let i = 0; i < hdr.length; i++) bytes[i] = hdr.charCodeAt(i);
  view.setUint32(80, tris.length, true);

  let offset = 84;
  for (const [a, b, c] of tris) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);
    view.setFloat32(offset + 12, a[0], true);
    view.setFloat32(offset + 16, a[1], true);
    view.setFloat32(offset + 20, a[2], true);
    view.setFloat32(offset + 24, b[0], true);
    view.setFloat32(offset + 28, b[1], true);
    view.setFloat32(offset + 32, b[2], true);
    view.setFloat32(offset + 36, c[0], true);
    view.setFloat32(offset + 40, c[1], true);
    view.setFloat32(offset + 44, c[2], true);
    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }
  return bytes;
}

export interface GeneratedCalibrationPayload {
  files: Array<{ filename: string; bytes: Uint8Array }>;
  objectOverrides?: Record<string, Record<string, string | number | boolean>>;
  summaryParams: Record<string, unknown>;
}

/**
 * Generates compact binary STL payload(s) for any of the 4 low-waste calibration tests.
 */
export function generateCalibrationPayload(
  testId: LowWasteCalibrationTestId,
  materialCode: string,
): GeneratedCalibrationPayload {
  if (testId === 'temp_stringing_dual') {
    const tris: Tri[] = [];
    // Thin base: 44 x 14 x 1.6mm
    pushBox(tris, -22, -7, 0, 22, 7, 1.6);
    // Left & right pillars: 8 x 8 x 24mm
    pushBox(tris, -20, -4, 1.6, -12, 4, 25.6);
    pushBox(tris, 12, -4, 1.6, 20, 4, 25.6);
    // 4 bridge rungs at Z=7.6, 13.6, 19.6, 24.4 (each 1.2mm thick x 4mm deep)
    for (const z of [7.6, 13.6, 19.6, 24.4]) {
      pushBox(tris, -12, -2, z, 12, 2, z + 1.2);
    }
    // Small front overhang nibs on left pillar
    pushBox(tris, -18, 4, 10, -14, 7.5, 11.6);
    pushBox(tris, 14, 4, 16, 18, 7.5, 17.6);
    const filename = `calib_temp_stringing_${materialCode.toLowerCase()}.stl`;
    return {
      files: [{ filename, bytes: encodeTrianglesToBinaryStl(tris, testId) }],
      summaryParams: {
        testType: testId,
        materialCode,
        dimensionsMm: '44x14x25.6',
        estGrams: 5.5,
      },
    };
  }

  if (testId === 'top_flow_9tile') {
    // 9 individual 22x22x2.6mm tiles so OrcaSlicer can apply per-object top_surface_flow_ratio!
    const files: Array<{ filename: string; bytes: Uint8Array }> = [];
    const objectOverrides: Record<string, Record<string, string | number | boolean>> = {};
    TOP_FLOW_TILE_RATIOS.forEach((ratio, idx) => {
      const tris: Tri[] = [];
      // Main tile body: 22 x 22 x 2.6mm
      pushBox(tris, 0, 0, 0, 22, 22, 2.6);
      // Small tactile index notch on front edge (1..9 notches width indicator)
      const notchW = 1.6 + idx * 1.4;
      pushBox(tris, 2, -1.6, 0, 2 + notchW, 0, 1.4);
      const label = ratio.toFixed(2).replace('.', '_');
      const filename = `flow_tile_${idx + 1}_${label}.stl`;
      files.push({ filename, bytes: encodeTrianglesToBinaryStl(tris, `flow_${label}`) });
      objectOverrides[filename] = {
        top_surface_flow_ratio: ratio,
        filament_flow_ratio: ratio,
      };
    });
    return {
      files,
      objectOverrides,
      summaryParams: {
        testType: testId,
        materialCode,
        tiles: [...TOP_FLOW_TILE_RATIOS],
        tileSizeMm: '22x22x2.6',
        estGrams: 6.0,
      },
    };
  }

  if (testId === 'retract_pa_corner') {
    const tris: Tri[] = [];
    // Thin base 46 x 24 x 1.2mm
    pushBox(tris, -23, -12, 0, 23, 12, 1.2);
    // Sharp 90-deg PA L-wall on back half (Z=1.2..13.2mm, wall thickness 2.4mm)
    pushBox(tris, -20, 4, 1.2, 18, 6.4, 13.2);
    pushBox(tris, -20, -6, 1.2, -17.6, 6.4, 13.2);
    pushBox(tris, 15.6, -4, 1.2, 18, 6.4, 13.2);
    // Twin retraction cones on front half (28mm apart, Z=1.2..19.2mm)
    pushTruncatedCone(tris, -10, -5, 1.2, 19.2, 3.6, 0.8, 18);
    pushTruncatedCone(tris, 10, -5, 1.2, 19.2, 3.6, 0.8, 18);
    const filename = `calib_retract_pa_${materialCode.toLowerCase()}.stl`;
    return {
      files: [{ filename, bytes: encodeTrianglesToBinaryStl(tris, testId) }],
      summaryParams: {
        testType: testId,
        materialCode,
        dimensionsMm: '46x24x19.2',
        estGrams: 4.5,
      },
    };
  }

  // mini_aio_vfa: 48 x 28 x 14mm verification block
  const tris: Tri[] = [];
  // Base 48 x 28 x 2.0mm
  pushBox(tris, -24, -14, 0, 24, 14, 2.0);
  // Long flat VFA inspection wall on back (44mm wide x 3mm thick x 12mm tall)
  pushBox(tris, -22, 8, 2.0, 22, 11, 14.0);
  // Stepped overhang test stairs (3 levels simulating 45/55/65 deg inspection)
  pushBox(tris, -20, -10, 2.0, -8, 2, 6.0);
  pushBox(tris, -20, -10, 6.0, -5, 2, 10.0);
  pushBox(tris, -20, -10, 10.0, -1, 2, 13.6);
  // Tolerance slot blocks (0.2mm / 0.3mm gap check)
  pushBox(tris, 6, -10, 2.0, 14, 2, 10.0);
  pushBox(tris, 14.25, -10, 2.0, 21, 2, 10.0);
  const filename = `calib_mini_aio_vfa_${materialCode.toLowerCase()}.stl`;
  return {
    files: [{ filename, bytes: encodeTrianglesToBinaryStl(tris, testId) }],
    summaryParams: {
      testType: testId,
      materialCode,
      dimensionsMm: '48x28x14',
      estGrams: 6.0,
    },
  };
}
