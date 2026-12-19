import { Box, Scan } from 'lucide-react';
import type { RefObject } from 'react';
import type { CameraPreset } from '@/components/slicer/viewport/viewport.types';
import { useI18n } from '@/lib/i18n';

interface ViewportViewCubeProps {
  cubeElRef: RefObject<HTMLDivElement | null>;
  onSelectCameraPreset: (view: CameraPreset) => void;
}

const SIZE = 54;
const HALF = SIZE / 2;

/**
 * Interactive 3D ViewCube matching Anycubic Slicer Next / BambuStudio / ElegooSlicer:
 * - 6 clickable faces (Front, Back, Top, Bottom, Left, Right) with warm orange hover highlight
 * - Colored 3D X (red) / Y (green) / Z (blue) axes attached to the cube origin
 * - Circular Fit/Iso reset button right next to the cube
 * - Zero React re-renders during 60fps orbit drag (parent updates `cubeElRef.current.style.transform` directly)
 */
export function ViewportViewCube({ cubeElRef, onSelectCameraPreset }: ViewportViewCubeProps) {
  const { bi } = useI18n();

  const faceBase =
    'absolute inset-0 flex items-center justify-center border border-slate-400/75 bg-[#cfd4da] text-[10px] font-semibold text-slate-700 select-none cursor-pointer transition-colors hover:bg-[#eab383] hover:text-slate-900 shadow-inner';

  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-20 flex items-end gap-2.5 select-none">
      {/* 3D Perspective Stage */}
      <div
        className="relative flex items-center justify-center"
        style={{ width: 78, height: 78, perspective: 260 }}
      >
        <div
          ref={cubeElRef}
          style={{
            width: SIZE,
            height: SIZE,
            position: 'relative',
            transformStyle: 'preserve-3d',
            transform: 'rotateX(-28deg) rotateY(-32deg)',
            willChange: 'transform',
          }}
        >
          {/* Front (+Z) */}
          <button
            type="button"
            title={bi('Mặt trước (Front)', 'Front View')}
            onClick={() => onSelectCameraPreset('front')}
            className={faceBase}
            style={{ transform: `translateZ(${HALF}px)` }}
          >
            Front
          </button>
          {/* Back (-Z) */}
          <button
            type="button"
            title={bi('Mặt sau (Back)', 'Back View')}
            onClick={() => onSelectCameraPreset('back')}
            className={faceBase}
            style={{ transform: `rotateY(180deg) translateZ(${HALF}px)` }}
          >
            Back
          </button>
          {/* Right (+X) */}
          <button
            type="button"
            title={bi('Mặt phải (Right)', 'Right View')}
            onClick={() => onSelectCameraPreset('right')}
            className={faceBase}
            style={{ transform: `rotateY(90deg) translateZ(${HALF}px)` }}
          >
            Right
          </button>
          {/* Left (-X) */}
          <button
            type="button"
            title={bi('Mặt trái (Left)', 'Left View')}
            onClick={() => onSelectCameraPreset('left')}
            className={faceBase}
            style={{ transform: `rotateY(-90deg) translateZ(${HALF}px)` }}
          >
            Left
          </button>
          {/* Top (+Y) */}
          <button
            type="button"
            title={bi('Nhìn từ trên (Top)', 'Top View')}
            onClick={() => onSelectCameraPreset('top')}
            className={faceBase}
            style={{ transform: `rotateX(90deg) translateZ(${HALF}px)` }}
          >
            Top
          </button>
          {/* Bottom (-Y) */}
          <button
            type="button"
            title={bi('Nhìn từ dưới (Bottom)', 'Bottom View')}
            onClick={() => onSelectCameraPreset('bottom')}
            className={faceBase}
            style={{ transform: `rotateX(-90deg) translateZ(${HALF}px)` }}
          >
            Bot
          </button>

          {/* 3D X (Red), Z (Blue - Up), Y (Green - Depth) Axis Bars anchored at front-bottom-left corner */}
          {/* X-axis (Red, along bottom-front edge toward +X) */}
          <div
            className="pointer-events-none absolute left-0 bottom-0 h-[2.5px] bg-[#f43f5e]"
            style={{
              width: SIZE + 10,
              transformOrigin: 'left center',
              transform: `translateZ(${HALF + 1}px)`,
            }}
          >
            <span className="absolute -right-3 -top-2 text-[10px] font-bold text-[#f43f5e]">X</span>
          </div>

          {/* Z-axis (Blue, along front-left vertical edge pointing Up) */}
          <div
            className="pointer-events-none absolute left-0 bottom-0 w-[2.5px] bg-[#3b82f6]"
            style={{
              height: SIZE + 10,
              transformOrigin: 'center bottom',
              transform: `translateZ(${HALF + 1}px)`,
            }}
          >
            <span className="absolute -top-3.5 -left-1 text-[10px] font-bold text-[#3b82f6]">Z</span>
          </div>

          {/* Y-axis (Green, along bottom-left depth edge pointing into -Z) */}
          <div
            className="pointer-events-none absolute left-0 bottom-0 h-[2.5px] bg-[#22c55e]"
            style={{
              width: SIZE + 10,
              transformOrigin: 'left center',
              transform: `translateZ(${HALF + 1}px) rotateY(90deg)`,
            }}
          >
            <span
              className="absolute -right-3 -top-2 text-[10px] font-bold text-[#22c55e]"
              style={{ transform: 'rotateY(-90deg)' }}
            >
              Y
            </span>
          </div>
        </div>
      </div>

      {/* Circular Fit / Center-on-Active-Plate Button (exact match to Anycubic Slicer Next) */}
      <button
        type="button"
        title={bi('Đưa camera về góc Iso & căn giữa bàn đang chọn', 'Reset to Isometric & Center Active Plate')}
        onClick={() => onSelectCameraPreset('iso')}
        className="relative mb-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-400/60 bg-[#e2e6eb] text-slate-700 shadow-md transition-colors hover:border-primary hover:bg-white hover:text-primary cursor-pointer"
      >
        <Scan className="h-4.5 w-4.5" />
        <Box className="absolute h-2.5 w-2.5" />
      </button>
    </div>
  );
}
