import * as THREE from 'three';
import type { PlayerColor } from '../firebase/roomService';

const PLAYER_HEX: Record<PlayerColor, number> = {
  red: 0xe8516b,
  blue: 0x4ea0e6,
  yellow: 0xeeb632,
  green: 0x49b854,
};

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options: {
    repeatX?: number;
    repeatY?: number;
    srgb?: boolean;
    anisotropy?: number;
    wrap?: THREE.Wrapping;
  } = {},
): THREE.CanvasTexture {
  const {
    repeatX = 1,
    repeatY = 1,
    srgb = true,
    anisotropy = 2,
    wrap = THREE.RepeatWrapping,
  } = options;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, Math.min(4, anisotropy));
  return tex;
}

export interface SharedAssetBank {
  textures: THREE.Texture[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  cakeStandGeo: THREE.LatheGeometry;
  cakePlateTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  cakeTopTex: THREE.CanvasTexture;
  spongeTex: THREE.CanvasTexture;
  laceDoilyTex: THREE.CanvasTexture;
  cakeStandMat: THREE.MeshStandardMaterial;
  cakePinkMat: THREE.MeshStandardMaterial;
  cakeSpongeMat: THREE.MeshStandardMaterial;
  cakeIcingMat: THREE.MeshStandardMaterial;
  berryMat: THREE.MeshStandardMaterial;
  leafMat: THREE.MeshStandardMaterial;
  fuseMat: THREE.MeshStandardMaterial;
  sparkMat: THREE.MeshBasicMaterial;
  creamRosetteMat: THREE.MeshStandardMaterial;
  shadowDiskMat: THREE.MeshBasicMaterial;
  doilyMat: THREE.MeshBasicMaterial;
  glowRingMat: THREE.MeshBasicMaterial;
  // Shared low-poly cake sub-geometries (reused across all cakes!)
  lowerCakeGeo: THREE.CylinderGeometry;
  midCakeGeo: THREE.CylinderGeometry;
  topIcingGeo: THREE.CylinderGeometry;
  dripGeo: THREE.SphereGeometry;
  rosetteGeo: THREE.SphereGeometry;
  berryGeo: THREE.ConeGeometry;
  leafGeo: THREE.ConeGeometry;
  fuseGeo: THREE.CylinderGeometry;
  sparkGeo: THREE.OctahedronGeometry;
  shadowDiskGeo: THREE.PlaneGeometry;
  doilyGeo: THREE.PlaneGeometry;
  glowRingGeo: THREE.TorusGeometry;
  hitProxyGeo: THREE.CylinderGeometry;
  dispose: () => void;
}

function createSharedAssetBank(maxAniso: number): SharedAssetBank {
  const textures: THREE.Texture[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const regTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Soft baked radial contact shadow texture
  const contactShadowTex = regTex(
    makeCanvasTexture(
      128,
      128,
      (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(62, 32, 14, 0.44)');
        g.addColorStop(0.55, 'rgba(62, 32, 14, 0.18)');
        g.addColorStop(1, 'rgba(62, 32, 14, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping },
    ),
  );

  // Scalloped cream lace doily placemat texture under cakes
  const laceDoilyTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const cy = h / 2;
        // Scalloped outer lace petals
        ctx.fillStyle = '#FFF9EE';
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102, 18, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 102, 0, Math.PI * 2);
        ctx.fill();
        // Delicate eyelet holes
        ctx.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 98, cy + Math.sin(a) * 98, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(218, 188, 144, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 80, 0, Math.PI * 2);
        ctx.stroke();
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: maxAniso },
    ),
  );

  // Painted glossy strawberry glaze cake top with candy sprinkles
  const cakeTopTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const g = ctx.createRadialGradient(w * 0.42, h * 0.38, 12, w / 2, h / 2, w / 2);
        g.addColorStop(0, '#FFB8CC');
        g.addColorStop(0.65, '#FA8FAE');
        g.addColorStop(1, '#E86B8F');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Soft glossy reflection arc
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.ellipse(w * 0.44, h * 0.38, 72, 42, -0.35, 0, Math.PI * 2);
        ctx.fill();

