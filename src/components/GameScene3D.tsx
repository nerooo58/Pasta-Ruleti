import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { PlayerColor, RoomPlayer } from '../firebase/roomService';
import {
  buildBakeryKitchen,
  buildCakeMesh,
  buildCenterTableLamp,
  buildChefCharacter,
  makeNameplateSprite,
  type CakeMeshBundle,
  type ChefRig,
} from '../game/kitchenBuilder';
import { CENTER_CAKE_OWNER, type CakeItem } from '../game/types';

export interface ExplosionTrigger {
  id: string;
  cakeId: string;
  ownerUid: string;
}

export interface ReactionTrigger {
  id: string;
  kind: 'clean' | 'bomb' | 'sniff' | 'trade';
  actorUid: string;
  cakeId?: string;
}

interface GameScene3DProps {
  players: RoomPlayer[];
  currentUid: string;
  cakes: Record<string, CakeItem>;
  busyMap: Record<string, string | null>;
  selectedCakeId: string | null;
  round?: number;
  explosionTrigger: ExplosionTrigger | null;
  reactionTrigger?: ReactionTrigger | null;
  onSelectCake: (cakeId: string) => void;
  onLoadProgress?: (progress: number, label: string) => void;
  onSceneReady?: () => void;
}

interface FireParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  baseScale: number;
  life: number;
  maxLife: number;
}

interface SmokeParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  baseScale: number;
  growFactor: number;
  baseOpacity: number;
  life: number;
  maxLife: number;
}

interface ChunkParticle {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  bounced: boolean;
}

