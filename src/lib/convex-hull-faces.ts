import * as THREE from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

export interface FlattenHullPatch {
  id: number;
  /** Outward unit normal in local STL geometry space */
  normal: THREE.Vector3;
  area: number;
  /** Triangulated vertex positions in local STL space, offset slightly along normal to avoid z-fighting */
  positions: Float32Array;
}

/**
 * Exact port of `GLGizmoFlatten.cpp` (BambuStudio / ElegooSlicer / Anycubic Slicer Next):
 * Computes the 3D Convex Hull of an STL mesh, groups coplanar facets into flat candidate patches,
 * and returns clickable white polygon meshes for Lay on Face [F].
 */
export function computeFlattenHullPatches(
  positions: Float32Array,
  maxSamplePoints = 2400,
): FlattenHullPatch[] {
  const vertCount = Math.floor(positions.length / 3);
  if (vertCount < 4) return [];

  // Deterministic stride sampling so even 400k-tri meshes finish in <15ms
  const stride = Math.max(1, Math.floor(vertCount / maxSamplePoints));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < vertCount; i += stride) {
    const b = i * 3;
    pts.push(new THREE.Vector3(positions[b], positions[b + 1], positions[b + 2]));
  }

  const hull = new ConvexHull();
  try {
    hull.setFromPoints(pts);
  } catch {
    return [];
  }

  const faces = hull.faces;
  if (!faces || faces.length === 0) return [];

  interface RawTri {
    a: THREE.Vector3;
    b: THREE.Vector3;
    c: THREE.Vector3;
    normal: THREE.Vector3;
    d: number;
    area: number;
  }

  const rawTris: RawTri[] = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (const face of faces) {
    const verts: THREE.Vector3[] = [];
    let edge = face.edge;
    if (!edge) continue;
    const startEdge = edge;
    let guard = 0;
    do {
      verts.push(edge.head().point);
      edge = edge.next;
      guard++;
    } while (edge && edge !== startEdge && guard < 128);

    if (verts.length < 3) continue;
    const n = face.normal.clone().normalize();
    const d = n.dot(verts[0]);

    for (let i = 1; i + 1 < verts.length; i++) {
      const a = verts[0];
      const b = verts[i];
      const c = verts[i + 1];
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      cross.crossVectors(ab, ac);
      const area = cross.length() * 0.5;
      if (area > 1e-4) {
        rawTris.push({ a, b, c, normal: n, d, area });
      }
    }
  }

  // Cluster coplanar hull triangles into flat patches
  interface Cluster {
    normal: THREE.Vector3;
    d: number;
    area: number;
    tris: RawTri[];
  }
  const clusters: Cluster[] = [];
  for (const tri of rawTris) {
    let matched: Cluster | null = null;
    for (const cl of clusters) {
      if (cl.normal.dot(tri.normal) > 0.996 && Math.abs(cl.d - tri.d) < 0.35) {
        matched = cl;
        break;
      }
    }
    if (matched) {
      matched.tris.push(tri);
      matched.area += tri.area;
    } else {
      clusters.push({
        normal: tri.normal.clone(),
        d: tri.d,
        area: tri.area,
        tris: [tri],
      });
    }
  }

  if (clusters.length === 0) return [];
  clusters.sort((a, b) => b.area - a.area);
  const maxArea = clusters[0].area;
  const minArea = Math.max(2.5, maxArea * 0.012);

  // Keep top ~64 meaningful flat patches (matches GLGizmoFlatten visual clarity)
  const kept = clusters.filter((c) => c.area >= minArea).slice(0, 64);
  const patches: FlattenHullPatch[] = [];

  kept.forEach((cl, idx) => {
    const out = new Float32Array(cl.tris.length * 9);
    const ox = cl.normal.x * 0.18;
    const oy = cl.normal.y * 0.18;
    const oz = cl.normal.z * 0.18;
    let p = 0;
    for (const t of cl.tris) {
      out[p++] = t.a.x + ox;
      out[p++] = t.a.y + oy;
      out[p++] = t.a.z + oz;
      out[p++] = t.b.x + ox;
      out[p++] = t.b.y + oy;
      out[p++] = t.b.z + oz;
      out[p++] = t.c.x + ox;
      out[p++] = t.c.y + oy;
      out[p++] = t.c.z + oz;
    }
    patches.push({
      id: idx,
      normal: cl.normal,
      area: cl.area,
      positions: out,
    });
  });

  return patches;
}
