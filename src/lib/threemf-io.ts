import type { HeightRangeModifier, ProjectFilament } from '../types';

export interface Imported3mfPart {
  filename: string;
  stlBytes: Uint8Array;
  objectGroupId: string | null;
  groupName: string;
  role: 'normal' | 'negative' | 'modifier';
  extruder: number;
  plateIndex: number;
  plateName?: string;
  placement: { x: number; y: number; z: number } | null;
  overrides: Record<string, string | number | boolean>;
  layerRanges: HeightRangeModifier[];
  paintColor: Record<number, number>;
  paintSupport: Record<number, number>;
  paintSeam: Record<number, number>;
}

export interface Imported3mfPlate {
  index: number;
  name: string;
  filamentIds?: number[];
  primeTowerPos?: { x: number; y: number };
}

export interface Imported3mfProject {
  parts: Imported3mfPart[];
  filaments: ProjectFilament[];
  plates: Imported3mfPlate[];
  plateName?: string;
}

// IEEE CRC32 table for pure-JS PKZIP export
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

async function deflateRawBrowser(data: Uint8Array): Promise<{ payload: Uint8Array; method: number }> {
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      const writeP = writer.write(new Uint8Array(data)).then(() => writer.close());
      const reader = cs.readable.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        total += value.byteLength;
      }
      await writeP;
      const out = new Uint8Array(total);
      let off = 0;
      for (const ch of chunks) {
        out.set(ch, off);
        off += ch.byteLength;
      }
      if (out.byteLength < data.byteLength) {
        return { payload: out, method: 8 };
      }
    } catch {
      /* fallback to stored method 0 */
    }
  }
  return { payload: data, method: 0 };
}

async function inflateRawBrowser(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser does not support DecompressionStream for .3mf decompression');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const writeP = writer.write(new Uint8Array(data)).then(() => writer.close());
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await writeP;
  const out = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) {
    out.set(ch, off);
    off += ch.byteLength;
  }
  return out;
}

/** Extracts all files from a PKZIP / .3mf archive into a Map<normalizedPath, Uint8Array>. */
export async function readZipEntries(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8');
  const entries = new Map<string, Uint8Array>();

  // Locate End of Central Directory (EOCD)
  let eocdOffset = -1;
  const minPos = Math.max(0, bytes.byteLength - 65557);
  for (let i = bytes.byteLength - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid .3mf archive: ZIP central directory not found');
  }

  const cdCount = view.getUint16(eocdOffset + 10, true);
  let cdPos = view.getUint32(eocdOffset + 16, true);

  for (let i = 0; i < cdCount && cdPos + 46 <= bytes.byteLength; i++) {
    if (view.getUint32(cdPos, true) !== 0x02014b50) break;
    const method = view.getUint16(cdPos + 10, true);
    const compSize = view.getUint32(cdPos + 20, true);
    const nameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const commentLen = view.getUint16(cdPos + 32, true);
    const localOff = view.getUint32(cdPos + 42, true);
    const name = decoder.decode(bytes.subarray(cdPos + 46, cdPos + 46 + nameLen)).replace(/^\/+/, '');
    cdPos += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    if (localOff + 30 > bytes.byteLength || view.getUint32(localOff, true) !== 0x04034b50) continue;
    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      entries.set(name, new Uint8Array(rawSlice));
    } else if (method === 8) {
      try {
        entries.set(name, await inflateRawBrowser(rawSlice));
      } catch {
        /* ignore corrupt non-essential entry */
      }
    }
  }
  return entries;
}

/** Writes entries into a standard PKZIP archive suitable for BambuStudio / OrcaSlicer `.3mf`. */
export async function writeZipEntries(
  entries: Array<{ name: string; data: Uint8Array | string }>,
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const raw = typeof entry.data === 'string' ? enc.encode(entry.data) : entry.data;
    const { payload, method } = await deflateRawBrowser(raw);
    const crc = crc32(raw);

    const local = new Uint8Array(30);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, method, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, payload.byteLength, true);
    lv.setUint32(22, raw.byteLength, true);
    lv.setUint16(26, nameBytes.byteLength, true);
    localParts.push(local, nameBytes, payload);

    const central = new Uint8Array(46);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, method, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, payload.byteLength, true);
    cv.setUint32(24, raw.byteLength, true);
    cv.setUint16(28, nameBytes.byteLength, true);
    cv.setUint32(42, offset, true);
    centralParts.push(central, nameBytes);

    offset += local.byteLength + nameBytes.byteLength + payload.byteLength;
  }

  let cdSize = 0;
  for (const p of centralParts) cdSize += p.byteLength;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + cdSize + 22;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.byteLength;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.byteLength;
  }
  out.set(eocd, pos);
  return out;
}

/** Converts indexed vertices + triangles into a standard binary STL Uint8Array. */
export function trianglesToBinaryStl(
  vertices: Float32Array | number[],
  triangles: Array<[number, number, number]>,
  headerText = 'Badee 3MF/OBJ Mesh',
): Uint8Array {
  const buf = new ArrayBuffer(84 + triangles.length * 50);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const hdr = new TextEncoder().encode(headerText.slice(0, 79));
  bytes.set(hdr, 0);
  view.setUint32(80, triangles.length, true);

  for (let i = 0; i < triangles.length; i++) {
    const [a, b, c] = triangles[i];
    const ax = vertices[a * 3] ?? 0;
    const ay = vertices[a * 3 + 1] ?? 0;
    const az = vertices[a * 3 + 2] ?? 0;
    const bx = vertices[b * 3] ?? 0;
    const by = vertices[b * 3 + 1] ?? 0;
    const bz = vertices[b * 3 + 2] ?? 0;
    const cx = vertices[c * 3] ?? 0;
    const cy = vertices[c * 3 + 1] ?? 0;
    const cz = vertices[c * 3 + 2] ?? 0;

    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az;
    const vx = cx - ax,
      vy = cy - ay,
      vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;

    const off = 84 + i * 50;
    view.setFloat32(off, nx, true);
    view.setFloat32(off + 4, ny, true);
    view.setFloat32(off + 8, nz, true);
    view.setFloat32(off + 12, ax, true);
    view.setFloat32(off + 16, ay, true);
    view.setFloat32(off + 20, az, true);
    view.setFloat32(off + 24, bx, true);
    view.setFloat32(off + 28, by, true);
    view.setFloat32(off + 32, bz, true);
    view.setFloat32(off + 36, cx, true);
    view.setFloat32(off + 40, cy, true);
    view.setFloat32(off + 44, cz, true);
    view.setUint16(off + 48, 0, true);
  }
  return bytes;
}