        // Cute colorful sprinkles
        const cols = ['#FFE059', '#5AC2EE', '#7AD472', '#FFFFFF', '#FF5B8A', '#B184F0'];
        for (let i = 0; i < 34; i++) {
          const angle = i * 2.39996;
          const dist = 18 + (i % 7) * 14;
          const sx = w / 2 + Math.cos(angle) * dist;
          const sy = h / 2 + Math.sin(angle) * dist;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(angle + 0.5);
          ctx.fillStyle = cols[i % cols.length];
          ctx.beginPath();
          ctx.roundRect(-7, -2.5, 14, 5, 2.5);
          ctx.fill();
          ctx.restore();
        }
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: maxAniso },
    ),
  );

  // Porous golden vanilla sponge texture
  const spongeTex = regTex(
    makeCanvasTexture(
      256,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = '#F7D59C';
        ctx.fillRect(0, 0, w, h);
        // Subtle crumb bands
        ctx.fillStyle = 'rgba(222, 168, 96, 0.25)';
        ctx.fillRect(0, h * 0.45, w, h * 0.14);
        // Airy sponge pores
        for (let i = 0; i < 180; i++) {
          const x = (i * 53) % w;
          const y = (i * 29) % h;
          const r = 1.2 + (i % 3) * 0.9;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(204, 144, 68, 0.35)' : 'rgba(255, 240, 200, 0.45)';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Creamy seam stripe at bottom
        ctx.fillStyle = '#FFF5E1';
        ctx.fillRect(0, h - 18, w, 18);
      },
      { repeatX: 2, srgb: true, anisotropy: maxAniso },
    ),
  );

  const cakePlateTex = cakeTopTex;

  // Elegant LatheGeometry ceramic cake pedestal
  const standProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.09, 0.0),
    new THREE.Vector2(0.088, 0.012),
    new THREE.Vector2(0.055, 0.022),
    new THREE.Vector2(0.032, 0.045),
    new THREE.Vector2(0.03, 0.072),
    new THREE.Vector2(0.055, 0.082),
    new THREE.Vector2(0.168, 0.09),
    new THREE.Vector2(0.175, 0.104),
    new THREE.Vector2(0.16, 0.108),
    new THREE.Vector2(0.0, 0.102),
  ];
  const cakeStandGeo = regGeo(new THREE.LatheGeometry(standProfile, 20));

  // Painted glossy strawberry frosting side texture for lower cake layer
  const cakeSideTex = regTex(
    makeCanvasTexture(
      256,
      128,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#FFA4BF');
        g.addColorStop(0.55, '#F382A4');
        g.addColorStop(1, '#E2698D');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Cream piping wave across the middle
        ctx.strokeStyle = 'rgba(255, 248, 236, 0.85)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const y = h * 0.56 + Math.sin((x / w) * Math.PI * 8) * 10;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Delicate glossy speckles
        for (let i = 0; i < 42; i++) {
          const x = (i * 47) % w;
          const y = 14 + ((i * 29) % (h - 28));
          ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(255,228,110,0.5)';
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      { repeatX: 2, srgb: true, anisotropy: maxAniso },
    ),
  );

  const cakeStandMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.2, metalness: 0.05 }),
  );
  const cakePinkMat = regMat(
    new THREE.MeshStandardMaterial({ map: cakeSideTex, roughness: 0.42, metalness: 0.03 }),
  );
  const cakeSpongeMat = regMat(
    new THREE.MeshStandardMaterial({ map: spongeTex, roughness: 0.86, metalness: 0.0 }),
  );
  const cakeIcingMat = regMat(
    new THREE.MeshStandardMaterial({ map: cakeTopTex, roughness: 0.3, metalness: 0.04 }),
  );
  const berryMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2633, roughness: 0.32, metalness: 0.03 }),
  );
  const leafMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x489a32, roughness: 0.72, metalness: 0.0 }),
  );
  const fuseMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xad7a4d, roughness: 0.9, metalness: 0.0 }),
  );
  const sparkMat = regMat(new THREE.MeshBasicMaterial({ color: 0xffe46b }));
  const creamRosetteMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.62, metalness: 0.0 }),
  );
  const shadowDiskMat = regMat(
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false }),
  );
  const doilyMat = regMat(
    new THREE.MeshBasicMaterial({ map: laceDoilyTex, transparent: true, depthWrite: false }),
  );
  const glowRingMat = regMat(
    new THREE.MeshBasicMaterial({ color: 0xffd038, transparent: true, opacity: 0.92 }),
  );

  // Reusable cake sub-geometries (lightweight segment counts for 2GB RAM smoothness)
  const lowerCakeGeo = regGeo(new THREE.CylinderGeometry(0.132, 0.134, 0.056, 18));
  const midCakeGeo = regGeo(new THREE.CylinderGeometry(0.131, 0.131, 0.05, 18));
  const topIcingGeo = regGeo(new THREE.CylinderGeometry(0.136, 0.133, 0.032, 18));
  const dripGeo = regGeo(new THREE.SphereGeometry(0.022, 8, 6));
  const rosetteGeo = regGeo(new THREE.SphereGeometry(0.025, 8, 6));
  const berryGeo = regGeo(new THREE.ConeGeometry(0.023, 0.048, 7));
  const leafGeo = regGeo(new THREE.ConeGeometry(0.02, 0.011, 5));
  const fuseGeo = regGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.072, 6));
  const sparkGeo = regGeo(new THREE.OctahedronGeometry(0.022, 0));
  const shadowDiskGeo = regGeo(new THREE.PlaneGeometry(0.42, 0.42));
  const doilyGeo = regGeo(new THREE.PlaneGeometry(0.46, 0.46));
  const glowRingGeo = regGeo(new THREE.TorusGeometry(0.21, 0.015, 8, 28));
  const hitProxyGeo = regGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 10));

  return {
    textures,
    geometries,
    materials,
    cakeStandGeo,
    cakePlateTex,
    contactShadowTex,
    cakeTopTex,
    spongeTex,
    laceDoilyTex,
    cakeStandMat,
    cakePinkMat,
    cakeSpongeMat,
    cakeIcingMat,
    berryMat,
    leafMat,
    fuseMat,
    sparkMat,
    creamRosetteMat,
    shadowDiskMat,
    doilyMat,
    glowRingMat,
    lowerCakeGeo,
    midCakeGeo,
    topIcingGeo,
    dripGeo,
    rosetteGeo,
    berryGeo,
    leafGeo,
    fuseGeo,
    sparkGeo,
    shadowDiskGeo,
    doilyGeo,
    glowRingGeo,
    hitProxyGeo,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export interface KitchenBuildResult {
  group: THREE.Group;
  assets: SharedAssetBank;
  dispose: () => void;
}

export function buildBakeryKitchen(maxAnisotropy: number): KitchenBuildResult {
  const group = new THREE.Group();
  const assets = createSharedAssetBank(maxAnisotropy);
  const localTextures: THREE.Texture[] = [];
  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];

  const regTex = <T extends THREE.Texture>(t: T): T => {
    localTextures.push(t);
    return t;
  };
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  // --- Rich Procedural Bakery Textures ---
  const tileTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const palette = ['#F7D5D2', '#FAEDE0', '#CFE4D9', '#F4C9CE', '#FCF2E7', '#D9E8DF'];
        ctx.fillStyle = '#E5CEC2';
        ctx.fillRect(0, 0, w, h);
        const n = 4;
        const cell = w / n;
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            const x = c * cell + 3;
            const y = r * cell + 3;
            const s = cell - 6;
            ctx.fillStyle = palette[(r * 5 + c * 3) % palette.length];
            ctx.beginPath();
            ctx.roundRect(x, y, s, s, 6);
            ctx.fill();
            // Glaze sheen
            const glaze = ctx.createLinearGradient(x, y, x, y + s);
            glaze.addColorStop(0, 'rgba(255,255,255,0.35)');
            glaze.addColorStop(0.35, 'rgba(255,255,255,0.06)');
            glaze.addColorStop(1, 'rgba(130,85,60,0.08)');
            ctx.fillStyle = glaze;
            ctx.beginPath();
            ctx.roundRect(x, y, s, s, 6);
            ctx.fill();
          }
        }
      },
      { repeatX: 6, repeatY: 1.5, srgb: true, anisotropy: maxAnisotropy },
    ),
  );

  const tileBumpTex = regTex(
    makeCanvasTexture(
      128,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = '#404040';
        ctx.fillRect(0, 0, w, h);
        const n = 4;
        const cell = w / n;
        ctx.fillStyle = '#E0E0E0';
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            ctx.beginPath();
            ctx.roundRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4, 4);
            ctx.fill();
          }
        }
      },
      { repeatX: 6, repeatY: 1.5, srgb: false },
    ),
  );

  const woodTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#CA9460';
        ctx.fillRect(0, 0, w, h);
        // Fine grain lines
        for (let y = 0; y < h; y += 2) {
          const wave = Math.sin(y * 0.1) * 15 + Math.cos(y * 0.31) * 7;
          const r = Math.min(255, Math.max(0, 202 + wave));
          const g = Math.min(255, Math.max(0, 147 + wave * 0.78));
          const b = Math.min(255, Math.max(0, 96 + wave * 0.56));
          ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
          ctx.fillRect(0, y, w, 2);
        }
        // Subtle plank seams
        ctx.strokeStyle = 'rgba(102, 56, 22, 0.22)';
        ctx.lineWidth = 2;
        for (let i = 1; i < 4; i++) {
          const py = (i * h) / 4;
          ctx.beginPath();
          ctx.moveTo(0, py);
          ctx.lineTo(w, py);
          ctx.stroke();
        }
        // Soft wood knot oval
        ctx.strokeStyle = 'rgba(110, 62, 26, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(w * 0.62, h * 0.38, 22, 7, 0.08, 0, Math.PI * 2);
        ctx.stroke();
      },
      { repeatX: 2, repeatY: 2, srgb: true, anisotropy: maxAnisotropy },
    ),
  );

  const woodBumpTex = regTex(
    makeCanvasTexture(
      128,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 2) {
          const v = 128 + Math.sin(y * 0.19) * 26 + Math.cos(y * 0.52) * 14;
          const c = Math.max(0, Math.min(255, v | 0));
          ctx.fillStyle = `rgb(${c},${c},${c})`;
          ctx.fillRect(0, y, w, 2);
        }
        ctx.strokeStyle = '#303030';
        ctx.lineWidth = 2;
        for (let i = 1; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(0, (i * h) / 4);
          ctx.lineTo(w, (i * h) / 4);
          ctx.stroke();
        }
      },
      { repeatX: 2, repeatY: 2, srgb: false },
    ),
  );

  const tableRunnerTex = regTex(
    makeCanvasTexture(
      256,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = '#FFF7EA';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(240, 148, 168, 0.36)';
        const cell = 32;
        for (let r = 0; r < h / cell; r++) {
          for (let c = 0; c < w / cell; c++) {
            if ((r + c) % 2 === 0) {
              ctx.fillRect(c * cell, r * cell, cell, cell);
            }
          }
        }
        ctx.strokeStyle = 'rgba(205, 130, 145, 0.16)';
        ctx.lineWidth = 2;
        for (let x = 0; x < w; x += 16) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        ctx.fillStyle = '#E6B769';
        ctx.fillRect(0, 0, w, 6);
        ctx.fillRect(0, h - 6, w, 6);
      },
      { repeatX: 3, repeatY: 1, srgb: true, anisotropy: maxAnisotropy },
    ),
  );

  const buntingTex = regTex(
    makeCanvasTexture(
      512,
      128,
      (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = '#9E6D44';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 16);
        ctx.quadraticCurveTo(w / 2, 54, w, 16);
        ctx.stroke();

        const colors = ['#F48AA6', '#FFD966', '#7CC6E8', '#9CD996', '#FFF5E1', '#C8A5E8'];
        const count = 9;
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) / count;
          const x = t * w;
          const yTop = (1 - t) * (1 - t) * 16 + 2 * (1 - t) * t * 54 + t * t * 16;
          ctx.fillStyle = colors[i % colors.length];
          ctx.beginPath();
          ctx.moveTo(x - 22, yTop + 2);
          ctx.lineTo(x + 22, yTop + 2);
          ctx.lineTo(x, yTop + 56);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: maxAnisotropy },
    ),
  );

  const floorTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const half = w / 2;
        const drawTile = (tx: number, ty: number, c1: string, c2: string) => {
          const g = ctx.createLinearGradient(tx, ty, tx + half, ty + half);
          g.addColorStop(0, c1);
          g.addColorStop(1, c2);
          ctx.fillStyle = g;
          ctx.fillRect(tx, ty, half, half);
          ctx.strokeStyle = 'rgba(128, 86, 52, 0.22)';
          ctx.lineWidth = 4;
          ctx.strokeRect(tx + 2, ty + 2, half - 4, half - 4);
        };
        drawTile(0, 0, '#E2C4A6', '#D4B08E');
        drawTile(half, 0, '#F5E7D6', '#EAD5BE');
        drawTile(0, half, '#F5E7D6', '#EAD5BE');
        drawTile(half, half, '#E2C4A6', '#D4B08E');

        ctx.fillStyle = '#C9956C';
        ctx.beginPath();
        ctx.moveTo(half, half - 14);
        ctx.lineTo(half + 14, half);
        ctx.lineTo(half, half + 14);
        ctx.lineTo(half - 14, half);
        ctx.closePath();
        ctx.fill();
      },
      { repeatX: 6, repeatY: 6, srgb: true, anisotropy: maxAnisotropy },
    ),
  );

  const wallPlasterTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#E5AE9C');
        g.addColorStop(0.5, '#F4C9BA');
        g.addColorStop(1, '#EBB8A6');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Very subtle warm plaster texture speckles
        for (let i = 0; i < 420; i++) {
          const x = (i * 79) % w;
          const y = (i * 41) % h;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,235,0.08)' : 'rgba(180,110,90,0.05)';
          ctx.fillRect(x, y, 3, 2);
        }
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping },
    ),
  );

  const windowOutdoorTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#BFE6FA');
        sky.addColorStop(0.65, '#FFF5DC');
        sky.addColorStop(1, '#CDE7B0');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        // Warm sun glow
        const sun = ctx.createRadialGradient(w * 0.72, h * 0.25, 10, w * 0.72, h * 0.25, 95);
        sun.addColorStop(0, 'rgba(255,253,230,0.95)');
        sun.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = sun;
        ctx.fillRect(0, 0, w, h);
        // Soft fluffy clouds
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(70, 92, 26, 0, Math.PI * 2);
        ctx.arc(98, 86, 32, 0, Math.PI * 2);
        ctx.arc(128, 96, 22, 0, Math.PI * 2);
        ctx.fill();
        // Distant sunlit greenery hills
        ctx.fillStyle = '#9ECA8A';
        ctx.beginPath();
        ctx.arc(55, 250, 88, Math.PI, 0);
        ctx.arc(195, 255, 98, Math.PI, 0);
        ctx.fill();
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping },
    ),
  );

  const clockFaceTex = regTex(
    makeCanvasTexture(
      128,
      128,
      (ctx, w, h) => {
        const cx = w / 2;
        const cy = h / 2;
        ctx.fillStyle = '#FFF9EE';
        ctx.beginPath();
        ctx.arc(cx, cy, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#C9964E';
        ctx.lineWidth = 8;
        ctx.stroke();
        // Hour dots
        ctx.fillStyle = '#734224';
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42, i % 3 === 0 ? 4 : 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Clock hands
        ctx.strokeStyle = '#5B3118';
        ctx.lineCap = 'round';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx - 18, cy - 16);
        ctx.stroke();
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + 22, cy - 26);
        ctx.stroke();
        ctx.fillStyle = '#D9536F';
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping },
    ),
  );

  const menuBoardTex = regTex(
    makeCanvasTexture(
      256,
      160,
      (ctx, w, h) => {
        ctx.fillStyle = '#4A5B56';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(255,250,238,0.35)';
        ctx.lineWidth = 3;
        ctx.strokeRect(12, 12, w - 24, h - 24);
        ctx.fillStyle = '#FFF8E8';
        ctx.textAlign = 'center';
        ctx.font = '700 30px "Fredoka", system-ui, sans-serif';
        ctx.fillText('PASTA', w / 2, 62);
        ctx.fillStyle = '#FFB3C6';
        ctx.fillText('RULETİ', w / 2, 100);
        ctx.fillStyle = 'rgba(255,248,232,0.75)';
        ctx.font = '600 15px "Nunito", system-ui, sans-serif';
        ctx.fillText('Taze & Sürprizli!', w / 2, 130);
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping },
    ),
  );

  const flourLabelTex = regTex(
    makeCanvasTexture(
      128,
      96,
      (ctx, w, h) => {
        ctx.fillStyle = '#FAF0DC';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#B8895C';
        ctx.lineWidth = 5;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = '#85562E';
        ctx.font = '700 36px "Fredoka", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('UN', w / 2, h / 2 + 2);
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping },
    ),
  );

  // Shared kitchen materials
  const peachWallMat = regMat(
    new THREE.MeshStandardMaterial({ map: wallPlasterTex, roughness: 0.94, metalness: 0.0 }),
  );
  const tileMat = regMat(
    new THREE.MeshStandardMaterial({
      map: tileTex,
      bumpMap: tileBumpTex,
      bumpScale: 0.015,
      roughness: 0.28,
      metalness: 0.03,
    }),
  );
  const woodMat = regMat(
    new THREE.MeshStandardMaterial({
      map: woodTex,
      bumpMap: woodBumpTex,
      bumpScale: 0.012,
      roughness: 0.46,
      metalness: 0.04,
    }),
  );
  const darkWoodMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x865031, roughness: 0.58, metalness: 0.04 }),
  );
  const cabinetMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x8db2a6, roughness: 0.65, metalness: 0.02 }),
  );
  const ceilingMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xf7e8d6, roughness: 0.95, metalness: 0.0 }),
  );
  const floorMat = regMat(
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62, metalness: 0.03 }),
  );
  const brassMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xcfa050, roughness: 0.24, metalness: 0.88 }),
  );
  const steelMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd2d8, roughness: 0.22, metalness: 0.9 }),
  );
  const ceramicMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xfff8ef, roughness: 0.22, metalness: 0.03 }),
  );
  const lampShadeMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8e7c5,
      roughness: 0.42,
      metalness: 0.04,
      emissive: 0xffe4a8,
      emissiveIntensity: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  const lampConeMat = regMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff0c4,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const bulbMat = regMat(new THREE.MeshBasicMaterial({ color: 0xfff7d4 }));
  const glassMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );

  const W = 8.4;
  const D = 8.4;
  const H = 3.7;
  const halfW = W / 2;
  const halfD = D / 2;

  // Floor
  const floor = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(W, D)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Soft baked shadow under the central table
  const tableShadow = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(3.4, 3.4)),
    assets.shadowDiskMat,
  );
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.y = 0.008;
  group.add(tableShadow);

  // Ceiling + beams
  const ceiling = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(W, D)), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  group.add(ceiling);

  const beamGeo = regGeo(new THREE.BoxGeometry(W, 0.16, 0.22));
  for (let i = -1; i <= 1; i++) {
    const beam = new THREE.Mesh(beamGeo, darkWoodMat);
    beam.position.set(0, H - 0.08, i * 2.1);
    group.add(beam);
  }

  // 4 Enclosed Walls
  const wallGeo = regGeo(new THREE.PlaneGeometry(W, H));
  const splashGeo = regGeo(new THREE.PlaneGeometry(W, 1.15));
  const crownGeo = regGeo(new THREE.BoxGeometry(W, 0.12, 0.14));
  const baseGeo = regGeo(new THREE.BoxGeometry(W, 0.12, 0.08));

  const addWall = (px: number, pz: number, rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(px, 0, pz);
    wg.rotation.y = rotY;
    const upper = new THREE.Mesh(wallGeo, peachWallMat);
    upper.position.y = H / 2;
    upper.receiveShadow = true;
    wg.add(upper);

    const splash = new THREE.Mesh(splashGeo, tileMat);
    splash.position.set(0, 1.48, 0.01);
    wg.add(splash);

    const crown = new THREE.Mesh(crownGeo, darkWoodMat);
    crown.position.set(0, H - 0.06, 0.05);
    wg.add(crown);

    const base = new THREE.Mesh(baseGeo, darkWoodMat);
    base.position.set(0, 0.06, 0.03);
    wg.add(base);
    group.add(wg);
  };

  addWall(0, -halfD, 0);
  addWall(0, halfD, Math.PI);
  addWall(-halfW, 0, Math.PI / 2);
  addWall(halfW, 0, -Math.PI / 2);

  // Sunlit Left Window with painted sky/garden view
  const windowFrame = new THREE.Group();
  windowFrame.position.set(-halfW + 0.04, 1.98, 0);
  windowFrame.rotation.y = Math.PI / 2;
  const winGlass = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(1.74, 1.32)),
    regMat(new THREE.MeshBasicMaterial({ map: windowOutdoorTex })),
  );
  windowFrame.add(winGlass);
  const fH = regGeo(new THREE.BoxGeometry(1.9, 0.1, 0.08));
  const fV = regGeo(new THREE.BoxGeometry(0.1, 1.46, 0.08));
  const fTop = new THREE.Mesh(fH, darkWoodMat);
  fTop.position.set(0, 0.68, 0.03);
  const fBot = new THREE.Mesh(fH, darkWoodMat);
  fBot.position.set(0, -0.68, 0.03);
  const fL = new THREE.Mesh(fV, darkWoodMat);
  fL.position.set(-0.88, 0, 0.03);
  const fR = new THREE.Mesh(fV, darkWoodMat);
  fR.position.set(0.88, 0, 0.03);
  const fMidH = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.72, 0.055, 0.06)), darkWoodMat);
  fMidH.position.set(0, 0, 0.03);
  const fMidV = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.055, 1.32, 0.06)), darkWoodMat);
  fMidV.position.set(0, 0, 0.03);
  windowFrame.add(fTop, fBot, fL, fR, fMidH, fMidV);
  group.add(windowFrame);

  // Cute vintage bakery wall clock on back wall center
  const clock = new THREE.Mesh(
    regGeo(new THREE.CircleGeometry(0.32, 24)),
    regMat(new THREE.MeshBasicMaterial({ map: clockFaceTex })),
  );
  clock.position.set(0, 2.72, -halfD + 0.03);
  group.add(clock);

  // Festive pastel bunting flags draped along back wall top
  const bunting = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(5.2, 0.72)),
    regMat(
      new THREE.MeshBasicMaterial({
        map: buntingTex,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  bunting.position.set(0, 3.22, -halfD + 0.04);
  group.add(bunting);

  // Decorative wooden-framed Pasta Ruleti chalkboard on right wall
  const boardGroup = new THREE.Group();
  boardGroup.position.set(halfW - 0.04, 2.68, 0);
  boardGroup.rotation.y = -Math.PI / 2;
  const boardFrame = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.48, 0.94, 0.06)), darkWoodMat);
  const boardFace = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(1.36, 0.82)),
    regMat(new THREE.MeshBasicMaterial({ map: menuBoardTex })),
  );
  boardFace.position.z = 0.032;
  boardGroup.add(boardFrame, boardFace);
  group.add(boardGroup);

  // Surrounding Countertops + Mint Cabinets + Brass Knobs
  const counterHeight = 0.9;
  const counterDepth = 0.78;
  const knobGeo = regGeo(new THREE.SphereGeometry(0.028, 8, 8));
  const addCounterRun = (length: number, px: number, pz: number, rotY: number) => {
    const cg = new THREE.Group();
    cg.position.set(px, 0, pz);
    cg.rotation.y = rotY;
    const cab = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(length, counterHeight - 0.06, counterDepth - 0.04)),
      cabinetMat,
    );
    cab.position.set(0, (counterHeight - 0.06) / 2, 0);
    cab.receiveShadow = true;
    cg.add(cab);

    const top = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(length + 0.06, 0.06, counterDepth + 0.04)),
      woodMat,
    );
    top.position.set(0, counterHeight - 0.03, 0.02);
    top.receiveShadow = true;
    cg.add(top);

    const doorCount = Math.max(2, Math.floor(length / 0.95));
    const spacing = length / doorCount;
    const seamGeo = regGeo(new THREE.BoxGeometry(0.015, 0.74, 0.02));
    for (let i = 0; i < doorCount; i++) {
      const dx = -length / 2 + spacing * (i + 0.5);
      const knob = new THREE.Mesh(knobGeo, brassMat);
      knob.position.set(dx + (i % 2 === 0 ? 0.14 : -0.14), 0.68, counterDepth / 2 - 0.01);
      cg.add(knob);
      if (i > 0) {
        const seam = new THREE.Mesh(seamGeo, darkWoodMat);
        seam.position.set(-length / 2 + spacing * i, 0.44, counterDepth / 2 - 0.015);
        cg.add(seam);
      }
    }
    group.add(cg);
  };

  addCounterRun(W - 0.1, 0, -halfD + counterDepth / 2, 0);
  addCounterRun(D - 1.6, -halfW + counterDepth / 2, 0, Math.PI / 2);
  addCounterRun(D - 1.6, halfW - counterDepth / 2, 0, -Math.PI / 2);
  addCounterRun(W - 0.1, 0, halfD - counterDepth / 2, Math.PI);

  // Wall shelves
  const bracketGeo = regGeo(new THREE.BoxGeometry(0.045, 0.18, 0.22));
  const addShelf = (width: number, px: number, py: number, pz: number, rotY: number) => {
    const sg = new THREE.Group();
    sg.position.set(px, py, pz);
    sg.rotation.y = rotY;
    const plank = new THREE.Mesh(regGeo(new THREE.BoxGeometry(width, 0.055, 0.3)), woodMat);
    sg.add(plank);
    const bL = new THREE.Mesh(bracketGeo, darkWoodMat);
    bL.position.set(-width * 0.36, -0.11, -0.02);
    const bR = new THREE.Mesh(bracketGeo, darkWoodMat);
    bR.position.set(width * 0.36, -0.11, -0.02);
    sg.add(bL, bR);
    group.add(sg);
  };

  addShelf(2.5, -1.7, 2.22, -halfD + 0.16, 0);
  addShelf(2.3, 1.85, 2.22, -halfD + 0.16, 0);
  addShelf(2.4, halfW - 0.16, 2.02, 0, -Math.PI / 2);
  addShelf(2.4, 0, 2.22, halfD - 0.16, Math.PI);

  // Shared props geometries
  const pinBodyGeo = regGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.36, 10));
  const pinHandleGeo = regGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.11, 8));
  const potBodyGeo = regGeo(new THREE.CylinderGeometry(0.16, 0.145, 0.17, 14));
  const potRimGeo = regGeo(new THREE.TorusGeometry(0.16, 0.01, 6, 14));
  const potLidGeo = regGeo(new THREE.CylinderGeometry(0.15, 0.16, 0.03, 14));
  const potKnobGeo = regGeo(new THREE.SphereGeometry(0.028, 8, 8));
  const potEarGeo = regGeo(new THREE.BoxGeometry(0.06, 0.02, 0.05));
  const panMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.4, metalness: 0.78 }),
  );
  const bagMat = regMat(new THREE.MeshStandardMaterial({ color: 0xdfc197, roughness: 0.94 }));
  const bagLabelMat = regMat(
    new THREE.MeshStandardMaterial({ map: flourLabelTex, roughness: 0.88 }),
  );
  const crockMat = regMat(new THREE.MeshStandardMaterial({ color: 0xf1b9c1, roughness: 0.3 }));
  const appleRedMat = regMat(new THREE.MeshStandardMaterial({ color: 0xd8363c, roughness: 0.35 }));
  const appleGreenMat = regMat(new THREE.MeshStandardMaterial({ color: 0x62b04b, roughness: 0.38 }));
  const lemonMat = regMat(new THREE.MeshStandardMaterial({ color: 0xf6d442, roughness: 0.45 }));
  const tomatoMat = regMat(new THREE.MeshStandardMaterial({ color: 0xe33a2e, roughness: 0.32 }));

  const addRollingPin = (px: number, py: number, pz: number, rotY: number) => {
    const pg = new THREE.Group();
    const body = new THREE.Mesh(pinBodyGeo, woodMat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.042;
    const hL = new THREE.Mesh(pinHandleGeo, darkWoodMat);
    hL.rotation.z = Math.PI / 2;
    hL.position.set(-0.23, 0.042, 0);
    const hR = new THREE.Mesh(pinHandleGeo, darkWoodMat);
    hR.rotation.z = Math.PI / 2;
    hR.position.set(0.23, 0.042, 0);
    pg.add(body, hL, hR);
    pg.position.set(px, py, pz);
    pg.rotation.y = rotY;
    group.add(pg);
  };

  const addPot = (px: number, py: number, pz: number) => {
    const pg = new THREE.Group();
    const body = new THREE.Mesh(potBodyGeo, steelMat);
    body.position.y = 0.085;
    const rim = new THREE.Mesh(potRimGeo, steelMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.17;
    const lid = new THREE.Mesh(potLidGeo, steelMat);
    lid.position.y = 0.185;
    const knob = new THREE.Mesh(potKnobGeo, darkWoodMat);
    knob.position.y = 0.215;
    const eL = new THREE.Mesh(potEarGeo, darkWoodMat);
    eL.position.set(-0.18, 0.13, 0);
    const eR = new THREE.Mesh(potEarGeo, darkWoodMat);
    eR.position.set(0.18, 0.13, 0);
    pg.add(body, rim, lid, knob, eL, eR);
    pg.position.set(px, py, pz);
    group.add(pg);
  };

  const addFryingPan = (px: number, py: number, pz: number, rotY: number) => {
    const pan = new THREE.Group();
    const disc = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.175, 0.142, 0.05, 14)),
      panMat,
    );
    disc.position.y = 0.025;
    const handle = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.25, 0.024, 0.036)),
      darkWoodMat,
    );
    handle.position.set(0.27, 0.05, 0);
    handle.rotation.z = 0.12;
    pan.add(disc, handle);
    pan.position.set(px, py, pz);
    pan.rotation.y = rotY;
    group.add(pan);
  };

  const addTeapot = (px: number, py: number, pz: number, rotY: number) => {
    const tg = new THREE.Group();
    const profile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.08, 0),
      new THREE.Vector2(0.125, 0.075),
      new THREE.Vector2(0.115, 0.15),
      new THREE.Vector2(0.072, 0.195),
      new THREE.Vector2(0.082, 0.21),
      new THREE.Vector2(0, 0.215),
    ];
    const body = new THREE.Mesh(regGeo(new THREE.LatheGeometry(profile, 14)), ceramicMat);
    const spout = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.018, 0.028, 0.12, 8)),
      ceramicMat,
    );
    spout.position.set(0.125, 0.125, 0);
    spout.rotation.z = -0.85;
    const handle = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.068, 0.014, 6, 12, Math.PI * 1.15)),
      ceramicMat,
    );
    handle.position.set(-0.11, 0.115, 0);
    handle.rotation.z = Math.PI * 0.45;
    const lidKnob = new THREE.Mesh(potKnobGeo, brassMat);
    lidKnob.position.y = 0.23;
    tg.add(body, spout, handle, lidKnob);
    tg.position.set(px, py, pz);
    tg.rotation.y = rotY;
    group.add(tg);
  };

  const addJar = (px: number, py: number, pz: number, contentColor: number, height: number = 0.26) => {
    const jg = new THREE.Group();
    const inner = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.072, 0.072, height * 0.65, 10)),
      regMat(new THREE.MeshStandardMaterial({ color: contentColor, roughness: 0.78 })),
    );
    inner.position.y = height * 0.34;
    const glass = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.084, 0.084, height, 10)),
      glassMat,
    );
    glass.position.y = height / 2;
    const lid = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.042, 10)),
      darkWoodMat,
    );
    lid.position.y = height + 0.016;
    jg.add(inner, glass, lid);
    jg.position.set(px, py, pz);
    group.add(jg);
  };

  const addFlourBag = (px: number, py: number, pz: number, rotY: number) => {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.22, 0.3, 0.14)), bagMat);
    body.position.y = 0.15;
    const fold = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.235, 0.052, 0.12)), bagMat);
    fold.position.y = 0.305;
    const label = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(0.15, 0.11)), bagLabelMat);
    label.position.set(0, 0.17, 0.072);
    bg.add(body, fold, label);
    bg.position.set(px, py, pz);
    bg.rotation.y = rotY;
    group.add(bg);
  };

  const addWhiskInJar = (px: number, py: number, pz: number) => {
    const wg = new THREE.Group();
    const crock = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.095, 0.085, 0.22, 12)),
      crockMat,
    );
    crock.position.y = 0.11;
    const handle = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 8)),
      darkWoodMat,
    );
    handle.position.set(-0.02, 0.27, 0);
    handle.rotation.z = 0.2;
    const wire = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.045, 8, 8)), steelMat);
    wire.scale.set(0.75, 1.35, 0.75);
    wire.position.set(-0.05, 0.39, 0);
    const spoon = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.3, 8)),
      woodMat,
    );
    spoon.position.set(0.03, 0.26, 0.02);
    spoon.rotation.z = -0.18;
    const spoonHead = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.038, 8, 8)), woodMat);
    spoonHead.scale.set(0.9, 1.3, 0.35);
    spoonHead.position.set(0.06, 0.4, 0.02);
    wg.add(crock, handle, wire, spoon, spoonHead);
    wg.position.set(px, py, pz);
    group.add(wg);
  };

  const bowlGeo = regGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.11, 0),
        new THREE.Vector2(0.21, 0.055),
        new THREE.Vector2(0.245, 0.115),
        new THREE.Vector2(0.225, 0.115),
        new THREE.Vector2(0.185, 0.055),
        new THREE.Vector2(0, 0.02),
      ],
      16,
    ),
  );
  const fruitSphereGeo = regGeo(new THREE.SphereGeometry(0.06, 8, 7));
  const bananaGeo = regGeo(new THREE.TorusGeometry(0.085, 0.02, 6, 10, Math.PI * 0.72));

  const addFruitBowl = (px: number, py: number, pz: number, variant: 'fruit' | 'veggie') => {
    const bg = new THREE.Group();
    const bowl = new THREE.Mesh(bowlGeo, ceramicMat);
    bg.add(bowl);

    const addItem = (x: number, y: number, z: number, mat: THREE.Material, sx = 1, sy = 1) => {
      const m = new THREE.Mesh(fruitSphereGeo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, 1);
      bg.add(m);
    };

    if (variant === 'fruit') {
      addItem(-0.07, 0.115, 0.03, appleRedMat);
      addItem(0.07, 0.11, -0.02, appleGreenMat);
      addItem(0.01, 0.11, 0.08, lemonMat, 1.25, 0.88);
      const banana = new THREE.Mesh(bananaGeo, lemonMat);
      banana.position.set(-0.01, 0.14, -0.04);
      banana.rotation.set(Math.PI * 0.45, 0.8, 0.2);
      bg.add(banana);
      const berry = new THREE.Mesh(assets.berryGeo, assets.berryMat);
      berry.rotation.x = Math.PI;
      berry.position.set(0.08, 0.14, 0.07);
      bg.add(berry);
    } else {
      addItem(-0.08, 0.11, 0.02, tomatoMat);
      addItem(0.06, 0.11, 0.05, tomatoMat);
      addItem(0.02, 0.12, -0.06, tomatoMat);
      addItem(-0.02, 0.15, 0.02, lemonMat, 1.22, 0.88);
    }

    bg.position.set(px, py, pz);
    group.add(bg);
  };

  // Place props cleanly flush on counters & shelves
  const cy = counterHeight;
  const sy = 2.2475;

  // Back counter
  addFlourBag(-2.95, cy, -halfD + 0.34, 0.18);
  addRollingPin(-2.1, cy, -halfD + 0.42, 0.12);
  addPot(-1.15, cy, -halfD + 0.38);
  addFruitBowl(0, cy, -halfD + 0.38, 'fruit');
  addTeapot(0.75, cy, -halfD + 0.38, -0.35);
  addFryingPan(1.38, cy, -halfD + 0.42, -0.42);
  addJar(2.12, cy, -halfD + 0.32, 0xfaf0de, 0.28);
  addJar(2.38, cy, -halfD + 0.35, 0xf2b9c1, 0.22);
  addWhiskInJar(2.9, cy, -halfD + 0.35);

  // Back shelves
  addFlourBag(-2.35, sy, -halfD + 0.16, 0.1);
  addJar(-1.82, sy, -halfD + 0.16, 0xfaf2e4, 0.24);
  addRollingPin(-1.12, sy, -halfD + 0.16, 0.06);
  addJar(1.3, sy, -halfD + 0.16, 0xf5d7a8, 0.26);
  addJar(1.62, sy, -halfD + 0.16, 0xd8a87e, 0.22);
  addFruitBowl(2.28, sy, -halfD + 0.16, 'veggie');

  // Left & Right counters
  addPot(-halfW + 0.38, cy, -1.7);
  addFruitBowl(-halfW + 0.4, cy, 0.95, 'veggie');
  addRollingPin(-halfW + 0.42, cy, 1.85, Math.PI / 2 - 0.1);

  addFryingPan(halfW - 0.38, cy, -1.5, 1.2);
  addWhiskInJar(halfW - 0.34, cy, -0.4);
  addFruitBowl(halfW - 0.4, cy, 0.85, 'fruit');
  addFlourBag(halfW - 0.34, cy, 1.9, -Math.PI / 2 + 0.15);

  // Right shelf
  addJar(halfW - 0.16, 2.0475, -0.75, 0xfaf0e2, 0.25);
  addJar(halfW - 0.16, 2.0475, -0.4, 0xf2ccd0, 0.22);
  addRollingPin(halfW - 0.16, 2.0475, 0.45, Math.PI / 2);

  // Front counter
  addFruitBowl(-1.5, cy, halfD - 0.38, 'fruit');
  addTeapot(-0.55, cy, halfD - 0.38, Math.PI - 0.3);
  addPot(0.9, cy, halfD - 0.38);
  addJar(1.75, cy, halfD - 0.32, 0xebd3ad, 0.24);
  addFlourBag(0.1, sy, halfD - 0.16, Math.PI);

  // 4 LatheGeometry Hanging Pendant Dome Lamps + Soft Glow Cones (zero extra PointLights!)
  const shadeProfile = [
    new THREE.Vector2(0.055, 0.24),
    new THREE.Vector2(0.11, 0.21),
    new THREE.Vector2(0.22, 0.12),
    new THREE.Vector2(0.29, 0.0),
  ];
  const shadeGeo = regGeo(new THREE.LatheGeometry(shadeProfile, 18));
  const cordGeo = regGeo(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 6));
  const bulbGeo = regGeo(new THREE.SphereGeometry(0.085, 10, 8));
  const coneGeo = regGeo(new THREE.ConeGeometry(1.15, 2.1, 16, 1, true));
  const capGeo = regGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.06, 10));

  const lampCoords: [number, number][] = [
    [-1.4, -1.2],
    [1.4, -1.2],
    [-1.4, 1.2],
    [1.4, 1.2],
  ];
  for (const [lx, lz] of lampCoords) {
    const cord = new THREE.Mesh(cordGeo, darkWoodMat);
    cord.position.set(lx, H - 0.5, lz);
    const cap = new THREE.Mesh(capGeo, brassMat);
    cap.position.set(lx, H - 0.96, lz);
    const shade = new THREE.Mesh(shadeGeo, lampShadeMat);
    shade.position.set(lx, H - 1.2, lz);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(lx, H - 1.19, lz);
    const lightCone = new THREE.Mesh(coneGeo, lampConeMat);
    lightCone.position.set(lx, H - 2.24, lz);
    group.add(cord, cap, shade, bulb, lightCone);
  }

  // Round Honey-Oak Central Game Table (smooth beveled LatheGeometry!)
  const tableProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.58, 0),
    new THREE.Vector2(0.64, 0.03),
    new THREE.Vector2(0.58, 0.06),
    new THREE.Vector2(0.2, 0.1),
    new THREE.Vector2(0.15, 0.38),
    new THREE.Vector2(0.19, 0.64),
    new THREE.Vector2(0.45, 0.69),
    new THREE.Vector2(0.0, 0.69),
  ];
  const tablePedestal = new THREE.Mesh(
    regGeo(new THREE.LatheGeometry(tableProfile, 24)),
    darkWoodMat,
  );
  tablePedestal.castShadow = true;
  tablePedestal.receiveShadow = true;
  group.add(tablePedestal);

  const tableTop = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(1.32, 1.32, 0.09, 36)),
    woodMat,
  );
  tableTop.position.set(0, 0.735, 0);
  tableTop.receiveShadow = true;
  tableTop.castShadow = true;
  group.add(tableTop);

  const tableRim = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(1.32, 0.03, 8, 36)),
    darkWoodMat,
  );
  tableRim.rotation.x = Math.PI / 2;
  tableRim.position.set(0, 0.742, 0);
  group.add(tableRim);

  // Subtle decorative brass inlay ring on table center
  const inlayRing = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.48, 0.008, 6, 32)),
    brassMat,
  );
  inlayRing.rotation.x = Math.PI / 2;
  inlayRing.position.set(0, 0.781, 0);
  group.add(inlayRing);

  // Cozy strawberry-gingham linen table runner across the central table
  const runnerMat = regMat(
    new THREE.MeshStandardMaterial({
      map: tableRunnerTex,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const runner = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(2.58, 0.56)), runnerMat);
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.783, 0);
  runner.receiveShadow = true;
  group.add(runner);

  return {
    group,
    assets,
    dispose: () => {
      localTextures.forEach((t) => t.dispose());
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
      assets.dispose();
    },
  };
}

