export type PrinterBrand = 'elegoo' | 'anycubic' | 'bambu' | 'flashforge';
export type PrinterMode = 'pool' | 'rental' | 'maintenance';
export type BedStatus = 'clean' | 'dirty' | 'unknown';
export type PrintJobStatus =
  | 'queued'
  | 'dispatched'
  | 'printing'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface UnifiedPrinterState {
  printerId: string;
  brand: PrinterBrand;
  model: string;
  ip: string;
  serialNumber: string | null;
  connectionState: 'disconnected' | 'connecting' | 'awaiting_sn' | 'registering' | 'rejected' | 'connected';
  workState: 'offline' | 'idle' | 'printing' | 'paused' | 'busy' | 'error' | 'estop';
  statusText: string;
  temperatures: {
    nozzle: { actual: number; target: number };
    bed: { actual: number; target: number };
    chamber: { actual: number | null; target?: number | null };
  };
  print: {
    filename: string;
    progress: number;
    currentLayer: number | null;
    totalLayers: number | null;
    elapsedSec: number | null;
    remainingSec: number | null;
    thumbnailDataUrl?: string | null;
  } | null;
  fans: {
    model: number | null;
    aux: number | null;
    case: number | null;
  };
  lightOn: boolean | null;
  camera: {
    available: boolean;
    streamUrl: string | null;
    protocol: 'mjpeg' | 'flv' | 'webrtc' | 'none';
  };
  filamentSlots?: Array<{
    slot: number;
    label?: string;
    boxId?: number;
    material: string;
    colorHex: string;
    status: 'empty' | 'loaded' | 'active';
  }>;
  filamentRack?: {
    detectedBoxes: number;
    totalSlots: number;
    supportsSlotEdit: boolean;
    source: 'telemetry' | 'single' | 'unknown';
    note?: string;
    humidityPct?: number | null;
    tempC?: number | null;
  };
  hmsAlerts?: Array<{
    code: string;
    severity: 'info' | 'warn' | 'error';
    message: string;
    wikiUrl?: string;
  }>;
  skippedObjectIds?: number[];
  updatedAt: number;
}

export interface PrinterCapabilities {
  pause: boolean;
  resume: boolean;
  stop: boolean;
  emergencyStop: boolean;
  setTemperature: boolean;
  home: boolean;
  axisJog?: boolean;
  light: boolean;
  camera: boolean;
  multiMaterial: boolean;
  filamentLoadUnload: boolean;
  calibration: boolean;
  speedMode: boolean;
  chamberSensor: boolean;
  auxFan: boolean;
  caseFan: boolean;
}

export interface PrinterHardwareSpecs {
  buildVolumeMm: { x: number; y: number; z: number };
  travelLimitsMm: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  };
  thermalLimits: {
    maxNozzleTemp: number;
    maxBedTemp: number;
    maxChamberTemp: number;
    minExtrudeTemp: number;
  };
  motionLimits: {
    maxAccelMmS2: number;
    maxFeedratePct: number;
    maxFlowPct: number;
    maxJogStepMm: number;
  };
  nozzleDiameterMm: number;
  source: 'catalog' | 'firmware' | 'override';
}

export interface PrinterRecord {
  id: string;
  name: string;
  brand: PrinterBrand;
  model: string;
  ip: string;
  serialNumber: string | null;
  cameraUrl: string | null;
  mode: PrinterMode;
  bedStatus: BedStatus;
  isEnabled: boolean;
  autoEjectEnabled?: boolean;
  ejectionProfileId?: string | null;
  bedClearPolicy?: 'manual' | 'camera_review' | 'auto_after_eject';
  bedVisionCalibrationJson?: BedVisionCalibration | null;
  queuedJobs?: number;
  totalPrintSeconds?: number;
  totalPrintsCount?: number;
  completedPrintsCount?: number;
  live: UnifiedPrinterState | null;
  capabilities?: PrinterCapabilities | null;
  specs?: PrinterHardwareSpecs | null;
  hardwareSpecs?: Record<string, unknown> | null;
  events?: Array<{
    id: string;
    level: 'info' | 'warn' | 'error';
    type: string;
    message: string;
    createdAt: string;
  }>;
  jobs?: Array<{
    id: string;
    filename: string;
    status: PrintJobStatus;
    priority: number;
    createdAt: string;
  }>;
}

export interface PrintJobRecord {
  id: string;
  printerId: string | null;
  filename: string;
  status: PrintJobStatus;
  priority: number;
  estimatedSec: number | null;
  filamentGrams: number | null;
  loopTarget?: number;
  loopCompleted?: number;
  loopMode?: 'single_file' | 'queue_cycle';
  ejectionProfileId?: string | null;
  loopGroupId?: string | null;
  createdAt: string;
  printer?: {
    id: string;
    name: string;
    brand: PrinterBrand;
    model: string;
    bedStatus: BedStatus;
  } | null;
}

