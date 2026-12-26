import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  kind: 'sprinkle' | 'ribbon';
  color: string;
  size: number;
  phase: number;
}

const CONFETTI_COLORS = ['#F6C945', '#EF5D66', '#4CAEE8', '#9D6CE0', '#70CB6E', '#F994B4'];

const TILE_ROWS = 4;
const TILE_COLS = 28;
const TILE_PALETTE = ['#F4D2D0', '#F7E7D7', '#CFE0D7', '#F2CBCB', '#F8ECE0', '#D7E5DD'];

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
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const count = 16;
    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.78,
      vx: (Math.random() - 0.5) * 14,
      vy: 8 + Math.random() * 14,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 1.4,
      kind: i % 3 === 0 ? 'ribbon' : 'sprinkle',
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 6 + Math.random() * 5,
      phase: Math.random() * Math.PI * 2,
    }));

    const drawFrame = (dt: number, elapsed: number) => {
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        if (!prefersReducedMotion) {
          p.x += (p.vx + Math.sin(elapsed * 0.9 + p.phase) * 8) * dt;
          p.y += p.vy * dt;
          p.rot += p.vRot * dt;

          if (p.y > height * 0.8) {
            p.y = -20;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = 0.86;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;

        if (p.kind === 'sprinkle') {
          const w = p.size * 1.45;
          const h = p.size * 0.48;
          const r = h / 2;
          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2, w, h, r);
          ctx.fill();
        } else {
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.quadraticCurveTo(-p.size * 0.35, -p.size * 0.55, 0, 0);
          ctx.quadraticCurveTo(p.size * 0.35, p.size * 0.55, p.size, 0);
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    if (prefersReducedMotion) {
      drawFrame(0, 0);
      return () => window.removeEventListener('resize', handleResize);
    }

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      drawFrame(dt, (now - startTime) / 1000);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const pendantPositions = [285, 472, 1128, 1315];

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#F1C1B0]">
      {/* 2D Illustrated Warm Pastel Bakery Kitchen */}
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="wall-peach" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#EBB4A2" />
            <stop offset="55%" stopColor="#F5CBBF" />
            <stop offset="100%" stopColor="#E9B2A0" />
          </linearGradient>

          <linearGradient id="wall-side-left" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#D79A87" />
            <stop offset="100%" stopColor="#EBB6A4" />
          </linearGradient>

          <linearGradient id="wall-side-right" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#EAB4A3" />
            <stop offset="100%" stopColor="#D49582" />
          </linearGradient>

          <linearGradient id="lamp-glow" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF7D6" stopOpacity="0.58" />
            <stop offset="60%" stopColor="#FFE9B5" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFE9B5" stopOpacity="0" />
          </linearGradient>

          <radialGradient id="center-warm-glow" cx="50%" cy="42%" r="48%">
            <stop offset="0%" stopColor="#FFF4DC" stopOpacity="0.52" />
            <stop offset="65%" stopColor="#F9D5C2" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#E7A793" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="wood-counter-back" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#DFB382" />
            <stop offset="100%" stopColor="#BE8954" />
          </linearGradient>

          <linearGradient id="wood-table-front" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#E5B887" />
            <stop offset="18%" stopColor="#D9A571" />
            <stop offset="100%" stopColor="#C18752" />
          </linearGradient>

          <linearGradient id="cabinet-mint" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9DB7AE" />
            <stop offset="100%" stopColor="#7C988E" />
          </linearGradient>

          <linearGradient id="ceiling-trim" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8F5538" />
            <stop offset="55%" stopColor="#B0724E" />
            <stop offset="100%" stopColor="#7C482E" />
          </linearGradient>

          <radialGradient id="table-cake-shadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#6D3D1C" stopOpacity="0.34" />
            <stop offset="70%" stopColor="#6D3D1C" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#6D3D1C" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Back & Side Walls */}
        <rect x="0" y="0" width="1600" height="580" fill="url(#wall-peach)" />
        <polygon points="0,0 165,52 165,560 0,620" fill="url(#wall-side-left)" />
        <polygon points="1600,0 1435,52 1435,560 1600,620" fill="url(#wall-side-right)" />
        <ellipse cx="800" cy="300" rx="680" ry="320" fill="url(#center-warm-glow)" />

        {/* Ceiling Wood Trim */}
        <polygon points="0,0 1600,0 1445,56 155,56" fill="#C68B64" opacity="0.55" />
        <rect x="145" y="42" width="1310" height="16" fill="url(#ceiling-trim)" />
        <polygon points="0,0 155,42 155,58 0,24" fill="#9D6040" />
        <polygon points="1600,0 1445,42 1445,58 1600,24" fill="#9D6040" />

        {/* Left Sunlit Window */}
        <g>
          <polygon points="0,95 96,132 96,472 0,492" fill="#A96E47" />
          <polygon points="0,108 82,140 82,462 0,478" fill="#FDF2DB" />
          {/* Window mullions */}
          <polygon points="0,248 82,262 82,276 0,264" fill="#B57A52" />
          <polygon points="0,364 82,374 82,388 0,378" fill="#B57A52" />
          <polygon points="36,120 46,124 46,468 36,470" fill="#B57A52" />
          {/* Soft sunbeam */}
          <polygon points="82,140 280,260 280,580 82,462" fill="#FFF4D8" opacity="0.16" />
        </g>

        {/* Pastel Square Tile Backsplash */}
        <g transform="translate(150, 384)">
          <rect x="0" y="0" width="1300" height="196" fill="#EBD7CD" />
          {Array.from({ length: TILE_ROWS }).map((_, r) =>
            Array.from({ length: TILE_COLS }).map((__, c) => {
              const color = TILE_PALETTE[(r * 7 + c * 3) % TILE_PALETTE.length];
              return (
                <rect
                  key={`${r}-${c}`}
                  x={c * 46.5 + 2}
                  y={r * 49 + 2}
                  width={43.5}
                  height={46}
                  rx={3}
                  fill={color}
                  opacity="0.92"
                />
              );
            }),
          )}
          {/* Left wall angled tiles */}
          <polygon points="-150,34 0,0 0,196 -150,240" fill="#E6C5BE" opacity="0.88" />
          {/* Right wall angled tiles */}
          <polygon points="1300,0 1450,34 1450,240 1300,196" fill="#DFC0B9" opacity="0.88" />
        </g>

        {/* 4 Pendant Lamps */}
        {pendantPositions.map((lx, idx) => (
          <g key={idx}>
            {/* Light cone */}
            <polygon
              points={`${lx - 34},206 ${lx + 34},206 ${lx + 160},580 ${lx - 160},580`}
              fill="url(#lamp-glow)"
            />
            {/* Cord */}
            <rect x={lx - 2} y="0" width="4" height="142" fill="#7D563F" />
            {/* Cap */}
            <path d={`M ${lx - 14} 142 Q ${lx} 128 ${lx + 14} 142 Z`} fill="#8B634B" />
            {/* Dome shade */}
            <path
              d={`M ${lx - 12} 142 C ${lx - 42} 156, ${lx - 46} 188, ${lx - 48} 206 L ${lx + 48} 206 C ${lx + 46} 188, ${lx + 42} 156, ${lx + 12} 142 Z`}
              fill="#F6E8CC"
              stroke="#D8C29F"
              strokeWidth="2"
            />
            {/* Warm glowing bulb */}
            <ellipse cx={lx} cy="208" rx="18" ry="8" fill="#FFFDF0" />
            <ellipse cx={lx} cy="208" rx="34" ry="12" fill="#FFE8A3" opacity="0.35" />
          </g>
        ))}

        {/* Left Wooden Shelf + Flour Bag, Jar & Rolling Pin */}
        <g transform="translate(198, 250)">
          {/* Shelf shadow */}
          <rect x="6" y="88" width="295" height="16" rx="4" fill="#9D6040" opacity="0.28" />
          {/* Brackets */}
          <polygon points="36,88 54,88 36,118" fill="#B57952" />
          <polygon points="265,88 247,88 265,118" fill="#B57952" />
          {/* Shelf plank */}
          <rect x="0" y="74" width="305" height="15" rx="4" fill="#C98F62" />
          <rect x="0" y="74" width="305" height="5" rx="2" fill="#DDA97E" />
          {/* Flour bag */}
          <path
            d="M 35 12 Q 55 4 78 12 L 85 74 L 28 74 Z"
            fill="#DFC29A"
            stroke="#C29F74"
            strokeWidth="2"
          />
          <rect x="42" y="28" width="29" height="18" rx="3" fill="#F2DEC0" />
          <text
            x="56.5"
            y="40.5"
            textAnchor="middle"
            fontSize="9"
            fontWeight="700"
            fill="#8D6744"
          >
            Flour
          </text>
          {/* Glass jar */}
          <rect x="108" y="28" width="44" height="46" rx="8" fill="#FFFFFF" fillOpacity="0.58" stroke="#D5C6B8" strokeWidth="2" />
          <rect x="113" y="42" width="34" height="29" rx="4" fill="#FAF2E4" />
          <rect x="114" y="20" width="32" height="9" rx="3" fill="#B88154" />
          {/* Rolling pin */}
          <rect x="164" y="61" width="14" height="8" rx="4" fill="#B97D4F" />
          <rect x="276" y="61" width="14" height="8" rx="4" fill="#B97D4F" />
          <rect x="178" y="55" width="98" height="20" rx="6" fill="#D59D6A" />
          <rect x="182" y="58" width="90" height="5" rx="2" fill="#E6B686" opacity="0.7" />
        </g>

        {/* Right Wooden Shelf + Bowls & Jars */}
        <g transform="translate(1265, 246)">
          <rect x="0" y="92" width="250" height="16" rx="4" fill="#9D6040" opacity="0.28" />
          <polygon points="34,92 52,92 34,122" fill="#B57952" />
          <rect x="0" y="78" width="255" height="15" rx="4" fill="#C98F62" />
          <rect x="0" y="78" width="255" height="5" rx="2" fill="#DDA97E" />
          {/* Stacked pastel bowls */}
          <path d="M 22 52 L 122 52 Q 116 78 72 78 Q 28 78 22 52 Z" fill="#A9C7BE" />
          <path d="M 28 36 L 116 36 Q 110 54 72 54 Q 34 54 28 36 Z" fill="#F2BAC1" />
          {/* Glass jars */}
          <rect x="148" y="18" width="52" height="60" rx="9" fill="#FFFFFF" fillOpacity="0.58" stroke="#D5C6B8" strokeWidth="2" />
          <rect x="154" y="42" width="40" height="33" rx="4" fill="#FBF5EA" />
          <rect x="156" y="10" width="36" height="9" rx="3" fill="#B88154" />
        </g>

        {/* Lower Mint Green Cabinets */}
        <rect x="0" y="576" width="1600" height="140" fill="url(#cabinet-mint)" />
        {/* Cabinet doors & wooden knobs */}
        {[290, 460, 630, 800, 970, 1140, 1310].map((dx, i) => (
          <g key={i}>
            <line x1={dx} y1="590" x2={dx} y2="708" stroke="#6E897F" strokeWidth="2.5" />
            <circle cx={dx - 16} cy="622" r="5" fill="#B78353" />
            <circle cx={dx + 16} cy="622" r="5" fill="#B78353" />
          </g>
        ))}

        {/* Back & Side Wooden Countertops */}
        <polygon points="0,572 280,552 1320,552 1600,572 1600,596 1320,582 280,582 0,596" fill="url(#wood-counter-back)" />
        <rect x="260" y="552" width="1080" height="14" fill="#E8BF90" opacity="0.6" />

        {/* Left Counter Props: Sink, Flour Bag, Whisk Jar, Rolling Pin */}
        <g>
          {/* Sink basin & chrome faucet */}
          <polygon points="10,564 210,556 175,606 0,606" fill="#C4C9CD" stroke="#9AA1A6" strokeWidth="2" />
          <polygon points="24,570 184,564 162,596 10,596" fill="#92999F" />
          <path
            d="M 48 564 L 48 518 Q 48 498 68 498 Q 84 498 86 516"
            fill="none"
            stroke="#D6DCE0"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <rect x="38" y="558" width="22" height="8" rx="3" fill="#B2B9BF" />

          {/* Left counter Flour bag */}
          <path
            d="M 180 462 Q 214 452 248 462 L 260 562 L 168 562 Z"
            fill="#DFC197"
            stroke="#BE986A"
            strokeWidth="2.5"
          />
          <rect x="188" y="492" width="52" height="32" rx="6" fill="#F3E1C6" />
          <text
            x="214"
            y="513"
            textAnchor="middle"
            fontSize="14"
            fontWeight="700"
            fill="#8D6744"
          >
            Flour
          </text>

          {/* Whisk in glass jar */}
          <line x1="300" y1="490" x2="292" y2="532" stroke="#B68B60" strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="301" cy="482" rx="10" ry="16" fill="none" stroke="#B9C1C7" strokeWidth="2" />
          <rect x="278" y="514" width="38" height="48" rx="8" fill="#FFFFFF" fillOpacity="0.6" stroke="#D5C6B8" strokeWidth="2" />
          <rect x="283" y="534" width="28" height="24" rx="4" fill="#FAF2E4" />

          {/* Left counter rolling pin */}
          <rect x="342" y="544" width="18" height="9" rx="4" fill="#B87D4E" />
          <rect x="498" y="544" width="18" height="9" rx="4" fill="#B87D4E" />
          <rect x="360" y="536" width="138" height="25" rx="7" fill="#D59D6A" />
          <rect x="368" y="540" width="122" height="6" rx="3" fill="#E9BB8C" opacity="0.7" />
        </g>

        {/* Right Counter Props: Rolling pin, Jars, Utensil Crock, Mixing Bowl */}
        <g>
          {/* Right rolling pin */}
          <rect x="1116" y="544" width="18" height="9" rx="4" fill="#B87D4E" />
          <rect x="1256" y="544" width="18" height="9" rx="4" fill="#B87D4E" />
          <rect x="1134" y="536" width="122" height="24" rx="7" fill="#D59D6A" />

          {/* Small & tall jars */}
          <rect x="1272" y="514" width="44" height="48" rx="7" fill="#FFFFFF" fillOpacity="0.6" stroke="#D5C6B8" strokeWidth="2" />
          <rect x="1277" y="530" width="34" height="28" rx="4" fill="#E7CFA8" />
          <rect x="1278" y="505" width="32" height="9" rx="3" fill="#B88154" />

          <rect x="1328" y="468" width="60" height="94" rx="10" fill="#FFFFFF" fillOpacity="0.62" stroke="#D5C6B8" strokeWidth="2" />
          <rect x="1335" y="502" width="46" height="55" rx="5" fill="#FAF2E4" />
          <rect x="1336" y="458" width="44" height="10" rx="3" fill="#B88154" />

          {/* Pink utensil crock with wooden spoons */}
          <rect x="1420" y="438" width="12" height="62" rx="5" fill="#C98F5D" transform="rotate(-12 1426 468)" />
          <ellipse cx="1418" cy="434" rx="11" ry="15" fill="#D79F6D" transform="rotate(-12 1418 434)" />
          <rect x="1446" y="434" width="12" height="66" rx="4" fill="#B97E4D" transform="rotate(9 1452 465)" />
          <rect x="1442" y="424" width="20" height="26" rx="4" fill="#D9A372" transform="rotate(9 1452 436)" />
          <rect x="1410" y="486" width="56" height="76" rx="12" fill="#F0BDC1" stroke="#DF9FA4" strokeWidth="2" />

          {/* Mixing bowl */}
          <path d="M 1446 544 L 1546 544 Q 1538 588 1496 588 Q 1454 588 1446 544 Z" fill="#F7EFE4" />
          <path d="M 1450 554 L 1542 554 Q 1538 566 1532 572 L 1460 572 Q 1454 566 1450 554 Z" fill="#B6CFC5" />
        </g>

        {/* Foreground Honey-Oak Countertop / Table */}
        <rect x="0" y="694" width="1600" height="206" fill="url(#wood-table-front)" />
        <line x1="0" y1="696" x2="1600" y2="696" stroke="#F0CC9F" strokeWidth="4" />
        <line x1="0" y1="744" x2="1600" y2="744" stroke="#B67E4C" strokeWidth="1.5" opacity="0.24" />
        <line x1="0" y1="816" x2="1600" y2="816" stroke="#B67E4C" strokeWidth="1.5" opacity="0.22" />

        {/* Soft ambient shadow under the cake stand */}
        <ellipse cx="800" cy="792" rx="235" ry="38" fill="url(#table-cake-shadow)" />
      </svg>

      {/* Gently drifting 2D confetti & sprinkles */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
};