/**
 * Creates a crisp 2D canvas sprite for floating player nameplates across the 3D table.
 */
export function makeNameplateSprite(
  name: string,
  color: PlayerColor,
  isBusy: boolean,
  isBot: boolean = false,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 84);
    ctx.fillStyle = 'rgba(255, 249, 236, 0.96)';
    ctx.strokeStyle = isBusy ? '#D64550' : '#C99B55';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, isBusy ? 66 : 48, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = `#${PLAYER_HEX[color].toString(16).padStart(6, '0')}`;
    ctx.beginPath();
    ctx.arc(36, 34, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#56341C';
    ctx.font = '700 24px "Fredoka", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const raw = isBot ? `${name} (BOT)` : name;
    const label = raw.length > 14 ? `${raw.slice(0, 13)}…` : raw;
    ctx.fillText(label, 54, 35);

    if (isBusy) {
      ctx.fillStyle = '#B82A38';
      ctx.font = '800 18px "Nunito", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Meşgul', 128, 61);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.7, 0.23, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export interface ChefRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  handL: THREE.Mesh;
  handR: THREE.Mesh;
}

/**
 * Composite stylized 3D Chef character with double-breasted buttons, rosy cheeks,
 * catchlight eyes, smiling mouth, pleated chef hat, and cushioned wooden chair.
 * Returns animatable sub-groups so GameScene3D can drive lively zero-allocation reactions.
 */