export type BrandCatalog = Record<PrinterBrand, string[]>;

export type PrintRiskLevel = 'auto_ready' | 'auto_support' | 'needs_review';
export type PrintPresetCode = 'draft' | 'standard' | 'fine' | 'strong';

export interface PrintPresetSpec {
  code: PrintPresetCode;
  name: string;
  description: string;
  layerHeightMm: number;
  infillPercent: number;
  infillPattern: 'grid' | 'gyroid';
  wallLoops: number;
  weightMultiplier: number;
  timeMultiplier: number;
}

export interface StlDfmAnalysisResult {
  filename: string;
  triangleCount: number;
  sizeMm: { x: number; y: number; z: number };
  volumeCm3: number;
  surfaceAreaCm2: number;
  overhangPercent: number;
  severeOverhangPercent: number;
  bedContactAreaMm2: number;
  bedContactRatio: number;
  stabilityRatio: number;
  riskLevel: PrintRiskLevel;
  needsSupport: boolean;
  supportType: 'none' | 'tree';
  supportExtraGrams: number;
  needsBrim: boolean;
  brimWidthMm: number;
  recommendedOrientation: {
    axis: '+Z' | '-Z' | '+X' | '-X' | '+Y' | '-Y';
    label: string;
    shouldRotate: boolean;
    estimatedOverhangPercent: number;
  };
  presetCode: PrintPresetCode;
  estimatedPartGrams: number;
  estimatedTotalGrams: number;
  estimatedSec: number;
  warnings: string[];
  autoActions: string[];
}

export interface StlAnalyzeResponse {
  analysis: StlDfmAnalysisResult;
  preset: PrintPresetSpec;
  material: { code: string; name: string; pricePerGramVnd: number };
  quote: {
    estimatedGrams: number;
    estimatedSec: number;
    unitPriceVnd: number;
    discountPercent: number;
    priorityMultiplier: number;
    totalPriceVnd: number;
  };
}

export interface PrintOrderRecord {
  id: string;
  orderCode: string;
  customerName: string;
  customerEmail: string;
  filename: string;
  quantity: number;
  priority: 'normal' | 'express';
  presetCode?: PrintPresetCode;
  riskLevel?: PrintRiskLevel;
  needsSupport?: boolean;
  needsBrim?: boolean;
  estimatedGrams: number;
  totalPriceVnd: number;
  status: 'quoted' | 'paid' | 'queued' | 'printing' | 'qc' | 'completed' | 'cancelled';
  createdAt: string;
  material: {
    code: string;
    name: string;
  };
}

export type UserRole = 'admin' | 'operator' | 'renter';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RentalSessionRecord {
  id: string;
  printerId: string;
  renterId: string;
  status: 'scheduled' | 'active' | 'expired' | 'revoked';
  startsAt: string;
  endsAt: string;
  maxNozzleTemp: number;
  maxBedTemp: number;
  allowPauseResume: boolean;
  allowStop: boolean;
  allowTempControl: boolean;
  allowHome: boolean;
  allowLight: boolean;
  printer: { id: string; name: string; brand: PrinterBrand; model: string };
  renter: { id: string; name: string; email: string };
}

export interface GcodeValidationResult {
  safe: boolean;
  violations: string[];
  metadata: {
    estimatedSec: number | null;
    filamentGrams: number | null;
  };
  stats: {
    maxNozzleTemp: number;
    maxBedTemp: number;
    boundsMm: { minX: number; maxX: number; minY: number; maxY: number; maxZ: number };
    lineCount: number;
  };
}

export interface PlacedOrderItem {
  orderId: string;
  orderCode: string;
  filename: string;
  unitIndex: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
  priority: 'normal' | 'express';
}

export interface BatchPlatePlan {
  plateIndex: number;
  materialCode: string;
  materialName: string;
  plateWidthMm: number;
  plateDepthMm: number;
  isolated: boolean;
  reason: string;
  utilizationPercent: number;
  totalGrams: number;
  items: PlacedOrderItem[];
}

export type BedType =
  | 'Textured PEI Plate'
  | 'High Temp Plate'
  | 'Cool Plate'
  | 'SuperTack Plate'
  | 'Engineering Plate';

