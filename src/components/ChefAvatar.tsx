import React from 'react';
import type { PlayerColor } from '../firebase/roomService';

interface ChefAvatarProps {
  color: PlayerColor;
}

const COLOR_THEMES: Record<
  PlayerColor,
  { bgTop: string; bgBottom: string; apron: string; apronDark: string }
> = {
  blue: {
    bgTop: '#EAF6FD',
    bgBottom: '#CFEAFB',
    apron: '#57A6E8',
    apronDark: '#3882C4',
  },
  red: {
    bgTop: '#FCE8EC',
    bgBottom: '#F7CDD6',
    apron: '#E8516B',
    apronDark: '#C2324B',
  },
  yellow: {
    bgTop: '#FEF6DF',
    bgBottom: '#FBE5AE',
    apron: '#EEB632',
    apronDark: '#C78F12',
  },
  green: {
    bgTop: '#E8F8EA',
    bgBottom: '#C9EED0',
    apron: '#49B854',
    apronDark: '#2E8D38',
  },
};

export const ChefAvatar: React.FC<ChefAvatarProps> = ({ color }) => {
  const theme = COLOR_THEMES[color] ?? COLOR_THEMES.blue;

  return (
    <svg
      viewBox="0 0 140 140"
      className="h-full w-full rounded-xl"
      role="img"
      aria-label="Aşçı karakteri"
    >
      <defs>
        <linearGradient id={`avatar-bg-${color}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={theme.bgTop} />
          <stop offset="100%" stopColor={theme.bgBottom} />
        </linearGradient>
      </defs>

      {/* Pastel portrait background */}
      <rect x="0" y="0" width="140" height="140" rx="14" fill={`url(#avatar-bg-${color})`} />

      {/* Inner subtle border */}
      <rect
        x="2"
        y="2"
        width="136"
        height="136"
        rx="12"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.65"
        strokeWidth="2"
      />

      {/* Neck & Shoulders / White Chef Jacket */}
      <path
        d="M 28 140 C 30 112, 46 104, 70 104 C 94 104, 110 112, 112 140 Z"
        fill="#FFFFFF"
        stroke="#6B442A"
        strokeWidth="2.5"
      />

      {/* Colored Apron & Straps */}
      <path
        d="M 46 112 L 54 112 L 56 140 L 84 140 L 86 112 L 94 112 L 96 140 L 44 140 Z"
        fill={theme.apron}
        stroke="#6B442A"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="52" y="124" width="36" height="16" fill={theme.apron} />
      <path
        d="M 54 126 Q 70 132 86 126"
        fill="none"
        stroke={theme.apronDark}
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Collar & Neck */}
      <rect x="61" y="96" width="18" height="15" rx="6" fill="#F8D2B4" />
      <path
        d="M 56 106 L 70 117 L 84 106"
        fill="none"
        stroke="#6B442A"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Ears */}
      <circle cx="39" cy="79" r="7" fill="#FAD4B6" stroke="#6B442A" strokeWidth="2.2" />
      <circle cx="101" cy="79" r="7" fill="#FAD4B6" stroke="#6B442A" strokeWidth="2.2" />

      {/* Face */}
      <rect
        x="41"
        y="50"
        width="58"
        height="52"
        rx="25"
        fill="#FDE0C6"
        stroke="#6B442A"
        strokeWidth="2.5"
      />

      {/* Hair peeking under chef hat */}
      <path
        d="M 42 66 C 42 50, 56 44, 70 44 C 84 44, 98 50, 98 66 C 91 58, 82 58, 76 62 C 70 55, 62 56, 56 62 C 50 58, 45 60, 42 66 Z"
        fill="#7E4D31"
        stroke="#5C3620"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Eyes */}
      <g>
        <circle cx="57" cy="76" r="4.5" fill="#462817" />
        <circle cx="55.5" cy="74.3" r="1.6" fill="#FFFFFF" />
        <circle cx="83" cy="76" r="4.5" fill="#462817" />
        <circle cx="81.5" cy="74.3" r="1.6" fill="#FFFFFF" />
      </g>

      {/* Eyebrows */}
      <path d="M 51 67 Q 57 64 62 67" fill="none" stroke="#6B4026" strokeWidth="2" strokeLinecap="round" />
      <path d="M 78 67 Q 83 64 89 67" fill="none" stroke="#6B4026" strokeWidth="2" strokeLinecap="round" />

      {/* Rosy cheeks */}
      <ellipse cx="49" cy="84" rx="5.5" ry="3.2" fill="#F49D9E" opacity="0.55" />
      <ellipse cx="91" cy="84" rx="5.5" ry="3.2" fill="#F49D9E" opacity="0.55" />

      {/* Cute Nose & Happy Smile */}
      <path d="M 68.5 80 Q 70 82 71.5 80" fill="none" stroke="#C98D6B" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M 62 87 Q 70 94 78 87"
        fill="none"
        stroke="#6B442A"
        strokeWidth="2.3"
        strokeLinecap="round"
      />

      {/* Puffy White Chef Hat (Toque) */}
      <g>
        {/* Puffy Crown */}
        <path
          d="M 41 48 C 28 45, 25 26, 40 22 C 44 10, 62 8, 70 14 C 78 8, 96 10, 100 22 C 115 26, 112 45, 99 48 Z"
          fill="#FFFFFF"
          stroke="#6B442A"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Subtle hat pleats */}
        <path d="M 56 26 Q 58 37 57 44" fill="none" stroke="#D8E1EC" strokeWidth="2" strokeLinecap="round" />
        <path d="M 70 21 L 70 43" fill="none" stroke="#D8E1EC" strokeWidth="2" strokeLinecap="round" />
        <path d="M 84 26 Q 82 37 83 44" fill="none" stroke="#D8E1EC" strokeWidth="2" strokeLinecap="round" />
        {/* Hat Band */}
        <rect
          x="41"
          y="44"
          width="58"
          height="13"
          rx="4"
          fill="#F9FBFF"
          stroke="#6B442A"
          strokeWidth="2.5"
        />
      </g>
    </svg>
  );
};