export function buildChefCharacter(color: PlayerColor): ChefRig {
  const chef = new THREE.Group();
  const apronHex = PLAYER_HEX[color] ?? PLAYER_HEX.blue;

  const chairMat = new THREE.MeshStandardMaterial({ color: 0x9c653f, roughness: 0.68 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: apronHex, roughness: 0.85 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
  const apronMat = new THREE.MeshStandardMaterial({ color: apronHex, roughness: 0.62 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfbd8bc, roughness: 0.66 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x73442a, roughness: 0.84 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x2a180d, roughness: 0.2 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xf4989c, transparent: true, opacity: 0.7 });

  // Rounded wooden chair with pastel cushion
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.44), chairMat);
  seat.position.set(0, 0.46, 0);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.38), cushionMat);
  cushion.position.set(0, 0.5, 0);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.06), chairMat);
  back.position.set(0, 0.74, -0.2);
  chef.add(seat, cushion, back);

  // Animatable torso group (pivots from waist at y = 0.52)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.52, 0.02);
  chef.add(bodyGroup);

  // White Chef Jacket torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.235, 0.52, 14), jacketMat);
  torso.position.set(0, 0.22, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Colored Apron Front Panel + Straps
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.4, 0.09), apronMat);
  apron.position.set(0, 0.17, 0.14);
  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.05), apronMat);
  strapL.position.set(-0.09, 0.42, 0.135);
  const strapR = strapL.clone();
  strapR.position.x = 0.09;
  bodyGroup.add(apron, strapL, strapR);

  // Little animatable hands resting comfortably
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), skinMat);
  handL.position.set(-0.2, 0.3, 0.26);
  const handR = handL.clone();
  handR.position.x = 0.2;
  bodyGroup.add(handL, handR);

  // Animatable head + hair + hat group (pivots from neck at y = 0.52 in bodyGroup space)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.52, 0.01);
  bodyGroup.add(headGroup);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 12), skinMat);
  head.position.set(0, 0.14, 0);
  head.castShadow = true;
  headGroup.add(head);

  // Hair cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairMat,
  );
  hair.position.set(0, 0.16, -0.02);
  headGroup.add(hair);

  // Glossy eyes with white catchlights + rosy cheeks + smile
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), eyeMat);
  eyeL.position.set(-0.068, 0.15, 0.17);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.068;
  const shineL = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), shineMat);
  shineL.position.set(-0.075, 0.16, 0.192);
  const shineR = shineL.clone();
  shineR.position.x = 0.061;

  const blushL = new THREE.Mesh(new THREE.CircleGeometry(0.034, 8), blushMat);
  blushL.position.set(-0.112, 0.1, 0.158);
  blushL.rotation.y = -0.36;
  const blushR = blushL.clone();
  blushR.position.x = 0.112;
  blushR.rotation.y = 0.36;

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.04, 0.008, 6, 10, Math.PI),
    eyeMat,
  );
  smile.position.set(0, 0.085, 0.17);
  smile.rotation.z = Math.PI;
  headGroup.add(eyeL, eyeR, shineL, shineR, blushL, blushR, smile);

  // Plump pleated white chef toque hat
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.11, 14), jacketMat);
  hatBand.position.set(0, 0.33, -0.01);
  const puffC = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 8), jacketMat);
  puffC.position.set(0, 0.46, -0.01);
  const puffL = new THREE.Mesh(new THREE.SphereGeometry(0.128, 10, 8), jacketMat);
  puffL.position.set(-0.122, 0.42, -0.01);
  const puffR = puffL.clone();
  puffR.position.x = 0.122;
  headGroup.add(hatBand, puffC, puffL, puffR);

  return { group: chef, bodyGroup, headGroup, handL, handR };
}

