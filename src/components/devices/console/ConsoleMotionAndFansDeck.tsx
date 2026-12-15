import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Fan,
  Home,
  Thermometer,
} from 'lucide-react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ThermalScaleBar } from '@/components/ui/cad-blueprint';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { UnifiedPrinterState } from '@/types';
import { TEMP_PRESETS } from './console-helpers';

interface Props {
  printerId: string;
  live: UnifiedPrinterState | null | undefined;
  isStaff: boolean;
  isPrintActive: boolean;
  busy: boolean;
  maxNozzleTemp: number;
  maxBedTemp: number;
  maxChamberTemp: number;
  hasChamberSensor: boolean;
  hasFilamentLoadUnload: boolean;
  hasHome: boolean;
  hasAxisJog: boolean;
  nozzleInput: string;
  bedInput: string;
  chamberInput: string;
  stepMm: number;
  allowedStepSizes: number[];
  editingSlot: number | null;
  slots: NonNullable<UnifiedPrinterState['filamentSlots']>;
  visibleFans: Array<{ key: 'model' | 'aux' | 'case'; label: string; val: number | null | undefined }>;
  onChangeNozzleInput: (val: string) => void;
  onChangeBedInput: (val: string) => void;
  onChangeChamberInput: (val: string) => void;
  onChangeStepMm: (val: number) => void;
  runAction: (fn: () => Promise<unknown>, refreshAfter?: boolean) => Promise<void>;
}

