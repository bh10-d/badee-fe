import { X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type PlateSurfaceOption = 'textured_pei' | 'smooth_pei' | 'cool_plate' | 'engineering' | 'supertack';

interface SlicerPlateQuickDockProps {
  open: boolean;
  plateName: string;
  plateIndex: number;
  locked: boolean;
  plateSurface: PlateSurfaceOption;
  printSequence: 'by_layer' | 'by_object';
  onClose: () => void;
  onChangePlateSurface: (surface: PlateSurfaceOption) => void;
  onChangePrintSequence: (seq: 'by_layer' | 'by_object') => void;
  onRenamePlate: (nextName: string) => void;
}

const BED_SURFACE_OPTIONS: Array<{ value: PlateSurfaceOption; labelVi: string; labelEn: string }> = [
  { value: 'textured_pei', labelVi: 'Textured PEI (Nhám)', labelEn: 'Textured PEI Plate' },
  { value: 'smooth_pei', labelVi: 'Smooth PEI / High Temp', labelEn: 'Smooth PEI / High Temp' },
  { value: 'cool_plate', labelVi: 'Cool Plate (Tấm lạnh)', labelEn: 'Cool Plate' },
  { value: 'supertack', labelVi: 'SuperTack Plate', labelEn: 'SuperTack Plate' },
  { value: 'engineering', labelVi: 'Engineering Plate', labelEn: 'Engineering Plate' },
];

/**
 * Compact Plate Settings popover opened when clicking the flat 3D Settings icon
 * rendered directly on the right edge of any build plate in SlicerViewport3D.
 */
export function SlicerPlateQuickDock({
  open,
  plateName,
  plateIndex,
  locked,
  plateSurface,
  printSequence,
  onClose,
  onChangePlateSurface,
  onChangePrintSequence,
  onRenamePlate,
}: SlicerPlateQuickDockProps) {
  const { bi } = useI18n();

  if (!open) return null;

  return (
    <div className="pointer-events-auto absolute top-12 right-3 z-30 w-[256px] space-y-2.5 rounded-[6px] border border-studio-border-strong bg-studio-panel/96 p-2.5 text-[11px] shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-studio-border pb-1.5">
        <span className="font-semibold text-studio-fg">
          {bi('Cài đặt tấm Plate', 'Plate Settings')} · {String(plateIndex + 1).padStart(2, '0')}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1">
        <label className="block text-[10px] font-medium text-studio-fg-muted">
          {bi('Tên tấm Plate', 'Plate Name')}
        </label>
        <input
          type="text"
          value={plateName}
          disabled={locked}
          onChange={(e) => onRenamePlate(e.target.value)}
          className="h-6 w-full rounded border border-studio-border-strong bg-studio-input px-2 text-[11px] text-studio-fg outline-none focus-visible:border-primary disabled:opacity-50"
        />
      </div>

      <div className="space-y-1">
        <label className="block text-[10px] font-medium text-studio-fg-muted">
          {bi('Loại bề mặt bàn in (Bed Type)', 'Bed Surface Type')}
        </label>
        <select
          value={plateSurface}
          disabled={locked}
          onChange={(e) => onChangePlateSurface(e.target.value as PlateSurfaceOption)}
          className="h-7 w-full rounded border border-studio-border-strong bg-studio-input px-2 text-[11px] text-studio-fg outline-none focus-visible:border-primary disabled:opacity-50"
        >
          {BED_SURFACE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {bi(opt.labelVi, opt.labelEn)}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="block text-[10px] font-medium text-studio-fg-muted">
          {bi('Thứ tự in (Print Sequence)', 'Print Sequence')}
        </label>
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              { id: 'by_layer', label: bi('Theo lớp (Layer)', 'By Layer') },
              { id: 'by_object', label: bi('Từng vật (Object)', 'By Object') },
            ] as const
          ).map((seq) => (
            <button
              key={seq.id}
              type="button"
              disabled={locked}
              onClick={() => onChangePrintSequence(seq.id)}
              className={cn(
                'rounded border px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer disabled:opacity-50',
                printSequence === seq.id
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'border-studio-border bg-studio-input text-studio-fg-muted hover:text-studio-fg',
              )}
            >
              {seq.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