export interface ProjectFilament {
  id: number;
  material: string;
  colorHex: string;
  presetName?: string;
  nozzleTemp?: number;
  bedTemp?: number;
  firstNozzleTemp?: number;
  firstBedTemp?: number;
  maxVolSpeed?: number;
  flowRatio?: number;
  pressureAdvance?: number;
  enablePressureAdvance?: boolean;
  profileValues?: Record<string, string | number | boolean>;
}

export interface HeightRangeModifier {
  id?: string;
  minZ: number;
  maxZ: number;
  extruder?: number;
  overrides: Record<string, string | number | boolean>;
}

export interface ScenePartMeta {
  filename: string;
  objectGroupId?: string | null;
  groupName?: string;
  role?: 'normal' | 'negative' | 'modifier';
  extruder?: number;
  placement?: { x: number; y: number; z?: number } | null;
  localOffsetMm?: { x: number; y: number; z: number } | null;
  overrides?: Record<string, string | number | boolean>;
  layerRanges?: HeightRangeModifier[];
  paintColor?: Record<string, number> | null;
  paintSupport?: Record<string, number> | null;
  paintSeam?: Record<string, number> | null;
}

export interface LayerAction {
  layer: number;
  type: 'pause' | 'filament_change' | 'custom';
  extruder?: number;
  gcode?: string;
}

export interface SlicerSettings {
  materialCode: 'PLA' | 'PETG' | 'ABS' | 'TPU';
  layerHeightMm: number;
  firstLayerHeightMm: number;
  seamPosition: 'aligned' | 'rear' | 'random' | 'nearest';
  wallLoops: number;
  topShellLayers: number;
  bottomShellLayers: number;
  infillPercent: number;
  infillPattern: 'gyroid' | 'grid' | 'cubic' | 'triangles' | 'rectilinear';
  nozzleTemp: number;
  bedTemp: number;
  printSpeedMmS: number;
  fanSpeedPercent: number;
  supportEnabled: boolean;
  supportType: 'tree' | 'normal';
  overhangThresholdDeg: number;
  supportOnBuildPlateOnly: boolean;
  brimType: 'none' | 'outer' | 'auto';
  brimWidthMm: number;
  autoOrient: boolean;
  autoArrange: boolean;
  bedType?: BedType;
  printSequence?: 'by layer' | 'by object';
  preservePlacement?: boolean;
  enableTimelapse?: boolean;
  enablePrimeTower?: boolean;
  primeTowerWidthMm?: number;
  primeVolumeMm3?: number;
  primeTowerPos?: { x: number; y: number };
  flushIntoInfill?: boolean;
  flushIntoSupport?: boolean;
  flushVolumesMatrix?: number[];
  projectFilaments?: ProjectFilament[];
  sceneParts?: ScenePartMeta[];
  tempTowerSteps?: Array<{ zMm: number; tempC: number }>;
  layerActions?: LayerAction[];
  elegooProfiles?: {
    process?: Record<string, string | number | boolean>;
    filament?: Record<string, string | number | boolean>;
    machine?: Record<string, string | number | boolean>;
    objectOverrides?: Record<string, Record<string, string | number | boolean>>;
  };
  thumbnailPngBase64?: string;
}

export interface SlicerWorkerStatus {
  online: boolean;
  workerUrl: string;
  engine: string;
  binaryAvailable: boolean;
  activeJobs: number;
  queuedJobs: number;
  cacheEntries: number;
  hint?: string;
  error?: string;
}

export interface SliceJobRecord {
  id: string;
  cacheKey: string;
  cacheHit: boolean;
  printerId: string;
  printerName: string;
  status: 'queued' | 'slicing' | 'completed' | 'failed' | 'cancelled';
  queuePosition?: number;
  estimatedWaitSec?: number | null;
  settings: SlicerSettings;
  clampedWarnings: string[];
  createdAt: number;
  finishedAt: number | null;
  durationMs: number | null;
  error: string | null;
  result: {
    filename: string;
    filamentGrams: number;
    filamentMeters: number;
    perFilamentGrams?: number[];
    toolchangeCount?: number;
    estimatedSec: number | null;
    layerCount: number;
    validation: GcodeValidationResult;
    sliceRecordId?: string;
  } | null;
}

export interface BatchPlanResponse {
  plateWidthMm: number;
  plateDepthMm: number;
  orderCount: number;
  plates: BatchPlatePlan[];
}

export interface DiscoveredPrinterRecord {
  ip: string;
  brand: PrinterBrand;
  model: string;
  name: string;
  serialNumber: string | null;
  firmware: string | null;
  protocol: 'sdcp-udp' | 'anycubic-lan-http' | 'bambu-ssdp' | 'bambu-tls';
  alreadyRegistered: boolean;
  existingPrinterId: string | null;
}