/** Parses Wavefront `.obj` text into binary STL bytes (supports quads & n-gon fan triangulation). */
export function parseObjToStlBytes(objText: string, name = 'model.obj'): Uint8Array {
  const verts: number[] = [];
  const tris: Array<[number, number, number]> = [];
  const lines = objText.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      if (parts.length >= 4) {
        verts.push(Number(parts[1]) || 0, Number(parts[2]) || 0, Number(parts[3]) || 0);
      }
    } else if (line.startsWith('f ')) {
      const parts = line.split(/\s+/).slice(1);
      const vCount = verts.length / 3;
      const idxList: number[] = [];
      for (const token of parts) {
        const rawIdx = parseInt(token.split('/')[0], 10);
        if (!Number.isFinite(rawIdx) || rawIdx === 0) continue;
        const resolved = rawIdx > 0 ? rawIdx - 1 : vCount + rawIdx;
        if (resolved >= 0 && resolved < vCount) idxList.push(resolved);
      }
      for (let i = 1; i + 1 < idxList.length; i++) {
        tris.push([idxList[0], idxList[i], idxList[i + 1]]);
      }
    }
  }
  if (tris.length === 0) {
    throw new Error(`OBJ file "${name}" contains no valid faces`);
  }
  return trianglesToBinaryStl(verts, tris, `OBJ:${name}`);
}

/** Decodes BambuStudio/OrcaSlicer `paint_color` / `paint_supports` / `paint_seam` hex string back to solid leaf state (1..16). */
export function decodeTrianglePaintHex(hex?: string | null): number {
  if (!hex) return 0;
  const clean = hex.trim().toUpperCase();
  if (!clean) return 0;
  // Last char is the root nibble (right-to-left encoding per BambuStudio Model.cpp)
  const firstNibble = parseInt(clean[clean.length - 1], 16);
  if (Number.isNaN(firstNibble)) return 0;
  const splitSides = firstNibble & 0b11;
  if (splitSides !== 0) return 0; // subdivided triangle — fall back gracefully
  const hi = (firstNibble >> 2) & 0b11;
  if (hi < 3) return hi;
  if (clean.length < 2) return 0;
  const secondNibble = parseInt(clean[clean.length - 2], 16);
  if (Number.isNaN(secondNibble)) return 0;
  return 3 + secondNibble;
}

export function encodeTrianglePaintHex(state: number): string {
  const s = Math.max(0, Math.min(16, Math.round(Number(state) || 0)));
  if (s === 0) return '';
  if (s === 1) return '4';
  if (s === 2) return '8';
  return `${(s - 3).toString(16).toUpperCase()}C`;
}

function applyTransform3x4(vertices: number[], t: number[]): number[] {
  if (t.length !== 12) return vertices;
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22, tx, ty, tz] = t;
  const out = new Array<number>(vertices.length);
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i];
    const y = vertices[i + 1];
    const z = vertices[i + 2];
    out[i] = m00 * x + m10 * y + m20 * z + tx;
    out[i + 1] = m01 * x + m11 * y + m21 * z + ty;
    out[i + 2] = m02 * x + m12 * y + m22 * z + tz;
  }
  return out;
}

function det3x4(t: number[] | null): number {
  if (!t || t.length !== 12) return 1;
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = t;
  return (
    m00 * (m11 * m22 - m12 * m21) -
    m01 * (m10 * m22 - m12 * m20) +
    m02 * (m10 * m21 - m11 * m20)
  );
}

function computeVertexBounds(vertices: number[]): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i];
    const y = vertices[i + 1];
    const z = vertices[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return Number.isFinite(minX)
    ? { minX, maxX, minY, maxY, minZ, maxZ }
    : { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };
}

interface ParsedMeshObj {
  vertices: number[];
  triangles: Array<[number, number, number]>;
  paintColor: Record<number, number>;
  paintSupport: Record<number, number>;
  paintSeam: Record<number, number>;
  components: Array<{ objectId: string; path: string | null; transform: number[] | null }>;
}

function parseModelXml(xmlText: string): {
  objects: Map<string, ParsedMeshObj>;
  buildItems: Array<{ objectId: string; transform: number[] | null }>;
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const objects = new Map<string, ParsedMeshObj>();

  const objEls = Array.from(doc.getElementsByTagName('object'));
  for (const el of objEls) {
    const id = el.getAttribute('id');
    if (!id) continue;
    const vertices: number[] = [];
    const triangles: Array<[number, number, number]> = [];
    const paintColor: Record<number, number> = {};
    const paintSupport: Record<number, number> = {};
    const paintSeam: Record<number, number> = {};
    const components: ParsedMeshObj['components'] = [];

    const meshEl = el.getElementsByTagName('mesh')[0];
    if (meshEl) {
      const vEls = meshEl.getElementsByTagName('vertex');
      for (let i = 0; i < vEls.length; i++) {
        const v = vEls[i];
        vertices.push(
          parseFloat(v.getAttribute('x') || '0') || 0,
          parseFloat(v.getAttribute('y') || '0') || 0,
          parseFloat(v.getAttribute('z') || '0') || 0,
        );
      }
      const tEls = meshEl.getElementsByTagName('triangle');
      for (let i = 0; i < tEls.length; i++) {
        const t = tEls[i];
        const v1 = parseInt(t.getAttribute('v1') || '0', 10);
        const v2 = parseInt(t.getAttribute('v2') || '0', 10);
        const v3 = parseInt(t.getAttribute('v3') || '0', 10);
        const triIdx = triangles.length;
        triangles.push([v1, v2, v3]);
        const pc = decodeTrianglePaintHex(t.getAttribute('paint_color'));
        if (pc > 0) paintColor[triIdx] = pc;
        const ps = decodeTrianglePaintHex(t.getAttribute('paint_supports'));
        if (ps > 0) paintSupport[triIdx] = ps;
        const pm = decodeTrianglePaintHex(t.getAttribute('paint_seam'));
        if (pm > 0) paintSeam[triIdx] = pm;
      }
    }

    const compEls = el.getElementsByTagName('component');
    for (let i = 0; i < compEls.length; i++) {
      const c = compEls[i];
      const cid = c.getAttribute('objectid');
      if (!cid) continue;
      const cpath = c.getAttribute('p:path') || c.getAttribute('path');
      const tfRaw = c.getAttribute('transform');
      const tf = tfRaw ? tfRaw.trim().split(/\s+/).map(Number) : null;
      components.push({
        objectId: cid,
        path: cpath ? cpath.replace(/^\/+/, '') : null,
        transform: tf && tf.length === 12 ? tf : null,
      });
    }

    objects.set(id, { vertices, triangles, paintColor, paintSupport, paintSeam, components });
  }

  const buildItems: Array<{ objectId: string; transform: number[] | null }> = [];
  const itemEls = doc.getElementsByTagName('item');
  for (let i = 0; i < itemEls.length; i++) {
    const it = itemEls[i];
    const oid = it.getAttribute('objectid');
    if (!oid) continue;
    const tfRaw = it.getAttribute('transform');
    const tf = tfRaw ? tfRaw.trim().split(/\s+/).map(Number) : null;
    buildItems.push({ objectId: oid, transform: tf && tf.length === 12 ? tf : null });
  }

  return { objects, buildItems };
}

