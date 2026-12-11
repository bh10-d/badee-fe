import { Box, Cpu, Play, RotateCcw, ShieldAlert, ShieldCheck, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { detectHardwareProfile, type GpuProfile, type GpuTier, getProfileForTier } from '@/lib/gpu-tier';
import { useI18n } from '@/lib/i18n';
import { type GcodeParseResult, parseGcodeText } from '@/lib/plate-parser';
import type { GcodeValidationResult } from '@/types';

interface Props {
  printerId: string;
  brand: string;
  model: string;
  liveLayer?: number | null;
  autoGcode?: { filename: string; text: string } | null;
  isPrintActive?: boolean;
  buildVolume?: { x: number; y: number; z: number } | null;
}

function getBuildVolume(brand: string, model: string): { x: number; y: number; z: number } {
  if (brand === 'bambu') {
    if (model === 'a1-mini') return { x: 180, y: 180, z: 180 };
    if (model === 'h2s') return { x: 340, y: 320, z: 340 };
    if (model.startsWith('h2') || model.startsWith('h3')) return { x: 350, y: 320, z: 325 };
    return { x: 256, y: 256, z: 256 };
  }
  if (brand === 'elegoo' && (model === 'cc1' || model === 'cc2')) return { x: 256, y: 256, z: 256 };
  if (brand === 'anycubic' && model === 'kobra-x') return { x: 260, y: 260, z: 260 };
  if (brand === 'flashforge') return { x: 256, y: 256, z: 256 };
  return { x: 250, y: 250, z: 250 };
}

/**
 * Hardware-adaptive 3D G-code Toolpath Viewer & Live Layer Simulator (Render-on-Demand, 0% idle CPU).
 * Supports 3-color layer preview (Printed / Current Active Layer / Ghost Remaining),
 * hardware safety validation, and direct 1-click Print Now.
 */
export default function BuildPlate3D({
  printerId,
  brand,
  model,
  liveLayer,
  autoGcode,
  isPrintActive = false,
  buildVolume = null,
}: Props) {
  const { bi } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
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

  const plate = useMemo(() => buildVolume ?? getBuildVolume(brand, model), [buildVolume, brand, model]);

  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<GcodeParseResult | null>(null);
  const [layerIdx, setLayerIdx] = useState<number>(1);
  const [singleLayer, setSingleLayer] = useState<boolean>(profile.defaultSingleLayer);
  const [showGhost, setShowGhost] = useState<boolean>(profile.tier !== 'low');
  const [followLive, setFollowLive] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printSuccess, setPrintSuccess] = useState<string | null>(null);
  const [validation, setValidation] = useState<GcodeValidationResult | null>(null);

  useEffect(() => {
    setSingleLayer(profile.defaultSingleLayer);
    setShowGhost(profile.tier !== 'low');
  }, [profile.defaultSingleLayer, profile.tier]);

  // Automatically load G-code sent from "Print .GCODE" and enable Follow Live
  useEffect(() => {
    if (!autoGcode) return;
    try {
      gcodeRawRef.current = autoGcode.text.length <= 50 * 1024 * 1024 ? autoGcode.text : null;
      const result = parseGcodeText(autoGcode.text, profile.maxGcodeSegments);
      setParsed(result);
      setFileName(autoGcode.filename);
      setFollowLive(true);
      setLayerIdx(liveLayer && liveLayer > 0 ? Math.max(1, Math.min(result.layers.length, liveLayer)) : 1);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [autoGcode, profile.maxGcodeSegments]);

  useEffect(() => {
    if (followLive && liveLayer && parsed) {
      setLayerIdx(Math.max(1, Math.min(parsed.layers.length, liveLayer)));
    }
  }, [followLive, liveLayer, parsed]);

  // Initialize Three.js scene (Render-on-Demand)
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

    const gridSize = Math.max(plate.x, plate.y);
    const gridAccent = brand === 'bambu' ? 0x00ae42 : brand === 'elegoo' ? 0xf1754e : 0x3b82f6;
    const grid = new THREE.GridHelper(gridSize, Math.round(gridSize / 10), gridAccent, 0x262b36);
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
      orbit.removeEventListener('change', renderOnce);
      orbit.dispose();
      modelGroup.traverse((obj) => {
        if ((obj as THREE.LineSegments).geometry) (obj as THREE.LineSegments).geometry.dispose();
        const mat = (obj as THREE.LineSegments).material;
        if (Array.isArray(mat)) {
          for (const m of mat) m.dispose();
        } else if (mat) {
          mat.dispose();
        }
      });
      plateGeo.dispose();
      plateMat.dispose();
      renderer.dispose();
      renderOnceRef.current = null;
      modelGroupRef.current = null;
    };
  }, [plate.x, plate.y, plate.z, profile.antialias, profile.pixelRatio, profile.tier]);

  // Rebuild 3-color G-code layers whenever parsed file or target layer changes
  useEffect(() => {
    const group = modelGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if ((child as THREE.LineSegments).geometry) (child as THREE.LineSegments).geometry.dispose();
      const mat = (child as THREE.LineSegments).material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else if (mat) {
        mat.dispose();
      }
    }

    if (!parsed || parsed.layers.length === 0) {
      renderOnceRef.current?.();
      return;
    }

    const targetIdx = Math.max(0, Math.min(parsed.layers.length - 1, layerIdx - 1));
    const startIdx = singleLayer ? targetIdx : profile.tier === 'medium' ? Math.max(0, targetIdx - 25) : 0;

    const halfX = plate.x / 2;
    const halfY = plate.y / 2;

    const buildLineGroup = (fromIdx: number, toIdx: number, color: number, opacity = 1) => {
      if (fromIdx > toIdx) return;
      let totalFloats = 0;
      for (let i = fromIdx; i <= toIdx; i++) totalFloats += parsed.layers[i].length;
      if (totalFloats === 0) return;

      const merged = new Float32Array(totalFloats);
      let cursor = 0;
      for (let i = fromIdx; i <= toIdx; i++) {
        merged.set(parsed.layers[i], cursor);
        cursor += parsed.layers[i].length;
      }
      for (let i = 0; i < merged.length; i += 3) {
        merged[i] -= halfX;
        merged[i + 1] -= halfY;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
      const mat = new THREE.LineBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
      });
      group.add(new THREE.LineSegments(geo, mat));
    };

    // 1. Printed layers (solid cyan/blue)
    if (!singleLayer && startIdx < targetIdx) {
      buildLineGroup(startIdx, targetIdx - 1, 0x38bdf8, 0.92);
    }
    // 2. Current active layer (bright amber)
    buildLineGroup(targetIdx, targetIdx, 0xf59e0b, 1);

    // 3. Remaining unprinted ghost layers
    if (showGhost && !singleLayer && targetIdx < parsed.layers.length - 1) {
      const ghostEnd =
        profile.tier === 'high'
          ? parsed.layers.length - 1
          : Math.min(parsed.layers.length - 1, targetIdx + 30);
      buildLineGroup(targetIdx + 1, ghostEnd, 0x64748b, 0.22);
    }

    renderOnceRef.current?.();
  }, [parsed, layerIdx, singleLayer, showGhost, plate.x, plate.y, plate.z, profile.tier]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setPrintSuccess(null);
    const sizeMb = file.size / (1024 * 1024);
    if (sizeMb > profile.maxFileMb) {
      setError(
        `File (${sizeMb.toFixed(1)} MB) exceeds safe limit for "${profile.tier.toUpperCase()}" GPU tier (${profile.maxFileMb} MB) to prevent browser lag.`,
      );
      return;
    }

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.gcode') && !lower.endsWith('.gco')) {
      setError('Please upload a sliced .gcode or .gco file (ready to print).');
      return;
    }

    setLoading(true);
    setValidation(null);
    gcodeRawRef.current = null;
    try {
      const text = await file.text();
      if (text.length <= 50 * 1024 * 1024) {
        gcodeRawRef.current = text;
      }
      const result = parseGcodeText(text, profile.maxGcodeSegments);
      setParsed(result);
      setLayerIdx(
        liveLayer && liveLayer > 0
          ? Math.max(1, Math.min(result.layers.length, liveLayer))
          : result.layers.length,
      );
      setFileName(file.name);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleValidateGcode = async () => {
    if (!fileName || !gcodeRawRef.current) {
      setError('G-code file exceeds 50MB safety validation cap.');
      return;
    }
    setValidating(true);
    setError(null);
    setPrintSuccess(null);
    try {
      const res = await api.validateGcode(printerId, fileName, gcodeRawRef.current);
      setValidation(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setValidating(false);
    }
  };

  const handlePrintLoadedGcode = async () => {
    if (!fileName || !gcodeRawRef.current) {
      setError('G-code file exceeds 50MB upload limit.');
      return;
    }
    setPrinting(true);
    setError(null);
    setPrintSuccess(null);
    try {
      const res = await api.uploadAndPrint(printerId, {
        filename: fileName,
        gcodeText: gcodeRawRef.current,
        startNow: true,
        autoLevel: true,
        slotIndex: 0,
      });
      setValidation(res.validation);
      setFollowLive(true);
      setPrintSuccess(`Uploaded & started printing "${res.filename}" on printer!`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPrinting(false);
    }
  };

  const resetCamera = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(plate.x * 0.95, plate.y * 0.95, plate.z * 0.85);
    controlsRef.current.target.set(0, 0, plate.z * 0.15);
    controlsRef.current.update();
    renderOnceRef.current?.();
  };

  return (
    <div className="space-y-3">
      {/* Top Toolbar: Load .GCODE + Reset View + Hardware Tier */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs hover:brightness-110">
            <Upload className="h-3.5 w-3.5" />
            {loading ? bi('Đang đọc...', 'Parsing...') : bi('Nạp .GCODE', 'Load .GCODE')}
            <input
              type="file"
              accept=".gcode,.gco"
              className="hidden"
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <Button type="button" variant="outline" size="sm" onClick={resetCamera}>
            <RotateCcw className="h-3.5 w-3.5" /> {bi('Đặt lại góc nhìn', 'Reset View')}
          </Button>
          <Badge variant="outline" className="tabular">
            <Box className="h-3 w-3" /> {plate.x}×{plate.y}×{plate.z}mm
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant={profile.tier === 'high' ? 'success' : profile.tier === 'medium' ? 'default' : 'warning'}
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
            <option value="auto">
              {bi('Tự động', 'Auto')} ({detected.tier})
            </option>
            <option value="low">{bi('Thấp (An toàn)', 'Low (Safe)')}</option>
            <option value="medium">{bi('Trung bình', 'Medium')}</option>
            <option value="high">{bi('Cao (GPU)', 'High (GPU)')}</option>
          </Select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/15 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </div>
      )}

      {/* WebGL Viewport */}
      <div className="relative">
        <div
          ref={containerRef}
          className="h-80 w-full overflow-hidden rounded-sm border border-border bg-muted"
        />
        {!parsed && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/25 px-4 text-center">
            <span className="text-xs font-medium text-foreground">
              {liveLayer != null
                ? bi(
                    `Máy đang in lớp ${liveLayer} — nạp file .GCODE để mô phỏng đường chạy trực tiếp`,
                    `Printer is live at Layer ${liveLayer} — load the .GCODE file to simulate live toolpath`,
                  )
                : bi(
                    'Nạp file .GCODE đã cắt lớp ở trên để xem từng lớp, kiểm tra an toàn & in',
                    'Load a sliced .GCODE file above to inspect layers, verify safety & print',
                  )}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {bi(
                'Các lệnh bắt đầu từ “In .GCODE” sẽ tự nạp vào đây cùng chế độ Theo dõi trực tiếp',
                'Jobs started via “Print .GCODE” load here automatically with Follow Live enabled',
              )}
            </span>
          </div>
        )}
      </div>

      {/* G-code Layer Slider + Verify Safety + Print Now */}
      {parsed && parsed.layers.length > 0 && (
        <div className="space-y-2.5 rounded-sm border border-border bg-muted p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 tabular">
            <span className="font-medium text-foreground">{fileName}</span>
            <span className="text-muted-foreground">
              {bi('Kích thước:', 'Size:')} {parsed.sizeMm.x} × {parsed.sizeMm.y} × {parsed.sizeMm.z} mm ·{' '}
              {parsed.layers.length} {bi('lớp', 'layers')} · {parsed.totalSegments.toLocaleString()}{' '}
              {bi('đoạn chạy', 'moves')}
              {parsed.truncated ? bi(' (giới hạn bảo vệ GPU)', ' (capped for GPU safety)') : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <span className="shrink-0 tabular text-muted-foreground">
              {bi('Lớp', 'Layer')} <strong className="text-foreground">{layerIdx}</strong>/
              {parsed.layers.length}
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
              <Checkbox checked={singleLayer} onCheckedChange={setSingleLayer} aria-label="Single Layer" />
              {bi('1 lớp đơn', 'Single Layer')}
            </label>
            {!singleLayer && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground">
                <Checkbox checked={showGhost} onCheckedChange={setShowGhost} aria-label="Ghost Remaining" />
                {bi('Bóng mờ', 'Ghost')}
              </label>
            )}
            {liveLayer != null && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground">
                <Checkbox checked={followLive} onCheckedChange={setFollowLive} aria-label="Follow Live" />
                {bi('Theo dõi live', 'Follow Live')}
              </label>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={validating || printing || !gcodeRawRef.current}
              onClick={() => void handleValidateGcode()}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {validating ? bi('Đang quét...', 'Scanning...') : bi('Kiểm tra an toàn', 'Verify Safety')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={printing || validating || isPrintActive || !gcodeRawRef.current}
              title={
                isPrintActive
                  ? bi('Khóa khi máy đang in', 'Locked while printer is actively printing')
                  : undefined
              }
              onClick={() => void handlePrintLoadedGcode()}
            >
              <Play className="h-3.5 w-3.5" />
              {printing
                ? bi('Đang gửi...', 'Sending...')
                : isPrintActive
                  ? bi('Đang in...', 'Printing...')
                  : bi('In ngay', 'Print Now')}
            </Button>
          </div>

          {printSuccess && (
            <div className="rounded-sm border border-success/40 bg-success/10 px-3 py-2 text-xs text-success">
              {printSuccess}
            </div>
          )}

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
                    ? bi(
                        'G-code đạt kiểm tra an toàn phần cứng & chính sách thuê',
                        'G-code Passed Hardware & Rental Policy Check',
                      )
                    : bi(
                        `Bị chặn — ${validation.violations.length} lỗi an toàn`,
                        `Blocked — ${validation.violations.length} Safety Violation(s)`,
                      )}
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
  );
}