export interface CakeMeshBundle {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  glowRing: THREE.Mesh;
  sparkMesh: THREE.Mesh;
  fuseMesh: THREE.Mesh;
  hitProxy: THREE.Mesh;
  baseScale: number;
  bounceAmount: number;
  updateVisualState: (bitesLeft: number, exploded: boolean, isSelected: boolean) => void;
}

/**
 * Composite 3D Strawberry Cake on a scalloped lace doily & LatheGeometry ceramic stand.
 * Reuses shared geometries & materials from SharedAssetBank for rock-solid 2GB RAM performance.
 */
export function buildCakeMesh(cakeId: string, assets: SharedAssetBank): CakeMeshBundle {
  const root = new THREE.Group();
  root.userData.cakeId = cakeId;

  // Delicate scalloped lace doily placemat sitting flush on wooden tabletop
  const doily = new THREE.Mesh(assets.doilyGeo, assets.doilyMat);
  doily.rotation.x = -Math.PI / 2;
  doily.position.y = 0.002;
  root.add(doily);

  // Baked soft contact shadow beneath cake pedestal
  const shadowDisk = new THREE.Mesh(assets.shadowDiskGeo, assets.shadowDiskMat);
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.y = 0.005;
  root.add(shadowDisk);

  // Selection golden glow ring
  const glowRing = new THREE.Mesh(assets.glowRingGeo, assets.glowRingMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.014;
  glowRing.visible = false;
  root.add(glowRing);

  // Elegant LatheGeometry ceramic cake stand
  const stand = new THREE.Mesh(assets.cakeStandGeo, assets.cakeStandMat);
  stand.castShadow = true;
  stand.receiveShadow = true;
  root.add(stand);

  // Shrinkable cake body group sitting right on top of the stand plate (y = 0.104)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.104;
  root.add(bodyGroup);

  const lower = new THREE.Mesh(assets.lowerCakeGeo, assets.cakePinkMat);
  lower.position.y = 0.028;
  lower.castShadow = true;
  bodyGroup.add(lower);

  const mid = new THREE.Mesh(assets.midCakeGeo, assets.cakeSpongeMat);
  mid.position.y = 0.081;
  mid.castShadow = true;
  bodyGroup.add(mid);

  const topIcing = new THREE.Mesh(assets.topIcingGeo, assets.cakeIcingMat);
  topIcing.position.y = 0.122;
  topIcing.castShadow = true;
  bodyGroup.add(topIcing);

  // Organic scalloped frosting drips around cake edge
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const drip = new THREE.Mesh(assets.dripGeo, assets.cakePinkMat);
    const len = i % 2 === 0 ? 1.45 : 1.05;
    drip.scale.set(1.0, len, 0.72);
    drip.position.set(Math.cos(a) * 0.132, 0.108 - (len - 1) * 0.014, Math.sin(a) * 0.132);
    bodyGroup.add(drip);
  }

  // 6 Cream rosettes + glossy red strawberries with green leafy calyx
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rx = Math.cos(a) * 0.089;
    const rz = Math.sin(a) * 0.089;
    const cream = new THREE.Mesh(assets.rosetteGeo, assets.creamRosetteMat);
    cream.scale.set(1, 0.78, 1);
    cream.position.set(rx, 0.145, rz);
    const berry = new THREE.Mesh(assets.berryGeo, assets.berryMat);
    berry.position.set(rx, 0.175, rz);
    const leaf = new THREE.Mesh(assets.leafGeo, assets.leafMat);
    leaf.position.set(rx, 0.154, rz);
    bodyGroup.add(cream, berry, leaf);
  }

  // Braided fuse + flickering golden spark
  const fuseMesh = new THREE.Mesh(assets.fuseGeo, assets.fuseMat);
  fuseMesh.position.set(0.008, 0.17, 0);
  fuseMesh.rotation.z = -0.22;
  bodyGroup.add(fuseMesh);

  const sparkMesh = new THREE.Mesh(assets.sparkGeo, assets.sparkMat);
  sparkMesh.position.set(0.018, 0.21, 0);
  bodyGroup.add(sparkMesh);

  // Invisible raycast proxy for snappy touch/click selection
  const hitProxy = new THREE.Mesh(
    assets.hitProxyGeo,
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 0.19;
  hitProxy.userData.cakeId = cakeId;
  root.add(hitProxy);

  const bundle: CakeMeshBundle = {
    root,
    bodyGroup,
    glowRing,
    sparkMesh,
    fuseMesh,
    hitProxy,
    baseScale: 1.0,
    bounceAmount: 0.22,
    updateVisualState: (bitesLeft: number, exploded: boolean, isSelected: boolean) => {
      glowRing.visible = isSelected && !exploded && bitesLeft > 0;
      if (exploded || bitesLeft <= 0) {
        bodyGroup.visible = false;
        sparkMesh.visible = false;
        return;
      }

      bodyGroup.visible = true;
      sparkMesh.visible = true;
      bundle.baseScale = bitesLeft === 3 ? 1.0 : bitesLeft === 2 ? 0.78 : 0.56;
    },
  };

  return bundle;
}
