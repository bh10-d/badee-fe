import { HelpCircle, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  type LayerHeightProfile,
  layerHeightToRgb,
  paintLayerHeightBand,
  sampleLayerHeightAtZ,
} from '../../../lib/variable-layer-height';

interface VariableLayerHeightPanelProps {
  open: boolean;
  objectName: string;
  objectHeightMm: number;
  minLayerHeight: number;
  baseLayerHeight: number;
  maxLayerHeight: number;
  qualitySpeed: number;
  smoothRadius: number;
  keepMin: boolean;
  profile: LayerHeightProfile;
  onChangeQualitySpeed: (v: number) => void;
  onChangeSmoothRadius: (v: number) => void;
  onChangeKeepMin: (v: boolean) => void;
  onApplyAdaptive: () => void;
  onApplySmooth: () => void;
  onReset: () => void;
  onUpdateProfile: (next: LayerHeightProfile) => void;
  onClose: () => void;
  bi: (vi: string, en: string) => string;
}

export function VariableLayerHeightPanel({
  open,
  objectName,
  objectHeightMm,
  minLayerHeight,
  baseLayerHeight,
  maxLayerHeight,
  qualitySpeed,
  smoothRadius,
  keepMin,
  profile,
  onChangeQualitySpeed,
  onChangeSmoothRadius,
  onChangeKeepMin,
  onApplyAdaptive,
  onApplySmooth,
  onReset,
  onUpdateProfile,
  onClose,
  bi,
}: VariableLayerHeightPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingBtnRef = useRef<number | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ yPct: number; zMm: number; hMm: number } | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  // Redraw the full-height right-edge layer height curve strip whenever profile/params change
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 44;
    const cssH = canvas.clientHeight || 520;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const objH = Math.max(0.4, objectHeightMm);
    const spanH = Math.max(0.02, maxLayerHeight - minLayerHeight);

    // 1. Horizontal color bands (green = fine, gray = base, orange = coarse)
    const rows = Math.max(120, Math.min(cssH, 600));
    const rowPx = cssH / rows;
    for (let r = 0; r < rows; r++) {
      // Top of bar = objH, Bottom of bar = 0
      const zMm = objH * (1 - (r + 0.5) / rows);
      const h = sampleLayerHeightAtZ(profile, zMm, baseLayerHeight);
      const [cr, cg, cb] = layerHeightToRgb(h, minLayerHeight, baseLayerHeight, maxLayerHeight);
      ctx.fillStyle = `rgb(${Math.round(cr * 255)}, ${Math.round(cg * 255)}, ${Math.round(cb * 255)})`;
      ctx.fillRect(0, r * rowPx, cssW, rowPx + 0.75);
    }

    // 2. Subtle reference line for baseLayerHeight
    const baseX = ((baseLayerHeight - minLayerHeight) / spanH) * (cssW - 8) + 4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(baseX, 0);
    ctx.lineTo(baseX, cssH);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. Crisp blue layer-height curve line (1:1 with BambuStudio / Anycubic Slicer Next)
    ctx.strokeStyle = '#0000ee';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * rowPx;
      const zMm = objH * (1 - (r + 0.5) / rows);
      const h = sampleLayerHeightAtZ(profile, zMm, baseLayerHeight);
      const x = ((h - minLayerHeight) / spanH) * (cssW - 8) + 4;
      if (r === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }, [open, profile, objectHeightMm, minLayerHeight, baseLayerHeight, maxLayerHeight]);

  if (!open) return null;

  const paintAtClientY = (clientY: number, button: number, shiftKey: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const yRatio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    const zMm = objectHeightMm * (1 - yRatio);
    const bandRadiusMm = Math.max(2, objectHeightMm * (0.04 + smoothRadius * 0.008));

    let delta = 0;
    if (shiftKey && button === 2) {
      // Shift + Right-click: pull back toward baseLayerHeight
      const curH = sampleLayerHeightAtZ(profile, zMm, baseLayerHeight);
      delta = (baseLayerHeight - curH) * 0.5;
    } else if (button === 2) {
      // Right-click: coarsen (thicker layer)
      delta = 0.018;
    } else {
      // Left-click: refine (finer layer)
      delta = -0.018;
    }

    const next = paintLayerHeightBand(
      profile,
      zMm,
      delta,
      bandRadiusMm,
      minLayerHeight,
      maxLayerHeight,
    );
    onUpdateProfile(next);
    setHoverInfo({
      yPct: yRatio * 100,
      zMm,
      hMm: sampleLayerHeightAtZ(next, zMm, baseLayerHeight),
    });
  };

  return (
    <>
      {/* TOP POPOVER (matches Anycubic Slicer Next / BambuStudio Variable Layer Height) */}
      <div className="absolute top-12 left-1/2 -translate-x-1/2 z-30 w-[330px] max-w-[calc(100%-80px)] rounded-[8px] border border-studio-border-strong bg-studio-surface/96 p-3 text-[11px] shadow-xl backdrop-blur-md">
        <div className="mb-2 flex items-center justify-between border-b border-studio-border pb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-semibold text-studio-fg truncate">
              {bi('Chiều cao lớp biến thiên', 'Variable Layer Height')}
            </span>
            <span className="truncate text-[10px] text-studio-fg-muted">· {objectName}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {/* Row 1: Adaptive + Quality/Speed */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onApplyAdaptive}
              className="w-[68px] shrink-0 rounded border border-studio-border-strong bg-studio-elevated px-2 py-1 text-center font-medium text-studio-fg hover:border-primary hover:bg-primary hover:text-white transition-colors cursor-pointer"
            >
              Adaptive
            </button>
            <span className="w-[74px] shrink-0 text-[10.5px] text-studio-fg-secondary">
              Quality / Speed
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={qualitySpeed}
              onChange={(e) => onChangeQualitySpeed(Number(e.target.value))}
              className="h-1.5 min-w-0 flex-1 accent-primary cursor-pointer"
            />
            <input
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={qualitySpeed.toFixed(2)}
              onChange={(e) =>
                onChangeQualitySpeed(Math.max(0, Math.min(1, Number(e.target.value) || 0)))
              }
              className="h-6 w-12 shrink-0 rounded border border-studio-border-strong bg-studio-panel px-1 text-center font-mono text-[10.5px] text-studio-fg outline-none focus-visible:border-primary"
            />
          </div>

          {/* Row 2: Smooth + Radius */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onApplySmooth}
              className="w-[68px] shrink-0 rounded border border-studio-border-strong bg-studio-elevated px-2 py-1 text-center font-medium text-studio-fg hover:border-primary hover:bg-primary hover:text-white transition-colors cursor-pointer"
            >
              Smooth
            </button>
            <span className="w-[74px] shrink-0 text-[10.5px] text-studio-fg-secondary">Radius</span>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={smoothRadius}
              onChange={(e) => onChangeSmoothRadius(Number(e.target.value))}
              className="h-1.5 min-w-0 flex-1 accent-primary cursor-pointer"
            />
            <input
              type="number"
              min={1}
              max={10}
              step={1}
              value={smoothRadius}
              onChange={(e) =>
                onChangeSmoothRadius(Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 1))))
              }
              className="h-6 w-12 shrink-0 rounded border border-studio-border-strong bg-studio-panel px-1 text-center font-mono text-[10.5px] text-studio-fg outline-none focus-visible:border-primary"
            />
          </div>

          {/* Row 3: Keep min + Help + Reset */}
          <div className="flex items-center justify-between pt-0.5">
            <label className="flex items-center gap-1.5 text-[11px] text-studio-fg cursor-pointer select-none">
              <input
                type="checkbox"
                checked={keepMin}
                onChange={(e) => onChangeKeepMin(e.target.checked)}
                className="h-3.5 w-3.5 accent-primary cursor-pointer"
              />
              Keep min
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHelp((v) => !v)}
                title={bi('Hướng dẫn chỉnh thanh bên phải', 'How to edit the curve bar')}
                className="rounded-full p-0.5 text-primary hover:bg-primary/10 cursor-pointer"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onReset}
                className="rounded border border-studio-border-strong bg-studio-elevated px-2.5 py-1 font-medium text-studio-fg hover:bg-studio-panel cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>

          {showHelp && (
            <div className="rounded bg-studio-panel px-2 py-1.5 text-[10px] text-studio-fg-secondary space-y-0.5 border border-studio-border">
              <div>• {bi('Chuột trái trên thanh phải: làm mịn lớp (xanh lá)', 'Left-drag right bar: finer layers (green)')}</div>
              <div>• {bi('Chuột phải trên thanh phải: làm dày lớp (cam)', 'Right-drag right bar: coarser layers (orange)')}</div>
              <div>• {bi('Shift + Chuột phải: đưa về lớp chuẩn', 'Shift + Right-drag: reset toward base height')}</div>
            </div>
          )}
        </div>
      </div>

      {/* FULL-HEIGHT RIGHT-EDGE INTERACTIVE LAYER-HEIGHT CURVE BAR */}
      <div
        className="absolute top-0 right-0 bottom-0 z-20 flex w-[46px] flex-col border-l border-studio-border-strong bg-studio-surface/90 shadow-lg select-none"
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="relative flex-1 cursor-ns-resize">
          <canvas
            ref={canvasRef}
            className="h-full w-full block"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              draggingBtnRef.current = e.button;
              paintAtClientY(e.clientY, e.button, e.shiftKey);
            }}
            onPointerMove={(e) => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              const rect = canvas.getBoundingClientRect();
              const yRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
              const zMm = objectHeightMm * (1 - yRatio);
              if (draggingBtnRef.current !== null) {
                paintAtClientY(e.clientY, draggingBtnRef.current, e.shiftKey);
              } else {
                setHoverInfo({
                  yPct: yRatio * 100,
                  zMm,
                  hMm: sampleLayerHeightAtZ(profile, zMm, baseLayerHeight),
                });
              }
            }}
            onPointerUp={(e) => {
              draggingBtnRef.current = null;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            onPointerLeave={() => {
              draggingBtnRef.current = null;
              setHoverInfo(null);
            }}
          />

          {/* Hover Z & layer height badge */}
          {hoverInfo && (
            <div
              className="pointer-events-none absolute right-[50px] -translate-y-1/2 whitespace-nowrap rounded bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] text-white shadow-md"
              style={{ top: `${hoverInfo.yPct}%` }}
            >
              Z {hoverInfo.zMm.toFixed(1)}mm · <span className="text-emerald-300">{hoverInfo.hMm.toFixed(2)}mm</span>
            </div>
          )}
        </div>
        <div className="flex justify-between border-t border-studio-border bg-studio-panel px-1 py-0.5 font-mono text-[8.5px] text-studio-fg-muted">
          <span>{minLayerHeight.toFixed(2)}</span>
          <span>{maxLayerHeight.toFixed(2)}</span>
        </div>
      </div>
    </>
  );
}
