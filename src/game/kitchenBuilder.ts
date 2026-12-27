import * as THREE from 'three';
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
  } = {},
): THREE.CanvasTexture {
  const {
    repeatX = 1,
    repeatY = 1,
    srgb = true,
    anisotropy = 4,
    wrap = THREE.RepeatWrapping,
    mipmaps = true,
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
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  if (!mipmaps) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  return tex;
}

export interface SharedAssetBank {
  textures: THREE.Texture[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  cakeStandGeo: THREE.LatheGeometry;
  goldTrimRingGeo: THREE.TorusGeometry;
  cakeStandMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  cakePinkMat: THREE.MeshPhysicalMaterial;
  cakeSpongeMat: THREE.MeshStandardMaterial;
  cakeIcingMat: THREE.MeshPhysicalMaterial;
  berryMat: THREE.MeshPhysicalMaterial;
  leafMat: THREE.MeshStandardMaterial;
  chocolateMat: THREE.MeshStandardMaterial;
  fuseMat: THREE.MeshStandardMaterial;
  sparkMat: THREE.MeshBasicMaterial;
  sparkHaloMat: THREE.MeshBasicMaterial;
  creamRosetteMat: THREE.MeshStandardMaterial;
  shadowDiskMat: THREE.MeshBasicMaterial;
  doilyMat: THREE.MeshStandardMaterial;
  crumbMat: THREE.MeshStandardMaterial;
  sootMat: THREE.MeshStandardMaterial;
  glowRingMat: THREE.MeshBasicMaterial;
  // Shared chef materials & textures
  jacketTex: THREE.CanvasTexture;
  apronTex: THREE.CanvasTexture;
  hatBandTex: THREE.CanvasTexture;
  chairWoodMat: THREE.MeshStandardMaterial;
  jacketMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  shineMat: THREE.MeshBasicMaterial;
  blushMat: THREE.MeshBasicMaterial;
  pearlButtonMat: THREE.MeshStandardMaterial;
  spoonWoodMat: THREE.MeshStandardMaterial;
  // Shared centerpiece dome pendant lamp assets
  lampShadeOuterMat: THREE.MeshStandardMaterial;
  lampShadeInnerMat: THREE.MeshStandardMaterial;
  lampCordMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshBasicMaterial;
  lampConeMat: THREE.MeshBasicMaterial;
  lampShadeGeo: THREE.LatheGeometry;
  lampCapGeo: THREE.CylinderGeometry;
  lampRimGeo: THREE.TorusGeometry;
  lampCordGeo: THREE.CylinderGeometry;
  lampBulbGeo: THREE.SphereGeometry;
  lampConeGeo: THREE.ConeGeometry;
  // Shared cake geometries
  lowerCakeGeo: THREE.CylinderGeometry;
  midCakeGeo: THREE.CylinderGeometry;
  topIcingGeo: THREE.CylinderGeometry;
  pipingRimGeo: THREE.TorusGeometry;
  dripGeo: THREE.LatheGeometry;
  rosetteGeo: THREE.LatheGeometry;
  berryGeo: THREE.LatheGeometry;
  leafGeo: THREE.ConeGeometry;
  waferGeo: THREE.CylinderGeometry;
  pearlGeo: THREE.SphereGeometry;
  grommetGeo: THREE.CylinderGeometry;
  fuseGeo: THREE.TubeGeometry;
  sparkGeo: THREE.OctahedronGeometry;
  sparkHaloGeo: THREE.SphereGeometry;
  shadowDiskGeo: THREE.PlaneGeometry;
  doilyGeo: THREE.PlaneGeometry;
  crumbGeo: THREE.PlaneGeometry;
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

  // Soft baked radial contact shadow
  const contactShadowTex = regTex(
    makeCanvasTexture(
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
    ),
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
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: maxAniso },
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
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: maxAniso },
    ),
  );

  // Fluted buttercream side texture + bump map
  const cakeSideTex = regTex(
    makeCanvasTexture(
      512,
      256,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#FFACC4');
        g.addColorStop(0.45, '#F27BA0');
        g.addColorStop(1, '#CE5478');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Soft vertical buttercream ribbon ridges
        const flutes = 24;
        const fw = w / flutes;
        for (let i = 0; i < flutes; i++) {
          const fg = ctx.createLinearGradient(i * fw, 0, (i + 1) * fw, 0);
          fg.addColorStop(0, 'rgba(130, 30, 62, 0.14)');
          fg.addColorStop(0.45, 'rgba(255, 232, 240, 0.22)');
          fg.addColorStop(1, 'rgba(130, 30, 62, 0.12)');
          ctx.fillStyle = fg;
          ctx.fillRect(i * fw, 0, fw, h);
        }

        // Cream piping wave & pearlescent bead border
        ctx.strokeStyle = 'rgba(255, 248, 234, 0.9)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const y = h * 0.56 + Math.sin((x / w) * Math.PI * 10) * 16;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.fillStyle = '#FFF6E6';
        for (let i = 0; i < 20; i++) {
          const px = ((i + 0.5) / 20) * w;
          ctx.beginPath();
          ctx.arc(px, h - 18, 9, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      { repeatX: 2, srgb: true, anisotropy: maxAniso },
    ),
  );

  const cakeSideBumpTex = regTex(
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
          fg.addColorStop(0, '#383838');
          fg.addColorStop(0.5, '#D8D8D8');
          fg.addColorStop(1, '#383838');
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

  // Tactile layered vanilla sponge + raspberry jam + buttercream filling texture + bump
  const spongeTex = regTex(
    makeCanvasTexture(
      512,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#F5CF8E';
        ctx.fillRect(0, 0, w, h);
        // Toasted crust shading top/bottom
        const topShade = ctx.createLinearGradient(0, 0, 0, 48);
        topShade.addColorStop(0, 'rgba(168, 102, 34, 0.35)');
        topShade.addColorStop(1, 'rgba(168, 102, 34, 0)');
        ctx.fillStyle = topShade;
        ctx.fillRect(0, 0, w, 48);

        // Airy baked sponge pores
        for (let i = 0; i < 420; i++) {
          const x = (i * 73) % w;
          const y = (i * 41) % h;
          const r = 1.6 + (i % 4) * 1.1;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(168, 106, 38, 0.42)' : 'rgba(255, 240, 200, 0.4)';
          ctx.beginPath();
          ctx.ellipse(x, y, r * 1.25, r * 0.85, (i % 5) * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Cream layer & ruby raspberry jam ribbon right through the middle!
        ctx.fillStyle = '#FFF5E0';
        ctx.fillRect(0, h * 0.38, w, h * 0.14);
        ctx.fillStyle = '#D92E58';
        ctx.fillRect(0, h * 0.5, w, h * 0.08);
        ctx.fillStyle = '#FFF2D6';
        ctx.fillRect(0, h - 22, w, 22);
      },
      { repeatX: 2, srgb: true, anisotropy: maxAniso },
    ),
  );

  const spongeBumpTex = regTex(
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
          ctx.fillStyle = i % 2 === 0 ? '#404040' : '#707070';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#E8E8E8';
        ctx.fillRect(0, h * 0.38, w, h * 0.14);
      },
      { repeatX: 2, srgb: false },
    ),
  );

  // Realistic glossy seed-speckled strawberry texture
  const berryTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#FF4757');
        g.addColorStop(0.55, '#DC1B34');
        g.addColorStop(1, '#9E0E24');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Tiny golden-yellow achenes (seeds)
        for (let row = 0; row < 8; row++) {
          for (let col = 0; col < 10; col++) {
            const x = ((col + (row % 2) * 0.5) / 10) * w;
            const y = 26 + row * 26;
            ctx.fillStyle = 'rgba(255, 224, 130, 0.86)';
            ctx.beginPath();
            ctx.ellipse(x, y, 2.2, 4.2, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
      { srgb: true, anisotropy: maxAniso },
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
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, mipmaps: false },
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
      { srgb: true, wrap: THREE.ClampToEdgeWrapping, mipmaps: false },
    ),
  );

  // Tailored double-breasted chef jacket linen texture
  const jacketTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#FBF7F0';
        ctx.fillRect(0, 0, w, h);
        // Subtle woven linen grain
        ctx.fillStyle = 'rgba(180, 160, 140, 0.08)';
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
        for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);
        // Crisp lapel seam center line
        ctx.strokeStyle = 'rgba(195, 178, 158, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(w / 2, 0);
        ctx.lineTo(w / 2, h);
        ctx.stroke();
      },
      { srgb: true, anisotropy: maxAniso },
    ),
  );

  // Woven apron fabric texture with white stitching border & pocket detail
  const apronTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
        for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 1, h);
        // Dashed white tailor stitching around border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 5;
        ctx.setLineDash([12, 8]);
        ctx.strokeRect(14, 14, w - 28, h - 28);
        // Front pocket outline
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(58, 132, w - 116, 86);
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
        ctx.fillRect(58, 132, w - 116, 12);
      },
      { srgb: true, anisotropy: maxAniso },
    ),
  );

  // Pleated satin chef toque headband texture with gold stripe
  const hatBandTex = regTex(
    makeCanvasTexture(
      256,
      64,
      (ctx, w, h) => {
        ctx.fillStyle = '#FCF9F2';
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 12) {
          ctx.fillStyle = 'rgba(180, 165, 145, 0.16)';
          ctx.fillRect(x, 0, 2, h);
        }
        ctx.fillStyle = '#D6A44C';
        ctx.fillRect(0, h - 12, w, 6);
      },
      { repeatX: 2, srgb: true, anisotropy: maxAniso },
    ),
  );

  // Elegant fluted porcelain pedestal cake stand profile
  const standProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.105, 0.0),
    new THREE.Vector2(0.102, 0.012),
    new THREE.Vector2(0.072, 0.022),
    new THREE.Vector2(0.036, 0.044),
    new THREE.Vector2(0.048, 0.056), // decorative beaded ring
    new THREE.Vector2(0.032, 0.068),
    new THREE.Vector2(0.036, 0.082),
    new THREE.Vector2(0.07, 0.091),
    new THREE.Vector2(0.172, 0.096),
    new THREE.Vector2(0.184, 0.11),
    new THREE.Vector2(0.166, 0.113),
    new THREE.Vector2(0.0, 0.105),
  ];
  const cakeStandGeo = regGeo(new THREE.LatheGeometry(standProfile, 28));
  const goldTrimRingGeo = regGeo(new THREE.TorusGeometry(0.18, 0.0055, 8, 32));

  // Teardrop frosting drip profile
  const dripProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.015, 0.006),
    new THREE.Vector2(0.019, 0.02),
    new THREE.Vector2(0.014, 0.04),
    new THREE.Vector2(0.018, 0.06),
    new THREE.Vector2(0.0, 0.062),
  ];
  const dripGeo = regGeo(new THREE.LatheGeometry(dripProfile, 10));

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
  const rosetteGeo = regGeo(new THREE.LatheGeometry(rosetteProfile, 10));

  // Plump sculpted strawberry profile
  const berryProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.016, 0.003),
    new THREE.Vector2(0.026, 0.016),
    new THREE.Vector2(0.024, 0.032),
    new THREE.Vector2(0.014, 0.048),
    new THREE.Vector2(0.0, 0.056),
  ];
  const berryGeo = regGeo(new THREE.LatheGeometry(berryProfile, 12));

  // Curved braided bomb fuse
  const fuseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.005, 0.026, 0.004),
    new THREE.Vector3(0.022, 0.052, -0.004),
    new THREE.Vector3(0.014, 0.078, 0.002),
  ]);
  const fuseGeo = regGeo(new THREE.TubeGeometry(fuseCurve, 12, 0.0065, 7, false));

  // Shared PBR Materials
  const cakeStandMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.16, metalness: 0.08 }),
  );
  const goldMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xdfb154, roughness: 0.22, metalness: 0.9 }),
  );
  const cakePinkMat = regMat(
    new THREE.MeshPhysicalMaterial({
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
    new THREE.MeshStandardMaterial({
      map: spongeTex,
      bumpMap: spongeBumpTex,
      bumpScale: 0.012,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const cakeIcingMat = regMat(
    new THREE.MeshPhysicalMaterial({
      map: cakeTopTex,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.92,
      clearcoatRoughness: 0.14,
    }),
  );
  const berryMat = regMat(
    new THREE.MeshPhysicalMaterial({
      map: berryTex,
      roughness: 0.28,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.2,
    }),
  );
  const leafMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x3b8a28, roughness: 0.65, metalness: 0.0 }),
  );
  const chocolateMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x4b2a19, roughness: 0.38, metalness: 0.04 }),
  );
  const fuseMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x8f6239, roughness: 0.92, metalness: 0.0 }),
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
    new THREE.MeshStandardMaterial({ color: 0xfff7ea, roughness: 0.58, metalness: 0.0 }),
  );
  const shadowDiskMat = regMat(
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false }),
  );
  const doilyMat = regMat(
    new THREE.MeshStandardMaterial({
      map: laceDoilyTex,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const crumbMat = regMat(
    new THREE.MeshStandardMaterial({
      map: crumbTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.9,
    }),
  );
  const sootMat = regMat(
    new THREE.MeshStandardMaterial({
      map: sootTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.98,
    }),
  );
  const glowRingMat = regMat(
    new THREE.MeshBasicMaterial({ color: 0xffcf45, transparent: true, opacity: 0.9 }),
  );

  // Shared chef materials
  const chairWoodMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x6f4326, roughness: 0.56, metalness: 0.04 }),
  );
  const jacketMat = regMat(
    new THREE.MeshStandardMaterial({ map: jacketTex, roughness: 0.78, metalness: 0.0 }),
  );
  const skinMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xf6cdb0, roughness: 0.62, metalness: 0.0 }),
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
    new THREE.MeshStandardMaterial({ color: 0xc28b52, roughness: 0.66, metalness: 0.0 }),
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
  const lampShadeGeo = regGeo(new THREE.LatheGeometry(lampShadeProfile, 32));
  const lampCapGeo = regGeo(new THREE.CylinderGeometry(0.075, 0.115, 0.12, 18));
  const lampRimGeo = regGeo(new THREE.TorusGeometry(0.578, 0.017, 10, 36));
  const lampCordGeo = regGeo(new THREE.CylinderGeometry(0.018, 0.018, 1.32, 8));
  const lampBulbGeo = regGeo(new THREE.SphereGeometry(0.108, 14, 12));
  const lampConeGeo = regGeo(new THREE.ConeGeometry(2.55, 2.75, 28, 1, true));

  const lampShadeOuterMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x241c19,
      roughness: 0.3,
      metalness: 0.68,
      side: THREE.FrontSide,
    }),
  );
  const lampShadeInnerMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffc666,
      emissiveIntensity: 1.05,
      roughness: 0.36,
      side: THREE.BackSide,
    }),
  );
  const lampCordMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x1a1310, roughness: 0.88 }),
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

  // Reusable cake sub-geometries
  const lowerCakeGeo = regGeo(new THREE.CylinderGeometry(0.136, 0.138, 0.062, 24));
  const midCakeGeo = regGeo(new THREE.CylinderGeometry(0.135, 0.135, 0.052, 24));
  const topIcingGeo = regGeo(new THREE.CylinderGeometry(0.141, 0.137, 0.032, 24));
  const pipingRimGeo = regGeo(new THREE.TorusGeometry(0.134, 0.011, 8, 28));
  const leafGeo = regGeo(new THREE.ConeGeometry(0.016, 0.012, 5));
  const waferGeo = regGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.072, 8));
  const pearlGeo = regGeo(new THREE.SphereGeometry(0.0085, 6, 5));
  const grommetGeo = regGeo(new THREE.CylinderGeometry(0.02, 0.024, 0.018, 12));
  const sparkGeo = regGeo(new THREE.OctahedronGeometry(0.02, 0));
  const sparkHaloGeo = regGeo(new THREE.SphereGeometry(0.042, 8, 6));
  const shadowDiskGeo = regGeo(new THREE.PlaneGeometry(0.46, 0.46));
  const doilyGeo = regGeo(new THREE.PlaneGeometry(0.48, 0.48));
  const crumbGeo = regGeo(new THREE.PlaneGeometry(0.32, 0.32));
  const glowRingGeo = regGeo(new THREE.TorusGeometry(0.215, 0.014, 8, 32));
  const hitProxyGeo = regGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.38, 12));

  return {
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
    lowerCakeGeo,
    midCakeGeo,
    topIcingGeo,
    pipingRimGeo,
    dripGeo,
    rosetteGeo,
    berryGeo,
    leafGeo,
    waferGeo,
    pearlGeo,
    grommetGeo,
    fuseGeo,
    sparkGeo,
    sparkHaloGeo,
    shadowDiskGeo,
    doilyGeo,
    crumbGeo,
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

  // Rich procedural bakery textures (all lit properly so dark areas look authentic!)
  const tileTex = regTex(
    makeCanvasTexture(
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

  // Rich warm walnut tabletop texture (512x512 for crisp lamp-lit grain!)
  const woodTex = regTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = '#8F5A34';
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 2) {
          const wave = Math.sin(y * 0.08) * 18 + Math.cos(y * 0.27) * 9 + Math.sin(y * 0.7) * 4;
          const r = Math.min(255, Math.max(0, 148 + wave));
          const g = Math.min(255, Math.max(0, 94 + wave * 0.7));
          const b = Math.min(255, Math.max(0, 56 + wave * 0.5));
          ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
          ctx.fillRect(0, y, w, 2);
        }
        // Plank seams & slight plank tint variation
        const planks = 5;
        const ph = h / planks;
        ctx.strokeStyle = 'rgba(42, 20, 8, 0.42)';
        ctx.lineWidth = 3;
        for (let i = 1; i < planks; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,180,0.04)' : 'rgba(20,8,0,0.06)';
          ctx.fillRect(0, i * ph, w, ph);
          ctx.beginPath();
          ctx.moveTo(0, i * ph);
          ctx.lineTo(w, i * ph);
          ctx.stroke();
        }
        // Subtle wood knot oval
        ctx.strokeStyle = 'rgba(62, 30, 12, 0.34)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(w * 0.62, h * 0.32, 38, 12, 0.08, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(w * 0.62, h * 0.32, 22, 6, 0.08, 0, Math.PI * 2);
        ctx.stroke();
      },
      { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAnisotropy },
    ),
  );

  const woodBumpTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 2) {
          const v = 128 + Math.sin(y * 0.14) * 28 + Math.cos(y * 0.46) * 16;
          const c = Math.max(0, Math.min(255, v | 0));
          ctx.fillStyle = `rgb(${c},${c},${c})`;
          ctx.fillRect(0, y, w, 2);
        }
        ctx.strokeStyle = '#252525';
        ctx.lineWidth = 3;
        for (let i = 1; i < 5; i++) {
          ctx.beginPath();
          ctx.moveTo(0, (i * h) / 5);
          ctx.lineTo(w, (i * h) / 5);
          ctx.stroke();
        }
      },
      { repeatX: 1, repeatY: 1, srgb: false },
    ),
  );

  const tableRunnerTex = regTex(
    makeCanvasTexture(
      512,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#F5E7D0';
        ctx.fillRect(0, 0, w, h);
        // Classic bakery gingham weave
        ctx.fillStyle = 'rgba(218, 108, 132, 0.36)';
        const cell = 32;
        for (let r = 0; r < h / cell; r++) {
          for (let c = 0; c < w / cell; c++) {
            if ((r + c) % 2 === 0) {
              ctx.fillRect(c * cell, r * cell, cell, cell);
            }
          }
        }
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 2, h);
        // Gold embroidered borders
        ctx.fillStyle = '#D6A44C';
        ctx.fillRect(0, 0, w, 12);
        ctx.fillRect(0, h - 12, w, 12);
        ctx.fillStyle = '#8F5B2B';
        ctx.fillRect(0, 12, w, 3);
        ctx.fillRect(0, h - 15, w, 3);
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
          ctx.strokeStyle = 'rgba(42, 26, 16, 0.32)';
          ctx.lineWidth = 4;
          ctx.strokeRect(tx + 2, ty + 2, half - 4, half - 4);
        };
        drawTile(0, 0, '#9A785B', '#846247');
        drawTile(half, 0, '#C7B099', '#B39B83');
        drawTile(0, half, '#C7B099', '#B39B83');
        drawTile(half, half, '#9A785B', '#846247');

        ctx.fillStyle = '#6E4A30';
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
    ),
  );

  // Cozy moonlit starry night outside window (matches the moody lamp-lit room!)
  const windowNightTex = regTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#0B1328');
        sky.addColorStop(0.6, '#1B2848');
        sky.addColorStop(1, '#2B364C');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        // Soft moon glow
        const moonGlow = ctx.createRadialGradient(w * 0.72, h * 0.28, 12, w * 0.72, h * 0.28, 86);
        moonGlow.addColorStop(0, 'rgba(235, 240, 255, 0.42)');
        moonGlow.addColorStop(1, 'rgba(130, 160, 220, 0)');
        ctx.fillStyle = moonGlow;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#EEF3FF';
        ctx.beginPath();
        ctx.arc(w * 0.72, h * 0.28, 22, 0, Math.PI * 2);
        ctx.fill();
        // Distant stars
        ctx.fillStyle = 'rgba(255, 252, 232, 0.85)';
        for (let i = 0; i < 24; i++) {
          const sx = (i * 53) % w;
          const sy = (i * 31) % (h * 0.65);
          ctx.beginPath();
          ctx.arc(sx, sy, (i % 3) * 0.7 + 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
        // Dark distant hills
        ctx.fillStyle = '#0D1422';
        ctx.beginPath();
        ctx.arc(55, 252, 88, Math.PI, 0);
        ctx.arc(195, 256, 98, Math.PI, 0);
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
    ),
  );

  const menuBoardTex = regTex(
    makeCanvasTexture(
      256,
      160,
      (ctx, w, h) => {
        ctx.fillStyle = '#2B3532';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(240,228,204,0.32)';
        ctx.lineWidth = 3;
        ctx.strokeRect(12, 12, w - 24, h - 24);
        ctx.fillStyle = '#F2E5CE';
        ctx.textAlign = 'center';
        ctx.font = '700 30px "Fredoka", system-ui, sans-serif';
        ctx.fillText('PASTA', w / 2, 62);
        ctx.fillStyle = '#E89AB0';
        ctx.fillText('RULETİ', w / 2, 100);
        ctx.fillStyle = 'rgba(242,229,206,0.7)';
        ctx.font = '600 15px "Nunito", system-ui, sans-serif';
        ctx.fillText('Gece Fırını', w / 2, 130);
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping },
    ),
  );

  const flourLabelTex = regTex(
    makeCanvasTexture(
      128,
      96,
      (ctx, w, h) => {
        ctx.fillStyle = '#E5D5BC';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#8A6039';
        ctx.lineWidth = 5;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = '#5B3A1E';
        ctx.font = '700 36px "Fredoka", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('UN', w / 2, h / 2 + 2);
      },
      { srgb: true, wrap: THREE.ClampToEdgeWrapping },
    ),
  );

  // Shared lit kitchen materials
  const peachWallMat = regMat(
    new THREE.MeshStandardMaterial({ map: wallPlasterTex, roughness: 0.94, metalness: 0.0 }),
  );
  const tileMat = regMat(
    new THREE.MeshStandardMaterial({
      map: tileTex,
      bumpMap: tileBumpTex,
      bumpScale: 0.015,
      roughness: 0.3,
      metalness: 0.04,
    }),
  );
  const woodMat = regMat(
    new THREE.MeshStandardMaterial({
      map: woodTex,
      bumpMap: woodBumpTex,
      bumpScale: 0.014,
      roughness: 0.42,
      metalness: 0.04,
    }),
  );
  const darkWoodMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x4b2c1a, roughness: 0.56, metalness: 0.05 }),
  );
  const cabinetMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x56736a, roughness: 0.68, metalness: 0.02 }),
  );
  const ceilingMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x3b2820, roughness: 0.96, metalness: 0.0 }),
  );
  const floorMat = regMat(
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.64, metalness: 0.03 }),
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
    new THREE.MeshStandardMaterial({
      color: 0xdce6f0,
      roughness: 0.14,
      metalness: 0.08,
      transparent: true,
      opacity: 0.32,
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

  const tableShadow = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(3.6, 3.6)),
    assets.shadowDiskMat,
  );
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.y = 0.008;
  group.add(tableShadow);

  // Ceiling + dark timber beams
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
    splash.receiveShadow = true;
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

  // Moonlit Night Window on Left Wall (faint cool night sky glow, NOT blinding!)
  const windowFrame = new THREE.Group();
  windowFrame.position.set(-halfW + 0.04, 1.98, 0);
  windowFrame.rotation.y = Math.PI / 2;
  const winGlass = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(1.74, 1.32)),
    regMat(
      new THREE.MeshBasicMaterial({
        map: windowNightTex,
        color: 0xaab8d8,
      }),
    ),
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

  // Vintage bakery wall clock (LIT standard material so it dims naturally in darkness!)
  const clock = new THREE.Mesh(
    regGeo(new THREE.CircleGeometry(0.32, 24)),
    regMat(new THREE.MeshStandardMaterial({ map: clockFaceTex, roughness: 0.72 })),
  );
  clock.position.set(0, 2.72, -halfD + 0.03);
  group.add(clock);

  // Festive bunting flags (LIT standard material)
  const bunting = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(5.2, 0.72)),
    regMat(
      new THREE.MeshStandardMaterial({
        map: buntingTex,
        transparent: true,
        alphaTest: 0.1,
        roughness: 0.9,
      }),
    ),
  );
  bunting.position.set(0, 3.22, -halfD + 0.04);
  group.add(bunting);

  // Wooden-framed Pasta Ruleti chalkboard (LIT standard material)
  const boardGroup = new THREE.Group();
  boardGroup.position.set(halfW - 0.04, 2.68, 0);
  boardGroup.rotation.y = -Math.PI / 2;
  const boardFrame = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.48, 0.94, 0.06)), darkWoodMat);
  const boardFace = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(1.36, 0.82)),
    regMat(new THREE.MeshStandardMaterial({ map: menuBoardTex, roughness: 0.86 })),
  );
  boardFace.position.z = 0.032;
  boardGroup.add(boardFrame, boardFace);
  group.add(boardGroup);

  // Surrounding Countertops + Cabinets + Brass Knobs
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

  // Props
  const pinBodyGeo = regGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.36, 10));
  const pinHandleGeo = regGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.11, 8));
  const potBodyGeo = regGeo(new THREE.CylinderGeometry(0.16, 0.145, 0.17, 14));
  const potRimGeo = regGeo(new THREE.TorusGeometry(0.16, 0.01, 6, 14));
  const potLidGeo = regGeo(new THREE.CylinderGeometry(0.15, 0.16, 0.03, 14));
  const potKnobGeo = regGeo(new THREE.SphereGeometry(0.028, 8, 8));
  const potEarGeo = regGeo(new THREE.BoxGeometry(0.06, 0.02, 0.05));
  const panMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x35373b, roughness: 0.38, metalness: 0.8 }),
  );
  const bagMat = regMat(new THREE.MeshStandardMaterial({ color: 0xc2a37a, roughness: 0.94 }));
  const bagLabelMat = regMat(
    new THREE.MeshStandardMaterial({ map: flourLabelTex, roughness: 0.88 }),
  );
  const crockMat = regMat(new THREE.MeshStandardMaterial({ color: 0xd9a0a8, roughness: 0.34 }));
  const appleRedMat = regMat(new THREE.MeshStandardMaterial({ color: 0xb82e34, roughness: 0.34 }));
  const appleGreenMat = regMat(new THREE.MeshStandardMaterial({ color: 0x549841, roughness: 0.38 }));
  const lemonMat = regMat(new THREE.MeshStandardMaterial({ color: 0xdab93a, roughness: 0.44 }));
  const tomatoMat = regMat(new THREE.MeshStandardMaterial({ color: 0xc73328, roughness: 0.32 }));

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
    group.add(bg);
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

  // Round Honey-Walnut Central Game Table (smooth beveled LatheGeometry!)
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
    regGeo(new THREE.LatheGeometry(tableProfile, 28)),
    darkWoodMat,
  );
  tablePedestal.castShadow = true;
  tablePedestal.receiveShadow = true;
  group.add(tablePedestal);

  const tableTop = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(1.34, 1.34, 0.09, 40)),
    woodMat,
  );
  tableTop.position.set(0, 0.735, 0);
  tableTop.receiveShadow = true;
  tableTop.castShadow = true;
  group.add(tableTop);

  const tableRim = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(1.34, 0.032, 10, 44)),
    darkWoodMat,
  );
  tableRim.rotation.x = Math.PI / 2;
  tableRim.position.set(0, 0.742, 0);
  group.add(tableRim);

  // Decorative brass outer bevel & center inlay medallion
  const outerBrassRing = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(1.26, 0.008, 6, 44)),
    brassMat,
  );
  outerBrassRing.rotation.x = Math.PI / 2;
  outerBrassRing.position.set(0, 0.781, 0);
  group.add(outerBrassRing);

  const inlayRing = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.46, 0.009, 6, 36)),
    brassMat,
  );
  inlayRing.rotation.x = Math.PI / 2;
  inlayRing.position.set(0, 0.782, 0);
  group.add(inlayRing);

  // Cozy gingham linen table runner
  const runnerMat = regMat(
    new THREE.MeshStandardMaterial({
      map: tableRunnerTex,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const runner = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(2.62, 0.56)), runnerMat);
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

  // Ceiling medallion rosette (sits flush at ceiling y = 3.7)
  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.09, 20),
    assets.goldMat,
  );
  canopy.position.set(0, 3.655, 0);

  // Braided cord + decorative upper brass ring
  const cord = new THREE.Mesh(assets.lampCordGeo, assets.lampCordMat);
  cord.position.set(0, 3.04, 0);

  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.015, 8, 18),
    assets.goldMat,
  );
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, 2.74, 0);

  // Stepped brass cap sitting on top of the wide dome
  const cap = new THREE.Mesh(assets.lampCapGeo, assets.goldMat);
  cap.position.set(0, 2.66, 0);

  // Wide vintage dome shade (outer dark metal + glowing warm enamel interior)
  const shadeOuter = new THREE.Mesh(assets.lampShadeGeo, assets.lampShadeOuterMat);
  shadeOuter.position.set(0, 2.31, 0);

  const shadeInner = new THREE.Mesh(assets.lampShadeGeo, assets.lampShadeInnerMat);
  shadeInner.position.set(0, 2.31, 0);

  // Heavy antique-gold bottom trim rim & decorative brass rivets ring
  const rim = new THREE.Mesh(assets.lampRimGeo, assets.goldMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 2.31, 0);

  const bandRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.455, 0.012, 8, 32),
    assets.goldMat,
  );
  bandRing.rotation.x = Math.PI / 2;
  bandRing.position.set(0, 2.46, 0);

  // Large warm Edison bulb + subtle glowing glass diffuser dome
  const bulb = new THREE.Mesh(assets.lampBulbGeo, assets.lampBulbMat);
  bulb.position.set(0, 2.35, 0);

  // Broad soft volumetric light cone covering table + all seated players
  const cone = new THREE.Mesh(assets.lampConeGeo, assets.lampConeMat);
  cone.position.set(0, 1.0, 0);

  const target = new THREE.Object3D();
  target.position.set(0, 0.72, 0);

  // Single primary shadow-casting SpotLight wide enough to clearly reveal every player at the table
  // while keeping rear kitchen walls & corners moody and dim.
  const baseSpotIntensity = 22.0;
  const spotLight = new THREE.SpotLight(0xffcf87, baseSpotIntensity, 5.9, Math.PI * 0.43, 0.78, 1.45);
  spotLight.position.set(0, 2.46, 0);
  spotLight.target = target;
  spotLight.castShadow = castShadow;
  spotLight.shadow.mapSize.width = shadowSize;
  spotLight.shadow.mapSize.height = shadowSize;
  spotLight.shadow.camera.near = 0.45;
  spotLight.shadow.camera.far = 6.0;
  spotLight.shadow.bias = -0.0005;
  spotLight.shadow.normalBias = 0.022;

  // Short-range warm grazing bulb fill so players' upper faces & hats glow gently beneath the dome
  const baseFillIntensity = 3.2;
  const fillPoint = new THREE.PointLight(0xffc970, baseFillIntensity, 3.8, 2);
  fillPoint.position.set(0, 2.22, 0);

  group.add(
    canopy,
    cord,
    collarRing,
    cap,
    shadeOuter,
    shadeInner,
    rim,
    bandRing,
    bulb,
    cone,
    target,
    spotLight,
    fillPoint,
  );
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
  mat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  sootColor: THREE.Color;
}

