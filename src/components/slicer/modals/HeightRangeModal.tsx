import { Layers, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import type { HeightRangeModifier, ProjectFilament } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  objectName: string;
  maxZMm: number;
  filaments: ProjectFilament[];
  ranges: HeightRangeModifier[];
  onSave: (next: HeightRangeModifier[]) => void;
}

export function HeightRangeModal({ open, onClose, objectName, maxZMm, filaments, ranges, onSave }: Props) {
  const [draft, setDraft] = useState<HeightRangeModifier[]>([]);

  useEffect(() => {
    if (open) setDraft(ranges.map((r) => ({ ...r, overrides: { ...r.overrides } })));
  }, [open, ranges]);

  if (!open) return null;

  const addRange = () => {
    const lastMax = draft.length > 0 ? draft[draft.length - 1].maxZ : 0;
    const minZ = Math.min(maxZMm, Number(lastMax.toFixed(1)));
    const maxZ = Math.min(maxZMm, Number((minZ + Math.max(2, maxZMm * 0.25)).toFixed(1)));
    setDraft((prev) => [
      ...prev,
      {
        id: `hr_${Date.now()}`,
        minZ,
        maxZ: maxZ > minZ ? maxZ : minZ + 2,
        extruder: filaments.length > 1 ? 2 : 1,
        overrides: {},
      },
    ]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-md border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Height Range Modifiers (Đổi màu / Infill theo độ cao Z)
              </h3>
              <p className="text-[11px] text-muted-foreground tabular">
                Mẫu: {objectName} (Cao tối đa: {maxZMm.toFixed(1)} mm)
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="max-h-96 space-y-2.5 overflow-y-auto p-4">
          {draft.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Chưa có dải chiều cao nào. Nhấn <b>+ Thêm khoảng Z</b> để đổi màu nhựa, mật độ infill hoặc số
              tường ở đoạn chiều cao cụ thể (ví dụ đổi màu chữ nổi từ Z=2mm → Z=4mm).
            </div>
          ) : (
            draft.map((r, idx) => (
              <div
                key={r.id || `range-${r.minZ}-${r.maxZ}`}
                className="rounded-md border border-border bg-muted/50 p-3 text-xs"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">Từ Z (mm):</span>
                    <Input
                      type="number"
                      step="0.2"
                      min={0}
                      max={maxZMm}
                      value={r.minZ}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        setDraft((p) => p.map((x, i) => (i === idx ? { ...x, minZ: v } : x)));
                      }}
                      className="h-7 w-16 font-mono text-xs tabular"
                    />
                    <span className="font-semibold">→ Đến Z (mm):</span>
                    <Input
                      type="number"
                      step="0.2"
                      min={0.2}
                      max={maxZMm + 1}
                      value={r.maxZ}
                      onChange={(e) => {
                        const v = Math.max(0.2, Number(e.target.value) || 1);
                        setDraft((p) => p.map((x, i) => (i === idx ? { ...x, maxZ: v } : x)));
                      }}
                      className="h-7 w-16 font-mono text-xs tabular"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setDraft((p) => p.filter((_, i) => i !== idx))}
                    aria-label="Remove height range"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Màu nhựa (Extruder)</span>
                    <Select
                      value={String(r.extruder ?? 0)}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setDraft((p) =>
                          p.map((x, i) => (i === idx ? { ...x, extruder: v > 0 ? v : undefined } : x)),
                        );
                      }}
                      className="h-7 text-xs"
                      aria-label="Height range extruder"
                    >
                      <option value={0}>Giữ nguyên màu mẫu</option>
                      {filaments.map((f, fi) => (
                        <option key={f.id} value={fi + 1}>
                          #{fi + 1} {f.material} ({f.colorHex})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Infill % (trống = mặc định)</span>
                    <Input
                      type="text"
                      placeholder="vd: 40%"
                      value={String(r.overrides.sparse_infill_density ?? '')}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        setDraft((p) =>
                          p.map((x, i) => {
                            if (i !== idx) return x;
                            const nextOv = { ...x.overrides };
                            if (val) nextOv.sparse_infill_density = val.endsWith('%') ? val : `${val}%`;
                            else delete nextOv.sparse_infill_density;
                            return { ...x, overrides: nextOv };
                          }),
                        );
                      }}
                      className="h-7 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Số tường (Wall Loops)</span>
                    <Input
                      type="number"
                      min={1}
                      max={10}
                      placeholder="vd: 4"
                      value={String(r.overrides.wall_loops ?? '')}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        setDraft((p) =>
                          p.map((x, i) => {
                            if (i !== idx) return x;
                            const nextOv = { ...x.overrides };
                            if (val) nextOv.wall_loops = Number(val);
                            else delete nextOv.wall_loops;
                            return { ...x, overrides: nextOv };
                          }),
                        );
                      }}
                      className="h-7 font-mono text-xs tabular"
                    />
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <Button type="button" variant="outline" size="sm" onClick={addRange}>
            <Plus className="h-3.5 w-3.5" /> Thêm khoảng Z
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Hủy
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onSave(draft.filter((r) => r.maxZ > r.minZ));
                onClose();
              }}
            >
              Áp dụng ({draft.length})
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
