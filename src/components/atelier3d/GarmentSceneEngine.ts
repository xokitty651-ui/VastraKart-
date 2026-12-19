import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { FabricTextureType, FabricWeaveType, Garment3DConfig, ZariTrimType } from '../../types';

export type CameraPreset = 'atelier' | 'front' | 'back' | 'detail';
export type StudioLightingMood = 'atelier' | 'daylight' | 'evening';

const ZARI_HEX: Record<ZariTrimType, number> = {
  gold: 0xd4a446,
  silver: 0xcfd4db,
  tonal: 0x8e7255,
};

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const info = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    return info.includes('swiftshader') || info.includes('llvmpipe') || info.includes('software');
  } catch {
    return false;
  }
}

interface RealPhotoSwatchSpec {
  url: string;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  secondaryUrl?: string;
  secSx?: number;
  secSy?: number;
  secSw?: number;
  secSh?: number;
  contrastGain: number;
  highlightLift: number;
  heightGain: number;
  zariMixThreshold: number;
  zariMixStrength: number;
}

const WEAVE_PHOTO_SPECS: Record<FabricWeaveType, RealPhotoSwatchSpec> = {
  banarasi: {
    url: '/images/saree-blouse.jpg',
    sx: 0.68,
    sy: 0.13,
    sw: 0.19,
    sh: 0.23,
    secondaryUrl: '/images/wedding-wear.jpg',
    secSx: 0.58,
    secSy: 0.72,
    secSw: 0.14,
    secSh: 0.16,
    contrastGain: 0.42,
    highlightLift: 0.28,
    heightGain: 68,
    zariMixThreshold: 0.38,
    zariMixStrength: 0.62,
  },
  kanjeevaram: {
    url: '/images/saree-blouse.jpg',
    sx: 0.16,
    sy: 0.55,
    sw: 0.18,
    sh: 0.18,
    contrastGain: 0.36,
    highlightLift: 0.22,
    heightGain: 52,
    zariMixThreshold: 0.85,
    zariMixStrength: 0.26,
  },
  chanderi: {
    url: '/images/silk-craft.jpg',
    sx: 0.36,
    sy: 0.02,
    sw: 0.22,
    sh: 0.18,
    contrastGain: 0.34,
    highlightLift: 0.18,
    heightGain: 48,
    zariMixThreshold: 1.4,
    zariMixStrength: 0.12,
  },
  khadi: {
    url: '/images/silk-craft.jpg',
    sx: 0.36,
    sy: 0.02,
    sw: 0.22,
    sh: 0.18,
    secondaryUrl: '/images/kurti-ethnic.jpg',
    secSx: 0.43,
    secSy: 0.34,
    secSw: 0.16,
    secSh: 0.16,
    contrastGain: 0.46,
    highlightLift: 0.14,
    heightGain: 72,
    zariMixThreshold: 99,
    zariMixStrength: 0,
  },
  velvet: {
    url: '/images/bridal-lehenga.jpg',
    sx: 0.34,
    sy: 0.22,
    sw: 0.12,
    sh: 0.09,
    secondaryUrl: '/images/mens-jacket.jpg',
    secSx: 0.62,
    secSy: 0.62,
    secSw: 0.26,
    secSh: 0.26,
    contrastGain: 0.44,
    highlightLift: 0.18,
    heightGain: 34,
    zariMixThreshold: 99,
    zariMixStrength: 0,
  },
};

const ZARI_PHOTO_SPEC = {
  url: '/images/bridal-lehenga.jpg',
  sx: 0.45,
  sy: 0.65,
  sw: 0.15,
  sh: 0.16,
};

const swatchImageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadSwatchImage(url: string): Promise<HTMLImageElement | null> {
  const cached = swatchImageCache.get(url);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  swatchImageCache.set(url, promise);
  return promise;
}

function preloadAtelierFabricPhotos() {
  const urls = new Set<string>([ZARI_PHOTO_SPEC.url]);
  Object.values(WEAVE_PHOTO_SPECS).forEach((s) => {
    urls.add(s.url);
    if (s.secondaryUrl) urls.add(s.secondaryUrl);
  });
  urls.forEach((u) => {
    void loadSwatchImage(u);
  });
}

function writeToroidalNormalMap(
  height: Float32Array,
  size: number,
  strength: number,
  nctx: CanvasRenderingContext2D,
  normalImageData: ImageData
) {
  const out = normalImageData.data;
  const mask = size - 1;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1) & mask;
    const yp = (y + 1) & mask;
    const rowM = ym * size;
    const row0 = y * size;
    const rowP = yp * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;

      const tl = height[rowM + xm];
      const tm = height[rowM + x];
      const tr = height[rowM + xp];
      const ml = height[row0 + xm];
      const mr = height[row0 + xp];
      const bl = height[rowP + xm];
      const bm = height[rowP + x];
      const br = height[rowP + xp];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bm + br - (tl + 2 * tm + tr)) * strength;
      const dz = 255.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = dz * invLen;

      const idx = (row0 + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  nctx.putImageData(normalImageData, 0, 0);
}

function drawMirrorTiledPatch(
  img: HTMLImageElement,
  sxNorm: number,
  syNorm: number,
  swNorm: number,
  shNorm: number,
  size: number
): Float32Array {
  const half = size / 2;
  const scratch = document.createElement('canvas');
  scratch.width = size;
  scratch.height = size;
  const pctx = scratch.getContext('2d')!;

  const sx = Math.round(sxNorm * img.naturalWidth);
  const sy = Math.round(syNorm * img.naturalHeight);
  const sw = Math.max(32, Math.round(swNorm * img.naturalWidth));
  const sh = Math.max(32, Math.round(shNorm * img.naturalHeight));

  pctx.drawImage(img, sx, sy, sw, sh, 0, 0, half, half);

  pctx.save();
  pctx.translate(size, 0);
  pctx.scale(-1, 1);
  pctx.drawImage(img, sx, sy, sw, sh, 0, 0, half, half);
  pctx.restore();

  pctx.save();
  pctx.translate(0, size);
  pctx.scale(1, -1);
  pctx.drawImage(img, sx, sy, sw, sh, 0, 0, half, half);
  pctx.restore();

  pctx.save();
  pctx.translate(size, size);
  pctx.scale(-1, -1);
  pctx.drawImage(img, sx, sy, sw, sh, 0, 0, half, half);
  pctx.restore();

  const bytes = pctx.getImageData(0, 0, size, size).data;
  const lums = new Float32Array(size * size);
  for (let i = 0; i < lums.length; i++) {
    const j = i * 4;
    lums[i] = (0.299 * bytes[j] + 0.587 * bytes[j + 1] + 0.114 * bytes[j + 2]) / 255;
  }
  return lums;
}

function yarnHash(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function applyVertexTangents(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.index && geo.attributes.position && geo.attributes.normal && geo.attributes.uv) {
    try {
      geo.computeTangents();
    } catch {
      // safe fallback if tangent computation unavailable
    }
  }
  return geo;
}

function attachUV2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.attributes.uv && !geo.attributes.uv2) {
    geo.setAttribute('uv2', geo.attributes.uv);
  }
  return geo;
}

interface TextilePBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  sheenColorMap: THREE.CanvasTexture;
  normalScale: number;
  roughness: number;
  metalness: number;
  sheen: number;
  sheenRoughness: number;
  sheenColor: THREE.Color;
  clearcoat: number;
  clearcoatRoughness: number;
  iridescence: number;
  iridescenceIOR: number;
  anisotropy: number;
  anisotropyRotation: number;
  applyRealPhotographs: (isCancelled: () => boolean, onReady: () => void) => void;
}

interface FiberTextureSpec {
  threadPitch: number;
  repeatMul: number;
  baseRough255: number;
  roughness: number;
  normalStrength: number;
  normalScale: number;
  sheen: number;
  sheenRoughness: number;
  aniso: number;
  iridescence: number;
  iridescenceIOR: number;
  clearcoat: number;
  clearcoatRoughness: number;
  slubAmplitude: number;
  napNoiseAmp: number;
  heightDepth: number;
}

const FIBER_TEXTURE_SPECS: Record<FabricTextureType, FiberTextureSpec> = {
  silk: {
    threadPitch: 2,
    repeatMul: 1.35,
    baseRough255: 74,
    roughness: 0.72,
    normalStrength: 0.98,
    normalScale: 0.94,
    sheen: 1.0,
    sheenRoughness: 0.16,
    aniso: 0.88,
    iridescence: 0.28,
    iridescenceIOR: 1.42,
    clearcoat: 0.14,
    clearcoatRoughness: 0.3,
    slubAmplitude: 4,
    napNoiseAmp: 4,
    heightDepth: 18,
  },
  cotton: {
    threadPitch: 3,
    repeatMul: 1.05,
    baseRough255: 204,
    roughness: 0.94,
    normalStrength: 1.48,
    normalScale: 1.34,
    sheen: 0.5,
    sheenRoughness: 0.76,
    aniso: 0.04,
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    clearcoat: 0.0,
    clearcoatRoughness: 0.85,
    slubAmplitude: 9,
    napNoiseAmp: 10,
    heightDepth: 26,
  },
  linen: {
    threadPitch: 4,
    repeatMul: 0.88,
    baseRough255: 224,
    roughness: 0.98,
    normalStrength: 2.25,
    normalScale: 1.92,
    sheen: 0.35,
    sheenRoughness: 0.88,
    aniso: 0.02,
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    clearcoat: 0.0,
    clearcoatRoughness: 0.92,
    slubAmplitude: 34,
    napNoiseAmp: 14,
    heightDepth: 40,
  },
  wool: {
    threadPitch: 4,
    repeatMul: 0.92,
    baseRough255: 238,
    roughness: 1.0,
    normalStrength: 1.92,
    normalScale: 1.68,
    sheen: 0.96,
    sheenRoughness: 0.62,
    aniso: 0.08,
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    clearcoat: 0.0,
    clearcoatRoughness: 0.95,
    slubAmplitude: 12,
    napNoiseAmp: 28,
    heightDepth: 34,
  },
};

