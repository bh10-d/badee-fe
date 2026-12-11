import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CheckboxProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
}

/**
 * Custom shadcn/ui Checkbox primitive — replaces raw browser checkbox styling.
 */
export function Checkbox({
  checked,
  onCheckedChange,
  disabled,
  className,
  id,
  'aria-label': ariaLabel,
}: CheckboxProps) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: Custom accessible checkbox primitive for consistent cross-browser light/dark rendering
    <button
      id={id}
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-[color,background-color,border-color] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-45',
        checked
          ? 'border-primary bg-primary text-primary-foreground shadow-xs'
          : 'border-input bg-background/60 hover:border-foreground/40',
        className,
      )}
    >
      {checked && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
    </button>
  );
}
