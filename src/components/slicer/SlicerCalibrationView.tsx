import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  Gauge,
  ImagePlus,
  Layers,
  Lock,
  Play,
  RefreshCw,
  Sliders,
  Sparkles,
  Thermometer,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/api';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  generateCalibrationPayload,
  LOW_WASTE_CALIBRATION_TESTS,
  type LowWasteCalibrationTestId,
} from '@/lib/calibration-mesh-gen';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { CalibrationRunRecord, PrinterRecord, PrinterTunedProfileRecord, SlicerSettings } from '@/types';

interface Props {
  printer: PrinterRecord | undefined;
  printerBusy: boolean;
  materialCode: SlicerSettings['materialCode'];
  slicerSettings: SlicerSettings;
  tunedProfile: PrinterTunedProfileRecord | null;
  onProfileUpdated?: (profile: PrinterTunedProfileRecord | null) => void;
  onPrintStarted?: (printerId: string) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const TEST_ICONS: Record<LowWasteCalibrationTestId, typeof Thermometer> = {
  temp_stringing_dual: Thermometer,
  top_flow_9tile: Gauge,
  retract_pa_corner: Sliders,
  mini_aio_vfa: Layers,
};

const TEST_TITLES: Record<string, { vi: string; en: string }> = {
  temp_stringing_dual: { vi: 'Tháp Nhiệt & Chống Tơ Mini', en: 'Mini Temp & Stringing Dual' },
  top_flow_9tile: { vi: 'Bảng 9 Ô Flow Mặt Trên (0.80→1.20)', en: '9-Tile Top Flow (0.80→1.20)' },
  retract_pa_corner: { vi: 'Góc Sắc PA & Nón Rút Nhựa', en: 'PA Corner & Retraction Cones' },
  mini_aio_vfa: { vi: 'Mini AIO (VFA + Gầm 45–65°)', en: 'Mini AIO (VFA + Overhang)' },
};

interface EvalDraft {
  optimalNozzleTemp: string;
  optimalBedTemp: string;
  optimalFlowRatio: string;
  optimalTopFlowRatio: string;
  optimalPaK: string;
  optimalRetractLen: string;
  optimalRetractSpeed: string;
  optimalOuterSpeed: string;
  optimalOuterAccel: string;
  optimalJerk: string;
  evaluatorNotes: string;
}

function emptyDraft(profile: PrinterTunedProfileRecord | null): EvalDraft {
  const s = (v: number | null | undefined) => (v != null ? String(v) : '');
  return {
    optimalNozzleTemp: s(profile?.optimalNozzleTemp),
    optimalBedTemp: s(profile?.optimalBedTemp),
    optimalFlowRatio: s(profile?.optimalFlowRatio),
    optimalTopFlowRatio: s(profile?.optimalTopFlowRatio),
    optimalPaK: s(profile?.optimalPaK),
    optimalRetractLen: s(profile?.optimalRetractLen),
    optimalRetractSpeed: s(profile?.optimalRetractSpeed),
    optimalOuterSpeed: s(profile?.optimalOuterSpeed),
    optimalOuterAccel: s(profile?.optimalOuterAccel),
    optimalJerk: s(profile?.optimalJerk),
    evaluatorNotes: '',
  };
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Multi-Vendor Low-Waste Calibration Suite (~22g total across 4 procedural mini-tests):
 * - Works uniformly on Anycubic Kobra X, Elegoo Centauri Carbon, and future FDM printers.
 * - 1-click procedural STL generation → Slice via OrcaSlicer worker → Upload & Print → Log CalibrationRun.
 * - Photo upload & visual review per run → Save winning parameters directly into `PrinterTunedProfile`,
 *   which feeds live into `print-quality-analyzer.ts` AI optimization.
 */
export const SlicerCalibrationView: React.FC<Props> = ({
  printer,
  printerBusy,
  materialCode,
  slicerSettings,
  tunedProfile,
  onProfileUpdated,
  onPrintStarted,
  onNotice,
  onError,
}) => {
  const { lang, bi } = useI18n();
  const isAnycubic = printer?.brand === 'anycubic' || Boolean(printer?.name.toLowerCase().includes('kobra'));

  const [hwBedLevel, setHwBedLevel] = useState(true);
  const [hwShaping, setHwShaping] = useState(true);
  const [hwNoise, setHwNoise] = useState(false);
  const [hwBusy, setHwBusy] = useState(false);

  const [runs, setRuns] = useState<CalibrationRunRecord[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onProfileUpdatedRef = useRef(onProfileUpdated);
  onProfileUpdatedRef.current = onProfileUpdated;
  const [printingTestId, setPrintingTestId] = useState<LowWasteCalibrationTestId | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [savingEval, setSavingEval] = useState(false);
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState<EvalDraft>(() => emptyDraft(tunedProfile));

  const loadRuns = useCallback(async () => {
    if (!printer?.id) {
      setRuns([]);
      return;
    }
    setLoadingRuns(true);
    try {
      const res = await api.getCalibrations(printer.id, materialCode);
      setRuns(res.runs);
      const matchingProf =
        res.profiles.find(
          (p) => p.printerId === printer.id && p.materialCode === materialCode.toUpperCase(),
        ) ?? null;
      onProfileUpdatedRef.current?.(matchingProf);
      setSelectedRunId((prev) =>
        prev && res.runs.some((r) => r.id === prev) ? prev : (res.runs[0]?.id ?? null),
      );
    } catch (err) {
      onErrorRef.current((err as Error).message);
    } finally {
      setLoadingRuns(false);
    }
  }, [printer?.id, materialCode]);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const selectedRun = runs.find((r) => r.id === selectedRunId) ?? null;

  useEffect(() => {
    if (!selectedRun) {
      setDraft(emptyDraft(tunedProfile));
      return;
    }
    const w = (selectedRun.winningValuesJson ?? {}) as Record<string, number | null | undefined>;
    const pick = (k: keyof PrinterTunedProfileRecord) => {
      const rv = w[k as string];
      if (rv != null) return String(rv);
      const pv = tunedProfile?.[k];
      return pv != null ? String(pv) : '';
    };
    setDraft({
      optimalNozzleTemp: pick('optimalNozzleTemp'),
      optimalBedTemp: pick('optimalBedTemp'),
      optimalFlowRatio: pick('optimalFlowRatio'),
      optimalTopFlowRatio: pick('optimalTopFlowRatio'),
      optimalPaK: pick('optimalPaK'),
      optimalRetractLen: pick('optimalRetractLen'),
      optimalRetractSpeed: pick('optimalRetractSpeed'),
      optimalOuterSpeed: pick('optimalOuterSpeed'),
      optimalOuterAccel: pick('optimalOuterAccel'),
      optimalJerk: pick('optimalJerk'),
      evaluatorNotes: selectedRun.evaluatorNotes ?? '',
    });
  }, [selectedRun?.id, tunedProfile]);

  const runHardwareCalibration = async () => {
    if (!printer) {
      onError(bi('Vui lòng chọn máy in trước.', 'Select a printer first.'));
      return;
    }
    if (printerBusy) {
      onError(bi('Máy in đang bận in.', 'Printer is currently printing.'));
      return;
    }
    setHwBusy(true);
    try {
      const tasks: Array<'auto_level' | 'vibration' | 'self_check'> = [];
      if (hwBedLevel) tasks.push('auto_level');
      if (hwShaping) tasks.push('vibration');
      if (!isAnycubic && hwNoise) tasks.push('self_check');
      if (tasks.length === 0) {
        onError(bi('Vui lòng chọn ít nhất 1 mục hiệu chuẩn.', 'Select at least one calibration step.'));
        return;
      }
      for (const task of tasks) {
        await api.sendCommand(printer.id, { action: 'maintenance', task });
      }
      onNotice(
        bi(
          `Đã gửi lệnh hiệu chuẩn phần cứng (${tasks.join(', ')}) tới ${printer.name}.`,
          `Hardware calibration (${tasks.join(', ')}) dispatched to ${printer.name}.`,
        ),
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setHwBusy(false);
    }
  };

  /** 1-Click: Generate compact STL (~5g) → Slice via worker → Upload & Print → Record CalibrationRun */
  const handleSliceAndPrintTest = async (testId: LowWasteCalibrationTestId) => {
    if (!printer) {
      onError(bi('Vui lòng chọn máy in trước.', 'Select a printer first.'));
      return;
    }
    if (printerBusy) {
      onError(bi('Máy đang bận in, vui lòng chờ hoàn tất.', 'Printer is busy printing.'));
      return;
    }
    const spec = LOW_WASTE_CALIBRATION_TESTS.find((t) => t.id === testId);
    if (!spec) return;
    if (
      !window.confirm(
        bi(
          `Cắt lớp và in ngay mẫu "${spec.titleVi}" (~${spec.estGrams}g, ~${spec.estMinutes} phút) trên máy "${printer.name}"?`,
          `Slice and print "${spec.titleEn}" (~${spec.estGrams}g, ~${spec.estMinutes} min) on "${printer.name}" now?`,
        ),
      )
    ) {
      return;
    }

    setPrintingTestId(testId);
    try {
      const payload = generateCalibrationPayload(testId, materialCode);
      const baseTempByMat: Record<string, number[]> = {
        PLA: [220, 210, 200, 190],
        PETG: [250, 240, 230, 220],
        ABS: [260, 250, 240, 230],
        TPU: [235, 225, 215, 205],
      };
      const towerTemps = baseTempByMat[materialCode] ?? [220, 210, 200, 190];
      const tempSteps =
        testId === 'temp_stringing_dual'
          ? [
              { zMm: 1.6, tempC: towerTemps[0] },
              { zMm: 7.6, tempC: towerTemps[1] },
              { zMm: 13.6, tempC: towerTemps[2] },
              { zMm: 19.6, tempC: towerTemps[3] },
            ]
          : undefined;
      const mergedSettings: SlicerSettings = {
        ...slicerSettings,
        nozzleTemp: testId === 'temp_stringing_dual' ? towerTemps[0] : slicerSettings.nozzleTemp,
        supportEnabled: false,
        brimType: 'none',
        brimWidthMm: 0,
        autoArrange: payload.files.length > 1,
        elegooProfiles: {
          ...slicerSettings.elegooProfiles,
          objectOverrides: payload.objectOverrides,
        },
        ...(tempSteps ? { tempTowerSteps: tempSteps } : {}),
      };

      onNotice(
        bi(
          `Đang cắt lớp mẫu "${spec.titleVi}" cho ${printer.name}...`,
          `Slicing "${spec.titleEn}" for ${printer.name}...`,
        ),
      );

      let job = await api.createSliceJobMultipart({
        printerId: printer.id,
        files: payload.files,
        settings: mergedSettings,
        replaceQueued: true,
      });

      const deadline = Date.now() + 90_000;
      while (job.status === 'queued' || job.status === 'slicing') {
        if (Date.now() > deadline) throw new Error('Calibration slice timed out');
        await new Promise((r) => setTimeout(r, 800));
        job = await api.getSliceJob(job.id);
      }

      if (job.status !== 'completed' || !job.result) {
        throw new Error(job.error || 'Calibration slice failed');
      }

      const gc = await api.getSliceJobGcode(job.id);
      await api.uploadAndPrint(printer.id, {
        filename: gc.filename,
        gcodeText: gc.gcodeText,
        startNow: true,
        autoLevel: false,
        estimatedSec: job.result.estimatedSec ?? undefined,
        filamentGrams: job.result.filamentGrams ?? undefined,
      });

      const createdRun = await api.createCalibrationRun({
        printerId: printer.id,
        materialCode,
        testType: testId,
        filename: gc.filename,
        status: 'printing',
        testParamsJson: {
          ...payload.summaryParams,
          nozzleTemp: mergedSettings.nozzleTemp,
          bedTemp: mergedSettings.bedTemp,
          layerHeightMm: mergedSettings.layerHeightMm,
          printSpeedMmS: mergedSettings.printSpeedMmS,
          filamentGrams: job.result.filamentGrams,
          estimatedSec: job.result.estimatedSec,
          layerCount: job.result.layerCount,
        },
      });

      setRuns((prev) => [createdRun, ...prev]);
      setSelectedRunId(createdRun.id);
      onPrintStarted?.(printer.id);
      onNotice(
        bi(
          `Đã gửi in "${gc.filename}" (${job.result.filamentGrams.toFixed(1)}g) lên ${printer.name}. Sau khi in xong hãy chụp ảnh upload vào khung đánh giá bên dưới!`,
          `Started "${gc.filename}" (${job.result.filamentGrams.toFixed(1)}g) on ${printer.name}. Upload photos below once finished!`,
        ),
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setPrintingTestId(null);
    }
  };

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!selectedRun || !files || files.length === 0) return;
    setUploadingPhotos(true);
    try {
      const updated = await api.uploadCalibrationPhotos(selectedRun.id, Array.from(files));
      setRuns((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      onNotice(
        bi(
          `Đã tải lên ${files.length} ảnh đánh giá cho mẫu "${selectedRun.filename ?? selectedRun.testType}".`,
          `Uploaded ${files.length} evaluation photo(s).`,
        ),
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleSaveEvaluation = async () => {
    if (!selectedRun) return;
    setSavingEval(true);
    try {
      const res = await api.evaluateCalibrationRun(selectedRun.id, {
        winningValues: {
          optimalNozzleTemp: parseOptionalNumber(draft.optimalNozzleTemp),
          optimalBedTemp: parseOptionalNumber(draft.optimalBedTemp),
          optimalFlowRatio: parseOptionalNumber(draft.optimalFlowRatio),
          optimalTopFlowRatio: parseOptionalNumber(draft.optimalTopFlowRatio),
          optimalPaK: parseOptionalNumber(draft.optimalPaK),
          optimalRetractLen: parseOptionalNumber(draft.optimalRetractLen),
          optimalRetractSpeed: parseOptionalNumber(draft.optimalRetractSpeed),
          optimalOuterSpeed: parseOptionalNumber(draft.optimalOuterSpeed),
          optimalOuterAccel: parseOptionalNumber(draft.optimalOuterAccel),
          optimalJerk: parseOptionalNumber(draft.optimalJerk),
        },
        evaluatorNotes: draft.evaluatorNotes,
        applyToProfile: true,
      });
      setRuns((prev) => prev.map((r) => (r.id === res.run.id ? res.run : r)));
      if (res.profile) onProfileUpdated?.(res.profile);
      onNotice(
        bi(
          `Đã lưu đánh giá & cập nhật PrinterTunedProfile (${materialCode}) cho ${printer?.name}! Bộ tối ưu AI Slicer sẽ tự động dùng thông số mới.`,
          `Saved evaluation & updated PrinterTunedProfile (${materialCode})! AI Slicer optimizer now uses these verified values.`,
        ),
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSavingEval(false);
    }
  };

  const handleDeleteRun = async (runId: string) => {
    if (!window.confirm(bi('Xóa bản ghi hiệu chuẩn này?', 'Delete this calibration run?'))) return;
    try {
      await api.deleteCalibrationRun(runId);
      setRuns((prev) => prev.filter((r) => r.id !== runId));
      if (selectedRunId === runId) setSelectedRunId(null);
    } catch (err) {
      onError((err as Error).message);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-y-auto bg-studio-surface p-5">
      <div className="w-full space-y-5">
        {/* Header + Active Tuned Profile Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-studio-border-strong bg-studio-panel p-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-studio-fg">
                {bi(
                  'Bộ Hiệu Chuẩn Đa Hãng Tiết Kiệm Nhựa (~22g toàn bộ 4 bài)',
                  'Multi-Vendor Low-Waste Calibration Suite (~22g Full Suite)',
                )}
              </h2>
            </div>
            <p className="text-xs text-studio-fg-muted">
              {printer
                ? bi(
                    `Máy đang chọn: ${printer.name} (${printer.brand.toUpperCase()} / ${printer.model}) · Nhựa: ${materialCode}`,
                    `Active printer: ${printer.name} (${printer.brand.toUpperCase()} / ${printer.model}) · Filament: ${materialCode}`,
                  )
                : bi('Chưa chọn máy in.', 'No printer selected.')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadRuns()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-studio-border-strong bg-studio-surface px-3 text-xs text-studio-fg hover:bg-studio-elevated cursor-pointer"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loadingRuns && 'animate-spin')} />
              {bi('Làm mới', 'Refresh')}
            </button>
          </div>
        </div>

        {/* Active Verified PrinterTunedProfile Banner */}
        <div className="rounded-md border border-primary/35 bg-primary/10 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-studio-fg">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {bi(
                `Hồ sơ đã hiệu chuẩn đang nạp vào AI Slicer (${materialCode})`,
                `Active Verified PrinterTunedProfile feeding AI Slicer (${materialCode})`,
              )}
            </span>
            {tunedProfile && (
              <span className="text-[11px] text-studio-fg-muted tabular">
                {bi('Cập nhật:', 'Verified:')} {new Date(tunedProfile.verifiedAt).toLocaleString()}
              </span>
            )}
          </div>
          {tunedProfile ? (
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5 tabular">
              {[
                [
                  bi('Nhiệt vòi', 'Nozzle'),
                  tunedProfile.optimalNozzleTemp ? `${tunedProfile.optimalNozzleTemp}°C` : '--',
                ],
                [
                  bi('Flow tổng / Top', 'Flow / Top'),
                  `${tunedProfile.optimalFlowRatio ?? '--'} / ${tunedProfile.optimalTopFlowRatio ?? '--'}`,
                ],
                ['PA K-Factor', tunedProfile.optimalPaK != null ? String(tunedProfile.optimalPaK) : '--'],
                [
                  bi('Rút nhựa', 'Retract'),
                  tunedProfile.optimalRetractLen != null
                    ? `${tunedProfile.optimalRetractLen}mm @ ${tunedProfile.optimalRetractSpeed ?? 40}`
                    : '--',
                ],
                [
                  bi('Vỏ / Accel / Jerk', 'Outer / Acc / Jerk'),
                  `${tunedProfile.optimalOuterSpeed ?? '--'} / ${tunedProfile.optimalOuterAccel ?? '--'} / ${tunedProfile.optimalJerk ?? '--'}`,
                ],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="rounded border border-studio-border-strong bg-studio-panel px-2.5 py-1.5"
                >
                  <div className="text-[10px] text-studio-fg-muted">{k}</div>
                  <div className="mt-0.5 font-semibold text-studio-fg">{v}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-studio-fg-muted">
              {bi(
                'Chưa có hồ sơ hiệu chuẩn cho cặp máy + nhựa này. Hãy in 1 trong 4 bài test siêu gọn bên dưới, chụp ảnh và lưu giá trị đẹp nhất!',
                'No verified profile yet for this printer + filament. Print any compact test below, upload photos, and lock in winning values.',
              )}
            </p>
          )}
        </div>

        {/* 4 Low-Waste Procedural Print Tests */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {LOW_WASTE_CALIBRATION_TESTS.map((spec) => {
            const Icon = TEST_ICONS[spec.id];
            const busyThis = printingTestId === spec.id;
            return (
              <div
                key={spec.id}
                className="flex flex-col justify-between rounded-md border border-studio-border-strong bg-studio-panel p-4 transition-colors hover:border-primary/60"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded bg-primary/15 text-primary">
                        <Icon className="h-4 w-4" />
                      </span>
                      <h3 className="text-xs font-semibold text-studio-fg">
                        {lang === 'vi' ? spec.titleVi : spec.titleEn}
                      </h3>
                    </div>
                    <span className="shrink-0 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 tabular">
                      {lang === 'vi' ? spec.badgeVi : spec.badgeEn}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-studio-fg-muted">
                    {lang === 'vi' ? spec.descVi : spec.descEn}
                  </p>
                  <div className="rounded border border-studio-border bg-studio-surface px-2.5 py-1.5 text-[10.5px] text-studio-fg">
                    <strong className="text-studio-fg">{bi('Cách soi:', 'Inspect:')}</strong>{' '}
                    {lang === 'vi' ? spec.inspectGuideVi : spec.inspectGuideEn}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-studio-border pt-3">
                  <span className="text-[10px] text-studio-fg-muted">
                    {bi('Tối ưu:', 'Tunes:')}{' '}
                    {spec.tunesFields.map((f) => f.replace('optimal', '')).join(', ')}
                  </span>
                  <button
                    type="button"
                    disabled={!printer || printerBusy || printingTestId !== null}
                    onClick={() => void handleSliceAndPrintTest(spec.id)}
                    className="inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-primary px-3 text-[11px] font-medium text-white hover:brightness-110 disabled:opacity-40 cursor-pointer"
                  >
                    {printerBusy ? <Lock className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {busyThis
                      ? bi('Đang cắt & gửi in...', 'Slicing & Printing...')
                      : bi('Cắt & In mẫu test', 'Slice & Print Test')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Calibration Runs History + Photo Upload & Evaluation Studio */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Runs List */}
          <div className="rounded-md border border-studio-border-strong bg-studio-panel p-3.5 lg:col-span-5">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-studio-fg">
                <ClipboardCheck className="h-4 w-4 text-primary" />
                {bi('Lịch sử các lần in Test', 'Calibration Run History')} ({runs.length})
              </h3>
            </div>
            {runs.length === 0 ? (
              <div className="py-10 text-center text-xs text-studio-fg-muted">
                {bi(
                  'Chưa có mẫu test nào. Nhấn "Cắt & In mẫu test" ở trên để bắt đầu.',
                  'No calibration runs yet. Click "Slice & Print Test" above to begin.',
                )}
              </div>
            ) : (
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {runs.map((run) => {
                  const title = TEST_TITLES[run.testType]?.[lang === 'vi' ? 'vi' : 'en'] ?? run.testType;
                  const active = run.id === selectedRunId;
                  const photoCount = Array.isArray(run.evaluationPhotos) ? run.evaluationPhotos.length : 0;
                  return (
                    <div
                      key={run.id}
                      onClick={() => setSelectedRunId(run.id)}
                      className={cn(
                        'cursor-pointer rounded border p-2.5 transition-colors',
                        active
                          ? 'border-primary bg-primary/10'
                          : 'border-studio-border bg-studio-surface hover:border-studio-border-strong',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-studio-fg">{title}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          <span
                            className={cn(
                              'rounded px-1.5 py-0.5 text-[10px] font-medium',
                              run.status === 'evaluated'
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
                            )}
                          >
                            {run.status === 'evaluated'
                              ? bi('Đã chốt', 'Evaluated')
                              : bi('Chờ chấm ảnh', 'Pending Review')}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteRun(run.id);
                            }}
                            className="rounded p-1 text-studio-fg-muted hover:text-rose-700 dark:hover:text-rose-400 cursor-pointer"
                            title={bi('Xóa', 'Delete')}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-studio-fg-muted tabular">
                        <span>{run.materialCode}</span>
                        <span>·</span>
                        <span>{new Date(run.createdAt).toLocaleString()}</span>
                        {photoCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 text-sky-700 dark:text-sky-400">
                              <Camera className="h-3 w-3" /> {photoCount}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Photo Upload & Winning Values Form */}
          <div className="rounded-md border border-studio-border-strong bg-studio-panel p-4 lg:col-span-7">
            {!selectedRun ? (
              <div className="flex h-full min-h-[260px] items-center justify-center text-xs text-studio-fg-muted">
                {bi(
                  'Chọn một lần in test bên trái để tải ảnh chụp mẫu in và nhập kết quả đánh giá.',
                  'Select a calibration run on the left to upload photos and save winning parameters.',
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-studio-border pb-2.5">
                  <div>
                    <h3 className="text-xs font-semibold text-studio-fg">
                      {bi('Đánh giá mẫu in & Upload ảnh chụp', 'Photo Review & Parameter Lock-In')}
                    </h3>
                    <p className="text-[11px] text-studio-fg-muted tabular">
                      {selectedRun.filename ?? selectedRun.testType} · {selectedRun.materialCode}
                    </p>
                  </div>
                  <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[4px] border border-primary bg-primary/15 px-2.5 text-[11px] font-medium text-primary hover:bg-primary/20">
                    <ImagePlus className="h-3.5 w-3.5" />
                    {uploadingPhotos
                      ? bi('Đang tải ảnh...', 'Uploading...')
                      : bi('Tải ảnh mẫu in lên', 'Upload Photos')}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      className="hidden"
                      disabled={uploadingPhotos}
                      onChange={(e) => {
                        void handleUploadPhotos(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {/* Test Parameters Used */}
                {selectedRun.testParamsJson && Object.keys(selectedRun.testParamsJson).length > 0 && (
                  <div className="rounded border border-studio-border bg-studio-surface p-2.5 text-[10.5px] tabular">
                    <div className="mb-1 font-medium text-studio-fg-muted">
                      {bi('Thông số đã dùng khi in mẫu này:', 'Parameters used for this run:')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(selectedRun.testParamsJson).map(([k, v]) => (
                        <span
                          key={k}
                          className="rounded border border-studio-border-strong bg-studio-panel px-1.5 py-0.5 text-studio-fg"
                        >
                          {k}: <strong>{Array.isArray(v) ? v.join(',') : String(v)}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Uploaded Photo Gallery */}
                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-studio-fg-muted">
                    {bi(
                      'Ảnh chụp kết quả thực tế (bấm để phóng to):',
                      'Uploaded Result Photos (click to zoom):',
                    )}
                  </div>
                  {Array.isArray(selectedRun.evaluationPhotos) && selectedRun.evaluationPhotos.length > 0 ? (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {selectedRun.evaluationPhotos.map((ph) => (
                        <button
                          key={ph.filename}
                          type="button"
                          onClick={() => setZoomPhotoUrl(ph.url)}
                          className="group relative aspect-square overflow-hidden rounded border border-studio-border-strong bg-studio-panel cursor-pointer"
                        >
                          <img
                            src={ph.url}
                            alt={ph.originalName}
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded border border-dashed border-studio-border-strong py-5 text-center text-[11px] text-studio-fg-muted">
                      {bi(
                        'Chưa có ảnh chụp nào. Nhấn "Tải ảnh mẫu in lên" để lưu lại đối chiếu.',
                        'No photos yet. Click "Upload Photos" above to attach close-up inspection photos.',
                      )}
                    </div>
                  )}
                </div>

                {/* Winning Values Form */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {(
                    [
                      ['optimalNozzleTemp', bi('Nhiệt vòi (°C)', 'Nozzle (°C)'), '205'],
                      ['optimalBedTemp', bi('Nhiệt bàn (°C)', 'Bed (°C)'), '60'],
                      ['optimalFlowRatio', bi('Flow tổng', 'Flow Ratio'), '0.96'],
                      ['optimalTopFlowRatio', bi('Flow mặt trên', 'Top Flow'), '0.95'],
                      ['optimalPaK', 'PA K-Factor', '0.036'],
                      ['optimalRetractLen', bi('Rút nhựa (mm)', 'Retract (mm)'), '1.0'],
                      ['optimalRetractSpeed', bi('Tốc rút (mm/s)', 'Ret Speed'), '40'],
                      ['optimalOuterSpeed', bi('Tốc vỏ (mm/s)', 'Outer Speed'), '120'],
                      ['optimalOuterAccel', bi('Gia tốc vỏ', 'Outer Accel'), '4000'],
                      ['optimalJerk', 'Jerk (mm/s)', '9'],
                    ] as Array<[keyof EvalDraft, string, string]>
                  ).map(([field, label, ph]) => (
                    <label key={field} className="space-y-1">
                      <span className="block text-[10px] font-medium text-studio-fg-muted">{label}</span>
                      <Input
                        type="number"
                        step="any"
                        placeholder={ph}
                        value={draft[field]}
                        onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
                        className="h-7 px-2 text-xs tabular"
                      />
                    </label>
                  ))}
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-studio-fg-muted">
                    {bi('Ghi chú đánh giá thực tế:', 'Evaluator Notes:')}
                  </span>
                  <textarea
                    rows={2}
                    value={draft.evaluatorNotes}
                    onChange={(e) => setDraft((d) => ({ ...d, evaluatorNotes: e.target.value }))}
                    placeholder={bi(
                      'VD: Ô 0.95 mặt trên láng nhất, nhiệt 205°C hết sạch tơ nhện...',
                      'e.g. Tile 0.95 glass-smooth, 205°C zero stringing...',
                    )}
                    className="w-full rounded border border-studio-border-strong bg-studio-panel p-2 text-xs text-studio-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </label>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={savingEval}
                    onClick={() => void handleSaveEvaluation()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-emerald-600 px-3.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {savingEval
                      ? bi('Đang lưu...', 'Saving...')
                      : bi('Lưu & Áp dụng vào AI Slicer', 'Save & Apply to AI Slicer')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Compact Hardware Calibration Routines (Brand-aware) */}
        <div className="rounded-md border border-studio-border-strong bg-studio-panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-studio-fg">
                <Wrench className="h-3.5 w-3.5 text-primary" />
                {bi('Hiệu chuẩn phần cứng trên máy in', 'On-Printer Hardware Routines')}
              </h3>
              <p className="text-[11px] text-studio-fg-muted">
                {isAnycubic
                  ? bi(
                      'Anycubic Kobra X: Tự động cân bàn (G9111 Bed Mesh) & Bù rung Input Shaping.',
                      'Anycubic Kobra X: Auto Bed Mesh (G9111) & Input Shaping Vibration Compensation.',
                    )
                  : bi(
                      'Elegoo Centauri Carbon: Tự động cân bàn, Input Shaping & Giảm ồn động cơ.',
                      'Elegoo Centauri Carbon: Auto Bed Leveling, Input Shaping & Motor Noise Calibration.',
                    )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-studio-fg">
                <Checkbox checked={hwBedLevel} onCheckedChange={setHwBedLevel} />
                {bi('Cân bàn (Bed Mesh)', 'Bed Mesh')}
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-studio-fg">
                <Checkbox checked={hwShaping} onCheckedChange={setHwShaping} />
                {bi('Bù rung (Shaping)', 'Vibration')}
              </label>
              {!isAnycubic && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-studio-fg">
                  <Checkbox checked={hwNoise} onCheckedChange={setHwNoise} />
                  {bi('Giảm ồn Motor', 'Motor Noise')}
                </label>
              )}
              <button
                type="button"
                disabled={!printer || printerBusy || hwBusy}
                onClick={() => void runHardwareCalibration()}
                className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-studio-border-strong bg-studio-surface px-3 text-xs font-medium text-studio-fg hover:border-primary disabled:opacity-40 cursor-pointer"
              >
                <Flame className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                {hwBusy ? bi('Đang gửi...', 'Dispatching...') : bi('Chạy trên máy', 'Run on Printer')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox Photo Preview Modal */}
      {zoomPhotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setZoomPhotoUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomPhotoUrl(null)}
            className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-studio-fg hover:bg-black cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={zoomPhotoUrl}
            alt="Calibration inspection"
            className="max-h-[90vh] max-w-[90vw] rounded-md object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
