import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import {
  AlignCenterHorizontal,
  ArrowDownToLine,
  Box,
  Cpu,
  Maximize2,
  MousePointer2,
  Move,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Select } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import type { GcodeValidationResult } from '@/types';
import {
  detectHardwareProfile,
  getProfileForTier,
  type GpuProfile,
  type GpuTier,
} from '@/lib/gpu-tier';
import {
  parseGcodeText,
  parseStlBuffer,
  type GcodeParseResult,
  type StlParseResult,
} from '@/lib/plate-parser';

interface Props {
  printerId: string;
  brand: string;
  model: string;
  liveLayer?: number | null;
}

type GizmoMode = 'view' | 'translate' | 'rotate' | 'scale';

interface ModelTransform {
  x: number;
  y: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scalePct: number;
}

const DEFAULT_TRANSFORM: ModelTransform = {
  x: 0,
  y: 0,
  rotX: 0,
  rotY: 0,
  rotZ: 0,
  scalePct: 100,
};

function getBuildVolume(brand: string, model: string): { x: number; y: number; z: number } {
  if (brand === 'elegoo' && (model === 'cc1' || model === 'cc2')) return { x: 256, y: 256, z: 256 };
  if (brand === 'anycubic' && model === 'kobra-x') return { x: 250, y: 250, z: 260 };
  return { x: 250, y: 250, z: 250 };
}

/**
 * Hardware-adaptive 3D Build Plate Viewer (STL + G-code) with ElegooSlicer-style
 * Move / Rotate / Scale TransformControls gizmo and strict Render-on-Demand (0% idle CPU).
 */
