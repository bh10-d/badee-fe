import { Droplets, Layers } from 'lucide-react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { UnifiedPrinterState } from '@/types';
import { FILAMENT_MATERIALS, SPOOL_COLOR_SWATCHES } from './console-helpers';

interface Props {
  printerId: string;
  rackName: string;
  rack: UnifiedPrinterState['filamentRack'];
  slots: NonNullable<UnifiedPrinterState['filamentSlots']>;
  totalSlots: number;
  isPrintActive: boolean;
  canEditSlots: boolean;
  busy: boolean;
  editingSlot: number | null;
  slotMaterial: string;
  slotColor: string;
  onChangeEditingSlot: (slot: number | null) => void;
  onChangeSlotMaterial: (mat: string) => void;
  onChangeSlotColor: (hex: string) => void;
  runAction: (fn: () => Promise<unknown>, refreshAfter?: boolean) => Promise<void>;
}

export function ConsoleFilamentRack({
  printerId,
  rackName,
  rack,
  slots,
  totalSlots,
  isPrintActive,
  canEditSlots,
  busy,
  editingSlot,
  slotMaterial,
  slotColor,
  onChangeEditingSlot,
  onChangeSlotMaterial,
  onChangeSlotColor,
  runAction,
}: Props) {
  const { bi } = useI18n();

  return (
    <section className="space-y-3.5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold tracking-[-0.01em] text-foreground">
          <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> {rackName}
          {(rack?.humidityPct != null || rack?.tempC != null) && (
            <span className="inline-flex items-center gap-1 rounded bg-primary/12 px-1.5 py-0.5 font-mono text-[10px] font-medium text-primary tabular">
              <Droplets className="h-3 w-3" aria-hidden="true" />
              {rack?.humidityPct != null ? `${rack.humidityPct}%` : '--'}
              {rack?.tempC != null ? ` · ${rack.tempC}°C` : ''}
            </span>
          )}
        </h3>
        <Badge variant={isPrintActive ? 'warning' : 'outline'}>
          {isPrintActive
            ? bi('Đang khóa', 'Locked')
            : totalSlots <= 1
              ? bi('1 Khe', '1 Slot')
              : canEditSlots
                ? `${totalSlots} ${bi('Khe · Nhấn để sửa', 'Bays · Click bay')}`
                : `${totalSlots} ${bi('Khe (Chỉ xem)', 'Bays (Read-only)')}`}
        </Badge>
      </div>
      <div className="space-y-3">
        {rack?.note && totalSlots <= 1 && (
          <div className="border-l-2 border-l-border-strong pl-2.5 text-[11px] text-muted-foreground">
            {rack.note}
          </div>
        )}
        <div
          className={cn(
            'grid gap-2',
            slots.length <= 1 ? 'grid-cols-1' : slots.length === 2 ? 'grid-cols-2' : 'grid-cols-4',
          )}
        >
          {slots.map((s) => {
            const isEditing = canEditSlots && editingSlot === s.slot;
            return (
              <button
                key={s.slot}
                type="button"
                disabled={!canEditSlots}
                onClick={() => {
                  if (!canEditSlots) return;
                  if (isEditing) {
                    onChangeEditingSlot(null);
                  } else {
                    onChangeEditingSlot(s.slot);
                    onChangeSlotMaterial(s.material === 'Empty' ? 'PLA' : s.material);
                    onChangeSlotColor(/^#[0-9a-fA-F]{6}$/.test(s.colorHex) ? s.colorHex : '#212721');
                  }
                }}
                className={cn(
                  'flex flex-col items-center gap-1.5 rounded-md border p-2.5 text-center transition-colors',
                  canEditSlots && 'cursor-pointer hover:border-border-strong',
                  isEditing
                    ? 'border-primary bg-primary/10'
                    : s.status === 'active'
                      ? 'border-primary/45 bg-background'
                      : 'border-border/70 bg-background/70',
                )}
              >
                <span className="text-[10px] font-semibold text-muted-foreground tabular">
                  {s.label ?? `A${s.slot}`}
                </span>
                <span
                  className="h-7 w-7 rounded-full border border-border shadow-xs"
                  style={{ backgroundColor: s.colorHex }}
                  aria-hidden="true"
                />
                <span className="max-w-full truncate text-[11px] font-medium">{s.material}</span>
              </button>
            );
          })}
        </div>

        {canEditSlots && editingSlot !== null && (
          <div className="space-y-2.5 rounded-md border border-border/80 bg-background p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold">
                {bi('Chỉnh khe', 'Edit Bay')}{' '}
                {slots.find((x) => x.slot === editingSlot)?.label ?? `A${editingSlot}`}{' '}
                {bi('nhựa', 'Filament')}
              </span>
              <button
                type="button"
                className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={() => onChangeEditingSlot(null)}
              >
                {bi('Đóng', 'Close')}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {SPOOL_COLOR_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  aria-label={`Select ${sw.label}`}
                  onClick={() => onChangeSlotColor(sw.hex)}
                  className={cn(
                    'h-6 w-6 rounded-full border transition-transform cursor-pointer',
                    slotColor.toLowerCase() === sw.hex.toLowerCase()
                      ? 'scale-110 border-primary ring-2 ring-primary'
                      : 'border-border hover:scale-105',
                  )}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
              <input
                type="color"
                value={slotColor}
                onChange={(e) => onChangeSlotColor(e.target.value)}
                aria-label="Custom spool color"
                className="h-6 w-7 cursor-pointer rounded-sm border border-border bg-transparent p-0"
              />
            </div>

            <div className="flex items-center gap-2">
              <Select
                className="h-8 w-28 text-xs"
                value={slotMaterial}
                onChange={(e) => onChangeSlotMaterial(e.target.value)}
                aria-label="Slot filament material"
              >
                {FILAMENT_MATERIALS.map((mat) => (
                  <option key={mat} value={mat}>
                    {mat}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await api.sendCommand(printerId, {
                      action: 'filament_slot',
                      slot: editingSlot,
                      material: slotMaterial,
                      colorHex: slotColor,
                    });
                    onChangeEditingSlot(null);
                  })
                }
              >
                {bi('Lưu lên máy in', 'Save to Printer')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
