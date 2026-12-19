import type { GcodeParseResult } from './plate-parser';
import type { ProjectFilament, SliceJobRecord } from '@/types';

export interface SlicingFilamentBreakdownRow {
  toolId: number;
  material: string;
  colorHex: string;
  modelGrams: number;
  modelMeters: number;
  supportGrams: number;
  supportMeters: number;
  flushedGrams: number;
  flushedMeters: number;
  towerGrams: number;
  towerMeters: number;
  totalGrams: number;
  totalMeters: number;
  costVnd: number;
}

export interface SlicingResultSummary {
  totalGrams: number;
  totalMeters: number;
  totalVolumeCm3: number;
  modelGrams: number;
  supportGrams: number;
  flushedGrams: number;
  towerGrams: number;
  wasteRatioPct: number;
  estimatedSec: number;
  firstLayerSec: number | null;
  prepareSec: number;
  totalLayers: number;
  maxZMm: number;
  toolchangeCount: number;
  nozzleTempC: number | null;
  bedTempC: number | null;
  chamberTempC: number | null;
  maxSpeedMmS: number;
  maxFlowMm3S: number;
  estimatedCostVnd: number;
  estimatedCostUsd: number;
  filaments: SlicingFilamentBreakdownRow[];
  hasSupport: boolean;
  hasFlushed: boolean;
  hasTower: boolean;
}

function parseDurationToSec(raw: string): number {
  let total = 0;
  const d = raw.match(/(\d+)\s*d/i);
  const h = raw.match(/(\d+)\s*h/i);
  const m = raw.match(/(\d+)\s*m(?!m)/i);
  const s = raw.match(/(\d+)\s*s/i);
  if (d) total += Number(d[1]) * 86400;
  if (h) total += Number(h[1]) * 3600;
  if (m) total += Number(m[1]) * 60;
  if (s) total += Number(s[1]);
  return total;
}

function parseNumberList(raw: string | undefined): number[] {
  if (!raw) return [];
  return raw
    .split(/[,\s;]+/)
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n));
}

const DEFAULT_COST_PER_KG_VND: Record<string, number> = {
  PLA: 260_000,
  PETG: 290_000,
  ABS: 310_000,
  ASA: 360_000,
  TPU: 420_000,
  PA: 850_000,
  PC: 680_000,
};

const VND_PER_USD = 25_400;

/**
 * Extracts a complete OEM Slicing Result breakdown (matching BambuStudio / ElegooSlicer /
 * Anycubic Slicer Next / Orca-Flashforge `GCodeViewer` Slicing Result panel) from the sliced
 * G-code text, parsed preview stats, and backend SliceJobRecord.
 */