export default function BuildPlate3D({ printerId, brand, model, liveLayer }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const stlMeshRef = useRef<THREE.Mesh | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const gcodeRawRef = useRef<string | null>(null);

  const detected = useMemo(() => detectHardwareProfile(), []);
  const [tierOverride, setTierOverride] = useState<'auto' | GpuTier>('auto');
  const profile: GpuProfile = useMemo(
    () =>
      tierOverride === 'auto'
        ? detected
        : getProfileForTier(tierOverride, detected.rendererName, detected.isSoftwareRenderer),
    [tierOverride, detected],
  );

  const plate = useMemo(() => getBuildVolume(brand, model), [brand, model]);

  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<StlParseResult | GcodeParseResult | null>(null);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('view');
  const [tf, setTf] = useState<ModelTransform>(DEFAULT_TRANSFORM);
  const [liveBounds, setLiveBounds] = useState<{
    sizeX: number;
    sizeY: number;
    sizeZ: number;
    outOfBounds: boolean;
  } | null>(null);

  const [layerIdx, setLayerIdx] = useState<number>(1);
  const [singleLayer, setSingleLayer] = useState<boolean>(profile.defaultSingleLayer);
  const [followLive, setFollowLive] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<GcodeValidationResult | null>(null);

  useEffect(() => {
    setSingleLayer(profile.defaultSingleLayer);
  }, [profile.defaultSingleLayer]);

  useEffect(() => {
    if (followLive && liveLayer && parsed?.kind === 'gcode') {
      setLayerIdx(Math.max(1, Math.min(parsed.layers.length, liveLayer)));
    }
  }, [followLive, liveLayer, parsed]);

  const syncBoundsFromMesh = (mesh: THREE.Mesh) => {
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    const size = new THREE.Vector3();
    box.getSize(size);
    const halfX = plate.x / 2;
    const halfY = plate.y / 2;
    const out =
      box.min.x < -halfX - 0.1 ||
      box.max.x > halfX + 0.1 ||
      box.min.y < -halfY - 0.1 ||
      box.max.y > halfY + 0.1 ||
      box.max.z > plate.z + 0.1 ||
      box.min.z < -0.5;
    setLiveBounds({
      sizeX: Math.round(size.x * 10) / 10,
      sizeY: Math.round(size.y * 10) / 10,
      sizeZ: Math.round(size.z * 10) / 10,
      outOfBounds: out,
    });
  };

  const dropMeshToBed = (mesh: THREE.Mesh) => {
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    if (Number.isFinite(box.min.z)) {
      mesh.position.z -= box.min.z;
    }
    syncBoundsFromMesh(mesh);
  };

  // Initialize Three.js scene with OrbitControls + TransformControls (Render-on-Demand)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#101216');

    const camera = new THREE.PerspectiveCamera(42, width / height, 1, 2500);
    camera.position.set(plate.x * 0.95, plate.y * 0.95, plate.z * 0.85);
    camera.up.set(0, 0, 1);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: profile.antialias,
        powerPreference: profile.tier === 'low' ? 'low-power' : 'default',
      });
    } catch {
      setError('WebGL is unavailable on this browser/device.');
      return;
    }

    renderer.setPixelRatio(profile.pixelRatio);
    renderer.setSize(width, height);
    container.replaceChildren(renderer.domElement);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = false;
    orbit.target.set(0, 0, plate.z * 0.15);
    orbit.update();
    controlsRef.current = orbit;

    const transform = new TransformControls(camera, renderer.domElement);
    transform.setSpace('world');
    const gizmoHelper = transform.getHelper();
    gizmoHelper.visible = false;
    scene.add(gizmoHelper);
    transformRef.current = transform;

    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.85);
    keyLight.position.set(220, 260, 340);
    scene.add(keyLight);

    const gridSize = Math.max(plate.x, plate.y);
    const grid = new THREE.GridHelper(gridSize, Math.round(gridSize / 10), 0x3b82f6, 0x262b36);
    grid.rotation.x = Math.PI / 2;
    scene.add(grid);

    const plateGeo = new THREE.PlaneGeometry(plate.x, plate.y);
    const plateMat = new THREE.MeshBasicMaterial({
      color: 0x171a21,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const plateMesh = new THREE.Mesh(plateGeo, plateMat);
    plateMesh.position.z = -0.15;
    scene.add(plateMesh);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;

    const renderOnce = () => renderer.render(scene, camera);
    renderOnceRef.current = renderOnce;

    orbit.addEventListener('change', renderOnce);
    transform.addEventListener('change', renderOnce);
    transform.addEventListener('dragging-changed', (ev) => {
      orbit.enabled = !ev.value;
    });
    transform.addEventListener('objectChange', () => {
      const mesh = stlMeshRef.current;
      if (!mesh) return;
      // Uniform scale lock when using scale gizmo
      const avgScale = (mesh.scale.x + mesh.scale.y + mesh.scale.z) / 3;
      const clampedScale = Math.max(0.1, Math.min(5, avgScale));
      mesh.scale.set(clampedScale, clampedScale, clampedScale);
      dropMeshToBed(mesh);
      setTf({
        x: Math.round(mesh.position.x * 10) / 10,
        y: Math.round(mesh.position.y * 10) / 10,
        rotX: Math.round(THREE.MathUtils.radToDeg(mesh.rotation.x)),
        rotY: Math.round(THREE.MathUtils.radToDeg(mesh.rotation.y)),
        rotZ: Math.round(THREE.MathUtils.radToDeg(mesh.rotation.z)),
        scalePct: Math.round(clampedScale * 100),
      });
      renderOnce();
    });

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderOnce();
    });
    ro.observe(container);

    renderOnce();

    return () => {
      ro.disconnect();
      transform.detach();
      transform.dispose();
      orbit.removeEventListener('change', renderOnce);
      orbit.dispose();
      modelGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      plateGeo.dispose();
      plateMat.dispose();
      renderer.dispose();
      renderOnceRef.current = null;
      modelGroupRef.current = null;
      stlMeshRef.current = null;
      transformRef.current = null;
    };
  }, [plate.x, plate.y, plate.z, profile.antialias, profile.pixelRatio, profile.tier]);

  // Update TransformControls mode & visibility
  useEffect(() => {
    const transform = transformRef.current;
    const mesh = stlMeshRef.current;
    if (!transform) return;
    const helper = transform.getHelper();

    if (!mesh || gizmoMode === 'view') {
      transform.detach();
      helper.visible = false;
    } else {
      transform.attach(mesh);
      transform.setMode(gizmoMode);
      transform.showX = true;
      transform.showY = true;
      // For Move mode on a 3D printer plate, lock Z so dragging glides cleanly on XY bed
      transform.showZ = gizmoMode !== 'translate';
      helper.visible = true;
    }
    renderOnceRef.current?.();
  }, [gizmoMode, parsed]);

  // Rebuild displayed geometry when parsed file or G-code layer changes
  useEffect(() => {
    const group = modelGroupRef.current;
    const transform = transformRef.current;
    if (!group) return;

    transform?.detach();
    stlMeshRef.current = null;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
      const mat = (child as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    }

    if (!parsed) {
      setLiveBounds(null);
      renderOnceRef.current?.();
      return;
    }

    if (parsed.kind === 'stl') {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(parsed.positions, 3));
      geo.computeVertexNormals();
      const mat =
        profile.tier === 'low'
          ? new THREE.MeshLambertMaterial({ color: 0x3b82f6, flatShading: true })
          : new THREE.MeshStandardMaterial({
              color: 0x3b82f6,
              roughness: 0.48,
              metalness: 0.1,
            });
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);
      stlMeshRef.current = mesh;
      setTf(DEFAULT_TRANSFORM);
      dropMeshToBed(mesh);
      if (transform && gizmoMode !== 'view') {
        transform.attach(mesh);
        transform.setMode(gizmoMode);
        transform.showZ = gizmoMode !== 'translate';
        transform.getHelper().visible = true;
      }
    } else if (parsed.kind === 'gcode' && parsed.layers.length > 0) {
      const targetIdx = Math.max(0, Math.min(parsed.layers.length - 1, layerIdx - 1));
      const startIdx = singleLayer
        ? targetIdx
        : profile.tier === 'medium'
          ? Math.max(0, targetIdx - 15)
          : 0;

      let totalFloats = 0;
      for (let i = startIdx; i <= targetIdx; i++) totalFloats += parsed.layers[i].length;

      const merged = new Float32Array(totalFloats);
      let cursor = 0;
      for (let i = startIdx; i <= targetIdx; i++) {
        merged.set(parsed.layers[i], cursor);
        cursor += parsed.layers[i].length;
      }

      const halfX = plate.x / 2;
      const halfY = plate.y / 2;
      for (let i = 0; i < merged.length; i += 3) {
        merged[i] -= halfX;
        merged[i + 1] -= halfY;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
      group.add(new THREE.LineSegments(geo, mat));
      setLiveBounds({
        sizeX: parsed.sizeMm.x,
        sizeY: parsed.sizeMm.y,
        sizeZ: parsed.sizeMm.z,
        outOfBounds:
          parsed.sizeMm.x > plate.x || parsed.sizeMm.y > plate.y || parsed.sizeMm.z > plate.z,
      });
    }

    renderOnceRef.current?.();
  }, [parsed, layerIdx, singleLayer, plate.x, plate.y, plate.z, profile.tier]);

  // Apply numeric transform edits from inputs directly to the mesh
  const applyTransform = (next: ModelTransform) => {
    setTf(next);
    const mesh = stlMeshRef.current;
    if (!mesh) return;
    const s = Math.max(0.1, Math.min(5, next.scalePct / 100));
    mesh.position.x = next.x;
    mesh.position.y = next.y;
    mesh.rotation.set(
      THREE.MathUtils.degToRad(next.rotX),
      THREE.MathUtils.degToRad(next.rotY),
      THREE.MathUtils.degToRad(next.rotZ),
    );
    mesh.scale.set(s, s, s);
    dropMeshToBed(mesh);
    renderOnceRef.current?.();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const sizeMb = file.size / (1024 * 1024);
    if (sizeMb > profile.maxFileMb) {
      setError(
        `File (${sizeMb.toFixed(1)} MB) exceeds safe limit for "${profile.tier.toUpperCase()}" GPU tier (${profile.maxFileMb} MB) to prevent browser lag.`,
      );
      return;
    }

    const lower = file.name.toLowerCase();
    setLoading(true);
    setValidation(null);
    gcodeRawRef.current = null;
    try {
      if (lower.endsWith('.stl')) {
        const buf = await file.arrayBuffer();
        const result = parseStlBuffer(buf, profile.maxTriangles);
        setParsed(result);
        setGizmoMode('translate');
        setFileName(file.name);
      } else if (lower.endsWith('.gcode') || lower.endsWith('.gco')) {
        const text = await file.text();
        if (text.length <= 10 * 1024 * 1024) {
          gcodeRawRef.current = text;
        }
        const result = parseGcodeText(text, profile.maxGcodeSegments);
        setParsed(result);
        setGizmoMode('view');
        setLayerIdx(result.layers.length);
        setFileName(file.name);
      } else {
        setError('Unsupported format. Please load a .stl or .gcode file.');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleValidateGcode = async () => {
    if (!fileName || !gcodeRawRef.current) {
      setError('G-code file exceeds 10MB safety validation cap.');
      return;
    }
    setValidating(true);
    setError(null);
    try {
      const res = await api.validateGcode(printerId, fileName, gcodeRawRef.current);
      setValidation(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setValidating(false);
    }
  };

  const resetCamera = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(plate.x * 0.95, plate.y * 0.95, plate.z * 0.85);
    controlsRef.current.target.set(0, 0, plate.z * 0.15);
    controlsRef.current.update();
    renderOnceRef.current?.();
  };

  const scaleFactor = Math.max(0.1, tf.scalePct / 100);
  const scaledVolumeCm3 =
    parsed?.kind === 'stl' ? Math.round(parsed.volumeCm3 * scaleFactor ** 3 * 100) / 100 : 0;
  const scaledGrams =
    parsed?.kind === 'stl'
      ? Math.max(1, Math.round(parsed.estimatedPlaGrams * scaleFactor ** 3 * 10) / 10)
      : 0;

  return (
    <div className="space-y-3">
      {/* Top Toolbar: Upload + Transform Mode + Hardware Tier */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:brightness-110">
            <Upload className="h-3.5 w-3.5" />
            {loading ? 'Parsing...' : 'Load .STL / .GCODE'}
            <input
              type="file"
              accept=".stl,.gcode,.gco"
              className="hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
          </label>
          <Button type="button" variant="outline" size="sm" onClick={resetCamera}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset View
          </Button>
          <Badge variant="outline" className="tabular">
            <Box className="h-3 w-3" /> {plate.x}×{plate.y}×{plate.z}mm
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant={
              profile.tier === 'high' ? 'success' : profile.tier === 'medium' ? 'default' : 'warning'
            }
            title={profile.rendererName}
          >
            <Cpu className="h-3 w-3" /> GPU: {profile.tier} ({profile.maxFileMb}MB)
          </Badge>
          <Select
            className="h-8 w-28 text-xs"
            value={tierOverride}
            onChange={(e) => setTierOverride(e.target.value as 'auto' | GpuTier)}
            aria-label="3D performance tier"
          >
            <option value="auto">Auto ({detected.tier})</option>
            <option value="low">Low (Safe)</option>
            <option value="medium">Medium</option>
            <option value="high">High (GPU)</option>
          </Select>
        </div>
      </div>

      {/* Model Placement Toolbar (STL only — Move / Rotate / Scale + Center + Drop to Bed) */}
      {parsed?.kind === 'stl' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-muted px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'view', label: 'Orbit', icon: MousePointer2 },
                { id: 'translate', label: 'Move XY', icon: Move },
                { id: 'rotate', label: 'Rotate', icon: RotateCw },
                { id: 'scale', label: 'Scale', icon: Maximize2 },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              return (
                <Button
                  key={tool.id}
                  type="button"
                  size="sm"
                  variant={gizmoMode === tool.id ? 'default' : 'outline'}
                  onClick={() => setGizmoMode(tool.id)}
                >
                  <Icon className="h-3.5 w-3.5" /> {tool.label}
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              title="Center on build plate"
              onClick={() => applyTransform({ ...tf, x: 0, y: 0 })}
            >
              <AlignCenterHorizontal className="h-3.5 w-3.5" /> Center
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              title="Drop flush onto Z=0 bed"
              onClick={() => {
                if (stlMeshRef.current) {
                  dropMeshToBed(stlMeshRef.current);
                  renderOnceRef.current?.();
                }
              }}
            >
              <ArrowDownToLine className="h-3.5 w-3.5" /> Lay Flat
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => applyTransform(DEFAULT_TRANSFORM)}
            >
              Reset
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/15 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </div>
      )}

      {liveBounds?.outOfBounds && (
        <div className="rounded-md border border-warning/50 bg-warning/15 px-3 py-2 text-xs text-warning">
          Model is outside the build volume ({plate.x} × {plate.y} × {plate.z} mm). Center or scale
          down to fit.
        </div>
      )}

      {/* WebGL Viewport */}
      <div
        ref={containerRef}
        className="h-80 w-full overflow-hidden rounded-sm border border-border bg-[#101216]"
      />

      {/* Precision Numeric Transform Bar (STL) */}
      {parsed?.kind === 'stl' && (
        <div className="grid grid-cols-3 gap-2 rounded-sm border border-border bg-muted p-2.5 text-xs sm:grid-cols-6">
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-muted-foreground">Pos X (mm)</span>
            <Input
              type="number"
              step={1}
              className="h-7 text-xs tabular"
              value={tf.x}
              onChange={(e) => applyTransform({ ...tf, x: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-muted-foreground">Pos Y (mm)</span>
            <Input
              type="number"
              step={1}
              className="h-7 text-xs tabular"
              value={tf.y}
              onChange={(e) => applyTransform({ ...tf, y: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-muted-foreground">Rot X (°)</span>
            <Input
              type="number"
              step={15}
              className="h-7 text-xs tabular"
              value={tf.rotX}
              onChange={(e) => applyTransform({ ...tf, rotX: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-muted-foreground">Rot Y (°)</span>
            <Input
              type="number"
              step={15}
              className="h-7 text-xs tabular"
              value={tf.rotY}
              onChange={(e) => applyTransform({ ...tf, rotY: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-muted-foreground">Rot Z (°)</span>
            <Input
              type="number"
              step={15}
              className="h-7 text-xs tabular"
              value={tf.rotZ}
              onChange={(e) => applyTransform({ ...tf, rotZ: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-muted-foreground">Scale (%)</span>
            <Input
              type="number"
              min={10}
              max={500}
              step={5}
              className="h-7 text-xs tabular"
              value={tf.scalePct}
              onChange={(e) =>
                applyTransform({ ...tf, scalePct: Math.max(10, Math.min(500, Number(e.target.value) || 100)) })
              }
            />
          </label>
        </div>
      )}

      {/* Model Stats & G-code Layer Slider */}
      {parsed && (
        <div className="space-y-2 rounded-sm border border-border bg-muted p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 tabular">
            <span className="font-medium text-foreground">{fileName}</span>
            <span className="text-muted-foreground">
              Size: {liveBounds?.sizeX ?? parsed.sizeMm.x} × {liveBounds?.sizeY ?? parsed.sizeMm.y}{' '}
              × {liveBounds?.sizeZ ?? parsed.sizeMm.z} mm
            </span>
            {parsed.kind === 'stl' ? (
              <span className="text-muted-foreground">
                {parsed.triangleCount.toLocaleString()} tris · {scaledVolumeCm3} cm³ · ~
                <strong className="text-foreground">{scaledGrams}g PLA</strong>
              </span>
            ) : (
              <span className="text-muted-foreground">
                {parsed.layers.length} layers · {parsed.totalSegments.toLocaleString()} moves
                {parsed.truncated ? ' (capped for GPU safety)' : ''}
              </span>
            )}
          </div>

          {parsed.kind === 'gcode' && parsed.layers.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <span className="shrink-0 tabular text-muted-foreground">
                  Layer <strong className="text-foreground">{layerIdx}</strong>/{parsed.layers.length}
                </span>
                <Slider
                  min={1}
                  max={parsed.layers.length}
                  value={layerIdx}
                  onChange={(val) => {
                    setFollowLive(false);
                    setLayerIdx(val);
                  }}
                  aria-label="G-code layer slider"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground">
                  <Checkbox
                    checked={singleLayer}
                    onCheckedChange={setSingleLayer}
                    aria-label="Single Layer"
                  />
                  Single Layer
                </label>
                {liveLayer != null && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground">
                    <Checkbox
                      checked={followLive}
                      onCheckedChange={setFollowLive}
                      aria-label="Follow Live"
                    />
                    Follow Live
                  </label>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={validating || !gcodeRawRef.current}
                  onClick={() => void handleValidateGcode()}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {validating ? 'Scanning...' : 'Verify G-code Safety'}
                </Button>
              </div>

              {validation && (
                <div
                  role="status"
                  className={
                    validation.safe
                      ? 'rounded-sm border border-success/40 bg-success/10 p-2.5 text-xs text-foreground'
                      : 'rounded-sm border border-destructive/50 bg-destructive/15 p-2.5 text-xs text-destructive'
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
                    <span className="flex items-center gap-1.5">
                      {validation.safe ? (
                        <ShieldCheck className="h-4 w-4 text-success" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 text-destructive" />
                      )}
                      {validation.safe
                        ? 'G-code Passed Hardware & Rental Policy Check'
                        : `Blocked — ${validation.violations.length} Safety Violation(s)`}
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular">
                      Max Nozzle {validation.stats.maxNozzleTemp}°C · Bed {validation.stats.maxBedTemp}°C
                      {validation.metadata.estimatedSec != null
                        ? ` · Est. ${Math.round(validation.metadata.estimatedSec / 60)}m`
                        : ''}
                      {validation.metadata.filamentGrams != null
                        ? ` · ${validation.metadata.filamentGrams}g`
                        : ''}
                    </span>
                  </div>
                  {!validation.safe && validation.violations.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[11px]">
                      {validation.violations.map((v) => (
                        <li key={v}>{v}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
