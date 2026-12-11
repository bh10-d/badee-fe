import type { LucideIcon } from 'lucide-react';
import type * as React from 'react';
import { cn } from '@/lib/utils';

export interface SubTabItem<T extends string> {
  id: T;
  label: string;
  count?: number | null;
  icon?: LucideIcon;
  dotClass?: string;
  highlightCount?: boolean;
}

interface SubTabBarProps<T extends string> {
  items: ReadonlyArray<SubTabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  compact?: boolean;
  rightSlot?: React.ReactNode;
  className?: string;
}

/**
 * Clean Linear / Vercel flat underline tab bar.
 * Renders the active bottom indicator INSIDE the button (zero -mb-px, zero overflow-y scrollbars).
 */
export function SubTabBar<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  compact = false,
  rightSlot,
  className,
}: SubTabBarProps<T>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border/80',
        className,
      )}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex max-w-full flex-wrap items-center gap-x-1 gap-y-0.5"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={cn(
                'relative inline-flex items-center gap-1.5 whitespace-nowrap font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm cursor-pointer',
                compact ? 'px-2.5 pb-2 pt-1 text-xs' : 'px-3 pb-2.5 pt-1 text-[13px]',
                active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.dotClass && (
                <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', item.dotClass)} aria-hidden="true" />
              )}
              {Icon && (
                <Icon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    active ? 'text-foreground' : 'text-muted-foreground/80',
                  )}
                  aria-hidden="true"
                />
              )}
              <span>{item.label}</span>
              {item.count !== undefined && item.count !== null && (
                <span
                  className={cn(
                    'font-mono text-[11px] leading-none tabular-nums',
                    item.highlightCount
                      ? 'rounded-full bg-primary/14 px-1.5 py-0.5 font-semibold text-primary'
                      : active
                        ? 'text-foreground/75'
                        : 'text-muted-foreground/75',
                  )}
                >
                  {item.count}
                </span>
              )}
              {active && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-foreground"
                />
              )}
            </button>
          );
        })}
      </div>

      {rightSlot && <div className="flex flex-wrap items-center gap-2 pb-2">{rightSlot}</div>}
    </div>
  );
}
