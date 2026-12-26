import React from 'react';

export const PastaRuletiLogo: React.FC = () => {
  return (
    <div className="animate-title-float relative select-none" aria-label="Pasta Ruleti">
      <svg
        viewBox="0 0 640 245"
        className="h-[clamp(84px,22dvh,185px)] w-auto max-w-[86vw] drop-shadow-[0_10px_18px_rgba(128,42,58,0.34)]"
        role="img"
        aria-label="PASTA RULETİ"
      >
        <defs>
          {/* Creamy top lettering gradient */}
          <linearGradient id="pasta-cream-fill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF5" />
            <stop offset="55%" stopColor="#FFF3D4" />
            <stop offset="100%" stopColor="#FFE1A8" />
          </linearGradient>

          {/* Strawberry pink bottom lettering gradient */}
          <linearGradient id="ruleti-pink-fill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FF97B9" />
            <stop offset="48%" stopColor="#F55E90" />
            <stop offset="100%" stopColor="#D63268" />
          </linearGradient>

          {/* Golden-yellow outer border */}
          <linearGradient id="title-gold-rim" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FCE07A" />
            <stop offset="100%" stopColor="#E6AE2B" />
          </linearGradient>

          {/* Shimmer sweep overlay */}
          <linearGradient id="title-sheen" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* PASTA (top row) */}
        <g transform="translate(320, 96)">
          {/* Outer golden rim */}
          <text
            x="0"
            y="0"
            textAnchor="middle"
            className="font-display"
            fontSize="106"
            fontWeight="700"
            letterSpacing="3"
            fill="none"
            stroke="url(#title-gold-rim)"
            strokeWidth="26"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            PASTA
          </text>
          {/* Berry depth shadow */}
          <text
            x="0"
            y="5"
            textAnchor="middle"
            className="font-display"
            fontSize="106"
            fontWeight="700"
            letterSpacing="3"
            fill="#A81D4D"
            stroke="#A81D4D"
            strokeWidth="15"
            strokeLinejoin="round"
          >
            PASTA
          </text>
          {/* Raspberry inner outline */}
          <text
            x="0"
            y="0"
            textAnchor="middle"
            className="font-display"
            fontSize="106"
            fontWeight="700"
            letterSpacing="3"
            fill="none"
            stroke="#D93B70"
            strokeWidth="13"
            strokeLinejoin="round"
          >
            PASTA
          </text>
          {/* Cream fill */}
          <text
            x="0"
            y="0"
            textAnchor="middle"
            className="font-display"
            fontSize="106"
            fontWeight="700"
            letterSpacing="3"
            fill="url(#pasta-cream-fill)"
          >
            PASTA
          </text>

          {/* Colorful candy sprinkles on PASTA letters */}
          <g>
            {/* P sprinkles */}
            <rect x="-168" y="-66" width="13" height="5" rx="2.5" fill="#5AC2EE" transform="rotate(-24 -161 -63)" />
            <rect x="-148" y="-50" width="12" height="5" rx="2.5" fill="#FF6F91" transform="rotate(30 -142 -47)" />
            <rect x="-166" y="-22" width="12" height="5" rx="2.5" fill="#FFD447" transform="rotate(-12 -160 -19)" />
            {/* A1 sprinkles */}
            <rect x="-92" y="-66" width="13" height="5" rx="2.5" fill="#7AD472" transform="rotate(18 -85 -63)" />
            <rect x="-105" y="-36" width="12" height="5" rx="2.5" fill="#F66B72" transform="rotate(-36 -99 -33)" />
            <rect x="-66" y="-24" width="12" height="5" rx="2.5" fill="#5AC2EE" transform="rotate(42 -60 -21)" />
            {/* S sprinkles */}
            <rect x="-16" y="-68" width="13" height="5" rx="2.5" fill="#A97CF0" transform="rotate(-18 -9 -65)" />
            <rect x="4" y="-44" width="13" height="5" rx="2.5" fill="#FFD447" transform="rotate(25 10 -41)" />
            <rect x="-18" y="-14" width="13" height="5" rx="2.5" fill="#FF6F91" transform="rotate(-14 -11 -11)" />
            {/* T sprinkles */}
            <rect x="52" y="-66" width="14" height="5" rx="2.5" fill="#5AC2EE" transform="rotate(14 59 -63)" />
            <rect x="86" y="-66" width="13" height="5" rx="2.5" fill="#F66B72" transform="rotate(-22 92 -63)" />
            <rect x="70" y="-32" width="12" height="5" rx="2.5" fill="#7AD472" transform="rotate(75 76 -29)" />
            {/* A2 sprinkles */}
            <rect x="148" y="-64" width="13" height="5" rx="2.5" fill="#FFD447" transform="rotate(-20 154 -61)" />
            <rect x="132" y="-34" width="12" height="5" rx="2.5" fill="#A97CF0" transform="rotate(35 138 -31)" />
            <rect x="166" y="-22" width="12" height="5" rx="2.5" fill="#5AC2EE" transform="rotate(-32 172 -19)" />
          </g>
        </g>

        {/* RULETİ (bottom row) */}
        <g transform="translate(320, 206)">
          {/* Outer golden rim */}
          <text
            x="0"
            y="0"
            textAnchor="middle"
            className="font-display"
            fontSize="110"
            fontWeight="700"
            letterSpacing="2"
            fill="none"
            stroke="url(#title-gold-rim)"
            strokeWidth="26"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            RULETİ
          </text>
          {/* Deep berry extrusion */}
          <text
            x="0"
            y="6"
            textAnchor="middle"
            className="font-display"
            fontSize="110"
            fontWeight="700"
            letterSpacing="2"
            fill="#8F1740"
            stroke="#8F1740"
            strokeWidth="15"
            strokeLinejoin="round"
          >
            RULETİ
          </text>
          {/* Berry mid stroke */}
          <text
            x="0"
            y="0"
            textAnchor="middle"
            className="font-display"
            fontSize="110"
            fontWeight="700"
            letterSpacing="2"
            fill="none"
            stroke="#BF2155"
            strokeWidth="12"
            strokeLinejoin="round"
          >
            RULETİ
          </text>
          {/* Strawberry pink fill */}
          <text
            x="0"
            y="0"
            textAnchor="middle"
            className="font-display"
            fontSize="110"
            fontWeight="700"
            letterSpacing="2"
            fill="url(#ruleti-pink-fill)"
          >
            RULETİ
          </text>
        </g>
      </svg>

      {/* Soft glossy shimmer sweep */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
        <div
          className="animate-title-shimmer absolute inset-y-0 left-0 w-1/3"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.32) 50%, rgba(255,255,255,0) 100%)',
          }}
        />
      </div>
    </div>
  );
};