interface EmberParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const _vec2 = new THREE.Vector2();
const _targetEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpWorldPos = new THREE.Vector3();
const _rayProxies: THREE.Object3D[] = [];
const _fireStartCol = new THREE.Color(0xfff4a8);
const _fireMidCol = new THREE.Color(0xff7a18);
const _fireEndCol = new THREE.Color(0x8e1808);
const _smokeWarmCol = new THREE.Color(0x4a3428);
const _smokeSootCol = new THREE.Color(0x211b19);

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createExplosionTextures(texSize: number) {
  // Multi-layered incandescent fireball puff texture (128 on low-RAM tablets, 256 on mid/high)
  const fireTex = makeCanvasTexture(texSize, (ctx, s) => {
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, s * 0.03, c, c, c * 0.96);
    g.addColorStop(0.0, 'rgba(255, 255, 245, 1)');
    g.addColorStop(0.2, 'rgba(255, 232, 128, 0.98)');
    g.addColorStop(0.46, 'rgba(255, 126, 26, 0.88)');
    g.addColorStop(0.74, 'rgba(182, 38, 12, 0.46)');
    g.addColorStop(1.0, 'rgba(60, 10, 4, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    // Inner turbulent flame tongues
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + (i % 2 === 0 ? 0.2 : -0.15);
      const dist = s * (i % 2 === 0 ? 0.17 : 0.22);
      const lx = c + Math.cos(a) * dist;
      const ly = c + Math.sin(a) * dist;
      const lr = s * (i % 2 === 0 ? 0.24 : 0.18);
      const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, lr);
      lg.addColorStop(0, 'rgba(255, 242, 160, 0.65)');
      lg.addColorStop(0.5, 'rgba(255, 98, 18, 0.34)');
      lg.addColorStop(1, 'rgba(120, 20, 5, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Incandescent bright core pinpoint
    const cg = ctx.createRadialGradient(c, c, 2, c, c, s * 0.18);
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    cg.addColorStop(0.55, 'rgba(255, 240, 150, 0.5)');
    cg.addColorStop(1, 'rgba(255, 180, 60, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(c, c, s * 0.18, 0, Math.PI * 2);
    ctx.fill();
  });

  // Billowing volumetric soot smoke cloud texture with warm ember under-lighting
  const smokeTex = makeCanvasTexture(texSize, (ctx, s) => {
    const c = s / 2;
    const lobes = [
      { x: 0, y: -0.02, r: 0.34, a: 0.92, warm: false },
      { x: -0.18, y: -0.08, r: 0.27, a: 0.78, warm: false },
      { x: 0.19, y: -0.06, r: 0.26, a: 0.76, warm: false },
      { x: -0.11, y: 0.17, r: 0.26, a: 0.74, warm: true },
      { x: 0.14, y: 0.15, r: 0.25, a: 0.72, warm: true },
      { x: 0.0, y: -0.21, r: 0.24, a: 0.7, warm: false },
      { x: -0.24, y: 0.08, r: 0.19, a: 0.58, warm: true },
      { x: 0.24, y: 0.08, r: 0.18, a: 0.56, warm: true },
      { x: 0.02, y: 0.22, r: 0.2, a: 0.62, warm: true },
    ];
    lobes.forEach((l) => {
      const gx = c + l.x * s;
      const gy = c + l.y * s;
      const gr = l.r * s;
      const g = ctx.createRadialGradient(gx, gy - gr * 0.16, gr * 0.08, gx, gy, gr);
      if (l.warm) {
        g.addColorStop(0.0, `rgba(225, 190, 165, ${l.a})`);
        g.addColorStop(0.45, `rgba(128, 92, 76, ${l.a * 0.8})`);
        g.addColorStop(0.78, `rgba(52, 36, 32, ${l.a * 0.42})`);
        g.addColorStop(1.0, 'rgba(26, 18, 16, 0)');
      } else {
        g.addColorStop(0.0, `rgba(214, 204, 196, ${l.a})`);
        g.addColorStop(0.45, `rgba(112, 100, 94, ${l.a * 0.78})`);
        g.addColorStop(0.78, `rgba(46, 38, 36, ${l.a * 0.38})`);
        g.addColorStop(1.0, 'rgba(24, 20, 18, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  // Sharp spiky dual-layer starburst impact flash texture
  const flashTex = makeCanvasTexture(texSize, (ctx, s) => {
    const c = s / 2;
    ctx.save();
    ctx.translate(c, c);

    // Soft radial halo behind spikes
    const hg = ctx.createRadialGradient(0, 0, 4, 0, 0, c * 0.9);
    hg.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
    hg.addColorStop(0.28, 'rgba(255, 214, 96, 0.65)');
    hg.addColorStop(0.62, 'rgba(255, 98, 18, 0.25)');
    hg.addColorStop(1.0, 'rgba(255, 50, 0, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, c * 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Primary sharp starburst
    const spikes = 16;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r =
        i % 2 === 0
          ? c * (i % 4 === 0 ? 0.96 : 0.72)
          : c * (0.2 + (i % 4 === 1 ? 0.08 : 0.02));
      const a = (i / (spikes * 2)) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, c * 0.96);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.3, 'rgba(255, 236, 138, 0.98)');
    g.addColorStop(0.68, 'rgba(255, 122, 24, 0.62)');
    g.addColorStop(1.0, 'rgba(255, 54, 6, 0)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  });

  // Expanding double-front shockwave pressure ring texture
  const ringTex = makeCanvasTexture(texSize, (ctx, s) => {
    const c = s / 2;
    const outer = ctx.createRadialGradient(c, c, c * 0.48, c, c, c * 0.99);
    outer.addColorStop(0.0, 'rgba(255, 210, 120, 0)');
    outer.addColorStop(0.28, 'rgba(255, 168, 72, 0.35)');
    outer.addColorStop(0.55, 'rgba(255, 238, 178, 0.96)');
    outer.addColorStop(0.72, 'rgba(255, 138, 38, 0.68)');
    outer.addColorStop(1.0, 'rgba(255, 80, 16, 0)');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.99, 0, Math.PI * 2);
    ctx.fill();

    // Thin trailing inner pressure echo ring
    const inner = ctx.createRadialGradient(c, c, c * 0.36, c, c, c * 0.56);
    inner.addColorStop(0.0, 'rgba(255, 230, 150, 0)');
    inner.addColorStop(0.5, 'rgba(255, 246, 210, 0.58)');
    inner.addColorStop(1.0, 'rgba(255, 180, 80, 0)');
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.56, 0, Math.PI * 2);
    ctx.fill();
  });

  // Bright stretched ember spark texture (64x64)
  const emberTex = makeCanvasTexture(64, (ctx, s) => {
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 0.5, c, c, c * 0.94);
    g.addColorStop(0.0, 'rgba(255, 255, 250, 1)');
    g.addColorStop(0.22, 'rgba(255, 232, 130, 0.98)');
    g.addColorStop(0.55, 'rgba(255, 112, 18, 0.58)');
    g.addColorStop(1.0, 'rgba(255, 42, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

  return {
    fireTex,
    smokeTex,
    flashTex,
    ringTex,
    emberTex,
    dispose: () => {
      fireTex.dispose();
      smokeTex.dispose();
      flashTex.dispose();
      ringTex.dispose();
      emberTex.dispose();
    },
  };
}

function getSeatAngle(seatIndex: number, totalPlayers: number): number {
  return (seatIndex / Math.max(1, totalPlayers)) * Math.PI * 2;
}

function computeCakeWorldPos(
  seatAngle: number,
  cakeIdx: number,
  totalForOwner: number,
): { x: number; z: number } {
  const radius = 0.82;
  const cx = Math.sin(seatAngle) * radius;
  const cz = Math.cos(seatAngle) * radius;
  if (totalForOwner <= 1) return { x: cx, z: cz };

  const spacing = 0.38;
  const offset = (cakeIdx - (totalForOwner - 1) / 2) * spacing;
  const tx = Math.cos(seatAngle);
  const tz = -Math.sin(seatAngle);
  return {
    x: cx + tx * offset,
    z: cz + tz * offset,
  };
}

const GameScene3DInner: React.FC<GameScene3DProps> = ({
  players,
  currentUid,
  cakes,
  busyMap,
  selectedCakeId,
  round = 1,
  explosionTrigger,
  reactionTrigger = null,
  onSelectCake,
  onLoadProgress,
  onSceneReady,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    players,
    currentUid,
    cakes,
    busyMap,
    selectedCakeId,
    round,
    onSelectCake,
    onLoadProgress,
    onSceneReady,
  });
  propsRef.current = {
    players,
    currentUid,
    cakes,
    busyMap,
    selectedCakeId,
    round,
    onSelectCake,
    onLoadProgress,
    onSceneReady,
  };

  const lastExplosionIdRef = useRef<string | null>(null);
  const pendingExplosionRef = useRef<ExplosionTrigger | null>(null);
  const lastReactionIdRef = useRef<string | null>(null);
  const pendingReactionRef = useRef<ReactionTrigger | null>(null);

  useEffect(() => {
    if (explosionTrigger && explosionTrigger.id !== lastExplosionIdRef.current) {
      lastExplosionIdRef.current = explosionTrigger.id;
      pendingExplosionRef.current = explosionTrigger;
    }
  }, [explosionTrigger]);

  useEffect(() => {
    if (reactionTrigger && reactionTrigger.id !== lastReactionIdRef.current) {
      lastReactionIdRef.current = reactionTrigger.id;
      pendingReactionRef.current = reactionTrigger;
    }
  }, [reactionTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const gpuProbe = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return { gpu: '', isSoftwareGl: true };
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param) ?? '');
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      const isSw = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      return { gpu, isSoftwareGl: isSw };
    })();
    const { gpu: gpuRenderer, isSoftwareGl } = gpuProbe;
    const deviceMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
    const hwCores = navigator.hardwareConcurrency ?? 8;
    const isMali = /\bMali\b/i.test(gpuRenderer);
    const isAndroid = /Android/i.test(navigator.userAgent);
    const isBudgetGpu =
      /\b(Mali-(4\d\d|T\d\d\d|G31|G51|G52|G57)|Adreno\s*(3\d\d|4\d\d|50[0-9]|610|612)|PowerVR|IMG|VideoCore|Vivante|SwiftShader|llvmpipe|softpipe)/i.test(
        gpuRenderer,
      );
    // Ultra-low tier covers 2GB RAM tablets & classic/entry Mali GPUs even if octa-core hides deviceMemory!
    const isUltraLowGpu =
      isSoftwareGl ||
      deviceMem <= 2.5 ||
      /Mali-(4\d\d|T\d\d\d|G31|G51|G52|G57)|Adreno\s*(3\d\d|4\d\d|50[0-9])|PowerVR/i.test(
        gpuRenderer,
      ) ||
      (isMali && (deviceMem <= 4 || hwCores <= 6)) ||
      (isAndroid && deviceMem <= 3);
    const isLowMemory =
      isUltraLowGpu ||
      isBudgetGpu ||
      deviceMem <= 3 ||
      hwCores <= 4 ||
      /Android\s+[5-9]\./i.test(navigator.userAgent);

    // Moody dark bakery atmosphere — one grand lamp above the table reveals players & cakes clearly
    // while walls and kitchen corners stay noticeably darker and dramatic.
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0705);
    scene.fog = new THREE.FogExp2(0x0b0705, 0.168);

    let viewW = container.clientWidth || window.innerWidth;
    let viewH = container.clientHeight || window.innerHeight;
    // Near plane 0.18 (vs 0.08) more than doubles 16-bit depth-buffer precision on mobile tablets,
    // eliminating z-fighting and meshes bleeding into each other.
    const camera = new THREE.PerspectiveCamera(58, viewW / viewH, 0.18, 20);
    const BASE_CAM_X = 0;
    const BASE_CAM_Y = 1.48;
    const BASE_CAM_Z = 1.82;
    camera.position.set(BASE_CAM_X, BASE_CAM_Y, BASE_CAM_Z);

    // ALWAYS keep precision: 'highp' — mediump causes severe texture tearing, UV wobble,
    // and geometry clipping/z-fighting on 2GB RAM Android tablet GPUs!
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isLowMemory,
      powerPreference: isLowMemory ? 'low-power' : 'high-performance',
      precision: 'highp',
      stencil: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isUltraLowGpu ? 1.18 : 1.14;
    let activePixelRatio = isUltraLowGpu
      ? 0.68
      : isLowMemory
        ? 0.84
        : Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(viewW, viewH);
    // Disable dynamic shadow-map pass on ultra-low Mali/2GB RAM tablets (soft baked contact discs stay crisp!)
    renderer.shadowMap.enabled = !isSoftwareGl && !isUltraLowGpu;
    // Never use BasicShadowMap (causes harsh square pixel blocks). PCFShadowMap gives soft edges even on tablets.
    renderer.shadowMap.type = isLowMemory ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // On 2GB RAM / Mali tablets, skip allocating the heavy PMREM float cubemap to save VRAM & ~500ms load time.
    let envTarget: THREE.WebGLRenderTarget | null = null;
    if (!isLowMemory) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.24;
      pmremGenerator.dispose();
    }

    // Warm bakery bounce fill so shadows stay rich instead of pitch black and silhouettes read cleanly
    const hemi = new THREE.HemisphereLight(
      0xffe9c8,
      0x3d281b,
      isUltraLowGpu ? 0.82 : isLowMemory ? 0.58 : 0.42,
    );
    scene.add(hemi);

    // Lightweight non-shadow warm bounce light in front of camera so the player's own cake gleams clearly
    // (skipped on ultra-low Mali GPUs where the single repositioned PointLight covers both table & front cake)
    if (!isUltraLowGpu) {
      const frontFill = new THREE.PointLight(0xffdfb2, 3.0, 4.6, 1.65);
      frontFill.position.set(0, 1.38, 1.62);
      scene.add(frontFill);
    }

    propsRef.current.onLoadProgress?.(28, 'Mutfak ve masa kuruluyor...');

    // Build moody closed bakery kitchen & shared PBR asset bank (lowSpec skips clearcoat & bumpMaps on Mali!)
    const maxAniso = isLowMemory ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const kitchen = buildBakeryKitchen(maxAniso, isLowMemory);
    scene.add(kitchen.group);

    // ONE grand centered overhead dome lamp lighting the table & all players
    const shadowSize = isLowMemory ? 512 : 1024;
    const centerLamp = buildCenterTableLamp(
      kitchen.assets,
      !isSoftwareGl && !isUltraLowGpu,
      shadowSize,
    );
    if (isUltraLowGpu) {
      // Remove SpotLight cone math on ultra-low Mali GPUs; brighten & shift PointLight forward slightly
      // so the entire table, all chefs, and the front cake shine brightly with just 2 lights total!
      centerLamp.group.remove(centerLamp.spotLight);
      centerLamp.spotLight.intensity = 0;
      centerLamp.baseSpotIntensity = 0;
      centerLamp.fillPoint.position.set(0, 1.92, 0.36);
      centerLamp.fillPoint.distance = 7.4;
      centerLamp.fillPoint.decay = 1.35;
      centerLamp.baseFillIntensity = 15.8;
      centerLamp.fillPoint.intensity = 15.8;
    }
    scene.add(centerLamp.group);

    // Transient warm orange-red explosion flash light (omitted on low-memory tablets to keep fragment shaders lean)
    const boomLight = isLowMemory ? null : new THREE.PointLight(0xff8428, 0, 8.2, 1.55);
    if (boomLight) {
      boomLight.position.set(0, 1.15, 0);
      scene.add(boomLight);
    }

    // On low-memory tablets, update shadow maps every 4th frame to slash shadow-pass GPU load
    if (isLowMemory && renderer.shadowMap.enabled) {
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
    }

    propsRef.current.onLoadProgress?.(55, 'Efektler ve oyuncular hazırlanıyor...');

    // Track shared asset references so disposing a chef rig never destroys shared textures/materials
    const sharedMats = new Set<THREE.Material>(kitchen.assets.materials);
    const sharedGeos = new Set<THREE.BufferGeometry>(kitchen.assets.geometries);
    const disposeChefSubtree = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        const asSprite = obj as THREE.Sprite;
        if (asSprite.isSprite && asSprite.material) {
          asSprite.material.map?.dispose();
          asSprite.material.dispose();
          return;
        }
        const asMesh = obj as THREE.Mesh;
        if (asMesh.isMesh) {
          if (asMesh.geometry && !sharedGeos.has(asMesh.geometry)) {
            asMesh.geometry.dispose();
          }
          const mats = Array.isArray(asMesh.material) ? asMesh.material : [asMesh.material];
          mats.forEach((m) => {
            if (m && !sharedMats.has(m)) {
              m.dispose();
            }
          });
        }
      });
    };

    const chefsGroup = new THREE.Group();
    const cakesGroup = new THREE.Group();
    const fxGroup = new THREE.Group();
    scene.add(chefsGroup, cakesGroup, fxGroup);

    interface ChefEntry {
      rig: ChefRig;
      color: string;
      name: string;
      busy: boolean;
      isBot: boolean;
      reactionKind: 'none' | 'clean' | 'bomb' | 'sniff';
      reactionTimer: number;
      blinkTimer: number;
      blinkPhase: number;
      gaspTimer: number;
      // Bomb explosion gravity physics & charring state
      physActive: boolean;
      launched: boolean;
      physPos: THREE.Vector3;
      physVel: THREE.Vector3;
      physRot: THREE.Euler;
      physAngVel: THREE.Vector3;
      physBounces: number;
      charLevel: number;
      charTarget: number;
      emberGlow: number;
      smolderTimer: number;
      smolderAccum: number;
    }
    const chefEntries = new Map<string, ChefEntry>();
    const cakeEntries = new Map<string, CakeMeshBundle>();

    // Procedural explosion textures & fixed pre-allocated particle pools (zero GC on BOOM!)
    const expTex = createExplosionTextures(isUltraLowGpu ? 96 : isLowMemory ? 128 : 256);

    // Floating warm golden dust motes as a SINGLE Points draw call (omitted completely on ultra-low GPUs)
    let moteGeo: THREE.BufferGeometry | null = null;
    let moteMat: THREE.PointsMaterial | null = null;
    let motePosAttr: THREE.BufferAttribute | null = null;
    const moteCount = isUltraLowGpu ? 0 : isLowMemory ? 10 : 16;
    const moteBase = new Float32Array(moteCount * 5); // bx, by, bz, phase, speed
    if (moteCount > 0) {
      const moteCoords = new Float32Array(moteCount * 3);
      for (let i = 0; i < moteCount; i++) {
        const a = (i / moteCount) * Math.PI * 2;
        const r = 0.25 + (i % 5) * 0.3;
        const bx = Math.cos(a) * r;
        const by = 0.96 + (i % 4) * 0.35;
        const bz = Math.sin(a) * r;
        moteBase[i * 5] = bx;
        moteBase[i * 5 + 1] = by;
        moteBase[i * 5 + 2] = bz;
        moteBase[i * 5 + 3] = i * 0.85;
        moteBase[i * 5 + 4] = 0.32 + (i % 4) * 0.12;
        moteCoords[i * 3] = bx;
        moteCoords[i * 3 + 1] = by;
        moteCoords[i * 3 + 2] = bz;
      }
      moteGeo = new THREE.BufferGeometry();
      motePosAttr = new THREE.BufferAttribute(moteCoords, 3);
      motePosAttr.setUsage(THREE.DynamicDrawUsage);
      moteGeo.setAttribute('position', motePosAttr);
      moteMat = new THREE.PointsMaterial({
        size: 0.044,
        map: expTex.emberTex,
        color: 0xffdf9a,
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      });
      const motePoints = new THREE.Points(moteGeo, moteMat);
      motePoints.frustumCulled = false;
      fxGroup.add(motePoints);
    }

    const flashMat = new THREE.SpriteMaterial({
      map: expTex.flashTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flashSprite = new THREE.Sprite(flashMat);
    flashSprite.visible = false;
    flashSprite.renderOrder = 15;
    fxGroup.add(flashSprite);
    let flashLife = -1;
    const FLASH_MAX_LIFE = 0.22;

    const ringGeo = new THREE.PlaneGeometry(1, 1);
    const ringMat = new THREE.MeshBasicMaterial({
      map: expTex.ringTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const shockRing = new THREE.Mesh(ringGeo, ringMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.visible = false;
    shockRing.renderOrder = 14;
    fxGroup.add(shockRing);
    let ringLife = -1;
    const RING_MAX_LIFE = 0.52;

    // Second tilted pressure wave ring for volumetric 3D blast punch
    const ringMat2 = new THREE.MeshBasicMaterial({
      map: expTex.ringTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const shockRing2 = new THREE.Mesh(ringGeo, ringMat2);
    shockRing2.visible = false;
    shockRing2.renderOrder = 14;
    fxGroup.add(shockRing2);
    let ring2Life = -1;
    const RING2_MAX_LIFE = 0.42;

    const firePoolCount = isUltraLowGpu ? 8 : isLowMemory ? 10 : 18;
    const smokePoolCount = isUltraLowGpu ? 12 : isLowMemory ? 16 : 30;
    const chunkPoolCount = isUltraLowGpu ? 12 : isLowMemory ? 16 : 28;
    const emberPoolCount = isUltraLowGpu ? 10 : isLowMemory ? 14 : 24;

    const firePool: FireParticle[] = Array.from({ length: firePoolCount }, () => {
      const mat = new THREE.SpriteMaterial({
        map: expTex.fireTex,
        color: _fireStartCol.clone(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 12;
      fxGroup.add(sprite);
      return {
        sprite,
        mat,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rotSpeed: 0,
        baseScale: 0.42,
        life: 0,
        maxLife: 0.52,
      };
    });

    const smokePool: SmokeParticle[] = Array.from({ length: smokePoolCount }, () => {
      const mat = new THREE.SpriteMaterial({
        map: expTex.smokeTex,
        color: _smokeSootCol.clone(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 10;
      fxGroup.add(sprite);
      return {
        sprite,
        mat,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rotSpeed: 0,
        baseScale: 0.4,
        growFactor: 2.1,
        baseOpacity: 0.76,
        life: 0,
        maxLife: 1.35,
      };
    });

    const chunkGeo = new THREE.DodecahedronGeometry(0.044, 0);
    const makeChunkMat = (hex: number, rough: number) =>
      isLowMemory
        ? new THREE.MeshLambertMaterial({ color: hex })
        : new THREE.MeshStandardMaterial({ color: hex, roughness: rough });
    const chunkPinkMat = makeChunkMat(0xf48da9, 0.55);
    const chunkWhiteMat = makeChunkMat(0xfcf2e1, 0.56);
    const chunkSpongeMat = makeChunkMat(0xe6be7e, 0.8);
    const chunkBerryMat = makeChunkMat(0xc81f3f, 0.25);
    const chunkCharMat = makeChunkMat(0x261c18, 0.92);
    const chunkMats = [chunkCharMat, chunkPinkMat, chunkWhiteMat, chunkSpongeMat, chunkBerryMat];
    const chunkPool: ChunkParticle[] = Array.from({ length: chunkPoolCount }, (_, i) => {
      const mat = chunkMats[i % chunkMats.length];
      const mesh = new THREE.Mesh(chunkGeo, mat);
      mesh.visible = false;
      fxGroup.add(mesh);
      return {
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
        maxLife: 1.2,
        bounced: false,
      };
    });

    const emberPool: EmberParticle[] = Array.from({ length: emberPoolCount }, () => {
      const mat = new THREE.SpriteMaterial({
        map: expTex.emberTex,
        color: 0xffe078,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 13;
      fxGroup.add(sprite);
      return {
        sprite,
        mat,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.85,
      };
    });

    const spawnSmokeWisp = (
      x: number,
      y: number,
      z: number,
      scale: number,
      opacity: number,
      riseSpeed: number,
    ) => {
      for (let i = 0; i < smokePool.length; i++) {
        const s = smokePool[i];
        if (!s.active) {
          s.active = true;
          s.life = 0;
          s.maxLife = 0.85 + Math.random() * 0.6;
          s.vx = (Math.random() - 0.5) * 0.25;
          s.vy = riseSpeed + Math.random() * 0.24;
          s.vz = (Math.random() - 0.5) * 0.25;
          s.rotSpeed = (Math.random() - 0.5) * 1.5;
          s.baseScale = scale;
          s.growFactor = 1.95;
          s.baseOpacity = opacity;
          s.mat.color.copy(_smokeSootCol);
          s.mat.rotation = Math.random() * Math.PI * 2;
          s.sprite.position.set(x, y, z);
          s.sprite.scale.setScalar(scale);
          s.sprite.visible = true;
          return;
        }
      }
    };

    const spawnExplosionAt = (x: number, y: number, z: number) => {
      if (boomLight) {
        boomLight.position.set(x, y + 0.45, z);
        boomLight.intensity = 46;
      }

      // 1. Instant bright dual-layer starburst impact flash
      flashSprite.position.set(x, y + 0.2, z);
      flashSprite.scale.setScalar(0.32);
      flashMat.opacity = 1;
      flashMat.rotation = Math.random() * Math.PI * 2;
      flashSprite.visible = true;
      flashLife = 0;

      // 2. Expanding horizontal shockwave ring across the table
      shockRing.position.set(x, Math.max(0.81, y + 0.04), z);
      shockRing.scale.setScalar(0.25);
      ringMat.opacity = 0.98;
      shockRing.visible = true;
      ringLife = 0;

      // 2b. Second tilted vertical shockwave ring for dramatic 3D impact
      shockRing2.position.set(x, y + 0.24, z);
      shockRing2.rotation.set(0.35 + (Math.random() - 0.5) * 0.4, Math.random() * Math.PI, 0.2);
      shockRing2.scale.setScalar(0.2);
      ringMat2.opacity = 0.85;
      shockRing2.visible = true;
      ring2Life = 0;

      // 3. Fireball puff sprites (rising mushroom-core plumes + radial blast puffs)
      const coreCount = isLowMemory ? 4 : 6;
      for (let i = 0; i < firePool.length; i++) {
        const f = firePool[i];
        f.active = true;
        f.life = 0;
        const isCorePlume = i < coreCount;
        f.maxLife = isCorePlume ? 0.5 + Math.random() * 0.26 : 0.36 + Math.random() * 0.26;
        const a = (i / firePool.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
        const spd = isCorePlume ? 0.16 + Math.random() * 0.4 : 0.72 + Math.random() * 1.45;
        f.vx = Math.cos(a) * spd;
        f.vy = isCorePlume ? 2.1 + Math.random() * 1.45 : 0.65 + Math.random() * 1.5;
        f.vz = Math.sin(a) * spd;
        f.rotSpeed = (Math.random() - 0.5) * 4.2;
        f.baseScale = isCorePlume ? 0.46 + Math.random() * 0.26 : 0.34 + Math.random() * 0.3;
        f.mat.color.copy(_fireStartCol);
        f.mat.rotation = Math.random() * Math.PI * 2;
        f.mat.opacity = 1;
        f.sprite.position.set(x, y + (isCorePlume ? 0.22 : 0.14), z);
        f.sprite.scale.setScalar(f.baseScale);
        f.sprite.visible = true;
      }

      // 4. Billowing soot smoke plumes (warm ember bottom + dark billowing mushroom top)
      const smokeBurst = Math.min(smokePool.length, isLowMemory ? 12 : 18);
      const topCount = isLowMemory ? 5 : 7;
      for (let i = 0; i < smokeBurst; i++) {
        const s = smokePool[i];
        s.active = true;
        s.life = 0;
        s.maxLife = 1.15 + Math.random() * 0.85;
        const isTop = i < topCount;
        const a = (i / smokeBurst) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const spd = isTop ? 0.25 + Math.random() * 0.5 : 0.55 + Math.random() * 1.18;
        s.vx = Math.cos(a) * spd;
        s.vy = isTop ? 1.5 + Math.random() * 1.1 : 0.55 + Math.random() * 1.1;
        s.vz = Math.sin(a) * spd;
        s.rotSpeed = (Math.random() - 0.5) * 2.0;
        s.baseScale = isTop ? 0.42 + Math.random() * 0.28 : 0.32 + Math.random() * 0.24;
        s.growFactor = isTop ? 2.65 : 2.25;
        s.baseOpacity = 0.82;
        s.mat.color.copy(i % 2 === 0 ? _smokeWarmCol : _smokeSootCol);
        s.mat.rotation = Math.random() * Math.PI * 2;
        s.mat.opacity = s.baseOpacity;
        s.sprite.position.set(x, y + 0.18, z);
        s.sprite.scale.setScalar(s.baseScale);
        s.sprite.visible = true;
      }

      // 5. Tumbling cake frosting, golden sponge, ruby berry & charred debris chunks with gravity bounce
      for (let i = 0; i < chunkPool.length; i++) {
        const c = chunkPool[i];
        c.active = true;
        c.bounced = false;
        c.life = 0;
        c.maxLife = 1.1 + Math.random() * 0.65;
        const a = (i / chunkPool.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const spd = 1.3 + Math.random() * 2.75;
        c.vx = Math.cos(a) * spd;
        c.vy = 2.4 + Math.random() * 3.1;
        c.vz = Math.sin(a) * spd;
        c.rx = (Math.random() - 0.5) * 14;
        c.ry = (Math.random() - 0.5) * 14;
        c.rz = (Math.random() - 0.5) * 14;
        c.mesh.position.set(x, y + 0.15, z);
        c.mesh.scale.setScalar(0.55 + Math.random() * 0.92);
        c.mesh.visible = true;
      }

      // 6. Bright fast ember sparks
      for (let i = 0; i < emberPool.length; i++) {
        const e = emberPool[i];
        e.active = true;
        e.life = 0;
        e.maxLife = 0.55 + Math.random() * 0.52;
        const a = Math.random() * Math.PI * 2;
        const spd = 2.0 + Math.random() * 3.6;
        e.vx = Math.cos(a) * spd;
        e.vy = 2.1 + Math.random() * 3.6;
        e.vz = Math.sin(a) * spd;
        e.mat.opacity = 1;
        e.sprite.position.set(x, y + 0.18, z);
        e.sprite.scale.setScalar(0.08 + Math.random() * 0.1);
        e.sprite.visible = true;
      }
    };

    // Camera look, zoom & POV bomb launch recoil / 6s ragdoll flight physics
    let targetYaw = 0;
    let targetPitch = -0.3;
    let currentYaw = 0;
    let currentPitch = -0.3;
    let targetFov = 58;
    let currentFov = 58;
    let shakeIntensity = 0;
    let camLaunchY = 0;
    let camLaunchVelY = 0;
    let camRoll = 0;
    let camRollVel = 0;
    let lastRoundTracked = propsRef.current.round;

    // Local player 6-second first-person bomb launch physics (character stays where it lands!)
    const SELF_POV_FLIGHT_SECONDS = 6.0;
    const SELF_RETURN_DURATION = 0.85;
    const ROOM_BOUND_XZ = 3.12;
    const ROOM_CEILING_Y = 3.05;
    let selfColor: PlayerColor = 'red';
    let selfPovActive = false;
    let selfPovReturning = false;
    let selfPovTimer = 0;
    let selfReturnProgress = 0;
    let selfPhysActive = false;
    let selfPhysBounces = 0;
    let selfSmolderAccum = 0;
    const selfPhysPos = new THREE.Vector3(BASE_CAM_X, BASE_CAM_Y, BASE_CAM_Z);
    const selfPhysVel = new THREE.Vector3();
    const selfPhysEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    const selfPhysAngVel = new THREE.Vector3();
    const selfReturnStartPos = new THREE.Vector3();
    const selfReturnStartQuat = new THREE.Quaternion();
    const _seatReturnPos = new THREE.Vector3(BASE_CAM_X, BASE_CAM_Y, BASE_CAM_Z);
    const _seatReturnQuat = new THREE.Quaternion();
    const _tmpFlightQuat = new THREE.Quaternion();
    let selfBodyEntry: {
      rig: ReturnType<typeof buildChefCharacter>;
      color: PlayerColor;
      smolderTimer: number;
      smolderAccum: number;
    } | null = null;

    const clearSelfBody = () => {
      if (!selfBodyEntry) return;
      chefsGroup.remove(selfBodyEntry.rig.group);
      disposeChefSubtree(selfBodyEntry.rig.group);
      selfBodyEntry = null;
    };

    const spawnSelfBodyAtCrashSite = () => {
      if (!selfBodyEntry || selfBodyEntry.color !== selfColor) {
        clearSelfBody();
        const rig = buildChefCharacter(selfColor, kitchen.assets);
        rig.applyCharLevel(1.0, 0.25);
        // Dramatic sprawled shock pose
        rig.armL.rotation.set(-1.7, 0, 0.58);
        rig.armR.rotation.set(-1.7, 0, -0.58);
        rig.forearmL.rotation.set(-0.26, 0.12, 0);
        rig.forearmR.rotation.set(-0.26, -0.12, 0);
        rig.headGroup.rotation.set(-0.18, 0, 0.22);
        rig.hatGroup.rotation.set(-0.26, 0, 0.28);
        rig.eyeGroupL.scale.set(1.18, 1.18, 1);
        rig.eyeGroupR.scale.set(1.18, 1.18, 1);
        rig.browL.position.y = 0.256;
        rig.browR.position.y = 0.256;
        rig.browL.rotation.z = 0.38;
        rig.browR.rotation.z = -0.38;
        chefsGroup.add(rig.group);
        selfBodyEntry = {
          rig,
          color: selfColor,
          smolderTimer: 10.0,
          smolderAccum: 0,
        };
      }
      // Keep the blackened body sprawled right where our character landed inside open floor bounds
      const settledX = THREE.MathUtils.clamp(selfPhysPos.x, -2.58, 2.58);
      const settledZ = THREE.MathUtils.clamp(selfPhysPos.z, -2.58, 2.58);
      selfBodyEntry.rig.group.position.set(settledX, 0, settledZ);
      selfBodyEntry.rig.group.rotation.set(0, selfPhysEuler.y, 0);
      selfBodyEntry.rig.actorGroup.position.set(0, 0.22, 0);
      selfBodyEntry.rig.actorGroup.rotation.set(
        -1.42,
        0,
        THREE.MathUtils.clamp(Math.atan2(Math.sin(selfPhysEuler.z), Math.cos(selfPhysEuler.z)) * 0.35, -0.35, 0.35),
      );
      selfBodyEntry.rig.group.visible = true;
      selfBodyEntry.smolderTimer = 10.0;
      selfBodyEntry.smolderAccum = 0;
    };

    const pressedKeys = new Set<string>();
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const code = e.code;
      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD'
      ) {
        pressedKeys.add(code);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
    };
    const handleBlur = () => {
      pressedKeys.clear();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastX = 0;
    let lastY = 0;
    let totalDragDist = 0;
    const raycaster = new THREE.Raycaster();

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetFov = THREE.MathUtils.clamp(targetFov + e.deltaY * 0.03, 40, 68);
    };

    let cachedRect = renderer.domElement.getBoundingClientRect();

    const handlePointerDown = (e: PointerEvent) => {
      cachedRect = renderer.domElement.getBoundingClientRect();
      isDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      totalDragDist = 0;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        totalDragDist += Math.hypot(dx, dy);

        const sens = 0.0052;
        targetYaw = THREE.MathUtils.clamp(targetYaw - dx * sens, -1.35, 1.35);
        targetPitch = THREE.MathUtils.clamp(targetPitch - dy * sens, -0.58, 0.48);
        return;
      }

      // Skip hover raycasts on touchscreens to save CPU/GC on mobile tablets
      if (e.pointerType !== 'mouse') return;

      _vec2.x = ((e.clientX - cachedRect.left) / cachedRect.width) * 2 - 1;
      _vec2.y = -((e.clientY - cachedRect.top) / cachedRect.height) * 2 + 1;
      raycaster.setFromCamera(_vec2, camera);
      _rayProxies.length = 0;
      const { cakes: liveCakes, currentUid: selfUid } = propsRef.current;
      cakeEntries.forEach((bundle, id) => {
        const item = liveCakes[id];
        if (item && item.ownerUid === selfUid && !item.exploded && item.bitesLeft > 0) {
          _rayProxies.push(bundle.hitProxy);
        }
      });
      const hits = _rayProxies.length > 0 ? raycaster.intersectObjects(_rayProxies, false) : [];
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        renderer.domElement.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore if already released
      }

      const moveFromStart = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
      if (moveFromStart < 9 && totalDragDist < 12) {
        _vec2.x = ((e.clientX - cachedRect.left) / cachedRect.width) * 2 - 1;
        _vec2.y = -((e.clientY - cachedRect.top) / cachedRect.height) * 2 + 1;
        raycaster.setFromCamera(_vec2, camera);

        _rayProxies.length = 0;
        const { cakes: liveCakes, currentUid: selfUid, onSelectCake: pick } = propsRef.current;
        cakeEntries.forEach((bundle, id) => {
          const item = liveCakes[id];
          if (item && item.ownerUid === selfUid && !item.exploded && item.bitesLeft > 0) {
            _rayProxies.push(bundle.hitProxy);
          }
        });

        const hits = _rayProxies.length > 0 ? raycaster.intersectObjects(_rayProxies, false) : [];
        if (hits.length > 0) {
          const pickedId = hits[0].object.userData.cakeId as string | undefined;
          if (pickedId) {
            pick(pickedId);
          }
        }
      }
    };

    const canvasEl = renderer.domElement;
    canvasEl.style.touchAction = 'none';
    canvasEl.addEventListener('pointerdown', handlePointerDown);
    canvasEl.addEventListener('pointermove', handlePointerMove);
    canvasEl.addEventListener('pointerup', handlePointerUp);
    canvasEl.addEventListener('pointercancel', handlePointerUp);
    canvasEl.addEventListener('wheel', handleWheel, { passive: false });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w !== viewW || h !== viewH) {
        viewW = w;
        viewH = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
      cachedRect = renderer.domElement.getBoundingClientRect();
    };
    window.addEventListener('resize', handleResize);

    propsRef.current.onLoadProgress?.(78, 'Işık ve dokular derleniyor...');

    let frameId = 0;
    let disposed = false;
    let pausedByVisibility = document.hidden;
    let contextLost = false;
    let frameCount = 0;
    let warmupFramesDone = 0;
    let lastTime = performance.now();
    const startTime = lastTime;
    // Multi-step adaptive fillrate scaler: smoothly drops pixel ratio on slow Mali/tablet GPUs
    let emaDt = 0.016;
    let slowDuration = 0;
    const minPixelRatio = isUltraLowGpu ? 0.5 : isLowMemory ? 0.58 : 0.75;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const resetChefPhysicsAndChar = (entry: ChefEntry) => {
      entry.physActive = false;
      entry.launched = false;
      entry.physPos.set(0, 0, 0);
      entry.physVel.set(0, 0, 0);
      entry.physRot.set(0, 0, 0);
      entry.physAngVel.set(0, 0, 0);
      entry.physBounces = 0;
      entry.charLevel = 0;
      entry.charTarget = 0;
      entry.emberGlow = 0;
      entry.smolderTimer = 0;
      entry.smolderAccum = 0;
      entry.rig.actorGroup.position.set(0, 0, 0);
      entry.rig.actorGroup.rotation.set(0, 0, 0);
      entry.rig.applyCharLevel(0, 0);
    };

    // Hoisted reusable containers to keep per-frame JS GC allocations at zero
    const angleByUid = new Map<string, number>();
    const validOpponentUids = new Set<string>();
    const cakesByOwner = new Map<string, CakeItem[]>();
    const cakeOwnerArrays: CakeItem[][] = [];
    const validCakeIds = new Set<string>();
    let lastCakesRef: Record<string, CakeItem> | null = null;
    let lastPlayersRef: RoomPlayer[] | null = null;
    let lastSelfUidSynced = '';
    let lastActiveCakeSynced: string | null = null;

    const syncDynamicEntities = (elapsed: number, dt: number) => {
      const {
        players: list,
        currentUid: selfUid,
        cakes: liveCakes,
        busyMap: liveBusy,
        selectedCakeId: activeCake,
        round: currentRound,
      } = propsRef.current;

      const roundChanged = currentRound !== lastRoundTracked;
      // Reset charred/launched chefs cleanly back into their chairs at the start of every new round
      if (roundChanged) {
        lastRoundTracked = currentRound;
        chefEntries.forEach((entry) => resetChefPhysicsAndChar(entry));
        camLaunchY = 0;
        camLaunchVelY = 0;
        camRoll = 0;
        camRollVel = 0;
        selfPovActive = false;
        selfPovReturning = false;
        selfPovTimer = 0;
        selfPhysActive = false;
        selfReturnProgress = 0;
        clearSelfBody();
      }

      // Subtle organic Edison filament flicker on the central overhead table lamp (skipped on ultra-low GPUs)
      if (!isUltraLowGpu) {
        const lampFlicker =
          0.965 + Math.sin(elapsed * 4.2) * 0.02 + Math.cos(elapsed * 9.3) * 0.015;
        centerLamp.spotLight.intensity = centerLamp.baseSpotIntensity * lampFlicker;
        centerLamp.fillPoint.intensity = centerLamp.baseFillIntensity * lampFlicker;
      }

      const rosterChanged =
        list !== lastPlayersRef || selfUid !== lastSelfUidSynced || roundChanged;
      const cakesDirty =
        liveCakes !== lastCakesRef ||
        activeCake !== lastActiveCakeSynced ||
        rosterChanged ||
        cakeEntries.size === 0;

      const totalPlayers = list.length;
      const selfIdx = list.findIndex((p) => p.uid === selfUid);
      const startIdx = selfIdx >= 0 ? selfIdx : 0;

      if (rosterChanged) {
        angleByUid.clear();
        validOpponentUids.clear();
      }

      if (pendingReactionRef.current) {
        const react = pendingReactionRef.current;
        pendingReactionRef.current = null;
        if (react.cakeId) {
          const targetCake = cakeEntries.get(react.cakeId);
          if (targetCake) {
            targetCake.bounceAmount = react.kind === 'sniff' ? 0.18 : 0.3;
          }
        }
        if (react.kind === 'trade') {
          cakeEntries.forEach((b) => {
            b.bounceAmount = Math.max(b.bounceAmount, 0.24);
          });
        }
        const targetChef = chefEntries.get(react.actorUid);
        if (targetChef && react.kind !== 'trade') {
          targetChef.reactionKind = react.kind;
          targetChef.reactionTimer = react.kind === 'bomb' ? 1.2 : 0.95;
        }
      }

      for (let idx = 0; idx < totalPlayers; idx++) {
        const player = list[(startIdx + idx) % totalPlayers];
        const angle = getSeatAngle(idx, totalPlayers);
        if (rosterChanged) {
          angleByUid.set(player.uid, angle);
        }

        if (player.uid === selfUid) {
          selfColor = player.color;
          continue;
        }
        if (rosterChanged) {
          validOpponentUids.add(player.uid);
        }

        const isBusy = Boolean(liveBusy[player.uid]);
        const isBot = Boolean(player.isBot);
        let entry = chefEntries.get(player.uid);
        let rebuilt = false;
        if (
          !entry ||
          entry.color !== player.color ||
          entry.name !== player.name ||
          entry.busy !== isBusy ||
          entry.isBot !== isBot
        ) {
          rebuilt = true;
          const prev = entry;
          if (prev) {
            chefsGroup.remove(prev.rig.group);
            disposeChefSubtree(prev.rig.group);
          }
          const rig = buildChefCharacter(player.color, kitchen.assets);
          const sprite = makeNameplateSprite(player.name, player.color, isBusy, isBot);
          sprite.position.set(0, 1.88, 0);
          rig.group.add(sprite);
          chefsGroup.add(rig.group);
          entry = {
            rig,
            color: player.color,
            name: player.name,
            busy: isBusy,
            isBot,
            reactionKind: prev?.reactionKind ?? 'none',
            reactionTimer: prev?.reactionTimer ?? 0,
            blinkTimer: prev?.blinkTimer ?? 1.8 + Math.random() * 2.8,
            blinkPhase: prev?.blinkPhase ?? 0,
            gaspTimer: prev?.gaspTimer ?? 0,
            physActive: prev?.physActive ?? false,
            launched: prev?.launched ?? false,
            physPos: prev ? prev.physPos.clone() : new THREE.Vector3(),
            physVel: prev ? prev.physVel.clone() : new THREE.Vector3(),
            physRot: prev ? prev.physRot.clone() : new THREE.Euler(),
            physAngVel: prev ? prev.physAngVel.clone() : new THREE.Vector3(),
            physBounces: prev?.physBounces ?? 0,
            charLevel: prev?.charLevel ?? 0,
            charTarget: prev?.charTarget ?? 0,
            emberGlow: prev?.emberGlow ?? 0,
            smolderTimer: prev?.smolderTimer ?? 0,
            smolderAccum: prev?.smolderAccum ?? 0,
          };
          if (entry.charLevel > 0) {
            entry.rig.applyCharLevel(entry.charLevel, entry.emberGlow);
          }
          entry.rig.actorGroup.position.copy(entry.physPos);
          entry.rig.actorGroup.rotation.copy(entry.physRot);
          chefEntries.set(player.uid, entry);
        }

        if (rebuilt || rosterChanged) {
          const seatRadius = 1.66;
          entry.rig.group.position.set(
            Math.sin(angle) * seatRadius,
            0,
            Math.cos(angle) * seatRadius,
          );
          entry.rig.group.lookAt(0, 0, 0);
          entry.rig.group.updateMatrixWorld(true);
          if (!entry.launched) {
            entry.physPos.set(entry.rig.group.position.x, 0, entry.rig.group.position.z);
          }
        }

        // Smooth charring + cooling ember glow
        if (entry.charLevel !== entry.charTarget || entry.emberGlow > 0.005) {
          entry.charLevel = THREE.MathUtils.damp(entry.charLevel, entry.charTarget, 14, dt);
          entry.emberGlow = THREE.MathUtils.damp(entry.emberGlow, 0, 2.2, dt);
          entry.rig.applyCharLevel(entry.charLevel, entry.emberGlow);
        }

        // Real gravity launch physics in WORLD coordinates when blasted by a bomb!
        if (entry.physActive) {
          const GRAVITY = -12.4;
          entry.physVel.y += GRAVITY * dt;
          entry.physPos.addScaledVector(entry.physVel, dt);
          entry.physRot.x += entry.physAngVel.x * dt;
          entry.physRot.y += entry.physAngVel.y * dt;
          entry.physRot.z += entry.physAngVel.z * dt;

          // Ceiling bounce (below timber ceiling beams)
          if (entry.physPos.y > 2.58) {
            entry.physPos.y = 2.58;
            entry.physVel.y = -Math.abs(entry.physVel.y) * 0.45;
            entry.physAngVel.multiplyScalar(0.8);
          }

          // World-space kitchen walls & countertop perimeter bounce (counters sit inside +-3.42 up to y=0.90)
          const wallLimit = entry.physPos.y >= 1.02 ? 3.08 : 2.65;
          if (Math.abs(entry.physPos.x) > wallLimit) {
            const signX = Math.sign(entry.physPos.x);
            entry.physPos.x = signX * wallLimit;
            entry.physVel.x = -signX * Math.max(0.85, Math.abs(entry.physVel.x) * 0.5);
            entry.physAngVel.multiplyScalar(0.72);
            spawnSmokeWisp(
              entry.physPos.x,
              Math.max(0.28, entry.physPos.y + 0.3),
              entry.physPos.z,
              0.28,
              0.44,
              0.36,
            );
          }
          if (Math.abs(entry.physPos.z) > wallLimit) {
            const signZ = Math.sign(entry.physPos.z);
            entry.physPos.z = signZ * wallLimit;
            entry.physVel.z = -signZ * Math.max(0.85, Math.abs(entry.physVel.z) * 0.5);
            entry.physAngVel.multiplyScalar(0.72);
            spawnSmokeWisp(
              entry.physPos.x,
              Math.max(0.28, entry.physPos.y + 0.3),
              entry.physPos.z,
              0.28,
              0.44,
              0.36,
            );
          }

          // Center table deflection so launched bodies bounce off the round table instead of clipping through
          const tableDistSq = entry.physPos.x * entry.physPos.x + entry.physPos.z * entry.physPos.z;
          if (tableDistSq < 1.48 * 1.48 && entry.physPos.y < 0.96) {
            const dist = Math.max(0.05, Math.sqrt(tableDistSq));
            const nx = entry.physPos.x / dist;
            const nz = entry.physPos.z / dist;
            const dot = entry.physVel.x * nx + entry.physVel.z * nz;
            if (dot < 0) {
              entry.physPos.x = nx * 1.49;
              entry.physPos.z = nz * 1.49;
              entry.physVel.x -= 1.5 * dot * nx;
              entry.physVel.z -= 1.5 * dot * nz;
              entry.physAngVel.multiplyScalar(0.78);
            }
          }

          // Floor bounce under gravity (y = 0.22 keeps chest/arms above tile surface)
          if (entry.physPos.y <= 0.22) {
            entry.physPos.y = 0.22;
            if (Math.abs(entry.physVel.y) > 0.75 && entry.physBounces < 2) {
              entry.physVel.y = Math.abs(entry.physVel.y) * 0.38;
              entry.physVel.x *= 0.55;
              entry.physVel.z *= 0.55;
              entry.physAngVel.multiplyScalar(0.55);
              entry.physBounces += 1;
              spawnSmokeWisp(entry.physPos.x, 0.3, entry.physPos.z, 0.36, 0.62, 0.68);
              spawnSmokeWisp(
                entry.physPos.x + 0.12,
                0.26,
                entry.physPos.z - 0.08,
                0.28,
                0.5,
                0.52,
              );
            } else {
              // Settle cleanly flat & blackened on open floor inside counter/wall perimeter
              entry.physVel.set(0, 0, 0);
              entry.physAngVel.set(0, 0, 0);
              entry.physActive = false;
              entry.physPos.x = THREE.MathUtils.clamp(entry.physPos.x, -2.58, 2.58);
              entry.physPos.z = THREE.MathUtils.clamp(entry.physPos.z, -2.58, 2.58);
              const wrappedZ = Math.atan2(Math.sin(entry.physRot.z), Math.cos(entry.physRot.z));
              entry.physRot.x = -1.42;
              entry.physRot.z = THREE.MathUtils.clamp(wrappedZ * 0.35, -0.35, 0.35);
            }
          }
        }

        if (entry.launched) {
          _tmpWorldPos.copy(entry.physPos);
          entry.rig.group.worldToLocal(_tmpWorldPos);
          entry.rig.actorGroup.position.copy(_tmpWorldPos);
          entry.rig.actorGroup.rotation.copy(entry.physRot);
        } else {
          entry.rig.actorGroup.position.set(0, 0, 0);
          entry.rig.actorGroup.rotation.set(0, 0, 0);
        }

        // Occasional rising soot smoke wisps from blackened smoldering chef
        if (entry.smolderTimer > 0) {
          entry.smolderTimer = Math.max(0, entry.smolderTimer - dt);
          entry.smolderAccum += dt;
          if (entry.smolderAccum >= 0.26) {
            entry.smolderAccum = 0;
            entry.rig.headGroup.getWorldPosition(_tmpWorldPos);
            spawnSmokeWisp(
              _tmpWorldPos.x + (Math.random() - 0.5) * 0.16,
              _tmpWorldPos.y + 0.18,
              _tmpWorldPos.z + (Math.random() - 0.5) * 0.16,
              0.2 + Math.random() * 0.14,
              0.38,
              0.45,
            );
          }
        }

        // Natural staggered periodic eye blinks (quick 0.14s blink every 2.6–5.2s)
        if (entry.launched) {
          entry.rig.eyeGroupL.scale.set(1.18, 1.18, 1);
          entry.rig.eyeGroupR.scale.set(1.18, 1.18, 1);
        } else {
          if (entry.blinkPhase > 0) {
            entry.blinkPhase = Math.max(0, entry.blinkPhase - dt);
            const bp = entry.blinkPhase / 0.14;
            const eyeScaleY = Math.max(0.08, Math.abs(Math.cos(bp * Math.PI)));
            entry.rig.eyeGroupL.scale.set(1, eyeScaleY, 1);
            entry.rig.eyeGroupR.scale.set(1, eyeScaleY, 1);
          } else {
            entry.blinkTimer -= dt;
            if (entry.blinkTimer <= 0) {
              entry.blinkPhase = 0.14;
              entry.blinkTimer = isBusy ? 1.8 + Math.random() * 1.8 : 2.6 + Math.random() * 2.8;
            }
            entry.rig.eyeGroupL.scale.set(1, 1, 1);
            entry.rig.eyeGroupR.scale.set(1, 1, 1);
          }
        }

        // Lively breathing, glances, articulated shoulder/elbow arm gestures, hat wobble & brows
        const phase = elapsed * 2.15 + idx * 1.45;
        let bodyBounceY = 0;
        let bodyTiltX = 0;
        let bodyTiltZ = Math.sin(phase * 0.5) * 0.02;
        let headYaw = Math.sin(elapsed * 0.72 + idx * 2.1) * 0.18;
        let headPitch = Math.sin(phase * 0.7) * 0.032;
        let headTiltZ = isBusy ? 0.11 + Math.sin(elapsed * 3.1) * 0.045 : Math.sin(phase * 0.5) * 0.035;
        let hatWobbleX = Math.sin(phase * 0.9) * 0.025;
        let hatWobbleZ = Math.sin(phase * 0.5) * 0.035;

        // Natural seated arm rest pose (elbows softly bent inward over the table)
        let armLRotX = -0.18 + Math.sin(phase) * 0.045;
        let armRRotX = -0.18 + Math.sin(phase + 1.0) * 0.045;
        let armLRotZ = 0.08 + Math.sin(phase * 0.5) * 0.02;
        let armRRotZ = -0.08 - Math.sin(phase * 0.5) * 0.02;
        let foreLRotX = -0.14;
        let foreRRotX = -0.14;
        let foreLRotY = 0.28;
        let foreRRotY = -0.28;
        let browY = 0.222;
        let browRot = 0.08;

        if (entry.launched) {
          // Arms thrown dramatically up & flailing while flying under gravity, then stunned on floor
          const flail = entry.physActive ? Math.sin(elapsed * 26 + idx) * 0.28 : 0;
          bodyTiltX = 0;
          bodyTiltZ = 0;
          headYaw = entry.physActive ? Math.sin(elapsed * 18 + idx) * 0.22 : 0;
          headPitch = -0.18;
          headTiltZ = 0.22;
          hatWobbleX = -0.26 + flail * 0.4;
          hatWobbleZ = 0.28 - flail * 0.4;
          armLRotX = -1.7 + flail;
          armRRotX = -1.7 - flail;
          armLRotZ = 0.58 + flail * 0.5;
          armRRotZ = -0.58 - flail * 0.5;
          foreLRotX = -0.26;
          foreRRotX = -0.26;
          foreLRotY = 0.12;
          foreRRotY = -0.12;
          browY = 0.256;
          browRot = 0.38;
        } else {
          if (isBusy) {
            // Expressive two-hand negotiating gestures + friendly head nods
            const g1 = Math.sin(elapsed * 4.4 + idx);
            const g2 = Math.cos(elapsed * 4.4 + idx);
            armLRotX = -0.34 + g2 * 0.11;
            armRRotX = -0.56 + g1 * 0.12;
            armLRotZ = 0.14;
            armRRotZ = -0.16;
            foreLRotX = -0.24 + g1 * 0.14;
            foreRRotX = -0.36 + g2 * 0.15;
            foreLRotY = 0.38;
            foreRRotY = -0.44;
            bodyTiltX = 0.08;
            headPitch = 0.08 + Math.sin(elapsed * 3.8) * 0.055;
            hatWobbleZ = Math.sin(elapsed * 3.1) * 0.055;
            browY = 0.226;
            browRot = -0.12;
          }

          // Brief startled gasp reaction for bystanders when another player explodes!
          if (entry.gaspTimer > 0) {
            entry.gaspTimer = Math.max(0, entry.gaspTimer - dt);
            const gt = entry.gaspTimer / 0.85;
            bodyBounceY += Math.sin(gt * Math.PI) * 0.055;
            bodyTiltX -= Math.sin(gt * Math.PI) * 0.12;
            armLRotX -= Math.sin(gt * Math.PI) * 0.45;
            armRRotX -= Math.sin(gt * Math.PI) * 0.45;
            hatWobbleX -= Math.sin(gt * Math.PI) * 0.14;
            browY = Math.max(browY, 0.246);
            browRot = 0.24;
          }

          if (entry.reactionTimer > 0) {
            entry.reactionTimer = Math.max(0, entry.reactionTimer - dt);
            const t = entry.reactionTimer;
            if (entry.reactionKind === 'clean') {
              bodyBounceY = Math.abs(Math.sin(t * 14)) * 0.088 * t;
              armLRotX = -1.08 + Math.sin(t * 16) * 0.24;
              armRRotX = -1.08 + Math.cos(t * 16) * 0.24;
              foreLRotX = -0.58;
              foreRRotX = -0.58;
              headTiltZ = Math.sin(t * 13) * 0.14;
              hatWobbleZ = -Math.sin(t * 13) * 0.16;
              browY = 0.244;
              browRot = 0.18;
            } else if (entry.reactionKind === 'sniff') {
              bodyTiltX = 0.25 * Math.sin(t * Math.PI);
              headYaw = Math.sin(t * 10) * 0.08;
              headPitch = 0.14 + Math.abs(Math.sin(t * 24)) * 0.06;
              hatWobbleX = Math.sin(t * 24) * 0.08;
              armLRotX = -0.48;
              armRRotX = -0.48;
              foreLRotY = 0.42;
              foreRRotY = -0.42;
              browY = 0.214;
              browRot = -0.22;
            }
            if (entry.reactionTimer === 0) {
              entry.reactionKind = 'none';
            }
          }
        }

        const breath = entry.launched ? 1 : 1 + Math.sin(phase) * 0.02;
        entry.rig.bodyGroup.scale.set(1, breath, 1);
        entry.rig.bodyGroup.position.y = 0.52 + bodyBounceY;
        entry.rig.bodyGroup.rotation.set(bodyTiltX, 0, bodyTiltZ);
        entry.rig.headGroup.rotation.set(headPitch, headYaw, headTiltZ);
        entry.rig.hatGroup.rotation.set(
          hatWobbleX,
          0,
          (entry.color === 'blue' || entry.color === 'green' ? 0.06 : -0.06) + hatWobbleZ,
        );
        entry.rig.armL.rotation.set(armLRotX, 0, armLRotZ);
        entry.rig.armR.rotation.set(armRRotX, 0, armRRotZ);
        entry.rig.forearmL.rotation.set(foreLRotX, foreLRotY, 0);
        entry.rig.forearmR.rotation.set(foreRRotX, foreRRotY, 0);
        entry.rig.browL.position.y = browY;
        entry.rig.browR.position.y = browY;
        entry.rig.browL.rotation.z = browRot;
        entry.rig.browR.rotation.z = -browRot;
      }

      if (rosterChanged) {
        chefEntries.forEach((entry, uid) => {
          if (!validOpponentUids.has(uid)) {
            chefsGroup.remove(entry.rig.group);
            disposeChefSubtree(entry.rig.group);
            chefEntries.delete(uid);
          }
        });
        lastPlayersRef = list;
        lastSelfUidSynced = selfUid;
      }

      // Rebuild/sync cake layout & bite states ONLY when cakes/players/selection changed
      if (cakesDirty) {
        lastCakesRef = liveCakes;
        lastActiveCakeSynced = activeCake;
        let poolIdx = 0;
        cakesByOwner.clear();
        validCakeIds.clear();

        for (const cakeId in liveCakes) {
          const cake = liveCakes[cakeId];
          validCakeIds.add(cake.id);
          let arr = cakesByOwner.get(cake.ownerUid);
          if (!arr) {
            arr = cakeOwnerArrays[poolIdx];
            if (!arr) {
              arr = [];
              cakeOwnerArrays.push(arr);
            } else {
              arr.length = 0;
            }
            poolIdx += 1;
            cakesByOwner.set(cake.ownerUid, arr);
          }
          arr.push(cake);
        }

        cakesByOwner.forEach((ownerCakes, ownerUid) => {
          ownerCakes.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
          const isCenterOwner = ownerUid === CENTER_CAKE_OWNER;
          const seatAngle = isCenterOwner ? 0 : (angleByUid.get(ownerUid) ?? 0);

          for (let idx = 0; idx < ownerCakes.length; idx++) {
            const cake = ownerCakes[idx];
            let bundle = cakeEntries.get(cake.id);
            if (!bundle) {
              bundle = buildCakeMesh(cake.id, kitchen.assets);
              cakesGroup.add(bundle.root);
              cakeEntries.set(cake.id, bundle);
            }

            const { x, z } = isCenterOwner
              ? ownerCakes.length <= 1
                ? { x: 0, z: 0 }
                : { x: (idx - (ownerCakes.length - 1) / 2) * 0.38, z: 0 }
              : computeCakeWorldPos(seatAngle, idx, ownerCakes.length);
            bundle.root.position.set(x, 0.78, z);

            const isSelected = ownerUid === selfUid && cake.id === activeCake;
            bundle.updateVisualState(cake.bitesLeft, cake.exploded, isSelected);
          }
        });

        cakeEntries.forEach((bundle, id) => {
          if (!validCakeIds.has(id)) {
            cakesGroup.remove(bundle.root);
            (bundle.hitProxy.material as THREE.Material).dispose();
            cakeEntries.delete(id);
          }
        });
      }

      // Per-frame cake bounce, selection halo & bomb fuse spark animation (zero allocations)
      let cakeIdx = 0;
      cakeEntries.forEach((bundle) => {
        if (bundle.bodyGroup.visible && bundle.bounceAmount > 0.001) {
          bundle.bounceAmount = THREE.MathUtils.damp(bundle.bounceAmount, 0, 8.5, dt);
          if (bundle.bounceAmount <= 0.001) {
            bundle.bounceAmount = 0;
            const bs = bundle.baseScale;
            bundle.bodyGroup.scale.set(bs, 0.86 + bs * 0.14, bs);
          } else {
            const sq = Math.sin(elapsed * 22 + cakeIdx) * bundle.bounceAmount;
            const bs = bundle.baseScale;
            bundle.bodyGroup.scale.set(
              bs * (1 + sq * 0.45),
              (0.86 + bs * 0.14) * (1 - sq * 0.38),
              bs * (1 + sq * 0.45),
            );
          }
        }

        if (bundle.glowRing.visible) {
          const pulse = 1 + Math.sin(elapsed * 5.2) * 0.055;
          bundle.glowRing.scale.set(pulse, pulse, 1);
          bundle.glowRing.position.y = 0.018 + Math.sin(elapsed * 3.6) * 0.005;
        }
        if (bundle.sparkMesh.visible) {
          const sp = 0.74 + Math.sin(elapsed * 22 + cakeIdx) * 0.36;
          bundle.sparkMesh.scale.setScalar(sp);
          bundle.sparkMesh.rotation.y = elapsed * 6.8;
          bundle.sparkHalo.scale.setScalar(0.85 + Math.sin(elapsed * 18 + cakeIdx) * 0.25);
          bundle.fuseMesh.rotation.z = Math.sin(elapsed * 9 + cakeIdx) * 0.045;
        }
        cakeIdx += 1;
      });

      // Handle bomb explosion trigger: layered fireball FX + launch & blacken bombed player!
      if (pendingExplosionRef.current) {
        const trigger = pendingExplosionRef.current;
        pendingExplosionRef.current = null;
        const targetBundle = cakeEntries.get(trigger.cakeId);
        if (targetBundle) {
          spawnExplosionAt(
            targetBundle.root.position.x,
            targetBundle.root.position.y,
            targetBundle.root.position.z,
          );
        } else {
          spawnExplosionAt(0, 0.86, 0.45);
        }

        if (trigger.ownerUid === selfUid) {
          // Launch our own character to a random spot across the bakery under real gravity physics!
          // Camera stays in our character's eyes for 6 seconds before returning alone to our seat.
          shakeIntensity = 0.24;
          selfPovActive = true;
          selfPovReturning = false;
          selfPovTimer = SELF_POV_FLIGHT_SECONDS;
          selfReturnProgress = 0;
          selfPhysActive = true;
          selfPhysBounces = 0;
          selfSmolderAccum = 0;
          clearSelfBody();
          selfPhysPos.set(BASE_CAM_X, BASE_CAM_Y, BASE_CAM_Z);
          selfPhysEuler.set(currentPitch, currentYaw, 0, 'YXZ');

          // Random launch angle biased away from the table center so we fly wildly across the kitchen
          const randAngle = (Math.random() - 0.5) * Math.PI * 1.35;
          const horizSpd = 3.2 + Math.random() * 2.5;
          selfPhysVel.set(
            Math.sin(randAngle) * horizSpd,
            4.8 + Math.random() * 2.2,
            Math.cos(randAngle) * horizSpd,
          );
          selfPhysAngVel.set(
            (Math.random() > 0.5 ? 1 : -1) * (4.2 + Math.random() * 2.8),
            (Math.random() - 0.5) * 6.5,
            (Math.random() - 0.5) * 5.2,
          );
        } else {
          shakeIntensity = 0.09;
          const victim = chefEntries.get(trigger.ownerUid);
          if (victim) {
            victim.launched = true;
            victim.physActive = true;
            victim.physBounces = 0;
            victim.physPos.set(
              victim.rig.group.position.x,
              0.08,
              victim.rig.group.position.z,
            );
            // Blasted straight UP & outward away from the table in world space under gravity!
            const seatDist = Math.hypot(victim.physPos.x, victim.physPos.z) || 1;
            const outwardYaw = Math.atan2(victim.physPos.x / seatDist, victim.physPos.z / seatDist);
            const launchYaw = outwardYaw + (Math.random() - 0.5) * 1.35;
            const vSpd = 2.6 + Math.random() * 2.2;
            victim.physVel.set(
              Math.sin(launchYaw) * vSpd,
              5.4 + Math.random() * 1.8,
              Math.cos(launchYaw) * vSpd,
            );
            victim.physAngVel.set(
              -(5.5 + Math.random() * 2.4),
              (Math.random() - 0.5) * 5.2,
              (Math.random() - 0.5) * 4.4,
            );
            victim.charTarget = 1.0;
            victim.charLevel = 0.86;
            victim.emberGlow = 1.0;
            victim.smolderTimer = 7.0;
            victim.smolderAccum = 0;
            victim.rig.applyCharLevel(victim.charLevel, victim.emberGlow);
          }
        }
        // Startled gasp reaction for every non-launched bystander chef!
        chefEntries.forEach((other, uid) => {
          if (uid !== trigger.ownerUid && !other.launched) {
            other.gaspTimer = 0.85;
          }
        });
      }

      // Gently float golden dust motes in a single batched Points buffer (skipped on ultra-low GPUs)
      if (motePosAttr) {
        const arr = motePosAttr.array as Float32Array;
        for (let i = 0; i < moteCount; i++) {
          const b = i * 5;
          const bx = moteBase[b];
          const by = moteBase[b + 1];
          const bz = moteBase[b + 2];
          const phase = moteBase[b + 3];
          const speed = moteBase[b + 4];
          arr[i * 3] = bx + Math.sin(elapsed * speed + phase) * 0.14;
          arr[i * 3 + 1] = by + Math.cos(elapsed * speed * 0.8 + phase) * 0.1;
          arr[i * 3 + 2] = bz + Math.sin(elapsed * speed * 0.6 + phase * 1.3) * 0.12;
        }
        motePosAttr.needsUpdate = true;
      }
    };

    const tick = () => {
      if (disposed || pausedByVisibility || contextLost) return;
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(rawDt, 0.05);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      if (!isSoftwareGl && activePixelRatio > minPixelRatio && rawDt < 0.25) {
        emaDt = emaDt * 0.88 + rawDt * 0.12;
        if (emaDt > (isLowMemory ? 0.036 : 0.044)) {
          slowDuration += dt;
          if (slowDuration > 0.75) {
            slowDuration = 0;
            activePixelRatio = Math.max(minPixelRatio, Number((activePixelRatio - 0.1).toFixed(2)));
            renderer.setPixelRatio(activePixelRatio);
            renderer.setSize(viewW, viewH);
          }
        } else {
          slowDuration = Math.max(0, slowDuration - dt * 0.6);
        }
      }

      syncDynamicEntities(elapsed, dt);

      // Fade transient bomb explosion flash light smoothly with subtle flicker
      if (boomLight) {
        if (boomLight.intensity > 0.05) {
          boomLight.intensity = THREE.MathUtils.damp(boomLight.intensity, 0, 5.2, dt);
          if (boomLight.intensity > 8) {
            boomLight.intensity *= 0.94 + Math.random() * 0.1;
          }
        } else {
          boomLight.intensity = 0;
        }
      }

      // Starburst impact flash update
      if (flashLife >= 0) {
        flashLife += dt;
        if (flashLife >= FLASH_MAX_LIFE) {
          flashLife = -1;
          flashSprite.visible = false;
        } else {
          const r = flashLife / FLASH_MAX_LIFE;
          const sc = 0.4 + Math.sin(r * Math.PI * 0.65) * 2.1;
          flashSprite.scale.setScalar(sc);
          flashMat.opacity = 1 - r * r;
          flashMat.rotation += dt * 5.2;
        }
      }

      // Expanding horizontal shockwave ring update
      if (ringLife >= 0) {
        ringLife += dt;
        if (ringLife >= RING_MAX_LIFE) {
          ringLife = -1;
          shockRing.visible = false;
        } else {
          const r = ringLife / RING_MAX_LIFE;
          const eased = 1 - Math.pow(1 - r, 2.5);
          shockRing.scale.setScalar(0.25 + eased * 2.85);
          ringMat.opacity = (1 - r) * 0.94;
        }
      }

      // Expanding tilted vertical shockwave ring update
      if (ring2Life >= 0) {
        ring2Life += dt;
        if (ring2Life >= RING2_MAX_LIFE) {
          ring2Life = -1;
          shockRing2.visible = false;
        } else {
          const r = ring2Life / RING2_MAX_LIFE;
          const eased = 1 - Math.pow(1 - r, 2.4);
          shockRing2.scale.setScalar(0.2 + eased * 2.25);
          ringMat2.opacity = (1 - r) * 0.8;
        }
      }

      // Fireball puff sprites update (white-yellow -> fiery orange -> crimson)
      for (let i = 0; i < firePool.length; i++) {
        const f = firePool[i];
        if (!f.active) continue;
        f.life += dt;
        if (f.life >= f.maxLife) {
          f.active = false;
          f.sprite.visible = false;
          continue;
        }
        const lr = f.life / f.maxLife;
        f.vx *= 1 - Math.min(1, dt * 3.0);
        f.vz *= 1 - Math.min(1, dt * 3.0);
        f.vy += 1.65 * dt;
        f.sprite.position.x += f.vx * dt;
        f.sprite.position.y += f.vy * dt;
        f.sprite.position.z += f.vz * dt;
        f.sprite.scale.setScalar(f.baseScale * (0.72 + lr * 1.75));
        f.mat.rotation += f.rotSpeed * dt;
        if (lr < 0.36) {
          f.mat.color.copy(_fireStartCol).lerp(_fireMidCol, lr / 0.36);
        } else {
          f.mat.color.copy(_fireMidCol).lerp(_fireEndCol, (lr - 0.36) / 0.64);
        }
        f.mat.opacity = 1 - lr * lr;
      }

      // Billowing volumetric smoke sprites update
      for (let i = 0; i < smokePool.length; i++) {
        const s = smokePool[i];
        if (!s.active) continue;
        s.life += dt;
        if (s.life >= s.maxLife) {
          s.active = false;
          s.sprite.visible = false;
          continue;
        }
        const lr = s.life / s.maxLife;
        s.vx *= 1 - Math.min(1, dt * 1.85);
        s.vz *= 1 - Math.min(1, dt * 1.85);
        s.vy += 0.42 * dt;
        s.sprite.position.x += s.vx * dt;
        s.sprite.position.y += s.vy * dt;
        s.sprite.position.z += s.vz * dt;
        s.sprite.scale.setScalar(s.baseScale * (0.75 + lr * s.growFactor));
        s.mat.rotation += s.rotSpeed * dt;
        s.mat.opacity = s.baseOpacity * (lr < 0.14 ? lr / 0.14 : 1 - (lr - 0.14) / 0.86);
      }

      // Tumbling cake & charred debris chunks update (gravity + tabletop bounce + tiny bounce wisp)
      let bounceWispsThisFrame = 0;
      for (let i = 0; i < chunkPool.length; i++) {
        const c = chunkPool[i];
        if (!c.active) continue;
        c.life += dt;
        if (c.life >= c.maxLife) {
          c.active = false;
          c.mesh.visible = false;
          continue;
        }
        c.vy -= 11.2 * dt;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        c.mesh.rotation.x += c.rx * dt;
        c.mesh.rotation.y += c.ry * dt;
        c.mesh.rotation.z += c.rz * dt;
        if (c.mesh.position.y < 0.8 && c.vy < 0) {
          c.mesh.position.y = 0.8;
          if (!c.bounced && c.vy < -1.8 && bounceWispsThisFrame < 2) {
            c.bounced = true;
            bounceWispsThisFrame += 1;
            spawnSmokeWisp(c.mesh.position.x, 0.82, c.mesh.position.z, 0.12, 0.34, 0.25);
          }
          c.vy *= -0.36;
          c.vx *= 0.62;
          c.vz *= 0.62;
          c.rx *= 0.6;
          c.ry *= 0.6;
          c.rz *= 0.6;
        }
      }

      // Bright flying ember sparks update (subtle stretch via scale pulse)
      for (let i = 0; i < emberPool.length; i++) {
        const e = emberPool[i];
        if (!e.active) continue;
        e.life += dt;
        if (e.life >= e.maxLife) {
          e.active = false;
          e.sprite.visible = false;
          continue;
        }
        const lr = e.life / e.maxLife;
        e.vy -= 8.4 * dt;
        e.vx *= 1 - Math.min(1, dt * 0.6);
        e.vz *= 1 - Math.min(1, dt * 0.6);
        e.sprite.position.x += e.vx * dt;
        e.sprite.position.y += e.vy * dt;
        e.sprite.position.z += e.vz * dt;
        e.mat.opacity = 1 - lr * lr;
      }

      // Smolder wisps rising from the local player's fallen blackened body after camera returns
      if (selfBodyEntry && selfBodyEntry.smolderTimer > 0) {
        selfBodyEntry.smolderTimer = Math.max(0, selfBodyEntry.smolderTimer - dt);
        selfBodyEntry.smolderAccum += dt;
        if (selfBodyEntry.smolderAccum >= 0.3) {
          selfBodyEntry.smolderAccum = 0;
          selfBodyEntry.rig.headGroup.getWorldPosition(_tmpWorldPos);
          spawnSmokeWisp(
            _tmpWorldPos.x + (Math.random() - 0.5) * 0.14,
            _tmpWorldPos.y + 0.18,
            _tmpWorldPos.z + (Math.random() - 0.5) * 0.14,
            0.22 + Math.random() * 0.14,
            0.4,
            0.48,
          );
        }
      }

      if (selfPovActive) {
        // 1. Update local character gravity & wall/ceiling/floor bounce physics
        selfPovTimer -= dt;
        if (selfPhysActive) {
          const GRAVITY = -12.4;
          selfPhysVel.y += GRAVITY * dt;
          selfPhysPos.addScaledVector(selfPhysVel, dt);
          selfPhysEuler.x += selfPhysAngVel.x * dt;
          selfPhysEuler.y += selfPhysAngVel.y * dt;
          selfPhysEuler.z += selfPhysAngVel.z * dt;

          // Keep flying player inside bakery ceiling, walls & countertop perimeter with physical bounces
          const selfBoundXZ = selfPhysPos.y >= 1.02 ? Math.min(ROOM_BOUND_XZ, 3.08) : 2.68;
          if (selfPhysPos.y > ROOM_CEILING_Y) {
            selfPhysPos.y = ROOM_CEILING_Y;
            const impact = Math.abs(selfPhysVel.y);
            selfPhysVel.y = -impact * 0.48;
            selfPhysAngVel.multiplyScalar(0.78);
            shakeIntensity = Math.max(shakeIntensity, Math.min(0.16, impact * 0.025));
            spawnSmokeWisp(selfPhysPos.x, ROOM_CEILING_Y, selfPhysPos.z, 0.28, 0.42, -0.3);
          }
          if (Math.abs(selfPhysPos.x) > selfBoundXZ) {
            selfPhysPos.x = Math.sign(selfPhysPos.x) * selfBoundXZ;
            const impact = Math.abs(selfPhysVel.x);
            selfPhysVel.x = -Math.sign(selfPhysPos.x) * Math.max(0.85, impact * 0.5);
            selfPhysAngVel.multiplyScalar(0.76);
            shakeIntensity = Math.max(shakeIntensity, Math.min(0.16, impact * 0.028));
            spawnSmokeWisp(selfPhysPos.x, selfPhysPos.y, selfPhysPos.z, 0.3, 0.48, 0.45);
          }
          if (Math.abs(selfPhysPos.z) > selfBoundXZ) {
            selfPhysPos.z = Math.sign(selfPhysPos.z) * selfBoundXZ;
            const impact = Math.abs(selfPhysVel.z);
            selfPhysVel.z = -Math.sign(selfPhysPos.z) * Math.max(0.85, impact * 0.5);
            selfPhysAngVel.multiplyScalar(0.76);
            shakeIntensity = Math.max(shakeIntensity, Math.min(0.16, impact * 0.028));
            spawnSmokeWisp(selfPhysPos.x, selfPhysPos.y, selfPhysPos.z, 0.3, 0.48, 0.45);
          }

          // Soft deflection away from the center table pedestal so we don't clip through the cake table
          const tableDistSq = selfPhysPos.x * selfPhysPos.x + selfPhysPos.z * selfPhysPos.z;
          if (tableDistSq < 1.05 * 1.05 && selfPhysPos.y < 0.96) {
            const dist = Math.max(0.05, Math.sqrt(tableDistSq));
            const nx = selfPhysPos.x / dist;
            const nz = selfPhysPos.z / dist;
            selfPhysPos.x = nx * 1.06;
            selfPhysPos.z = nz * 1.06;
            const dot = selfPhysVel.x * nx + selfPhysVel.z * nz;
            if (dot < 0) {
              selfPhysVel.x -= 1.45 * dot * nx;
              selfPhysVel.z -= 1.45 * dot * nz;
            }
          }

          // Floor bounce under gravity (eye height rests at y = 0.28 on the bakery tiles)
          if (selfPhysPos.y <= 0.28) {
            selfPhysPos.y = 0.28;
            const impact = Math.abs(selfPhysVel.y);
            if (impact > 0.78 && selfPhysBounces < 3) {
              selfPhysVel.y = impact * 0.42;
              selfPhysVel.x *= 0.62;
              selfPhysVel.z *= 0.62;
              selfPhysAngVel.multiplyScalar(0.58);
              selfPhysBounces += 1;
              shakeIntensity = Math.max(shakeIntensity, Math.min(0.2, impact * 0.032));
              spawnSmokeWisp(selfPhysPos.x, 0.34, selfPhysPos.z, 0.34, 0.56, 0.6);
            } else {
              selfPhysVel.set(0, 0, 0);
              selfPhysAngVel.set(0, 0, 0);
              selfPhysActive = false;
              // Rest tilted sideways looking up toward the warm lamp/table from the floor!
              selfPhysEuler.x = THREE.MathUtils.clamp(selfPhysEuler.x % (Math.PI * 2), -0.65, 0.65);
              selfPhysEuler.z = (selfPhysEuler.z >= 0 ? 1 : -1) * Math.min(0.95, Math.max(0.55, Math.abs(selfPhysEuler.z % 1.2)));
            }
          }
        } else {
          // While lying dazed on the floor before 6s expires, subtly wobble head & breathe
          const wobble = Math.sin(elapsed * 2.4) * 0.035;
          selfPhysEuler.z = THREE.MathUtils.damp(
            selfPhysEuler.z,
            (selfPhysEuler.z >= 0 ? 0.68 : -0.68) + wobble,
            2.2,
            dt,
          );
          // Rise smoke right past our dazed eyes
          selfSmolderAccum += dt;
          if (selfSmolderAccum >= 0.38) {
            selfSmolderAccum = 0;
            spawnSmokeWisp(
              selfPhysPos.x + (Math.random() - 0.5) * 0.25,
              selfPhysPos.y + 0.08,
              selfPhysPos.z + (Math.random() - 0.5) * 0.25,
              0.24,
              0.32,
              0.42,
            );
          }
        }

        // Camera strictly rides in our flying/fallen character's eyes!
        camera.quaternion.setFromEuler(selfPhysEuler);
        if (shakeIntensity > 0.002) {
          camera.position.set(
            selfPhysPos.x + (Math.random() - 0.5) * shakeIntensity,
            Math.max(0.22, selfPhysPos.y + (Math.random() - 0.5) * shakeIntensity),
            selfPhysPos.z + (Math.random() - 0.5) * shakeIntensity,
          );
          shakeIntensity = THREE.MathUtils.damp(shakeIntensity, 0, 6.2, dt);
        } else {
          camera.position.copy(selfPhysPos);
          shakeIntensity = 0;
        }

        // After 6 seconds, leave our blackened character right where it landed and smoothly glide ONLY the camera back!
        if (selfPovTimer <= 0) {
          selfPovActive = false;
          selfPovReturning = true;
          selfReturnProgress = 0;
          selfReturnStartPos.copy(camera.position);
          selfReturnStartQuat.copy(camera.quaternion);
          targetYaw = 0;
          targetPitch = -0.3;
          currentYaw = 0;
          currentPitch = -0.3;
          _targetEuler.set(-0.3, 0, 0, 'YXZ');
          _seatReturnQuat.setFromEuler(_targetEuler);
          spawnSelfBodyAtCrashSite();
        }
      } else if (selfPovReturning) {
        selfReturnProgress = Math.min(1, selfReturnProgress + dt / SELF_RETURN_DURATION);
        // Smooth cubic ease-in-out glide back to our seat viewpoint
        const t = selfReturnProgress;
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        camera.position.lerpVectors(selfReturnStartPos, _seatReturnPos, eased);
        _tmpFlightQuat.slerpQuaternions(selfReturnStartQuat, _seatReturnQuat, eased);
        camera.quaternion.copy(_tmpFlightQuat);
        if (selfReturnProgress >= 1) {
          selfPovReturning = false;
          camLaunchY = 0;
          camLaunchVelY = 0;
          camRoll = 0;
          camRollVel = 0;
        }
      } else {
        // Normal seated first-person camera look (Arrow keys / WASD + drag/touch)
        const lookSpeed = 1.65 * dt;
        if (pressedKeys.has('ArrowLeft') || pressedKeys.has('KeyA')) {
          targetYaw = THREE.MathUtils.clamp(targetYaw + lookSpeed, -1.35, 1.35);
        }
        if (pressedKeys.has('ArrowRight') || pressedKeys.has('KeyD')) {
          targetYaw = THREE.MathUtils.clamp(targetYaw - lookSpeed, -1.35, 1.35);
        }
        if (pressedKeys.has('ArrowUp') || pressedKeys.has('KeyW')) {
          targetPitch = THREE.MathUtils.clamp(targetPitch + lookSpeed * 0.72, -0.58, 0.48);
        }
        if (pressedKeys.has('ArrowDown') || pressedKeys.has('KeyS')) {
          targetPitch = THREE.MathUtils.clamp(targetPitch - lookSpeed * 0.72, -0.58, 0.48);
        }

        currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 10, dt);
        currentPitch = THREE.MathUtils.damp(currentPitch, targetPitch, 10, dt);
        currentFov = THREE.MathUtils.damp(currentFov, targetFov, 10, dt);
        if (Math.abs(camera.fov - currentFov) > 0.02) {
          camera.fov = currentFov;
          camera.updateProjectionMatrix();
        }

        if (camLaunchY > 0.001 || Math.abs(camLaunchVelY) > 0.01) {
          camLaunchVelY -= 12.2 * dt;
          camLaunchY += camLaunchVelY * dt;
          if (camLaunchY <= 0) {
            camLaunchY = 0;
            if (Math.abs(camLaunchVelY) > 0.7) {
              camLaunchVelY = Math.abs(camLaunchVelY) * 0.28;
            } else {
              camLaunchVelY = 0;
            }
          }
        }
        if (Math.abs(camRoll) > 0.001 || Math.abs(camRollVel) > 0.01) {
          camRoll += camRollVel * dt;
          camRollVel = THREE.MathUtils.damp(camRollVel, 0, 5.5, dt);
          camRoll = THREE.MathUtils.damp(camRoll, 0, 6.0, dt);
        } else {
          camRoll = 0;
        }

        _targetEuler.set(currentPitch, currentYaw, camRoll, 'YXZ');
        camera.quaternion.setFromEuler(_targetEuler);

        if (shakeIntensity > 0.002) {
          camera.position.set(
            BASE_CAM_X + (Math.random() - 0.5) * shakeIntensity,
            BASE_CAM_Y + camLaunchY + (Math.random() - 0.5) * shakeIntensity,
            BASE_CAM_Z + (Math.random() - 0.5) * shakeIntensity * 0.5,
          );
          shakeIntensity = THREE.MathUtils.damp(shakeIntensity, 0, 6.8, dt);
        } else {
          camera.position.set(BASE_CAM_X, BASE_CAM_Y + camLaunchY, BASE_CAM_Z);
          shakeIntensity = 0;
        }
      }

      // On low-end tablets (non-ultra), update shadow map every 5th frame when calm (every frame during explosions or flight)
      frameCount += 1;
      if (isLowMemory && renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate =
          frameCount % 5 === 0 || (boomLight ? boomLight.intensity > 0.1 : false) || selfPhysActive;
      }

      renderer.render(scene, camera);
      if (warmupFramesDone < 2) {
        warmupFramesDone += 1;
        if (warmupFramesDone === 1) {
          propsRef.current.onLoadProgress?.(92, 'Sahne ısınıyor...');
        } else {
          propsRef.current.onLoadProgress?.(100, 'Hazır!');
          propsRef.current.onSceneReady?.();
        }
      }
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const scheduleNextFrame = () => {
      if (disposed || pausedByVisibility || contextLost) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        pausedByVisibility = true;
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
      } else {
        pausedByVisibility = false;
        lastTime = performance.now();
        scheduleNextFrame();
      }
    };
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
    };
    const handleContextRestored = () => {
      contextLost = false;
      lastTime = performance.now();
      scheduleNextFrame();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    canvasEl.addEventListener('webglcontextlost', handleContextLost, false);
    canvasEl.addEventListener('webglcontextrestored', handleContextRestored, false);

    // Pre-build initial chefs & cakes (if Firebase data already arrived) and compile shaders
    const warmupTimer = window.setTimeout(() => {
      if (disposed) return;
      try {
        syncDynamicEntities(0, 0.016);
      } catch {
        // will retry in tick
      }
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      scheduleNextFrame();
    }, 30);

    return () => {
      disposed = true;
      window.clearTimeout(warmupTimer);
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      canvasEl.removeEventListener('pointerdown', handlePointerDown);
      canvasEl.removeEventListener('pointermove', handlePointerMove);
      canvasEl.removeEventListener('pointerup', handlePointerUp);
      canvasEl.removeEventListener('pointercancel', handlePointerUp);
      canvasEl.removeEventListener('wheel', handleWheel);

      chefEntries.forEach((entry) => disposeChefSubtree(entry.rig.group));
      clearSelfBody();
      cakeEntries.forEach((bundle) => (bundle.hitProxy.material as THREE.Material).dispose());
      centerLamp.group.traverse((obj) => {
        const asMesh = obj as THREE.Mesh;
        if (asMesh.isMesh && asMesh.geometry && !sharedGeos.has(asMesh.geometry)) {
          asMesh.geometry.dispose();
        }
      });
      kitchen.dispose();
      envTarget?.dispose();
      expTex.dispose();
      moteGeo?.dispose();
      moteMat?.dispose();
      flashMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      ringMat2.dispose();
      firePool.forEach((f) => f.mat.dispose());
      smokePool.forEach((s) => s.mat.dispose());
      chunkGeo.dispose();
      chunkPinkMat.dispose();
      chunkWhiteMat.dispose();
      chunkSpongeMat.dispose();
      chunkBerryMat.dispose();
      chunkCharMat.dispose();
      emberPool.forEach((e) => e.mat.dispose());
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" />;
};

export const GameScene3D = React.memo(GameScene3DInner);