export function ConsoleMotionAndFansDeck({
  printerId,
  live,
  isStaff,
  isPrintActive,
  busy,
  maxNozzleTemp,
  maxBedTemp,
  maxChamberTemp,
  hasChamberSensor,
  hasFilamentLoadUnload,
  hasHome,
  hasAxisJog,
  nozzleInput,
  bedInput,
  chamberInput,
  stepMm,
  allowedStepSizes,
  editingSlot,
  slots,
  visibleFans,
  onChangeNozzleInput,
  onChangeBedInput,
  onChangeChamberInput,
  onChangeStepMm,
  runAction,
}: Props) {
  const { bi } = useI18n();

  return (
    <>
      {/* Section 1: Calibrated Thermal Control */}
      <section className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-xs font-semibold tracking-[-0.01em] text-foreground">
            <Thermometer className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {bi('Điều khiển nhiệt độ', 'Thermal Control')}
          </h3>
          <div className="flex flex-wrap gap-1">
            {TEMP_PRESETS.map((preset) => {
              const exceedsLimit = preset.nozzle > maxNozzleTemp || preset.bed > maxBedTemp;
              return (
                <Button
                  key={preset.label}
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={busy || exceedsLimit}
                  title={
                    exceedsLimit
                      ? `${bi('Vượt ngưỡng an toàn máy', 'Exceeds printer safety limit')} (${maxNozzleTemp}°/${maxBedTemp}°C)`
                      : undefined
                  }
                  onClick={() =>
                    void runAction(() =>
                      api.sendCommand(printerId, {
                        action: 'temperature',
                        nozzle: preset.nozzle,
                        bed: preset.bed,
                      }),
                    )
                  }
                >
                  {preset.label}
                </Button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <ThermalScaleBar
            label={bi('Đầu phun', 'Nozzle')}
            actual={live?.temperatures.nozzle.actual ?? 0}
            target={live?.temperatures.nozzle.target ?? 0}
            max={maxNozzleTemp}
            hotThreshold={170}
          />
          <ThermalScaleBar
            label={bi('Bàn nhiệt', 'Hotbed')}
            actual={live?.temperatures.bed.actual ?? 0}
            target={live?.temperatures.bed.target ?? 0}
            max={maxBedTemp}
            hotThreshold={55}
          />
        </div>

        {hasChamberSensor && (
          <div className="flex items-center justify-between border-t border-border/60 pt-2.5 text-xs">
            <span className="text-muted-foreground">{bi('Nhiệt độ buồng in', 'Chamber sensor')}</span>
            <span className="font-mono font-medium text-foreground tabular">
              {live?.temperatures.chamber.actual ?? '--'}°C
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min={0}
              max={maxNozzleTemp}
              className="h-8 bg-background font-mono text-xs tabular"
              value={nozzleInput}
              onChange={(e) => onChangeNozzleInput(e.target.value)}
              aria-label="Nozzle temperature target"
            />
            <Button
              type="button"
              size="xs"
              disabled={busy}
              onClick={() =>
                void runAction(() =>
                  api.sendCommand(printerId, {
                    action: 'temperature',
                    nozzle: Math.min(maxNozzleTemp, Math.max(0, Number(nozzleInput))),
                  }),
                )
              }
            >
              {bi('Đầu phun', 'Nozzle')}
            </Button>
          </div>
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min={0}
              max={maxBedTemp}
              className="h-8 bg-background font-mono text-xs tabular"
              value={bedInput}
              onChange={(e) => onChangeBedInput(e.target.value)}
              aria-label="Bed temperature target"
            />
            <Button
              type="button"
              size="xs"
              disabled={busy}
              onClick={() =>
                void runAction(() =>
                  api.sendCommand(printerId, {
                    action: 'temperature',
                    bed: Math.min(maxBedTemp, Math.max(0, Number(bedInput))),
                  }),
                )
              }
            >
              {bi('Bàn nhiệt', 'Bed')}
            </Button>
          </div>
        </div>

        {maxChamberTemp > 0 && (
          <div className="flex items-center gap-1.5 border-t border-border/60 pt-2.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              {bi('Sấy buồng:', 'Chamber:')}
            </span>
            <Input
              type="number"
              min={0}
              max={maxChamberTemp}
              className="h-8 w-20 bg-background font-mono text-xs tabular"
              value={chamberInput}
              onChange={(e) => onChangeChamberInput(e.target.value)}
              aria-label="Chamber temperature target"
            />
            <Button
              type="button"
              size="xs"
              disabled={busy}
              onClick={() =>
                void runAction(() =>
                  api.sendCommand(printerId, {
                    action: 'temperature',
                    chamber: Math.min(maxChamberTemp, Math.max(0, Number(chamberInput))),
                  }),
                )
              }
            >
              {bi('Đặt', 'Set')} (≤{maxChamberTemp}°C)
            </Button>
          </div>
        )}
      </section>

      {/* Section 2: CAD Axis Coordinate Dial & Extruder */}
      <section className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold tracking-[-0.01em] text-foreground">
              {bi('Trục chuyển động & Đầu đùn', 'Axis & Extruder')}
            </h3>
            {isPrintActive && <Badge variant="warning">{bi('Khóa (Đang in)', 'Locked (Printing)')}</Badge>}
          </div>
          {isStaff && (
            <div className="flex gap-1">
              {allowedStepSizes.map((s) => (
                <Button
                  key={s}
                  type="button"
                  variant={stepMm === s ? 'default' : 'ghost'}
                  size="xs"
                  disabled={isPrintActive}
                  onClick={() => onChangeStepMm(s)}
                  className="font-mono"
                >
                  {s}mm
                </Button>
              ))}
            </div>
          )}
        </div>
        <div>
          {isStaff ? (
            <>
              {!hasAxisJog && !hasHome && (
                <p className="mb-3 rounded border border-border/70 bg-background/60 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                  {bi(
                    'Dòng máy này không hỗ trợ di chuyển trục / về gốc từ xa qua API LAN (:8898) — vui lòng thao tác trên màn hình máy in.',
                    'This printer model does not support remote axis jog or homing over its LAN API (:8898) — use the printer touchscreen.',
                  )}
                </p>
              )}
              <div
                className={cn(
                  'flex flex-wrap items-center justify-around gap-4 transition-opacity',
                  (isPrintActive || (!hasAxisJog && !hasHome)) && 'pointer-events-none opacity-40 select-none',
                )}
                aria-disabled={isPrintActive || (!hasAxisJog && !hasHome)}
              >
                <fieldset
                  className="relative m-0 flex h-40 w-40 items-center justify-center rounded-full border border-border/80 bg-background p-0"
                  aria-label="XY axis jog ring"
                >
                  {/* 1px CAD coordinate crosshairs */}
                  <span
                    className="pointer-events-none absolute inset-x-4 top-1/2 h-px bg-border/60"
                    aria-hidden="true"
                  />
                  <span
                    className="pointer-events-none absolute inset-y-4 left-1/2 w-px bg-border/60"
                    aria-hidden="true"
                  />
                  <span
                    className="pointer-events-none absolute inset-5 rounded-full border border-dashed border-border/50"
                    aria-hidden="true"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy || !hasAxisJog}
                    aria-label={`Move Y +${stepMm}mm`}
                    title={`Y +${stepMm}mm`}
                    className="absolute top-1.5"
                    onClick={() =>
                      void runAction(() =>
                        api.sendCommand(printerId, { action: 'move', axis: 'y', deltaMm: stepMm }),
                      )
                    }
                  >
                    <ChevronUp className="h-5 w-5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy || !hasAxisJog}
                    aria-label={`Move Y -${stepMm}mm`}
                    title={`Y -${stepMm}mm`}
                    className="absolute bottom-1.5"
                    onClick={() =>
                      void runAction(() =>
                        api.sendCommand(printerId, { action: 'move', axis: 'y', deltaMm: -stepMm }),
                      )
                    }
                  >
                    <ChevronDown className="h-5 w-5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy || !hasAxisJog}
                    aria-label={`Move X -${stepMm}mm`}
                    title={`X -${stepMm}mm`}
                    className="absolute left-1.5"
                    onClick={() =>
                      void runAction(() =>
                        api.sendCommand(printerId, { action: 'move', axis: 'x', deltaMm: -stepMm }),
                      )
                    }
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy || !hasAxisJog}
                    aria-label={`Move X +${stepMm}mm`}
                    title={`X +${stepMm}mm`}
                    className="absolute right-1.5"
                    onClick={() =>
                      void runAction(() =>
                        api.sendCommand(printerId, { action: 'move', axis: 'x', deltaMm: stepMm }),
                      )
                    }
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    disabled={busy || !hasHome}
                    aria-label={bi('Về gốc tất cả các trục', 'Home All Axes')}
                    title={bi('Về gốc tất cả các trục', 'Home All Axes')}
                    className="h-12 w-12 rounded-full border-border"
                    onClick={() => void runAction(() => api.sendCommand(printerId, { action: 'home' }))}
                  >
                    <Home className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </fieldset>

                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {bi('Trục Z', 'Z Axis')}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-16"
                    disabled={busy || !hasAxisJog}
                    onClick={() =>
                      void runAction(() =>
                        api.sendCommand(printerId, { action: 'move', axis: 'z', deltaMm: stepMm }),
                      )
                    }
                  >
                    <ChevronUp className="h-3.5 w-3.5" /> Z+
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-16"
                    disabled={busy || !hasHome}
                    onClick={() =>
                      void runAction(() => api.sendCommand(printerId, { action: 'home', axes: 'Z' }))
                    }
                  >
                    {bi('Về gốc', 'Home')}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-16"
                    disabled={busy || !hasAxisJog}
                    onClick={() =>
                      void runAction(() =>
                        api.sendCommand(printerId, { action: 'move', axis: 'z', deltaMm: -stepMm }),
                      )
                    }
                  >
                    <ChevronDown className="h-3.5 w-3.5" /> Z-
                  </Button>
                </div>

                {hasFilamentLoadUnload && (
                  <div className="flex flex-col items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {bi('Đầu đùn', 'Extruder')}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-24"
                      disabled={busy}
                      onClick={() =>
                        void runAction(() =>
                          api.sendCommand(printerId, {
                            action: 'filament',
                            op: 'load',
                            slot: editingSlot ?? slots.find((s) => s.status === 'active')?.slot,
                          }),
                        )
                      }
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" /> {bi('Nạp nhựa', 'Load')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-24"
                      disabled={busy}
                      onClick={() =>
                        void runAction(() =>
                          api.sendCommand(printerId, {
                            action: 'filament',
                            op: 'unload',
                            slot: editingSlot ?? slots.find((s) => s.status === 'active')?.slot,
                          }),
                        )
                      }
                    >
                      <ArrowUpFromLine className="h-3.5 w-3.5" /> {bi('Rút nhựa', 'Unload')}
                    </Button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              {bi(
                'Điều khiển trục, nạp/rút nhựa và hiệu chuẩn phần cứng bị khóa cho nhân viên xưởng trong phiên thuê từ xa.',
                'Axis jog, extruder load/unload, and hardware calibration are locked to workshop operators during remote rental sessions.',
              )}
            </p>
          )}
        </div>
      </section>

      {isStaff && (
        <section className="space-y-3 p-4 sm:p-5">
          <h3 className="flex items-center gap-2 text-xs font-semibold tracking-[-0.01em] text-foreground">
            <Fan className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {bi('Quạt tản nhiệt', 'Cooling Fans')}
          </h3>
          <div
            className={cn(
              'grid divide-x divide-border/60',
              visibleFans.length === 3
                ? 'grid-cols-3'
                : visibleFans.length === 2
                  ? 'grid-cols-2'
                  : 'grid-cols-1',
            )}
          >
            {visibleFans.map((f) => (
              <div key={f.key} className="flex flex-col gap-2 px-2.5 text-center first:pl-0 last:pr-0">
                <div className="text-[11px] text-muted-foreground">
                  {f.label} <strong className="font-mono text-foreground tabular">{f.val ?? '--'}%</strong>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[0, 50, 100].map((pct) => {
                    const active = f.val === pct;
                    return (
                      <button
                        key={pct}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(() =>
                            api.sendCommand(printerId, {
                              action: 'fan',
                              fan: f.key,
                              speedPercent: pct,
                            }),
                          )
                        }
                        className={cn(
                          'rounded py-1 font-mono text-[10px] font-medium tabular transition-colors cursor-pointer disabled:opacity-45',
                          active
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-background text-foreground hover:bg-accent',
                        )}
                      >
                        {pct}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
