import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlayerColor } from '../firebase/roomService';

const PLAYER_HEX: Record<PlayerColor, number> = {
  red: 0xe84862,
  blue: 0x3b96ea,
  yellow: 0xf0b428,
  green: 0x3db84f,
};

const PLAYER_HAIR_HEX: Record<PlayerColor, number> = {
  red: 0x5c2f1d,
  blue: 0x2d1e17,
  yellow: 0x9b642c,
  green: 0x4b3324,
};

const PLAYER_SCARF_HEX: Record<PlayerColor, number> = {
  red: 0xffe2a0,
  blue: 0xfce7b2,
  yellow: 0xd94858,
  green: 0xffd778,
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
    mipmaps?: boolean;
    scale?: number;
  } = {},
): THREE.CanvasTexture {
  const {
    repeatX = 1,
    repeatY = 1,
    srgb = true,
    anisotropy = 4,
    wrap = THREE.RepeatWrapping,
    mipmaps = true,
    scale = 1,
  } = options;
  const cw = scale < 1 && width >= 128 ? Math.max(64, Math.round(width * scale)) : width;
  const ch = scale < 1 && height >= 128 ? Math.max(64, Math.round(height * scale)) : height;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (cw !== width || ch !== height) {
      ctx.scale(cw / width, ch / height);
    }
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  if (!mipmaps) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  return tex;
}

const _bakeMat = new THREE.Matrix4();
const _bakeQuat = new THREE.Quaternion();
const _bakeEuler = new THREE.Euler();
const _bakePos = new THREE.Vector3();
const _bakeScale = new THREE.Vector3();

function bakeGeo(
  base: THREE.BufferGeometry,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number],
  extraMatrix?: THREE.Matrix4,
): THREE.BufferGeometry {
  const g = base.index ? base.toNonIndexed() : base.clone();
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  _bakePos.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0);
  _bakeEuler.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0, 'XYZ');
  _bakeQuat.setFromEuler(_bakeEuler);
  _bakeScale.set(scale ? scale[0] : 1, scale ? scale[1] : 1, scale ? scale[2] : 1);
  _bakeMat.compose(_bakePos, _bakeQuat, _bakeScale);
  if (extraMatrix) {
    _bakeMat.premultiply(extraMatrix);
  }
  g.applyMatrix4(_bakeMat);
  return g;
}

function safeMergeGeometries(list: THREE.BufferGeometry[], keepUv = true): THREE.BufferGeometry {
  const prepared = list.map((g) => {
    const g2 = g.index ? g.toNonIndexed() : g.clone();
    if (!g2.attributes.normal) {
      g2.computeVertexNormals();
    }
    if (!keepUv) {
      if (g2.attributes.uv) g2.deleteAttribute('uv');
    } else if (!g2.attributes.uv) {
      const count = g2.attributes.position.count;
      g2.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const attr of Object.keys(g2.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        g2.deleteAttribute(attr);
      }
    }
    return g2;
  });
  const merged = mergeGeometries(prepared, false);
  prepared.forEach((p) => p.dispose());
  if (!merged) {
    return list[0].clone();
  }
  merged.computeBoundingSphere();
  return merged;
}

function freezeObj(obj: THREE.Object3D): void {
  obj.updateMatrix();
  obj.matrixAutoUpdate = false;
}

export type LitMaterial = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;

function makeMat(
  params: THREE.MeshStandardMaterialParameters,
  lowSpec: boolean,
  forceStandard = false,
): LitMaterial {
  if (!lowSpec || forceStandard) {
    return new THREE.MeshStandardMaterial(params);
  }
  return new THREE.MeshLambertMaterial({
    color: params.color,
    map: params.map,
    transparent: params.transparent,
    opacity: params.opacity,
    alphaTest: params.alphaTest,
    depthWrite: params.depthWrite,
    side: params.side,
    polygonOffset: params.polygonOffset,
    polygonOffsetFactor: params.polygonOffsetFactor,
    polygonOffsetUnits: params.polygonOffsetUnits,
    emissive: params.emissive,
    emissiveIntensity: params.emissiveIntensity,
  });
}

