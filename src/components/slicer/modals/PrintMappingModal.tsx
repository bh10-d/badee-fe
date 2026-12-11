import { AlertTriangle, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/input';
import type { PrinterRecord, PrintStartOptions, ProjectFilament } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  printer: PrinterRecord | null;
  projectFilaments: ProjectFilament[];
  usedToolIndices: number[];
  perFilamentGrams?: number[];
  filename: string;
  busy: boolean;
  onConfirm: (opts: PrintStartOptions) => void;
}

export function PrintMappingModal({
  open,
  onClose,
  printer,
  projectFilaments,
  usedToolIndices,
  perFilamentGrams,
  filename,
  busy,
  onConfirm,
}: Props) {
  const physicalSlots = printer?.live?.filamentSlots ?? [];
  const isBambu = printer?.brand === 'bambu';
  const isAnycubic = printer?.brand === 'anycubic';
  const isFlashForge = printer?.brand === 'flashforge';

  const toolsToMap = usedToolIndices.length > 0 ? usedToolIndices : projectFilaments.map((_, i) => i);

  const [mapping, setMapping] = useState<number[]>([]);
  const [autoLevel, setAutoLevel] = useState(true);
  const [flowCali, setFlowCali] = useState(isBambu);
  const [vibrationCali, setVibrationCali] = useState(false);
  const [timelapse, setTimelapse] = useState(false);
  const [useAms, setUseAms] = useState(physicalSlots.length > 1 || isBambu || isAnycubic || isFlashForge);

  useEffect(() => {
    if (!open) return;
    const nextMap = projectFilaments.map((pf, idx) => {
      if (physicalSlots.length === 0) return idx;
      const loaded = physicalSlots.filter((s) => s.status !== 'empty');
      const exactMat = loaded.find(
        (s) =>
          s.material.toUpperCase() === pf.material.toUpperCase() &&
          s.colorHex.toUpperCase() === pf.colorHex.toUpperCase(),
      );
      if (exactMat) return exactMat.slot - 1;
      const sameMat = loaded.find((s) => s.material.toUpperCase() === pf.material.toUpperCase());
      if (sameMat && idx === 0) return sameMat.slot - 1;
      return Math.min(idx, Math.max(0, physicalSlots.length - 1));
    });
    setMapping(nextMap.length > 0 ? nextMap : [0]);
  }, [open, printer?.id, projectFilaments, physicalSlots]);

  if (!open || !printer) return null;

  const warnings: string[] = [];
  for (const tIdx of toolsToMap) {
    const pf = projectFilaments[tIdx];
    const physIdx = mapping[tIdx] ?? 0;
    const slot = physicalSlots[physIdx];
    if (pf && slot && slot.status !== 'empty') {
      if (slot.material.toUpperCase() !== pf.material.toUpperCase()) {
        warnings.push(
          `Màu #${tIdx + 1} (${pf.material}) đang ánh xạ vào ${slot.label || `Slot ${slot.slot}`} (${slot.material}) — khác loại nhựa!`,
        );
      }
    } else if (slot && slot.status === 'empty') {
      warnings.push(`Màu #${tIdx + 1} đang trỏ vào ${slot.label || `Slot ${slot.slot}`} đang trống (Empty)!`);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-md border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-foreground">
              Gửi Lệnh In & Ánh Xạ Khay Nhựa ({printer.name})
            </h3>
            <p className="text-[11px] text-muted-foreground">
              File: <span className="font-mono">{filename}</span>
            </p>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-4 p-4">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                Ánh xạ Màu Dự Án → Khay Nhựa Thật (
                {isBambu
                  ? 'AMS / AMS Lite'
                  : isAnycubic
                    ? 'ACE Pro'
                    : isFlashForge
                      ? '4 Toolheads (T1–T4)'
                      : 'Slot'}
                )
              </span>
              {(isBambu || isAnycubic || isFlashForge) && (
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Checkbox
                    checked={useAms}
                    onCheckedChange={(v) => setUseAms(v)}
                    aria-label="Use AMS or Multi-Toolhead mapping"
                  />
                  <span>{isFlashForge ? 'Ánh xạ Toolhead' : 'Dùng AMS / ACE'}</span>
                </div>
              )}
            </div>

            <div className="space-y-2 rounded-md border border-border bg-muted/50 p-2.5">
              {projectFilaments.map((pf, idx) => {
                const grams = perFilamentGrams?.[idx];
                const isUsed = toolsToMap.includes(idx);
                return (
                  <div
                    key={pf.id}
                    className={`flex items-center justify-between gap-2 rounded-sm border px-2.5 py-1.5 text-xs ${
                      isUsed
                        ? 'border-border bg-card'
                        : 'border-dashed border-border/70 bg-muted/30 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                        style={{ backgroundColor: pf.colorHex }}
                      />
                      <div>
                        <span className="font-semibold text-foreground">
                          #{idx + 1} {pf.material}
                        </span>
                        {grams !== undefined && grams > 0 && (
                          <span className="ml-1.5 text-[10px] text-muted-foreground tabular">
                            ({grams.toFixed(1)}g)
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-muted-foreground">→</span>
                    <Select
                      disabled={!useAms}
                      value={String(mapping[idx] ?? 0)}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMapping((prev) => {
                          const next = [...prev];
                          next[idx] = v;
                          return next;
                        });
                      }}
                      className="h-7 w-48 text-xs"
                      aria-label={`Physical slot for filament ${idx + 1}`}
                    >
                      {physicalSlots.length > 0
                        ? physicalSlots.map((slot) => (
                            <option key={slot.slot} value={slot.slot - 1}>
                              {slot.label || `A${slot.slot}`} — {slot.material}{' '}
                              {slot.status === 'empty' ? '(Trống)' : `(${slot.colorHex})`}
                            </option>
                          ))
                        : [0, 1, 2, 3].map((i) => (
                            <option key={i} value={i}>
                              Khay A{i + 1}
                            </option>
                          ))}
                      <option value={-1}>Cuộn ngoài (External Spool)</option>
                    </Select>
                  </div>
                );
              })}
            </div>
          </div>

          {warnings.length > 0 && (
            <div className="rounded-md border border-warning/40 bg-warning/10 p-2.5 text-[11px] text-warning">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" /> Lưu ý khớp nhựa:
              </div>
              {warnings.map((w) => (
                <div key={w}>• {w}</div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 rounded-md border border-border bg-muted/50 p-3 text-xs">
            <div className="flex items-center gap-2 text-foreground">
              <Checkbox checked={autoLevel} onCheckedChange={setAutoLevel} aria-label="Bed Leveling" />
              <span>Cân bàn tự động (Bed Leveling)</span>
            </div>
            <div className="flex items-center gap-2 text-foreground">
              <Checkbox checked={flowCali} onCheckedChange={setFlowCali} aria-label="Flow Dynamics" />
              <span>Hiệu chỉnh Flow (Flow Dynamics)</span>
            </div>
            <div className="flex items-center gap-2 text-foreground">
              <Checkbox
                checked={vibrationCali}
                onCheckedChange={setVibrationCali}
                aria-label="Input Shaper"
              />
              <span>Bù rung (Input Shaper)</span>
            </div>
            <div className="flex items-center gap-2 text-foreground">
              <Checkbox checked={timelapse} onCheckedChange={setTimelapse} aria-label="Timelapse" />
              <span>Quay Timelapse (SD Card)</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() =>
              onConfirm({
                slotIndex: Math.max(0, mapping[0] ?? 0),
                amsMapping: useAms ? mapping : [-1],
                autoLevel,
                flowCali,
                vibrationCali,
                timelapse,
                useAms,
              })
            }
          >
            <Play className="h-3.5 w-3.5" />
            {busy ? 'Đang gửi sang máy...' : 'Xác nhận & Bắt đầu In'}
          </Button>
        </div>
      </div>
    </div>
  );
}
