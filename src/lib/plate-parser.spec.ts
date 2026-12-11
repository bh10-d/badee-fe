import { describe, expect, it } from 'vitest';
import { parseGcodeText, parseStlBuffer } from './plate-parser';
import { createPrimitiveStl, encodePositionsToBinaryStl } from './stl-mesh-ops';

describe('plate-parser', () => {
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
});
