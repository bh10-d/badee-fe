import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { buildGcodePreviewEntry } from './gcode-preview-builder';
import { computeFlattenHullPatches } from '../../../lib/convex-hull-faces';
import { layerHeightToRgb, sampleLayerHeightAtZ } from '../../../lib/variable-layer-height';
import {
  buildMeshSpatialGrid,
  buildTriangleAdjacency,
  computePaintTriangleUpdates,
  type MeshSpatialGrid,
  raycastMeshGrid,
  type TriangleAdjacencyCache,
} from './paint-bfs';
import type {
  CameraPreset,
  GizmoTool,
  JointPreviewConfig,
  MeasureResult,
  ObjectTransform,
  PaintToolConfig,
  PreviewColorScheme,
  SlicerViewportProps as Props,
  StudioStlItem,
  ViewportPlateInfo,
} from './viewport.types';
import {
  type BambuPlateVariant,
  buildGeometryFromBinaryStl,
  createBedGridLines,
  createCanvasPlaneLabel,
  createKobraXFrontDecal,
  createPlateActionIconTexture,
  type PlateIconKind,
  getAnycubicKobraXBuildplateStl,
  getAnycubicKobraXBuildplateTexture,
  getBambuBuildplateStl,
  getBambuTexturedPeiGrain,
  getElegooBuildplateStl,
  getElegooBuildplateTexture,
  getFlashForgeBuildplateStl,
  getFlashForgeBuildplateTexture,
  getSvgCanvasTexture,
} from './viewport-assets';

export type {
  CameraPreset,
  GizmoTool,
  JointPreviewConfig,
  MeasureResult,
  ObjectTransform,
  PaintToolConfig,
  PreviewColorScheme,
  StudioStlItem,
  ViewportPlateInfo,
};
/**
 * 3D Slicer Build Plate Viewport (Dark System Theme):
 * - Elegoo Centauri Carbon: solid charcoal 3D STL plate (`elegoo-cc-buildplate.stl`) + crisp 10/50mm grid
 *   + transparent white-ink `elegoo-cc-buildplate.png` decal on the front lip!
 * - Anycubic Kobra X: solid charcoal 3D PEI spring-steel plate + front tab & back handle + crisp 10/50mm grid
 *   + branded `ANYCUBIC | KOBRA X | 250×250×260mm³ | ▲ FRONT` decal!
 * - Prepare mode: multi-STL raycast select + Move/Rotate/Scale gizmo + numeric transform sync
 * - Preview mode: Line Type / Speed / Layer Height / Flow / Temp color schemes + Travel + 3D Nozzle playback
 */
