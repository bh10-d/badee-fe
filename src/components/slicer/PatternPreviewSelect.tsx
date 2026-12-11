import { ChevronDown } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';

interface PatternSelectProps {
  value: string;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/** Crisp 16x16 SVG preview icon matching ElegooSlicer / OrcaSlicer infill & surface patterns */
export const PatternPreviewSvg: React.FC<{ pattern: string; className?: string }> = ({
  pattern,
  className = 'h-4 w-4 shrink-0',
}) => {
  const p = pattern.toLowerCase();

  const renderPaths = () => {
    if (p.includes('gyroid')) {
      return (
        <>
          <path d="M1 4 Q5 1 8 4 T15 4" />
          <path d="M1 8 Q5 5 8 8 T15 8" />
          <path d="M1 12 Q5 9 8 12 T15 12" />
          <path d="M4 1 Q1 5 4 8 T4 15" opacity="0.65" />
          <path d="M12 1 Q9 5 12 8 T12 15" opacity="0.65" />
        </>
      );
    }
    if (p.includes('honeycomb') || p.includes('tri-hexagon') || p.includes('hex')) {
      return (
        <>
          <polygon points="5,2 9,2 11,5.5 9,9 5,9 3,5.5" />
          <polygon points="11,5.5 15,5.5 15,12.5 11,12.5 9,9" />
          <polygon points="1,9 5,9 7,12.5 5,15 1,15" />
        </>
      );
    }
    if (p.includes('triangle')) {
      return (
        <>
          <path d="M1 14 L8 2 L15 14 Z" />
          <path d="M4.5 8 L11.5 8 L8 14 Z" />
          <path d="M1 2 L15 2" opacity="0.5" />
        </>
      );
    }
    if (p.includes('cubic')) {
      return (
        <>
          <path d="M1 5 L8 1 L15 5 L8 9 Z" />
          <path d="M1 11 L8 7 L15 11 L8 15 Z" />
          <path d="M8 1 L8 15" opacity="0.7" />
        </>
      );
    }
    if (p.includes('concentric')) {
      return (
        <>
          <rect x="2" y="2" width="12" height="12" rx="1" />
          <rect x="5" y="5" width="6" height="6" rx="0.5" />
          <circle cx="8" cy="8" r="0.8" fill="currentColor" />
        </>
      );
    }
    if (p.includes('hilbert')) {
      return <path d="M2 2 H6 V6 H2 V10 H6 V14 H10 V10 H14 V14 M10 2 H14 V6 H10 V2" />;
    }
    if (p.includes('archimedean') || p.includes('spiral') || p.includes('octagram')) {
      return (
        <>
          <circle cx="8" cy="8" r="6" />
          <circle cx="8" cy="8" r="3.5" />
          <path d="M8 2 L14 8 L8 14 L2 8 Z" opacity="0.6" />
        </>
      );
    }
    if (p.includes('lightning')) {
      return <path d="M8 15 V10 L4 6 M8 10 L12 5 M4 6 L2 3 M12 5 L14 2 M8 10 V4" />;
    }
    if (p.includes('crosshatch') || p.includes('cross')) {
      return (
        <>
          <path d="M2 1 L15 14 M1 6 L10 15 M6 1 L15 10" />
          <path d="M14 1 L1 14 M15 6 L6 15 M10 1 L1 10" opacity="0.55" />
        </>
      );
    }
    if (p.includes('grid')) {
      return (
        <>
          <path d="M1 4 L4 1 M1 10 L10 1 M1 15 L15 1 M6 15 L15 6 M12 15 L15 12" />
          <path d="M1 12 L4 15 M1 6 L10 15 M1 1 L15 15 M6 1 L15 10 M12 1 L15 4" />
        </>
      );
    }
    if (p.includes('monotonic') || p.includes('aligned') || p.includes('line')) {
      return <path d="M1 5 L5 1 M1 10 L10 1 M1 15 L15 1 M6 15 L15 6 M11 15 L15 11" />;
    }
    if (p.includes('zig')) {
      return (
        <>
          <path d="M1 4 L4 1 L8 5 L12 1 L15 4" />
          <path d="M1 10 L4 7 L8 11 L12 7 L15 10" />
          <path d="M1 15 L4 12 L8 15 L12 12 L15 15" />
        </>
      );
    }
    if (p.includes('hollow')) {
      return <rect x="2.5" y="2.5" width="11" height="11" rx="1" strokeDasharray="2 1.5" />;
    }
    // Default / Rectilinear
    return (
      <>
        <path d="M1 4 L4 1 M1 9 L9 1 M1 14 L14 1 M5 15 L15 5 M10 15 L15 10" />
        <path d="M1 12 L4 15 M1 7 L9 15 M2 1 L15 14 M7 1 L15 9 M12 1 L15 4" opacity="0.5" />
      </>
    );
  };

  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="0.75" y="0.75" width="14.5" height="14.5" rx="1.8" strokeOpacity="0.35" />
      <g className="text-primary">{renderPaths()}</g>
    </svg>
  );
};

export const PatternPreviewSelect: React.FC<PatternSelectProps> = ({
  value,
  options,
  disabled,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const activeOpt = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={ref} className="relative w-[124px]">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="flex h-[22px] w-full items-center justify-between gap-1 rounded-[3px] border border-studio-border-strong bg-studio-input px-1.5 text-[11px] text-studio-fg outline-none hover:border-primary focus-visible:border-primary disabled:cursor-not-allowed cursor-pointer"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <PatternPreviewSvg
            pattern={activeOpt?.value ?? value}
            className="h-3.5 w-3.5 shrink-0 text-primary"
          />
          <span className="truncate">{activeOpt?.label ?? value}</span>
        </span>
        <ChevronDown className="h-3 w-3 shrink-0 text-studio-fg-muted" aria-hidden="true" />
      </button>

      {open && !disabled && (
        <div className="absolute right-0 z-50 mt-1 max-h-56 w-48 overflow-y-auto overscroll-contain rounded-[4px] border border-studio-border-strong bg-popover p-1 text-popover-foreground shadow-lg">
          {options.map((opt) => {
            const isSel = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-[3px] px-2 py-1 text-left text-[11px] transition-colors cursor-pointer ${
                  isSel
                    ? 'bg-primary font-medium text-primary-foreground'
                    : 'text-popover-foreground hover:bg-accent hover:text-accent-foreground'
                }`}
              >
                <PatternPreviewSvg
                  pattern={opt.value}
                  className={`h-4 w-4 shrink-0 ${isSel ? 'text-primary-foreground' : 'text-primary'}`}
                />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
