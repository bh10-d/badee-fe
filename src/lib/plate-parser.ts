export interface StlParseResult {
  kind: 'stl';
  positions: Float32Array;
  triangleCount: number;
  sizeMm: { x: number; y: number; z: number };
  volumeCm3: number;
  estimatedPlaGrams: number;
}

export interface GcodeParseResult {
  kind: 'gcode';
  /** Flat XYZ vertex pairs per layer (6 floats per line segment). */
  layers: Float32Array[];
  totalSegments: number;
  sizeMm: { x: number; y: number; z: number };
  truncated: boolean;
}

const PLA_DENSITY_G_CM3 = 1.24;

function isBinaryStl(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 84) return false;
  const view = new DataView(buffer);
  const triCount = view.getUint32(80, true);
  return 84 + triCount * 50 === buffer.byteLength;
}

/**
 * Parses Binary or ASCII `.stl` into a single flat Float32Array (centered on X/Y, resting on Z=0),
 * computes exact bounding box (mm) and signed-tetrahedron mesh volume (cm³).
 */
export function parseStlBuffer(buffer: ArrayBuffer, maxTriangles: number): StlParseResult {
  let rawPositions: Float32Array;
  let triangleCount = 0;

  if (isBinaryStl(buffer)) {
    const view = new DataView(buffer);
    triangleCount = view.getUint32(80, true);
    if (triangleCount > maxTriangles) {
      throw new Error(
        `Model has ${triangleCount.toLocaleString()} triangles, exceeding your GPU tier limit (${maxTriangles.toLocaleString()}). Switch GPU Quality higher or use a lighter mesh.`,
      );
    }
    rawPositions = new Float32Array(triangleCount * 9);
    let offset = 84;
    let out = 0;
    for (let i = 0; i < triangleCount; i++) {
      offset += 12; // skip normal
      for (let v = 0; v < 9; v++) {
        rawPositions[out++] = view.getFloat32(offset, true);
        offset += 4;
      }
      offset += 2; // attribute byte count
    }
  } else {
    const text = new TextDecoder().decode(buffer);
    const matches = text.matchAll(
      /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g,
    );
    const coords: number[] = [];
    for (const m of matches) {
      coords.push(Number(m[1]), Number(m[2]), Number(m[3]));
      if (coords.length / 9 > maxTriangles) {
        throw new Error(
          `ASCII STL exceeds your GPU tier limit (${maxTriangles.toLocaleString()} triangles).`,
        );
      }
    }
    triangleCount = Math.floor(coords.length / 9);
    rawPositions = new Float32Array(coords.slice(0, triangleCount * 9));
  }

  if (triangleCount === 0) {
    throw new Error('No triangles found in STL file');
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let signedVolMm3 = 0;

  for (let i = 0; i < rawPositions.length; i += 9) {
    const x1 = rawPositions[i];
    const y1 = rawPositions[i + 1];
    const z1 = rawPositions[i + 2];
    const x2 = rawPositions[i + 3];
    const y2 = rawPositions[i + 4];
    const z2 = rawPositions[i + 5];
    const x3 = rawPositions[i + 6];
    const y3 = rawPositions[i + 7];
    const z3 = rawPositions[i + 8];

    minX = Math.min(minX, x1, x2, x3);
    maxX = Math.max(maxX, x1, x2, x3);
    minY = Math.min(minY, y1, y2, y3);
    maxY = Math.max(maxY, y1, y2, y3);
    minZ = Math.min(minZ, z1, z2, z3);
    maxZ = Math.max(maxZ, z1, z2, z3);

    // Signed volume of tetrahedron (v1, v2, v3, origin)
    signedVolMm3 +=
      (x1 * (y2 * z3 - y3 * z2) - y1 * (x2 * z3 - x3 * z2) + z1 * (x2 * y3 - x3 * y2)) / 6;
  }

  // Center on build plate X/Y and sit flush on Z = 0
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  for (let i = 0; i < rawPositions.length; i += 3) {
    rawPositions[i] -= cx;
    rawPositions[i + 1] -= cy;
    rawPositions[i + 2] -= minZ;
  }

  const volumeCm3 = Math.abs(signedVolMm3) / 1000;
  return {
    kind: 'stl',
    positions: rawPositions,
    triangleCount,
    sizeMm: {
      x: Math.round((maxX - minX) * 10) / 10,
      y: Math.round((maxY - minY) * 10) / 10,
      z: Math.round((maxZ - minZ) * 10) / 10,
    },
    volumeCm3: Math.round(volumeCm3 * 100) / 100,
    // Typical 20% infill + walls ≈ ~38% of solid volume
    estimatedPlaGrams: Math.max(1, Math.round(volumeCm3 * 0.38 * PLA_DENSITY_G_CM3 * 10) / 10),
  };
}

/**
 * Parses `.gcode` extrusion moves (G0/G1 with positive E delta) into compact per-layer
 * Float32Arrays, respecting the hardware tier's `maxSegments` cap so weak laptops never freeze.
 */
export function parseGcodeText(text: string, maxSegments: number): GcodeParseResult {
  const lines = text.split(/\r?\n/);
  const layerBuckets: number[][] = [];
  let currentBucket: number[] = [];

  let x = 0;
  let y = 0;
  let z = 0;
  let e = 0;
  let absPos = true;
  let absE = true;
  let lastLayerZ = -1;
  let totalSegments = 0;
  let truncated = false;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let maxZ = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].split(';')[0].trim();
    if (!raw) continue;

    if (raw.startsWith('G90')) {
      absPos = true;
      continue;
    }
    if (raw.startsWith('G91')) {
      absPos = false;
      continue;
    }
    if (raw.startsWith('M82')) {
      absE = true;
      continue;
    }
    if (raw.startsWith('M83')) {
      absE = false;
      continue;
    }
    if (raw.startsWith('G92')) {
      const mE = /E([-+]?\d*\.?\d+)/i.exec(raw);
      if (mE) e = Number(mE[1]);
      continue;
    }

    if (!raw.startsWith('G0 ') && !raw.startsWith('G1 ')) continue;

    let nx = x;
    let ny = y;
    let nz = z;
    let ne = e;
    let hasE = false;

    const parts = raw.split(/\s+/);
    for (let p = 1; p < parts.length; p++) {
      const code = parts[p][0]?.toUpperCase();
      const val = Number(parts[p].slice(1));
      if (!Number.isFinite(val)) continue;
      if (code === 'X') nx = absPos ? val : x + val;
      else if (code === 'Y') ny = absPos ? val : y + val;
      else if (code === 'Z') nz = absPos ? val : z + val;
      else if (code === 'E') {
        hasE = true;
        ne = absE ? val : e + val;
      }
    }

    const extruding = hasE && ne > e && (nx !== x || ny !== y);
    if (extruding) {
      if (nz > lastLayerZ + 0.01) {
        if (currentBucket.length > 0) layerBuckets.push(currentBucket);
        currentBucket = [];
        lastLayerZ = nz;
      }
      currentBucket.push(x, y, nz, nx, ny, nz);
      totalSegments++;
      minX = Math.min(minX, x, nx);
      maxX = Math.max(maxX, x, nx);
      minY = Math.min(minY, y, ny);
      maxY = Math.max(maxY, y, ny);
      if (nz > maxZ) maxZ = nz;

      if (totalSegments >= maxSegments) {
        truncated = true;
        break;
      }
    }

    x = nx;
    y = ny;
    z = nz;
    e = ne;
  }

  if (currentBucket.length > 0) layerBuckets.push(currentBucket);

  const layers = layerBuckets.map((b) => new Float32Array(b));
  const validBounds = Number.isFinite(minX) && Number.isFinite(maxX);

  return {
    kind: 'gcode',
    layers,
    totalSegments,
    sizeMm: validBounds
      ? {
          x: Math.round((maxX - minX) * 10) / 10,
          y: Math.round((maxY - minY) * 10) / 10,
          z: Math.round(maxZ * 10) / 10,
        }
      : { x: 0, y: 0, z: 0 },
    truncated,
  };
}