export interface SharedAssetBank {
  lowSpec: boolean;
  textures: THREE.Texture[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  cakeStandGeo: THREE.BufferGeometry;
  goldTrimRingGeo: THREE.BufferGeometry;
  cakeStandMat: LitMaterial;
  goldMat: LitMaterial;
  cakePinkMat: LitMaterial;
  cakeSpongeMat: LitMaterial;
  cakeIcingMat: LitMaterial;
  berryMat: LitMaterial;
  leafMat: LitMaterial;
  chocolateMat: LitMaterial;
  fuseMat: LitMaterial;
  sparkMat: THREE.MeshBasicMaterial;
  sparkHaloMat: THREE.MeshBasicMaterial;
  creamRosetteMat: LitMaterial;
  shadowDiskMat: THREE.MeshBasicMaterial;
  doilyMat: LitMaterial;
  crumbMat: LitMaterial;
  sootMat: LitMaterial;
  glowRingMat: THREE.MeshBasicMaterial;
  // Shared chef materials & textures
  jacketTex: THREE.CanvasTexture;
  apronTex: THREE.CanvasTexture;
  hatBandTex: THREE.CanvasTexture;
  cushionTex: THREE.CanvasTexture;
  chairWoodMat: LitMaterial;
  jacketMat: LitMaterial;
  skinMat: LitMaterial;
  eyeMat: THREE.MeshBasicMaterial | LitMaterial;
  shineMat: THREE.MeshBasicMaterial;
  blushMat: THREE.MeshBasicMaterial;
  pearlButtonMat: LitMaterial;
  spoonWoodMat: LitMaterial;
  // Shared centerpiece dome pendant lamp assets
  lampShadeOuterMat: LitMaterial;
  lampShadeInnerMat: LitMaterial;
  lampCordMat: LitMaterial;
  lampBulbMat: THREE.MeshBasicMaterial;
  lampConeMat: THREE.MeshBasicMaterial;
  lampShadeGeo: THREE.BufferGeometry;
  lampCapGeo: THREE.BufferGeometry;
  lampRimGeo: THREE.BufferGeometry;
  lampCordGeo: THREE.BufferGeometry;
  lampBulbGeo: THREE.BufferGeometry;
  lampConeGeo: THREE.BufferGeometry;
  // Pre-merged cake geometries (slash cake draw calls from ~98 to ~14!)
  cakePinkMergedGeo: THREE.BufferGeometry;
  cakeSpongeBakedGeo: THREE.BufferGeometry;
  cakeIcingBakedGeo: THREE.BufferGeometry;
  cakeChocGlazeMergedGeo: THREE.BufferGeometry;
  cakeCreamMergedGeo: THREE.BufferGeometry;
  cakeGoldBodyMergedGeo: THREE.BufferGeometry;
  cakeBerriesMergedGeo: THREE.BufferGeometry;
  cakeLeavesMergedGeo: THREE.BufferGeometry;
  cakeBlueberryMergedGeo: THREE.BufferGeometry;
  cakeWafersMergedGeo: THREE.BufferGeometry;
  cakePlaqueBakedGeo: THREE.BufferGeometry;
  blueberryMat: LitMaterial;
  whiteChocMat: LitMaterial;
  chocolateGlazeMat: LitMaterial;
  fuseGeo: THREE.BufferGeometry;
  sparkGeo: THREE.BufferGeometry;
  sparkHaloGeo: THREE.BufferGeometry;
  shadowDiskGeo: THREE.BufferGeometry;
  doilyGeo: THREE.BufferGeometry;
  crumbGeo: THREE.BufferGeometry;
  glowRingGeo: THREE.BufferGeometry;
  hitProxyGeo: THREE.BufferGeometry;
  // Pre-merged shared chair & chef geometries
  chairWoodMergedGeo: THREE.BufferGeometry;
  chairGoldMergedGeo: THREE.BufferGeometry;
  chairCushionGeo: THREE.BufferGeometry;
  chefTorsoCollarGeo: THREE.BufferGeometry;
  chefScarfMergedGeo: THREE.BufferGeometry;
  chefButtonsMergedGeo: THREE.BufferGeometry;
  chefApronMergedGeo: THREE.BufferGeometry;
  chefSpoonMergedGeo: THREE.BufferGeometry;
  chefArmUpperGeoL: THREE.BufferGeometry;
  chefArmUpperGeoR: THREE.BufferGeometry;
  chefForearmJacketGeo: THREE.BufferGeometry;
  chefCuffTrimGeo: THREE.BufferGeometry;
  chefHandGeoL: THREE.BufferGeometry;
  chefHandGeoR: THREE.BufferGeometry;
  chefHeadSkinGeo: THREE.BufferGeometry;
  chefHairPlainGeo: THREE.BufferGeometry;
  chefHairStacheGeo: THREE.BufferGeometry;
  chefEyeGeo: THREE.BufferGeometry;
  chefEyeShinesGeo: THREE.BufferGeometry;
  chefBrowGeo: THREE.BufferGeometry;
  chefBlushesGeo: THREE.BufferGeometry;
  chefSmileGeo: THREE.BufferGeometry;
  chefHatBandGeo: THREE.BufferGeometry;
  chefHatPuffGeo: THREE.BufferGeometry;
  dispose: () => void;
}

function createSharedAssetBank(maxAniso: number, lowSpec = false): SharedAssetBank {
  const textures: THREE.Texture[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const texScale = lowSpec ? 0.5 : 1;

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
  const makeTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    options: Parameters<typeof makeCanvasTexture>[3] = {},
  ) => regTex(makeCanvasTexture(w, h, draw, { ...options, scale: options.scale ?? texScale }));

  // Soft baked radial contact shadow
  const contactShadowTex = makeTex(
    128,
    128,
    (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(12, 6, 4, 0.72)');
      g.addColorStop(0.55, 'rgba(12, 6, 4, 0.34)');
      g.addColorStop(1, 'rgba(12, 6, 4, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    { srgb: true, wrap: THREE.ClampToEdgeWrapping, mipmaps: false },
  );

  // Smooth gradient light-cone texture for overhead pendant lamps
  const lightConeTex = regTex(
    makeCanvasTexture(
      64,
      256,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255, 224, 160, 0.32)');
        g.addColorStop(0.28, 'rgba(255, 212, 136, 0.14)');
        g.addColorStop(0.75, 'rgba(255, 198, 112, 0.04)');
        g.addColorStop(1, 'rgba(255, 198, 112, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, mipmaps: false },
    ),
  );

  // Delicate cream lace doily (lit standard material so it falls into shadow away from lamps!)
  const laceDoilyTex = regTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const cy = h / 2;
        ctx.fillStyle = '#F7EFE0';
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 204, cy + Math.sin(a) * 204, 34, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 204, 0, Math.PI * 2);
        ctx.fill();
        // Eyelet lace cutouts
        ctx.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 198, cy + Math.sin(a) * 198, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a + Math.PI / 24) * 168, cy + Math.sin(a + Math.PI / 24) * 168, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(202, 166, 114, 0.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 152, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(202, 166, 114, 0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 128, 0, Math.PI * 2);
        ctx.stroke();
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: maxAniso, scale: texScale },
    ),
  );

  // Glossy strawberry mirror-glaze cake top with swirl sheen & sprinkles
  const cakeTopTex = regTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        const cx = w / 2;
        const cy = h / 2;
        const g = ctx.createRadialGradient(w * 0.42, h * 0.36, 18, cx, cy, w * 0.52);
        g.addColorStop(0, '#FFC5D6');
        g.addColorStop(0.55, '#F983A6');
        g.addColorStop(1, '#DC587E');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Subtle marbled strawberry glaze swirl
        ctx.strokeStyle = 'rgba(255, 224, 236, 0.28)';
        ctx.lineWidth = 14;
        ctx.beginPath();
        for (let t = 0; t < Math.PI * 6; t += 0.1) {
          const r = t * 11;
          const x = cx + Math.cos(t) * r;
          const y = cy + Math.sin(t) * r;
          if (t === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Micro sugar shimmer speckles
        for (let i = 0; i < 160; i++) {
          const a = i * 2.39996;
          const d = 22 + ((i * 7) % 210);
          ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(255,235,175,0.38)';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.8 + (i % 2), 0, Math.PI * 2);
          ctx.fill();
        }

        // Crisp colorful patisserie sprinkles
        const cols = ['#FFE059', '#5AC2EE', '#7AD472', '#FFFFFF', '#FF4F81', '#B987F5'];
        for (let i = 0; i < 52; i++) {
          const angle = i * 2.39996 + 0.25;
          const dist = 34 + (i % 9) * 20;
          const sx = cx + Math.cos(angle) * dist;
          const sy = cy + Math.sin(angle) * dist;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(angle + 0.6);
          ctx.fillStyle = cols[i % cols.length];
          ctx.beginPath();
          ctx.roundRect(-10, -3.5, 20, 7, 3.5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.fillRect(-6, -2.2, 12, 1.8);
          ctx.restore();
        }
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: maxAniso, scale: texScale },
    ),
  );

  // Fluted buttercream side texture + bump map (richer patisserie depth & pearl sheen)
  const cakeSideTex = regTex(
    makeCanvasTexture(
      512,
      256,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#FFB9CE');
        g.addColorStop(0.42, '#EE7299');
        g.addColorStop(0.78, '#D25279');
        g.addColorStop(1, '#A9385B');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Soft vertical buttercream ribbon flutes
        const flutes = 24;
        const fw = w / flutes;
        for (let i = 0; i < flutes; i++) {
          const fg = ctx.createLinearGradient(i * fw, 0, (i + 1) * fw, 0);
          fg.addColorStop(0, 'rgba(110, 22, 52, 0.19)');
          fg.addColorStop(0.44, 'rgba(255, 240, 246, 0.28)');
          fg.addColorStop(1, 'rgba(110, 22, 52, 0.16)');
          ctx.fillStyle = fg;
          ctx.fillRect(i * fw, 0, fw, h);
        }

        // Cream piping wave & double shimmer highlight
        ctx.strokeStyle = 'rgba(155, 58, 86, 0.25)';
        ctx.lineWidth = 14;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const y = h * 0.56 + Math.sin((x / w) * Math.PI * 10) * 16 + 4;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 249, 236, 0.95)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const y = h * 0.56 + Math.sin((x / w) * Math.PI * 10) * 16;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Pearlescent beaded base border with specular dot
        for (let i = 0; i < 20; i++) {
          const px = ((i + 0.5) / 20) * w;
          ctx.fillStyle = 'rgba(120, 35, 60, 0.2)';
          ctx.beginPath();
          ctx.arc(px, h - 15, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFF7E8';
          ctx.beginPath();
          ctx.arc(px, h - 18, 8.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.beginPath();
          ctx.arc(px - 2.5, h - 21, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      { repeatX: 2, srgb: true, anisotropy: maxAniso, scale: texScale },
    ),
  );

  const cakeSideBumpTex = lowSpec
    ? null
    : regTex(
        makeCanvasTexture(
          256,
          128,
          (ctx, w, h) => {
            ctx.fillStyle = '#707070';
            ctx.fillRect(0, 0, w, h);
            const flutes = 24;
            const fw = w / flutes;
            for (let i = 0; i < flutes; i++) {
              const fg = ctx.createLinearGradient(i * fw, 0, (i + 1) * fw, 0);
              fg.addColorStop(0, '#323232');
              fg.addColorStop(0.5, '#DFDFDF');
              fg.addColorStop(1, '#323232');
              ctx.fillStyle = fg;
              ctx.fillRect(i * fw, 0, fw, h);
            }
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 6;
            ctx.beginPath();
            for (let x = 0; x <= w; x += 4) {
              const y = h * 0.56 + Math.sin((x / w) * Math.PI * 10) * 8;
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          },
          { repeatX: 2, srgb: false },
        ),
      );

  // Tactile layered vanilla sponge + whipped cream + ruby raspberry jam filling
  const spongeTex = makeTex(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#F3C982';
      ctx.fillRect(0, 0, w, h);
      const topShade = ctx.createLinearGradient(0, 0, 0, 56);
      topShade.addColorStop(0, 'rgba(150, 82, 22, 0.48)');
      topShade.addColorStop(1, 'rgba(150, 82, 22, 0)');
      ctx.fillStyle = topShade;
      ctx.fillRect(0, 0, w, 56);
      const botShade = ctx.createLinearGradient(0, h - 46, 0, h);
      botShade.addColorStop(0, 'rgba(150, 82, 22, 0)');
      botShade.addColorStop(1, 'rgba(142, 76, 18, 0.42)');
      ctx.fillStyle = botShade;
      ctx.fillRect(0, h - 46, w, 46);

      for (let i = 0; i < 460; i++) {
        const x = (i * 73) % w;
        const y = (i * 41) % h;
        const r = 1.6 + (i % 4) * 1.1;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(152, 90, 28, 0.48)' : 'rgba(255, 242, 206, 0.44)';
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.25, r * 0.85, (i % 5) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#FFF6E4';
      ctx.fillRect(0, h * 0.36, w, h * 0.14);
      const jamG = ctx.createLinearGradient(0, h * 0.49, 0, h * 0.59);
      jamG.addColorStop(0, '#E83A63');
      jamG.addColorStop(0.5, '#C81E49');
      jamG.addColorStop(1, '#981134');
      ctx.fillStyle = jamG;
      ctx.fillRect(0, h * 0.49, w, h * 0.1);
      ctx.fillStyle = 'rgba(255, 210, 222, 0.42)';
      ctx.fillRect(0, h * 0.5, w, 3);
      ctx.fillStyle = '#FFF3DA';
      ctx.fillRect(0, h - 22, w, 22);
    },
    { repeatX: 2, srgb: true, anisotropy: maxAniso },
  );

  const spongeBumpTex = lowSpec
    ? null
    : regTex(
        makeCanvasTexture(
          256,
          128,
          (ctx, w, h) => {
            ctx.fillStyle = '#B8B8B8';
            ctx.fillRect(0, 0, w, h);
            for (let i = 0; i < 360; i++) {
              const x = (i * 59) % w;
              const y = (i * 37) % h;
              const r = 1.2 + (i % 3) * 0.9;
              ctx.fillStyle = i % 2 === 0 ? '#3C3C3C' : '#6E6E6E';
              ctx.beginPath();
              ctx.arc(x, y, r, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = '#ECECEC';
            ctx.fillRect(0, h * 0.36, w, h * 0.14);
          },
          { repeatX: 2, srgb: false },
        ),
      );

  // Realistic glossy seed-speckled strawberry texture with dimpled achenes
  const berryTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#FF5766');
        g.addColorStop(0.5, '#D81932');
        g.addColorStop(1, '#8D0A1F');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        for (let row = 0; row < 8; row++) {
          for (let col = 0; col < 10; col++) {
            const x = ((col + (row % 2) * 0.5) / 10) * w;
            const y = 26 + row * 26;
            ctx.fillStyle = 'rgba(105, 8, 22, 0.42)';
            ctx.beginPath();
            ctx.ellipse(x, y + 1.5, 3.3, 5.2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 228, 132, 0.92)';
            ctx.beginPath();
            ctx.ellipse(x, y, 2.0, 4.0, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
      { srgb: true, anisotropy: maxAniso, scale: texScale },
    ),
  );

  // Golden cake crumbs decal revealed after taking bites
  const crumbTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        for (let i = 0; i < 65; i++) {
          const a = i * 2.39996;
          const r = 18 + (i % 9) * 10;
          const x = w / 2 + Math.cos(a) * r;
          const y = h / 2 + Math.sin(a) * r;
          ctx.fillStyle = i % 3 === 0 ? '#F994B2' : i % 2 === 0 ? '#E8B86D' : '#FFF4DE';
          ctx.beginPath();
          ctx.arc(x, y, 2.5 + (i % 4) * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, mipmaps: false, scale: texScale },
    ),
  );

  // Charred blast soot decal revealed after bomb explodes
  const sootTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 12, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(24, 18, 16, 0.92)');
        g.addColorStop(0.55, 'rgba(42, 32, 28, 0.65)');
        g.addColorStop(0.8, 'rgba(255, 192, 212, 0.3)');
        g.addColorStop(1, 'rgba(24, 18, 16, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, mipmaps: false, scale: texScale },
    ),
  );

  // Tailored double-breasted chef jacket herringbone-linen texture
  const jacketTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#FFFDF9');
        bg.addColorStop(0.55, '#F9F3EA');
        bg.addColorStop(1, '#EDE4D6');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        // Fine diagonal woven cotton-twill texture
        ctx.strokeStyle = 'rgba(175, 152, 128, 0.09)';
        ctx.lineWidth = 1;
        for (let i = -h; i < w + h; i += 6) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + h * 0.45, h);
          ctx.stroke();
        }
        // Crisp double-breasted placket seam + faint stitch dashes
        ctx.strokeStyle = 'rgba(182, 162, 140, 0.58)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(w / 2, 0);
        ctx.lineTo(w / 2, h);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(205, 188, 168, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(w / 2 - 12, 0);
        ctx.lineTo(w / 2 - 12, h);
        ctx.moveTo(w / 2 + 12, 0);
        ctx.lineTo(w / 2 + 12, h);
        ctx.stroke();
        ctx.setLineDash([]);
        // Soft vertical fabric fold shading
        const fold = ctx.createLinearGradient(0, 0, w, 0);
        fold.addColorStop(0, 'rgba(120, 95, 72, 0.09)');
        fold.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
        fold.addColorStop(1, 'rgba(120, 95, 72, 0.09)');
        ctx.fillStyle = fold;
        ctx.fillRect(0, 0, w, h);
      },
      { srgb: true, anisotropy: maxAniso, scale: texScale },
    ),
  );

  // Woven apron canvas texture with double-stitch hem, pocket & subtle gold whisk emblem
  const apronTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        // Canvas weave
        ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.5);
        for (let x = 0; x < w; x += 5) ctx.fillRect(x, 0, 1, h);
        // Subtle vertical drape shading
        const drape = ctx.createLinearGradient(0, 0, w, 0);
        drape.addColorStop(0, 'rgba(0, 0, 0, 0.14)');
        drape.addColorStop(0.28, 'rgba(255, 255, 255, 0.06)');
        drape.addColorStop(0.72, 'rgba(255, 255, 255, 0.05)');
        drape.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
        ctx.fillStyle = drape;
        ctx.fillRect(0, 0, w, h);
        // Contrast double-stitched tailor border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 7]);
        ctx.strokeRect(12, 12, w - 24, h - 24);
        ctx.strokeStyle = 'rgba(255, 224, 152, 0.72)';
        ctx.lineWidth = 2;
        ctx.strokeRect(20, 20, w - 40, h - 40);
        // Front pocket outline with dark inner crease
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.fillRect(54, 128, w - 108, 12);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 5]);
        ctx.strokeRect(54, 130, w - 108, 86);
        ctx.setLineDash([]);
        // Tiny embroidered gold star crest above pocket
        ctx.fillStyle = 'rgba(255, 232, 160, 0.85)';
        ctx.beginPath();
        ctx.arc(w / 2, 76, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.beginPath();
        ctx.arc(w / 2, 76, 5, 0, Math.PI * 2);
        ctx.fill();
      },
      { srgb: true, anisotropy: maxAniso, scale: texScale },
    ),
  );

  // Pleated satin chef toque headband texture with twin antique-gold embroidery stripes
  const hatBandTex = regTex(
    makeCanvasTexture(
      256,
      64,
      (ctx, w, h) => {
        ctx.fillStyle = '#FDF9F2';
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 10) {
          const pg = ctx.createLinearGradient(x, 0, x + 10, 0);
          pg.addColorStop(0, 'rgba(155, 138, 118, 0.22)');
          pg.addColorStop(0.5, 'rgba(255, 255, 255, 0.15)');
          pg.addColorStop(1, 'rgba(155, 138, 118, 0.18)');
          ctx.fillStyle = pg;
          ctx.fillRect(x, 0, 10, h);
        }
        ctx.fillStyle = '#E0AE4C';
        ctx.fillRect(0, h - 14, w, 6);
        ctx.fillStyle = '#B8842B';
        ctx.fillRect(0, h - 6, w, 2);
      },
      { repeatX: 2, srgb: true, anisotropy: maxAniso, scale: texScale },
    ),
  );

  // Tufted velvet diamond-quilt texture for café chair cushions
  const cushionTex = regTex(
    makeCanvasTexture(
      128,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = '#F5EFE6';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.lineWidth = 2.5;
        const step = 32;
        for (let i = -h; i < w + h; i += step) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + h, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(i + h, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
        }
        // Subtle velvet button dimples at intersections
        for (let y = 0; y <= h; y += step) {
          for (let x = 0; x <= w; x += step) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.beginPath();
            ctx.arc(x, y, 3.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.beginPath();
            ctx.arc(x + 1.5, y + 1.5, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
      { repeatX: 2, repeatY: 2, srgb: true, mipmaps: false },
    ),
  );

  // Satin dark-walnut woodgrain texture for bentwood bistro chairs
  const chairWoodTex = regTex(
    makeCanvasTexture(
      256,
      128,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#7B4A2A');
        g.addColorStop(0.5, '#63391E');
        g.addColorStop(1, '#522E17');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 64; i++) {
          const y = (i / 64) * h;
          ctx.strokeStyle =
            i % 3 === 0 ? 'rgba(32, 14, 5, 0.22)' : 'rgba(195, 142, 92, 0.12)';
          ctx.lineWidth = 1.2 + (i % 2) * 0.8;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 16) {
            const wy = y + Math.sin(x * 0.045 + i * 0.8) * 2.2;
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
          }
          ctx.stroke();
        }
      },
      { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso, scale: texScale },
    ),
  );

  const segHi = lowSpec ? 20 : 28;
  const segMed = lowSpec ? 16 : 24;
  const segTube = lowSpec ? 18 : 28;
  const segSm = lowSpec ? 8 : 10;

  // Elegant fluted porcelain pedestal cake stand profile
  const standProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.105, 0.0),
    new THREE.Vector2(0.102, 0.012),
    new THREE.Vector2(0.072, 0.022),
    new THREE.Vector2(0.036, 0.044),
    new THREE.Vector2(0.048, 0.056),
    new THREE.Vector2(0.032, 0.068),
    new THREE.Vector2(0.036, 0.082),
    new THREE.Vector2(0.07, 0.091),
    new THREE.Vector2(0.172, 0.096),
    new THREE.Vector2(0.184, 0.11),
    new THREE.Vector2(0.166, 0.113),
    new THREE.Vector2(0.0, 0.105),
  ];
  const cakeStandGeo = regGeo(new THREE.LatheGeometry(standProfile, segHi));
  const goldTrimRingGeo = regGeo(new THREE.TorusGeometry(0.18, 0.0055, lowSpec ? 6 : 8, segHi));

  // Teardrop frosting drip profile
  const dripProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.015, 0.006),
    new THREE.Vector2(0.019, 0.02),
    new THREE.Vector2(0.014, 0.04),
    new THREE.Vector2(0.018, 0.06),
    new THREE.Vector2(0.0, 0.062),
  ];
  const dripGeo = new THREE.LatheGeometry(dripProfile, segSm);

  // Piped whipped-cream swirl rosette profile
  const rosetteProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.029, 0.0),
    new THREE.Vector2(0.027, 0.012),
    new THREE.Vector2(0.019, 0.022),
    new THREE.Vector2(0.013, 0.033),
    new THREE.Vector2(0.004, 0.044),
    new THREE.Vector2(0.0, 0.048),
  ];
  const rosetteGeo = new THREE.LatheGeometry(rosetteProfile, segSm);

  // Plump sculpted strawberry profile
  const berryProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.016, 0.003),
    new THREE.Vector2(0.026, 0.016),
    new THREE.Vector2(0.024, 0.032),
    new THREE.Vector2(0.014, 0.048),
    new THREE.Vector2(0.0, 0.056),
  ];
  const berryGeo = new THREE.LatheGeometry(berryProfile, lowSpec ? 9 : 12);

  // Curved braided bomb fuse
  const fuseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.005, 0.026, 0.004),
    new THREE.Vector3(0.022, 0.052, -0.004),
    new THREE.Vector3(0.014, 0.078, 0.002),
  ]);
  const fuseGeo = regGeo(
    new THREE.TubeGeometry(fuseCurve, lowSpec ? 8 : 12, 0.0065, lowSpec ? 5 : 7, false),
  );

  // Shared materials — matte materials become MeshLambertMaterial on lowSpec (4x cheaper fragments!)
  // while glossy glazes, porcelain, and metals stay MeshStandardMaterial for appetizing highlights.
  const cakeStandMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.14, metalness: 0.12 }),
  );
  const goldMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xe5b856, roughness: 0.2, metalness: 0.92 }),
  );
  const cakePinkMat = regMat(
    lowSpec
      ? new THREE.MeshStandardMaterial({
          map: cakeSideTex,
          roughness: 0.32,
          metalness: 0.04,
        })
      : new THREE.MeshPhysicalMaterial({
          map: cakeSideTex,
          bumpMap: cakeSideBumpTex,
          bumpScale: 0.008,
          roughness: 0.36,
          metalness: 0.02,
          clearcoat: 0.35,
          clearcoatRoughness: 0.3,
        }),
  );
  const cakeSpongeMat = regMat(
    lowSpec
      ? makeMat({ map: spongeTex }, true)
      : new THREE.MeshStandardMaterial({
          map: spongeTex,
          bumpMap: spongeBumpTex,
          bumpScale: 0.012,
          roughness: 0.88,
          metalness: 0.0,
        }),
  );
  const cakeIcingMat = regMat(
    lowSpec
      ? new THREE.MeshStandardMaterial({
          map: cakeTopTex,
          roughness: 0.18,
          metalness: 0.06,
        })
      : new THREE.MeshPhysicalMaterial({
          map: cakeTopTex,
          roughness: 0.22,
          metalness: 0.02,
          clearcoat: 0.92,
          clearcoatRoughness: 0.14,
        }),
  );
  const berryMat = regMat(
    lowSpec
      ? new THREE.MeshStandardMaterial({
          map: berryTex,
          roughness: 0.22,
          metalness: 0.05,
        })
      : new THREE.MeshPhysicalMaterial({
          map: berryTex,
          roughness: 0.28,
          metalness: 0.02,
          clearcoat: 0.72,
          clearcoatRoughness: 0.2,
        }),
  );
  const leafMat = regMat(
    makeMat({ color: 0x3b8a28, roughness: 0.65, metalness: 0.0 }, lowSpec),
  );
  const chocolateMat = regMat(
    makeMat({ color: 0x4b2a19, roughness: 0.34, metalness: 0.06 }, lowSpec),
  );
  const chocolateGlazeMat = regMat(
    lowSpec
      ? new THREE.MeshStandardMaterial({
          color: 0x3b1d10,
          roughness: 0.14,
          metalness: 0.08,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x3b1d10,
          roughness: 0.16,
          metalness: 0.05,
          clearcoat: 0.95,
          clearcoatRoughness: 0.12,
        }),
  );
  const blueberryMat = regMat(
    lowSpec
      ? new THREE.MeshStandardMaterial({
          color: 0x2a3268,
          roughness: 0.26,
          metalness: 0.06,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x2a3268,
          roughness: 0.32,
          metalness: 0.04,
          clearcoat: 0.65,
          clearcoatRoughness: 0.24,
        }),
  );
  const whiteChocMat = regMat(
    makeMat({ color: 0xfff3dc, roughness: 0.28, metalness: 0.04 }, lowSpec),
  );
  const fuseMat = regMat(
    makeMat({ color: 0x8f6239, roughness: 0.92, metalness: 0.0 }, lowSpec),
  );
  const sparkMat = regMat(new THREE.MeshBasicMaterial({ color: 0xfff099 }));
  const sparkHaloMat = regMat(
    new THREE.MeshBasicMaterial({
      color: 0xffa834,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const creamRosetteMat = regMat(
    makeMat({ color: 0xfff7ea, roughness: 0.58, metalness: 0.0 }, lowSpec),
  );
  const shadowDiskMat = regMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const doilyMat = regMat(
    makeMat(
      {
        map: laceDoilyTex,
        transparent: true,
        alphaTest: 0.15,
        roughness: 0.94,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      },
      lowSpec,
    ),
  );
  const crumbMat = regMat(
    makeMat(
      {
        map: crumbTex,
        transparent: true,
        depthWrite: false,
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      },
      lowSpec,
    ),
  );
  const sootMat = regMat(
    makeMat(
      {
        map: sootTex,
        transparent: true,
        depthWrite: false,
        roughness: 0.98,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      },
      lowSpec,
    ),
  );
  const glowRingMat = regMat(
    new THREE.MeshBasicMaterial({ color: 0xffcf45, transparent: true, opacity: 0.9 }),
  );

  // Shared chef & furniture materials (satin walnut bentwood chairs)
  const chairWoodMat = regMat(
    makeMat({ map: chairWoodTex, roughness: 0.44, metalness: 0.06 }, lowSpec),
  );
  const jacketMat = regMat(
    makeMat({ map: jacketTex, roughness: 0.78, metalness: 0.0 }, lowSpec),
  );
  const skinMat = regMat(
    makeMat({ color: 0xf6cdb0, roughness: 0.62, metalness: 0.0 }, lowSpec),
  );
  const eyeMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x1e1109, roughness: 0.14, metalness: 0.05 }),
  );
  const shineMat = regMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const blushMat = regMat(
    new THREE.MeshBasicMaterial({ color: 0xee858d, transparent: true, opacity: 0.62 }),
  );
  const pearlButtonMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xffe49c, roughness: 0.25, metalness: 0.72 }),
  );
  const spoonWoodMat = regMat(
    makeMat({ color: 0xc28b52, roughness: 0.66, metalness: 0.0 }, lowSpec),
  );

  // Shared grand centerpiece dome pendant lamp assets (SINGLE big lamp centered above the table)
  const lampShadeProfile = [
    new THREE.Vector2(0.06, 0.34),
    new THREE.Vector2(0.14, 0.32),
    new THREE.Vector2(0.28, 0.25),
    new THREE.Vector2(0.42, 0.16),
    new THREE.Vector2(0.54, 0.06),
    new THREE.Vector2(0.58, 0.0),
  ];
  const lampShadeGeo = regGeo(new THREE.LatheGeometry(lampShadeProfile, lowSpec ? 22 : 32));
  const lampCapGeo = regGeo(new THREE.CylinderGeometry(0.075, 0.115, 0.12, lowSpec ? 12 : 18));
  const lampRimGeo = regGeo(new THREE.TorusGeometry(0.578, 0.017, lowSpec ? 7 : 10, lowSpec ? 24 : 36));
  const lampCordGeo = regGeo(new THREE.CylinderGeometry(0.018, 0.018, 1.32, 8));
  const lampBulbGeo = regGeo(new THREE.SphereGeometry(0.108, lowSpec ? 10 : 14, lowSpec ? 8 : 12));
  const lampConeGeo = regGeo(new THREE.ConeGeometry(2.55, 2.75, lowSpec ? 18 : 28, 1, true));

  const lampShadeOuterMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x241c19,
      roughness: 0.3,
      metalness: 0.68,
      side: THREE.FrontSide,
    }),
  );
  const lampShadeInnerMat = regMat(
    makeMat(
      {
        color: 0xfff0c8,
        emissive: 0xffc666,
        emissiveIntensity: 1.05,
        roughness: 0.36,
        side: THREE.BackSide,
      },
      lowSpec,
    ),
  );
  const lampCordMat = regMat(
    makeMat({ color: 0x1a1310, roughness: 0.88 }, lowSpec),
  );
  const lampBulbMat = regMat(new THREE.MeshBasicMaterial({ color: 0xfff4cc }));
  const lampConeMat = regMat(
    new THREE.MeshBasicMaterial({
      map: lightConeTex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );

  // =========================================================================
  // PRE-MERGED CAKE BODY GEOMETRIES (~98 draw calls -> ~14 per cake!)
  // =========================================================================
  const lowerCakeBase = new THREE.CylinderGeometry(0.136, 0.138, 0.062, segMed);
  const midCakeBase = new THREE.CylinderGeometry(0.135, 0.135, 0.052, segMed);
  const topIcingBase = new THREE.CylinderGeometry(0.141, 0.137, 0.032, segMed);
  const pipingRimBase = new THREE.TorusGeometry(0.134, 0.011, lowSpec ? 6 : 8, segTube);
  const leafBase = new THREE.ConeGeometry(0.016, 0.012, 5);
  const waferBase = new THREE.CylinderGeometry(0.009, 0.009, 0.072, lowSpec ? 6 : 8);
  const pearlBase = new THREE.SphereGeometry(0.0085, 6, 5);
  const grommetBase = new THREE.CylinderGeometry(0.02, 0.024, 0.018, lowSpec ? 8 : 12);

  const cakePinkParts: THREE.BufferGeometry[] = [bakeGeo(lowerCakeBase, [0, 0.031, 0])];
  const cakeChocGlazeParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const useChoc = i % 3 === 1;
    const len = i % 3 === 0 ? 1.48 : i % 2 === 0 ? 1.08 : 0.76;
    const g = bakeGeo(
      dripGeo,
      [Math.cos(a) * 0.137, 0.134 - len * 0.056, Math.sin(a) * 0.137],
      undefined,
      [useChoc ? 0.8 : 0.98, len, 0.78],
    );
    if (useChoc) cakeChocGlazeParts.push(g);
    else cakePinkParts.push(g);
  }
  const cakePinkMergedGeo = regGeo(safeMergeGeometries(cakePinkParts, true));
  cakePinkParts.forEach((g) => g.dispose());
  const cakeChocGlazeMergedGeo = regGeo(safeMergeGeometries(cakeChocGlazeParts, false));
  cakeChocGlazeParts.forEach((g) => g.dispose());

  const cakeSpongeBakedGeo = regGeo(bakeGeo(midCakeBase, [0, 0.088, 0]));
  const cakeIcingBakedGeo = regGeo(bakeGeo(topIcingBase, [0, 0.128, 0]));

  const creamParts: THREE.BufferGeometry[] = [
    bakeGeo(pipingRimBase, [0, 0.062, 0], [Math.PI / 2, 0, 0], [0.99, 0.99, 0.75]),
    bakeGeo(pipingRimBase, [0, 0.143, 0], [Math.PI / 2, 0, 0]),
    bakeGeo(rosetteGeo, [0, 0.142, 0], undefined, [1.22, 0.72, 1.22]),
  ];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    creamParts.push(
      bakeGeo(pearlBase, [Math.cos(a) * 0.135, 0.146, Math.sin(a) * 0.135], undefined, [1.82, 1.42, 1.82]),
    );
  }
  const berryParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const blueberryParts: THREE.BufferGeometry[] = [];
  const berryTmpObj = new THREE.Object3D();

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rx = Math.cos(a) * 0.092;
    const rz = Math.sin(a) * 0.092;
    creamParts.push(bakeGeo(rosetteGeo, [rx, 0.143, rz], undefined, [1.08, 1.08, 1.08]));

    berryTmpObj.position.set(rx, 0.166, rz);
    berryTmpObj.rotation.set(0, a, (i % 2 === 0 ? 1 : -1) * 0.18);
    berryTmpObj.updateMatrix();
    berryParts.push(bakeGeo(berryGeo, undefined, undefined, [1.08, 1.08, 1.08], berryTmpObj.matrix));

    for (let l = 0; l < 5; l++) {
      const la = (l / 5) * Math.PI * 2;
      leafParts.push(
        bakeGeo(
          leafBase,
          [Math.cos(la) * 0.015, 0.005, Math.sin(la) * 0.015],
          [Math.PI * 0.45, -la + Math.PI / 2, 0],
          [0.55, 1.45, 0.25],
          berryTmpObj.matrix,
        ),
      );
    }

    const ba = a + Math.PI / 6;
    blueberryParts.push(
      bakeGeo(pearlBase, [Math.cos(ba) * 0.106, 0.151, Math.sin(ba) * 0.106], undefined, [2.15, 1.75, 2.15]),
    );
  }
  const cakeCreamMergedGeo = regGeo(safeMergeGeometries(creamParts, false));
  creamParts.forEach((g) => g.dispose());
  const cakeBerriesMergedGeo = regGeo(safeMergeGeometries(berryParts, true));
  berryParts.forEach((g) => g.dispose());
  const cakeLeavesMergedGeo = regGeo(safeMergeGeometries(leafParts, false));
  leafParts.forEach((g) => g.dispose());
  const cakeBlueberryMergedGeo = regGeo(safeMergeGeometries(blueberryParts, false));
  blueberryParts.forEach((g) => g.dispose());

  const goldBodyParts: THREE.BufferGeometry[] = [
    bakeGeo(pearlBase, [0, 0.088, 0.143], undefined, [1.2, 1.2, 0.65]),
    bakeGeo(grommetBase, [0, 0.158, 0]),
  ];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    goldBodyParts.push(
      bakeGeo(pearlBase, [Math.cos(a) * 0.142, 0.009, Math.sin(a) * 0.142], undefined, [1.08, 1.08, 1.08]),
    );
  }
  const cakeGoldBodyMergedGeo = regGeo(safeMergeGeometries(goldBodyParts, false));
  goldBodyParts.forEach((g) => g.dispose());

  const waferParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    waferParts.push(
      bakeGeo(waferBase, [Math.cos(a) * 0.068, 0.182, Math.sin(a) * 0.068], [0.46, a, 0.36]),
    );
  }
  const cakeWafersMergedGeo = regGeo(safeMergeGeometries(waferParts, false));
  waferParts.forEach((g) => g.dispose());
  const cakePlaqueBakedGeo = regGeo(bakeGeo(pearlBase, [0, 0.088, 0.138], undefined, [3.2, 2.2, 0.55]));

  // Dispose temporary cake construction geometries
  lowerCakeBase.dispose();
  midCakeBase.dispose();
  topIcingBase.dispose();
  pipingRimBase.dispose();
  dripGeo.dispose();
  rosetteGeo.dispose();
  berryGeo.dispose();
  leafBase.dispose();
  waferBase.dispose();
  pearlBase.dispose();
  grommetBase.dispose();

  const sparkGeo = regGeo(new THREE.OctahedronGeometry(0.02, 0));
  const sparkHaloGeo = regGeo(new THREE.SphereGeometry(0.042, 8, 6));
  const shadowDiskGeo = regGeo(new THREE.PlaneGeometry(0.46, 0.46));
  const doilyGeo = regGeo(new THREE.PlaneGeometry(0.48, 0.48));
  const crumbGeo = regGeo(new THREE.PlaneGeometry(0.32, 0.32));
  const glowRingGeo = regGeo(new THREE.TorusGeometry(0.215, 0.014, lowSpec ? 6 : 8, segHi));
  const hitProxyGeo = regGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.38, 12));

  // =========================================================================
  // PRE-MERGED CHAIR & CHEF CHARACTER GEOMETRIES (22->3 chair, ~85->~19 chef!)
  // =========================================================================
  const chairLegProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.014, 0),
    new THREE.Vector2(0.016, 0.06),
    new THREE.Vector2(0.023, 0.19),
    new THREE.Vector2(0.018, 0.33),
    new THREE.Vector2(0.026, 0.45),
    new THREE.Vector2(0, 0.45),
  ];
  const cLegGeo = new THREE.LatheGeometry(chairLegProfile, lowSpec ? 8 : 10);
  const cFerruleGeo = new THREE.CylinderGeometry(0.016, 0.014, 0.055, lowSpec ? 6 : 8);
  const cStretcherGeo = new THREE.TorusGeometry(0.242, 0.008, 6, lowSpec ? 16 : 22);
  const cSeatGeo = new THREE.CylinderGeometry(0.258, 0.242, 0.058, lowSpec ? 16 : 22);
  const cSeatRimGeo = new THREE.TorusGeometry(0.256, 0.014, lowSpec ? 6 : 8, lowSpec ? 18 : 24);
  const cCushionBaseGeo = new THREE.CylinderGeometry(0.224, 0.23, 0.05, lowSpec ? 16 : 22);
  const cPipingGeo = new THREE.TorusGeometry(0.224, 0.006, 6, lowSpec ? 18 : 24);
  const cArchGeo = new THREE.TorusGeometry(0.225, 0.025, lowSpec ? 6 : 8, lowSpec ? 16 : 24, Math.PI);
  const cMedallionGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const cSpindleGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 7);
  const cPostGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.28, lowSpec ? 6 : 8);

  const legCoords: [number, number][] = [
    [-0.195, -0.185],
    [0.195, -0.185],
    [-0.195, 0.175],
    [0.195, 0.175],
  ];
  const chairWoodParts: THREE.BufferGeometry[] = [
    bakeGeo(cSeatGeo, [0, 0.455, 0]),
    bakeGeo(cSeatRimGeo, [0, 0.468, 0], [Math.PI / 2, 0, 0]),
    bakeGeo(cArchGeo, [0, 0.72, -0.2]),
    bakeGeo(cPostGeo, [-0.225, 0.59, -0.2]),
    bakeGeo(cPostGeo, [0.225, 0.59, -0.2]),
  ];
  const chairGoldParts: THREE.BufferGeometry[] = [
    bakeGeo(cStretcherGeo, [0, 0.165, -0.005], [Math.PI / 2, 0, 0]),
    bakeGeo(cPipingGeo, [0, 0.519, 0.004], [Math.PI / 2, 0, 0]),
    bakeGeo(cMedallionGeo, [0, 0.945, -0.2]),
  ];
  legCoords.forEach(([lx, lz]) => {
    chairWoodParts.push(bakeGeo(cLegGeo, [lx, 0, lz]));
    chairGoldParts.push(bakeGeo(cFerruleGeo, [lx, 0.0275, lz]));
  });
  [-0.16, -0.08, 0, 0.08, 0.16].forEach((sx) => {
    const topY = 0.72 + Math.sqrt(Math.max(0, 0.225 * 0.225 - sx * sx)) - 0.01;
    const h = topY - 0.48;
    chairWoodParts.push(bakeGeo(cSpindleGeo, [sx, 0.48 + h * 0.5, -0.2], undefined, [1, h, 1]));
  });
  const chairWoodMergedGeo = regGeo(safeMergeGeometries(chairWoodParts, true));
  chairWoodParts.forEach((g) => g.dispose());
  const chairGoldMergedGeo = regGeo(safeMergeGeometries(chairGoldParts, false));
  chairGoldParts.forEach((g) => g.dispose());
  const chairCushionGeo = regGeo(bakeGeo(cCushionBaseGeo, [0, 0.498, 0.004]));

  cLegGeo.dispose();
  cFerruleGeo.dispose();
  cStretcherGeo.dispose();
  cSeatGeo.dispose();
  cSeatRimGeo.dispose();
  cCushionBaseGeo.dispose();
  cPipingGeo.dispose();
  cArchGeo.dispose();
  cMedallionGeo.dispose();
  cSpindleGeo.dispose();
  cPostGeo.dispose();

  // Chef torso + collar
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.246, 0.0),
    new THREE.Vector2(0.248, 0.11),
    new THREE.Vector2(0.214, 0.26),
    new THREE.Vector2(0.232, 0.39),
    new THREE.Vector2(0.188, 0.475),
    new THREE.Vector2(0.095, 0.512),
    new THREE.Vector2(0.0, 0.512),
  ];
  const rawTorso = new THREE.LatheGeometry(torsoProfile, lowSpec ? 16 : 24);
  const rawCollar = new THREE.TorusGeometry(0.118, 0.024, lowSpec ? 6 : 8, lowSpec ? 16 : 20);
  const chefTorsoCollarGeo = regGeo(
    safeMergeGeometries([rawTorso, bakeGeo(rawCollar, [0, 0.485, 0.01], [Math.PI / 2, 0, 0])], true),
  );
  rawTorso.dispose();
  rawCollar.dispose();

  // Chef scarf
  const rScarf = new THREE.TorusGeometry(0.114, 0.022, lowSpec ? 6 : 8, lowSpec ? 14 : 20);
  const rKnot = new THREE.SphereGeometry(0.028, 8, 6);
  const rTailL = new THREE.ConeGeometry(0.028, 0.11, 6);
  const rTailR = new THREE.ConeGeometry(0.026, 0.098, 6);
  const chefScarfParts = [
    bakeGeo(rScarf, [0, 0.455, 0.02], [Math.PI / 2, 0, 0]),
    bakeGeo(rKnot, [0, 0.435, 0.132], undefined, [1.1, 0.85, 0.9]),
    bakeGeo(rTailL, [-0.026, 0.388, 0.16], [0.35, 0, 2.75]),
    bakeGeo(rTailR, [0.028, 0.392, 0.16], [0.35, 0, -2.75]),
  ];
  const chefScarfMergedGeo = regGeo(safeMergeGeometries(chefScarfParts, false));
  chefScarfParts.forEach((g) => g.dispose());
  rScarf.dispose();
  rKnot.dispose();
  rTailL.dispose();
  rTailR.dispose();

  // Chef 6 buttons
  const rBtn = new THREE.SphereGeometry(0.0135, 7, 5);
  const btnParts: THREE.BufferGeometry[] = [];
  [0.24, 0.32, 0.4].forEach((by) => {
    [-0.068, 0.068].forEach((bx) => {
      btnParts.push(bakeGeo(rBtn, [bx, by, 0.218]));
    });
  });
  const chefButtonsMergedGeo = regGeo(safeMergeGeometries(btnParts, false));
  btnParts.forEach((g) => g.dispose());
  rBtn.dispose();

  // Chef apron
  const rApron = new THREE.CylinderGeometry(0.242, 0.254, 0.31, lowSpec ? 12 : 16, 1, true, -0.78, 1.56);
  const rWaist = new THREE.TorusGeometry(0.224, 0.02, lowSpec ? 6 : 8, lowSpec ? 16 : 24);
  const rStrap = new THREE.BoxGeometry(0.04, 0.19, 0.032);
  const apronParts = [
    bakeGeo(rApron, [0, 0.15, 0.012]),
    bakeGeo(rWaist, [0, 0.26, 0.012], [Math.PI / 2, 0, 0]),
    bakeGeo(rStrap, [-0.095, 0.39, 0.168], [-0.18, 0, 0]),
    bakeGeo(rStrap, [0.095, 0.39, 0.168], [-0.18, 0, 0]),
  ];
  const chefApronMergedGeo = regGeo(safeMergeGeometries(apronParts, true));
  apronParts.forEach((g) => g.dispose());
  rApron.dispose();
  rWaist.dispose();
  rStrap.dispose();

  // Chef spoon
  const rSpoonH = new THREE.CylinderGeometry(0.0085, 0.007, 0.12, 6);
  const rSpoonB = new THREE.SphereGeometry(0.022, 8, 6);
  const spoonParts = [
    bakeGeo(rSpoonH, [0.085, 0.18, 0.22], [0, 0, -0.25]),
    bakeGeo(rSpoonB, [0.1, 0.24, 0.22], [0, 0, -0.25], [0.9, 1.35, 0.35]),
  ];
  const chefSpoonMergedGeo = regGeo(safeMergeGeometries(spoonParts, false));
  spoonParts.forEach((g) => g.dispose());
  rSpoonH.dispose();
  rSpoonB.dispose();

  // Chef arm upper + forearm + hand (left & right)
  const rShoulderCap = new THREE.SphereGeometry(0.082, lowSpec ? 9 : 12, lowSpec ? 7 : 9);
  const rUpperSleeve = new THREE.CylinderGeometry(0.068, 0.056, 0.19, lowSpec ? 9 : 12);
  const rElbowBall = new THREE.SphereGeometry(0.055, lowSpec ? 8 : 10, lowSpec ? 6 : 8);
  const rForeSleeve = new THREE.CylinderGeometry(0.056, 0.046, 0.165, lowSpec ? 10 : 14);
  const rCuffOuter = new THREE.TorusGeometry(0.049, 0.014, lowSpec ? 6 : 8, lowSpec ? 12 : 16);
  const rCuffTrim = new THREE.TorusGeometry(0.046, 0.006, 6, lowSpec ? 12 : 16);
  const rWrist = new THREE.CylinderGeometry(0.032, 0.036, 0.042, lowSpec ? 8 : 10);
  const rPalm = new THREE.SphereGeometry(0.044, lowSpec ? 8 : 10, lowSpec ? 6 : 8);
  const rThumb = new THREE.CapsuleGeometry(0.0125, 0.028, 3, 6);
  const fingerSpecs: Array<{ x: number; len: number; r: number; yaw: number }> = [
    { x: -0.028, len: 0.042, r: 0.0115, yaw: -0.1 },
    { x: -0.009, len: 0.05, r: 0.012, yaw: -0.03 },
    { x: 0.01, len: 0.047, r: 0.0115, yaw: 0.03 },
    { x: 0.027, len: 0.037, r: 0.0102, yaw: 0.1 },
  ];
  const rFingers = fingerSpecs.map((f) => new THREE.CapsuleGeometry(f.r, f.len * 0.56, 3, 6));

  const buildUpperArmGeo = (side: -1 | 1) => {
    const parts = [
      bakeGeo(rShoulderCap, [side * 0.008, -0.005, 0], undefined, [0.95, 1.05, 0.98]),
      bakeGeo(rUpperSleeve, [side * 0.026, -0.095, 0.01], [-0.06, 0, side * 0.22]),
    ];
    const g = regGeo(safeMergeGeometries(parts, true));
    parts.forEach((p) => p.dispose());
    return g;
  };
  const chefArmUpperGeoL = buildUpperArmGeo(-1);
  const chefArmUpperGeoR = buildUpperArmGeo(1);

  const foreLen = 0.165;
  const foreJacketParts = [
    bakeGeo(rElbowBall),
    bakeGeo(rForeSleeve, [0, 0, foreLen * 0.5], [Math.PI / 2, 0, 0]),
    bakeGeo(rCuffOuter, [0, 0, foreLen - 0.005]),
  ];
  const chefForearmJacketGeo = regGeo(safeMergeGeometries(foreJacketParts, true));
  foreJacketParts.forEach((p) => p.dispose());
  const chefCuffTrimGeo = regGeo(bakeGeo(rCuffTrim, [0, 0, foreLen - 0.022]));

  const buildHandGeo = (side: -1 | 1) => {
    const handRoot = new THREE.Object3D();
    handRoot.position.set(0, -0.002, foreLen + 0.056);
    handRoot.updateMatrix();
    const parts: THREE.BufferGeometry[] = [
      bakeGeo(rWrist, [0, 0, foreLen + 0.012], [Math.PI / 2, 0, 0]),
      bakeGeo(rPalm, undefined, undefined, [1.06, 0.62, 1.05], handRoot.matrix),
      bakeGeo(
        rThumb,
        [side * -0.042, 0.004, 0.016],
        [Math.PI * 0.36, side * 0.72, side * 0.35],
        undefined,
        handRoot.matrix,
      ),
    ];
    fingerSpecs.forEach(({ x, len, yaw }, idx) => {
      parts.push(
        bakeGeo(
          rFingers[idx],
          [side * -x, -0.006, 0.044 + len * 0.18],
          [Math.PI * 0.44, yaw * side, 0],
          undefined,
          handRoot.matrix,
        ),
      );
    });
    const g = regGeo(safeMergeGeometries(parts, false));
    parts.forEach((p) => p.dispose());
    return g;
  };
  const chefHandGeoL = buildHandGeo(-1);
  const chefHandGeoR = buildHandGeo(1);

  rShoulderCap.dispose();
  rUpperSleeve.dispose();
  rElbowBall.dispose();
  rForeSleeve.dispose();
  rCuffOuter.dispose();
  rCuffTrim.dispose();
  rWrist.dispose();
  rPalm.dispose();
  rThumb.dispose();
  rFingers.forEach((g) => g.dispose());

  // Chef head skin + ears + neck + nose merged
  const rNeck = new THREE.CylinderGeometry(0.068, 0.078, 0.08, lowSpec ? 9 : 12);
  const rHead = new THREE.SphereGeometry(0.195, lowSpec ? 14 : 20, lowSpec ? 11 : 16);
  const rEar = new THREE.SphereGeometry(0.042, 8, 6);
  const rNose = new THREE.SphereGeometry(0.024, 8, 6);
  const headSkinParts = [
    bakeGeo(rNeck, [0, 0.01, 0]),
    bakeGeo(rHead, [0, 0.16, 0], undefined, [1.03, 0.98, 0.98]),
    bakeGeo(rEar, [-0.196, 0.15, -0.01], undefined, [0.55, 1, 0.85]),
    bakeGeo(rEar, [0.196, 0.15, -0.01], undefined, [0.55, 1, 0.85]),
    bakeGeo(rNose, [0, 0.132, 0.196], undefined, [1.1, 0.85, 0.9]),
  ];
  const chefHeadSkinGeo = regGeo(safeMergeGeometries(headSkinParts, false));
  headSkinParts.forEach((p) => p.dispose());
  rNeck.dispose();
  rHead.dispose();
  rEar.dispose();
  rNose.dispose();

  // Chef hair (with & without French handlebar mustache)
  const rHairBack = new THREE.SphereGeometry(0.206, lowSpec ? 12 : 16, lowSpec ? 9 : 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const rBang = new THREE.SphereGeometry(0.068, lowSpec ? 8 : 10, lowSpec ? 6 : 8);
  const rStache = new THREE.CapsuleGeometry(0.015, 0.044, 3, 6);
  const hairBaseParts: THREE.BufferGeometry[] = [bakeGeo(rHairBack, [0, 0.18, -0.022])];
  [-0.1, -0.02, 0.065, 0.13].forEach((bx, idx) => {
    hairBaseParts.push(
      bakeGeo(rBang, [bx, 0.285 - (idx % 2) * 0.015, 0.145], undefined, [0.95, 0.72, 0.65]),
    );
  });
  const chefHairPlainGeo = regGeo(safeMergeGeometries(hairBaseParts, false));
  const hairStacheParts = [
    ...hairBaseParts.map((g) => g.clone()),
    bakeGeo(rStache, [-0.034, 0.111, 0.19], [0.12, 0.18, 1.38]),
    bakeGeo(rStache, [0.034, 0.111, 0.19], [0.12, -0.18, -1.38]),
  ];
  const chefHairStacheGeo = regGeo(safeMergeGeometries(hairStacheParts, false));
  hairBaseParts.forEach((p) => p.dispose());
  hairStacheParts.forEach((p) => p.dispose());
  rHairBack.dispose();
  rBang.dispose();
  rStache.dispose();

  // Shared chef face feature geometries
  const chefEyeGeo = regGeo(new THREE.SphereGeometry(0.027, lowSpec ? 8 : 10, lowSpec ? 6 : 8));
  const rShineBig = new THREE.SphereGeometry(0.01, 6, 5);
  const rShineSmall = new THREE.SphereGeometry(0.0055, 6, 5);
  const shineParts = [
    bakeGeo(rShineBig, [-0.008, 0.01, 0.022]),
    bakeGeo(rShineSmall, [0.009, -0.009, 0.023]),
  ];
  const chefEyeShinesGeo = regGeo(safeMergeGeometries(shineParts, false));
  shineParts.forEach((p) => p.dispose());
  rShineBig.dispose();
  rShineSmall.dispose();

  const chefBrowGeo = regGeo(new THREE.BoxGeometry(0.058, 0.015, 0.014));
  const rBlush = new THREE.CircleGeometry(0.036, lowSpec ? 8 : 10);
  const blushParts = [
    bakeGeo(rBlush, [-0.118, 0.115, 0.16], [0, -0.4, 0]),
    bakeGeo(rBlush, [0.118, 0.115, 0.16], [0, 0.4, 0]),
  ];
  const chefBlushesGeo = regGeo(safeMergeGeometries(blushParts, false));
  blushParts.forEach((p) => p.dispose());
  rBlush.dispose();

  const chefSmileGeo = regGeo(new THREE.TorusGeometry(0.038, 0.008, 6, 12, Math.PI));
  const chefHatBandGeo = regGeo(
    bakeGeo(new THREE.CylinderGeometry(0.18, 0.174, 0.132, lowSpec ? 16 : 22), [0, 0.036, 0]),
  );

  const rPuffCenter = new THREE.SphereGeometry(0.158, lowSpec ? 12 : 16, lowSpec ? 9 : 12);
  const rLobe = new THREE.SphereGeometry(0.095, lowSpec ? 8 : 10, lowSpec ? 6 : 8);
  const hatPuffParts: THREE.BufferGeometry[] = [
    bakeGeo(rPuffCenter, [0, 0.192, 0], undefined, [1.08, 0.96, 1.08]),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    hatPuffParts.push(
      bakeGeo(rLobe, [Math.cos(a) * 0.124, 0.15, Math.sin(a) * 0.124], undefined, [0.92, 1.12, 0.92]),
    );
  }
  const chefHatPuffGeo = regGeo(safeMergeGeometries(hatPuffParts, true));
  hatPuffParts.forEach((p) => p.dispose());
  rPuffCenter.dispose();
  rLobe.dispose();

  return {
    lowSpec,
    textures,
    geometries,
    materials,
    cakeStandGeo,
    goldTrimRingGeo,
    cakeStandMat,
    goldMat,
    cakePinkMat,
    cakeSpongeMat,
    cakeIcingMat,
    berryMat,
    leafMat,
    chocolateMat,
    fuseMat,
    sparkMat,
    sparkHaloMat,
    creamRosetteMat,
    shadowDiskMat,
    doilyMat,
    crumbMat,
    sootMat,
    glowRingMat,
    jacketTex,
    apronTex,
    hatBandTex,
    cushionTex,
    chairWoodMat,
    jacketMat,
    skinMat,
    eyeMat,
    shineMat,
    blushMat,
    pearlButtonMat,
    spoonWoodMat,
    lampShadeOuterMat,
    lampShadeInnerMat,
    lampCordMat,
    lampBulbMat,
    lampConeMat,
    lampShadeGeo,
    lampCapGeo,
    lampRimGeo,
    lampCordGeo,
    lampBulbGeo,
    lampConeGeo,
    cakePinkMergedGeo,
    cakeSpongeBakedGeo,
    cakeIcingBakedGeo,
    cakeChocGlazeMergedGeo,
    cakeCreamMergedGeo,
    cakeGoldBodyMergedGeo,
    cakeBerriesMergedGeo,
    cakeLeavesMergedGeo,
    cakeBlueberryMergedGeo,
    cakeWafersMergedGeo,
    cakePlaqueBakedGeo,
    blueberryMat,
    whiteChocMat,
    chocolateGlazeMat,
    fuseGeo,
    sparkGeo,
    sparkHaloGeo,
    shadowDiskGeo,
    doilyGeo,
    crumbGeo,
    glowRingGeo,
    hitProxyGeo,
    chairWoodMergedGeo,
    chairGoldMergedGeo,
    chairCushionGeo,
    chefTorsoCollarGeo,
    chefScarfMergedGeo,
    chefButtonsMergedGeo,
    chefApronMergedGeo,
    chefSpoonMergedGeo,
    chefArmUpperGeoL,
    chefArmUpperGeoR,
    chefForearmJacketGeo,
    chefCuffTrimGeo,
    chefHandGeoL,
    chefHandGeoR,
    chefHeadSkinGeo,
    chefHairPlainGeo,
    chefHairStacheGeo,
    chefEyeGeo,
    chefEyeShinesGeo,
    chefBrowGeo,
    chefBlushesGeo,
    chefSmileGeo,
    chefHatBandGeo,
    chefHatPuffGeo,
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

export function buildBakeryKitchen(maxAnisotropy: number, lowSpec = false): KitchenBuildResult {
  const group = new THREE.Group();
  const rawRoot = new THREE.Group();
  const assets = createSharedAssetBank(maxAnisotropy, lowSpec);
  const localTextures: THREE.Texture[] = [];
  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const texScale = lowSpec ? 0.5 : 1;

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
  const rawGeosToFree: THREE.BufferGeometry[] = [];
  const rawGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    rawGeosToFree.push(g);
    return g;
  };
  const makeTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    options: Parameters<typeof makeCanvasTexture>[3] = {},
  ) => regTex(makeCanvasTexture(w, h, draw, { ...options, scale: options.scale ?? texScale }));

  // Rich procedural bakery textures (all lit properly so dark areas look authentic!)
  const tileTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const palette = ['#C7A29C', '#D8C5B4', '#9EB5A9', '#BF969B', '#D4C2B0', '#A7BBAE'];
      ctx.fillStyle = '#9C8278';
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
          const glaze = ctx.createLinearGradient(x, y, x, y + s);
          glaze.addColorStop(0, 'rgba(255,245,235,0.22)');
          glaze.addColorStop(1, 'rgba(40,22,16,0.2)');
          ctx.fillStyle = glaze;
          ctx.beginPath();
          ctx.roundRect(x, y, s, s, 6);
          ctx.fill();
        }
      }
    },
    { repeatX: 6, repeatY: 1.5, srgb: true, anisotropy: maxAnisotropy },
  );

  const tileBumpTex = lowSpec
    ? null
    : regTex(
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

  // Rich warm walnut tabletop texture with sunburst parquet centerpiece
  const woodTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#7F4D2A';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) {
        const wave =
          Math.sin(y * 0.075) * 19 + Math.cos(y * 0.23) * 10 + Math.sin(y * 0.65) * 4;
        const r = Math.min(255, Math.max(0, 146 + wave));
        const g = Math.min(255, Math.max(0, 91 + wave * 0.68));
        const b = Math.min(255, Math.max(0, 52 + wave * 0.46));
        ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
        ctx.fillRect(0, y, w, 2);
      }
      const planks = 6;
      const ph = h / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,175,0.045)' : 'rgba(18,7,0,0.075)';
        ctx.fillRect(0, i * ph, w, ph);
        if (i > 0) {
          ctx.strokeStyle = 'rgba(34, 15, 6, 0.5)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(0, i * ph);
          ctx.lineTo(w, i * ph);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 214, 165, 0.09)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, i * ph + 2);
          ctx.lineTo(w, i * ph + 2);
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(42, 18, 6, 0.14)';
      for (let i = 0; i < 160; i++) {
        const px = (i * 97) % w;
        const py = (i * 53) % h;
        ctx.fillRect(px, py, 20 + (i % 5) * 9, 1.5);
      }
      const cx = w / 2;
      const cy = h / 2;
      const sheen = ctx.createRadialGradient(cx, cy, 18, cx, cy, 240);
      sheen.addColorStop(0, 'rgba(255, 224, 168, 0.18)');
      sheen.addColorStop(0.55, 'rgba(255, 198, 128, 0.04)');
      sheen.addColorStop(1, 'rgba(20, 8, 2, 0.24)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(232, 184, 96, 0.24)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 180, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(54, 24, 8, 0.36)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(w * 0.68, h * 0.26, 36, 11, 0.08, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(w * 0.24, h * 0.72, 28, 9, -0.06, 0, Math.PI * 2);
      ctx.stroke();
    },
    { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAnisotropy },
  );

  const woodBumpTex = lowSpec
    ? null
    : regTex(
        makeCanvasTexture(
          256,
          256,
          (ctx, w, h) => {
            ctx.fillStyle = '#808080';
            ctx.fillRect(0, 0, w, h);
            for (let y = 0; y < h; y += 2) {
              const v = 128 + Math.sin(y * 0.14) * 30 + Math.cos(y * 0.44) * 16;
              const c = Math.max(0, Math.min(255, v | 0));
              ctx.fillStyle = `rgb(${c},${c},${c})`;
              ctx.fillRect(0, y, w, 2);
            }
            ctx.strokeStyle = '#1E1E1E';
            ctx.lineWidth = 2.5;
            for (let i = 1; i < 6; i++) {
              ctx.beginPath();
              ctx.moveTo(0, (i * h) / 6);
              ctx.lineTo(w, (i * h) / 6);
              ctx.stroke();
            }
          },
          { repeatX: 1, repeatY: 1, srgb: false },
        ),
      );

  const tableRunnerTex = makeTex(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#F6E8D2';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(182, 74, 98, 0.34)';
      const cell = 32;
      for (let r = 0; r < h / cell; r++) {
        for (let c = 0; c < w / cell; c++) {
          if ((r + c) % 2 === 0) {
            ctx.fillRect(c * cell, r * cell, cell, cell);
          }
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 2, h);
      ctx.fillStyle = 'rgba(80,40,24,0.05)';
      for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 1.5);
      ctx.fillStyle = '#D9A84E';
      ctx.fillRect(0, 0, w, 14);
      ctx.fillRect(0, h - 14, w, 14);
      ctx.fillStyle = '#7D4E20';
      ctx.fillRect(0, 14, w, 3);
      ctx.fillRect(0, h - 17, w, 3);
      ctx.strokeStyle = 'rgba(255, 244, 210, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(0, 24);
      ctx.lineTo(w, 24);
      ctx.moveTo(0, h - 24);
      ctx.lineTo(w, h - 24);
      ctx.stroke();
      ctx.setLineDash([]);
    },
    { repeatX: 3, repeatY: 1, srgb: true, anisotropy: maxAnisotropy },
  );

  const buntingTex = makeTex(
    512,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#6B482C';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.quadraticCurveTo(w / 2, 54, w, 16);
      ctx.stroke();

      const colors = ['#D46A84', '#D9AE4E', '#5FA2C4', '#72AA70', '#E5D3B8', '#9D7FB8'];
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
      }
    },
    { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: maxAnisotropy, mipmaps: false },
  );

  // Veined bistro marble & terracotta diamond checkerboard floor
  const floorTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const half = w / 2;
      const drawTile = (tx: number, ty: number, c1: string, c2: string, vein: string) => {
        const g = ctx.createLinearGradient(tx, ty, tx + half, ty + half);
        g.addColorStop(0, c1);
        g.addColorStop(1, c2);
        ctx.fillStyle = g;
        ctx.fillRect(tx, ty, half, half);
        ctx.strokeStyle = vein;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx + 14, ty + half * 0.25);
        ctx.quadraticCurveTo(tx + half * 0.45, ty + half * 0.58, tx + half - 12, ty + half * 0.78);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 240, 215, 0.1)';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx + 5, ty + 5, half - 10, half - 10);
        ctx.strokeStyle = 'rgba(28, 16, 10, 0.45)';
        ctx.lineWidth = 4;
        ctx.strokeRect(tx + 2, ty + 2, half - 4, half - 4);
      };
      drawTile(0, 0, '#8D6B4F', '#6F5038', 'rgba(255,228,195,0.12)');
      drawTile(half, 0, '#C7B096', '#AC9277', 'rgba(90,60,38,0.12)');
      drawTile(0, half, '#C7B096', '#AC9277', 'rgba(90,60,38,0.12)');
      drawTile(half, half, '#8D6B4F', '#6F5038', 'rgba(255,228,195,0.12)');

      ctx.fillStyle = '#B8893D';
      ctx.beginPath();
      ctx.moveTo(half, half - 13);
      ctx.lineTo(half + 13, half);
      ctx.lineTo(half, half + 13);
      ctx.lineTo(half - 13, half);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#4A2C16';
      ctx.lineWidth = 2;
      ctx.stroke();
    },
    { repeatX: 6, repeatY: 6, srgb: true, anisotropy: maxAnisotropy },
  );

  const wallPlasterTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#5E4036');
      g.addColorStop(0.5, '#7E5548');
      g.addColorStop(1, '#583B32');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const x = (i * 79) % w;
        const y = (i * 41) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,225,205,0.05)' : 'rgba(20,10,8,0.1)';
        ctx.fillRect(x, y, 3, 2);
      }
    },
    { srgb: true, wrap: THREE.ClampToEdgeWrapping },
  );

  const windowNightTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0B1328');
      sky.addColorStop(0.6, '#1B2848');
      sky.addColorStop(1, '#2B364C');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const moonGlow = ctx.createRadialGradient(w * 0.72, h * 0.28, 12, w * 0.72, h * 0.28, 86);
      moonGlow.addColorStop(0, 'rgba(235, 240, 255, 0.42)');
      moonGlow.addColorStop(1, 'rgba(130, 160, 220, 0)');
      ctx.fillStyle = moonGlow;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#EEF3FF';
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.28, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 252, 232, 0.85)';
      for (let i = 0; i < 24; i++) {
        const sx = (i * 53) % w;
        const sy = (i * 31) % (h * 0.65);
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3) * 0.7 + 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#0D1422';
      ctx.beginPath();
      ctx.arc(55, 252, 88, Math.PI, 0);
      ctx.arc(195, 256, 98, Math.PI, 0);
      ctx.fill();
    },
    { srgb: true, wrap: THREE.ClampToEdgeWrapping },
  );

  const clockFaceTex = makeTex(
    128,
    128,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.fillStyle = '#EADCC4';
      ctx.beginPath();
      ctx.arc(cx, cy, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9E7334';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.fillStyle = '#4A2B16';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42, i % 3 === 0 ? 4 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#3B1F0F';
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
      ctx.fillStyle = '#B83C55';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    },
    { srgb: true, wrap: THREE.ClampToEdgeWrapping },
  );

  const menuBoardTex = makeTex(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#2B3532';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(240,228,204,0.32)';
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = '#F2E5CE';
      ctx.textAlign = 'center';
      ctx.font = '700 28px "Fredoka", system-ui, sans-serif';
      ctx.fillText('PASTA', w / 2, 48);
      ctx.fillStyle = '#E89AB0';
      ctx.fillText('RULETİ', w / 2, 82);
      ctx.fillStyle = 'rgba(242,229,206,0.7)';
      ctx.font = '600 14px "Nunito", system-ui, sans-serif';
      ctx.fillText('Gece Fırını', w / 2, 108);
    },
    { srgb: true, wrap: THREE.ClampToEdgeWrapping, mipmaps: false },
  );

  const flourLabelTex = makeTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#E5D5BC';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#8A6039';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#5B3A1E';
      ctx.font = '700 42px "Fredoka", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('UN', w / 2, h / 2 + 2);
    },
    { srgb: true, wrap: THREE.ClampToEdgeWrapping, mipmaps: false },
  );

  // Shared lit kitchen materials
  const peachWallMat = regMat(
    makeMat({ map: wallPlasterTex, roughness: 0.94, metalness: 0.0 }, lowSpec),
  );
  const tileMat = regMat(
    lowSpec
      ? makeMat({ map: tileTex, roughness: 0.32, metalness: 0.04 }, true)
      : new THREE.MeshStandardMaterial({
          map: tileTex,
          bumpMap: tileBumpTex,
          bumpScale: 0.015,
          roughness: 0.3,
          metalness: 0.04,
        }),
  );
  const woodMat = regMat(
    lowSpec
      ? new THREE.MeshStandardMaterial({
          map: woodTex,
          roughness: 0.36,
          metalness: 0.05,
        })
      : new THREE.MeshStandardMaterial({
          map: woodTex,
          bumpMap: woodBumpTex,
          bumpScale: 0.016,
          roughness: 0.34,
          metalness: 0.06,
        }),
  );
  const darkWoodMat = regMat(
    makeMat({ color: 0x4b2c1a, roughness: 0.56, metalness: 0.05 }, lowSpec),
  );
  const cabinetMat = regMat(
    makeMat({ color: 0x56736a, roughness: 0.68, metalness: 0.02 }, lowSpec),
  );
  const ceilingMat = regMat(
    makeMat({ color: 0x3b2820, roughness: 0.96, metalness: 0.0 }, lowSpec),
  );
  const floorMat = regMat(
    makeMat({ map: floorTex, roughness: 0.64, metalness: 0.03 }, lowSpec),
  );
  const brassMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xc99642, roughness: 0.24, metalness: 0.9 }),
  );
  const steelMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xb5bcc4, roughness: 0.22, metalness: 0.9 }),
  );
  const ceramicMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xe6dac8, roughness: 0.24, metalness: 0.04 }),
  );
  const glassMat = regMat(
    makeMat(
      {
        color: 0xdce6f0,
        roughness: 0.14,
        metalness: 0.08,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      },
      lowSpec,
    ),
  );

  const W = 8.4;
  const D = 8.4;
  const H = 3.7;
  const halfW = W / 2;
  const halfD = D / 2;

  // Floor
  const floor = new THREE.Mesh(rawGeo(new THREE.PlaneGeometry(W, D)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  rawRoot.add(floor);

  const tableShadow = new THREE.Mesh(
    rawGeo(new THREE.PlaneGeometry(3.6, 3.6)),
    assets.shadowDiskMat,
  );
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.y = 0.008;
  rawRoot.add(tableShadow);

  // Ceiling + dark timber beams
  const ceiling = new THREE.Mesh(rawGeo(new THREE.PlaneGeometry(W, D)), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  rawRoot.add(ceiling);

  const beamGeo = rawGeo(new THREE.BoxGeometry(W, 0.16, 0.22));
  for (let i = -1; i <= 1; i++) {
    const beam = new THREE.Mesh(beamGeo, darkWoodMat);
    beam.position.set(0, H - 0.08, i * 2.1);
    rawRoot.add(beam);
  }

  // 4 Enclosed Walls
  const wallGeo = rawGeo(new THREE.PlaneGeometry(W, H));
  const splashGeo = rawGeo(new THREE.PlaneGeometry(W, 1.15));
  const crownGeo = rawGeo(new THREE.BoxGeometry(W, 0.12, 0.14));
  const baseGeo = rawGeo(new THREE.BoxGeometry(W, 0.12, 0.08));

  const addWall = (px: number, pz: number, rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(px, 0, pz);
    wg.rotation.y = rotY;
    const upper = new THREE.Mesh(wallGeo, peachWallMat);
    upper.position.y = H / 2;
    upper.receiveShadow = true;
    wg.add(upper);

    const splash = new THREE.Mesh(splashGeo, tileMat);
    splash.position.set(0, 1.48, 0.028);
    splash.receiveShadow = true;
    wg.add(splash);

    const crown = new THREE.Mesh(crownGeo, darkWoodMat);
    crown.position.set(0, H - 0.06, 0.05);
    wg.add(crown);

    const base = new THREE.Mesh(baseGeo, darkWoodMat);
    base.position.set(0, 0.06, 0.03);
    wg.add(base);
    rawRoot.add(wg);
  };

  addWall(0, -halfD, 0);
  addWall(0, halfD, Math.PI);
  addWall(-halfW, 0, Math.PI / 2);
  addWall(halfW, 0, -Math.PI / 2);

  // Moonlit Night Window on Left Wall
  const windowFrame = new THREE.Group();
  windowFrame.position.set(-halfW + 0.04, 1.98, 0);
  windowFrame.rotation.y = Math.PI / 2;
  const winGlass = new THREE.Mesh(
    rawGeo(new THREE.PlaneGeometry(1.74, 1.32)),
    regMat(
      new THREE.MeshBasicMaterial({
        map: windowNightTex,
        color: 0xaab8d8,
      }),
    ),
  );
  windowFrame.add(winGlass);
  const fH = rawGeo(new THREE.BoxGeometry(1.9, 0.1, 0.08));
  const fV = rawGeo(new THREE.BoxGeometry(0.1, 1.46, 0.08));
  const fTop = new THREE.Mesh(fH, darkWoodMat);
  fTop.position.set(0, 0.68, 0.03);
  const fBot = new THREE.Mesh(fH, darkWoodMat);
  fBot.position.set(0, -0.68, 0.03);
  const fL = new THREE.Mesh(fV, darkWoodMat);
  fL.position.set(-0.88, 0, 0.03);
  const fR = new THREE.Mesh(fV, darkWoodMat);
  fR.position.set(0.88, 0, 0.03);
  const fMidH = new THREE.Mesh(rawGeo(new THREE.BoxGeometry(1.72, 0.055, 0.06)), darkWoodMat);
  fMidH.position.set(0, 0, 0.03);
  const fMidV = new THREE.Mesh(rawGeo(new THREE.BoxGeometry(0.055, 1.32, 0.06)), darkWoodMat);
  fMidV.position.set(0, 0, 0.03);
  windowFrame.add(fTop, fBot, fL, fR, fMidH, fMidV);
  rawRoot.add(windowFrame);

  // Vintage bakery wall clock
  const clock = new THREE.Mesh(
    rawGeo(new THREE.CircleGeometry(0.32, lowSpec ? 16 : 24)),
    regMat(makeMat({ map: clockFaceTex, roughness: 0.72 }, lowSpec)),
  );
  clock.position.set(0, 2.72, -halfD + 0.03);
  rawRoot.add(clock);

  // Festive bunting flags
  const bunting = new THREE.Mesh(
    rawGeo(new THREE.PlaneGeometry(5.2, 0.72)),
    regMat(
      makeMat(
        {
          map: buntingTex,
          transparent: true,
          alphaTest: 0.1,
          roughness: 0.9,
        },
        lowSpec,
      ),
    ),
  );
  bunting.position.set(0, 3.22, -halfD + 0.04);
  rawRoot.add(bunting);

  // Wooden-framed Pasta Ruleti chalkboard
  const boardGroup = new THREE.Group();
  boardGroup.position.set(halfW - 0.04, 2.68, 0);
  boardGroup.rotation.y = -Math.PI / 2;
  const boardFrame = new THREE.Mesh(rawGeo(new THREE.BoxGeometry(1.48, 0.94, 0.06)), darkWoodMat);
  const boardFace = new THREE.Mesh(
    rawGeo(new THREE.PlaneGeometry(1.36, 0.82)),
    regMat(makeMat({ map: menuBoardTex, roughness: 0.86 }, lowSpec)),
  );
  boardFace.position.z = 0.032;
  boardGroup.add(boardFrame, boardFace);
  rawRoot.add(boardGroup);

  // Surrounding Countertops + Cabinets + Brass Knobs
  const counterHeight = 0.9;
  const counterDepth = 0.78;
  const knobGeo = rawGeo(new THREE.SphereGeometry(0.028, 7, 6));
  const addCounterRun = (length: number, px: number, pz: number, rotY: number) => {
    const cg = new THREE.Group();
    cg.position.set(px, 0, pz);
    cg.rotation.y = rotY;
    const cab = new THREE.Mesh(
      rawGeo(new THREE.BoxGeometry(length, counterHeight - 0.06, counterDepth - 0.04)),
      cabinetMat,
    );
    cab.position.set(0, (counterHeight - 0.06) / 2, 0);
    cab.receiveShadow = true;
    cg.add(cab);

    const top = new THREE.Mesh(
      rawGeo(new THREE.BoxGeometry(length + 0.06, 0.06, counterDepth + 0.04)),
      woodMat,
    );
    top.position.set(0, counterHeight - 0.03, 0.02);
    top.receiveShadow = true;
    cg.add(top);

    const doorCount = Math.max(2, Math.floor(length / 0.95));
    const spacing = length / doorCount;
    const seamGeo = rawGeo(new THREE.BoxGeometry(0.015, 0.74, 0.02));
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
    rawRoot.add(cg);
  };

  addCounterRun(W - 0.1, 0, -halfD + counterDepth / 2, 0);
  addCounterRun(D - 1.6, -halfW + counterDepth / 2, 0, Math.PI / 2);
  addCounterRun(D - 1.6, halfW - counterDepth / 2, 0, -Math.PI / 2);
  addCounterRun(W - 0.1, 0, halfD - counterDepth / 2, Math.PI);

  // Wall shelves
  const bracketGeo = rawGeo(new THREE.BoxGeometry(0.045, 0.18, 0.22));
  const addShelf = (width: number, px: number, py: number, pz: number, rotY: number) => {
    const sg = new THREE.Group();
    sg.position.set(px, py, pz);
    sg.rotation.y = rotY;
    const plank = new THREE.Mesh(rawGeo(new THREE.BoxGeometry(width, 0.055, 0.3)), woodMat);
    sg.add(plank);
    const bL = new THREE.Mesh(bracketGeo, darkWoodMat);
    bL.position.set(-width * 0.36, -0.11, -0.02);
    const bR = new THREE.Mesh(bracketGeo, darkWoodMat);
    bR.position.set(width * 0.36, -0.11, -0.02);
    sg.add(bL, bR);
    rawRoot.add(sg);
  };

  addShelf(2.5, -1.7, 2.22, -halfD + 0.16, 0);
  addShelf(2.3, 1.85, 2.22, -halfD + 0.16, 0);
  addShelf(2.4, halfW - 0.16, 2.02, 0, -Math.PI / 2);
  addShelf(2.4, 0, 2.22, halfD - 0.16, Math.PI);

  // Props
  const pinBodyGeo = rawGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.36, 9));
  const pinHandleGeo = rawGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.11, 7));
  const potBodyGeo = rawGeo(new THREE.CylinderGeometry(0.16, 0.145, 0.17, 12));
  const potRimGeo = rawGeo(new THREE.TorusGeometry(0.16, 0.01, 5, 12));
  const potLidGeo = rawGeo(new THREE.CylinderGeometry(0.15, 0.16, 0.03, 12));
  const potKnobGeo = rawGeo(new THREE.SphereGeometry(0.028, 7, 6));
  const potEarGeo = rawGeo(new THREE.BoxGeometry(0.06, 0.02, 0.05));
  const panMat = regMat(
    makeMat({ color: 0x35373b, roughness: 0.38, metalness: 0.8 }, lowSpec),
  );
  const bagMat = regMat(makeMat({ color: 0xc2a37a, roughness: 0.94 }, lowSpec));
  const bagLabelMat = regMat(
    makeMat({ map: flourLabelTex, roughness: 0.88 }, lowSpec),
  );
  const crockMat = regMat(makeMat({ color: 0xd9a0a8, roughness: 0.34 }, lowSpec));
  const appleRedMat = regMat(makeMat({ color: 0xb82e34, roughness: 0.34 }, lowSpec));
  const appleGreenMat = regMat(makeMat({ color: 0x549841, roughness: 0.38 }, lowSpec));
  const lemonMat = regMat(makeMat({ color: 0xdab93a, roughness: 0.44 }, lowSpec));
  const tomatoMat = regMat(makeMat({ color: 0xc73328, roughness: 0.32 }, lowSpec));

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
    rawRoot.add(pg);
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
    rawRoot.add(pg);
  };

  const panDiscGeo = rawGeo(new THREE.CylinderGeometry(0.175, 0.142, 0.05, 12));
  const panHandleGeo = rawGeo(new THREE.BoxGeometry(0.25, 0.024, 0.036));
  const addFryingPan = (px: number, py: number, pz: number, rotY: number) => {
    const pan = new THREE.Group();
    const disc = new THREE.Mesh(panDiscGeo, panMat);
    disc.position.y = 0.025;
    const handle = new THREE.Mesh(panHandleGeo, darkWoodMat);
    handle.position.set(0.27, 0.05, 0);
    handle.rotation.z = 0.12;
    pan.add(disc, handle);
    pan.position.set(px, py, pz);
    pan.rotation.y = rotY;
    rawRoot.add(pan);
  };

  const teapotProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.08, 0),
    new THREE.Vector2(0.125, 0.075),
    new THREE.Vector2(0.115, 0.15),
    new THREE.Vector2(0.072, 0.195),
    new THREE.Vector2(0.082, 0.21),
    new THREE.Vector2(0, 0.215),
  ];
  const teapotBodyGeo = rawGeo(new THREE.LatheGeometry(teapotProfile, 12));
  const teapotSpoutGeo = rawGeo(new THREE.CylinderGeometry(0.018, 0.028, 0.12, 8));
  const teapotHandleGeo = rawGeo(new THREE.TorusGeometry(0.068, 0.014, 6, 10, Math.PI * 1.15));
  const addTeapot = (px: number, py: number, pz: number, rotY: number) => {
    const tg = new THREE.Group();
    const body = new THREE.Mesh(teapotBodyGeo, ceramicMat);
    const spout = new THREE.Mesh(teapotSpoutGeo, ceramicMat);
    spout.position.set(0.125, 0.125, 0);
    spout.rotation.z = -0.85;
    const handle = new THREE.Mesh(teapotHandleGeo, ceramicMat);
    handle.position.set(-0.11, 0.115, 0);
    handle.rotation.z = Math.PI * 0.45;
    const lidKnob = new THREE.Mesh(potKnobGeo, brassMat);
    lidKnob.position.y = 0.23;
    tg.add(body, spout, handle, lidKnob);
    tg.position.set(px, py, pz);
    tg.rotation.y = rotY;
    rawRoot.add(tg);
  };

  const addJar = (px: number, py: number, pz: number, contentColor: number, height: number = 0.26) => {
    const jg = new THREE.Group();
    const inner = new THREE.Mesh(
      rawGeo(new THREE.CylinderGeometry(0.072, 0.072, height * 0.65, 9)),
      regMat(makeMat({ color: contentColor, roughness: 0.78 }, lowSpec)),
    );
    inner.position.y = height * 0.34;
    const glass = new THREE.Mesh(
      rawGeo(new THREE.CylinderGeometry(0.084, 0.084, height, 9)),
      glassMat,
    );
    glass.position.y = height / 2;
    const lid = new THREE.Mesh(
      rawGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.042, 9)),
      darkWoodMat,
    );
    lid.position.y = height + 0.016;
    jg.add(inner, glass, lid);
    jg.position.set(px, py, pz);
    rawRoot.add(jg);
  };

  const bagBodyGeo = rawGeo(new THREE.BoxGeometry(0.22, 0.3, 0.14));
  const bagFoldGeo = rawGeo(new THREE.BoxGeometry(0.235, 0.052, 0.12));
  const bagLblGeo = rawGeo(new THREE.PlaneGeometry(0.15, 0.11));
  const addFlourBag = (px: number, py: number, pz: number, rotY: number) => {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(bagBodyGeo, bagMat);
    body.position.y = 0.15;
    const fold = new THREE.Mesh(bagFoldGeo, bagMat);
    fold.position.y = 0.305;
    const label = new THREE.Mesh(bagLblGeo, bagLabelMat);
    label.position.set(0, 0.17, 0.072);
    bg.add(body, fold, label);
    bg.position.set(px, py, pz);
    bg.rotation.y = rotY;
    rawRoot.add(bg);
  };

  const crockGeo = rawGeo(new THREE.CylinderGeometry(0.095, 0.085, 0.22, 10));
  const whiskHandleGeo = rawGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 7));
  const whiskWireGeo = rawGeo(new THREE.SphereGeometry(0.045, 7, 6));
  const spoonStickGeo = rawGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.3, 7));
  const spoonBowlGeo = rawGeo(new THREE.SphereGeometry(0.038, 7, 6));
  const addWhiskInJar = (px: number, py: number, pz: number) => {
    const wg = new THREE.Group();
    const crock = new THREE.Mesh(crockGeo, crockMat);
    crock.position.y = 0.11;
    const handle = new THREE.Mesh(whiskHandleGeo, darkWoodMat);
    handle.position.set(-0.02, 0.27, 0);
    handle.rotation.z = 0.2;
    const wire = new THREE.Mesh(whiskWireGeo, steelMat);
    wire.scale.set(0.75, 1.35, 0.75);
    wire.position.set(-0.05, 0.39, 0);
    const spoon = new THREE.Mesh(spoonStickGeo, woodMat);
    spoon.position.set(0.03, 0.26, 0.02);
    spoon.rotation.z = -0.18;
    const spoonHead = new THREE.Mesh(spoonBowlGeo, woodMat);
    spoonHead.scale.set(0.9, 1.3, 0.35);
    spoonHead.position.set(0.06, 0.4, 0.02);
    wg.add(crock, handle, wire, spoon, spoonHead);
    wg.position.set(px, py, pz);
    rawRoot.add(wg);
  };

  const bowlGeo = rawGeo(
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
      14,
    ),
  );
  const fruitSphereGeo = rawGeo(new THREE.SphereGeometry(0.06, 7, 6));
  const bananaGeo = rawGeo(new THREE.TorusGeometry(0.085, 0.02, 6, 9, Math.PI * 0.72));

  const addFruitBowl = (px: number, py: number, pz: number, variant: 'fruit' | 'veggie') => {
    const bg = new THREE.Group();
    bg.add(new THREE.Mesh(bowlGeo, ceramicMat));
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
    } else {
      addItem(-0.08, 0.11, 0.02, tomatoMat);
      addItem(0.06, 0.11, 0.05, tomatoMat);
      addItem(0.02, 0.12, -0.06, tomatoMat);
      addItem(-0.02, 0.15, 0.02, lemonMat, 1.22, 0.88);
    }
    bg.position.set(px, py, pz);
    rawRoot.add(bg);
  };

  const cy = counterHeight;
  const sy = 2.2475;

  addFlourBag(-2.95, cy, -halfD + 0.34, 0.18);
  addRollingPin(-2.1, cy, -halfD + 0.42, 0.12);
  addPot(-1.15, cy, -halfD + 0.38);
  addFruitBowl(0, cy, -halfD + 0.38, 'fruit');
  addTeapot(0.75, cy, -halfD + 0.38, -0.35);
  addFryingPan(1.38, cy, -halfD + 0.42, -0.42);
  addJar(2.12, cy, -halfD + 0.32, 0xeadcc6, 0.28);
  addJar(2.38, cy, -halfD + 0.35, 0xdfb0b8, 0.22);
  addWhiskInJar(2.9, cy, -halfD + 0.35);

  addFlourBag(-2.35, sy, -halfD + 0.16, 0.1);
  addJar(-1.82, sy, -halfD + 0.16, 0xe8ddc8, 0.24);
  addRollingPin(-1.12, sy, -halfD + 0.16, 0.06);
  addJar(1.3, sy, -halfD + 0.16, 0xdfbf94, 0.26);
  addJar(1.62, sy, -halfD + 0.16, 0xc2956d, 0.22);
  addFruitBowl(2.28, sy, -halfD + 0.16, 'veggie');

  addPot(-halfW + 0.38, cy, -1.7);
  addFruitBowl(-halfW + 0.4, cy, 0.95, 'veggie');
  addRollingPin(-halfW + 0.42, cy, 1.85, Math.PI / 2 - 0.1);

  addFryingPan(halfW - 0.38, cy, -1.5, 1.2);
  addWhiskInJar(halfW - 0.34, cy, -0.4);
  addFruitBowl(halfW - 0.4, cy, 0.85, 'fruit');
  addFlourBag(halfW - 0.34, cy, 1.9, -Math.PI / 2 + 0.15);

  addJar(halfW - 0.16, 2.0475, -0.75, 0xeadcc6, 0.25);
  addJar(halfW - 0.16, 2.0475, -0.4, 0xdcb9bd, 0.22);
  addRollingPin(halfW - 0.16, 2.0475, 0.45, Math.PI / 2);

  addFruitBowl(-1.5, cy, halfD - 0.38, 'fruit');
  addTeapot(-0.55, cy, halfD - 0.38, Math.PI - 0.3);
  addPot(0.9, cy, halfD - 0.38);
  addJar(1.75, cy, halfD - 0.32, 0xd5be9b, 0.24);
  addFlourBag(0.1, sy, halfD - 0.16, Math.PI);

  // Round Honey-Walnut Central Game Table
  const tableProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.6, 0),
    new THREE.Vector2(0.66, 0.03),
    new THREE.Vector2(0.6, 0.065),
    new THREE.Vector2(0.2, 0.11),
    new THREE.Vector2(0.145, 0.38),
    new THREE.Vector2(0.2, 0.64),
    new THREE.Vector2(0.48, 0.69),
    new THREE.Vector2(0.0, 0.69),
  ];
  const tablePedestal = new THREE.Mesh(
    rawGeo(new THREE.LatheGeometry(tableProfile, lowSpec ? 20 : 28)),
    darkWoodMat,
  );
  tablePedestal.castShadow = true;
  tablePedestal.receiveShadow = true;
  rawRoot.add(tablePedestal);

  const waistCollar = new THREE.Mesh(
    rawGeo(new THREE.TorusGeometry(0.155, 0.018, lowSpec ? 6 : 8, lowSpec ? 18 : 24)),
    brassMat,
  );
  waistCollar.rotation.x = Math.PI / 2;
  waistCollar.position.set(0, 0.38, 0);
  rawRoot.add(waistCollar);

  const footGeo = rawGeo(new THREE.BoxGeometry(0.11, 0.065, 0.34));
  const glideGeo = rawGeo(new THREE.CylinderGeometry(0.052, 0.06, 0.022, lowSpec ? 8 : 12));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const footPivot = new THREE.Group();
    footPivot.rotation.y = a;
    const foot = new THREE.Mesh(footGeo, darkWoodMat);
    foot.position.set(0, 0.04, 0.58);
    foot.rotation.x = 0.08;
    const glide = new THREE.Mesh(glideGeo, brassMat);
    glide.position.set(0, 0.011, 0.72);
    footPivot.add(foot, glide);
    rawRoot.add(footPivot);
  }

  const tableTop = new THREE.Mesh(
    rawGeo(new THREE.CylinderGeometry(1.34, 1.34, 0.09, lowSpec ? 28 : 40)),
    woodMat,
  );
  tableTop.position.set(0, 0.735, 0);
  tableTop.receiveShadow = true;
  tableTop.castShadow = true;
  rawRoot.add(tableTop);

  const tableRim = new THREE.Mesh(
    rawGeo(new THREE.TorusGeometry(1.34, 0.034, lowSpec ? 7 : 10, lowSpec ? 28 : 44)),
    darkWoodMat,
  );
  tableRim.rotation.x = Math.PI / 2;
  tableRim.position.set(0, 0.742, 0);
  rawRoot.add(tableRim);

  const tableApronBrass = new THREE.Mesh(
    rawGeo(new THREE.TorusGeometry(1.336, 0.01, lowSpec ? 6 : 8, lowSpec ? 28 : 44)),
    brassMat,
  );
  tableApronBrass.rotation.x = Math.PI / 2;
  tableApronBrass.position.set(0, 0.692, 0);
  rawRoot.add(tableApronBrass);

  const outerBrassRing = new THREE.Mesh(
    rawGeo(new THREE.TorusGeometry(1.26, 0.009, lowSpec ? 6 : 8, lowSpec ? 28 : 44)),
    brassMat,
  );
  outerBrassRing.rotation.x = Math.PI / 2;
  outerBrassRing.position.set(0, 0.783, 0);
  rawRoot.add(outerBrassRing);

  const inlayRing = new THREE.Mesh(
    rawGeo(new THREE.TorusGeometry(0.46, 0.01, lowSpec ? 6 : 8, lowSpec ? 24 : 36)),
    brassMat,
  );
  inlayRing.rotation.x = Math.PI / 2;
  inlayRing.position.set(0, 0.784, 0);
  rawRoot.add(inlayRing);

  const runnerMat = regMat(
    makeMat(
      {
        map: tableRunnerTex,
        roughness: 0.88,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      },
      lowSpec,
    ),
  );
  const runner = new THREE.Mesh(rawGeo(new THREE.PlaneGeometry(2.62, 0.56)), runnerMat);
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.786, 0);
  runner.receiveShadow = true;
  rawRoot.add(runner);

  // Patisserie centerpiece: porcelain saucer + 3 sandwich macarons
  const cpGroup = new THREE.Group();
  cpGroup.position.set(0, 0.788, 0);
  const saucer = new THREE.Mesh(
    rawGeo(new THREE.CylinderGeometry(0.118, 0.088, 0.015, lowSpec ? 14 : 20)),
    assets.cakeStandMat,
  );
  saucer.position.y = 0.0075;
  const saucerRim = new THREE.Mesh(
    rawGeo(new THREE.TorusGeometry(0.117, 0.0045, 6, lowSpec ? 16 : 24)),
    brassMat,
  );
  saucerRim.rotation.x = Math.PI / 2;
  saucerRim.position.y = 0.015;
  cpGroup.add(saucer, saucerRim);

  const macShellGeo = rawGeo(new THREE.CylinderGeometry(0.033, 0.036, 0.009, lowSpec ? 10 : 14));
  const macCreamGeo = rawGeo(new THREE.CylinderGeometry(0.033, 0.033, 0.008, lowSpec ? 10 : 14));
  const macCreamMat = regMat(makeMat({ color: 0xfff6e8, roughness: 0.65 }, lowSpec));
  const macColors = [0xf28ba8, 0x9cd4a4, 0xf7d074];
  const macOffsets: [number, number, number, number][] = [
    [-0.039, 0.019, 0.024, 0.14],
    [0.038, 0.019, 0.02, -0.18],
    [0, 0.022, -0.038, 0.08],
  ];
  macOffsets.forEach(([mx, my, mz, tilt], i) => {
    const mGroup = new THREE.Group();
    mGroup.position.set(mx, my, mz);
    mGroup.rotation.z = tilt;
    const shellMat = regMat(makeMat({ color: macColors[i], roughness: 0.48 }, lowSpec));
    const botShell = new THREE.Mesh(macShellGeo, shellMat);
    botShell.rotation.x = Math.PI;
    botShell.position.y = -0.007;
    const cream = new THREE.Mesh(macCreamGeo, macCreamMat);
    const topShell = new THREE.Mesh(macShellGeo, shellMat);
    topShell.position.y = 0.007;
    mGroup.add(botShell, cream, topShell);
    cpGroup.add(mGroup);
  });
  rawRoot.add(cpGroup);

  // Batch-merge ALL static kitchen geometry by material + shadow flags (~180 meshes -> ~22 draw calls!)
  rawRoot.updateMatrixWorld(true);
  const buckets = new Map<
    string,
    {
      mat: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      geos: THREE.BufferGeometry[];
    }
  >();
  rawRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const mat = mesh.material;
    const key = `${mat.uuid}|${mesh.castShadow ? '1' : '0'}|${mesh.receiveShadow ? '1' : '0'}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { mat, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, geos: [] };
      buckets.set(key, bucket);
    }
    bucket.geos.push(bakeGeo(mesh.geometry, undefined, undefined, undefined, mesh.matrixWorld));
  });

  buckets.forEach(({ mat, castShadow, receiveShadow, geos }) => {
    const hasMap = Boolean((mat as THREE.MeshStandardMaterial).map);
    const mergedGeo = regGeo(safeMergeGeometries(geos, hasMap));
    geos.forEach((g) => g.dispose());
    const mergedMesh = new THREE.Mesh(mergedGeo, mat);
    mergedMesh.castShadow = castShadow;
    mergedMesh.receiveShadow = receiveShadow;
    if (mat.transparent) mergedMesh.renderOrder = 2;
    freezeObj(mergedMesh);
    group.add(mergedMesh);
  });

  rawGeosToFree.forEach((g) => g.dispose());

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

export interface CenterLampBundle {
  group: THREE.Group;
  spotLight: THREE.SpotLight;
  fillPoint: THREE.PointLight;
  target: THREE.Object3D;
  cone: THREE.Mesh;
  baseSpotIntensity: number;
  baseFillIntensity: number;
}

/**
 * Single large vintage brass-and-enamel overhead dome lamp centered directly above the table.
 * Illuminates the table and every seated player warmly while letting the surrounding kitchen
 * walls and corners fall into moody darkness.
 */
export function buildCenterTableLamp(
  assets: SharedAssetBank,
  castShadow: boolean,
  shadowSize: number,
): CenterLampBundle {
  const group = new THREE.Group();
  const segLo = assets.lowSpec ? 14 : 20;

  // Merge the 4 gold lamp trim parts into 1 static mesh (canopy + collarRing + cap + rim + bandRing -> 1 draw call!)
  const gCanopy = new THREE.CylinderGeometry(0.18, 0.24, 0.09, segLo);
  const gCollar = new THREE.TorusGeometry(0.068, 0.015, 7, 14);
  const gBand = new THREE.TorusGeometry(0.455, 0.012, 7, assets.lowSpec ? 20 : 32);
  const lampGoldGeo = safeMergeGeometries(
    [
      bakeGeo(gCanopy, [0, 3.655, 0]),
      bakeGeo(gCollar, [0, 2.74, 0], [Math.PI / 2, 0, 0]),
      bakeGeo(assets.lampCapGeo, [0, 2.66, 0]),
      bakeGeo(assets.lampRimGeo, [0, 2.31, 0], [Math.PI / 2, 0, 0]),
      bakeGeo(gBand, [0, 2.46, 0], [Math.PI / 2, 0, 0]),
    ],
    false,
  );
  gCanopy.dispose();
  gCollar.dispose();
  gBand.dispose();

  const lampGoldMesh = new THREE.Mesh(lampGoldGeo, assets.goldMat);
  freezeObj(lampGoldMesh);

  const cord = new THREE.Mesh(assets.lampCordGeo, assets.lampCordMat);
  cord.position.set(0, 3.04, 0);
  freezeObj(cord);

  const shadeOuter = new THREE.Mesh(assets.lampShadeGeo, assets.lampShadeOuterMat);
  shadeOuter.position.set(0, 2.31, 0);
  freezeObj(shadeOuter);

  const shadeInner = new THREE.Mesh(assets.lampShadeGeo, assets.lampShadeInnerMat);
  shadeInner.position.set(0, 2.31, 0);
  freezeObj(shadeInner);

  const bulb = new THREE.Mesh(assets.lampBulbGeo, assets.lampBulbMat);
  bulb.position.set(0, 2.35, 0);
  freezeObj(bulb);

  const cone = new THREE.Mesh(assets.lampConeGeo, assets.lampConeMat);
  cone.position.set(0, 1.0, 0);
  freezeObj(cone);

  const target = new THREE.Object3D();
  target.position.set(0, 0.72, 0);
  freezeObj(target);

  const baseSpotIntensity = 36.0;
  const spotLight = new THREE.SpotLight(0xffdca8, baseSpotIntensity, 8.8, Math.PI * 0.5, 0.88, 1.3);
  spotLight.position.set(0, 2.48, 0);
  spotLight.target = target;
  spotLight.castShadow = castShadow;
  spotLight.shadow.mapSize.width = shadowSize;
  spotLight.shadow.mapSize.height = shadowSize;
  spotLight.shadow.camera.near = 0.72;
  spotLight.shadow.camera.far = 4.6;
  spotLight.shadow.bias = -0.00035;
  spotLight.shadow.normalBias = 0.022;
  spotLight.shadow.radius = 3.4;

  const baseFillIntensity = 10.5;
  const fillPoint = new THREE.PointLight(0xffd796, baseFillIntensity, 6.2, 1.55);
  fillPoint.position.set(0, 2.15, 0);

  group.add(lampGoldMesh, cord, shadeOuter, shadeInner, bulb, cone, target, spotLight, fillPoint);
  return {
    group,
    spotLight,
    fillPoint,
    target,
    cone,
    baseSpotIntensity,
    baseFillIntensity,
  };
}

/**
 * Crisp 2D canvas sprite for floating player nameplates across the 3D table.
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
    ctx.fillStyle = 'rgba(28, 19, 15, 0.88)';
    ctx.strokeStyle = isBusy ? '#F05A66' : `#${PLAYER_HEX[color].toString(16).padStart(6, '0')}`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, isBusy ? 66 : 48, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = `#${PLAYER_HEX[color].toString(16).padStart(6, '0')}`;
    ctx.beginPath();
    ctx.arc(36, 34, 9.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF3E0';
    ctx.font = '700 23px "Fredoka", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const raw = isBot ? `${name} (BOT)` : name;
    const label = raw.length > 14 ? `${raw.slice(0, 13)}…` : raw;
    ctx.fillText(label, 54, 35);

    if (isBusy) {
      ctx.fillStyle = '#FF9AA2';
      ctx.font = '800 17px "Nunito", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Meşgul', 128, 61);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.68, 0.22, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export interface CharTargetMat {
  mat: LitMaterial;
  baseColor: THREE.Color;
  sootColor: THREE.Color;
}

export interface ChefRig {
  group: THREE.Group;
  chairGroup: THREE.Group;
  actorGroup: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  hatGroup: THREE.Group;
  eyeGroupL: THREE.Group;
  eyeGroupR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  blushMat: THREE.MeshBasicMaterial;
  charMats: CharTargetMat[];
  applyCharLevel: (level: number, emberGlow: number) => void;
}

/**
 * Stylized 3D Chef character with shared pre-merged BufferGeometries (~19 draw calls vs ~85!)
 * and frozen static sub-meshes for maximum mobile GPU throughput.
 */
export function buildChefCharacter(color: PlayerColor, assets: SharedAssetBank): ChefRig {
  const chef = new THREE.Group();
  const chairGroup = new THREE.Group();
  const actorGroup = new THREE.Group();
  chef.add(chairGroup, actorGroup);

  const apronHex = PLAYER_HEX[color] ?? PLAYER_HEX.blue;
  const hairHex = PLAYER_HAIR_HEX[color] ?? 0x4b3324;
  const scarfHex = PLAYER_SCARF_HEX[color] ?? 0xffe2a0;
  const low = assets.lowSpec;

  // Per-chef cloned materials so bomb charring affects ONLY the bombed player!
  const jacketMat = assets.jacketMat.clone();
  const skinMat = assets.skinMat.clone();
  const blushMat = assets.blushMat.clone();
  const cushionMat = makeMat(
    {
      color: apronHex,
      map: assets.cushionTex,
      roughness: 0.84,
    },
    low,
  );
  const apronMat = makeMat(
    {
      color: apronHex,
      map: assets.apronTex,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    },
    low,
  );
  const hairMat = makeMat({ color: hairHex, roughness: 0.82 }, low);
  const scarfMat = makeMat({ color: scarfHex, roughness: 0.68 }, low);
  const hatBandMat = makeMat({ map: assets.hatBandTex, roughness: 0.65 }, low);

  const charMats: CharTargetMat[] = [
    { mat: jacketMat, baseColor: jacketMat.color.clone(), sootColor: new THREE.Color(0x1f1916) },
    { mat: skinMat, baseColor: skinMat.color.clone(), sootColor: new THREE.Color(0x2a211c) },
    { mat: apronMat, baseColor: apronMat.color.clone(), sootColor: new THREE.Color(0x191311) },
    { mat: scarfMat, baseColor: scarfMat.color.clone(), sootColor: new THREE.Color(0x1d1613) },
    { mat: hairMat, baseColor: hairMat.color.clone(), sootColor: new THREE.Color(0x120d0b) },
    { mat: hatBandMat, baseColor: hatBandMat.color.clone(), sootColor: new THREE.Color(0x181310) },
  ];

  const _emberCol = new THREE.Color(0xff5212);
  const applyCharLevel = (level: number, emberGlow: number) => {
    const t = Math.max(0, Math.min(1, level));
    for (let i = 0; i < charMats.length; i++) {
      const item = charMats[i];
      item.mat.color.copy(item.baseColor).lerp(item.sootColor, t);
      if (emberGlow > 0.005) {
        item.mat.emissive.copy(_emberCol);
        item.mat.emissiveIntensity = emberGlow * 0.45;
      } else {
        item.mat.emissiveIntensity = 0;
      }
      if ('roughness' in item.mat) {
        if (item.mat === skinMat) {
          item.mat.roughness = 0.62 + t * 0.34;
        } else if (item.mat === jacketMat) {
          item.mat.roughness = 0.78 + t * 0.2;
        }
      }
    }
    blushMat.opacity = 0.62 * (1 - t);
  };

  // Pre-merged 3-draw-call Parisian bentwood café chair
  const chairWood = new THREE.Mesh(assets.chairWoodMergedGeo, assets.chairWoodMat);
  const chairGold = new THREE.Mesh(assets.chairGoldMergedGeo, assets.goldMat);
  const cushion = new THREE.Mesh(assets.chairCushionGeo, cushionMat);
  freezeObj(chairWood);
  freezeObj(chairGold);
  freezeObj(cushion);
  chairGroup.add(chairWood, chairGold, cushion);
  freezeObj(chairGroup);

  // Animatable torso group (pivots inside actorGroup so bomb launch flings the chef OFF the chair!)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.52, 0.02);
  actorGroup.add(bodyGroup);

  const torso = new THREE.Mesh(assets.chefTorsoCollarGeo, jacketMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  freezeObj(torso);

  const scarf = new THREE.Mesh(assets.chefScarfMergedGeo, scarfMat);
  freezeObj(scarf);

  const buttons = new THREE.Mesh(assets.chefButtonsMergedGeo, assets.pearlButtonMat);
  freezeObj(buttons);

  const apron = new THREE.Mesh(assets.chefApronMergedGeo, apronMat);
  freezeObj(apron);

  const spoon = new THREE.Mesh(assets.chefSpoonMergedGeo, assets.spoonWoodMat);
  freezeObj(spoon);

  bodyGroup.add(torso, scarf, buttons, apron, spoon);

  // Articulated arms using pre-merged upper arm, forearm jacket, and hand+fingers geometries
  const makeArm = (side: -1 | 1): { shoulderPivot: THREE.Group; elbowPivot: THREE.Group } => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.218, 0.395, 0.015);

    const upperArm = new THREE.Mesh(
      side === -1 ? assets.chefArmUpperGeoL : assets.chefArmUpperGeoR,
      jacketMat,
    );
    upperArm.castShadow = true;
    freezeObj(upperArm);
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.048, -0.186, 0.022);
    shoulderPivot.add(elbowPivot);

    const foreJacket = new THREE.Mesh(assets.chefForearmJacketGeo, jacketMat);
    foreJacket.castShadow = true;
    freezeObj(foreJacket);

    const cuffTrim = new THREE.Mesh(assets.chefCuffTrimGeo, apronMat);
    freezeObj(cuffTrim);

    const hand = new THREE.Mesh(
      side === -1 ? assets.chefHandGeoL : assets.chefHandGeoR,
      skinMat,
    );
    freezeObj(hand);

    elbowPivot.add(foreJacket, cuffTrim, hand);
    return { shoulderPivot, elbowPivot };
  };
  const armLBuilt = makeArm(-1);
  const armRBuilt = makeArm(1);
  const armL = armLBuilt.shoulderPivot;
  const armR = armRBuilt.shoulderPivot;
  const forearmL = armLBuilt.elbowPivot;
  const forearmR = armRBuilt.elbowPivot;
  bodyGroup.add(armL, armR);

  // Animatable head + pre-merged skin/hair/face features + pleated toque hat
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.52, 0.02);
  bodyGroup.add(headGroup);

  const headSkin = new THREE.Mesh(assets.chefHeadSkinGeo, skinMat);
  headSkin.castShadow = true;
  headSkin.receiveShadow = true;
  freezeObj(headSkin);
  headGroup.add(headSkin);

  const hasMustache = color === 'blue' || color === 'yellow';
  const hair = new THREE.Mesh(
    hasMustache ? assets.chefHairStacheGeo : assets.chefHairPlainGeo,
    hairMat,
  );
  freezeObj(hair);
  headGroup.add(hair);

  // Expressive glossy eyes wrapped in blink groups (scale.y animates blinks!)
  const eyeGroupL = new THREE.Group();
  eyeGroupL.position.set(-0.072, 0.165, 0.175);
  const eyeGroupR = new THREE.Group();
  eyeGroupR.position.set(0.072, 0.165, 0.175);

  const eyeL = new THREE.Mesh(assets.chefEyeGeo, assets.eyeMat);
  const shinesL = new THREE.Mesh(assets.chefEyeShinesGeo, assets.shineMat);
  freezeObj(eyeL);
  freezeObj(shinesL);
  eyeGroupL.add(eyeL, shinesL);

  const eyeR = new THREE.Mesh(assets.chefEyeGeo, assets.eyeMat);
  const shinesR = new THREE.Mesh(assets.chefEyeShinesGeo, assets.shineMat);
  freezeObj(eyeR);
  freezeObj(shinesR);
  eyeGroupR.add(eyeR, shinesR);

  // Animatable eyebrows
  const browL = new THREE.Mesh(assets.chefBrowGeo, hairMat);
  browL.position.set(-0.075, 0.222, 0.174);
  browL.rotation.z = 0.08;
  const browR = new THREE.Mesh(assets.chefBrowGeo, hairMat);
  browR.position.set(0.075, 0.222, 0.174);
  browR.rotation.z = -0.08;

  const blushes = new THREE.Mesh(assets.chefBlushesGeo, blushMat);
  freezeObj(blushes);

  const smile = new THREE.Mesh(assets.chefSmileGeo, assets.eyeMat);
  smile.position.set(0, 0.095, 0.175);
  smile.rotation.z = Math.PI;
  freezeObj(smile);
  headGroup.add(eyeGroupL, eyeGroupR, browL, browR, blushes, smile);

  // Taller sculpted 8-lobe pleated Toque Blanche chef hat (2 merged draw calls)
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.31, -0.015);
  hatGroup.rotation.z = color === 'blue' || color === 'green' ? 0.06 : -0.06;
  const hatBand = new THREE.Mesh(assets.chefHatBandGeo, hatBandMat);
  hatBand.castShadow = true;
  freezeObj(hatBand);

  const hatPuff = new THREE.Mesh(assets.chefHatPuffGeo, jacketMat);
  hatPuff.castShadow = true;
  freezeObj(hatPuff);
  hatGroup.add(hatBand, hatPuff);
  headGroup.add(hatGroup);

  return {
    group: chef,
    chairGroup,
    actorGroup,
    bodyGroup,
    headGroup,
    hatGroup,
    eyeGroupL,
    eyeGroupR,
    armL,
    armR,
    forearmL,
    forearmR,
    browL,
    browR,
    blushMat,
    charMats,
    applyCharLevel,
  };
}

