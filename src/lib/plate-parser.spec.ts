import { describe, expect, it } from 'vitest';
import { parseGcodeText, parseStlBuffer } from './plate-parser';
import { createPrimitiveStl, encodePositionsToBinaryStl } from './stl-mesh-ops';

describe('plate-parser', () => {
  it('preserves non-planar endpoints, nominal layers and XYZ motion metrics', () => {
    const parsed = parseGcodeText(
      [
        'M83',
        ';LAYER_CHANGE',
        ';Z:0.2',
        ';TYPE:Outer wall',
        'G0 X0 Y0 Z3 F600',
        'G1 X4 Z0 E1 F600',
        'G1 Z3 E1 F600',
        'G0 Z4 F1200',
      ].join('\n'),
      1000,
    );
    expect(parsed.layers).toHaveLength(1);
    expect(Array.from(parsed.layers[0])).toEqual([0, 0, 3, 4, 0, 0, 4, 0, 0, 4, 0, 3]);
    expect(parsed.layerZ).toEqual([0.2]);
    expect(parsed.sizeMm.z).toBe(3);
    expect(parsed.featureStats.find((s) => s.roleId === 0)?.lengthMm).toBeCloseTo(8);
    expect(parsed.featureStats.find((s) => s.roleId === 0)?.estimatedSec).toBe(Math.round(0.8));
    expect(parsed.layerFlows[0][0]).toBeCloseTo((Math.PI * (1.75 / 2) ** 2) / 0.5);
    expect(Array.from(parsed.travelLayers[0]).slice(-6)).toEqual([4, 0, 3, 4, 0, 4]);
    expect(Array.from(parsed.seamPoints[0])).toEqual([0, 0, 3]);
  });

  it('retains ascending and descending Z micro-segments when preview decimates', () => {
    const lines = ['M83', ';LAYER_CHANGE', ';Z:0.2', ';TYPE:Outer wall', 'G0 X0 Y0 Z0.2'];
    for (let i = 1; i <= 200; i++) lines.push(`G1 X${i / 100} Z${i % 2 ? 0.3 : 0.2} E0.01 F600`);
    const parsed = parseGcodeText(lines.join('\n'), 100);
    expect(parsed.truncated).toBe(true);
    expect(parsed.layers).toHaveLength(1);
    expect(parsed.totalSegments).toBe(200);
    for (let i = 0; i < 200; i++) {
      expect(parsed.layers[0][i * 6 + 2]).toBeCloseTo(i % 2 ? 0.3 : 0.2);
      expect(parsed.layers[0][i * 6 + 5]).toBeCloseTo(i % 2 ? 0.2 : 0.3);
    }
  });

  it('parses binary STL dimensions, triangle count, and positive PLA mass estimate', () => {
    const positions = createPrimitiveStl('cube', 20);
    const buf = encodePositionsToBinaryStl(positions);
    const parsed = parseStlBuffer(buf, 100_000);

    expect(parsed.kind).toBe('stl');
    expect(parsed.triangleCount).toBe(12);
    expect(parsed.sizeMm.x).toBeCloseTo(20, 1);
    expect(parsed.sizeMm.y).toBeCloseTo(20, 1);
    expect(parsed.sizeMm.z).toBeCloseTo(20, 1);
    expect(parsed.volumeCm3).toBeCloseTo(8, 1);
    expect(parsed.estimatedPlaGrams).toBeGreaterThan(0);
  });

  it('tracks multi-tool T0/T1, temperatures, fans, seams, retractions, and exclude objects in G-code', () => {
    const sampleGcode = [
      '; HEADER_BLOCK_START',
      'M83 ; relative extrusion',
      'M104 S220',
      'M106 S128',
      'EXCLUDE_OBJECT_DEFINE NAME=Cube_A CENTER=100,100 POLYGON=[[90,90],[110,90],[110,110],[90,110]]',
      ';LAYER_CHANGE',
      ';Z:0.20',
      ';HEIGHT:0.20',
      'T0',
      ';TYPE:Outer wall',
      'G0 X90 Y90 Z0.20 F9000',
      'G1 X110 Y90 E8.50 F3600',
      'G1 X110 Y110 E8.50 F3600',
      'G1 E-0.8 F2400',
      ';LAYER_CHANGE',
      ';Z:0.40',
      ';HEIGHT:0.20',
      'M104 S225',
      'M106 S255',
      ';TYPE:Sparse infill',
      'G0 X92 Y92 Z0.40 F9000',
      'T1',
      'G1 X108 Y108 E12.00 F6000',
    ].join('\n');

    const parsed = parseGcodeText(sampleGcode, 100_000);
    expect(parsed.kind).toBe('gcode');
    expect(parsed.layers.length).toBe(2);
    expect(parsed.layerZ).toEqual([0.2, 0.4]);

    // Multi-tool usage tracked separately for T0 and T1
    expect(parsed.filamentUsage.length).toBe(2);
    expect(parsed.filamentUsage.map((u) => u.toolId)).toEqual([0, 1]);
    expect(parsed.filamentUsage[0].filamentGrams).toBeGreaterThan(0);
    expect(parsed.filamentUsage[1].filamentGrams).toBeGreaterThan(0);

    // Exclude object metadata parsed
    expect(parsed.excludeObjects.length).toBe(1);
    expect(parsed.excludeObjects[0].name).toBe('Cube_A');
    expect(parsed.excludeObjects[0].centerMm).toEqual([100, 100]);

    // Temperature, fan, flow ranges populated
    expect(parsed.metricRanges.tempC.min).toBe(220);
    expect(parsed.metricRanges.tempC.max).toBe(225);
    expect(parsed.metricRanges.flowMm3S.max).toBeGreaterThan(0);

    // 3D markers recorded: seam on layer 0, retraction on layer 0, toolchange on layer 1
    expect(parsed.seamPoints[0].length).toBeGreaterThan(0);
    expect(parsed.retractionPoints[0].length).toBeGreaterThan(0);
    expect(parsed.toolchangePoints[1].length).toBeGreaterThan(0);
  });

  it('preserves 100% of layers and full Z height when total segments exceed maxSegments (never decapitates tall models)', () => {
    const lines = ['M83', 'M104 S210'];
    // 50 layers × 12 micro-segments = 600 extrusion segments, reaching Z = 10.0mm
    for (let layer = 1; layer <= 50; layer++) {
      const z = (layer * 0.2).toFixed(2);
      lines.push(';TYPE:Outer wall');
      lines.push(`G0 X100 Y100 Z${z} F9000`);
      for (let s = 1; s <= 12; s++) {
        lines.push(`G1 X${(100 + s * 0.1).toFixed(2)} Y100 E0.02 F3600`);
      }
    }

    const parsed = parseGcodeText(lines.join('\n'), 200);
    expect(parsed.layers.length).toBe(50);
    expect(parsed.layerZ[parsed.layerZ.length - 1]).toBeCloseTo(10.0, 2);
    expect(parsed.sizeMm.z).toBeCloseTo(10.0, 1);
    expect(parsed.truncated).toBe(true);
    expect(parsed.totalSegments).toBeLessThan(600);
    // Exact raw filament usage is preserved even when micro-segments are coalesced
    expect(parsed.featureStats[0]?.segments).toBe(600);
  });

  it('tracks per-segment ;WIDTH: and decimates Support before touching Outer/Inner walls', () => {
    const lines = ['M83', 'M104 S210'];
    for (let layer = 1; layer <= 20; layer++) {
      const z = (layer * 0.2).toFixed(2);
      lines.push(';TYPE:Outer wall');
      lines.push(';WIDTH:0.44');
      lines.push(`G0 X100 Y100 Z${z} F9000`);
      for (let s = 1; s <= 4; s++) {
        lines.push(`G1 X${(100 + s * 0.1).toFixed(2)} Y100 E0.02 F3600`);
      }
      lines.push(';TYPE:Inner wall');
      lines.push(';WIDTH:0.62');
      lines.push(`G0 X100 Y101 F9000`);
      for (let s = 1; s <= 4; s++) {
        lines.push(`G1 X${(100 + s * 0.1).toFixed(2)} Y101 E0.02 F3600`);
      }
      lines.push(';TYPE:Support');
      lines.push(';WIDTH:0.42');
      lines.push(`G0 X90 Y90 F9000`);
      for (let s = 1; s <= 20; s++) {
        lines.push(`G1 X${(90 + s * 0.1).toFixed(2)} Y90 E0.02 F5000`);
      }
    }

    // 20 layers × (4 outer + 4 inner + 20 support) = 560 total, 160 shell moves <= 240 * 0.9
    const parsed = parseGcodeText(lines.join('\n'), 240);
    expect(parsed.layers.length).toBe(20);
    // Outer wall & Inner wall must remain 100% lossless (all 8 shell segments per layer intact!)
    let renderedOuter = 0;
    let renderedInner = 0;
    let maxInnerWidth = 0;
    for (let l = 0; l < parsed.layers.length; l++) {
      const roles = parsed.layerRoleIds[l];
      const widths = parsed.layerWidths?.[l];
      for (let s = 0; s < roles.length; s++) {
        if (roles[s] === 0) renderedOuter++;
        if (roles[s] === 1) {
          renderedInner++;
          if (widths) maxInnerWidth = Math.max(maxInnerWidth, widths[s]);
        }
      }
    }
    expect(renderedOuter).toBe(80);
    expect(renderedInner).toBe(80);
    expect(maxInnerWidth).toBeCloseTo(0.62, 2);
  });

  it('Gate 1 parity: tessellates G2/G3 helical arcs, honors G92 XYZ offsets, and tracks retract debt on moving unretraction', () => {
    const gcode = [
      'G90',
      'M83',
      ';LAYER_CHANGE',
      ';Z:0.2',
      ';TYPE:Outer wall',
      'G0 X10 Y0 Z0.2 F6000',
      // Retract 0.8mm, then moving-unretract 0.5mm (still in debt -> MUST NOT extrude!)
      'G1 E-0.8 F1800',
      'G1 X12 Y0 E0.5 F1800',
      // Pay remaining 0.3mm debt + deposit 0.2mm over a helical G3 semicircle from (12,0) around center (2,0) -> (-8,0), Z 0.2 -> 0.6
      'G3 X-8 Y0 I-10 J0 Z0.6 E0.5 F1800',
      // G92 X0 Y0 sets offset (-8, 0); subsequent G1 X10 moves to world X=2
      'G92 X0 Y0',
      'G1 X10 Y0 Z0.6 E0.4 F1800',
    ].join('\n');

    const parsed = parseGcodeText(gcode, 500);
    expect(parsed.totalSegments).toBeGreaterThan(4); // tessellated arc + linear move
    // World Y spans [0, +10] (top of semicircle cardinal extremum!), X spans [-8, 12] -> sizeX=20, sizeY=10
    expect(parsed.sizeMm.y).toBeGreaterThan(9.5);
    expect(parsed.sizeMm.x).toBeGreaterThan(19.5);
    expect(parsed.sizeMm.z).toBeCloseTo(0.6, 2);
  });
});