/** Imports a BambuStudio / OrcaSlicer / ElegooSlicer / standard `.3mf` file in-browser! */
export async function import3mfProject(
  bytes: Uint8Array,
  sourceFilename: string,
  bedCenterMm: { x: number; y: number } = { x: 128, y: 128 },
): Promise<Imported3mfProject> {
  const entries = await readZipEntries(bytes);
  const decoder = new TextDecoder('utf-8');

  const mainModelEntry =
    entries.get('3D/3dmodel.model') || Array.from(entries.entries()).find(([k]) => /\.model$/i.test(k))?.[1];
  if (!mainModelEntry) {
    throw new Error('Invalid .3mf file: missing 3D/3dmodel.model');
  }

  // Parse project filaments from Metadata/project_settings.config if present
  const filaments: ProjectFilament[] = [];
  const projSettingsRaw = entries.get('Metadata/project_settings.config');
  if (projSettingsRaw) {
    try {
      const cfg = JSON.parse(decoder.decode(projSettingsRaw)) as Record<string, unknown>;
      const colors = Array.isArray(cfg.filament_colour) ? (cfg.filament_colour as string[]) : [];
      const types = Array.isArray(cfg.filament_type) ? (cfg.filament_type as string[]) : [];
      const nozTemps = Array.isArray(cfg.nozzle_temperature) ? (cfg.nozzle_temperature as string[]) : [];
      const bedTemps = Array.isArray(cfg.hot_plate_temp) ? (cfg.hot_plate_temp as string[]) : [];
      const count = Math.max(colors.length, types.length);
      for (let i = 0; i < Math.min(16, count); i++) {
        filaments.push({
          id: i + 1,
          material: String(types[i] || 'PLA').toUpperCase(),
          colorHex: String(colors[i] || '#3B82F6').slice(0, 7),
          nozzleTemp: Number(nozTemps[i]) || 220,
          bedTemp: Number(bedTemps[i]) || 60,
        });
      }
    } catch {
      /* ignore non-JSON project_settings */
    }
  }

  // Parse Metadata/model_settings.config for per-object & per-part extruder, role, name, overrides
  const objMetaMap = new Map<
    string,
    {
      name: string;
      extruder: number;
      parts: Map<
        string,
        {
          name: string;
          role: 'normal' | 'negative' | 'modifier';
          extruder: number;
          overrides: Record<string, string | number | boolean>;
        }
      >;
      layerRanges: HeightRangeModifier[];
    }
  >();
  let plateName: string | undefined;
  const plateQueueByObjectId = new Map<string, Array<{ plateIndex: number; plateName: string }>>();
  const plateNameByIndex = new Map<number, string>();
  const plateFilamentIdsByIndex = new Map<number, number[]>();
  const plateRawTowerPosByIndex = new Map<number, { x: number; y: number }>();

  const modelSettingsRaw = entries.get('Metadata/model_settings.config');
  if (modelSettingsRaw) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(decoder.decode(modelSettingsRaw), 'application/xml');
    const objEls = Array.from(doc.getElementsByTagName('object'));
    for (const oel of objEls) {
      const oid = oel.getAttribute('id');
      if (!oid) continue;
      let oName = sourceFilename.replace(/\.3mf$/i, '');
      let oExt = 1;
      for (const ch of Array.from(oel.children)) {
        if (ch.tagName === 'metadata') {
          const k = ch.getAttribute('key');
          const v = ch.getAttribute('value') || '';
          if (k === 'name' && v) oName = v;
          if (k === 'extruder' && Number(v) >= 1) oExt = Number(v);
        }
      }
      const pMap = new Map<
        string,
        {
          name: string;
          role: 'normal' | 'negative' | 'modifier';
          extruder: number;
          overrides: Record<string, string | number | boolean>;
        }
      >();
      for (const pel of Array.from(oel.getElementsByTagName('part'))) {
        const pid = pel.getAttribute('id');
        if (!pid) continue;
        const subtype = pel.getAttribute('subtype') || 'normal_part';
        const role: 'normal' | 'negative' | 'modifier' =
          subtype === 'negative_part' ? 'negative' : subtype === 'modifier_part' ? 'modifier' : 'normal';
        let pName = `Part_${pid}`;
        let pExt = oExt;
        const overrides: Record<string, string | number | boolean> = {};
        for (const m of Array.from(pel.getElementsByTagName('metadata'))) {
          const k = m.getAttribute('key') || '';
          const v = m.getAttribute('value') || '';
          if (k === 'name' && v) pName = v;
          else if (k === 'extruder' && Number(v) >= 1) pExt = Number(v);
          else if (
            k &&
            k !== 'matrix' &&
            k !== 'source_file' &&
            k !== 'source_object_id' &&
            k !== 'source_volume_id'
          ) {
            overrides[k] = v;
          }
        }
        pMap.set(pid, { name: pName, role, extruder: pExt, overrides });
      }
      const layerRanges: HeightRangeModifier[] = [];
      for (const rel of Array.from(oel.getElementsByTagName('layer_range'))) {
        const minZ = parseFloat(rel.getAttribute('min_z') || '0');
        const maxZ = parseFloat(rel.getAttribute('max_z') || '0');
        if (maxZ > minZ) {
          const rOv: Record<string, string | number | boolean> = {};
          let rExt: number | undefined;
          for (const m of Array.from(rel.getElementsByTagName('metadata'))) {
            const k = m.getAttribute('key') || '';
            const v = m.getAttribute('value') || '';
            if (k === 'extruder' && Number(v) >= 1) rExt = Number(v);
            else if (k) rOv[k] = v;
          }
          layerRanges.push({ minZ, maxZ, ...(rExt ? { extruder: rExt } : {}), overrides: rOv });
        }
      }
      objMetaMap.set(oid, { name: oName, extruder: oExt, parts: pMap, layerRanges });
    }

    const plateEls = Array.from(doc.getElementsByTagName('plate'));
    plateEls.forEach((plateEl, pSeqIdx) => {
      let platerId = pSeqIdx + 1;
      let platerName = '';
      let rawTowerX: number | null = null;
      let rawTowerY: number | null = null;
      for (const ch of Array.from(plateEl.children)) {
        if (ch.tagName === 'metadata') {
          const k = ch.getAttribute('key');
          const v = ch.getAttribute('value') || '';
          if (k === 'plater_id' && Number(v) >= 1) platerId = Math.round(Number(v));
          if (k === 'plater_name' && v) platerName = v;
          if ((k === 'wipe_tower_x' || k === 'prime_tower_x') && Number.isFinite(Number(v))) {
            rawTowerX = Number(v);
          }
          if ((k === 'wipe_tower_y' || k === 'prime_tower_y') && Number.isFinite(Number(v))) {
            rawTowerY = Number(v);
          }
        }
      }
      if (rawTowerX !== null && rawTowerY !== null) {
        plateRawTowerPosByIndex.set(platerId, { x: rawTowerX, y: rawTowerY });
      }
      const resolvedName = platerName || `Plate ${platerId}`;
      if (pSeqIdx === 0 && platerName) plateName = platerName;
      plateNameByIndex.set(platerId, resolvedName);

      for (const instEl of Array.from(plateEl.getElementsByTagName('model_instance'))) {
        let instObjId = '';
        for (const m of Array.from(instEl.getElementsByTagName('metadata'))) {
          if (m.getAttribute('key') === 'object_id' && m.getAttribute('value')) {
            instObjId = m.getAttribute('value')!.trim();
          }
        }
        if (!instObjId) continue;
        const q = plateQueueByObjectId.get(instObjId) ?? [];
        q.push({ plateIndex: platerId, plateName: resolvedName });
        plateQueueByObjectId.set(instObjId, q);
      }
    });
  }

  // Enrich plate names from optional `Metadata/plate_*.json` if present
  for (const [entryPath, entryBytes] of entries.entries()) {
    const match = /^Metadata\/plate_(\d+)\.json$/i.exec(entryPath);
    if (!match) continue;
    const pIdx = Number(match[1]);
    if (!Number.isInteger(pIdx) || pIdx < 1) continue;
    try {
      const pJson = JSON.parse(decoder.decode(entryBytes)) as Record<string, unknown>;
      const jsonName = typeof pJson.plate_name === 'string' ? pJson.plate_name.trim() : '';
      if (jsonName && !plateNameByIndex.has(pIdx)) {
        plateNameByIndex.set(pIdx, jsonName);
      }
      if (Array.isArray(pJson.filament_ids)) {
        const parsedIds = pJson.filament_ids
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id >= 0 && id < 16)
          .map((id) => id + 1);
        if (parsedIds.length > 0) {
          plateFilamentIdsByIndex.set(pIdx, Array.from(new Set(parsedIds)));
        }
      }
    } catch {
      /* ignore non-JSON plate metadata */
    }
  }

  // Also parse native OrcaSlicer / Bambu Studio `Metadata/layer_config_ranges.xml`
  const layerRangesRaw = entries.get('Metadata/layer_config_ranges.xml');
  if (layerRangesRaw) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(decoder.decode(layerRangesRaw), 'application/xml');
    for (const oel of Array.from(doc.getElementsByTagName('object'))) {
      const oid = oel.getAttribute('id');
      if (!oid) continue;
      const parsedRanges: HeightRangeModifier[] = [];
      for (const rel of Array.from(oel.getElementsByTagName('range'))) {
        const minZ = parseFloat(rel.getAttribute('min_z') || '0');
        const maxZ = parseFloat(rel.getAttribute('max_z') || '0');
        if (maxZ > minZ) {
          const rOv: Record<string, string | number | boolean> = {};
          let rExt: number | undefined;
          for (const opt of Array.from(rel.getElementsByTagName('option'))) {
            const k = opt.getAttribute('opt_key') || '';
            const v = (opt.textContent || '').trim();
            if (k === 'extruder' && Number(v) >= 1) rExt = Number(v);
            else if (k) rOv[k] = v;
          }
          parsedRanges.push({ minZ, maxZ, ...(rExt ? { extruder: rExt } : {}), overrides: rOv });
        }
      }
      if (parsedRanges.length > 0) {
        const existing = objMetaMap.get(oid);
        if (existing) {
          existing.layerRanges = parsedRanges;
        } else {
          objMetaMap.set(oid, {
            name: sourceFilename.replace(/\.3mf$/i, ''),
            extruder: 1,
            parts: new Map(),
            layerRanges: parsedRanges,
          });
        }
      }
    }
  }

  const subModelCache = new Map<string, Map<string, ParsedMeshObj>>();
  const getSubObjects = (relPath: string): Map<string, ParsedMeshObj> => {
    if (subModelCache.has(relPath)) return subModelCache.get(relPath)!;
    const raw = entries.get(relPath);
    if (!raw) return new Map();
    const parsed = parseModelXml(decoder.decode(raw)).objects;
    subModelCache.set(relPath, parsed);
    return parsed;
  };

  const mainParsed = parseModelXml(decoder.decode(mainModelEntry));
  const itemsToEmit =
    mainParsed.buildItems.length > 0
      ? mainParsed.buildItems
      : Array.from(mainParsed.objects.keys()).map((objectId) => ({ objectId, transform: null }));

  interface Pending3mfPart {
    part: Omit<Imported3mfPart, 'placement'>;
    bounds: ReturnType<typeof computeVertexBounds>;
    worldCx: number;
    worldCy: number;
    worldMinZ: number;
    hasTransform: boolean;
  }

  const pendingParts: Pending3mfPart[] = [];
  const spatialBucketToPlate = new Map<string, number>();
  let nextFallbackPlateIdx = Math.max(2, ...Array.from(plateNameByIndex.keys(), (k) => k + 1));
  const bedW = bedCenterMm.x * 2;
  const bedD = bedCenterMm.y * 2;
  let partCounter = 0;

  const resolveItemPlate = (
    objectId: string,
    bounds: ReturnType<typeof computeVertexBounds>,
  ): { plateIndex: number; plateName: string } => {
    const queue = plateQueueByObjectId.get(objectId);
    const assigned = queue && queue.length > 0 ? queue.shift()! : null;
    if (assigned) return assigned;

    // Spatial fallback when `.3mf` has no <plate> mapping in Metadata/model_settings.config
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    const isOnPlate1 = cx >= -15 && cx <= bedW + 15 && cy >= -15 && cy <= bedD + 15;
    if (isOnPlate1) {
      return { plateIndex: 1, plateName: plateNameByIndex.get(1) ?? 'Plate 1' };
    }
    const col = Math.round((cx - bedCenterMm.x) / Math.max(100, bedW * 1.1));
    const row = Math.round((cy - bedCenterMm.y) / Math.max(100, bedD * 1.1));
    if (col === 0 && row === 0) {
      return { plateIndex: 1, plateName: plateNameByIndex.get(1) ?? 'Plate 1' };
    }
    const key = `${col},${row}`;
    let pIdx = spatialBucketToPlate.get(key);
    if (!pIdx) {
      pIdx = nextFallbackPlateIdx++;
      spatialBucketToPlate.set(key, pIdx);
    }
    const pName = plateNameByIndex.get(pIdx) ?? `Plate ${pIdx}`;
    plateNameByIndex.set(pIdx, pName);
    return { plateIndex: pIdx, plateName: pName };
  };

  for (let itemIdx = 0; itemIdx < itemsToEmit.length; itemIdx++) {
    const item = itemsToEmit[itemIdx];
    const rootObj = mainParsed.objects.get(item.objectId);
    if (!rootObj) continue;
    const oMeta = objMetaMap.get(item.objectId);
    const groupName = oMeta?.name || `${sourceFilename.replace(/\.3mf$/i, '')}_${item.objectId}`;
    const itemFlip = det3x4(item.transform) < 0;

    if (rootObj.components.length > 0) {
      const groupId = rootObj.components.length > 1 ? `grp_${Date.now()}_${item.objectId}_${itemIdx}` : null;
      const itemParts: Array<{
        cleanName: string;
        worldVerts: number[];
        tris: Array<[number, number, number]>;
        sub: ParsedMeshObj;
        pMeta:
          | {
              name: string;
              role: 'normal' | 'negative' | 'modifier';
              extruder: number;
              overrides: Record<string, string | number | boolean>;
            }
          | undefined;
        bounds: ReturnType<typeof computeVertexBounds>;
      }> = [];

      let unionMinX = Infinity,
        unionMaxX = -Infinity,
        unionMinY = Infinity,
        unionMaxY = -Infinity,
        unionMinZ = Infinity,
        unionMaxZ = -Infinity;

      for (const comp of rootObj.components) {
        const srcMap = comp.path ? getSubObjects(comp.path) : mainParsed.objects;
        const sub = srcMap.get(comp.objectId);
        if (!sub || sub.triangles.length === 0) continue;
        const pMeta = oMeta?.parts.get(comp.objectId);
        const compVerts = comp.transform ? applyTransform3x4(sub.vertices, comp.transform) : sub.vertices;
        const worldVerts = item.transform ? applyTransform3x4(compVerts, item.transform) : compVerts;
        const flipWinding = (det3x4(comp.transform) < 0) !== itemFlip;
        const tris = flipWinding
          ? sub.triangles.map(([a, b, c]) => [a, c, b] as [number, number, number])
          : sub.triangles;
        const bounds = computeVertexBounds(worldVerts);
        if (bounds.minX < unionMinX) unionMinX = bounds.minX;
        if (bounds.maxX > unionMaxX) unionMaxX = bounds.maxX;
        if (bounds.minY < unionMinY) unionMinY = bounds.minY;
        if (bounds.maxY > unionMaxY) unionMaxY = bounds.maxY;
        if (bounds.minZ < unionMinZ) unionMinZ = bounds.minZ;
        if (bounds.maxZ > unionMaxZ) unionMaxZ = bounds.maxZ;
        const cleanName = `${(pMeta?.name || `${groupName}_part_${++partCounter}`).replace(/\.stl$/i, '')}.stl`;
        itemParts.push({ cleanName, worldVerts, tris, sub, pMeta, bounds });
      }

      if (itemParts.length === 0) continue;
      const itemBounds = Number.isFinite(unionMinX)
        ? { minX: unionMinX, maxX: unionMaxX, minY: unionMinY, maxY: unionMaxY, minZ: unionMinZ, maxZ: unionMaxZ }
        : itemParts[0].bounds;
      const plateInfo = resolveItemPlate(item.objectId, itemBounds);

      for (const ip of itemParts) {
        pendingParts.push({
          part: {
            filename: ip.cleanName,
            stlBytes: trianglesToBinaryStl(ip.worldVerts, ip.tris, ip.cleanName),
            objectGroupId: groupId,
            groupName,
            role: ip.pMeta?.role ?? 'normal',
            extruder: ip.pMeta?.extruder ?? oMeta?.extruder ?? 1,
            plateIndex: plateInfo.plateIndex,
            plateName: plateInfo.plateName,
            overrides: ip.pMeta?.overrides ?? {},
            layerRanges: oMeta?.layerRanges ?? [],
            paintColor: ip.sub.paintColor,
            paintSupport: ip.sub.paintSupport,
            paintSeam: ip.sub.paintSeam,
          },
          bounds: ip.bounds,
          worldCx: (ip.bounds.minX + ip.bounds.maxX) / 2,
          worldCy: (ip.bounds.minY + ip.bounds.maxY) / 2,
          worldMinZ: ip.bounds.minZ,
          hasTransform: Boolean(item.transform),
        });
      }
    } else if (rootObj.triangles.length > 0) {
      const worldVerts = item.transform
        ? applyTransform3x4(rootObj.vertices, item.transform)
        : rootObj.vertices;
      const tris = itemFlip
        ? rootObj.triangles.map(([a, b, c]) => [a, c, b] as [number, number, number])
        : rootObj.triangles;
      const bounds = computeVertexBounds(worldVerts);
      const plateInfo = resolveItemPlate(item.objectId, bounds);
      const cleanName = `${groupName.replace(/\.stl$/i, '')}.stl`;
      pendingParts.push({
        part: {
          filename: cleanName,
          stlBytes: trianglesToBinaryStl(worldVerts, tris, cleanName),
          objectGroupId: null,
          groupName,
          role: 'normal',
          extruder: oMeta?.extruder ?? 1,
          plateIndex: plateInfo.plateIndex,
          plateName: plateInfo.plateName,
          overrides: {},
          layerRanges: oMeta?.layerRanges ?? [],
          paintColor: rootObj.paintColor,
          paintSupport: rootObj.paintSupport,
          paintSeam: rootObj.paintSeam,
        },
        bounds,
        worldCx: (bounds.minX + bounds.maxX) / 2,
        worldCy: (bounds.minY + bounds.maxY) / 2,
        worldMinZ: bounds.minZ,
        hasTransform: Boolean(item.transform),
      });
    }
  }

  if (pendingParts.length === 0) {
    throw new Error(`No printable 3D meshes found inside "${sourceFilename}"`);
  }

  // Normalize world coordinates per plate into plate-local coordinates centered at (0, 0)
  const partsByPlate = new Map<number, Pending3mfPart[]>();
  for (const pp of pendingParts) {
    const arr = partsByPlate.get(pp.part.plateIndex) ?? [];
    arr.push(pp);
    partsByPlate.set(pp.part.plateIndex, arr);
  }

  const plateOriginMap = new Map<number, { originX: number; originY: number }>();
  for (const [pIdx, pList] of partsByPlate.entries()) {
    let pMinX = Infinity,
      pMaxX = -Infinity,
      pMinY = Infinity,
      pMaxY = -Infinity;
    for (const pp of pList) {
      if (pp.bounds.minX < pMinX) pMinX = pp.bounds.minX;
      if (pp.bounds.maxX > pMaxX) pMaxX = pp.bounds.maxX;
      if (pp.bounds.minY < pMinY) pMinY = pp.bounds.minY;
      if (pp.bounds.maxY > pMaxY) pMaxY = pp.bounds.maxY;
    }
    const originX = pMinX >= -15 && pMaxX <= bedW + 15 ? bedCenterMm.x : (pMinX + pMaxX) / 2;
    const originY = pMinY >= -15 && pMaxY <= bedD + 15 ? bedCenterMm.y : (pMinY + pMaxY) / 2;
    plateOriginMap.set(pIdx, { originX, originY });
  }

  const outParts: Imported3mfPart[] = pendingParts.map((pp) => {
    const origin = plateOriginMap.get(pp.part.plateIndex) ?? {
      originX: bedCenterMm.x,
      originY: bedCenterMm.y,
    };
    return {
      ...pp.part,
      placement: pp.hasTransform
        ? {
            x: Number((pp.worldCx - origin.originX).toFixed(2)),
            y: Number((pp.worldCy - origin.originY).toFixed(2)),
            z: Math.max(0, Number(pp.worldMinZ.toFixed(2))),
          }
        : null,
    };
  });

  const plates: Imported3mfPlate[] = Array.from(partsByPlate.keys())
    .sort((a, b) => a - b)
    .map((index) => {
      const rawPt = plateRawTowerPosByIndex.get(index);
      const primeTowerPos = rawPt
        ? {
            x: Number(
              (
                rawPt.x -
                (rawPt.x >= -15 && rawPt.x <= bedW + 15
                  ? bedCenterMm.x
                  : (plateOriginMap.get(index)?.originX ?? bedCenterMm.x))
              ).toFixed(2),
            ),
            y: Number(
              (
                rawPt.y -
                (rawPt.y >= -15 && rawPt.y <= bedD + 15
                  ? bedCenterMm.y
                  : (plateOriginMap.get(index)?.originY ?? bedCenterMm.y))
              ).toFixed(2),
            ),
          }
        : undefined;
      const filamentIds = plateFilamentIdsByIndex.get(index);
      return {
        index,
        name: plateNameByIndex.get(index) ?? `Plate ${index}`,
        ...(filamentIds ? { filamentIds } : {}),
        ...(primeTowerPos ? { primeTowerPos } : {}),
      };
    });

  return { parts: outParts, filaments, plates, plateName };
}

