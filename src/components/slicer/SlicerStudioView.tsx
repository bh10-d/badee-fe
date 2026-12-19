import {
  ExternalLink,
  FolderDown,
  Pencil,
  RotateCcw,
  Ruler,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/api';
import { DatasetKnowledgeReaderDrawer } from '@/components/dataset/DatasetKnowledgeReaderDrawer';
import { FlushVolumesModal } from '@/components/slicer/modals/FlushVolumesModal';
import { computeAutoFlushMatrix } from '@/components/slicer/modals/flush-matrix.util';
import { HeightRangeModal } from '@/components/slicer/modals/HeightRangeModal';
import { MeshBooleanModal } from '@/components/slicer/modals/MeshBooleanModal';
import { PrintMappingModal } from '@/components/slicer/modals/PrintMappingModal';
import { type ProfileModalTab, ProfileShareModal } from '@/components/slicer/modals/ProfileShareModal';
import { SlicerPresetModal } from '@/components/slicer/modals/SlicerPresetModal';
import { PaintToolHud } from '@/components/slicer/PaintToolHud';
import { SlicerCalibrationView } from '@/components/slicer/SlicerCalibrationView';
import {
  isParamModified,
  type ParamMap,
  type ParamValue,
  SlicerSchemaPanel,
} from '@/components/slicer/SlicerSchemaPanel';
import { SlicerBottomScrubber } from '@/components/slicer/studio/SlicerBottomScrubber';
import { SlicerHistoryDrawer } from '@/components/slicer/studio/SlicerHistoryDrawer';
import { SlicerJointCutPanel } from '@/components/slicer/studio/SlicerJointCutPanel';
import { SlicerObjectsTree } from '@/components/slicer/studio/SlicerObjectsTree';
import { SlicerPlateQuickDock } from '@/components/slicer/studio/SlicerPlateQuickDock';
import { SlicerPlatesView } from '@/components/slicer/studio/SlicerPlatesView';
import { SlicerPreviewHud } from '@/components/slicer/studio/SlicerPreviewHud';
import { SlicerProjectFilamentsBar } from '@/components/slicer/studio/SlicerProjectFilamentsBar';
import { SlicerTopBar } from '@/components/slicer/studio/SlicerTopBar';
import { SlicerViewportToolbar } from '@/components/slicer/studio/SlicerViewportToolbar';
import {
  arrayBufferToBase64,
  BED_SURFACE_TO_TYPE,
  boolVal,
  derivePatchedSlicerSettings,
  formatSec,
  getBrandPresetPack,
  inferMaterialCode,
  type LoadedStl,
  MODEL_COLORS,
  numVal,
  QUICK_SPOOLS,
  resolveDefaultBrandPresets,
  resolveQuickSpoolPresetName,
  type SceneUndoSnapshot,
  SLICER_PRESETS,
  SLICER_SCHEMA,
  sanitizeParamMap,
} from '@/components/slicer/studio/slicer-studio.helpers';
import type {
  CameraPreset,
  GizmoTool,
  MeasureResult,
  ObjectTransform,
  PaintToolConfig,
  PreviewColorScheme,
} from '@/components/slicer/viewport/SlicerViewport3D';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/input';
import { Viewport3DSkeleton } from '@/components/ui/skeleton';
import {
  adaptProcessForNozzle,
  adaptProfileCrossBrand,
  buildTargetPrinterEnvelope,
  stripHiddenKeys,
} from '@/lib/cross-brand-profile';
import { detectHardwareProfile } from '@/lib/gpu-tier';
import { useI18n } from '@/lib/i18n';
import { type GcodeParseResult, parseGcodeText, parseStlBuffer } from '@/lib/plate-parser';
import {
  analyzePrintQuality,
  type PrintQualityReport,
  type QualityParamPatch,
  type RecommendedHeightRange,
} from '@/lib/print-quality-analyzer';
import {
  extractKnowledgeAdvisorySignals,
  extractSurfaceAdvisorySignals,
  normalizeSceneOrientationSignals,
  type RefinementStrategyProposal,
  synthesizeRefinementStrategies,
} from '@/lib/refinement-strategy-advisor';
import {
  applyProcessAutoCorrections,
  evaluateProcessConfigRules,
  getBrandSchemaFilter,
  getPrinterCapabilityProfile,
  parseGcodeTargetStamp,
  runPreSliceAndPrintChecks,
} from '@/lib/slicer-config-logic';
import {
  type CustomPresetStore,
  extractModifiedDelta,
  loadCustomPresets,
  loadSlicerDraft,
  type ParsedProfileImport,
  type ProfileScope,
  type SavedCustomPreset,
  saveCustomPresets,
  saveSlicerDraft,
} from '@/lib/slicer-profile-io';
import type { CutAxis, JointType, MeshBooleanOp } from '@/lib/stl-joint-csg';
import {
  autoOrientStlFlattestBase,
  bakeStlTransform,
  compute2dAutoArrange,
  computeLayOnFaceRotation,
  createPrimitiveStl,
  createSphereStl,
  createTextPlaqueStl,
  encodePositionsToBinaryStl,
  mirrorStlAxis,
  splitStlToObjects,
  splitStlToParts,
} from '@/lib/stl-mesh-ops';
import { exportProjectTo3mf, import3mfProject, parseObjToStlBytes } from '@/lib/threemf-io';
import { extrudeSvgToStlPositions } from '@/lib/svg-to-stl';
import {
  computeAdaptiveLayerProfile,
  createUniformLayerProfile,
  type LayerHeightProfile,
  smoothLayerHeightProfile,
} from '@/lib/variable-layer-height';
import { cn } from '@/lib/utils';
import { SlicerProgressOverlay, type SliceStage } from './studio/SlicerProgressOverlay';
import { SlicerQuickGuideModal } from './studio/SlicerQuickGuideModal';
import { TransformNumericHud } from './studio/TransformNumericHud';
import { VariableLayerHeightPanel } from './studio/VariableLayerHeightPanel';
import type {
  HeightRangeModifier,
  KnowledgeEntryRecord,
  LayerAction,
  PrinterRecord,
  PrinterTunedProfileRecord,
  PrintStartOptions,
  ProjectFilament,
  ScenePartMeta,
  SliceHistoryRecord,
  SliceJobRecord,
  SlicerSettings,
  SlicerWorkerStatus,
} from '@/types';

const SlicerViewport3D = lazy(() => import('@/components/slicer/viewport/SlicerViewport3D'));

interface Props {
  printers: PrinterRecord[];
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onBack?: () => void;
  onDispatched: () => void;
  onOpenConsole?: (printerId: string) => void;
  onError: (msg: string) => void;
}

/**
 * Full-Screen ElegooSlicer Desktop Clone (exact StateColor.cpp dark palette):
 * - Topbar: #2D2D30 | Primary Elegoo Blue: #1677ff | Modified Param Orange: #F1754E
 * - Left ParamsPanel (#2D2D31, 348px): Printer, Filament Spools, Process [Global | Objects],
 *   Advanced toggle, live Settings Search, 6 parameter tabs, OptionGroup rows with orange modified undo.
 * - Full-bleed 3D Plater (#23272C): Top Action Toolbar, TransformControls Gizmos, Camera Cube,
 *   and Preview Right-Edge Vertical Layer Scrubber + Color Scheme / Slicing Result HUD.
 */
export function SlicerStudioView({
  printers,
  theme = 'light',
  onToggleTheme,
  onBack,
  onDispatched,
  onOpenConsole,
  onError,
}: Props) {
  const { lang, bi } = useI18n();
  const hwProfile = useMemo(() => detectHardwareProfile(), []);
  const enabledPrinters = useMemo(() => printers.filter((p) => p.isEnabled), [printers]);

  const [selectedPrinterId, setSelectedPrinterId] = useState<string>('');
  const effectivePrinterId =
    selectedPrinterId && enabledPrinters.some((p) => p.id === selectedPrinterId)
      ? selectedPrinterId
      : (enabledPrinters.find(
          (p) =>
            p.live?.workState !== 'printing' &&
            p.live?.workState !== 'paused' &&
            p.live?.workState !== 'busy',
        )?.id ??
        enabledPrinters[0]?.id ??
        '');

  // Pin selectedPrinterId on first load so starting a print never causes the slicer
  // to auto-jump to another idle printer (which would trigger brand-switch preset reset).
  useEffect(() => {
    if (!selectedPrinterId && effectivePrinterId) {
      setSelectedPrinterId(effectivePrinterId);
    }
  }, [selectedPrinterId, effectivePrinterId]);

  const [lastPrintedPrinterId, setLastPrintedPrinterId] = useState<string | null>(null);
  const [sliceHistoryOpen, setSliceHistoryOpen] = useState(false);
  const [sliceHistory, setSliceHistory] = useState<SliceHistoryRecord[]>([]);
  const [sliceHistoryLoading, setSliceHistoryLoading] = useState(false);
  const [sliceHistoryBusyId, setSliceHistoryBusyId] = useState<string | null>(null);
  const [previewHudTab, setPreviewHudTab] = useState<'paths' | 'ai'>('paths');
  const [previewHudCollapsed, setPreviewHudCollapsed] = useState(false);
  const [tunedProfile, setTunedProfile] = useState<PrinterTunedProfileRecord | null>(null);
  const selectedPrinter = enabledPrinters.find((p) => p.id === effectivePrinterId);
  const selectedIsAnycubic =
    selectedPrinter?.brand === 'anycubic' || Boolean(selectedPrinter?.name.toLowerCase().includes('kobra'));
  const selectedIsBambu = selectedPrinter?.brand === 'bambu';
  const selectedIsFlashForge =
    selectedPrinter?.brand === 'flashforge' ||
    Boolean(selectedPrinter?.model.toLowerCase().includes('creator-5'));
  const activeBrandFilter: 'elegoo' | 'anycubic' | 'bambu' | 'flashforge' = selectedIsBambu
    ? 'bambu'
    : selectedIsFlashForge
      ? 'flashforge'
      : selectedIsAnycubic
        ? 'anycubic'
        : 'elegoo';

  const activeCapability = useMemo(
    () => getPrinterCapabilityProfile(selectedPrinter?.brand, selectedPrinter?.model),
    [selectedPrinter?.brand, selectedPrinter?.model],
  );
  const brandSchemaFilter = useMemo(() => getBrandSchemaFilter(activeCapability), [activeCapability]);
  const activeBrandPack = useMemo(() => getBrandPresetPack(activeBrandFilter), [activeBrandFilter]);
  const visibleMachinePresets = activeBrandPack.machinePresets;
  const visibleFilamentPresets = activeBrandPack.filamentPresets;
  const visibleQuickSpools = useMemo(
    () => QUICK_SPOOLS.filter((s) => activeBrandPack.supportedQuickMaterials.includes(s.code)),
    [activeBrandPack],
  );

  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number>(0);

  const printerBusy =
    selectedPrinter?.live?.workState === 'printing' ||
    selectedPrinter?.live?.workState === 'paused' ||
    selectedPrinter?.live?.workState === 'busy';

  const buildVolume = selectedPrinter?.specs?.buildVolumeMm ?? { x: 256, y: 256, z: 256 };
  const maxNozzle = selectedPrinter?.specs?.thermalLimits.maxNozzleTemp ?? 300;
  const maxBed = selectedPrinter?.specs?.thermalLimits.maxBedTemp ?? 110;

  const [workerStatus, setWorkerStatus] = useState<SlicerWorkerStatus | null>(null);
  const [stageMode, setStageMode] = useState<'prepare' | 'preview' | 'calibration' | 'project'>('prepare');
  const [plates, setPlates] = useState<Array<{ id: string; name: string; stlIds: string[] }>>([
    { id: 'plate-1', name: 'Plate 1', stlIds: [] },
  ]);
  const [activePlateId, setActivePlateId] = useState<string>('plate-1');
  const [colorScheme, setColorScheme] = useState<PreviewColorScheme>('line_type');
  const [showTravel, setShowTravel] = useState<boolean>(false);
  const [showSeams, setShowSeams] = useState<boolean>(false);
  const [showRetractions, setShowRetractions] = useState<boolean>(false);
  const [showToolchanges, setShowToolchanges] = useState<boolean>(false);
  const [previewMinLayer, setPreviewMinLayer] = useState<number>(1);
  const [layerActions, setLayerActions] = useState<LayerAction[]>([]);
  const [hiddenRoles, setHiddenRoles] = useState<number[]>([]);

  // Phase 1: Multi-Color Project Filaments (1..16 spools) + Flush Volumes + Prime Tower
  const [projectFilaments, setProjectFilaments] = useState<ProjectFilament[]>([
    { id: 1, material: 'PLA', colorHex: '#00AE42', nozzleTemp: 220, bedTemp: 60 },
  ]);
  const [enablePrimeTower, setEnablePrimeTower] = useState<boolean>(true);
  const [primeTowerWidthMm, setPrimeTowerWidthMm] = useState<number>(35);
  const [primeVolumeMm3, setPrimeVolumeMm3] = useState<number>(45);
  const [primeTowerPositions, setPrimeTowerPositions] = useState<Record<string, { posX: number; posY: number }>>({});
  const [plateExtraFilamentIds, setPlateExtraFilamentIds] = useState<Record<string, number[]>>({});
  const [flushIntoInfill, setFlushIntoInfill] = useState<boolean>(false);
  const [flushIntoSupport, setFlushIntoSupport] = useState<boolean>(true);
  const [flushVolumesMatrix, setFlushVolumesMatrix] = useState<number[]>([]);
  const [flushModalOpen, setFlushModalOpen] = useState<boolean>(false);
  const [printMappingOpen, setPrintMappingOpen] = useState<boolean>(false);

  // Phase 2: 3D Painting, Height Ranges, Mesh Boolean, 2D Auto-Arrange, Undo/Redo, Slice All Plates
  const [paintConfig, setPaintConfig] = useState<PaintToolConfig>({
    mode: 'brush',
    brushRadiusMm: 8,
    smartAngleDeg: 30,
    heightRangeMm: 4,
    activeFilamentId: 2,
    supportState: 1,
    seamState: 1,
  });
  const [heightRangeModalOpen, setHeightRangeModalOpen] = useState<boolean>(false);
  const [booleanModalOpen, setBooleanModalOpen] = useState<boolean>(false);
  const [arrangePositions, setArrangePositions] = useState<{
    seq: number;
    map: Record<string, { posX: number; posY: number }>;
  } | null>(null);
  const [undoStack, setUndoStack] = useState<SceneUndoSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<SceneUndoSnapshot[]>([]);
  const [sliceAllBusy, setSliceAllBusy] = useState<boolean>(false);
  const [sliceAllSummary, setSliceAllSummary] = useState<
    Array<{ plateName: string; grams: number; estimatedSec: number; layers: number; status: string }>
  >([]);
  const thumbnailCaptureRef = useRef<(() => string | null) | null>(null);
  const [qualityExpanded, setQualityExpanded] = useState<boolean>(true);
  const [activeStrategyIds, setActiveStrategyIds] = useState<string[]>([]);
  const activeSliceJobIdRef = useRef<string | null>(null);
  const prevSelectedPrinterKeyRef = useRef<string | null>(null);
  const [preOptimizeSnapshot, setPreOptimizeSnapshot] = useState<{
    process: ParamMap;
    filament: ParamMap;
    printer: ParamMap;
    objectTransforms: Record<string, ObjectTransform>;
    stlLayerRanges: Record<string, HeightRangeModifier[] | undefined>;
    activeStrategyIds: string[];
  } | null>(null);
  const [previewStepPercent, setPreviewStepPercent] = useState<number>(100);
  const [isPlayingToolhead, setIsPlayingToolhead] = useState<boolean>(false);
  const [gcodeInspectorOpen, setGcodeInspectorOpen] = useState<boolean>(false);
  const [selectedTransform, setSelectedTransform] = useState<ObjectTransform | null>(null);
  const [objectTransforms, setObjectTransforms] = useState<Record<string, ObjectTransform>>({});
  const [externalTransform, setExternalTransform] = useState<{
    id: string;
    transform: ObjectTransform;
    seq: number;
  } | null>(null);
  const [externalTransforms, setExternalTransforms] = useState<{
    items: Array<{ id: string; transform: ObjectTransform }>;
    seq: number;
  } | null>(null);
  const [cutPanelOpen, setCutPanelOpen] = useState(false);
  const [jointStudioTab, setJointStudioTab] = useState<'cut' | 'join' | 'export'>('cut');
  const [cutPlaneZ, setCutPlaneZ] = useState<number>(10);
  const [cutAxis, setCutAxis] = useState<CutAxis>('z');
  const [cutJointType, setCutJointType] = useState<JointType>('plug');
  const [cutJointSizeMm, setCutJointSizeMm] = useState<number>(8);
  const [cutJointDepthMm, setCutJointDepthMm] = useState<number>(8);
  const [cutJointTolMm, setCutJointTolMm] = useState<number>(0.2);
  const [cutJointOffsetU, setCutJointOffsetU] = useState<number>(0);
  const [cutJointOffsetV, setCutJointOffsetV] = useState<number>(0);
  const [cutFlipDir, setCutFlipDir] = useState<boolean>(false);
  const [cutLocalEnabled, setCutLocalEnabled] = useState<boolean>(false);
  const [cutLocalRadiusMm, setCutLocalRadiusMm] = useState<number>(24);
  const [decimateRatio, setDecimateRatio] = useState<number>(0.35);
  const [joinPartAId, setJoinPartAId] = useState<string>('');
  const [joinPartBId, setJoinPartBId] = useState<string>('');
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [cutBusy, setCutBusy] = useState<boolean>(false);
  const [textPanelOpen, setTextPanelOpen] = useState(false);
  const [text3dInput, setText3dInput] = useState('BADEE');
  const [text3dThicknessMm, setText3dThicknessMm] = useState(3.5);
  const [text3dRole, setText3dRole] = useState<'normal' | 'negative' | 'modifier'>('normal');
  const [primitiveMenuOpen, setPrimitiveMenuOpen] = useState(false);
  const [varLayerOpen, setVarLayerOpen] = useState(false);
  const [varLayerQualitySpeed, setVarLayerQualitySpeed] = useState(0.5);
  const [varLayerSmoothRadius, setVarLayerSmoothRadius] = useState(5);
  const [varLayerKeepMin, setVarLayerKeepMin] = useState(false);
  const [varLayerProfilesByStl, setVarLayerProfilesByStl] = useState<Record<string, LayerHeightProfile>>({});
  const [flattenMode, setFlattenMode] = useState<'convex_hull' | 'triangle'>('convex_hull');
  const [brimEarRadiusMm, setBrimEarRadiusMm] = useState<number>(10);
  const [svgPanelOpen, setSvgPanelOpen] = useState(false);
  const [svgSizeMm, setSvgSizeMm] = useState<number>(40);
  const [svgDepthMm, setSvgDepthMm] = useState<number>(3);
  const [svgRole, setSvgRole] = useState<'normal' | 'negative' | 'modifier'>('normal');
  const [hollowPanelOpen, setHollowPanelOpen] = useState(false);
  const [hollowWallMm, setHollowWallMm] = useState<number>(2.0);
  const [drainHoleDiaMm, setDrainHoleDiaMm] = useState<number>(6);
  const [assemblePickA, setAssemblePickA] = useState<{
    stlId: string;
    point: [number, number, number];
    normal: [number, number, number];
  } | null>(null);
  const [assembleGapMm, setAssembleGapMm] = useState<number>(0);
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const [slicePhase, setSlicePhase] = useState<SliceStage | null>(null);
  const [hoveredPlateIcon, setHoveredPlateIcon] = useState<{
    plateId: string;
    action: 'delete' | 'orient' | 'arrange' | 'lock' | 'settings' | 'move_front';
    disabled: boolean;
    x: number;
    y: number;
  } | null>(null);
  const viewCubeElRef = useRef<HTMLDivElement | null>(null);
  const handleCameraOrientationChange = useCallback((yawDeg: number, pitchDeg: number) => {
    const el = viewCubeElRef.current;
    if (!el) return;
    el.style.transform = `rotateX(${(-pitchDeg).toFixed(1)}deg) rotateY(${(-yawDeg).toFixed(1)}deg)`;
  }, []);
  const [measureResult, setMeasureResult] = useState<MeasureResult | null>(null);
  const [paintCounts, setPaintCounts] = useState<{ support: number; seam: number }>({
    support: 0,
    seam: 0,
  });
  const [objectOverrides, setObjectOverrides] = useState<Record<string, ParamMap>>({});
  const [sliceDirty, setSliceDirty] = useState<boolean>(false);
  const [externalGcodeUnsafe, setExternalGcodeUnsafe] = useState<boolean>(false);
  const [processScope, setProcessScope] = useState<'global' | 'objects'>('global');
  const [advancedMode, setAdvancedMode] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeProcessPageId, setActiveProcessPageId] = useState<string>(
    SLICER_SCHEMA.processPages[0]?.id ?? 'quality',
  );
  const initialDraft = useMemo(() => {
    const d = loadSlicerDraft();
    if (d?.processValues) {
      const pv = d.processValues;
      const supOn = pv.enable_support === true || pv.enable_support === '1' || pv.enable_support === 'true';
      const isTree = String(pv.support_type ?? '')
        .toLowerCase()
        .includes('tree');
      if (
        supOn &&
        isTree &&
        (pv.adaptive_layer_height === true ||
          pv.adaptive_layer_height === '1' ||
          pv.adaptive_layer_height === 'true')
      ) {
        pv.adaptive_layer_height = false;
      }
    }
    return d;
  }, []);
  const [customPresets, setCustomPresets] = useState<CustomPresetStore>(() => loadCustomPresets());

  // Sync custom presets with Backend PrintConfigModule (PostgreSQL Single Source of Truth)
  useEffect(() => {
    let cancelled = false;
    void api
      .listCustomPrintProfiles()
      .then(async (rows) => {
        if (cancelled) return;
        const dbStore: CustomPresetStore = { process: [], filament: [], printer: [] };
        const dbKeySet = new Set<string>();
        for (const r of rows) {
          const uiScope: ProfileScope = r.scope === 'machine' ? 'printer' : r.scope;
          dbKeySet.add(`${uiScope}:${r.name}`);
          dbStore[uiScope].push({
            id: r.id,
            scope: uiScope,
            name: r.name,
            basePresetName: r.basePreset ?? undefined,
            values: r.values,
            updatedAt: new Date(r.updatedAt).getTime(),
          });
        }
        // Auto-migrate any legacy localStorage-only presets up to Backend DB once
        const local = loadCustomPresets();
        const toMigrate: Array<{
          scope: 'machine' | 'filament' | 'process';
          name: string;
          basePreset?: string | null;
          source?: string;
          values: Record<string, string | number | boolean>;
        }> = [];
        for (const sc of ['process', 'filament', 'printer'] as const) {
          for (const item of local[sc]) {
            if (!dbKeySet.has(`${sc}:${item.name}`)) {
              dbStore[sc].push(item);
              toMigrate.push({
                scope: sc === 'printer' ? 'machine' : sc,
                name: item.name,
                basePreset: item.basePresetName ?? null,
                source: 'migrated_local',
                values: item.values,
              });
            }
          }
        }
        saveCustomPresets(dbStore);
        setCustomPresets(dbStore);
        if (toMigrate.length > 0) {
          await api.bulkUpsertCustomPrintProfiles(toMigrate).catch(() => undefined);
        }
      })
      .catch(() => {
        /* keep localStorage cache if backend temporarily unreachable */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [plateSurface, setPlateSurface] = useState<
    'textured_pei' | 'smooth_pei' | 'cool_plate' | 'supertack' | 'engineering'
  >(() => initialDraft?.plateSurface ?? 'textured_pei');

  // Real ElegooSlicer Presets (extracted from ElegooSlicer/resources/profiles/Elegoo/)
  const defaultProcessPreset =
    SLICER_PRESETS.processPresets.find((p) => p.name.includes('0.20mm Standard')) ??
    SLICER_PRESETS.processPresets[0];
  const defaultFilamentPreset =
    SLICER_PRESETS.filamentPresets.find((p) => p.name === 'Elegoo PLA+ @ECC') ??
    SLICER_PRESETS.filamentPresets[0];
  const defaultMachinePreset =
    SLICER_PRESETS.machinePresets.find((p) => p.name.includes('0.4 nozzle')) ??
    SLICER_PRESETS.machinePresets[0];

  const [processPresetName, setProcessPresetName] = useState<string>(
    () => initialDraft?.processPresetName || defaultProcessPreset?.name || '',
  );
  const [filamentPresetName, setFilamentPresetName] = useState<string>(
    () => initialDraft?.filamentPresetName || defaultFilamentPreset?.name || '',
  );
  const [machinePresetName, setMachinePresetName] = useState<string>(
    () => initialDraft?.machinePresetName || defaultMachinePreset?.name || '',
  );

  const [processValues, setProcessValues] = useState<ParamMap>(() => ({
    ...(initialDraft?.processValues ?? defaultProcessPreset?.values ?? {}),
  }));
  const [filamentValues, setFilamentValues] = useState<ParamMap>(() => ({
    ...(initialDraft?.filamentValues ?? defaultFilamentPreset?.values ?? {}),
  }));
  const [printerValues, setPrinterValues] = useState<ParamMap>(() => ({
    ...(initialDraft?.printerValues ?? defaultMachinePreset?.values ?? {}),
  }));

  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [filamentModalOpen, setFilamentModalOpen] = useState(false);
  const [editingFilamentSlotIdx, setEditingFilamentSlotIdx] = useState<number | null>(null);
  const [inlineFilamentCreateOpen, setInlineFilamentCreateOpen] = useState(false);
  const [inlineFilamentName, setInlineFilamentName] = useState('');
  const [viewportContextMenu, setViewportContextMenu] = useState<{
    x: number;
    y: number;
    stlId: string | null;
  } | null>(null);
  const [contextCloneCount, setContextCloneCount] = useState(2);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<ProfileModalTab>('import');
  const [autoOrient, setAutoOrient] = useState(false);
  const [autoArrange, setAutoArrange] = useState(true);

  const baseProcessValues = useMemo<ParamMap>(
    () =>
      SLICER_PRESETS.processPresets.find((p) => p.name === processPresetName)?.values ??
      customPresets.process.find((p) => p.name === processPresetName)?.values ??
      {},
    [processPresetName, customPresets.process],
  );
  const baseFilamentValues = useMemo<ParamMap>(
    () =>
      SLICER_PRESETS.filamentPresets.find((p) => p.name === filamentPresetName)?.values ??
      customPresets.filament.find((p) => p.name === filamentPresetName)?.values ??
      {},
    [filamentPresetName, customPresets.filament],
  );
  const basePrinterValues = useMemo<ParamMap>(
    () =>
      SLICER_PRESETS.machinePresets.find((p) => p.name === machinePresetName)?.values ??
      customPresets.printer.find((p) => p.name === machinePresetName)?.values ??
      {},
    [machinePresetName, customPresets.printer],
  );

  const activeFilamentPreset = useMemo(
    () =>
      SLICER_PRESETS.filamentPresets.find((p) => p.name === filamentPresetName) ??
      customPresets.filament.find((p) => p.name === filamentPresetName),
    [filamentPresetName, customPresets.filament],
  );

  // Auto-save working settings draft so refreshing the browser never wipes tuned configs
  useEffect(() => {
    const t = setTimeout(() => {
      saveSlicerDraft({
        processPresetName,
        filamentPresetName,
        machinePresetName,
        plateSurface:
          plateSurface === 'textured_pei' ||
          plateSurface === 'smooth_pei' ||
          plateSurface === 'cool_plate' ||
          plateSurface === 'engineering' ||
          plateSurface === 'supertack'
            ? plateSurface
            : 'textured_pei',
        processValues,
        filamentValues,
        printerValues,
        updatedAt: Date.now(),
      });
    }, 350);
    return () => clearTimeout(t);
  }, [
    processPresetName,
    filamentPresetName,
    machinePresetName,
    plateSurface,
    processValues,
    filamentValues,
    printerValues,
  ]);

  // Derive backend SlicerSettings payload from the 531 live ElegooSlicer parameters
  const settings = useMemo<SlicerSettings>(() => {
    const typeVal =
      typeof filamentValues.filament_type === 'string' && filamentValues.filament_type.trim()
        ? filamentValues.filament_type.trim()
        : activeFilamentPreset && 'filamentType' in activeFilamentPreset
          ? activeFilamentPreset.filamentType
          : filamentPresetName || 'PLA';
    const materialCode = inferMaterialCode(String(typeVal));
    const nozzleRaw = numVal(filamentValues.nozzle_temperature, 210);
    const bedKey =
      plateSurface === 'textured_pei'
        ? 'textured_plate_temp'
        : plateSurface === 'smooth_pei'
          ? 'hot_plate_temp'
          : plateSurface === 'engineering'
            ? 'eng_plate_temp'
            : plateSurface === 'supertack'
              ? 'supertack_plate_temp'
              : 'cool_plate_temp';
    const bedRaw = numVal(
      filamentValues[bedKey] ?? filamentValues.textured_plate_temp ?? filamentValues.hot_plate_temp,
      60,
    );
    const seamRaw = String(processValues.seam_position ?? 'aligned');
    const seamPosition: SlicerSettings['seamPosition'] =
      seamRaw === 'nearest' || seamRaw === 'random'
        ? seamRaw
        : seamRaw === 'back' || seamRaw === 'aligned_back'
          ? 'rear'
          : 'aligned';
    const infillRaw = String(processValues.sparse_infill_pattern ?? 'gyroid');
    const infillPattern: SlicerSettings['infillPattern'] =
      infillRaw === 'grid' ||
      infillRaw === 'rectilinear' ||
      infillRaw === 'cubic' ||
      infillRaw === 'triangles'
        ? infillRaw
        : 'gyroid';
    const supTypeRaw = String(processValues.support_type ?? 'tree(auto)');
    const supportType: SlicerSettings['supportType'] = supTypeRaw.includes('normal') ? 'normal' : 'tree';
    const brimRaw = String(processValues.brim_type ?? 'no_brim');
    const brimType: SlicerSettings['brimType'] =
      brimRaw === 'outer_only' || brimRaw === 'outer_and_inner' || brimRaw === 'inner_only'
        ? 'outer'
        : brimRaw === 'auto_brim'
          ? 'auto'
          : 'none';

    return {
      materialCode,
      layerHeightMm: Math.max(0.04, Math.min(0.6, numVal(processValues.layer_height, 0.2))),
      firstLayerHeightMm: Math.max(
        0.08,
        Math.min(0.6, numVal(processValues.initial_layer_print_height, 0.2)),
      ),
      seamPosition,
      wallLoops: Math.max(1, Math.min(16, Math.round(numVal(processValues.wall_loops, 2)))),
      topShellLayers: Math.max(0, Math.min(16, Math.round(numVal(processValues.top_shell_layers, 4)))),
      bottomShellLayers: Math.max(0, Math.min(16, Math.round(numVal(processValues.bottom_shell_layers, 3)))),
      infillPercent: Math.max(0, Math.min(100, Math.round(numVal(processValues.sparse_infill_density, 15)))),
      infillPattern,
      nozzleTemp: Math.min(350, maxNozzle, Math.max(170, Math.round(nozzleRaw))),
      bedTemp: Math.min(130, maxBed, Math.max(0, Math.round(bedRaw))),
      printSpeedMmS: Math.max(15, Math.min(600, Math.round(numVal(processValues.outer_wall_speed, 150)))),
      fanSpeedPercent: Math.max(0, Math.min(100, Math.round(numVal(filamentValues.fan_max_speed, 100)))),
      supportEnabled: boolVal(processValues.enable_support, false),
      supportType,
      overhangThresholdDeg: Math.max(
        10,
        Math.min(80, Math.round(numVal(processValues.support_threshold_angle, 30))),
      ),
      supportOnBuildPlateOnly: boolVal(processValues.support_on_build_plate_only, true),
      brimType,
      brimWidthMm: Math.max(0, Math.min(30, numVal(processValues.brim_width, 5))),
      autoOrient,
      autoArrange,
      elegooProfiles: {
        process: sanitizeParamMap(stripHiddenKeys(processValues, brandSchemaFilter.process)),
        filament: sanitizeParamMap(stripHiddenKeys(filamentValues, brandSchemaFilter.filament)),
        machine: sanitizeParamMap(stripHiddenKeys(printerValues, brandSchemaFilter.printer)),
      },
    };
  }, [
    activeFilamentPreset,
    filamentValues,
    processValues,
    printerValues,
    plateSurface,
    maxNozzle,
    maxBed,
    autoOrient,
    autoArrange,
    brandSchemaFilter,
  ]);

  const printerSlots = useMemo(() => {
    const liveSlots = selectedPrinter?.live?.filamentSlots;
    if (liveSlots && liveSlots.length > 1) return liveSlots;
    if (selectedPrinter?.live?.filamentRack?.source === 'telemetry' && liveSlots && liveSlots.length > 0) {
      return liveSlots;
    }
    if (selectedIsAnycubic || selectedIsBambu) {
      return [1, 2, 3, 4].map((n) => ({
        slot: n,
        label: `A${n}`,
        material: n === 1 ? settings.materialCode : 'Empty',
        colorHex: n === 1 ? (selectedIsBambu ? '#00AE42' : '#1677ff') : '#3f4451',
        status: n === 1 ? ('active' as const) : ('empty' as const),
      }));
    }
    if (liveSlots && liveSlots.length > 0) return liveSlots;
    return [
      {
        slot: 1,
        label: 'Ext',
        material: settings.materialCode,
        colorHex: '#1677ff',
        status: 'active' as const,
      },
    ];
  }, [
    selectedPrinter?.live?.filamentSlots,
    selectedPrinter?.live?.filamentRack?.source,
    selectedIsAnycubic,
    settings.materialCode,
  ]);
  const printerRack = selectedPrinter?.live?.filamentRack;
  const totalPrinterSlots =
    selectedIsAnycubic && (!printerRack || printerRack.totalSlots < 4)
      ? Math.max(4, printerSlots.length)
      : (printerRack?.totalSlots ?? printerSlots.length);
  const activeSlotIndex = Math.max(0, Math.min(printerSlots.length - 1, selectedSlotIndex));

  const modifiedProcessCount = useMemo(() => {
    let count = 0;
    for (const p of SLICER_SCHEMA.processPages) {
      for (const g of p.groups) {
        for (const k of g.options) {
          if (brandSchemaFilter.process.has(k)) continue;
          if (isParamModified(k, processValues, baseProcessValues, SLICER_SCHEMA.options[k])) count++;
        }
      }
    }
    return count;
  }, [processValues, baseProcessValues, brandSchemaFilter.process]);

  const modifiedFilamentCount = useMemo(() => {
    let count = 0;
    for (const p of SLICER_SCHEMA.filamentPages) {
      for (const g of p.groups) {
        for (const k of g.options) {
          if (brandSchemaFilter.filament.has(k)) continue;
          if (isParamModified(k, filamentValues, baseFilamentValues, SLICER_SCHEMA.options[k])) count++;
        }
      }
    }
    return count;
  }, [filamentValues, baseFilamentValues, brandSchemaFilter.filament]);

  const modifiedPrinterCount = useMemo(() => {
    let count = 0;
    for (const p of SLICER_SCHEMA.printerPages) {
      for (const g of p.groups) {
        for (const k of g.options) {
          if (brandSchemaFilter.printer.has(k)) continue;
          if (isParamModified(k, printerValues, basePrinterValues, SLICER_SCHEMA.options[k])) count++;
        }
      }
    }
    return count;
  }, [printerValues, basePrinterValues, brandSchemaFilter.printer]);

  const [stlFiles, setStlFiles] = useState<LoadedStl[]>([]);
  const [selectedStlIds, setSelectedStlIds] = useState<string[]>([]);
  const selectedStlId = selectedStlIds[selectedStlIds.length - 1] ?? null;
  const setSelectedStlId = useCallback((id: string | null) => {
    setSelectedStlIds(id ? [id] : []);
  }, []);
  const [gizmoTool, setGizmoTool] = useState<GizmoTool>('orbit');
  const [arrangeSignal, setArrangeSignal] = useState(0);
  const [layFlatSignal, setLayFlatSignal] = useState(0);
  const [lockedPlateIds, setLockedPlateIds] = useState<Record<string, boolean>>({});
  const [plateSettingsOpen, setPlateSettingsOpen] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<{ view: CameraPreset; seq: number }>({
    view: 'iso',
    seq: 0,
  });

  const [sliceJob, setSliceJob] = useState<SliceJobRecord | null>(null);
  const [slicedGcode, setSlicedGcode] = useState<{ filename: string; text: string } | null>(null);
  const [activeSliceRecordId, setActiveSliceRecordId] = useState<string | null>(null);
  const [gcodeParsed, setGcodeParsed] = useState<GcodeParseResult | null>(null);
  const [backendQualityState, setBackendQualityState] = useState<{
    gcodeRef: { filename: string; text: string };
    report: PrintQualityReport;
    intelligenceV2?: Awaited<ReturnType<typeof api.analyzeGcode>>['intelligenceV2'];
  } | null>(null);
  const [qualitySyncing, setQualitySyncing] = useState(false);
  const [knowledgeReaderEntry, setKnowledgeReaderEntry] = useState<KnowledgeEntryRecord | null>(null);
  const [knowledgeReaderLoading, setKnowledgeReaderLoading] = useState(false);
  const knowledgeCacheRef = useRef<Map<string, KnowledgeEntryRecord>>(new Map());
  const [previewLayer, setPreviewLayer] = useState<number>(1);
  const [singleLayer, setSingleLayer] = useState<boolean>(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const selectProcessPreset = (name: string) => {
    setProcessPresetName(name);
    const found =
      SLICER_PRESETS.processPresets.find((p) => p.name === name) ??
      customPresets.process.find((p) => p.name === name);
    if (found) {
      setProcessValues({ ...found.values });
      setSliceDirty(true);
    }
  };

  const extractSpoolPatchFromParamMap = (filMap: ParamMap): Partial<ProjectFilament> => {
    const toFinite = (v: unknown): number | undefined => {
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };
    const nozzleTemp = toFinite(filMap.nozzle_temperature);
    const firstNozzleTemp = toFinite(filMap.nozzle_temperature_initial_layer);
    const bedTemp =
      toFinite(filMap.textured_plate_temp) ??
      toFinite(filMap.hot_plate_temp) ??
      toFinite(filMap.cool_plate_temp);
    const firstBedTemp =
      toFinite(filMap.textured_plate_temp_initial_layer) ??
      toFinite(filMap.hot_plate_temp_initial_layer) ??
      bedTemp;
    const flowRatio = toFinite(filMap.filament_flow_ratio);
    const maxVolSpeed = toFinite(filMap.filament_max_volumetric_speed);
    const pressureAdvance = toFinite(filMap.pressure_advance);
    const enablePressureAdvance =
      filMap.enable_pressure_advance !== undefined
        ? filMap.enable_pressure_advance === true ||
          filMap.enable_pressure_advance === 1 ||
          filMap.enable_pressure_advance === '1'
        : undefined;
    const matStr =
      typeof filMap.filament_type === 'string' && filMap.filament_type.trim()
        ? filMap.filament_type.trim()
        : undefined;

    return {
      ...(matStr ? { material: matStr } : {}),
      ...(nozzleTemp !== undefined ? { nozzleTemp } : {}),
      ...(firstNozzleTemp !== undefined ? { firstNozzleTemp } : {}),
      ...(bedTemp !== undefined ? { bedTemp } : {}),
      ...(firstBedTemp !== undefined ? { firstBedTemp } : {}),
      ...(flowRatio !== undefined ? { flowRatio } : {}),
      ...(maxVolSpeed !== undefined ? { maxVolSpeed } : {}),
      ...(pressureAdvance !== undefined ? { pressureAdvance } : {}),
      ...(enablePressureAdvance !== undefined ? { enablePressureAdvance } : {}),
      profileValues: { ...filMap },
    };
  };

  const syncPrimarySpoolFromFilamentMap = (
    filMap: ParamMap,
    list: ProjectFilament[],
    presetNameOverride?: string,
  ): ProjectFilament[] => {
    if (list.length === 0) return list;
    const patch = extractSpoolPatchFromParamMap(filMap);
    const resolvedPreset = presetNameOverride ?? list[0].presetName ?? filamentPresetName;
    const updated0: ProjectFilament = {
      ...list[0],
      ...patch,
      material: patch.material ?? list[0].material,
      ...(resolvedPreset ? { presetName: resolvedPreset } : {}),
    };
    return [updated0, ...list.slice(1)];
  };

  const selectFilamentPreset = (name: string) => {
    setFilamentPresetName(name);
    const found =
      SLICER_PRESETS.filamentPresets.find((p) => p.name === name) ??
      customPresets.filament.find((p) => p.name === name);
    if (found) {
      const nextFil = { ...found.values };
      setFilamentValues(nextFil);
      setProjectFilaments((prev) => syncPrimarySpoolFromFilamentMap(nextFil, prev, name));
      setSliceDirty(true);
    }
  };

  const assignSlotFilamentPreset = (slotIdx: number, presetName: string) => {
    const found =
      customPresets.filament.find((p) => p.name === presetName) ??
      SLICER_PRESETS.filamentPresets.find((p) => p.name === presetName);
    if (!found) return;
    const filMap = { ...found.values };
    if (slotIdx === 0) {
      setFilamentPresetName(presetName);
      setFilamentValues(filMap);
    }
    const patch = extractSpoolPatchFromParamMap(filMap);
    setProjectFilaments((prev) =>
      prev.map((pf, i) =>
        i === slotIdx
          ? {
              ...pf,
              ...patch,
              presetName,
              material: patch.material ?? pf.material,
            }
          : pf,
      ),
    );
    setSliceDirty(true);
  };

  const selectMachinePreset = (name: string) => {
    setMachinePresetName(name);
    const found =
      SLICER_PRESETS.machinePresets.find((p) => p.name === name) ??
      customPresets.printer.find((p) => p.name === name);
    if (found) {
      const prevNozzle = Number(printerValues.nozzle_diameter ?? 0.4);
      const nextNozzle = Number(found.values.nozzle_diameter ?? 0.4);
      setPrinterValues({ ...found.values });
      // Sync process preset & preserve tuned user overrides when nozzle diameter changes
      if (Number.isFinite(nextNozzle) && Math.abs(nextNozzle - prevNozzle) > 0.01) {
        const targetNozzleStr = String(nextNozzle);
        const brandKey = 'brand' in found ? found.brand : (selectedPrinter?.brand ?? 'elegoo');
        const userProcDelta = extractModifiedDelta(processValues, baseProcessValues, SLICER_SCHEMA.options);
        const maxFlow = Number(filamentValues.filament_max_volumetric_speed ?? activeCapability.maxVolumetricMm3S);
        const matchingProc = SLICER_PRESETS.processPresets.find(
          (p) => p.brand === brandKey && p.nozzle === targetNozzleStr,
        );
        if (matchingProc) {
          setProcessPresetName(matchingProc.name);
          // Replay non-nozzle user overrides cleanly onto the new nozzle preset
          const mergedProc = { ...matchingProc.values, ...userProcDelta };
          const adapted = adaptProcessForNozzle(mergedProc, prevNozzle, nextNozzle, maxFlow);
          setProcessValues(adapted.values);
        } else {
          const adapted = adaptProcessForNozzle(processValues, prevNozzle, nextNozzle, maxFlow);
          setProcessValues(adapted.values);
        }
        setNotice(
          bi(
            `Đã đồng bộ thông số Process sang vòi ${nextNozzle}mm (bảo toàn ${Object.keys(userProcDelta).length} tinh chỉnh của bạn).`,
            `Adapted Process settings for ${nextNozzle}mm nozzle (preserved ${Object.keys(userProcDelta).length} overrides).`,
          ),
        );
      }
      setSliceDirty(true);
    }
  };

  const handleSaveCustomPreset = (
    scope: ProfileScope | 'bundle',
    name: string,
    overrideValues?: ParamMap,
    targetSlotIdx?: number | null,
  ) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = Date.now();
    const filValsToSave =
      scope === 'filament' && overrideValues ? { ...overrideValues } : { ...filamentValues };
    const procValsToSave =
      scope === 'process' && overrideValues ? { ...overrideValues } : { ...processValues };
    const printerValsToSave =
      scope === 'printer' && overrideValues ? { ...overrideValues } : { ...printerValues };

    const upsert = (list: SavedCustomPreset[], sc: ProfileScope, vals: ParamMap, baseName: string) => {
      const idx = list.findIndex((p) => p.name === trimmed);
      const entry: SavedCustomPreset = {
        id: idx >= 0 ? list[idx].id : `${sc}_${now}_${Math.random().toString(36).slice(2, 6)}`,
        scope: sc,
        name: trimmed,
        basePresetName: baseName,
        values: { ...vals },
        updatedAt: now,
      };
      if (idx >= 0) return list.map((item, i) => (i === idx ? entry : item));
      return [entry, ...list];
    };

    setCustomPresets((prev) => {
      const next: CustomPresetStore = {
        process:
          scope === 'process' || scope === 'bundle'
            ? upsert(prev.process, 'process', procValsToSave, processPresetName)
            : prev.process,
        filament:
          scope === 'filament' || scope === 'bundle'
            ? upsert(prev.filament, 'filament', filValsToSave, filamentPresetName)
            : prev.filament,
        printer:
          scope === 'printer' || scope === 'bundle'
            ? upsert(prev.printer, 'printer', printerValsToSave, machinePresetName)
            : prev.printer,
      };
      saveCustomPresets(next);
      return next;
    });

    if (scope === 'process' || scope === 'bundle') setProcessPresetName(trimmed);
    if (scope === 'filament' || scope === 'bundle') {
      if (targetSlotIdx !== undefined && targetSlotIdx !== null && targetSlotIdx > 0) {
        setProjectFilaments((prev) =>
          prev.map((pf, idx) =>
            idx === targetSlotIdx ? { ...pf, presetName: trimmed, profileValues: filValsToSave } : pf,
          ),
        );
      } else {
        setFilamentPresetName(trimmed);
        setFilamentValues(filValsToSave);
        setProjectFilaments((prev) => syncPrimarySpoolFromFilamentMap(filValsToSave, prev, trimmed));
      }
    }
    if (scope === 'printer' || scope === 'bundle') setMachinePresetName(trimmed);

    // Persist to Backend PostgreSQL PrintConfigModule
    const activeBrand = selectedPrinter?.brand ?? 'elegoo';
    const activeModel = selectedPrinter?.model ?? '';
    const persistTargets: Array<{ sc: 'machine' | 'filament' | 'process'; vals: ParamMap; base: string }> =
      [];
    if (scope === 'process' || scope === 'bundle') {
      persistTargets.push({ sc: 'process', vals: procValsToSave, base: processPresetName });
    }
    if (scope === 'filament' || scope === 'bundle') {
      persistTargets.push({ sc: 'filament', vals: filValsToSave, base: filamentPresetName });
    }
    if (scope === 'printer' || scope === 'bundle') {
      persistTargets.push({ sc: 'machine', vals: printerValsToSave, base: machinePresetName });
    }
    for (const t of persistTargets) {
      void api
        .upsertCustomPrintProfile({
          scope: t.sc,
          name: trimmed,
          brand: activeBrand,
          model: activeModel,
          basePreset: t.base,
          source: 'user',
          values: t.vals,
        })
        .catch(() => undefined);
    }

    setNotice(
      bi(
        `Đã lưu Preset "${trimmed}" (${scope === 'bundle' ? 'Process + Filament + Printer' : scope}).`,
        `Saved preset "${trimmed}" (${scope === 'bundle' ? 'Process + Filament + Printer' : scope}).`,
      ),
    );
  };

  const handleDeleteCustomPreset = (scope: ProfileScope, id: string) => {
    setCustomPresets((prev) => {
      const next: CustomPresetStore = {
        ...prev,
        [scope]: prev[scope].filter((p) => p.id !== id),
      };
      saveCustomPresets(next);
      return next;
    });
    void api.deleteCustomPrintProfile(id).catch(() => undefined);
  };

  const handleSelectCustomPreset = (preset: SavedCustomPreset) => {
    if (preset.scope === 'process') selectProcessPreset(preset.name);
    else if (preset.scope === 'filament') selectFilamentPreset(preset.name);
    else selectMachinePreset(preset.name);
    setNotice(bi(`Đã áp dụng Preset "${preset.name}".`, `Applied preset "${preset.name}".`));
  };

  const handleApplyProfileImport = (payload: {
    parsed: ParsedProfileImport;
    applyProcess: boolean;
    applyFilament: boolean;
    applyPrinter: boolean;
    saveAsName?: string;
  }) => {
    const { parsed, applyProcess, applyFilament, applyPrinter, saveAsName } = payload;
    const activeBrand = (selectedPrinter?.brand ?? 'elegoo') as 'elegoo' | 'anycubic' | 'bambu' | 'flashforge';
    const activeModel = (selectedPrinter?.model ?? '').toLowerCase();
    const activeNozzleMm = Number(printerValues.nozzle_diameter ?? 0.4);

    // 1. Resolve baseline (exact built-in OR fuzzy material baseline for cross-brand imports like FlashForge PETG -> Bambu/Elegoo/Anycubic)
    let baseProcMap = { ...processValues };
    let nextProcessName = processPresetName;
    if (applyProcess && parsed.basePresets?.process) {
      const baseP = SLICER_PRESETS.processPresets.find((p) => p.name === parsed.basePresets?.process);
      if (baseP) {
        baseProcMap = { ...baseP.values };
        nextProcessName = baseP.name;
      }
    }

    let baseFilMap = { ...filamentValues };
    let nextFilamentName = filamentPresetName;
    if (applyFilament) {
      const exactF = parsed.basePresets?.filament
        ? SLICER_PRESETS.filamentPresets.find((f) => f.name === parsed.basePresets?.filament)
        : undefined;
      if (exactF) {
        baseFilMap = { ...exactF.values };
        nextFilamentName = exactF.name;
      } else if (parsed.inferredMaterial) {
        const matCode = inferMaterialCode(parsed.inferredMaterial);
        const matDefaults = resolveDefaultBrandPresets(activeBrand, activeModel, matCode);
        if (matDefaults.filament) {
          baseFilMap = { ...matDefaults.filament.values };
          nextFilamentName = matDefaults.filament.name;
        }
      }
    }

    let nextPrinter = { ...printerValues };
    let nextMachineName = machinePresetName;
    if (applyPrinter) {
      const baseM = parsed.basePresets?.machine
        ? SLICER_PRESETS.machinePresets.find((m) => m.name === parsed.basePresets?.machine)
        : undefined;
      if (baseM) {
        nextPrinter = { ...baseM.values };
        nextMachineName = baseM.name;
      }
      nextPrinter = { ...nextPrinter, ...parsed.printer };
      setPrinterValues(nextPrinter);
      if (nextMachineName !== machinePresetName) setMachinePresetName(nextMachineName);
    }

    const targetEnv = buildTargetPrinterEnvelope(
      activeBrand,
      activeModel,
      activeNozzleMm,
      activeCapability,
      nextPrinter,
    );
    const adaptedImport = adaptProfileCrossBrand({
      sourceBrand: parsed.sourceBrand,
      fromNozzleMm: activeNozzleMm,
      materialCode: parsed.inferredMaterial ?? inferMaterialCode(String(baseFilMap.filament_type ?? 'PLA')),
      processDelta: applyProcess ? parsed.process : {},
      filamentDelta: applyFilament ? parsed.filament : {},
      targetBaseMachine: nextPrinter,
      targetBaseFilament: baseFilMap,
      targetBaseProcess: baseProcMap,
      targetEnvelope: targetEnv,
      targetFilter: brandSchemaFilter,
    });

    const nextProcess = applyProcess ? adaptedImport.process : processValues;
    const nextFilament = applyFilament ? adaptedImport.filament : filamentValues;
    if (applyProcess) {
      setProcessValues(nextProcess);
      if (nextProcessName !== processPresetName) setProcessPresetName(nextProcessName);
    }
    if (applyFilament) {
      setFilamentValues(nextFilament);
      if (nextFilamentName !== filamentPresetName) setFilamentPresetName(nextFilamentName);
      setProjectFilaments((prev) =>
        syncPrimarySpoolFromFilamentMap(nextFilament, prev, saveAsName || parsed.suggestedName || nextFilamentName),
      );
    }

    setSliceDirty(true);

    // 2. Optionally persist imported config into Custom Presets right away
    if (saveAsName) {
      const now = Date.now();
      const upsert = (list: SavedCustomPreset[], sc: ProfileScope, vals: ParamMap, baseName: string) => {
        const entry: SavedCustomPreset = {
          id: `${sc}_${now}_${Math.random().toString(36).slice(2, 6)}`,
          scope: sc,
          name: saveAsName,
          basePresetName: baseName,
          values: { ...vals },
          updatedAt: now,
        };
        const idx = list.findIndex((x) => x.name === saveAsName);
        return idx >= 0 ? list.map((x, i) => (i === idx ? entry : x)) : [entry, ...list];
      };
      setCustomPresets((prev) => {
        const next: CustomPresetStore = {
          process:
            applyProcess && Object.keys(parsed.process).length > 0
              ? upsert(prev.process, 'process', nextProcess, nextProcessName)
              : prev.process,
          filament:
            applyFilament && Object.keys(parsed.filament).length > 0
              ? upsert(prev.filament, 'filament', nextFilament, nextFilamentName)
              : prev.filament,
          printer:
            applyPrinter && Object.keys(parsed.printer).length > 0
              ? upsert(prev.printer, 'printer', nextPrinter, nextMachineName)
              : prev.printer,
        };
        saveCustomPresets(next);
        return next;
      });
      if (applyProcess && Object.keys(parsed.process).length > 0) setProcessPresetName(saveAsName);
      if (applyFilament && Object.keys(parsed.filament).length > 0) setFilamentPresetName(saveAsName);
      if (applyPrinter && Object.keys(parsed.printer).length > 0) setMachinePresetName(saveAsName);

      const activeBrand = selectedPrinter?.brand ?? 'elegoo';
      const activeModel = selectedPrinter?.model ?? '';
      if (applyProcess && Object.keys(parsed.process).length > 0) {
        void api
          .upsertCustomPrintProfile({
            scope: 'process',
            name: saveAsName,
            brand: activeBrand,
            model: activeModel,
            basePreset: nextProcessName,
            source: 'imported',
            values: nextProcess,
          })
          .catch(() => undefined);
      }
      if (applyFilament && Object.keys(parsed.filament).length > 0) {
        void api
          .upsertCustomPrintProfile({
            scope: 'filament',
            name: saveAsName,
            brand: activeBrand,
            model: activeModel,
            basePreset: nextFilamentName,
            source: 'imported',
            values: nextFilament,
          })
          .catch(() => undefined);
      }
      if (applyPrinter && Object.keys(parsed.printer).length > 0) {
        void api
          .upsertCustomPrintProfile({
            scope: 'machine',
            name: saveAsName,
            brand: activeBrand,
            model: activeModel,
            basePreset: nextMachineName,
            source: 'imported',
            values: nextPrinter,
          })
          .catch(() => undefined);
      }
    }

    const adaptSummary =
      adaptedImport.report.adapted.length > 0 || adaptedImport.report.stripped.length > 0
        ? bi(
            ` (tự quy đổi ${adaptedImport.report.adapted.length}, lọc ${adaptedImport.report.stripped.length} thông số không hỗ trợ trên máy này)`,
            ` (adapted ${adaptedImport.report.adapted.length}, stripped ${adaptedImport.report.stripped.length} unsupported params)`,
          )
        : '';
    setNotice(
      bi(
        `Đã nạp "${parsed.suggestedName}" (${parsed.formatLabel}) — đồng bộ ${parsed.matchedCount} thông số${adaptSummary}${saveAsName ? ` & lưu Preset "${saveAsName}"` : ''}!`,
        `Imported "${parsed.suggestedName}" (${parsed.formatLabel}) — synced ${parsed.matchedCount} params${adaptSummary}${saveAsName ? ` & saved "${saveAsName}"` : ''}!`,
      ),
    );
  };

  // Auto-sync Machine, Process & Filament profiles across Elegoo, Bambu Lab, Anycubic & FlashForge
  // while preserving user-tuned overrides safely via adaptProfileCrossBrand
  useEffect(() => {
    if (!selectedPrinter) return;
    const isBambu = selectedPrinter.brand === 'bambu';
    const isFlashForge =
      !isBambu &&
      (selectedPrinter.brand === 'flashforge' || selectedPrinter.model.toLowerCase().includes('creator-5'));
    const isAnycubic =
      !isBambu &&
      !isFlashForge &&
      (selectedPrinter.brand === 'anycubic' || selectedPrinter.name.toLowerCase().includes('kobra'));
    const targetBrand: 'elegoo' | 'anycubic' | 'bambu' | 'flashforge' = isBambu
      ? 'bambu'
      : isFlashForge
        ? 'flashforge'
        : isAnycubic
          ? 'anycubic'
          : 'elegoo';
    const mModel = selectedPrinter.model.toLowerCase();

    const curMachine = SLICER_PRESETS.machinePresets.find((m) => m.name === machinePresetName);
    const curProc = SLICER_PRESETS.processPresets.find((p) => p.name === processPresetName);
    const curFil = SLICER_PRESETS.filamentPresets.find((f) => f.name === filamentPresetName);
    const activeMatCode = inferMaterialCode(String(filamentValues.filament_type ?? curFil?.filamentType ?? 'PLA'));
    const defaults = resolveDefaultBrandPresets(targetBrand, mModel, activeMatCode);
    const nextPrinterKey = `${targetBrand}:${mModel}`;
    const printerModelSwitched =
      prevSelectedPrinterKeyRef.current !== null && prevSelectedPrinterKeyRef.current !== nextPrinterKey;
    prevSelectedPrinterKeyRef.current = nextPrinterKey;

    const brandChanged =
      (curMachine && curMachine.brand !== targetBrand) ||
      (curProc && curProc.brand !== targetBrand) ||
      (curFil && curFil.brand !== targetBrand);

    if (!brandChanged && !printerModelSwitched) return;

    const fromNozzleMm = Number(printerValues.nozzle_diameter ?? 0.4);
    const targetMachine = defaults.machine;
    const targetNozzleMm = Number(targetMachine?.values.nozzle_diameter ?? 0.4);
    const procDelta = extractModifiedDelta(processValues, baseProcessValues, SLICER_SCHEMA.options);
    const filDelta = extractModifiedDelta(filamentValues, baseFilamentValues, SLICER_SCHEMA.options);
    const targetCap = getPrinterCapabilityProfile(targetBrand, mModel);
    const targetFilter = getBrandSchemaFilter(targetCap);
    const targetEnv = buildTargetPrinterEnvelope(
      targetBrand,
      mModel,
      targetNozzleMm,
      targetCap,
      targetMachine?.values,
    );

    const adapted = adaptProfileCrossBrand({
      sourceBrand: curMachine?.brand ?? curProc?.brand ?? curFil?.brand,
      fromNozzleMm,
      materialCode: activeMatCode,
      processDelta: procDelta,
      filamentDelta: filDelta,
      targetBaseMachine: targetMachine?.values ?? printerValues,
      targetBaseFilament: defaults.filament?.values ?? filamentValues,
      targetBaseProcess: defaults.process?.values ?? processValues,
      targetEnvelope: targetEnv,
      targetFilter,
    });

    if (targetMachine) {
      setMachinePresetName(targetMachine.name);
      setPrinterValues(adapted.machine);
      setActiveStrategyIds([]);
      setPreOptimizeSnapshot(null);
      setSliceDirty(true);
    }
    if (defaults.process) {
      setProcessPresetName(defaults.process.name);
      setProcessValues(adapted.process);
    }
    if (defaults.filament) {
      setFilamentPresetName(defaults.filament.name);
      setFilamentValues(adapted.filament);
      setProjectFilaments((prev) => syncPrimarySpoolFromFilamentMap(adapted.filament, prev, defaults.filament?.name));
    }

    const { preserved, adapted: adaptedItems, stripped } = adapted.report;
    if (preserved.length + adaptedItems.length + stripped.length > 0) {
      setNotice(
        bi(
          `Đã chuyển sang ${targetBrand.toUpperCase()} (${activeMatCode}): giữ ${preserved.length}, quy đổi ${adaptedItems.length}, lọc ${stripped.length} thông số không tương thích.`,
          `Switched to ${targetBrand.toUpperCase()} (${activeMatCode}): preserved ${preserved.length}, adapted ${adaptedItems.length}, stripped ${stripped.length} incompatible params.`,
        ),
      );
    }
  }, [
    selectedPrinter?.id,
    selectedPrinter?.brand,
    selectedPrinter?.model,
    selectedPrinter?.name,
    machinePresetName,
    processPresetName,
    filamentPresetName,
  ]);

  const refreshWorkerStatus = async () => {
    try {
      setWorkerStatus(await api.getSlicerStatus());
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    void refreshWorkerStatus();
  }, []);

  // Load verified PrinterTunedProfile for the active printer + material so AI Quality Engine uses calibrated values
  useEffect(() => {
    if (!selectedPrinter?.id) {
      setTunedProfile(null);
      return;
    }
    let cancelled = false;
    void api
      .getPrinterTunedProfile(selectedPrinter.id, settings.materialCode)
      .then((prof) => {
        if (!cancelled) setTunedProfile(prof ?? null);
      })
      .catch(() => {
        if (!cancelled) setTunedProfile(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPrinter?.id, settings.materialCode]);

  const pushUndoSnapshot = useCallback(() => {
    const snap: SceneUndoSnapshot = {
      stlFiles: stlFiles.map((f) => ({
        ...f,
        paintColor: f.paintColor ? { ...f.paintColor } : undefined,
        paintSupport: f.paintSupport ? { ...f.paintSupport } : undefined,
        paintSeam: f.paintSeam ? { ...f.paintSeam } : undefined,
        paintFuzzy: f.paintFuzzy ? { ...f.paintFuzzy } : undefined,
        layerRanges: f.layerRanges
          ? f.layerRanges.map((r) => ({ ...r, overrides: { ...r.overrides } }))
          : undefined,
      })),
      plates: plates.map((p) => ({ ...p, stlIds: [...p.stlIds] })),
      objectTransforms: { ...objectTransforms },
      objectOverrides: { ...objectOverrides },
    };
    setUndoStack((prev) => [...prev.slice(-24), snap]);
    setRedoStack([]);
  }, [stlFiles, plates, objectTransforms, objectOverrides]);

  const handleDeleteObjectById = useCallback(
    (id: string) => {
      const target = stlFiles.find((x) => x.id === id);
      if (!target) return;
      pushUndoSnapshot();
      setStlFiles((prev) => prev.filter((x) => x.id !== id));
      setPlates((prev) => prev.map((p) => ({ ...p, stlIds: p.stlIds.filter((x) => x !== id) })));
      setSelectedStlIds((prev) => prev.filter((x) => x !== id));
      setSliceDirty(true);
      setNotice(
        bi(
          `Đã xóa "${target.filename}". Bấm Ctrl+Z để hoàn tác.`,
          `Deleted "${target.filename}". Press Ctrl+Z to undo.`,
        ),
      );
    },
    [stlFiles, pushUndoSnapshot, bi],
  );

  const handleRemoveSelected = useCallback(() => {
    if (selectedStlIds.length === 0) return;
    if (selectedStlIds.length === 1) {
      handleDeleteObjectById(selectedStlIds[0]);
      return;
    }
    const delSet = new Set(selectedStlIds);
    const count = stlFiles.filter((x) => delSet.has(x.id)).length;
    if (count === 0) return;
    pushUndoSnapshot();
    setStlFiles((prev) => prev.filter((x) => !delSet.has(x.id)));
    setPlates((prev) => prev.map((p) => ({ ...p, stlIds: p.stlIds.filter((x) => !delSet.has(x)) })));
    setSelectedStlIds([]);
    setSliceDirty(true);
    setNotice(
      bi(
        `Đã xóa ${count} vật thể đang chọn. Bấm Ctrl+Z để hoàn tác.`,
        `Deleted ${count} selected objects. Press Ctrl+Z to undo.`,
      ),
    );
  }, [selectedStlIds, stlFiles, handleDeleteObjectById, pushUndoSnapshot, bi]);

  // Keyboard shortcuts (M=Move, R=Rotate, S=Scale, F=Lay on Face, N=Color Paint, Ctrl+A=Select All, Del/Backspace=Delete, 1..9=Assign Filament, Ctrl+Z/Y=Undo/Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      if (
        stageMode !== 'prepare' ||
        printerModalOpen ||
        filamentModalOpen ||
        profileModalOpen ||
        flushModalOpen ||
        heightRangeModalOpen ||
        booleanModalOpen ||
        printMappingOpen
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        const activePl = plates.find((p) => p.id === activePlateId) ?? plates[0];
        if (activePl && activePl.stlIds.length > 0) {
          setSelectedStlIds([...activePl.stlIds]);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (viewportContextMenu) setViewportContextMenu(null);
        else if (cutPanelOpen || primitiveMenuOpen || textPanelOpen || varLayerOpen) {
          setCutPanelOpen(false);
          setPrimitiveMenuOpen(false);
          setTextPanelOpen(false);
          setVarLayerOpen(false);
        } else if (inlineFilamentCreateOpen) setInlineFilamentCreateOpen(false);
        else if (gizmoTool !== 'orbit') setGizmoTool('orbit');
        else setSelectedStlIds([]);
      } else if (k === 'm') setGizmoTool('translate');
      else if (k === 'r') setGizmoTool('rotate');
      else if (k === 's') setGizmoTool('scale');
      else if (k === 'a' && !e.ctrlKey && !e.metaKey && plateStlFiles.length > 0) {
        e.preventDefault();
        handle2dAutoArrange();
      } else if (k === 'c' && !e.ctrlKey && !e.metaKey && selectedStlId) {
        e.preventDefault();
        setPrimitiveMenuOpen(false);
        setTextPanelOpen(false);
        setVarLayerOpen(false);
        setGizmoTool('orbit');
        setCutPanelOpen((v) => !v);
      } else if (k === 't' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setCutPanelOpen(false);
        setPrimitiveMenuOpen(false);
        setVarLayerOpen(false);
        setGizmoTool('orbit');
        setTextPanelOpen((v) => !v);
      } else if (k === 'u' && !e.ctrlKey && !e.metaKey && plateStlFiles.length > 0) {
        e.preventDefault();
        setCutPanelOpen(false);
        setPrimitiveMenuOpen(false);
        setTextPanelOpen(false);
        setVarLayerOpen(false);
        setGizmoTool((t) => (t === 'measure' ? 'orbit' : 'measure'));
      } else if (k === 'f' && selectedStlId) {
        setCutPanelOpen(false);
        setPrimitiveMenuOpen(false);
        setTextPanelOpen(false);
        setVarLayerOpen(false);
        setGizmoTool((t) => (t === 'lay_face' ? 'orbit' : 'lay_face'));
      } else if (k === 'n' && selectedStlId) {
        setCutPanelOpen(false);
        setPrimitiveMenuOpen(false);
        setTextPanelOpen(false);
        setVarLayerOpen(false);
        if (projectFilaments.length < 2) {
          setProjectFilaments((prev) => [
            ...prev,
            { id: 2, material: 'PLA', colorHex: '#f97316', nozzleTemp: 215, bedTemp: 60 },
          ]);
        }
        setGizmoTool((t) => (t === 'paint_color' ? 'orbit' : 'paint_color'));
      }
      else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        selectedStlIds.length > 0
      ) {
        e.preventDefault();
        handleRemoveSelected();
      } else if (/^[1-9]$/.test(k) && selectedStlIds.length > 0) {
        const idx = Number(k);
        if (idx <= projectFilaments.length) {
          assignExtruderToObjects(selectedStlIds, idx);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    stageMode,
    selectedStlId,
    selectedStlIds,
    gizmoTool,
    plates,
    activePlateId,
    printerModalOpen,
    filamentModalOpen,
    profileModalOpen,
    flushModalOpen,
    heightRangeModalOpen,
    booleanModalOpen,
    printMappingOpen,
    projectFilaments.length,
    undoStack,
    redoStack,
    handleRemoveSelected,
  ]);

  // Poll active slice job until completed or failed (fixed race condition: never cancel G-code fetch when status flips to completed!)
  const activePollJobId =
    sliceJob && (sliceJob.status === 'queued' || sliceJob.status === 'slicing') ? sliceJob.id : null;

  useEffect(() => {
    if (!activePollJobId) return;
    const trackedJobId = activePollJobId;
    activeSliceJobIdRef.current = trackedJobId;
    let unmounted = false;
    let pollBusy = false;
    let consecutiveErrors = 0;

    const timer = setInterval(() => {
      if (pollBusy || unmounted || activeSliceJobIdRef.current !== trackedJobId) return;
      pollBusy = true;
      void api
        .getSliceJob(trackedJobId)
        .then(async (updated) => {
          consecutiveErrors = 0;
          if (unmounted || activeSliceJobIdRef.current !== trackedJobId) return;
          if (updated.status === 'queued' || updated.status === 'slicing') {
            setSlicePhase(updated.status);
            setSliceJob(updated);
            return;
          }
          // Job finished (completed or failed) — stop polling immediately BEFORE fetching G-code!
          clearInterval(timer);
          if (updated.status === 'completed') {
            setSlicePhase('loading_gcode');
            const gc = await api.getSliceJobGcode(updated.id);
            if (unmounted || activeSliceJobIdRef.current !== trackedJobId) return;
            setSlicedGcode({ filename: gc.filename, text: gc.gcodeText });
            setActiveSliceRecordId(updated.result?.sliceRecordId ?? null);
            const parsed = parseGcodeText(gc.gcodeText, hwProfile.maxGcodeSegments);
            setGcodeParsed(parsed);
            setPreviewMinLayer(1);
            setPreviewLayer(parsed.layers.length);
            if ((parsed.filamentUsage && parsed.filamentUsage.length > 1) || updated.settings?.enablePrimeTower) {
              setColorScheme('filament');
            }
            setSliceJob(updated);
            setSlicePhase(null);
            setStageMode('preview');
            setNotice(
              `Sliced "${gc.filename}" in ${updated.durationMs ?? 0}ms${updated.cacheHit ? ' (SHA-256 Cache Hit)' : ''}.`,
            );
            void refreshWorkerStatus();
            const recordId = updated.result?.sliceRecordId;
            if (recordId) {
              window.setTimeout(() => {
                if (activeSliceJobIdRef.current !== trackedJobId) return;
                const thumb = thumbnailCaptureRef.current?.();
                if (thumb && thumb.length > 100) {
                  void api
                    .updateSliceHistoryThumbnail(recordId, {
                      thumbnailBase64: `data:image/png;base64,${thumb}`,
                    })
                    .catch(() => {});
                }
              }, 800);
            }
          } else if (updated.status === 'failed') {
            setSliceJob(updated);
            setSlicePhase(null);
            onError(updated.error || 'Slicing failed on worker');
          }
        })
        .catch((err) => {
          consecutiveErrors++;
          if (consecutiveErrors >= 5 && !unmounted && activeSliceJobIdRef.current === trackedJobId) {
            clearInterval(timer);
            setSlicePhase(null);
            onError((err as Error)?.message || 'Lost connection to slicer backend while polling job');
          }
        })
        .finally(() => {
          pollBusy = false;
        });
    }, 850);
    return () => {
      unmounted = true;
      clearInterval(timer);
    };
  }, [activePollJobId, hwProfile.maxGcodeSegments, onError]);

  // Toolhead step playback animation in Preview mode
  useEffect(() => {
    if (!isPlayingToolhead || stageMode !== 'preview' || !gcodeParsed) return;
    const timer = setInterval(() => {
      setPreviewStepPercent((pct) => {
        if (pct >= 100) {
          setIsPlayingToolhead(false);
          return 100;
        }
        return Math.min(100, pct + 2);
      });
    }, 60);
    return () => clearInterval(timer);
  }, [isPlayingToolhead, stageMode, gcodeParsed]);

  const activePlate = useMemo(
    () => plates.find((p) => p.id === activePlateId) ?? plates[0],
    [plates, activePlateId],
  );
  const plateStlFiles = useMemo(() => {
    if (!activePlate) return stlFiles;
    const idSet = new Set(activePlate.stlIds);
    return stlFiles.filter((f) => idSet.has(f.id));
  }, [stlFiles, activePlate]);

  const handleAddPlate = () => {
    const nextNum = plates.length + 1;
    const id = `plate-${Date.now()}`;
    setPlates((prev) => [...prev, { id, name: `Plate ${nextNum}`, stlIds: [] }]);
    setActivePlateId(id);
    setSelectedStlId(null);
    setStageMode('prepare');
  };

  const handleRemovePlate = (plateId: string) => {
    if (plates.length <= 1) return;
    const target = plates.find((p) => p.id === plateId);
    const removeIds = new Set(target?.stlIds ?? []);
    setStlFiles((prev) => prev.filter((f) => !removeIds.has(f.id)));
    setPlates((prev) => {
      const next = prev.filter((p) => p.id !== plateId);
      if (activePlateId === plateId && next[0]) setActivePlateId(next[0].id);
      return next;
    });
  };

  const toggleRoleVisibility = (roleId: number) => {
    setHiddenRoles((prev) => (prev.includes(roleId) ? prev.filter((r) => r !== roleId) : [...prev, roleId]));
  };

  const lastTransformUndoTsRef = useRef<number>(0);

  const updateTransformField = (field: keyof ObjectTransform, value: number) => {
    if (!selectedStlId || !selectedTransform) return;
    const now = Date.now();
    if (now - lastTransformUndoTsRef.current > 600) {
      pushUndoSnapshot();
      lastTransformUndoTsRef.current = now;
    }
    const next = { ...selectedTransform, [field]: Number.isFinite(value) ? value : 0 };
    setSelectedTransform(next);
    setObjectTransforms((prev) => ({ ...prev, [selectedStlId]: next }));
    setExternalTransform((prev) => ({
      id: selectedStlId,
      transform: next,
      seq: (prev?.seq ?? 0) + 1,
    }));
  };

  const updateTransformBatch = (patch: Partial<ObjectTransform>) => {
    if (!selectedStlId || !selectedTransform) return;
    const now = Date.now();
    if (now - lastTransformUndoTsRef.current > 600) {
      pushUndoSnapshot();
      lastTransformUndoTsRef.current = now;
    }
    const next: ObjectTransform = { ...selectedTransform, ...patch };
    setSelectedTransform(next);
    setObjectTransforms((prev) => ({ ...prev, [selectedStlId]: next }));
    setExternalTransform((prev) => ({
      id: selectedStlId,
      transform: next,
      seq: (prev?.seq ?? 0) + 1,
    }));
  };

  const nudgeSelectedObjects = (dx: number, dy: number, dz: number) => {
    if (selectedStlIds.length === 0) return;
    const selectedSet = new Set(selectedStlIds);
    const items: Array<{ id: string; transform: ObjectTransform }> = [];
    setObjectTransforms((prev) => {
      const nextMap = { ...prev };
      for (const stl of stlFiles) {
        if (!selectedSet.has(stl.id)) continue;
        const base = prev[stl.id] ??
          stl.initialTransform ?? {
            posX: 0,
            posY: 0,
            posZ: Number((stl.parsed.sizeMm.z / 2).toFixed(2)),
            rotX: 0,
            rotY: 0,
            rotZ: 0,
            scaleX: 100,
            scaleY: 100,
            scaleZ: 100,
          };
        const updated: ObjectTransform = {
          ...base,
          posX: Number((base.posX + dx).toFixed(2)),
          posY: Number((base.posY + dy).toFixed(2)),
          posZ: Math.max(
            Number(((stl.parsed.sizeMm.z * (base.scaleZ / 100)) / 2).toFixed(2)),
            Number((base.posZ + dz).toFixed(2)),
          ),
        };
        nextMap[stl.id] = updated;
        items.push({ id: stl.id, transform: updated });
      }
      return nextMap;
    });
    if (items.length > 0) {
      const primary = items.find((i) => i.id === selectedStlId) ?? items[items.length - 1];
      setSelectedTransform(primary.transform);
      setExternalTransforms((prev) => ({ items, seq: (prev?.seq ?? 0) + 1 }));
      setSliceDirty(true);
    }
  };

  const rotateSelectedObjectsZ = (deltaDeg: number) => {
    if (selectedStlIds.length === 0) return;
    const selectedSet = new Set(selectedStlIds);
    const targets = stlFiles.filter((s) => selectedSet.has(s.id));
    if (targets.length === 0) return;
    const getBase = (stl: LoadedStl): ObjectTransform =>
      objectTransforms[stl.id] ??
      stl.initialTransform ?? {
        posX: 0,
        posY: 0,
        posZ: Number((stl.parsed.sizeMm.z / 2).toFixed(2)),
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        scaleX: 100,
        scaleY: 100,
        scaleZ: 100,
      };
    const bases = targets.map((s) => ({ id: s.id, base: getBase(s) }));
    const cx = bases.reduce((acc, b) => acc + b.base.posX, 0) / bases.length;
    const cy = bases.reduce((acc, b) => acc + b.base.posY, 0) / bases.length;
    const rad = (deltaDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const items: Array<{ id: string; transform: ObjectTransform }> = bases.map(({ id, base }) => {
      const rx = base.posX - cx;
      const ry = base.posY - cy;
      return {
        id,
        transform: {
          ...base,
          posX: Number((cx + rx * cos - ry * sin).toFixed(2)),
          posY: Number((cy + rx * sin + ry * cos).toFixed(2)),
          rotZ: Number((((base.rotZ + deltaDeg + 180) % 360 + 360) % 360 - 180).toFixed(2)),
        },
      };
    });
    setObjectTransforms((prev) => {
      const nextMap = { ...prev };
      for (const item of items) nextMap[item.id] = item.transform;
      return nextMap;
    });
    const primary = items.find((i) => i.id === selectedStlId) ?? items[items.length - 1];
    if (primary) setSelectedTransform(primary.transform);
    setExternalTransforms((prev) => ({ items, seq: (prev?.seq ?? 0) + 1 }));
    setSliceDirty(true);
  };

  const slicedGcodeLines = useMemo(() => (slicedGcode ? slicedGcode.text.split(/\r?\n/) : []), [slicedGcode]);

  const loadedGcodeStamp = useMemo(
    () => (slicedGcode ? parseGcodeTargetStamp(slicedGcode.text) : { brand: null, model: null }),
    [slicedGcode],
  );
  const gcodeTargetMismatch = useMemo(() => {
    if (!slicedGcode || (!loadedGcodeStamp.brand && !loadedGcodeStamp.model)) return false;
    if (loadedGcodeStamp.brand && loadedGcodeStamp.brand !== activeCapability.brand) return true;
    if (loadedGcodeStamp.model && loadedGcodeStamp.model !== activeCapability.model) return true;
    return false;
  }, [slicedGcode, loadedGcodeStamp, activeCapability]);
  const loadedStampTag =
    loadedGcodeStamp.brand || loadedGcodeStamp.model
      ? (loadedGcodeStamp.model || loadedGcodeStamp.brand || '').toUpperCase()
      : null;

  const activeLayerGcodeSnippet = useMemo(() => {
    if (!gcodeInspectorOpen || slicedGcodeLines.length === 0 || !gcodeParsed) return '';
    const range = gcodeParsed.layerLineRanges?.[previewLayer - 1];
    if (!range) return '';
    return slicedGcodeLines
      .slice(range.startLine, Math.min(range.endLine + 1, range.startLine + 120))
      .join('\n');
  }, [gcodeInspectorOpen, slicedGcodeLines, gcodeParsed, previewLayer]);

  // Ported ElegooSlicer ConfigManipulation::toggle_print_fff_options dependency rules
  const processRules = useMemo(
    () => evaluateProcessConfigRules(processValues, printerValues, processScope === 'global'),
    [processValues, printerValues, processScope],
  );

  // Full Pre-Slice & Pre-Print Validation (ported from Print::validate() + PrePrintChecker.cpp)
  const preCheckDiagnostics = useMemo(() => {
    const maxObj = plateStlFiles.reduce(
      (acc, f) => ({
        x: Math.max(acc.x, f.parsed.sizeMm.x),
        y: Math.max(acc.y, f.parsed.sizeMm.y),
        z: Math.max(acc.z, f.parsed.sizeMm.z),
      }),
      { x: 0, y: 0, z: 0 },
    );
    return runPreSliceAndPrintChecks({
      processValues,
      printerValues,
      buildVolume,
      printerBrand: selectedPrinter?.brand,
      plateObjectCount: plateStlFiles.length,
      maxObjectSizeMm: maxObj,
      printerOnline: selectedPrinter?.live?.connectionState === 'connected',
      printerBusy,
      bedStatus: selectedPrinter?.bedStatus,
    });
  }, [
    processValues,
    printerValues,
    buildVolume,
    selectedPrinter?.brand,
    selectedPrinter?.live?.connectionState,
    selectedPrinter?.bedStatus,
    printerBusy,
    plateStlFiles,
  ]);

  const hasBlockingSliceError = useMemo(
    () => preCheckDiagnostics.some((d) => d.level === 'error'),
    [preCheckDiagnostics],
  );

  const handleSelectStl = useCallback(
    (id: string | null, opts?: { additive?: boolean; range?: boolean }) => {
      if (!id) {
        setSelectedStlIds([]);
        return;
      }
      const owner = plates.find((p) => p.stlIds.includes(id));
      if (owner && owner.id !== activePlate?.id) {
        setActivePlateId(owner.id);
        setSelectedStlIds([id]);
        return;
      }
      if (opts?.range && selectedStlId) {
        const ordered = plateStlFiles.map((f) => f.id);
        const a = ordered.indexOf(selectedStlId);
        const b = ordered.indexOf(id);
        if (a >= 0 && b >= 0) {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          setSelectedStlIds(ordered.slice(lo, hi + 1));
          return;
        }
      }
      if (opts?.additive) {
        setSelectedStlIds((prev) =>
          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
        return;
      }
      setSelectedStlIds([id]);
    },
    [plates, activePlate?.id, selectedStlId, plateStlFiles],
  );

  const handleMoveStlToPlate = (stlIdOrIds: string | string[], targetPlateId: string) => {
    const ids = Array.isArray(stlIdOrIds) ? stlIdOrIds : [stlIdOrIds];
    const idSet = new Set(ids);
    setPlates((prev) => {
      const targetExists = prev.some((p) => p.id === targetPlateId);
      if (!targetExists) return prev;
      let changed = false;
      const next = prev.map((p) => {
        if (p.id === targetPlateId) {
          const toAdd = ids.filter((id) => !p.stlIds.includes(id));
          if (toAdd.length > 0) changed = true;
          return toAdd.length > 0 ? { ...p, stlIds: [...p.stlIds, ...toAdd] } : p;
        }
        const filtered = p.stlIds.filter((id) => !idSet.has(id));
        if (filtered.length !== p.stlIds.length) changed = true;
        return filtered.length !== p.stlIds.length ? { ...p, stlIds: filtered } : p;
      });
      return changed ? next : prev;
    });
    setActivePlateId(targetPlateId);
  };

  // Helper: create a LoadedStl from raw Float32Array positions and attach to active plate
  const addPositionsAsStl = (filename: string, positions: Float32Array, replaceId?: string) => {
    pushUndoSnapshot();
    const buf = encodePositionsToBinaryStl(positions);
    const parsed = parseStlBuffer(buf, hwProfile.maxTriangles);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const item: LoadedStl = {
      id,
      filename,
      parsed,
      stlBase64: arrayBufferToBase64(buf),
      color: MODEL_COLORS[stlFiles.length % MODEL_COLORS.length],
    };
    setStlFiles((prev) => (replaceId ? [...prev.filter((x) => x.id !== replaceId), item] : [...prev, item]));
    setPlates((prev) =>
      prev.map((p) => {
        if (p.id !== activePlate?.id) return p;
        const baseIds = replaceId ? p.stlIds.filter((x) => x !== replaceId) : p.stlIds;
        return { ...p, stlIds: [...baseIds, id] };
      }),
    );
    setSelectedStlId(id);
    setStageMode('prepare');
    return item;
  };

  const handleCloneSelected = () => {
    const targets = stlFiles.filter((f) => selectedStlIds.includes(f.id));
    if (targets.length === 0) return;
    if (targets.length === 1) {
      const src = targets[0];
      const copyName = src.filename.replace(/\.stl$/i, '_copy.stl');
      addPositionsAsStl(copyName, new Float32Array(src.parsed.positions));
      setNotice(`Cloned "${src.filename}" onto ${activePlate?.name ?? 'Plate 1'}.`);
      return;
    }
    pushUndoSnapshot();
    const clonedItems: LoadedStl[] = [];
    const clonedTransforms: Record<string, ObjectTransform> = {};
    for (const src of targets) {
      const copyName = src.filename.replace(/\.stl$/i, '_copy.stl');
      const buf = encodePositionsToBinaryStl(new Float32Array(src.parsed.positions));
      const parsed = parseStlBuffer(buf, hwProfile.maxTriangles);
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const srcTr = objectTransforms[src.id];
      const nextTr: ObjectTransform | undefined = srcTr
        ? { ...srcTr, posX: Number((srcTr.posX + 20).toFixed(2)), posY: Number((srcTr.posY + 20).toFixed(2)) }
        : undefined;
      clonedItems.push({
        id,
        filename: copyName,
        parsed,
        stlBase64: arrayBufferToBase64(buf),
        color: src.color,
        extruder: src.extruder,
        role: src.role,
        paintColor: src.paintColor ? { ...src.paintColor } : undefined,
        paintSupport: src.paintSupport ? { ...src.paintSupport } : undefined,
        paintSeam: src.paintSeam ? { ...src.paintSeam } : undefined,
        initialTransform: nextTr,
      });
      if (nextTr) clonedTransforms[id] = nextTr;
    }
    setStlFiles((prev) => [...prev, ...clonedItems]);
    setPlates((prev) =>
      prev.map((p) =>
        p.id === activePlate?.id ? { ...p, stlIds: [...p.stlIds, ...clonedItems.map((c) => c.id)] } : p,
      ),
    );
    if (Object.keys(clonedTransforms).length > 0) {
      setObjectTransforms((prev) => ({ ...prev, ...clonedTransforms }));
    }
    setSelectedStlIds(clonedItems.map((c) => c.id));
    setSliceDirty(true);
    setNotice(
      bi(
        `Đã nhân bản ${clonedItems.length} vật thể trên ${activePlate?.name ?? 'Plate 1'}.`,
        `Cloned ${clonedItems.length} objects onto ${activePlate?.name ?? 'Plate 1'}.`,
      ),
    );
  };

  const handleCloneCopies = (copies: number) => {
    const count = Math.max(1, Math.min(40, Math.round(copies || 1)));
    const targets = stlFiles.filter((f) => selectedStlIds.includes(f.id));
    if (targets.length === 0) return;
    pushUndoSnapshot();
    const clonedItems: LoadedStl[] = [];
    for (let c = 0; c < count; c++) {
      for (const src of targets) {
        const copyName = src.filename.replace(/(\.(stl|obj))?$/i, `_copy${c + 1}.stl`);
        const buf = encodePositionsToBinaryStl(new Float32Array(src.parsed.positions));
        const parsed = parseStlBuffer(buf, hwProfile.maxTriangles);
        const id = `${Date.now()}-${c}-${Math.random().toString(36).slice(2, 6)}`;
        clonedItems.push({
          id,
          filename: copyName,
          parsed,
          stlBase64: arrayBufferToBase64(buf),
          color: src.color,
          extruder: src.extruder,
          role: src.role,
          paintColor: src.paintColor ? { ...src.paintColor } : undefined,
          paintSupport: src.paintSupport ? { ...src.paintSupport } : undefined,
          paintSeam: src.paintSeam ? { ...src.paintSeam } : undefined,
        });
      }
    }
    const nextPlateItems = [...plateStlFiles, ...clonedItems];
    const layoutItems = nextPlateItems.map((f) => {
      const tr = objectTransforms[f.id];
      const sx = (tr?.scaleX ?? 100) / 100;
      const sy = (tr?.scaleY ?? 100) / 100;
      return { id: f.id, widthMm: f.parsed.sizeMm.x * sx, depthMm: f.parsed.sizeMm.y * sy };
    });
    const packed = compute2dAutoArrange(layoutItems, buildVolume.x, buildVolume.y, 8);
    const arrangeMap: Record<string, { posX: number; posY: number }> = {};
    const nextTransforms: Record<string, ObjectTransform> = { ...objectTransforms };
    for (const p of packed) {
      arrangeMap[p.id] = { posX: p.posX, posY: p.posY };
      const existing = nextTransforms[p.id];
      const itemRef = nextPlateItems.find((x) => x.id === p.id);
      nextTransforms[p.id] = {
        posX: p.posX,
        posY: p.posY,
        posZ: existing?.posZ ?? Number(((itemRef?.parsed.sizeMm.z ?? 10) / 2).toFixed(2)),
        rotX: existing?.rotX ?? 0,
        rotY: existing?.rotY ?? 0,
        rotZ: existing?.rotZ ?? 0,
        scaleX: existing?.scaleX ?? 100,
        scaleY: existing?.scaleY ?? 100,
        scaleZ: existing?.scaleZ ?? 100,
      };
    }
    for (const ci of clonedItems) {
      if (arrangeMap[ci.id]) {
        ci.initialTransform = nextTransforms[ci.id];
      }
    }
    setStlFiles((prev) => [...prev, ...clonedItems]);
    setPlates((prev) =>
      prev.map((p) =>
        p.id === activePlate?.id ? { ...p, stlIds: [...p.stlIds, ...clonedItems.map((ci) => ci.id)] } : p,
      ),
    );
    setObjectTransforms(nextTransforms);
    setArrangePositions((prev) => ({ seq: (prev?.seq ?? 0) + 1, map: arrangeMap }));
    setSelectedStlIds(clonedItems.map((c) => c.id));
    setSliceDirty(true);
    setNotice(
      bi(
        `Đã nhân bản ${clonedItems.length} bản sao và tự động xếp trên ${activePlate?.name ?? 'Plate 1'}.`,
        `Cloned ${clonedItems.length} copies and arranged onto ${activePlate?.name ?? 'Plate 1'}.`,
      ),
    );
  };

  const handleCenterSelected = () => {
    const targets = stlFiles.filter((f) => selectedStlIds.includes(f.id));
    if (targets.length === 0) return;
    pushUndoSnapshot();
    const bases = targets.map((s) => ({
      id: s.id,
      tr: objectTransforms[s.id] ?? {
        posX: 0,
        posY: 0,
        posZ: Number((s.parsed.sizeMm.z / 2).toFixed(2)),
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        scaleX: 100,
        scaleY: 100,
        scaleZ: 100,
      },
    }));
    const avgX = bases.reduce((acc, b) => acc + b.tr.posX, 0) / bases.length;
    const avgY = bases.reduce((acc, b) => acc + b.tr.posY, 0) / bases.length;
    const items = bases.map((b) => ({
      id: b.id,
      transform: {
        ...b.tr,
        posX: Number((b.tr.posX - avgX).toFixed(2)),
        posY: Number((b.tr.posY - avgY).toFixed(2)),
      },
    }));
    setObjectTransforms((prev) => {
      const next = { ...prev };
      for (const item of items) next[item.id] = item.transform;
      return next;
    });
    const primary = items.find((i) => i.id === selectedStlId) ?? items[items.length - 1];
    if (primary) setSelectedTransform(primary.transform);
    setExternalTransforms((prev) => ({ items, seq: (prev?.seq ?? 0) + 1 }));
    setSliceDirty(true);
    setNotice(bi('Đã căn vật thể về tâm bàn in (0, 0).', 'Centered selection on build plate (0, 0).'));
  };

  const handleExportSelectedStl = () => {
    if (!selectedStl) return;
    const tr = objectTransforms[selectedStl.id] ?? selectedTransform;
    const baked = tr ? bakeStlTransform(selectedStl.parsed.positions, tr) : selectedStl.parsed.positions;
    const buf = encodePositionsToBinaryStl(baked);
    const blob = new Blob([buf], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedStl.filename.toLowerCase().endsWith('.stl')
      ? selectedStl.filename
      : `${selectedStl.filename}.stl`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(bi(`Đã xuất file ${a.download}.`, `Exported ${a.download}.`));
  };

  const replaceStlGeometryPreservingMeta = (targetId: string, positions: Float32Array, resetRotation = false) => {
    const buf = encodePositionsToBinaryStl(positions);
    const parsed = parseStlBuffer(buf, hwProfile.maxTriangles);
    const stlBase64 = arrayBufferToBase64(buf);
    setStlFiles((prev) => prev.map((f) => (f.id === targetId ? { ...f, parsed, stlBase64 } : f)));
    if (resetRotation) {
      const cur = objectTransforms[targetId];
      if (cur) {
        const nextTr: ObjectTransform = { ...cur, rotX: 0, rotY: 0, rotZ: 0, posZ: 0 };
        setObjectTransforms((prev) => ({ ...prev, [targetId]: nextTr }));
        if (targetId === selectedStlId) setSelectedTransform(nextTr);
        setExternalTransform((prev) => ({ id: targetId, transform: nextTr, seq: (prev?.seq ?? 0) + 1 }));
      }
    }
    setSliceDirty(true);
  };

  const handleAutoOrientSelected = () => {
    if (!selectedStl) return;
    pushUndoSnapshot();
    const oriented = autoOrientStlFlattestBase(selectedStl.parsed.positions);
    replaceStlGeometryPreservingMeta(selectedStl.id, oriented, true);
    setNotice(
      bi(
        `Đã tự động xoay mặt đáy phẳng nhất cho "${selectedStl.filename}" (giữ nguyên màu & thiết lập).`,
        `Auto-oriented "${selectedStl.filename}" to flattest base contact.`,
      ),
    );
  };

  const handleAutoOrientPlate = () => {
    if (plateStlFiles.length === 0) return;
    pushUndoSnapshot();
    const resetItems: Array<{ id: string; transform: ObjectTransform }> = [];
    setStlFiles((prev) =>
      prev.map((f) => {
        if (!activePlate?.stlIds.includes(f.id)) return f;
        const oriented = autoOrientStlFlattestBase(f.parsed.positions);
        const buf = encodePositionsToBinaryStl(oriented);
        const parsed = parseStlBuffer(buf, hwProfile.maxTriangles);
        const cur = objectTransforms[f.id];
        if (cur) {
          resetItems.push({ id: f.id, transform: { ...cur, rotX: 0, rotY: 0, rotZ: 0, posZ: 0 } });
        }
        return { ...f, parsed, stlBase64: arrayBufferToBase64(buf) };
      }),
    );
    if (resetItems.length > 0) {
      setObjectTransforms((prev) => {
        const next = { ...prev };
        for (const it of resetItems) next[it.id] = it.transform;
        return next;
      });
      setExternalTransforms((prev) => ({ items: resetItems, seq: (prev?.seq ?? 0) + 1 }));
    }
    setSliceDirty(true);
    setNotice(
      bi(
        `Đã Auto-Orient toàn bộ ${plateStlFiles.length} vật thể trên ${activePlate?.name ?? 'Plate 1'}.`,
        `Auto-oriented all ${plateStlFiles.length} object(s) on ${activePlate?.name ?? 'Plate 1'}.`,
      ),
    );
  };

  const handleMirrorSelected = (axis: 'x' | 'y' | 'z') => {
    if (!selectedStl) return;
    pushUndoSnapshot();
    const mirrored = mirrorStlAxis(selectedStl.parsed.positions, axis);
    replaceStlGeometryPreservingMeta(selectedStl.id, mirrored, false);
    setNotice(
      bi(
        `Đã lật gương "${selectedStl.filename}" theo trục ${axis.toUpperCase()}.`,
        `Mirrored "${selectedStl.filename}" along ${axis.toUpperCase()} axis.`,
      ),
    );
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnap = undoStack[undoStack.length - 1];
    const curSnap: SceneUndoSnapshot = {
      stlFiles,
      plates,
      objectTransforms,
      objectOverrides,
    };
    setRedoStack((r) => [...r.slice(-24), curSnap]);
    setUndoStack((u) => u.slice(0, -1));
    setStlFiles(prevSnap.stlFiles);
    setPlates(prevSnap.plates);
    setObjectTransforms(prevSnap.objectTransforms);
    setObjectOverrides(prevSnap.objectOverrides);
    const restoredItems = Object.entries(prevSnap.objectTransforms).map(([id, transform]) => ({ id, transform }));
    if (restoredItems.length > 0) {
      setExternalTransforms((prev) => ({ items: restoredItems, seq: (prev?.seq ?? 0) + 1 }));
    }
    if (selectedStlId && prevSnap.objectTransforms[selectedStlId]) {
      setSelectedTransform(prevSnap.objectTransforms[selectedStlId]);
    }
    setSliceDirty(true);
    setNotice(bi('Đã hoàn tác thao tác trên bàn in (Undo).', 'Undid last scene change.'));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnap = redoStack[redoStack.length - 1];
    const curSnap: SceneUndoSnapshot = {
      stlFiles,
      plates,
      objectTransforms,
      objectOverrides,
    };
    setUndoStack((u) => [...u.slice(-24), curSnap]);
    setRedoStack((r) => r.slice(0, -1));
    setStlFiles(nextSnap.stlFiles);
    setPlates(nextSnap.plates);
    setObjectTransforms(nextSnap.objectTransforms);
    setObjectOverrides(nextSnap.objectOverrides);
    const restoredItems = Object.entries(nextSnap.objectTransforms).map(([id, transform]) => ({ id, transform }));
    if (restoredItems.length > 0) {
      setExternalTransforms((prev) => ({ items: restoredItems, seq: (prev?.seq ?? 0) + 1 }));
    }
    if (selectedStlId && nextSnap.objectTransforms[selectedStlId]) {
      setSelectedTransform(nextSnap.objectTransforms[selectedStlId]);
    }
    setSliceDirty(true);
    setNotice(bi('Đã làm lại thao tác (Redo).', 'Redid scene change.'));
  };

  const syncFilamentsFromPrinter = () => {
    const liveSlots = selectedPrinter?.live?.filamentSlots ?? [];
    const usable = liveSlots.filter((s) => s.status !== 'empty' && s.material.toLowerCase() !== 'empty');
    const source = usable.length > 0 ? usable : liveSlots;
    if (source.length === 0) {
      setNotice(bi('Máy in chưa báo dữ liệu khay nhựa AMS/ACE.', 'No live AMS/ACE slots reported yet.'));
      return;
    }
    const synced: ProjectFilament[] = source.slice(0, 16).map((s, idx) => {
      const mat = inferMaterialCode(s.material || 'PLA');
      return {
        id: idx + 1,
        material: mat,
        colorHex: /^#[0-9a-fA-F]{6}$/.test(s.colorHex) ? s.colorHex : MODEL_COLORS[idx % MODEL_COLORS.length],
        nozzleTemp: mat === 'ABS' ? 260 : mat === 'PETG' ? 245 : mat === 'TPU' ? 225 : 220,
        bedTemp: mat === 'ABS' ? 100 : mat === 'PETG' ? 75 : mat === 'TPU' ? 45 : 60,
      };
    });
    setProjectFilaments(synced);
    setFlushVolumesMatrix(computeAutoFlushMatrix(synced, 1.0));
    setStlFiles((prev) =>
      prev.map((f) => {
        const ext = Math.min(synced.length, Math.max(1, f.extruder ?? 1));
        return { ...f, extruder: ext, color: synced[ext - 1]?.colorHex || f.color };
      }),
    );
    setSliceDirty(true);
    setNotice(
      bi(
        `Đã đồng bộ ${synced.length} cuộn nhựa từ ${selectedPrinter?.name ?? 'máy in'} vào Dự án!`,
        `Synced ${synced.length} filament spools from ${selectedPrinter?.name ?? 'printer'}!`,
      ),
    );
  };

  const addProjectFilament = () => {
    if (projectFilaments.length >= 16) return;
    const nextIdx = projectFilaments.length;
    const palette = ['#00AE42', '#3B82F6', '#EF4444', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#F8FAFC'];
    const nextF: ProjectFilament = {
      id: nextIdx + 1,
      material: settings.materialCode,
      colorHex: palette[nextIdx % palette.length],
      nozzleTemp: settings.nozzleTemp,
      bedTemp: settings.bedTemp,
    };
    const nextList = [...projectFilaments, nextF];
    setProjectFilaments(nextList);
    setFlushVolumesMatrix(computeAutoFlushMatrix(nextList, 1.0));
    setSliceDirty(true);
  };

  const removeProjectFilament = (index: number) => {
    if (projectFilaments.length <= 1) return;
    const nextList = projectFilaments.filter((_, i) => i !== index).map((f, idx) => ({ ...f, id: idx + 1 }));
    setProjectFilaments(nextList);
    setFlushVolumesMatrix(computeAutoFlushMatrix(nextList, 1.0));
    setStlFiles((prev) =>
      prev.map((f) => {
        const ext = Math.min(nextList.length, Math.max(1, f.extruder ?? 1));
        return { ...f, extruder: ext, color: nextList[ext - 1]?.colorHex || f.color };
      }),
    );
    setSliceDirty(true);
  };

  const updateProjectFilament = (index: number, patch: Partial<ProjectFilament>) => {
    setProjectFilaments((prev) => {
      const next = prev.map((f, i) => (i === index ? { ...f, ...patch } : f));
      if (patch.colorHex) {
        setStlFiles((files) =>
          files.map((item) =>
            (item.extruder ?? 1) === index + 1 ? { ...item, color: patch.colorHex! } : item,
          ),
        );
      }
      return next;
    });
    setSliceDirty(true);
  };

  const assignExtruderToObjects = (stlIds: string[], extruderId: number) => {
    if (stlIds.length === 0) return;
    const safeExt = Math.max(1, Math.min(projectFilaments.length, extruderId));
    const col = projectFilaments[safeExt - 1]?.colorHex || MODEL_COLORS[(safeExt - 1) % MODEL_COLORS.length];
    const idSet = new Set(stlIds);
    pushUndoSnapshot();
    setStlFiles((prev) => prev.map((f) => (idSet.has(f.id) ? { ...f, extruder: safeExt, color: col } : f)));
    setSliceDirty(true);
  };

  const assignExtruderToObject = (stlId: string, extruderId: number) => {
    if (selectedStlIds.length > 1 && selectedStlIds.includes(stlId)) {
      assignExtruderToObjects(selectedStlIds, extruderId);
      return;
    }
    assignExtruderToObjects([stlId], extruderId);
  };

  const handleSplitToParts = () => {
    if (!selectedStl) return;
    const parts = splitStlToParts(selectedStl.parsed.positions);
    if (parts.length <= 1) {
      setNotice(
        bi(
          `"${selectedStl.filename}" chỉ có 1 khối liền — hãy dùng Tô Màu 3D (N) để tô nhiều màu lên từng mặt!`,
          `"${selectedStl.filename}" is a single shell — use 3D Color Painting (N) to paint individual faces!`,
        ),
      );
      return;
    }
    pushUndoSnapshot();
    const baseName = selectedStl.filename.replace(/\.stl$/i, '');
    const groupId = selectedStl.objectGroupId || `asm_${Date.now()}`;
    const removeId = selectedStl.id;
    const parentTr = objectTransforms[removeId] ??
      selectedTransform ?? {
        posX: 0,
        posY: 0,
        posZ: 0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        scaleX: 100,
        scaleY: 100,
        scaleZ: 100,
      };
    const created: LoadedStl[] = parts.map((pt, idx) => {
      const buf = encodePositionsToBinaryStl(pt.positions);
      const parsed = parseStlBuffer(buf, hwProfile.maxTriangles);
      const ext = Math.min(projectFilaments.length, (idx % projectFilaments.length) + 1);
      const col = projectFilaments[ext - 1]?.colorHex || MODEL_COLORS[idx % MODEL_COLORS.length];
      return {
        id: `${Date.now()}-p${idx}-${Math.random().toString(36).slice(2, 5)}`,
        filename: `${baseName}_part${idx + 1}.stl`,
        parsed,
        stlBase64: arrayBufferToBase64(buf),
        color: col,
        extruder: ext,
        role: 'normal',
        objectGroupId: groupId,
        groupName: baseName,
        localOffsetMm: pt.localOffsetMm,
        initialTransform: {
          ...parentTr,
          posX: Number((parentTr.posX + pt.localOffsetMm.x).toFixed(2)),
          posY: Number((parentTr.posY + pt.localOffsetMm.y).toFixed(2)),
          posZ: Number((parentTr.posZ + pt.localOffsetMm.z).toFixed(2)),
        },
      };
    });
    setStlFiles((prev) => [...prev.filter((x) => x.id !== removeId), ...created]);
    setPlates((prev) =>
      prev.map((p) =>
        p.id === activePlate?.id
          ? { ...p, stlIds: [...p.stlIds.filter((x) => x !== removeId), ...created.map((c) => c.id)] }
          : p,
      ),
    );
    setSelectedStlId(created[0]?.id ?? null);
    setProcessScope('objects');
    setSliceDirty(true);
    setNotice(
      bi(
        `Đã tách "${selectedStl.filename}" thành ${created.length} bộ phận (Parts) giữ nguyên tọa độ ghép — chọn từng màu nhựa ở tab Vật thể!`,
        `Split "${selectedStl.filename}" into ${created.length} aligned parts — assign filament colors in Objects tab!`,
      ),
    );
  };

  const handleAssemblePlateParts = () => {
    const selectedOnPlate = plateStlFiles.filter((f) => selectedStlIds.includes(f.id));
    const targets = selectedOnPlate.length >= 2 ? selectedOnPlate : plateStlFiles;
    if (targets.length < 2) {
      setNotice(
        bi(
          'Cần ít nhất 2 vật thể trên bàn in (hoặc đang chọn) để gộp thành cụm (Assembly).',
          'Need at least 2 objects on plate (or selected) to assemble.',
        ),
      );
      return;
    }
    pushUndoSnapshot();
    const gid = `asm_${Date.now()}`;
    const gName = targets[0].filename.replace(/\.stl$/i, '') + '_assembly';
    const targetIds = new Set(targets.map((f) => f.id));
    setStlFiles((prev) =>
      prev.map((f) => (targetIds.has(f.id) ? { ...f, objectGroupId: gid, groupName: gName } : f)),
    );
    setSliceDirty(true);
    setNotice(
      bi(
        `Đã gộp ${targets.length} phần thành cụm Assembly "${gName}" (giữ nguyên màu nhựa từng phần).`,
        `Assembled ${targets.length} parts into "${gName}" (preserving per-part filament colors).`,
      ),
    );
  };

  const handleAddVolumePrimitive = (shape: 'cube' | 'cylinder' | 'sphere', role: 'negative' | 'modifier') => {
    pushUndoSnapshot();
    const pos = shape === 'sphere' ? createSphereStl(20) : createPrimitiveStl(shape, 20);
    const buf = encodePositionsToBinaryStl(pos);
    const parsed = parseStlBuffer(buf, hwProfile.maxTriangles);
    const target = selectedStl;
    const gid = target ? target.objectGroupId || `asm_${target.id}` : null;
    const gName = target ? target.groupName || target.filename.replace(/\.stl$/i, '') : `${role}_${shape}`;
    const targetTr = target ? objectTransforms[target.id] : undefined;
    const id = `${Date.now()}-${role}-${Math.random().toString(36).slice(2, 5)}`;
    const newItem: LoadedStl = {
      id,
      filename: `${role === 'negative' ? 'Negative' : 'Modifier'}_${shape}.stl`,
      parsed,
      stlBase64: arrayBufferToBase64(buf),
      color: role === 'negative' ? '#ef4444' : '#f59e0b',
      role,
      extruder: 1,
      objectGroupId: gid,
      groupName: gName,
      initialTransform: targetTr ? { ...targetTr } : undefined,
    };
    setStlFiles((prev) => [
      ...prev.map((f) =>
        target && f.id === target.id && gid ? { ...f, objectGroupId: gid, groupName: gName } : f,
      ),
      newItem,
    ]);
    setPlates((prev) =>
      prev.map((p) => (p.id === activePlate?.id ? { ...p, stlIds: [...p.stlIds, id] } : p)),
    );
    if (role === 'modifier') {
      setObjectOverrides((prev) => ({
        ...prev,
        [id]: { sparse_infill_density: '50%', wall_loops: 4 },
      }));
    }
    setSelectedStlId(id);
    setProcessScope('objects');
    setPrimitiveMenuOpen(false);
    setSliceDirty(true);
    setNotice(
      role === 'negative'
        ? bi(
            'Đã thêm Khối Khoét Lỗ (Negative Part) — kéo vào vị trí cần đục lỗ trên mẫu!',
            'Added Negative Part — position it where you want a hole subtracted!',
          )
        : bi(
            'Đã thêm Khối Modifier (mặc định Infill 50%, 4 tường) — chỉnh thông số riêng ở tab Vật thể!',
            'Added Modifier Part (default 50% infill, 4 walls) — edit its overrides in Objects tab!',
          ),
    );
  };

  const handleRunMeshBoolean = async (idA: string, idB: string, op: MeshBooleanOp) => {
    const partA = plateStlFiles.find((f) => f.id === idA);
    const partB = plateStlFiles.find((f) => f.id === idB);
    if (!partA || !partB || cutBusy) return;
    setCutBusy(true);
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../../lib/stl-joint-csg.worker.ts', import.meta.url), {
        type: 'module',
      });
      const trA = objectTransforms[partA.id];
      const trB = objectTransforms[partB.id];
      const posA = bakeStlTransform(partA.parsed.positions, trA);
      const posB = bakeStlTransform(partB.parsed.positions, trB);
      const res = await new Promise<{ stlBuffer: ArrayBuffer; triangles: number; durationMs: number }>(
        (resolve, reject) => {
          worker!.onmessage = (ev: MessageEvent) => {
            if (ev.data?.ok) resolve(ev.data);
            else reject(new Error(ev.data?.error || 'Mesh Boolean failed'));
          };
          worker!.onerror = (ev) => reject(new Error(ev.message || 'Worker error'));
          worker!.postMessage(
            {
              action: 'boolean',
              positionsA: posA,
              offsetA: {
                x: trA?.posX ?? 0,
                y: trA?.posY ?? 0,
                z: partA.role === 'negative' || partA.role === 'modifier' ? (trA?.posZ ?? 0) : 0,
              },
              positionsB: posB,
              offsetB: {
                x: trB?.posX ?? 0,
                y: trB?.posY ?? 0,
                z: partB.role === 'negative' || partB.role === 'modifier' ? (trB?.posZ ?? 0) : 0,
              },
              op,
            },
            [posA.buffer, posB.buffer],
          );
        },
      );
      pushUndoSnapshot();
      const parsed = parseStlBuffer(res.stlBuffer, hwProfile.maxTriangles);
      const id = `${Date.now()}-bool-${Math.random().toString(36).slice(2, 5)}`;
      const fname = `${partA.filename.replace(/\.stl$/i, '')}_${op}.stl`;
      const created: LoadedStl = {
        id,
        filename: fname,
        parsed,
        stlBase64: arrayBufferToBase64(res.stlBuffer),
        color: partA.color,
        extruder: partA.extruder ?? 1,
        role: 'normal',
      };
      const removeIds = new Set([partA.id, partB.id]);
      setStlFiles((prev) => [...prev.filter((f) => !removeIds.has(f.id)), created]);
      setPlates((prev) =>
        prev.map((p) =>
          p.id === activePlate?.id ? { ...p, stlIds: [...p.stlIds.filter((x) => !removeIds.has(x)), id] } : p,
        ),
      );
      setSelectedStlId(id);
      setBooleanModalOpen(false);
      setSliceDirty(true);
      setNotice(
        bi(
          `Đã chạy Mesh Boolean (${op.toUpperCase()}) thành công (${res.triangles.toLocaleString()} tam giác, ${res.durationMs}ms).`,
          `Mesh Boolean (${op.toUpperCase()}) succeeded (${res.triangles.toLocaleString()} tris, ${res.durationMs}ms).`,
        ),
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      worker?.terminate();
      setCutBusy(false);
    }
  };

  const handleLayOnFace = (id: string, faceNormalStl: [number, number, number]) => {
    const curTr = objectTransforms[id] ?? {
      posX: 0,
      posY: 0,
      posZ: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      scaleX: 100,
      scaleY: 100,
      scaleZ: 100,
    };
    pushUndoSnapshot();
    const rot = computeLayOnFaceRotation(faceNormalStl, curTr);
    const nextTr: ObjectTransform = { ...curTr, ...rot, posZ: 0 };
    setObjectTransforms((prev) => ({ ...prev, [id]: nextTr }));
    if (id === selectedStlId) setSelectedTransform(nextTr);
    setExternalTransform((prev) => ({ id, transform: nextTr, seq: (prev?.seq ?? 0) + 1 }));
    setGizmoTool('orbit');
    setSliceDirty(true);
    setNotice(bi('Đã xoay mặt vừa chọn úp phẳng xuống bàn in!', 'Laid selected face flat onto build plate!'));
  };

  const handle2dAutoArrange = () => {
    if (plateStlFiles.length === 0) return;
    pushUndoSnapshot();
    const items = plateStlFiles.map((f) => {
      const tr = objectTransforms[f.id];
      const sx = (tr?.scaleX ?? 100) / 100;
      const sy = (tr?.scaleY ?? 100) / 100;
      const rawW = f.parsed.sizeMm.x * sx;
      const rawD = f.parsed.sizeMm.y * sy;
      const rz = ((tr?.rotZ ?? 0) * Math.PI) / 180;
      const c = Math.abs(Math.cos(rz));
      const s = Math.abs(Math.sin(rz));
      return { id: f.id, widthMm: rawW * c + rawD * s, depthMm: rawW * s + rawD * c };
    });
    const packed = compute2dAutoArrange(items, buildVolume.x, buildVolume.y, 8);
    const map: Record<string, { posX: number; posY: number }> = {};
    for (const p of packed) map[p.id] = { posX: p.posX, posY: p.posY };
    setArrangePositions((prev) => ({ seq: (prev?.seq ?? 0) + 1, map }));
    setSliceDirty(true);
    const overflow = packed.filter((p) => !p.fits).length;
    setNotice(
      overflow > 0
        ? bi(
            `Đã xếp gọn 2D (${overflow} mẫu vượt kích thước bàn, hãy thêm bàn in phụ).`,
            `2D Arranged (${overflow} item(s) overflow bed — add another plate).`,
          )
        : bi(
            `Đã tự động xếp gọn 2D tối ưu cho ${packed.length} vật thể trên bàn in.`,
            `2D Nesting arranged ${packed.length} object(s) cleanly on plate.`,
          ),
    );
  };

  const handlePaintTriangles = (
    stlId: string,
    kind: 'color' | 'support' | 'seam' | 'fuzzy',
    updates: Record<number, number>,
  ) => {
    if (Object.keys(updates).length === 0) return;
    pushUndoSnapshot();
    setStlFiles((prev) =>
      prev.map((f) => {
        if (f.id !== stlId) return f;
        const field =
          kind === 'color'
            ? 'paintColor'
            : kind === 'support'
              ? 'paintSupport'
              : kind === 'fuzzy'
                ? 'paintFuzzy'
                : 'paintSeam';
        const nextMap = { ...(f[field] ?? {}) };
        for (const [k, v] of Object.entries(updates)) {
          const idx = Number(k);
          if (v === 0) delete nextMap[idx];
          else nextMap[idx] = v;
        }
        return { ...f, [field]: nextMap };
      }),
    );
    if (kind === 'fuzzy' && objectOverrides[stlId]?.fuzzy_skin !== 'external') {
      handleObjectOverrideChange(stlId, 'fuzzy_skin', 'external');
    }
    setSliceDirty(true);
  };

  const handleClearSelectedPaint = () => {
    if (!selectedStlId) return;
    const field =
      gizmoTool === 'paint_color'
        ? 'paintColor'
        : gizmoTool === 'paint_support'
          ? 'paintSupport'
          : gizmoTool === 'paint_fuzzy'
            ? 'paintFuzzy'
            : 'paintSeam';
    pushUndoSnapshot();
    setStlFiles((prev) => prev.map((f) => (f.id === selectedStlId ? { ...f, [field]: {} } : f)));
    setSliceDirty(true);
  };

  const handlePlaceBrimEar = (pt: [number, number, number]) => {
    const r = Math.max(4, Math.min(30, brimEarRadiusMm));
    const disc = createPrimitiveStl('disc', r * 2);
    // Flatten disc to 1-layer brim height (0.24mm)
    for (let i = 2; i < disc.length; i += 3) {
      disc[i] = disc[i] > 0.01 ? 0.24 : 0;
    }
    const created = addPositionsAsStl(`brim_ear_${Math.round(r)}mm.stl`, disc);
    if (created) {
      const tr: ObjectTransform = {
        posX: pt[0],
        posY: pt[1],
        posZ: 0.12,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        scaleX: 100,
        scaleY: 100,
        scaleZ: 100,
      };
      setObjectTransforms((prev) => ({ ...prev, [created.id]: tr }));
      setExternalTransform((prev) => ({ id: created.id, transform: tr, seq: (prev?.seq ?? 0) + 1 }));
      setNotice(
        bi(
          `Đã gắn tai Brim (${r}mm) tại (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}).`,
          `Placed ${r}mm Brim Ear at (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}).`,
        ),
      );
    }
  };

  const handleAddSvgFromText = (svgText: string, label: string) => {
    const pos = extrudeSvgToStlPositions(svgText, svgSizeMm, svgDepthMm);
    if (!pos) {
      onError(bi('Không đọc được hình học đóng từ file SVG này.', 'No closed shapes found in SVG.'));
      return;
    }
    const created = addPositionsAsStl(`svg_${label}.stl`, pos);
    if (created && svgRole !== 'normal') {
      setStlFiles((prev) => prev.map((x) => (x.id === created.id ? { ...x, role: svgRole } : x)));
    }
    setSvgPanelOpen(false);
    setNotice(
      bi(
        `Đã tạo khối 3D SVG "${label}" (${svgSizeMm}mm × dày ${svgDepthMm}mm).`,
        `Created 3D SVG "${label}" (${svgSizeMm}mm × ${svgDepthMm}mm).`,
      ),
    );
  };

  const handleAssemblePick = (pick: {
    stlId: string;
    point: [number, number, number];
    normal: [number, number, number];
  }) => {
    if (!assemblePickA || assemblePickA.stlId === pick.stlId) {
      setAssemblePickA(pick);
      setNotice(
        bi(
          'Bước 2: Click mặt phẳng đích trên vật thể thứ 2 để ghép khớp.',
          'Step 2: Click target face on the second object to mate.',
        ),
      );
      return;
    }
    // Translate Object A so Point A meets Point B + Gap along Normal B
    const trA = objectTransforms[assemblePickA.stlId] ?? {
      posX: 0,
      posY: 0,
      posZ: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      scaleX: 100,
      scaleY: 100,
      scaleZ: 100,
    };
    const dx = pick.point[0] + pick.normal[0] * assembleGapMm - assemblePickA.point[0];
    const dy = pick.point[1] + pick.normal[1] * assembleGapMm - assemblePickA.point[1];
    const dz = pick.point[2] + pick.normal[2] * assembleGapMm - assemblePickA.point[2];
    const nextTr: ObjectTransform = {
      ...trA,
      posX: Number((trA.posX + dx).toFixed(2)),
      posY: Number((trA.posY + dy).toFixed(2)),
      posZ: Math.max(0, Number((trA.posZ + dz).toFixed(2))),
    };
    pushUndoSnapshot();
    setObjectTransforms((prev) => ({ ...prev, [assemblePickA.stlId]: nextTr }));
    setExternalTransform((prev) => ({
      id: assemblePickA.stlId,
      transform: nextTr,
      seq: (prev?.seq ?? 0) + 1,
    }));
    setAssemblePickA(null);
    setNotice(bi('Đã ghép khớp 2 vật thể thành công!', 'Assembled both objects flush!'));
  };

  const handleApplyHollow = () => {
    if (!selectedStl) return;
    pushUndoSnapshot();
    const lineW = Number(processValues.line_width ?? 0.42) || 0.42;
    const wallLoops = Math.max(2, Math.round(hollowWallMm / lineW));
    handleObjectOverrideChange(selectedStl.id, 'sparse_infill_density', '0%');
    handleObjectOverrideChange(selectedStl.id, 'wall_loops', wallLoops);
    handleObjectOverrideChange(selectedStl.id, 'top_shell_layers', wallLoops);
    handleObjectOverrideChange(selectedStl.id, 'bottom_shell_layers', wallLoops);
    setNotice(
      bi(
        `Đã làm rỗng "${selectedStl.filename}" (thành ${hollowWallMm}mm ≈ ${wallLoops} lớp vỏ, Infill 0%).`,
        `Hollowed "${selectedStl.filename}" (${hollowWallMm}mm ≈ ${wallLoops} walls, 0% infill).`,
      ),
    );
  };

  const handleAddDrainHole = () => {
    if (!selectedStl) return;
    const cyl = createPrimitiveStl('cylinder', Math.max(2, Math.min(30, drainHoleDiaMm)));
    const created = addPositionsAsStl(`drain_hole_${drainHoleDiaMm}mm.stl`, cyl);
    if (created) {
      const tr = objectTransforms[selectedStl.id] ?? selectedTransform;
      setStlFiles((prev) => prev.map((x) => (x.id === created.id ? { ...x, role: 'negative' } : x)));
      const holeTr: ObjectTransform = {
        posX: tr?.posX ?? 0,
        posY: tr?.posY ?? 0,
        posZ: 4,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        scaleX: 100,
        scaleY: 100,
        scaleZ: 100,
      };
      setObjectTransforms((prev) => ({ ...prev, [created.id]: holeTr }));
      setExternalTransform((prev) => ({ id: created.id, transform: holeTr, seq: (prev?.seq ?? 0) + 1 }));
      setNotice(
        bi(
          `Đã chèn lỗ thoát Ø${drainHoleDiaMm}mm (Negative Cylinder) ở đáy mẫu.`,
          `Added Ø${drainHoleDiaMm}mm drain hole (Negative Cylinder) at model base.`,
        ),
      );
    }
  };

  const handleExportProject3mf = async () => {
    if (plateStlFiles.length === 0) return;
    try {
      const parts = plateStlFiles.map((f) => {
        const tr = objectTransforms[f.id];
        const hasRotScale =
          tr &&
          (Math.abs(tr.rotX) > 1e-3 ||
            Math.abs(tr.rotY) > 1e-3 ||
            Math.abs(tr.rotZ) > 1e-3 ||
            Math.abs(tr.scaleX - 100) > 1e-3 ||
            Math.abs(tr.scaleY - 100) > 1e-3 ||
            Math.abs(tr.scaleZ - 100) > 1e-3);
        let stlBytes: Uint8Array;
        if (hasRotScale && tr) {
          stlBytes = new Uint8Array(encodePositionsToBinaryStl(bakeStlTransform(f.parsed.positions, tr)));
        } else {
          const bin = atob(f.stlBase64);
          stlBytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) stlBytes[i] = bin.charCodeAt(i);
        }
        return {
          filename: f.filename,
          stlBytes,
          objectGroupId: f.objectGroupId ?? null,
          groupName: f.groupName,
          role: f.role ?? 'normal',
          extruder: f.extruder ?? 1,
          placement: tr ? { x: tr.posX, y: tr.posY, z: tr.posZ } : { x: 0, y: 0, z: 0 },
          overrides: objectOverrides[f.id] ?? {},
          layerRanges: f.layerRanges ?? [],
          paintColor: f.paintColor,
          paintSupport: f.paintSupport,
          paintSeam: f.paintSeam,
        };
      });
      const syncedFils = syncPrimarySpoolFromFilamentMap(filamentValues, projectFilaments);
      const bytes = await exportProjectTo3mf({
        parts,
        filaments: syncedFils,
        buildVolumeMm: buildVolume,
        plateName: activePlate?.name ?? 'Plate 1',
        processValues,
        filamentValues,
        printerValues,
        printerModel: selectedPrinter ? `${selectedPrinter.brand} ${selectedPrinter.model}` : undefined,
        printerSettingsId: machinePresetName,
        printSettingsId: processPresetName,
      });
      const blob = new Blob([new Uint8Array(bytes)], {
        type: 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(plateStlFiles[0]?.filename || 'project').replace(/\.stl$/i, '')}.3mf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        bi(
          'Đã xuất file dự án .3MF tương thích BambuStudio / ElegooSlicer!',
          'Exported full multi-color .3MF project!',
        ),
      );
    } catch (err) {
      onError((err as Error).message);
    }
  };

  const handleSplitObjects = () => {
    if (!selectedStl) return;
    const parts = splitStlToObjects(selectedStl.parsed.positions);
    if (parts.length <= 1) {
      setNotice(`"${selectedStl.filename}" is a single connected shell (cannot split further).`);
      return;
    }
    pushUndoSnapshot();
    const baseName = selectedStl.filename.replace(/\.stl$/i, '');
    const removeId = selectedStl.id;
    const created: LoadedStl[] = parts.map((pos, idx) => {
      const buf = encodePositionsToBinaryStl(pos);
      const parsed = parseStlBuffer(buf, hwProfile.maxTriangles);
      const ext = Math.min(projectFilaments.length, (idx % projectFilaments.length) + 1);
      return {
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        filename: `${baseName}_obj${idx + 1}.stl`,
        parsed,
        stlBase64: arrayBufferToBase64(buf),
        color:
          projectFilaments[ext - 1]?.colorHex || MODEL_COLORS[(stlFiles.length + idx) % MODEL_COLORS.length],
        extruder: ext,
        role: 'normal',
      };
    });
    setStlFiles((prev) => [...prev.filter((x) => x.id !== removeId), ...created]);
    setPlates((prev) =>
      prev.map((p) =>
        p.id === activePlate?.id
          ? {
              ...p,
              stlIds: [...p.stlIds.filter((x) => x !== removeId), ...created.map((c) => c.id)],
            }
          : p,
      ),
    );
    setSelectedStlId(created[0]?.id ?? null);
    setArrangeSignal((n) => n + 1);
    setNotice(`Split "${selectedStl.filename}" into ${created.length} separate objects.`);
  };

  const handlePerformCut = async () => {
    if (!selectedStl || cutBusy) return;
    setCutBusy(true);
    setNotice(
      cutJointType === 'none'
        ? `Cutting "${selectedStl.filename}" along ${cutAxis.toUpperCase()}=${cutPlaneZ}mm (Web Worker)...`
        : `Building watertight CSG "${cutJointType}" joint on "${selectedStl.filename}" (Web Worker)...`,
    );
    let worker: Worker | null = null;
    try {
      // Run BVH-CSG off the main thread in a dedicated Web Worker (0 UI freeze, 100% RAM reclaimed on terminate!)
      worker = new Worker(new URL('../../lib/stl-joint-csg.worker.ts', import.meta.url), {
        type: 'module',
      });
      const posCopy = bakeStlTransform(selectedStl.parsed.positions, selectedTransform);
      const result = await new Promise<{
        parts: Array<{ suffix: string; label: string; stlBuffer: ArrayBuffer }>;
        durationMs: number;
      }>((resolve, reject) => {
        if (!worker) return reject(new Error('Worker failed to initialize'));
        worker.onmessage = (ev: MessageEvent) => {
          const data = ev.data as
            | {
                ok: true;
                parts: Array<{ suffix: string; label: string; stlBuffer: ArrayBuffer }>;
                durationMs: number;
              }
            | { ok: false; error: string };
          if (data.ok) resolve({ parts: data.parts, durationMs: data.durationMs });
          else reject(new Error(data.error));
        };
        worker.onerror = (err) => reject(new Error(err.message || 'Web Worker CSG error'));
        worker.postMessage(
          {
            action: 'cut',
            positions: posCopy,
            options: {
              axis: cutAxis,
              positionMm: cutPlaneZ,
              jointType: cutJointType,
              sizeMm: cutJointSizeMm,
              depthMm: cutJointDepthMm,
              toleranceMm: cutJointTolMm,
              offsetUMm: cutJointOffsetU,
              offsetVMm: cutJointOffsetV,
              flipDirection: cutFlipDir,
              localRadiusMm: cutLocalEnabled ? cutLocalRadiusMm : 0,
            },
          },
          [posCopy.buffer],
        );
      });

      if (result.parts.length < 2) {
        onError(
          `Cut plane ${cutAxis.toUpperCase()}=${cutPlaneZ}mm does not split "${selectedStl.filename}" into 2 pieces.`,
        );
        return;
      }

      const baseName = selectedStl.filename.replace(/\.stl$/i, '');
      const removeId = selectedStl.id;
      const created: LoadedStl[] = result.parts.map((part, idx) => {
        const parsed = parseStlBuffer(part.stlBuffer, hwProfile.maxTriangles);
        return {
          id: `${Date.now()}-cut-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          filename: `${baseName}_${part.suffix}.stl`,
          parsed,
          stlBase64: arrayBufferToBase64(part.stlBuffer),
          color: MODEL_COLORS[(stlFiles.length + idx) % MODEL_COLORS.length],
        };
      });

      setStlFiles((prev) => [...prev.filter((x) => x.id !== removeId), ...created]);
      setPlates((prev) =>
        prev.map((p) =>
          p.id === activePlate?.id
            ? {
                ...p,
                stlIds: [...p.stlIds.filter((x) => x !== removeId), ...created.map((c) => c.id)],
              }
            : p,
        ),
      );
      setSelectedStlId(created[0].id);
      setCutPanelOpen(false);
      setSliceDirty(true);
      setArrangeSignal((n) => n + 1);
      setNotice(
        `Cut "${selectedStl.filename}" (${cutAxis.toUpperCase()}=${cutPlaneZ}mm, joint: ${cutJointType}, tol: ${cutJointTolMm}mm) → ${created.length} watertight STL parts in ${result.durationMs}ms.`,
      );
    } catch (err) {
      onError((err as Error).message || 'CSG Cut & Joint failed');
    } finally {
      worker?.terminate();
      setCutBusy(false);
    }
  };

  /** AI Mesh Decimation (meshoptimizer WASM inside Web Worker): reduces dense AI STLs (e.g. 500k -> 60k tris) */
  const handleDecimateSelected = async (ratio: number) => {
    if (!selectedStl || cutBusy) return;
    setCutBusy(true);
    setNotice(
      `Decimating "${selectedStl.filename}" (${selectedStl.parsed.triangleCount.toLocaleString()} tris → ${Math.round(ratio * 100)}%) via WASM...`,
    );
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../../lib/stl-joint-csg.worker.ts', import.meta.url), {
        type: 'module',
      });
      const posCopy = bakeStlTransform(selectedStl.parsed.positions, selectedTransform);
      const res = await new Promise<{
        originalTriangles: number;
        simplifiedTriangles: number;
        stlBuffer: ArrayBuffer;
        durationMs: number;
      }>((resolve, reject) => {
        if (!worker) return reject(new Error('Worker failed'));
        worker.onmessage = (ev: MessageEvent) => {
          const data = ev.data as
            | {
                ok: true;
                originalTriangles: number;
                simplifiedTriangles: number;
                stlBuffer: ArrayBuffer;
                durationMs: number;
              }
            | { ok: false; error: string };
          if (data.ok) resolve(data);
          else reject(new Error(data.error));
        };
        worker.onerror = (err) => reject(new Error(err.message || 'WASM Decimate error'));
        worker.postMessage({ action: 'decimate', positions: posCopy, targetRatio: ratio }, [posCopy.buffer]);
      });

      const parsed = parseStlBuffer(res.stlBuffer, hwProfile.maxTriangles);
      const updated: LoadedStl = {
        ...selectedStl,
        parsed,
        stlBase64: arrayBufferToBase64(res.stlBuffer),
      };
      setStlFiles((prev) => prev.map((x) => (x.id === selectedStl.id ? updated : x)));
      setSliceDirty(true);
      setNotice(
        bi(
          `Giảm lưới xong "${selectedStl.filename}": ${res.originalTriangles.toLocaleString()} → ${res.simplifiedTriangles.toLocaleString()} tam giác trong ${res.durationMs}ms!`,
          `Decimated "${selectedStl.filename}": ${res.originalTriangles.toLocaleString()} → ${res.simplifiedTriangles.toLocaleString()} triangles in ${res.durationMs}ms!`,
        ),
      );
    } catch (err) {
      onError((err as Error).message || 'Mesh decimation failed');
    } finally {
      worker?.terminate();
      setCutBusy(false);
    }
  };

  /** Tab 2 ("Joint A <-> B"): CSG Joint directly between 2 already-separated parts */
  const handleJoinTwoParts = async () => {
    if (cutBusy) return;
    const partA = plateStlFiles.find((f) => f.id === joinPartAId) ?? plateStlFiles[0];
    const partB =
      plateStlFiles.find((f) => f.id === joinPartBId && f.id !== partA?.id) ??
      plateStlFiles.find((f) => f.id !== partA?.id);
    if (!partA || !partB) {
      onError(
        bi(
          'Cần ít nhất 2 mảnh STL trên bàn in để tạo khớp nối A ↔ B.',
          'At least 2 STL parts on the build plate are required for A ↔ B joint generation.',
        ),
      );
      return;
    }
    const jt = cutJointType === 'none' ? 'plug' : cutJointType;
    setCutBusy(true);
    setNotice(
      bi(
        `Tạo khớp "${jt}" giữa "${partA.filename}" ↔ "${partB.filename}" (Web Worker)...`,
        `Building "${jt}" joint between "${partA.filename}" ↔ "${partB.filename}" (Web Worker)...`,
      ),
    );
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../../lib/stl-joint-csg.worker.ts', import.meta.url), {
        type: 'module',
      });
      const posA = new Float32Array(partA.parsed.positions);
      const posB = new Float32Array(partB.parsed.positions);
      const result = await new Promise<{
        parts: Array<{ suffix: string; label: string; stlBuffer: ArrayBuffer }>;
        durationMs: number;
      }>((resolve, reject) => {
        if (!worker) return reject(new Error('Worker failed'));
        worker.onmessage = (ev: MessageEvent) => {
          const data = ev.data as
            | {
                ok: true;
                parts: Array<{ suffix: string; label: string; stlBuffer: ArrayBuffer }>;
                durationMs: number;
              }
            | { ok: false; error: string };
          if (data.ok) resolve({ parts: data.parts, durationMs: data.durationMs });
          else reject(new Error(data.error));
        };
        worker.onerror = (err) => reject(new Error(err.message || 'Pair CSG error'));
        worker.postMessage(
          {
            action: 'join',
            positionsA: posA,
            positionsB: posB,
            options: {
              axis: cutAxis,
              jointType: jt,
              sizeMm: cutJointSizeMm,
              depthMm: cutJointDepthMm,
              toleranceMm: cutJointTolMm,
              offsetUMm: cutJointOffsetU,
              offsetVMm: cutJointOffsetV,
              flipDirection: cutFlipDir,
            },
          },
          [posA.buffer, posB.buffer],
        );
      });

      const created: LoadedStl[] = result.parts.map((p, idx) => {
        const parsed = parseStlBuffer(p.stlBuffer, hwProfile.maxTriangles);
        const fname =
          idx === 0
            ? partA.filename
            : idx === 1
              ? partB.filename
              : `${partA.filename.replace(/\.stl$/i, '')}_${p.suffix}.stl`;
        return {
          id: `${Date.now()}-j-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          filename: fname,
          parsed,
          stlBase64: arrayBufferToBase64(p.stlBuffer),
          color:
            idx === 0
              ? partA.color
              : idx === 1
                ? partB.color
                : MODEL_COLORS[(stlFiles.length + idx) % MODEL_COLORS.length],
        };
      });

      const removeIds = new Set([partA.id, partB.id]);
      setStlFiles((prev) => [...prev.filter((x) => !removeIds.has(x.id)), ...created]);
      setPlates((prev) =>
        prev.map((p) =>
          p.id === activePlate?.id
            ? {
                ...p,
                stlIds: [...p.stlIds.filter((x) => !removeIds.has(x)), ...created.map((c) => c.id)],
              }
            : p,
        ),
      );
      setSelectedStlId(created[0]?.id ?? null);
      setSliceDirty(true);
      setArrangeSignal((n) => n + 1);
      setNotice(
        bi(
          `Đã tạo khớp "${jt}" giữa "${partA.filename}" & "${partB.filename}" (${created.length} mảnh, ${result.durationMs}ms).`,
          `Created "${jt}" joint between "${partA.filename}" & "${partB.filename}" (${created.length} parts, ${result.durationMs}ms).`,
        ),
      );
    } catch (err) {
      onError((err as Error).message || 'Pair-wise CSG joint failed');
    } finally {
      worker?.terminate();
      setCutBusy(false);
    }
  };

  /** Tab 3 ("Export STL"): Batch download all STLs on active plate with their renamed filenames */
  const handleExportAllStls = () => {
    if (plateStlFiles.length === 0) return;
    plateStlFiles.forEach((item, idx) => {
      setTimeout(() => {
        const binStr = atob(item.stlBase64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'model/stl' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = item.filename.endsWith('.stl') ? item.filename : `${item.filename}.stl`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, idx * 180);
    });
    setNotice(
      bi(
        `Đang xuất ${plateStlFiles.length} file STL từ ${activePlate?.name ?? 'Plate 1'}...`,
        `Exporting ${plateStlFiles.length} STL files from ${activePlate?.name ?? 'Plate 1'}...`,
      ),
    );
  };

  const handleAddPrimitive = (shape: 'cube' | 'cylinder' | 'disc') => {
    const pos = createPrimitiveStl(shape, shape === 'disc' ? 30 : 20);
    addPositionsAsStl(`primitive_${shape}.stl`, pos);
    setPrimitiveMenuOpen(false);
    setNotice(`Added 3D ${shape} primitive to ${activePlate?.name ?? 'Plate 1'}.`);
  };

  const handleAddText3D = () => {
    const pos = createTextPlaqueStl(text3dInput, Math.max(0.6, Math.min(20, text3dThicknessMm)));
    const safeName = (text3dInput.trim() || 'text').replace(/[^a-zA-Z0-9_-]/g, '_');
    const created = addPositionsAsStl(`text_${safeName}.stl`, pos);
    if (created && text3dRole !== 'normal') {
      setStlFiles((prev) =>
        prev.map((x) => (x.id === created.id ? { ...x, role: text3dRole } : x)),
      );
    }
    setTextPanelOpen(false);
    setNotice(
      bi(
        `Đã tạo chữ 3D "${text3dInput.trim() || 'BADEE'}" (${text3dThicknessMm}mm · ${text3dRole === 'negative' ? 'Khoét lỗ' : text3dRole === 'modifier' ? 'Modifier' : 'Khối đặc'}).`,
        `Generated 3D text "${text3dInput.trim() || 'BADEE'}" (${text3dThicknessMm}mm · ${text3dRole}).`,
      ),
    );
  };

  const handleUploadStls = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setNotice(null);
    const added: LoadedStl[] = [];
    const addedPlateMap = new Map<string, number>();
    const importedPlateNames = new Map<number, string>();
    const importedPlateMeta = new Map<
      number,
      { filamentIds?: number[]; primeTowerPos?: { x: number; y: number } }
    >();
    let importedFilaments: ProjectFilament[] | null = null;
    const importedOverrides: Record<string, ParamMap> = {};

    for (const file of Array.from(files)) {
      const isGcode = /\.(gcode|gco)$/i.test(file.name);
      const isStl = /\.stl$/i.test(file.name);
      const is3mf = /\.3mf$/i.test(file.name);
      const isObj = /\.obj$/i.test(file.name);
      if (!isStl && !isGcode && !is3mf && !isObj) {
        onError(`Skipped "${file.name}": Slicer Studio supports .STL, .3MF, .OBJ, and .GCODE/.GCO files.`);
        continue;
      }
      if (file.size > 300 * 1024 * 1024) {
        onError(
          bi(
            `Bỏ qua "${file.name}": vượt quá giới hạn an toàn 300MB.`,
            `Skipped "${file.name}": exceeds 300MB safe limit.`,
          ),
        );
        continue;
      }
      if (isGcode) {
        try {
          const text = await file.text();
          const parsed = parseGcodeText(text, hwProfile.maxGcodeSegments);
          setSlicedGcode({ filename: file.name, text });
          setActiveSliceRecordId(null);
          setGcodeParsed(parsed);
          setPreviewMinLayer(1);
          setPreviewLayer(Math.max(1, parsed.layers.length));
          setSliceJob(null);
          setSliceDirty(false);
          setExternalGcodeUnsafe(false);
          setStageMode('preview');
          if (selectedPrinter) {
            void api
              .validateGcode(selectedPrinter.id, file.name, text)
              .then((val) => {
                if (!val.safe) {
                  setExternalGcodeUnsafe(true);
                  onError(`G-code safety warning for "${file.name}": ${val.violations.join('; ')}`);
                } else {
                  setExternalGcodeUnsafe(false);
                  setNotice(
                    `Loaded "${file.name}" (${parsed.layers.length} layers) — Safety PASS! Ready to Preview, Queue, or Print.`,
                  );
                }
              })
              .catch(() => {
                setNotice(`Loaded "${file.name}" (${parsed.layers.length} layers) into 3D Preview.`);
              });
          } else {
            setNotice(`Loaded "${file.name}" (${parsed.layers.length} layers) into 3D Preview.`);
          }
        } catch (err) {
          onError((err as Error).message || `Failed to parse G-code "${file.name}"`);
        }
        continue;
      }
      if (is3mf) {
        try {
          const buf = new Uint8Array(await file.arrayBuffer());
          const proj = await import3mfProject(buf, file.name, {
            x: buildVolume.x / 2,
            y: buildVolume.y / 2,
          });
          const activeFils = proj.filaments.length > 0 ? proj.filaments : projectFilaments;
          if (proj.filaments.length > 0) importedFilaments = proj.filaments;
          for (const plMeta of proj.plates) {
            if (plMeta.filamentIds || plMeta.primeTowerPos) {
              importedPlateMeta.set(plMeta.index, {
                filamentIds: plMeta.filamentIds,
                primeTowerPos: plMeta.primeTowerPos,
              });
            }
          }
          const uniquePlateIndices = new Set<number>();
          for (const p of proj.parts) {
            const pIdx = Math.max(1, p.plateIndex ?? 1);
            uniquePlateIndices.add(pIdx);
            if (p.plateName) importedPlateNames.set(pIdx, p.plateName);
            const ab = p.stlBytes.buffer.slice(
              p.stlBytes.byteOffset,
              p.stlBytes.byteOffset + p.stlBytes.byteLength,
            ) as ArrayBuffer;
            const parsed = parseStlBuffer(ab, hwProfile.maxTriangles);
            const id = `${Date.now()}-3mf-${Math.random().toString(36).slice(2, 6)}`;
            const ext = Math.max(1, Math.min(16, p.extruder || 1));
            const col =
              activeFils[ext - 1]?.colorHex ||
              MODEL_COLORS[(stlFiles.length + added.length) % MODEL_COLORS.length];
            addedPlateMap.set(id, pIdx);
            added.push({
              id,
              filename: p.filename,
              parsed,
              stlBase64: arrayBufferToBase64(ab),
              color: col,
              extruder: ext,
              role: p.role,
              objectGroupId: p.objectGroupId,
              groupName: p.groupName,
              layerRanges: p.layerRanges,
              paintColor: p.paintColor,
              paintSupport: p.paintSupport,
              paintSeam: p.paintSeam,
              initialTransform: p.placement
                ? {
                    posX: p.placement.x,
                    posY: p.placement.y,
                    posZ: p.placement.z,
                    rotX: 0,
                    rotY: 0,
                    rotZ: 0,
                    scaleX: 100,
                    scaleY: 100,
                    scaleZ: 100,
                  }
                : undefined,
            });
            if (Object.keys(p.overrides).length > 0) {
              importedOverrides[id] = p.overrides as ParamMap;
            }
          }
          const plateInfo =
            uniquePlateIndices.size > 1
              ? bi(`, ${uniquePlateIndices.size} bàn in`, `, ${uniquePlateIndices.size} plates`)
              : '';
          setNotice(
            bi(
              `Đã nhập dự án .3MF "${file.name}" (${proj.parts.length} phần${plateInfo}${proj.filaments.length > 0 ? `, ${proj.filaments.length} màu nhựa` : ''})!`,
              `Imported .3MF project "${file.name}" (${proj.parts.length} part(s)${plateInfo}${proj.filaments.length > 0 ? `, ${proj.filaments.length} filament(s)` : ''})!`,
            ),
          );
        } catch (err) {
          onError((err as Error).message || `Failed to import .3mf "${file.name}"`);
        }
        continue;
      }
      if (isObj) {
        try {
          const text = await file.text();
          const stlBytes = parseObjToStlBytes(text, file.name);
          const ab = stlBytes.buffer.slice(
            stlBytes.byteOffset,
            stlBytes.byteOffset + stlBytes.byteLength,
          ) as ArrayBuffer;
          const parsed = parseStlBuffer(ab, hwProfile.maxTriangles);
          const col =
            projectFilaments[0]?.colorHex ||
            MODEL_COLORS[(stlFiles.length + added.length) % MODEL_COLORS.length];
          added.push({
            id: `${Date.now()}-obj-${Math.random().toString(36).slice(2, 6)}`,
            filename: file.name.replace(/\.obj$/i, '.stl'),
            parsed,
            stlBase64: arrayBufferToBase64(ab),
            color: col,
            extruder: 1,
            role: 'normal',
          });
        } catch (err) {
          onError((err as Error).message);
        }
        continue;
      }
      try {
        let buf = await file.arrayBuffer();
        const rawMb = buf.byteLength / (1024 * 1024);
        const safeCap = Math.min(hwProfile.maxTriangles, 350_000);
        // Parse with high temporary cap (up to 5M triangles) so huge Meshy/ZBrush STLs are accepted and then auto-optimized
        let parsed = parseStlBuffer(buf, Math.max(hwProfile.maxTriangles, 5_000_000));

        // 1. If ASCII STL (or bloated file > 25MB but triangle count is already safe), re-encode to compact Binary STL with 0% loss
        if (parsed.triangleCount <= safeCap && buf.byteLength > parsed.triangleCount * 50 + 2048) {
          const compactBuf = encodePositionsToBinaryStl(parsed.positions);
          buf = compactBuf;
          parsed = parseStlBuffer(buf, Math.max(hwProfile.maxTriangles, 5_000_000));
        }

        // 2. If mesh exceeds GPU/RAM safe cap (e.g. Meshy AI 1M-3M triangles), auto-decimate in background WASM worker
        if (parsed.triangleCount > safeCap) {
          const origTris = parsed.triangleCount;
          setNotice(
            bi(
              `File "${file.name}" rất nặng (${rawMb.toFixed(1)}MB · ${origTris.toLocaleString()} tam giác) — đang tự tối ưu lưới xuống ~${safeCap.toLocaleString()} tam giác bằng WASM để mượt 60fps & không tràn RAM...`,
              `Heavy model "${file.name}" (${rawMb.toFixed(1)}MB · ${origTris.toLocaleString()} tris) — auto-optimizing to ~${safeCap.toLocaleString()} tris via WASM...`,
            ),
          );
          let decWorker: Worker | null = null;
          try {
            decWorker = new Worker(new URL('../../lib/stl-joint-csg.worker.ts', import.meta.url), {
              type: 'module',
            });
            const posCopy = new Float32Array(parsed.positions);
            const decRes = await new Promise<{
              originalTriangles: number;
              simplifiedTriangles: number;
              stlBuffer: ArrayBuffer;
              durationMs: number;
            }>((resolve, reject) => {
              if (!decWorker) return reject(new Error('WASM Worker unavailable'));
              decWorker.onmessage = (ev: MessageEvent) => {
                const d = ev.data as
                  | {
                      ok: true;
                      originalTriangles: number;
                      simplifiedTriangles: number;
                      stlBuffer: ArrayBuffer;
                      durationMs: number;
                    }
                  | { ok: false; error: string };
                if (d.ok) resolve(d);
                else reject(new Error(d.error));
              };
              decWorker.onerror = (err) => reject(new Error(err.message || 'WASM auto-optimize failed'));
              decWorker.postMessage(
                {
                  action: 'decimate',
                  positions: posCopy,
                  targetRatio: Math.max(0.05, Math.min(0.9, safeCap / origTris)),
                  targetTriangles: safeCap,
                },
                [posCopy.buffer],
              );
            });
            buf = decRes.stlBuffer;
            parsed = parseStlBuffer(buf, Math.max(hwProfile.maxTriangles, 5_000_000));
            const newMb = buf.byteLength / (1024 * 1024);
            setNotice(
              bi(
                `Đã nhập & tự tối ưu "${file.name}": ${origTris.toLocaleString()} → ${decRes.simplifiedTriangles.toLocaleString()} tam giác (${rawMb.toFixed(1)}MB → ${newMb.toFixed(1)}MB, ${decRes.durationMs}ms) — giữ nguyên chi tiết in 3D!`,
                `Imported & auto-optimized "${file.name}": ${origTris.toLocaleString()} → ${decRes.simplifiedTriangles.toLocaleString()} tris (${rawMb.toFixed(1)}MB → ${newMb.toFixed(1)}MB, ${decRes.durationMs}ms)!`,
              ),
            );
          } finally {
            decWorker?.terminate();
          }
        }

        const col =
          projectFilaments[0]?.colorHex ||
          MODEL_COLORS[(stlFiles.length + added.length) % MODEL_COLORS.length];
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          filename: file.name,
          parsed,
          stlBase64: arrayBufferToBase64(buf),
          color: col,
          extruder: 1,
          role: 'normal',
        });
      } catch (err) {
        onError((err as Error).message);
      }
    }
    if (importedFilaments && importedFilaments.length > 0) {
      setProjectFilaments(importedFilaments);
      setFlushVolumesMatrix(computeAutoFlushMatrix(importedFilaments, 1.0));
    }
    if (Object.keys(importedOverrides).length > 0) {
      setObjectOverrides((prev) => ({ ...prev, ...importedOverrides }));
    }
    if (added.length > 0) {
      pushUndoSnapshot();
      // Phase 2.3 State Isolation: if previous model had model-scoped optimization patches active,
      // restore the pre-optimization baseline so model patches (e.g. z_hop=0, wall_loops) NEVER leak to a new model!
      if (preOptimizeSnapshot && plateStlFiles.length === 0) {
        setProcessValues({ ...preOptimizeSnapshot.process });
        const restoredFil = { ...preOptimizeSnapshot.filament };
        setFilamentValues(restoredFil);
        setProjectFilaments((prev) => syncPrimarySpoolFromFilamentMap(restoredFil, prev));
        setPrinterValues({ ...preOptimizeSnapshot.printer });
      }
      setActiveStrategyIds([]);
      setPreOptimizeSnapshot(null);
      setSliceDirty(true);
      setStlFiles((prev) => [...prev, ...added]);
      setObjectTransforms((prev) => {
        const next = { ...prev };
        for (const a of added) {
          if (a.initialTransform) {
            next[a.id] = {
              posX: a.initialTransform.posX ?? 0,
              posY: a.initialTransform.posY ?? 0,
              posZ: a.initialTransform.posZ ?? Number((a.parsed.sizeMm.z / 2).toFixed(2)),
              rotX: a.initialTransform.rotX ?? 0,
              rotY: a.initialTransform.rotY ?? 0,
              rotZ: a.initialTransform.rotZ ?? 0,
              scaleX: a.initialTransform.scaleX ?? 100,
              scaleY: a.initialTransform.scaleY ?? 100,
              scaleZ: a.initialTransform.scaleZ ?? 100,
            };
          }
        }
        return next;
      });
      const basePlateIdx = Math.max(
        0,
        plates.findIndex((p) => p.id === activePlate?.id),
      );
      const minImportedPlateIdx = Math.min(
        ...added.map((a) => addedPlateMap.get(a.id) ?? 1),
      );
      const nextPlates = plates.map((p) => ({ ...p, stlIds: [...p.stlIds] }));
      for (const a of added) {
        const importedIdx = addedPlateMap.get(a.id) ?? minImportedPlateIdx;
        const targetIdx = basePlateIdx + Math.max(0, importedIdx - minImportedPlateIdx);
        while (nextPlates.length <= targetIdx) {
          const newNum = nextPlates.length + 1;
          const mappedImportIdx = minImportedPlateIdx + (nextPlates.length - basePlateIdx);
          nextPlates.push({
            id: `plate-${Date.now()}-${newNum}-${Math.random().toString(36).slice(2, 5)}`,
            name: importedPlateNames.get(mappedImportIdx) || `Plate ${newNum}`,
            stlIds: [],
          });
        }
        nextPlates[targetIdx].stlIds.push(a.id);
      }
      setPlates(nextPlates);
      const nextPtPos: Record<string, { posX: number; posY: number }> = {};
      const nextExtraFils: Record<string, number[]> = {};
      for (const [importedIdx, meta] of importedPlateMeta.entries()) {
        const targetIdx = basePlateIdx + Math.max(0, importedIdx - minImportedPlateIdx);
        const targetPlate = nextPlates[targetIdx];
        if (!targetPlate) continue;
        if (meta.primeTowerPos) {
          nextPtPos[targetPlate.id] = {
            posX: meta.primeTowerPos.x,
            posY: meta.primeTowerPos.y,
          };
        }
        if (meta.filamentIds && meta.filamentIds.length > 0) {
          nextExtraFils[targetPlate.id] = meta.filamentIds;
        }
      }
      if (Object.keys(nextPtPos).length > 0) {
        setPrimeTowerPositions((prev) => ({ ...prev, ...nextPtPos }));
      }
      if (Object.keys(nextExtraFils).length > 0) {
        setPlateExtraFilamentIds((prev) => ({ ...prev, ...nextExtraFils }));
      }
      const firstPlateId = nextPlates[basePlateIdx]?.id ?? activePlate?.id;
      if (firstPlateId) setActivePlateId(firstPlateId);
      setSelectedStlIds([added[0].id]);
      setStageMode('prepare');
    }
  };

  const buildPlateSlicePayload = (
    targetFiles: LoadedStl[],
    customSettings?: SlicerSettings,
    overrideTransforms?: Record<string, ObjectTransform>,
  ) => {
    const activeTransforms = overrideTransforms ?? objectTransforms;
    const binaryFiles = targetFiles.map((f) => {
      const tr = activeTransforms[f.id] ?? (f.id === selectedStlId ? selectedTransform : null);
      const hasTransform =
        tr &&
        (Math.abs(tr.rotX) > 1e-3 ||
          Math.abs(tr.rotY) > 1e-3 ||
          Math.abs(tr.rotZ) > 1e-3 ||
          Math.abs(tr.scaleX - 100) > 1e-3 ||
          Math.abs(tr.scaleY - 100) > 1e-3 ||
          Math.abs(tr.scaleZ - 100) > 1e-3);
      if (hasTransform && tr) {
        const baked = bakeStlTransform(f.parsed.positions, tr);
        const buf = encodePositionsToBinaryStl(baked);
        return { filename: f.filename, bytes: new Uint8Array(buf) };
      }
      const binStr = atob(f.stlBase64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      return { filename: f.filename, bytes };
    });

    const mappedOverrides: Record<string, Record<string, string | number | boolean>> = {};
    const sceneParts: ScenePartMeta[] = targetFiles.map((f) => {
      const ov = sanitizeParamMap(objectOverrides[f.id]);
      if (Object.keys(ov).length > 0) mappedOverrides[f.filename] = ov;
      const tr = activeTransforms[f.id];
      const paintColorStr =
        f.paintColor && Object.keys(f.paintColor).length > 0
          ? Object.fromEntries(Object.entries(f.paintColor).map(([k, v]) => [String(k), v]))
          : null;
      const paintSupportStr =
        f.paintSupport && Object.keys(f.paintSupport).length > 0
          ? Object.fromEntries(Object.entries(f.paintSupport).map(([k, v]) => [String(k), v]))
          : null;
      const paintSeamStr =
        f.paintSeam && Object.keys(f.paintSeam).length > 0
          ? Object.fromEntries(Object.entries(f.paintSeam).map(([k, v]) => [String(k), v]))
          : null;
      return {
        filename: f.filename,
        objectGroupId: f.objectGroupId ?? null,
        groupName: f.groupName,
        role: f.role ?? 'normal',
        extruder: Math.max(1, Math.min(16, f.extruder ?? 1)),
        placement: tr ? { x: tr.posX, y: tr.posY, z: tr.posZ } : null,
        localOffsetMm: f.localOffsetMm ?? null,
        overrides: Object.keys(ov).length > 0 ? ov : undefined,
        layerRanges: f.layerRanges && f.layerRanges.length > 0 ? f.layerRanges : undefined,
        paintColor: paintColorStr,
        paintSupport: paintSupportStr,
        paintSeam: paintSeamStr,
      };
    });

    const hasExplicitLayout = targetFiles.some((f) => Boolean(activeTransforms[f.id]));
    const baseSettings = customSettings ?? settings;
    const sanitizedProfiles = baseSettings.elegooProfiles
      ? {
          ...(baseSettings.elegooProfiles.process
            ? { process: sanitizeParamMap(baseSettings.elegooProfiles.process) }
            : {}),
          ...(baseSettings.elegooProfiles.filament
            ? { filament: sanitizeParamMap(baseSettings.elegooProfiles.filament) }
            : {}),
          ...(baseSettings.elegooProfiles.machine
            ? { machine: sanitizeParamMap(baseSettings.elegooProfiles.machine) }
            : {}),
        }
      : {};
    const syncedProjectFilaments = sanitizedProfiles.filament
      ? syncPrimarySpoolFromFilamentMap(sanitizedProfiles.filament, projectFilaments)
      : projectFilaments;
    const ownerPlateId =
      plates.find((pl) => targetFiles.some((f) => pl.stlIds.includes(f.id)))?.id ?? activePlate?.id;
    const usedIdsOnPlate = getPlateActiveExtruderIds(targetFiles, ownerPlateId);
    const shouldUsePrimeTower = usedIdsOnPlate.length >= 2 && enablePrimeTower;
    const resolvedTowerPos =
      shouldUsePrimeTower && ownerPlateId
        ? resolvePrimeTowerPosForPlate(ownerPlateId, targetFiles)
        : undefined;
    const effectiveSettings: SlicerSettings = {
      ...baseSettings,
      bedType: BED_SURFACE_TO_TYPE[plateSurface] ?? 'Textured PEI Plate',
      preservePlacement: hasExplicitLayout && !autoArrange,
      enablePrimeTower: shouldUsePrimeTower,
      primeTowerWidthMm,
      primeVolumeMm3,
      ...(resolvedTowerPos ? { primeTowerPos: { x: resolvedTowerPos.posX, y: resolvedTowerPos.posY } } : {}),
      flushIntoInfill,
      flushIntoSupport,
      ...(flushVolumesMatrix.length === syncedProjectFilaments.length * syncedProjectFilaments.length &&
      syncedProjectFilaments.length > 1
        ? { flushVolumesMatrix }
        : {}),
      projectFilaments: syncedProjectFilaments,
      sceneParts,
      ...(layerActions.length > 0 ? { layerActions } : {}),
      elegooProfiles: {
        ...sanitizedProfiles,
        ...(Object.keys(mappedOverrides).length > 0 ? { objectOverrides: mappedOverrides } : {}),
      },
    };
    return { binaryFiles, effectiveSettings };
  };

  const handleSlicePlate = async (
    overrideSettings?: SlicerSettings | unknown,
    overridePlateFiles?: LoadedStl[],
    overrideTransforms?: Record<string, ObjectTransform>,
  ) => {
    const targetFiles = overridePlateFiles ?? plateStlFiles;
    if (!selectedPrinter || targetFiles.length === 0) return;
    setNotice(null);
    setExternalGcodeUnsafe(false);
    setSlicePhase('uploading');
    const customSettings =
      overrideSettings &&
      typeof overrideSettings === 'object' &&
      'layerHeightMm' in overrideSettings &&
      'materialCode' in overrideSettings
        ? (overrideSettings as SlicerSettings)
        : undefined;
    try {
      const { binaryFiles, effectiveSettings } = buildPlateSlicePayload(
        targetFiles,
        customSettings,
        overrideTransforms,
      );
      const capturedThumb = thumbnailCaptureRef.current?.();
      if (capturedThumb && capturedThumb.length > 64) {
        effectiveSettings.thumbnailPngBase64 = capturedThumb;
      }
      const job = await api.createSliceJobMultipart({
        printerId: selectedPrinter.id,
        files: binaryFiles,
        settings: effectiveSettings,
        replaceQueued: true,
      });
      activeSliceJobIdRef.current = job.id;
      setSliceJob(job);
      if (job.status === 'completed') {
        setSlicePhase('loading_gcode');
        const gc = await api.getSliceJobGcode(job.id);
        if (activeSliceJobIdRef.current !== job.id) return;
        setSlicedGcode({ filename: gc.filename, text: gc.gcodeText });
        setActiveSliceRecordId(job.result?.sliceRecordId ?? null);
        const parsed = parseGcodeText(gc.gcodeText, hwProfile.maxGcodeSegments);
        setGcodeParsed(parsed);
        setPreviewMinLayer(1);
        setPreviewLayer(parsed.layers.length);
        if ((parsed.filamentUsage && parsed.filamentUsage.length > 1) || effectiveSettings.enablePrimeTower) {
          setColorScheme('filament');
        }
        setSlicePhase(null);
        setStageMode('preview');
        setNotice(`Loaded "${gc.filename}" instantly from SHA-256 Cache (5ms).`);
      } else if (job.status === 'queued' || job.status === 'slicing') {
        setSlicePhase(job.status);
      } else {
        setSlicePhase(null);
      }
    } catch (err) {
      setSlicePhase(null);
      onError((err as Error).message);
    }
  };

  const handleSliceAllPlates = async () => {
    if (!selectedPrinter || sliceAllBusy) return;
    const nonEmpty = plates.filter((p) => p.stlIds.length > 0);
    if (nonEmpty.length === 0) return;
    setSliceAllBusy(true);
    setSliceAllSummary([]);
    const results: Array<{
      plateName: string;
      grams: number;
      estimatedSec: number;
      layers: number;
      status: string;
    }> = [];
    try {
      for (const pl of nonEmpty) {
        const files = stlFiles.filter((f) => pl.stlIds.includes(f.id));
        const { binaryFiles, effectiveSettings } = buildPlateSlicePayload(files);
        let job = await api.createSliceJobMultipart({
          printerId: selectedPrinter.id,
          files: binaryFiles,
          settings: effectiveSettings,
          replaceQueued: false,
        });
        // Wait for worker completion (up to 90s)
        const deadline = Date.now() + 90_000;
        while ((job.status === 'queued' || job.status === 'slicing') && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 900));
          job = await api.getSliceJob(job.id);
        }
        results.push({
          plateName: pl.name,
          grams: job.result?.filamentGrams ?? 0,
          estimatedSec: job.result?.estimatedSec ?? 0,
          layers: job.result?.layerCount ?? 0,
          status: job.status,
        });
        setSliceAllSummary([...results]);
      }
      const totalGrams = results.reduce((s, r) => s + r.grams, 0);
      const totalSec = results.reduce((s, r) => s + r.estimatedSec, 0);
      setNotice(
        bi(
          `Đã cắt xong ${results.length} bàn in! Tổng: ${totalGrams.toFixed(1)}g nhựa · ~${formatSec(totalSec)}.`,
          `Sliced all ${results.length} plate(s)! Total: ${totalGrams.toFixed(1)}g · ~${formatSec(totalSec)}.`,
        ),
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSliceAllBusy(false);
    }
  };

  // Read-only scene orientation summary exported to independent Strategy Advisor & Backend
  const sceneOrientationContext = useMemo(() => {
    let maxTiltDeg = 0;
    for (const f of plateStlFiles) {
      const tr = objectTransforms[f.id] ?? (f.id === selectedStlId ? selectedTransform : null);
      if (tr) {
        maxTiltDeg = Math.max(maxTiltDeg, Math.abs(tr.rotX), Math.abs(tr.rotY));
      }
    }
    return {
      objectCount: Math.max(1, plateStlFiles.length),
      maxTiltDeg: Math.round(maxTiltDeg * 10) / 10,
      buildVolumeMm: buildVolume,
      activeStrategyIds,
    };
  }, [plateStlFiles, objectTransforms, selectedStlId, selectedTransform, buildVolume, activeStrategyIds]);

  const localQualityReport = useMemo(() => {
    if (!gcodeParsed || gcodeParsed.layers.length === 0) return null;
    const base = analyzePrintQuality(
      gcodeParsed,
      processValues,
      filamentValues,
      printerValues,
      selectedPrinter?.brand ?? 'elegoo',
      selectedPrinter?.model ?? 'cc2',
      lang,
      tunedProfile,
    );
    const refinementStrategies = synthesizeRefinementStrategies({
      surfaceSignals: extractSurfaceAdvisorySignals(base),
      knowledgeSignals: extractKnowledgeAdvisorySignals(base),
      sceneSignals: normalizeSceneOrientationSignals(sceneOrientationContext),
      machineEnvelope: base.envelope,
      hiddenKeysFilter: {
        process: brandSchemaFilter.process,
        filament: brandSchemaFilter.filament,
        machine: brandSchemaFilter.printer,
      },
      lang,
    });
    return {
      ...base,
      refinementStrategies,
      agentSnapshot: {
        ...base.agentSnapshot,
        refinementStrategies,
      },
    };
  }, [
    gcodeParsed,
    processValues,
    filamentValues,
    printerValues,
    selectedPrinter?.brand,
    selectedPrinter?.model,
    lang,
    tunedProfile,
    sceneOrientationContext,
    brandSchemaFilter,
  ]);

  // Fetch authoritative 3-Tier Knowledge + Reference Dataset diagnosis from Backend POST /api/print-config/analyze-gcode
  useEffect(() => {
    if (stageMode !== 'preview' || !slicedGcode || !gcodeParsed || gcodeParsed.layers.length === 0) {
      setQualitySyncing(false);
      return;
    }

    const controller = new AbortController();
    const cleanMap = (m: ParamMap): Record<string, string | number | boolean> => {
      const out: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(m)) {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          out[k] = v;
        }
      }
      return out;
    };

    const rawFilamentType =
      typeof filamentValues.filament_type === 'string' && filamentValues.filament_type.trim()
        ? filamentValues.filament_type.trim()
        : settings.materialCode;

    setQualitySyncing(true);
    const timer = window.setTimeout(() => {
      const filamentPayload = cleanMap(filamentValues);
      if (filamentPresetName) {
        filamentPayload.filament_settings_id = filamentPresetName;
      }

      void api
        .analyzeGcode(
          {
            ...(activeSliceRecordId
              ? { sliceRecordId: activeSliceRecordId }
              : { gcodeText: slicedGcode.text }),
            printerId: selectedPrinter?.id,
            brand: selectedPrinter?.brand ?? 'elegoo',
            model: selectedPrinter?.model ?? 'cc2',
            materialCode: rawFilamentType,
            process: cleanMap(processValues),
            filament: filamentPayload,
            machine: cleanMap(printerValues),
            sceneContext: sceneOrientationContext,
            lang,
          },
          controller.signal,
        )
        .then((res) => {
          if (!controller.signal.aborted && res?.report) {
            setBackendQualityState({
              gcodeRef: slicedGcode,
              report: res.report,
              intelligenceV2: res.intelligenceV2 ?? null,
            });
          }
        })
        .catch(() => {
          /* Fall back silently to localQualityReport when offline or aborted */
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setQualitySyncing(false);
          }
        });
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    stageMode,
    slicedGcode,
    activeSliceRecordId,
    gcodeParsed,
    processValues,
    filamentValues,
    printerValues,
    filamentPresetName,
    settings.materialCode,
    selectedPrinter?.id,
    selectedPrinter?.brand,
    selectedPrinter?.model,
    sceneOrientationContext,
    lang,
  ]);

  const qualityEnriched = Boolean(
    slicedGcode && backendQualityState && backendQualityState.gcodeRef === slicedGcode,
  );
  const qualityReport = qualityEnriched
    ? (backendQualityState?.report ?? localQualityReport)
    : localQualityReport;
  const intelligenceV2 = qualityEnriched ? (backendQualityState?.intelligenceV2 ?? null) : null;

  const handleOpenKnowledgeEntry = useCallback(async (entryId: string) => {
    const cached = knowledgeCacheRef.current.get(entryId);
    if (cached) {
      setKnowledgeReaderEntry(cached);
      setKnowledgeReaderLoading(false);
      return;
    }
    setKnowledgeReaderLoading(true);
    try {
      const full = await api.getKnowledgeDetail(entryId);
      knowledgeCacheRef.current.set(entryId, full);
      setKnowledgeReaderEntry(full);
    } catch {
      setKnowledgeReaderEntry(null);
    } finally {
      setKnowledgeReaderLoading(false);
    }
  }, []);

  const mergeAiSlopeModifiers = (
    existing: HeightRangeModifier[] | undefined,
    incoming: RecommendedHeightRange[],
  ): HeightRangeModifier[] => {
    const userRanges = (existing ?? []).filter((lr) => !(lr.id ?? '').startsWith('ai_slope_'));
    const prevAi = (existing ?? []).filter((lr) => (lr.id ?? '').startsWith('ai_slope_'));
    // Union overlapping/nearby intervals so re-applying NEVER shrinks an already-applied wider Z-band
    // (e.g. keeps Z 56–60.8mm instead of shrinking to Z 56–57.6mm once Z 58–59mm is fixed).
    const combined: Array<{
      minZ: number;
      maxZ: number;
      overrides: Record<string, string | number | boolean>;
    }> = [
      ...prevAi.map((r) => ({ minZ: r.minZ, maxZ: r.maxZ, overrides: { ...r.overrides } })),
      ...incoming.map((r) => ({ minZ: r.minZMm, maxZ: r.maxZMm, overrides: { ...r.overrides } })),
    ].sort((a, b) => a.minZ - b.minZ);
    const merged: typeof combined = [];
    for (const item of combined) {
      const last = merged[merged.length - 1];
      if (last && item.minZ <= last.maxZ + 0.8) {
        last.maxZ = Math.max(last.maxZ, item.maxZ);
        last.overrides = { ...last.overrides, ...item.overrides };
      } else {
        merged.push({ ...item });
      }
    }
    const aiModifiers: HeightRangeModifier[] = merged.map((m, idx) => ({
      id: `ai_slope_${idx + 1}`,
      minZ: Math.round(m.minZ * 10) / 10,
      maxZ: Math.round(m.maxZ * 10) / 10,
      overrides: m.overrides,
    }));
    return [...userRanges, ...aiModifiers];
  };

  const capturePreOptimizeSnapshotIfEmpty = () => {
    setPreOptimizeSnapshot((prev) => {
      if (prev) return prev;
      const clonedTransforms: Record<string, ObjectTransform> = {};
      for (const f of plateStlFiles) {
        const cur = objectTransforms[f.id] ?? (f.id === selectedStlId ? selectedTransform : null);
        clonedTransforms[f.id] = cur
          ? { ...cur }
          : {
              posX: 0,
              posY: 0,
              posZ: 0,
              rotX: 0,
              rotY: 0,
              rotZ: 0,
              scaleX: 100,
              scaleY: 100,
              scaleZ: 100,
            };
      }
      const clonedRanges: Record<string, HeightRangeModifier[] | undefined> = {};
      for (const f of plateStlFiles) {
        clonedRanges[f.id] = f.layerRanges
          ? f.layerRanges.map((r) => ({ ...r, overrides: { ...r.overrides } }))
          : undefined;
      }
      return {
        process: { ...processValues },
        filament: { ...filamentValues },
        printer: { ...printerValues },
        objectTransforms: clonedTransforms,
        stlLayerRanges: clonedRanges,
        activeStrategyIds: [...activeStrategyIds],
      };
    });
  };

  const buildDerivedSlicerSettings = (
    nextProcess: ParamMap,
    nextFilament: ParamMap,
    nextPrinter: ParamMap,
  ): SlicerSettings =>
    derivePatchedSlicerSettings({
      base: settings,
      nextProcess,
      nextFilament,
      nextPrinter,
      maxNozzle,
      maxBed,
    });

  const applyQualityPatches = (
    patches: QualityParamPatch[],
    autoReslice: boolean,
    heightRanges?: RecommendedHeightRange[],
  ) => {
    const hasRanges = Array.isArray(heightRanges) && heightRanges.length > 0 && plateStlFiles.length > 0;
    if (patches.length === 0 && !hasRanges) return;
    // Save full atomic snapshot before first optimization so user can 1-click Undo everything
    capturePreOptimizeSnapshotIfEmpty();
    const nextProcess: ParamMap = { ...processValues };
    const nextFilament: ParamMap = { ...filamentValues };
    const nextPrinter: ParamMap = { ...printerValues };

    for (const p of patches) {
      if (p.scope === 'process') nextProcess[p.key] = p.to;
      else if (p.scope === 'filament') nextFilament[p.key] = p.to;
      else nextPrinter[p.key] = p.to;
    }

    setProcessValues(nextProcess);
    setFilamentValues(nextFilament);
    setProjectFilaments((prev) => syncPrimarySpoolFromFilamentMap(nextFilament, prev));
    setPrinterValues(nextPrinter);

    let nextPlateFilesOverride: LoadedStl[] | undefined;
    if (hasRanges) {
      const plateIdSet = new Set(plateStlFiles.map((f) => f.id));
      const updatedStls = stlFiles.map((f) => {
        if (!plateIdSet.has(f.id)) return f;
        return {
          ...f,
          layerRanges: mergeAiSlopeModifiers(f.layerRanges, heightRanges),
        };
      });
      setStlFiles(updatedStls);
      nextPlateFilesOverride = updatedStls.filter((f) => plateIdSet.has(f.id));
    }

    const summary = patches.map((p) => `${p.key}: ${String(p.from)}→${String(p.to)}`).join(', ');
    const zSummary = hasRanges
      ? ` + ${heightRanges.length} ${lang === 'vi' ? 'vùng gia cố Z cục bộ' : 'targeted Z-bands'}`
      : '';
    setNotice(
      lang === 'vi'
        ? `Đã áp dụng ${patches.length} tối ưu an toàn cho máy${zSummary}${summary ? ` (${summary})` : ''}.`
        : `Applied ${patches.length} machine-safe optimizations${zSummary}${summary ? ` (${summary})` : ''}.`,
    );

    if (autoReslice && plateStlFiles.length > 0 && selectedPrinter) {
      const patchedSettings = buildDerivedSlicerSettings(nextProcess, nextFilament, nextPrinter);
      void handleSlicePlate(patchedSettings, nextPlateFilesOverride);
    }
  };

  const handleApplyRefinementStrategy = (
    strategy: RefinementStrategyProposal,
    opts?: { flipDirection?: boolean },
  ) => {
    if (plateStlFiles.length === 0 || !selectedPrinter) return;
    capturePreOptimizeSnapshotIfEmpty();
    pushUndoSnapshot();

    const nextProcess: ParamMap = { ...processValues };
    const nextFilament: ParamMap = { ...filamentValues };
    const nextPrinter: ParamMap = { ...printerValues };

    for (const p of strategy.parameterPatches) {
      if (p.scope === 'process') nextProcess[p.key] = p.to;
      else if (p.scope === 'filament') nextFilament[p.key] = p.to;
      else nextPrinter[p.key] = p.to;
    }

    setProcessValues(nextProcess);
    setFilamentValues(nextFilament);
    setProjectFilaments((prev) => syncPrimarySpoolFromFilamentMap(nextFilament, prev));
    setPrinterValues(nextPrinter);

    const plateIdSet = new Set(plateStlFiles.map((f) => f.id));
    let updatedStls = stlFiles;

    // Update or clear AI height ranges per strategy intent (preserving user-created Z-bands)
    if (strategy.transformIntent?.clearAiHeightRanges) {
      updatedStls = stlFiles.map((f) =>
        plateIdSet.has(f.id)
          ? {
              ...f,
              layerRanges: (f.layerRanges ?? []).filter((lr) => !(lr.id ?? '').startsWith('ai_slope_')),
            }
          : f,
      );
      setStlFiles(updatedStls);
    } else if (strategy.heightRanges.length > 0) {
      updatedStls = stlFiles.map((f) =>
        plateIdSet.has(f.id)
          ? {
              ...f,
              layerRanges: mergeAiSlopeModifiers(f.layerRanges, [...strategy.heightRanges]),
            }
          : f,
      );
      setStlFiles(updatedStls);
    }

    // Apply declarative transform intent (e.g. -30° / +30° X-axis statue tilt + seat on bed)
    let nextTransformsOverride: Record<string, ObjectTransform> | undefined;
    let appliedAngleDeg: number | null = null;
    if (strategy.transformIntent) {
      const mag = Math.abs(strategy.transformIntent.angleDeg);
      const nextTransforms: Record<string, ObjectTransform> = { ...objectTransforms };
      let primaryUpdated: { id: string; transform: ObjectTransform } | null = null;
      for (const f of plateStlFiles) {
        if (f.role === 'negative' || f.role === 'modifier') continue;
        const cur = nextTransforms[f.id] ?? {
          posX: 0,
          posY: 0,
          posZ: 0,
          rotX: 0,
          rotY: 0,
          rotZ: 0,
          scaleX: 100,
          scaleY: 100,
          scaleZ: 100,
        };
        const angleDeg = opts?.flipDirection
          ? cur.rotX < 0
            ? mag
            : -mag
          : strategy.transformIntent.angleDeg;
        appliedAngleDeg = angleDeg;
        const updatedTr: ObjectTransform = {
          ...cur,
          rotX: angleDeg,
          posZ: strategy.transformIntent.dropToBed ? 0 : cur.posZ,
        };
        nextTransforms[f.id] = updatedTr;
        if (!primaryUpdated || f.id === selectedStlId) {
          primaryUpdated = { id: f.id, transform: updatedTr };
        }
      }
      setObjectTransforms(nextTransforms);
      if (primaryUpdated) {
        if (primaryUpdated.id === selectedStlId) {
          setSelectedTransform(primaryUpdated.transform);
        }
        setExternalTransform({
          id: primaryUpdated.id,
          transform: primaryUpdated.transform,
          seq: Date.now(),
        });
      }
      nextTransformsOverride = nextTransforms;
    }

    setActiveStrategyIds((prev) => {
      const next = new Set(prev);
      next.add(strategy.id);
      if (strategy.id === 'tilt_statue_reorient') next.delete('local_fine_z_bands');
      return Array.from(next);
    });

    const angleNote =
      appliedAngleDeg != null ? ` (X ${appliedAngleDeg > 0 ? '+' : ''}${appliedAngleDeg}°)` : '';
    setNotice(
      lang === 'vi'
        ? `Đã áp dụng chiến lược "${strategy.title}"${angleNote} qua Hardware Safety Gate và đang cắt lớp lại...`
        : `Applied controlled strategy "${strategy.title}"${angleNote} via Hardware Safety Gate and re-slicing...`,
    );

    const updatedPlateFiles = updatedStls.filter((f) => plateIdSet.has(f.id));
    const patchedSettings = buildDerivedSlicerSettings(nextProcess, nextFilament, nextPrinter);
    void handleSlicePlate(patchedSettings, updatedPlateFiles, nextTransformsOverride);
  };

  const handleApplyRecommendedHeightRanges = (ranges: RecommendedHeightRange[]) => {
    if (ranges.length === 0 || plateStlFiles.length === 0) return;
    pushUndoSnapshot();
    const plateIdSet = new Set(plateStlFiles.map((f) => f.id));
    const updatedStls = stlFiles.map((f) => {
      if (!plateIdSet.has(f.id)) return f;
      return {
        ...f,
        layerRanges: mergeAiSlopeModifiers(f.layerRanges, ranges),
      };
    });
    setStlFiles(updatedStls);
    setActiveStrategyIds((prev) => prev.filter((id) => id !== 'local_fine_z_bands'));
    const updatedPlateFiles = updatedStls.filter((f) => plateIdSet.has(f.id));
    const appliedAi = (updatedPlateFiles[0]?.layerRanges ?? []).filter((lr) =>
      (lr.id ?? '').startsWith('ai_slope_'),
    );
    const labels = appliedAi.map((r) => `Z ${r.minZ}–${r.maxZ}mm`).join(', ');
    setNotice(
      lang === 'vi'
        ? `Đã áp dụng gia cố vùng dốc cong (${labels}) và đang cắt lại...`
        : `Applied targeted Z-band slope modifiers (${labels}) and re-slicing...`,
    );
    if (selectedPrinter) {
      void handleSlicePlate(undefined, updatedPlateFiles);
    }
  };

  const handleClearAiHeightRanges = () => {
    if (plateStlFiles.length === 0) return;
    pushUndoSnapshot();
    const plateIdSet = new Set(plateStlFiles.map((f) => f.id));
    const updatedStls = stlFiles.map((f) => {
      if (!plateIdSet.has(f.id)) return f;
      return {
        ...f,
        layerRanges: (f.layerRanges ?? []).filter((lr) => !(lr.id ?? '').startsWith('ai_slope_')),
      };
    });
    setStlFiles(updatedStls);
    setActiveStrategyIds((prev) => prev.filter((id) => id !== 'local_fine_z_bands'));
    const updatedPlateFiles = updatedStls.filter((f) => plateIdSet.has(f.id));
    setNotice(
      lang === 'vi'
        ? 'Đã gỡ các vùng gia cố Z tự động và đang cắt lại...'
        : 'Removed AI Z-band modifiers and re-slicing...',
    );
    if (selectedPrinter) {
      void handleSlicePlate(undefined, updatedPlateFiles);
    }
  };

  const handleRestoreQualityBaseline = (usePresetDefault: boolean) => {
    const snap = !usePresetDefault ? preOptimizeSnapshot : null;
    const targetProc = snap ? snap.process : { ...baseProcessValues };
    const targetFil = snap ? snap.filament : { ...baseFilamentValues };
    const targetMach = snap ? snap.printer : { ...basePrinterValues };

    setProcessValues(targetProc);
    setFilamentValues(targetFil);
    setPrinterValues(targetMach);
    setActiveStrategyIds(snap ? snap.activeStrategyIds : []);
    setPreOptimizeSnapshot(null);

    // Restore pre-optimization Z-ranges (or strip AI-generated Z-slab modifiers on Preset Reset)
    const plateIdSet = new Set(plateStlFiles.map((f) => f.id));
    const cleanedStls = stlFiles.map((f) => {
      if (!plateIdSet.has(f.id)) return f;
      if (snap && f.id in snap.stlLayerRanges) {
        return {
          ...f,
          layerRanges: snap.stlLayerRanges[f.id],
        };
      }
      if (!f.layerRanges?.some((lr) => (lr.id ?? '').startsWith('ai_slope_'))) {
        return f;
      }
      return {
        ...f,
        layerRanges: f.layerRanges.filter((lr) => !(lr.id ?? '').startsWith('ai_slope_')),
      };
    });
    setStlFiles(cleanedStls);
    const cleanedPlateFiles = cleanedStls.filter((f) => plateIdSet.has(f.id));

    // Restore pre-optimization 3D transforms (e.g. stand tilted -30° statue cleanly back to 0°)
    let restoredTransformsOverride: Record<string, ObjectTransform> | undefined;
    if (snap && Object.keys(snap.objectTransforms).length > 0) {
      const mergedTransforms: Record<string, ObjectTransform> = {
        ...objectTransforms,
        ...snap.objectTransforms,
      };
      setObjectTransforms(mergedTransforms);
      const primaryId =
        (selectedStlId && snap.objectTransforms[selectedStlId] ? selectedStlId : null) ??
        Object.keys(snap.objectTransforms)[0];
      if (primaryId && mergedTransforms[primaryId]) {
        if (primaryId === selectedStlId) {
          setSelectedTransform(mergedTransforms[primaryId]);
        }
        setExternalTransform({
          id: primaryId,
          transform: mergedTransforms[primaryId],
          seq: Date.now(),
        });
      }
      restoredTransformsOverride = mergedTransforms;
    }

    const restoredSettings = buildDerivedSlicerSettings(targetProc, targetFil, targetMach);
    setNotice(
      lang === 'vi'
        ? usePresetDefault
          ? 'Đã khôi phục thông số về mặc định Preset gốc và cắt lớp lại.'
          : 'Đã hoàn tác toàn bộ thông số, vùng Z và góc nghiêng về trước khi tối ưu.'
        : usePresetDefault
          ? 'Restored preset defaults and re-slicing.'
          : 'Reverted parameters, Z-bands, and orientation to pre-optimization snapshot.',
    );
    if (cleanedPlateFiles.length > 0 && selectedPrinter) {
      void handleSlicePlate(restoredSettings, cleanedPlateFiles, restoredTransformsOverride);
    }
  };

  const attachGcodeThumbnail = (gcodeText: string): string => {
    if (/;\s*thumbnail begin\s+\d+x\d+/i.test(gcodeText.slice(0, 6000))) return gcodeText;
    const pngBase64 = thumbnailCaptureRef.current?.();
    if (!pngBase64 || pngBase64.length < 100) return gcodeText;
    const wrapped: string[] = [];
    for (let i = 0; i < pngBase64.length; i += 78) {
      wrapped.push(`; ${pngBase64.slice(i, i + 78)}`);
    }
    const block = [
      '; THUMBNAIL_BLOCK_START',
      `; thumbnail begin 260x260 ${pngBase64.length}`,
      ...wrapped,
      '; thumbnail end',
      '; THUMBNAIL_BLOCK_END',
      '',
    ].join('\n');
    const hdrEnd = gcodeText.indexOf('; HEADER_BLOCK_END');
    if (hdrEnd !== -1) {
      const nl = gcodeText.indexOf('\n', hdrEnd);
      const insertAt = nl === -1 ? gcodeText.length : nl + 1;
      return `${gcodeText.slice(0, insertAt)}\n${block}${gcodeText.slice(insertAt)}`;
    }
    return `${block}${gcodeText}`;
  };

  const handleDownloadGcode = () => {
    if (!slicedGcode) return;
    const withThumb = attachGcodeThumbnail(slicedGcode.text);
    const blob = new Blob([withThumb], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = slicedGcode.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleQueueSliced = async () => {
    if (!selectedPrinter) return;
    if (sliceJob && sliceJob.status === 'completed') {
      setActionBusy(true);
      try {
        await api.queueSliceJob(sliceJob.id);
        onDispatched();
        setNotice(`Queued "${sliceJob.result?.filename}" for ${sliceJob.printerName}.`);
      } catch (err) {
        onError((err as Error).message);
      } finally {
        setActionBusy(false);
      }
      return;
    }
    if (!slicedGcode) return;
    setActionBusy(true);
    try {
      await api.enqueueJob({
        filename: slicedGcode.filename,
        printerId: selectedPrinter.id,
        gcodeText: slicedGcode.text,
      });
      onDispatched();
      setNotice(`Queued "${slicedGcode.filename}" for ${selectedPrinter.name}.`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const loadSliceHistory = useCallback(async () => {
    setSliceHistoryLoading(true);
    try {
      const list = await api.getSliceHistory(undefined, 40);
      setSliceHistory(list);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSliceHistoryLoading(false);
    }
  }, [onError]);

  const handleOpenSliceHistory = () => {
    setSliceHistoryOpen(true);
    void loadSliceHistory();
  };

  const handleLoadHistoryRecord = async (record: SliceHistoryRecord) => {
    setSliceHistoryBusyId(record.id);
    try {
      const res = await api.getSliceHistoryGcode(record.id);
      setSlicedGcode({ filename: res.filename, text: res.gcodeText });
      setActiveSliceRecordId(record.id);
      const parsed = parseGcodeText(res.gcodeText, hwProfile.maxGcodeSegments);
      setGcodeParsed(parsed);
      setPreviewLayer(parsed.layers.length);
      setStageMode('preview');
      setSliceHistoryOpen(false);
      setNotice(
        bi(
          `Đã nạp lại "${res.filename}" từ Lịch sử cắt (${record.layerCount} lớp · ${record.filamentGrams.toFixed(1)}g).`,
          `Loaded "${res.filename}" from Slice History (${record.layerCount} layers · ${record.filamentGrams.toFixed(1)}g).`,
        ),
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSliceHistoryBusyId(null);
    }
  };

  const handleDeleteHistoryRecord = async (recordId: string) => {
    setSliceHistoryBusyId(recordId);
    try {
      await api.deleteSliceHistory(recordId);
      setSliceHistory((prev) => prev.filter((r) => r.id !== recordId));
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSliceHistoryBusyId(null);
    }
  };

  const handlePrintSliced = () => {
    if (!selectedPrinter) return;
    setSelectedPrinterId(selectedPrinter.id);
    const filename = sliceJob?.result?.filename ?? slicedGcode?.filename;
    if (!filename) return;
    setPrintMappingOpen(true);
  };

  const executePrintWithOptions = async (opts: PrintStartOptions) => {
    if (!selectedPrinter) return;
    setActionBusy(true);
    try {
      if (slicedGcode) {
        const gcodeWithThumb = attachGcodeThumbnail(slicedGcode.text);
        const res = await api.uploadAndPrint(selectedPrinter.id, {
          filename: slicedGcode.filename,
          gcodeText: gcodeWithThumb,
          startNow: true,
          autoLevel: opts.autoLevel !== false,
          slotIndex: opts.slotIndex ?? activeSlotIndex,
          amsMapping: opts.amsMapping,
          timelapse: opts.timelapse,
          flowCali: opts.flowCali,
          vibrationCali: opts.vibrationCali,
          useAms: opts.useAms,
          estimatedSec:
            typeof sliceJob?.result?.estimatedSec === 'number' &&
            Number.isFinite(sliceJob.result.estimatedSec)
              ? Math.max(0, Math.round(sliceJob.result.estimatedSec))
              : undefined,
          filamentGrams:
            typeof sliceJob?.result?.filamentGrams === 'number' &&
            Number.isFinite(sliceJob.result.filamentGrams)
              ? Math.max(0, sliceJob.result.filamentGrams)
              : undefined,
        });
        setLastPrintedPrinterId(selectedPrinter.id);
        setPrintMappingOpen(false);
        onDispatched();
        setNotice(`Đã gửi & bắt đầu in "${res.filename}" trên ${selectedPrinter.name}!`);
      } else if (sliceJob && sliceJob.status === 'completed') {
        const res = await api.printSliceJob(sliceJob.id, opts);
        setLastPrintedPrinterId(selectedPrinter.id);
        setPrintMappingOpen(false);
        onDispatched();
        setNotice(`Đã gửi & bắt đầu in "${res.filename}" trên ${selectedPrinter.name}!`);
      }
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const slicingInProgress =
    slicePhase !== null || sliceJob?.status === 'queued' || sliceJob?.status === 'slicing';
  const selectedStl = stlFiles.find((f) => f.id === selectedStlId) ?? null;
  const varLayerViz = useMemo(() => {
    if (stageMode !== 'prepare' || !varLayerOpen || !selectedStl) return null;
    const prof = varLayerProfilesByStl[selectedStl.id];
    if (!prof || prof.length < 2) return null;
    const nozzleMm = Number(printerValues.nozzle_diameter ?? 0.4) || 0.4;
    const minH =
      Number(printerValues.min_layer_height ?? Math.max(0.06, Number((nozzleMm * 0.2).toFixed(2)))) ||
      0.08;
    const maxH =
      Number(printerValues.max_layer_height ?? Number((nozzleMm * 0.7).toFixed(2))) || 0.28;
    const baseH = Number(processValues.layer_height ?? 0.2) || 0.2;
    return { stlId: selectedStl.id, profile: prof, minH, baseH, maxH };
  }, [
    stageMode,
    varLayerOpen,
    selectedStl?.id,
    varLayerProfilesByStl,
    printerValues.nozzle_diameter,
    printerValues.min_layer_height,
    printerValues.max_layer_height,
    processValues.layer_height,
  ]);
  const q = searchQuery.trim().toLowerCase();

  const getPlateActiveExtruderIds = useCallback(
    (plateFiles: LoadedStl[], plateId?: string): number[] => {
      const ids = new Set<number>();
      for (const f of plateFiles) {
        if ((f.role ?? 'normal') !== 'negative') {
          ids.add(Math.max(1, Math.min(16, f.extruder ?? 1)));
        }
        if (f.paintColor) {
          for (const val of Object.values(f.paintColor)) {
            if (val > 0) ids.add(Math.max(1, Math.min(16, val)));
          }
        }
        if (f.layerRanges) {
          for (const lr of f.layerRanges) {
            if (lr.extruder && lr.extruder > 0) ids.add(Math.max(1, Math.min(16, lr.extruder)));
          }
        }
      }
      if (plateId && plateExtraFilamentIds[plateId]) {
        for (const eid of plateExtraFilamentIds[plateId]) {
          if (eid > 0) ids.add(Math.max(1, Math.min(16, eid)));
        }
      }
      if (boolVal(processValues.enable_support, false)) {
        const supExt = Number(processValues.support_filament ?? 0);
        const intExt = Number(processValues.support_interface_filament ?? 0);
        if (supExt > 0) ids.add(Math.max(1, Math.min(16, Math.round(supExt))));
        if (intExt > 0) ids.add(Math.max(1, Math.min(16, Math.round(intExt))));
      }
      if (plateId && plateId === activePlate?.id) {
        for (const act of layerActions) {
          if (act.type === 'filament_change' && act.extruder && act.extruder > 0) {
            ids.add(Math.max(1, Math.min(16, act.extruder)));
          }
        }
      }
      return Array.from(ids)
        .filter((id) => id <= projectFilaments.length)
        .sort((a, b) => a - b);
    },
    [
      plateExtraFilamentIds,
      processValues.enable_support,
      processValues.support_filament,
      processValues.support_interface_filament,
      activePlate?.id,
      layerActions,
      projectFilaments.length,
    ],
  );

  const resolvePrimeTowerPosForPlate = useCallback(
    (plateId: string, plateFiles: LoadedStl[]): { posX: number; posY: number } => {
      const saved = primeTowerPositions[plateId];
      if (saved) return saved;
      const w = Math.max(15, Math.min(70, primeTowerWidthMm || 35));
      const d = Math.max(15, Math.min(45, Math.round(w * 0.65)));
      const padX = w / 2 + 12;
      const padY = d / 2 + 12;
      const candidates = [
        { posX: -buildVolume.x / 2 + padX, posY: buildVolume.y / 2 - padY }, // Top-left (Anycubic / Orca default)
        { posX: buildVolume.x / 2 - padX, posY: buildVolume.y / 2 - padY }, // Top-right
        { posX: -buildVolume.x / 2 + padX, posY: -buildVolume.y / 2 + padY }, // Bottom-left
        { posX: buildVolume.x / 2 - padX, posY: -buildVolume.y / 2 + padY }, // Bottom-right
      ];
      const boxes = plateFiles.map((f) => {
        const tr = objectTransforms[f.id];
        const sx = (tr?.scaleX ?? 100) / 100;
        const sy = (tr?.scaleY ?? 100) / 100;
        const cx = tr?.posX ?? 0;
        const cy = tr?.posY ?? 0;
        return {
          minX: cx - (f.parsed.sizeMm.x * sx) / 2,
          maxX: cx + (f.parsed.sizeMm.x * sx) / 2,
          minY: cy - (f.parsed.sizeMm.y * sy) / 2,
          maxY: cy + (f.parsed.sizeMm.y * sy) / 2,
        };
      });
      for (const c of candidates) {
        const tMinX = c.posX - w / 2 - 4;
        const tMaxX = c.posX + w / 2 + 4;
        const tMinY = c.posY - d / 2 - 4;
        const tMaxY = c.posY + d / 2 + 4;
        const hits = boxes.some(
          (b) => !(tMaxX < b.minX || tMinX > b.maxX || tMaxY < b.minY || tMinY > b.maxY),
        );
        if (!hits) return { posX: Number(c.posX.toFixed(1)), posY: Number(c.posY.toFixed(1)) };
      }
      return {
        posX: Number(candidates[0].posX.toFixed(1)),
        posY: Number(candidates[0].posY.toFixed(1)),
      };
    },
    [primeTowerPositions, primeTowerWidthMm, buildVolume.x, buildVolume.y, objectTransforms],
  );

  const perPlatePrimeTowers = useMemo(() => {
    if (!enablePrimeTower) return [];
    const out: Array<{
      plateId: string;
      widthMm: number;
      heightMm: number;
      filamentColors: string[];
      posX: number;
      posY: number;
    }> = [];
    for (const pl of plates) {
      const pFiles = stlFiles.filter((f) => pl.stlIds.includes(f.id));
      const usedIds = getPlateActiveExtruderIds(pFiles, pl.id);
      if (usedIds.length < 2) continue;
      const maxH = pFiles.reduce(
        (m, f) => Math.max(m, f.parsed.sizeMm.z * ((objectTransforms[f.id]?.scaleZ ?? 100) / 100)),
        14,
      );
      const pos = resolvePrimeTowerPosForPlate(pl.id, pFiles);
      out.push({
        plateId: pl.id,
        widthMm: primeTowerWidthMm,
        heightMm: Math.max(1.2, Math.min(80, Number(maxH.toFixed(2)))),
        filamentColors: usedIds.map(
          (id) => projectFilaments[id - 1]?.colorHex || MODEL_COLORS[(id - 1) % MODEL_COLORS.length],
        ),
        posX: pos.posX,
        posY: pos.posY,
      });
    }
    return out;
  }, [
    enablePrimeTower,
    plates,
    stlFiles,
    getPlateActiveExtruderIds,
    resolvePrimeTowerPosForPlate,
    primeTowerWidthMm,
    objectTransforms,
    projectFilaments,
  ]);

  const handleProcessChange = useCallback(
    (key: string, value: ParamValue) => {
      if (key === 'enable_prime_tower') {
        setEnablePrimeTower(Boolean(value));
      } else if (key === 'prime_tower_width') {
        const w = Number(value);
        if (Number.isFinite(w) && w >= 10) setPrimeTowerWidthMm(w);
      } else if (key === 'prime_volume') {
        const pv = Number(value);
        if (Number.isFinite(pv) && pv >= 5) setPrimeVolumeMm3(pv);
      }
      setProcessValues((prev) => {
        const { nextValues, notices } = applyProcessAutoCorrections(
          { ...prev, [key]: value },
          key,
          printerValues,
        );
        if (notices.length > 0) setNotice(notices[0]);
        return nextValues;
      });
      setSliceDirty(true);
    },
    [printerValues],
  );
  const handleProcessResetKey = useCallback(
    (key: string) => {
      setProcessValues((prev) => {
        const next = { ...prev };
        if (baseProcessValues[key] !== undefined) next[key] = baseProcessValues[key];
        else delete next[key];
        return next;
      });
      setSliceDirty(true);
    },
    [baseProcessValues],
  );
  const handleFilamentResetKey = useCallback(
    (key: string) => {
      setFilamentValues((prev) => {
        const next = { ...prev };
        if (baseFilamentValues[key] !== undefined) next[key] = baseFilamentValues[key];
        else delete next[key];
        setProjectFilaments((fl) => syncPrimarySpoolFromFilamentMap(next, fl, filamentPresetName));
        return next;
      });
      setSliceDirty(true);
    },
    [baseFilamentValues, filamentPresetName],
  );
  const handlePrinterChange = useCallback(
    (key: string, value: ParamValue) => {
      if (key === 'nozzle_diameter') {
        const prevNozzle = Number(printerValues.nozzle_diameter ?? 0.4);
        const nextNozzle = Number(value);
        if (Number.isFinite(nextNozzle) && nextNozzle >= 0.15 && Math.abs(nextNozzle - prevNozzle) > 0.01) {
          const maxFlow = Number(filamentValues.filament_max_volumetric_speed ?? activeCapability.maxVolumetricMm3S);
          setProcessValues((prev) => adaptProcessForNozzle(prev, prevNozzle, nextNozzle, maxFlow).values);
        }
      }
      setPrinterValues((prev) => ({ ...prev, [key]: value }));
      setSliceDirty(true);
    },
    [printerValues.nozzle_diameter, filamentValues.filament_max_volumetric_speed, activeCapability.maxVolumetricMm3S],
  );
  const handlePrinterResetKey = useCallback(
    (key: string) => {
      setPrinterValues((prev) => {
        const next = { ...prev };
        if (basePrinterValues[key] !== undefined) next[key] = basePrinterValues[key];
        else delete next[key];
        return next;
      });
      setSliceDirty(true);
    },
    [basePrinterValues],
  );

  const handleObjectOverrideChange = (stlId: string, key: string, value: ParamValue) => {
    setObjectOverrides((prev) => ({
      ...prev,
      [stlId]: { ...(prev[stlId] ?? {}), [key]: value },
    }));
    setSliceDirty(true);
  };

  const handleObjectOverrideReset = (stlId: string, key?: string) => {
    setObjectOverrides((prev) => {
      const next = { ...prev };
      if (!key) {
        delete next[stlId];
      } else if (next[stlId]) {
        const copy = { ...next[stlId] };
        delete copy[key];
        next[stlId] = copy;
      }
      return next;
    });
    setSliceDirty(true);
  };

  return (
    <div className="slicer-studio-root flex h-full w-full flex-col bg-studio-bg text-studio-fg">
      {/* 1. UNIFIED FULL-SCREEN SLICER STUDIO TOPBAR */}
      <SlicerTopBar
        stageMode={stageMode}
        plates={plates}
        activePlateId={activePlate?.id}
        gcodeAvailable={Boolean(gcodeParsed)}
        theme={theme}
        workerStatus={workerStatus}
        slicingInProgress={slicingInProgress}
        sliceJob={sliceJob}
        sliceDirty={sliceDirty}
        canSlice={
          !slicingInProgress && plateStlFiles.length > 0 && Boolean(selectedPrinter) && !hasBlockingSliceError
        }
        slicedGcodeLoaded={Boolean(slicedGcode)}
        loadedStampTag={loadedStampTag}
        gcodeTargetMismatch={gcodeTargetMismatch}
        activeCapabilityTag={activeCapability.tag}
        selectedPrinter={selectedPrinter}
        actionBusy={actionBusy}
        printerBusy={printerBusy}
        externalGcodeUnsafe={externalGcodeUnsafe}
        onBack={onBack}
        onToggleTheme={onToggleTheme}
        onSelectStageMode={setStageMode}
        onSelectPlate={(pid) => {
          setActivePlateId(pid);
          setSelectedStlId(null);
        }}
        onAddPlate={handleAddPlate}
        onRefreshWorkerStatus={() => void refreshWorkerStatus()}
        onClearCache={() => {
          void api
            .clearSliceCache()
            .then(() => {
              void refreshWorkerStatus();
              setNotice(bi('Đã xóa sạch cache cắt lớp.', 'Slicer cache cleared.'));
            })
            .catch((err: Error) => onError(err.message));
        }}
        onSlicePlate={() => {
          setSliceDirty(false);
          void handleSlicePlate();
        }}
        onOpenHistory={handleOpenSliceHistory}
        onDownloadGcode={handleDownloadGcode}
        onPrintSliced={() => void handlePrintSliced()}
      />

      {/* Offline Worker / Notice Banner */}
      {workerStatus && !workerStatus.online && (
        <div className="flex items-center justify-between border-b border-studio-border bg-studio-panel px-3 py-1 text-[11px] text-amber-700 dark:text-amber-300">
          <span>
            {bi(
              <>
                Docker <strong>slicer-worker</strong> chưa chạy. Khởi động trong{' '}
              </>,
              <>
                Docker <strong>slicer-worker</strong> is offline. Start it inside{' '}
              </>,
            )}
            <code>backend/</code>:{' '}
            <code className="rounded bg-studio-surface px-1.5 py-0.5 text-studio-fg">
              docker compose up -d --build slicer-worker
            </code>
          </span>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-2 border-b border-primary/35 bg-primary/15 px-3 py-1 text-[11px] text-primary">
          <span className="truncate">{notice}</span>
          <div className="flex shrink-0 items-center gap-2">
            {lastPrintedPrinterId && onOpenConsole && (
              <button
                type="button"
                onClick={() => onOpenConsole(lastPrintedPrinterId)}
                className="inline-flex items-center gap-1 rounded bg-primary px-2 py-0.5 text-[11px] font-medium text-white hover:brightness-110 cursor-pointer"
              >
                <ExternalLink className="h-3 w-3" />
                {bi('Mở Console máy đang in', 'Open Printer Console')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="rounded p-0.5 hover:bg-studio-elevated cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* 2. MAIN WORKSPACE: CALIBRATION / PLATES / PREPARE+PREVIEW */}
      {stageMode === 'calibration' ? (
        <SlicerCalibrationView
          printer={selectedPrinter}
          printerBusy={printerBusy}
          materialCode={settings.materialCode}
          slicerSettings={settings}
          tunedProfile={tunedProfile}
          onProfileUpdated={(prof) => setTunedProfile(prof)}
          onPrintStarted={(pid) => {
            setLastPrintedPrinterId(pid);
            onDispatched();
          }}
          onNotice={setNotice}
          onError={onError}
        />
      ) : stageMode === 'project' ? (
        <SlicerPlatesView
          plates={plates}
          activePlateId={activePlate?.id}
          stlFiles={stlFiles}
          buildVolume={buildVolume}
          sliceAllBusy={sliceAllBusy}
          canSliceAll={Boolean(selectedPrinter) && plates.some((p) => p.stlIds.length > 0)}
          sliceAllSummary={sliceAllSummary}
          onSliceAllPlates={() => void handleSliceAllPlates()}
          onAddPlate={handleAddPlate}
          onRemovePlate={handleRemovePlate}
          onOpenPlateInPrepare={(pid) => {
            setActivePlateId(pid);
            setStageMode('prepare');
          }}
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          {/* LEFT PARAMSPANEL (Dark System Theme) */}
          <aside className="flex w-[320px] shrink-0 flex-col overflow-y-auto border-r border-studio-border bg-studio-panel text-studio-fg">
            {/* SECTION 1: PRINTER */}
            <div className="border-b border-studio-border px-3 py-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-studio-fg">
                <span className="flex items-center gap-1.5">
                  {bi('Máy in', 'Printer')}
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide',
                      selectedIsBambu
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-600/40 dark:border-emerald-500/40'
                        : selectedIsAnycubic
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                          : 'bg-primary/15 text-primary border border-primary/35',
                    )}
                  >
                    {selectedIsBambu
                      ? `Bambu · ${activeCapability.kinematics === 'corexy' ? 'CoreXY' : 'i3'}`
                      : selectedIsAnycubic
                        ? 'Anycubic · i3'
                        : 'Elegoo · CoreXY'}
                  </span>
                  {modifiedPrinterCount > 0 && (
                    <span className="rounded bg-studio-orange/18 px-1 text-[9px] text-studio-orange">
                      {modifiedPrinterCount}
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title={bi('Nạp cấu hình từ JSON / Mã chia sẻ', 'Import profile from JSON / Share Code')}
                    onClick={() => {
                      setProfileModalTab('import');
                      setProfileModalOpen(true);
                    }}
                    className="inline-flex h-5 items-center gap-1 rounded border border-studio-border-strong bg-studio-panel px-1.5 text-[10px] font-medium text-primary hover:border-primary hover:text-studio-fg cursor-pointer"
                  >
                    <FolderDown className="h-3 w-3" />
                    {bi('Nạp', 'Import')}
                  </button>
                  <button
                    type="button"
                    title={bi('Lưu Custom Preset', 'Save Custom Preset')}
                    onClick={() => {
                      setProfileModalTab('save');
                      setProfileModalOpen(true);
                    }}
                    className="inline-flex h-5 items-center gap-1 rounded border border-studio-border-strong bg-studio-panel px-1.5 text-[10px] font-medium text-studio-fg-secondary hover:border-primary hover:text-studio-fg cursor-pointer"
                  >
                    <Save className="h-3 w-3" />
                    {bi('Lưu', 'Save')}
                  </button>
                  <button
                    type="button"
                    title={bi('Xuất & Chia sẻ cấu hình', 'Export & Share Profile')}
                    onClick={() => {
                      setProfileModalTab('share');
                      setProfileModalOpen(true);
                    }}
                    className="inline-flex h-5 items-center gap-1 rounded border border-studio-border-strong bg-studio-panel px-1.5 text-[10px] font-medium text-studio-fg-secondary hover:border-primary hover:text-studio-fg cursor-pointer"
                  >
                    <Share2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title={
                      selectedIsBambu
                        ? `Edit Printer Settings (${selectedPrinter?.name ?? 'Bambu Lab'})`
                        : selectedIsAnycubic
                          ? 'Edit Printer Settings (Anycubic Kobra X parameters)'
                          : 'Edit Printer Settings (Elegoo Centauri Carbon parameters)'
                    }
                    onClick={() => setPrinterModalOpen(true)}
                    className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Select
                    className="h-7 min-w-0 flex-1 rounded-[4px] border-studio-border-strong bg-studio-panel pl-2 pr-1.5 text-[11px] font-medium text-studio-fg"
                    value={effectivePrinterId}
                    onChange={(e) => setSelectedPrinterId(e.target.value)}
                    aria-label="Target LAN printer"
                  >
                    {enabledPrinters.map((p) => {
                      const v = p.specs?.buildVolumeMm;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} ({v ? `${v.x}×${v.y}` : '256×256'})
                        </option>
                      );
                    })}
                  </Select>
                  <Select
                    className="h-7 w-[112px] shrink-0 rounded-[4px] border-studio-border-strong bg-studio-panel pl-1.5 pr-1 text-[10px] text-studio-fg-secondary"
                    value={machinePresetName}
                    onChange={(e) => selectMachinePreset(e.target.value)}
                    title="Nozzle / Machine Profile"
                  >
                    {customPresets.printer.length > 0 && (
                      <optgroup label={bi('Profile tự tạo ([My])', 'My Custom Profiles')}>
                        {customPresets.printer.map((cp) => (
                          <option key={cp.id} value={cp.name}>
                            [My] {cp.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label={bi('Hệ thống', 'System Presets')}>
                      {visibleMachinePresets.map((mp) => (
                        <option key={mp.name} value={mp.name}>
                          {mp.name
                            .replace('Elegoo Centauri Carbon ', 'CC ')
                            .replace('Anycubic Kobra X ', 'Kobra X ')
                            .replace('FlashForge Creator 5 Pro ', 'C5P ')
                            .replace('Bambu Lab ', '')}
                        </option>
                      ))}
                    </optgroup>
                  </Select>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-studio-fg-muted">{bi('Loại bàn in', 'Bed type')}</span>
                  <Select
                    className="h-6 w-44 rounded-[3px] border-studio-border-strong bg-studio-panel pl-1.5 pr-1 text-[11px] text-studio-fg"
                    value={plateSurface}
                    onChange={(e) =>
                      setPlateSurface(
                        e.target.value as 'textured_pei' | 'smooth_pei' | 'cool_plate' | 'supertack' | 'engineering',
                      )
                    }
                  >
                    <option value="textured_pei">Textured PEI Plate</option>
                    <option value="smooth_pei">Smooth PEI / High Temp Plate</option>
                    <option value="cool_plate">Cool Plate</option>
                    <option value="supertack">SuperTack Plate</option>
                    <option value="engineering">Engineering Plate</option>
                  </Select>
                </div>

                {/* Compact 1-line Hardware Capability Strip (hover for full capability details) */}
                <div
                  title={`${activeCapability.tag} · ${activeCapability.hasAuxFan ? 'Aux Fan ✓' : 'No Aux Fan'} · ${activeCapability.hasAirFiltration ? 'Chamber/Filter ✓' : 'Open Frame'} · ${brandSchemaFilter.totalHidden} incompatible params hidden`}
                  className={cn(
                    'flex items-center justify-between gap-1 border-l-2 pl-2 py-0.5 text-[9.5px] font-medium tabular',
                    selectedIsBambu
                      ? 'border-l-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : selectedIsAnycubic
                        ? 'border-l-amber-500 text-amber-700 dark:text-amber-300'
                        : 'border-l-primary text-primary',
                  )}
                >
                  <span className="truncate">
                    {activeCapability.kinematics === 'corexy' ? 'CoreXY' : 'i3'} · ≤
                    {(activeCapability.maxAccelMmS2 / 1000).toFixed(0)}k · ≤
                    {activeCapability.maxVolumetricMm3S} mm³/s
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-0.5 text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="h-2.5 w-2.5" /> {activeCapability.tag}
                  </span>
                </div>
              </div>
            </div>

            {/* SECTION 2: FILAMENT (Unified compact rack — zero duplicate selectors so Process has maximum height) */}
            <div className="border-b border-studio-border px-3 py-1.5">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-studio-fg">
                <span className="flex items-center gap-1.5">
                  {bi('Nhựa in', 'Filament')}
                  {totalPrinterSlots > 1 && (
                    <span
                      className="rounded border border-emerald-500/35 bg-emerald-500/15 px-1 py-0 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300 tabular"
                      title={printerRack?.note ?? `${totalPrinterSlots} slots`}
                    >
                      {totalPrinterSlots} {bi('Khe', 'Slots')}
                    </span>
                  )}
                  {modifiedFilamentCount > 0 && (
                    <span className="rounded bg-studio-orange/18 px-1 text-[9px] text-studio-orange">
                      {modifiedFilamentCount}
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-normal text-studio-fg-muted tabular">
                    {settings.nozzleTemp}°/{settings.bedTemp}°C
                  </span>
                  {customPresets.filament.some((cp) => cp.name === filamentPresetName) && (
                    <button
                      type="button"
                      title={bi('Lưu đè Profile nhựa hiện tại', 'Save active custom filament')}
                      onClick={() => handleSaveCustomPreset('filament', filamentPresetName)}
                      className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] border border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                    >
                      <Save className="h-3 w-3" />
                    </button>
                  )}
                  {(() => {
                    const activeCustom = customPresets.filament.find((cp) => cp.name === filamentPresetName);
                    if (!activeCustom) return null;
                    return (
                      <button
                        type="button"
                        title={bi('Xóa Profile nhựa tự tạo', 'Delete custom filament')}
                        onClick={() => {
                          handleDeleteCustomPreset('filament', activeCustom.id);
                          const fb = visibleFilamentPresets[0]?.name;
                          if (fb) selectFilamentPreset(fb);
                        }}
                        className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] border border-studio-border-strong bg-studio-panel text-studio-fg-muted hover:border-rose-500/50 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    );
                  })()}
                </div>
              </div>
              <div className="space-y-1">
                {/* Live Printer Filament Bays (shown only for multi-slot AMS/ACE/IFS printers) */}
                {printerSlots.length > 1 && (
                  <div className="grid grid-cols-4 gap-1 rounded-[3px] border border-studio-border bg-studio-panel p-1">
                    {printerSlots.map((bay, idx) => {
                      const selectedBay = activeSlotIndex === idx;
                      const isEmpty = bay.material.toLowerCase() === 'empty';
                      return (
                        <button
                          key={bay.slot}
                          type="button"
                          onClick={() => {
                            setSelectedSlotIndex(idx);
                            if (!isEmpty && bay.material !== 'External' && bay.material !== 'Single') {
                              const code = inferMaterialCode(bay.material);
                              const spool = visibleQuickSpools.find((s) => s.code === code);
                              if (spool) {
                                const presetName = resolveQuickSpoolPresetName(activeBrandFilter, spool.code);
                                if (presetName) selectFilamentPreset(presetName);
                              }
                            }
                          }}
                          title={`Slot ${bay.label ?? bay.slot}: ${bay.material} (${bay.status})`}
                          className={cn(
                            'flex items-center justify-center gap-1 rounded-[2px] border px-1 py-0.5 text-[9.5px] transition-colors cursor-pointer',
                            selectedBay
                              ? 'border-primary bg-primary/18 font-semibold text-studio-fg'
                              : 'border-transparent bg-studio-panel text-studio-fg-muted hover:border-studio-border-strong hover:text-studio-fg',
                          )}
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full border border-studio-border-strong"
                            style={{ backgroundColor: bay.colorHex }}
                          />
                          <span className="tabular">{bay.label ?? `A${bay.slot}`}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {inlineFilamentCreateOpen && (
                  <div className="flex items-center gap-1 rounded-[3px] border border-primary/40 bg-primary/8 p-1 text-[10px]">
                    <input
                      type="text"
                      value={inlineFilamentName}
                      onChange={(e) => setInlineFilamentName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && inlineFilamentName.trim()) {
                          handleSaveCustomPreset('filament', inlineFilamentName.trim());
                          setInlineFilamentCreateOpen(false);
                        }
                        if (e.key === 'Escape') setInlineFilamentCreateOpen(false);
                      }}
                      placeholder={bi('Tên profile nhựa mới...', 'New filament profile name...')}
                      className="h-6 min-w-0 flex-1 rounded-[2px] border border-studio-border-strong bg-studio-panel px-2 text-[10px] text-studio-fg outline-none focus-visible:border-primary"
                    />
                    <button
                      type="button"
                      disabled={!inlineFilamentName.trim()}
                      onClick={() => {
                        handleSaveCustomPreset('filament', inlineFilamentName.trim());
                        setInlineFilamentCreateOpen(false);
                      }}
                      className="h-6 rounded-[2px] bg-primary px-2 text-[10px] font-semibold text-white hover:brightness-110 disabled:opacity-40 cursor-pointer"
                    >
                      {bi('Lưu', 'Save')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInlineFilamentCreateOpen(false)}
                      className="h-6 rounded-[2px] border border-studio-border-strong bg-studio-panel px-1.5 text-[10px] text-studio-fg-muted hover:text-studio-fg cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {/* UNIFIED PROJECT FILAMENTS RACK */}
                <SlicerProjectFilamentsBar
                  projectFilaments={projectFilaments}
                  defaultNozzleTemp={settings.nozzleTemp}
                  customFilamentPresets={customPresets.filament}
                  systemFilamentPresets={visibleFilamentPresets}
                  onSyncFromPrinter={syncFilamentsFromPrinter}
                  onOpenFlushModal={() => setFlushModalOpen(true)}
                  onAddFilament={addProjectFilament}
                  onUpdateFilament={updateProjectFilament}
                  onAssignSlotPreset={assignSlotFilamentPreset}
                  onEditSlotFilament={(idx) => {
                    setEditingFilamentSlotIdx(idx);
                    setFilamentModalOpen(true);
                  }}
                  onCreateFilamentProfile={() => {
                    const baseShort = filamentPresetName.split('@')[0]?.trim() || 'Custom Filament';
                    setInlineFilamentName(`${baseShort} Custom`);
                    setInlineFilamentCreateOpen(true);
                  }}
                  onRemoveFilament={removeProjectFilament}
                />

                <div>
                  <div
                    className={cn(
                      'grid gap-1',
                      visibleQuickSpools.length === 3 ? 'grid-cols-3' : 'grid-cols-4',
                    )}
                  >
                    {visibleQuickSpools.map((spool) => {
                      const active = settings.materialCode === spool.code;
                      return (
                        <button
                          key={spool.code}
                          type="button"
                          onClick={() => {
                            const presetName = resolveQuickSpoolPresetName(activeBrandFilter, spool.code);
                            if (presetName) selectFilamentPreset(presetName);
                          }}
                          className={cn(
                            'flex items-center justify-center gap-1.5 rounded-[3px] border py-0.5 text-[10px] transition-colors cursor-pointer',
                            active
                              ? 'border-primary bg-primary/18 font-semibold text-studio-fg'
                              : 'border-studio-border-strong bg-studio-panel text-studio-fg-muted hover:bg-studio-elevated',
                          )}
                        >
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: spool.color }}
                          />
                          <span>{spool.code}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 3: PROCESS [Global | Objects] + Advanced + Search */}
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex h-8 items-center justify-between gap-2 bg-studio-surface px-3 text-[11px]">
                <span className="font-semibold text-studio-fg">{bi('Tiến trình in', 'Process')}</span>
                <div className="inline-flex rounded-full bg-studio-panel p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setProcessScope('global')}
                    className={cn(
                      'rounded-full px-2.5 py-0.5 font-medium cursor-pointer transition-colors',
                      processScope === 'global'
                        ? 'bg-primary text-white'
                        : 'text-studio-fg-muted hover:text-studio-fg',
                    )}
                  >
                    {bi('Chung', 'Global')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setProcessScope('objects')}
                    className={cn(
                      'rounded-full px-2.5 py-0.5 font-medium cursor-pointer transition-colors',
                      processScope === 'objects'
                        ? 'bg-primary text-white'
                        : 'text-studio-fg-muted hover:text-studio-fg',
                    )}
                  >
                    {bi('Vật thể', 'Objects')} ({plateStlFiles.length})
                  </button>
                </div>
                <label
                  title={bi('Chuyển chế độ Cơ bản / Nâng cao', 'Toggle Simple vs Advanced parameters')}
                  className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-studio-fg-muted"
                >
                  <Checkbox
                    checked={advancedMode}
                    onCheckedChange={setAdvancedMode}
                    aria-label="Advanced settings"
                  />
                  {bi('Nâng cao', 'Adv')}
                </label>
              </div>

              {processScope === 'objects' ? (
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  {/* Multi-Part & Modifier Tree */}
                  <SlicerObjectsTree
                    activePlateName={activePlate?.name ?? 'Plate 1'}
                    plateStlFiles={plateStlFiles}
                    selectedStlId={selectedStlId}
                    selectedStlIds={selectedStlIds}
                    objectOverrides={objectOverrides}
                    projectFilaments={projectFilaments}
                    onSelectStl={handleSelectStl}
                    onSelectAll={() => setSelectedStlIds(plateStlFiles.map((s) => s.id))}
                    onClearSelection={() => setSelectedStlIds([])}
                    onSplitToParts={handleSplitToParts}
                    onAssemblePlateParts={handleAssemblePlateParts}
                    onAddVolumePrimitive={handleAddVolumePrimitive}
                    onOpenHeightRangeModal={() => setHeightRangeModalOpen(true)}
                    onAssignExtruder={assignExtruderToObject}
                    onDeleteObject={handleDeleteObjectById}
                  />

                  {/* Per-Object Setting Overrides (TabPrintModel cascade: Global -> Object) */}
                  {selectedStl ? (
                    <div className="flex min-h-0 flex-1 flex-col">
                      <div className="flex items-center justify-between border-b border-studio-border bg-studio-surface px-3 py-1.5 text-[10px]">
                        <span className="truncate font-semibold text-primary">
                          Overrides: {selectedStl.filename}
                        </span>
                        {Object.keys(objectOverrides[selectedStl.id] ?? {}).length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleObjectOverrideReset(selectedStl.id)}
                            className="text-studio-orange hover:underline cursor-pointer"
                          >
                            Reset all
                          </button>
                        )}
                      </div>
                      <div className="flex-1 overflow-y-auto bg-studio-panel">
                        <SlicerSchemaPanel
                          pages={SLICER_SCHEMA.processPages}
                          activePageId={activeProcessPageId}
                          options={SLICER_SCHEMA.options}
                          values={{ ...processValues, ...(objectOverrides[selectedStl.id] ?? {}) }}
                          baseValues={processValues}
                          onChange={(k, v) => handleObjectOverrideChange(selectedStl.id, k, v)}
                          onResetKey={(k) => handleObjectOverrideReset(selectedStl.id, k)}
                          advancedMode={advancedMode}
                          searchQuery={searchQuery}
                          hiddenKeys={processRules.hidden}
                          brandHiddenKeys={brandSchemaFilter.process}
                          disabledKeys={processRules.disabled}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 text-center text-[11px] text-studio-fg-muted">
                      Select an object above to override Process parameters specifically for it (cascades
                      Global → Object).
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Process Preset Combo + Live Settings Search */}
                  <div className="space-y-1.5 border-b border-studio-border px-3 py-2">
                    <div className="flex items-center gap-1">
                      <Select
                        className="h-7 min-w-0 flex-1 rounded-[3px] border-studio-border-strong bg-studio-panel pl-2 pr-1.5 text-[11px] text-studio-fg"
                        value={processPresetName}
                        onChange={(e) => selectProcessPreset(e.target.value)}
                        aria-label="Process preset"
                      >
                        {customPresets.process.length > 0 && (
                          <optgroup label={bi('Profile tự tạo ([My])', 'My Custom Profiles')}>
                            {customPresets.process.map((cp) => (
                              <option key={cp.id} value={cp.name}>
                                [My] {cp.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label={bi('Profile hệ thống', 'System Presets')}>
                          {(() => {
                            const activeNozzle = Number(printerValues.nozzle_diameter ?? 0.4);
                            const matched = activeBrandPack.processPresets.filter(
                              (p) => Math.abs(Number(p.nozzle) - activeNozzle) < 0.01,
                            );
                            const list = matched.length > 0 ? matched : activeBrandPack.processPresets;
                            return list.map((pp) => (
                              <option key={pp.name} value={pp.name}>
                                {pp.name}
                              </option>
                            ));
                          })()}
                        </optgroup>
                      </Select>
                      <button
                        type="button"
                        title={bi(
                          'Lưu Process hiện tại thành Preset riêng',
                          'Save current Process as Custom Preset',
                        )}
                        onClick={() => {
                          setProfileModalTab('save');
                          setProfileModalOpen(true);
                        }}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border border-studio-border-strong bg-studio-panel text-studio-fg-muted hover:border-primary hover:text-studio-fg cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                      </button>
                      {modifiedProcessCount > 0 && (
                        <button
                          type="button"
                          title={`Reset ${modifiedProcessCount} modified process parameter(s)`}
                          onClick={() => {
                            setProcessValues({ ...baseProcessValues });
                            setSliceDirty(true);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-studio-border-strong bg-studio-panel px-1.5 text-[10px] text-studio-orange hover:bg-studio-elevated cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {modifiedProcessCount}
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1.5 left-2 h-3.5 w-3.5 text-studio-fg-muted" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={
                          selectedIsAnycubic
                            ? bi(
                                'Tìm thông số Kobra X (seam, scarf, ironing, speed...)',
                                'Search Kobra X settings (seam, scarf, ironing, speed...)',
                              )
                            : bi(
                                'Tìm thông số Elegoo CC (seam, scarf, ironing, tree...)',
                                'Search Elegoo CC settings (seam, scarf, ironing, tree...)',
                              )
                        }
                        className="h-6 w-full rounded-[3px] border border-studio-border-strong bg-studio-panel pr-2 pl-7 text-[11px] text-studio-fg placeholder:text-studio-fg-muted focus-visible:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 6 Clean Underline Tabs */}
                  {!q && (
                    <div className="flex items-center justify-between border-b border-studio-border bg-studio-panel px-2">
                      {SLICER_SCHEMA.processPages.map((page) => {
                        const active = activeProcessPageId === page.id;
                        const shortLabel = page.title === 'Multimaterial' ? 'Multi' : page.title;
                        return (
                          <button
                            key={page.id}
                            type="button"
                            onClick={() => setActiveProcessPageId(page.id)}
                            title={page.title}
                            className={cn(
                              'border-b-2 px-1 py-1.5 text-[11px] transition-colors cursor-pointer',
                              active
                                ? 'border-primary font-semibold text-studio-fg'
                                : 'border-transparent text-studio-fg-muted hover:text-studio-fg',
                            )}
                          >
                            {shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Full ElegooSlicer Schema Parameter Tree (342 Process Parameters) */}
                  <div className="flex-1 overflow-y-auto bg-studio-panel">
                    <SlicerSchemaPanel
                      pages={SLICER_SCHEMA.processPages}
                      activePageId={activeProcessPageId}
                      options={SLICER_SCHEMA.options}
                      values={processValues}
                      baseValues={baseProcessValues}
                      onChange={handleProcessChange}
                      onResetKey={handleProcessResetKey}
                      advancedMode={advancedMode}
                      searchQuery={searchQuery}
                      hiddenKeys={processRules.hidden}
                      brandHiddenKeys={brandSchemaFilter.process}
                      disabledKeys={processRules.disabled}
                    />
                    {!q && activeProcessPageId === 'others' && (
                      <div className="space-y-1.5 border-t border-studio-border bg-studio-panel px-3 py-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-studio-fg-muted">
                          Web Plate Automation
                        </div>
                        <label className="flex cursor-pointer items-center justify-between text-[11px] text-studio-fg-secondary">
                          <span>Auto-arrange objects before slice</span>
                          <Checkbox checked={autoArrange} onCheckedChange={setAutoArrange} />
                        </label>
                        <label className="flex cursor-pointer items-center justify-between text-[11px] text-studio-fg-secondary">
                          <span>Auto-orient flattest base</span>
                          <Checkbox checked={autoOrient} onCheckedChange={setAutoOrient} />
                        </label>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </aside>

          {/* RIGHT FULL-BLEED DARK SYSTEM PLATER COLUMN (#1A1D23) */}
          <div className="relative flex min-w-0 flex-1 flex-col bg-studio-bg">
            {/* FLOATING CENTERED 21-TOOL PLATER TOOLBAR */}
            <SlicerViewportToolbar
              stageMode={stageMode}
              plateStlCount={plateStlFiles.length}
              selectedStlId={selectedStlId}
              undoCount={undoStack.length}
              redoCount={redoStack.length}
              gizmoTool={gizmoTool}
              primitiveMenuOpen={primitiveMenuOpen}
              varLayerOpen={varLayerOpen}
              cutPanelOpen={cutPanelOpen}
              textPanelOpen={textPanelOpen}
              svgPanelOpen={svgPanelOpen}
              hollowPanelOpen={hollowPanelOpen}
              paintCounts={paintCounts}
              onUploadFiles={(files) => void handleUploadStls(files)}
              onExport3mf={() => void handleExportProject3mf()}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onAddPlate={handleAddPlate}
              onAutoOrient={() => (selectedStl ? handleAutoOrientSelected() : handleAutoOrientPlate())}
              onCenterSelected={handleCenterSelected}
              on2dAutoArrange={handle2dAutoArrange}
              onTogglePrimitiveMenu={() => {
                setCutPanelOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setGizmoTool('orbit');
                setPrimitiveMenuOpen((o) => !o);
              }}
              onCloneSelected={handleCloneSelected}
              onRemoveSelected={handleRemoveSelected}
              onSplitObjects={handleSplitObjects}
              onSplitParts={handleSplitToParts}
              onToggleVarLayer={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setGizmoTool('orbit');
                setVarLayerOpen((o) => !o);
              }}
              onSelectGizmoTool={(tool) => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setGizmoTool(tool);
              }}
              onToggleLayFace={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setGizmoTool((t) => (t === 'lay_face' ? 'orbit' : 'lay_face'));
              }}
              onToggleCutPanel={() => {
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setGizmoTool('orbit');
                const target = selectedStl ?? plateStlFiles[0] ?? null;
                if (!selectedStl && target) {
                  setSelectedStlId(target.id);
                }
                if (!cutPanelOpen && target) {
                  setCutPlaneZ(Math.max(1, Math.round((target.parsed.sizeMm.z / 2) * 10) / 10));
                }
                setCutPanelOpen((o) => !o);
              }}
              onOpenBooleanModal={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setBooleanModalOpen(true);
              }}
              onMirrorAxis={handleMirrorSelected}
              onMirrorX={() => handleMirrorSelected('x')}
              onTogglePaintColor={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                if (projectFilaments.length < 2) addProjectFilament();
                setGizmoTool((t) => (t === 'paint_color' ? 'orbit' : 'paint_color'));
              }}
              onTogglePaintSupport={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setGizmoTool((t) => {
                  const next = t === 'paint_support' ? 'orbit' : 'paint_support';
                  if (next === 'paint_support') handleProcessChange('enable_support', true);
                  return next;
                });
              }}
              onTogglePaintSeam={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setSvgPanelOpen(false);
                setHollowPanelOpen(false);
                setGizmoTool((t) => (t === 'paint_seam' ? 'orbit' : 'paint_seam'));
              }}
              onTogglePaintFuzzy={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setSvgPanelOpen(false);
                setHollowPanelOpen(false);
                setGizmoTool((t) => (t === 'paint_fuzzy' ? 'orbit' : 'paint_fuzzy'));
              }}
              onToggleBrimEars={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setSvgPanelOpen(false);
                setHollowPanelOpen(false);
                setGizmoTool((t) => (t === 'brim_ears' ? 'orbit' : 'brim_ears'));
              }}
              onToggleSvgPanel={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setHollowPanelOpen(false);
                setGizmoTool('orbit');
                setSvgPanelOpen((o) => !o);
              }}
              onToggleAssemble={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setSvgPanelOpen(false);
                setHollowPanelOpen(false);
                setAssemblePickA(null);
                setGizmoTool((t) => (t === 'assemble' ? 'orbit' : 'assemble'));
              }}
              onToggleHollowPanel={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setSvgPanelOpen(false);
                setGizmoTool('orbit');
                setHollowPanelOpen((o) => !o);
              }}
              onOpenQuickGuide={() => setQuickGuideOpen(true)}
              onToggleTextPanel={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setVarLayerOpen(false);
                setGizmoTool('orbit');
                setTextPanelOpen((o) => !o);
              }}
              onToggleMeasure={() => {
                setCutPanelOpen(false);
                setPrimitiveMenuOpen(false);
                setTextPanelOpen(false);
                setVarLayerOpen(false);
                setMeasureResult(null);
                setGizmoTool((t) => (t === 'measure' ? 'orbit' : 'measure'));
              }}
              onClearPlate={() => {
                if (plateStlFiles.length === 0) return;
                if (
                  plateStlFiles.length > 1 &&
                  !window.confirm(
                    bi(
                      `Xóa toàn bộ ${plateStlFiles.length} vật thể trên bàn in này?`,
                      `Clear all ${plateStlFiles.length} objects on this build plate?`,
                    ),
                  )
                ) {
                  return;
                }
                pushUndoSnapshot();
                const ids = new Set(plateStlFiles.map((f) => f.id));
                setStlFiles((prev) => prev.filter((f) => !ids.has(f.id)));
                setPlates((prev) =>
                  prev.map((pl) => (pl.id === activePlate?.id ? { ...pl, stlIds: [] } : pl)),
                );
                setSelectedStlId(null);
                setSliceDirty(true);
                setNotice(
                  bi(
                    `Đã xóa ${plateStlFiles.length} vật thể trên bàn in. Bấm Ctrl+Z để hoàn tác.`,
                    `Cleared ${plateStlFiles.length} object(s) from plate. Press Ctrl+Z to undo.`,
                  ),
                );
              }}
            />

            {/* PLATE SETTINGS POPOVER (opened when clicking the flat 3D Settings icon on any build plate) */}
            <SlicerPlateQuickDock
              open={stageMode === 'prepare' && plateSettingsOpen}
              plateName={activePlate?.name ?? 'Plate 1'}
              plateIndex={Math.max(0, plates.findIndex((p) => p.id === activePlateId))}
              locked={Boolean(activePlate && lockedPlateIds[activePlate.id])}
              plateSurface={plateSurface}
              printSequence={
                String(processValues.print_sequence ?? 'by layer').toLowerCase().includes('object')
                  ? 'by_object'
                  : 'by_layer'
              }
              onClose={() => setPlateSettingsOpen(false)}
              onChangePlateSurface={(surf) => {
                setPlateSurface(surf);
                setSliceDirty(true);
              }}
              onChangePrintSequence={(seq) => {
                handleProcessChange('print_sequence', seq === 'by_object' ? 'by object' : 'by layer');
              }}
              onRenamePlate={(nextName) => {
                if (!activePlate) return;
                setPlates((prev) =>
                  prev.map((p) => (p.id === activePlate.id ? { ...p, name: nextName || p.name } : p)),
                );
              }}
            />

            <SlicerQuickGuideModal open={quickGuideOpen} onClose={() => setQuickGuideOpen(false)} />
            <SlicerProgressOverlay
              active={slicePhase !== null}
              stage={slicePhase ?? 'slicing'}
              printerName={selectedPrinter?.name ?? 'Printer'}
              plateName={activePlate?.name ?? 'Plate 1'}
              layerHeightMm={Number(processValues.layer_height ?? 0.2) || 0.2}
              objectCount={plateStlFiles.length}
              onCancel={() => {
                activeSliceJobIdRef.current = null;
                setSlicePhase(null);
                setSliceJob(null);
              }}
            />
            {/* Floating hover tooltip for the 6 flat 3D PartPlate side icons */}
            {stageMode === 'prepare' && hoveredPlateIcon && (() => {
              const isLocked = Boolean(lockedPlateIds[hoveredPlateIcon.plateId]);
              const labelMap: Record<typeof hoveredPlateIcon.action, string> = {
                delete: bi('Xóa bàn in (Delete Plate)', 'Delete Plate'),
                orient: bi('Tự xoay mặt phẳng tối ưu cho bàn này (Auto-Orient)', 'Auto-Orient Plate'),
                arrange: bi('Tự sắp xếp gọn mẫu trên bàn này (Arrange Plate)', 'Arrange Plate'),
                lock: isLocked
                  ? bi('Mở khóa bàn in (Unlock Plate)', 'Unlock Plate')
                  : bi('Khóa bàn in — chống di chuyển nhầm (Lock Plate)', 'Lock Plate'),
                settings: bi('Cài đặt bàn in: loại mặt bàn, thứ tự in, đổi tên', 'Plate Settings'),
                move_front: bi('Đưa bàn này lên làm Bàn 01 đầu tiên', 'Move Plate to Front'),
              };
              return (
                <div
                  style={{
                    left: `${Math.min(window.innerWidth - 240, hoveredPlateIcon.x + 14)}px`,
                    top: `${Math.max(12, hoveredPlateIcon.y - 34)}px`,
                  }}
                  className="pointer-events-none fixed z-50 rounded-md bg-slate-900/94 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg backdrop-blur-xs"
                >
                  {labelMap[hoveredPlateIcon.action]}
                  {hoveredPlateIcon.disabled && (
                    <span className="ml-1.5 text-[10px] text-amber-300">
                      ({bi('đang khóa / không khả dụng', 'disabled')})
                    </span>
                  )}
                </div>
              );
            })()}
            {/* FLOATING TOOL POPOVERS (Docked Top-Right so 3D object & build plate stay unobstructed) */}
            {stageMode === 'prepare' && primitiveMenuOpen && (
              <div className="absolute top-12 right-3 z-30 w-[300px] max-w-[calc(100%-24px)] space-y-2 rounded-[6px] border border-studio-border-strong bg-studio-surface/95 p-2.5 text-[11px] shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-studio-border pb-1">
                  <span className="font-semibold text-studio-fg">{bi('Thêm khối hình / Khoét lỗ', 'Add Primitive / Volume')}</span>
                  <button
                    type="button"
                    onClick={() => setPrimitiveMenuOpen(false)}
                    className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-16 text-[10px] font-medium text-studio-fg-muted">Solid:</span>
                  {(['cube', 'cylinder', 'disc'] as const).map((shape) => (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => handleAddPrimitive(shape)}
                      className="rounded bg-studio-elevated px-2 py-1 capitalize text-studio-fg hover:bg-primary hover:text-white cursor-pointer"
                    >
                      {shape}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-16 text-[10px] font-medium text-rose-700 dark:text-rose-300">Khoét lỗ:</span>
                  {(['cube', 'cylinder', 'sphere'] as const).map((shape) => (
                    <button
                      key={`neg-${shape}`}
                      type="button"
                      onClick={() => handleAddVolumePrimitive(shape, 'negative')}
                      className="rounded border border-rose-500/40 bg-rose-500/15 px-2 py-1 capitalize text-rose-700 dark:text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                    >
                      −{shape}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-16 text-[10px] font-medium text-amber-700 dark:text-amber-300">Modifier:</span>
                  {(['cube', 'cylinder'] as const).map((shape) => (
                    <button
                      key={`mod-${shape}`}
                      type="button"
                      onClick={() => handleAddVolumePrimitive(shape, 'modifier')}
                      className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 capitalize text-amber-700 dark:text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                    >
                      +{shape}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <SlicerJointCutPanel
              open={stageMode === 'prepare' && cutPanelOpen}
              jointStudioTab={jointStudioTab}
              plateStlFiles={plateStlFiles}
              selectedStl={selectedStl}
              cutBusy={cutBusy}
              decimateRatio={decimateRatio}
              cutAxis={cutAxis}
              cutPlaneZ={cutPlaneZ}
              cutLocalEnabled={cutLocalEnabled}
              cutLocalRadiusMm={cutLocalRadiusMm}
              cutJointType={cutJointType}
              cutFlipDir={cutFlipDir}
              cutJointSizeMm={cutJointSizeMm}
              cutJointDepthMm={cutJointDepthMm}
              cutJointTolMm={cutJointTolMm}
              cutJointOffsetU={cutJointOffsetU}
              cutJointOffsetV={cutJointOffsetV}
              joinPartAId={joinPartAId}
              joinPartBId={joinPartBId}
              explodeFactor={explodeFactor}
              onChangeTab={setJointStudioTab}
              onClose={() => {
                setCutPanelOpen(false);
                setExplodeFactor(0);
              }}
              onChangeDecimateRatio={setDecimateRatio}
              onDecimateSelected={(r) => void handleDecimateSelected(r)}
              onChangeCutAxis={(ax, resetZ) => {
                setCutAxis(ax);
                if (typeof resetZ === 'number') setCutPlaneZ(resetZ);
              }}
              onChangeCutPlaneZ={setCutPlaneZ}
              onChangeCutLocalEnabled={setCutLocalEnabled}
              onChangeCutLocalRadiusMm={setCutLocalRadiusMm}
              onChangeCutJointType={setCutJointType}
              onToggleCutFlipDir={() => setCutFlipDir((f) => !f)}
              onChangeCutJointSizeMm={setCutJointSizeMm}
              onChangeCutJointDepthMm={setCutJointDepthMm}
              onChangeCutJointTolMm={setCutJointTolMm}
              onChangeCutJointOffsetU={setCutJointOffsetU}
              onChangeCutJointOffsetV={setCutJointOffsetV}
              onCenterJoint={() => {
                setCutJointOffsetU(0);
                setCutJointOffsetV(0);
              }}
              onPerformCut={() => void handlePerformCut()}
              onChangeJoinPartAId={setJoinPartAId}
              onChangeJoinPartBId={setJoinPartBId}
              onJoinTwoParts={() => void handleJoinTwoParts()}
              onChangeExplodeFactor={setExplodeFactor}
              onRenameStl={(id, filename) =>
                setStlFiles((prev) => prev.map((x) => (x.id === id ? { ...x, filename } : x)))
              }
              onAutoArrangePlate={() => {
                setExplodeFactor(0);
                setArrangeSignal((n) => n + 1);
              }}
              onExportAllStls={handleExportAllStls}
            />

            {stageMode === 'prepare' && textPanelOpen && (
              <div className="absolute top-12 right-3 z-30 w-[284px] space-y-2 rounded-[8px] border border-primary/60 bg-studio-surface/96 p-3 text-[11px] shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-studio-border pb-1">
                  <div className="flex items-center gap-1.5 font-semibold text-studio-fg">
                    <Type className="h-3.5 w-3.5 text-primary" />
                    <span>{bi('Chữ 3D (Text Emboss)', '3D Text Emboss')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTextPanelOpen(false)}
                    className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={text3dInput}
                    onChange={(e) => setText3dInput(e.target.value)}
                    placeholder="3D Text (e.g. BADEE)"
                    className="h-7 w-full rounded border border-studio-border-strong bg-studio-panel px-2 text-studio-fg outline-none focus-visible:border-primary"
                  />
                  <div className="flex items-center gap-2">
                    <span className="w-20 text-[10.5px] text-studio-fg-secondary">
                      {bi('Độ dày (mm)', 'Thickness')}
                    </span>
                    <input
                      type="number"
                      min={0.6}
                      max={20}
                      step={0.5}
                      value={text3dThicknessMm}
                      onChange={(e) => setText3dThicknessMm(Math.max(0.6, Math.min(20, Number(e.target.value) || 1)))}
                      className="h-6 w-16 rounded border border-studio-border-strong bg-studio-panel px-1.5 font-mono text-studio-fg outline-none focus-visible:border-primary"
                    />
                    <span className="text-[10px] text-studio-fg-muted">mm</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['normal', bi('Khối nối', 'Join/Part')],
                        ['negative', bi('Khoét chìm', 'Cut')],
                        ['modifier', 'Modifier'],
                      ] as const
                    ).map(([roleKey, label]) => (
                      <button
                        key={roleKey}
                        type="button"
                        onClick={() => setText3dRole(roleKey)}
                        className={`flex-1 rounded border px-1.5 py-1 text-[10px] font-medium cursor-pointer ${
                          text3dRole === roleKey
                            ? 'border-primary bg-primary/15 text-primary'
                            : 'border-studio-border bg-studio-elevated text-studio-fg-secondary hover:text-studio-fg'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddText3D}
                  className="w-full rounded bg-primary px-2.5 py-1.5 font-medium text-white hover:brightness-110 cursor-pointer"
                >
                  {bi('Tạo chữ 3D lên bàn', 'Add 3D Text to Plate')}
                </button>
              </div>
            )}

            {stageMode === 'prepare' && varLayerOpen && selectedStl && (() => {
              const nozzleMm = Number(printerValues.nozzle_diameter ?? 0.4) || 0.4;
              const minH = Number(printerValues.min_layer_height ?? Math.max(0.06, Number((nozzleMm * 0.2).toFixed(2)))) || 0.08;
              const maxH = Number(printerValues.max_layer_height ?? Number((nozzleMm * 0.7).toFixed(2))) || 0.28;
              const baseH = Number(processValues.layer_height ?? 0.2) || 0.2;
              const firstH = Number(processValues.initial_layer_print_height ?? baseH) || baseH;
              const scaleZ = ((objectTransforms[selectedStl.id]?.scaleZ ?? selectedTransform?.scaleZ ?? 100) / 100) || 1;
              const objH = Math.max(firstH, selectedStl.parsed.sizeMm.z * scaleZ);
              const vlParams = {
                minLayerHeight: minH,
                baseLayerHeight: baseH,
                maxLayerHeight: maxH,
                firstLayerHeight: firstH,
                objectHeightMm: objH,
              };
              const curProfile =
                varLayerProfilesByStl[selectedStl.id] ?? createUniformLayerProfile(vlParams);

              return (
                <VariableLayerHeightPanel
                  open
                  objectName={selectedStl.filename}
                  objectHeightMm={objH}
                  minLayerHeight={minH}
                  baseLayerHeight={baseH}
                  maxLayerHeight={maxH}
                  qualitySpeed={varLayerQualitySpeed}
                  smoothRadius={varLayerSmoothRadius}
                  keepMin={varLayerKeepMin}
                  profile={curProfile}
                  onChangeQualitySpeed={setVarLayerQualitySpeed}
                  onChangeSmoothRadius={setVarLayerSmoothRadius}
                  onChangeKeepMin={setVarLayerKeepMin}
                  onApplyAdaptive={() => {
                    const computed = computeAdaptiveLayerProfile(
                      selectedStl.parsed.positions,
                      scaleZ,
                      vlParams,
                      varLayerQualitySpeed,
                    );
                    setVarLayerProfilesByStl((prev) => ({ ...prev, [selectedStl.id]: computed }));
                    handleObjectOverrideChange(selectedStl.id, 'adaptive_layer_height', true);
                    handleProcessChange('adaptive_layer_height', true);
                  }}
                  onApplySmooth={() => {
                    const smoothed = smoothLayerHeightProfile(
                      curProfile,
                      { minLayerHeight: minH, maxLayerHeight: maxH },
                      varLayerSmoothRadius,
                      varLayerKeepMin,
                    );
                    setVarLayerProfilesByStl((prev) => ({ ...prev, [selectedStl.id]: smoothed }));
                  }}
                  onReset={() => {
                    const flat = createUniformLayerProfile(vlParams);
                    setVarLayerProfilesByStl((prev) => ({ ...prev, [selectedStl.id]: flat }));
                    handleObjectOverrideChange(selectedStl.id, 'adaptive_layer_height', false);
                    handleProcessChange('adaptive_layer_height', false);
                  }}
                  onUpdateProfile={(next) => {
                    setVarLayerProfilesByStl((prev) => ({ ...prev, [selectedStl.id]: next }));
                    handleObjectOverrideChange(selectedStl.id, 'adaptive_layer_height', true);
                  }}
                  onClose={() => setVarLayerOpen(false)}
                  bi={bi}
                />
              );
            })()}

            {stageMode === 'prepare' &&
              selectedStl &&
              selectedTransform &&
              !varLayerOpen &&
              !cutPanelOpen &&
              !textPanelOpen &&
              !primitiveMenuOpen &&
              (gizmoTool === 'translate' || gizmoTool === 'rotate' || gizmoTool === 'scale') && (
                <TransformNumericHud
                  tool={gizmoTool}
                  transform={selectedTransform}
                  baseSizeMm={selectedStl.parsed.sizeMm}
                  onChange={updateTransformBatch}
                  onCenterOnPlate={() => updateTransformBatch({ posX: 0, posY: 0 })}
                  onDropToBed={() =>
                    updateTransformBatch({
                      posZ: Number(
                        ((selectedStl.parsed.sizeMm.z * (selectedTransform.scaleZ / 100)) / 2).toFixed(2),
                      ),
                    })
                  }
                  onClose={() => setGizmoTool('orbit')}
                  bi={bi}
                />
              )}

            {stageMode === 'prepare' && gizmoTool === 'measure' && (
              <div className="absolute top-12 right-3 z-30 flex items-center gap-2.5 rounded-[6px] border border-cyan-500/60 bg-studio-surface/95 px-3 py-1.5 text-[11px] shadow-xl backdrop-blur-md">
                <Ruler className="h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-400" />
                {measureResult ? (
                  <span className="font-mono text-studio-fg">
                    <strong className="text-cyan-700 dark:text-cyan-300">{measureResult.distMm} mm</strong>{' '}
                    (ΔX {measureResult.dx} · ΔY {measureResult.dy} · ΔZ {measureResult.dz})
                  </span>
                ) : (
                  <span className="text-studio-fg-secondary">
                    {bi('Click 2 điểm trên mẫu 3D để đo (mm)', 'Click 2 points on model to measure (mm)')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setGizmoTool('orbit')}
                  className="text-studio-fg-muted hover:text-studio-fg cursor-pointer"
                >
                  Done
                </button>
              </div>
            )}

            {/* GLGizmoBrimEars Popover */}
            {stageMode === 'prepare' && gizmoTool === 'brim_ears' && (
              <div className="absolute top-12 right-3 z-30 w-[270px] space-y-2 rounded-[8px] border border-teal-500/60 bg-studio-surface/96 p-3 text-[11px] shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-studio-border pb-1">
                  <span className="font-semibold text-teal-600 dark:text-teal-400">
                    {bi('Tai Brim chống cong (Brim Ears)', 'Manual Brim Ears')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGizmoTool('orbit')}
                    className="rounded p-0.5 text-studio-fg-muted hover:text-studio-fg cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-studio-fg-secondary">{bi('Bán kính', 'Radius')}:</span>
                  <input
                    type="range"
                    min={5}
                    max={25}
                    step={1}
                    value={brimEarRadiusMm}
                    onChange={(e) => setBrimEarRadiusMm(Number(e.target.value))}
                    className="flex-1 accent-teal-600 cursor-pointer"
                  />
                  <span className="w-10 text-right font-mono text-studio-fg">{brimEarRadiusMm}mm</span>
                </div>
                <p className="text-[10px] text-studio-fg-muted">
                  {bi(
                    'Click vào các góc mép dưới mẫu trên bàn in để gắn đĩa Brim mỏng 1 lớp (0.24mm).',
                    'Click corners along the bed plane to place 1-layer (0.24mm) anti-warp brim discs.',
                  )}
                </p>
              </div>
            )}

            {/* GLGizmoSVG Popover */}
            {stageMode === 'prepare' && svgPanelOpen && (
              <div className="absolute top-12 right-3 z-30 w-[290px] space-y-2 rounded-[8px] border border-primary/60 bg-studio-surface/96 p-3 text-[11px] shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-studio-border pb-1">
                  <span className="font-semibold text-studio-fg">
                    {bi('Chèn / Khắc hình SVG 3D', '3D SVG Emboss / Cut')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSvgPanelOpen(false)}
                    className="rounded p-0.5 text-studio-fg-muted hover:text-studio-fg cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-studio-fg-secondary">{bi('Kích thước (mm)', 'Size (mm)')}</span>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={svgSizeMm}
                      onChange={(e) => setSvgSizeMm(Math.max(5, Math.min(200, Number(e.target.value) || 30)))}
                      className="h-6 w-full rounded border border-studio-border-strong bg-studio-panel px-1.5 font-mono text-studio-fg"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-studio-fg-secondary">{bi('Độ dày (mm)', 'Depth (mm)')}</span>
                    <input
                      type="number"
                      min={0.5}
                      max={30}
                      step={0.5}
                      value={svgDepthMm}
                      onChange={(e) => setSvgDepthMm(Math.max(0.5, Math.min(30, Number(e.target.value) || 2)))}
                      className="h-6 w-full rounded border border-studio-border-strong bg-studio-panel px-1.5 font-mono text-studio-fg"
                    />
                  </label>
                </div>
                <div className="flex gap-1">
                  {(
                    [
                      ['normal', bi('Khối nổi', 'Part')],
                      ['negative', bi('Khoét chìm', 'Cut')],
                      ['modifier', 'Modifier'],
                    ] as const
                  ).map(([rk, lbl]) => (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => setSvgRole(rk)}
                      className={`flex-1 rounded border py-1 text-[10px] font-medium cursor-pointer ${
                        svgRole === rk
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-studio-border bg-studio-elevated text-studio-fg-secondary'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <label className="flex w-full items-center justify-center rounded bg-primary px-2.5 py-1.5 font-medium text-white hover:brightness-110 cursor-pointer">
                  {bi('Chọn file .SVG từ máy...', 'Import .SVG file...')}
                  <input
                    type="file"
                    accept=".svg,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      void f.text().then((txt) => handleAddSvgFromText(txt, f.name.replace(/\.svg$/i, '')));
                      e.target.value = '';
                    }}
                  />
                </label>
                <div className="flex items-center gap-1 pt-0.5">
                  <span className="text-[10px] text-studio-fg-muted">{bi('Mẫu nhanh:', 'Presets:')}</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleAddSvgFromText(
                        '<svg viewBox="0 0 100 100"><polygon fill="#000" points="50,5 61,35 95,35 68,57 79,90 50,70 21,90 32,57 5,35 39,35"/></svg>',
                        'star',
                      )
                    }
                    className="rounded border border-studio-border bg-studio-elevated px-2 py-0.5 text-[10px] text-studio-fg hover:border-primary cursor-pointer"
                  >
                    ★ Star
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleAddSvgFromText(
                        '<svg viewBox="0 0 100 100"><path fill="#000" d="M50 88 C20 65 5 45 5 28 C5 14 16 5 29 5 C38 5 46 10 50 18 C54 10 62 5 71 5 C84 5 95 14 95 28 C95 45 80 65 50 88 Z"/></svg>',
                        'heart',
                      )
                    }
                    className="rounded border border-studio-border bg-studio-elevated px-2 py-0.5 text-[10px] text-studio-fg hover:border-primary cursor-pointer"
                  >
                    ♥ Heart
                  </button>
                </div>
              </div>
            )}

            {/* GLGizmoAssembly Popover */}
            {stageMode === 'prepare' && gizmoTool === 'assemble' && (
              <div className="absolute top-12 right-3 z-30 w-[276px] space-y-2 rounded-[8px] border border-indigo-500/60 bg-studio-surface/96 p-3 text-[11px] shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-studio-border pb-1">
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    {bi('Ghép mặt-với-mặt (Assemble)', 'Assemble (Mate Faces)')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAssemblePickA(null);
                      setGizmoTool('orbit');
                    }}
                    className="rounded p-0.5 text-studio-fg-muted hover:text-studio-fg cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-studio-fg-secondary">{bi('Khe hở (Gap):', 'Gap:')}</span>
                  <input
                    type="number"
                    step={0.1}
                    value={assembleGapMm}
                    onChange={(e) => setAssembleGapMm(Number(e.target.value) || 0)}
                    className="h-6 w-16 rounded border border-studio-border-strong bg-studio-panel px-1.5 font-mono text-studio-fg"
                  />
                  <span className="text-[10px] text-studio-fg-muted">mm</span>
                </div>
                <div className="rounded bg-studio-panel px-2 py-1.5 text-[10.5px] text-studio-fg-secondary">
                  {assemblePickA
                    ? bi('✓ Đã chọn Mặt 1 — click Mặt 2 trên vật thể đích để ghép.', '✓ Face 1 picked — click Face 2 on target object.')
                    : bi('Bước 1: Click vào mặt phẳng của vật thể cần di chuyển.', 'Step 1: Click a face on the object to move.')}
                </div>
              </div>
            )}

            {/* GLGizmoHollow Popover */}
            {stageMode === 'prepare' && hollowPanelOpen && selectedStl && (
              <div className="absolute top-12 right-3 z-30 w-[276px] space-y-2 rounded-[8px] border border-primary/60 bg-studio-surface/96 p-3 text-[11px] shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-studio-border pb-1">
                  <span className="font-semibold text-studio-fg">
                    {bi('Làm rỗng & Lỗ thoát (Hollow)', 'Hollow & Drain Holes')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHollowPanelOpen(false)}
                    className="rounded p-0.5 text-studio-fg-muted hover:text-studio-fg cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-24 text-studio-fg-secondary">{bi('Độ dày thành:', 'Wall thickness:')}</span>
                  <input
                    type="number"
                    min={0.8}
                    max={10}
                    step={0.2}
                    value={hollowWallMm}
                    onChange={(e) => setHollowWallMm(Math.max(0.8, Math.min(10, Number(e.target.value) || 2)))}
                    className="h-6 w-16 rounded border border-studio-border-strong bg-studio-panel px-1.5 font-mono text-studio-fg"
                  />
                  <span className="text-[10px] text-studio-fg-muted">mm</span>
                </div>
                <button
                  type="button"
                  onClick={handleApplyHollow}
                  className="w-full rounded bg-primary px-2.5 py-1.5 font-medium text-white hover:brightness-110 cursor-pointer"
                >
                  {bi('Áp dụng làm rỗng (Infill 0%)', 'Apply Hollow Shell (0% Infill)')}
                </button>
                <div className="flex items-center gap-2 border-t border-studio-border pt-2">
                  <span className="text-studio-fg-secondary">{bi('Lỗ thoát Ø:', 'Drain Ø:')}</span>
                  <input
                    type="number"
                    min={2}
                    max={25}
                    step={1}
                    value={drainHoleDiaMm}
                    onChange={(e) => setDrainHoleDiaMm(Math.max(2, Math.min(25, Number(e.target.value) || 6)))}
                    className="h-6 w-14 rounded border border-studio-border-strong bg-studio-panel px-1.5 font-mono text-studio-fg"
                  />
                  <button
                    type="button"
                    onClick={handleAddDrainHole}
                    className="flex-1 rounded border border-rose-500/50 bg-rose-500/15 px-2 py-1 text-[10.5px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                  >
                    + {bi('Đục lỗ thoát', 'Add Drain Hole')}
                  </button>
                </div>
              </div>
            )}

            {/* 3D PLATER CANVAS + FLOATING HUDS */}
            <div className="relative min-h-0 flex-1">
              <Suspense
                fallback={
                  <Viewport3DSkeleton
                    label="Loading 3D Plater Engine..."
                    className="h-full w-full rounded-none border-0 bg-studio-bg"
                  />
                }
              >
                <SlicerViewport3D
                  mode={stageMode === 'preview' ? 'preview' : 'prepare'}
                  buildVolume={buildVolume}
                  printerBrand={selectedPrinter?.brand}
                  printerModel={selectedPrinter?.model}
                  printerLabel={selectedPrinter?.name ?? 'Elegoo Centauri Carbon'}
                  plates={plates}
                  activePlateId={activePlate?.id}
                  onSelectPlate={(pid) => {
                    setActivePlateId(pid);
                    setSelectedStlIds([]);
                  }}
                  onMoveStlToPlate={handleMoveStlToPlate}
                  stlItems={stlFiles}
                  selectedId={selectedStlId}
                  selectedIds={selectedStlIds}
                  onSelectId={handleSelectStl}
                  gizmoTool={gizmoTool}
                  arrangeSignal={arrangeSignal}
                  layFlatSignal={layFlatSignal}
                  cameraPreset={cameraPreset}
                  onContextMenuRequest={(info) => {
                    setViewportContextMenu({
                      x: Math.min(window.innerWidth - 248, Math.max(8, info.clientX)),
                      y: Math.min(window.innerHeight - 380, Math.max(8, info.clientY)),
                      stlId: info.stlId,
                    });
                  }}
                  onRegisterThumbnailCapture={(fn) => {
                    thumbnailCaptureRef.current = fn;
                  }}
                  lockedPlateIds={lockedPlateIds}
                  onPlateIconHover={setHoveredPlateIcon}
                  onCameraOrientationChange={handleCameraOrientationChange}
                  onPlateQuickAction={(pid, action) => {
                    if (action === 'delete') {
                      if (plates.length > 1) handleRemovePlate(pid);
                    } else if (action === 'orient') {
                      handleAutoOrientPlate();
                    } else if (action === 'arrange') {
                      handle2dAutoArrange();
                    } else if (action === 'lock') {
                      setLockedPlateIds((prev) => ({ ...prev, [pid]: !prev[pid] }));
                    } else if (action === 'settings') {
                      setCutPanelOpen(false);
                      setPrimitiveMenuOpen(false);
                      setTextPanelOpen(false);
                      setVarLayerOpen(false);
                      setPlateSettingsOpen((o) => !o);
                    } else if (action === 'move_front') {
                      setPlates((prev) => {
                        const target = prev.find((p) => p.id === pid);
                        if (!target) return prev;
                        return [target, ...prev.filter((p) => p.id !== pid)];
                      });
                    }
                  }}
                  gcodeParsed={gcodeParsed}
                  previewLayer={previewLayer}
                  previewMinLayer={previewMinLayer}
                  previewStepPercent={previewStepPercent}
                  singleLayer={singleLayer}
                  colorScheme={colorScheme}
                  projectFilaments={projectFilaments}
                  bedType={BED_SURFACE_TO_TYPE[plateSurface] ?? 'Textured PEI Plate'}
                  primeTower={
                    projectFilaments.length > 1
                      ? { enabled: enablePrimeTower, widthMm: primeTowerWidthMm }
                      : null
                  }
                  primeTowers={perPlatePrimeTowers}
                  onPrimeTowerMove={(plateId, posX, posY) => {
                    setPrimeTowerPositions((prev) => ({ ...prev, [plateId]: { posX, posY } }));
                    setSliceDirty(true);
                    setNotice(
                      bi(
                        `Đã dời Tháp xả màu (Prime Tower) tới X=${posX}mm, Y=${posY}mm.`,
                        `Moved Prime Tower to X=${posX}mm, Y=${posY}mm.`,
                      ),
                    );
                  }}
                  paintConfig={paintConfig}
                  showTravel={showTravel}
                  showSeams={showSeams}
                  showRetractions={showRetractions}
                  showToolchanges={showToolchanges}
                  hiddenRoles={hiddenRoles}
                  cutPlaneZ={cutPanelOpen && jointStudioTab === 'cut' ? cutPlaneZ : null}
                  cutAxis={cutAxis}
                  jointPreview={
                    cutPanelOpen && jointStudioTab === 'cut'
                      ? {
                          type: cutJointType,
                          sizeMm: cutJointSizeMm,
                          depthMm: cutJointDepthMm,
                          offsetUMm: cutJointOffsetU,
                          offsetVMm: cutJointOffsetV,
                          flip: cutFlipDir,
                          localRadiusMm: cutLocalEnabled ? cutLocalRadiusMm : 0,
                        }
                      : null
                  }
                  explodeFactor={cutPanelOpen && jointStudioTab === 'export' ? explodeFactor : 0}
                  varLayerViz={varLayerViz}
                  flattenMode={flattenMode}
                  onPlaceBrimEar={handlePlaceBrimEar}
                  onAssemblePick={handleAssemblePick}
                  onMeasureResult={setMeasureResult}
                  onPaintPoint={(kind) => setPaintCounts((prev) => ({ ...prev, [kind]: prev[kind] + 1 }))}
                  onPaintTriangles={handlePaintTriangles}
                  onLayOnFace={handleLayOnFace}
                  onTransformChange={(id, tr) => {
                    setObjectTransforms((prev) => ({ ...prev, [id]: tr }));
                    if (id === selectedStlId) setSelectedTransform(tr);
                  }}
                  externalTransform={externalTransform}
                  externalTransforms={externalTransforms}
                  arrangePositions={arrangePositions}
                />
              </Suspense>

              {/* PREPARE MODE: 3D Painting & Lay-on-Face Floating Tool HUD */}
              {stageMode === 'prepare' && (
                <PaintToolHud
                  gizmoTool={gizmoTool}
                  paintConfig={paintConfig}
                  projectFilaments={projectFilaments}
                  flattenMode={flattenMode}
                  onChangeFlattenMode={setFlattenMode}
                  paintedCount={
                    selectedStl
                      ? Object.keys(
                          gizmoTool === 'paint_color'
                            ? (selectedStl.paintColor ?? {})
                            : gizmoTool === 'paint_support'
                              ? (selectedStl.paintSupport ?? {})
                              : gizmoTool === 'paint_fuzzy'
                                ? (selectedStl.paintFuzzy ?? {})
                                : (selectedStl.paintSeam ?? {}),
                        ).length
                      : 0
                  }
                  onChangeConfig={(patch) => setPaintConfig((prev) => ({ ...prev, ...patch }))}
                  onClearPaint={handleClearSelectedPaint}
                  onClose={() => setGizmoTool('orbit')}
                />
              )}

              {/* PREPARE MODE: Multi-Object Manipulation HUD */}
              {stageMode === 'prepare' && selectedStlIds.length > 1 && (
                <div className="absolute bottom-24 left-3 z-10 w-[280px] rounded-[4px] border border-studio-accent/50 bg-studio-panel/95 p-2.5 text-[11px] shadow-xl backdrop-blur-xs">
                  <div className="mb-1.5 flex items-center justify-between border-b border-studio-border-strong pb-1">
                    <span className="font-semibold text-studio-fg">
                      {bi(
                        `Đã chọn ${selectedStlIds.length} vật thể`,
                        `${selectedStlIds.length} objects selected`,
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedStlIds([])}
                      className="text-[10px] text-studio-fg-muted hover:text-studio-fg"
                    >
                      {bi('Bỏ chọn', 'Clear')}
                    </button>
                  </div>
                  <div className="mb-2 text-[10px] text-studio-fg-muted">
                    {bi(
                      'Kéo trực tiếp trên bàn in hoặc dùng gizmo 3D để di chuyển / xoay / thu phóng cùng lúc.',
                      'Drag directly on the bed or use the 3D gizmo to move / rotate / scale together.',
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="w-12 text-studio-fg-muted">Move X</span>
                      <div className="flex flex-1 gap-1">
                        {[-10, -1, 1, 10].map((d) => (
                          <button
                            key={`mx-${d}`}
                            type="button"
                            onClick={() => nudgeSelectedObjects(d, 0, 0)}
                            className="flex-1 rounded-[2px] border border-studio-border-strong bg-studio-bg px-1 py-0.5 text-[10px] text-studio-fg hover:border-studio-accent"
                          >
                            {d > 0 ? `+${d}` : d}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="w-12 text-studio-fg-muted">Move Y</span>
                      <div className="flex flex-1 gap-1">
                        {[-10, -1, 1, 10].map((d) => (
                          <button
                            key={`my-${d}`}
                            type="button"
                            onClick={() => nudgeSelectedObjects(0, d, 0)}
                            className="flex-1 rounded-[2px] border border-studio-border-strong bg-studio-bg px-1 py-0.5 text-[10px] text-studio-fg hover:border-studio-accent"
                          >
                            {d > 0 ? `+${d}` : d}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="w-12 text-studio-fg-muted">Rot Z</span>
                      <div className="flex flex-1 gap-1">
                        {[-90, -15, 15, 90].map((deg) => (
                          <button
                            key={`rz-${deg}`}
                            type="button"
                            onClick={() => rotateSelectedObjectsZ(deg)}
                            className="flex-1 rounded-[2px] border border-studio-border-strong bg-studio-bg px-1 py-0.5 text-[10px] text-studio-fg hover:border-studio-accent"
                          >
                            {deg > 0 ? `+${deg}°` : `${deg}°`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1 border-t border-studio-border-strong pt-1.5">
                    <button
                      type="button"
                      onClick={handleAssemblePlateParts}
                      className="flex-1 rounded-[2px] border border-studio-border-strong bg-studio-bg px-1.5 py-1 text-[10px] font-medium text-studio-fg hover:border-studio-accent"
                    >
                      {bi('Gộp nhóm', 'Assemble')}
                    </button>
                    <button
                      type="button"
                      onClick={handleCloneSelected}
                      className="flex-1 rounded-[2px] border border-studio-border-strong bg-studio-bg px-1.5 py-1 text-[10px] font-medium text-studio-fg hover:border-studio-accent"
                    >
                      {bi('Nhân bản', 'Clone')}
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveSelected}
                      className="rounded-[2px] border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[10px] font-medium text-rose-400 hover:bg-rose-500/20"
                    >
                      {bi('Xóa', 'Del')}
                    </button>
                  </div>
                </div>
              )}

              {/* PREPARE MODE: Floating ElegooSlicer Object Manipulation HUD (GizmoObjectManipulation) */}
              {stageMode === 'prepare' && selectedStlIds.length === 1 && selectedStl && selectedTransform && (
                <div className="absolute bottom-24 left-3 z-10 w-[264px] rounded-[4px] border border-studio-border-strong bg-studio-panel/95 p-2.5 text-[11px] shadow-xl backdrop-blur-xs">
                  <div className="mb-1.5 flex items-center justify-between border-b border-studio-border-strong pb-1">
                    <span className="truncate font-semibold text-studio-fg">{selectedStl.filename}</span>
                    <span className="text-[10px] text-studio-fg-muted tabular">
                      {selectedStl.parsed.sizeMm.x}×{selectedStl.parsed.sizeMm.y}×
                      {selectedStl.parsed.sizeMm.z}mm
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {(
                      [
                        ['Move (mm)', ['posX', 'posY', 'posZ']],
                        ['Rot (°)', ['rotX', 'rotY', 'rotZ']],
                        ['Scale (%)', ['scaleX', 'scaleY', 'scaleZ']],
                      ] as const
                    ).map(([label, keys]) => (
                      <div key={label} className="grid grid-cols-4 items-center gap-1">
                        <span className="text-[10px] text-studio-fg-secondary">{label}</span>
                        {keys.map((k, idx) => (
                          <div key={k} className="relative">
                            <span
                              className={cn(
                                'pointer-events-none absolute top-1 left-1 text-[9px] font-bold',
                                idx === 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : idx === 1
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-sky-700 dark:text-sky-400',
                              )}
                            >
                              {idx === 0 ? 'X' : idx === 1 ? 'Y' : 'Z'}
                            </span>
                            <input
                              type="number"
                              step={label.startsWith('Scale') ? 5 : 1}
                              value={selectedTransform[k]}
                              onChange={(e) => updateTransformField(k, Number(e.target.value))}
                              className="h-5 w-full rounded-[2px] border border-studio-border-strong bg-studio-surface pr-1 pl-3.5 text-right font-mono text-[10px] text-studio-fg outline-none focus-visible:border-primary"
                            />
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PREVIEW MODE: Compact Tabbed Preview HUD + G-code Inspector */}
              <SlicerPreviewHud
                visible={stageMode === 'preview'}
                gcodeParsed={gcodeParsed}
                slicedGcode={slicedGcode}
                sliceJob={sliceJob}
                qualityReport={qualityReport}
                intelligenceV2={intelligenceV2}
                qualitySyncing={qualitySyncing}
                qualityEnriched={qualityEnriched}
                previewHudCollapsed={previewHudCollapsed}
                previewHudTab={previewHudTab}
                qualityExpanded={qualityExpanded}
                colorScheme={colorScheme}
                projectFilaments={projectFilaments}
                defaultMaterialCode={settings.materialCode}
                hiddenRoles={hiddenRoles}
                showTravel={showTravel}
                showSeams={showSeams}
                showRetractions={showRetractions}
                showToolchanges={showToolchanges}
                previewLayer={previewLayer}
                plateStlCount={plateStlFiles.length}
                hasPreOptimizeSnapshot={Boolean(preOptimizeSnapshot)}
                actionBusy={actionBusy}
                gcodeInspectorOpen={gcodeInspectorOpen}
                activeLayerGcodeSnippet={activeLayerGcodeSnippet}
                onChangeCollapsed={setPreviewHudCollapsed}
                onChangeTab={setPreviewHudTab}
                onToggleQualityExpanded={() => setQualityExpanded((v) => !v)}
                onExpandQuality={() => setQualityExpanded(true)}
                onChangeColorScheme={setColorScheme}
                onToggleSupportHidden={(hide) => {
                  setHiddenRoles((prev) =>
                    hide
                      ? Array.from(new Set([...prev, 10, 11]))
                      : prev.filter((id) => id !== 10 && id !== 11),
                  );
                }}
                onToggleRoleVisibility={toggleRoleVisibility}
                onChangeShowTravel={setShowTravel}
                onChangeShowSeams={setShowSeams}
                onChangeShowRetractions={setShowRetractions}
                onChangeShowToolchanges={setShowToolchanges}
                onJumpToQualityLayer={(layer) => {
                  setPreviewLayer(layer);
                  setColorScheme('quality');
                }}
                appliedAiHeightRanges={(plateStlFiles[0]?.layerRanges ?? []).filter((lr) =>
                  (lr.id ?? '').startsWith('ai_slope_'),
                )}
                onApplyQualityPatches={applyQualityPatches}
                onApplyRecommendedHeightRanges={handleApplyRecommendedHeightRanges}
                onClearAiHeightRanges={handleClearAiHeightRanges}
                onApplyRefinementStrategy={handleApplyRefinementStrategy}
                onRestoreQualityBaseline={handleRestoreQualityBaseline}
                onOpenKnowledgeEntry={(id) => void handleOpenKnowledgeEntry(id)}
                onDownloadGcode={handleDownloadGcode}
                onToggleGcodeInspector={() => setGcodeInspectorOpen((o) => !o)}
                onCloseGcodeInspector={() => setGcodeInspectorOpen(false)}
                onQueueSliced={() => void handleQueueSliced()}
              />

              {/* PREVIEW SCRUBBER DOCK & CAMERA VIEW CUBE */}
              <SlicerBottomScrubber
                stageMode={stageMode}
                gcodeParsed={gcodeParsed}
                previewLayer={previewLayer}
                previewMinLayer={previewMinLayer}
                previewStepPercent={previewStepPercent}
                singleLayer={singleLayer}
                isPlayingToolhead={isPlayingToolhead}
                layerActions={layerActions}
                projectFilamentsCount={projectFilaments.length}
                cameraPresetView={cameraPreset.view}
                viewCubeElRef={viewCubeElRef}
                onChangePreviewLayer={setPreviewLayer}
                onChangePreviewMinLayer={setPreviewMinLayer}
                onToggleSingleLayer={() => setSingleLayer((s) => !s)}
                onAddPauseAtLayer={(layer) => {
                  setLayerActions((prev) => [
                    ...prev.filter((a) => !(a.layer === layer && a.type === 'pause')),
                    { layer, type: 'pause' },
                  ]);
                  setSliceDirty(true);
                  setNotice(
                    bi(
                      `Đã chèn lệnh Tạm dừng (Pause) tại Lớp ${layer} — nhấn Cắt lớp lại để áp dụng!`,
                      `Added Pause at Layer ${layer} — re-slice to inject!`,
                    ),
                  );
                }}
                onAddFilamentChangeAtLayer={(layer) => {
                  setLayerActions((prev) => [
                    ...prev.filter((a) => !(a.layer === layer && a.type === 'filament_change')),
                    { layer, type: 'filament_change', extruder: Math.min(projectFilaments.length, 2) },
                  ]);
                  setSliceDirty(true);
                  setNotice(
                    bi(
                      `Đã chèn lệnh Đổi nhựa (M600/AMS) tại Lớp ${layer} — nhấn Cắt lớp lại để áp dụng!`,
                      `Added Filament Change at Layer ${layer} — re-slice to inject!`,
                    ),
                  );
                }}
                onRemoveLayerAction={(idx) => {
                  setLayerActions((p) => p.filter((_, i) => i !== idx));
                  setSliceDirty(true);
                }}
                onTogglePlayToolhead={() => {
                  if (previewStepPercent >= 100) setPreviewStepPercent(2);
                  setIsPlayingToolhead((p) => !p);
                }}
                onChangePreviewStepPercent={(val) => {
                  setIsPlayingToolhead(false);
                  setPreviewStepPercent(val);
                }}
                onSelectCameraPreset={(view) => setCameraPreset((prev) => ({ view, seq: prev.seq + 1 }))}
              />

              {/* BOTTOM-RIGHT: PrePrintChecker Diagnostics + Selected Object Info Card */}
              <div
                className={cn(
                  'absolute bottom-3 z-10 flex w-72 flex-col items-end gap-2 transition-[right] duration-150',
                  varLayerOpen ? 'right-14' : 'right-3',
                )}
              >
                {stageMode === 'prepare' &&
                  preCheckDiagnostics.slice(0, 3).map((d) => {
                    const isErr = d.level === 'error';
                    return (
                      <div
                        key={d.id}
                        className={cn(
                          'w-full rounded-[4px] border border-l-4 bg-studio-panel/95 p-2.5 text-[11px] shadow-xl backdrop-blur-xs',
                          isErr
                            ? 'border-rose-500/40 border-l-rose-500'
                            : 'border-amber-500/40 border-l-amber-400',
                        )}
                      >
                        <div
                          className={cn(
                            'font-semibold',
                            isErr ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-300',
                          )}
                        >
                          {isErr ? 'ERROR (BLOCKING):' : 'WARNING:'}
                        </div>
                        <div className="mt-0.5 leading-snug text-studio-fg">{d.message}</div>
                        {d.targetKey && (
                          <button
                            type="button"
                            onClick={() => {
                              setProcessScope('global');
                              setSearchQuery(d.targetKey!);
                            }}
                            className="mt-1 text-[10px] font-medium text-primary underline hover:text-studio-fg cursor-pointer"
                          >
                            Jump to ({d.targetKey})
                          </button>
                        )}
                      </div>
                    );
                  })}

                {stageMode === 'prepare' && selectedStl && (
                  <div className="w-full rounded-[4px] border border-primary/40 border-l-4 border-l-[#1677ff] bg-studio-panel/95 p-2.5 text-[11px] shadow-xl backdrop-blur-xs tabular">
                    <div className="truncate font-semibold text-studio-fg">
                      Object name: <span className="font-normal text-studio-fg">{selectedStl.filename}</span>
                    </div>
                    <div className="mt-0.5 text-studio-fg-secondary">
                      Size:{' '}
                      <span className="text-studio-fg">
                        {selectedStl.parsed.sizeMm.x} × {selectedStl.parsed.sizeMm.y} ×{' '}
                        {selectedStl.parsed.sizeMm.z} mm
                      </span>
                    </div>
                    <div className="text-studio-fg-secondary">
                      Volume:{' '}
                      <span className="text-studio-fg">
                        {(selectedStl.parsed.volumeCm3 * 1000).toFixed(1)} mm³
                      </span>
                    </div>
                    <div className="text-studio-fg-secondary">
                      Triangles:{' '}
                      <span className="text-studio-fg">
                        {selectedStl.parsed.triangleCount.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}

                <div className="rounded-[4px] border border-studio-border-strong bg-studio-panel/95 px-2.5 py-1 text-[10px] text-studio-fg-secondary shadow-md tabular">
                  {activePlate?.name ?? 'Plate 1'} · {buildVolume.x}×{buildVolume.y}mm ·{' '}
                  {plateSurface === 'textured_pei'
                    ? 'Textured PEI'
                    : plateSurface === 'smooth_pei'
                      ? 'Smooth PEI'
                      : plateSurface === 'supertack'
                        ? 'SuperTack'
                        : plateSurface === 'engineering'
                          ? 'Engineering'
                          : 'Cool Plate'}
                </div>
              </div>

              {/* 3D VIEWPORT RIGHT-CLICK CONTEXT MENU (OrcaSlicer / Bambu Studio style) */}
              {stageMode === 'prepare' && viewportContextMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setViewportContextMenu(null)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setViewportContextMenu(null);
                    }}
                  />
                  <div
                    style={{ left: viewportContextMenu.x, top: viewportContextMenu.y }}
                    className="fixed z-50 w-56 rounded-md border border-studio-border-strong bg-studio-panel/98 py-1 text-[11px] text-studio-fg shadow-2xl backdrop-blur-xs"
                  >
                    {selectedStlIds.length > 0 ? (
                      <>
                        <div className="truncate border-b border-studio-border px-3 py-1.5 text-[10px] font-semibold text-studio-fg-muted">
                          {selectedStlIds.length > 1
                            ? bi(`Đã chọn ${selectedStlIds.length} vật thể`, `${selectedStlIds.length} objects selected`)
                            : selectedStl?.filename ?? 'Object'}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleCenterSelected();
                            setViewportContextMenu(null);
                          }}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                        >
                          <span>{bi('Đặt về tâm bàn (Center)', 'Center on Plate')}</span>
                        </button>
                        {selectedStl && (
                          <button
                            type="button"
                            onClick={() => {
                              handleAutoOrientSelected();
                              setViewportContextMenu(null);
                            }}
                            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                          >
                            <span>{bi('Tự xoay mặt phẳng đáy', 'Auto-Orient Flattest Base')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setGizmoTool('lay_face');
                            setViewportContextMenu(null);
                          }}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                        >
                          <span>{bi('Đặt mặt bất kỳ lên bàn', 'Lay on Face')}</span>
                          <span className="text-[9.5px] text-studio-fg-muted">F</span>
                        </button>
                        {selectedStl && (
                          <button
                            type="button"
                            onClick={() => {
                              pushUndoSnapshot();
                              setLayFlatSignal((n) => n + 1);
                              setViewportContextMenu(null);
                            }}
                            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                          >
                            <span>{bi('Hạ sát mặt bàn (Drop to Bed)', 'Drop to Bed')}</span>
                          </button>
                        )}
                        {selectedStl && (
                          <button
                            type="button"
                            onClick={() => {
                              pushUndoSnapshot();
                              const resetTr: ObjectTransform = {
                                posX: 0,
                                posY: 0,
                                posZ: 0,
                                rotX: 0,
                                rotY: 0,
                                rotZ: 0,
                                scaleX: 100,
                                scaleY: 100,
                                scaleZ: 100,
                              };
                              setObjectTransforms((prev) => ({ ...prev, [selectedStl.id]: resetTr }));
                              setSelectedTransform(resetTr);
                              setExternalTransform((prev) => ({
                                id: selectedStl.id,
                                transform: resetTr,
                                seq: (prev?.seq ?? 0) + 1,
                              }));
                              setSliceDirty(true);
                              setViewportContextMenu(null);
                            }}
                            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                          >
                            <span>{bi('Đặt lại vị trí & tỷ lệ (Reset)', 'Reset Transform')}</span>
                          </button>
                        )}
                        <div className="flex flex-wrap items-center gap-1 px-3 py-1">
                          <span className="text-[10px] text-studio-fg-muted mr-auto">
                            {bi('Xoay / Lật:', 'Rotate / Mirror:')}
                          </span>
                          <button
                            type="button"
                            onClick={() => rotateSelectedObjectsZ(-90)}
                            className="rounded border border-studio-border-strong bg-studio-surface px-1.5 py-0.5 text-[10px] hover:border-primary cursor-pointer"
                          >
                            -90°
                          </button>
                          <button
                            type="button"
                            onClick={() => rotateSelectedObjectsZ(90)}
                            className="rounded border border-studio-border-strong bg-studio-surface px-1.5 py-0.5 text-[10px] hover:border-primary cursor-pointer"
                          >
                            +90°
                          </button>
                          {selectedStl && (
                            <>
                              {(['x', 'y', 'z'] as const).map((ax) => (
                                <button
                                  key={ax}
                                  type="button"
                                  onClick={() => {
                                    handleMirrorSelected(ax);
                                    setViewportContextMenu(null);
                                  }}
                                  className="rounded border border-studio-border-strong bg-studio-surface px-1.5 py-0.5 text-[10px] uppercase hover:border-primary cursor-pointer"
                                >
                                  {ax}
                                </button>
                              ))}
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1 px-3 py-1">
                          <span className="text-[10px] text-studio-fg-muted mr-auto">
                            {bi('Thêm khối:', 'Add Volume:')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              handleAddVolumePrimitive('cube', 'negative');
                              setViewportContextMenu(null);
                            }}
                            className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                          >
                            {bi('Khoét lỗ', 'Negative')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleAddVolumePrimitive('cube', 'modifier');
                              setViewportContextMenu(null);
                            }}
                            className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                          >
                            Modifier
                          </button>
                        </div>
                        <div className="my-1 border-t border-studio-border" />
                        <button
                          type="button"
                          onClick={() => {
                            handleCloneSelected();
                            setViewportContextMenu(null);
                          }}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                        >
                          <span>{bi('Nhân bản 1 bản (Clone)', 'Clone ×1')}</span>
                        </button>
                        <div className="flex items-center gap-1 px-3 py-1.5">
                          <span className="text-[10px] text-studio-fg-muted mr-auto">
                            {bi('Nhân bản N:', 'Clone N:')}
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={40}
                            value={contextCloneCount}
                            onChange={(e) => setContextCloneCount(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                            className="h-5 w-11 rounded border border-studio-border-strong bg-studio-surface px-1 text-center font-mono text-[10px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              handleCloneCopies(contextCloneCount);
                              setViewportContextMenu(null);
                            }}
                            className="rounded bg-primary px-2 py-0.5 text-[10px] font-semibold text-white hover:brightness-110 cursor-pointer"
                          >
                            +{contextCloneCount}
                          </button>
                        </div>
                        {selectedStlIds.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              handleAssemblePlateParts();
                              setViewportContextMenu(null);
                            }}
                            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                          >
                            <span>{bi('Gộp nhóm vật thể (Assemble)', 'Assemble Selected')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            handleSplitObjects();
                            setViewportContextMenu(null);
                          }}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                        >
                          <span>{bi('Tách vỏ rời (Split to Objects)', 'Split to Objects')}</span>
                        </button>
                        <div className="border-t border-studio-border px-3 py-1.5">
                          <div className="mb-1 text-[10px] text-studio-fg-muted">
                            {bi('Gán cuộn nhựa (Extruder):', 'Assign Filament Slot:')}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {projectFilaments.map((pf, idx) => (
                              <button
                                key={pf.id}
                                type="button"
                                onClick={() => {
                                  assignExtruderToObjects(selectedStlIds, idx + 1);
                                  setViewportContextMenu(null);
                                }}
                                title={`#${idx + 1} ${pf.presetName || pf.material}`}
                                className="inline-flex items-center gap-1 rounded border border-studio-border-strong bg-studio-surface px-1.5 py-0.5 text-[10px] hover:border-primary cursor-pointer"
                              >
                                <span
                                  className="h-2.5 w-2.5 rounded-full border border-black/20"
                                  style={{ backgroundColor: pf.colorHex }}
                                />
                                #{idx + 1}
                              </button>
                            ))}
                          </div>
                        </div>
                        {plates.length > 1 && (
                          <div className="border-t border-studio-border px-3 py-1.5">
                            <div className="mb-1 text-[10px] text-studio-fg-muted">
                              {bi('Chuyển sang bàn in:', 'Move to Plate:')}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {plates.map((pl) => (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() => {
                                    handleMoveStlToPlate(selectedStlIds, pl.id);
                                    setViewportContextMenu(null);
                                  }}
                                  className="rounded border border-studio-border-strong bg-studio-surface px-1.5 py-0.5 text-[10px] hover:border-primary cursor-pointer"
                                >
                                  {pl.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="my-1 border-t border-studio-border" />
                        {selectedStl && (
                          <button
                            type="button"
                            onClick={() => {
                              handleExportSelectedStl();
                              setViewportContextMenu(null);
                            }}
                            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                          >
                            <span>{bi('Xuất file .STL riêng', 'Export Selected .STL')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            handleRemoveSelected();
                            setViewportContextMenu(null);
                          }}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left font-medium text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <span>{bi('Xóa (Delete)', 'Delete')}</span>
                          <span className="text-[9.5px]">Del</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="border-b border-studio-border px-3 py-1.5 text-[10px] font-semibold text-studio-fg-muted">
                          {activePlate?.name ?? 'Plate 1'}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handle2dAutoArrange();
                            setViewportContextMenu(null);
                          }}
                          disabled={plateStlFiles.length === 0}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated disabled:opacity-40 cursor-pointer"
                        >
                          <span>{bi('Sắp xếp tự động 2D', 'Auto-Arrange 2D')}</span>
                          <span className="text-[9.5px] text-studio-fg-muted">A</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStlIds(plateStlFiles.map((s) => s.id));
                            setViewportContextMenu(null);
                          }}
                          disabled={plateStlFiles.length === 0}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated disabled:opacity-40 cursor-pointer"
                        >
                          <span>{bi('Chọn tất cả vật thể', 'Select All Objects')}</span>
                          <span className="text-[9.5px] text-studio-fg-muted">Ctrl+A</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleAddPlate();
                            setViewportContextMenu(null);
                          }}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                        >
                          <span>{bi('Thêm bàn in mới', 'Add Build Plate')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleAddPrimitive('cube');
                            setViewportContextMenu(null);
                          }}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                        >
                          <span>{bi('Thêm khối Cube 20mm', 'Add 20mm Cube')}</span>
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BRAND-SCOPED PRINTER SETTINGS MODAL */}
      <SlicerPresetModal
        open={printerModalOpen}
        title={
          selectedIsBambu
            ? `Printer Settings — ${selectedPrinter?.name ?? 'Bambu Lab'}`
            : selectedIsAnycubic
              ? 'Printer Settings — Anycubic Kobra X'
              : selectedIsFlashForge
                ? 'Printer Settings — FlashForge Creator 5 Pro'
                : 'Printer Settings — Elegoo CC'
        }
        brandBadge={
          selectedIsBambu
            ? `Bambu · ${activeCapability.kinematics === 'corexy' ? 'CoreXY' : 'i3'}`
            : selectedIsAnycubic
              ? 'Anycubic · i3'
              : selectedIsFlashForge
                ? 'FlashForge · CoreXY'
                : 'Elegoo · CoreXY'
        }
        presetName={machinePresetName}
        pages={SLICER_SCHEMA.printerPages}
        options={SLICER_SCHEMA.options}
        values={printerValues}
        baseValues={basePrinterValues}
        brandHiddenKeys={brandSchemaFilter.printer}
        customPresetNames={customPresets.printer.map((p) => p.name)}
        systemPresetNames={visibleMachinePresets.map((p) => p.name)}
        onSelectPreset={selectMachinePreset}
        onSaveOverwrite={() => handleSaveCustomPreset('printer', machinePresetName)}
        onSaveAsPreset={(name) => handleSaveCustomPreset('printer', name)}
        onDeletePreset={(name) => {
          const found = customPresets.printer.find((p) => p.name === name);
          if (found) {
            handleDeleteCustomPreset('printer', found.id);
            const fb = visibleMachinePresets[0]?.name;
            if (fb) selectMachinePreset(fb);
          }
        }}
        onChange={handlePrinterChange}
        onResetKey={handlePrinterResetKey}
        onResetAll={() => setPrinterValues({ ...basePrinterValues })}
        onClose={() => setPrinterModalOpen(false)}
      />

      {/* BRAND-SCOPED FILAMENT SETTINGS MODAL (Global / Slot #1 OR Per-Slot #2..#16) */}
      {(() => {
        const slotIdx = editingFilamentSlotIdx;
        const isSubSlot = slotIdx !== null && slotIdx > 0 && slotIdx < projectFilaments.length;
        const activeSlot = isSubSlot ? projectFilaments[slotIdx] : null;
        const modalPresetName = activeSlot
          ? activeSlot.presetName || filamentPresetName
          : filamentPresetName;
        const modalValues: ParamMap = activeSlot
          ? {
              ...filamentValues,
              ...(activeSlot.profileValues ?? {}),
              filament_type: activeSlot.material,
              ...(activeSlot.nozzleTemp !== undefined ? { nozzle_temperature: activeSlot.nozzleTemp } : {}),
              ...(activeSlot.bedTemp !== undefined
                ? { textured_plate_temp: activeSlot.bedTemp, hot_plate_temp: activeSlot.bedTemp }
                : {}),
              ...(activeSlot.flowRatio !== undefined ? { filament_flow_ratio: activeSlot.flowRatio } : {}),
              ...(activeSlot.maxVolSpeed !== undefined
                ? { filament_max_volumetric_speed: activeSlot.maxVolSpeed }
                : {}),
              ...(activeSlot.pressureAdvance !== undefined
                ? { pressure_advance: activeSlot.pressureAdvance }
                : {}),
            }
          : filamentValues;
        const modalBaseValues: ParamMap =
          SLICER_PRESETS.filamentPresets.find((p) => p.name === modalPresetName)?.values ??
          customPresets.filament.find((p) => p.name === modalPresetName)?.values ??
          baseFilamentValues;

        const handleModalChange = (key: string, value: ParamValue) => {
          if (!isSubSlot || slotIdx === null) {
            setFilamentValues((prev) => {
              const next = { ...prev, [key]: value };
              setProjectFilaments((fl) => syncPrimarySpoolFromFilamentMap(next, fl, filamentPresetName));
              return next;
            });
            setSliceDirty(true);
            return;
          }
          const nextMap: ParamMap = { ...modalValues, [key]: value };
          const patch = extractSpoolPatchFromParamMap(nextMap);
          updateProjectFilament(slotIdx, patch);
        };

        const handleModalResetKey = (key: string) => {
          if (!isSubSlot || slotIdx === null) {
            handleFilamentResetKey(key);
            return;
          }
          const nextMap: ParamMap = { ...modalValues };
          if (modalBaseValues[key] !== undefined) nextMap[key] = modalBaseValues[key];
          else delete nextMap[key];
          const patch = extractSpoolPatchFromParamMap(nextMap);
          updateProjectFilament(slotIdx, patch);
        };

        const handleModalResetAll = () => {
          if (!isSubSlot || slotIdx === null) {
            const next = { ...baseFilamentValues };
            setFilamentValues(next);
            setProjectFilaments((fl) => syncPrimarySpoolFromFilamentMap(next, fl, filamentPresetName));
            setSliceDirty(true);
            return;
          }
          const patch = extractSpoolPatchFromParamMap({ ...modalBaseValues });
          updateProjectFilament(slotIdx, patch);
        };

        const brandBaseTitle = selectedIsBambu
          ? selectedPrinter?.name ?? 'Bambu Lab'
          : selectedIsAnycubic
            ? 'Anycubic Kobra X'
            : selectedIsFlashForge
              ? 'FlashForge Creator 5 Pro'
              : 'Elegoo CC';

        return (
          <SlicerPresetModal
            open={filamentModalOpen}
            title={
              isSubSlot
                ? `Filament Settings (#${slotIdx + 1}) — ${brandBaseTitle}`
                : `Filament Settings — ${brandBaseTitle}`
            }
            brandBadge={
              selectedIsBambu
                ? `Bambu · ${activeCapability.kinematics === 'corexy' ? 'CoreXY' : 'i3'}`
                : selectedIsAnycubic
                  ? 'Anycubic · i3'
                  : selectedIsFlashForge
                    ? 'FlashForge · CoreXY'
                    : 'Elegoo · CoreXY'
            }
            presetName={modalPresetName}
            pages={SLICER_SCHEMA.filamentPages}
            options={SLICER_SCHEMA.options}
            values={modalValues}
            baseValues={modalBaseValues}
            brandHiddenKeys={brandSchemaFilter.filament}
            customPresetNames={customPresets.filament.map((p) => p.name)}
            systemPresetNames={visibleFilamentPresets.map((p) => p.name)}
            onSelectPreset={(name) => {
              if (isSubSlot && slotIdx !== null) assignSlotFilamentPreset(slotIdx, name);
              else selectFilamentPreset(name);
            }}
            onSaveOverwrite={() =>
              handleSaveCustomPreset('filament', modalPresetName, modalValues, slotIdx)
            }
            onSaveAsPreset={(name) =>
              handleSaveCustomPreset('filament', name, modalValues, slotIdx)
            }
            onDeletePreset={(name) => {
              const found = customPresets.filament.find((p) => p.name === name);
              if (found) {
                handleDeleteCustomPreset('filament', found.id);
                const fb = visibleFilamentPresets[0]?.name;
                if (fb) {
                  if (isSubSlot && slotIdx !== null) assignSlotFilamentPreset(slotIdx, fb);
                  else selectFilamentPreset(fb);
                }
              }
            }}
            onChange={handleModalChange}
            onResetKey={handleModalResetKey}
            onResetAll={handleModalResetAll}
            onClose={() => {
              setFilamentModalOpen(false);
              setEditingFilamentSlotIdx(null);
            }}
          />
        );
      })()}

      {/* SLICE HISTORY DRAWER */}
      <SlicerHistoryDrawer
        open={sliceHistoryOpen}
        loading={sliceHistoryLoading}
        busyId={sliceHistoryBusyId}
        records={sliceHistory}
        onClose={() => setSliceHistoryOpen(false)}
        onRefresh={() => void loadSliceHistory()}
        onLoadRecord={(rec) => void handleLoadHistoryRecord(rec)}
        onDeleteRecord={(id) => void handleDeleteHistoryRecord(id)}
      />

      {/* PHASE 1 & 2 MODALS: AMS Mapping, Flush Volumes, Height Ranges, Mesh Boolean */}
      <PrintMappingModal
        open={printMappingOpen}
        onClose={() => setPrintMappingOpen(false)}
        printer={selectedPrinter ?? null}
        projectFilaments={projectFilaments}
        usedToolIndices={
          gcodeParsed?.filamentUsage?.map((u) => u.toolId) ??
          Array.from(new Set(plateStlFiles.map((f) => Math.max(0, (f.extruder ?? 1) - 1))))
        }
        perFilamentGrams={sliceJob?.result?.perFilamentGrams}
        filename={sliceJob?.result?.filename ?? slicedGcode?.filename ?? 'plate.gcode'}
        busy={actionBusy}
        onConfirm={(opts) => void executePrintWithOptions(opts)}
      />

      <FlushVolumesModal
        open={flushModalOpen}
        onClose={() => setFlushModalOpen(false)}
        filaments={projectFilaments}
        matrix={flushVolumesMatrix}
        enablePrimeTower={enablePrimeTower}
        primeTowerWidthMm={primeTowerWidthMm}
        primeVolumeMm3={primeVolumeMm3}
        flushIntoInfill={flushIntoInfill}
        flushIntoSupport={flushIntoSupport}
        onApply={(d) => {
          setFlushVolumesMatrix(d.matrix);
          setEnablePrimeTower(d.enablePrimeTower);
          setPrimeTowerWidthMm(d.primeTowerWidthMm);
          setPrimeVolumeMm3(d.primeVolumeMm3);
          setFlushIntoInfill(d.flushIntoInfill);
          setFlushIntoSupport(d.flushIntoSupport);
          setProcessValues((prev) => ({
            ...prev,
            enable_prime_tower: d.enablePrimeTower,
            prime_tower_width: d.primeTowerWidthMm,
            prime_volume: d.primeVolumeMm3,
          }));
          setSliceDirty(true);
        }}
      />

      <HeightRangeModal
        open={heightRangeModalOpen}
        onClose={() => setHeightRangeModalOpen(false)}
        objectName={selectedStl?.filename ?? 'Object'}
        maxZMm={selectedStl?.parsed.sizeMm.z ?? 50}
        filaments={projectFilaments}
        ranges={selectedStl?.layerRanges ?? []}
        onSave={(nextRanges) => {
          if (!selectedStlId) return;
          pushUndoSnapshot();
          setStlFiles((prev) =>
            prev.map((f) => (f.id === selectedStlId ? { ...f, layerRanges: nextRanges } : f)),
          );
          setSliceDirty(true);
        }}
      />

      <MeshBooleanModal
        open={booleanModalOpen}
        onClose={() => setBooleanModalOpen(false)}
        items={plateStlFiles.map((f) => ({ id: f.id, filename: f.filename }))}
        busy={cutBusy}
        onRun={(a, b, op) => void handleRunMeshBoolean(a, b, op)}
      />

      {/* PROFILE IMPORT / SAVE CUSTOM PRESET / EXPORT & SHARE MODAL */}
      <ProfileShareModal
        open={profileModalOpen}
        initialTab={profileModalTab}
        schema={SLICER_SCHEMA}
        processPresetName={processPresetName}
        filamentPresetName={filamentPresetName}
        machinePresetName={machinePresetName}
        processValues={processValues}
        filamentValues={filamentValues}
        printerValues={printerValues}
        baseProcessValues={baseProcessValues}
        baseFilamentValues={baseFilamentValues}
        basePrinterValues={basePrinterValues}
        customPresets={customPresets}
        onApplyImport={handleApplyProfileImport}
        onSaveCustomPreset={handleSaveCustomPreset}
        onDeleteCustomPreset={handleDeleteCustomPreset}
        onSelectCustomPreset={handleSelectCustomPreset}
        onClose={() => setProfileModalOpen(false)}
      />

      {/* READ-ONLY KNOWLEDGE DOCUMENT DRAWER (TIER 1/2 CITATIONS & COMMUNITY REFERENCES) */}
      <DatasetKnowledgeReaderDrawer
        entry={knowledgeReaderEntry}
        loading={knowledgeReaderLoading}
        onClose={() => {
          setKnowledgeReaderEntry(null);
          setKnowledgeReaderLoading(false);
        }}
      />
    </div>
  );
}
