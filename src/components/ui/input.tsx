import { Check, ChevronDown } from 'lucide-react';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-md border border-input bg-card px-3 py-1 text-sm text-foreground transition-colors placeholder:text-muted-foreground hover:border-foreground/30 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

interface ParsedOption {
  value: string;
  label: string;
  disabled?: boolean;
}

function extractOptions(children: React.ReactNode): ParsedOption[] {
  const out: ParsedOption[] = [];
  const walk = (nodes: React.ReactNode) => {
    React.Children.forEach(nodes, (child) => {
      if (!React.isValidElement(child)) return;
      if (child.type === 'option') {
        const props = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
        const label =
          typeof props.children === 'string' || typeof props.children === 'number'
            ? String(props.children)
            : Array.isArray(props.children)
              ? props.children.map((c) => (c == null ? '' : String(c))).join('')
              : String(props.value ?? '');
        const value = props.value !== undefined ? String(props.value) : label;
        out.push({ value, label, disabled: props.disabled });
      } else if (child.props && typeof child.props === 'object' && 'children' in child.props) {
        walk((child.props as { children?: React.ReactNode }).children);
      }
    });
  };
  walk(children);
  return out;
}

/**
 * Custom Portal-rendered Select Dropdown (replaces raw OS-native `<select>` popups).
 * Drop-in compatible with standard `<Select value={...} onChange={...}><option .../></Select>`.
 */
export const Select = React.forwardRef<
  HTMLButtonElement,
  Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'ref'>
>(({ className, children, value, defaultValue, onChange, disabled, title, ...rest }, ref) => {
  const [open, setOpen] = React.useState(false);
  const [internalVal, setInternalVal] = React.useState<string>(() =>
    defaultValue !== undefined ? String(defaultValue) : '',
  );
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = React.useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  }>({ top: 0, left: 0, width: 160, openUp: false });

  const options = React.useMemo(() => extractOptions(children), [children]);
  const currentVal = value !== undefined ? String(value) : internalVal;
  const activeOpt = options.find((o) => o.value === currentVal) ?? options[0];

  const setRefs = (el: HTMLButtonElement | null) => {
    triggerRef.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) (ref as React.MutableRefObject<HTMLButtonElement | null>).current = el;
  };

  const updatePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 220 && rect.top > spaceBelow;
    setCoords({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.min(rect.left, window.innerWidth - Math.max(rect.width, 160) - 8),
      width: Math.max(rect.width, 130),
      openUp,
    });
  }, []);

  React.useEffect(() => {
    if (!open) return;
    updatePosition();
    const onDocDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, updatePosition]);

  const handleSelect = (val: string) => {
    if (value === undefined) setInternalVal(val);
    setOpen(false);
    if (onChange) {
      const synthetic = {
        target: { value: val, name: rest.name ?? '' },
        currentTarget: { value: val, name: rest.name ?? '' },
      } as unknown as React.ChangeEvent<HTMLSelectElement>;
      onChange(synthetic);
    }
  };

  return (
    <>
      <button
        ref={setRefs}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-label={rest['aria-label']}
        id={rest.id}
        title={title}
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        className={cn(
          'inline-flex h-9 items-center justify-between gap-2 rounded-md border border-input bg-card pl-3 pr-2.5 py-1 text-left text-sm text-foreground transition-colors hover:border-foreground/30 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer',
          className && /\bw-/.test(className) ? '' : 'w-full',
          open && 'border-ring ring-2 ring-ring/30',
          className,
        )}
      >
        <span className="truncate">{activeOpt?.label ?? currentVal}</span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open &&
        !disabled &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: coords.openUp ? undefined : coords.top,
              bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
              left: Math.max(8, coords.left),
              minWidth: coords.width,
              maxWidth: Math.min(340, window.innerWidth - 16),
            }}
            className="z-[9999] max-h-64 overflow-y-auto overscroll-contain rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg"
          >
            {options.map((opt) => {
              const isSel = opt.value === currentVal;
              return (
                <button
                  key={`${opt.value}-${opt.label}`}
                  type="button"
                  role="option"
                  aria-selected={isSel}
                  disabled={opt.disabled}
                  onClick={() => !opt.disabled && handleSelect(opt.value)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40',
                    isSel
                      ? 'bg-primary font-medium text-primary-foreground'
                      : 'text-popover-foreground hover:bg-accent hover:text-accent-foreground',
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSel && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
});
Select.displayName = 'Select';

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label className={cn('text-xs font-medium text-muted-foreground leading-none', className)} {...props} />
  );
}
