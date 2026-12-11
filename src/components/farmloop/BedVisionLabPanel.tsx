import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  Play,
  RefreshCw,
  ScanEye,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import type {
  BedVisionCalibration,
  BedVisionScanResponse,
  BedVisionStatusResponse,
  FarmLoopSweepSpeed,
  NormalizedPoint,
  PrinterRecord,
} from '@/types';

interface Props {
  printers: PrinterRecord[];
  onChanged: () => void;
  onError: (msg: string) => void;
}

const CORNER_LABELS = ['BL (Back-Left)', 'BR (Back-Right)', 'FR (Front-Right)', 'FL (Front-Left)'];

function fileToBase64(file: File): Promise<{ base64: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
      resolve({ base64, dataUrl });
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function BedVisionLabPanel({ printers, onChanged, onError }: Props) {
  const { bi } = useI18n();
  const [selectedPrinterId, setSelectedPrinterId] = useState<string>(() => printers[0]?.id ?? '');
  const [status, setStatus] = useState<BedVisionStatusResponse | null>(null);
  const [calibration, setCalibration] = useState<BedVisionCalibration | null>(null);
  const [scanResult, setScanResult] = useState<BedVisionScanResponse | null>(null);

  const [testLiveBase64, setTestLiveBase64] = useState<string | null>(null);
  const [testLiveUrl, setTestLiveUrl] = useState<string | null>(null);
  const [serverImgUrl, setServerImgUrl] = useState<string | null>(null);
  const [draggingCorner, setDraggingCorner] = useState<number | null>(null);

  const [pushHeightMm, setPushHeightMm] = useState(4.0);
  const [pushAccel, setPushAccel] = useState(800);
  const [speed, setSpeed] = useState<FarmLoopSweepSpeed>('slow');

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resweepAttempt, setResweepAttempt] = useState<1 | 2>(1);

  const imgContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedPrinterId && printers.length > 0) {
      setSelectedPrinterId(printers[0].id);
    }
  }, [printers, selectedPrinterId]);

  const loadVisionStatus = useCallback(async () => {
    if (!selectedPrinterId) return;
    try {
      const res = await api.getBedVisionStatus(selectedPrinterId);
      setStatus(res);
      setCalibration(res.calibration);
      setScanResult(null);
      if (res.hasLatest) {
        setServerImgUrl(api.bedVisionImageUrl(selectedPrinterId, 'latest'));
      } else if (res.hasBaseline) {
        setServerImgUrl(api.bedVisionImageUrl(selectedPrinterId, 'baseline'));
      } else {
        setServerImgUrl(null);
      }
    } catch (err) {
      onError((err as Error).message);
    }
  }, [selectedPrinterId, onError]);

  useEffect(() => {
    void loadVisionStatus();
  }, [loadVisionStatus]);

  const handleCornerPointerMove = (clientX: number, clientY: number) => {
    if (draggingCorner === null || !imgContainerRef.current || !calibration) return;
    const rect = imgContainerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height));
    const nextQuad = calibration.bedQuad.map((pt, idx) =>
      idx === draggingCorner ? { x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)) } : pt,
    ) as [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint];
    setCalibration({ ...calibration, bedQuad: nextQuad });
  };

  const handleSaveCalibration = async () => {
    if (!selectedPrinterId || !calibration) return;
    setBusy('cal');
    try {
      const saved = await api.updateBedVisionCalibration(selectedPrinterId, calibration);
      setCalibration(saved);
      setNotice(
        bi(
          'Đã lưu vùng hiệu chuẩn 4 góc bàn PEI (Homography).',
          'Saved 4-corner PEI bed homography calibration.',
        ),
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleCaptureBaseline = async (overrideBase64?: string) => {
    if (!selectedPrinterId) return;
    setBusy('baseline');
    setNotice(null);
    try {
      const res = await api.captureBedVisionBaseline(selectedPrinterId, overrideBase64);
      setServerImgUrl(api.bedVisionImageUrl(selectedPrinterId, 'baseline'));
      setNotice(
        bi(
          `Đã lưu ảnh nền bàn sạch (${res.width}×${res.height}px).`,
          `Saved clean bed baseline (${res.width}×${res.height}px).`,
        ),
      );
      await loadVisionStatus();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleScanBed = async () => {
    if (!selectedPrinterId) return;
    setBusy('scan');
    setNotice(null);
    try {
      const res = await api.scanBedVision(selectedPrinterId, {
        ...(testLiveBase64 ? { imageBase64: testLiveBase64 } : {}),
        pushHeightMm,
        pushAccelMmS2: pushAccel,
        speed,
      });
      setScanResult(res);
      if (!testLiveBase64) {
        setServerImgUrl(api.bedVisionImageUrl(selectedPrinterId, 'latest'));
      }
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadSweep = () => {
    if (!scanResult?.resweepGcode) return;
    const blob = new Blob([scanResult.resweepGcode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FL_TARGETED_RESWEEP_${status?.model ?? 'printer'}.gcode`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExecuteResweep = async () => {
    if (!selectedPrinterId || !scanResult?.resweepGcode) return;
    if (
      !window.confirm(
        bi(
          `Gửi lệnh quét dọn mục tiêu (lượt ${resweepAttempt}/2) tới "${status?.printerName}"?\nĐảm bảo đầu phun & bàn đã nguội.`,
          `Send targeted re-sweep (attempt ${resweepAttempt}/2) to "${status?.printerName}"? Verify nozzle and bed are cool.`,
        ),
      )
    ) {
      return;
    }
    setBusy('resweep');
    try {
      const res = await api.executeTargetedResweep(
        selectedPrinterId,
        scanResult.resweepGcode,
        resweepAttempt,
      );
      setResweepAttempt(res.attempt === 1 ? 2 : 2);
      setNotice(
        bi(
          `Đã gửi lệnh quét lại vùng dơ (lượt ${res.attempt}/2). Hãy bấm Quét lại để kiểm tra bàn.`,
          `Executed targeted re-sweep (attempt ${res.attempt}/2). Re-scan bed to verify clearance.`,
        ),
      );
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const activeImageSrc = testLiveUrl ?? serverImgUrl;

  if (printers.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-xs text-muted-foreground">
          {bi(
            'Chưa có máy in nào trong hệ thống. Hãy thêm máy in trước để hiệu chuẩn camera bàn sạch.',
            'No printers configured yet. Add a printer first to calibrate camera bed vision.',
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-col items-stretch justify-between gap-3 border-b border-border sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ScanEye className="h-4 w-4 text-primary" />
              {bi(
                'Phân tích camera phát hiện chỗ còn dơ & Quét dọn mục tiêu',
                'Camera Dirty-Bed Vision Analyzer & Targeted Re-Sweep',
              )}
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              {bi(
                'Hiệu chuẩn 4 góc tấm PEI, chụp ảnh nền bàn sạch và đối chiếu khung hình thực tế (hoặc ảnh JPEG test offline) để sinh G-code quét đúng tọa độ còn vật cản.',
                'Calibrate 4 PEI corners, save a clean baseline, and inspect live camera frames (or offline test JPEGs) to generate targeted sweep G-code.',
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              className="h-8 w-56 text-xs"
              value={selectedPrinterId}
              onChange={(e) => {
                setSelectedPrinterId(e.target.value);
                setTestLiveBase64(null);
                setTestLiveUrl(null);
              }}
            >
              {printers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.brand}/{p.model})
                </option>
              ))}
            </Select>
            <Button type="button" size="xs" variant="ghost" onClick={() => void loadVisionStatus()}>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          {notice && (
            <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Camera frame + Interactive 4-Corner Homography Quad + Dirty Cluster Overlays */}
            <div className="space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={status?.hasBaseline ? 'success' : 'warning'}>
                    {status?.hasBaseline
                      ? bi('Đã có ảnh nền bàn sạch', 'Baseline Ready')
                      : bi('Chưa có ảnh nền bàn sạch', 'No Clean Baseline')}
                  </Badge>
                  {scanResult && (
                    <Badge
                      variant={
                        scanResult.scan.status === 'clean'
                          ? 'success'
                          : scanResult.scan.status === 'dirty'
                            ? 'destructive'
                            : 'warning'
                      }
                    >
                      {scanResult.scan.status.toUpperCase()} · {scanResult.scan.clusters.length}{' '}
                      {bi('vùng dơ', 'zone(s)')} ({scanResult.scan.dirtyAreaPct}%)
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border bg-secondary px-2.5 text-[11px] font-medium hover:bg-secondary/80">
                    <Upload className="h-3 w-3" />
                    {bi('Tải ảnh Baseline (.jpg)', 'Upload Baseline JPG')}
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const { base64 } = await fileToBase64(file);
                          await handleCaptureBaseline(base64);
                        } catch (err) {
                          onError((err as Error).message);
                        }
                      }}
                    />
                  </label>

                  <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border bg-secondary px-2.5 text-[11px] font-medium hover:bg-secondary/80">
                    <Upload className="h-3 w-3" />
                    {bi('Tải ảnh Test (.jpg)', 'Upload Test JPG')}
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const { base64, dataUrl } = await fileToBase64(file);
                          setTestLiveBase64(base64);
                          setTestLiveUrl(dataUrl);
                          setScanResult(null);
                        } catch (err) {
                          onError((err as Error).message);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Interactive Homography Canvas */}
              <div
                ref={imgContainerRef}
                onPointerMove={(e) => handleCornerPointerMove(e.clientX, e.clientY)}
                onPointerUp={() => setDraggingCorner(null)}
                onPointerLeave={() => setDraggingCorner(null)}
                className="relative aspect-video w-full select-none overflow-hidden rounded-lg border border-border bg-[#0f141e]"
              >
                {activeImageSrc ? (
                  <img
                    src={activeImageSrc}
                    alt={bi('Khung hình bàn in', 'Printer bed snapshot')}
                    className="h-full w-full object-fill"
                    draggable={false}
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground">
                    <Camera className="h-7 w-7 opacity-55" />
                    <span>
                      {bi(
                        'Chưa có ảnh camera. Bấm "Chụp ảnh nền từ máy" hoặc tải lên ảnh JPEG bàn in để test ngoại tuyến.',
                        'No camera image yet. Capture from printer camera or upload a local JPEG to test offline.',
                      )}
                    </span>
                  </div>
                )}

                {calibration && (
                  <svg
                    viewBox="0 0 1000 1000"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    {/* Calibrated PEI quad */}
                    <polygon
                      points={calibration.bedQuad
                        .map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`)
                        .join(' ')}
                      fill="#3b82f6"
                      fillOpacity={0.08}
                      stroke="#38bdf8"
                      strokeWidth={3}
                      strokeDasharray="10 6"
                    />

                    {/* Detected dirty cluster boxes projected back into camera space */}
                    {scanResult?.scan.clusters.map((cl) => (
                      <g key={cl.id}>
                        <polygon
                          points={cl.imageQuad
                            .map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`)
                            .join(' ')}
                          fill="#ef4444"
                          fillOpacity={0.28}
                          stroke="#ef4444"
                          strokeWidth={4}
                        />
                      </g>
                    ))}
                  </svg>
                )}

                {/* Draggable corner handles */}
                {calibration?.bedQuad.map((pt, idx) => (
                  <button
                    key={CORNER_LABELS[idx]}
                    type="button"
                    title={CORNER_LABELS[idx]}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setDraggingCorner(idx);
                    }}
                    style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-sky-500 px-1.5 py-0.5 text-[9px] font-bold text-white shadow-md active:cursor-grabbing"
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy !== null}
                  onClick={() => void handleSaveCalibration()}
                >
                  {bi('Lưu 4 góc PEI', 'Save 4-Corner Quad')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy !== null}
                  onClick={() => void handleCaptureBaseline()}
                >
                  <Camera className="h-3.5 w-3.5" />
                  {bi('Chụp ảnh nền từ máy', 'Capture Clean Baseline')}
                </Button>
                <Button type="button" size="sm" disabled={busy !== null} onClick={() => void handleScanBed()}>
                  <ScanEye className="h-3.5 w-3.5" />
                  {busy === 'scan'
                    ? bi('Đang phân tích...', 'Scanning...')
                    : bi('Quét tìm chỗ còn dơ', 'Scan Dirty Zones')}
                </Button>
              </div>
            </div>

            {/* Right: Controls, Dirty Clusters & Targeted Re-Sweep G-code */}
            <div className="space-y-3 lg:col-span-5">
              <div className="grid grid-cols-2 gap-2.5 rounded-md border border-border bg-muted/35 p-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">{bi('Độ nhạy (0.1–1.0)', 'Sensitivity')}</Label>
                  <Input
                    type="number"
                    min={0.1}
                    max={1}
                    step={0.05}
                    className="h-7 text-xs tabular"
                    value={calibration?.sensitivity ?? 0.55}
                    onChange={(e) =>
                      calibration &&
                      setCalibration({
                        ...calibration,
                        sensitivity: Math.max(0.1, Math.min(1, Number(e.target.value) || 0.55)),
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">{bi('Diện tích tối thiểu (mm²)', 'Min Area (mm²)')}</Label>
                  <Input
                    type="number"
                    min={10}
                    max={5000}
                    step={10}
                    className="h-7 text-xs tabular"
                    value={calibration?.minDebrisAreaMm2 ?? 80}
                    onChange={(e) =>
                      calibration &&
                      setCalibration({
                        ...calibration,
                        minDebrisAreaMm2: Math.max(10, Math.min(5000, Number(e.target.value) || 80)),
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">{bi('Cao đẩy Z (mm >=2)', 'Push Z (mm >=2)')}</Label>
                  <Input
                    type="number"
                    min={2}
                    max={100}
                    step={0.5}
                    className="h-7 text-xs tabular"
                    value={pushHeightMm}
                    onChange={(e) => setPushHeightMm(Math.max(2, Number(e.target.value) || 4))}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">{bi('Tốc độ & Gia tốc đẩy', 'Sweep Speed / Accel')}</Label>
                  <div className="flex gap-1">
                    <Select
                      className="h-7 text-xs"
                      value={speed}
                      onChange={(e) => setSpeed(e.target.value as FarmLoopSweepSpeed)}
                    >
                      <option value="slow">Slow</option>
                      <option value="medium">Medium</option>
                      <option value="fast">Fast</option>
                    </Select>
                    <Input
                      type="number"
                      min={300}
                      max={2000}
                      step={100}
                      className="h-7 w-16 text-xs tabular"
                      value={pushAccel}
                      onChange={(e) =>
                        setPushAccel(Math.max(300, Math.min(2000, Number(e.target.value) || 800)))
                      }
                    />
                  </div>
                </div>
              </div>

              {scanResult ? (
                <div className="space-y-2.5 rounded-md border border-border bg-card p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">
                      {scanResult.scan.status === 'clean' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" />
                          {bi('Bàn in sạch — sẵn sàng lặp tiếp', 'Bed Clean — Safe for Next Loop')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <AlertTriangle className="h-4 w-4" />
                          {bi(
                            `Phát hiện ${scanResult.scan.clusters.length} vùng còn vật cản`,
                            `Detected ${scanResult.scan.clusters.length} Dirty Zone(s)`,
                          )}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular">
                      Gain: {scanResult.scan.exposureGain}×
                    </span>
                  </div>

                  {scanResult.scan.notes.map((n) => (
                    <p key={n} className="text-[11px] text-amber-600 dark:text-amber-400">
                      • {n}
                    </p>
                  ))}

                  {scanResult.scan.clusters.length > 0 && (
                    <div className="space-y-1.5">
                      {scanResult.scan.clusters.map((cl) => (
                        <div
                          key={cl.id}
                          className="flex items-center justify-between rounded border border-destructive/35 bg-destructive/8 px-2.5 py-1.5 text-[11px] tabular"
                        >
                          <span className="font-medium text-foreground">
                            #{cl.id} · X={cl.centerXMm}mm, Y={cl.centerYMm}mm
                          </span>
                          <span className="text-muted-foreground">
                            {cl.widthMm}×{cl.depthMm}mm ({cl.areaMm2}mm²) · {Math.round(cl.confidence * 100)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {scanResult.resweepGcode && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-foreground">
                          {bi('G-code quét dọn mục tiêu (Cold-Bed)', 'Targeted Cold-Bed Re-Sweep G-code')}
                        </span>
                        {scanResult.validation?.safe && (
                          <Badge variant="success" className="text-[10px]">
                            <ShieldCheck className="h-3 w-3" /> Safety Gate OK
                          </Badge>
                        )}
                      </div>
                      <pre className="max-h-36 overflow-auto rounded border border-border bg-muted p-2 font-mono text-[10px] leading-relaxed">
                        {scanResult.resweepGcode}
                      </pre>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="xs" variant="secondary" onClick={handleDownloadSweep}>
                          <Download className="h-3.5 w-3.5" />
                          {bi('Tải G-code quét lại', 'Download Sweep G-code')}
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          disabled={busy !== null}
                          onClick={() => void handleExecuteResweep()}
                        >
                          <Play className="h-3.5 w-3.5" />
                          {bi(
                            `Chạy quét lại (${resweepAttempt}/2)`,
                            `Execute Re-Sweep (${resweepAttempt}/2)`,
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  {bi(
                    'Bấm "Quét tìm chỗ còn dơ" để chạy thuật toán Homography + trừ nền bù sáng 16×16.',
                    'Click "Scan Dirty Zones" to run the 16×16 homography + exposure-compensated bed check.',
                  )}
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
