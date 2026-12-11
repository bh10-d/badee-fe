import { Eye, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { detectHardwareProfile } from '@/lib/gpu-tier';
import { useI18n } from '@/lib/i18n';
import type { FarmLoopModelGeometry, PrinterEjectionKinematics, SimulatedSweepSegment } from '@/types';
import type { SimFrameState } from './ejection-timeline';

interface Props {
  kinematics: PrinterEjectionKinematics;
  geometry: FarmLoopModelGeometry | null;
  simulatedPaths: SimulatedSweepSegment[];
  frame: SimFrameState;
  showClearings: boolean;
}

type CameraPreset = 'iso' | 'side' | 'top' | 'front';

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else {
        mat.dispose();
      }
    }
  });
}

/**
 * Interactive 3D Three.js Ejection Simulation Viewport (Z-Up, Render-on-Demand).
 * Shows the heated/cooled PEI bed, front collection bin chute, real multi-layer 3D model
 * silhouette, X-gantry, nozzle tip, emerald TPU pusher pad, and 3D push/clear trajectories.
 */
export function EjectionViewport3D({ kinematics, geometry, simulatedPaths, frame, showClearings }: Props) {
  const { bi } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);

  const staticGroupRef = useRef<THREE.Group | null>(null);
  const partGroupRef = useRef<THREE.Group | null>(null);
  const toolheadGroupRef = useRef<THREE.Group | null>(null);
  const gantryBeamRef = useRef<THREE.Mesh | null>(null);
  const fanDiscRef = useRef<THREE.Mesh | null>(null);
  const nozzleMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const bedPlateMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const laserLineRef = useRef<THREE.Line | null>(null);
  const pathsGroupRef = useRef<THREE.Group | null>(null);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<CameraPreset>('iso');

  const gpuProfile = useMemo(() => detectHardwareProfile(), []);
  const bx = kinematics.buildVolumeMm.x;
  const by = kinematics.buildVolumeMm.y;
  const bz = kinematics.buildVolumeMm.z;

  const applyCameraPreset = useCallback(
    (preset: CameraPreset) => {
      const cam = cameraRef.current;
      const orbit = controlsRef.current;
      if (!cam || !orbit) return;
      setActivePreset(preset);

      const centerZ = Math.min(bz * 0.45, Math.max(24, (geometry?.maxZ ?? 40) * 0.45));
      if (preset === 'iso') {
        cam.position.set(bx * 0.85, -by * 0.95, Math.max(140, centerZ + 125));
        orbit.target.set(0, -10, centerZ * 0.7);
      } else if (preset === 'side') {
        cam.position.set(bx * 1.35, -10, centerZ + 20);
        orbit.target.set(0, -10, centerZ * 0.7);
      } else if (preset === 'top') {
        cam.position.set(0, -10, Math.max(bx, by) * 1.45);
        orbit.target.set(0, -10, 0);
      } else {
        cam.position.set(0, -by * 1.18, centerZ + 45);
        orbit.target.set(0, 0, centerZ * 0.65);
      }
      orbit.update();
      renderOnceRef.current?.();
    },
    [bx, by, bz, geometry?.maxZ],
  );

  // 1. Initialize Three.js scene & persistent toolhead/gantry/bed assembly
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 380;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0d111a');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 1, 2600);
    camera.up.set(0, 0, 1);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: gpuProfile.antialias,
        powerPreference: gpuProfile.tier === 'low' ? 'low-power' : 'default',
      });
    } catch {
      setWebglError('WebGL unavailable on this device.');
      return;
    }

    renderer.setPixelRatio(gpuProfile.pixelRatio);
    renderer.setSize(width, height);
    rendererRef.current = renderer;
    container.replaceChildren(renderer.domElement);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = false;
    orbit.maxDistance = 1200;
    orbit.minDistance = 60;
    controlsRef.current = orbit;

    const renderOnce = () => {
      renderer.render(scene, camera);
    };
    renderOnceRef.current = renderOnce;
    orbit.addEventListener('change', renderOnce);

    // Studio Lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(160, -200, 320);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-180, 180, 160);
    scene.add(rimLight);

    // Static group (bed plate, grid, front chute, keep-out zones)
    const staticGroup = new THREE.Group();
    staticGroupRef.current = staticGroup;
    scene.add(staticGroup);

    // Dynamic part group (moves forward & drops into chute)
    const partGroup = new THREE.Group();
    partGroupRef.current = partGroup;
    scene.add(partGroup);

    // Path ribbons group
    const pathsGroup = new THREE.Group();
    pathsGroupRef.current = pathsGroup;
    scene.add(pathsGroup);

    // X-Gantry Beam (moves along Y and Z with toolhead)
    const gantryGeo = new THREE.BoxGeometry(bx + 36, 10, 10);
    const gantryMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.6,
      roughness: 0.4,
      transparent: true,
      opacity: 0.45,
    });
    const gantryBeam = new THREE.Mesh(gantryGeo, gantryMat);
    gantryBeamRef.current = gantryBeam;
    scene.add(gantryBeam);

    // Toolhead + TPU Pusher Assembly (origin = exact nozzle tip at Z=0 local)
    const toolheadGroup = new THREE.Group();
    toolheadGroupRef.current = toolheadGroup;

    // Nozzle cone (points down to 0,0,0)
    const nozzleGeo = new THREE.ConeGeometry(2.2, 6, 14);
    nozzleGeo.rotateX(-Math.PI / 2);
    const nozzleMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.7,
      roughness: 0.25,
      emissive: 0x000000,
    });
    nozzleMatRef.current = nozzleMat;
    const nozzleMesh = new THREE.Mesh(nozzleGeo, nozzleMat);
    nozzleMesh.position.set(0, 0, 3);
    toolheadGroup.add(nozzleMesh);

    // Heatblock
    const blockGeo = new THREE.BoxGeometry(14, 14, 7);
    const blockMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 });
    const blockMesh = new THREE.Mesh(blockGeo, blockMat);
    blockMesh.position.set(0, 0, 9.5);
    toolheadGroup.add(blockMesh);

    // Extruder Shroud Housing
    const shroudGeo = new THREE.BoxGeometry(34, 30, 38);
    const shroudMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.25,
      roughness: 0.55,
    });
    const shroudMesh = new THREE.Mesh(shroudGeo, shroudMat);
    shroudMesh.position.set(0, 4, 32);
    toolheadGroup.add(shroudMesh);

    // Spinning Front Cooling Fan Disc
    const fanGeo = new THREE.CylinderGeometry(10, 10, 2, 6);
    fanGeo.rotateX(Math.PI / 2);
    const fanMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.3,
      roughness: 0.4,
    });
    const fanDisc = new THREE.Mesh(fanGeo, fanMat);
    fanDisc.position.set(0, -11.5, 32);
    fanDiscRef.current = fanDisc;
    toolheadGroup.add(fanDisc);

    // Vibrant Emerald TPU Pusher Bumper Pad (mounted forward & clear of nozzle tip)
    const pusherWidth = Math.max(24, kinematics.toolheadPusherWidthMm);
    const pusherGeo = new THREE.BoxGeometry(pusherWidth, 7, 14);
    const pusherMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x064e3b,
      roughness: 0.35,
      metalness: 0.15,
    });
    const pusherMesh = new THREE.Mesh(pusherGeo, pusherMat);
    pusherMesh.position.set(0, -9.5, 9);
    toolheadGroup.add(pusherMesh);

    const pusherEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(pusherGeo),
      new THREE.LineBasicMaterial({ color: 0x6ee7b7 }),
    );
    pusherEdges.position.copy(pusherMesh.position);
    toolheadGroup.add(pusherEdges);

    // Vertical clearance laser line from nozzle tip down to Z=0
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -25),
    ]);
    const laserMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.65,
    });
    const laserLine = new THREE.Line(laserGeo, laserMat);
    laserLineRef.current = laserLine;
    toolheadGroup.add(laserLine);

    scene.add(toolheadGroup);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(200, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderOnce();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      orbit.removeEventListener('change', renderOnce);
      orbit.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, [bx, kinematics.toolheadPusherWidthMm, gpuProfile.antialias, gpuProfile.pixelRatio, gpuProfile.tier]);

  // 2. Build static PEI bed, chute bin, keep-out zones & camera reset when printer/model changes
  useEffect(() => {
    const group = staticGroupRef.current;
    if (!group) return;
    disposeObjectTree(group);
    group.clear();

    // PEI Build Plate Surface
    const plateGeo = new THREE.BoxGeometry(bx, by, 2);
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x161c28,
      roughness: 0.65,
      metalness: 0.25,
    });
    bedPlateMatRef.current = plateMat;
    const plateMesh = new THREE.Mesh(plateGeo, plateMat);
    plateMesh.position.set(0, 0, -1.1);
    group.add(plateMesh);

    const plateOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(plateGeo),
      new THREE.LineBasicMaterial({ color: 0x475569 }),
    );
    plateOutline.position.copy(plateMesh.position);
    group.add(plateOutline);

    // 20mm Grid on PEI Surface (Z = 0.05)
    const gridSize = Math.max(bx, by);
    const grid = new THREE.GridHelper(gridSize, Math.max(4, Math.round(gridSize / 20)), 0x334155, 0x1e293b);
    grid.rotation.x = Math.PI / 2;
    grid.position.set(0, 0, 0.08);
    group.add(grid);

    // Front Ejection Door Strip (Y = 0 -> -by/2)
    const frontEdgeGeo = new THREE.BoxGeometry(bx, 4, 1.5);
    const frontEdgeMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const frontEdge = new THREE.Mesh(frontEdgeGeo, frontEdgeMat);
    frontEdge.position.set(0, -by / 2 + 2, 0.2);
    group.add(frontEdge);

    // Front Ejection Chute Ramp + Collection Bin at Y < 0
    const chuteGeo = new THREE.BoxGeometry(bx * 0.92, 65, 2);
    const chuteMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.65,
      roughness: 0.5,
    });
    const chuteMesh = new THREE.Mesh(chuteGeo, chuteMat);
    chuteMesh.rotation.x = -0.45;
    chuteMesh.position.set(0, -by / 2 - 28, -16);
    group.add(chuteMesh);

    const binGeo = new THREE.BoxGeometry(bx * 0.94, 72, 4);
    const binMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.7,
    });
    const binMesh = new THREE.Mesh(binGeo, binMat);
    binMesh.position.set(0, -by / 2 - 44, -52);
    group.add(binMesh);

    const binOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(binGeo),
      new THREE.LineBasicMaterial({ color: 0x334155 }),
    );
    binOutline.position.copy(binMesh.position);
    group.add(binOutline);

    // Keep-Out Zones
    for (const kz of kinematics.keepOutZonesMm) {
      const x1 = Math.max(0, kz.minX);
      const x2 = Math.min(bx, kz.maxX);
      const y1 = Math.max(0, kz.minY);
      const y2 = Math.min(by, kz.maxY);
      if (x2 <= x1 || y2 <= y1) continue;
      const w = x2 - x1;
      const d = y2 - y1;
      const kzGeo = new THREE.BoxGeometry(w, d, 3);
      const kzMat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.35,
      });
      const kzMesh = new THREE.Mesh(kzGeo, kzMat);
      kzMesh.position.set((x1 + x2) / 2 - bx / 2, (y1 + y2) / 2 - by / 2, 1.5);
      group.add(kzMesh);
    }

    applyCameraPreset('iso');
  }, [bx, by, kinematics.keepOutZonesMm, applyCameraPreset]);

  // 3. Build 3D Part Silhouette from zProfileSlices
  useEffect(() => {
    const group = partGroupRef.current;
    if (!group) return;
    disposeObjectTree(group);
    group.clear();

    const slices =
      geometry?.zProfileSlices && geometry.zProfileSlices.length > 0
        ? geometry.zProfileSlices
        : [
            {
              zMin: 0,
              zMax: geometry?.maxZ ?? 24,
              minX: geometry?.minX ?? bx * 0.38,
              maxX: geometry?.maxX ?? bx * 0.62,
              minY: geometry?.minY ?? by * 0.38,
              maxY: geometry?.maxY ?? by * 0.62,
            },
          ];

    const partMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.12,
      roughness: 0.38,
      transparent: true,
      opacity: 0.9,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 });

    for (const sl of slices) {
      const w = Math.max(1.2, sl.maxX - sl.minX);
      const d = Math.max(1.2, sl.maxY - sl.minY);
      const h = Math.max(0.4, sl.zMax - sl.zMin);
      const boxGeo = new THREE.BoxGeometry(w, d, h);
      const mesh = new THREE.Mesh(boxGeo, partMat);
      mesh.position.set((sl.minX + sl.maxX) / 2 - bx / 2, (sl.minY + sl.maxY) / 2 - by / 2, sl.zMin + h / 2);
      group.add(mesh);

      if (slices.length <= 18) {
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), edgeMat);
        edges.position.copy(mesh.position);
        group.add(edges);
      }
    }

    renderOnceRef.current?.();
  }, [bx, by, geometry]);

  // 4. Build 3D Trajectory Ribbons (Approach, Descend, Push, Clearing)
  useEffect(() => {
    const group = pathsGroupRef.current;
    if (!group) return;
    disposeObjectTree(group);
    group.clear();

    let prevX = bx / 2;
    let prevY = by / 2;
    let prevZ = 20;

    for (const seg of simulatedPaths) {
      const isClearing = seg.passType === 'clearing';
      if (isClearing && !showClearings) continue;

      if (seg.passType === 'approach') {
        // High-altitude XY travel line from previous Z/XY
        const pts = [
          new THREE.Vector3(prevX - bx / 2, prevY - by / 2, seg.z1),
          new THREE.Vector3(seg.x2 - bx / 2, seg.y2 - by / 2, seg.z2),
        ];
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineDashedMaterial({
          color: 0x64748b,
          dashSize: 5,
          gapSize: 3,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.computeLineDistances();
        group.add(line);
      } else {
        const color =
          seg.passType === 'descend'
            ? 0x22d3ee
            : seg.passType === 'push'
              ? 0x10b981
              : seg.passType === 'clearing'
                ? 0xf59e0b
                : 0x94a3b8;
        const pts = [
          new THREE.Vector3(seg.x1 - bx / 2, seg.y1 - by / 2, seg.z1),
          new THREE.Vector3(seg.x2 - bx / 2, seg.y2 - by / 2, seg.z2),
        ];
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({ color });
        group.add(new THREE.Line(lineGeo, lineMat));
      }

      prevX = seg.x2;
      prevY = seg.y2;
      prevZ = seg.z2;
    }

    // Also draw gentle indicator from final prevZ down if needed
    void prevZ;
    renderOnceRef.current?.();
  }, [bx, by, simulatedPaths, showClearings]);

  // 5. Mutably apply live frame state (Zero allocations per frame!)
  useEffect(() => {
    const toolhead = toolheadGroupRef.current;
    const gantry = gantryBeamRef.current;
    const part = partGroupRef.current;
    const fan = fanDiscRef.current;
    const nozzleMat = nozzleMatRef.current;
    const bedMat = bedPlateMatRef.current;
    const laser = laserLineRef.current;

    if (toolhead) {
      const wx = frame.toolhead.x - bx / 2;
      const wy = frame.toolhead.y - by / 2;
      const wz = frame.toolhead.z;
      toolhead.position.set(wx, wy, wz);

      if (gantry) {
        gantry.position.set(0, wy + 12, wz + 42);
      }
      if (laser) {
        const posAttr = laser.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(1, 0, 0, -Math.max(0, wz));
        posAttr.needsUpdate = true;
      }
    }

    if (part) {
      part.position.set(0, frame.part.offsetY, frame.part.dropZ);
      part.rotation.set(-frame.part.tiltRad, 0, 0);
    }

    if (fan && frame.fanActive) {
      fan.rotation.y += 0.35;
    }

    if (nozzleMat) {
      const hotRatio = Math.max(0, Math.min(1, (frame.nozzleTempC - 65) / 145));
      nozzleMat.emissive.setRGB(hotRatio * 0.85, hotRatio * 0.25, 0);
    }

    if (bedMat) {
      const warmRatio = Math.max(0, Math.min(1, (frame.bedTempC - 32) / 38));
      bedMat.color.setRGB(0.086 + warmRatio * 0.16, 0.11 + warmRatio * 0.04, 0.157 - warmRatio * 0.05);
    }

    renderOnceRef.current?.();
  }, [bx, by, frame]);

  if (webglError) {
    return (
      <div className="flex h-[360px] items-center justify-center rounded-md border border-border bg-muted/40 p-4 text-xs text-muted-foreground">
        {webglError}
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-md border border-border bg-[#0d111a]">
      {/* Camera Presets & Legend Overlay */}
      <div className="absolute left-2.5 top-2.5 z-10 flex flex-wrap items-center gap-1">
        {(
          [
            { id: 'iso', label: '3D Iso' },
            { id: 'side', label: bi('Mặt cắt Y-Z', 'Side Y-Z') },
            { id: 'top', label: bi('Trên xuống X-Y', 'Top X-Y') },
            { id: 'front', label: bi('Cửa trước', 'Front Door') },
          ] as const
        ).map((camBtn) => (
          <Button
            key={camBtn.id}
            type="button"
            size="xs"
            variant={activePreset === camBtn.id ? 'default' : 'secondary'}
            className="h-6 px-2 text-[10px] opacity-90 backdrop-blur-xs"
            onClick={() => applyCameraPreset(camBtn.id)}
          >
            {camBtn.id === 'iso' ? <RotateCcw className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {camBtn.label}
          </Button>
        ))}
      </div>

      {/* Live Physical Telemetry Pill */}
      <div className="pointer-events-none absolute right-2.5 top-2.5 z-10 flex flex-wrap items-center gap-1.5">
        <Badge
          variant={frame.nozzleTempC > 65 ? 'warning' : 'success'}
          className="font-mono text-[10px] opacity-90"
        >
          Nozzle: {frame.nozzleTempC}°C
        </Badge>
        <Badge
          variant={frame.bedTempC > 42 ? 'warning' : 'success'}
          className="font-mono text-[10px] opacity-90"
        >
          Bed: {frame.bedTempC}°C
        </Badge>
        {frame.part.ejected && (
          <Badge variant="success" className="text-[10px]">
            {bi('Đã rơi vào khay!', 'Ejected to Bin!')}
          </Badge>
        )}
      </div>

      <section
        ref={containerRef}
        className="h-[360px] w-full cursor-grab active:cursor-grabbing"
        aria-label={bi('Khung mô phỏng 3D đẩy mẫu', '3D ejection simulation viewport')}
      />

      {/* Bottom Color Key */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/85 px-3 py-1.5 text-[10px] text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-emerald-500" />
            {bi('Đệm đẩy TPU & Đường đẩy', 'TPU Pusher & Push Path')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-cyan-400" />
            {bi('Hạ Z sau mẫu', 'Rear Z Descent')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-amber-400" />
            {bi('Lượt dọn (Clearing)', 'Clearing Pass')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-red-500" />
            {bi('Vùng cấm cơ khí', 'Keep-Out Zone')}
          </span>
        </div>
        <span className="text-slate-400">
          {bi('Kéo chuột xoay · Cuộn zoom', 'Drag to orbit · Scroll to zoom')}
        </span>
      </div>
    </div>
  );
}