function xmlEsc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseBinaryStlToIndexed(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const triCount = bytes.byteLength >= 84 ? view.getUint32(80, true) : 0;
  const vertices: number[] = [];
  const vertMap = new Map<string, number>();
  const triangles: Array<[number, number, number, number]> = [];
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    minZ = Infinity;

  const intern = (x: number, y: number, z: number) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    const key = `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`;
    const f = vertMap.get(key);
    if (f !== undefined) return f;
    const idx = vertices.length / 3;
    vertices.push(x, y, z);
    vertMap.set(key, idx);
    return idx;
  };

  for (let i = 0; i < triCount && 84 + (i + 1) * 50 <= bytes.byteLength; i++) {
    const o = 84 + i * 50 + 12;
    const v1 = intern(view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true));
    const v2 = intern(
      view.getFloat32(o + 12, true),
      view.getFloat32(o + 16, true),
      view.getFloat32(o + 20, true),
    );
    const v3 = intern(
      view.getFloat32(o + 24, true),
      view.getFloat32(o + 28, true),
      view.getFloat32(o + 32, true),
    );
    if (v1 !== v2 && v2 !== v3 && v3 !== v1) triangles.push([v1, v2, v3, i]);
  }
  return {
    vertices,
    triangles,
    bounds: Number.isFinite(minX)
      ? { minX, maxX, minY, maxY, minZ }
      : { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0 },
  };
}

