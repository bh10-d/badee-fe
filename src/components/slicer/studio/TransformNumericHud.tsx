import { Lock, RotateCcw, Unlock, X } from 'lucide-react';
import { useState } from 'react';
import type { GizmoTool, ObjectTransform } from '../viewport/viewport.types';

interface TransformNumericHudProps {
  tool: GizmoTool;
  transform: ObjectTransform;
  baseSizeMm: { x: number; y: number; z: number };
  onChange: (next: Partial<ObjectTransform>) => void;
  onCenterOnPlate: () => void;
  onDropToBed: () => void;
  onClose: () => void;
  bi: (vi: string, en: string) => string;
}

export function TransformNumericHud({
  tool,
  transform,
  baseSizeMm,
  onChange,
  onCenterOnPlate,
  onDropToBed,
  onClose,
  bi,
}: TransformNumericHudProps) {
  const [uniformScale, setUniformScale] = useState(true);

  if (tool !== 'translate' && tool !== 'rotate' && tool !== 'scale') return null;

  const title =
    tool === 'translate'
      ? bi('Di chuyển (Move)', 'Move')
      : tool === 'rotate'
        ? bi('Xoay (Rotate)', 'Rotate')
        : bi('Tỷ lệ (Scale)', 'Scale');

  const sizeX = (baseSizeMm.x * transform.scaleX) / 100;
  const sizeY = (baseSizeMm.y * transform.scaleY) / 100;
  const sizeZ = (baseSizeMm.z * transform.scaleZ) / 100;

  const setScalePct = (axis: 'x' | 'y' | 'z', pct: number) => {
    const safe = Math.max(5, Math.min(1000, pct));
    if (uniformScale) {
      onChange({ scaleX: safe, scaleY: safe, scaleZ: safe });
    } else if (axis === 'x') {
      onChange({ scaleX: safe });
    } else if (axis === 'y') {
      onChange({ scaleY: safe });
    } else {
      onChange({ scaleZ: safe });
    }
  };

  const setSizeMm = (axis: 'x' | 'y' | 'z', mm: number) => {
    const base = axis === 'x' ? baseSizeMm.x : axis === 'y' ? baseSizeMm.y : baseSizeMm.z;
    if (base <= 0.01) return;
    setScalePct(axis, (mm / base) * 100);
  };

  return (
    <div className="absolute top-12 right-3 z-30 w-[264px] rounded-[8px] border border-studio-border-strong bg-studio-surface/96 p-2.5 text-[11px] shadow-xl backdrop-blur-md">
      <div className="mb-2 flex items-center justify-between border-b border-studio-border pb-1">
        <span className="font-semibold text-studio-fg">{title}</span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {tool === 'translate' && (
        <div className="space-y-2">
          {(
            [
              { key: 'posX', label: 'X', color: 'text-rose-500', val: transform.posX },
              { key: 'posY', label: 'Y', color: 'text-emerald-500', val: transform.posY },
              { key: 'posZ', label: 'Z', color: 'text-sky-500', val: transform.posZ },
            ] as const
          ).map((row) => (
            <div key={row.key} className="flex items-center gap-2">
              <span className={`w-4 font-bold ${row.color}`}>{row.label}</span>
              <input
                type="number"
                step={1}
                value={Number(row.val.toFixed(2))}
                onChange={(e) => onChange({ [row.key]: Number(e.target.value) || 0 })}
                className="h-6 flex-1 rounded border border-studio-border-strong bg-studio-panel px-2 font-mono text-studio-fg outline-none focus-visible:border-primary"
              />
              <span className="w-6 text-[10px] text-studio-fg-muted">mm</span>
            </div>
          ))}
          <div className="flex gap-1.5 pt-1">
            <button
              type="button"
              onClick={onCenterOnPlate}
              className="flex-1 rounded border border-studio-border-strong bg-studio-elevated px-2 py-1 text-[10.5px] font-medium text-studio-fg hover:bg-studio-panel cursor-pointer"
            >
              {bi('Đặt giữa bàn', 'Center')}
            </button>
            <button
              type="button"
              onClick={onDropToBed}
              className="flex-1 rounded border border-studio-border-strong bg-studio-elevated px-2 py-1 text-[10.5px] font-medium text-studio-fg hover:bg-studio-panel cursor-pointer"
            >
              {bi('Hạ sát bàn', 'Drop to bed')}
            </button>
          </div>
        </div>
      )}

      {tool === 'rotate' && (
        <div className="space-y-2">
          {(
            [
              { key: 'rotX', label: 'X', color: 'text-rose-500', val: transform.rotX },
              { key: 'rotY', label: 'Y', color: 'text-emerald-500', val: transform.rotY },
              { key: 'rotZ', label: 'Z', color: 'text-sky-500', val: transform.rotZ },
            ] as const
          ).map((row) => (
            <div key={row.key} className="flex items-center gap-1.5">
              <span className={`w-4 font-bold ${row.color}`}>{row.label}</span>
              <input
                type="number"
                step={5}
                value={Math.round(row.val)}
                onChange={(e) => onChange({ [row.key]: Number(e.target.value) || 0 })}
                className="h-6 min-w-0 flex-1 rounded border border-studio-border-strong bg-studio-panel px-2 font-mono text-studio-fg outline-none focus-visible:border-primary"
              />
              <button
                type="button"
                onClick={() => onChange({ [row.key]: (Math.round(row.val) + 90) % 360 })}
                className="rounded border border-studio-border bg-studio-elevated px-1.5 py-0.5 text-[10px] font-mono text-studio-fg hover:border-primary cursor-pointer"
              >
                +90°
              </button>
            </div>
          ))}
          <div className="flex justify-end pt-0.5">
            <button
              type="button"
              onClick={() => onChange({ rotX: 0, rotY: 0, rotZ: 0 })}
              className="inline-flex items-center gap-1 rounded border border-studio-border-strong bg-studio-elevated px-2 py-1 text-[10.5px] text-studio-fg hover:bg-studio-panel cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset 0°
            </button>
          </div>
        </div>
      )}

      {tool === 'scale' && (
        <div className="space-y-2">
          {(
            [
              { axis: 'x', label: 'X', color: 'text-rose-500', mm: sizeX, pct: transform.scaleX },
              { axis: 'y', label: 'Y', color: 'text-emerald-500', mm: sizeY, pct: transform.scaleY },
              { axis: 'z', label: 'Z', color: 'text-sky-500', mm: sizeZ, pct: transform.scaleZ },
            ] as const
          ).map((row) => (
            <div key={row.axis} className="flex items-center gap-1.5">
              <span className={`w-4 font-bold ${row.color}`}>{row.label}</span>
              <input
                type="number"
                step={0.5}
                min={0.5}
                value={Number(row.mm.toFixed(2))}
                onChange={(e) => setSizeMm(row.axis, Number(e.target.value) || 1)}
                className="h-6 w-[76px] rounded border border-studio-border-strong bg-studio-panel px-1.5 font-mono text-studio-fg outline-none focus-visible:border-primary"
              />
              <span className="text-[9.5px] text-studio-fg-muted">mm</span>
              <input
                type="number"
                step={5}
                min={5}
                max={1000}
                value={Math.round(row.pct)}
                onChange={(e) => setScalePct(row.axis, Number(e.target.value) || 100)}
                className="h-6 w-[56px] rounded border border-studio-border-strong bg-studio-panel px-1.5 font-mono text-studio-fg outline-none focus-visible:border-primary"
              />
              <span className="text-[9.5px] text-studio-fg-muted">%</span>
            </div>
          ))}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setUniformScale((u) => !u)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10.5px] cursor-pointer ${
                uniformScale
                  ? 'border-primary/60 bg-primary/15 text-primary font-medium'
                  : 'border-studio-border-strong bg-studio-elevated text-studio-fg-secondary'
              }`}
            >
              {uniformScale ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {bi('Tỷ lệ đồng nhất', 'Uniform scale')}
            </button>
            <button
              type="button"
              onClick={() => onChange({ scaleX: 100, scaleY: 100, scaleZ: 100 })}
              className="rounded border border-studio-border-strong bg-studio-elevated px-2 py-1 text-[10.5px] text-studio-fg hover:bg-studio-panel cursor-pointer"
            >
              100%
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
