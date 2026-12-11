import { Combine, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import type { MeshBooleanOp } from '@/lib/stl-joint-csg';

interface Props {
  open: boolean;
  onClose: () => void;
  items: Array<{ id: string; filename: string }>;
  busy: boolean;
  onRun: (idA: string, idB: string, op: MeshBooleanOp) => void;
}

export function MeshBooleanModal({ open, onClose, items, busy, onRun }: Props) {
  const [idA, setIdA] = useState(items[0]?.id ?? '');
  const [idB, setIdB] = useState(items[1]?.id ?? '');
  const [op, setOp] = useState<MeshBooleanOp>('union');

  useEffect(() => {
    if (open) {
      setIdA(items[0]?.id ?? '');
      setIdB(items[1]?.id ?? items[0]?.id ?? '');
    }
  }, [open, items]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-md border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Combine className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Mesh Boolean (Gộp / Khoét / Giao Khối 3D)</h3>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-3 p-4 text-xs">
          <p className="text-[11px] text-muted-foreground">
            Chọn 2 khối STL đang giao nhau trên bàn in để chạy thuật toán CSG thật trong Web Worker.
          </p>
          <div className="space-y-1">
            <span className="font-semibold text-foreground">Khối gốc A (Target):</span>
            <Select value={idA} onChange={(e) => setIdA(e.target.value)} className="h-8 text-xs">
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.filename}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <span className="font-semibold text-foreground">Khối tác động B (Tool):</span>
            <Select value={idB} onChange={(e) => setIdB(e.target.value)} className="h-8 text-xs">
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.filename}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1">
            {(
              [
                ['union', 'Union (A ∪ B)'],
                ['subtract', 'Subtract (A − B)'],
                ['intersect', 'Intersect (A ∩ B)'],
              ] as const
            ).map(([code, label]) => (
              <Button
                key={code}
                type="button"
                size="sm"
                variant={op === code ? 'default' : 'outline'}
                onClick={() => setOp(code)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy || !idA || !idB || idA === idB}
            onClick={() => onRun(idA, idB, op)}
          >
            {busy ? 'Đang tính CSG...' : 'Thực hiện Boolean'}
          </Button>
        </div>
      </div>
    </div>
  );
}