export interface CakeMeshBundle {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  crumbMesh: THREE.Mesh;
  sootMesh: THREE.Mesh;
  glowRing: THREE.Mesh;
  sparkMesh: THREE.Mesh;
  sparkHalo: THREE.Mesh;
  fuseMesh: THREE.Mesh;
  hitProxy: THREE.Mesh;
  baseScale: number;
  bounceAmount: number;
  updateVisualState: (bitesLeft: number, exploded: boolean, isSelected: boolean) => void;
}

/**
 * Patisserie Strawberry Cake using pre-merged static decoration batches (~14 draw calls vs ~98!).
 */
export function buildCakeMesh(cakeId: string, assets: SharedAssetBank): CakeMeshBundle {
  const root = new THREE.Group();
  root.userData.cakeId = cakeId;

  const doily = new THREE.Mesh(assets.doilyGeo, assets.doilyMat);
  doily.rotation.x = -Math.PI / 2;
  doily.position.y = 0.004;
  doily.receiveShadow = true;
  freezeObj(doily);
  root.add(doily);

  const shadowDisk = new THREE.Mesh(assets.shadowDiskGeo, assets.shadowDiskMat);
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.y = 0.009;
  freezeObj(shadowDisk);
  root.add(shadowDisk);

  const glowRing = new THREE.Mesh(assets.glowRingGeo, assets.glowRingMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.018;
  glowRing.visible = false;
  root.add(glowRing);

  const stand = new THREE.Mesh(assets.cakeStandGeo, assets.cakeStandMat);
  stand.castShadow = true;
  stand.receiveShadow = true;
  freezeObj(stand);
  root.add(stand);

  const goldRim = new THREE.Mesh(assets.goldTrimRingGeo, assets.goldMat);
  goldRim.rotation.x = Math.PI / 2;
  goldRim.position.y = 0.111;
  freezeObj(goldRim);
  root.add(goldRim);

  const crumbMesh = new THREE.Mesh(assets.crumbGeo, assets.crumbMat);
  crumbMesh.rotation.x = -Math.PI / 2;
  crumbMesh.position.y = 0.113;
  crumbMesh.visible = false;
  freezeObj(crumbMesh);
  root.add(crumbMesh);

  const sootMesh = new THREE.Mesh(assets.crumbGeo, assets.sootMat);
  sootMesh.rotation.x = -Math.PI / 2;
  sootMesh.position.y = 0.118;
  sootMesh.visible = false;
  freezeObj(sootMesh);
  root.add(sootMesh);

  // Shrinkable multi-material patisserie cake body (pre-merged per material + frozen sub-matrices!)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.108;
  root.add(bodyGroup);

  const staticParts: Array<[THREE.BufferGeometry, THREE.Material, boolean]> = [
    [assets.cakePinkMergedGeo, assets.cakePinkMat, true],
    [assets.cakeSpongeBakedGeo, assets.cakeSpongeMat, true],
    [assets.cakeIcingBakedGeo, assets.cakeIcingMat, true],
    [assets.cakeChocGlazeMergedGeo, assets.chocolateGlazeMat, false],
    [assets.cakeCreamMergedGeo, assets.creamRosetteMat, false],
    [assets.cakeGoldBodyMergedGeo, assets.goldMat, false],
    [assets.cakeBerriesMergedGeo, assets.berryMat, false],
    [assets.cakeLeavesMergedGeo, assets.leafMat, false],
    [assets.cakeBlueberryMergedGeo, assets.blueberryMat, false],
    [assets.cakeWafersMergedGeo, assets.chocolateMat, false],
    [assets.cakePlaqueBakedGeo, assets.whiteChocMat, false],
  ];
  for (let i = 0; i < staticParts.length; i++) {
    const [geo, mat, shadows] = staticParts[i];
    const m = new THREE.Mesh(geo, mat);
    if (shadows) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    freezeObj(m);
    bodyGroup.add(m);
  }

  const fuseMesh = new THREE.Mesh(assets.fuseGeo, assets.fuseMat);
  fuseMesh.position.set(0, 0.162, 0);
  bodyGroup.add(fuseMesh);

  const sparkMesh = new THREE.Mesh(assets.sparkGeo, assets.sparkMat);
  sparkMesh.position.set(0.014, 0.244, 0.002);
  bodyGroup.add(sparkMesh);

  const sparkHalo = new THREE.Mesh(assets.sparkHaloGeo, assets.sparkHaloMat);
  sparkHalo.position.copy(sparkMesh.position);
  bodyGroup.add(sparkHalo);

  // Invisible raycast proxy for snappy touch/click selection
  const hitProxy = new THREE.Mesh(
    assets.hitProxyGeo,
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 0.2;
  hitProxy.userData.cakeId = cakeId;
  freezeObj(hitProxy);
  root.add(hitProxy);

  const bundle: CakeMeshBundle = {
    root,
    bodyGroup,
    crumbMesh,
    sootMesh,
    glowRing,
    sparkMesh,
    sparkHalo,
    fuseMesh,
    hitProxy,
    baseScale: 1.0,
    bounceAmount: 0.22,
    updateVisualState: (bitesLeft: number, exploded: boolean, isSelected: boolean) => {
      glowRing.visible = isSelected && !exploded && bitesLeft > 0;
      sootMesh.visible = exploded;
      crumbMesh.visible = !exploded && bitesLeft < 3;

      if (exploded || bitesLeft <= 0) {
        bodyGroup.visible = false;
        sparkMesh.visible = false;
        sparkHalo.visible = false;
        return;
      }

      bodyGroup.visible = true;
      sparkMesh.visible = true;
      sparkHalo.visible = true;
      bundle.baseScale = bitesLeft === 3 ? 1.0 : bitesLeft === 2 ? 0.8 : 0.6;
    },
  };

  return bundle;
}
