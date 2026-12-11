import { cn } from '@/lib/utils';

export interface BrandVisualStyle {
  label: string;
  pillClass: string;
  textClass: string;
  barClass: string;
  dotClass: string;
  accentBorderClass: string;
}

export function getBrandVisual(brand: string): BrandVisualStyle {
  const b = brand.toLowerCase();
  if (b === 'bambu') {
    return {
      label: 'Bambu Lab',
      pillClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      barClass: 'bg-emerald-500',
      dotClass: 'bg-emerald-500',
      accentBorderClass: 'border-emerald-500/40',
    };
  }
  if (b === 'anycubic') {
    return {
      label: 'Anycubic',
      pillClass: 'bg-orange-500/10 text-orange-700 dark:text-orange-300',
      textClass: 'text-orange-700 dark:text-orange-400',
      barClass: 'bg-orange-500',
      dotClass: 'bg-orange-500',
      accentBorderClass: 'border-orange-500/40',
    };
  }
  if (b === 'flashforge') {
    return {
      label: 'FlashForge',
      pillClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
      textClass: 'text-rose-700 dark:text-rose-400',
      barClass: 'bg-rose-500',
      dotClass: 'bg-rose-500',
      accentBorderClass: 'border-rose-500/40',
    };
  }
  return {
    label: 'Elegoo',
    pillClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
    textClass: 'text-blue-700 dark:text-blue-400',
    barClass: 'bg-blue-500',
    dotClass: 'bg-blue-500',
    accentBorderClass: 'border-blue-500/40',
  };
}

/**
 * Quiet borderless inline brand marker (Linear/Vercel style — no heavy rectangular pill box).
 */
export function BrandBadge({
  brand,
  model,
  className,
}: {
  brand: string;
  model?: string;
  className?: string;
}) {
  const v = getBrandVisual(brand);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs leading-4 whitespace-nowrap text-muted-foreground',
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', v.dotClass)} aria-hidden="true" />
      <span className="font-medium text-foreground/85">{v.label}</span>
      {model && <span className="font-mono text-[11px] text-muted-foreground">{model}</span>}
    </span>
  );
}