export interface LanDiscoveryResponse {
  scannedSubnets: string[];
  durationMs: number;
  printers: DiscoveredPrinterRecord[];
}

export interface SliceHistoryRecord {
  id: string;
  printerId: string | null;
  printerName: string;
  brand: string;
  model: string;
  filename: string;
  sourceFiles: unknown;
  settingsJson: SlicerSettings;
  filamentGrams: number;
  filamentMeters: number;
  estimatedSec: number | null;
  layerCount: number;
  qualityScore: number | null;
  thumbnailBase64: string | null;
  fileSizeBytes: number;
  createdAt: string;
}

export interface ActiveGcodeResponse {
  available: boolean;
  jobId?: string;
  filename?: string;
  gcodeText?: string;
  startedAt?: string | null;
  estimatedSec?: number | null;
  filamentGrams?: number | null;
}

export interface PrinterHistoryJobRecord {
  id: string;
  filename: string;
  status: PrintJobStatus;
  priority: number;
  estimatedSec: number | null;
  filamentGrams: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  durationSec: number;
  createdAt: string;
}

export interface PrinterHistoryResponse {
  printerId: string;
  totalPrintSeconds: number;
  totalPrintsCount: number;
  completedPrintsCount: number;
  jobs: PrinterHistoryJobRecord[];
}

export interface CalibrationPhotoMeta {
  filename: string;
  url: string;
  originalName: string;
  uploadedAt: string;
}

export interface PrinterTunedProfileRecord {
  id: string;
  printerId: string;
  materialCode: string;
  optimalNozzleTemp: number | null;
  optimalBedTemp: number | null;
  optimalFlowRatio: number | null;
  optimalTopFlowRatio: number | null;
  optimalPaK: number | null;
  optimalRetractLen: number | null;
  optimalRetractSpeed: number | null;
  optimalOuterSpeed: number | null;
  optimalOuterAccel: number | null;
  optimalJerk: number | null;
  notes: string | null;
  verifiedAt: string;
  updatedAt: string;
}

export interface CalibrationRunRecord {
  id: string;
  printerId: string;
  materialCode: string;
  testType: string;
  status: string;
  filename: string | null;
  testParamsJson: Record<string, unknown> | null;
  winningValuesJson: Record<string, unknown> | null;
  evaluatorNotes: string | null;
  evaluationPhotos: CalibrationPhotoMeta[] | null;
  appliedToProfile: boolean;
  createdAt: string;
  updatedAt: string;
  printer?: { id: string; name: string; brand: PrinterBrand; model: string };
}

export interface CalibrationListResponse {
  runs: CalibrationRunRecord[];
  profiles: PrinterTunedProfileRecord[];
}

export interface PrinterSdFileEntry {
  name: string;
  path: string;
  sizeBytes: number;
  kind: 'model' | 'timelapse' | 'other';
  modifiedAt?: string;
}

export interface PrintStartOptions {
  slotIndex?: number;
  amsMapping?: number[];
  autoLevel?: boolean;
  timelapse?: boolean;
  flowCali?: boolean;
  vibrationCali?: boolean;
  useAms?: boolean;
}

