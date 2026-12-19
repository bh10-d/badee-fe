import * as THREE from 'three';

let elegooStlBufferPromise: Promise<ArrayBuffer | null> | null = null;
export function getElegooBuildplateStl(): Promise<ArrayBuffer | null> {
  if (!elegooStlBufferPromise) {
    elegooStlBufferPromise = fetch('/models/elegoo-cc-buildplate.stl')
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  }
  return elegooStlBufferPromise;
}

let elegooPlateTexPromise: Promise<THREE.Texture | null> | null = null;
export function getElegooBuildplateTexture(): Promise<THREE.Texture | null> {
  if (!elegooPlateTexPromise) {
    const loader = new THREE.TextureLoader();
    elegooPlateTexPromise = new Promise<THREE.Texture | null>((resolve) => {
      loader.load(
        '/textures/elegoo-cc-buildplate.png',
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 8;
          resolve(t);
        },
        undefined,
        () => resolve(null),
      );
    });
  }
  return elegooPlateTexPromise;
}

let anycubicStlBufferPromise: Promise<ArrayBuffer | null> | null = null;
export function getAnycubicKobraXBuildplateStl(): Promise<ArrayBuffer | null> {
  if (!anycubicStlBufferPromise) {
    anycubicStlBufferPromise = fetch('/models/anycubic-kobra-x-buildplate.stl')
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  }
  return anycubicStlBufferPromise;
}

export function getAnycubicKobraXBuildplateTexture(): Promise<THREE.Texture | null> {
  return getSvgCanvasTexture('/textures/anycubic-kobra-x-buildplate.svg', 1024, 1070);
}

let flashforgeStlBufferPromise: Promise<ArrayBuffer | null> | null = null;
export function getFlashForgeBuildplateStl(): Promise<ArrayBuffer | null> {
  if (!flashforgeStlBufferPromise) {
    flashforgeStlBufferPromise = fetch('/models/flashforge-c5p-buildplate.stl')
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  }
  return flashforgeStlBufferPromise;
}

let flashforgePlateTexPromise: Promise<THREE.Texture | null> | null = null;
export function getFlashForgeBuildplateTexture(): Promise<THREE.Texture | null> {
  if (!flashforgePlateTexPromise) {
    const loader = new THREE.TextureLoader();
    flashforgePlateTexPromise = new Promise<THREE.Texture | null>((resolve) => {
      loader.load(
        '/textures/flashforge-c5p-buildplate.png',
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 8;
          resolve(t);
        },
        undefined,
        () => resolve(null),
      );
    });
  }
  return flashforgePlateTexPromise;
}

export type BambuPlateVariant = 'x1' | 'a1m' | 'h2d';
const bambuStlCache = new Map<BambuPlateVariant, Promise<ArrayBuffer | null>>();
export function getBambuBuildplateStl(variant: BambuPlateVariant): Promise<ArrayBuffer | null> {
  const existing = bambuStlCache.get(variant);
  if (existing) return existing;
  const url =
    variant === 'a1m'
      ? '/models/bambu-a1m-buildplate.stl'
      : variant === 'h2d'
        ? '/models/bambu-h2d-buildplate.stl'
        : '/models/bambu-a1-x1-buildplate.stl';
  const p = fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null);
  bambuStlCache.set(variant, p);
  return p;
}

const svgTextureCache = new Map<string, Promise<THREE.Texture | null>>();
export function getSvgCanvasTexture(
  url: string,
  canvasW: number,
  canvasH: number,
): Promise<THREE.Texture | null> {
  const key = `${url}:${canvasW}x${canvasH}`;
  const existing = svgTextureCache.get(key);
  if (existing) return existing;
  const p = new Promise<THREE.Texture | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.clearRect(0, 0, canvasW, canvasH);
      ctx.drawImage(img, 0, 0, canvasW, canvasH);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  svgTextureCache.set(key, p);
  return p;
}

let bambuPeiGrainTex: THREE.CanvasTexture | null = null;
export function getBambuTexturedPeiGrain(): THREE.CanvasTexture {
  if (bambuPeiGrainTex) return bambuPeiGrainTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#33363b';
    ctx.fillRect(0, 0, size, size);
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < d.length; i += 4) {
      const n = (rand() - 0.5) * 20;
      const sparkle = rand() > 0.965 ? 16 : 0;
      d[i] = Math.max(0, Math.min(255, 52 + n + sparkle * 1.1));
      d[i + 1] = Math.max(0, Math.min(255, 54 + n + sparkle * 0.9));
      d[i + 2] = Math.max(0, Math.min(255, 58 + n + sparkle * 0.45));
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = 4;
  bambuPeiGrainTex = tex;
  return tex;
}

export function speedToRgb(speed: number, minS: number, maxS: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, (speed - minS) / Math.max(1, maxS - minS)));
  if (t < 0.25) {
    const k = t / 0.25;
    return [0.1, 0.4 + k * 0.5, 1.0];
  }
  if (t < 0.5) {
    const k = (t - 0.25) / 0.25;
    return [0.1, 0.9, 1.0 - k * 0.7];
  }
  if (t < 0.75) {
    const k = (t - 0.5) / 0.25;
    return [0.1 + k * 0.9, 0.9, 0.2];
  }
  const k = (t - 0.75) / 0.25;
  return [1.0, 0.9 - k * 0.72, 0.15];
}

const parsedStlGeoCache = new WeakMap<ArrayBuffer, THREE.BufferGeometry>();

