import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function writeNormalFromHeight(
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
      const dx =
        (height[rowM + xp] +
          2 * height[row0 + xp] +
          height[rowP + xp] -
          (height[rowM + xm] + 2 * height[row0 + xm] + height[rowP + xm])) *
        strength;
      const dy =
        (height[rowP + xm] +
          2 * height[rowP + x] +
          height[rowP + xp] -
          (height[rowM + xm] + 2 * height[rowM + x] + height[rowM + xp])) *
        strength;
      const dz = 255.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (row0 + x) * 4;
      out[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  nctx.putImageData(normalImageData, 0, 0);
}

function createHeroSilkTextures(size: number, anisotropy: number, onReady: () => void) {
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

  const baseCol = new THREE.Color('#6D1B2D');
  const zariCol = new THREE.Color('#D4A446');
  const height = new Float32Array(size * size);
  const cImg = ctx.createImageData(size, size);
  const rImg = rctx.createImageData(size, size);
  const nImg = nctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const ey = Math.min(y, size - 1 - y) / size;
    for (let x = 0; x < size; x++) {
      const ex = Math.min(x, size - 1 - x) / size;
      const edgeDist = Math.min(ey, ex);
      const isZariBorder = edgeDist < 0.095 && edgeDist > 0.024;
      const weave = ((Math.floor(x / 3) + Math.floor(y / 3)) & 1) === 0 ? 1.04 : 0.94;
      const i = y * size + x;
      const j = i * 4;
      const col = isZariBorder ? zariCol : baseCol;
      cImg.data[j] = Math.min(255, Math.round(col.r * 255 * weave));
      cImg.data[j + 1] = Math.min(255, Math.round(col.g * 255 * weave));
      cImg.data[j + 2] = Math.min(255, Math.round(col.b * 255 * weave));
      cImg.data[j + 3] = 255;

      height[i] = (weave > 1 ? 148 : 112) + (isZariBorder ? 28 : 0);
      const rVal = isZariBorder ? 70 : 110;
      rImg.data[j] = rVal;
      rImg.data[j + 1] = rVal;
      rImg.data[j + 2] = rVal;
      rImg.data[j + 3] = 255;
    }
  }
  ctx.putImageData(cImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);
  writeNormalFromHeight(height, size, 1.3, nctx, nImg);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = anisotropy;

  let cancelled = false;
  Promise.all([loadImageSafe('/images/saree-blouse.jpg'), loadImageSafe('/images/bridal-lehenga.jpg')]).then(
    ([silkImg, zariImg]) => {
      if (cancelled || !silkImg || !silkImg.naturalWidth) return;

      const half = size / 2;
      const pCanvas = document.createElement('canvas');
      pCanvas.width = size;
      pCanvas.height = size;
      const pctx = pCanvas.getContext('2d')!;
      const sx = Math.round(0.68 * silkImg.naturalWidth);
      const sy = Math.round(0.13 * silkImg.naturalHeight);
      const sw = Math.max(32, Math.round(0.19 * silkImg.naturalWidth));
      const sh = Math.max(32, Math.round(0.23 * silkImg.naturalHeight));

      pctx.drawImage(silkImg, sx, sy, sw, sh, 0, 0, half, half);
      pctx.save();
      pctx.translate(size, 0);
      pctx.scale(-1, 1);
      pctx.drawImage(silkImg, sx, sy, sw, sh, 0, 0, half, half);
      pctx.restore();
      pctx.save();
      pctx.translate(0, size);
      pctx.scale(1, -1);
      pctx.drawImage(silkImg, sx, sy, sw, sh, 0, 0, half, half);
      pctx.restore();
      pctx.save();
      pctx.translate(size, size);
      pctx.scale(-1, -1);
      pctx.drawImage(silkImg, sx, sy, sw, sh, 0, 0, half, half);
      pctx.restore();

      const photoBytes = pctx.getImageData(0, 0, size, size).data;
      let zariBytes: Uint8ClampedArray | null = null;
      if (zariImg && zariImg.naturalWidth) {
        const zCanvas = document.createElement('canvas');
        zCanvas.width = size;
        zCanvas.height = size;
        const zctx = zCanvas.getContext('2d')!;
        zctx.drawImage(
          zariImg,
          Math.round(0.45 * zariImg.naturalWidth),
          Math.round(0.65 * zariImg.naturalHeight),
          Math.max(32, Math.round(0.15 * zariImg.naturalWidth)),
          Math.max(32, Math.round(0.16 * zariImg.naturalHeight)),
          0,
          0,
          size,
          size
        );
        zariBytes = zctx.getImageData(0, 0, size, size).data;
      }

      const lums = new Float32Array(size * size);
      let mean = 0;
      for (let i = 0; i < lums.length; i++) {
        const j = i * 4;
        const lum = (0.299 * photoBytes[j] + 0.587 * photoBytes[j + 1] + 0.114 * photoBytes[j + 2]) / 255;
        lums[i] = lum;
        mean += lum;
      }
      mean /= lums.length;

      for (let y = 0; y < size; y++) {
        const ey = Math.min(y, size - 1 - y) / size;
        for (let x = 0; x < size; x++) {
          const ex = Math.min(x, size - 1 - x) / size;
          const edge = Math.min(ex, ey);
          const inZariBand = edge < 0.105 && edge > 0.022;
          const inInnerPiping = edge >= 0.105 && edge < 0.118;

          const i = y * size + x;
          const j = i * 4;
          const rel = lums[i] - mean;
          const mul = THREE.MathUtils.clamp(1 + rel * 2.1, 0.52, 1.48);

          const motifBoost = smoothstep(0.03, 0.14, rel) * 0.55;
          let rOut = (baseCol.r * (1 - motifBoost) + zariCol.r * motifBoost) * 255 * mul;
          let gOut = (baseCol.g * (1 - motifBoost) + zariCol.g * motifBoost) * 255 * mul;
          let bOut = (baseCol.b * (1 - motifBoost) + zariCol.b * motifBoost) * 255 * mul;
          let roughVal = Math.min(220, Math.max(46, Math.round(108 - rel * 180 - motifBoost * 45)));
          let hVal = 128 + rel * 240;

          if (inZariBand || inInnerPiping) {
            const zMul = zariBytes
              ? THREE.MathUtils.clamp(
                  (0.299 * zariBytes[j] + 0.587 * zariBytes[j + 1] + 0.114 * zariBytes[j + 2]) / 135,
                  0.55,
                  1.42
                )
              : mul;
            rOut = zariCol.r * 255 * zMul;
            gOut = zariCol.g * 255 * zMul;
            bOut = zariCol.b * 255 * zMul;
            roughVal = inInnerPiping ? 58 : 74;
            hVal = 148 + (zMul - 1) * 160;
          }

          cImg.data[j] = Math.min(255, Math.max(0, Math.round(rOut)));
          cImg.data[j + 1] = Math.min(255, Math.max(0, Math.round(gOut)));
          cImg.data[j + 2] = Math.min(255, Math.max(0, Math.round(bOut)));
          cImg.data[j + 3] = 255;

          rImg.data[j] = roughVal;
          rImg.data[j + 1] = roughVal;
          rImg.data[j + 2] = roughVal;
          rImg.data[j + 3] = 255;
          height[i] = Math.min(255, Math.max(0, hVal));
        }
      }

      ctx.putImageData(cImg, 0, 0);
      rctx.putImageData(rImg, 0, 0);
      writeNormalFromHeight(height, size, 1.45, nctx, nImg);

      map.needsUpdate = true;
      normalMap.needsUpdate = true;
      roughnessMap.needsUpdate = true;
      onReady();
    }
  );

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      cancelled = true;
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

function createVastraKartBagFaceTextures(anisotropy: number) {
  const w = 1024;
  const h = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = w;
  metalCanvas.height = h;
  const mctx = metalCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = '#FAF5EB';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 6500; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.123) % 1;
    const px = Math.abs(x) * w;
    const py = Math.abs(y) * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(109, 27, 45, 0.025)' : 'rgba(196, 136, 42, 0.03)';
    ctx.fillRect(px, py, 2, 2);
  }

  ctx.fillStyle = '#6D1B2D';
  ctx.fillRect(0, h * 0.8, w, h * 0.2);

  ctx.strokeStyle = '#C4882A';
  ctx.lineWidth = 4;
  ctx.strokeRect(44, 44, w - 88, h - 88);
  ctx.lineWidth = 2;
  ctx.strokeRect(60, 60, w - 120, h * 0.8 - 76);

  mctx.fillStyle = '#050505';
  mctx.fillRect(0, 0, w, h);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, w, h);

  mctx.strokeStyle = '#dcdcdc';
  mctx.lineWidth = 4;
  mctx.strokeRect(44, 44, w - 88, h - 88);
  mctx.lineWidth = 2;
  mctx.strokeRect(60, 60, w - 120, h * 0.8 - 76);

  rctx.strokeStyle = '#383838';
  rctx.lineWidth = 4;
  rctx.strokeRect(44, 44, w - 88, h - 88);

  const cx = w / 2;
  const cy = h * 0.34;
  const drawCrest = (target: CanvasRenderingContext2D, stroke: string, fill: string) => {
    target.save();
    target.translate(cx, cy);
    target.strokeStyle = stroke;
    target.fillStyle = fill;
    target.lineWidth = 3.5;

    target.beginPath();
    target.moveTo(0, -48);
    target.lineTo(48, 0);
    target.lineTo(0, 48);
    target.lineTo(-48, 0);
    target.closePath();
    target.stroke();

    target.beginPath();
    target.arc(0, 0, 18, 0, Math.PI * 2);
    target.stroke();
    target.beginPath();
    target.arc(0, 0, 5, 0, Math.PI * 2);
    target.fill();
    target.restore();
  };

  drawCrest(ctx, '#C4882A', '#6D1B2D');
  drawCrest(mctx, '#e0e0e0', '#b8b8b8');
  drawCrest(rctx, '#3a3a3a', '#444444');

  const drawText = (target: CanvasRenderingContext2D, wordColor: string, subColor: string) => {
    target.textAlign = 'center';
    target.textBaseline = 'middle';
    target.fillStyle = wordColor;
    target.font = '600 94px "Cormorant Garamond", Georgia, serif';
    target.fillText('VastraKart', cx, h * 0.49);

    target.fillStyle = subColor;
    target.font = '600 22px "Plus Jakarta Sans", sans-serif';
    target.fillText('BESPOKE INDIAN ATELIER', cx, h * 0.575);

    target.font = '500 20px "Cormorant Garamond", Georgia, serif';
    target.fillText('Handcrafted · Tailored to Measure', cx, h * 0.9);
  };

  drawText(ctx, '#6D1B2D', '#C4882A');
  drawText(mctx, '#9a9a9a', '#e2e2e2');
  drawText(rctx, '#656565', '#3c3c3c');

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const metalnessMap = new THREE.CanvasTexture(metalCanvas);
  metalnessMap.colorSpace = THREE.NoColorSpace;
  metalnessMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = anisotropy;

  return {
    map,
    metalnessMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      metalnessMap.dispose();
      roughnessMap.dispose();
    },
  };
}

function createVanLiveryTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#FAF5EB';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#6D1B2D';
  ctx.fillRect(0, 128, c.width, 64);

  ctx.fillStyle = '#C4882A';
  ctx.fillRect(0, 122, c.width, 6);

  ctx.save();
  ctx.translate(72, 66);
  ctx.strokeStyle = '#C4882A';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(26, 0);
  ctx.lineTo(0, 26);
  ctx.lineTo(-26, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#6D1B2D';
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#6D1B2D';
  ctx.font = '600 44px "Cormorant Garamond", Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('VastraKart', 118, 60);

  ctx.fillStyle = '#FAF5EB';
  ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ATELIER DOORSTEP EXPRESS', 118, 158);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const rad = g.createRadialGradient(128, 128, 22, 128, 128, 124);
  rad.addColorStop(0, 'rgba(34, 24, 18, 0.34)');
  rad.addColorStop(0.55, 'rgba(34, 24, 18, 0.14)');
  rad.addColorStop(1, 'rgba(34, 24, 18, 0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const STITCH_COUNT = 22;

function stitchCurvePoint(u: number): [number, number] {
  const x = THREE.MathUtils.lerp(-0.46, 0.46, u);
  const z = 0.08 * Math.sin(u * Math.PI * 2.2) - 0.06;
  return [x, z];
}

interface FabricJourneySceneProps {
  scrollProgressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
  onSyncHandleRef: React.MutableRefObject<((snap?: boolean) => void) | null>;
}

function FabricJourneyScene({ scrollProgressRef, reducedMotion, onSyncHandleRef }: FabricJourneySceneProps) {
  const { gl, scene, camera, size, invalidate } = useThree();

  const anisotropy = useMemo(() => Math.min(8, gl.capabilities.getMaxAnisotropy()), [gl]);

  const groundMatRef = useRef<THREE.MeshStandardMaterial>(null);

  // Studio + courtyard lighting environment (reacts live to Light/Dark theme)
  useEffect(() => {
    RectAreaLightUniformsLib.init();

    const applyThemeColors = () => {
      const dark = document.documentElement.classList.contains('dark');
      const bgHex = dark ? 0x111318 : 0xf3f2ec;
      const groundHex = dark ? 0x13161c : 0xf1efe8;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.Fog(bgHex, 6.4, 16.5);
      if (groundMatRef.current) {
        groundMatRef.current.color.setHex(groundHex);
      }
      invalidate();
    };

    applyThemeColors();

    const observer = new MutationObserver(() => applyThemeColors());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const pmrem = new THREE.PMREMGenerator(gl);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.65;

    const softLeft = new THREE.RectAreaLight(0xfff5e6, 2.6, 3.2, 2.6);
    softLeft.position.set(-2.5, 2.6, 2.2);
    softLeft.lookAt(0, 0.3, 0);
    scene.add(softLeft);

    const softRight = new THREE.RectAreaLight(0xfcf6ec, 2.1, 3.0, 2.4);
    softRight.position.set(3.2, 2.2, 2.2);
    softRight.lookAt(1.8, 0.4, 0);
    scene.add(softRight);

    return () => {
      observer.disconnect();
      scene.remove(softLeft, softRight);
      scene.environment = null;
      envRT.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, invalidate]);

  // Cloth geometry & real silk brocade textures
  const clothSetup = useMemo(() => {
    const tex = createHeroSilkTextures(512, anisotropy, () => invalidate());
    const geo = new THREE.PlaneGeometry(1.32, 1.32, 54, 54);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const restXZ = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      restXZ[i * 2] = pos.getX(i);
      restXZ[i * 2 + 1] = pos.getZ(i);
    }

    const mat = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: tex.roughnessMap,
      roughness: 0.9,
      metalness: 0.1,
      sheen: 1.0,
      sheenRoughness: 0.25,
      sheenColor: new THREE.Color('#D4A446').lerp(new THREE.Color('#6D1B2D'), 0.45),
      anisotropy: 0.55,
      side: THREE.DoubleSide,
    });

    return { tex, geo, restXZ, mat };
  }, [anisotropy, invalidate]);

  // Stitching tools: golden running stitches, thread trail, needle, and brass shears
  const stitchSetup = useMemo(() => {
    const dashGeo = new THREE.CapsuleGeometry(0.0042, 0.022, 4, 8);
    dashGeo.rotateZ(Math.PI / 2);

    const goldThreadMat = new THREE.MeshStandardMaterial({
      color: 0xd4a446,
      roughness: 0.26,
      metalness: 0.72,
      emissive: 0x452b05,
      emissiveIntensity: 0.28,
    });

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xe7e5e4,
      roughness: 0.16,
      metalness: 0.94,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc4882a,
      roughness: 0.28,
      metalness: 0.86,
    });

    const trailPoints: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const [sx, sz] = stitchCurvePoint(i / 24);
      trailPoints.push(new THREE.Vector3(sx, 0.02, sz));
    }
    const threadCurve = new THREE.CatmullRomCurve3(trailPoints);
    const threadTrailGeo = new THREE.TubeGeometry(threadCurve, 40, 0.0022, 6, false);

    return { dashGeo, goldThreadMat, steelMat, brassMat, threadTrailGeo };
  }, []);

  // VastraKart Bag geometries & rest buffers
  const bagSetup = useMemo(() => {
    const W = 0.66;
    const H = 0.74;
    const D = 0.3;

    const faces = createVastraKartBagFaceTextures(anisotropy);
    const frontMat = new THREE.MeshStandardMaterial({
      map: faces.map,
      metalnessMap: faces.metalnessMap,
      roughnessMap: faces.roughnessMap,
      metalness: 1.0,
      roughness: 1.0,
      side: THREE.DoubleSide,
    });
    const gussetMat = new THREE.MeshStandardMaterial({
      color: 0x6d1b2d,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const innerLinerMat = new THREE.MeshStandardMaterial({
      color: 0x561423,
      roughness: 0.85,
      side: THREE.BackSide,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xc4882a,
      roughness: 0.26,
      metalness: 0.86,
    });
    const cordMat = new THREE.MeshStandardMaterial({
      color: 0xb77d24,
      roughness: 0.52,
      metalness: 0.28,
    });

    const frontGeo = new THREE.PlaneGeometry(W, H, 12, 16);
    frontGeo.translate(0, H / 2, D / 2);
    const frontRest = new Float32Array(frontGeo.attributes.position.array);

    const backGeo = new THREE.PlaneGeometry(W, H, 12, 16);
    backGeo.rotateY(Math.PI);
    backGeo.translate(0, H / 2, -D / 2);
    const backRest = new Float32Array(backGeo.attributes.position.array);

    const leftGeo = new THREE.PlaneGeometry(D, H, 8, 16);
    leftGeo.rotateY(-Math.PI / 2);
    leftGeo.translate(-W / 2, H / 2, 0);
    const leftRest = new Float32Array(leftGeo.attributes.position.array);

    const rightGeo = new THREE.PlaneGeometry(D, H, 8, 16);
    rightGeo.rotateY(Math.PI / 2);
    rightGeo.translate(W / 2, H / 2, 0);
    const rightRest = new Float32Array(rightGeo.attributes.position.array);

    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, H - 0.065, D / 2),
      new THREE.Vector3(-0.11, H + 0.14, D / 2),
      new THREE.Vector3(0.11, H + 0.14, D / 2),
      new THREE.Vector3(0.14, H - 0.065, D / 2),
    ]);
    const frontHandleGeo = new THREE.TubeGeometry(fCurve, 24, 0.009, 8, false);

    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, H - 0.065, -D / 2),
      new THREE.Vector3(-0.11, H + 0.14, -D / 2),
      new THREE.Vector3(0.11, H + 0.14, -D / 2),
      new THREE.Vector3(0.14, H - 0.065, -D / 2),
    ]);
    const backHandleGeo = new THREE.TubeGeometry(bCurve, 24, 0.009, 8, false);

    const tissueGeoA = new THREE.PlaneGeometry(W * 0.86, 0.22, 14, 6);
    const tissueGeoB = new THREE.PlaneGeometry(W * 0.86, 0.22, 14, 6);
    [tissueGeoA, tissueGeoB].forEach((tg, idx) => {
      const side = idx === 0 ? -1 : 1;
      const tPos = tg.attributes.position;
      for (let i = 0; i < tPos.count; i++) {
        const tx = tPos.getX(i);
        const ty = tPos.getY(i);
        tPos.setZ(i, Math.sin(tx * 18 + side) * 0.014 * ((ty + 0.11) / 0.22));
      }
      tPos.needsUpdate = true;
      tg.computeVertexNormals();
    });

    const tissueMat = new THREE.MeshPhysicalMaterial({
      color: 0xfffaf0,
      roughness: 0.72,
      sheen: 0.4,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });

    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: 0x6d1b2d,
      roughness: 0.34,
      sheen: 0.92,
      sheenRoughness: 0.24,
      sheenColor: new THREE.Color('#D4A446'),
    });

    const shadowTex = createSoftShadowTexture();

    return {
      W,
      H,
      D,
      faces,
      frontMat,
      gussetMat,
      innerLinerMat,
      goldMat,
      cordMat,
      frontGeo,
      frontRest,
      backGeo,
      backRest,
      leftGeo,
      leftRest,
      rightGeo,
      rightRest,
      frontHandleGeo,
      backHandleGeo,
      tissueGeoA,
      tissueGeoB,
      tissueMat,
      ribbonMat,
      shadowTex,
    };
  }, [anisotropy]);

  // VastraKart Express Delivery Van + Indian Residence Doorstep materials
  const deliverySetup = useMemo(() => {
    const liveryTex = createVanLiveryTexture(anisotropy);
    const liveryMat = new THREE.MeshStandardMaterial({
      map: liveryTex,
      roughness: 0.36,
      metalness: 0.06,
    });
    const vanIvoryMat = new THREE.MeshStandardMaterial({
      color: 0xfaf5eb,
      roughness: 0.34,
      metalness: 0.08,
    });
    const vanMaroonMat = new THREE.MeshStandardMaterial({
      color: 0x6d1b2d,
      roughness: 0.38,
      metalness: 0.14,
    });
    const vanGoldMat = new THREE.MeshStandardMaterial({
      color: 0xc4882a,
      roughness: 0.26,
      metalness: 0.86,
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x221d1a,
      roughness: 0.74,
      metalness: 0.18,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x1b1816,
      roughness: 0.85,
      metalness: 0.04,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x25323d,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.68,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff2c6,
      emissive: 0xffd275,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0xef4444,
      emissiveIntensity: 0.9,
      roughness: 0.24,
    });

    // Indian doorstep materials
    const sandstoneMat = new THREE.MeshStandardMaterial({
      color: 0xe7d8be,
      roughness: 0.86,
    });
    const stoneLaneMat = new THREE.MeshStandardMaterial({
      color: 0xdfd3be,
      roughness: 0.88,
    });
    const wallStuccoMat = new THREE.MeshStandardMaterial({
      color: 0xf6eedf,
      roughness: 0.9,
    });
    const teakDoorMat = new THREE.MeshStandardMaterial({
      color: 0x5c341d,
      roughness: 0.62,
      metalness: 0.04,
    });
    const teakDarkMat = new THREE.MeshStandardMaterial({
      color: 0x422312,
      roughness: 0.68,
    });
    const coirMat = new THREE.MeshStandardMaterial({
      color: 0x9e774d,
      roughness: 0.94,
    });
    const terracottaMat = new THREE.MeshStandardMaterial({
      color: 0xb4532a,
      roughness: 0.78,
    });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0x355e3b,
      roughness: 0.74,
    });
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffebb8,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.65,
      roughness: 0.2,
    });

    return {
      liveryTex,
      liveryMat,
      vanIvoryMat,
      vanMaroonMat,
      vanGoldMat,
      chassisMat,
      tireMat,
      glassMat,
      headlightMat,
      taillightMat,
      sandstoneMat,
      stoneLaneMat,
      wallStuccoMat,
      teakDoorMat,
      teakDarkMat,
      coirMat,
      terracottaMat,
      foliageMat,
      lanternGlowMat,
    };
  }, [anisotropy]);

  useEffect(() => {
    return () => {
      clothSetup.tex.dispose();
      clothSetup.geo.dispose();
      clothSetup.mat.dispose();
      stitchSetup.dashGeo.dispose();
      stitchSetup.goldThreadMat.dispose();
      stitchSetup.steelMat.dispose();
      stitchSetup.brassMat.dispose();
      stitchSetup.threadTrailGeo.dispose();
      bagSetup.faces.dispose();
      bagSetup.frontMat.dispose();
      bagSetup.gussetMat.dispose();
      bagSetup.innerLinerMat.dispose();
      bagSetup.goldMat.dispose();
      bagSetup.cordMat.dispose();
      bagSetup.frontGeo.dispose();
      bagSetup.backGeo.dispose();
      bagSetup.leftGeo.dispose();
      bagSetup.rightGeo.dispose();
      bagSetup.frontHandleGeo.dispose();
      bagSetup.backHandleGeo.dispose();
      bagSetup.tissueGeoA.dispose();
      bagSetup.tissueGeoB.dispose();
      bagSetup.tissueMat.dispose();
      bagSetup.ribbonMat.dispose();
      bagSetup.shadowTex.dispose();
      deliverySetup.liveryTex.dispose();
      deliverySetup.liveryMat.dispose();
      deliverySetup.vanIvoryMat.dispose();
      deliverySetup.vanMaroonMat.dispose();
      deliverySetup.vanGoldMat.dispose();
      deliverySetup.chassisMat.dispose();
      deliverySetup.tireMat.dispose();
      deliverySetup.glassMat.dispose();
      deliverySetup.headlightMat.dispose();
      deliverySetup.taillightMat.dispose();
      deliverySetup.sandstoneMat.dispose();
      deliverySetup.stoneLaneMat.dispose();
      deliverySetup.wallStuccoMat.dispose();
      deliverySetup.teakDoorMat.dispose();
      deliverySetup.teakDarkMat.dispose();
      deliverySetup.coirMat.dispose();
      deliverySetup.terracottaMat.dispose();
      deliverySetup.foliageMat.dispose();
      deliverySetup.lanternGlowMat.dispose();
    };
  }, [clothSetup, stitchSetup, bagSetup, deliverySetup]);

  const clothBundleRef = useRef<THREE.Group>(null);
  const clothMeshRef = useRef<THREE.Mesh>(null);
  const bellyBandRef = useRef<THREE.Group>(null);
  const clothShadowRef = useRef<THREE.Mesh>(null);

  // Stitching tool refs
  const stitchOverlayRef = useRef<THREE.Group>(null);
  const needleGroupRef = useRef<THREE.Group>(null);
  const shearsGroupRef = useRef<THREE.Group>(null);
  const shearBladeARef = useRef<THREE.Mesh>(null);
  const shearBladeBRef = useRef<THREE.Mesh>(null);
  const stitchDashesRef = useRef<Array<THREE.Mesh | null>>([]);

  // VastraKart Bag refs
  const bagGroupRef = useRef<THREE.Group>(null);
  const frontWallRef = useRef<THREE.Mesh>(null);
  const backWallRef = useRef<THREE.Mesh>(null);
  const leftGussetRef = useRef<THREE.Mesh>(null);
  const rightGussetRef = useRef<THREE.Mesh>(null);
  const frontHandleRef = useRef<THREE.Mesh>(null);
  const backHandleRef = useRef<THREE.Mesh>(null);
  const tissueGroupRef = useRef<THREE.Group>(null);
  const ribbonSealRef = useRef<THREE.Group>(null);
  const bagShadowRef = useRef<THREE.Mesh>(null);

  // Delivery Scooty & Doorstep refs
  const roadEnvGroupRef = useRef<THREE.Group>(null);
  const scootyGroupRef = useRef<THREE.Group>(null);
  const scootyBodyBobRef = useRef<THREE.Group>(null);
  const wheelRefs = useRef<Array<THREE.Group | null>>([]);
  const scootyTrunkLidRef = useRef<THREE.Group>(null);
  const doorstepGroupRef = useRef<THREE.Group>(null);
  const porchLightRef = useRef<THREE.PointLight>(null);

  const rimLightRef = useRef<THREE.DirectionalLight>(null);

  const currentProgressRef = useRef(reducedMotion ? 0.96 : 0);
  const lastAppliedRef = useRef(-1);
  const camPosScratch = useRef(new THREE.Vector3());
  const lookAtScratch = useRef(new THREE.Vector3());

  const applyFrame = useMemo(
    () => (p: number) => {
      const clothMesh = clothMeshRef.current;
      const clothBundle = clothBundleRef.current;
      const bellyBand = bellyBandRef.current;
      const clothShadow = clothShadowRef.current;
      const bagGroup = bagGroupRef.current;

      // ------------------------------------------------------------------
      // 1. FABRIC ENTRY (0.00 - 0.11) + STITCHING (0.095 - 0.24) + FOLDING (0.24 - 0.41) + PARCEL INTO BAG (0.42 - 0.55)
      // ------------------------------------------------------------------
      if (clothMesh && clothBundle && bellyBand && clothShadow) {
        if (p < 0.57) {
          const dropT = easeOutCubic(clamp01(p / 0.11));
          const baseY = THREE.MathUtils.lerp(1.18, 0.012, dropT);
          const waveDecay = 1 - smoothstep(0.08, 0.135, p);

          // Precision 4-edge folding starts right after stitching completes (0.24..0.40)
          const fold1 = easeInOutCubic(clamp01((p - 0.24) / 0.04)); // Left wing
          const fold2 = easeInOutCubic(clamp01((p - 0.28) / 0.04)); // Right wing
          const fold3 = easeInOutCubic(clamp01((p - 0.32) / 0.04)); // Front flap (+Z)
          const fold4 = easeInOutCubic(clamp01((p - 0.36) / 0.04)); // Back flap (-Z)
          const pressT = easeInOutCubic(clamp01((p - 0.395) / 0.025));

          const posAttr = clothMesh.geometry.attributes.position;
          const restXZ = clothSetup.restXZ;
          const hX = 0.22;
          const hZ = 0.22;

          for (let i = 0; i < posAttr.count; i++) {
            const x0 = restXZ[i * 2];
            const z0 = restXZ[i * 2 + 1];

            const edgeR = Math.hypot(x0, z0) / 0.66;
            const flutter =
              waveDecay *
              (0.14 * edgeR * edgeR +
                0.065 * Math.sin(x0 * 4.5 + p * 22) * Math.cos(z0 * 4.2 + p * 18) * (0.25 + 0.75 * edgeR));
            const microDrape = (1 - smoothstep(0.22, 0.265, p)) * 0.0028 * Math.sin(x0 * 9 + z0 * 6);

            let x = x0;
            let localY = flutter + microDrape;
            let z = z0;

            if (fold1 > 0 && x0 < -hX) {
              const d = -hX - x0;
              const theta = fold1 * Math.PI;
              const arch = Math.sin(theta) * 0.02 * Math.sin((d / 0.44) * Math.PI);
              const layerH = 0.015;
              const pivotY = localY + layerH * 0.5;
              x = -hX - d * Math.cos(theta);
              localY = pivotY + d * Math.sin(theta) + (1 - Math.cos(theta)) * 0.5 * layerH + arch;
            }

            if (fold2 > 0 && x0 > hX) {
              const d = x0 - hX;
              const theta = fold2 * Math.PI;
              const arch = Math.sin(theta) * 0.02 * Math.sin((d / 0.44) * Math.PI);
              const layerH = 0.032;
              const pivotY = localY + layerH * 0.5;
              x = hX + d * Math.cos(theta);
              localY = pivotY + d * Math.sin(theta) + (1 - Math.cos(theta)) * 0.5 * layerH + arch;
            }

            if (fold3 > 0 && z0 > hZ) {
              const dz = z - hZ;
              const pivotY = 0.042;
              const dy = localY - pivotY;
              const theta = fold3 * Math.PI;
              const cosT = Math.cos(theta);
              const sinT = Math.sin(theta);
              const arch = Math.sin(theta) * 0.018 * Math.sin(clamp01(dz / 0.44) * Math.PI);
              z = hZ + (dz * cosT - dy * sinT);
              localY = pivotY + (dz * sinT + dy * cosT) + arch;
            }

            if (fold4 > 0 && z0 < -hZ) {
              const dz = z + hZ;
              const pivotY = 0.088;
              const dy = localY - pivotY;
              const theta = fold4 * Math.PI;
              const cosT = Math.cos(theta);
              const sinT = Math.sin(theta);
              const arch = Math.sin(theta) * 0.018 * Math.sin(clamp01(-dz / 0.44) * Math.PI);
              z = -hZ + (dz * cosT + dy * sinT);
              localY = pivotY + (-dz * sinT + dy * cosT) + arch;
            }

            if (pressT > 0) {
              localY *= 1 - pressT * 0.52;
            }

            posAttr.setXYZ(i, x, baseY + localY, z);
          }
          posAttr.needsUpdate = true;
          clothMesh.geometry.computeVertexNormals();

          // Stitching phase (0.09 - 0.25): needle + running gold stitches + brass shears
          if (stitchOverlayRef.current) {
            const stitchProg = clamp01((p - 0.095) / 0.135);
            const hideDuringFold = 1 - smoothstep(0.23, 0.26, p);
            stitchOverlayRef.current.visible = p >= 0.09 && hideDuringFold > 0.02;

            for (let s = 0; s < STITCH_COUNT; s++) {
              const mesh = stitchDashesRef.current[s];
              if (!mesh) continue;
              const threshold = (s + 0.4) / STITCH_COUNT;
              const appear = smoothstep(threshold - 0.03, threshold + 0.02, stitchProg) * hideDuringFold;
              mesh.visible = appear > 0.02;
              if (mesh.visible) {
                const u = (s + 0.5) / STITCH_COUNT;
                const [sx, sz] = stitchCurvePoint(u);
                const [sx2, sz2] = stitchCurvePoint(Math.min(1, u + 0.02));
                const angle = Math.atan2(sz2 - sz, sx2 - sx);
                mesh.position.set(sx, baseY + 0.008, sz);
                mesh.rotation.set(0, -angle, 0);
                mesh.scale.setScalar(appear);
              }
            }

            if (needleGroupRef.current) {
              const needleIn = smoothstep(0.09, 0.11, p) * (1 - smoothstep(0.22, 0.245, p));
              needleGroupRef.current.visible = needleIn > 0.02;
              if (needleGroupRef.current.visible) {
                const [nx, nz] = stitchCurvePoint(stitchProg);
                const bob = Math.abs(Math.sin(stitchProg * Math.PI * STITCH_COUNT)) * 0.075;
                needleGroupRef.current.position.set(nx, baseY + 0.055 + bob, nz);
                needleGroupRef.current.rotation.set(0.25, 0.4, -0.35 - bob * 1.4);
                needleGroupRef.current.scale.setScalar(needleIn);
              }
            }

            if (shearsGroupRef.current && shearBladeARef.current && shearBladeBRef.current) {
              const shearVis = smoothstep(0.115, 0.14, p) * (1 - smoothstep(0.225, 0.25, p));
              shearsGroupRef.current.visible = shearVis > 0.02;
              if (shearsGroupRef.current.visible) {
                const trimT = clamp01((p - 0.13) / 0.095);
                const sx = THREE.MathUtils.lerp(-0.48, 0.42, trimT);
                const snip = Math.abs(Math.sin(trimT * Math.PI * 6)) * 0.24;
                shearsGroupRef.current.position.set(sx, baseY + 0.024, 0.24);
                shearsGroupRef.current.rotation.set(0, -0.18, 0);
                shearsGroupRef.current.scale.setScalar(0.88 * shearVis);
                shearBladeARef.current.rotation.y = snip;
                shearBladeBRef.current.rotation.y = -snip;
              }
            }
          }

          // Gold zari belly band wraps around finished stitched & folded parcel
          const bandT = easeOutCubic(clamp01((p - 0.395) / 0.03));
          bellyBand.visible = bandT > 0.02;
          bellyBand.scale.set(0.95 + 0.05 * bandT, bandT, 0.95 + 0.05 * bandT);
          bellyBand.position.y = baseY + 0.042;

          // Parcel makes way for bag (0.42..0.46) -> lifts over mouth (0.46..0.50) -> drops inside bag (0.50..0.55)
          const makeWayT = easeInOutCubic(clamp01((p - 0.42) / 0.04));
          const liftArcT = easeInOutCubic(clamp01((p - 0.46) / 0.04));
          const dropInBagT = easeInOutCubic(clamp01((p - 0.50) / 0.05));

          const bx = THREE.MathUtils.lerp(0, -0.58, makeWayT) * (1 - liftArcT);
          const by = liftArcT * 1.05 * (1 - dropInBagT) + dropInBagT * 0.34;
          const bz = liftArcT * 0.03 * (1 - dropInBagT);
          const tiltX = liftArcT * (Math.PI * 0.48);
          const bundleScale = THREE.MathUtils.lerp(1.0, 0.72, dropInBagT);

          clothBundle.position.set(bx, by, bz);
          clothBundle.rotation.set(tiltX, 0, 0);
          clothBundle.scale.setScalar(bundleScale);
          clothBundle.visible = p < 0.555;

          const clothOnTable = smoothstep(0.04, 0.12, p) * (1 - smoothstep(0.45, 0.49, p));
          const shadowSpan = THREE.MathUtils.lerp(1.0, 0.4, easeInOutCubic(clamp01((p - 0.24) / 0.16)));
          clothShadow.position.x = bx;
          clothShadow.scale.set(shadowSpan, shadowSpan, 1);
          (clothShadow.material as THREE.MeshBasicMaterial).opacity = clothOnTable * 0.92;
        } else {
          clothBundle.visible = false;
          if (stitchOverlayRef.current) stitchOverlayRef.current.visible = false;
          (clothShadow.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      }

      // ------------------------------------------------------------------
      // 2. VASTRAKART BAG: PACKING (0.41 - 0.59) -> SCOOTY LOADING & DOORSTEP PLACEMENT (0.59 - 1.00)
      // ------------------------------------------------------------------
      let scootyX = -2.4;
      let scootySpeedFactor = 0;

      // Scooty rides in at 0.575..0.635 to load (rear trunk right near x=0), pauses 0.635..0.69, rides to porch 0.69..0.85
      const scootyArriveT = easeOutCubic(clamp01((p - 0.575) / 0.06));
      const scootyDriveT = easeInOutCubic(clamp01((p - 0.69) / 0.16));
      scootyX = THREE.MathUtils.lerp(-2.35, 0.44, scootyArriveT) + THREE.MathUtils.lerp(0, 1.44, scootyDriveT);
      if (p >= 0.575 && p <= 0.635) {
        scootySpeedFactor = Math.sin(((p - 0.575) / 0.06) * Math.PI);
      } else if (p >= 0.69 && p <= 0.85) {
        scootySpeedFactor = Math.sin(((p - 0.69) / 0.16) * Math.PI);
      }

      if (bagGroup && frontWallRef.current && backWallRef.current && leftGussetRef.current && rightGussetRef.current) {
        const bagAppearT = smoothstep(0.415, 0.465, p);
        bagGroup.visible = bagAppearT > 0.005;

        if (bagGroup.visible) {
          const slideIn = easeOutCubic(bagAppearT);
          const loadIntoScootyT = easeInOutCubic(clamp01((p - 0.63) / 0.055));
          const unloadToPorchT = easeInOutCubic(clamp01((p - 0.85) / 0.06));
          const finalRevealT = easeInOutCubic(clamp01((p - 0.91) / 0.09));

          // Base position before loading
          let bagX = THREE.MathUtils.lerp(1.12, 0.0, slideIn);
          let bagY = (1 - slideIn) * 0.06;
          let bagZ = 0;
          let bagScale = 1.0;
          let bagRotY = -0.18;

          if (p >= 0.63 && p < 0.85) {
            // Lift & lower into the scooty's rear courier carrier box (scootyX - 0.36)
            const inTrunkX = scootyX - 0.36;
            const inTrunkY = 0.57;
            const inTrunkZ = 0.18;
            const liftArc = Math.sin(loadIntoScootyT * Math.PI) * 0.62;
            bagX = THREE.MathUtils.lerp(0.0, inTrunkX, loadIntoScootyT);
            bagY = THREE.MathUtils.lerp(0.0, inTrunkY, loadIntoScootyT) + liftArc;
            bagZ = THREE.MathUtils.lerp(0.0, inTrunkZ, loadIntoScootyT);
            bagScale = THREE.MathUtils.lerp(1.0, 0.46, loadIntoScootyT);
            bagRotY = THREE.MathUtils.lerp(-0.18, 0.04, loadIntoScootyT);
          } else if (p >= 0.85) {
            // Unload from scooty trunk onto sandstone doorstep mat [2.52, 0.088, -0.02]
            const inTrunkX = scootyX - 0.36;
            const inTrunkY = 0.57;
            const inTrunkZ = 0.18;
            const porchX = 2.52;
            const porchY = 0.088;
            const porchZ = -0.02;
            const liftArc = Math.sin(unloadToPorchT * Math.PI) * 0.52;

            bagX = THREE.MathUtils.lerp(inTrunkX, porchX, unloadToPorchT);
            bagY = THREE.MathUtils.lerp(inTrunkY, porchY, unloadToPorchT) + liftArc;
            bagZ = THREE.MathUtils.lerp(inTrunkZ, porchZ, unloadToPorchT);
            bagScale = THREE.MathUtils.lerp(0.46, 0.86, unloadToPorchT);
            bagRotY = THREE.MathUtils.lerp(0.04, -0.34, unloadToPorchT) + Math.sin(finalRevealT * Math.PI) * 0.12;
          }

          bagGroup.position.set(bagX, bagY, bagZ);
          bagGroup.rotation.set(0, bagRotY, 0);
          bagGroup.scale.setScalar(bagScale);

          const openPhase = smoothstep(0.44, 0.48, p);
          const closePhase = smoothstep(0.54, 0.585, p);
          const openT = openPhase * (1 - closePhase);
          const closePinch = closePhase;

          const { H, D, frontRest, backRest, leftRest, rightRest } = bagSetup;
          const halfD = D / 2;
          const mouthFlare = openT * 0.092 - closePinch * 0.118;

          const fAttr = frontWallRef.current.geometry.attributes.position;
          for (let i = 0; i < fAttr.count; i++) {
            const rx = frontRest[i * 3];
            const ry = frontRest[i * 3 + 1];
            const rz = frontRest[i * 3 + 2];
            const hRatio = smoothstep(0.24, H, ry);
            const centerCurve = Math.cos((rx / 0.33) * Math.PI * 0.45);
            fAttr.setXYZ(i, rx, ry, rz + hRatio * mouthFlare * (0.45 + 0.55 * centerCurve));
          }
          fAttr.needsUpdate = true;
          frontWallRef.current.geometry.computeVertexNormals();

          const bAttr = backWallRef.current.geometry.attributes.position;
          for (let i = 0; i < bAttr.count; i++) {
            const rx = backRest[i * 3];
            const ry = backRest[i * 3 + 1];
            const rz = backRest[i * 3 + 2];
            const hRatio = smoothstep(0.24, H, ry);
            const centerCurve = Math.cos((rx / 0.33) * Math.PI * 0.45);
            bAttr.setXYZ(i, rx, ry, rz - hRatio * mouthFlare * (0.45 + 0.55 * centerCurve));
          }
          bAttr.needsUpdate = true;
          backWallRef.current.geometry.computeVertexNormals();

          const updateGusset = (mesh: THREE.Mesh, rest: Float32Array, sideSign: -1 | 1) => {
            const attr = mesh.geometry.attributes.position;
            for (let i = 0; i < attr.count; i++) {
              const rx = rest[i * 3];
              const ry = rest[i * 3 + 1];
              const rz = rest[i * 3 + 2];
              const hRatio = smoothstep(0.18, H, ry);
              const zRatio = Math.abs(rz) / halfD;
              const centerFoldInward = (1 - zRatio) * (0.045 * (1 - openT) + closePinch * 0.036);
              const zStretch = rz * (1 + hRatio * (mouthFlare / halfD) * 0.45);
              attr.setXYZ(i, rx - sideSign * centerFoldInward * hRatio, ry, zStretch);
            }
            attr.needsUpdate = true;
            mesh.geometry.computeVertexNormals();
          };
          updateGusset(leftGussetRef.current, leftRest, -1);
          updateGusset(rightGussetRef.current, rightRest, 1);

          const lipZ = halfD + mouthFlare * 0.85;
          const archReach = openT * 0.18 + (1 - openT) * (0.045 - closePinch * 0.038);
          const handleHeight = H + 0.165 + (1 - openT) * 0.04;

          const rebuildHandle = (mesh: THREE.Mesh | null, zDir: 1 | -1) => {
            if (!mesh) return;
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(-0.14, H - 0.065, zDir * lipZ),
              new THREE.Vector3(-0.115, handleHeight * 0.96, zDir * (lipZ + archReach * 0.72)),
              new THREE.Vector3(0.0, handleHeight, zDir * (lipZ + archReach)),
              new THREE.Vector3(0.115, handleHeight * 0.96, zDir * (lipZ + archReach * 0.72)),
              new THREE.Vector3(0.14, H - 0.065, zDir * lipZ),
            ]);
            const nextGeo = new THREE.TubeGeometry(curve, 24, 0.009, 8, false);
            mesh.geometry.dispose();
            mesh.geometry = nextGeo;
          };
          rebuildHandle(frontHandleRef.current, 1);
          rebuildHandle(backHandleRef.current, -1);

          if (tissueGroupRef.current) {
            tissueGroupRef.current.scale.set(1, 0.4 + openT * 0.75, 0.45 + openT * 0.85);
            tissueGroupRef.current.position.y = H - 0.055 + openT * 0.02;
          }

          if (ribbonSealRef.current) {
            const sealScale = easeOutCubic(clamp01((p - 0.555) / 0.045));
            ribbonSealRef.current.visible = sealScale > 0.02;
            ribbonSealRef.current.scale.setScalar(0.01 + sealScale * 0.99);
          }

          if (bagShadowRef.current) {
            const onGroundOpacity =
              p < 0.635
                ? slideIn * 0.92
                : p < 0.86
                  ? (1 - loadIntoScootyT) * 0.92
                  : unloadToPorchT * 0.95;
            bagShadowRef.current.position.set(bagX, p >= 0.88 ? 0.094 : 0.0025, bagZ);
            bagShadowRef.current.scale.setScalar(bagScale);
            (bagShadowRef.current.material as THREE.MeshBasicMaterial).opacity = onGroundOpacity;
          }
        } else if (bagShadowRef.current) {
          (bagShadowRef.current.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      }

      // ------------------------------------------------------------------
      // 3. COURIER SCOOTY & INDIAN DOORSTEP PORCH CHOREOGRAPHY
      // ------------------------------------------------------------------
      const deliveryEnvAppear = smoothstep(0.55, 0.62, p);
      if (roadEnvGroupRef.current) {
        roadEnvGroupRef.current.visible = deliveryEnvAppear > 0.01;
      }

      if (scootyGroupRef.current) {
        scootyGroupRef.current.visible = p >= 0.56;
        scootyGroupRef.current.position.set(scootyX, 0, 0.18);

        if (scootyBodyBobRef.current) {
          const bounce = scootySpeedFactor * Math.sin(p * 160) * 0.006;
          scootyBodyBobRef.current.position.y = bounce;
          scootyBodyBobRef.current.rotation.z = -scootySpeedFactor * 0.016;
        }

        // Spin both front & rear scooty wheels proportionally to distance traveled
        const wheelAngle = -(scootyX + 2.35) / 0.135;
        for (const w of wheelRefs.current) {
          if (w) w.rotation.z = wheelAngle;
        }

        // Courier box top lid swings UPWARD for parcel loading (0.615..0.70) and doorstep unloading (0.84..0.935)
        const loadOpen = smoothstep(0.615, 0.64, p) * (1 - smoothstep(0.68, 0.7, p));
        const unloadOpen = smoothstep(0.84, 0.86, p) * (1 - smoothstep(0.905, 0.935, p));
        const lidOpenAngle = Math.max(loadOpen, unloadOpen) * 1.32;
        if (scootyTrunkLidRef.current) {
          scootyTrunkLidRef.current.rotation.z = -lidOpenAngle;
        }
      }

      if (doorstepGroupRef.current) {
        doorstepGroupRef.current.visible = p >= 0.67;
      }

      if (porchLightRef.current) {
        porchLightRef.current.intensity = smoothstep(0.75, 0.88, p) * 2.2;
      }

      // ------------------------------------------------------------------
      // 4. CINEMATIC STUDIO -> ROAD -> DOORSTEP CAMERA CHOREOGRAPHY
      // ------------------------------------------------------------------
      const isNarrow = size.width < 768;

      if (p < 0.12) {
        // Scene 1: Fabric Entry & Drape onto Table
        const t = easeInOutCubic(p / 0.12);
        camPosScratch.current.set(
          THREE.MathUtils.lerp(0.35, 0.0, t),
          THREE.MathUtils.lerp(1.65, 1.38, t),
          THREE.MathUtils.lerp(isNarrow ? 3.1 : 2.8, isNarrow ? 2.65 : 2.35, t)
        );
        lookAtScratch.current.set(0, THREE.MathUtils.lerp(0.55, 0.08, t), 0);
      } else if (p < 0.4) {
        // Scene 2: Stitching & Precision Folding
        const t = easeInOutCubic((p - 0.12) / 0.28);
        camPosScratch.current.set(
          THREE.MathUtils.lerp(0.0, 0.34, t),
          THREE.MathUtils.lerp(1.38, 1.16, t),
          THREE.MathUtils.lerp(isNarrow ? 2.65 : 2.35, isNarrow ? 2.25 : 1.95, t)
        );
        lookAtScratch.current.set(0, 0.08, 0);
      } else if (p < 0.59) {
        // Scene 3: Packing into VastraKart Bag
        const t = easeInOutCubic((p - 0.4) / 0.19);
        camPosScratch.current.set(
          THREE.MathUtils.lerp(0.34, -0.18, t),
          THREE.MathUtils.lerp(1.16, 0.98, t),
          THREE.MathUtils.lerp(isNarrow ? 2.25 : 1.95, isNarrow ? 2.8 : 2.48, t)
        );
        lookAtScratch.current.set(THREE.MathUtils.lerp(0, -0.04, t), THREE.MathUtils.lerp(0.08, 0.4, t), 0);
      } else if (p < 0.86) {
        // Scene 4: Loading into Courier Scooty & Riding to Doorstep
        const t = easeInOutCubic((p - 0.59) / 0.27);
        const trackX = THREE.MathUtils.lerp(-0.18, 2.25, t);
        const lookX = THREE.MathUtils.lerp(-0.04, 2.22, t);
        camPosScratch.current.set(
          trackX,
          THREE.MathUtils.lerp(0.98, 1.06, Math.sin(t * Math.PI * 0.7)),
          THREE.MathUtils.lerp(isNarrow ? 2.8 : 2.48, isNarrow ? 3.55 : 3.05, t)
        );
        lookAtScratch.current.set(lookX, THREE.MathUtils.lerp(0.4, 0.42, t), 0.04);
      } else {
        // Scene 5: Doorstep Arrival Final Reveal centered across the bottom homepage & footer
        const t = easeInOutCubic((p - 0.86) / 0.14);
        const targetCamX = isNarrow ? 2.45 : 2.75;
        const targetLookX = isNarrow ? 2.5 : 2.82;
        camPosScratch.current.set(
          THREE.MathUtils.lerp(2.25, targetCamX, t),
          THREE.MathUtils.lerp(1.06, isNarrow ? 0.88 : 0.78, t),
          THREE.MathUtils.lerp(isNarrow ? 3.55 : 3.05, isNarrow ? 3.15 : 2.78, t)
        );
        lookAtScratch.current.set(
          THREE.MathUtils.lerp(2.22, targetLookX, t),
          THREE.MathUtils.lerp(0.42, 0.44, t),
          THREE.MathUtils.lerp(0.04, -0.06, t)
        );
      }

      camera.position.copy(camPosScratch.current);
      camera.lookAt(lookAtScratch.current);

      if (rimLightRef.current) {
        const revealRim = smoothstep(0.75, 1.0, p);
        rimLightRef.current.position.set(
          THREE.MathUtils.lerp(-2.2, 4.4, revealRim),
          2.4,
          THREE.MathUtils.lerp(-2.6, -1.8, revealRim)
        );
        rimLightRef.current.intensity = 0.75 + revealRim * 0.45;
      }
    },
    [bagSetup, camera, clothSetup, size.width]
  );

  // Allow imperative initial / resize sync + smooth damped scroll wake-up
  useEffect(() => {
    onSyncHandleRef.current = (snap = false) => {
      if (snap || reducedMotion) {
        currentProgressRef.current = scrollProgressRef.current;
        lastAppliedRef.current = scrollProgressRef.current;
        applyFrame(scrollProgressRef.current);
      }
      invalidate();
    };
    currentProgressRef.current = scrollProgressRef.current;
    lastAppliedRef.current = scrollProgressRef.current;
    applyFrame(scrollProgressRef.current);
    invalidate();
    return () => {
      onSyncHandleRef.current = null;
    };
  }, [applyFrame, invalidate, onSyncHandleRef, reducedMotion, scrollProgressRef]);

  useFrame((_, dt) => {
    const target = clamp01(scrollProgressRef.current);
    const diff = Math.abs(target - currentProgressRef.current);

    if (reducedMotion) {
      if (diff > 0) {
        currentProgressRef.current = target;
        lastAppliedRef.current = target;
        applyFrame(target);
      }
      return;
    }

    if (diff > 0.00012) {
      const factor = 1 - Math.exp(-12 * Math.min(0.05, dt));
      currentProgressRef.current += (target - currentProgressRef.current) * factor;
      invalidate();
    } else if (diff > 0) {
      currentProgressRef.current = target;
    }

    if (Math.abs(currentProgressRef.current - lastAppliedRef.current) > 0.00008) {
      lastAppliedRef.current = currentProgressRef.current;
      applyFrame(currentProgressRef.current);
    }
  });

  const {
    W,
    H,
    D,
    frontMat,
    gussetMat,
    innerLinerMat,
    goldMat,
    cordMat,
    frontGeo,
    backGeo,
    leftGeo,
    rightGeo,
    frontHandleGeo,
    backHandleGeo,
    tissueGeoA,
    tissueGeoB,
    tissueMat,
    ribbonMat,
    shadowTex,
  } = bagSetup;

  return (
    <>
      {/* Studio & Courtyard Lights */}
      <hemisphereLight args={[0xfffaf2, 0xd8c8b4, 0.68]} />
      <directionalLight
        position={[2.4, 3.8, 2.8]}
        intensity={1.12}
        color={0xfff3de}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={14}
        shadow-camera-left={-3.5}
        shadow-camera-right={4.5}
        shadow-camera-top={2.5}
        shadow-camera-bottom={-2.5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.012}
      />
      <directionalLight ref={rimLightRef} position={[-2.2, 2.2, -2.6]} intensity={0.75} color={0xf2cf92} />

      {/* Ground Surface + Atelier Brass Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 12]} />
        <meshStandardMaterial ref={groundMatRef} color={0xf1efe8} roughness={0.92} metalness={0.0} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <ringGeometry args={[1.1, 1.114, 64]} />
        <meshStandardMaterial color={0xc4882a} roughness={0.38} metalness={0.65} transparent opacity={0.28} />
      </mesh>

      {/* Courtyard Cobblestone Lane (fades in during courier dispatch) */}
      <group ref={roadEnvGroupRef} visible={false}>
        <mesh position={[1.15, 0.002, 0.18]} receiveShadow>
          <boxGeometry args={[6.8, 0.004, 1.05]} />
          <primitive object={deliverySetup.stoneLaneMat} attach="material" />
        </mesh>
        {/* Brass & Maroon Lane Curb Strips */}
        <mesh position={[1.15, 0.004, 0.7]} receiveShadow>
          <boxGeometry args={[6.8, 0.008, 0.035]} />
          <primitive object={deliverySetup.vanGoldMat} attach="material" />
        </mesh>
        <mesh position={[1.15, 0.004, -0.34]} receiveShadow>
          <boxGeometry args={[6.8, 0.008, 0.035]} />
          <primitive object={deliverySetup.vanGoldMat} attach="material" />
        </mesh>
        {/* Dashed Brass Center Guide Markers */}
        {[-1.4, -0.7, 0.0, 0.7, 1.4, 2.1].map((mx, i) => (
          <mesh key={i} position={[mx, 0.0045, 0.18]}>
            <boxGeometry args={[0.26, 0.002, 0.022]} />
            <primitive object={deliverySetup.vanGoldMat} attach="material" />
          </mesh>
        ))}
      </group>

      {/* Contact Shadows */}
      <mesh ref={clothShadowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <planeGeometry args={[1.6, 1.6]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0} />
      </mesh>
      <mesh ref={bagShadowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0025, 0]}>
        <planeGeometry args={[1.15, 0.85]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0} />
      </mesh>

      {/* Folded Cloth Parcel + Stitching Tools + Zari Silk Belly-Band */}
      <group ref={clothBundleRef}>
        <mesh ref={clothMeshRef} geometry={clothSetup.geo} material={clothSetup.mat} castShadow receiveShadow />

        {/* Tailor Stitching Overlay (Golden Running Stitches, Needle & Brass Shears) */}
        <group ref={stitchOverlayRef} visible={false}>
          {Array.from({ length: STITCH_COUNT }).map((_, idx) => (
            <mesh
              key={idx}
              ref={(el) => {
                stitchDashesRef.current[idx] = el;
              }}
              geometry={stitchSetup.dashGeo}
              material={stitchSetup.goldThreadMat}
              visible={false}
              castShadow
            />
          ))}

          {/* Gleaming Tailor's Needle & Golden Thread Loop */}
          <group ref={needleGroupRef} visible={false}>
            <mesh position={[0, 0.045, 0]} material={stitchSetup.steelMat} castShadow>
              <cylinderGeometry args={[0.004, 0.0012, 0.14, 12]} />
            </mesh>
            <mesh position={[0, 0.116, 0]} material={stitchSetup.brassMat}>
              <torusGeometry args={[0.006, 0.002, 8, 16]} />
            </mesh>
            <mesh geometry={stitchSetup.threadTrailGeo} material={stitchSetup.goldThreadMat} position={[0, -0.02, 0]} />
          </group>

          {/* Articulated Brass Tailor's Shears */}
          <group ref={shearsGroupRef} visible={false}>
            <group ref={shearBladeARef}>
              <mesh position={[0.09, 0.005, 0.006]} material={stitchSetup.steelMat} castShadow>
                <boxGeometry args={[0.2, 0.004, 0.02]} />
              </mesh>
              <mesh position={[-0.04, 0.006, 0.025]} rotation={[Math.PI / 2, 0, 0]} material={stitchSetup.brassMat}>
                <torusGeometry args={[0.026, 0.006, 8, 20]} />
              </mesh>
            </group>
            <group ref={shearBladeBRef}>
              <mesh position={[0.09, 0.003, -0.006]} material={stitchSetup.steelMat} castShadow>
                <boxGeometry args={[0.2, 0.004, 0.02]} />
              </mesh>
              <mesh position={[-0.04, 0.004, -0.025]} rotation={[Math.PI / 2, 0, 0]} material={stitchSetup.brassMat}>
                <torusGeometry args={[0.026, 0.006, 8, 20]} />
              </mesh>
            </group>
            <mesh position={[0, 0.007, 0]} material={stitchSetup.brassMat}>
              <cylinderGeometry args={[0.008, 0.008, 0.012, 12]} />
            </mesh>
          </group>
        </group>

        {/* Gold Zari Belly-Band */}
        <group ref={bellyBandRef} visible={false}>
          <mesh>
            <boxGeometry args={[0.452, 0.072, 0.088]} />
            <primitive object={ribbonMat} attach="material" />
          </mesh>
          <mesh position={[0, 0.038, 0]}>
            <boxGeometry args={[0.456, 0.006, 0.094]} />
            <primitive object={goldMat} attach="material" />
          </mesh>
          <mesh position={[0, 0.044, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.024, 0.024, 0.006, 24]} />
            <primitive object={goldMat} attach="material" />
          </mesh>
        </group>
      </group>

      {/* Articulated VastraKart Branded Packaging Bag */}
      <group ref={bagGroupRef} visible={false}>
        <mesh ref={frontWallRef} geometry={frontGeo} material={frontMat} castShadow receiveShadow />
        <mesh ref={backWallRef} geometry={backGeo} material={frontMat} castShadow receiveShadow />
        <mesh ref={leftGussetRef} geometry={leftGeo} material={gussetMat} castShadow />
        <mesh ref={rightGussetRef} geometry={rightGeo} material={gussetMat} castShadow />

        {/* Bottom Base & Inner Cavity Liner */}
        <mesh position={[0, 0.009, 0]} material={gussetMat}>
          <boxGeometry args={[W - 0.008, 0.018, D - 0.008]} />
        </mesh>
        <mesh position={[0, H * 0.44, 0]} material={innerLinerMat}>
          <boxGeometry args={[W - 0.016, H * 0.88, D - 0.016]} />
        </mesh>

        {/* Four Brass Eyelets */}
        {[
          [-0.14, H - 0.065, D / 2 + 0.002],
          [0.14, H - 0.065, D / 2 + 0.002],
          [-0.14, H - 0.065, -D / 2 - 0.002],
          [0.14, H - 0.065, -D / 2 - 0.002],
        ].map((pos, idx) => (
          <mesh key={idx} position={pos as [number, number, number]} material={goldMat}>
            <torusGeometry args={[0.012, 0.0035, 8, 20]} />
          </mesh>
        ))}

        {/* Braided Handles */}
        <mesh ref={frontHandleRef} geometry={frontHandleGeo} material={cordMat} castShadow />
        <mesh ref={backHandleRef} geometry={backHandleGeo} material={cordMat} castShadow />

        {/* Butter-Paper Tissue Liner */}
        <group ref={tissueGroupRef} position={[0, H - 0.04, 0]}>
          <mesh geometry={tissueGeoA} material={tissueMat} position={[0, 0.06, -0.055]} rotation={[-0.22, 0, 0]} />
          <mesh geometry={tissueGeoB} material={tissueMat} position={[0, 0.06, 0.055]} rotation={[0.22, 0, 0]} />
        </group>

        {/* Satin Bow & Gold Seal Tag */}
        <group ref={ribbonSealRef} position={[0, H + 0.04, 0.01]} visible={false}>
          {[-1, 1].map((s) => (
            <mesh
              key={s}
              position={[s * 0.028, 0, 0.012]}
              rotation={[0, 0, s * 0.35]}
              scale={[1.2, 0.72, 0.7]}
              material={ribbonMat}
            >
              <torusGeometry args={[0.032, 0.008, 10, 24]} />
            </mesh>
          ))}
          <mesh position={[0, -0.024, 0.022]} rotation={[Math.PI / 2, 0, 0]} material={goldMat}>
            <cylinderGeometry args={[0.022, 0.022, 0.005, 24]} />
          </mesh>
        </group>
      </group>

      {/* VastraKart Express Delivery Scooty (heading +X along the courtyard lane) */}
      <group ref={scootyGroupRef} visible={false}>
        <group ref={scootyBodyBobRef}>
          {/* Step-Through Floorboard & Underframe */}
          <mesh position={[0.08, 0.175, 0]} material={deliverySetup.vanMaroonMat} castShadow>
            <boxGeometry args={[0.42, 0.055, 0.28]} />
          </mesh>
          <mesh position={[0.08, 0.208, 0]} material={deliverySetup.chassisMat}>
            <boxGeometry args={[0.36, 0.015, 0.24]} />
          </mesh>

          {/* Front Steering Fork & Curved Front Mudguard */}
          <mesh position={[0.37, 0.36, 0]} rotation={[0, 0, 0.26]} material={deliverySetup.chassisMat} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 0.44, 12]} />
          </mesh>
          <mesh position={[0.44, 0.145, 0]} rotation={[Math.PI / 2, 0.4, 0]} material={deliverySetup.vanMaroonMat} castShadow>
            <cylinderGeometry args={[0.162, 0.162, 0.1, 18, 1, true, 0.1, Math.PI * 0.78]} />
          </mesh>

          {/* Curved Front Apron / Leg Shield + Gold Emblem */}
          <mesh position={[0.32, 0.43, 0]} rotation={[0, 0, 0.24]} material={deliverySetup.vanIvoryMat} castShadow>
            <boxGeometry args={[0.14, 0.48, 0.27]} />
          </mesh>
          <mesh position={[0.36, 0.33, 0]} rotation={[0, 0, 0.24]} material={deliverySetup.vanMaroonMat}>
            <boxGeometry args={[0.1, 0.24, 0.28]} />
          </mesh>
          <mesh position={[0.41, 0.49, 0]} rotation={[0, 0, 0.24]} material={deliverySetup.vanGoldMat}>
            <cylinderGeometry args={[0.028, 0.028, 0.02, 16]} />
          </mesh>

          {/* Handlebar Pod, Glowing Round Headlamp, Flyscreen & Wing Mirrors */}
          <mesh position={[0.26, 0.72, 0]} rotation={[0, 0, 0.14]} material={deliverySetup.vanIvoryMat} castShadow>
            <boxGeometry args={[0.15, 0.11, 0.22]} />
          </mesh>
          {/* Headlamp Brass Bezel & Glowing Lens */}
          <mesh position={[0.34, 0.72, 0]} rotation={[0, Math.PI / 2, 0]} material={deliverySetup.vanGoldMat}>
            <torusGeometry args={[0.048, 0.01, 10, 22]} />
          </mesh>
          <mesh position={[0.342, 0.72, 0]} rotation={[0, 0, Math.PI / 2]} material={deliverySetup.headlightMat}>
            <cylinderGeometry args={[0.044, 0.044, 0.02, 20]} />
          </mesh>
          {/* Twin Front Indicators */}
          <mesh position={[0.39, 0.58, 0.105]} material={deliverySetup.headlightMat}>
            <sphereGeometry args={[0.016, 10, 10]} />
          </mesh>
          <mesh position={[0.39, 0.58, -0.105]} material={deliverySetup.headlightMat}>
            <sphereGeometry args={[0.016, 10, 10]} />
          </mesh>
          {/* Tinted Windscreen */}
          <mesh position={[0.3, 0.85, 0]} rotation={[0, 0, 0.32]} material={deliverySetup.glassMat}>
            <boxGeometry args={[0.02, 0.16, 0.21]} />
          </mesh>
          {/* Handlebars & Grips */}
          <mesh position={[0.25, 0.73, 0]} rotation={[Math.PI / 2, 0, 0]} material={deliverySetup.chassisMat}>
            <cylinderGeometry args={[0.014, 0.014, 0.42, 12]} />
          </mesh>
          <mesh position={[0.25, 0.73, 0.19]} rotation={[Math.PI / 2, 0, 0]} material={deliverySetup.vanMaroonMat}>
            <cylinderGeometry args={[0.018, 0.018, 0.08, 12]} />
          </mesh>
          <mesh position={[0.25, 0.73, -0.19]} rotation={[Math.PI / 2, 0, 0]} material={deliverySetup.vanMaroonMat}>
            <cylinderGeometry args={[0.018, 0.018, 0.08, 12]} />
          </mesh>
          {/* Wing Mirrors */}
          {[-0.17, 0.17].map((mz, idx) => (
            <group key={idx} position={[0.26, 0.76, mz]}>
              <mesh position={[0, 0.055, 0]} rotation={[mz > 0 ? -0.2 : 0.2, 0, 0]} material={deliverySetup.chassisMat}>
                <cylinderGeometry args={[0.005, 0.005, 0.12, 8]} />
              </mesh>
              <mesh position={[-0.01, 0.115, mz > 0 ? 0.015 : -0.015]} material={deliverySetup.vanGoldMat}>
                <boxGeometry args={[0.015, 0.045, 0.068]} />
              </mesh>
            </group>
          ))}

          {/* Sculpted Rear Scooty Body Cowl + Chrome Exhaust + Ruby Taillight */}
          <mesh position={[-0.25, 0.34, 0]} material={deliverySetup.vanIvoryMat} castShadow>
            <boxGeometry args={[0.52, 0.26, 0.3]} />
          </mesh>
          <mesh position={[-0.26, 0.25, 0]} material={deliverySetup.vanMaroonMat}>
            <boxGeometry args={[0.54, 0.09, 0.31]} />
          </mesh>
          <mesh position={[-0.25, 0.31, 0.156]} material={deliverySetup.vanGoldMat}>
            <boxGeometry args={[0.48, 0.016, 0.008]} />
          </mesh>
          {/* Exhaust Muffler Pipe */}
          <mesh position={[-0.3, 0.16, 0.145]} rotation={[0, 0, Math.PI / 2 + 0.08]} material={deliverySetup.chassisMat} castShadow>
            <cylinderGeometry args={[0.026, 0.022, 0.38, 12]} />
          </mesh>
          {/* Ruby Taillight */}
          <mesh position={[-0.52, 0.38, 0]} material={deliverySetup.taillightMat}>
            <boxGeometry args={[0.03, 0.06, 0.1]} />
          </mesh>

          {/* Quilted Maroon Rider Saddle */}
          <mesh position={[-0.1, 0.5, 0]} material={deliverySetup.vanMaroonMat} castShadow>
            <boxGeometry args={[0.38, 0.075, 0.24]} />
          </mesh>
          <mesh position={[-0.1, 0.465, 0]} material={deliverySetup.vanGoldMat}>
            <boxGeometry args={[0.39, 0.012, 0.248]} />
          </mesh>

          {/* Brass Rear Carrier Rack */}
          <mesh position={[-0.38, 0.54, 0]} material={deliverySetup.vanGoldMat} castShadow>
            <boxGeometry args={[0.46, 0.025, 0.32]} />
          </mesh>

          {/* VastraKart Express Courier Carrier Trunk (at x = -0.36, y = 0.56..0.97) */}
          {/* Bottom Floor, Front Wall, Back Wall, Back Side Wall */}
          <mesh position={[-0.36, 0.565, 0]} material={deliverySetup.chassisMat} receiveShadow>
            <boxGeometry args={[0.48, 0.025, 0.36]} />
          </mesh>
          <mesh position={[-0.13, 0.77, 0]} material={deliverySetup.vanIvoryMat} castShadow>
            <boxGeometry args={[0.025, 0.41, 0.36]} />
          </mesh>
          <mesh position={[-0.59, 0.77, 0]} material={deliverySetup.vanMaroonMat} castShadow>
            <boxGeometry args={[0.025, 0.41, 0.36]} />
          </mesh>
          <mesh position={[-0.36, 0.77, -0.17]} material={deliverySetup.vanIvoryMat} castShadow>
            <boxGeometry args={[0.48, 0.41, 0.025]} />
          </mesh>
          {/* Camera-Facing (+Z) Trunk Wall with VastraKart Express Livery + Showcase Glass Window */}
          <mesh position={[-0.36, 0.65, 0.175]} material={deliverySetup.liveryMat} castShadow>
            <boxGeometry args={[0.48, 0.17, 0.025]} />
          </mesh>
          <mesh position={[-0.57, 0.85, 0.175]} material={deliverySetup.vanIvoryMat}>
            <boxGeometry args={[0.06, 0.23, 0.025]} />
          </mesh>
          <mesh position={[-0.15, 0.85, 0.175]} material={deliverySetup.vanIvoryMat}>
            <boxGeometry args={[0.06, 0.23, 0.025]} />
          </mesh>
          <mesh position={[-0.36, 0.955, 0.175]} material={deliverySetup.vanIvoryMat}>
            <boxGeometry args={[0.48, 0.04, 0.025]} />
          </mesh>
          <mesh position={[-0.36, 0.84, 0.175]} material={deliverySetup.glassMat}>
            <boxGeometry args={[0.36, 0.2, 0.012]} />
          </mesh>

          {/* Hinged Courier Trunk Top Lid (hinged at front edge x = -0.13, y = 0.975) */}
          <group ref={scootyTrunkLidRef} position={[-0.13, 0.975, 0]}>
            <mesh position={[-0.23, 0.015, 0]} material={deliverySetup.vanMaroonMat} castShadow>
              <boxGeometry args={[0.49, 0.035, 0.38]} />
            </mesh>
            <mesh position={[-0.23, 0.036, 0]} material={deliverySetup.vanGoldMat}>
              <boxGeometry args={[0.42, 0.012, 0.32]} />
            </mesh>
          </group>
        </group>

        {/* Two Spinning Spoked Scooty Wheels (Front at x = +0.44, Rear at x = -0.36) */}
        {[
          [0.44, 0.135, 0],
          [-0.36, 0.135, 0],
        ].map((pos, idx) => (
          <group
            key={idx}
            ref={(el) => {
              wheelRefs.current[idx] = el;
            }}
            position={pos as [number, number, number]}
          >
            {/* Rubber Tire Ring */}
            <mesh material={deliverySetup.tireMat} castShadow>
              <torusGeometry args={[0.102, 0.033, 12, 28]} />
            </mesh>
            {/* Brushed Brass Center Hub */}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={deliverySetup.vanGoldMat}>
              <cylinderGeometry args={[0.052, 0.052, 0.064, 18]} />
            </mesh>
            {/* Crossed Alloy Spokes for Visible Wheel Spin */}
            <mesh material={deliverySetup.chassisMat}>
              <boxGeometry args={[0.18, 0.018, 0.038]} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} material={deliverySetup.chassisMat}>
              <boxGeometry args={[0.18, 0.018, 0.038]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Indian Residence Doorstep Porch (Sandstone Steps, Carved Teak Door, Coir Mat, Glowing Brass Lantern) */}
      <group ref={doorstepGroupRef} position={[2.86, 0, -0.44]} rotation={[0, -0.26, 0]} visible={false}>
        {/* Lower & Upper Sandstone Steps */}
        <mesh position={[0, 0.025, 0.42]} material={deliverySetup.sandstoneMat} receiveShadow castShadow>
          <boxGeometry args={[1.48, 0.05, 0.92]} />
        </mesh>
        <mesh position={[0, 0.062, 0.32]} material={deliverySetup.sandstoneMat} receiveShadow castShadow>
          <boxGeometry args={[1.34, 0.045, 0.72]} />
        </mesh>

        {/* Woven Coir & Maroon Doorstep Welcome Mat */}
        <mesh position={[-0.24, 0.086, 0.38]} material={deliverySetup.coirMat} receiveShadow>
          <boxGeometry args={[0.62, 0.012, 0.42]} />
        </mesh>
        <mesh position={[-0.24, 0.089, 0.38]} material={deliverySetup.vanMaroonMat} receiveShadow>
          <boxGeometry args={[0.5, 0.008, 0.3]} />
        </mesh>

        {/* Stucco Facade Wall & Architectural Arch Pillars */}
        <mesh position={[0, 0.96, -0.08]} material={deliverySetup.wallStuccoMat} receiveShadow castShadow>
          <boxGeometry args={[1.68, 1.85, 0.16]} />
        </mesh>
        <mesh position={[-0.56, 0.88, 0.02]} material={deliverySetup.sandstoneMat} castShadow>
          <boxGeometry args={[0.16, 1.68, 0.12]} />
        </mesh>
        <mesh position={[0.56, 0.88, 0.02]} material={deliverySetup.sandstoneMat} castShadow>
          <boxGeometry args={[0.16, 1.68, 0.12]} />
        </mesh>
        <mesh position={[0, 1.72, 0.04]} material={deliverySetup.sandstoneMat} castShadow>
          <boxGeometry args={[1.42, 0.16, 0.18]} />
        </mesh>

        {/* Carved Teakwood Double Doors + Brass Knockers */}
        <mesh position={[0, 0.86, 0.01]} material={deliverySetup.teakDarkMat} castShadow>
          <boxGeometry args={[0.96, 1.54, 0.06]} />
        </mesh>
        <mesh position={[-0.23, 0.86, 0.035]} material={deliverySetup.teakDoorMat} castShadow>
          <boxGeometry args={[0.42, 1.44, 0.04]} />
        </mesh>
        <mesh position={[0.23, 0.86, 0.035]} material={deliverySetup.teakDoorMat} castShadow>
          <boxGeometry args={[0.42, 1.44, 0.04]} />
        </mesh>
        {[-0.08, 0.08].map((kx, idx) => (
          <mesh key={idx} position={[kx, 0.78, 0.068]} material={deliverySetup.vanGoldMat}>
            <torusGeometry args={[0.028, 0.006, 8, 18]} />
          </mesh>
        ))}

        {/* Warm Glowing Brass Porch Lantern */}
        <group position={[-0.56, 1.24, 0.12]}>
          <mesh position={[0, 0.08, -0.04]} material={deliverySetup.vanGoldMat}>
            <boxGeometry args={[0.025, 0.025, 0.09]} />
          </mesh>
          <mesh material={deliverySetup.lanternGlowMat}>
            <cylinderGeometry args={[0.045, 0.038, 0.12, 8]} />
          </mesh>
          <mesh position={[0, 0.072, 0]} material={deliverySetup.vanGoldMat}>
            <coneGeometry args={[0.06, 0.045, 8]} />
          </mesh>
          <pointLight ref={porchLightRef} position={[0, -0.02, 0.12]} color={0xffd27d} intensity={0} distance={2.6} />
        </group>

        {/* Terracotta Planter + Lush Courtyard Shrub */}
        <group position={[0.46, 0.085, 0.34]}>
          <mesh position={[0, 0.11, 0]} material={deliverySetup.terracottaMat} castShadow>
            <cylinderGeometry args={[0.12, 0.085, 0.22, 16]} />
          </mesh>
          <mesh position={[0, 0.28, 0]} material={deliverySetup.foliageMat} castShadow>
            <dodecahedronGeometry args={[0.14, 1]} />
          </mesh>
          <mesh position={[0.06, 0.34, 0.04]} material={deliverySetup.foliageMat} castShadow>
            <dodecahedronGeometry args={[0.09, 1]} />
          </mesh>
        </group>
      </group>
    </>
  );
}

export default function FabricJourney() {
  const scrollProgressRef = useRef(0);
  const syncHandleRef = useRef<((snap?: boolean) => void) | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(media.matches);
    const onMediaChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    media.addEventListener('change', onMediaChange);
    return () => media.removeEventListener('change', onMediaChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      scrollProgressRef.current = 0.96;
      syncHandleRef.current?.(true);
      return;
    }

    const root = document.documentElement;
    let rafId = 0;

    const updateProgress = () => {
      rafId = 0;
      const scrollTop = window.scrollY || root.scrollTop || 0;
      const maxScroll = Math.max(1, root.scrollHeight - window.innerHeight);
      const next = clamp01(scrollTop / maxScroll);
      if (Math.abs(next - scrollProgressRef.current) > 0.0001) {
        scrollProgressRef.current = next;
        syncHandleRef.current?.(false);
      }
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    // Sync initial position immediately and after async homepage content settles
    const initialMax = Math.max(1, root.scrollHeight - window.innerHeight);
    scrollProgressRef.current = clamp01((window.scrollY || root.scrollTop || 0) / initialMax);
    syncHandleRef.current?.(true);

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleUpdate);
      ro.observe(document.body);
    }

    const settleTimer = window.setTimeout(updateProgress, 240);

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (ro) ro.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none select-none bg-gradient-to-b from-[var(--vk-bg)] via-[var(--vk-beige)] to-[var(--vk-bg)]"
      />
    );
  }

  return (
    <div
      id="atelier-fabric-journey"
      aria-hidden="true"
      className="fixed inset-0 z-0 w-full h-[100dvh] bg-[var(--vk-bg)] overflow-hidden pointer-events-none select-none"
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        frameloop="demand"
        camera={{ fov: 35, position: [0.35, 1.65, 2.8], near: 0.1, far: 45 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
        }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglFailed(true);
          });
          gl.domElement.addEventListener('webglcontextrestored', () => {
            setWebglFailed(false);
          });
        }}
        fallback={null}
        onError={() => setWebglFailed(true)}
      >
        <FabricJourneyScene
          scrollProgressRef={scrollProgressRef}
          reducedMotion={reducedMotion}
          onSyncHandleRef={syncHandleRef}
        />
      </Canvas>
      {/* Subtle atmospheric veil so foreground homepage copy & imagery remain effortlessly legible */}
      <div className="absolute inset-0 bg-[var(--vk-bg)]/20" />
    </div>
  );
}
