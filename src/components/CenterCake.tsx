import React from 'react';

interface StrawberryProps {
  cx: number;
  cy: number;
  scale?: number;
  tilt?: number;
}

const Strawberry: React.FC<StrawberryProps> = ({ cx, cy, scale = 1, tilt = 0 }) => (
  <g transform={`translate(${cx}, ${cy}) rotate(${tilt}) scale(${scale})`}>
    {/* Subtle soft contact shadow on cream rosette */}
    <ellipse cx="0" cy="21" rx="12" ry="4" fill="#5D1622" opacity="0.28" />
    {/* Plump shaded berry body */}
    <path
      d="M 0 -22 C 15.5 -22, 18.5 -5, 13.5 8.5 C 9.5 18.5, 4 23.5, 0 24.5 C -4 23.5, -9.5 18.5, -13.5 8.5 C -18.5 -5, -15.5 -22, 0 -22 Z"
      fill="url(#berry-grad)"
      stroke="#85111B"
      strokeWidth="1.2"
    />
    {/* Warm rim light along top edge from overhead lamp */}
    <path
      d="M -10 -18 Q 0 -23 10 -18"
      fill="none"
      stroke="#FFD0C2"
      strokeWidth="1.8"
      strokeLinecap="round"
      opacity="0.55"
    />
    {/* Glossy curved specular highlight */}
    <ellipse
      cx="-6"
      cy="-6.5"
      rx="3.8"
      ry="8"
      fill="#FFA3A8"
      opacity="0.52"
      transform="rotate(-14 -6 -6.5)"
    />
    <ellipse cx="-7.2" cy="-10" rx="1.4" ry="3.2" fill="#FFFFFF" opacity="0.65" transform="rotate(-14 -7.2 -10)" />
    {/* Sunken golden achenes (seeds) */}
    <g>
      {[
        [-6, -10],
        [5, -11],
        [0, -4.5],
        [-7.5, 2],
        [6.5, 1.5],
        [-2.2, 9.5],
        [4.5, 10],
        [0, 16.5],
      ].map(([sx, sy], i) => (
        <g key={i} transform={`translate(${sx}, ${sy})`}>
          <ellipse cx="0" cy="0.6" rx="1.35" ry="1.8" fill="#8C101A" opacity="0.55" />
          <ellipse cx="0" cy="0" rx="0.95" ry="1.3" fill="#FFE094" />
        </g>
      ))}
    </g>
    {/* Detailed dark-green calyx leaves with lighter veins */}
    <path
      d="M -13 -19 Q -7 -26 0 -20 Q 7 -26 13 -19 Q 7 -15 0 -16.5 Q -7 -15 -13 -19 Z"
      fill="url(#leaf-grad)"
      stroke="#255416"
      strokeWidth="1"
    />
    <path d="M -5 -20 Q -2 -23 0 -19 M 5 -20 Q 2 -23 0 -19" stroke="#7DC45A" strokeWidth="1" fill="none" opacity="0.65" />
    <path d="M 0 -20 L 0 -27" stroke="#366E22" strokeWidth="2.6" strokeLinecap="round" />
  </g>
);

const CreamRosette: React.FC<{ cx: number; cy: number; scale?: number }> = ({
  cx,
  cy,
  scale = 1,
}) => (
  <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
    <ellipse cx="0" cy="9.5" rx="18" ry="8.5" fill="#A65E6F" opacity="0.22" />
    <ellipse cx="0" cy="6.5" rx="18" ry="10.5" fill="url(#rosette-base)" stroke="#DEC8AB" strokeWidth="0.9" />
    <ellipse cx="0" cy="2" rx="14.5" ry="8.5" fill="#FFF7EA" />
    {/* Sculpted swirl flute ridges */}
    <path d="M -12 4 Q -4 -6 6 -4" fill="none" stroke="#E8D4BA" strokeWidth="1.2" opacity="0.6" />
    <path d="M -8 0 Q 0 -14 7 -15 Q 4 -4 10 1 Z" fill="#FFFDF8" />
    <path d="M -2 -8 Q 2 -13 6 -14" fill="none" stroke="#FFEBB8" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
  </g>
);

