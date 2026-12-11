import { CheckCircle2, Droplets, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import type { ProjectFilament } from '@/types';
import { computeAutoFlushMatrix } from './flush-matrix.util';

interface Props {
  open: boolean;
  onClose: () => void;
  filaments: ProjectFilament[];
  matrix: number[];
  enablePrimeTower: boolean;
  primeTowerWidthMm: number;
  primeVolumeMm3: number;
  flushIntoInfill: boolean;
  flushIntoSupport: boolean;
  onApply: (data: {
    matrix: number[];
    enablePrimeTower: boolean;
    primeTowerWidthMm: number;
    primeVolumeMm3: number;
    flushIntoInfill: boolean;
    flushIntoSupport: boolean;
  }) => void;
}

export function FlushVolumesModal({
  open,
  onClose,
  filaments,
  matrix,
  enablePrimeTower,
  primeTowerWidthMm,
  primeVolumeMm3,
  flushIntoInfill,
  flushIntoSupport,
  onApply,
}: Props) {
  const n = filaments.length;
  const [mult, setMult] = useState(1.0);
  const [draftMat, setDraftMat] = useState<number[]>([]);
  const [ptEnabled, setPtEnabled] = useState(enablePrimeTower);
  const [ptWidth, setPtWidth] = useState(primeTowerWidthMm);
  const [ptVol, setPtVol] = useState(primeVolumeMm3);
  const [fInfill, setFInfill] = useState(flushIntoInfill);
  const [fSupport, setFSupport] = useState(flushIntoSupport);

  useEffect(() => {
    if (!open) return;
    setDraftMat(matrix.length === n * n ? [...matrix] : computeAutoFlushMatrix(filaments, 1.0));
    setPtEnabled(enablePrimeTower);
    setPtWidth(primeTowerWidthMm);
    setPtVol(primeVolumeMm3);
    setFInfill(flushIntoInfill);
    setFSupport(flushIntoSupport);
  }, [
    open,
    n,
    filaments,
    matrix,
    enablePrimeTower,
    primeTowerWidthMm,
    primeVolumeMm3,
    flushIntoInfill,
    flushIntoSupport,
  ]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-md border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">
              Ma trận Xả Nhựa Chuyển Màu (Flushing Volumes) & Prime Tower
            </h3>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium text-muted-foreground">Hệ số xả (Multiplier):</span>
              <Input
                type="number"
                step="0.1"
                min="0.2"
                max="2.5"
                value={mult}
                onChange={(e) => setMult(Math.max(0.2, Math.min(2.5, Number(e.target.value) || 1)))}
                className="h-7 w-16 text-center font-mono text-xs tabular"
              />
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setDraftMat(computeAutoFlushMatrix(filaments, mult))}
            >
              <Sparkles className="h-3.5 w-3.5" /> Tự tính theo độ đậm nhạt màu
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-center text-xs">
              <thead>
                <tr>
                  <th className="p-1.5 text-left text-[11px] text-muted-foreground">Từ \ Sang (mm³)</th>
                  {filaments.map((f, j) => (
                    <th key={f.id} className="p-1.5">
                      <div className="inline-flex items-center gap-1">
                        <span
                          className="h-3 w-3 rounded-full border border-black/20"
                          style={{ backgroundColor: f.colorHex }}
                        />
                        <span>#{j + 1}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filaments.map((fromF, i) => (
                  <tr key={fromF.id} className="border-t border-border">
                    <td className="p-1.5 text-left font-semibold">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 rounded-full border border-black/20"
                          style={{ backgroundColor: fromF.colorHex }}
                        />
                        <span>
                          #{i + 1} {fromF.material}
                        </span>
                      </div>
                    </td>
                    {filaments.map((toF, j) => {
                      const idx = i * n + j;
                      return (
                        <td key={toF.id} className="p-1">
                          {i === j ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <Input
                              type="number"
                              min={0}
                              max={900}
                              value={draftMat[idx] ?? 240}
                              onChange={(e) => {
                                const val = Math.max(0, Math.min(900, Number(e.target.value) || 0));
                                setDraftMat((prev) => {
                                  const next = [...prev];
                                  next[idx] = val;
                                  return next;
                                });
                              }}
                              className="mx-auto h-7 w-16 text-center font-mono text-xs tabular"
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-muted/50 p-3 text-xs sm:grid-cols-2">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <Checkbox checked={ptEnabled} onCheckedChange={setPtEnabled} aria-label="Prime Tower" />
              <span>Bật Tháp Mồi (Prime / Wipe Tower)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Rộng (mm):</span>
              <Input
                type="number"
                min={15}
                max={70}
                value={ptWidth}
                onChange={(e) => setPtWidth(Number(e.target.value) || 35)}
                className="h-7 w-16 font-mono text-xs tabular"
              />
              <span className="text-muted-foreground">Prime (mm³):</span>
              <Input
                type="number"
                min={5}
                max={120}
                value={ptVol}
                onChange={(e) => setPtVol(Number(e.target.value) || 45)}
                className="h-7 w-16 font-mono text-xs tabular"
              />
            </div>
            <div className="flex items-center gap-2 text-foreground">
              <Checkbox checked={fInfill} onCheckedChange={setFInfill} aria-label="Flush into Infill" />
              <span>Xả vào phần ruột (Flush into Infill — tiết kiệm nhựa)</span>
            </div>
            <div className="flex items-center gap-2 text-foreground">
              <Checkbox checked={fSupport} onCheckedChange={setFSupport} aria-label="Flush into Support" />
              <span>Xả vào Support (Flush into Support)</span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Đóng
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onApply({
                matrix: draftMat,
                enablePrimeTower: ptEnabled,
                primeTowerWidthMm: ptWidth,
                primeVolumeMm3: ptVol,
                flushIntoInfill: fInfill,
                flushIntoSupport: fSupport,
              });
              onClose();
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Lưu cấu hình xả màu
          </Button>
        </div>
      </div>
    </div>
  );
}
