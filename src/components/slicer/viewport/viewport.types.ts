import type * as THREE from 'three';
import type { GcodeParseResult, StlParseResult } from '@/lib/plate-parser';

export interface StudioStlItem {
  id: string;
  filename: string;
  parsed: StlParseResult;
  color: string;
  role?: 'normal' | 'negative' | 'modifier';
  extruder?: number;
  layerRanges?: Array<{ minZ: number; maxZ: number; extruder?: number }>;
  paintColor?: Record<number, number>;
  paintSupport?: Record<number, number>;
  paintSeam?: Record<number, number>;
  paintFuzzy?: Record<number, number>;
  initialTransform?: Partial<ObjectTransform>;
}

export interface ObjectTransform {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

export type GizmoTool =
  | 'orbit'
  | 'translate'
  | 'rotate'
  | 'scale'
  | 'measure'
  | 'lay_face'
  | 'paint_color'
  | 'paint_support'
  | 'paint_seam'
  | 'paint_fuzzy'
  | 'brim_ears'
  | 'assemble';

export type CameraPreset = 'iso' | 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right' | 'side';

export type PreviewColorScheme =
  | 'filament'
  | 'line_type'
  | 'realistic'
  | 'quality'
  | 'speed'
  | 'layer_height'
  | 'flow'
  | 'temperature'
  | 'fan_speed'
  | 'layer_time';

export interface PaintToolConfig {
  mode: 'brush' | 'smart_fill' | 'bucket' | 'height_range' | 'erase';
  brushRadiusMm: number;
  smartAngleDeg: number;
  heightRangeMm: number;
  activeFilamentId: number;
  supportState: 1 | 2;
  seamState: 1 | 2;
  fuzzyState?: 1 | 2;
}

export interface MeasureResult {
  p1: [number, number, number];
  p2: [number, number, number];
  distMm: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface ViewportPlateInfo {
  id: string;
  name: string;
  stlIds: string[];
}

export interface JointPreviewConfig {
  type: string;
  sizeMm: number;
  depthMm: number;
  offsetUMm: number;
  offsetVMm: number;
  flip: boolean;
  localRadiusMm: number;
}

export interface GcodePreviewCacheEntry {
  renderObj: THREE.Mesh | THREE.LineSegments;
  isMesh: boolean;
  nozzleMesh: THREE.Mesh;
  segEnds: Float32Array;
  layerRanges: Array<{
    startDraw: number;
    drawCount: number;
    startSeg: number;
    segCount: number;
  }>;
}

export interface SlicerViewportProps {
  mode: 'prepare' | 'preview';
  buildVolume: { x: number; y: number; z: number };
  printerBrand?: 'elegoo' | 'anycubic' | 'bambu' | 'flashforge';
  printerModel?: string;
  printerLabel?: string;
  plates?: ViewportPlateInfo[];
  activePlateId?: string;
  onSelectPlate?: (plateId: string) => void;
  onMoveStlToPlate?: (stlId: string | string[], plateId: string) => void;
  stlItems: StudioStlItem[];
  selectedId: string | null;
  selectedIds?: string[];
  onSelectId: (id: string | null, opts?: { additive?: boolean }) => void;
  gizmoTool: GizmoTool;
  arrangeSignal: number;
  layFlatSignal: number;
  cameraPreset: { view: CameraPreset; seq: number };
  gcodeParsed: GcodeParseResult | null;
  previewLayer: number;
  previewMinLayer?: number;
  previewStepPercent?: number;
  singleLayer: boolean;
  colorScheme?: PreviewColorScheme;
  projectFilaments?: Array<{ id: number; colorHex: string; material?: string }>;
  bedType?: string;
  primeTower?: { enabled: boolean; widthMm: number } | null;
  primeTowers?: Array<{
    plateId: string;
    widthMm: number;
    depthMm?: number;
    heightMm: number;
    filamentColors: string[];
    posX: number;
    posY: number;
  }>;
  onPrimeTowerMove?: (plateId: string, posX: number, posY: number) => void;
  paintConfig?: PaintToolConfig;
  showTravel?: boolean;
  showSeams?: boolean;
  showRetractions?: boolean;
  showToolchanges?: boolean;
  hiddenRoles?: number[];
  cutPlaneZ?: number | null;
  cutAxis?: 'z' | 'x' | 'y';
  jointPreview?: JointPreviewConfig | null;
  explodeFactor?: number;
  varLayerViz?: {
    stlId: string;
    profile: number[];
    minH: number;
    baseH: number;
    maxH: number;
  } | null;
  flattenMode?: 'convex_hull' | 'triangle';
  onPlaceBrimEar?: (pt: [number, number, number]) => void;
  onAssemblePick?: (pick: {
    stlId: string;
    point: [number, number, number];
    normal: [number, number, number];
  }) => void;
  onMeasureResult?: (res: MeasureResult | null) => void;
  onPaintPoint?: (kind: 'support' | 'seam', pt: [number, number, number]) => void;
  onPaintTriangles?: (
    id: string,
    kind: 'color' | 'support' | 'seam' | 'fuzzy',
    updates: Record<number, number>,
  ) => void;
  onLayOnFace?: (id: string, faceNormalStl: [number, number, number]) => void;
  onTransformChange?: (id: string, tr: ObjectTransform) => void;
  externalTransform?: { id: string; transform: ObjectTransform; seq: number } | null;
  externalTransforms?: { items: Array<{ id: string; transform: ObjectTransform }>; seq: number } | null;
  arrangePositions?: { seq: number; map: Record<string, { posX: number; posY: number }> } | null;
  onContextMenuRequest?: (info: { clientX: number; clientY: number; stlId: string | null }) => void;
  onRegisterThumbnailCapture?: (fn: (() => string | null) | null) => void;
  onPlateAnchorUpdate?: (anchor: { x: number; y: number; visible: boolean }) => void;
  lockedPlateIds?: Record<string, boolean>;
  onPlateQuickAction?: (
    plateId: string,
    action: 'delete' | 'orient' | 'arrange' | 'lock' | 'settings' | 'move_front',
    screenPos: { x: number; y: number },
  ) => void;
  onPlateIconHover?: (
    info: {
      plateId: string;
      action: 'delete' | 'orient' | 'arrange' | 'lock' | 'settings' | 'move_front';
      disabled: boolean;
      x: number;
      y: number;
    } | null,
  ) => void;
  onCameraOrientationChange?: (yawDeg: number, pitchDeg: number) => void;
}
