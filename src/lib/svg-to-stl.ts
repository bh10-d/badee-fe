import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

/**
 * Port of `GLGizmoSVG.cpp` (BambuStudio / ElegooSlicer / Anycubic Slicer Next):
 * Parses an SVG string into closed 2D shapes, extrudes them into a clean Z-up 3D STL Float32Array
 * normalized to `targetSizeMm` (largest XY span) and `depthMm` (Z thickness), resting at Z = 0.
 */
export function extrudeSvgToStlPositions(
  svgText: string,
  targetSizeMm = 40,
  depthMm = 3,
): Float32Array | null {
  const loader = new SVGLoader();
  let parsed: ReturnType<SVGLoader['parse']>;
  try {
    parsed = loader.parse(svgText);
  } catch {
    return null;
  }

  const shapes: THREE.Shape[] = [];
  for (const path of parsed.paths) {
    const style = path.userData?.style as { fill?: string; stroke?: string } | undefined;
    if (style?.fill === 'none' && style?.stroke === 'none') continue;
    const pathShapes = SVGLoader.createShapes(path);
    for (const sh of pathShapes) shapes.push(sh);
  }
  if (shapes.length === 0) return null;

  const geos: THREE.BufferGeometry[] = [];
  const depth = Math.max(0.4, Math.min(50, depthMm));
  for (const sh of shapes) {
    const g = new THREE.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: false,
      curveSegments: 10,
    });
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    geos.push(nonIdx);
  }

  // Merge all non-indexed position arrays and flip Y (SVG Y-down → STL Y-up)
  let totalFloats = 0;
  for (const g of geos) {
    const attr = g.getAttribute('position');
    if (attr) totalFloats += attr.array.length;
  }
  if (totalFloats < 9) {
    for (const g of geos) g.dispose();
    return null;
  }

  const merged = new Float32Array(totalFloats);
  let offset = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;

  for (const g of geos) {
    const arr = g.getAttribute('position').array as Float32Array;
    // Flip Y and reverse triangle winding (v1 <-> v2) so normals remain outward
    for (let i = 0; i < arr.length; i += 9) {
      const x0 = arr[i];
      const y0 = -arr[i + 1];
      const z0 = arr[i + 2];
      const x1 = arr[i + 6];
      const y1 = -arr[i + 7];
      const z1 = arr[i + 8];
      const x2 = arr[i + 3];
      const y2 = -arr[i + 4];
      const z2 = arr[i + 5];

      merged[offset++] = x0;
      merged[offset++] = y0;
      merged[offset++] = z0;
      merged[offset++] = x1;
      merged[offset++] = y1;
      merged[offset++] = z1;
      merged[offset++] = x2;
      merged[offset++] = y2;
      merged[offset++] = z2;

      minX = Math.min(minX, x0, x1, x2);
      maxX = Math.max(maxX, x0, x1, x2);
      minY = Math.min(minY, y0, y1, y2);
      maxY = Math.max(maxY, y0, y1, y2);
      minZ = Math.min(minZ, z0, z1, z2);
    }
    g.dispose();
  }

  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);
  const scaleXY = Math.max(2, Math.min(240, targetSizeMm)) / Math.max(spanX, spanY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  for (let i = 0; i < merged.length; i += 3) {
    merged[i] = (merged[i] - cx) * scaleXY;
    merged[i + 1] = (merged[i + 1] - cy) * scaleXY;
    merged[i + 2] = merged[i + 2] - minZ;
  }

  return merged;
}