export interface FilamentSpoolRecord {
  id: string;
  name: string;
  brand: string;
  materialCode: string;
  colorHex: string;
  initialGrams: number;
  remainingGrams: number;
  costVndPerKg: number;
  assignedPrinterId: string | null;
  assignedSlot: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FarmAnalyticsResponse {
  summary: {
    totalPrints: number;
    completedPrints: number;
    failedPrints: number;
    successRatePct: number;
    totalPrintHours: number;
    totalFilamentGrams: number;
    estimatedMaterialCostVnd: number;
    totalOrderRevenueVnd: number;
    totalOrders: number;
    activeSpoolsCount: number;
    lowSpoolsCount: number;
  };
  byPrinter: Array<{
    printerId: string;
    name: string;
    brand: string;
    model: string;
    totalPrints: number;
    completedPrints: number;
    failedPrints: number;
    printHours: number;
    filamentGrams: number;
  }>;
  byMaterial: Array<{
    materialCode: string;
    ordersCount: number;
    totalGrams: number;
    revenueVnd: number;
  }>;
}

// ==================== BACKEND PRINT CONFIG ====================

export interface CustomPrintProfileRecord {
  id: string;
  scope: 'machine' | 'filament' | 'process';
  name: string;
  brand: string;
  model: string;
  materialCode: string | null;
  basePreset: string | null;
  source: string;
  values: Record<string, string | number | boolean>;
  notes: string | null;
  updatedAt: string;
}

// ==================== DATASET & KNOWLEDGE HUB ====================

export type DatasetSampleStatus = 'draft' | 'reviewed' | 'discarded';
export type DatasetOutcome = 'unreviewed' | 'pass' | 'minor_issues' | 'fail';
export type DatasetMediaKind = 'photo' | 'video' | 'gcode' | 'threemf' | 'stl';
export type DatasetMediaAngle =
  | 'overall'
  | 'top_surface'
  | 'overhang'
  | 'seam'
  | 'first_layer'
  | 'defect_closeup'
  | 'timelapse'
  | 'camera_auto'
  | 'other';
export type AnnotationAuthorType = 'qc' | 'operator' | 'customer' | 'community' | 'ai_vision';
export type AiVerificationStatus = 'unreviewed' | 'agreed' | 'edited' | 'rejected';
export type KnowledgeEntryType = 'community_preset' | 'video_guide' | 'tip_advice' | 'troubleshooting';
export type KnowledgeTrustLevel = 'unverified' | 'community' | 'factory_verified';

export type KnowledgeTemplateId = 'filament_spec' | 'machine_profile' | 'troubleshooting' | 'quick_note';
export type KnowledgeSourceKind =
  | 'pdf'
  | 'datasheet_image'
  | 'video'
  | 'gcode'
  | 'qc_sample'
  | 'manual'
  | 'ai_agent';
export type KnowledgeParamGroup =
  | 'temperature'
  | 'cooling'
  | 'speed'
  | 'extrusion'
  | 'quality'
  | 'support'
  | 'hardware';

export interface DatasetStatsResponse {
  draftCount: number;
  reviewedCount: number;
  discardedCount: number;
  knowledgeCount: number;
  pendingKnowledgeCount?: number;
  mediaCount: number;
  needsAiReviewCount: number;
}

export interface DatasetTagsResponse {
  suggested: Array<{ tag: string; count: number }>;
  customUsed: Array<{ tag: string; count: number }>;
}

export interface DatasetMediaRecord {
  id: string;
  sampleId: string;
  kind: DatasetMediaKind;
  angleTag: DatasetMediaAngle;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  caption: string | null;
  url: string;
  localPath: string;
  createdAt: string;
}

export interface DatasetAnnotationPatch {
  scope: 'process' | 'filament' | 'machine';
  key: string;
  label: string;
  from: string | number | boolean;
  to: string | number | boolean;
  unit?: string;
  reason?: string;
}

export interface DatasetAnnotationRecord {
  id: string;
  sampleId: string;
  authorType: AnnotationAuthorType;
  authorName: string;
  defectTags: string[];
  observations: string;
  suspectedCauses: string | null;
  recommendedChanges: string | null;
  suggestedPatches: DatasetAnnotationPatch[];
  modelName: string | null;
  promptVersion: string | null;
  confidence: number | null;
  humanVerification: AiVerificationStatus;
  verifiedNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DatasetSampleSummary {
  id: string;
  title: string;
  sourceType: 'system_sliced' | 'customer_gcode' | 'manual_import';
  status: DatasetSampleStatus;
  outcome: DatasetOutcome;
  printerId: string | null;
  printerName: string;
  printerBrand: string;
  printerModel: string;
  nozzleMm: number;
  materialCode: string;
  filamentBrand: string;
  bedType: string;
  layerHeightMm: number | null;
  nozzleTempC: number | null;
  bedTempC: number | null;
  outerWallSpeedMmS: number | null;
  estimatedSec: number | null;
  filamentGrams: number | null;
  analyzerScore: number | null;
  gcodeFilename: string | null;
  hasGcode: boolean;
  defectTags: string[];
  hasAiReview: boolean;
  hasHumanReview: boolean;
  mediaCount: number;
  photoCount: number;
  videoCount: number;
  coverMediaUrl: string | null;
  media: DatasetMediaRecord[];
  annotations: DatasetAnnotationRecord[];
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DatasetSampleListResponse {
  totalCount: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  nextCursor: string | null;
  truncated: boolean;
  items: DatasetSampleSummary[];
}

export interface DatasetSampleDetail {
  id: string;
  title: string;
  sourceType: 'system_sliced' | 'customer_gcode' | 'manual_import';
  status: DatasetSampleStatus;
  outcome: DatasetOutcome;
  printerId: string | null;
  printerName: string;
  printerBrand: string;
  printerModel: string;
  nozzleMm: number;
  materialCode: string;
  filamentBrand: string;
  bedType: string;
  layerHeightMm: number | null;
  nozzleTempC: number | null;
  bedTempC: number | null;
  outerWallSpeedMmS: number | null;
  estimatedSec: number | null;
  filamentGrams: number | null;
  analyzerScore: number | null;
  gcodeFilename: string | null;
  hasGcode: boolean;
  gcodeSha256: string | null;
  effectiveConfig: Record<string, unknown> | null;
  featureVector: Record<string, unknown> | null;
  telemetrySummary: Record<string, unknown> | null;
  media: DatasetMediaRecord[];
  annotations: DatasetAnnotationRecord[];
  humanAnnotations: DatasetAnnotationRecord[];
  aiAnnotations: DatasetAnnotationRecord[];
  reviewedAt: string | null;
  discardedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeHardwareFlags {
  requiresEnclosure: boolean;
  requiresHardenedNozzle: boolean;
  forbidAms: boolean;
  forbiddenMaterials: string[];
  warning: string | null;
  machineScope: string | null;
}

export interface KnowledgeSpecWarning {
  code: string;
  severity: 'info' | 'warning';
  field: string;
  message: string;
}

export type KnowledgeScope = 'farm' | 'archive' | 'all';

export interface KnowledgeEntryRecord {
  id: string;
  entryType: KnowledgeEntryType;
  template?: KnowledgeTemplateId;
  title: string;
  summary: string;
  content: string;
  sourceUrl: string | null;
  authorCredit: string;
  sourceKind?: KnowledgeSourceKind | null;
  sourceRef?: string | null;
  isAiGenerated?: boolean;
  isArchive?: boolean;
  archiveTopic?: string | null;
  paramCount?: number;
  hasHardwareFlags?: boolean;
  hardwareFlags?: KnowledgeHardwareFlags;
  hasMedia: boolean;
  mediaUrl: string | null;
  mediaFilename: string | null;
  mediaMimeType: string | null;
  mediaSizeBytes: number | null;
  appliesToBrands: string[];
  appliesToModels: string[];
  appliesToMaterials: string[];
  defectTags: string[];
  parameterPatch: Record<string, unknown> | null;
  trustLevel: KnowledgeTrustLevel;
  warnings?: KnowledgeSpecWarning[];
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeListResponse {
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  truncated: boolean;
  scopeCounts?: {
    all: number;
    farm: number;
    archive: number;
  };
  typeCounts?: Record<string, number>;
  trustCounts?: Record<string, number>;
  items: KnowledgeEntryRecord[];
}

export interface KnowledgeParamSpec {
  key: string;
  scope: 'process' | 'filament' | 'machine';
  group: KnowledgeParamGroup;
  labelVi: string;
  labelEn: string;
  unit?: string;
  valueType: 'number' | 'boolean' | 'string';
  engineActive: boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  hintVi?: string;
  hintEn?: string;
}

export interface KnowledgeTemplateDefinition {
  id: KnowledgeTemplateId;
  defaultEntryType: KnowledgeEntryType;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
  descriptionEn: string;
  recommendedParams: string[];
  showHardwareFlags: boolean;
  showParamsBuilder: boolean;
  showDefectTags: boolean;
  markdownSkeletonVi: string;
  markdownSkeletonEn: string;
}

export interface KnowledgeSchemaResponse {
  specVersion: string;
  trustLevels: Array<{
    value: KnowledgeTrustLevel;
    labelVi: string;
    labelEn: string;
    engineEffectVi: string;
    engineEffectEn: string;
  }>;
  templates: KnowledgeTemplateDefinition[];
  brands: Array<{ slug: string; label: string }>;
  models: Array<{
    slug: string;
    brand: string;
    label: string;
    enclosed: boolean;
    hasAuxFan: boolean;
    heatedChamber: boolean;
    stockNozzle: 'stainless_steel' | 'hardened_steel';
  }>;
  materials: Array<{
    code: string;
    family: string;
    label: string;
    abrasive: boolean;
    enclosedOnly: boolean;
    forbidAms: boolean;
  }>;
  parameters: KnowledgeParamSpec[];
  suggestedDefectTags: string[];
  examples: {
    markdown: string;
    json: Record<string, unknown>;
  };
}

export interface KnowledgeImportPreviewItem {
  index: number;
  valid: boolean;
  errors: string[];
  warnings: KnowledgeSpecWarning[];
  duplicate: {
    status: 'none' | 'db_match' | 'batch_duplicate';
    existingId?: string;
    existingTrustLevel?: string;
  };
  entry: {
    template: KnowledgeTemplateId;
    entryType: KnowledgeEntryType;
    title: string;
    summary: string;
    authorCredit: string;
    sourceUrl: string | null;
    appliesToBrands: string[];
    appliesToModels: string[];
    appliesToMaterials: string[];
    defectTags: string[];
    paramCount: number;
    parameterPatch: Record<string, unknown> | null;
    trustLevel: KnowledgeTrustLevel;
  } | null;
}

export interface KnowledgeImportPreviewResponse {
  dryRun: true;
  detectedFormat: 'json' | 'markdown';
  totalParsed: number;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
  items: KnowledgeImportPreviewItem[];
}

export interface KnowledgeImportCommitResponse {
  dryRun: false;
  detectedFormat: 'json' | 'markdown';
  totalParsed: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  results: Array<{
    index: number;
    action: 'created' | 'updated' | 'skipped' | 'failed';
    id?: string;
    title?: string;
    trustLevel?: string;
    reason?: string;
    warnings: KnowledgeSpecWarning[];
  }>;
}

export interface KnowledgeDraftSeed {
  template: KnowledgeTemplateId;
  kicker?: string;
  title: string;
  summary?: string;
  content: string;
  authorCredit?: string;
  sourceKind?: KnowledgeSourceKind;
  sourceRef?: string;
  appliesToBrands: string[];
  appliesToModels: string[];
  appliesToMaterials: string[];
  defectTags: string[];
  parameterPatch: Record<string, unknown>;
  trustLevel?: KnowledgeTrustLevel;
}

// ==================== AGENT TOOLS & API KEYS ====================

export type AgentKeyScope = 'read_only' | 'vision_annotator' | 'advisor';

export interface AgentApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  scope: AgentKeyScope;
  isActive: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface CreatedAgentApiKeyResponse extends AgentApiKeyRecord {
  apiKey: string;
}

export interface AgentToolAuditLogRecord {
  id: string;
  toolName: string;
  actorType: string;
  actorId: string;
  argsJson: Record<string, unknown> | null;
  ok: boolean;
  executionMs: number;
  truncated: boolean;
  errorMessage: string | null;
  createdAt: string;
}

export interface AgentToolsCatalogResponse {
  schemaVersion: string;
  capabilities: {
    readEnabled: boolean;
    analyzeEnabled: boolean;
    annotateEnabled: boolean;
    proposeEnabled: boolean;
    executeEnabled: boolean;
    note: string;
  };
  totalTools: number;
  tools: Array<{
    name: string;
    category: string;
    accessLevel: string;
    requiredScope: AgentKeyScope;
    description: string;
    payloadBudget: string;
  }>;
  deferredExecuteTools: Array<{
    name: string;
    status: string;
    reason: string;
  }>;
}

// ==================== FARMLOOP AUTO-EJECT & BED VISION ====================

export type FarmLoopStage = 'push_only' | 'stage_1' | 'stage_2';
export type FarmLoopDetachmentMode = 'push' | 'lift';
export type FarmLoopCooldownType = 'temperature' | 'time';
export type FarmLoopSweepSpeed = 'slow' | 'medium' | 'fast';
export type BedClearPolicy = 'manual' | 'camera_review' | 'auto_after_eject';
export type PrintLoopMode = 'single_file' | 'queue_cycle';

export interface KeepOutZoneMm {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface PrinterEjectionKinematics {
  brand: string;
  model: string;
  arch: 'i3' | 'core_xy';
  enclosed: boolean;
  firmwareDialect: 'elegoo_klipper' | 'bambu' | 'anycubic' | 'generic';
  buildVolumeMm: { x: number; y: number; z: number };
  travelLimitsMm: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  };
  safeSweepBoxMm: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  };
  keepOutZonesMm: KeepOutZoneMm[];
  toolheadPusherWidthMm: number;
  toolheadBackClearanceMm: number;
  approachClearanceZMm: number;
  cameraParkPosMm: { x: number; y: number; zOffsetMm: number };
  supportsLiftMode: boolean;
  supportsAuxFan: boolean;
  supportsCaseFan: boolean;
  stage1MaxPartHeightMm: number | null;
  thermalLimits: {
    maxNozzleTemp: number;
    maxBedTemp: number;
  };
}

export interface FarmLoopSweepPass {
  xPositions: number[];
  heightMm: number;
  speed: FarmLoopSweepSpeed;
  startY?: number;
  endY?: number;
}

export interface FarmLoopSweepConfig {
  pushes: FarmLoopSweepPass[];
  clearings: number;
  pushAccelMmS2: number;
  approachClearanceZMm: number;
}

export interface FarmLoopSettings {
  stage: FarmLoopStage;
  detachmentMode: FarmLoopDetachmentMode;
  materialCode: string;
  cooldownType: FarmLoopCooldownType;
  cooldownTargetTempC: number;
  cooldownDurationSec: number;
  naturalCooldownMin: number;
  cooldownFansOff: boolean;
  cooldownPlateLift: boolean;
  pushHeightMm: number;
  sweepConfig: FarmLoopSweepConfig;
  bedTempOverrideC: number | null;
  zOffsetMm: number;
  bottomSurfaceFlow: number;
  triggerCalibrationMm: number;
  rehomeXYAfterEject: boolean;
}

export interface ZProfileSlice {
  zMin: number;
  zMax: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface FarmLoopModelGeometry {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  footprintAreaMm2: number;
  firstLayerZ: number;
  layerCount: number;
  maxNozzleTemp: number;
  maxBedTemp: number;
  estimatedSec: number | null;
  filamentGrams: number;
  filamentMeters: number;
  hasBrimOrRaft: boolean;
  hasSupport: boolean;
  previewSegments: Array<[number, number, number, number]>;
  zProfileSlices?: ZProfileSlice[];
}

export interface DetachmentRiskWarning {
  code: string;
  severity: 'info' | 'warn' | 'critical';
  messageVi: string;
  messageEn: string;
}

export interface SimulatedSweepSegment {
  laneIndex: number;
  passType: 'approach' | 'descend' | 'push' | 'retract_lift' | 'clearing';
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  feedrateMmMin: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface BedVisionCalibration {
  bedQuad: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint];
  minDebrisAreaMm2: number;
  sensitivity: number;
  baselineCapturedAt?: string | null;
}

export interface DirtyCluster {
  id: number;
  minXMm: number;
  maxXMm: number;
  minYMm: number;
  maxYMm: number;
  centerXMm: number;
  centerYMm: number;
  widthMm: number;
  depthMm: number;
  areaMm2: number;
  maxScore: number;
  confidence: number;
  imageQuad: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint];
}

export interface BedVisionScanResult {
  printerId: string;
  status: 'clean' | 'dirty' | 'uncertain';
  needsBaselineCalibration: boolean;
  dirtyAreaPct: number;
  exposureGain: number;
  gridSize: number;
  gridScores: number[];
  clusters: DirtyCluster[];
  recommendedSweepPasses: FarmLoopSweepPass[];
  scannedAt: string;
  notes: string[];
}

export interface BedVisionStatusResponse {
  printerId: string;
  printerName: string;
  brand: PrinterBrand;
  model: string;
  bedStatus: BedStatus;
  kinematics: PrinterEjectionKinematics;
  calibration: BedVisionCalibration;
  hasBaseline: boolean;
  hasLatest: boolean;
}

export interface BedVisionScanResponse {
  scan: BedVisionScanResult;
  resweepGcode: string | null;
  validation: GcodeValidationResult | null;
  imageWidth: number;
  imageHeight: number;
}

export interface EjectionProfileRecord {
  id: string;
  name: string;
  brand: string;
  model: string;
  materialCode: string;
  stage: FarmLoopStage;
  detachmentMode: FarmLoopDetachmentMode;
  isSystemDefault: boolean;
  cooldownType: FarmLoopCooldownType;
  cooldownTargetTempC: number;
  cooldownDurationSec: number;
  naturalCooldownMin: number;
  cooldownFansOff: boolean;
  cooldownPlateLift: boolean;
  pushHeightMm: number;
  sweepConfigJson: FarmLoopSweepConfig;
  bedTempOverrideC: number | null;
  zOffsetMm: number;
  bottomSurfaceFlow: number;
  triggerCalibrationMm: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FarmLoopInspectResponse {
  filename: string;
  fileFormat: 'gcode' | 'threemf';
  geometry: FarmLoopModelGeometry;
  kinematics: PrinterEjectionKinematics;
  recommendedSettings: FarmLoopSettings;
  warnings: DetachmentRiskWarning[];
  hasThumbnail: boolean;
}

export interface FarmLoopPreviewResponse {
  kinematics: PrinterEjectionKinematics;
  ejectionBlockText: string;
  dryRunGcodeText: string;
  simulatedPaths: SimulatedSweepSegment[];
  warnings: DetachmentRiskWarning[];
  validation: GcodeValidationResult;
}

export interface FarmLoopProcessResponse {
  outputFilename: string;
  outputFormat: 'gcode' | 'threemf';
  totalLoops: number;
  totalEstimatedSec: number;
  totalFilamentGrams: number;
  warnings: DetachmentRiskWarning[];
  validation: GcodeValidationResult;
  simulatedPaths: SimulatedSweepSegment[];
  fileBase64: string;
  md5Hex: string | null;
  queuedJobIds?: string[];
  startedOnPrinter?: boolean;
}
