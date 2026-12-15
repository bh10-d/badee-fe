import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrimitiveStl, encodePositionsToBinaryStl } from './stl-mesh-ops';
import {
  decodeTrianglePaintHex,
  encodeTrianglePaintHex,
  exportProjectTo3mf,
  import3mfProject,
  parseObjToStlBytes,
  readZipEntries,
  writeZipEntries,
} from './threemf-io';

interface MockXmlEl {
  tagName: string;
  attrs: Record<string, string>;
  children: MockXmlEl[];
  text: string;
  getAttribute(name: string): string | null;
  getElementsByTagName(name: string): MockXmlEl[];
  readonly textContent: string;
}

function createMockXmlEl(tagName: string, attrs: Record<string, string>): MockXmlEl {
  return {
    tagName,
    attrs,
    children: [],
    text: '',
    getAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
    },
    getElementsByTagName(name: string) {
      const out: MockXmlEl[] = [];
      const visit = (node: MockXmlEl) => {
        for (const c of node.children) {
          if (c.tagName === name) out.push(c);
          visit(c);
        }
      };
      visit(this);
      return out;
    },
    get textContent() {
      return this.text + this.children.map((c) => c.textContent).join('');
    },
  };
}

function parseTestXml(xml: string): MockXmlEl {
  const cleaned = xml.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const root = createMockXmlEl('#document', {});
  const stack: MockXmlEl[] = [root];
  const tokenRe = /<(\/)?([A-Za-z0-9_:-]+)([^>]*?)(\/)?>|([^<]+)/g;
  for (const m of cleaned.matchAll(tokenRe)) {
    const [, isClose, tag, attrStr, selfClose, text] = m;
    if (text) {
      stack[stack.length - 1].text += text;
      continue;
    }
    if (isClose) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const am of (attrStr ?? '').matchAll(/([A-Za-z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs[am[1]] = am[2] ?? am[3] ?? '';
    }
    const el = createMockXmlEl(tag, attrs);
    stack[stack.length - 1].children.push(el);
    if (!selfClose) stack.push(el);
  }
  return root;
}

const origDomParser = globalThis.DOMParser;

beforeAll(() => {
  if (typeof globalThis.DOMParser === 'undefined') {
    (globalThis as unknown as { DOMParser: unknown }).DOMParser = class {
      parseFromString(str: string) {
        return parseTestXml(str);
      }
    };
  }
});

afterAll(() => {
  (globalThis as unknown as { DOMParser: unknown }).DOMParser = origDomParser;
});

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

  const buildCubeModelXml = (item1Tx: string, item2Tx: string) => `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <resources>
    <object id="1" type="model">
      <mesh>
        <vertices>
          <vertex x="0" y="0" z="0"/><vertex x="10" y="0" z="0"/>
          <vertex x="10" y="10" z="0"/><vertex x="0" y="10" z="0"/>
          <vertex x="0" y="0" z="10"/><vertex x="10" y="0" z="10"/>
          <vertex x="10" y="10" z="10"/><vertex x="0" y="10" z="10"/>
        </vertices>
        <triangles>
          <triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="3" v3="2"/>
          <triangle v1="4" v2="5" v3="6"/><triangle v1="4" v2="6" v3="7"/>
          <triangle v1="0" v2="1" v3="5"/><triangle v1="0" v2="5" v3="4"/>
          <triangle v1="1" v2="2" v3="6"/><triangle v1="1" v2="6" v3="5"/>
          <triangle v1="2" v2="3" v3="7"/><triangle v1="2" v2="7" v3="6"/>
          <triangle v1="3" v2="0" v3="4"/><triangle v1="3" v2="4" v3="7"/>
        </triangles>
      </mesh>
    </object>
    <object id="2" type="model">
      <mesh>
        <vertices>
          <vertex x="0" y="0" z="0"/><vertex x="20" y="0" z="0"/>
          <vertex x="20" y="10" z="0"/><vertex x="0" y="10" z="0"/>
          <vertex x="0" y="0" z="10"/><vertex x="20" y="0" z="10"/>
          <vertex x="20" y="10" z="10"/><vertex x="0" y="10" z="10"/>
        </vertices>
        <triangles>
          <triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="3" v3="2"/>
          <triangle v1="4" v2="5" v3="6"/><triangle v1="4" v2="6" v3="7"/>
          <triangle v1="0" v2="1" v3="5"/><triangle v1="0" v2="5" v3="4"/>
          <triangle v1="1" v2="2" v3="6"/><triangle v1="1" v2="6" v3="5"/>
          <triangle v1="2" v2="3" v3="7"/><triangle v1="2" v2="7" v3="6"/>
          <triangle v1="3" v2="0" v3="4"/><triangle v1="3" v2="4" v3="7"/>
        </triangles>
      </mesh>
    </object>
  </resources>
  <build>
    <item objectid="1" transform="${item1Tx}"/>
    <item objectid="2" transform="${item2Tx}"/>
  </build>
</model>`;

  it('parses multi-plate <plate> assignments and normalizes plate-local placements', async () => {
    const modelXml = buildCubeModelXml(
      '1 0 0 0 1 0 0 0 1 123 123 0',
      '0 1 0 -1 0 0 0 0 1 425 118 0',
    );
    const modelSettings = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <object id="1"><metadata key="name" value="Cube Plate 1"/></object>
  <object id="2"><metadata key="name" value="Bar Plate 2"/></object>
  <plate>
    <metadata key="plater_id" value="1"/>
    <model_instance><metadata key="object_id" value="1"/></model_instance>
  </plate>
  <plate>
    <metadata key="plater_id" value="2"/>
    <metadata key="plater_name" value="Lid Plate"/>
    <model_instance><metadata key="object_id" value="2"/></model_instance>
  </plate>
</config>`;
    const archive = await writeZipEntries([
      { name: '3D/3dmodel.model', data: modelXml },
      { name: 'Metadata/model_settings.config', data: modelSettings },
    ]);

    const imported = await import3mfProject(archive, 'multiplate.3mf', { x: 128, y: 128 });
    expect(imported.plates).toHaveLength(2);
    expect(imported.parts).toHaveLength(2);

    const p1 = imported.parts[0];
    const p2 = imported.parts[1];
    expect(p1.plateIndex).toBe(1);
    expect(p2.plateIndex).toBe(2);
    expect(p2.plateName).toBe('Lid Plate');
    // Both single-item plates normalize their object's XY center around (0, 0)
    expect(Math.abs(p1.placement?.x ?? 99)).toBeLessThan(0.5);
    expect(Math.abs(p1.placement?.y ?? 99)).toBeLessThan(0.5);
    expect(Math.abs(p2.placement?.x ?? 99)).toBeLessThan(0.5);
    expect(Math.abs(p2.placement?.y ?? 99)).toBeLessThan(0.5);
  });

  it('falls back to spatial clustering when <plate> metadata is absent', async () => {
    const modelXml = buildCubeModelXml(
      '1 0 0 0 1 0 0 0 1 123 123 0',
      '1 0 0 0 1 0 0 0 1 400 123 0',
    );
    const archive = await writeZipEntries([{ name: '3D/3dmodel.model', data: modelXml }]);

    const imported = await import3mfProject(archive, 'spatial.3mf', { x: 128, y: 128 });
    expect(imported.plates).toHaveLength(2);
    expect(imported.parts[0].plateIndex).toBe(1);
    expect(imported.parts[1].plateIndex).toBe(2);
    expect(Math.abs(imported.parts[0].placement?.x ?? 99)).toBeLessThan(0.5);
    expect(Math.abs(imported.parts[1].placement?.x ?? 99)).toBeLessThan(0.5);
  });

  it('parses per-plate filament_ids and wipe_tower_x/y coordinates for multi-color Prime Tower', async () => {
    const modelXml = buildCubeModelXml(
      '1 0 0 0 1 0 0 0 1 123 123 0',
      '1 0 0 0 1 0 0 0 1 400 123 0',
    );
    const modelSettings = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <plate>
    <metadata key="plater_id" value="1"/>
    <model_instance><metadata key="object_id" value="1"/></model_instance>
  </plate>
  <plate>
    <metadata key="plater_id" value="2"/>
    <metadata key="wipe_tower_x" value="28"/>
    <metadata key="wipe_tower_y" value="210"/>
    <model_instance><metadata key="object_id" value="2"/></model_instance>
  </plate>
</config>`;
    const plate2Json = JSON.stringify({
      plate_name: 'Lid Multi',
      filament_ids: [0, 2],
    });
    const archive = await writeZipEntries([
      { name: '3D/3dmodel.model', data: modelXml },
      { name: 'Metadata/model_settings.config', data: modelSettings },
      { name: 'Metadata/plate_2.json', data: plate2Json },
    ]);

    const imported = await import3mfProject(archive, 'primetower.3mf', { x: 128, y: 128 });
    expect(imported.plates).toHaveLength(2);
    expect(imported.plates[0].filamentIds).toBeUndefined();
    expect(imported.plates[1].filamentIds).toEqual([1, 3]);
    expect(imported.plates[1].primeTowerPos).toEqual({ x: -100, y: 82 });
  });
});