export function buildGeometryFromBinaryStl(buffer: ArrayBuffer): THREE.BufferGeometry {
  const cached = parsedStlGeoCache.get(buffer);
  if (cached) return cached;
  const view = new DataView(buffer);
  const triCount = view.getUint32(80, true);
  const positions = new Float32Array(triCount * 9);
  let offset = 84;
  let p = 0;

  for (let i = 0; i < triCount; i++) {
    offset += 12;
    for (let v = 0; v < 3; v++) {
      positions[p++] = view.getFloat32(offset, true);
      positions[p++] = view.getFloat32(offset + 4, true);
      positions[p++] = view.getFloat32(offset + 8, true);
      offset += 12;
    }
    offset += 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  parsedStlGeoCache.set(buffer, geo);
  return geo;
}

export function createBedGridLines(widthMm: number, depthMm: number): THREE.LineSegments {
  const hw = widthMm / 2;
  const hd = depthMm / 2;
  const verts: number[] = [];
  const colors: number[] = [];

  const pushLine = (x1: number, z1: number, x2: number, z2: number, major: boolean) => {
    verts.push(x1, 0.03, z1, x2, 0.03, z2);
    const c = major ? 0.52 : 0.34;
    colors.push(c, c, c + 0.03, c, c, c + 0.03);
  };

  for (let x = 0; x <= widthMm; x += 10) {
    const major = x === 0 || x === widthMm || x % 50 === 0;
    pushLine(-hw + x, -hd, -hw + x, hd, major);
  }
  for (let y = 0; y <= depthMm; y += 10) {
    const major = y === 0 || y === depthMm || y % 50 === 0;
    pushLine(-hw, hd - y, hw, hd - y, major);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true }));
}

export function createKobraXFrontDecal(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
    ctx.beginPath();
    const cx = 72;
    const cy = 64;
    const r = 24;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '800 42px system-ui, -apple-system, sans-serif';
    ctx.fillText('ANYCUBIC', 112, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createCanvasPlaneLabel(
  text: string,
  color: string,
  widthMm: number,
  heightMm: number,
  fontPx: number,
): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, 8, canvas.height / 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(widthMm, heightMm),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export type PlateIconKind = 'delete' | 'orient' | 'arrange' | 'lock' | 'settings' | 'move_front';

/**
 * Renders a crisp high-DPI flat 3D icon tile matching BambuStudio / ElegooSlicer / Anycubic Slicer Next
 * PartPlate right-edge picking quads (lying flat on the build plate plane).
 */
export function createPlateActionIconTexture(
  kind: PlateIconKind,
  opts?: { active?: boolean; disabled?: boolean; darkTheme?: boolean },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const active = Boolean(opts?.active);
    const disabled = Boolean(opts?.disabled);
    const dark = Boolean(opts?.darkTheme);

    ctx.clearRect(0, 0, 128, 128);
    // Rounded square card matching PartPlate icons
    const pad = 8;
    const r = 14;
    ctx.beginPath();
    ctx.roundRect(pad, pad, 128 - pad * 2, 128 - pad * 2, r);
    ctx.fillStyle = active
      ? 'rgba(22, 119, 255, 0.16)'
      : dark
        ? 'rgba(30, 34, 42, 0.72)'
        : 'rgba(241, 245, 249, 0.82)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = active
      ? '#1677ff'
      : disabled
        ? dark
          ? 'rgba(148,163,184,0.28)'
          : 'rgba(100,116,139,0.3)'
        : dark
          ? 'rgba(148,163,184,0.72)'
          : 'rgba(100,116,139,0.72)';
    ctx.stroke();

    ctx.strokeStyle = active
      ? '#1677ff'
      : disabled
        ? dark
          ? 'rgba(148,163,184,0.32)'
          : 'rgba(100,116,139,0.35)'
        : dark
          ? '#cbd5e1'
          : '#475569';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (kind === 'delete') {
      // X icon
      ctx.beginPath();
      ctx.moveTo(40, 40);
      ctx.lineTo(88, 88);
      ctx.moveTo(88, 40);
      ctx.lineTo(40, 88);
      ctx.stroke();
    } else if (kind === 'orient') {
      // Auto-Orient diamond/cube + curved arrow
      ctx.beginPath();
      ctx.moveTo(64, 30);
      ctx.lineTo(94, 54);
      ctx.lineTo(64, 78);
      ctx.lineTo(34, 54);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(40, 92);
      ctx.lineTo(88, 92);
      ctx.stroke();
    } else if (kind === 'arrange') {
      // 4-tile Arrange grid
      ctx.strokeRect(32, 32, 26, 26);
      ctx.strokeRect(70, 32, 26, 26);
      ctx.strokeRect(32, 70, 26, 26);
      ctx.strokeRect(70, 70, 26, 26);
    } else if (kind === 'lock') {
      // Padlock (closed when active/locked, open shackle when unlocked)
      ctx.strokeRect(36, 58, 56, 40);
      ctx.beginPath();
      if (active) {
        ctx.arc(64, 56, 18, Math.PI, 0);
      } else {
        ctx.arc(64, 52, 18, Math.PI, -0.35);
      }
      ctx.stroke();
    } else if (kind === 'settings') {
      // Horizontal sliders icon
      ctx.beginPath();
      ctx.moveTo(30, 46);
      ctx.lineTo(98, 46);
      ctx.moveTo(30, 82);
      ctx.lineTo(98, 82);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(52, 46, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(78, 82, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'move_front') {
      // Up-arrow to top bar
      ctx.beginPath();
      ctx.moveTo(34, 34);
      ctx.lineTo(94, 34);
      ctx.moveTo(64, 94);
      ctx.lineTo(64, 46);
      ctx.moveTo(44, 64);
      ctx.lineTo(64, 44);
      ctx.lineTo(84, 64);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
