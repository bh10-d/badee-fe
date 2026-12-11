export type GpuTier = 'low' | 'medium' | 'high';

export interface GpuProfile {
  tier: GpuTier;
  rendererName: string;
  isSoftwareRenderer: boolean;
  maxFileMb: number;
  maxTriangles: number;
  maxGcodeSegments: number;
  pixelRatio: number;
  antialias: boolean;
  defaultSingleLayer: boolean;
}

const PROFILES: Record<GpuTier, Omit<GpuProfile, 'tier' | 'rendererName' | 'isSoftwareRenderer'>> = {
  low: {
    maxFileMb: 50,
    maxTriangles: 500_000,
    maxGcodeSegments: 600_000,
    pixelRatio: 1,
    antialias: false,
    defaultSingleLayer: true,
  },
  medium: {
    maxFileMb: 75,
    maxTriangles: 1_200_000,
    maxGcodeSegments: 1_200_000,
    pixelRatio: 1.5,
    antialias: true,
    defaultSingleLayer: true,
  },
  high: {
    maxFileMb: 150,
    maxTriangles: 2_500_000,
    maxGcodeSegments: 2_500_000,
    pixelRatio: 2,
    antialias: true,
    defaultSingleLayer: false,
  },
};

const SOFTWARE_RE = /swiftshader|llvmpipe|softpipe|microsoft basic render|mesa offscreen/i;
const DISCRETE_GPU_RE = /nvidia|geforce|rtx|gtx|quadro|radeon rx\s*[56789]|radeon pro|arc\s*a\d/i;
const INTEGRATED_RE = /intel|uhd|iris|hd graphics|mali|adreno|powervr|apple m/i;

export function getProfileForTier(
  tier: GpuTier,
  rendererName = 'Manual override',
  isSoftwareRenderer = false,
): GpuProfile {
  const base = PROFILES[tier];
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return {
    tier,
    rendererName,
    isSoftwareRenderer,
    ...base,
    pixelRatio: Math.min(dpr, base.pixelRatio),
  };
}

/**
 * Inspects client WebGL renderer string, CPU cores, and deviceMemory to classify
 * hardware into `low` (weak laptop / no discrete GPU / mobile), `medium`, or `high`.
 */
export function detectHardwareProfile(): GpuProfile {
  let rendererName = 'Unknown GPU';
  let isSoftwareRenderer = false;
  let webglAvailable = false;

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (gl) {
      webglAvailable = true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        const raw = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        if (typeof raw === 'string' && raw.trim()) {
          rendererName = raw.trim();
        }
      }
      // Release probe context immediately so we never leak a WebGL context slot
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    webglAvailable = false;
  }

  const cores = navigator.hardwareConcurrency || 4;
  const memGb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  isSoftwareRenderer = !webglAvailable || SOFTWARE_RE.test(rendererName);

  let tier: GpuTier = 'medium';
  if (isSoftwareRenderer || cores <= 4 || memGb <= 4) {
    tier = 'low';
  } else if (DISCRETE_GPU_RE.test(rendererName) && memGb >= 8) {
    tier = 'high';
  } else if (INTEGRATED_RE.test(rendererName)) {
    tier = cores >= 8 && memGb >= 8 ? 'medium' : 'low';
  }

  return getProfileForTier(tier, rendererName, isSoftwareRenderer);
}
