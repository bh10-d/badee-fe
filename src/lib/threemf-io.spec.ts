import { describe, expect, it } from 'vitest';
import { createPrimitiveStl, encodePositionsToBinaryStl } from './stl-mesh-ops';
import {
  decodeTrianglePaintHex,
  encodeTrianglePaintHex,
  exportProjectTo3mf,
  parseObjToStlBytes,
  readZipEntries,
} from './threemf-io';

describe('threemf-io', () => {
  it('round-trips BambuStudio paint_color hex nibbles for states 0..16', () => {
    expect(encodeTrianglePaintHex(0)).toBe('');
    expect(decodeTrianglePaintHex('')).toBe(0);
    expect(encodeTrianglePaintHex(1)).toBe('4');
    expect(encodeTrianglePaintHex(2)).toBe('8');
    expect(encodeTrianglePaintHex(3)).toBe('0C');

    for (let state = 1; state <= 16; state++) {
      const encoded = encodeTrianglePaintHex(state);
      expect(encoded.length).toBeGreaterThan(0);
      expect(decodeTrianglePaintHex(encoded)).toBe(state);
    }
  });

  it('converts Wavefront OBJ quads and triangles into valid binary STL bytes', () => {
    const obj = `
      # Simple quad + triangle
      v 0 0 0
      v 10 0 0
      v 10 10 0
      v 0 10 0
      v 5 5 10
      f 1 2 3 4
      f 1/1/1 2/2/2 5/3/3
    `;
    const stl = parseObjToStlBytes(obj, 'pyramid.obj');
    // 1 quad -> 2 triangles + 1 triangle = 3 triangles total
    const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
    expect(view.getUint32(80, true)).toBe(3);
    expect(stl.byteLength).toBe(84 + 3 * 50);
  });

  it('rejects empty OBJ without faces', () => {
    expect(() => parseObjToStlBytes('v 0 0 0\nv 1 1 1\n', 'empty.obj')).toThrow(/no valid faces/i);
  });

  it('exports multi-color BambuStudio-compatible 3MF archive with paint_color and layer_ranges', async () => {
    const cubePos = createPrimitiveStl('cube', 20);
    const cubeBytes = new Uint8Array(encodePositionsToBinaryStl(cubePos));

    const archive = await exportProjectTo3mf({
      parts: [
        {
          filename: 'body.stl',
          stlBytes: cubeBytes,
          objectGroupId: 'grp-1',
          groupName: 'TwoColorCube',
          role: 'normal',
          extruder: 1,
          placement: { x: 0, y: 0, z: 0 },
          paintColor: { 0: 2, 1: 4 },
          paintSupport: { 2: 1 },
          layerRanges: [{ id: 'lr1', minZ: 5, maxZ: 15, extruder: 2, overrides: { layer_height: 0.12 } }],
        },
        {
          filename: 'cap.stl',
          stlBytes: cubeBytes,
          objectGroupId: 'grp-1',
          groupName: 'TwoColorCube',
          role: 'normal',
          extruder: 2,
        },
      ],
      filaments: [
        { id: 1, material: 'PLA', colorHex: '#111111', nozzleTemp: 220, bedTemp: 60 },
        { id: 2, material: 'PLA', colorHex: '#F97316', nozzleTemp: 220, bedTemp: 60 },
      ],
      buildVolumeMm: { x: 256, y: 256, z: 256 },
      plateName: 'Plate 1',
    });

    const entries = await readZipEntries(archive);
    expect(entries.has('[Content_Types].xml')).toBe(true);
    expect(entries.has('_rels/.rels')).toBe(true);
    expect(entries.has('3D/3dmodel.model')).toBe(true);
    expect(entries.has('Metadata/model_settings.config')).toBe(true);
    expect(entries.has('Metadata/project_settings.config')).toBe(true);

    const dec = new TextDecoder();
    const modelXml = dec.decode(entries.get('3D/3dmodel.model'));
    expect(modelXml).toContain('BambuStudio:3mfVersion');
    expect(modelXml).toContain('paint_color="8"');
    expect(modelXml).toContain('paint_color="1C"');
    expect(modelXml).toContain('paint_supports="4"');

    const modelSettings = dec.decode(entries.get('Metadata/model_settings.config'));
    expect(modelSettings).toContain('key="extruder" value="2"');
    // Must NEVER nest <layer_range> inside model_settings.config (leaks onto entire object in OrcaSlicer!)
    expect(modelSettings).not.toContain('<layer_range');

    expect(entries.has('Metadata/layer_config_ranges.xml')).toBe(true);
    const rangeXml = dec.decode(entries.get('Metadata/layer_config_ranges.xml'));
    expect(rangeXml).toContain('<range min_z="5.000" max_z="15.000">');
    expect(rangeXml).toContain('<option opt_key="layer_height">0.12</option>');

    const projSettings = JSON.parse(dec.decode(entries.get('Metadata/project_settings.config')));
    expect(projSettings.filament_colour).toEqual(['#111111', '#F97316']);
    expect(projSettings.printable_height).toBe('256');
  });
});
