/// <reference lib="webworker" />
import {
  applyJointBetweenTwoParts,
  booleanStlMeshes,
  cutStlWithJoint,
  decimateStlMesh,
  type JointCutOptions,
  type MeshBooleanOp,
  type PairJointOptions,
} from './stl-joint-csg';

type WorkerRequest =
  | { action: 'cut'; positions: Float32Array; options: JointCutOptions }
  | { action: 'join'; positionsA: Float32Array; positionsB: Float32Array; options: PairJointOptions }
  | { action: 'decimate'; positions: Float32Array; targetRatio: number; targetTriangles?: number }
  | {
      action: 'boolean';
      positionsA: Float32Array;
      offsetA: { x: number; y: number; z: number };
      positionsB: Float32Array;
      offsetB: { x: number; y: number; z: number };
      op: MeshBooleanOp;
    };

self.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  try {
    const req = ev.data;
    if (req.action === 'decimate') {
      const res = await decimateStlMesh(req.positions, req.targetRatio, req.targetTriangles);
      self.postMessage(
        {
          ok: true,
          action: 'decimate',
          originalTriangles: res.originalTriangles,
          simplifiedTriangles: res.simplifiedTriangles,
          stlBuffer: res.stlBuffer,
          durationMs: res.durationMs,
        },
        [res.stlBuffer],
      );
      return;
    }

    if (req.action === 'boolean') {
      const res = booleanStlMeshes(req.positionsA, req.offsetA, req.positionsB, req.offsetB, req.op);
      self.postMessage(
        {
          ok: true,
          action: 'boolean',
          stlBuffer: res.stlBuffer,
          triangles: res.triangles,
          durationMs: res.durationMs,
        },
        [res.stlBuffer],
      );
      return;
    }

    const result =
      req.action === 'join'
        ? applyJointBetweenTwoParts(req.positionsA, req.positionsB, req.options)
        : cutStlWithJoint(req.positions, req.options);

    const transferables: Transferable[] = [];
    const parts = result.parts.map((p) => {
      transferables.push(p.stlBuffer);
      return {
        suffix: p.suffix,
        label: p.label,
        stlBuffer: p.stlBuffer,
      };
    });
    self.postMessage(
      {
        ok: true,
        action: req.action,
        parts,
        durationMs: result.durationMs,
        centroid: result.centroid,
      },
      transferables,
    );
  } catch (err) {
    self.postMessage({
      ok: false,
      error: (err as Error)?.message || 'Mesh/CSG operation failed inside Web Worker',
    });
  }
};
