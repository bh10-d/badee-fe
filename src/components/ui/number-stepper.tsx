import { ChevronDown, ChevronUp } from 'lucide-react';
import type React from 'react';
import { cn } from '@/lib/utils';

interface NumberStepperProps {
  value: number | '';
  onChange: (value: number | '') => void;
  min?: number;
  max?: number;
  step?: number;
  isInt?: boolean;
  unit?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

/**
 * Custom styled numeric input with crisp stacked ▲/▼ stepper buttons.
 * Uses native Light & Dark semantic studio tokens (zero hardcoded dark hexes).
 */
export const NumberStepper: React.FC<NumberStepperProps> = ({
  value,
  onChange,
  min,
  max,
  step,
  isInt = false,
  unit,
  disabled = false,
  className,
  ariaLabel,
}) => {
  const effectiveStep = step ?? (isInt ? 1 : 0.1);

  const applyDelta = (dir: 1 | -1) => {
    if (disabled) return;
    const base = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    const raw = base + dir * effectiveStep;
    const rounded = isInt ? Math.round(raw) : Math.round(raw * 1000) / 1000;
    const clamped =
      min !== undefined && rounded < min ? min : max !== undefined && rounded > max ? max : rounded;
    onChange(clamped);
  };

  return (
    <div
      className={cn(
        'relative flex h-[22px] w-[124px] items-center overflow-hidden rounded-[3px] border border-studio-border-strong bg-studio-input transition-colors focus-within:border-primary',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      {/* Compact ▲/▼ Stepper Column on Left */}
      <div className="flex h-full w-4 shrink-0 flex-col border-r border-studio-border bg-studio-surface">
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => applyDelta(1)}
          aria-label="Increase value"
          className="flex flex-1 items-center justify-center text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronUp className="h-2.5 w-2.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => applyDelta(-1)}
          aria-label="Decrease value"
          className="flex flex-1 items-center justify-center border-t border-studio-border text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronDown className="h-2.5 w-2.5" aria-hidden="true" />
        </button>
      </div>

      <input
        type="number"
        disabled={disabled}
        step={isInt ? 1 : 'any'}
        min={min}
        max={max}
        aria-label={ariaLabel}
        value={value === '' ? '' : value}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === '' ? '' : Number(v));
        }}
        className={cn(
          'h-full min-w-0 flex-1 bg-transparent pl-1.5 text-left font-mono text-[11px] text-studio-fg outline-none disabled:cursor-not-allowed',
          unit ? 'pr-7' : 'pr-1.5',
        )}
      />

      {unit && (
        <span
          className="pointer-events-none absolute right-1.5 max-w-[30px] truncate text-[10px] text-studio-fg-muted"
          title={unit}
        >
          {unit}
        </span>
      )}
    </div>
  );
};