/** Exports the current multi-color studio plate into a genuine `.3mf` file compatible with BambuStudio / ElegooSlicer! */
export async function exportProjectTo3mf(opts: {
  parts: Array<{
    filename: string;
    stlBytes: Uint8Array;
    objectGroupId?: string | null;
    groupName?: string;
    role?: 'normal' | 'negative' | 'modifier';
    extruder?: number;
    placement?: { x: number; y: number; z?: number };
    overrides?: Record<string, string | number | boolean>;
    layerRanges?: HeightRangeModifier[];
    paintColor?: Record<number, number>;
    paintSupport?: Record<number, number>;
    paintSeam?: Record<number, number>;
  }>;
  filaments: ProjectFilament[];
  buildVolumeMm: { x: number; y: number; z: number };
  plateName?: string;
  processValues?: Record<string, string | number | boolean>;
  filamentValues?: Record<string, string | number | boolean>;
  printerValues?: Record<string, string | number | boolean>;
  printerModel?: string;
  printerSettingsId?: string;
  printSettingsId?: string;
}): Promise<Uint8Array> {
  const volX = opts.buildVolumeMm.x || 256;
  const volY = opts.buildVolumeMm.y || 256;
  const volZ = opts.buildVolumeMm.z || 256;

  const objectXmlParts: string[] = [];
  const buildItemsXml: string[] = [];
  const modelSettingsXmlParts: string[] = [];
  const layerConfigRangesXmlParts: string[] = [];
  const plateInstancesXml: string[] = [];
  let nextId = 1;
  let nextIdentifyId = 101;

  const groups = new Map<string, typeof opts.parts>();
  opts.parts.forEach((p, idx) => {
    const key = p.objectGroupId || `__solo_${idx}`;
    const arr = groups.get(key) ?? [];
    arr.push(p);
    groups.set(key, arr);
  });

  for (const [, grpParts] of groups) {
    const parsed = grpParts.map((p) => ({ p, mesh: parseBinaryStlToIndexed(p.stlBytes) }));
    let gMinX = Infinity,
      gMaxX = -Infinity,
      gMinY = Infinity,
      gMaxY = -Infinity,
      gMinZ = Infinity;
    for (const { mesh } of parsed) {
      if (mesh.bounds.minX < gMinX) gMinX = mesh.bounds.minX;
      if (mesh.bounds.maxX > gMaxX) gMaxX = mesh.bounds.maxX;
      if (mesh.bounds.minY < gMinY) gMinY = mesh.bounds.minY;
      if (mesh.bounds.maxY > gMaxY) gMaxY = mesh.bounds.maxY;
      if (mesh.bounds.minZ < gMinZ) gMinZ = mesh.bounds.minZ;
    }
    const gCx = Number.isFinite(gMinX) ? (gMinX + gMaxX) / 2 : 0;
    const gCy = Number.isFinite(gMinY) ? (gMinY + gMaxY) / 2 : 0;
    const gZ0 = Number.isFinite(gMinZ) ? gMinZ : 0;

    const compLines: string[] = [];
    const partSettingsLines: string[] = [];

    for (const { p, mesh } of parsed) {
      const partId = nextId++;
      const vLines: string[] = [];
      for (let i = 0; i < mesh.vertices.length; i += 3) {
        vLines.push(
          `<vertex x="${(mesh.vertices[i] - gCx).toFixed(4)}" y="${(mesh.vertices[i + 1] - gCy).toFixed(4)}" z="${(mesh.vertices[i + 2] - gZ0).toFixed(4)}"/>`,
        );
      }
      const tLines: string[] = [];
      for (const [v1, v2, v3, origIdx] of mesh.triangles) {
        let attrs = '';
        if (p.paintColor?.[origIdx])
          attrs += ` paint_color="${encodeTrianglePaintHex(p.paintColor[origIdx])}"`;
        if (p.paintSupport?.[origIdx])
          attrs += ` paint_supports="${encodeTrianglePaintHex(p.paintSupport[origIdx])}"`;
        if (p.paintSeam?.[origIdx]) attrs += ` paint_seam="${encodeTrianglePaintHex(p.paintSeam[origIdx])}"`;
        tLines.push(`<triangle v1="${v1}" v2="${v2}" v3="${v3}"${attrs}/>`);
      }
      objectXmlParts.push(
        `  <object id="${partId}" type="model">\n   <mesh>\n    <vertices>\n${vLines.join('\n')}\n    </vertices>\n    <triangles>\n${tLines.join('\n')}\n    </triangles>\n   </mesh>\n  </object>`,
      );
      compLines.push(`    <component objectid="${partId}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`);

      const subtype =
        p.role === 'negative' ? 'negative_part' : p.role === 'modifier' ? 'modifier_part' : 'normal_part';
      const metaLines = [
        `   <metadata key="name" value="${xmlEsc(p.filename)}"/>`,
        `   <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>`,
      ];
      if (subtype !== 'negative_part') {
        metaLines.push(`   <metadata key="extruder" value="${Math.max(1, p.extruder || 1)}"/>`);
      }
      for (const [k, v] of Object.entries(p.overrides || {})) {
        metaLines.push(`   <metadata key="${xmlEsc(k)}" value="${xmlEsc(String(v))}"/>`);
      }
      partSettingsLines.push(
        `  <part id="${partId}" subtype="${subtype}">\n${metaLines.join('\n')}\n  </part>`,
      );
    }

    const parentId = nextId++;
    const identifyId = nextIdentifyId++;
    objectXmlParts.push(
      `  <object id="${parentId}" type="model">\n   <components>\n${compLines.join('\n')}\n   </components>\n  </object>`,
    );

    const first = grpParts[0];
    const bedX = volX / 2 + (first.placement?.x ?? 0);
    const bedY = volY / 2 + (first.placement?.y ?? 0);
    const bedZ = Math.max(0, first.placement?.z ?? 0);
    buildItemsXml.push(
      `  <item objectid="${parentId}" transform="1 0 0 0 1 0 0 0 1 ${bedX.toFixed(3)} ${bedY.toFixed(3)} ${bedZ.toFixed(3)}" printable="1"/>`,
    );

    if (first.layerRanges && first.layerRanges.length > 0) {
      const xmlRanges = first.layerRanges.map((r) => {
        const opts: string[] = [];
        if (r.extruder) opts.push(`   <option opt_key="extruder">${r.extruder}</option>`);
        for (const [k, v] of Object.entries(r.overrides || {})) {
          const str = typeof v === 'boolean' ? (v ? '1' : '0') : String(v);
          opts.push(`   <option opt_key="${xmlEsc(k)}">${xmlEsc(str)}</option>`);
        }
        return `  <range min_z="${r.minZ.toFixed(3)}" max_z="${r.maxZ.toFixed(3)}">\n${opts.join('\n')}\n  </range>`;
      });
      layerConfigRangesXmlParts.push(` <object id="${parentId}">\n${xmlRanges.join('\n')}\n </object>`);
    }

    modelSettingsXmlParts.push(
      ` <object id="${parentId}">\n  <metadata key="name" value="${xmlEsc(first.groupName || first.filename)}"/>\n  <metadata key="extruder" value="${Math.max(1, first.extruder || 1)}"/>\n${partSettingsLines.join('\n')}\n </object>`,
    );
    plateInstancesXml.push(
      `  <model_instance>\n   <metadata key="object_id" value="${parentId}"/>\n   <metadata key="instance_id" value="0"/>\n   <metadata key="identify_id" value="${identifyId}"/>\n  </model_instance>`,
    );
  }

  const fils =
    opts.filaments.length > 0
      ? opts.filaments
      : [{ id: 1, material: 'PLA', colorHex: '#3B82F6', nozzleTemp: 210, bedTemp: 60 }];
  const nFil = fils.length;
  const toOrcaStr = (v: unknown) => (typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  const normalizeFlat = (raw?: Record<string, string | number | boolean>) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw ?? {})) {
      if (v === undefined || v === null) continue;
      if (k === 'from' || k === 'inherits' || k === 'compatible_printers' || k === 'type' || k === 'name')
        continue;
      out[k] = toOrcaStr(v);
    }
    return out;
  };

  const machineFlat = normalizeFlat(opts.printerValues);
  const processFlat = normalizeFlat(opts.processValues);
  const filamentFlat = normalizeFlat(opts.filamentValues);
  const nozzleDia = machineFlat.nozzle_diameter || '0.4';
  const defaultDensity = filamentFlat.filament_density || '1.24';
  const defaultDiameter = filamentFlat.filament_diameter || '1.75';

  // Wrap per-filament scalar overrides as N-element arrays to match worker threemf-builder.mjs parity
  const filArrayOverrides: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(filamentFlat)) {
    filArrayOverrides[k] = Array(nFil).fill(v);
  }

  const projectSettings: Record<string, unknown> = {
    ...machineFlat,
    ...processFlat,
    ...filArrayOverrides,
    version: '01.10.01.50',
    printer_settings_id: opts.printerSettingsId || 'BadeePrinter',
    print_settings_id: opts.printSettingsId || 'BadeeProcess',
    ...(opts.printerModel ? { printer_model: opts.printerModel } : {}),
    filament_settings_id: fils.map((f, i) => `Badee_${f.material}_${i + 1}`),
    filament_colour: fils.map((f) => f.colorHex),
    filament_type: fils.map((f) => f.material),
    filament_diameter: fils.map(() => defaultDiameter),
    filament_density: fils.map(() => defaultDensity),
    filament_is_support: fils.map(() => '0'),
    filament_ids: fils.map(() => 'GFL99'),
    nozzle_temperature: fils.map((f, idx) =>
      String(
        f.nozzleTemp ??
          (idx === 0 && filamentFlat.nozzle_temperature ? filamentFlat.nozzle_temperature : 210),
      ),
    ),
    nozzle_temperature_initial_layer: fils.map((f, idx) =>
      String(
        f.firstNozzleTemp ??
          (idx === 0 && filamentFlat.nozzle_temperature_initial_layer
            ? filamentFlat.nozzle_temperature_initial_layer
            : (f.nozzleTemp ?? 210)),
      ),
    ),
    hot_plate_temp: fils.map((f, idx) =>
      String(f.bedTemp ?? (idx === 0 && filamentFlat.hot_plate_temp ? filamentFlat.hot_plate_temp : 60)),
    ),
    textured_plate_temp: fils.map((f, idx) =>
      String(
        f.bedTemp ?? (idx === 0 && filamentFlat.textured_plate_temp ? filamentFlat.textured_plate_temp : 60),
      ),
    ),
    nozzle_diameter: [nozzleDia],
    printable_area: [`0x0`, `${volX}x0`, `${volX}x${volY}`, `0x${volY}`],
    printable_height: String(volZ),
  };

  return writeZipEntries([
    {
      name: '[Content_Types].xml',
      data:
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n` +
        ` <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n` +
        ` <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n` +
        ` <Default Extension="config" ContentType="text/xml"/>\n` +
        ` <Default Extension="xml" ContentType="text/xml"/>\n` +
        `</Types>\n`,
    },
    {
      name: '_rels/.rels',
      data:
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n` +
        ` <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n` +
        `</Relationships>\n`,
    },
    {
      name: '3D/3dmodel.model',
      data:
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06">\n` +
        ` <metadata name="Application">OrcaSlicer-01.10.01.50</metadata>\n` +
        ` <metadata name="BambuStudio:3mfVersion">1</metadata>\n` +
        ` <resources>\n${objectXmlParts.join('\n')}\n </resources>\n` +
        ` <build>\n${buildItemsXml.join('\n')}\n </build>\n` +
        `</model>\n`,
    },
    {
      name: 'Metadata/model_settings.config',
      data:
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<config>\n${modelSettingsXmlParts.join('\n')}\n` +
        ` <plate>\n  <metadata key="plater_id" value="1"/>\n  <metadata key="plater_name" value="${xmlEsc(opts.plateName || '')}"/>\n${plateInstancesXml.join('\n')}\n </plate>\n` +
        `</config>\n`,
    },
    {
      name: 'Metadata/project_settings.config',
      data: JSON.stringify(projectSettings, null, 2),
    },
    ...(layerConfigRangesXmlParts.length > 0
      ? [
          {
            name: 'Metadata/layer_config_ranges.xml',
            data:
              `<?xml version="1.0" encoding="utf-8"?>\n` +
              `<objects>\n${layerConfigRangesXmlParts.join('\n')}\n</objects>\n`,
          },
        ]
      : []),
  ]);
}
