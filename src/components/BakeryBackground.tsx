import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  kind: 'sprinkle' | 'ribbon' | 'mote';
  color: string;
  size: number;
  phase: number;
  alpha: number;
}

const CONFETTI_COLORS = ['#F6C945', '#EF5D66', '#4CAEE8', '#9D6CE0', '#70CB6E', '#F994B4'];

const TILE_ROWS = 4;
const TILE_COLS = 26;
// Moody warm ceramic subway/square glaze palette reacting to the warm lights
const TILE_PALETTE = ['#6E4A42', '#7A5449', '#5A635D', '#754D45', '#825B4F', '#61524B'];

interface BakeryBackgroundProps {
  animateConfetti?: boolean;
}

export const BakeryBackground: React.FC<BakeryBackgroundProps> = ({ animateConfetti = true }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const deviceMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
    const cores = navigator.hardwareConcurrency ?? 8;
    const isLowEnd =
      deviceMem <= 3 || cores <= 4 || /Android\s+[5-9]\./i.test(navigator.userAgent);

    // Pre-bake ONE shared golden dust glow sprite (eliminates 18+ createRadialGradient allocations per frame!)
    const moteSprite = document.createElement('canvas');
    moteSprite.width = 32;
    moteSprite.height = 32;
    const mCtx = moteSprite.getContext('2d');
    if (mCtx) {
      const grad = mCtx.createRadialGradient(16, 16, 0.5, 16, 16, 15.5);
      grad.addColorStop(0, '#FFF8DF');
      grad.addColorStop(0.45, 'rgba(255,214,128,0.6)');
      grad.addColorStop(1, 'rgba(255,190,90,0)');
      mCtx.fillStyle = grad;
      mCtx.fillRect(0, 0, 32, 32);
    }

    const resScale = isLowEnd ? 0.75 : 1;
    let width = Math.max(1, Math.round(window.innerWidth * resScale));
    let height = Math.max(1, Math.round(window.innerHeight * resScale));
    canvas.width = width;
    canvas.height = height;

    const handleResize = () => {
      if (!canvas) return;
      width = Math.max(1, Math.round(window.innerWidth * resScale));
      height = Math.max(1, Math.round(window.innerHeight * resScale));
      canvas.width = width;
      canvas.height = height;
    };
    window.addEventListener('resize', handleResize);

    // Light mix of floating golden dust motes inside lamp cones + subtle festive sprinkles
    const moteCount = isLowEnd ? 11 : 18;
    const sprinkleCount = isLowEnd ? 7 : 12;
    const particles: Particle[] = [
      ...Array.from({ length: moteCount }, (_, i): Particle => ({
        x: width * (0.14 + Math.random() * 0.72),
        y: height * (0.1 + Math.random() * 0.72),
        vx: (Math.random() - 0.5) * 9 * resScale,
        vy: -(4 + Math.random() * 9) * resScale,
        rot: 0,
        vRot: 0,
        kind: 'mote',
        color: '#FFE4A3',
        size: (1.8 + Math.random() * 2.4) * resScale,
        phase: i * 0.73,
        alpha: 0.3 + Math.random() * 0.45,
      })),
      ...Array.from({ length: sprinkleCount }, (_, i): Particle => ({
        x: Math.random() * width,
        y: Math.random() * height * 0.74,
        vx: (Math.random() - 0.5) * 12 * resScale,
        vy: (8 + Math.random() * 13) * resScale,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 1.35,
        kind: i % 3 === 0 ? 'ribbon' : 'sprinkle',
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        size: (5.5 + Math.random() * 4.5) * resScale,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.72,
      })),
    ];

    const drawFrame = (dt: number, elapsed: number) => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!prefersReducedMotion && animateConfetti) {
          if (p.kind === 'mote') {
            p.x += (p.vx + Math.sin(elapsed * 0.7 + p.phase) * 10 * resScale) * dt;
            p.y += (p.vy + Math.cos(elapsed * 0.5 + p.phase) * 5 * resScale) * dt;
            if (p.y < height * 0.04) {
              p.y = height * 0.78;
              p.x = width * (0.14 + Math.random() * 0.72);
            }
            if (p.x < width * 0.06) p.x = width * 0.94;
            if (p.x > width * 0.94) p.x = width * 0.06;
          } else {
            p.x += (p.vx + Math.sin(elapsed * 0.9 + p.phase) * 7 * resScale) * dt;
            p.y += p.vy * dt;
            p.rot += p.vRot * dt;
            if (p.y > height * 0.8) {
              p.y = -20;
              p.x = Math.random() * width;
            }
            if (p.x < -20) p.x = width + 20;
            if (p.x > width + 20) p.x = -20;
          }
        }

        if (p.kind === 'mote') {
          const twinkle = 0.55 + Math.sin(elapsed * 2.1 + p.phase) * 0.45;
          const d = p.size * 4.8;
          ctx.globalAlpha = p.alpha * twinkle;
          ctx.drawImage(moteSprite, p.x - d * 0.5, p.y - d * 0.5, d, d);
          continue;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;

        if (p.kind === 'sprinkle') {
          const w = p.size * 1.45;
          const h = p.size * 0.46;
          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
          ctx.fill();
        } else {
          ctx.lineWidth = Math.max(1.6, 2.4 * resScale);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.quadraticCurveTo(-p.size * 0.35, -p.size * 0.55, 0, 0);
          ctx.quadraticCurveTo(p.size * 0.35, p.size * 0.55, p.size, 0);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    if (prefersReducedMotion || !animateConfetti) {
      drawFrame(0, 0);
      return () => window.removeEventListener('resize', handleResize);
    }

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;
    let running = !document.hidden;

    const loop = (now: number) => {
      if (!running) {
        rafId = 0;
        return;
      }
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      drawFrame(dt, (now - startTime) / 1000);
      rafId = requestAnimationFrame(loop);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        running = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!running) {
        running = true;
        lastTime = performance.now();
        rafId = requestAnimationFrame(loop);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (running) {
      rafId = requestAnimationFrame(loop);
    } else {
      drawFrame(0, 0);
    }

    return () => {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
    };
  }, [animateConfetti]);

  const bgPendants = [265, 515, 1085, 1335];
  const wallSconces = [385, 1215];

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#180E09]">
      {/* Ultra-Detailed Atmospheric Lamp-Lit Bakery Kitchen */}
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          {/* Textured dark plaster wall gradients */}
          <linearGradient id="mm-wall-main" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2A1812" />
            <stop offset="45%" stopColor="#4F2F23" />
            <stop offset="78%" stopColor="#3D2218" />
            <stop offset="100%" stopColor="#28160F" />
          </linearGradient>

          <linearGradient id="mm-wall-left" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1D110D" />
            <stop offset="100%" stopColor="#3A221A" />
          </linearGradient>

          <linearGradient id="mm-wall-right" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3A221A" />
            <stop offset="100%" stopColor="#1B100C" />
          </linearGradient>

          {/* Subtle plaster/wood micro-grain pattern */}
          <pattern id="mm-plaster-grain" width="60" height="60" patternUnits="userSpaceOnUse">
            <rect width="60" height="60" fill="transparent" />
            <circle cx="8" cy="12" r="1.4" fill="#FFD9B8" opacity="0.035" />
            <circle cx="29" cy="24" r="1.8" fill="#140A06" opacity="0.06" />
            <circle cx="48" cy="8" r="1.2" fill="#FFD9B8" opacity="0.03" />
            <circle cx="16" cy="46" r="2.1" fill="#140A06" opacity="0.055" />
            <circle cx="42" cy="42" r="1.5" fill="#FFD9B8" opacity="0.032" />
            <circle cx="54" cy="55" r="1.1" fill="#140A06" opacity="0.05" />
          </pattern>

          {/* Rich walnut wood grain pattern */}
          <pattern id="mm-wood-grain" width="120" height="36" patternUnits="userSpaceOnUse">
            <rect width="120" height="36" fill="transparent" />
            <path d="M0 6 Q30 3 60 6 T120 6" stroke="#2D1508" strokeWidth="1.2" fill="none" opacity="0.28" />
            <path d="M0 15 Q40 19 80 14 T120 15" stroke="#F4BE82" strokeWidth="0.9" fill="none" opacity="0.16" />
            <path d="M0 24 Q25 21 55 25 T120 24" stroke="#261106" strokeWidth="1.4" fill="none" opacity="0.3" />
            <path d="M0 32 Q35 30 70 33 T120 32" stroke="#F0B574" strokeWidth="0.7" fill="none" opacity="0.12" />
          </pattern>

          {/* Brushed brass / antique gold gradient */}
          <linearGradient id="mm-brass" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8F6120" />
            <stop offset="32%" stopColor="#F4CE74" />
            <stop offset="62%" stopColor="#C99438" />
            <stop offset="100%" stopColor="#7C5119" />
          </linearGradient>

          {/* Deep dark enamel dome shade gradient */}
          <linearGradient id="mm-shade-dark" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1A120E" />
            <stop offset="38%" stopColor="#3B2B23" />
            <stop offset="72%" stopColor="#261B16" />
            <stop offset="100%" stopColor="#140D0A" />
          </linearGradient>

          {/* Center grand overhead spotlight cone */}
          <linearGradient id="mm-center-cone" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFE9AE" stopOpacity="0.48" />
            <stop offset="35%" stopColor="#FFD384" stopOpacity="0.22" />
            <stop offset="78%" stopColor="#FFBC66" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#FFAA4D" stopOpacity="0" />
          </linearGradient>

          {/* Background pendant light cones */}
          <linearGradient id="mm-bg-cone" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFE4A0" stopOpacity="0.4" />
            <stop offset="50%" stopColor="#FFB85C" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#FF9F3D" stopOpacity="0" />
          </linearGradient>

          {/* Soft circular lamp bulb halo */}
          <radialGradient id="mm-bulb-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFDF0" stopOpacity="1" />
            <stop offset="28%" stopColor="#FFE18A" stopOpacity="0.72" />
            <stop offset="68%" stopColor="#FF9A2E" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FF7A14" stopOpacity="0" />
          </radialGradient>

          {/* Warm wall wash radial behind the cake & logo */}
          <radialGradient id="mm-stage-wash" cx="50%" cy="44%" r="50%">
            <stop offset="0%" stopColor="#FFDEA4" stopOpacity="0.34" />
            <stop offset="46%" stopColor="#E69E5E" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#26130B" stopOpacity="0" />
          </radialGradient>

          {/* Warm oven window glow */}
          <radialGradient id="mm-oven-fire" cx="50%" cy="62%" r="55%">
            <stop offset="0%" stopColor="#FFE6A2" stopOpacity="0.95" />
            <stop offset="42%" stopColor="#FF8822" stopOpacity="0.76" />
            <stop offset="82%" stopColor="#9E2A0B" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#3B0D04" stopOpacity="0.92" />
          </radialGradient>

          {/* Cool moonlit starry night outside window */}
          <linearGradient id="mm-night-sky" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0E1730" />
            <stop offset="55%" stopColor="#1B2A4D" />
            <stop offset="100%" stopColor="#2D3B5E" />
          </linearGradient>

          {/* Cool moonlight shaft spilling into room */}
          <linearGradient id="mm-moonbeam" x1="0%" y1="0%" x2="100%" y2="60%">
            <stop offset="0%" stopColor="#B8D2FF" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#8AAEE8" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#8AAEE8" stopOpacity="0" />
          </linearGradient>

          {/* Under-shelf warm strip wash */}
          <linearGradient id="mm-shelf-wash" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFD280" stopOpacity="0.44" />
            <stop offset="100%" stopColor="#FF9E38" stopOpacity="0" />
          </linearGradient>

          {/* Aged walnut back counter & deep foreground oak table */}
          <linearGradient id="mm-counter-back" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8A5733" />
            <stop offset="100%" stopColor="#4B2B17" />
          </linearGradient>

          <linearGradient id="mm-table-front" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9C6539" />
            <stop offset="12%" stopColor="#824F2A" />
            <stop offset="65%" stopColor="#5C351B" />
            <stop offset="100%" stopColor="#3B2010" />
          </linearGradient>

          {/* Warm illuminated spotlight pool on foreground walnut table */}
          <radialGradient id="mm-table-pool" cx="50%" cy="32%" r="48%">
            <stop offset="0%" stopColor="#FFDEA0" stopOpacity="0.52" />
            <stop offset="48%" stopColor="#E69E54" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#3B2010" stopOpacity="0" />
          </radialGradient>

          {/* Deep sage-green cabinets */}
          <linearGradient id="mm-cabinet" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3E5850" />
            <stop offset="100%" stopColor="#243731" />
          </linearGradient>

          {/* Glass reflection gradient */}
          <linearGradient id="mm-glass-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <stop offset="45%" stopColor="#FFE9C2" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.22" />
          </linearGradient>

          {/* Dark moody perimeter vignette */}
          <radialGradient id="mm-vignette" cx="50%" cy="46%" r="64%">
            <stop offset="0%" stopColor="#0E0704" stopOpacity="0" />
            <stop offset="56%" stopColor="#0E0704" stopOpacity="0.16" />
            <stop offset="86%" stopColor="#0E0704" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#080402" stopOpacity="0.82" />
          </radialGradient>

          {/* Grounded shadow under cake stand */}
          <radialGradient id="mm-stand-floor-shadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1A0B04" stopOpacity="0.62" />
            <stop offset="58%" stopColor="#1A0B04" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#1A0B04" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* === BACK & SIDE WALLS WITH PLASTER GRAIN === */}
        <rect x="0" y="0" width="1600" height="585" fill="url(#mm-wall-main)" />
        <rect x="0" y="0" width="1600" height="585" fill="url(#mm-plaster-grain)" />
        <polygon points="0,0 175,54 175,565 0,625" fill="url(#mm-wall-left)" />
        <polygon points="1600,0 1425,54 1425,565 1600,625" fill="url(#mm-wall-right)" />

        {/* Ceiling & Heavy Exposed Timber Beams */}
        <polygon points="0,0 1600,0 1425,60 175,60" fill="#2A160E" />
        <rect x="165" y="46" width="1270" height="22" fill="#3E2317" />
        <rect x="165" y="46" width="1270" height="22" fill="url(#mm-wood-grain)" />
        <line x1="165" y1="68" x2="1435" y2="68" stroke="#6F4428" strokeWidth="2" opacity="0.5" />
        <polygon points="0,0 175,46 175,68 0,28" fill="#321B11" />
        <polygon points="1600,0 1425,46 1425,68 1600,28" fill="#321B11" />
        {/* Transverse ceiling rafters */}
        {[380, 660, 940, 1220].map((rx, i) => (
          <polygon
            key={i}
            points={`${rx - 22},0 ${rx + 22},0 ${rx + 12},48 ${rx - 12},48`}
            fill="#24130C"
            opacity="0.72"
          />
        ))}

        {/* Warm Central Wall Wash */}
        <ellipse cx="800" cy="340" rx="700" ry="340" fill="url(#mm-stage-wash)" />

        {/* === LEFT MOONLIT STARRY BAKERY WINDOW (Cool Blue vs Warm Amber Contrast!) === */}
        <g>
          <polygon points="0,88 112,130 112,472 0,498" fill="#3A2215" />
          <polygon points="0,104 96,142 96,460 0,482" fill="url(#mm-night-sky)" />
          {/* Glowing crescent moon & stars */}
          <circle cx="48" cy="186" r="18" fill="#EAF2FF" opacity="0.92" />
          <circle cx="56" cy="181" r="16" fill="#172443" />
          <circle cx="24" cy="154" r="1.8" fill="#FFFFFF" opacity="0.9" />
          <circle cx="72" cy="158" r="1.4" fill="#DCEAFF" opacity="0.82" />
          <circle cx="19" cy="212" r="1.5" fill="#DCEAFF" opacity="0.75" />
          <circle cx="78" cy="224" r="2" fill="#FFFFFF" opacity="0.85" />
          <circle cx="32" cy="285" r="1.5" fill="#CFE2FF" opacity="0.65" />
          <circle cx="70" cy="316" r="1.3" fill="#FFFFFF" opacity="0.6" />
          {/* Window mullions */}
          <polygon points="0,248 96,262 96,274 0,262" fill="#472A1B" />
          <polygon points="0,362 96,372 96,384 0,376" fill="#472A1B" />
          <polygon points="44,122 54,126 54,466 44,469" fill="#472A1B" />
          {/* Soft moonlight shaft */}
          <polygon points="96,142 360,290 320,600 96,460" fill="url(#mm-moonbeam)" />
        </g>

        {/* === RIGHT CHALKBOARD MENU SIGN (Pure Cozy Bakery Atmosphere) === */}
        <g transform="translate(1455, 148) skewY(11)">
          <rect x="0" y="0" width="118" height="176" rx="6" fill="#52301C" />
          <rect x="8" y="8" width="102" height="160" rx="3" fill="#1F2422" />
          <rect x="16" y="24" width="66" height="4" rx="2" fill="#EDE4D2" opacity="0.55" />
          <rect x="16" y="42" width="84" height="3" rx="1.5" fill="#F6C892" opacity="0.48" />
          <rect x="16" y="58" width="70" height="3" rx="1.5" fill="#EDE4D2" opacity="0.38" />
          <rect x="16" y="76" width="78" height="3" rx="1.5" fill="#EDE4D2" opacity="0.36" />
          <rect x="16" y="96" width="58" height="3" rx="1.5" fill="#F29DB0" opacity="0.45" />
          <circle cx="59" cy="132" r="18" fill="none" stroke="#FFE0A3" strokeWidth="1.8" opacity="0.38" />
          <path d="M47 134 L71 134 M51 124 Q59 116 67 124" stroke="#FFE0A3" strokeWidth="1.6" fill="none" opacity="0.42" />
        </g>

        {/* === TEXTURED GLAZED CERAMIC TILE BACKSPLASH === */}
        <g transform="translate(175, 384)">
          <rect x="0" y="0" width="1250" height="196" fill="#2A1B16" />
          {Array.from({ length: TILE_ROWS }).map((_, r) =>
            Array.from({ length: TILE_COLS }).map((__, c) => {
              const color = TILE_PALETTE[(r * 7 + c * 3) % TILE_PALETTE.length];
              const x = c * 48 + 2;
              const y = r * 49 + 2;
              return (
                <g key={`${r}-${c}`}>
                  <rect x={x} y={y} width={44.5} height={45.5} rx={3} fill={color} />
                  {/* Top glossy glaze catchlight */}
                  <rect
                    x={x + 2}
                    y={y + 2}
                    width={40.5}
                    height={9}
                    rx={2}
                    fill="#FFDAB8"
                    opacity={r === 0 ? 0.14 : 0.08}
                  />
                  {/* Bottom subtle shadow edge */}
                  <rect x={x + 1} y={y + 40} width={42.5} height={4} rx={1} fill="#160B07" opacity="0.28" />
                </g>
              );
            }),
          )}
          <polygon points="-175,38 0,0 0,196 -175,244" fill="#3B2520" opacity="0.92" />
          <polygon points="1250,0 1425,38 1425,244 1250,196" fill="#35201B" opacity="0.92" />
        </g>

        {/* === WARM WALL SCONCES (Background Layered Accent Lights) === */}
        {wallSconces.map((sx, idx) => (
          <g key={idx} className={idx % 2 === 0 ? 'animate-lamp-flicker-a' : 'animate-lamp-flicker-b'}>
            <circle cx={sx} cy="212" r="95" fill="url(#mm-bulb-halo)" opacity="0.46" />
            <rect x={sx - 10} y="196" width="20" height="32" rx="4" fill="url(#mm-brass)" />
            <path
              d={`M ${sx - 16} 214 Q ${sx} 182 ${sx + 16} 214 Z`}
              fill="#FFF2CC"
              opacity="0.92"
            />
            <ellipse cx={sx} cy="204" rx="7" ry="10" fill="#FFFDF2" />
          </g>
        ))}

        {/* === HANGING COPPER POTS & UTENSIL RACK (Left & Right Mid-Wall) === */}
        <g transform="translate(618, 224)">
          <line x1="0" y1="0" x2="364" y2="0" stroke="url(#mm-brass)" strokeWidth="5" strokeLinecap="round" />
          <circle cx="0" cy="0" r="6" fill="#9E6E2B" />
          <circle cx="364" cy="0" r="6" fill="#9E6E2B" />
          {/* Copper whisk */}
          <line x1="48" y1="0" x2="48" y2="48" stroke="#D9A35E" strokeWidth="3.5" />
          <ellipse cx="48" cy="60" rx="9" ry="14" fill="none" stroke="#E0C39A" strokeWidth="2" opacity="0.85" />
          {/* Copper ladle */}
          <line x1="112" y1="0" x2="112" y2="62" stroke="#A86538" strokeWidth="4" />
          <path d="M98 62 Q112 78 126 62 Z" fill="#C97842" />
          {/* Hanging wooden spoon */}
          <line x1="252" y1="0" x2="252" y2="56" stroke="#9B673B" strokeWidth="4" />
          <ellipse cx="252" cy="66" rx="10" ry="14" fill="#B9824D" />
          {/* Copper skillet */}
          <line x1="316" y1="0" x2="316" y2="48" stroke="#473026" strokeWidth="5" />
          <circle cx="316" cy="74" r="24" fill="#A65E32" stroke="#D48B54" strokeWidth="3" />
          <circle cx="309" cy="67" r="7" fill="#FFCAA0" opacity="0.24" />
        </g>

        {/* === LEFT WOODEN SHELF + UNDER-SHELF WARM LIGHT + BAKING PROPS === */}
        <g transform="translate(202, 260)">
          {/* Soft warm under-shelf LED light wash */}
          <polygon points="10,90 296,90 326,180 -20,180" fill="url(#mm-shelf-wash)" />
          <rect x="6" y="90" width="295" height="14" rx="4" fill="#180B05" opacity="0.45" />
          {/* Brackets */}
          <polygon points="34,88 54,88 34,120" fill="#5A341C" />
          <polygon points="270,88 250,88 270,120" fill="#5A341C" />
          {/* Walnut shelf plank */}
          <rect x="0" y="74" width="306" height="16" rx="3" fill="#6E4224" />
          <rect x="0" y="74" width="306" height="16" rx="3" fill="url(#mm-wood-grain)" />
          <rect x="0" y="74" width="306" height="4" rx="2" fill="#E3AE72" opacity="0.58" />
          {/* Warm LED strip line under shelf */}
          <line x1="16" y1="90" x2="290" y2="90" stroke="#FFE5A6" strokeWidth="2.4" opacity="0.72" />
          {/* Flour bag */}
          <path d="M 32 10 Q 56 2 80 10 L 88 74 L 24 74 Z" fill="#C9A87E" stroke="#9B7950" strokeWidth="2" />
          <rect x="38" y="28" width="35" height="20" rx="3" fill="#E6CFA8" />
          <text x="55.5" y="42" textAnchor="middle" fontSize="10" fontWeight="800" fill="#5D3C1D">
            UN
          </text>
          {/* Glass spice jars */}
          <rect x="106" y="26" width="46" height="48" rx="8" fill="url(#mm-glass-sheen)" stroke="#C2B1A0" strokeWidth="1.6" />
          <rect x="112" y="42" width="34" height="29" rx="4" fill="#EFE0C6" opacity="0.9" />
          <rect x="112" y="18" width="34" height="9" rx="3" fill="url(#mm-brass)" />

          <rect x="166" y="40" width="36" height="34" rx="7" fill="url(#mm-glass-sheen)" stroke="#C2B1A0" strokeWidth="1.5" />
          <rect x="171" y="51" width="26" height="20" rx="3" fill="#D47D4E" opacity="0.88" />
          <rect x="171" y="33" width="26" height="8" rx="2.5" fill="url(#mm-brass)" />
          {/* Stacked ceramic bowls */}
          <path d="M 218 52 L 292 52 Q 286 74 255 74 Q 224 74 218 52 Z" fill="#7FA198" />
          <path d="M 224 38 L 286 38 Q 282 54 255 54 Q 228 54 224 38 Z" fill="#CF8690" />
          <line x1="224" y1="53" x2="286" y2="53" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.35" />
        </g>

        {/* === RIGHT WOODEN SHELF + UNDER-SHELF WARM LIGHT + BAKING PROPS === */}
        <g transform="translate(1092, 260)">
          <polygon points="10,90 296,90 326,180 -20,180" fill="url(#mm-shelf-wash)" />
          <rect x="6" y="90" width="295" height="14" rx="4" fill="#180B05" opacity="0.45" />
          <polygon points="34,88 54,88 34,120" fill="#5A341C" />
          <polygon points="270,88 250,88 270,120" fill="#5A341C" />
          <rect x="0" y="74" width="306" height="16" rx="3" fill="#6E4224" />
          <rect x="0" y="74" width="306" height="16" rx="3" fill="url(#mm-wood-grain)" />
          <rect x="0" y="74" width="306" height="4" rx="2" fill="#E3AE72" opacity="0.58" />
          <line x1="16" y1="90" x2="290" y2="90" stroke="#FFE5A6" strokeWidth="2.4" opacity="0.72" />
          {/* Tiny potted herb */}
          <polygon points="28,48 64,48 58,74 34,74" fill="#B86442" />
          <ellipse cx="46" cy="40" rx="16" ry="12" fill="#4E7E46" />
          <ellipse cx="38" cy="34" rx="9" ry="7" fill="#659B59" />
          <ellipse cx="56" cy="35" rx="8" ry="6" fill="#588D4E" />
          {/* Espresso Moka pot */}
          <polygon points="94,74 102,48 134,48 142,74" fill="#BFC6CC" />
          <polygon points="99,46 105,22 131,22 137,46" fill="#D4DBE0" />
          <rect x="114" y="14" width="8" height="8" rx="2" fill="#2A201C" />
          <path d="M134 30 Q150 32 146 52" stroke="#2A201C" strokeWidth="5" fill="none" strokeLinecap="round" />
          {/* Sugar & flour jars */}
          <rect x="166" y="20" width="52" height="54" rx="8" fill="url(#mm-glass-sheen)" stroke="#C2B1A0" strokeWidth="1.6" />
          <rect x="172" y="42" width="40" height="29" rx="4" fill="#F2E4CE" opacity="0.92" />
          <rect x="172" y="12" width="40" height="9" rx="3" fill="url(#mm-brass)" />
          {/* Rolling pin resting */}
          <rect x="232" y="61" width="12" height="8" rx="4" fill="#6D4322" />
          <rect x="286" y="61" width="12" height="8" rx="4" fill="#6D4322" />
          <rect x="242" y="55" width="46" height="20" rx="6" fill="#BA8250" />
        </g>

        {/* === LOWER DEEP SAGE CABINETS + GLOWING BAKERY OVEN === */}
        <rect x="0" y="574" width="1600" height="145" fill="url(#mm-cabinet)" />
        {/* Cabinet doors & antique brass knobs */}
        {[280, 450, 620, 980, 1150, 1320].map((dx, i) => (
          <g key={i}>
            <rect
              x={dx - 152}
              y="590"
              width="136"
              height="102"
              rx="4"
              fill="#334B44"
              stroke="#527067"
              strokeWidth="2"
            />
            <circle cx={dx - 30} cy="628" r="5" fill="url(#mm-brass)" />
          </g>
        ))}

        {/* Warm Glowing Built-in Oven Center-Right (Extra cozy firelight!) */}
        <g transform="translate(1018, 588)">
          <rect x="0" y="0" width="168" height="114" rx="6" fill="#231B18" stroke="#5E4D45" strokeWidth="3" />
          <rect x="14" y="10" width="140" height="16" rx="3" fill="#17110E" />
          <circle cx="34" cy="18" r="5" fill="url(#mm-brass)" />
          <circle cx="58" cy="18" r="5" fill="url(#mm-brass)" />
          <circle cx="134" cy="18" r="5" fill="url(#mm-brass)" />
          {/* Glowing oven window */}
          <rect
            x="18"
            y="34"
            width="132"
            height="68"
            rx="5"
            fill="url(#mm-oven-fire)"
            className="animate-oven-glow"
          />
          <line x1="22" y1="68" x2="146" y2="68" stroke="#3D1C0E" strokeWidth="3" opacity="0.6" />
          {/* Handle bar */}
          <rect x="26" y="28" width="116" height="6" rx="3" fill="url(#mm-brass)" />
        </g>

        {/* === BACK & SIDE WALNUT COUNTERTOPS === */}
        <polygon points="0,572 280,552 1320,552 1600,572 1600,596 1320,582 280,582 0,596" fill="url(#mm-counter-back)" />
        <polygon points="0,572 280,552 1320,552 1600,572 1600,596 1320,582 280,582 0,596" fill="url(#mm-wood-grain)" />
        <rect x="260" y="552" width="1080" height="7" fill="#F0C284" opacity="0.42" />

        {/* Left Counter Props: Sink, Flour, Whisk Jar, Rolling Pin */}
        <g>
          <polygon points="10,564 210,556 175,606 0,606" fill="#6F777E" stroke="#4D5358" strokeWidth="2" />
          <polygon points="24,570 184,564 162,596 10,596" fill="#464D52" />
          <path d="M 48 564 L 48 518 Q 48 498 68 498 Q 84 498 86 516" fill="none" stroke="url(#mm-brass)" strokeWidth="8" strokeLinecap="round" />
          <rect x="38" y="558" width="22" height="8" rx="3" fill="#8C6126" />

          <path d="M 184 466 Q 216 456 248 466 L 260 562 L 172 562 Z" fill="#C7A67D" stroke="#96744C" strokeWidth="2.5" />
          <rect x="192" y="494" width="48" height="28" rx="5" fill="#E8D2B0" />
          <text x="216" y="513" textAnchor="middle" fontSize="13" fontWeight="800" fill="#5D3C1D">
            UN
          </text>

          <line x1="300" y1="490" x2="292" y2="532" stroke="#8C6038" strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="301" cy="482" rx="10" ry="16" fill="none" stroke="#B9C1C7" strokeWidth="2" />
          <rect x="278" y="514" width="38" height="48" rx="8" fill="url(#mm-glass-sheen)" stroke="#C2B1A0" strokeWidth="1.6" />
          <rect x="283" y="534" width="28" height="24" rx="4" fill="#EFE0C6" opacity="0.85" />

          {/* Tiny fruit bowl on left counter */}
          <path d="M 358 532 L 436 532 Q 428 562 397 562 Q 366 562 358 532 Z" fill="#D9CFC2" />
          <circle cx="380" cy="526" r="10" fill="#C93138" />
          <circle cx="399" cy="523" r="11" fill="#F2C849" />
          <circle cx="417" cy="527" r="9.5" fill="#6AA844" />
        </g>

        {/* Right Counter Props: Jars, Utensil Crock, Mixing Bowl */}
        <g>
          <rect x="1264" y="514" width="46" height="48" rx="7" fill="url(#mm-glass-sheen)" stroke="#C2B1A0" strokeWidth="1.6" />
          <rect x="1270" y="530" width="34" height="28" rx="4" fill="#DFC092" opacity="0.9" />
          <rect x="1270" y="505" width="34" height="9" rx="3" fill="url(#mm-brass)" />

          <rect x="1322" y="468" width="60" height="94" rx="10" fill="url(#mm-glass-sheen)" stroke="#C2B1A0" strokeWidth="1.6" />
          <rect x="1329" y="502" width="46" height="55" rx="5" fill="#F2E4CE" opacity="0.9" />
          <rect x="1330" y="458" width="44" height="10" rx="3" fill="url(#mm-brass)" />

          <rect x="1418" y="438" width="12" height="62" rx="5" fill="#9E6A3E" transform="rotate(-12 1424 468)" />
          <ellipse cx="1416" cy="434" rx="11" ry="15" fill="#BA8252" transform="rotate(-12 1416 434)" />
          <rect x="1444" y="434" width="12" height="66" rx="4" fill="#8D5A31" transform="rotate(9 1450 465)" />
          <rect x="1440" y="424" width="20" height="26" rx="4" fill="#BA8252" transform="rotate(9 1450 436)" />
          <rect x="1408" y="486" width="56" height="76" rx="12" fill="#BA6E78" stroke="#8F4C55" strokeWidth="2" />

          <path d="M 1450 546 L 1546 546 Q 1538 588 1498 588 Q 1458 588 1450 546 Z" fill="#C7CFCB" />
          <path d="M 1454 556 L 1542 556 Q 1538 566 1532 572 L 1464 572 Q 1458 566 1454 556 Z" fill="#6F8C82" />
        </g>

        {/* === 4 BACKGROUND PENDANT LAMPS (Flickering Warm Light Cones & Bulbs!) === */}
        {bgPendants.map((lx, idx) => (
          <g key={idx} className={idx % 2 === 0 ? 'animate-lamp-flicker-a' : 'animate-lamp-flicker-b'}>
            {/* Soft volumetric downward light cone */}
            <polygon
              points={`${lx - 30},182 ${lx + 30},182 ${lx + 150},574 ${lx - 150},574`}
              fill="url(#mm-bg-cone)"
            />
            {/* Cord */}
            <rect x={lx - 2} y="0" width="4" height="122" fill="#1C120E" />
            {/* Brass cap */}
            <path d={`M ${lx - 12} 122 Q ${lx} 108 ${lx + 12} 122 Z`} fill="url(#mm-brass)" />
            {/* Dark vintage enamel dome shade */}
            <path
              d={`M ${lx - 10} 122 C ${lx - 36} 134, ${lx - 42} 162, ${lx - 44} 182 L ${lx + 44} 182 C ${lx + 42} 162, ${lx + 36} 134, ${lx + 10} 122 Z`}
              fill="url(#mm-shade-dark)"
            />
            {/* Antique gold rim */}
            <ellipse cx={lx} cy="182" rx="44" ry="5" fill="#422B18" stroke="url(#mm-brass)" strokeWidth="2.4" />
            {/* Glowing Edison bulb & halo */}
            <circle cx={lx} cy="186" r="56" fill="url(#mm-bulb-halo)" opacity="0.58" />
            <ellipse cx={lx} cy="184" rx="14" ry="7" fill="#FFFDF2" />
          </g>
        ))}

        {/* === ONE GRAND CENTERPIECE DOME PENDANT LAMP (Matches 3D Table Center Lamp!) === */}
        <g className="animate-lamp-flicker-a">
          {/* Wide volumetric spotlight cone bathing logo, cake & foreground table */}
          <polygon points="694,116 906,116 1245,860 355,860" fill="url(#mm-center-cone)" />
          {/* Heavy cord & brass collar */}
          <rect x="795" y="0" width="10" height="44" fill="#18100C" />
          <path d="M 768 44 Q 800 22 832 44 Z" fill="url(#mm-brass)" />
          {/* Oversized dark enamel dome */}
          <path
            d="M 774 44 C 718 58, 692 88, 686 116 L 914 116 C 908 88, 882 58, 826 44 Z"
            fill="url(#mm-shade-dark)"
          />
          <ellipse cx="800" cy="116" rx="114" ry="12" fill="#FFF0C4" stroke="url(#mm-brass)" strokeWidth="4" opacity="0.95" />
          {/* Warm incandescent bulb halo */}
          <circle cx="800" cy="124" r="145" fill="url(#mm-bulb-halo)" opacity="0.55" />
          <ellipse cx="800" cy="118" rx="34" ry="11" fill="#FFFDF4" />
        </g>

        {/* === FOREGROUND DEEP WALNUT TABLETOP WITH ILLUMINATED LIGHT POOL === */}
        <rect x="0" y="694" width="1600" height="206" fill="url(#mm-table-front)" />
        <rect x="0" y="694" width="1600" height="206" fill="url(#mm-table-pool)" />
        <rect x="0" y="694" width="1600" height="206" fill="url(#mm-wood-grain)" />
        {/* Warm specular brass-lit edge highlight along tabletop front lip */}
        <line x1="0" y1="696" x2="1600" y2="696" stroke="#F4C787" strokeWidth="3.5" opacity="0.52" />
        <line x1="0" y1="744" x2="1600" y2="744" stroke="#2D1508" strokeWidth="1.8" opacity="0.34" />
        <line x1="0" y1="816" x2="1600" y2="816" stroke="#2D1508" strokeWidth="1.8" opacity="0.3" />

        {/* Grounded contact shadow directly beneath the cake stand */}
        <ellipse cx="800" cy="790" rx="255" ry="42" fill="url(#mm-stand-floor-shadow)" />

        {/* Subtle dark atmospheric edge vignette for cinematic focus */}
        <rect x="0" y="0" width="1600" height="900" fill="url(#mm-vignette)" />
      </svg>

      {/* Live drifting golden dust motes & festive sprinkles */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
};