export interface ChefRig {
  group: THREE.Group;
  chairGroup: THREE.Group;
  actorGroup: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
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
 * Ultra-detailed composite stylized 3D Chef character with:
 * - Bentwood café bistro chair with turned legs, curved spindle back & tufted cushion
 * - Sculpted double-breasted chef coat, neckerchief scarf, 6 brass buttons & stitched apron
 * - Tiny wooden spoon peeking out of apron pocket
 * - Redesigned multi-part articulated arms (shoulder cap, upper sleeve, elbow joint,
 *   bent forearm, crisp rolled cuff, wrist, rounded palm, 4 curled fingers & opposable thumb)
 * - Expressive face with ears, distinct hair bangs/color, animated eyebrows, catchlight eyes
 * - Pleated fluted Toque Blanche chef hat with gold headband stripe
 * - Per-chef clonable materials for realistic bomb charring/blackening without affecting other players
 */
export function buildChefCharacter(color: PlayerColor, assets: SharedAssetBank): ChefRig {
  const chef = new THREE.Group();
  const chairGroup = new THREE.Group();
  const actorGroup = new THREE.Group();
  chef.add(chairGroup, actorGroup);

  const apronHex = PLAYER_HEX[color] ?? PLAYER_HEX.blue;
  const hairHex = PLAYER_HAIR_HEX[color] ?? 0x4b3324;
  const scarfHex = PLAYER_SCARF_HEX[color] ?? 0xffe2a0;

  // Per-chef cloned materials so bomb charring affects ONLY the bombed player!
  const jacketMat = assets.jacketMat.clone();
  const skinMat = assets.skinMat.clone();
  const blushMat = assets.blushMat.clone();
  const cushionMat = new THREE.MeshStandardMaterial({ color: apronHex, roughness: 0.88 });
  const apronMat = new THREE.MeshStandardMaterial({
    color: apronHex,
    map: assets.apronTex,
    roughness: 0.72,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.82 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: scarfHex, roughness: 0.68 });
  const hatBandMat = new THREE.MeshStandardMaterial({
    map: assets.hatBandTex,
    roughness: 0.65,
  });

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
      // Slightly more matte/sooty when charred
      if (item.mat === skinMat) {
        item.mat.roughness = 0.62 + t * 0.34;
      } else if (item.mat === jacketMat) {
        item.mat.roughness = 0.78 + t * 0.2;
      }
    }
    blushMat.opacity = 0.62 * (1 - t);
  };

  // Bentwood café chair (4 turned legs, contoured seat, tufted cushion, curved arched backrest)
  const legGeo = new THREE.CylinderGeometry(0.022, 0.017, 0.45, 8);
  const legCoords: [number, number][] = [
    [-0.19, -0.18],
    [0.19, -0.18],
    [-0.19, 0.17],
    [0.19, 0.17],
  ];
  legCoords.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, assets.chairWoodMat);
    leg.position.set(lx, 0.225, lz);
    chairGroup.add(leg);
  });

  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.055, 18), assets.chairWoodMat);
  seat.position.set(0, 0.455, 0);
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.225, 0.045, 18), cushionMat);
  cushion.position.set(0, 0.495, 0.005);
  chairGroup.add(seat, cushion);

  const backArch = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.024, 8, 20, Math.PI),
    assets.chairWoodMat,
  );
  backArch.position.set(0, 0.72, -0.2);
  chairGroup.add(backArch);
  const spindleGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.36, 7);
  [-0.14, 0, 0.14].forEach((sx, idx) => {
    const sp = new THREE.Mesh(spindleGeo, assets.chairWoodMat);
    sp.position.set(sx, idx === 1 ? 0.69 : 0.66, -0.2);
    chairGroup.add(sp);
  });
  [-0.22, 0.22].forEach((sx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8), assets.chairWoodMat);
    post.position.set(sx, 0.59, -0.2);
    chairGroup.add(post);
  });

  // Animatable torso group (pivots inside actorGroup so bomb launch flings the chef OFF the chair!)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.52, 0.02);
  actorGroup.add(bodyGroup);

  // Sculpted LatheGeometry chef coat torso
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.235, 0.0),
    new THREE.Vector2(0.242, 0.11),
    new THREE.Vector2(0.215, 0.26),
    new THREE.Vector2(0.228, 0.38),
    new THREE.Vector2(0.185, 0.47),
    new THREE.Vector2(0.095, 0.51),
    new THREE.Vector2(0.0, 0.51),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 20), jacketMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Crisp folded collar + neckerchief scarf & knot
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.024, 8, 18), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.485, 0.01);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.022, 8, 18), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.455, 0.02);
  const scarfTailL = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.11, 6), scarfMat);
  scarfTailL.position.set(-0.025, 0.39, 0.16);
  scarfTailL.rotation.set(0.35, 0, 2.75);
  const scarfTailR = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.095, 6), scarfMat);
  scarfTailR.position.set(0.028, 0.395, 0.16);
  scarfTailR.rotation.set(0.35, 0, -2.75);
  bodyGroup.add(collar, scarf, scarfTailL, scarfTailR);

  // Double-breasted 6 glossy gold/pearl buttons
  const btnGeo = new THREE.SphereGeometry(0.013, 8, 6);
  [0.24, 0.32, 0.4].forEach((by) => {
    [-0.068, 0.068].forEach((bx) => {
      const btn = new THREE.Mesh(btnGeo, assets.pearlButtonMat);
      btn.position.set(bx, by, 0.215);
      bodyGroup.add(btn);
    });
  });

  // Colored stitched apron front panel + waist tie + cross straps + pocket wooden spoon
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.34, 0.055), apronMat);
  apron.position.set(0, 0.16, 0.19);
  const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.218, 0.019, 8, 22), apronMat);
  waistBand.rotation.x = Math.PI / 2;
  waistBand.position.set(0, 0.26, 0.01);
  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.19, 0.036), apronMat);
  strapL.position.set(-0.095, 0.39, 0.165);
  strapL.rotation.x = -0.18;
  const strapR = strapL.clone();
  strapR.position.x = 0.095;
  bodyGroup.add(apron, waistBand, strapL, strapR);

  // Cute wooden spoon peeking from apron pocket
  const spoonHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.007, 0.12, 6),
    assets.spoonWoodMat,
  );
  spoonHandle.position.set(0.085, 0.18, 0.22);
  spoonHandle.rotation.z = -0.25;
  const spoonHead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), assets.spoonWoodMat);
  spoonHead.scale.set(0.9, 1.35, 0.35);
  spoonHead.position.set(0.1, 0.24, 0.22);
  spoonHead.rotation.z = -0.25;
  bodyGroup.add(spoonHandle, spoonHead);

  // Redesigned multi-part articulated arms:
  // shoulder deltoid cap -> tapered upper sleeve -> elbow joint -> hinged forearm pivot ->
  // rolled double-ring chef cuff -> wrist -> sculpted rounded palm -> 4 curled fingers + thumb
  const makeArm = (side: -1 | 1): { shoulderPivot: THREE.Group; elbowPivot: THREE.Group } => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.218, 0.395, 0.015);

    // Full rounded shoulder puff seamlessly blended into torso shoulder
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 9), jacketMat);
    shoulderCap.scale.set(0.95, 1.05, 0.98);
    shoulderCap.position.set(side * 0.008, -0.005, 0.0);
    shoulderPivot.add(shoulderCap);

    // Tapered upper arm sleeve angled slightly outward & down to elbow
    const upperLen = 0.19;
    const upperSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.056, upperLen, 12),
      jacketMat,
    );
    upperSleeve.position.set(side * 0.026, -upperLen * 0.5, 0.01);
    upperSleeve.rotation.z = side * 0.22;
    upperSleeve.rotation.x = -0.06;
    upperSleeve.castShadow = true;
    shoulderPivot.add(upperSleeve);

    // Smooth elbow joint pivot (lets forearm bend forward naturally toward the table!)
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.048, -upperLen + 0.004, 0.022);
    shoulderPivot.add(elbowPivot);

    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), jacketMat);
    elbowPivot.add(elbowBall);

    // Forearm sleeve (pointing forward along +Z inside elbowPivot local space)
    const foreLen = 0.165;
    const forearmSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.046, foreLen, 14),
      jacketMat,
    );
    forearmSleeve.rotation.x = Math.PI / 2;
    forearmSleeve.position.set(0, 0, foreLen * 0.5);
    forearmSleeve.castShadow = true;
    elbowPivot.add(forearmSleeve);

    // Double rolled crisp chef cuff right before the wrist
    const cuffOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.049, 0.014, 8, 16),
      jacketMat,
    );
    cuffOuter.position.set(0, 0, foreLen - 0.005);
    const cuffTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.046, 0.006, 6, 16),
      apronMat,
    );
    cuffTrim.position.set(0, 0, foreLen - 0.022);
    elbowPivot.add(cuffOuter, cuffTrim);

    // Skin wrist transitioning smoothly into palm
    const wrist = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.036, 0.042, 10),
      skinMat,
    );
    wrist.rotation.x = Math.PI / 2;
    wrist.position.set(0, 0, foreLen + 0.012);
    elbowPivot.add(wrist);

    // Sculpted hand group (flattened rounded palm + 4 curled fingers + opposable thumb)
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.002, foreLen + 0.056);
    elbowPivot.add(handGroup);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
    palm.scale.set(1.06, 0.62, 1.05);
    handGroup.add(palm);

    // 4 softly curled sculpted fingers fanned slightly across the palm front
    const fingerSpecs: Array<{ x: number; len: number; r: number; yaw: number }> = [
      { x: -0.028, len: 0.042, r: 0.0115, yaw: -0.1 },
      { x: -0.009, len: 0.05, r: 0.012, yaw: -0.03 },
      { x: 0.01, len: 0.047, r: 0.0115, yaw: 0.03 },
      { x: 0.027, len: 0.037, r: 0.0102, yaw: 0.1 },
    ];
    fingerSpecs.forEach(({ x, len, r, yaw }) => {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(r, len * 0.56, 3, 6), skinMat);
      f.position.set(side * -x, -0.006, 0.044 + len * 0.18);
      f.rotation.set(Math.PI * 0.44, yaw * side, 0);
      handGroup.add(f);
    });

    // Opposable thumb angled naturally inward on the inner palm side
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.028, 3, 6), skinMat);
    thumb.position.set(side * -0.042, 0.004, 0.016);
    thumb.rotation.set(Math.PI * 0.36, side * 0.72, side * 0.35);
    handGroup.add(thumb);

    return { shoulderPivot, elbowPivot };
  };
  const armLBuilt = makeArm(-1);
  const armRBuilt = makeArm(1);
  const armL = armLBuilt.shoulderPivot;
  const armR = armRBuilt.shoulderPivot;
  const forearmL = armLBuilt.elbowPivot;
  const forearmR = armRBuilt.elbowPivot;
  bodyGroup.add(armL, armR);

  // Animatable head + sculpted hair + face + pleated toque hat
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.52, 0.02);
  bodyGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.08, 12), skinMat);
  neck.position.set(0, 0.01, 0);
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 20, 16), skinMat);
  head.scale.set(1.03, 0.98, 0.98);
  head.position.set(0, 0.16, 0);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Cute sculpted ears
  const earGeo = new THREE.SphereGeometry(0.042, 8, 6);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.196, 0.15, -0.01);
  earL.scale.set(0.55, 1, 0.85);
  const earR = earL.clone();
  earR.position.x = 0.196;
  headGroup.add(earL, earR);

  // Layered hair volume + cute bangs tufts
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.206, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairBack.position.set(0, 0.18, -0.022);
  headGroup.add(hairBack);
  const bangGeo = new THREE.SphereGeometry(0.068, 10, 8);
  [-0.1, -0.02, 0.065, 0.13].forEach((bx, idx) => {
    const bang = new THREE.Mesh(bangGeo, hairMat);
    bang.scale.set(0.95, 0.72, 0.65);
    bang.position.set(bx, 0.285 - (idx % 2) * 0.015, 0.145);
    headGroup.add(bang);
  });

  // Expressive glossy eyes with double white catchlights
  const eyeGeo = new THREE.SphereGeometry(0.027, 10, 8);
  const eyeL = new THREE.Mesh(eyeGeo, assets.eyeMat);
  eyeL.position.set(-0.072, 0.165, 0.175);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.072;

  const shineBigGeo = new THREE.SphereGeometry(0.01, 6, 6);
  const shineSmallGeo = new THREE.SphereGeometry(0.0055, 6, 6);
  const sL1 = new THREE.Mesh(shineBigGeo, assets.shineMat);
  sL1.position.set(-0.08, 0.175, 0.197);
  const sL2 = new THREE.Mesh(shineSmallGeo, assets.shineMat);
  sL2.position.set(-0.063, 0.156, 0.198);
  const sR1 = sL1.clone();
  sR1.position.x = 0.064;
  const sR2 = sL2.clone();
  sR2.position.x = 0.081;

  // Animatable eyebrows
  const browGeo = new THREE.BoxGeometry(0.056, 0.014, 0.014);
  const browL = new THREE.Mesh(browGeo, hairMat);
  browL.position.set(-0.075, 0.222, 0.174);
  browL.rotation.z = 0.08;
  const browR = new THREE.Mesh(browGeo, hairMat);
  browR.position.set(0.075, 0.222, 0.174);
  browR.rotation.z = -0.08;

  // Cute button nose + rosy cheeks + warm smile
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), skinMat);
  nose.scale.set(1.1, 0.85, 0.9);
  nose.position.set(0, 0.132, 0.196);

  const blushGeo = new THREE.CircleGeometry(0.036, 10);
  const blushL = new THREE.Mesh(blushGeo, blushMat);
  blushL.position.set(-0.118, 0.115, 0.16);
  blushL.rotation.y = -0.4;
  const blushR = blushL.clone();
  blushR.position.x = 0.118;
  blushR.rotation.y = 0.4;

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.038, 0.008, 6, 12, Math.PI),
    assets.eyeMat,
  );
  smile.position.set(0, 0.095, 0.175);
  smile.rotation.z = Math.PI;
  headGroup.add(eyeL, eyeR, sL1, sL2, sR1, sR2, browL, browR, nose, blushL, blushR, smile);

  // Jaunty fluted Toque Blanche pleated chef hat
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.31, -0.015);
  hatGroup.rotation.z = color === 'blue' || color === 'green' ? 0.05 : -0.05;
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.174, 0.12, 20), hatBandMat);
  hatBand.position.y = 0.03;
  hatBand.castShadow = true;
  hatGroup.add(hatBand);

  const puffCenter = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 10), jacketMat);
  puffCenter.position.y = 0.17;
  puffCenter.scale.set(1.06, 0.92, 1.06);
  puffCenter.castShadow = true;
  hatGroup.add(puffCenter);

  const lobeGeo = new THREE.SphereGeometry(0.102, 10, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lobe = new THREE.Mesh(lobeGeo, jacketMat);
    lobe.position.set(Math.cos(a) * 0.118, 0.135, Math.sin(a) * 0.118);
    lobe.scale.set(0.95, 1.05, 0.95);
    hatGroup.add(lobe);
  }
  headGroup.add(hatGroup);

  return {
    group: chef,
    chairGroup,
    actorGroup,
    bodyGroup,
    headGroup,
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
 * Ultra-detailed composite patisserie Strawberry Cake on a scalloped lace doily
 * & gold-rimmed porcelain pedestal stand. All geometry/materials shared via SharedAssetBank.
 */
export function buildCakeMesh(cakeId: string, assets: SharedAssetBank): CakeMeshBundle {
  const root = new THREE.Group();
  root.userData.cakeId = cakeId;

  // Lit scalloped lace doily sitting flush on the tabletop
  const doily = new THREE.Mesh(assets.doilyGeo, assets.doilyMat);
  doily.rotation.x = -Math.PI / 2;
  doily.position.y = 0.002;
  doily.receiveShadow = true;
  root.add(doily);

  // Soft radial contact shadow beneath pedestal
  const shadowDisk = new THREE.Mesh(assets.shadowDiskGeo, assets.shadowDiskMat);
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.y = 0.005;
  root.add(shadowDisk);

  // Selection golden glow ring
  const glowRing = new THREE.Mesh(assets.glowRingGeo, assets.glowRingMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.015;
  glowRing.visible = false;
  root.add(glowRing);

  // Fluted porcelain pedestal stand + metallic gold rim trim
  const stand = new THREE.Mesh(assets.cakeStandGeo, assets.cakeStandMat);
  stand.castShadow = true;
  stand.receiveShadow = true;
  root.add(stand);

  const goldRim = new THREE.Mesh(assets.goldTrimRingGeo, assets.goldMat);
  goldRim.rotation.x = Math.PI / 2;
  goldRim.position.y = 0.111;
  root.add(goldRim);

  // Crumb & scorch soot decals revealed on pedestal top after bites / bomb explosion
  const crumbMesh = new THREE.Mesh(assets.crumbGeo, assets.crumbMat);
  crumbMesh.rotation.x = -Math.PI / 2;
  crumbMesh.position.y = 0.11;
  crumbMesh.visible = false;
  root.add(crumbMesh);

  const sootMesh = new THREE.Mesh(assets.crumbGeo, assets.sootMat);
  sootMesh.rotation.x = -Math.PI / 2;
  sootMesh.position.y = 0.112;
  sootMesh.visible = false;
  root.add(sootMesh);

  // Shrinkable multi-part patisserie cake body
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.108;
  root.add(bodyGroup);

  const lower = new THREE.Mesh(assets.lowerCakeGeo, assets.cakePinkMat);
  lower.position.y = 0.031;
  lower.castShadow = true;
  lower.receiveShadow = true;
  bodyGroup.add(lower);

  const mid = new THREE.Mesh(assets.midCakeGeo, assets.cakeSpongeMat);
  mid.position.y = 0.088;
  mid.castShadow = true;
  mid.receiveShadow = true;
  bodyGroup.add(mid);

  const topIcing = new THREE.Mesh(assets.topIcingGeo, assets.cakeIcingMat);
  topIcing.position.y = 0.128;
  topIcing.castShadow = true;
  topIcing.receiveShadow = true;
  bodyGroup.add(topIcing);

  // Raised whipped-cream piping collar around upper edge
  const pipingRim = new THREE.Mesh(assets.pipingRimGeo, assets.creamRosetteMat);
  pipingRim.rotation.x = Math.PI / 2;
  pipingRim.position.y = 0.143;
  bodyGroup.add(pipingRim);

  // 10 varied glossy strawberry frosting drips around the perimeter
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const drip = new THREE.Mesh(assets.dripGeo, assets.cakePinkMat);
    const len = i % 3 === 0 ? 1.38 : i % 2 === 0 ? 1.0 : 0.72;
    drip.scale.set(0.92, len, 0.72);
    drip.position.set(
      Math.cos(a) * 0.135,
      0.132 - len * 0.056,
      Math.sin(a) * 0.135,
    );
    bodyGroup.add(drip);
  }

  // 12 golden sugar pearls encircling cake base
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pearl = new THREE.Mesh(assets.pearlGeo, assets.goldMat);
    pearl.position.set(Math.cos(a) * 0.141, 0.008, Math.sin(a) * 0.141);
    bodyGroup.add(pearl);
  }

  // 6 Piped cream swirl rosettes + realistic seed-speckled strawberries + leaf calyx
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rx = Math.cos(a) * 0.092;
    const rz = Math.sin(a) * 0.092;
    const rosette = new THREE.Mesh(assets.rosetteGeo, assets.creamRosetteMat);
    rosette.position.set(rx, 0.143, rz);

    const berry = new THREE.Mesh(assets.berryGeo, assets.berryMat);
    berry.position.set(rx, 0.165, rz);
    berry.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
    berry.rotation.y = a;

    const leaf = new THREE.Mesh(assets.leafGeo, assets.leafMat);
    leaf.position.set(rx, 0.168, rz);
    leaf.rotation.x = Math.PI;
    bodyGroup.add(rosette, berry, leaf);
  }

  // 3 cute chocolate wafer curls nestled between strawberries
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const wafer = new THREE.Mesh(assets.waferGeo, assets.chocolateMat);
    wafer.position.set(Math.cos(a) * 0.068, 0.175, Math.sin(a) * 0.068);
    wafer.rotation.set(0.42, a, 0.35);
    bodyGroup.add(wafer);
  }

  // Brass fuse collar + curved braided fuse + glowing dual-layer flame spark
  const grommet = new THREE.Mesh(assets.grommetGeo, assets.goldMat);
  grommet.position.set(0, 0.15, 0);
  bodyGroup.add(grommet);

  const fuseMesh = new THREE.Mesh(assets.fuseGeo, assets.fuseMat);
  fuseMesh.position.set(0, 0.154, 0);
  bodyGroup.add(fuseMesh);

  const sparkMesh = new THREE.Mesh(assets.sparkGeo, assets.sparkMat);
  sparkMesh.position.set(0.014, 0.236, 0.002);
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
