import React from 'react';

interface StrawberryProps {
  cx: number;
  cy: number;
  scale?: number;
  tilt?: number;
}

const Strawberry: React.FC<StrawberryProps> = ({ cx, cy, scale = 1, tilt = 0 }) => (
  <g transform={`translate(${cx}, ${cy}) rotate(${tilt}) scale(${scale})`}>
    {/* Body */}
    <path
      d="M 0 -22 C 15 -22, 18 -6, 13 8 C 9 18, 4 23, 0 24 C -4 23, -9 18, -13 8 C -18 -6, -15 -22, 0 -22 Z"
      fill="#DF2B34"
      stroke="#B31821"
      strokeWidth="1.5"
    />
    {/* Glossy highlight */}
    <ellipse cx="-5" cy="-7" rx="3.5" ry="7" fill="#FF7B80" opacity="0.55" transform="rotate(-14 -5 -7)" />
    {/* Tiny seeds */}
    <g fill="#FFD98E">
      <circle cx="-6" cy="-10" r="1.1" />
      <circle cx="5" cy="-11" r="1.1" />
      <circle cx="0" cy="-4" r="1.1" />
      <circle cx="-7" cy="2" r="1.1" />
      <circle cx="6" cy="1" r="1.1" />
      <circle cx="-2" cy="9" r="1.1" />
      <circle cx="4" cy="10" r="1.1" />
      <circle cx="0" cy="16" r="1" />
    </g>
    {/* Green calyx leaves */}
    <path
      d="M -11 -20 Q -5 -26 0 -20 Q 5 -26 11 -20 Q 6 -16 0 -17 Q -6 -16 -11 -20 Z"
      fill="#529937"
      stroke="#3B7525"
      strokeWidth="1"
    />
    <path d="M 0 -21 L 0 -26" stroke="#45822D" strokeWidth="2.4" strokeLinecap="round" />
  </g>
);

const CreamRosette: React.FC<{ cx: number; cy: number; scale?: number }> = ({
  cx,
  cy,
  scale = 1,
}) => (
  <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
    <ellipse cx="0" cy="7" rx="18" ry="11" fill="#F6EBDC" stroke="#E4D2BA" strokeWidth="1" />
    <ellipse cx="0" cy="2" rx="14" ry="9" fill="#FFF8EE" />
    <path d="M -8 0 Q 0 -13 6 -14 Q 3 -4 9 1 Z" fill="#FFFDF8" />
  </g>
);