function computeFiberWeaveSignal(
  x: number,
  y: number,
  pitch: number,
  fiber: FabricTextureType,
  slubAmp: number
): { dom: number; yarnCross: boolean; slubOffset: number } {
  const warpIdx = Math.floor(x / pitch);
  const weftIdx = Math.floor(y / pitch);
  const warpFrac = (x % pitch) / pitch;
  const weftFrac = (y % pitch) / pitch;
  const warpPhase = Math.sin(warpFrac * Math.PI);
  const weftPhase = Math.sin(weftFrac * Math.PI);

  if (fiber === 'silk') {
    // Tight 4/1 satin-twill float producing sleek diagonal filament highlights
    const yarnCross = (warpIdx + weftIdx * 2) % 4 !== 0;
    const dom = yarnCross ? warpPhase * 0.9 + 0.1 : weftPhase * 0.75;
    const slubOffset = (yarnHash(warpIdx, 17) - 0.5) * slubAmp;
    return { dom, yarnCross, slubOffset };
  }

  if (fiber === 'linen') {
    // Open irregular 2x2 flax basket weave with visible organic slubs
    const slubW = (yarnHash(warpIdx, 91) - 0.5) * slubAmp;
    const slubF = (yarnHash(weftIdx, 17) - 0.5) * slubAmp;
    const bx = Math.floor(warpIdx / 2);
    const by = Math.floor(weftIdx / 2);
    const yarnCross = ((bx + by) & 1) === 0;
    const crossBias = yarnCross ? warpPhase : weftPhase;
    // Deep open weave pore at intersections
    const poreDip = Math.min(warpPhase, weftPhase) * 0.35;
    return {
      dom: crossBias * 0.88 + poreDip * 0.12,
      yarnCross,
      slubOffset: yarnCross ? slubW : slubF,
    };
  }

  if (fiber === 'wool') {
    // Worsted Herringbone chevron twill with soft lofted ridges
    const stripe = Math.floor(warpIdx / 6) & 1;
    const tw = stripe === 0 ? (warpIdx + weftIdx) % 4 : (warpIdx - weftIdx + 4000) % 4;
    const yarnCross = tw < 2;
    const ridgeWave = Math.sin(((tw + (yarnCross ? warpFrac : weftFrac)) / 4) * Math.PI * 2) * 0.25 + 0.5;
    const dom = THREE.MathUtils.clamp((yarnCross ? warpPhase : weftPhase) * 0.65 + ridgeWave * 0.35, 0, 1);
    const slubOffset = (yarnHash(warpIdx + weftIdx * 3, 53) - 0.5) * slubAmp;
    return { dom, yarnCross, slubOffset };
  }

  // 'cotton': Crisp symmetric 1/1 plain poplin weave
  const yarnCross = ((warpIdx + weftIdx) & 1) === 0;
  const dom = yarnCross ? warpPhase : weftPhase;
  const slubOffset = (yarnHash(yarnCross ? warpIdx : weftIdx, 31) - 0.5) * slubAmp;
  return { dom, yarnCross, slubOffset };
}

function createRealTextilePBRSet(
  weave: FabricWeaveType,
  baseHex: string,
  zariHex: number,
  anisotropyLevel: number,
  repeatCount = 4,
  texSize = 512,
  fabricTexture?: FabricTextureType
): TextilePBRSet {
  const size = texSize;
  const resolvedFiber: FabricTextureType =
    fabricTexture || (weave === 'khadi' ? 'linen' : weave === 'velvet' ? 'wool' : 'silk');
  const fiberSpec = FIBER_TEXTURE_SPECS[resolvedFiber];
  const effectiveRepeat = Math.max(2, Math.round(repeatCount * fiberSpec.repeatMul * 10) / 10);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nctx = normalCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = size;
  metalCanvas.height = size;
  const mctx = metalCanvas.getContext('2d')!;

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const actx = aoCanvas.getContext('2d')!;

  const sheenCanvas = document.createElement('canvas');
  sheenCanvas.width = size;
  sheenCanvas.height = size;
  const sctx = sheenCanvas.getContext('2d')!;

  const baseColor = new THREE.Color(baseHex);
  const br = baseColor.r * 255;
  const bg = baseColor.g * 255;
  const bb = baseColor.b * 255;

  const zariCol = new THREE.Color(zariHex);
  const zr = zariCol.r * 255;
  const zg = zariCol.g * 255;
  const zb = zariCol.b * 255;

  const sheenBaseColor = new THREE.Color(baseHex);
  if (resolvedFiber === 'silk' && (weave === 'kanjeevaram' || weave === 'banarasi')) {
    sheenBaseColor.lerp(zariCol, 0.34).offsetHSL(0.02, 0.06, 0.18);
  } else if (resolvedFiber === 'wool') {
    sheenBaseColor.lerp(new THREE.Color(0xf5efe6), 0.45);
  } else if (resolvedFiber === 'silk') {
    sheenBaseColor.lerp(new THREE.Color(0xffffff), 0.36);
  } else {
    sheenBaseColor.lerp(new THREE.Color(0xfaf0dc), 0.25);
  }
  const sbr = sheenBaseColor.r * 255;
  const sbg = sheenBaseColor.g * 255;
  const sbb = sheenBaseColor.b * 255;

  const colorData = ctx.createImageData(size, size);
  const roughData = rctx.createImageData(size, size);
  const metalData = mctx.createImageData(size, size);
  const aoData = actx.createImageData(size, size);
  const sheenData = sctx.createImageData(size, size);
  const normalImageData = nctx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  const threadPitch = fiberSpec.threadPitch;
  const baseRough255 = fiberSpec.baseRough255;

  // Synchronous physically modeled fiber weave + normal heightfield before optional photo overlay
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const { dom, yarnCross, slubOffset } = computeFiberWeaveSignal(
        x,
        y,
        threadPitch,
        resolvedFiber,
        fiberSpec.slubAmplitude
      );
      const micro = (yarnHash(x, y) - 0.5) * fiberSpec.napNoiseAmp;

      const idx = y * size + x;
      const p = idx * 4;
      const shift = (dom - 0.5) * (resolvedFiber === 'linen' ? 20 : 14) + slubOffset * 0.45 + micro * 0.35;
      heightField[idx] = 112 + dom * fiberSpec.heightDepth + slubOffset * 0.5 + micro * 0.55;

      colorData.data[p] = Math.min(255, Math.max(0, Math.round(br + shift)));
      colorData.data[p + 1] = Math.min(255, Math.max(0, Math.round(bg + shift)));
      colorData.data[p + 2] = Math.min(255, Math.max(0, Math.round(bb + shift)));
      colorData.data[p + 3] = 255;

      const rVal = Math.min(255, Math.max(38, Math.round(baseRough255 + (1 - dom) * 26 + micro * 0.35)));
      roughData.data[p] = rVal;
      roughData.data[p + 1] = rVal;
      roughData.data[p + 2] = rVal;
      roughData.data[p + 3] = 255;

      const syncMetal = resolvedFiber === 'silk' ? Math.round(dom * 12) : 0;
      metalData.data[p] = syncMetal;
      metalData.data[p + 1] = syncMetal;
      metalData.data[p + 2] = syncMetal;
      metalData.data[p + 3] = 255;

      const aoFloor = resolvedFiber === 'linen' ? 148 : 172;
      const aoVal = Math.min(255, Math.max(aoFloor, Math.round(208 + dom * 46 - (yarnCross ? 0 : 12))));
      aoData.data[p] = aoVal;
      aoData.data[p + 1] = aoVal;
      aoData.data[p + 2] = aoVal;
      aoData.data[p + 3] = 255;

      const sheenGain = 0.85 + dom * 0.25;
      sheenData.data[p] = Math.min(255, Math.max(0, Math.round(sbr * sheenGain)));
      sheenData.data[p + 1] = Math.min(255, Math.max(0, Math.round(sbg * sheenGain)));
      sheenData.data[p + 2] = Math.min(255, Math.max(0, Math.round(sbb * sheenGain)));
      sheenData.data[p + 3] = 255;
    }
  }

  ctx.putImageData(colorData, 0, 0);
  rctx.putImageData(roughData, 0, 0);
  mctx.putImageData(metalData, 0, 0);
  actx.putImageData(aoData, 0, 0);
  sctx.putImageData(sheenData, 0, 0);

  const normalStrength = fiberSpec.normalStrength;
  writeToroidalNormalMap(heightField, size, normalStrength, nctx, normalImageData);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(effectiveRepeat, effectiveRepeat);
  map.anisotropy = anisotropyLevel;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(effectiveRepeat, effectiveRepeat);
  normalMap.anisotropy = anisotropyLevel;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(effectiveRepeat, effectiveRepeat);
  roughnessMap.anisotropy = anisotropyLevel;

  const metalnessMap = new THREE.CanvasTexture(metalCanvas);
  metalnessMap.colorSpace = THREE.NoColorSpace;
  metalnessMap.wrapS = THREE.RepeatWrapping;
  metalnessMap.wrapT = THREE.RepeatWrapping;
  metalnessMap.repeat.set(effectiveRepeat, effectiveRepeat);
  metalnessMap.anisotropy = anisotropyLevel;

  const aoMap = new THREE.CanvasTexture(aoCanvas);
  aoMap.colorSpace = THREE.NoColorSpace;
  aoMap.wrapS = THREE.RepeatWrapping;
  aoMap.wrapT = THREE.RepeatWrapping;
  aoMap.repeat.set(effectiveRepeat, effectiveRepeat);
  aoMap.anisotropy = anisotropyLevel;

  const sheenColorMap = new THREE.CanvasTexture(sheenCanvas);
  sheenColorMap.colorSpace = THREE.SRGBColorSpace;
  sheenColorMap.wrapS = THREE.RepeatWrapping;
  sheenColorMap.wrapT = THREE.RepeatWrapping;
  sheenColorMap.repeat.set(effectiveRepeat, effectiveRepeat);
  sheenColorMap.anisotropy = anisotropyLevel;

  const applyRealPhotographs = (isCancelled: () => boolean, onReady: () => void) => {
    const spec = WEAVE_PHOTO_SPECS[weave];
    const tasks: Array<Promise<HTMLImageElement | null>> = [loadSwatchImage(spec.url)];
    if (spec.secondaryUrl) tasks.push(loadSwatchImage(spec.secondaryUrl));

    Promise.all(tasks).then(([primaryImg, secondaryImg]) => {
      if (!primaryImg || isCancelled() || !primaryImg.naturalWidth) return;

      const primaryLums = drawMirrorTiledPatch(primaryImg, spec.sx, spec.sy, spec.sw, spec.sh, size);
      let secondaryLums: Float32Array | null = null;
      if (
        secondaryImg &&
        secondaryImg.naturalWidth &&
        spec.secSx !== undefined &&
        spec.secSy !== undefined &&
        spec.secSw !== undefined &&
        spec.secSh !== undefined
      ) {
        secondaryLums = drawMirrorTiledPatch(secondaryImg, spec.secSx, spec.secSy, spec.secSw, spec.secSh, size);
      }

      const totalPx = size * size;
      const combined = new Float32Array(totalPx);
      let sum = 0;
      for (let i = 0; i < totalPx; i++) {
        const val = secondaryLums ? primaryLums[i] * 0.68 + secondaryLums[i] * 0.32 : primaryLums[i];
        combined[i] = val;
        sum += val;
      }
      const mean = sum / totalPx;
      let sqSum = 0;
      for (let i = 0; i < totalPx; i++) {
        const d = combined[i] - mean;
        sqSum += d * d;
      }
      const std = Math.max(0.045, Math.sqrt(sqSum / totalPx));

      const outColor = ctx.createImageData(size, size);
      const outRough = rctx.createImageData(size, size);
      const outMetal = mctx.createImageData(size, size);
      const outAo = actx.createImageData(size, size);
      const outSheen = sctx.createImageData(size, size);

      const baseLum = 0.299 * baseColor.r + 0.587 * baseColor.g + 0.114 * baseColor.b;
      const darkLift = baseLum < 0.2 ? 12 : 0;
      const lightDepth = baseLum > 0.72 ? 0.14 : 0;
      const photoBlendWeight = resolvedFiber === 'silk' ? 0.85 : resolvedFiber === 'cotton' ? 0.55 : 0.45;
      const zariMixAllowed = resolvedFiber === 'silk' || weave === 'banarasi' || weave === 'kanjeevaram';

      for (let i = 0; i < totalPx; i++) {
        const norm = THREE.MathUtils.clamp((combined[i] - mean) / std, -2.3, 2.3) * photoBlendWeight;
        const mul = Math.max(0.42, 1 + norm * (spec.contrastGain + lightDepth));
        const crownLift =
          resolvedFiber === 'silk' ? Math.max(0, norm - 0.55) * spec.highlightLift * 255 : 0;

        const x = i % size;
        const y = (i - x) / size;
        const { dom, yarnCross, slubOffset } = computeFiberWeaveSignal(
          x,
          y,
          threadPitch,
          resolvedFiber,
          fiberSpec.slubAmplitude
        );
        const microNap = (yarnHash(x, y) - 0.5) * (fiberSpec.napNoiseAmp * 0.004);
        const fiberRelief = (dom - 0.5) * (resolvedFiber === 'linen' ? 0.16 : resolvedFiber === 'wool' ? 0.12 : 0.08);
        const yarnMicro = 1.0 + fiberRelief + slubOffset * 0.0025 + microNap;

        let rr = darkLift + br * mul * yarnMicro + crownLift * (0.38 + 0.62 * baseColor.r);
        let gg = darkLift + bg * mul * yarnMicro + crownLift * (0.38 + 0.62 * baseColor.g);
        let bbOut = darkLift + bb * mul * yarnMicro + crownLift * (0.38 + 0.62 * baseColor.b);

        const zariMask =
          zariMixAllowed && spec.zariMixStrength > 0
            ? smoothstep(spec.zariMixThreshold, spec.zariMixThreshold + 1.1, norm) *
              spec.zariMixStrength *
              (resolvedFiber === 'silk' ? 1 : 0.45)
            : 0;
        if (zariMask > 0.005) {
          rr = rr * (1 - zariMask) + zr * mul * zariMask;
          gg = gg * (1 - zariMask) + zg * mul * zariMask;
          bbOut = bbOut * (1 - zariMask) + zb * mul * zariMask;
        }

        const j = i * 4;
        outColor.data[j] = Math.min(255, Math.max(0, Math.round(rr)));
        outColor.data[j + 1] = Math.min(255, Math.max(0, Math.round(gg)));
        outColor.data[j + 2] = Math.min(255, Math.max(0, Math.round(bbOut)));
        outColor.data[j + 3] = 255;

        const fiberHeightDelta = (dom - 0.5) * fiberSpec.heightDepth * 1.45 + slubOffset * 0.75 + microNap * 350;
        heightField[i] = Math.min(255, Math.max(0, 128 + norm * (spec.heightGain * 0.6) + fiberHeightDelta));

        const roughShift = -norm * 20 - zariMask * 85 + (0.5 - dom) * 28;
        const rVal = Math.min(255, Math.max(34, Math.round(baseRough255 + roughShift)));
        outRough.data[j] = rVal;
        outRough.data[j + 1] = rVal;
        outRough.data[j + 2] = rVal;
        outRough.data[j + 3] = 255;

        const zariMetallic = zariMask > 0.02 ? THREE.MathUtils.clamp(zariMask / 0.62, 0, 1) * 220 : 0;
        const baseDielectric = resolvedFiber === 'silk' ? 10 : 0;
        const mVal = Math.min(228, Math.max(0, Math.round(Math.max(baseDielectric, zariMetallic))));
        outMetal.data[j] = mVal;
        outMetal.data[j + 1] = mVal;
        outMetal.data[j + 2] = mVal;
        outMetal.data[j + 3] = 255;

        const sheenCrown = 0.84 + Math.max(0, norm) * 0.16 + (yarnCross ? 0.06 : -0.04);
        const srOut = sbr * sheenCrown * (1 - zariMask * 0.7) + zr * zariMask * 0.7;
        const sgOut = sbg * sheenCrown * (1 - zariMask * 0.7) + zg * zariMask * 0.7;
        const sbOut = sbb * sheenCrown * (1 - zariMask * 0.7) + zb * zariMask * 0.7;
        outSheen.data[j] = Math.min(255, Math.max(0, Math.round(srOut)));
        outSheen.data[j + 1] = Math.min(255, Math.max(0, Math.round(sgOut)));
        outSheen.data[j + 2] = Math.min(255, Math.max(0, Math.round(sbOut)));
        outSheen.data[j + 3] = 255;

        const aoVal = Math.min(255, Math.max(145, Math.round(215 + norm * 14 + (dom - 0.5) * 42)));
        outAo.data[j] = aoVal;
        outAo.data[j + 1] = aoVal;
        outAo.data[j + 2] = aoVal;
        outAo.data[j + 3] = 255;
      }

      ctx.putImageData(outColor, 0, 0);
      rctx.putImageData(outRough, 0, 0);
      mctx.putImageData(outMetal, 0, 0);
      actx.putImageData(outAo, 0, 0);
      sctx.putImageData(outSheen, 0, 0);
      writeToroidalNormalMap(heightField, size, normalStrength, nctx, normalImageData);

      map.needsUpdate = true;
      normalMap.needsUpdate = true;
      roughnessMap.needsUpdate = true;
      metalnessMap.needsUpdate = true;
      aoMap.needsUpdate = true;
      sheenColorMap.needsUpdate = true;
      onReady();
    });
  };

  return {
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    aoMap,
    sheenColorMap,
    normalScale: fiberSpec.normalScale,
    roughness: fiberSpec.roughness,
    metalness: resolvedFiber === 'silk' || weave === 'banarasi' || weave === 'kanjeevaram' ? 0.95 : 0.0,
    sheen: fiberSpec.sheen,
    sheenRoughness: fiberSpec.sheenRoughness,
    sheenColor: new THREE.Color(0xffffff),
    clearcoat: fiberSpec.clearcoat,
    clearcoatRoughness: fiberSpec.clearcoatRoughness,
    iridescence: fiberSpec.iridescence,
    iridescenceIOR: fiberSpec.iridescenceIOR,
    anisotropy: fiberSpec.aniso,
    anisotropyRotation: Math.PI * 0.25,
    applyRealPhotographs,
  };
}

