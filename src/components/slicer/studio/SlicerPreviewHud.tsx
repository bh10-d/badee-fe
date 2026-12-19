import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Coins,
  Database,
  Download,
  Flame,
  Gauge,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Weight,
  X,
} from 'lucide-react';
import { formatSec, MODEL_COLORS } from '@/components/slicer/studio/slicer-studio.helpers';
import type { PreviewColorScheme } from '@/components/slicer/viewport/SlicerViewport3D';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import type { GcodeParseResult } from '@/lib/plate-parser';
import { buildSlicingResultSummary } from '@/lib/slicing-result-stats';
import type {
  PrintQualityReport,
  QualityParamPatch,
  RecommendedHeightRange,
} from '@/lib/print-quality-analyzer';
import type { RefinementStrategyProposal } from '@/lib/refinement-strategy-advisor';
import { cn } from '@/lib/utils';
import type { HeightRangeModifier, ProjectFilament, SliceJobRecord } from '@/types';

interface SlicerPreviewHudProps {
  visible: boolean;
  gcodeParsed: GcodeParseResult | null;
  slicedGcode: { filename: string; text: string } | null;
  sliceJob: SliceJobRecord | null;
  qualityReport: PrintQualityReport | null;
  intelligenceV2?: {
    canonicalPipelineVersion: string;
    evaluation: {
      predictedQuality: { compositeQualityIndex: number; stairSteppingRisk: number; stringingRisk: number };
      reliabilityRisk: { compositeReliabilityIndex: number; firmwareCompatibilityStatus: string };
      cost: { totalMaterialGrams: number; supportMaterialGrams: number; wasteRatio: number };
      confidence: { overallConfidence: number; unknownFactors: string[] };
      physicalQc: { status: 'PASS' | 'FAIL' | 'PARTIAL' | 'UNKNOWN' };
    };
    measurement: {
      layers: { totalLayerCount: number; objectLayerCount: number; supportOnlyLayerCount: number };
      support: { supportMassRatio: number };
    };
    ragRetrieval: {
      hitsCount: number;
      rejectedCount: number;
      conflictsCount: number;
      semanticFallbackUsed: boolean;
    } | null;
    candidateProposals: Array<{
      id: string;
      strategy: string;
      rationale: string;
      safetyValidationPassed: boolean;
      requiresPhysicalValidation: boolean;
      evidenceIds: string[];
      patches: Array<{
        parameter: string;
        target: 'process' | 'filament' | 'printer' | 'scene';
        previousValue: unknown;
        proposedValue: unknown;
        reason: string;
      }>;
    }>;
  } | null;
  qualitySyncing?: boolean;
  qualityEnriched?: boolean;
  previewHudCollapsed: boolean;
  previewHudTab: 'paths' | 'ai';
  qualityExpanded: boolean;
  colorScheme: PreviewColorScheme;
  projectFilaments: ProjectFilament[];
  defaultMaterialCode: string;
  hiddenRoles: number[];
  showTravel: boolean;
  showSeams: boolean;
  showRetractions: boolean;
  showToolchanges: boolean;
  previewLayer: number;
  plateStlCount: number;
  appliedAiHeightRanges?: HeightRangeModifier[];
  hasPreOptimizeSnapshot: boolean;
  actionBusy: boolean;
  gcodeInspectorOpen: boolean;
  activeLayerGcodeSnippet: string;
  onChangeCollapsed: (collapsed: boolean) => void;
  onChangeTab: (tab: 'paths' | 'ai') => void;
  onToggleQualityExpanded: () => void;
  onExpandQuality: () => void;
  onChangeColorScheme: (scheme: PreviewColorScheme) => void;
  onToggleSupportHidden: (hide: boolean) => void;
  onToggleRoleVisibility: (roleId: number) => void;
  onChangeShowTravel: (show: boolean) => void;
  onChangeShowSeams: (show: boolean) => void;
  onChangeShowRetractions: (show: boolean) => void;
  onChangeShowToolchanges: (show: boolean) => void;
  onJumpToQualityLayer: (layer: number) => void;
  onApplyQualityPatches: (
    patches: QualityParamPatch[],
    reslice: boolean,
    heightRanges?: RecommendedHeightRange[],
  ) => void;
  onApplyRecommendedHeightRanges?: (ranges: RecommendedHeightRange[]) => void;
  onClearAiHeightRanges?: () => void;
  onApplyRefinementStrategy?: (
    strategy: RefinementStrategyProposal,
    opts?: { flipDirection?: boolean },
  ) => void;
  onRestoreQualityBaseline: (resetToPreset: boolean) => void;
  onOpenKnowledgeEntry?: (entryId: string) => void;
  onDownloadGcode: () => void;
  onToggleGcodeInspector: () => void;
  onCloseGcodeInspector: () => void;
  onQueueSliced: () => void;
}