export function buildSlicingResultSummary(opts: {
  gcodeText?: string | null;
  gcodeParsed: GcodeParseResult;
  sliceJob: SliceJobRecord | null;
  projectFilaments: ProjectFilament[];
  defaultMaterialCode: string;
}): SlicingResultSummary {
  const { gcodeText, gcodeParsed, sliceJob, projectFilaments, defaultMaterialCode } = opts;

  // Only scan the header (~12KB) + footer (~28KB) of G-code so even 80MB G-code parses in < 1ms!
  let metaText = '';
  if (gcodeText && gcodeText.length > 0) {
    if (gcodeText.length <= 45_000) {
      metaText = gcodeText;
    } else {
      metaText = `${gcodeText.slice(0, 14_000)}\n${gcodeText.slice(-30_000)}`;
    }
  }

  const pickLine = (re: RegExp): string | undefined => metaText.match(re)?.[1]?.trim();

  const gramsList = parseNumberList(pickLine(/;\s*filament used \[g\]\s*=\s*([^\r\n]+)/i));
  const mmList = parseNumberList(pickLine(/;\s*filament used \[mm\]\s*=\s*([^\r\n]+)/i));
  const cm3List = parseNumberList(pickLine(/;\s*filament used \[cm3\]\s*=\s*([^\r\n]+)/i));
  const flushGramsList = parseNumberList(
    pickLine(/;\s*(?:flushed_filament|filament_flushed|flush_filament)\s*\[g\]\s*=\s*([^\r\n]+)/i),
  );
  const totalGramsHeader = Number(pickLine(/;\s*total filament used \[g\]\s*=\s*([\d.]+)/i)) || 0;
  const totalCostUsdHeader = Number(pickLine(/;\s*total filament cost\s*=\s*([\d.]+)/i)) || 0;

  const estNormalStr = pickLine(/;\s*estimated printing time \(normal mode\)\s*=\s*([^\r\n]+)/i);
  const estFirstStr = pickLine(
    /;\s*estimated first layer printing time \(normal mode\)\s*=\s*([^\r\n]+)/i,
  );
  const nozzleTempHeader =
    Number(pickLine(/;\s*nozzle_temperature\s*=\s*([\d.]+)/i)) ||
    Number(pickLine(/M10[49]\s+(?:T\d+\s+)?S(\d+(?:\.\d+)?)/i)) ||
    (gcodeParsed.metricRanges.tempC.max > 0 ? gcodeParsed.metricRanges.tempC.max : 0);
  const bedTempHeader =
    Number(pickLine(/;\s*(?:bed_temperature|hot_plate_temp|textured_plate_temp)\s*=\s*([\d.]+)/i)) ||
    Number(pickLine(/M1[49]0\s+S(\d+(?:\.\d+)?)/i)) ||
    0;
  const chamberTempHeader =
    Number(pickLine(/;\s*chamber_temperature\s*=\s*([\d.]+)/i)) ||
    Number(pickLine(/M141\s+S(\d+(?:\.\d+)?)/i)) ||
    0;

  // Extract Support & Prime Tower grams/meters from parsed G-code featureStats
  let supportGrams = 0;
  let supportMeters = 0;
  let towerGrams = 0;
  let towerMeters = 0;
  let parsedTotalGrams = 0;
  let parsedTotalMeters = 0;

  for (const feat of gcodeParsed.featureStats) {
    parsedTotalGrams += feat.filamentGrams;
    parsedTotalMeters += feat.filamentMeters;
    const lbl = feat.label.toLowerCase();
    if (lbl.includes('support')) {
      supportGrams += feat.filamentGrams;
      supportMeters += feat.filamentMeters;
    } else if (lbl.includes('tower') || lbl.includes('wipe') || lbl.includes('prime')) {
      towerGrams += feat.filamentGrams;
      towerMeters += feat.filamentMeters;
    }
  }

  const toolchangeCount =
    sliceJob?.result?.toolchangeCount ??
    (Number(pickLine(/;\s*total_toolchanges\s*=\s*(\d+)/i)) || 0);

  // Build per-filament rows (matching OEM Filament / Model / Support / Flushed / Tower / Total columns)
  const usageRows =
    gcodeParsed.filamentUsage && gcodeParsed.filamentUsage.length > 0
      ? gcodeParsed.filamentUsage
      : gramsList.length > 0
        ? gramsList.map((g, idx) => ({
            toolId: idx,
            filamentGrams: g,
            filamentMeters: (mmList[idx] ?? g * 335) / 1000,
          }))
        : [
            {
              toolId: 0,
              filamentGrams: sliceJob?.result?.filamentGrams ?? totalGramsHeader ?? parsedTotalGrams,
              filamentMeters: sliceJob?.result?.filamentMeters ?? parsedTotalMeters,
            },
          ];

  const rawTotalGrams =
    usageRows.reduce((acc, u) => acc + u.filamentGrams, 0) ||
    sliceJob?.result?.filamentGrams ||
    totalGramsHeader ||
    parsedTotalGrams;

  const totalFlushedGramsFromHeader = flushGramsList.reduce((a, b) => a + b, 0);
  // If multi-color toolchanges exist without explicit flush comment, estimate ~0.65g per change
  const inferredFlushedGrams =
    totalFlushedGramsFromHeader > 0
      ? totalFlushedGramsFromHeader
      : toolchangeCount > 0 && usageRows.length > 1
        ? Number((toolchangeCount * 0.65).toFixed(2))
        : 0;

  const filaments: SlicingFilamentBreakdownRow[] = usageRows.map((u, idx) => {
    const pf = projectFilaments[u.toolId];
    const material = pf?.material || defaultMaterialCode || 'PLA';
    const colorHex = pf?.colorHex || '#3b82f6';
    const share = rawTotalGrams > 0 ? u.filamentGrams / rawTotalGrams : idx === 0 ? 1 : 0;

    const fSupportG = Number((supportGrams * share).toFixed(2));
    const fSupportM = Number((supportMeters * share).toFixed(2));
    const fTowerG = Number((towerGrams * share).toFixed(2));
    const fTowerM = Number((towerMeters * share).toFixed(2));
    const fFlushG =
      flushGramsList[u.toolId] !== undefined
        ? Number(flushGramsList[u.toolId].toFixed(2))
        : Number((inferredFlushedGrams * share).toFixed(2));
    const fFlushM = Number((fFlushG * 0.335).toFixed(2));

    const fTotalG = Number((u.filamentGrams + (totalFlushedGramsFromHeader > 0 ? 0 : fFlushG)).toFixed(2));
    const fTotalM = Number((u.filamentMeters + (totalFlushedGramsFromHeader > 0 ? 0 : fFlushM)).toFixed(2));
    const fModelG = Number(Math.max(0, fTotalG - fSupportG - fTowerG - fFlushG).toFixed(2));
    const fModelM = Number(Math.max(0, fTotalM - fSupportM - fTowerM - fFlushM).toFixed(2));

    const matKey = Object.keys(DEFAULT_COST_PER_KG_VND).find((k) => material.toUpperCase().includes(k)) ?? 'PLA';
    const costPerKg = DEFAULT_COST_PER_KG_VND[matKey] ?? 260_000;
    const costVnd = Math.round((fTotalG / 1000) * costPerKg);

    return {
      toolId: u.toolId,
      material,
      colorHex,
      modelGrams: fModelG,
      modelMeters: fModelM,
      supportGrams: fSupportG,
      supportMeters: fSupportM,
      flushedGrams: fFlushG,
      flushedMeters: fFlushM,
      towerGrams: fTowerG,
      towerMeters: fTowerM,
      totalGrams: fTotalG,
      totalMeters: fTotalM,
      costVnd,
    };
  });

  const totalGrams = Number(filaments.reduce((a, r) => a + r.totalGrams, 0).toFixed(2));
  const totalMeters = Number(filaments.reduce((a, r) => a + r.totalMeters, 0).toFixed(2));
  const modelGrams = Number(filaments.reduce((a, r) => a + r.modelGrams, 0).toFixed(2));
  const flushedGrams = Number(filaments.reduce((a, r) => a + r.flushedGrams, 0).toFixed(2));
  const totalVolumeCm3 =
    cm3List.length > 0
      ? Number(cm3List.reduce((a, b) => a + b, 0).toFixed(2))
      : Number((totalGrams / 1.24).toFixed(2));

  const wasteGrams = supportGrams + flushedGrams + towerGrams;
  const wasteRatioPct = totalGrams > 0 ? Number(((wasteGrams / totalGrams) * 100).toFixed(1)) : 0;

  const estimatedSec =
    sliceJob?.result?.estimatedSec ??
    (estNormalStr ? parseDurationToSec(estNormalStr) : 0) ??
    0;
  const firstLayerSec = estFirstStr ? parseDurationToSec(estFirstStr) : null;
  const prepareSec = estimatedSec > 0 ? Math.min(360, 210 + (bedTempHeader > 70 ? 90 : 0)) : 0;

  const estimatedCostVnd = filaments.reduce((a, r) => a + r.costVnd, 0);
  const estimatedCostUsd =
    totalCostUsdHeader > 0
      ? Number(totalCostUsdHeader.toFixed(2))
      : Number((estimatedCostVnd / VND_PER_USD).toFixed(2));

  const totalLayers = gcodeParsed.layers.length;
  const maxZMm = Number((gcodeParsed.layerZ?.[totalLayers - 1] ?? 0).toFixed(2));

  return {
    totalGrams,
    totalMeters,
    totalVolumeCm3,
    modelGrams,
    supportGrams: Number(supportGrams.toFixed(2)),
    flushedGrams: Number(flushedGrams.toFixed(2)),
    towerGrams: Number(towerGrams.toFixed(2)),
    wasteRatioPct,
    estimatedSec,
    firstLayerSec,
    prepareSec,
    totalLayers,
    maxZMm,
    toolchangeCount,
    nozzleTempC: nozzleTempHeader > 0 ? Math.round(nozzleTempHeader) : null,
    bedTempC: bedTempHeader > 0 ? Math.round(bedTempHeader) : null,
    chamberTempC: chamberTempHeader > 0 ? Math.round(chamberTempHeader) : null,
    maxSpeedMmS: Math.round(gcodeParsed.speedRangeMmS.max || 0),
    maxFlowMm3S: Number((gcodeParsed.metricRanges.flowMm3S.max || 0).toFixed(1)),
    estimatedCostVnd,
    estimatedCostUsd,
    filaments,
    hasSupport: supportGrams > 0.01,
    hasFlushed: flushedGrams > 0.01,
    hasTower: towerGrams > 0.01,
  };
}