function createRealZariPBRMaterial(
  zariHex: number,
  anisotropyLevel: number,
  activeTextures: THREE.Texture[],
  isCancelled: () => boolean,
  onReady: () => void
): THREE.MeshPhysicalMaterial {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nctx = normalCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const zCol = new THREE.Color(zariHex);
  ctx.fillStyle = `#${zCol.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  nctx.fillStyle = 'rgb(128,128,255)';
  nctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(84,84,84)';
  rctx.fillRect(0, 0, size, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 1.5);
  map.anisotropy = anisotropyLevel;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(6, 1.5);
  normalMap.anisotropy = anisotropyLevel;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 1.5);
  roughnessMap.anisotropy = anisotropyLevel;

  activeTextures.push(map, normalMap, roughnessMap);

  loadSwatchImage(ZARI_PHOTO_SPEC.url).then((img) => {
    if (!img || isCancelled() || !img.naturalWidth) return;
    const lums = drawMirrorTiledPatch(img, ZARI_PHOTO_SPEC.sx, ZARI_PHOTO_SPEC.sy, ZARI_PHOTO_SPEC.sw, ZARI_PHOTO_SPEC.sh, size);
    let mean = 0;
    for (let i = 0; i < lums.length; i++) mean += lums[i];
    mean /= lums.length;

    const cData = ctx.createImageData(size, size);
    const rData = rctx.createImageData(size, size);
    const nData = nctx.createImageData(size, size);
    const height = new Float32Array(size * size);

    for (let i = 0; i < lums.length; i++) {
      const rel = lums[i] - mean;
      const mul = THREE.MathUtils.clamp(1 + rel * 1.45, 0.45, 1.45);
      const j = i * 4;
      cData.data[j] = Math.min(255, Math.max(0, Math.round(zCol.r * 255 * mul)));
      cData.data[j + 1] = Math.min(255, Math.max(0, Math.round(zCol.g * 255 * mul)));
      cData.data[j + 2] = Math.min(255, Math.max(0, Math.round(zCol.b * 255 * mul)));
      cData.data[j + 3] = 255;

      height[i] = Math.min(255, Math.max(0, 128 + rel * 210));
      const rVal = Math.min(220, Math.max(40, Math.round(92 - rel * 110)));
      rData.data[j] = rVal;
      rData.data[j + 1] = rVal;
      rData.data[j + 2] = rVal;
      rData.data[j + 3] = 255;
    }

    ctx.putImageData(cData, 0, 0);
    rctx.putImageData(rData, 0, 0);
    writeToroidalNormalMap(height, size, 1.6, nctx, nData);

    map.needsUpdate = true;
    normalMap.needsUpdate = true;
    roughnessMap.needsUpdate = true;
    onReady();
  });

  return new THREE.MeshPhysicalMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap,
    roughness: 0.78,
    metalness: 0.72,
    sheen: 0.45,
    sheenRoughness: 0.3,
    sheenColor: new THREE.Color(zariHex).lerp(new THREE.Color(0xffffff), 0.35),
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
}

// Tailored bodice lathe with curved sweetheart/scoop neck & subtle princess-seam shaping
function createSculptedBodiceGeometry(
  points: THREE.Vector2[],
  segments = 64,
  opts: { frontNeckDip?: number; backNeckDip?: number; bustContour?: number } = {}
): THREE.LatheGeometry {
  const geo = new THREE.LatheGeometry(points, segments);
  const pos = geo.attributes.position;
  const maxY = points[points.length - 1].y;
  const minY = points[0].y;
  const frontDip = opts.frontNeckDip ?? 0.045;
  const backDip = opts.backNeckDip ?? 0.03;
  const bustContour = opts.bustContour ?? 0.012;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const theta = Math.atan2(z, x); // +sin(theta) is +Z (front), -sin(theta) is -Z (back)
    const frontFactor = Math.max(0, Math.sin(theta));
    const backFactor = Math.max(0, -Math.sin(theta));
    const tY = THREE.MathUtils.clamp((y - minY) / Math.max(0.001, maxY - minY), 0, 1);

    // Sculpt neckline curve near top edge
    if (tY > 0.72) {
      const neckWeight = smoothstep(0.72, 1.0, tY);
      const centerFrontFocus = Math.pow(frontFactor, 1.6);
      const centerBackFocus = Math.pow(backFactor, 1.4);
      y -= neckWeight * (centerFrontFocus * frontDip + centerBackFocus * backDip);
      pos.setY(i, y);
    }

    // Subtle tailored bust & waist contour + organic fabric micro-tension
    if (r > 0.05 && bustContour > 0) {
      const bustBand = Math.exp(-Math.pow((tY - 0.62) / 0.22, 2));
      const princessTwinPeak = Math.pow(Math.cos(theta * 2 + Math.PI * 0.5), 2) * frontFactor;
      const radialOffset = bustContour * bustBand * (0.45 * frontFactor + 0.55 * princessTwinPeak);
      const scale = (r + radialOffset) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  applyVertexTangents(geo);
  attachUV2(geo);
  return geo;
}

// Anatomical curved sleeve emerging smoothly from shoulder armhole (zero floating tube look)
function createTailoredSleeveGeometry(opts: {
  length: number;
  topRadius: number;
  cuffRadius: number;
  side: -1 | 1;
  shoulderX: number;
  shoulderY: number;
  armOutwardAngle: number;
  elbowBend?: number;
}): THREE.BufferGeometry {
  const radialSegs = 28;
  const lengthSegs = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const bend = opts.elbowBend ?? 0.025;
  for (let iy = 0; iy <= lengthSegs; iy++) {
    const v = iy / lengthSegs; // 0 = shoulder cap, 1 = cuff
    const baseR = THREE.MathUtils.lerp(opts.topRadius, opts.cuffRadius, Math.pow(v, 0.85));
    // Soft fabric gather ripple near mid-sleeve/elbow
    const clothRipple = Math.sin(v * Math.PI * 6) * 0.0022 * Math.sin(v * Math.PI);

    // Centerline curves gently outward & slightly forward toward cuff
    const armDist = v * opts.length;
    const cx = opts.shoulderX + opts.side * Math.sin(opts.armOutwardAngle) * armDist;
    const cy = opts.shoulderY - Math.cos(opts.armOutwardAngle) * armDist;
    const cz = Math.sin(v * Math.PI * 0.65) * bend;

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      // Shoulder cap slopes down naturally on outer shoulder
      const shoulderSlope = (1 - v) * 0.028 * (opts.side * Math.cos(theta) > 0 ? -0.6 : 0.35);
      const r = baseR + clothRipple + Math.sin(theta * 3 + v * 5) * 0.0018 * v;

      // Cross-section tilted along arm direction
      const localX = Math.cos(theta) * r;
      const localZ = Math.sin(theta) * r * 0.92;
      const vx = cx + localX * Math.cos(opts.armOutwardAngle * opts.side);
      const vy = cy + localX * Math.sin(opts.armOutwardAngle * opts.side) + shoulderSlope;
      const vz = cz + localZ;

      positions.push(vx, vy, vz);
      uvs.push(u * 1.4, v * 1.2);
    }
  }

  for (let iy = 0; iy < lengthSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * (radialSegs + 1) + ix;
      const b = a + radialSegs + 1;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  applyVertexTangents(geo);
  attachUV2(geo);
  return geo;
}

// Pleated skirt / kurti cloth lathe with natural multi-harmonic gravity folds
function createPleatedSkirtGeometry(
  points: THREE.Vector2[],
  segments = 88,
  pleatCount = 20,
  pleatAmplitude = 0.018
): THREE.LatheGeometry {
  const geo = new THREE.LatheGeometry(points, segments);
  const pos = geo.attributes.position;
  const maxY = points[points.length - 1].y;
  const minY = points[0].y;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.06) {
      const theta = Math.atan2(z, x);
      const dropRatio = THREE.MathUtils.clamp((maxY - y) / Math.max(0.01, maxY - minY), 0, 1);
      const foldWeight = smoothstep(0.02, 0.88, dropRatio);

      // Asymmetric organic fabric pleats (not uniform robotic teeth)
      const p1 = Math.sin(theta * pleatCount + dropRatio * 0.4);
      const p2 = 0.42 * Math.sin(theta * (pleatCount * 0.5) + 1.15);
      const p3 = 0.22 * Math.cos(theta * 3 - dropRatio * 1.4);
      const offset = (p1 + p2 + p3) * pleatAmplitude * (0.22 + 0.78 * foldWeight);

      const scale = (r + offset) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);

      // Subtle natural hem wave
      if (dropRatio > 0.82) {
        y += Math.sin(theta * pleatCount) * 0.004 * smoothstep(0.82, 1.0, dropRatio);
        pos.setY(i, y);
      }
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  applyVertexTangents(geo);
  attachUV2(geo);
  return geo;
}

// True multi-pleat flat cloth ribbon geometry for Dupatta / Yardage Drape (replaces cartoon TubeGeometry)
function createDrapedClothRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  opts: {
    startWidth: number;
    endWidth: number;
    lengthSegs?: number;
    widthSegs?: number;
    pleats?: number;
    pleatDepth?: number;
    rollTilt?: number;
  }
): THREE.BufferGeometry {
  const lengthSegs = opts.lengthSegs ?? 56;
  const widthSegs = opts.widthSegs ?? 20;
  const pleats = opts.pleats ?? 5;
  const pleatDepth = opts.pleatDepth ?? 0.007;
  const rollTilt = opts.rollTilt ?? 0.35;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let iy = 0; iy <= lengthSegs; iy++) {
    const v = iy / lengthSegs;
    const pt = curve.getPointAt(v);
    curve.getTangentAt(v, tangent).normalize();

    side.crossVectors(tangent, up);
    if (side.lengthSq() < 0.001) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    normal.crossVectors(side, tangent).normalize();

    // Gently fan out width from pinned shoulder to flowing pallu
    const halfW = 0.5 * THREE.MathUtils.lerp(opts.startWidth, opts.endWidth, Math.pow(v, 0.78));
    const twistAngle = rollTilt * Math.sin(v * Math.PI);

    for (let ix = 0; ix <= widthSegs; ix++) {
      const u = ix / widthSegs; // 0..1 across width
      const s = u * 2 - 1; // -1..1
      const pleatWave = Math.sin(u * Math.PI * pleats * 2) * pleatDepth * (0.4 + 0.6 * Math.sin(v * Math.PI));
      const edgeCurl = (s * s - 0.3) * 0.006;

      const offsetSide = s * halfW;
      const offsetNormal = pleatWave + edgeCurl;

      const cosT = Math.cos(twistAngle);
      const sinT = Math.sin(twistAngle);
      const rotSide = offsetSide * cosT - offsetNormal * sinT;
      const rotNorm = offsetSide * sinT + offsetNormal * cosT;

      const vx = pt.x + side.x * rotSide + normal.x * rotNorm;
      const vy = pt.y + side.y * rotSide + normal.y * rotNorm;
      const vz = pt.z + side.z * rotSide + normal.z * rotNorm;

      positions.push(vx, vy, vz);
      uvs.push(u * 0.85, v * 3.2);
    }
  }

  for (let iy = 0; iy < lengthSegs; iy++) {
    for (let ix = 0; ix < widthSegs; ix++) {
      const a = iy * (widthSegs + 1) + ix;
      const b = a + widthSegs + 1;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  applyVertexTangents(geo);
  attachUV2(geo);
  return geo;
}

// Soft sculpted folded cloth bolt with natural gravity sag
function createSoftFoldedBoltGeometry(width: number, height: number, depth: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, 18, 6, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / (width * 0.5);
    const ny = y / (height * 0.5);
    const nz = z / (depth * 0.5);

    // Round corners like softly folded fabric layers
    const cornerBlend = Math.pow(Math.max(0, Math.abs(nx) - 0.72) / 0.28, 2);
    y *= 1 - cornerBlend * 0.28;
    const zCorner = Math.pow(Math.max(0, Math.abs(nz) - 0.75) / 0.25, 2);
    y *= 1 - zCorner * 0.22;

    // Gentle fabric sag & fold tuck on top face
    if (ny > 0) {
      y -= Math.cos(nx * Math.PI * 0.5) * 0.004;
      y += Math.sin(nx * 10 + nz * 4) * 0.0012;
    }

    // Tuck side fold crease
    x *= 1 - Math.abs(ny) * 0.03;
    z *= 1 - Math.abs(ny) * 0.025;

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  applyVertexTangents(geo);
  attachUV2(geo);
  return geo;
}

export class GarmentSceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmrem: THREE.PMREMGenerator;
  private rootGroup: THREE.Group;
  private standGroup: THREE.Group;
  private garmentGroup: THREE.Group;

  private isSoftwareGl: boolean;
  private maxAnisotropy = 1;
  private needsRender = true;
  private autoRotate = true;
  private rafId = 0;
  private disposed = false;
  private rebuildToken = 0;

  private currentConfig: Garment3DConfig;
  private targetCameraPos = new THREE.Vector3(0.92, 1.36, 2.3);
  private targetLookAt = new THREE.Vector3(0, 1.04, 0);
  private isLerpingCamera = false;

  private currentScale = new THREE.Vector3(1, 1, 1);
  private targetScale = new THREE.Vector3(1, 1, 1);

  private activeTextures: THREE.Texture[] = [];
  private standTextures: THREE.Texture[] = [];
  private clothUniforms: Array<{ uTime: { value: number } }> = [];
  private clothClockTime = 0;
  private prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  private hemiLight!: THREE.HemisphereLight;
  private keyDirLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private softboxKeyLight?: THREE.RectAreaLight;
  private softboxFillLight?: THREE.RectAreaLight;
  private floorMat!: THREE.MeshStandardMaterial;
  private lightingMood: StudioLightingMood = 'atelier';

  constructor(container: HTMLElement, initialConfig: Garment3DConfig) {
    this.container = container;
    this.currentConfig = { ...initialConfig };

    preloadAtelierFabricPhotos();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.isSoftwareGl = detectSoftwareWebGL(this.renderer);
    this.maxAnisotropy = this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 640, container.clientHeight || 480);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf3ece0);
    this.scene.fog = new THREE.Fog(0xf3ece0, 5.5, 11.5);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.78;

    const aspect = (container.clientWidth || 640) / Math.max(1, container.clientHeight || 480);
    this.camera = new THREE.PerspectiveCamera(35, aspect, 0.1, 40);
    this.camera.position.copy(this.targetCameraPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.target.copy(this.targetLookAt);
    this.controls.minDistance = 1.1;
    this.controls.maxDistance = 4.0;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.autoRotate = !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.65;
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    this.setupStudioLighting();

    this.rootGroup = new THREE.Group();
    this.standGroup = new THREE.Group();
    this.garmentGroup = new THREE.Group();
    this.rootGroup.add(this.standGroup);
    this.rootGroup.add(this.garmentGroup);
    this.scene.add(this.rootGroup);

    this.buildAtelierStudioStage();
    this.rebuildGarment(this.currentConfig);

    window.addEventListener('resize', this.handleResize);
    this.startLoop();
  }

  private setupStudioLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xcabaa5, this.isSoftwareGl ? 0.92 : 0.58);
    this.scene.add(this.hemiLight);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();

      // Large softbox key & fill panels for luxury editorial fabric highlights
      this.softboxKeyLight = new THREE.RectAreaLight(0xfff4e4, 3.2, 2.6, 3.2);
      this.softboxKeyLight.position.set(2.4, 2.4, 2.6);
      this.softboxKeyLight.lookAt(0, 1.0, 0);
      this.scene.add(this.softboxKeyLight);

      this.softboxFillLight = new THREE.RectAreaLight(0xf6f0e6, 1.8, 2.4, 2.8);
      this.softboxFillLight.position.set(-2.6, 1.9, 2.0);
      this.softboxFillLight.lookAt(0, 1.0, 0);
      this.scene.add(this.softboxFillLight);
    }

    this.keyDirLight = new THREE.DirectionalLight(0xfff3e0, this.isSoftwareGl ? 1.15 : 0.95);
    this.keyDirLight.position.set(2.6, 4.0, 2.9);
    if (!this.isSoftwareGl) {
      this.keyDirLight.castShadow = true;
      this.keyDirLight.shadow.mapSize.set(1024, 1024);
      this.keyDirLight.shadow.camera.near = 0.5;
      this.keyDirLight.shadow.camera.far = 10;
      this.keyDirLight.shadow.camera.left = -1.6;
      this.keyDirLight.shadow.camera.right = 1.6;
      this.keyDirLight.shadow.camera.top = 2.2;
      this.keyDirLight.shadow.camera.bottom = -0.4;
      this.keyDirLight.shadow.bias = -0.0003;
      this.keyDirLight.shadow.normalBias = 0.015;
    }
    this.scene.add(this.keyDirLight);

    this.rimLight = new THREE.DirectionalLight(0xf3d7ac, 0.65);
    this.rimLight.position.set(-2.2, 2.4, -2.5);
    this.scene.add(this.rimLight);
  }

  public setLightingMood(mood: StudioLightingMood) {
    this.lightingMood = mood;
    if (mood === 'daylight') {
      const bg = new THREE.Color(0xf4f5f7);
      this.scene.background = bg;
      this.scene.fog = new THREE.Fog(bg, 5.5, 11.5);
      this.floorMat?.color.setHex(0xeceef2);
      this.hemiLight.color.setHex(0xffffff);
      this.hemiLight.groundColor.setHex(0xd2d6dc);
      this.hemiLight.intensity = this.isSoftwareGl ? 1.0 : 0.66;
      this.keyDirLight.color.setHex(0xfffdf8);
      this.keyDirLight.intensity = this.isSoftwareGl ? 1.2 : 1.05;
      this.rimLight.color.setHex(0xdbe8f8);
      this.rimLight.intensity = 0.72;
      this.softboxKeyLight?.color.setHex(0xffffff);
      if (this.softboxKeyLight) this.softboxKeyLight.intensity = 3.4;
      this.softboxFillLight?.color.setHex(0xf3f7fc);
      if (this.softboxFillLight) this.softboxFillLight.intensity = 2.0;
      this.scene.environmentIntensity = 0.85;
      this.renderer.toneMappingExposure = 1.06;
    } else if (mood === 'evening') {
      const bg = new THREE.Color(0x211b19);
      this.scene.background = bg;
      this.scene.fog = new THREE.Fog(bg, 5.5, 11.5);
      this.floorMat?.color.setHex(0x27201d);
      this.hemiLight.color.setHex(0xf7dfc2);
      this.hemiLight.groundColor.setHex(0x2c221d);
      this.hemiLight.intensity = this.isSoftwareGl ? 0.82 : 0.5;
      this.keyDirLight.color.setHex(0xffd79b);
      this.keyDirLight.intensity = this.isSoftwareGl ? 1.25 : 1.1;
      this.rimLight.color.setHex(0xffb86b);
      this.rimLight.intensity = 0.95;
      this.softboxKeyLight?.color.setHex(0xffdfba);
      if (this.softboxKeyLight) this.softboxKeyLight.intensity = 3.6;
      this.softboxFillLight?.color.setHex(0xc9b49c);
      if (this.softboxFillLight) this.softboxFillLight.intensity = 1.4;
      this.scene.environmentIntensity = 0.92;
      this.renderer.toneMappingExposure = 1.12;
    } else {
      const bg = new THREE.Color(0xf3ece0);
      this.scene.background = bg;
      this.scene.fog = new THREE.Fog(bg, 5.5, 11.5);
      this.floorMat?.color.setHex(0xf0e7d7);
      this.hemiLight.color.setHex(0xfffaf0);
      this.hemiLight.groundColor.setHex(0xcabaa5);
      this.hemiLight.intensity = this.isSoftwareGl ? 0.92 : 0.58;
      this.keyDirLight.color.setHex(0xfff3e0);
      this.keyDirLight.intensity = this.isSoftwareGl ? 1.15 : 0.95;
      this.rimLight.color.setHex(0xf3d7ac);
      this.rimLight.intensity = 0.65;
      this.softboxKeyLight?.color.setHex(0xfff4e4);
      if (this.softboxKeyLight) this.softboxKeyLight.intensity = 3.2;
      this.softboxFillLight?.color.setHex(0xf6f0e6);
      if (this.softboxFillLight) this.softboxFillLight.intensity = 1.8;
      this.scene.environmentIntensity = 0.78;
      this.renderer.toneMappingExposure = 1.05;
    }
    this.requestRender();
  }

  private buildAtelierStudioStage() {
    // Seamless studio floor
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0xf0e7d7,
      roughness: 0.95,
      metalness: 0.0,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(6.0, 64), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = !this.isSoftwareGl;
    this.standGroup.add(floor);

    // Subtle soft ambient occlusion shadow disc under plinth
    const aoCanvas = document.createElement('canvas');
    aoCanvas.width = 256;
    aoCanvas.height = 256;
    const actx = aoCanvas.getContext('2d')!;
    const grad = actx.createRadialGradient(128, 128, 28, 128, 128, 124);
    grad.addColorStop(0, 'rgba(34,24,18,0.28)');
    grad.addColorStop(0.55, 'rgba(34,24,18,0.12)');
    grad.addColorStop(1, 'rgba(34,24,18,0)');
    actx.fillStyle = grad;
    actx.fillRect(0, 0, 256, 256);
    const aoTex = new THREE.CanvasTexture(aoCanvas);
    aoTex.colorSpace = THREE.SRGBColorSpace;
    this.standTextures.push(aoTex);

    const aoDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false })
    );
    aoDisc.rotation.x = -Math.PI / 2;
    aoDisc.position.y = 0.002;
    this.standGroup.add(aoDisc);

    // Sheesham rosewood atelier plinth + antique brushed brass hardware
    const rosewoodMat = new THREE.MeshStandardMaterial({
      color: 0x3b2319,
      roughness: 0.68,
      metalness: 0.04,
    });
    const antiqueBrassMat = new THREE.MeshStandardMaterial({
      color: 0xb7904b,
      roughness: 0.42,
      metalness: 0.78,
    });

    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.036, 48), rosewoodMat);
    baseDisc.position.y = 0.018;
    baseDisc.receiveShadow = true;
    baseDisc.castShadow = true;
    this.standGroup.add(baseDisc);

    const brassCollarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.045, 32), antiqueBrassMat);
    brassCollarRing.position.y = 0.055;
    this.standGroup.add(brassCollarRing);

    const centerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 1.52, 24), antiqueBrassMat);
    centerPole.position.y = 0.78;
    centerPole.castShadow = true;
    this.standGroup.add(centerPole);

    // Real kora linen dressmaker mannequin torso
    const texSize = this.isSoftwareGl ? 256 : 512;
    const linenPBR = createRealTextilePBRSet('khadi', '#E2D6C1', 0xc7b392, this.maxAnisotropy, 5, texSize);
    this.standTextures.push(linenPBR.map, linenPBR.normalMap, linenPBR.roughnessMap, linenPBR.metalnessMap, linenPBR.sheenColorMap);
    linenPBR.applyRealPhotographs(() => this.disposed, () => {
      this.requestRender();
    });

    const linenMat = new THREE.MeshPhysicalMaterial({
      map: linenPBR.map,
      normalMap: linenPBR.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: linenPBR.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      sheen: 0.4,
      sheenRoughness: 0.88,
      sheenColor: linenPBR.sheenColor,
      sheenColorMap: linenPBR.sheenColorMap,
    });

    const torsoPts = [
      new THREE.Vector2(0.02, 0.75),
      new THREE.Vector2(0.172, 0.78),
      new THREE.Vector2(0.198, 0.92),
      new THREE.Vector2(0.148, 1.07),
      new THREE.Vector2(0.184, 1.24),
      new THREE.Vector2(0.204, 1.37),
      new THREE.Vector2(0.088, 1.445),
      new THREE.Vector2(0.054, 1.525),
      new THREE.Vector2(0.012, 1.54),
    ];
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 48), linenMat);
    torsoMesh.scale.set(1.06, 1, 0.76);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.standGroup.add(torsoMesh);

    const neckFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.024, 32), antiqueBrassMat);
    neckFinial.position.y = 1.545;
    this.standGroup.add(neckFinial);

    const finialKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 20, 16), antiqueBrassMat);
    finialKnob.position.y = 1.568;
    finialKnob.scale.set(1, 0.75, 1);
    this.standGroup.add(finialKnob);
  }

  private clearGarmentGroup() {
    this.clothUniforms = [];
    this.garmentGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      }
    });
    this.activeTextures.forEach((t) => t.dispose());
    this.activeTextures = [];
    while (this.garmentGroup.children.length > 0) {
      this.garmentGroup.remove(this.garmentGroup.children[0]);
    }
  }

  private applySubtleClothMotion(mat: THREE.MeshPhysicalMaterial, amplitude: number, speed: number) {
    if (this.isSoftwareGl || this.prefersReducedMotion || amplitude <= 0) return;
    const uTime = { value: this.clothClockTime };
    this.clothUniforms.push({ uTime });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float clothFreeWeight = smoothstep(0.95, 0.12, position.y) * smoothstep(0.08, 0.45, length(position.xz));
        float waveA = sin(uTime * ${speed.toFixed(2)} + position.x * 5.2 + position.z * 4.4);
        float waveB = cos(uTime * ${(speed * 0.72).toFixed(2)} + position.z * 6.0);
        transformed.x += waveA * ${amplitude.toFixed(4)} * clothFreeWeight;
        transformed.z += waveB * ${(amplitude * 0.8).toFixed(4)} * clothFreeWeight;`
      );
    };
  }

  public updateConfig(nextConfig: Garment3DConfig) {
    const geometryChanged =
      nextConfig.category !== this.currentConfig.category ||
      nextConfig.primaryColor !== this.currentConfig.primaryColor ||
      nextConfig.fabricWeave !== this.currentConfig.fabricWeave ||
      (nextConfig.fabricTexture || 'silk') !== (this.currentConfig.fabricTexture || 'silk') ||
      nextConfig.zariTrim !== this.currentConfig.zariTrim;

    this.currentConfig = { ...nextConfig };

    const chestScale = THREE.MathUtils.clamp(nextConfig.chestInches / 36, 0.84, 1.22);
    const waistScale = THREE.MathUtils.clamp(nextConfig.waistInches / 30, 0.84, 1.24);
    const xzScale = (chestScale + waistScale) * 0.5;
    const yScale = THREE.MathUtils.clamp(nextConfig.lengthFactor, 0.88, 1.15);
    this.targetScale.set(xzScale, yScale, xzScale);

    if (geometryChanged) {
      this.rebuildGarment(nextConfig);
    }
    this.requestRender();
  }

  public setCameraPreset(preset: CameraPreset) {
    this.isLerpingCamera = true;
    if (preset === 'front') {
      this.targetCameraPos.set(0, 1.32, 2.3);
      this.targetLookAt.set(0, 1.04, 0);
    } else if (preset === 'back') {
      this.targetCameraPos.set(0.15, 1.32, -2.3);
      this.targetLookAt.set(0, 1.04, 0);
    } else if (preset === 'detail') {
      this.targetCameraPos.set(0.54, 1.26, 1.18);
      this.targetLookAt.set(0, 1.12, 0);
    } else {
      this.targetCameraPos.set(0.92, 1.36, 2.3);
      this.targetLookAt.set(0, 1.04, 0);
    }
    this.requestRender();
  }

  public setAutoRotate(enabled: boolean) {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled && !this.isSoftwareGl;
    this.requestRender();
  }

  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private rebuildGarment(cfg: Garment3DConfig) {
    this.clearGarmentGroup();
    const token = ++this.rebuildToken;
    const isCancelled = () => this.disposed || token !== this.rebuildToken;

    const texSize = this.isSoftwareGl ? 512 : 1024;
    const zariHex = ZARI_HEX[cfg.zariTrim];
    const texData = createRealTextilePBRSet(
      cfg.fabricWeave,
      cfg.primaryColor,
      zariHex,
      this.maxAnisotropy,
      4,
      texSize,
      cfg.fabricTexture
    );
    this.activeTextures.push(
      texData.map,
      texData.normalMap,
      texData.roughnessMap,
      texData.metalnessMap,
      texData.aoMap,
      texData.sheenColorMap
    );
    texData.applyRealPhotographs(isCancelled, () => {
      this.requestRender();
    });

    const fabricMat = new THREE.MeshPhysicalMaterial({
      map: texData.map,
      normalMap: texData.normalMap,
      normalScale: new THREE.Vector2(texData.normalScale, texData.normalScale),
      roughnessMap: texData.roughnessMap,
      roughness: texData.roughness,
      metalnessMap: texData.metalnessMap,
      metalness: texData.metalness,
      aoMap: texData.aoMap,
      aoMapIntensity: 0.55,
      sheen: texData.sheen,
      sheenRoughness: texData.sheenRoughness,
      sheenColor: texData.sheenColor,
      sheenColorMap: texData.sheenColorMap,
      clearcoat: texData.clearcoat,
      clearcoatRoughness: texData.clearcoatRoughness,
      iridescence: texData.iridescence,
      iridescenceIOR: texData.iridescenceIOR,
      anisotropy: texData.anisotropy,
      anisotropyRotation: texData.anisotropyRotation,
      side: THREE.DoubleSide,
    });
    this.applySubtleClothMotion(fabricMat, 0.0055, 1.35);

    const zariMat = createRealZariPBRMaterial(zariHex, this.maxAnisotropy, this.activeTextures, isCancelled, () => {
      this.requestRender();
    });

    const accentHex = `#${new THREE.Color(cfg.primaryColor).offsetHSL(0, 0.03, -0.07).getHexString()}`;
    const accentPBR = createRealTextilePBRSet('kanjeevaram', accentHex, zariHex, this.maxAnisotropy, 4, texSize);
    this.activeTextures.push(
      accentPBR.map,
      accentPBR.normalMap,
      accentPBR.roughnessMap,
      accentPBR.metalnessMap,
      accentPBR.aoMap,
      accentPBR.sheenColorMap
    );
    accentPBR.applyRealPhotographs(isCancelled, () => {
      this.requestRender();
    });

    const accentSilkMat = new THREE.MeshPhysicalMaterial({
      map: accentPBR.map,
      normalMap: accentPBR.normalMap,
      normalScale: new THREE.Vector2(accentPBR.normalScale, accentPBR.normalScale),
      roughnessMap: accentPBR.roughnessMap,
      roughness: accentPBR.roughness,
      metalnessMap: accentPBR.metalnessMap,
      metalness: accentPBR.metalness,
      aoMap: accentPBR.aoMap,
      aoMapIntensity: 0.5,
      sheen: accentPBR.sheen,
      sheenRoughness: accentPBR.sheenRoughness,
      sheenColor: accentPBR.sheenColor,
      sheenColorMap: accentPBR.sheenColorMap,
      iridescence: accentPBR.iridescence,
      iridescenceIOR: accentPBR.iridescenceIOR,
      anisotropy: accentPBR.anisotropy,
      side: THREE.DoubleSide,
    });

    const dupattaHex = `#${new THREE.Color(cfg.primaryColor).lerp(new THREE.Color(0xfaf0dc), 0.24).getHexString()}`;
    const dupattaPBR = createRealTextilePBRSet('chanderi', dupattaHex, zariHex, this.maxAnisotropy, 5, texSize);
    this.activeTextures.push(
      dupattaPBR.map,
      dupattaPBR.normalMap,
      dupattaPBR.roughnessMap,
      dupattaPBR.metalnessMap,
      dupattaPBR.aoMap,
      dupattaPBR.sheenColorMap
    );
    dupattaPBR.applyRealPhotographs(isCancelled, () => {
      this.requestRender();
    });

    const sheerDupattaMat = new THREE.MeshPhysicalMaterial({
      map: dupattaPBR.map,
      normalMap: dupattaPBR.normalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughnessMap: dupattaPBR.roughnessMap,
      roughness: 0.84,
      metalnessMap: dupattaPBR.metalnessMap,
      metalness: 1.0,
      aoMap: dupattaPBR.aoMap,
      aoMapIntensity: 0.4,
      sheen: 0.9,
      sheenRoughness: 0.28,
      sheenColor: dupattaPBR.sheenColor,
      sheenColorMap: dupattaPBR.sheenColorMap,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.applySubtleClothMotion(sheerDupattaMat, 0.009, 1.55);

    const cat = cfg.category;
    const isOwnFabric = cat === 'Own Fabric';
    this.standGroup.visible = true;

    if (cat === 'Blouse') {
      // Sculpted Sweetheart-Neck Tailored Saree Blouse + Seamless Elbow Sleeves + Flush Zari Borders + Draped Dori
      const blousePts = [
        new THREE.Vector2(0.168, 1.07),
        new THREE.Vector2(0.188, 1.19),
        new THREE.Vector2(0.214, 1.29),
        new THREE.Vector2(0.204, 1.38),
        new THREE.Vector2(0.148, 1.435),
      ];
      const bodice = new THREE.Mesh(
        createSculptedBodiceGeometry(blousePts, 64, { frontNeckDip: 0.075, backNeckDip: 0.095, bustContour: 0.015 }),
        fabricMat
      );
      bodice.scale.set(1.08, 1, 0.79);
      bodice.castShadow = true;
      bodice.receiveShadow = true;
      this.garmentGroup.add(bodice);

      // Flush sculpted zari neckline collar piping matching front sweetheart & back deep U-cut
      const neckPipingPts = [new THREE.Vector2(0.148, 1.422), new THREE.Vector2(0.146, 1.437)];
      const neckPiping = new THREE.Mesh(
        createSculptedBodiceGeometry(neckPipingPts, 64, { frontNeckDip: 0.075, backNeckDip: 0.095, bustContour: 0 }),
        zariMat
      );
      neckPiping.scale.set(1.085, 1, 0.796);
      this.garmentGroup.add(neckPiping);

      // Flush woven zardozi waist border band
      const hemBandPts = [new THREE.Vector2(0.17, 1.068), new THREE.Vector2(0.176, 1.102)];
      const hemBorder = new THREE.Mesh(new THREE.LatheGeometry(hemBandPts, 64), zariMat);
      hemBorder.scale.set(1.08, 1, 0.79);
      this.garmentGroup.add(hemBorder);

      // Seamless contoured sleeves emerging from shoulder armholes
      ([-1, 1] as const).forEach((side) => {
        const sleeve = new THREE.Mesh(
          createTailoredSleeveGeometry({
            length: 0.25,
            topRadius: 0.068,
            cuffRadius: 0.053,
            side,
            shoulderX: side * 0.202,
            shoulderY: 1.385,
            armOutwardAngle: 0.34,
            elbowBend: 0.018,
          }),
          fabricMat
        );
        sleeve.castShadow = true;
        sleeve.receiveShadow = true;
        this.garmentGroup.add(sleeve);

        // Flush woven cuff trim band
        const cuffBand = new THREE.Mesh(
          createTailoredSleeveGeometry({
            length: 0.028,
            topRadius: 0.055,
            cuffRadius: 0.0545,
            side,
            shoulderX: side * (0.202 + Math.sin(0.34) * 0.222),
            shoulderY: 1.385 - Math.cos(0.34) * 0.222,
            armOutwardAngle: 0.34,
            elbowBend: 0.004,
          }),
          zariMat
        );
        this.garmentGroup.add(cuffBand);
      });

      // Natural curved back dori tie cords + sculpted latkan drops
      ([-1, 1] as const).forEach((side) => {
        const doriCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.042, 1.335, -0.155),
          new THREE.Vector3(side * 0.015, 1.32, -0.168),
          new THREE.Vector3(side * 0.028, 1.24, -0.172),
          new THREE.Vector3(side * 0.046, 1.16, -0.178),
        ]);
        const cord = new THREE.Mesh(new THREE.TubeGeometry(doriCurve, 16, 0.0028, 8, false), zariMat);
        this.garmentGroup.add(cord);

        const latkan = new THREE.Mesh(new THREE.LatheGeometry([
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.013, 0.008),
          new THREE.Vector2(0.009, 0.022),
          new THREE.Vector2(0.002, 0.032),
        ], 16), zariMat);
        latkan.position.set(side * 0.046, 1.128, -0.178);
        this.garmentGroup.add(latkan);
      });
    } else if (cat === 'Wedding Wear') {
      // Sculpted Choli + 22-Pleat Flowing Bridal Lehenga + Flush Zardozi Border + Multi-Pleat Chanderi Dupatta
      const choliPts = [
        new THREE.Vector2(0.166, 1.11),
        new THREE.Vector2(0.212, 1.26),
        new THREE.Vector2(0.202, 1.38),
        new THREE.Vector2(0.146, 1.435),
      ];
      const choli = new THREE.Mesh(
        createSculptedBodiceGeometry(choliPts, 64, { frontNeckDip: 0.072, backNeckDip: 0.085, bustContour: 0.014 }),
        fabricMat
      );
      choli.scale.set(1.08, 1, 0.79);
      choli.castShadow = true;
      this.garmentGroup.add(choli);

      // Sculpted bridal choli zari neckline & lower trim piping
      const choliNeckPts = [new THREE.Vector2(0.146, 1.422), new THREE.Vector2(0.145, 1.437)];
      const choliNeck = new THREE.Mesh(
        createSculptedBodiceGeometry(choliNeckPts, 64, { frontNeckDip: 0.072, backNeckDip: 0.085, bustContour: 0 }),
        zariMat
      );
      choliNeck.scale.set(1.085, 1, 0.795);
      this.garmentGroup.add(choliNeck);

      const choliHem = new THREE.Mesh(
        new THREE.LatheGeometry([new THREE.Vector2(0.168, 1.11), new THREE.Vector2(0.174, 1.138)], 64),
        zariMat
      );
      choliHem.scale.set(1.082, 1, 0.792);
      this.garmentGroup.add(choliHem);

      // Cap sleeves on bridal choli
      ([-1, 1] as const).forEach((side) => {
        const capSleeve = new THREE.Mesh(
          createTailoredSleeveGeometry({
            length: 0.14,
            topRadius: 0.066,
            cuffRadius: 0.058,
            side,
            shoulderX: side * 0.2,
            shoulderY: 1.385,
            armOutwardAngle: 0.36,
            elbowBend: 0.01,
          }),
          fabricMat
        );
        capSleeve.castShadow = true;
        this.garmentGroup.add(capSleeve);
      });

      const skirtPts = [
        new THREE.Vector2(0.56, 0.08),
        new THREE.Vector2(0.51, 0.24),
        new THREE.Vector2(0.41, 0.52),
        new THREE.Vector2(0.29, 0.82),
        new THREE.Vector2(0.168, 1.035),
      ];
      const lehengaGeo = createPleatedSkirtGeometry(skirtPts, 96, 22, 0.02);
      const lehenga = new THREE.Mesh(lehengaGeo, fabricMat);
      lehenga.scale.set(1.02, 1, 0.96);
      lehenga.castShadow = true;
      lehenga.receiveShadow = true;
      this.garmentGroup.add(lehenga);

      // Flush contoured bridal waistband
      const beltPts = [new THREE.Vector2(0.169, 1.01), new THREE.Vector2(0.179, 1.045)];
      const waistBelt = new THREE.Mesh(new THREE.LatheGeometry(beltPts, 64), zariMat);
      waistBelt.scale.set(1.02, 1, 0.96);
      this.garmentGroup.add(waistBelt);

      // Contoured pleated lower zardozi border matching the lehenga fold contour
      const hemBorderPts = [new THREE.Vector2(0.562, 0.082), new THREE.Vector2(0.532, 0.175)];
      const hemBand = new THREE.Mesh(createPleatedSkirtGeometry(hemBorderPts, 96, 22, 0.02), zariMat);
      hemBand.scale.set(1.022, 1, 0.962);
      this.garmentGroup.add(hemBand);

      // Real multi-pleat draped Chanderi dupatta sweeping across shoulder & waist
      const dupattaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.15, 1.44, -0.14),
        new THREE.Vector3(-0.17, 1.42, 0.04),
        new THREE.Vector3(-0.14, 1.24, 0.19),
        new THREE.Vector3(0.05, 1.04, 0.21),
        new THREE.Vector3(0.28, 0.72, 0.19),
        new THREE.Vector3(0.35, 0.34, 0.09),
      ]);
      const dupatta = new THREE.Mesh(
        createDrapedClothRibbonGeometry(dupattaCurve, {
          startWidth: 0.13,
          endWidth: 0.3,
          pleats: 5,
          pleatDepth: 0.007,
          rollTilt: 0.42,
        }),
        sheerDupattaMat
      );
      dupatta.castShadow = true;
      this.garmentGroup.add(dupatta);
    } else if (cat === "Men's Wear") {
      // Structured Tailored Bandhgala Jacket + Overlapped Front Placket + Contoured Sleeves + Folded Pocket Square + Creased Trousers
      const jacketPts = [
        new THREE.Vector2(0.218, 0.72),
        new THREE.Vector2(0.198, 0.92),
        new THREE.Vector2(0.178, 1.08),
        new THREE.Vector2(0.214, 1.29),
        new THREE.Vector2(0.222, 1.425),
        new THREE.Vector2(0.105, 1.462),
      ];
      const jacket = new THREE.Mesh(
        createSculptedBodiceGeometry(jacketPts, 64, { frontNeckDip: 0.012, backNeckDip: 0.005, bustContour: 0.008 }),
        fabricMat
      );
      jacket.scale.set(1.12, 1, 0.8);
      jacket.castShadow = true;
      jacket.receiveShadow = true;
      this.garmentGroup.add(jacket);

      // Stand Bandhgala Mandarin Collar hugging neck
      const collarPts = [
        new THREE.Vector2(0.105, 1.458),
        new THREE.Vector2(0.098, 1.495),
        new THREE.Vector2(0.092, 1.505),
      ];
      const collar = new THREE.Mesh(new THREE.LatheGeometry(collarPts, 48), accentSilkMat);
      collar.scale.set(1.06, 1, 0.85);
      this.garmentGroup.add(collar);

      // Fine antique shank buttons + subtle front placket seam
      for (let i = 0; i < 5; i++) {
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.005, 18), zariMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(0.014, 1.38 - i * 0.11, 0.176 - i * 0.005);
        this.garmentGroup.add(btn);
      }

      // Sculpted folded silk pocket square tucked into chest welt pocket
      const welt = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.01, 0.006), accentSilkMat);
      welt.position.set(0.096, 1.295, 0.168);
      welt.rotation.y = 0.25;
      this.garmentGroup.add(welt);

      const sqShape = new THREE.Shape();
      sqShape.moveTo(-0.026, 0);
      sqShape.lineTo(-0.018, 0.028);
      sqShape.lineTo(-0.002, 0.014);
      sqShape.lineTo(0.012, 0.032);
      sqShape.lineTo(0.026, 0);
      sqShape.closePath();
      const pocketSq = new THREE.Mesh(
        new THREE.ExtrudeGeometry(sqShape, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001 }),
        zariMat
      );
      pocketSq.position.set(0.096, 1.296, 0.168);
      pocketSq.rotation.y = 0.25;
      this.garmentGroup.add(pocketSq);

      // Seamless tailored sleeves & pressed trousers
      ([-1, 1] as const).forEach((side) => {
        const sleeve = new THREE.Mesh(
          createTailoredSleeveGeometry({
            length: 0.56,
            topRadius: 0.072,
            cuffRadius: 0.052,
            side,
            shoulderX: side * 0.212,
            shoulderY: 1.405,
            armOutwardAngle: 0.16,
            elbowBend: 0.026,
          }),
          fabricMat
        );
        sleeve.castShadow = true;
        sleeve.receiveShadow = true;
        this.garmentGroup.add(sleeve);

        const legPts = [
          new THREE.Vector2(0.064, 0.06),
          new THREE.Vector2(0.074, 0.36),
          new THREE.Vector2(0.088, 0.68),
          new THREE.Vector2(0.096, 0.76),
        ];
        const trouserLeg = new THREE.Mesh(new THREE.LatheGeometry(legPts, 32), accentSilkMat);
        trouserLeg.position.set(side * 0.094, 0, 0);
        trouserLeg.scale.set(0.95, 1, 1.06); // Subtle pressed trouser front depth
        trouserLeg.castShadow = true;
        trouserLeg.receiveShadow = true;
        this.garmentGroup.add(trouserLeg);
      });
    } else if (cat === 'Western Wear') {
      // Tailored Pleated Midi Wrap Dress + Draped Waist Sash Tie + Cap Sleeves
      const dressPts = [
        new THREE.Vector2(0.39, 0.24),
        new THREE.Vector2(0.33, 0.52),
        new THREE.Vector2(0.24, 0.82),
        new THREE.Vector2(0.165, 1.06),
        new THREE.Vector2(0.205, 1.27),
        new THREE.Vector2(0.202, 1.38),
        new THREE.Vector2(0.135, 1.435),
      ];
      const dress = new THREE.Mesh(createPleatedSkirtGeometry(dressPts, 84, 14, 0.013), fabricMat);
      dress.scale.set(1.07, 1, 0.82);
      dress.castShadow = true;
      dress.receiveShadow = true;
      this.garmentGroup.add(dress);

      // Flush fabric waist sash + hanging draped sash tails
      const sashPts = [new THREE.Vector2(0.166, 1.045), new THREE.Vector2(0.172, 1.085)];
      const belt = new THREE.Mesh(new THREE.LatheGeometry(sashPts, 56), accentSilkMat);
      belt.scale.set(1.075, 1, 0.825);
      this.garmentGroup.add(belt);

      const tieCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.09, 1.06, 0.14),
        new THREE.Vector3(0.11, 0.94, 0.18),
        new THREE.Vector3(0.125, 0.78, 0.21),
      ]);
      const sashTail = new THREE.Mesh(
        createDrapedClothRibbonGeometry(tieCurve, { startWidth: 0.036, endWidth: 0.054, pleats: 2, pleatDepth: 0.003 }),
        accentSilkMat
      );
      this.garmentGroup.add(sashTail);

      ([-1, 1] as const).forEach((side) => {
        const capSleeve = new THREE.Mesh(
          createTailoredSleeveGeometry({
            length: 0.16,
            topRadius: 0.068,
            cuffRadius: 0.058,
            side,
            shoulderX: side * 0.198,
            shoulderY: 1.385,
            armOutwardAngle: 0.38,
            elbowBend: 0.008,
          }),
          fabricMat
        );
        capSleeve.castShadow = true;
        this.garmentGroup.add(capSleeve);
      });
    } else if (isOwnFabric) {
      // Softly Folded Real-Fabric Yardage Bolts + Draped Pleated Pallu + Sculpted Shears on Sheesham Bench
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x4b2b1c, roughness: 0.72, metalness: 0.04 });
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.036, 0.42), woodMat);
      bench.position.set(0.32, 0.34, 0.22);
      bench.castShadow = true;
      bench.receiveShadow = true;
      this.garmentGroup.add(bench);

      const boltDefs: Array<{ hex: string; weave: FabricWeaveType }> = [
        { hex: cfg.primaryColor, weave: cfg.fabricWeave },
        { hex: '#C4882A', weave: 'banarasi' },
        { hex: '#1E4D3B', weave: 'khadi' },
      ];
      boltDefs.forEach((bDef, idx) => {
        let boltMat: THREE.MeshPhysicalMaterial;
        if (idx === 0) {
          boltMat = fabricMat;
        } else {
          const bPbr = createRealTextilePBRSet(bDef.weave, bDef.hex, zariHex, this.maxAnisotropy, 3, texSize);
          this.activeTextures.push(
            bPbr.map,
            bPbr.normalMap,
            bPbr.roughnessMap,
            bPbr.metalnessMap,
            bPbr.aoMap,
            bPbr.sheenColorMap
          );
          bPbr.applyRealPhotographs(isCancelled, () => {
            this.requestRender();
          });
          boltMat = new THREE.MeshPhysicalMaterial({
            map: bPbr.map,
            normalMap: bPbr.normalMap,
            normalScale: new THREE.Vector2(bPbr.normalScale, bPbr.normalScale),
            roughnessMap: bPbr.roughnessMap,
            roughness: bPbr.roughness,
            metalnessMap: bPbr.metalnessMap,
            metalness: bPbr.metalness,
            aoMap: bPbr.aoMap,
            aoMapIntensity: 0.5,
            sheen: bPbr.sheen,
            sheenRoughness: bPbr.sheenRoughness,
            sheenColor: bPbr.sheenColor,
            sheenColorMap: bPbr.sheenColorMap,
            iridescence: bPbr.iridescence,
            iridescenceIOR: bPbr.iridescenceIOR,
            anisotropy: bPbr.anisotropy,
          });
        }
        const bolt = new THREE.Mesh(createSoftFoldedBoltGeometry(0.34 - idx * 0.028, 0.056, 0.24), boltMat);
        bolt.position.set(0.25, 0.386 + idx * 0.056, 0.22);
        bolt.rotation.y = (idx - 1) * 0.09;
        bolt.castShadow = true;
        bolt.receiveShadow = true;
        this.garmentGroup.add(bolt);
      });

      // Flowing multi-pleat unstitched yardage cascading off mannequin shoulder onto table
      const drapeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.16, 1.44, -0.1),
        new THREE.Vector3(-0.15, 1.41, 0.08),
        new THREE.Vector3(-0.08, 1.15, 0.19),
        new THREE.Vector3(0.02, 0.78, 0.23),
        new THREE.Vector3(0.14, 0.45, 0.26),
      ]);
      const drapeMesh = new THREE.Mesh(
        createDrapedClothRibbonGeometry(drapeCurve, {
          startWidth: 0.14,
          endWidth: 0.34,
          pleats: 6,
          pleatDepth: 0.008,
          rollTilt: 0.25,
        }),
        fabricMat
      );
      drapeMesh.castShadow = true;
      drapeMesh.receiveShadow = true;
      this.garmentGroup.add(drapeMesh);

      // Flush woven zari pallu edge on lower drape
      const palluCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.11, 0.52, 0.255),
        new THREE.Vector3(0.145, 0.445, 0.262),
      ]);
      const pallu = new THREE.Mesh(
        createDrapedClothRibbonGeometry(palluCurve, {
          startWidth: 0.33,
          endWidth: 0.345,
          lengthSegs: 8,
          widthSegs: 20,
          pleats: 6,
          pleatDepth: 0.008,
          rollTilt: 0.25,
        }),
        zariMat
      );
      this.garmentGroup.add(pallu);

      // Sleek curved tailor shears (blades + finger loops)
      const shearsGroup = new THREE.Group();
      shearsGroup.position.set(0.55, 0.365, 0.22);
      shearsGroup.rotation.y = -0.35;
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, -0.006);
      bladeShape.lineTo(0.14, -0.002);
      bladeShape.lineTo(0.155, 0);
      bladeShape.lineTo(0.14, 0.004);
      bladeShape.lineTo(0, 0.007);
      bladeShape.closePath();
      const bGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.003, bevelEnabled: false });
      bGeo.rotateX(Math.PI / 2);

      const bladeA = new THREE.Mesh(bGeo, zariMat);
      bladeA.rotation.y = 0.12;
      const bladeB = new THREE.Mesh(bGeo, zariMat);
      bladeB.rotation.y = -0.14;
      shearsGroup.add(bladeA, bladeB);

      ([-1, 1] as const).forEach((s) => {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0035, 10, 24), zariMat);
        loop.rotation.x = Math.PI / 2;
        loop.position.set(-0.025, 0, s * 0.022);
        shearsGroup.add(loop);
      });
      this.garmentGroup.add(shearsGroup);
    } else {
      // Ethnic Wear (Anarkali / Kurti) & Custom Designs: Pleated Princess-Cut Kurti + Potli Placket + Flowing Dupatta
      const kurtiPts = [
        new THREE.Vector2(0.34, 0.42),
        new THREE.Vector2(0.28, 0.68),
        new THREE.Vector2(0.21, 0.92),
        new THREE.Vector2(0.172, 1.08),
        new THREE.Vector2(0.21, 1.28),
        new THREE.Vector2(0.204, 1.39),
        new THREE.Vector2(0.122, 1.445),
      ];
      const kurti = new THREE.Mesh(createPleatedSkirtGeometry(kurtiPts, 84, 16, 0.012), fabricMat);
      kurti.scale.set(1.08, 1, 0.8);
      kurti.castShadow = true;
      kurti.receiveShadow = true;
      this.garmentGroup.add(kurti);

      // Flush mandarin collar + zari hem border
      const collarPts = [new THREE.Vector2(0.122, 1.438), new THREE.Vector2(0.114, 1.468)];
      const collar = new THREE.Mesh(new THREE.LatheGeometry(collarPts, 48), zariMat);
      collar.scale.set(1.06, 1, 0.82);
      this.garmentGroup.add(collar);

      const hemPts = [new THREE.Vector2(0.342, 0.422), new THREE.Vector2(0.33, 0.468)];
      const hemBorder = new THREE.Mesh(createPleatedSkirtGeometry(hemPts, 84, 16, 0.012), zariMat);
      hemBorder.scale.set(1.082, 1, 0.802);
      this.garmentGroup.add(hemBorder);

      // Delicate potli buttons along neckline placket
      for (let i = 0; i < 4; i++) {
        const potli = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 12, 12), zariMat);
        potli.position.set(0, 1.41 - i * 0.045, 0.165);
        this.garmentGroup.add(potli);
      }

      ([-1, 1] as const).forEach((side) => {
        const sleeve = new THREE.Mesh(
          createTailoredSleeveGeometry({
            length: 0.4,
            topRadius: 0.068,
            cuffRadius: 0.049,
            side,
            shoulderX: side * 0.202,
            shoulderY: 1.39,
            armOutwardAngle: 0.22,
            elbowBend: 0.02,
          }),
          fabricMat
        );
        sleeve.castShadow = true;
        sleeve.receiveShadow = true;
        this.garmentGroup.add(sleeve);
      });

      // Flowing pleated Chanderi dupatta over shoulder
      const dupattaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.15, 1.44, -0.14),
        new THREE.Vector3(-0.17, 1.42, 0.04),
        new THREE.Vector3(-0.15, 1.24, 0.18),
        new THREE.Vector3(-0.21, 0.85, 0.21),
        new THREE.Vector3(-0.25, 0.44, 0.14),
      ]);
      const dupatta = new THREE.Mesh(
        createDrapedClothRibbonGeometry(dupattaCurve, {
          startWidth: 0.12,
          endWidth: 0.26,
          pleats: 5,
          pleatDepth: 0.0065,
          rollTilt: 0.2,
        }),
        sheerDupattaMat
      );
      dupatta.castShadow = true;
      this.garmentGroup.add(dupatta);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public requestRender() {
    this.needsRender = true;
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || 640;
    const h = Math.max(1, this.container.clientHeight || 480);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  };

  private startLoop() {
    let lastTime = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!this.isSoftwareGl && !this.prefersReducedMotion && this.clothUniforms.length > 0) {
        this.clothClockTime += dt;
        for (let i = 0; i < this.clothUniforms.length; i++) {
          this.clothUniforms[i].uTime.value = this.clothClockTime;
        }
        this.needsRender = true;
      }

      if (this.currentScale.distanceToSquared(this.targetScale) > 0.00001) {
        this.currentScale.x = THREE.MathUtils.damp(this.currentScale.x, this.targetScale.x, 8, dt);
        this.currentScale.y = THREE.MathUtils.damp(this.currentScale.y, this.targetScale.y, 8, dt);
        this.currentScale.z = THREE.MathUtils.damp(this.currentScale.z, this.targetScale.z, 8, dt);
        this.garmentGroup.scale.copy(this.currentScale);
        this.needsRender = true;
      }

      if (this.isLerpingCamera) {
        this.camera.position.lerp(this.targetCameraPos, 0.12);
        this.controls.target.lerp(this.targetLookAt, 0.12);
        if (this.camera.position.distanceTo(this.targetCameraPos) < 0.02) {
          this.isLerpingCamera = false;
        }
        this.needsRender = true;
      }

      const moved = this.controls.update();
      if (moved || (this.autoRotate && !this.isSoftwareGl)) {
        this.needsRender = true;
      }

      if (this.needsRender) {
        this.needsRender = false;
        this.renderer.render(this.scene, this.camera);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.clearGarmentGroup();
    this.standTextures.forEach((t) => t.dispose());
    this.standTextures = [];
    this.standGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      }
    });
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