export function SlicerPreviewHud({
  visible,
  gcodeParsed,
  slicedGcode,
  sliceJob,
  qualityReport,
  intelligenceV2 = null,
  qualitySyncing = false,
  qualityEnriched = false,
  previewHudCollapsed,
  previewHudTab,
  qualityExpanded,
  colorScheme,
  projectFilaments,
  defaultMaterialCode,
  hiddenRoles,
  showTravel,
  showSeams,
  showRetractions,
  showToolchanges,
  previewLayer,
  plateStlCount,
  appliedAiHeightRanges = [],
  hasPreOptimizeSnapshot,
  actionBusy,
  gcodeInspectorOpen,
  activeLayerGcodeSnippet,
  onChangeCollapsed,
  onChangeTab,
  onToggleQualityExpanded,
  onExpandQuality,
  onChangeColorScheme,
  onToggleSupportHidden,
  onToggleRoleVisibility,
  onChangeShowTravel,
  onChangeShowSeams,
  onChangeShowRetractions,
  onChangeShowToolchanges,
  onJumpToQualityLayer,
  onApplyQualityPatches,
  onApplyRecommendedHeightRanges,
  onClearAiHeightRanges,
  onApplyRefinementStrategy,
  onRestoreQualityBaseline,
  onOpenKnowledgeEntry,
  onDownloadGcode,
  onToggleGcodeInspector,
  onCloseGcodeInspector,
  onQueueSliced,
}: SlicerPreviewHudProps) {
  const { bi, lang } = useI18n();
  const [resultExpanded, setResultExpanded] = useState(true);

  const slicingSummary = useMemo(
    () =>
      gcodeParsed
        ? buildSlicingResultSummary({
            gcodeText: slicedGcode?.text,
            gcodeParsed,
            sliceJob,
            projectFilaments,
            defaultMaterialCode,
          })
        : null,
    [slicedGcode?.text, gcodeParsed, sliceJob, projectFilaments, defaultMaterialCode],
  );

  if (!visible || !gcodeParsed || !slicingSummary) return null;

  const safetyAlerts = qualityReport?.safetyAlerts ?? [];
  const knowledgePatches = qualityReport?.knowledgePatches ?? [];
  const relatedReferences = qualityReport?.relatedReferences ?? [];
  const referencePrints = qualityReport?.referencePrints ?? [];
  const recommendedHeightRanges = qualityReport?.recommendedHeightRanges ?? [];
  const refinementStrategies = qualityReport?.refinementStrategies ?? [];
  const allRecommendedRangesApplied =
    appliedAiHeightRanges.length > 0 &&
    (recommendedHeightRanges.length === 0 ||
      recommendedHeightRanges.every((hr) =>
        appliedAiHeightRanges.some((ar) => ar.minZ <= hr.minZMm + 0.3 && ar.maxZ >= hr.maxZMm - 0.3),
      ));
  const criticalAlertCount = safetyAlerts.filter((a) => a.severity === 'critical').length;

  const formatDelta = (delta: number | null, unit: string) => {
    if (delta === null) return null;
    if (Math.abs(delta) < 0.005) {
      return { text: lang === 'vi' ? 'Khớp' : 'Match', cls: 'text-emerald-700 dark:text-emerald-300' };
    }
    const sign = delta > 0 ? '+' : '';
    const highDiff =
      (unit === '°C' && Math.abs(delta) >= 8) ||
      (unit === 'mm/s' && Math.abs(delta) >= 35) ||
      (unit === 'mm' && Math.abs(delta) >= 0.04);
    return {
      text: `${sign}${delta}${unit}`,
      cls: highDiff ? 'text-amber-700 dark:text-amber-300' : 'text-studio-fg-muted',
    };
  };

  return (
    <>
      <div
        className={cn(
          'absolute top-3 right-3 z-10 flex flex-col rounded-[4px] border border-studio-border-strong bg-studio-panel/95 p-2.5 text-xs shadow-xl backdrop-blur-xs',
          previewHudCollapsed
            ? 'w-auto'
            : previewHudTab === 'ai'
              ? 'max-h-[calc(100%-124px)] w-[372px]'
              : 'max-h-[calc(100%-124px)] w-[316px]',
        )}
      >
        <div className="flex items-center justify-between gap-2 border-b border-studio-border-strong pb-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onChangeCollapsed(false);
                onChangeTab('paths');
              }}
              className={cn(
                'rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                !previewHudCollapsed && previewHudTab === 'paths'
                  ? 'bg-primary text-white'
                  : 'text-studio-fg-muted hover:bg-studio-elevated',
              )}
            >
              {bi('Đường in', 'Paths')}
            </button>
            {qualityReport && (
              <button
                type="button"
                onClick={() => {
                  onChangeCollapsed(false);
                  onChangeTab('ai');
                  onExpandQuality();
                }}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                  !previewHudCollapsed && previewHudTab === 'ai'
                    ? 'bg-primary text-white'
                    : 'text-studio-fg-muted hover:bg-studio-elevated',
                )}
              >
                <Sparkles className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                <span className="tabular-nums">AI ({qualityReport.score})</span>
                {criticalAlertCount > 0 && (
                  <span
                    className="inline-flex items-center gap-0.5 rounded bg-rose-500 px-1 py-px font-mono text-[9px] font-bold text-white tabular-nums"
                    title={
                      lang === 'vi'
                        ? `${criticalAlertCount} cảnh báo an toàn phần cứng`
                        : `${criticalAlertCount} hardware safety alerts`
                    }
                  >
                    <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                    {criticalAlertCount}
                  </span>
                )}
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {sliceJob?.result &&
              (sliceJob.result.validation.safe ? (
                <Badge variant="success" className="text-[10px]">
                  <ShieldCheck className="h-3 w-3" /> Safe
                </Badge>
              ) : (
                <Badge variant="destructive" className="text-[10px]">
                  <ShieldAlert className="h-3 w-3" /> Blocked
                </Badge>
              ))}
            <button
              type="button"
              onClick={() => onChangeCollapsed(!previewHudCollapsed)}
              className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated cursor-pointer"
              title={
                previewHudCollapsed ? bi('Mở bảng Preview', 'Expand') : bi('Thu gọn bảng Preview', 'Collapse')
              }
            >
              {previewHudCollapsed ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {!previewHudCollapsed && previewHudTab === 'paths' && (
          <>
            {/* EViewType Color Scheme Selector */}
            <div className="mt-2 flex items-center justify-between gap-1.5 text-[11px]">
              <Select
                value={colorScheme}
                onChange={(e) => onChangeColorScheme(e.target.value as PreviewColorScheme)}
                className="h-6 flex-1 rounded-[3px] border-studio-border-strong bg-studio-panel pl-1.5 pr-1 text-[11px] text-studio-fg"
              >
                <option value="filament">{lang === 'vi' ? 'Màu nhựa (Filament)' : 'Filament Color'}</option>
                <option value="line_type">Line Type</option>
                <option value="realistic">
                  {lang === 'vi' ? 'Nhựa thật (Realistic PLA)' : 'Realistic PLA'}
                </option>
                <option value="quality">
                  {lang === 'vi' ? 'Bản đồ lỗi bề mặt (Quality)' : 'Surface Quality Map'}
                </option>
                <option value="speed">Speed (mm/s)</option>
                <option value="layer_height">Layer Height (mm)</option>
                <option value="flow">Volumetric Flow (mm³/s)</option>
                <option value="temperature">Temperature (°C)</option>
                <option value="fan_speed">Fan Speed (%)</option>
                <option value="layer_time">Layer Time (s)</option>
              </Select>
              <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-studio-fg-secondary">
                <Checkbox
                  checked={hiddenRoles.includes(10) && hiddenRoles.includes(11)}
                  onCheckedChange={onToggleSupportHidden}
                />
                {lang === 'vi' ? 'Ẩn SP' : 'No Sup'}
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-studio-fg-secondary">
                <Checkbox checked={showTravel} onCheckedChange={onChangeShowTravel} />
                Travel
              </label>
            </div>

            {/* Toggleable 3D Markers: Seams, Retractions, Toolchanges */}
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-studio-fg-muted">
              <label className="inline-flex cursor-pointer items-center gap-1">
                <Checkbox checked={showSeams} onCheckedChange={onChangeShowSeams} />
                <span className="h-2 w-2 rounded-full bg-white" /> Seams
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1">
                <Checkbox checked={showRetractions} onCheckedChange={onChangeShowRetractions} />
                <span className="h-2 w-2 rounded-full bg-fuchsia-400" /> Retract
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1">
                <Checkbox checked={showToolchanges} onCheckedChange={onChangeShowToolchanges} />
                <span className="h-2 w-2 rounded-full bg-cyan-400" /> Toolchange
              </label>
            </div>

            {/* Feature Breakdown Legend */}
            {colorScheme === 'filament' ? (
              <div className="mt-2 space-y-1 border-y border-studio-border-strong py-2 text-[10px]">
                <div className="text-[9.5px] font-semibold text-studio-fg-muted uppercase">
                  {bi('Lượng nhựa theo màu (Tool T0..TN)', 'Filament Usage by Spool')}
                </div>
                {(gcodeParsed.filamentUsage && gcodeParsed.filamentUsage.length > 0
                  ? gcodeParsed.filamentUsage
                  : [
                      {
                        toolId: 0,
                        filamentGrams: sliceJob?.result?.filamentGrams ?? 0,
                        filamentMeters: sliceJob?.result?.filamentMeters ?? 0,
                      },
                    ]
                ).map((u) => {
                  const pf = projectFilaments[u.toolId];
                  return (
                    <div
                      key={u.toolId}
                      className="flex items-center justify-between rounded bg-studio-panel px-2 py-1"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium text-studio-fg">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-studio-border-strong"
                          style={{
                            backgroundColor: pf?.colorHex || MODEL_COLORS[u.toolId % MODEL_COLORS.length],
                          }}
                        />
                        #{u.toolId + 1} {pf?.material || defaultMaterialCode}
                      </span>
                      <span className="font-mono text-studio-fg tabular-nums">
                        {u.filamentGrams.toFixed(2)}g · {u.filamentMeters.toFixed(2)}m
                      </span>
                    </div>
                  );
                })}
                {sliceJob?.result?.toolchangeCount ? (
                  <div className="text-right text-[9.5px] text-cyan-700 dark:text-cyan-300">
                    {bi('Số lần đổi màu:', 'Toolchanges:')} <strong>{sliceJob.result.toolchangeCount}</strong>
                  </div>
                ) : null}
              </div>
            ) : colorScheme === 'line_type' ? (
              <div className="mt-2 border-y border-studio-border-strong py-1.5 text-[10px]">
                <div className="grid grid-cols-[minmax(0,1fr)_42px_32px_72px] items-center gap-1 px-1 pb-1 text-[9px] font-medium text-studio-fg-muted uppercase">
                  <span>Line Type</span>
                  <span className="text-right">Time</span>
                  <span className="text-right">%</span>
                  <span className="text-right">Usage</span>
                </div>
                <div className="max-h-44 space-y-0.5 overflow-y-auto">
                  {gcodeParsed.featureStats.map((feat) => {
                    const hidden = hiddenRoles.includes(feat.roleId);
                    return (
                      <label
                        key={feat.roleId}
                        className={cn(
                          'grid cursor-pointer grid-cols-[minmax(0,1fr)_42px_32px_72px] items-center gap-1 rounded px-1 py-0.5 hover:bg-studio-elevated',
                          hidden && 'opacity-45',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Checkbox
                            checked={!hidden}
                            onCheckedChange={() => onToggleRoleVisibility(feat.roleId)}
                            aria-label={`Toggle ${feat.label}`}
                            className="h-3.5 w-3.5 shrink-0"
                          />
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                            style={{ backgroundColor: feat.color }}
                          />
                          <span className="truncate text-studio-fg">{feat.label}</span>
                        </span>
                        <span className="text-right font-mono text-studio-fg-secondary tabular-nums">
                          {formatSec(feat.estimatedSec)}
                        </span>
                        <span className="text-right font-mono text-studio-fg-secondary tabular-nums">
                          {feat.percent < 0.1 ? '<0.1' : feat.percent.toFixed(1)}
                        </span>
                        <span className="text-right font-mono text-studio-fg-muted tabular-nums">
                          {feat.filamentMeters.toFixed(2)}m {feat.filamentGrams.toFixed(2)}g
                        </span>
                      </label>
                    );
                  })}
                  {gcodeParsed.travelStat && gcodeParsed.travelStat.estimatedSec > 0 && (
                    <label className="grid cursor-pointer grid-cols-[minmax(0,1fr)_42px_32px_72px] items-center gap-1 rounded border-t border-studio-border px-1 pt-1 pb-0.5 hover:bg-studio-elevated">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Checkbox
                          checked={showTravel}
                          onCheckedChange={onChangeShowTravel}
                          aria-label="Toggle Travel"
                          className="h-3.5 w-3.5 shrink-0"
                        />
                        <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-[#38bdf8]" />
                        <span className="truncate text-studio-fg">Travel</span>
                      </span>
                      <span className="text-right font-mono text-studio-fg-secondary tabular-nums">
                        {formatSec(gcodeParsed.travelStat.estimatedSec)}
                      </span>
                      <span className="text-right font-mono text-studio-fg-secondary tabular-nums">
                        {gcodeParsed.travelStat.percent.toFixed(1)}
                      </span>
                      <span className="text-right font-mono text-studio-fg-muted tabular-nums">—</span>
                    </label>
                  )}
                </div>
              </div>
            ) : colorScheme === 'realistic' ? (
              <div className="mt-2 space-y-1 border-y border-studio-border-strong py-2 text-[10px] text-studio-fg-secondary">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-studio-fg">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#d8d3c8]" />
                    {lang === 'vi'
                      ? 'Nhựa PLA thực tế (có mô phỏng sọc tốc độ)'
                      : 'Satin PLA (with speed-gloss simulation)'}
                  </span>
                </div>
                <div className="text-[9.5px] text-studio-fg-muted">
                  {lang === 'vi'
                    ? 'Tích "Ẩn SP" ở trên để soi trực tiếp bề mặt tượng sau khi bóc support.'
                    : 'Check "No Sup" above to inspect the bare model surface after support removal.'}
                </div>
              </div>
            ) : colorScheme === 'quality' ? (
              <div className="mt-2 space-y-1 border-y border-studio-border-strong py-2 text-[10px] text-studio-fg-secondary">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1 text-studio-fg">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#22c55e]" />
                    {lang === 'vi' ? 'Mịn đẹp' : 'Clean'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-studio-fg">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#f59e0b]" />
                    {lang === 'vi' ? 'Bậc thang / Rỗ / Sọc' : 'Pitting / Banding'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-studio-fg">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#ef4444]" />
                    Overhang / Bridge
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-2 space-y-1 border-y border-studio-border-strong py-2 text-[10px] text-studio-fg-secondary">
                <div
                  className="h-2.5 w-full rounded-xs"
                  style={{
                    background:
                      'linear-gradient(90deg, #1a66ff 0%, #1ae6e6 25%, #1ae633 50%, #ffe633 75%, #ff2626 100%)',
                  }}
                />
                <div className="flex justify-between font-mono tabular-nums">
                  {colorScheme === 'flow' ? (
                    <>
                      <span>{gcodeParsed.metricRanges.flowMm3S.min} mm³/s</span>
                      <span>Volumetric Flow</span>
                      <span>{gcodeParsed.metricRanges.flowMm3S.max} mm³/s</span>
                    </>
                  ) : colorScheme === 'temperature' ? (
                    <>
                      <span>{gcodeParsed.metricRanges.tempC.min}°C</span>
                      <span>Nozzle Temp</span>
                      <span>{gcodeParsed.metricRanges.tempC.max}°C</span>
                    </>
                  ) : colorScheme === 'layer_height' ? (
                    <>
                      <span>{gcodeParsed.metricRanges.layerHeightMm.min}mm</span>
                      <span>Layer Height</span>
                      <span>{gcodeParsed.metricRanges.layerHeightMm.max}mm</span>
                    </>
                  ) : colorScheme === 'fan_speed' ? (
                    <>
                      <span>0%</span>
                      <span>Part Fan Speed</span>
                      <span>100%</span>
                    </>
                  ) : colorScheme === 'layer_time' ? (
                    <>
                      <span>{gcodeParsed.metricRanges.layerTimeSec.min}s</span>
                      <span>Layer Time</span>
                      <span>{gcodeParsed.metricRanges.layerTimeSec.max}s</span>
                    </>
                  ) : (
                    <>
                      <span>{gcodeParsed.speedRangeMmS.min} mm/s</span>
                      <span>
                        {Math.round((gcodeParsed.speedRangeMmS.min + gcodeParsed.speedRangeMmS.max) / 2)} mm/s
                      </span>
                      <span>{gcodeParsed.speedRangeMmS.max} mm/s</span>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* Print Quality Advisor & Machine-Safe Auto-Fix */}
        {!previewHudCollapsed && previewHudTab === 'ai' && qualityReport && (
          <div className="mt-2 max-h-[calc(100vh-290px)] overflow-y-auto rounded-[3px] border border-studio-border-strong bg-studio-panel p-2 text-[10px]">
            <button
              type="button"
              onClick={onToggleQualityExpanded}
              className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-studio-fg">
                <Sparkles className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                {lang === 'vi' ? 'Chẩn đoán chất lượng bề mặt' : 'Surface Quality Advisor'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tabular-nums',
                    qualityReport.grade === 'excellent'
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : qualityReport.grade === 'good'
                        ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                        : qualityReport.grade === 'fair'
                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          : 'bg-rose-500/20 text-rose-700 dark:text-rose-300',
                  )}
                >
                  {qualityReport.score}/100 · {qualityReport.gradeLabel}
                </span>
                {qualityExpanded ? (
                  <ChevronUp className="h-3 w-3 text-studio-fg-muted" />
                ) : (
                  <ChevronDown className="h-3 w-3 text-studio-fg-muted" />
                )}
              </span>
            </button>

            {qualityExpanded && (
              <div className="mt-1.5 space-y-2">
                <div className="flex items-start justify-between gap-2 text-[9px] leading-tight text-studio-fg-muted">
                  <span>{qualityReport.machineLimitSummary}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-studio-surface px-1.5 py-0.5 font-mono text-[8.5px] text-studio-fg-secondary">
                    {qualitySyncing ? (
                      <>
                        <Loader2
                          className="h-2.5 w-2.5 animate-spin text-sky-700 dark:text-sky-400"
                          aria-hidden="true"
                        />
                        {lang === 'vi' ? 'Đang đối chiếu' : 'Syncing'}
                      </>
                    ) : qualityEnriched ? (
                      <>
                        <ShieldCheck
                          className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        {lang === 'vi' ? 'Tri thức + Mẫu QC' : 'KB + QC Synced'}
                      </>
                    ) : (
                      <span>{lang === 'vi' ? 'Cục bộ' : 'Local'}</span>
                    )}
                  </span>
                </div>

                {/* CANONICAL INTELLIGENCE V2: Independent Evaluation & Opt-in Candidate Proposals */}
                {intelligenceV2 && (
                  <div className="space-y-1.5 rounded-[3px] border border-sky-500/35 bg-sky-500/8 p-2">
                    <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold text-sky-700 dark:text-sky-300">
                      <span>
                        {lang === 'vi'
                          ? `Đánh giá độc lập V2 (${intelligenceV2.canonicalPipelineVersion})`
                          : `Independent Evaluation V2 (${intelligenceV2.canonicalPipelineVersion})`}
                      </span>
                      <span className="rounded bg-studio-surface px-1.5 py-0.5 font-mono text-[8.5px] text-studio-fg-secondary">
                        QC: {intelligenceV2.evaluation.physicalQc.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 font-mono text-[9px] tabular-nums">
                      <div className="rounded bg-studio-surface px-1.5 py-1">
                        <div className="text-[8px] text-studio-fg-muted">
                          {lang === 'vi' ? 'Chất lượng dự báo' : 'Pred. Quality'}
                        </div>
                        <div className="font-semibold text-studio-fg">
                          {intelligenceV2.evaluation.predictedQuality.compositeQualityIndex}/100
                        </div>
                      </div>
                      <div className="rounded bg-studio-surface px-1.5 py-1">
                        <div className="text-[8px] text-studio-fg-muted">
                          {lang === 'vi' ? 'Độ tin cậy' : 'Reliability'}
                        </div>
                        <div className="font-semibold text-studio-fg">
                          {intelligenceV2.evaluation.reliabilityRisk.compositeReliabilityIndex}/100
                        </div>
                      </div>
                      <div className="rounded bg-studio-surface px-1.5 py-1">
                        <div className="text-[8px] text-studio-fg-muted">
                          {lang === 'vi' ? 'Lớp Vật / SP' : 'Obj / Sup Lyr'}
                        </div>
                        <div className="font-semibold text-studio-fg">
                          {intelligenceV2.measurement.layers.objectLayerCount}/
                          {intelligenceV2.measurement.layers.supportOnlyLayerCount}
                        </div>
                      </div>
                    </div>
                    {intelligenceV2.candidateProposals.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {intelligenceV2.candidateProposals
                          .filter((c) => c.safetyValidationPassed && c.patches.length > 0)
                          .slice(0, 3)
                          .map((cand) => (
                            <button
                              key={cand.id}
                              type="button"
                              disabled={actionBusy}
                              title={cand.rationale}
                              onClick={() => {
                                const mapped: QualityParamPatch[] = cand.patches
                                  .filter(
                                    (p) =>
                                      (p.target === 'process' ||
                                        p.target === 'filament' ||
                                        p.target === 'printer') &&
                                      (typeof p.proposedValue === 'string' ||
                                        typeof p.proposedValue === 'number' ||
                                        typeof p.proposedValue === 'boolean'),
                                  )
                                  .map((p) => ({
                                    scope: (p.target === 'printer' ? 'machine' : p.target) as
                                      | 'process'
                                      | 'filament'
                                      | 'machine',
                                    key: p.parameter,
                                    label: p.parameter,
                                    from:
                                      typeof p.previousValue === 'string' ||
                                      typeof p.previousValue === 'number' ||
                                      typeof p.previousValue === 'boolean'
                                        ? p.previousValue
                                        : '',
                                    to: p.proposedValue as string | number | boolean,
                                    reason: p.reason,
                                  }));
                                if (mapped.length > 0) {
                                  onApplyQualityPatches(mapped, false);
                                }
                              }}
                              className="cursor-pointer rounded border border-sky-500/40 bg-studio-surface px-1.5 py-0.5 text-[8.5px] font-medium text-sky-700 hover:bg-sky-500/15 disabled:opacity-50 dark:text-sky-300"
                            >
                              V2: {cand.strategy} ({cand.patches.length})
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TIER 1: Factory-Verified Hardware Safety Alerts (Always On) */}
                {safetyAlerts.length > 0 && (
                  <div className="space-y-1.5">
                    {safetyAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        role="alert"
                        className="rounded-[3px] border border-rose-500/40 border-l-2 border-l-rose-500 bg-rose-500/12 p-2"
                      >
                        <div className="flex items-start gap-1.5">
                          <ShieldAlert
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="text-[10.5px] font-semibold leading-snug text-rose-700 dark:text-rose-200">
                              {alert.title}
                            </div>
                            <p className="text-[9.5px] leading-snug text-rose-800 dark:text-rose-100/85">
                              {alert.detail}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                              {alert.citation.entryId && onOpenKnowledgeEntry ? (
                                (() => {
                                  const citeId = alert.citation.entryId;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => onOpenKnowledgeEntry(citeId)}
                                      className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded bg-rose-500/12 dark:bg-rose-950/70 px-1.5 py-0.5 text-[8.5px] font-medium text-rose-700 dark:text-rose-200 hover:bg-rose-500/20 dark:hover:bg-rose-900/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-rose-400"
                                    >
                                      <span className="truncate">
                                        {lang === 'vi' ? 'Theo:' : 'Source:'} {alert.citation.title}
                                      </span>
                                      <ArrowUpRight className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                    </button>
                                  );
                                })()
                              ) : (
                                <span className="rounded bg-rose-500/12 dark:bg-rose-950/60 px-1.5 py-0.5 text-[8.5px] text-rose-700 dark:text-rose-200">
                                  {lang === 'vi' ? 'Theo:' : 'Source:'} {alert.citation.title}
                                </span>
                              )}

                              {alert.suggestedPatches.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onApplyQualityPatches(alert.suggestedPatches, plateStlCount > 0)
                                  }
                                  className="inline-flex h-5 cursor-pointer items-center gap-1 rounded-[2px] bg-rose-600 px-1.5 text-[9px] font-semibold text-white transition-colors hover:bg-rose-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-rose-300"
                                >
                                  {lang === 'vi' ? 'Áp dụng sửa ngay' : 'Apply Safe Cap'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 6-Axis Diagnostic Sub-Scores */}
                <div className="grid grid-cols-3 gap-1 rounded border border-studio-border bg-studio-input p-1.5">
                  {(
                    [
                      [lang === 'vi' ? 'Bóng mịn' : 'Gloss', qualityReport.subScores.glossAndSheen],
                      [lang === 'vi' ? 'Độ nét' : 'Detail', qualityReport.subScores.detailSharpness],
                      [lang === 'vi' ? 'Chống rỗ' : 'Anti-Pit', qualityReport.subScores.antiPitting],
                      [lang === 'vi' ? 'Chống tơ' : 'No-String', qualityReport.subScores.antiStringing],
                      [lang === 'vi' ? 'Gầm / SP' : 'Overhang', qualityReport.subScores.supportAndOverhang],
                      [lang === 'vi' ? 'Tốc độ' : 'Speed', qualityReport.subScores.speedEfficiency],
                    ] as Array<[string, number]>
                  ).map(([lbl, val]) => (
                    <div key={lbl} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[8.5px]">
                        <span className="text-studio-fg-muted">{lbl}</span>
                        <span
                          className={cn(
                            'font-mono font-semibold tabular-nums',
                            val >= 88
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : val >= 74
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-rose-700 dark:text-rose-300',
                          )}
                        >
                          {val}
                        </span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-studio-surface">
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width] duration-300',
                            val >= 88 ? 'bg-emerald-400' : val >= 74 ? 'bg-amber-400' : 'bg-rose-400',
                          )}
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Toolpath Diagnostic Issues */}
                {qualityReport.issues.length === 0 ? (
                  safetyAlerts.length === 0 && knowledgePatches.length === 0 ? (
                    <div className="flex items-center gap-1.5 rounded bg-emerald-500/10 px-2 py-1 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {lang === 'vi'
                          ? 'Bề mặt & cấu hình đã tối ưu rất tốt, không phát hiện nguy cơ rõ.'
                          : 'Surface & profile parameters look great — no major risks detected.'}
                      </span>
                    </div>
                  ) : null
                ) : (
                  <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
                    {qualityReport.issues.map((iss) => (
                      <div
                        key={iss.id}
                        className="rounded border border-studio-border bg-studio-surface p-1.5"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="flex items-center gap-1 font-medium text-studio-fg">
                            <span
                              className={cn(
                                'h-1.5 w-1.5 shrink-0 rounded-full',
                                iss.severity === 'high'
                                  ? 'bg-rose-400'
                                  : iss.severity === 'medium'
                                    ? 'bg-amber-400'
                                    : 'bg-sky-400',
                              )}
                            />
                            {iss.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => onJumpToQualityLayer(iss.jumpLayer)}
                            title={lang === 'vi' ? 'Nhảy tới lớp này để soi lỗi' : 'Jump to this layer'}
                            className="shrink-0 cursor-pointer rounded bg-studio-elevated px-1 py-0.5 font-mono text-[9px] text-sky-700 dark:text-sky-300 hover:bg-studio-elevated"
                          >
                            {iss.layerSpanLabel}
                          </button>
                        </div>
                        <p className="mt-0.5 text-[9.5px] leading-snug text-studio-fg-muted">{iss.detail}</p>
                        {iss.patches.length > 0 && (
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
                            <div className="flex flex-wrap gap-1">
                              {iss.patches.map((p) => (
                                <span
                                  key={`${p.scope}:${p.key}`}
                                  className="rounded bg-studio-panel px-1 py-0.5 font-mono text-[8.5px] text-studio-fg tabular-nums"
                                >
                                  {p.key}: {String(p.from)}→
                                  <span className="text-emerald-700 dark:text-emerald-300">
                                    {String(p.to)}
                                    {p.unit ?? ''}
                                  </span>
                                </span>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => onApplyQualityPatches(iss.patches, plateStlCount > 0)}
                              className="h-5 shrink-0 cursor-pointer rounded-[2px] border border-sky-500/40 bg-sky-500/15 px-1.5 text-[8.5px] font-medium text-sky-700 dark:text-sky-300 transition-colors hover:bg-sky-500/30 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-300"
                            >
                              {lang === 'vi' ? 'Sửa mục này' : 'Fix Issue'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Surgical Z-Band Slope Reinforcement (Height Range Modifiers) */}
                {(recommendedHeightRanges.length > 0 || appliedAiHeightRanges.length > 0) && (
                  <div
                    className={cn(
                      'space-y-1 rounded border p-1.5',
                      allRecommendedRangesApplied
                        ? 'border-emerald-500/35 bg-emerald-500/10'
                        : 'border-sky-500/35 bg-sky-500/10',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 text-[9.5px] font-semibold',
                          allRecommendedRangesApplied
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-sky-700 dark:text-sky-300',
                        )}
                      >
                        {allRecommendedRangesApplied ? (
                          <CheckCircle2
                            className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Layers
                            className="h-3 w-3 shrink-0 text-sky-700 dark:text-sky-400"
                            aria-hidden="true"
                          />
                        )}
                        {allRecommendedRangesApplied
                          ? lang === 'vi'
                            ? `Đã áp dụng gia cố vùng Z (${appliedAiHeightRanges.length})`
                            : `Z-Band Slope Fix Active (${appliedAiHeightRanges.length})`
                          : lang === 'vi'
                            ? `Gia cố riêng vùng dốc cong theo Z (${recommendedHeightRanges.length})`
                            : `Targeted Z-Band Slope Fix (${recommendedHeightRanges.length})`}
                      </span>
                      {allRecommendedRangesApplied
                        ? onClearAiHeightRanges && (
                            <button
                              type="button"
                              onClick={onClearAiHeightRanges}
                              className="cursor-pointer rounded-[2px] border border-studio-border-strong bg-studio-surface px-1.5 py-0.5 text-[8.5px] font-medium text-studio-fg transition-colors hover:bg-studio-elevated"
                            >
                              {lang === 'vi' ? 'Gỡ vùng Z' : 'Clear Z-Bands'}
                            </button>
                          )
                        : plateStlCount > 0 &&
                          onApplyRecommendedHeightRanges &&
                          recommendedHeightRanges.length > 0 && (
                            <button
                              type="button"
                              onClick={() => onApplyRecommendedHeightRanges(recommendedHeightRanges)}
                              className="cursor-pointer rounded-[2px] bg-primary px-1.5 py-0.5 text-[9px] font-semibold text-white transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-300"
                            >
                              {lang === 'vi' ? 'Áp dụng vùng Z & Cắt lại' : 'Apply Z-Bands'}
                            </button>
                          )}
                    </div>
                    {allRecommendedRangesApplied ? (
                      <div className="flex flex-wrap gap-1">
                        {appliedAiHeightRanges.map((ar) => (
                          <span
                            key={`${ar.minZ}-${ar.maxZ}`}
                            className="rounded border border-emerald-500/35 bg-studio-panel px-1.5 py-0.5 font-mono text-[8.5px] text-emerald-700 dark:text-emerald-300 tabular-nums"
                          >
                            Z {ar.minZ}–{ar.maxZ}mm · {String(ar.overrides.wall_loops ?? 7)}{' '}
                            {lang === 'vi' ? 'vỏ' : 'walls'}
                            {ar.overrides.layer_height != null
                              ? ` · ${String(ar.overrides.layer_height)}mm`
                              : ''}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {recommendedHeightRanges.map((hr) => (
                          <div
                            key={`${hr.minZMm}-${hr.maxZMm}`}
                            className="rounded border border-studio-border bg-studio-panel px-1.5 py-1 text-[9px]"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-mono font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                                Z {hr.minZMm}–{hr.maxZMm}mm
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onJumpToQualityLayer(Math.round((hr.startLayer + hr.endLayer) / 2))
                                }
                                className="cursor-pointer rounded bg-studio-elevated px-1 py-0.5 font-mono text-[8.5px] text-sky-700 dark:text-sky-300 hover:bg-studio-elevated"
                              >
                                L{hr.startLayer}–L{hr.endLayer}
                              </button>
                            </div>
                            <p className="mt-0.5 text-[8.5px] leading-snug text-studio-fg-muted">
                              {hr.reason}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Controlled Independent Refinement Strategies (Local Fine Z-Bands / Statue Reorient) */}
                {refinementStrategies.length > 0 && plateStlCount > 0 && onApplyRefinementStrategy && (
                  <div className="space-y-1 rounded border border-studio-border bg-studio-input p-1.5">
                    <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold text-studio-fg">
                      <span className="inline-flex items-center gap-1">
                        <SlidersHorizontal
                          className="h-3 w-3 shrink-0 text-sky-700 dark:text-sky-400"
                          aria-hidden="true"
                        />
                        {lang === 'vi'
                          ? 'Chiến lược làm mịn sâu (Có kiểm soát)'
                          : 'Controlled Deep Smoothing'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[8px] font-normal text-emerald-700 dark:text-emerald-300">
                        <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                        Safety Gate
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {refinementStrategies.map((st) => {
                        const isTilt = st.id === 'tilt_statue_reorient';
                        return (
                          <div
                            key={st.id}
                            className={cn(
                              'space-y-1 rounded border p-1.5',
                              st.applied
                                ? 'border-emerald-500/35 bg-emerald-500/10'
                                : 'border-studio-border bg-studio-panel',
                            )}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1">
                                  {isTilt ? (
                                    <RotateCw
                                      className="h-3 w-3 shrink-0 text-sky-700 dark:text-sky-400"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Layers
                                      className="h-3 w-3 shrink-0 text-sky-700 dark:text-sky-400"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className="text-[9.5px] font-semibold text-studio-fg">
                                    {st.title}
                                  </span>
                                  <span className="rounded bg-studio-surface px-1 py-px font-mono text-[8px] text-studio-fg-secondary tabular-nums">
                                    {st.estimatedTimeImpactLabel}
                                  </span>
                                </div>
                              </div>
                              {st.applied ? (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[8.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                                  {lang === 'vi' ? 'Đang bật' : 'Active'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => onApplyRefinementStrategy(st)}
                                  className="h-5 shrink-0 cursor-pointer rounded-[2px] bg-primary px-1.5 text-[8.5px] font-semibold text-white transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-300 disabled:opacity-40"
                                >
                                  {lang === 'vi' ? 'Áp dụng & Cắt lại' : 'Apply & Slice'}
                                </button>
                              )}
                            </div>

                            <p className="text-[8.5px] leading-snug text-studio-fg-muted">{st.summary}</p>

                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={cn(
                                  'rounded px-1 py-px text-[8px] font-medium',
                                  st.requiresSupportSwitch
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
                                )}
                              >
                                {st.badge}
                              </span>
                              {st.parameterPatches.map((p) => (
                                <span
                                  key={`${st.id}:${p.scope}:${p.key}`}
                                  className="rounded bg-studio-panel px-1 py-px font-mono text-[8px] text-studio-fg tabular-nums"
                                >
                                  {p.key}→
                                  <span className="text-emerald-700 dark:text-emerald-300">
                                    {String(p.to)}
                                    {p.unit ?? ''}
                                  </span>
                                </span>
                              ))}
                              {st.heightRanges.length > 0 && (
                                <span className="rounded bg-studio-panel px-1 py-px font-mono text-[8px] text-sky-700 dark:text-sky-300 tabular-nums">
                                  {st.heightRanges.map((hr) => `Z ${hr.minZMm}–${hr.maxZMm}mm`).join(', ')}
                                </span>
                              )}
                            </div>

                            <p className="text-[8px] leading-snug text-studio-fg-muted">{st.tradeoff}</p>

                            {(st.citations.length > 0 || (st.applied && isTilt) || st.applied) && (
                              <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
                                <div className="flex flex-wrap gap-1">
                                  {st.citations.map((c) =>
                                    onOpenKnowledgeEntry ? (
                                      <button
                                        key={c.entryId}
                                        type="button"
                                        onClick={() => onOpenKnowledgeEntry(c.entryId)}
                                        className="inline-flex max-w-[200px] cursor-pointer items-center gap-0.5 text-[8px] text-sky-700 dark:text-sky-300/90 hover:text-sky-800 dark:hover:text-sky-200 hover:underline"
                                      >
                                        <span className="truncate">
                                          {lang === 'vi' ? 'Theo:' : 'Ref:'} {c.title}
                                        </span>
                                        <ArrowUpRight className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                      </button>
                                    ) : (
                                      <span
                                        key={c.entryId}
                                        className="truncate text-[8px] text-studio-fg-muted"
                                      >
                                        {c.title}
                                      </span>
                                    ),
                                  )}
                                </div>
                                {st.applied && (
                                  <div className="flex items-center gap-1">
                                    {isTilt && st.transformIntent?.alternateAngleDeg != null && (
                                      <button
                                        type="button"
                                        disabled={actionBusy}
                                        onClick={() => onApplyRefinementStrategy(st, { flipDirection: true })}
                                        className="h-5 cursor-pointer rounded-[2px] border border-studio-border-strong bg-studio-surface px-1.5 text-[8px] font-medium text-studio-fg transition-colors hover:bg-studio-elevated disabled:opacity-40"
                                      >
                                        {lang === 'vi' ? 'Đổi chiều ±30°' : 'Flip ±30°'}
                                      </button>
                                    )}
                                    {hasPreOptimizeSnapshot && (
                                      <button
                                        type="button"
                                        disabled={actionBusy}
                                        onClick={() => onRestoreQualityBaseline(false)}
                                        className="h-5 cursor-pointer rounded-[2px] border border-studio-border-strong bg-studio-surface px-1.5 text-[8px] font-medium text-studio-fg transition-colors hover:bg-studio-elevated disabled:opacity-40"
                                      >
                                        {lang === 'vi' ? 'Hoàn tác' : 'Undo'}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* TIER 2: Verified Knowledge Patches (Individual or Batch Apply via Safety Gate) */}
                {knowledgePatches.length > 0 && (
                  <div className="space-y-1 rounded border border-emerald-500/35 bg-studio-input p-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {lang === 'vi'
                          ? `Gợi ý chuẩn xác thực (${knowledgePatches.length})`
                          : `Factory-Verified Patches (${knowledgePatches.length})`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onApplyQualityPatches(knowledgePatches, plateStlCount > 0)}
                        className="cursor-pointer rounded-[2px] bg-emerald-600 px-1.5 py-0.5 text-[9px] font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-300"
                      >
                        {lang === 'vi' ? 'Áp dụng tất cả' : 'Apply All'}
                      </button>
                    </div>
                    <div className="space-y-1">
                      {knowledgePatches.map((kp) => (
                        <div
                          key={`${kp.scope}:${kp.key}`}
                          className="flex items-center justify-between gap-1.5 rounded border border-studio-border bg-studio-panel px-1.5 py-1"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-1 font-mono text-[9px] tabular-nums">
                              <span className="font-sans font-medium text-studio-fg">{kp.label}:</span>
                              <span className="text-studio-fg-muted">{String(kp.from || '—')}</span>
                              <span className="text-studio-fg-muted">→</span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                {String(kp.to)}
                                {kp.unit ?? ''}
                              </span>
                            </div>
                            {kp.sourceTitle && (
                              <div className="mt-0.5">
                                {kp.sourceKnowledgeId && onOpenKnowledgeEntry ? (
                                  (() => {
                                    const srcId = kp.sourceKnowledgeId;
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => onOpenKnowledgeEntry(srcId)}
                                        className="inline-flex max-w-full cursor-pointer items-center gap-0.5 text-[8.5px] text-sky-700 dark:text-sky-300/90 hover:text-sky-800 dark:hover:text-sky-200 hover:underline"
                                      >
                                        <span className="truncate">
                                          {lang === 'vi' ? 'Theo:' : 'Source:'} {kp.sourceTitle}
                                        </span>
                                        <ArrowUpRight className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                      </button>
                                    );
                                  })()
                                ) : (
                                  <span className="block truncate text-[8.5px] text-studio-fg-muted">
                                    {lang === 'vi' ? 'Theo:' : 'Source:'} {kp.sourceTitle}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onApplyQualityPatches([kp], plateStlCount > 0)}
                            className="h-5 shrink-0 cursor-pointer rounded-[2px] border border-emerald-500/40 bg-emerald-500/15 px-1.5 text-[8.5px] font-medium text-emerald-700 dark:text-emerald-200 transition-colors hover:bg-emerald-500/30 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-300"
                          >
                            {lang === 'vi' ? 'Áp dụng' : 'Apply'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Combined Optimization Actions ("Cải thiện tổng") */}
                {(qualityReport.balancedPatches.length > 0 ||
                  qualityReport.ultraFinePatches.length > 0 ||
                  qualityReport.glossyPatches.length > 0) &&
                  plateStlCount > 0 && (
                    <div className="space-y-1">
                      {knowledgePatches.length > 0 && (
                        <div className="text-[8.5px] text-studio-fg-muted">
                          {lang === 'vi'
                            ? `Cải thiện tổng (đã ghép +${knowledgePatches.length} thông số chuẩn xác thực qua Safety Gate):`
                            : `Combined Auto-Fix (includes +${knowledgePatches.length} verified knowledge patches):`}
                        </div>
                      )}
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onApplyQualityPatches(
                              qualityReport.balancedPatches,
                              true,
                              recommendedHeightRanges,
                            )
                          }
                          title={
                            lang === 'vi'
                              ? 'Giữ nhanh 0.20mm + 3 vỏ toàn thân + gộp Infill + tự gắn 7 vỏ cục bộ đúng vùng dốc Z + tri thức xác thực'
                              : 'Fast 0.20mm + 3 global walls + combine infill + targeted 7-wall Z-bands + verified knowledge'
                          }
                          className="flex h-7 cursor-pointer items-center justify-center gap-1 rounded-[3px] bg-emerald-600 px-1 text-[9.5px] font-semibold text-white transition-colors hover:bg-emerald-500"
                        >
                          <Sparkles className="h-3 w-3 shrink-0" />
                          <span className="truncate">{lang === 'vi' ? 'Nhanh & Mịn' : 'Fast'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onApplyQualityPatches(
                              qualityReport.ultraFinePatches,
                              true,
                              recommendedHeightRanges,
                            )
                          }
                          title={
                            lang === 'vi'
                              ? 'Hạ xuống bậc Z chuẩn (0.16 / 0.12mm) + 4 vỏ toàn thân + 7 vỏ cục bộ vùng dốc Z + gộp Infill'
                              : 'Official Z-step (0.16 / 0.12mm) + 4 global walls + targeted 7-wall Z-bands + combine infill'
                          }
                          className="flex h-7 cursor-pointer items-center justify-center gap-1 rounded-[3px] border border-studio-border-strong bg-studio-surface px-1 text-[9.5px] font-medium text-studio-fg transition-colors hover:bg-studio-elevated"
                        >
                          <Gauge className="h-3 w-3 shrink-0 text-sky-700 dark:text-sky-400" />
                          <span className="truncate">{lang === 'vi' ? 'Mịn 0.16' : 'Fine 0.16'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onApplyQualityPatches(qualityReport.glossyPatches, true, recommendedHeightRanges)
                          }
                          title={
                            lang === 'vi'
                              ? 'Chế độ Nhựa Bóng & Sáng: 0.08/0.12mm, vỏ ngoài 60mm/s, 4 vỏ + 7 vỏ cục bộ vùng dốc Z, Jerk 9'
                              : 'Glossy & Bright Display: 0.08/0.12mm, 60mm/s outer wall, 4 walls + targeted 7-wall Z-bands, Jerk 9'
                          }
                          className="flex h-7 cursor-pointer items-center justify-center gap-1 rounded-[3px] border border-amber-500/40 bg-amber-500/15 px-1 text-[9.5px] font-semibold text-amber-700 dark:text-amber-200 transition-colors hover:bg-amber-500/25"
                        >
                          <Sparkles className="h-3 w-3 shrink-0 text-amber-700 dark:text-amber-300" />
                          <span className="truncate">{lang === 'vi' ? 'Bóng & Sáng' : 'Glossy'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                {/* Undo / Reset Baseline */}
                {plateStlCount > 0 && (hasPreOptimizeSnapshot || qualityReport.issues.length === 0) && (
                  <div className="flex gap-1.5">
                    {hasPreOptimizeSnapshot && (
                      <button
                        type="button"
                        onClick={() => onRestoreQualityBaseline(false)}
                        className="flex h-6 flex-1 cursor-pointer items-center justify-center gap-1 rounded-[3px] border border-studio-border-strong bg-studio-surface px-1.5 text-[9.5px] text-studio-fg hover:bg-studio-elevated"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        {lang === 'vi' ? 'Hoàn tác tối ưu' : 'Undo Auto-Fix'}
                      </button>
                    )}
                    {qualityReport.issues.length === 0 && (
                      <button
                        type="button"
                        onClick={() => onRestoreQualityBaseline(true)}
                        className="flex h-6 flex-1 cursor-pointer items-center justify-center gap-1 rounded-[3px] border border-studio-border-strong bg-studio-surface px-1.5 text-[9.5px] text-studio-fg-secondary hover:bg-studio-elevated hover:text-studio-fg"
                      >
                        <RefreshCw className="h-2.5 w-2.5" />
                        {lang === 'vi' ? 'Về mặc định Preset' : 'Reset to Preset'}
                      </button>
                    )}
                  </div>
                )}

                {/* TIER 3: Actual QC-PASS Reference Print Comparison */}
                {(referencePrints.length > 0 || qualityEnriched) && (
                  <div className="space-y-1 rounded border border-studio-border bg-studio-input p-1.5">
                    <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold text-studio-fg">
                      <span className="inline-flex items-center gap-1">
                        <Database
                          className="h-3 w-3 shrink-0 text-sky-700 dark:text-sky-400"
                          aria-hidden="true"
                        />
                        {lang === 'vi' ? 'Đối chiếu mẫu thực tế đã QC Đạt' : 'QC-PASS Reference Prints'}
                      </span>
                      {qualityReport.knowledgeContext && (
                        <span className="font-mono text-[8.5px] uppercase text-studio-fg-muted">
                          {qualityReport.knowledgeContext.model} ·{' '}
                          {qualityReport.knowledgeContext.materialCode}
                        </span>
                      )}
                    </div>

                    {referencePrints.length === 0 ? (
                      <div className="text-[9px] text-studio-fg-muted">
                        {lang === 'vi'
                          ? 'Chưa có mẫu QC Đạt cho đúng máy & nhựa này trong Kho Dataset.'
                          : 'No QC-PASS reference sample recorded yet for this exact machine & material.'}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {referencePrints.map((ref) => {
                          const nozzleDelta = formatDelta(ref.deltas.nozzleTempDeltaC, '°C');
                          const bedDelta = formatDelta(ref.deltas.bedTempDeltaC, '°C');
                          const speedDelta = formatDelta(ref.deltas.outerWallSpeedDeltaMmS, 'mm/s');
                          const lhDelta = formatDelta(ref.deltas.layerHeightDeltaMm, 'mm');
                          return (
                            <div
                              key={ref.sampleId}
                              className="space-y-1 rounded border border-studio-border bg-studio-panel p-1.5"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="truncate font-medium text-studio-fg" title={ref.title}>
                                  {ref.title}
                                </span>
                                <span className="shrink-0 rounded bg-emerald-500/15 px-1 py-px text-[8px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  {lang === 'vi' ? 'QC Đạt' : 'PASS'}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[8.5px] tabular-nums">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-sans text-studio-fg-muted">
                                    {lang === 'vi' ? 'Nhiệt vòi' : 'Nozzle'}
                                  </span>
                                  <span className="text-studio-fg">
                                    {ref.nozzleTempC != null ? `${ref.nozzleTempC}°C` : '—'}
                                    {nozzleDelta && (
                                      <span className={cn('ml-1', nozzleDelta.cls)}>
                                        ({nozzleDelta.text})
                                      </span>
                                    )}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-sans text-studio-fg-muted">
                                    {lang === 'vi' ? 'Nhiệt bàn' : 'Bed'}
                                  </span>
                                  <span className="text-studio-fg">
                                    {ref.bedTempC != null ? `${ref.bedTempC}°C` : '—'}
                                    {bedDelta && (
                                      <span className={cn('ml-1', bedDelta.cls)}>({bedDelta.text})</span>
                                    )}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-sans text-studio-fg-muted">
                                    {lang === 'vi' ? 'Vỏ ngoài' : 'Outer'}
                                  </span>
                                  <span className="text-studio-fg">
                                    {ref.outerWallSpeedMmS != null ? `${ref.outerWallSpeedMmS}mm/s` : '—'}
                                    {speedDelta && (
                                      <span className={cn('ml-1', speedDelta.cls)}>({speedDelta.text})</span>
                                    )}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-sans text-studio-fg-muted">
                                    {lang === 'vi' ? 'Lớp' : 'Layer'}
                                  </span>
                                  <span className="text-studio-fg">
                                    {ref.layerHeightMm != null ? `${ref.layerHeightMm}mm` : '—'}
                                    {lhDelta && (
                                      <span className={cn('ml-1', lhDelta.cls)}>({lhDelta.text})</span>
                                    )}
                                  </span>
                                </div>
                              </div>
                              {ref.keyNote && (
                                <p className="line-clamp-2 text-[8.5px] leading-snug text-studio-fg-muted">
                                  {ref.keyNote}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* TIER 2 (Read-Only): Related Community Knowledge References */}
                {relatedReferences.length > 0 && (
                  <div className="space-y-1 rounded border border-studio-border bg-studio-input p-1.5">
                    <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold text-studio-fg">
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3 w-3 shrink-0 text-studio-fg-muted" aria-hidden="true" />
                        {lang === 'vi' ? 'Tham khảo liên quan' : 'Related References'}
                      </span>
                      <span className="text-[8px] font-normal text-studio-fg-muted">
                        {lang === 'vi' ? 'Cộng đồng · Không tự ghi đè' : 'Community · Read-only'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {relatedReferences.map((ref) => (
                        <button
                          key={ref.id}
                          type="button"
                          disabled={!onOpenKnowledgeEntry}
                          onClick={() => onOpenKnowledgeEntry?.(ref.id)}
                          className="flex w-full cursor-pointer items-start justify-between gap-1.5 rounded border border-studio-border bg-studio-panel px-1.5 py-1 text-left transition-colors hover:bg-studio-elevated disabled:cursor-default"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[9.5px] font-medium text-studio-fg">
                              {ref.title}
                            </div>
                            <div className="truncate text-[8.5px] text-studio-fg-muted">
                              {ref.matchReason}
                              {ref.summary ? ` · ${ref.summary}` : ''}
                            </div>
                          </div>
                          {onOpenKnowledgeEntry && (
                            <ArrowUpRight
                              className="mt-0.5 h-3 w-3 shrink-0 text-studio-fg-muted"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* OEM Slicing Result Panel (1:1 with BambuStudio / ElegooSlicer / Anycubic Slicer Next / Orca-Flashforge) */}
        {!previewHudCollapsed && (
          <>
            <div className="mt-2 rounded-[4px] border border-studio-border-strong bg-studio-surface/90 p-2 text-[10.5px] tabular-nums">
              <button
                type="button"
                onClick={() => setResultExpanded((v) => !v)}
                className="flex w-full items-center justify-between text-left cursor-pointer"
              >
                <span className="font-semibold text-studio-fg">
                  {bi('Kết quả cắt lớp (Slicing Result)', 'Slicing Result')}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-primary">
                  {slicingSummary.estimatedSec > 0 ? formatSec(slicingSummary.estimatedSec) : '—'}
                  {resultExpanded ? (
                    <ChevronUp className="h-3 w-3 text-studio-fg-muted" />
                  ) : (
                    <ChevronDown className="h-3 w-3 text-studio-fg-muted" />
                  )}
                </span>
              </button>

              {resultExpanded && (
                <div className="mt-1.5 space-y-2 border-t border-studio-border pt-1.5">
                  {/* 2x2 Key Metrics Grid */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="rounded bg-studio-panel px-2 py-1">
                      <div className="flex items-center gap-1 text-[9.5px] text-studio-fg-muted">
                        <Clock className="h-2.5 w-2.5 text-primary" />
                        {bi('Tổng thời gian', 'Total Time')}
                      </div>
                      <div className="font-mono text-[11.5px] font-bold text-primary">
                        {slicingSummary.estimatedSec > 0 ? formatSec(slicingSummary.estimatedSec) : '—'}
                      </div>
                      {slicingSummary.firstLayerSec ? (
                        <div className="text-[9px] text-studio-fg-muted">
                          {bi('Lớp 1:', '1st layer:')} {formatSec(slicingSummary.firstLayerSec)}
                        </div>
                      ) : null}
                    </div>

                    <div className="rounded bg-studio-panel px-2 py-1">
                      <div className="flex items-center gap-1 text-[9.5px] text-studio-fg-muted">
                        <Weight className="h-2.5 w-2.5 text-emerald-500" />
                        {bi('Tổng nhựa', 'Total Filament')}
                      </div>
                      <div className="font-mono text-[11.5px] font-bold text-studio-fg">
                        {slicingSummary.totalGrams.toFixed(1)}g
                      </div>
                      <div className="text-[9px] text-studio-fg-muted">
                        {slicingSummary.totalMeters.toFixed(2)}m · {slicingSummary.totalVolumeCm3.toFixed(1)}cm³
                      </div>
                    </div>

                    <div className="rounded bg-studio-panel px-2 py-1">
                      <div className="flex items-center gap-1 text-[9.5px] text-studio-fg-muted">
                        <Coins className="h-2.5 w-2.5 text-amber-500" />
                        {bi('Chi phí nhựa', 'Est. Cost')}
                      </div>
                      <div className="font-mono text-[11px] font-semibold text-studio-fg">
                        {slicingSummary.estimatedCostVnd.toLocaleString('vi-VN')}đ
                      </div>
                      <div className="text-[9px] text-studio-fg-muted">
                        ~${slicingSummary.estimatedCostUsd.toFixed(2)}
                        {slicingSummary.wasteRatioPct > 0
                          ? ` · ${bi('Hao phí', 'Waste')} ${slicingSummary.wasteRatioPct}%`
                          : ''}
                      </div>
                    </div>

                    <div className="rounded bg-studio-panel px-2 py-1">
                      <div className="flex items-center gap-1 text-[9.5px] text-studio-fg-muted">
                        <Layers className="h-2.5 w-2.5 text-sky-500" />
                        {bi('Lớp / Chiều cao', 'Layers / Z')}
                      </div>
                      <div className="font-mono text-[11px] font-semibold text-studio-fg">
                        {previewLayer}/{slicingSummary.totalLayers}
                      </div>
                      <div className="text-[9px] text-studio-fg-muted">
                        Z {(gcodeParsed.layerZ?.[previewLayer - 1] ?? 0).toFixed(1)} / {slicingSummary.maxZMm}mm
                      </div>
                    </div>
                  </div>

                  {/* Per-Filament Breakdown Table (Model / Support / Flushed / Tower / Total) */}
                  <div className="overflow-x-auto rounded border border-studio-border bg-studio-panel/70">
                    <table className="w-full text-[9.5px] font-mono">
                      <thead>
                        <tr className="border-b border-studio-border text-studio-fg-muted">
                          <th className="px-1.5 py-1 text-left font-sans font-semibold">
                            {bi('Nhựa', 'Spool')}
                          </th>
                          <th className="px-1 py-1 text-right font-sans font-semibold">Model</th>
                          {slicingSummary.hasSupport && (
                            <th className="px-1 py-1 text-right font-sans font-semibold">Sup</th>
                          )}
                          {slicingSummary.hasFlushed && (
                            <th className="px-1 py-1 text-right font-sans font-semibold">Flush</th>
                          )}
                          {slicingSummary.hasTower && (
                            <th className="px-1 py-1 text-right font-sans font-semibold">Tower</th>
                          )}
                          <th className="px-1.5 py-1 text-right font-sans font-semibold">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {slicingSummary.filaments.map((f) => (
                          <tr key={f.toolId} className="border-b border-studio-border/50 last:border-b-0">
                            <td className="px-1.5 py-1 font-sans">
                              <span className="inline-flex items-center gap-1 text-studio-fg">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full border border-studio-border-strong"
                                  style={{ backgroundColor: f.colorHex }}
                                />
                                #{f.toolId + 1} {f.material}
                              </span>
                            </td>
                            <td className="px-1 py-1 text-right text-studio-fg-secondary">
                              {f.modelGrams.toFixed(1)}g
                            </td>
                            {slicingSummary.hasSupport && (
                              <td className="px-1 py-1 text-right text-emerald-600 dark:text-emerald-400">
                                {f.supportGrams.toFixed(1)}g
                              </td>
                            )}
                            {slicingSummary.hasFlushed && (
                              <td className="px-1 py-1 text-right text-amber-600 dark:text-amber-400">
                                {f.flushedGrams.toFixed(1)}g
                              </td>
                            )}
                            {slicingSummary.hasTower && (
                              <td className="px-1 py-1 text-right text-sky-600 dark:text-sky-400">
                                {f.towerGrams.toFixed(1)}g
                              </td>
                            )}
                            <td className="px-1.5 py-1 text-right font-semibold text-studio-fg">
                              {f.totalGrams.toFixed(1)}g
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Print Telemetry Bar (Temps, Max Speed, Peak Flow, Toolchanges) */}
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded bg-studio-panel px-2 py-1 text-[9.5px] text-studio-fg-secondary">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Flame className="h-2.5 w-2.5 text-orange-500" />
                      {slicingSummary.nozzleTempC ? `${slicingSummary.nozzleTempC}°C` : '—'}
                      {slicingSummary.bedTempC ? ` / Bed ${slicingSummary.bedTempC}°C` : ''}
                      {slicingSummary.chamberTempC ? ` / Ch ${slicingSummary.chamberTempC}°C` : ''}
                    </span>
                    <span className="font-mono">
                      {slicingSummary.maxSpeedMmS > 0 ? `${slicingSummary.maxSpeedMmS} mm/s` : ''}
                      {slicingSummary.maxFlowMm3S > 0 ? ` · ${slicingSummary.maxFlowMm3S} mm³/s` : ''}
                    </span>
                    {slicingSummary.toolchangeCount > 0 && (
                      <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400">
                        {bi('Đổi màu:', 'Changes:')} {slicingSummary.toolchangeCount}
                      </span>
                    )}
                  </div>

                  {gcodeParsed.truncated && (
                    <div className="text-[9.5px] leading-tight text-studio-fg-muted">
                      {lang === 'vi'
                        ? 'Xem trước đã gộp vi-đoạn để mượt GPU (đủ 100% lớp & G-code gốc giữ nguyên).'
                        : 'Preview coalesced micro-segments for smooth GPU rendering (100% layers & raw G-code intact).'}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-studio-border-strong pt-2">
              <button
                type="button"
                onClick={onDownloadGcode}
                className="inline-flex h-7 items-center justify-center gap-1 rounded-[3px] border border-studio-border-strong bg-studio-elevated text-[10px] text-studio-fg hover:bg-studio-elevated cursor-pointer"
              >
                <Download className="h-3 w-3" /> Export
              </button>
              <button
                type="button"
                onClick={onToggleGcodeInspector}
                className={cn(
                  'inline-flex h-7 items-center justify-center gap-1 rounded-[3px] border text-[10px] cursor-pointer',
                  gcodeInspectorOpen
                    ? 'border-primary bg-primary/18 text-primary'
                    : 'border-studio-border-strong bg-studio-elevated text-studio-fg hover:bg-studio-elevated',
                )}
              >
                <Code2 className="h-3 w-3" /> G-code
              </button>
              <button
                type="button"
                disabled={actionBusy || (sliceJob?.result != null && !sliceJob.result.validation.safe)}
                onClick={onQueueSliced}
                className="inline-flex h-7 items-center justify-center gap-1 rounded-[3px] bg-primary text-[10px] font-medium text-white hover:brightness-110 disabled:opacity-40 cursor-pointer"
              >
                <CheckCircle2 className="h-3 w-3" /> Queue
              </button>
            </div>
          </>
        )}
      </div>

      {/* Floating G-code Line Inspector Drawer */}
      {gcodeInspectorOpen && slicedGcode && (
        <div className="absolute top-3 left-3 z-10 flex max-h-[60%] w-[360px] flex-col rounded-[4px] border border-studio-border-strong bg-studio-panel/95 shadow-2xl">
          <div className="flex items-center justify-between border-b border-studio-border-strong bg-studio-surface px-2.5 py-1.5 text-[11px]">
            <span className="font-semibold text-studio-fg">G-code Inspector · Layer {previewLayer}</span>
            <button
              type="button"
              onClick={onCloseGcodeInspector}
              aria-label={bi('Đóng trình xem G-code', 'Close G-code Inspector')}
              className="text-studio-fg-secondary hover:text-studio-fg cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <pre className="flex-1 overflow-auto p-2 font-mono text-[10px] leading-relaxed text-studio-fg">
            {activeLayerGcodeSnippet || '; No G-code lines for this layer'}
          </pre>
        </div>
      )}
    </>
  );
}