export const CenterCake: React.FC = () => {
  const basePearls = Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const x = 104 + t * 212;
    const y = 264 + Math.sin(t * Math.PI) * 14;
    return { x, y };
  });

  return (
    <div className="animate-cake-breathe relative flex items-center justify-center select-none">
      <svg
        viewBox="0 0 420 400"
        className="h-[clamp(146px,44dvh,350px)] w-auto max-w-[80vw] drop-shadow-[0_14px_24px_rgba(92,43,18,0.22)]"
        role="img"
        aria-label="Çilekli ve kıvılcımlı pasta"
      >
        <defs>
          {/* Ceramic stand gradient */}
          <linearGradient id="stand-white" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ECE2D7" />
            <stop offset="35%" stopColor="#FFFDF9" />
            <stop offset="72%" stopColor="#F5ECE2" />
            <stop offset="100%" stopColor="#DDD0C2" />
          </linearGradient>

          {/* Pink bottom sponge/cream */}
          <linearGradient id="cake-pink-lower" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E1738E" />
            <stop offset="45%" stopColor="#F596AE" />
            <stop offset="100%" stopColor="#DB6B86" />
          </linearGradient>

          {/* Vanilla sponge middle */}
          <linearGradient id="cake-sponge" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E7BD82" />
            <stop offset="48%" stopColor="#F8D8A4" />
            <stop offset="100%" stopColor="#DFB377" />
          </linearGradient>

          {/* Strawberry pink drip icing */}
          <linearGradient id="cake-drip" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFA5BE" />
            <stop offset="55%" stopColor="#F57A9B" />
            <stop offset="100%" stopColor="#E46385" />
          </linearGradient>

          {/* Sparkler radial glow */}
          <radialGradient id="spark-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="28%" stopColor="#FFE57F" stopOpacity="0.95" />
            <stop offset="65%" stopColor="#FF9100" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FF6D00" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* === WHITE CERAMIC CAKE STAND === */}
        {/* Stand base */}
        <ellipse cx="210" cy="368" rx="84" ry="18" fill="url(#stand-white)" stroke="#D9CBB9" strokeWidth="1.5" />
        {/* Stand stem */}
        <path
          d="M 184 294 L 236 294 C 232 325, 240 350, 266 364 L 154 364 C 180 350, 188 325, 184 294 Z"
          fill="url(#stand-white)"
        />
        {/* Stem collar ring */}
        <ellipse cx="210" cy="316" rx="26" ry="8" fill="#EFE6DC" />
        {/* Stand top plate */}
        <ellipse cx="210" cy="282" rx="146" ry="30" fill="#DDD0C3" />
        <ellipse cx="210" cy="276" rx="146" ry="28" fill="url(#stand-white)" stroke="#E3D7C9" strokeWidth="1.5" />
        <ellipse cx="210" cy="274" rx="134" ry="22" fill="#FFFDF9" />

        {/* === CAKE BODY === */}
        {/* Lower strawberry cream layer */}
        <path
          d="M 102 222 L 102 266 C 102 284, 318 284, 318 266 L 318 222 Z"
          fill="url(#cake-pink-lower)"
        />
        {/* Vanilla sponge middle layer */}
        <path
          d="M 102 182 L 102 226 C 102 242, 318 242, 318 226 L 318 182 Z"
          fill="url(#cake-sponge)"
        />
        {/* Middle cream filling seam */}
        <path
          d="M 102 214 C 102 230, 318 230, 318 214 L 318 226 C 318 242, 102 242, 102 226 Z"
          fill="#FFF4E0"
        />

        {/* Top strawberry pink icing with organic drips */}
        <path
          d="
            M 101 154
            L 101 196
            C 106 208, 118 208, 123 194
            C 129 182, 138 190, 141 206
            C 145 218, 159 218, 162 200
            C 166 184, 179 186, 185 202
            C 191 215, 206 214, 210 198
            C 215 184, 229 186, 234 205
            C 239 218, 253 216, 257 199
            C 262 182, 275 186, 281 201
            C 287 212, 299 208, 304 195
            C 309 186, 316 192, 319 192
            L 319 154 Z
          "
          fill="url(#cake-drip)"
        />
        {/* Cake top surface ellipse */}
        <ellipse cx="210" cy="154" rx="109" ry="26" fill="#FFA6BF" stroke="#F47E9F" strokeWidth="1.5" />
        {/* Gloss highlight on top icing */}
        <ellipse cx="198" cy="151" rx="76" ry="15" fill="#FFC1D3" opacity="0.48" />

        {/* Sprinkles scattered on top icing */}
        <g>
          <rect x="164" y="152" width="8" height="3" rx="1.5" fill="#FFE059" transform="rotate(-18 168 153)" />
          <rect x="188" y="160" width="8" height="3" rx="1.5" fill="#5AC2EE" transform="rotate(24 192 161)" />
          <rect x="224" y="158" width="8" height="3" rx="1.5" fill="#7CD472" transform="rotate(-28 228 159)" />
          <rect x="248" y="150" width="8" height="3" rx="1.5" fill="#FFFFFF" transform="rotate(15 252 151)" />
          <rect x="206" y="144" width="7" height="3" rx="1.5" fill="#FF6E8E" transform="rotate(-10 209 145)" />
        </g>

        {/* Piped white cream base pearls */}
        {basePearls.map((p, idx) => (
          <g key={idx}>
            <circle cx={p.x} cy={p.y} r="9" fill="#F8EFE2" stroke="#E4D2BA" strokeWidth="0.8" />
            <circle cx={p.x - 1.5} cy={p.y - 2} r="5.5" fill="#FFFDF9" />
          </g>
        ))}

        {/* === TOP CREAM ROSETTES & STRAWBERRIES === */}
        {/* Back row strawberries & rosettes */}
        <CreamRosette cx={166} cy={133} scale={0.85} />
        <Strawberry cx={166} cy={112} scale={0.85} tilt={-8} />

        <CreamRosette cx={254} cy={133} scale={0.85} />
        <Strawberry cx={254} cy={112} scale={0.85} tilt={8} />

        {/* Side rosettes & strawberries */}
        <CreamRosette cx={124} cy={147} scale={0.94} />
        <Strawberry cx={122} cy={126} scale={0.9} tilt={-14} />

        <CreamRosette cx={296} cy={147} scale={0.94} />
        <Strawberry cx={298} cy={126} scale={0.9} tilt={14} />

        {/* Front-left & front-right */}
        <CreamRosette cx={158} cy={166} scale={1.02} />
        <Strawberry cx={158} cy={143} scale={0.96} tilt={-6} />

        <CreamRosette cx={262} cy={166} scale={1.02} />
        <Strawberry cx={262} cy={143} scale={0.96} tilt={6} />

        {/* Front center cream rosette */}
        <CreamRosette cx={210} cy={171} scale={1.04} />

        {/* === BRAIDED FUSE & LIVE SPARKS AT CENTER === */}
        {/* Tiny cream collar around fuse base */}
        <ellipse cx="210" cy="148" rx="9" ry="4.5" fill="#E87C98" opacity="0.65" />

        {/* Braided curved fuse */}
        <path
          d="M 210 148 Q 207 124 218 104"
          fill="none"
          stroke="#B98758"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M 210 148 Q 207 124 218 104"
          fill="none"
          stroke="#E5B98A"
          strokeWidth="3"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />

        {/* Subtle rising smoke wisps */}
        <g className="animate-smoke-rise" style={{ transformOrigin: '220px 98px' }}>
          <circle cx="220" cy="86" r="8" fill="#FFFFFF" opacity="0.35" />
          <circle cx="226" cy="72" r="11" fill="#FFFFFF" opacity="0.22" />
        </g>

        {/* Live flickering sparkler burst */}
        <g className="animate-spark-pulse" style={{ transformOrigin: '220px 101px' }}>
          {/* Outer warm glow */}
          <circle cx="220" cy="101" r="32" fill="url(#spark-glow)" />

          {/* Radiating golden spark rays */}
          <g stroke="#FFE885" strokeWidth="2.2" strokeLinecap="round">
            <line x1="220" y1="101" x2="220" y2="66" />
            <line x1="220" y1="101" x2="246" y2="75" />
            <line x1="220" y1="101" x2="256" y2="99" />
            <line x1="220" y1="101" x2="244" y2="124" />
            <line x1="220" y1="101" x2="195" y2="76" />
            <line x1="220" y1="101" x2="184" y2="100" />
            <line x1="220" y1="101" x2="196" y2="122" />
            <line x1="220" y1="101" x2="233" y2="70" stroke="#FFB347" strokeWidth="1.6" />
            <line x1="220" y1="101" x2="205" y2="71" stroke="#FFB347" strokeWidth="1.6" />
          </g>

          {/* Flying spark dots */}
          <circle cx="238" cy="68" r="2.2" fill="#FFF7B2" />
          <circle cx="255" cy="86" r="2" fill="#FFD15C" />
          <circle cx="187" cy="84" r="2.1" fill="#FFE885" />
          <circle cx="249" cy="117" r="1.8" fill="#FFA726" />
          <circle cx="211" cy="63" r="1.9" fill="#FFFDF0" />

          {/* Bright white-hot core */}
          <circle cx="220" cy="101" r="7.5" fill="#FFFDF5" />
        </g>
      </svg>
    </div>
  );
};