export default function SlicerViewport3D({
  mode,
  buildVolume,
  printerBrand,
  printerModel = '',
  printerLabel = 'Elegoo Centauri Carbon',
  plates = [{ id: 'plate-1', name: 'Plate 1', stlIds: [] }],
  activePlateId = 'plate-1',
  onSelectPlate,
  onMoveStlToPlate,
  stlItems,
  selectedId,
  selectedIds,
  onSelectId,
  gizmoTool,
  arrangeSignal,
  layFlatSignal,
  cameraPreset,
  gcodeParsed,
  previewLayer,
  previewMinLayer = 1,
  previewStepPercent = 100,
  singleLayer,
  colorScheme = 'line_type',
  projectFilaments = [],
  bedType = 'Textured PEI Plate',
  primeTower = null,
  primeTowers,
  onPrimeTowerMove,
  paintConfig,
  showTravel = false,
  showSeams = false,
  showRetractions = false,
  showToolchanges = false,
  hiddenRoles = [],
  cutPlaneZ = null,
  cutAxis = 'z',
  jointPreview = null,
  explodeFactor = 0,
  varLayerViz = null,
  flattenMode = 'convex_hull',
  onPlaceBrimEar,
  onAssemblePick,
  onMeasureResult,
  onPaintPoint,
  onPaintTriangles,
  onLayOnFace,
  onTransformChange,
  externalTransform,
  externalTransforms,
  arrangePositions = null,
  onContextMenuRequest,
  onRegisterThumbnailCapture,
  onPlateAnchorUpdate,
  lockedPlateIds,
  onPlateQuickAction,
  onPlateIconHover,
  onCameraOrientationChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const bedGroupRef = useRef<THREE.Group | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const gcodeGroupRef = useRef<THREE.Group | null>(null);
  const gcodeCacheRef = useRef<{
    renderObj: THREE.Mesh | THREE.LineSegments;
    isMesh: boolean;
    nozzleMesh: THREE.Mesh;
    segEnds: Float32Array;
    layerRanges: Array<{ startDraw: number; drawCount: number; startSeg: number; segCount: number }>;
  } | null>(null);
  const travelGroupRef = useRef<THREE.Group | null>(null);
  const overlayGroupRef = useRef<THREE.Group | null>(null);
  const plateHitMeshesRef = useRef<THREE.Mesh[]>([]);
  const plateActionMeshesRef = useRef<THREE.Mesh[]>([]);
  const plateSurfaceMeshesRef = useRef<THREE.Object3D[]>([]);
  const selectionBracketRef = useRef<THREE.LineSegments | null>(null);
  const cutPlaneRef = useRef<THREE.Mesh | null>(null);
  const jointPreviewGroupRef = useRef<THREE.Group | null>(null);
  const measurePtsRef = useRef<THREE.Vector3[]>([]);
  const meshMapRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const renderOnceRef = useRef<(() => void) | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const multiPivotRef = useRef<THREE.Group | null>(null);
  const transformRafRef = useRef<number | null>(null);
  const pendingTransformsRef = useRef<Map<string, ObjectTransform>>(new Map());
  const effectiveSelectedIds =
    selectedIds && selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
  const selectedIdsRef = useRef<string[]>(effectiveSelectedIds);
  selectedIdsRef.current = effectiveSelectedIds;
  const selectedIdsSig = effectiveSelectedIds.join('|');
  const gizmoToolRef = useRef<GizmoTool>(gizmoTool);
  gizmoToolRef.current = gizmoTool;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const onSelectRef = useRef(onSelectId);
  onSelectRef.current = onSelectId;
  const onSelectPlateRef = useRef(onSelectPlate);
  onSelectPlateRef.current = onSelectPlate;
  const onMoveStlToPlateRef = useRef(onMoveStlToPlate);
  onMoveStlToPlateRef.current = onMoveStlToPlate;
  const onTransformRef = useRef(onTransformChange);
  onTransformRef.current = onTransformChange;
  const onMeasureRef = useRef(onMeasureResult);
  onMeasureRef.current = onMeasureResult;
  const onPaintRef = useRef(onPaintPoint);
  onPaintRef.current = onPaintPoint;
  const onPaintTrianglesRef = useRef(onPaintTriangles);
  onPaintTrianglesRef.current = onPaintTriangles;
  const onLayOnFaceRef = useRef(onLayOnFace);
  onLayOnFaceRef.current = onLayOnFace;
  const onPlaceBrimEarRef = useRef(onPlaceBrimEar);
  onPlaceBrimEarRef.current = onPlaceBrimEar;
  const onAssemblePickRef = useRef(onAssemblePick);
  onAssemblePickRef.current = onAssemblePick;
  const flattenGroupRef = useRef<THREE.Group | null>(null);
  const hoveredFlattenMeshRef = useRef<THREE.Mesh | null>(null);
  const onContextMenuRequestRef = useRef(onContextMenuRequest);
  onContextMenuRequestRef.current = onContextMenuRequest;
  const onPlateAnchorUpdateRef = useRef(onPlateAnchorUpdate);
  onPlateAnchorUpdateRef.current = onPlateAnchorUpdate;
  const onPlateQuickActionRef = useRef(onPlateQuickAction);
  onPlateQuickActionRef.current = onPlateQuickAction;
  const onPlateIconHoverRef = useRef(onPlateIconHover);
  onPlateIconHoverRef.current = onPlateIconHover;
  const onCameraOrientationChangeRef = useRef(onCameraOrientationChange);
  onCameraOrientationChangeRef.current = onCameraOrientationChange;
  const lastHoveredPlateIconKeyRef = useRef<string>('');
  const lockedSig = Object.entries(lockedPlateIds ?? {})
    .filter(([, v]) => v)
    .map(([k]) => k)
    .sort()
    .join(',');
  const onPrimeTowerMoveRef = useRef(onPrimeTowerMove);
  onPrimeTowerMoveRef.current = onPrimeTowerMove;
  const ptHitMeshesRef = useRef<THREE.Mesh[]>([]);
  const buildVolumeRef = useRef(buildVolume);
  buildVolumeRef.current = buildVolume;
  const paintConfigRef = useRef<PaintToolConfig>(
    paintConfig ?? {
      mode: 'brush',
      brushRadiusMm: 8,
      smartAngleDeg: 30,
      heightRangeMm: 4,
      activeFilamentId: 2,
      supportState: 1,
      seamState: 1,
    },
  );
  paintConfigRef.current = paintConfig ?? paintConfigRef.current;
  const stlItemsRef = useRef(stlItems);
  stlItemsRef.current = stlItems;
  const projectFilamentsRef = useRef(projectFilaments);
  projectFilamentsRef.current = projectFilaments;
  const primeTowerGroupRef = useRef<THREE.Group | null>(null);

  // Compute 2-column 3D world layout matching ElegooSlicer & Anycubic Slicer Next PartPlateList:
  // Plate 01 (col 0, row 0), Plate 02 (col 1, row 0), Plate 03 (col 0, row 1), ...
  const plateOffsets = new Map<string, { x: number; z: number; index: number }>();
  const cols = plates.length <= 1 ? 1 : plates.length <= 4 ? 2 : 3;
  const rows = Math.max(1, Math.ceil(plates.length / cols));
  const stepX = buildVolume.x + 84;
  const stepZ = buildVolume.y + 72;
  plates.forEach((pl, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = (col - (cols - 1) / 2) * stepX;
    const z = (row - (rows - 1) / 2) * stepZ;
    plateOffsets.set(pl.id, { x, z, index: idx + 1 });
  });
  const activeOffset = plateOffsets.get(activePlateId) ?? { x: 0, z: 0, index: 1 };
  const platesSig = plates.map((p) => `${p.id}:${p.name}`).join('|');

  const platesRef = useRef(plates);
  platesRef.current = plates;
  const activePlateIdRef = useRef(activePlateId);
  activePlateIdRef.current = activePlateId;
  const plateOffsetsRef = useRef(plateOffsets);
  plateOffsetsRef.current = plateOffsets;

  const isBambu =
    printerBrand === 'bambu' ||
    printerLabel.toLowerCase().includes('bambu') ||
    printerLabel.toLowerCase().includes('3dp-039');
  const isAnycubic =
    !isBambu &&
    (printerBrand === 'anycubic' ||
      printerLabel.toLowerCase().includes('anycubic') ||
      printerLabel.toLowerCase().includes('kobra'));
  const isFlashForge =
    !isBambu &&
    !isAnycubic &&
    (printerBrand === 'flashforge' ||
      printerLabel.toLowerCase().includes('flashforge') ||
      printerLabel.toLowerCase().includes('creator 5') ||
      printerLabel.toLowerCase().includes('adventurer'));
  const bambuModelLower = (printerModel || printerLabel).toLowerCase();
  const bambuPlateVariant: BambuPlateVariant =
    bambuModelLower.includes('mini') || buildVolume.x <= 190
      ? 'a1m'
      : buildVolume.x >= 320 || bambuModelLower.includes('h2') || bambuModelLower.includes('h3')
        ? 'h2d'
        : 'x1';

  const lastArrangeNonceRef = useRef<number>(-1);
  const lastArrangeSignalRef = useRef<number>(0);

  const snapMeshToBed = (mesh: THREE.Mesh, force = false) => {
    const role = String(mesh.userData.role ?? 'normal');
    if (!force && (role === 'negative' || role === 'modifier')) {
      return;
    }
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.001) {
      mesh.position.y -= box.min.y;
      mesh.updateMatrixWorld(true);
    }
  };

  const getOwnerPlateOffset = (stlId: string) => {
    const owner = platesRef.current.find((p) => p.stlIds.includes(stlId));
    if (owner) {
      const off = plateOffsetsRef.current.get(owner.id);
      if (off) return off;
    }
    return plateOffsetsRef.current.get(activePlateIdRef.current) ?? { x: 0, z: 0, index: 1 };
  };

  /** Updates the crisp white 4-corner selection bracket around one or more selected STLs on the bed */
  const updateSelectionBracket = (target: THREE.Mesh | THREE.Mesh[] | null) => {
    const bracket = selectionBracketRef.current;
    if (!bracket) return;
    const meshes = Array.isArray(target) ? target : target ? [target] : [];
    if (meshes.length === 0) {
      bracket.visible = false;
      return;
    }
    const box = new THREE.Box3();
    for (const mesh of meshes) {
      mesh.updateMatrixWorld(true);
      box.union(new THREE.Box3().setFromObject(mesh));
    }
    if (box.isEmpty()) {
      bracket.visible = false;
      return;
    }
    const pad = 4;
    const minX = box.min.x - pad;
    const maxX = box.max.x + pad;
    const minZ = box.min.z - pad;
    const maxZ = box.max.z + pad;
    const y = 0.3;
    const corner = Math.min(18, Math.max(8, Math.min(maxX - minX, maxZ - minZ) * 0.25));

    const verts = new Float32Array([
      // Front-left corner
      minX,
      y,
      maxZ,
      minX + corner,
      y,
      maxZ,
      minX,
      y,
      maxZ,
      minX,
      y,
      maxZ - corner,
      // Front-right corner
      maxX,
      y,
      maxZ,
      maxX - corner,
      y,
      maxZ,
      maxX,
      y,
      maxZ,
      maxX,
      y,
      maxZ - corner,
      // Back-left corner
      minX,
      y,
      minZ,
      minX + corner,
      y,
      minZ,
      minX,
      y,
      minZ,
      minX,
      y,
      minZ + corner,
      // Back-right corner
      maxX,
      y,
      minZ,
      maxX - corner,
      y,
      minZ,
      maxX,
      y,
      minZ,
      maxX,
      y,
      minZ + corner,
    ]);
    bracket.geometry.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    bracket.geometry.computeBoundingSphere();
    bracket.visible = true;
  };

  const emitTransform = (mesh: THREE.Mesh, immediate = false) => {
    const id = String(mesh.userData.stlId ?? '');
    if (!id || !onTransformRef.current) return;
    const off = getOwnerPlateOffset(id);
    const radToDeg = 180 / Math.PI;
    // Extract exact STL-space rotation (undoing the -90° X plate display tilt without Euler gimbal lock)
    const undoPlateQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const stlQ = undoPlateQ.multiply(mesh.quaternion.clone());
    const stlEuler = new THREE.Euler().setFromQuaternion(stlQ, 'XYZ');
    const t: ObjectTransform = {
      posX: Math.round((mesh.position.x - off.x) * 10) / 10,
      posY: Math.round(-(mesh.position.z - off.z) * 10) / 10,
      posZ: Math.round(mesh.position.y * 10) / 10,
      rotX: Math.round(stlEuler.x * radToDeg * 10) / 10,
      rotY: Math.round(stlEuler.y * radToDeg * 10) / 10,
      rotZ: Math.round(stlEuler.z * radToDeg * 10) / 10,
      scaleX: Math.round(mesh.scale.x * 1000) / 10,
      scaleY: Math.round(mesh.scale.y * 1000) / 10,
      scaleZ: Math.round(mesh.scale.z * 1000) / 10,
    };
    if (immediate) {
      pendingTransformsRef.current.delete(id);
      onTransformRef.current(id, t);
      return;
    }
    pendingTransformsRef.current.set(id, t);
    if (transformRafRef.current === null) {
      transformRafRef.current = requestAnimationFrame(() => {
        transformRafRef.current = null;
        const entries = Array.from(pendingTransformsRef.current.entries());
        pendingTransformsRef.current.clear();
        for (const [eid, et] of entries) {
          onTransformRef.current?.(eid, et);
        }
      });
    }
  };

  // 1. Initialize Three.js WebGLRenderer, Scene, Controls & Interaction ONCE on mount (never destroyed on plate switch!)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    const scene = new THREE.Scene();
    const isLightThemeNow = () =>
      typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') !== 'dark';
    scene.background = new THREE.Color(isLightThemeNow() ? 0xe8ecf2 : 0x1a1d23);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 6000);
    const maxDim = Math.max(buildVolume.x, buildVolume.y, buildVolume.z);
    const gridScale = Math.max(cols, rows);
    const initOff = plateOffsetsRef.current.get(activePlateIdRef.current) ?? { x: 0, z: 0 };
    camera.position.set(
      initOff.x + maxDim * 0.35 * gridScale,
      maxDim * (plates.length > 1 ? 1.45 : 1.15) * gridScale,
      initOff.z + maxDim * (plates.length > 1 ? 0.85 : 1.05) * gridScale,
    );
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = false;
    orbit.enableRotate = false; // Handled by BambuStudio/Anycubic Camera::rotate_on_sphere_with_target around active plate center!
    orbit.screenSpacePanning = true; // Pan freely up/down/left/right (inspect head, arms, overhangs)
    orbit.zoomToCursor = true; // Scroll wheel zooms toward cursor while Left-drag STILL orbits around active plate center!
    orbit.enablePan = true;
    orbit.panSpeed = 1.05;
    orbit.zoomSpeed = 1.15;
    orbit.minDistance = 8;
    orbit.maxDistance = 2600;
    orbit.maxPolarAngle = Math.PI; // Allow looking from underneath overhangs as well
    orbit.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.PAN,
    };
    orbit.target.set(initOff.x, 0, initOff.z);
    orbit.update();
    orbitRef.current = orbit;

    const transform = new TransformControls(camera, renderer.domElement);
    transform.setSize(0.75);
    scene.add(transform.getHelper());
    transformRef.current = transform;

    const multiPivot = new THREE.Group();
    scene.add(multiPivot);
    multiPivotRef.current = multiPivot;

    // Balanced studio 3-point + hemisphere lighting so both STL models & 3D extrusion strands have crisp depth
    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.62));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.38);
    keyLight.position.set(220, 380, 240);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.52);
    fillLight.position.set(-240, 200, 140);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xe2e8f0, 0.42);
    rimLight.position.set(-160, 220, -260);
    scene.add(rimLight);

    let rafId: number | null = null;
    const syncPlateUndersideVisibility = () => {
      // Looking up from underneath the build plate (Y < -0.5): hide solid PEI slabs & decals
      // so the user can clearly inspect overhangs & first layer through the grid outline.
      const showSurface = camera.position.y >= -0.5;
      for (const m of plateSurfaceMeshesRef.current) {
        m.visible = showSurface;
      }
    };
    const plateAnchorVec = new THREE.Vector3();
    const camOffsetTmp = new THREE.Vector3();
    const renderOnce = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        syncPlateUndersideVisibility();
        renderer.render(scene, camera);
        if (onCameraOrientationChangeRef.current) {
          camOffsetTmp.subVectors(camera.position, orbit.target);
          const horiz = Math.hypot(camOffsetTmp.x, camOffsetTmp.z) || 1e-4;
          const yawDeg = (Math.atan2(camOffsetTmp.x, camOffsetTmp.z) * 180) / Math.PI;
          const pitchDeg = (Math.atan2(camOffsetTmp.y, horiz) * 180) / Math.PI;
          onCameraOrientationChangeRef.current(yawDeg, pitchDeg);
        }
        if (onPlateAnchorUpdateRef.current && container) {
          const off = plateOffsetsRef.current.get(activePlateIdRef.current) ?? { x: 0, z: 0 };
          const bv = buildVolumeRef.current;
          plateAnchorVec.set(off.x + bv.x / 2 + 10, 0, off.z - bv.y * 0.14);
          plateAnchorVec.project(camera);
          const w = container.clientWidth || 1;
          const h = container.clientHeight || 1;
          const rawX = ((plateAnchorVec.x + 1) / 2) * w;
          const rawY = ((-plateAnchorVec.y + 1) / 2) * h;
          const inFront = plateAnchorVec.z > -1 && plateAnchorVec.z < 1;
          onPlateAnchorUpdateRef.current({
            x: Math.max(12, Math.min(w - 44, rawX)),
            y: Math.max(150, Math.min(h - 150, rawY)),
            visible: inFront,
          });
        }
      });
    };
    renderOnceRef.current = renderOnce;

    // Live-sync 3D viewport background when user toggles Light / Dark theme
    const themeObserver = new MutationObserver(() => {
      scene.background = new THREE.Color(isLightThemeNow() ? 0xe8ecf2 : 0x1a1d23);
      renderer.toneMappingExposure = isLightThemeNow() ? 1.12 : 1.08;
      renderOnce();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    const bedGroup = new THREE.Group();
    scene.add(bedGroup);
    bedGroupRef.current = bedGroup;

    const disposables: Array<{ dispose: () => void }> = [];

    const stlGroup = new THREE.Group();
    scene.add(stlGroup);
    groupRef.current = stlGroup;

    const gcodeGroup = new THREE.Group();
    scene.add(gcodeGroup);
    gcodeGroupRef.current = gcodeGroup;

    const travelGroup = new THREE.Group();
    gcodeGroup.add(travelGroup);
    travelGroupRef.current = travelGroup;

    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);
    overlayGroupRef.current = overlayGroup;

    const primeTowerGroup = new THREE.Group();
    scene.add(primeTowerGroup);
    primeTowerGroupRef.current = primeTowerGroup;

    // GLGizmoFlatten clickable white Convex-Hull flat-face patches overlay
    const flattenGroup = new THREE.Group();
    scene.add(flattenGroup);
    flattenGroupRef.current = flattenGroup;

    // Translucent orange horizontal Cut Plane preview mesh (visible when Cut tool is open)
    const cutPlaneGeo = new THREE.PlaneGeometry(buildVolume.x * 0.96, buildVolume.y * 0.96);
    const cutPlaneMat = new THREE.MeshBasicMaterial({
      color: 0xf1754e,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cutPlaneMesh = new THREE.Mesh(cutPlaneGeo, cutPlaneMat);
    cutPlaneMesh.rotation.x = -Math.PI / 2;
    cutPlaneMesh.visible = false;
    scene.add(cutPlaneMesh);
    cutPlaneRef.current = cutPlaneMesh;
    disposables.push(cutPlaneGeo, cutPlaneMat);

    // Live Cyan 3D Joint Preview + Local Cut Region Ring (NHCut-style visual feedback)
    const jointPreviewGroup = new THREE.Group();
    jointPreviewGroup.visible = false;
    scene.add(jointPreviewGroup);
    jointPreviewGroupRef.current = jointPreviewGroup;

    // White 4-corner selection bracket matching ElegooSlicer / Anycubic Slicer Next
    const bracketGeo = new THREE.BufferGeometry();
    const bracketMat = new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.92 });
    const bracketLines = new THREE.LineSegments(bracketGeo, bracketMat);
    bracketLines.visible = false;
    scene.add(bracketLines);
    selectionBracketRef.current = bracketLines;
    disposables.push(bracketGeo, bracketMat);

    type MultiPivotSnapshot = {
      pivotInitPos: THREE.Vector3;
      items: Array<{
        id: string;
        mesh: THREE.Mesh;
        pos: THREE.Vector3;
        quat: THREE.Quaternion;
        scale: THREE.Vector3;
      }>;
    };

    const syncMultiPivotFromMeshes = (meshes: THREE.Mesh[]) => {
      const box = new THREE.Box3();
      for (const m of meshes) {
        m.updateMatrixWorld(true);
        box.union(new THREE.Box3().setFromObject(m));
      }
      const center = new THREE.Vector3();
      if (!box.isEmpty()) box.getCenter(center);
      multiPivot.position.copy(center);
      multiPivot.quaternion.identity();
      multiPivot.scale.set(1, 1, 1);
      multiPivot.updateMatrixWorld(true);
      const snapshot: MultiPivotSnapshot = {
        pivotInitPos: center.clone(),
        items: meshes.map((m) => ({
          id: String(m.userData.stlId ?? ''),
          mesh: m,
          pos: m.position.clone(),
          quat: m.quaternion.clone(),
          scale: m.scale.clone(),
        })),
      };
      multiPivot.userData.snapshot = snapshot;
      return snapshot;
    };

    const applyMultiPivotToItems = (immediate = false) => {
      const snap = multiPivot.userData.snapshot as MultiPivotSnapshot | undefined;
      if (!snap || snap.items.length === 0) return;
      const deltaPos = multiPivot.position.clone().sub(snap.pivotInitPos);
      const deltaQuat = multiPivot.quaternion.clone();
      const deltaScale = multiPivot.scale.clone();
      const movedMeshes: THREE.Mesh[] = [];
      for (const item of snap.items) {
        const rel = item.pos.clone().sub(snap.pivotInitPos);
        rel.multiply(deltaScale).applyQuaternion(deltaQuat);
        item.mesh.position.copy(snap.pivotInitPos).add(rel).add(deltaPos);
        item.mesh.quaternion.copy(deltaQuat).multiply(item.quat);
        item.mesh.scale.copy(item.scale).multiply(deltaScale);
        snapMeshToBed(item.mesh);
        emitTransform(item.mesh, immediate);
        movedMeshes.push(item.mesh);
      }
      updateSelectionBracket(movedMeshes);
    };

    const findBestPlateForPoint = (x: number, z: number) => {
      let bestPlateId = activePlateIdRef.current;
      let bestDist = Infinity;
      for (const [pid, off] of plateOffsetsRef.current.entries()) {
        const d = Math.hypot(x - off.x, z - off.z);
        if (d < bestDist) {
          bestDist = d;
          bestPlateId = pid;
        }
      }
      return bestPlateId;
    };

    orbit.addEventListener('change', renderOnce);
    transform.addEventListener('change', () => {
      if (transform.object === multiPivot) {
        applyMultiPivotToItems(false);
      } else if (transform.object && transform.object instanceof THREE.Mesh) {
        // Keep object glued to build plate Z=0 (never floats or sinks!)
        snapMeshToBed(transform.object);
        updateSelectionBracket(transform.object);
        emitTransform(transform.object);
      }
      renderOnce();
    });
    transform.addEventListener('dragging-changed', (ev) => {
      orbit.enabled = !ev.value;
      if (transform.object === multiPivot) {
        const snap = multiPivot.userData.snapshot as MultiPivotSnapshot | undefined;
        if (ev.value && snap) {
          syncMultiPivotFromMeshes(snap.items.map((it) => it.mesh));
        } else if (!ev.value && snap) {
          applyMultiPivotToItems(true);
          const itemMeshes = snap.items.map((it) => it.mesh);
          syncMultiPivotFromMeshes(itemMeshes);
          const ids = snap.items.map((it) => it.id).filter(Boolean);
          if (ids.length > 0 && platesRef.current.length > 1) {
            const bestPlateId = findBestPlateForPoint(multiPivot.position.x, multiPivot.position.z);
            onMoveStlToPlateRef.current?.(ids, bestPlateId);
          }
          renderOnce();
        }
        return;
      }
      if (!ev.value && transform.object && transform.object instanceof THREE.Mesh) {
        snapMeshToBed(transform.object);
        updateSelectionBracket(transform.object);
        emitTransform(transform.object, true);
        // Transfer object to whichever plate it was dropped onto
        const stlId = String(transform.object.userData.stlId ?? '');
        if (stlId && platesRef.current.length > 1) {
          const bestPlateId = findBestPlateForPoint(
            transform.object.position.x,
            transform.object.position.z,
          );
          onMoveStlToPlateRef.current?.(stlId, bestPlateId);
        }
        renderOnce();
      }
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const bedPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();
    let downX = 0;
    let downY = 0;
    let draggingItems: Array<{ mesh: THREE.Mesh; offset: THREE.Vector3 }> = [];
    let draggingPrimeTower: {
      group: THREE.Group;
      plateId: string;
      offX: number;
      offZ: number;
      halfW: number;
      halfD: number;
      offset: THREE.Vector3;
    } | null = null;
    let paintingDrag = false;
    let lastHoverTs = 0;
    // Exact port of BambuStudio/Anycubic `Camera::rotate_on_sphere_with_target`:
    // Rotates BOTH camera.position & orbit.target around the active plate's center pivot (zero snap to screen center!)
    let plateOrbitDrag: { lastX: number; lastY: number; pivot: THREE.Vector3 } | null = null;
    const WORLD_UP = new THREE.Vector3(0, 1, 0);
    const orbitCamRight = new THREE.Vector3();
    const orbitCamDir = new THREE.Vector3();
    const orbitQYaw = new THREE.Quaternion();
    const orbitQPitch = new THREE.Quaternion();
    const orbitQTotal = new THREE.Quaternion();

    const setPointerFromEvent = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const getTriAdjacency = (mesh: THREE.Mesh): TriangleAdjacencyCache => {
      if (mesh.userData.triCache) return mesh.userData.triCache as TriangleAdjacencyCache;
      const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const cache = buildTriangleAdjacency(posAttr.array as Float32Array);
      mesh.userData.triCache = cache;
      return cache;
    };

    const getMeshSpatialGrid = (mesh: THREE.Mesh): MeshSpatialGrid => {
      if (mesh.userData.spatialGrid) return mesh.userData.spatialGrid as MeshSpatialGrid;
      const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const grid = buildMeshSpatialGrid(posAttr.array as Float32Array, 12);
      mesh.userData.spatialGrid = grid;
      return grid;
    };

    const invMatTmp = new THREE.Matrix4();
    const localRayTmp = new THREE.Ray();
    const hitLocalTmp = new THREE.Vector3();
    const hitWorldTmp = new THREE.Vector3();

    /** Sub-millisecond spatial-grid raycaster for 60fps painting even on 350k+ triangle meshes */
    const raycastStlForPaint = (): { mesh: THREE.Mesh; faceIdx: number; localPt: THREE.Vector3 } | null => {
      let bestDistSq = Infinity;
      let bestRes: { mesh: THREE.Mesh; faceIdx: number; localPt: THREE.Vector3 } | null = null;
      for (const child of stlGroup.children) {
        const mesh = child as THREE.Mesh;
        if (!mesh.visible) continue;
        const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
        if (!posAttr) continue;
        mesh.updateMatrixWorld();
        invMatTmp.copy(mesh.matrixWorld).invert();
        localRayTmp.copy(raycaster.ray).applyMatrix4(invMatTmp);
        const grid = getMeshSpatialGrid(mesh);
        const hit = raycastMeshGrid(
          grid,
          posAttr.array as Float32Array,
          localRayTmp.origin.x,
          localRayTmp.origin.y,
          localRayTmp.origin.z,
          localRayTmp.direction.x,
          localRayTmp.direction.y,
          localRayTmp.direction.z,
        );
        if (!hit) continue;
        hitLocalTmp.set(hit.lx, hit.ly, hit.lz);
        hitWorldTmp.copy(hitLocalTmp).applyMatrix4(mesh.matrixWorld);
        const distSq = hitWorldTmp.distanceToSquared(raycaster.ray.origin);
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestRes = { mesh, faceIdx: hit.faceIdx, localPt: hitLocalTmp.clone() };
        }
      }
      return bestRes;
    };

    let pendingPaintStroke: {
      stlId: string;
      kind: 'color' | 'support' | 'seam' | 'fuzzy';
      updates: Record<number, number>;
    } | null = null;
    let lastPaintMoveTs = 0;
    const paintTmpColor = new THREE.Color();

    const applyPaintHitDirect = (
      mesh: THREE.Mesh,
      faceIdx: number,
      localPt: THREE.Vector3,
      eraseOverride: boolean,
    ) => {
      const stlId = String(mesh.userData.stlId ?? '');
      if (!stlId || faceIdx < 0) return;
      const curTool = gizmoToolRef.current;
      const kind: 'color' | 'support' | 'seam' | 'fuzzy' =
        curTool === 'paint_color'
          ? 'color'
          : curTool === 'paint_support'
            ? 'support'
            : curTool === 'paint_fuzzy'
              ? 'fuzzy'
              : 'seam';
      const cfg = paintConfigRef.current;
      const isErase = eraseOverride || cfg.mode === 'erase';
      const targetVal = isErase
        ? 0
        : kind === 'color'
          ? Math.max(1, Math.min(16, cfg.activeFilamentId))
          : kind === 'support'
            ? cfg.supportState
            : kind === 'fuzzy'
              ? (cfg.fuzzyState ?? 1)
              : cfg.seamState;

      const item = stlItemsRef.current.find((it) => it.id === stlId);
      const baseMap =
        kind === 'color'
          ? item?.paintColor
          : kind === 'support'
            ? item?.paintSupport
            : kind === 'fuzzy'
              ? item?.paintFuzzy
              : item?.paintSeam;
      const pendingMap =
        pendingPaintStroke && pendingPaintStroke.stlId === stlId && pendingPaintStroke.kind === kind
          ? pendingPaintStroke.updates
          : undefined;

      const updates = computePaintTriangleUpdates({
        cache: getTriAdjacency(mesh),
        faceIdx,
        localPt,
        cfg,
        targetVal,
        isErase,
        existingMap: baseMap,
        pendingMap,
      });
      const updateKeys = Object.keys(updates);
      if (updateKeys.length === 0) return;

      // Accumulate stroke updates & mutate ONLY changed triangles directly in GPU color buffer (60fps, zero React re-render during drag!)
      if (!pendingPaintStroke || pendingPaintStroke.stlId !== stlId || pendingPaintStroke.kind !== kind) {
        pendingPaintStroke = { stlId, kind, updates: {} };
      }
      const colorAttr = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (colorAttr) {
        const arr = colorAttr.array as Float32Array;
        const baseHex = item?.color || '#3b82f6';
        let paintHex = baseHex;
        if (!isErase) {
          if (kind === 'color') {
            const pf = projectFilamentsRef.current[targetVal - 1];
            paintHex = pf?.colorHex || baseHex;
          } else if (kind === 'support') {
            paintHex = targetVal === 2 ? '#ef4444' : '#22c55e';
          } else if (kind === 'fuzzy') {
            paintHex = targetVal === 2 ? '#f59e0b' : '#a855f7';
          } else {
            paintHex = targetVal === 2 ? '#f43f5e' : '#eab308';
          }
        }
        paintTmpColor.set(isErase ? baseHex : paintHex);
        const cr = paintTmpColor.r;
        const cg = paintTmpColor.g;
        const cb = paintTmpColor.b;
        for (const k of updateKeys) {
          const triIdx = Number(k);
          pendingPaintStroke.updates[triIdx] = updates[triIdx];
          const base = triIdx * 9;
          if (base + 8 < arr.length) {
            arr[base] = cr;
            arr[base + 1] = cg;
            arr[base + 2] = cb;
            arr[base + 3] = cr;
            arr[base + 4] = cg;
            arr[base + 5] = cb;
            arr[base + 6] = cr;
            arr[base + 7] = cg;
            arr[base + 8] = cb;
          }
        }
        colorAttr.needsUpdate = true;
        renderOnce();
      } else {
        for (const k of updateKeys) {
          pendingPaintStroke.updates[Number(k)] = updates[Number(k)];
        }
      }
    };

    const isPaintTool = (t: GizmoTool) =>
      t === 'paint_color' || t === 'paint_support' || t === 'paint_seam' || t === 'paint_fuzzy';

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      // Continuous brush drag in Paint mode (Left button, Alt not held so user can orbit with Right/Middle drag)
      if (e.button === 0 && !e.altKey && stlGroup.visible && isPaintTool(gizmoToolRef.current)) {
        setPointerFromEvent(e);
        raycaster.setFromCamera(pointer, camera);
        const hit = raycastStlForPaint();
        if (hit) {
          paintingDrag = true;
          orbit.enabled = false;
          applyPaintHitDirect(hit.mesh, hit.faceIdx, hit.localPt, e.shiftKey);
          return;
        }
      }
      // Direct Bed-Surface Drag in Select/Orbit mode (skip when Shift/Ctrl held so Shift+Left-Drag pans camera freely or Ctrl/Shift clicks select)
      if (
        e.button === 0 &&
        !e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        stlGroup.visible &&
        gizmoToolRef.current === 'orbit'
      ) {
        setPointerFromEvent(e);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(stlGroup.children, false);
        if (hits.length > 0 && raycaster.ray.intersectPlane(bedPlane, hitPoint)) {
          const mesh = hits[0].object as THREE.Mesh;
          const hitId = String(mesh.userData.stlId ?? '');
          const curSel = selectedIdsRef.current;
          if (curSel.length > 1 && hitId && curSel.includes(hitId)) {
            const selMeshes = curSel
              .map((sid) => meshMapRef.current.get(sid))
              .filter((m): m is THREE.Mesh => Boolean(m));
            draggingItems = selMeshes.map((m) => ({
              mesh: m,
              offset: new THREE.Vector3(m.position.x - hitPoint.x, 0, m.position.z - hitPoint.z),
            }));
            orbit.enabled = false;
            updateSelectionBracket(selMeshes);
            renderOnce();
          } else {
            draggingItems = [
              {
                mesh,
                offset: new THREE.Vector3(mesh.position.x - hitPoint.x, 0, mesh.position.z - hitPoint.z),
              },
            ];
            orbit.enabled = false;
            if (hitId) {
              onSelectRef.current(hitId);
              updateSelectionBracket(mesh);
              emitTransform(mesh, true);
              renderOnce();
            }
          }
          return;
        }
        // Also support dragging multi-color Prime Tower directly on its plate
        const ptHits = raycaster.intersectObjects(ptHitMeshesRef.current, false);
        if (ptHits.length > 0 && raycaster.ray.intersectPlane(bedPlane, hitPoint)) {
          const hitMesh = ptHits[0].object as THREE.Mesh;
          const ptGroup = hitMesh.parent as THREE.Group | null;
          const plateId = String(hitMesh.userData.primeTowerPlateId ?? '');
          if (ptGroup && plateId) {
            draggingPrimeTower = {
              group: ptGroup,
              plateId,
              offX: Number(hitMesh.userData.ptPlateOffX ?? 0),
              offZ: Number(hitMesh.userData.ptPlateOffZ ?? 0),
              halfW: Number(hitMesh.userData.ptHalfW ?? 18),
              halfD: Number(hitMesh.userData.ptHalfD ?? 12),
              offset: new THREE.Vector3(ptGroup.position.x - hitPoint.x, 0, ptGroup.position.z - hitPoint.z),
            };
            orbit.enabled = false;
            renderOnce();
            return;
          }
        }
      }
      // Left-drag on empty space (or Alt+Left-drag in paint mode): orbit around the ACTIVE PLATE's center pivot!
      if (e.button === 0 && !e.shiftKey && !transform.dragging) {
        const off = plateOffsetsRef.current.get(activePlateIdRef.current) ?? { x: 0, z: 0 };
        plateOrbitDrag = {
          lastX: e.clientX,
          lastY: e.clientY,
          pivot: new THREE.Vector3(off.x, 0, off.z),
        };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (plateOrbitDrag) {
        const dx = e.clientX - plateOrbitDrag.lastX;
        const dy = e.clientY - plateOrbitDrag.lastY;
        plateOrbitDrag.lastX = e.clientX;
        plateOrbitDrag.lastY = e.clientY;
        if (dx !== 0 || dy !== 0) {
          const deltaAzimuth = -dx * 0.0065;
          let deltaElevation = -dy * 0.0065;

          // Clamp elevation to (-88°, +88°) to prevent camera pole flip (same as Camera.cpp m_zenit clamp)
          orbitCamDir.subVectors(camera.position, orbit.target).normalize();
          const curPitch = Math.asin(Math.max(-1, Math.min(1, orbitCamDir.y)));
          const maxPitch = (88 * Math.PI) / 180;
          const nextPitch = curPitch - deltaElevation;
          if (nextPitch > maxPitch) deltaElevation = curPitch - maxPitch;
          else if (nextPitch < -maxPitch) deltaElevation = curPitch + maxPitch;

          orbitCamRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
          orbitQYaw.setFromAxisAngle(WORLD_UP, deltaAzimuth);
          orbitQPitch.setFromAxisAngle(orbitCamRight, deltaElevation);
          orbitQTotal.multiplyQuaternions(orbitQYaw, orbitQPitch);

          // Rotate BOTH camera.position & orbit.target around active plate center (keeps plate screen position invariant!)
          camera.position.sub(plateOrbitDrag.pivot).applyQuaternion(orbitQTotal).add(plateOrbitDrag.pivot);
          orbit.target.sub(plateOrbitDrag.pivot).applyQuaternion(orbitQTotal).add(plateOrbitDrag.pivot);
          camera.lookAt(orbit.target);
          orbit.update();
          renderOnce();
        }
        return;
      }
      if (paintingDrag && isPaintTool(gizmoToolRef.current)) {
        const cfg = paintConfigRef.current;
        if (cfg.mode === 'brush' || cfg.mode === 'erase' || e.shiftKey) {
          const now = performance.now();
          if (now - lastPaintMoveTs < 14) return;
          lastPaintMoveTs = now;
          setPointerFromEvent(e);
          raycaster.setFromCamera(pointer, camera);
          const hit = raycastStlForPaint();
          if (hit) applyPaintHitDirect(hit.mesh, hit.faceIdx, hit.localPt, e.shiftKey);
        }
        return;
      }
      if (draggingPrimeTower) {
        setPointerFromEvent(e);
        raycaster.setFromCamera(pointer, camera);
        if (raycaster.ray.intersectPlane(bedPlane, hitPoint)) {
          const bv = buildVolumeRef.current;
          const minX = draggingPrimeTower.offX - bv.x / 2 + draggingPrimeTower.halfW + 4;
          const maxX = draggingPrimeTower.offX + bv.x / 2 - draggingPrimeTower.halfW - 4;
          const minZ = draggingPrimeTower.offZ - bv.y / 2 + draggingPrimeTower.halfD + 4;
          const maxZ = draggingPrimeTower.offZ + bv.y / 2 - draggingPrimeTower.halfD - 4;
          draggingPrimeTower.group.position.x = Math.max(minX, Math.min(maxX, hitPoint.x + draggingPrimeTower.offset.x));
          draggingPrimeTower.group.position.z = Math.max(minZ, Math.min(maxZ, hitPoint.z + draggingPrimeTower.offset.z));
          renderOnce();
        }
        return;
      }
      if (draggingItems.length === 0) {
        if (transform.dragging) return;
        if (modeRef.current === 'prepare') {
          const now = performance.now();
          if (now - lastHoverTs < 32) return;
          lastHoverTs = now;
          setPointerFromEvent(e);
          raycaster.setFromCamera(pointer, camera);

          // Highlight hovered GLGizmoFlatten white patch in sky blue (1:1 with OEM slicers)
          const fGroup = flattenGroupRef.current;
          if (gizmoToolRef.current === 'lay_face' && fGroup && fGroup.children.length > 0) {
            const fHits = raycaster.intersectObjects(fGroup.children, false);
            const hitMesh = fHits.length > 0 ? (fHits[0].object as THREE.Mesh) : null;
            if (hoveredFlattenMeshRef.current && hoveredFlattenMeshRef.current !== hitMesh) {
              (hoveredFlattenMeshRef.current.material as THREE.MeshBasicMaterial).color.setHex(0xe8edf2);
              hoveredFlattenMeshRef.current = null;
              renderOnce();
            }
            if (hitMesh && hoveredFlattenMeshRef.current !== hitMesh) {
              (hitMesh.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
              hoveredFlattenMeshRef.current = hitMesh;
              renderOnce();
            }
            renderer.domElement.style.cursor = hitMesh ? 'pointer' : '';
            return;
          }

          if (plateActionMeshesRef.current.length > 0) {
            const hoverHits = raycaster.intersectObjects(plateActionMeshesRef.current, false);
            if (hoverHits.length > 0) {
              const ud = hoverHits[0].object.userData as {
                plateId?: string;
                plateAction?: PlateIconKind;
                disabled?: boolean;
              };
              const overActiveIcon = Boolean(ud.plateAction) && !ud.disabled;
              renderer.domElement.style.cursor = overActiveIcon ? 'pointer' : 'not-allowed';
              if (ud.plateId && ud.plateAction) {
                const key = `${ud.plateId}:${ud.plateAction}:${Math.round(e.clientX / 8)}:${Math.round(e.clientY / 8)}`;
                if (lastHoveredPlateIconKeyRef.current !== key) {
                  lastHoveredPlateIconKeyRef.current = key;
                  onPlateIconHoverRef.current?.({
                    plateId: ud.plateId,
                    action: ud.plateAction,
                    disabled: Boolean(ud.disabled),
                    x: e.clientX,
                    y: e.clientY,
                  });
                }
              }
            } else {
              renderer.domElement.style.cursor = '';
              if (lastHoveredPlateIconKeyRef.current !== '') {
                lastHoveredPlateIconKeyRef.current = '';
                onPlateIconHoverRef.current?.(null);
              }
            }
          }
        }
        return;
      }
      setPointerFromEvent(e);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(bedPlane, hitPoint)) {
        const draggedMeshes: THREE.Mesh[] = [];
        for (const item of draggingItems) {
          item.mesh.position.x = hitPoint.x + item.offset.x;
          item.mesh.position.z = hitPoint.z + item.offset.z;
          snapMeshToBed(item.mesh);
          emitTransform(item.mesh);
          draggedMeshes.push(item.mesh);
        }
        updateSelectionBracket(draggedMeshes);
        renderOnce();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (plateOrbitDrag) {
        plateOrbitDrag = null;
      }
      if (paintingDrag) {
        paintingDrag = false;
        orbit.enabled = true;
        if (pendingPaintStroke && Object.keys(pendingPaintStroke.updates).length > 0) {
          const flushed = pendingPaintStroke;
          pendingPaintStroke = null;
          const flushedMesh = meshMapRef.current.get(flushed.stlId);
          if (flushedMesh) {
            flushedMesh.userData.skipNextPaintFlushKind = flushed.kind;
          }
          onPaintTrianglesRef.current?.(flushed.stlId, flushed.kind, flushed.updates);
        } else {
          pendingPaintStroke = null;
        }
        return;
      }
      if (draggingPrimeTower) {
        const droppedPt = draggingPrimeTower;
        draggingPrimeTower = null;
        orbit.enabled = true;
        const localX = Math.round((droppedPt.group.position.x - droppedPt.offX) * 10) / 10;
        const localY = Math.round(-(droppedPt.group.position.z - droppedPt.offZ) * 10) / 10;
        onPrimeTowerMoveRef.current?.(droppedPt.plateId, localX, localY);
        renderOnce();
        return;
      }
      if (draggingItems.length > 0) {
        const dropped = draggingItems;
        draggingItems = [];
        orbit.enabled = true;
        const droppedMeshes: THREE.Mesh[] = [];
        const droppedIds: string[] = [];
        let sumX = 0;
        let sumZ = 0;
        for (const item of dropped) {
          snapMeshToBed(item.mesh);
          emitTransform(item.mesh, true);
          droppedMeshes.push(item.mesh);
          const sid = String(item.mesh.userData.stlId ?? '');
          if (sid) droppedIds.push(sid);
          sumX += item.mesh.position.x;
          sumZ += item.mesh.position.z;
        }
        updateSelectionBracket(droppedMeshes);
        // Transfer object(s) to whichever plate they were dragged onto
        if (droppedIds.length > 0 && platesRef.current.length > 1) {
          const avgX = sumX / dropped.length;
          const avgZ = sumZ / dropped.length;
          const bestPlateId = findBestPlateForPoint(avgX, avgZ);
          onMoveStlToPlateRef.current?.(
            droppedIds.length === 1 ? droppedIds[0] : droppedIds,
            bestPlateId,
          );
        }
        renderOnce();
        return;
      }

      if (e.target !== renderer.domElement) return;
      if (e.button !== 0) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      if (!stlGroup.visible) return;
      setPointerFromEvent(e);
      raycaster.setFromCamera(pointer, camera);
      // Check flat 3D PartPlate right-edge quick-action icons FIRST (matches BambuStudio / ElegooSlicer / Anycubic Slicer Next)
      const iconHits = raycaster.intersectObjects(plateActionMeshesRef.current, false);
      if (iconHits.length > 0) {
        const hitObj = iconHits[0].object;
        const pid = String(hitObj.userData.plateId ?? '');
        const action = hitObj.userData.plateAction as PlateIconKind | undefined;
        const isDisabled = Boolean(hitObj.userData.disabled);
        if (pid && action && !isDisabled) {
          onSelectPlateRef.current?.(pid);
          onPlateQuickActionRef.current?.(pid, action, { x: e.clientX, y: e.clientY });
          return;
        }
      }

      const hits = raycaster.intersectObjects(stlGroup.children, false);

      const curTool = gizmoToolRef.current;
      // Interactive Measure Tool (2-point 3D caliper)
      if (curTool === 'measure' && hits.length > 0 && overlayGroupRef.current) {
        const pt = hits[0].point.clone();
        const pts = measurePtsRef.current;
        if (pts.length >= 2) {
          pts.length = 0;
          while (overlayGroupRef.current.children.length > 0) {
            const ch = overlayGroupRef.current.children[0] as THREE.Mesh | THREE.Line;
            overlayGroupRef.current.remove(ch);
            ch.geometry?.dispose?.();
            if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
            else ch.material?.dispose?.();
          }
        }
        pts.push(pt);
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(1.4, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
        );
        dot.position.copy(pt);
        overlayGroupRef.current.add(dot);

        if (pts.length === 2) {
          const lineGeo = new THREE.BufferGeometry().setFromPoints([pts[0], pts[1]]);
          overlayGroupRef.current.add(
            new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x22d3ee })),
          );
          const off = plateOffsetsRef.current.get(activePlateIdRef.current) ?? { x: 0, z: 0 };
          const dx = Math.abs(pts[1].x - pts[0].x);
          const dy = Math.abs(pts[1].z - pts[0].z);
          const dz = Math.abs(pts[1].y - pts[0].y);
          const distMm = pts[0].distanceTo(pts[1]);
          onMeasureRef.current?.({
            p1: [+(pts[0].x - off.x).toFixed(1), +(-(pts[0].z - off.z)).toFixed(1), +pts[0].y.toFixed(1)],
            p2: [+(pts[1].x - off.x).toFixed(1), +(-(pts[1].z - off.z)).toFixed(1), +pts[1].y.toFixed(1)],
            distMm: +distMm.toFixed(2),
            dx: +dx.toFixed(2),
            dy: +dy.toFixed(2),
            dz: +dz.toFixed(2),
          });
        }
        renderOnce();
        return;
      }

      // Lay on Any Face (`F` tool): check white Convex-Hull Flatten patches FIRST, then fall back to triangle click
      if (curTool === 'lay_face') {
        const fGroup = flattenGroupRef.current;
        if (fGroup && fGroup.children.length > 0) {
          const fHits = raycaster.intersectObjects(fGroup.children, false);
          if (fHits.length > 0) {
            const patchMesh = fHits[0].object as THREE.Mesh;
            const hitId = String(patchMesh.userData.stlId ?? '');
            const localN = patchMesh.userData.localNormal as THREE.Vector3 | undefined;
            const targetMesh = hitId ? meshMapRef.current.get(hitId) : undefined;
            if (hitId && localN && targetMesh) {
              targetMesh.updateMatrixWorld(true);
              const normalMat = new THREE.Matrix3().getNormalMatrix(targetMesh.matrixWorld);
              const worldNormal = localN.clone().applyMatrix3(normalMat).normalize();
              onLayOnFaceRef.current?.(hitId, [worldNormal.x, -worldNormal.z, worldNormal.y]);
              return;
            }
          }
        }
        if (hits.length > 0 && hits[0].face) {
          const mesh = hits[0].object as THREE.Mesh;
          const hitId = String(mesh.userData.stlId ?? '');
          if (hitId) {
            mesh.updateMatrixWorld(true);
            const normalMat = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
            const worldNormal = hits[0].face.normal.clone().applyMatrix3(normalMat).normalize();
            onLayOnFaceRef.current?.(hitId, [worldNormal.x, -worldNormal.z, worldNormal.y]);
          }
          return;
        }
      }

      // GLGizmoBrimEars: click anywhere near model base on bed to drop a circular brim ear disc
      if (curTool === 'brim_ears') {
        if (raycaster.ray.intersectPlane(bedPlane, hitPoint)) {
          const off = plateOffsetsRef.current.get(activePlateIdRef.current) ?? { x: 0, z: 0 };
          onPlaceBrimEarRef.current?.([
            +(hitPoint.x - off.x).toFixed(2),
            +(-(hitPoint.z - off.z)).toFixed(2),
            0,
          ]);
        }
        return;
      }

      // GLGizmoAssembly: pick face point + normal on Object A, then Object B to mate them flush
      if (curTool === 'assemble' && hits.length > 0 && hits[0].face) {
        const mesh = hits[0].object as THREE.Mesh;
        const hitId = String(mesh.userData.stlId ?? '');
        if (hitId) {
          mesh.updateMatrixWorld(true);
          const normalMat = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
          const worldNormal = hits[0].face.normal.clone().applyMatrix3(normalMat).normalize();
          const off = plateOffsetsRef.current.get(activePlateIdRef.current) ?? { x: 0, z: 0 };
          const pt = hits[0].point;
          onAssemblePickRef.current?.({
            stlId: hitId,
            point: [+(pt.x - off.x).toFixed(2), +(-(pt.z - off.z)).toFixed(2), +pt.y.toFixed(2)],
            normal: [worldNormal.x, -worldNormal.z, worldNormal.y],
          });
        }
        return;
      }

      // Interactive Support / Seam Painting fallback point notification
      if ((curTool === 'paint_support' || curTool === 'paint_seam') && hits.length > 0) {
        const pt = hits[0].point.clone();
        onPaintRef.current?.(curTool === 'paint_support' ? 'support' : 'seam', [
          +pt.x.toFixed(1),
          +(-pt.z).toFixed(1),
          +pt.y.toFixed(1),
        ]);
        return;
      }

      if (hits.length > 0) {
        const mesh = hits[0].object as THREE.Mesh;
        const hitId = String(mesh.userData.stlId ?? '');
        if (hitId) {
          const additive = e.ctrlKey || e.metaKey || e.shiftKey;
          onSelectRef.current(hitId, { additive });
          emitTransform(mesh, true);
        }
      } else if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
        // Check if user clicked on another build plate in the 3D multi-plate grid
        const plateHits = raycaster.intersectObjects(plateHitMeshesRef.current, false);
        if (plateHits.length > 0) {
          const pid = String(plateHits[0].object.userData.plateId ?? '');
          if (pid) onSelectPlateRef.current?.(pid);
        }
        onSelectRef.current(null);
      }
    };
    let focusAnimRaf: number | null = null;
    const cancelFocusAnim = () => {
      if (focusAnimRaf !== null) {
        cancelAnimationFrame(focusAnimRaf);
        focusAnimRaf = null;
      }
    };
    const animateCameraFocus = (targetPt: THREE.Vector3) => {
      cancelFocusAnim();
      const startTarget = orbit.target.clone();
      const startPos = camera.position.clone();
      const viewDir = startPos.clone().sub(startTarget);
      const curDist = viewDir.length();
      if (curDist < 1e-3) return;
      viewDir.normalize();
      const endDist = Math.max(24, Math.min(curDist, Math.max(55, curDist * 0.55)));
      const endPos = targetPt.clone().addScaledVector(viewDir, endDist);
      const t0 = performance.now();
      const DURATION = 220;

      const step = (now: number) => {
        const raw = Math.min(1, (now - t0) / DURATION);
        const ease = 1 - (1 - raw) ** 3;
        orbit.target.lerpVectors(startTarget, targetPt, ease);
        camera.position.lerpVectors(startPos, endPos, ease);
        orbit.update();
        syncPlateUndersideVisibility();
        renderer.render(scene, camera);
        if (raw < 1) {
          focusAnimRaf = requestAnimationFrame(step);
        } else {
          focusAnimRaf = null;
        }
      };
      focusAnimRaf = requestAnimationFrame(step);
    };

    // Double-click any part of the STL or G-code Preview to center & zoom orbit pivot right onto that spot!
    const onDoubleClick = (e: MouseEvent) => {
      if (
        gizmoToolRef.current === 'measure' ||
        gizmoToolRef.current === 'lay_face' ||
        gizmoToolRef.current === 'paint_color' ||
        gizmoToolRef.current === 'paint_support' ||
        gizmoToolRef.current === 'paint_seam'
      ) {
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      raycaster.params.Line.threshold = 2.0;

      let hitPt: THREE.Vector3 | null = null;
      if (gcodeGroup.visible && gcodeCacheRef.current?.renderObj) {
        const gHits = raycaster.intersectObject(gcodeCacheRef.current.renderObj, false);
        if (gHits.length > 0) hitPt = gHits[0].point.clone();
      } else if (stlGroup.visible) {
        const sHits = raycaster.intersectObjects(stlGroup.children, false);
        if (sHits.length > 0) hitPt = sHits[0].point.clone();
      }
      if (!hitPt) {
        const plateHits = raycaster.intersectObjects(plateHitMeshesRef.current, false);
        if (plateHits.length > 0) hitPt = plateHits[0].point.clone();
      }
      if (hitPt) animateCameraFocus(hitPt);
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      if (modeRef.current !== 'prepare' || !stlGroup.visible) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(stlGroup.children, false);
      const hitId = hits.length > 0 ? String(hits[0].object.userData.stlId ?? '') || null : null;
      if (hitId && !selectedIdsRef.current.includes(hitId)) {
        onSelectRef.current(hitId);
      }
      onContextMenuRequestRef.current?.({
        clientX: e.clientX,
        clientY: e.clientY,
        stlId: hitId,
      });
    };

    const onPointerLeave = () => {
      if (lastHoveredPlateIconKeyRef.current !== '') {
        lastHoveredPlateIconKeyRef.current = '';
        onPlateIconHoverRef.current?.(null);
      }
      renderer.domElement.style.cursor = '';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderOnce();
    });
    ro.observe(container);
    renderOnce();

    onRegisterThumbnailCapture?.(() => {
      try {
        renderer.render(scene, camera);
        const src = renderer.domElement;
        if (!src || src.width === 0 || src.height === 0) return null;
        const size = 260;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const ctx = off.getContext('2d');
        if (!ctx) return null;
        const side = Math.min(src.width, src.height);
        const sx = Math.floor((src.width - side) / 2);
        const sy = Math.floor((src.height - side) / 2);
        ctx.fillStyle = '#1a1d23';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(src, sx, sy, side, side, 0, 0, size, size);
        const dataUrl = off.toDataURL('image/png');
        return dataUrl.replace(/^data:image\/png;base64,/, '');
      } catch {
        return null;
      }
    });

    return () => {
      onRegisterThumbnailCapture?.(null);
      themeObserver.disconnect();
      ro.disconnect();
      cancelFocusAnim();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      for (const d of disposables) d.dispose();
      orbit.dispose();
      transform.dispose();
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (transformRafRef.current !== null) {
        cancelAnimationFrame(transformRafRef.current);
        transformRafRef.current = null;
      }
      renderer.dispose();
      meshMapRef.current.clear();
      bedGroupRef.current = null;
      groupRef.current = null;
      gcodeGroupRef.current = null;
      gcodeCacheRef.current = null;
      travelGroupRef.current = null;
      renderOnceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 1B. Rebuild ONLY the 3D PEI Build Plates when plates / activePlate / printer changes (keeps WebGL context & STL meshes intact!)
  useEffect(() => {
    const bedGroup = bedGroupRef.current;
    if (!bedGroup) return;

    let disposed = false;
    while (bedGroup.children.length > 0) {
      bedGroup.remove(bedGroup.children[0]);
    }
    plateHitMeshesRef.current = [];
    plateActionMeshesRef.current = [];
    const isDarkTheme = document.documentElement.getAttribute('data-theme') !== 'light';
    plateSurfaceMeshesRef.current = [];

    const bedColorHex =
      bedType === 'Cool Plate'
        ? 0x3f4e5c
        : bedType === 'SuperTack Plate'
          ? 0x1e2c3d
          : bedType === 'High Temp Plate'
            ? 0x262930
            : bedType === 'Engineering Plate'
              ? 0x323741
              : 0x2c3037;
    const activePeiMaterial = new THREE.MeshStandardMaterial({
      color: bedColorHex,
      roughness: bedType === 'High Temp Plate' || bedType === 'Cool Plate' ? 0.42 : 0.78,
      metalness: bedType === 'Engineering Plate' ? 0.32 : 0.22,
    });
    const inactivePeiMaterial = new THREE.MeshStandardMaterial({
      color: 0x454b56,
      roughness: 0.88,
      metalness: 0.08,
      transparent: true,
      opacity: 0.36,
    });

    const bedDisposables: Array<{ dispose: () => void }> = [];
    const plateAccent = isBambu
      ? '#00AE42'
      : isAnycubic
        ? '#1677ff'
        : isFlashForge
          ? '#0ea5e9'
          : '#F1754E';
    const bambuTintHex =
      bedType === 'Cool Plate'
        ? 0xdbeafe
        : bedType === 'SuperTack Plate'
          ? 0x93c5fd
          : bedType === 'High Temp Plate'
            ? 0xd1d5db
            : bedType === 'Engineering Plate'
              ? 0xb8c2cc
              : 0xffffff;
    const bambuPeiMaterial = isBambu
      ? new THREE.MeshStandardMaterial({
          color: bambuTintHex,
          map: getBambuTexturedPeiGrain(),
          roughness: bedType === 'High Temp Plate' || bedType === 'Cool Plate' ? 0.36 : 0.72,
          metalness: 0.24,
        })
      : null;

    // Keep Cut Plane sized to the active build volume
    if (cutPlaneRef.current) {
      cutPlaneRef.current.geometry.dispose();
      cutPlaneRef.current.geometry = new THREE.PlaneGeometry(buildVolume.x * 0.96, buildVolume.y * 0.96);
    }

    plates.forEach((pl, idx) => {
      const off = plateOffsets.get(pl.id) ?? { x: 0, z: 0, index: idx + 1 };
      const isAct = pl.id === activePlateId;
      const pGroup = new THREE.Group();
      pGroup.position.set(off.x, 0, off.z);
      bedGroup.add(pGroup);

      const hitGeo = new THREE.PlaneGeometry(buildVolume.x + 12, buildVolume.y + 12);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.rotation.x = -Math.PI / 2;
      hitMesh.position.y = 0.01;
      hitMesh.userData.plateId = pl.id;
      pGroup.add(hitMesh);
      plateHitMeshesRef.current.push(hitMesh);
      bedDisposables.push(hitGeo, hitMat);

      const grid = createBedGridLines(buildVolume.x, buildVolume.y);
      if (!isAct) {
        (grid.material as THREE.LineBasicMaterial).transparent = true;
        (grid.material as THREE.LineBasicMaterial).opacity = 0.35;
      }
      pGroup.add(grid);
      bedDisposables.push(grid.geometry, grid.material as THREE.Material);

      const outlineBox = new THREE.BoxGeometry(buildVolume.x, 0.2, buildVolume.y);
      const outlineGeo = new THREE.EdgesGeometry(outlineBox);
      outlineBox.dispose();
      const outlineMat = new THREE.LineBasicMaterial({
        color: isAct
          ? isBambu
            ? 0x00ae42
            : isAnycubic
              ? 0x1677ff
              : isFlashForge
                ? 0x0ea5e9
                : 0xf1754e
          : 0x64748b,
        transparent: true,
        opacity: isAct ? 0.9 : 0.35,
      });
      const outline = new THREE.LineSegments(outlineGeo, outlineMat);
      outline.position.y = 0.04;
      pGroup.add(outline);
      bedDisposables.push(outlineGeo, outlineMat);

      if (!isAct) {
        const ghostGeo = new THREE.BoxGeometry(buildVolume.x + 6, 1.0, buildVolume.y + 6);
        const ghostMesh = new THREE.Mesh(ghostGeo, inactivePeiMaterial);
        ghostMesh.position.y = -0.55;
        pGroup.add(ghostMesh);
        plateSurfaceMeshesRef.current.push(ghostMesh);
        bedDisposables.push(ghostGeo);
      } else if (isBambu) {
        // ACTIVE BAMBU LAB PLATE (authentic BambuStudio STL geometry + Textured PEI markings from PartPlate.cpp)
        const baseW = bambuPlateVariant === 'a1m' ? 180 : bambuPlateVariant === 'h2d' ? 350 : 256;
        const baseD = bambuPlateVariant === 'a1m' ? 180 : bambuPlateVariant === 'h2d' ? 320 : 256;
        const sx = buildVolume.x / baseW;
        const sz = buildVolume.y / baseD;
        const hw = buildVolume.x / 2;
        const hd = buildVolume.y / 2;

        Promise.all([
          getBambuBuildplateStl(bambuPlateVariant),
          getSvgCanvasTexture('/textures/bambu-bed-pte-left.svg', 128, 1024),
          getSvgCanvasTexture('/textures/bambu-bed-pte-bottom.svg', 1024, 96),
        ])
          .then(([stlBuf, leftTex, bottomTex]) => {
            if (disposed) return;

            if (stlBuf) {
              const geo = buildGeometryFromBinaryStl(stlBuf);
              const stlMesh = new THREE.Mesh(geo, bambuPeiMaterial ?? activePeiMaterial);
              stlMesh.rotation.x = -Math.PI / 2;
              stlMesh.scale.set(sx, sz, 2.5);
              // Official BambuStudio STL origin is front-left (0,0); shift to Three.js centered plate (-hw, +hd)
              stlMesh.position.set(-hw, -0.02, hd);
              pGroup.add(stlMesh);
              plateSurfaceMeshesRef.current.push(stlMesh);
              // Note: geo is WeakMap-cached for session reuse (0 re-parse/GPU re-upload on plate switch)
            } else {
              const slabGeo = new THREE.BoxGeometry(buildVolume.x + 4, 1.2, buildVolume.y + 18);
              const slab = new THREE.Mesh(slabGeo, bambuPeiMaterial ?? activePeiMaterial);
              slab.position.set(0, -0.62, 0);
              pGroup.add(slab);
              plateSurfaceMeshesRef.current.push(slab);
              bedDisposables.push(slabGeo);
            }

            // Left-edge vertical "Bambu Textured PEI Plate" SVG (PartPlate.cpp: x=10, y=52, w=8.393, h=192 on 256×256)
            const xRate = buildVolume.x / 256;
            const yRate = buildVolume.y / 256;
            if (leftTex) {
              const lw = 8.393 * xRate;
              const lh = 192 * yRate;
              const lx = bambuPlateVariant === 'a1m' ? 10 : 10 * xRate;
              const ly = bambuPlateVariant === 'a1m' ? 35 : 52 * yRate;
              const leftGeo = new THREE.PlaneGeometry(lw, lh);
              const leftMat = new THREE.MeshBasicMaterial({
                map: leftTex,
                transparent: true,
                depthWrite: false,
                opacity: 0.92,
              });
              const leftMesh = new THREE.Mesh(leftGeo, leftMat);
              leftMesh.rotation.x = -Math.PI / 2;
              leftMesh.position.set(-hw + lx + lw / 2, 0.05, hd - (ly + lh / 2));
              pGroup.add(leftMesh);
              plateSurfaceMeshesRef.current.push(leftMesh);
              bedDisposables.push(leftGeo, leftMat);
            }

            // Front grip tab "Bambu Logo + PLA/ABS/PETG + Hot Surface" SVG (PartPlate.cpp: x=74, y=-10, w=148, h=12)
            if (bottomTex) {
              const bw = 148 * xRate;
              const bh = 12 * yRate;
              const bx = 74 * xRate;
              const by = -10 * yRate;
              const bottomGeo = new THREE.PlaneGeometry(bw, bh);
              const bottomMat = new THREE.MeshBasicMaterial({
                map: bottomTex,
                transparent: true,
                depthWrite: false,
                opacity: 0.94,
              });
              const bottomMesh = new THREE.Mesh(bottomGeo, bottomMat);
              bottomMesh.rotation.x = -Math.PI / 2;
              bottomMesh.position.set(-hw + bx + bw / 2, 0.05, hd - (by + bh / 2));
              pGroup.add(bottomMesh);
              plateSurfaceMeshesRef.current.push(bottomMesh);
              bedDisposables.push(bottomGeo, bottomMat);
            }

            // Authentic Bambu model-specific zones:
            // - A1: rear-right head_wrap_detect_zone (226..256, 224..256) subtle keep-clear hint
            // - P1/X1: front-left filament-cutter bed_exclude_area (0..18, 0..28)
            const isCoreXyBambu =
              bambuModelLower.includes('p1') ||
              bambuModelLower.includes('p2') ||
              bambuModelLower.includes('x1');
            if (isCoreXyBambu) {
              const exGeo = new THREE.PlaneGeometry(18 * xRate, 28 * yRate);
              const exMat = new THREE.MeshBasicMaterial({
                color: 0x94a3b8,
                transparent: true,
                opacity: 0.22,
                depthWrite: false,
              });
              const exMesh = new THREE.Mesh(exGeo, exMat);
              exMesh.rotation.x = -Math.PI / 2;
              exMesh.position.set(-hw + 9 * xRate, 0.045, hd - 14 * yRate);
              pGroup.add(exMesh);
              plateSurfaceMeshesRef.current.push(exMesh);
              bedDisposables.push(exGeo, exMat);
            } else if (bambuPlateVariant === 'x1') {
              // Bambu A1 rear-right nozzle wrap detect corner (226..256, 224..256)
              const wzGeo = new THREE.PlaneGeometry(30 * xRate, 32 * yRate);
              const wzEdges = new THREE.EdgesGeometry(wzGeo);
              wzGeo.dispose();
              const wzMat = new THREE.LineBasicMaterial({
                color: 0x00ae42,
                transparent: true,
                opacity: 0.35,
              });
              const wzLine = new THREE.LineSegments(wzEdges, wzMat);
              wzLine.rotation.x = -Math.PI / 2;
              wzLine.position.set(-hw + 241 * xRate, 0.045, hd - 240 * yRate);
              pGroup.add(wzLine);
              bedDisposables.push(wzEdges, wzMat);
            }

            renderOnceRef.current?.();
          })
          .catch(() => {
            if (!disposed) renderOnceRef.current?.();
          });
      } else if (isFlashForge) {
        // ACTIVE FLASHFORGE CREATOR 5 PRO / AD5M PLATE (genuine Orca-Flashforge STL + PEI texture)
        Promise.all([getFlashForgeBuildplateStl(), getFlashForgeBuildplateTexture()])
          .then(([stlBuf, tex]) => {
            if (disposed) return;
            const sx = buildVolume.x / 220;
            const sz = buildVolume.y / 220;

            if (stlBuf) {
              const geo = buildGeometryFromBinaryStl(stlBuf);
              const stlMesh = new THREE.Mesh(geo, activePeiMaterial);
              stlMesh.rotation.x = -Math.PI / 2;
              stlMesh.scale.set(sx, sz, 1);
              stlMesh.position.y = -0.02;
              pGroup.add(stlMesh);
              plateSurfaceMeshesRef.current.push(stlMesh);
              // Note: geo is WeakMap-cached for session reuse (0 re-parse/GPU re-upload on plate switch)
            } else {
              const slabGeo = new THREE.BoxGeometry(buildVolume.x + 8, 1.4, buildVolume.y + 12);
              const slab = new THREE.Mesh(slabGeo, activePeiMaterial);
              slab.position.set(0, -0.72, 2);
              pGroup.add(slab);
              plateSurfaceMeshesRef.current.push(slab);
              bedDisposables.push(slabGeo);
            }

            if (tex) {
              const decalGeo = new THREE.PlaneGeometry(buildVolume.x, buildVolume.y);
              const decalMat = new THREE.MeshBasicMaterial({
                map: tex,
                transparent: true,
                depthWrite: false,
                opacity: 0.92,
              });
              const decalMesh = new THREE.Mesh(decalGeo, decalMat);
              decalMesh.rotation.x = -Math.PI / 2;
              decalMesh.position.set(0, 0.05, 0);
              pGroup.add(decalMesh);
              plateSurfaceMeshesRef.current.push(decalMesh);
              bedDisposables.push(decalGeo, decalMat);
            }
            renderOnceRef.current?.();
          })
          .catch(() => {
            if (!disposed) renderOnceRef.current?.();
          });
      } else if (!isAnycubic) {
        // ACTIVE ELEGOO CENTAURI CARBON PLATE (uses session-cached STL & PNG — 0 extra network requests!)
        Promise.all([getElegooBuildplateStl(), getElegooBuildplateTexture()])
          .then(([stlBuf, tex]) => {
            if (disposed) return;
            const sx = buildVolume.x / 256;
            const sz = buildVolume.y / 256;

            if (stlBuf) {
              const geo = buildGeometryFromBinaryStl(stlBuf);
              const stlMesh = new THREE.Mesh(geo, activePeiMaterial);
              stlMesh.rotation.x = -Math.PI / 2;
              stlMesh.scale.set(sx, sz, 2.2);
              stlMesh.position.y = -0.02;
              pGroup.add(stlMesh);
              plateSurfaceMeshesRef.current.push(stlMesh);
              // Note: geo is WeakMap-cached for session reuse (0 re-parse/GPU re-upload on plate switch)
            } else {
              const slabGeo = new THREE.BoxGeometry(buildVolume.x + 4, 1.4, buildVolume.y + 18);
              const slab = new THREE.Mesh(slabGeo, activePeiMaterial);
              slab.position.set(0, -0.72, 4);
              pGroup.add(slab);
              plateSurfaceMeshesRef.current.push(slab);
              bedDisposables.push(slabGeo);
            }

            if (tex) {
              const decalGeo = new THREE.PlaneGeometry(260 * sx, 276.5 * sz);
              const decalMat = new THREE.MeshBasicMaterial({
                map: tex,
                transparent: true,
                depthWrite: false,
              });
              const decalMesh = new THREE.Mesh(decalGeo, decalMat);
              decalMesh.rotation.x = -Math.PI / 2;
              decalMesh.position.set(0, 0.05, 2.5 * sz);
              pGroup.add(decalMesh);
              plateSurfaceMeshesRef.current.push(decalMesh);
              bedDisposables.push(decalGeo, decalMat); // Note: cached tex stays alive for session
            }
            renderOnceRef.current?.();
          })
          .catch(() => {
            if (!disposed) renderOnceRef.current?.();
          });
      } else {
        // ACTIVE ANYCUBIC KOBRA X PLATE (genuine Anycubic Slicer Next STL + SVG markings)
        Promise.all([getAnycubicKobraXBuildplateStl(), getAnycubicKobraXBuildplateTexture()])
          .then(([stlBuf, tex]) => {
            if (disposed) return;
            const sx = buildVolume.x / 260;
            const sz = buildVolume.y / 260;

            if (stlBuf) {
              const geo = buildGeometryFromBinaryStl(stlBuf);
              const stlMesh = new THREE.Mesh(geo, activePeiMaterial);
              stlMesh.rotation.x = -Math.PI / 2;
              stlMesh.scale.set(sx, sz, 2.0);
              stlMesh.position.y = -0.02;
              pGroup.add(stlMesh);
              plateSurfaceMeshesRef.current.push(stlMesh);
              // Note: geo is WeakMap-cached for session reuse (0 re-parse/GPU re-upload on plate switch)
            } else {
              const mainSlabGeo = new THREE.BoxGeometry(buildVolume.x + 8, 1.4, buildVolume.y + 8);
              const mainSlab = new THREE.Mesh(mainSlabGeo, activePeiMaterial);
              mainSlab.position.set(0, -0.72, 0);
              pGroup.add(mainSlab);
              plateSurfaceMeshesRef.current.push(mainSlab);
              bedDisposables.push(mainSlabGeo);
            }

            if (tex) {
              // Official Kobra X SVG aspect 749x783 matches STL bounds [-132..132] x [-142..134] (264x276, center Z +4mm)
              const decalGeo = new THREE.PlaneGeometry(264 * sx, 276 * sz);
              const decalMat = new THREE.MeshBasicMaterial({
                map: tex,
                transparent: true,
                depthWrite: false,
                opacity: 0.94,
              });
              const decalMesh = new THREE.Mesh(decalGeo, decalMat);
              decalMesh.rotation.x = -Math.PI / 2;
              decalMesh.position.set(0, 0.05, 4 * sz);
              pGroup.add(decalMesh);
              plateSurfaceMeshesRef.current.push(decalMesh);
              bedDisposables.push(decalGeo, decalMat);
            } else {
              const kobraTex = createKobraXFrontDecal();
              const kobraDecalGeo = new THREE.PlaneGeometry(66, 16.5);
              const kobraDecalMat = new THREE.MeshBasicMaterial({
                map: kobraTex,
                transparent: true,
                depthWrite: false,
              });
              const kobraDecal = new THREE.Mesh(kobraDecalGeo, kobraDecalMat);
              kobraDecal.rotation.x = -Math.PI / 2;
              kobraDecal.position.set(buildVolume.x / 2 - 42, 0.05, buildVolume.y / 2 - 8);
              pGroup.add(kobraDecal);
              plateSurfaceMeshesRef.current.push(kobraDecal);
              bedDisposables.push(kobraTex, kobraDecalGeo, kobraDecalMat);
            }
            renderOnceRef.current?.();
          })
          .catch(() => {
            if (!disposed) renderOnceRef.current?.();
          });
      }

      if (isAct || idx === 0) {
        const axes = new THREE.AxesHelper(24);
        axes.position.set(-buildVolume.x / 2, 0.12, buildVolume.y / 2);
        pGroup.add(axes);
      }

      const plateNumLabel = createCanvasPlaneLabel(
        String(off.index).padStart(2, '0'),
        plateAccent,
        40,
        14,
        110,
      );
      plateNumLabel.position.set(buildVolume.x / 2 + 26, 0.08, buildVolume.y / 2 - 4);
      pGroup.add(plateNumLabel);
      const numMat = plateNumLabel.material as THREE.MeshBasicMaterial;
      bedDisposables.push(plateNumLabel.geometry, numMat);
      if (numMat.map) bedDisposables.push(numMat.map);

      const plateTitleLabel = createCanvasPlaneLabel(pl.name, plateAccent, 76, 16, 86);
      plateTitleLabel.position.set(-buildVolume.x / 2 + 38, 0.08, -buildVolume.y / 2 - 14);
      pGroup.add(plateTitleLabel);
      const titleMat = plateTitleLabel.material as THREE.MeshBasicMaterial;
      bedDisposables.push(plateTitleLabel.geometry, titleMat);
      if (titleMat.map) bedDisposables.push(titleMat.map);

      // 6 Flat 3D PartPlate Quick-Action Icons lying directly on the bed plane along the right edge of EACH plate
      // (1:1 with BambuStudio / ElegooSlicer / Anycubic Slicer Next PartPlate.cpp)
      const isLocked = Boolean(lockedPlateIds?.[pl.id]);
      const iconSize = Math.max(15, Math.min(22, buildVolume.y * 0.078));
      const iconStep = iconSize * 1.22;
      const iconX = buildVolume.x / 2 + iconSize * 0.88;
      const iconStartZ = -buildVolume.y / 2 + iconSize * 0.55;
      const iconKinds: PlateIconKind[] = ['delete', 'orient', 'arrange', 'lock', 'settings', 'move_front'];
      iconKinds.forEach((kind, i) => {
        const disabled =
          (kind === 'delete' && (plates.length <= 1 || isLocked)) ||
          (kind === 'move_front' && (idx === 0 || plates.length <= 1)) ||
          ((kind === 'orient' || kind === 'arrange') && isLocked);
        const tex = createPlateActionIconTexture(kind, {
          active: kind === 'lock' && isLocked,
          disabled,
          darkTheme: isDarkTheme,
        });
        const iconGeo = new THREE.PlaneGeometry(iconSize, iconSize);
        const iconMat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          opacity: isAct ? 0.96 : 0.72,
        });
        const iconMesh = new THREE.Mesh(iconGeo, iconMat);
        iconMesh.rotation.x = -Math.PI / 2;
        iconMesh.position.set(iconX, 0.1, iconStartZ + i * iconStep);
        iconMesh.userData = { plateId: pl.id, plateAction: kind, disabled };
        pGroup.add(iconMesh);
        plateActionMeshesRef.current.push(iconMesh);
        bedDisposables.push(tex, iconGeo, iconMat);
      });
    });

    renderOnceRef.current?.();

    return () => {
      disposed = true;
      activePeiMaterial.dispose();
      inactivePeiMaterial.dispose();
      bambuPeiMaterial?.dispose();
      for (const d of bedDisposables) d.dispose();
    };
  }, [
    buildVolume.x,
    buildVolume.y,
    buildVolume.z,
    isAnycubic,
    isBambu,
    isFlashForge,
    bambuPlateVariant,
    bambuModelLower,
    bedType,
    platesSig,
    activePlateId,
    lockedSig,
  ]);

  // 2. Camera Presets (Iso / Top / Bottom / Front / Back / Left / Right / Side) — ALWAYS centered on active plate!
  useEffect(() => {
    const cam = cameraRef.current;
    const orbit = orbitRef.current;
    if (!cam || !orbit) return;
    const off = plateOffsetsRef.current.get(activePlateIdRef.current) ?? { x: 0, z: 0 };
    const maxDim = Math.max(buildVolume.x, buildVolume.y, buildVolume.z);
    const targetY = Math.min(25, buildVolume.z * 0.1);
    if (cameraPreset.view === 'top') {
      cam.position.set(off.x, maxDim * 1.55, off.z + 0.01);
      orbit.target.set(off.x, 0, off.z);
    } else if (cameraPreset.view === 'bottom') {
      cam.position.set(off.x, -maxDim * 1.55, off.z + 0.01);
      orbit.target.set(off.x, 0, off.z);
    } else if (cameraPreset.view === 'front') {
      cam.position.set(off.x, targetY + 15, off.z + maxDim * 1.45);
      orbit.target.set(off.x, targetY, off.z);
    } else if (cameraPreset.view === 'back') {
      cam.position.set(off.x, targetY + 15, off.z - maxDim * 1.45);
      orbit.target.set(off.x, targetY, off.z);
    } else if (cameraPreset.view === 'left') {
      cam.position.set(off.x - maxDim * 1.45, targetY + 15, off.z);
      orbit.target.set(off.x, targetY, off.z);
    } else if (cameraPreset.view === 'right' || cameraPreset.view === 'side') {
      cam.position.set(off.x + maxDim * 1.45, targetY + 15, off.z);
      orbit.target.set(off.x, targetY, off.z);
    } else {
      cam.position.set(off.x + maxDim * 0.45, maxDim * 1.15, off.z + maxDim * 1.05);
      orbit.target.set(off.x, targetY, off.z);
    }
    orbit.update();
    renderOnceRef.current?.();
  }, [cameraPreset, buildVolume.x, buildVolume.y, buildVolume.z]);

  // 2B. Keep orbit pivot locked to the center of the active build plate whenever switching plates!
  useEffect(() => {
    const cam = cameraRef.current;
    const orbit = orbitRef.current;
    if (!cam || !orbit) return;
    const off = plateOffsetsRef.current.get(activePlateId) ?? { x: 0, z: 0 };
    const dx = off.x - orbit.target.x;
    const dz = off.z - orbit.target.z;
    if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01) {
      orbit.target.x = off.x;
      orbit.target.z = off.z;
      cam.position.x += dx;
      cam.position.z += dz;
      orbit.update();
      renderOnceRef.current?.();
    }
  }, [activePlateId, platesSig, buildVolume.x, buildVolume.y]);

  // 3. Sync STL meshes into stlGroup
  useEffect(() => {
    const stlGroup = groupRef.current;
    if (!stlGroup) return;
    const map = meshMapRef.current;
    const validIds = new Set(stlItems.map((i) => i.id));

    for (const [id, mesh] of map.entries()) {
      if (!validIds.has(id)) {
        if (transformRef.current?.object === mesh) transformRef.current.detach();
        stlGroup.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.userData.triCache = undefined;
        mesh.userData.spatialGrid = undefined;
        mesh.userData.flattenPatches = undefined;
        map.delete(id);
      }
    }

    let newlyAdded = false;
    const newlyAddedIds = new Set<string>();
    stlItems.forEach((item) => {
      const existing = map.get(item.id);
      const off = getOwnerPlateOffset(item.id);
      if (existing) {
        existing.userData.role = item.role ?? 'normal';
        // Rebuild geometry in-place when positions buffer was replaced (e.g. Decimate / Mesh ops)
        if (existing.userData.positionsRef !== item.parsed.positions) {
          const newGeo = new THREE.BufferGeometry();
          newGeo.setAttribute('position', new THREE.BufferAttribute(item.parsed.positions, 3));
          const vertCount = item.parsed.positions.length / 3;
          const colorArr = new Float32Array(vertCount * 3).fill(1);
          newGeo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
          newGeo.computeVertexNormals();
          existing.geometry.dispose();
          existing.geometry = newGeo;
          existing.userData.positionsRef = item.parsed.positions;
          // Invalidate geometry-derived caches so paint/raycast/flatten stay 100% accurate after Decimate/Mirror
          existing.userData.triCache = undefined;
          existing.userData.spatialGrid = undefined;
          existing.userData.flattenPatches = undefined;
          existing.userData.colorSig = undefined;
          snapMeshToBed(existing);
        }
        // Shift existing mesh if plate layout offsets changed (e.g. adding Plate 2 splits centered Plate 1 left)
        const prevX = Number(existing.userData.plateOffsetX ?? off.x);
        const prevZ = Number(existing.userData.plateOffsetZ ?? off.z);
        if (Math.abs(off.x - prevX) > 0.01 || Math.abs(off.z - prevZ) > 0.01) {
          existing.position.x += off.x - prevX;
          existing.position.z += off.z - prevZ;
          existing.userData.plateOffsetX = off.x;
          existing.userData.plateOffsetZ = off.z;
        }
        return;
      }
      newlyAdded = true;
      newlyAddedIds.add(item.id);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(item.parsed.positions, 3));
      const vertCount = item.parsed.positions.length / 3;
      const colorArr = new Float32Array(vertCount * 3).fill(1);
      geo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.38,
        metalness: 0.08,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.userData.stlId = item.id;
      mesh.userData.role = item.role ?? 'normal';
      mesh.userData.positionsRef = item.parsed.positions;
      mesh.userData.plateOffsetX = off.x;
      mesh.userData.plateOffsetZ = off.z;
      if (item.initialTransform) {
        const tr = item.initialTransform;
        mesh.position.set(off.x + (tr.posX ?? 0), tr.posZ ?? 0, off.z - (tr.posY ?? 0));
        const degToRad = Math.PI / 180;
        const plateQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
        const stlQ = new THREE.Quaternion().setFromEuler(
          new THREE.Euler((tr.rotX ?? 0) * degToRad, (tr.rotY ?? 0) * degToRad, (tr.rotZ ?? 0) * degToRad, 'XYZ'),
        );
        mesh.quaternion.copy(plateQ.multiply(stlQ));
        mesh.scale.set(
          Math.max(0.05, (tr.scaleX ?? 100) / 100),
          Math.max(0.05, (tr.scaleY ?? 100) / 100),
          Math.max(0.05, (tr.scaleZ ?? 100) / 100),
        );
      }
      stlGroup.add(mesh);
      map.set(item.id, mesh);
      if (item.initialTransform) {
        if ((item.role ?? 'normal') === 'normal') snapMeshToBed(mesh);
        emitTransform(mesh, true);
      }
    });

    // Update per-triangle vertex colors, role transparency (negative/modifier), and painted faces live!
    const tmpColor = new THREE.Color();
    const filColorCache = new Map<number, THREE.Color>();
    let filPaletteSig = '';
    for (const pf of projectFilaments) {
      const hex = pf.colorHex || '#3b82f6';
      filColorCache.set(pf.id, new THREE.Color(hex));
      filPaletteSig += `${pf.id}:${hex}|`;
    }
    const supEnforceCol = new THREE.Color('#22c55e');
    const supBlockCol = new THREE.Color('#ef4444');
    const seamEnforceCol = new THREE.Color('#ffffff');
    const seamBlockCol = new THREE.Color('#f43f5e');
    const fuzzyEnforceCol = new THREE.Color('#a855f7');
    const fuzzyBlockCol = new THREE.Color('#f59e0b');
    const flattenDimCol = new THREE.Color('#262a30');
    const paintOverlayKey =
      gizmoTool === 'paint_support'
        ? 'sup'
        : gizmoTool === 'paint_seam'
          ? 'seam'
          : gizmoTool === 'paint_fuzzy'
            ? 'fuzzy'
            : gizmoTool === 'lay_face' && flattenMode === 'convex_hull'
              ? `lay:${selectedId ?? ''}`
              : 'col';

    stlItems.forEach((item) => {
      const mesh = map.get(item.id);
      if (!mesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const role = item.role ?? 'normal';
      const wantTransparent = role === 'negative' || role === 'modifier';
      if (mat.transparent !== wantTransparent) {
        mat.transparent = wantTransparent;
        mat.opacity = wantTransparent ? 0.44 : 1;
        mat.depthWrite = !wantTransparent;
        mat.needsUpdate = true;
      }

      const vlActive =
        varLayerViz && varLayerViz.stlId === item.id && varLayerViz.profile.length >= 2
          ? varLayerViz
          : null;
      const colorSig = `${item.color || '#3b82f6'}|${role}|${paintOverlayKey}|${filPaletteSig}|${vlActive ? `${vlActive.minH}:${vlActive.baseH}:${vlActive.maxH}` : 'no-vl'}`;
      const pc = item.paintColor;
      const ps = item.paintSupport;
      const pm = item.paintSeam;
      const pfz = item.paintFuzzy;
      const lrRef = item.layerRanges;
      const vlProfileRef = vlActive?.profile ?? null;
      // Fast path: live brush stroke already painted exact GPU vertices directly — skip full 350k-tri rebuild!
      const skipKind = mesh.userData.skipNextPaintFlushKind as string | undefined;
      if (skipKind) {
        mesh.userData.skipNextPaintFlushKind = undefined;
        if (
          mesh.userData.colorSig === colorSig &&
          mesh.userData.layerRangesRef === lrRef &&
          mesh.userData.vlProfileRef === vlProfileRef
        ) {
          mesh.userData.paintColorRef = pc;
          mesh.userData.paintSupportRef = ps;
          mesh.userData.paintSeamRef = pm;
          mesh.userData.paintFuzzyRef = pfz;
          return;
        }
      }
      if (
        mesh.userData.colorSig === colorSig &&
        mesh.userData.paintColorRef === pc &&
        mesh.userData.paintSupportRef === ps &&
        mesh.userData.paintSeamRef === pm &&
        mesh.userData.paintFuzzyRef === pfz &&
        mesh.userData.layerRangesRef === lrRef &&
        mesh.userData.vlProfileRef === vlProfileRef
      ) {
        return;
      }
      mesh.userData.colorSig = colorSig;
      mesh.userData.paintColorRef = pc;
      mesh.userData.paintSupportRef = ps;
      mesh.userData.paintSeamRef = pm;
      mesh.userData.paintFuzzyRef = pfz;
      mesh.userData.layerRangesRef = lrRef;
      mesh.userData.vlProfileRef = vlProfileRef;

      const isFlattenDimmed =
        gizmoTool === 'lay_face' && flattenMode === 'convex_hull' && item.id === selectedId;
      if (role === 'negative') {
        tmpColor.set('#ef4444');
      } else if (role === 'modifier') {
        tmpColor.set('#f59e0b');
      } else if (isFlattenDimmed) {
        tmpColor.copy(flattenDimCol);
      } else {
        tmpColor.set(item.color || '#3b82f6');
      }

      const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      const posArr = posAttr?.array as Float32Array | undefined;
      const colorAttr = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (!colorAttr) return;
      const arr = colorAttr.array as Float32Array;
      const triCount = Math.floor(colorAttr.count / 3);
      const layerRanges = lrRef?.filter((lr) => lr.extruder && lr.extruder > 0) ?? [];
      const showSupOverlay = gizmoTool === 'paint_support';
      const showSeamOverlay = gizmoTool === 'paint_seam';
      const showFuzzyOverlay = gizmoTool === 'paint_fuzzy';
      const vlScaleZ = Math.max(0.05, mesh.scale.z || 1);

      for (let t = 0; t < triCount; t++) {
        if (vlActive && role === 'normal' && posArr) {
          const zBase = t * 9;
          const avgZ = ((posArr[zBase + 2] + posArr[zBase + 5] + posArr[zBase + 8]) / 3) * vlScaleZ;
          const h = sampleLayerHeightAtZ(vlActive.profile, avgZ, vlActive.baseH);
          const [vr, vg, vb] = layerHeightToRgb(h, vlActive.minH, vlActive.baseH, vlActive.maxH);
          const b = t * 9;
          arr[b] = vr;
          arr[b + 1] = vg;
          arr[b + 2] = vb;
          arr[b + 3] = vr;
          arr[b + 4] = vg;
          arr[b + 5] = vb;
          arr[b + 6] = vr;
          arr[b + 7] = vg;
          arr[b + 8] = vb;
          continue;
        }
        let col = tmpColor;
        if (role === 'normal' && !isFlattenDimmed) {
          if (showSupOverlay && ps?.[t]) {
            col = ps[t] === 1 ? supEnforceCol : supBlockCol;
          } else if (showSeamOverlay && pm?.[t]) {
            col = pm[t] === 1 ? seamEnforceCol : seamBlockCol;
          } else if (showFuzzyOverlay && pfz?.[t]) {
            col = pfz[t] === 1 ? fuzzyEnforceCol : fuzzyBlockCol;
          } else if (pc?.[t]) {
            col = filColorCache.get(pc[t]) ?? tmpColor;
          } else if (layerRanges.length > 0 && posArr) {
            const zBase = t * 9;
            const avgZ = (posArr[zBase + 2] + posArr[zBase + 5] + posArr[zBase + 8]) / 3;
            for (const lr of layerRanges) {
              if (avgZ >= lr.minZ - 0.05 && avgZ <= lr.maxZ + 0.05 && lr.extruder) {
                col = filColorCache.get(lr.extruder) ?? tmpColor;
                break;
              }
            }
          }
        }
        const b = t * 9;
        arr[b] = col.r;
        arr[b + 1] = col.g;
        arr[b + 2] = col.b;
        arr[b + 3] = col.r;
        arr[b + 4] = col.g;
        arr[b + 5] = col.b;
        arr[b + 6] = col.r;
        arr[b + 7] = col.g;
        arr[b + 8] = col.b;
      }
      colorAttr.needsUpdate = true;
    });

    if (newlyAdded) {
      const gap = 18;
      plates.forEach((pl) => {
        const off = plateOffsets.get(pl.id) ?? { x: 0, z: 0 };
        const unplacedNew = stlItems.filter(
          (it) => pl.stlIds.includes(it.id) && newlyAddedIds.has(it.id) && !it.initialTransform,
        );
        if (unplacedNew.length === 0) return;
        const allOnPlate = stlItems.filter((it) => pl.stlIds.includes(it.id));
        if (unplacedNew.length === allOnPlate.length) {
          const totalW =
            allOnPlate.reduce((acc, it) => acc + it.parsed.sizeMm.x, 0) +
            Math.max(0, allOnPlate.length - 1) * gap;
          let cursorX = off.x - totalW / 2;
          allOnPlate.forEach((item) => {
            const mesh = map.get(item.id);
            if (mesh) {
              mesh.position.set(cursorX + item.parsed.sizeMm.x / 2, 0, off.z);
              snapMeshToBed(mesh);
              emitTransform(mesh, true);
              cursorX += item.parsed.sizeMm.x + gap;
            }
          });
        } else {
          unplacedNew.forEach((item, idx) => {
            const mesh = map.get(item.id);
            if (mesh) {
              mesh.position.set(off.x + (idx + 1) * 28, 0, off.z);
              snapMeshToBed(mesh);
              emitTransform(mesh, true);
            }
          });
        }
      });
    }

    renderOnceRef.current?.();
  }, [stlItems, platesSig, activePlateId, projectFilaments, gizmoTool, varLayerViz, flattenMode, selectedId]);

  // 3A-bis. GLGizmoFlatten: Build clickable white 3D Convex-Hull patches on the selected model (1:1 with OEM slicers)
  useEffect(() => {
    const fGroup = flattenGroupRef.current;
    if (!fGroup) return;
    hoveredFlattenMeshRef.current = null;
    while (fGroup.children.length > 0) {
      const ch = fGroup.children[0] as THREE.Mesh;
      fGroup.remove(ch);
      ch.geometry?.dispose?.();
      if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
      else ch.material?.dispose?.();
    }

    if (mode !== 'prepare' || gizmoTool !== 'lay_face' || flattenMode !== 'convex_hull' || !selectedId) {
      renderOnceRef.current?.();
      return;
    }

    const item = stlItems.find((s) => s.id === selectedId);
    const targetMesh = meshMapRef.current.get(selectedId);
    if (!item || !targetMesh) {
      renderOnceRef.current?.();
      return;
    }

    let patches = targetMesh.userData.flattenPatches as
      | ReturnType<typeof computeFlattenHullPatches>
      | undefined;
    if (!patches) {
      patches = computeFlattenHullPatches(item.parsed.positions);
      targetMesh.userData.flattenPatches = patches;
    }
    targetMesh.updateMatrixWorld(true);
    fGroup.position.copy(targetMesh.position);
    fGroup.quaternion.copy(targetMesh.quaternion);
    fGroup.scale.copy(targetMesh.scale);

    for (const patch of patches) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(patch.positions, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe8edf2,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const m = new THREE.Mesh(geo, mat);
      m.userData = { stlId: item.id, localNormal: patch.normal };
      fGroup.add(m);
    }

    renderOnceRef.current?.();
  }, [mode, gizmoTool, flattenMode, selectedId, stlItems, externalTransform?.seq, externalTransforms?.seq]);

  // 3B. Multi-Color Prime Tower 3D visualization per plate (Prepare mode — matches OrcaSlicer / Anycubic Slicer Next)
  const primeTowersSig = (primeTowers ?? [])
    .map((pt) => `${pt.plateId}:${pt.widthMm}:${pt.heightMm}:${pt.posX}:${pt.posY}:${pt.filamentColors.join(',')}`)
    .join('|');

  useEffect(() => {
    const ptGroup = primeTowerGroupRef.current;
    if (!ptGroup) return;
    ptHitMeshesRef.current = [];
    const disposeObjectTree = (obj: THREE.Object3D) => {
      for (const ch of obj.children) disposeObjectTree(ch);
      const m = obj as THREE.Mesh | THREE.LineSegments;
      m.geometry?.dispose?.();
      if (Array.isArray(m.material)) {
        for (const mat of m.material) mat.dispose();
      } else m.material?.dispose?.();
    };
    while (ptGroup.children.length > 0) {
      const ch = ptGroup.children[0];
      ptGroup.remove(ch);
      disposeObjectTree(ch);
    }

    if (mode !== 'prepare') {
      renderOnceRef.current?.();
      return;
    }

    const towersToRender =
      primeTowers && primeTowers.length > 0
        ? primeTowers
        : primeTower?.enabled && projectFilaments.length > 1
          ? [
              {
                plateId: activePlateId,
                widthMm: primeTower.widthMm || 35,
                heightMm: 18,
                filamentColors: projectFilaments.slice(0, 4).map((f) => f.colorHex || '#3b82f6'),
                posX: -buildVolume.x / 2 + Math.max(15, Math.min(70, primeTower.widthMm || 35)) / 2 + 12,
                posY: buildVolume.y / 2 - Math.max(15, Math.min(45, Math.round((primeTower.widthMm || 35) * 0.65))) / 2 - 12,
              },
            ]
          : [];

    for (const pt of towersToRender) {
      const off = plateOffsets.get(pt.plateId);
      if (!off) continue;
      const w = Math.max(15, Math.min(70, pt.widthMm || 35));
      const d = Math.max(15, Math.min(45, pt.depthMm ?? Math.round(w * 0.65)));
      const h = Math.max(1.2, Math.min(80, pt.heightMm || 2));
      const colors = pt.filamentColors.length >= 2 ? pt.filamentColors : ['#1e293b', '#f97316'];

      const towerContainer = new THREE.Group();
      towerContainer.position.set(off.x + pt.posX, 0, off.z - pt.posY);

      // Thin base brim / prime skirt collar (matches Anycubic Slicer Next / OrcaSlicer prime tower footprint)
      const brimGeo = new THREE.BoxGeometry(w + 2.5, 0.24, d + 2.5);
      const brimMat = new THREE.MeshStandardMaterial({
        color: colors[0],
        roughness: 0.65,
        metalness: 0.06,
        transparent: true,
        opacity: 0.85,
      });
      const brimMesh = new THREE.Mesh(brimGeo, brimMat);
      brimMesh.position.y = 0.12;
      towerContainer.add(brimMesh);

      // Multi-color front-to-back stripe bands matching active filament colors on this plate
      const bandCount = colors.length;
      const bandD = d / bandCount;
      colors.forEach((hex, idx) => {
        const segGeo = new THREE.BoxGeometry(w, h, bandD);
        const segMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(hex || '#3b82f6'),
          roughness: 0.5,
          metalness: 0.05,
        });
        const segMesh = new THREE.Mesh(segGeo, segMat);
        segMesh.position.set(0, 0.24 + h / 2, -d / 2 + bandD * (idx + 0.5));
        towerContainer.add(segMesh);
      });

      // Subtle outline + invisible hit box for smooth bed dragging
      const outerGeo = new THREE.BoxGeometry(w, h, d);
      const edgeGeo = new THREE.EdgesGeometry(outerGeo);
      const edges = new THREE.LineSegments(
        edgeGeo,
        new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.35 }),
      );
      edges.position.y = 0.24 + h / 2;
      towerContainer.add(edges);

      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(outerGeo, hitMat);
      hitMesh.position.y = 0.24 + h / 2;
      hitMesh.userData.primeTowerPlateId = pt.plateId;
      hitMesh.userData.ptPlateOffX = off.x;
      hitMesh.userData.ptPlateOffZ = off.z;
      hitMesh.userData.ptHalfW = w / 2;
      hitMesh.userData.ptHalfD = d / 2;
      towerContainer.add(hitMesh);
      ptHitMeshesRef.current.push(hitMesh);

      ptGroup.add(towerContainer);
    }
    renderOnceRef.current?.();
  }, [
    mode,
    primeTowersSig,
    primeTower?.enabled,
    primeTower?.widthMm,
    projectFilaments,
    platesSig,
    activePlateId,
    buildVolume.x,
    buildVolume.y,
  ]);

  const applyExternalTransformToMesh = (id: string, tr: ObjectTransform) => {
    const mesh = meshMapRef.current.get(id);
    if (!mesh) return null;
    const off = getOwnerPlateOffset(id);
    const degToRad = Math.PI / 180;
    mesh.position.set(off.x + tr.posX, tr.posZ, off.z - tr.posY);
    mesh.userData.plateOffsetX = off.x;
    mesh.userData.plateOffsetZ = off.z;
    const plateQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const stlQ = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(tr.rotX * degToRad, tr.rotY * degToRad, tr.rotZ * degToRad, 'XYZ'),
    );
    mesh.quaternion.copy(plateQ.multiply(stlQ));
    mesh.scale.set(
      Math.max(0.05, tr.scaleX / 100),
      Math.max(0.05, tr.scaleY / 100),
      Math.max(0.05, tr.scaleZ / 100),
    );
    snapMeshToBed(mesh);
    return mesh;
  };

  // 4. External numeric transform from Object Manipulation HUD (single object)
  useEffect(() => {
    if (!externalTransform) return;
    const mesh = applyExternalTransformToMesh(externalTransform.id, externalTransform.transform);
    if (!mesh) return;
    updateSelectionBracket(mesh);
    renderOnceRef.current?.();
  }, [externalTransform]);

  // 4B. External batch transform from Multi-Object HUD
  useEffect(() => {
    if (!externalTransforms || externalTransforms.items.length === 0) return;
    const updatedMeshes: THREE.Mesh[] = [];
    for (const item of externalTransforms.items) {
      const mesh = applyExternalTransformToMesh(item.id, item.transform);
      if (mesh) updatedMeshes.push(mesh);
    }
    if (updatedMeshes.length > 0) {
      updateSelectionBracket(updatedMeshes);
      const multiPivot = multiPivotRef.current;
      if (multiPivot && transformRef.current?.object === multiPivot) {
        const box = new THREE.Box3();
        for (const m of updatedMeshes) {
          m.updateMatrixWorld(true);
          box.union(new THREE.Box3().setFromObject(m));
        }
        const center = new THREE.Vector3();
        if (!box.isEmpty()) box.getCenter(center);
        multiPivot.position.copy(center);
        multiPivot.quaternion.identity();
        multiPivot.scale.set(1, 1, 1);
        multiPivot.updateMatrixWorld(true);
        multiPivot.userData.snapshot = {
          pivotInitPos: center.clone(),
          items: updatedMeshes.map((m) => ({
            id: String(m.userData.stlId ?? ''),
            mesh: m,
            pos: m.position.clone(),
            quat: m.quaternion.clone(),
            scale: m.scale.clone(),
          })),
        };
      }
      renderOnceRef.current?.();
    }
  }, [externalTransforms]);

  // 5. Auto-Arrange signal (runs strictly once per new arrangeNonce / arrangeSignal so manual moves are never reverted!)
  useEffect(() => {
    const map = meshMapRef.current;
    const hasNewArrangePos =
      arrangePositions &&
      Object.keys(arrangePositions.map).length > 0 &&
      arrangePositions.seq !== lastArrangeNonceRef.current;
    if (hasNewArrangePos && arrangePositions) {
      lastArrangeNonceRef.current = arrangePositions.seq;
      for (const [id, pos] of Object.entries(arrangePositions.map)) {
        const mesh = map.get(id);
        if (mesh) {
          const off = plateOffsetsRef.current.get(activePlateIdRef.current) ?? activeOffset;
          mesh.position.set(off.x + pos.posX, mesh.position.y, off.z - pos.posY);
          snapMeshToBed(mesh);
          emitTransform(mesh, true);
        }
      }
      renderOnceRef.current?.();
      return;
    }
    if (arrangeSignal === 0 || arrangeSignal === lastArrangeSignalRef.current) return;
    lastArrangeSignalRef.current = arrangeSignal;
    const gap = 18;
    plates.forEach((pl) => {
      const off = plateOffsets.get(pl.id) ?? { x: 0, z: 0 };
      const itemsOnPlate = stlItems.filter((it) => pl.stlIds.includes(it.id));
      const totalW =
        itemsOnPlate.reduce((acc, it) => acc + it.parsed.sizeMm.x, 0) +
        Math.max(0, itemsOnPlate.length - 1) * gap;
      let cursorX = off.x - totalW / 2;
      itemsOnPlate.forEach((item) => {
        const mesh = map.get(item.id);
        if (mesh) {
          mesh.position.set(cursorX + item.parsed.sizeMm.x / 2, mesh.position.y, off.z);
          snapMeshToBed(mesh);
          emitTransform(mesh, true);
          cursorX += item.parsed.sizeMm.x + gap;
        }
      });
    });
    renderOnceRef.current?.();
  }, [arrangeSignal, arrangePositions]);

  // 5B. Clean up Measure 3D overlay & dispose GPU memory when leaving Measure mode
  useEffect(() => {
    if (gizmoTool === 'measure') return;
    measurePtsRef.current.length = 0;
    const grp = overlayGroupRef.current;
    if (grp && grp.children.length > 0) {
      while (grp.children.length > 0) {
        const ch = grp.children[0] as THREE.Mesh | THREE.Line;
        grp.remove(ch);
        ch.geometry?.dispose?.();
        if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
        else ch.material?.dispose?.();
      }
      renderOnceRef.current?.();
    }
  }, [gizmoTool]);

  // 6. Lay Flat / Drop to Bed signal
  useEffect(() => {
    if (layFlatSignal === 0 || !selectedId) return;
    const mesh = meshMapRef.current.get(selectedId);
    if (!mesh) return;
    snapMeshToBed(mesh, true);
    emitTransform(mesh, true);
    updateSelectionBracket(mesh);
    renderOnceRef.current?.();
  }, [layFlatSignal, selectedId]);

  // 7. Highlight selection + attach TransformControls (single mesh or multiPivot group)
  useEffect(() => {
    const transform = transformRef.current;
    const multiPivot = multiPivotRef.current;
    const map = meshMapRef.current;
    const selectedSet = new Set(effectiveSelectedIds);

    for (const [id, mesh] of map.entries()) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const isSel = selectedSet.has(id) && mode === 'prepare';
      mat.emissive.setHex(isSel ? 0x1677ff : 0x000000);
      mat.emissiveIntensity = isSel ? 0.3 : 0;
    }

    if (!transform || transform.dragging) {
      renderOnceRef.current?.();
      return;
    }
    const selectedMeshes = effectiveSelectedIds
      .map((id) => map.get(id))
      .filter((m): m is THREE.Mesh => Boolean(m));
    const isTransformTool = gizmoTool === 'translate' || gizmoTool === 'rotate' || gizmoTool === 'scale';
    if (mode === 'prepare' && selectedMeshes.length === 1) {
      const target = selectedMeshes[0];
      updateSelectionBracket(target);
      emitTransform(target);
      if (isTransformTool) {
        transform.setMode(gizmoTool);
        transform.attach(target);
        transform.getHelper().visible = true;
      } else {
        transform.detach();
        transform.getHelper().visible = false;
      }
    } else if (mode === 'prepare' && selectedMeshes.length > 1 && multiPivot) {
      updateSelectionBracket(selectedMeshes);
      if (isTransformTool) {
        const box = new THREE.Box3();
        for (const m of selectedMeshes) {
          m.updateMatrixWorld(true);
          box.union(new THREE.Box3().setFromObject(m));
        }
        const center = new THREE.Vector3();
        if (!box.isEmpty()) box.getCenter(center);
        multiPivot.position.copy(center);
        multiPivot.quaternion.identity();
        multiPivot.scale.set(1, 1, 1);
        multiPivot.updateMatrixWorld(true);
        multiPivot.userData.snapshot = {
          pivotInitPos: center.clone(),
          items: selectedMeshes.map((m) => ({
            id: String(m.userData.stlId ?? ''),
            mesh: m,
            pos: m.position.clone(),
            quat: m.quaternion.clone(),
            scale: m.scale.clone(),
          })),
        };
        transform.setMode(gizmoTool);
        transform.attach(multiPivot);
        transform.getHelper().visible = true;
      } else {
        transform.detach();
        transform.getHelper().visible = false;
      }
    } else {
      updateSelectionBracket(null);
      transform.detach();
      transform.getHelper().visible = false;
    }
    renderOnceRef.current?.();
  }, [selectedIdsSig, selectedId, gizmoTool, mode, stlItems]);

  // 7B. Sync translucent Cut Plane (Z / X / Y) + Live Cyan 3D Joint Preview + Local Region Ring
  useEffect(() => {
    const plane = cutPlaneRef.current;
    const jpGroup = jointPreviewGroupRef.current;
    if (!plane) return;

    // Clear previous cyan joint preview meshes
    if (jpGroup) {
      while (jpGroup.children.length > 0) {
        const ch = jpGroup.children[0] as THREE.Mesh | THREE.Line;
        jpGroup.remove(ch);
        ch.geometry?.dispose?.();
        if (Array.isArray(ch.material)) {
          for (const m of ch.material) m.dispose();
        } else ch.material?.dispose?.();
      }
      jpGroup.visible = false;
    }

    if (mode === 'prepare' && cutPlaneZ !== null && Number.isFinite(cutPlaneZ)) {
      const selMesh = selectedId ? meshMapRef.current.get(selectedId) : null;
      const baseX = selMesh ? selMesh.position.x : activeOffset.x;
      const baseZ = selMesh ? selMesh.position.z : activeOffset.z;
      const selHeight = selMesh ? new THREE.Box3().setFromObject(selMesh).max.y : buildVolume.z * 0.35;

      plane.visible = true;
      if (cutAxis === 'x') {
        plane.rotation.set(0, Math.PI / 2, 0);
        plane.position.set(baseX + cutPlaneZ, Math.max(10, selHeight * 0.5), baseZ);
      } else if (cutAxis === 'y') {
        plane.rotation.set(0, 0, 0);
        plane.position.set(baseX, Math.max(10, selHeight * 0.5), baseZ - cutPlaneZ);
      } else {
        plane.rotation.set(-Math.PI / 2, 0, 0);
        plane.position.set(baseX, Math.max(0.2, cutPlaneZ), baseZ);
      }

      // Render Live Cyan 3D Joint Preview & optional Local Cut Region Ring
      if (jpGroup && jointPreview) {
        jpGroup.visible = true;
        const dir = jointPreview.flip ? -1 : 1;
        const sz = Math.max(2, jointPreview.sizeMm);
        const dp = Math.max(2, jointPreview.depthMm);

        // Position jpGroup at the exact cut-plane center + (offsetU, offsetV)
        if (cutAxis === 'z') {
          jpGroup.position.set(
            baseX + jointPreview.offsetUMm,
            Math.max(0.2, cutPlaneZ),
            baseZ - jointPreview.offsetVMm,
          );
          jpGroup.rotation.set(dir > 0 ? 0 : Math.PI, 0, 0);
        } else if (cutAxis === 'x') {
          jpGroup.position.set(
            baseX + cutPlaneZ,
            Math.max(0.2, selHeight * 0.5 + jointPreview.offsetVMm),
            baseZ - jointPreview.offsetUMm,
          );
          jpGroup.rotation.set(0, 0, dir > 0 ? -Math.PI / 2 : Math.PI / 2);
        } else {
          jpGroup.position.set(
            baseX + jointPreview.offsetUMm,
            Math.max(0.2, selHeight * 0.5 + jointPreview.offsetVMm),
            baseZ - cutPlaneZ,
          );
          jpGroup.rotation.set(dir > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0);
        }

        const cyanMat = new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.65,
          depthTest: false,
        });
        const wireMat = new THREE.LineBasicMaterial({
          color: 0xa5f3fc,
          transparent: true,
          opacity: 0.95,
          depthTest: false,
        });

        let previewGeo: THREE.BufferGeometry | null = null;
        if (jointPreview.type === 'plug' || jointPreview.type === 'dowel') {
          const h = jointPreview.type === 'dowel' ? dp * 2 : dp;
          previewGeo = new THREE.CylinderGeometry(sz / 2, sz / 2, h, 24);
          if (jointPreview.type === 'plug') previewGeo.translate(0, h / 2, 0);
        } else if (jointPreview.type === 'square_key') {
          previewGeo = new THREE.BoxGeometry(sz, dp, sz);
          previewGeo.translate(0, dp / 2, 0);
        } else if (jointPreview.type === 'triangle_key') {
          previewGeo = new THREE.CylinderGeometry(sz * 0.6, sz * 0.62, dp, 3);
          previewGeo.translate(0, dp / 2, 0);
        } else if (jointPreview.type === 'dovetail') {
          previewGeo = new THREE.CylinderGeometry(sz * 0.68, sz * 0.44, dp, 4);
          previewGeo.rotateY(Math.PI / 4);
          previewGeo.translate(0, dp / 2, 0);
        } else if (jointPreview.type === 'ball_socket') {
          const r = sz / 2;
          previewGeo = new THREE.SphereGeometry(r, 20, 16);
          previewGeo.translate(0, Math.max(r * 1.15, dp * 0.75), 0);
        } else if (jointPreview.type === 'hinge') {
          previewGeo = new THREE.CylinderGeometry(sz / 2, sz / 2, Math.max(6, sz * 1.8), 20);
          previewGeo.rotateZ(Math.PI / 2);
          previewGeo.translate(0, sz * 0.38, 0);
        }

        if (previewGeo) {
          const solid = new THREE.Mesh(previewGeo, cyanMat);
          solid.renderOrder = 10;
          jpGroup.add(solid);
          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(previewGeo), wireMat);
          edges.renderOrder = 11;
          jpGroup.add(edges);
        } else {
          cyanMat.dispose();
          wireMat.dispose();
        }

        // Local Region Cut boundary ring (shows exact arm/nose detachment radius)
        if (jointPreview.localRadiusMm > 0) {
          const ringGeo = new THREE.RingGeometry(
            Math.max(1, jointPreview.localRadiusMm - 0.8),
            jointPreview.localRadiusMm,
            40,
          );
          ringGeo.rotateX(-Math.PI / 2);
          const ringMat = new THREE.MeshBasicMaterial({
            color: 0xf97316,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
            depthTest: false,
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.renderOrder = 12;
          jpGroup.add(ring);
        }
      }
    } else {
      plane.visible = false;
    }
    renderOnceRef.current?.();
  }, [mode, cutPlaneZ, cutAxis, jointPreview, selectedId, activeOffset.x, activeOffset.z, buildVolume.z]);

  // 7C. Exploded View slider (spreads separated parts radially so user can inspect every joint!)
  useEffect(() => {
    const map = meshMapRef.current;
    if (mode !== 'prepare' || map.size === 0) return;
    const activePlate = plates.find((p) => p.id === activePlateId);
    const ids = activePlate ? activePlate.stlIds : Array.from(map.keys());
    const meshes = ids.map((id) => map.get(id)).filter((m): m is THREE.Mesh => Boolean(m));
    if (meshes.length === 0) return;

    // Save base positions before exploding
    for (const m of meshes) {
      if (!m.userData.explodeBase) {
        m.userData.explodeBase = { x: m.position.x, y: m.position.y, z: m.position.z };
      }
    }

    const f = Math.max(0, Math.min(1, explodeFactor));
    if (f <= 0.001) {
      for (const m of meshes) {
        const b = m.userData.explodeBase as { x: number; y: number; z: number } | undefined;
        if (b) {
          m.position.set(b.x, b.y, b.z);
          delete m.userData.explodeBase;
        }
      }
    } else {
      const cx = activeOffset.x;
      const cz = activeOffset.z;
      meshes.forEach((m, idx) => {
        const b = m.userData.explodeBase as { x: number; y: number; z: number };
        let dx = b.x - cx;
        let dz = b.z - cz;
        const len = Math.hypot(dx, dz);
        if (len < 1) {
          const angle = (idx / Math.max(1, meshes.length)) * Math.PI * 2;
          dx = Math.cos(angle);
          dz = Math.sin(angle);
        } else {
          dx /= len;
          dz /= len;
        }
        m.position.set(b.x + dx * f * 48, b.y + idx * f * 18, b.z + dz * f * 48);
      });
    }
    renderOnceRef.current?.();
  }, [explodeFactor, mode, activePlateId, platesSig, activeOffset.x, activeOffset.z]);

  // 8A. Preview Mode: Build ALL G-code layers into ONE 3D Shaded Extrusion BufferGeometry ONCE (zero allocation during scrub!)
  useEffect(() => {
    const gcodeGroup = gcodeGroupRef.current;
    if (!gcodeGroup) return;

    // Clean up previous cached GPU geometry
    if (gcodeCacheRef.current) {
      gcodeGroup.remove(gcodeCacheRef.current.renderObj);
      gcodeGroup.remove(gcodeCacheRef.current.nozzleMesh);
      gcodeCacheRef.current.renderObj.geometry.dispose();
      (gcodeCacheRef.current.renderObj.material as THREE.Material).dispose();
      gcodeCacheRef.current.nozzleMesh.geometry.dispose();
      (gcodeCacheRef.current.nozzleMesh.material as THREE.Material).dispose();
      gcodeCacheRef.current = null;
    }

    if (!gcodeParsed || gcodeParsed.layers.length === 0) {
      renderOnceRef.current?.();
      return;
    }

    const entry = buildGcodePreviewEntry({
      gcodeParsed,
      colorScheme,
      projectFilaments,
      hiddenRoles,
      buildVolume,
      activeOffset,
    });
    gcodeGroup.add(entry.renderObj);
    gcodeGroup.add(entry.nozzleMesh);
    gcodeCacheRef.current = entry;
    renderOnceRef.current?.();
  }, [
    gcodeParsed,
    colorScheme,
    projectFilaments,
    hiddenRoles,
    buildVolume.x,
    buildVolume.y,
    activeOffset.x,
    activeOffset.z,
  ]);

  // 8B. Instant 60 FPS Dual-Handle Layer Range & Move Scrubber + Markers via GPU setDrawRange
  useEffect(() => {
    const stlGroup = groupRef.current;
    const gcodeGroup = gcodeGroupRef.current;
    const travelGroup = travelGroupRef.current;
    if (!stlGroup || !gcodeGroup) return;

    stlGroup.visible = mode === 'prepare';
    gcodeGroup.visible = mode === 'preview';

    const cache = gcodeCacheRef.current;
    if (mode === 'preview' && cache && gcodeParsed && gcodeParsed.layers.length > 0) {
      const total = cache.layerRanges.length;
      const activeIdx = Math.max(0, Math.min(total - 1, previewLayer - 1));
      const minIdx = Math.max(0, Math.min(activeIdx, previewMinLayer - 1));
      const range = cache.layerRanges[activeIdx];
      const minRange = cache.layerRanges[minIdx];
      const stepFrac = Math.max(0.01, Math.min(1, previewStepPercent / 100));
      const stride = cache.isMesh ? 12 : 2;
      const activeSegs =
        range.segCount > 0 ? Math.max(1, Math.min(range.segCount, Math.floor(range.segCount * stepFrac))) : 0;
      const activeDraws = activeSegs * stride;

      if (singleLayer) {
        cache.renderObj.geometry.setDrawRange(range.startDraw, activeDraws);
      } else {
        const startDraw = minRange.startDraw;
        const endDraw = range.startDraw + activeDraws;
        cache.renderObj.geometry.setDrawRange(startDraw, Math.max(0, endDraw - startDraw));
      }

      // Position 3D nozzle at exact last drawn extrusion segment endpoint
      const lastSegIdx = range.startSeg + activeSegs - 1;
      if (activeSegs >= 1 && lastSegIdx >= 0 && lastSegIdx * 3 + 2 < cache.segEnds.length) {
        cache.nozzleMesh.position.set(
          cache.segEnds[lastSegIdx * 3],
          cache.segEnds[lastSegIdx * 3 + 1] + 5.0,
          cache.segEnds[lastSegIdx * 3 + 2],
        );
        cache.nozzleMesh.visible = true;
      } else {
        cache.nozzleMesh.visible = false;
      }

      // Optional Travel lines + Seam / Retraction / Toolchange 3D markers
      if (travelGroup) {
        while (travelGroup.children.length > 0) {
          const c = travelGroup.children[0];
          travelGroup.remove(c);
          if ('geometry' in c && c.geometry) (c.geometry as THREE.BufferGeometry).dispose();
          if ('material' in c && c.material) (c.material as THREE.Material).dispose();
        }
        const ox = activeOffset.x - buildVolume.x / 2;
        const oz = -activeOffset.z - buildVolume.y / 2;

        if (showTravel && gcodeParsed.travelLayers?.[activeIdx]?.length) {
          const tr = gcodeParsed.travelLayers[activeIdx];
          const arr = new Float32Array(tr.length);
          for (let j = 0; j < tr.length; j += 3) {
            arr[j] = tr[j] + ox;
            arr[j + 1] = tr[j + 2];
            arr[j + 2] = -(tr[j + 1] + oz);
          }
          const tGeo = new THREE.BufferGeometry();
          tGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
          travelGroup.add(
            new THREE.LineSegments(
              tGeo,
              new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }),
            ),
          );
        }

        const addPointOverlay = (buckets: Float32Array[] | undefined, colorHex: number, size: number) => {
          if (!buckets) return;
          const fromL = singleLayer ? activeIdx : minIdx;
          const toL = activeIdx;
          let totalFloats = 0;
          for (let li = fromL; li <= toL; li++) totalFloats += buckets[li]?.length ?? 0;
          if (totalFloats === 0) return;
          const arr = new Float32Array(Math.min(totalFloats, 30000));
          let w = 0;
          for (let li = fromL; li <= toL && w < arr.length; li++) {
            const b = buckets[li];
            if (!b) continue;
            for (let j = 0; j + 2 < b.length && w + 2 < arr.length; j += 3) {
              arr[w++] = b[j] + ox;
              arr[w++] = b[j + 2] + 0.15;
              arr[w++] = -(b[j + 1] + oz);
            }
          }
          const pGeo = new THREE.BufferGeometry();
          pGeo.setAttribute('position', new THREE.BufferAttribute(arr.subarray(0, w), 3));
          travelGroup.add(
            new THREE.Points(
              pGeo,
              new THREE.PointsMaterial({ color: colorHex, size, sizeAttenuation: true }),
            ),
          );
        };

        if (showSeams) addPointOverlay(gcodeParsed.seamPoints, 0xffffff, 1.8);
        if (showRetractions) addPointOverlay(gcodeParsed.retractionPoints, 0xc084fc, 1.7);
        if (showToolchanges) addPointOverlay(gcodeParsed.toolchangePoints, 0x22d3ee, 3.2);
      }
    }

    renderOnceRef.current?.();
  }, [
    mode,
    gcodeParsed,
    previewLayer,
    previewMinLayer,
    previewStepPercent,
    singleLayer,
    showTravel,
    showSeams,
    showRetractions,
    showToolchanges,
    buildVolume.x,
    buildVolume.y,
    activeOffset.x,
    activeOffset.z,
  ]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden bg-studio-bg" />;
}