export const CenterCake: React.FC = () => {
  const basePearls = Array.from({ length: 19 }, (_, i) => {
    const t = i / 18;
    const x = 104 + t * 212;
    const y = 264 + Math.sin(t * Math.PI) * 14.5;
    return { x, y };
  });

  const doilyScallops = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const rx = 128;
    const ry = 22.5;
    return { x: 210 + Math.cos(a) * rx, y: 274 + Math.sin(a) * ry };
  });

  return (
    <div className="animate-cake-breathe relative flex items-center justify-center select-none">
      <svg
        viewBox="0 0 420 400"
        className="h-[clamp(148px,45dvh,356px)] w-auto max-w-[82vw] drop-shadow-[0_18px_28px_rgba(12,5,2,0.58)]"
        role="img"
        aria-label="Çilekli ve kıvılcımlı pasta"
      >
        <defs>
          {/* Real baked sponge pore micro-texture */}
          <pattern id="cake-crumb-tex" width="22" height="22" patternUnits="userSpaceOnUse">
            <rect width="22" height="22" fill="transparent" />
            <circle cx="4" cy="6" r="1.15" fill="#B57B3A" opacity="0.28" />
            <circle cx="13" cy="4" r="0.85" fill="#FFE8BC" opacity="0.34" />
            <circle cx="18" cy="12" r="1.25" fill="#AA6F32" opacity="0.25" />
            <circle cx="8" cy="16" r="1.05" fill="#AD7236" opacity="0.26" />
            <circle cx="15" cy="19" r="0.75" fill="#FFF0CF" opacity="0.3" />
          </pattern>

          {/* Ceramic stand gradient with deep lamp-lit chiaroscuro */}
          <linearGradient id="stand-white" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#B8A89A" />
            <stop offset="28%" stopColor="#FFFDF8" />
            <stop offset="68%" stopColor="#EDE2D4" />
            <stop offset="100%" stopColor="#9A897A" />
          </linearGradient>

          {/* Antique brushed gold stand trim */}
          <linearGradient id="stand-gold" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8F6120" />
            <stop offset="30%" stopColor="#FCE089" />
            <stop offset="66%" stopColor="#D7A13B" />
            <stop offset="100%" stopColor="#7C5119" />
          </linearGradient>

          {/* Soft grounded shadow under stand */}
          <radialGradient id="stand-shadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1A0A04" stopOpacity="0.62" />
            <stop offset="62%" stopColor="#1A0A04" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#1A0A04" stopOpacity="0" />
          </radialGradient>

          {/* Warm golden halo behind cake from overhead lamp */}
          <radialGradient id="cake-aura" cx="50%" cy="42%" r="50%">
            <stop offset="0%" stopColor="#FFEAC0" stopOpacity="0.38" />
            <stop offset="52%" stopColor="#FFCA80" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#FFCA80" stopOpacity="0" />
          </radialGradient>

          {/* Pink bottom cream layer with richer depth */}
          <linearGradient id="cake-pink-lower" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#B84B66" />
            <stop offset="34%" stopColor="#F493AC" />
            <stop offset="72%" stopColor="#E1708D" />
            <stop offset="100%" stopColor="#A63F59" />
          </linearGradient>

          {/* Vanilla génoise sponge middle layer */}
          <linearGradient id="cake-sponge" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#B9874E" />
            <stop offset="34%" stopColor="#FADDA8" />
            <stop offset="72%" stopColor="#E8BD80" />
            <stop offset="100%" stopColor="#AA7740" />
          </linearGradient>

          {/* Strawberry pink drip icing */}
          <linearGradient id="cake-drip" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFB5CA" />
            <stop offset="48%" stopColor="#F27295" />
            <stop offset="100%" stopColor="#C9486B" />
          </linearGradient>

          {/* Berry radial shading */}
          <radialGradient id="berry-grad" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#FF525A" />
            <stop offset="45%" stopColor="#D9202B" />
            <stop offset="100%" stopColor="#7C0C15" />
          </radialGradient>

          {/* Leaf gradient */}
          <linearGradient id="leaf-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#62B542" />
            <stop offset="100%" stopColor="#2F6B1E" />
          </linearGradient>

          {/* Cream rosette shading */}
          <radialGradient id="rosette-base" cx="38%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFFDF8" />
            <stop offset="75%" stopColor="#F3E4CE" />
            <stop offset="100%" stopColor="#DCC4A6" />
          </radialGradient>

          {/* Chocolate wafer curl */}
          <linearGradient id="wafer-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3B2012" />
            <stop offset="45%" stopColor="#7D4A28" />
            <stop offset="100%" stopColor="#2D160B" />
          </linearGradient>

          {/* Sparkler radial glow */}
          <radialGradient id="spark-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="26%" stopColor="#FFE57F" stopOpacity="0.96" />
            <stop offset="62%" stopColor="#FF8F00" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#FF5E00" stopOpacity="0" />
          </radialGradient>

          {/* Sparkler bounce light spilling onto top frosting */}
          <radialGradient id="spark-bounce" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF0A8" stopOpacity="0.62" />
            <stop offset="55%" stopColor="#FFBD5C" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#FF9E38" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Warm ambient overhead lamp halo behind cake */}
        <ellipse cx="210" cy="184" rx="176" ry="134" fill="url(#cake-aura)" />

        {/* === GOLD-TRIMMED PORCELAIN CAKE STAND === */}
        <ellipse cx="210" cy="378" rx="126" ry="20" fill="url(#stand-shadow)" />
        <ellipse cx="210" cy="368" rx="84" ry="18" fill="url(#stand-white)" stroke="url(#stand-gold)" strokeWidth="2.8" />
        <path
          d="M 184 294 L 236 294 C 232 325, 240 350, 266 364 L 154 364 C 180 350, 188 325, 184 294 Z"
          fill="url(#stand-white)"
        />
        <path d="M 196 300 C 194 326, 189 348, 174 360" fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" opacity="0.58" />
        <ellipse cx="210" cy="316" rx="27.5" ry="8.5" fill="#E8DCCB" stroke="url(#stand-gold)" strokeWidth="2.1" />
        <ellipse cx="210" cy="284" rx="146" ry="30" fill="#8C7B6C" />
        <ellipse cx="210" cy="276" rx="146" ry="28" fill="url(#stand-white)" stroke="url(#stand-gold)" strokeWidth="3" />
        <ellipse cx="210" cy="274" rx="134" ry="22" fill="#FFFDF9" stroke="#E8D8C2" strokeWidth="1" />

        {/* Delicate scalloped cream lace doily */}
        <g opacity="0.92">
          {doilyScallops.map((d, i) => (
            <circle key={i} cx={d.x} cy={d.y} r="5.4" fill="#FFF8EC" stroke="#E2CFB4" strokeWidth="0.6" />
          ))}
        </g>

        {/* Soft ambient shadow under cake body on porcelain plate */}
        <ellipse cx="210" cy="270" rx="112" ry="19" fill="#4A2018" opacity="0.28" />

        {/* === CAKE BODY WITH SPONGE TEXTURE, JAM & GLOSSY DRIPS === */}
        {/* Lower strawberry cream layer */}
        <path
          d="M 102 222 L 102 266 C 102 284, 318 284, 318 266 L 318 222 Z"
          fill="url(#cake-pink-lower)"
        />
        {/* Specular highlight band on left side of lower layer */}
        <path d="M 122 232 L 122 268 C 132 273, 148 275, 162 276 L 162 238 Z" fill="#FFFFFF" opacity="0.18" />

        {/* Vanilla sponge middle layer + pore texture */}
        <path
          d="M 102 182 L 102 226 C 102 242, 318 242, 318 226 L 318 182 Z"
          fill="url(#cake-sponge)"
        />
        <path
          d="M 102 182 L 102 226 C 102 242, 318 242, 318 226 L 318 182 Z"
          fill="url(#cake-crumb-tex)"
        />

        {/* Middle cream filling seam + rich ruby strawberry jam ribbon */}
        <path
          d="M 102 213 C 102 229, 318 229, 318 213 L 318 226 C 318 242, 102 242, 102 226 Z"
          fill="#FFF4E0"
        />
        <path
          d="M 102 218 C 102 233, 318 233, 318 218 L 318 222.5 C 318 237.5, 102 237.5, 102 222.5 Z"
          fill="#D92E4A"
          opacity="0.82"
        />

        {/* Subtle drip contact shadow on sponge */}
        <path
          d="
            M 101 158
            L 101 200
            C 106 212, 118 212, 123 198
            C 129 186, 138 194, 141 210
            C 145 222, 159 222, 162 204
            C 166 188, 179 190, 185 206
            C 191 219, 206 218, 210 202
            C 215 188, 229 190, 234 209
            C 239 222, 253 220, 257 203
            C 262 186, 275 190, 281 205
            C 287 216, 299 212, 304 199
            C 309 190, 316 196, 319 196
            L 319 158 Z
          "
          fill="#631C2B"
          opacity="0.22"
        />

        {/* Top strawberry pink icing with organic glossy drips */}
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
        {/* Crisp liquid-glaze specular reflections on drips */}
        <g fill="#FFE2EA" opacity="0.68">
          <ellipse cx="149" cy="204" rx="3.2" ry="7.8" />
          <ellipse cx="196" cy="200" rx="3" ry="6.8" />
          <ellipse cx="243" cy="204" rx="3.2" ry="7.8" />
          <ellipse cx="290" cy="197" rx="2.6" ry="5.5" />
          <circle cx="114" cy="198" r="2.2" />
        </g>

        {/* Cake top surface ellipse */}
        <ellipse cx="210" cy="154" rx="109" ry="26" fill="#FFA8C1" stroke="#F07899" strokeWidth="1.5" />
        <ellipse cx="198" cy="151" rx="76" ry="15" fill="#FFC9D8" opacity="0.56" />
        <ellipse cx="174" cy="148" rx="32" ry="5" fill="#FFFFFF" opacity="0.34" transform="rotate(-6 174 148)" />

        {/* Live golden sparkler bounce pool lighting the top icing */}
        <ellipse cx="214" cy="152" rx="78" ry="19" fill="url(#spark-bounce)" className="animate-lamp-flicker-a" />

        {/* Sprinkles & sugar pearls on top icing */}
        <g>
          <rect x="164" y="152" width="8.5" height="3.2" rx="1.6" fill="#FFE059" transform="rotate(-18 168 153)" />
          <rect x="188" y="160" width="8.5" height="3.2" rx="1.6" fill="#5AC2EE" transform="rotate(24 192 161)" />
          <rect x="224" y="158" width="8.5" height="3.2" rx="1.6" fill="#7CD472" transform="rotate(-28 228 159)" />
          <rect x="248" y="150" width="8.5" height="3.2" rx="1.6" fill="#FFFFFF" transform="rotate(15 252 151)" />
          <rect x="206" y="144" width="7.5" height="3" rx="1.5" fill="#FF5A80" transform="rotate(-10 209 145)" />
          <circle cx="178" cy="148" r="2.2" fill="#FFFDF6" />
          <circle cx="242" cy="157" r="2.1" fill="#FCE297" />
        </g>

        {/* Piped Swiss-meringue cream base pearls */}
        {basePearls.map((p, idx) => (
          <g key={idx}>
            <circle cx={p.x} cy={p.y} r="9" fill="url(#rosette-base)" stroke="#D9C1A4" strokeWidth="0.8" />
            <circle cx={p.x - 1.5} cy={p.y - 2} r="5.2" fill="#FFFDF9" />
          </g>
        ))}

        {/* === BACK CHOCOLATE WAFER CURLS === */}
        <g>
          <rect x="142" y="88" width="13" height="62" rx="6.5" fill="url(#wafer-grad)" transform="rotate(-24 148 120)" />
          <line x1="145" y1="92" x2="145" y2="146" stroke="#C28D5A" strokeWidth="1.8" opacity="0.5" transform="rotate(-24 148 120)" />
          <rect x="264" y="88" width="13" height="62" rx="6.5" fill="url(#wafer-grad)" transform="rotate(24 270 120)" />
          <line x1="272" y1="92" x2="272" y2="146" stroke="#C28D5A" strokeWidth="1.8" opacity="0.5" transform="rotate(24 270 120)" />
        </g>

        {/* === TOP CREAM ROSETTES & ULTRA STRAWBERRIES === */}
        <CreamRosette cx={166} cy={133} scale={0.86} />
        <Strawberry cx={166} cy={112} scale={0.86} tilt={-8} />

        <CreamRosette cx={254} cy={133} scale={0.86} />
        <Strawberry cx={254} cy={112} scale={0.86} tilt={8} />

        <CreamRosette cx={124} cy={147} scale={0.95} />
        <Strawberry cx={122} cy={126} scale={0.91} tilt={-14} />

        <CreamRosette cx={296} cy={147} scale={0.95} />
        <Strawberry cx={298} cy={126} scale={0.91} tilt={14} />

        <CreamRosette cx={158} cy={166} scale={1.03} />
        <Strawberry cx={158} cy={143} scale={0.97} tilt={-6} />

        <CreamRosette cx={262} cy={166} scale={1.03} />
        <Strawberry cx={262} cy={143} scale={0.97} tilt={6} />

        <CreamRosette cx={210} cy={171} scale={1.06} />

        {/* === BRAIDED FUSE & DYNAMIC SPARKLER === */}
        <ellipse cx="210" cy="148" rx="10" ry="4.8" fill="#5A281E" opacity="0.52" />
        <ellipse cx="210" cy="148" rx="6.5" ry="3" fill="#E87C98" opacity="0.72" />

        <path
          d="M 210 148 Q 207 124 218 104"
          fill="none"
          stroke="#9E6F42"
          strokeWidth="6.8"
          strokeLinecap="round"
        />
        <path
          d="M 210 148 Q 207 124 218 104"
          fill="none"
          stroke="#F0C794"
          strokeWidth="3"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />

        {/* Subtle rising smoke wisps */}
        <g className="animate-smoke-rise" style={{ transformOrigin: '220px 98px' }}>
          <circle cx="220" cy="86" r="8" fill="#FFF2E6" opacity="0.32" />
          <circle cx="226" cy="72" r="11" fill="#FFEBE0" opacity="0.2" />
        </g>

        {/* Live flickering incandescent sparkler burst */}
        <g className="animate-spark-pulse" style={{ transformOrigin: '220px 101px' }}>
          <circle cx="220" cy="101" r="40" fill="url(#spark-glow)" />
          <g stroke="#FFE885" strokeWidth="2.4" strokeLinecap="round">
            <line x1="220" y1="101" x2="220" y2="62" />
            <line x1="220" y1="101" x2="249" y2="73" />
            <line x1="220" y1="101" x2="260" y2="99" />
            <line x1="220" y1="101" x2="246" y2="126" />
            <line x1="220" y1="101" x2="192" y2="74" />
            <line x1="220" y1="101" x2="180" y2="100" />
            <line x1="220" y1="101" x2="194" y2="124" />
            <line x1="220" y1="101" x2="234" y2="67" stroke="#FFAA38" strokeWidth="1.7" />
            <line x1="220" y1="101" x2="204" y2="68" stroke="#FFAA38" strokeWidth="1.7" />
          </g>
          <circle cx="240" cy="66" r="2.4" fill="#FFF7B2" />
          <circle cx="258" cy="85" r="2.1" fill="#FFD15C" />
          <circle cx="185" cy="84" r="2.2" fill="#FFE885" />
          <circle cx="251" cy="118" r="2" fill="#FFA726" />
          <circle cx="211" cy="60" r="2.1" fill="#FFFDF0" />
          <circle cx="220" cy="101" r="8.2" fill="#FFFDF8" />
        </g>
      </svg>
    </div>
  );
};
