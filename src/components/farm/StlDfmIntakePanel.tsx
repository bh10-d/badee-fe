import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Compass,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { PrintPresetCode, StlAnalyzeResponse } from '@/types';

interface Props {
  onOrderCreated: () => void;
  onError: (msg: string) => void;
}

const PRESET_OPTIONS: Array<{
  code: PrintPresetCode;
  label: string;
  meta: string;
}> = [
  { code: 'draft', label: 'Draft / Prototype', meta: '0.28mm · 15% · 2 walls (Fast & cheapest)' },
  { code: 'standard', label: 'Standard / Visual', meta: '0.20mm · 15% Gyroid · 2 walls (Balanced)' },
  { code: 'fine', label: 'Fine / Detailed', meta: '0.12mm · 15% Gyroid · 3 walls (Smooth)' },
  { code: 'strong', label: 'Strong / Mechanical', meta: '0.20mm · 40% Gyroid · 4 walls (Load-bearing)' },
];

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Automated STL Printability (DFM) & Preset Intake Panel:
 * Scans uploaded `.stl` files for >45° overhangs, bed contact stability, and optimal orientation,
 * applies workshop Print Presets, computes support filament overhead, and routes through the 3-tier Risk Gate.
 */
export function StlDfmIntakePanel({ onOrderCreated, onError }: Props) {
  const { bi } = useI18n();
  const [materialCode, setMaterialCode] = useState<'PLA' | 'PETG' | 'ABS' | 'TPU'>('PLA');
  const [presetCode, setPresetCode] = useState<PrintPresetCode>('standard');
  const [quantity, setQuantity] = useState<number>(1);
  const [customerName, setCustomerName] = useState('Student Walk-In');
  const [customerEmail, setCustomerEmail] = useState('student@workshop.local');

  const [lastFile, setLastFile] = useState<{ name: string; base64: string } | null>(null);
  const [result, setResult] = useState<StlAnalyzeResponse | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createdMsg, setCreatedMsg] = useState<string | null>(null);

  const runAnalysis = async (
    fileData: { name: string; base64: string },
    mat = materialCode,
    preset = presetCode,
    qty = quantity,
  ) => {
    setAnalyzing(true);
    setCreatedMsg(null);
    try {
      const res = await api.analyzeStl({
        filename: fileData.name,
        stlBase64: fileData.base64,
        materialCode: mat,
        presetCode: preset,
        quantity: qty,
        priority: 'normal',
      });
      setResult(res);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.stl$/i.test(file.name)) {
      onError('Please upload an .STL file for automated DFM printability analysis.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      onError('STL file exceeds 50MB analysis limit.');
      return;
    }
    const buf = await file.arrayBuffer();
    const fileData = { name: file.name, base64: arrayBufferToBase64(buf) };
    setLastFile(fileData);
    await runAnalysis(fileData);
  };

  const handleCreateOrder = async () => {
    if (!result) return;
    setCreating(true);
    setCreatedMsg(null);
    try {
      const { analysis } = result;
      const created = await api.createQuoteOrder({
        customerName: customerName.trim() || 'Student Walk-In',
        customerEmail: customerEmail.trim() || 'student@workshop.local',
        filename: analysis.filename,
        materialCode: result.material.code,
        estimatedGrams: analysis.estimatedTotalGrams,
        quantity,
        priority: 'normal',
        presetCode: analysis.presetCode,
        riskLevel: analysis.riskLevel,
        needsSupport: analysis.needsSupport,
        needsBrim: analysis.needsBrim,
        dfmReport: analysis as unknown as Record<string, unknown>,
        ...(lastFile?.base64 ? { stlBase64: lastFile.base64 } : {}),
        notes:
          analysis.autoActions.length > 0
            ? `DFM Auto: ${analysis.autoActions.join('; ')}`.slice(0, 480)
            : undefined,
      });
      setCreatedMsg(
        `Created order ${created.order.orderCode} (${analysis.riskLevel.toUpperCase()}) — ` +
          (analysis.riskLevel === 'needs_review'
            ? 'held back from Auto-Batch for operator DFM review.'
            : 'eligible for Auto Plate Batcher below.'),
      );
      onOrderCreated();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const a = result?.analysis;

  return (
    <Card>
      <CardHeader className="flex-col items-stretch gap-3 border-b border-border sm:flex-row sm:items-center">
        <div className="space-y-0.5">
          <CardTitle className="flex items-center gap-2">
            <Box className="h-4 w-4 text-primary" />{' '}
            {bi('Kiểm tra khả năng in STL (DFM) & Preset', 'STL Printability (DFM) Analyzer & Print Presets')}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {bi(
              'Tự động phát hiện góc nhô >45°, đế hẹp/kém ổn định, hướng đặt tối ưu và áp dụng cấu hình chuẩn trước khi đẩy vào quy trình in.',
              'Automatically detects unsupported >45° overhangs, narrow/unstable bases, optimal orientation, and applies standardized workshop Print Presets before entering the automated pipeline.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="h-8 w-28 text-xs"
            value={materialCode}
            onChange={(e) => {
              const next = e.target.value as 'PLA' | 'PETG' | 'ABS' | 'TPU';
              setMaterialCode(next);
              if (lastFile) void runAnalysis(lastFile, next, presetCode, quantity);
            }}
            aria-label="Material"
          >
            <option value="PLA">PLA+</option>
            <option value="PETG">PETG</option>
            <option value="ABS">ABS+</option>
            <option value="TPU">TPU 95A</option>
          </Select>

          <Select
            className="h-8 w-44 text-xs"
            value={presetCode}
            onChange={(e) => {
              const next = e.target.value as PrintPresetCode;
              setPresetCode(next);
              if (lastFile) void runAnalysis(lastFile, materialCode, next, quantity);
            }}
            aria-label="Print preset profile"
          >
            {PRESET_OPTIONS.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label}
              </option>
            ))}
          </Select>

          <label
            className={cn(
              'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/90',
              analyzing && 'pointer-events-none opacity-60',
            )}
          >
            <Upload className="h-3.5 w-3.5" />
            {analyzing
              ? bi('Đang phân tích STL...', 'Analyzing STL...')
              : bi('Tải .STL (DFM)', 'Upload .STL (DFM)')}
            <input
              type="file"
              accept=".stl"
              className="hidden"
              onChange={(e) => {
                void handleFileChange(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {/* Preset Quick Strip */}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {PRESET_OPTIONS.map((p) => (
            <button
              key={p.code}
              type="button"
              onClick={() => {
                setPresetCode(p.code);
                if (lastFile) void runAnalysis(lastFile, materialCode, p.code, quantity);
              }}
              className={cn(
                'rounded-md border p-2.5 text-left text-xs transition-colors cursor-pointer',
                presetCode === p.code
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-muted/30 hover:border-foreground/25',
              )}
            >
              <div className="font-semibold text-foreground">{p.label}</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">{p.meta}</div>
            </button>
          ))}
        </div>

        {createdMsg && (
          <div className="rounded-sm border border-success/40 bg-success/10 px-3 py-2 text-xs text-success">
            {createdMsg}
          </div>
        )}

        {a && result && (
          <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">{a.filename}</span>
                {a.riskLevel === 'auto_ready' && (
                  <Badge variant="success">
                    <ShieldCheck className="h-3 w-3" /> {bi('SẴN SÀNG TỰ ĐỘNG', 'AUTO READY')}
                  </Badge>
                )}
                {a.riskLevel === 'auto_support' && (
                  <Badge variant="warning">
                    <AlertTriangle className="h-3 w-3" />{' '}
                    {bi('TỰ THÊM SUPPORT / BRIM', 'AUTO SUPPORT / BRIM')}
                  </Badge>
                )}
                {a.riskLevel === 'needs_review' && (
                  <Badge variant="destructive">
                    <ShieldAlert className="h-3 w-3" />{' '}
                    {bi('CẦN KỸ THUẬT VIÊN DUYỆT', 'NEEDS OPERATOR REVIEW')}
                  </Badge>
                )}
                <Badge variant="outline">{result.preset.name}</Badge>
              </div>
              <div className="tabular font-semibold text-primary">
                {result.quote.totalPriceVnd.toLocaleString('vi-VN')} ₫ · ~
                {formatDuration(result.quote.estimatedSec)}
              </div>
            </div>

            {/* Geometry & DFM Metrics (Clean horizontal divider strip) */}
            <div className="grid grid-cols-2 gap-y-2 border-y border-border/70 py-2.5 md:grid-cols-5 md:divide-x md:divide-border/70 tabular">
              <div className="pr-3">
                <div className="text-[10px] uppercase text-muted-foreground">
                  {bi('Kích thước', 'Dimensions')}
                </div>
                <div className="mt-0.5 font-semibold">
                  {a.sizeMm.x}×{a.sizeMm.y}×{a.sizeMm.z}mm
                </div>
              </div>
              <div className="px-2 md:px-3">
                <div className="text-[10px] uppercase text-muted-foreground">
                  {bi('Góc nhô >45°', 'Overhang >45°')}
                </div>
                <div
                  className={cn(
                    'mt-0.5 font-semibold',
                    a.overhangPercent > 30
                      ? 'text-destructive'
                      : a.overhangPercent >= 3
                        ? 'text-warning'
                        : 'text-success',
                  )}
                >
                  {a.overhangPercent}%
                </div>
              </div>
              <div className="pr-3 md:px-3">
                <div className="text-[10px] uppercase text-muted-foreground">
                  {bi('Ổn định (H/W)', 'Stability (H/W)')}
                </div>
                <div className="mt-0.5 font-semibold">
                  {a.stabilityRatio}× · {bi('Tiếp xúc', 'Contact')} {Math.round(a.bedContactRatio * 100)}%
                </div>
              </div>
              <div className="px-2 md:px-3">
                <div className="text-[10px] uppercase text-muted-foreground">
                  {bi('Phân bổ nhựa', 'Filament Breakdown')}
                </div>
                <div className="mt-0.5 font-semibold">
                  {a.estimatedPartGrams}g{a.supportExtraGrams > 0 ? ` + ${a.supportExtraGrams}g sup` : ''} ={' '}
                  {a.estimatedTotalGrams}g
                </div>
              </div>
              <div className="col-span-2 md:col-span-1 md:pl-3">
                <div className="text-[10px] uppercase text-muted-foreground">
                  {bi('Hướng đặt', 'Orientation')}
                </div>
                <div className="mt-0.5 flex items-center gap-1 font-semibold">
                  <Compass className="h-3 w-3 text-primary" />
                  {a.recommendedOrientation.shouldRotate ? a.recommendedOrientation.axis : 'OK (+Z)'}
                </div>
              </div>
            </div>

            {/* Auto Actions & Warnings */}
            {a.autoActions.length > 0 && (
              <div className="rounded-sm border border-primary/30 bg-primary/10 px-3 py-2">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Layers className="h-3.5 w-3.5 text-primary" />{' '}
                  {bi('Tự động hiệu chỉnh Slicer', 'Automated Slicer Adjustments')}
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                  {a.autoActions.map((act) => (
                    <li key={act}>{act}</li>
                  ))}
                </ul>
              </div>
            )}

            {a.warnings.length > 0 && (
              <div className="rounded-sm border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
                <div className="font-semibold">Risk Gate Warnings (Held for Manual Review)</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px]">
                  {a.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Quick Order Intake Row */}
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
              <Input
                className="h-8 w-40 text-xs"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer name"
                aria-label="Customer name"
              />
              <Input
                className="h-8 w-48 text-xs"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="Email"
                aria-label="Customer email"
              />
              <Input
                type="number"
                min={1}
                max={100}
                className="h-8 w-16 text-xs tabular"
                value={quantity}
                onChange={(e) => {
                  const q = Math.max(1, Number(e.target.value) || 1);
                  setQuantity(q);
                  if (lastFile) void runAnalysis(lastFile, materialCode, presetCode, q);
                }}
                aria-label="Quantity"
              />
              <Button type="button" size="sm" disabled={creating} onClick={() => void handleCreateOrder()}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {creating
                  ? bi('Đang tạo đơn...', 'Creating...')
                  : bi('Tạo đơn hàng kèm DFM', 'Create Order with DFM')}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
