import { useId } from 'react';

interface BrandLogoProps {
  className?: string;
}

/**
 * Custom m4m4 Barber Shop & Relax Zone SVG emblem combining crossed barber scissors,
 * a PlayStation-style controller silhouette, and the brand's neon orange/gold palette.
 */
export function BrandLogo({ className = 'h-10 w-10 sm:h-12 sm:w-12' }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgGlowId = `m4m4BgGlow-${uid}`;
  const borderGradId = `m4m4Border-${uid}`;
  const accentGradId = `m4m4Accent-${uid}`;

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="m4m4 Barber Shop & Relax Zone Logo"
    >
      <defs>
        <radialGradient id={bgGlowId} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#FF5E1A" stopOpacity="0.28" />
          <stop offset="60%" stopColor="#F59E0B" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#121214" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={borderGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="55%" stopColor="#FF5E1A" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id={accentGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#FF5E1A" />
        </linearGradient>
      </defs>

      {/* Dark emblem card with gradient neon rim */}
      <rect x="4" y="4" width="112" height="112" rx="28" fill="#121216" />
      <rect x="4" y="4" width="112" height="112" rx="28" fill={`url(#${bgGlowId})`} />
      <rect
        x="5.75"
        y="5.75"
        width="108.5"
        height="108.5"
        rx="26.25"
        stroke={`url(#${borderGradId})`}
        strokeWidth="3.5"
      />

      {/* Subtle Barber Pole diagonal ribbon accents at top corners */}
      <path
        d="M22 14 L32 14 L24 22 L14 22 Z"
        fill="#FF5E1A"
        opacity="0.85"
      />
      <path
        d="M36 14 L43 14 L35 22 L28 22 Z"
        fill="#F8FAFC"
        opacity="0.75"
      />
      <path
        d="M84 14 L91 14 L99 22 L92 22 Z"
        fill="#F8FAFC"
        opacity="0.75"
      />
      <path
        d="M95 14 L105 14 L106 22 L99 22 Z"
        fill="#F59E0B"
        opacity="0.9"
      />

      {/* Crossed Barber Scissors (Top Crest) */}
      <g strokeLinecap="round" strokeLinejoin="round">
        {/* Left blade pointing up-right, handle bottom-left */}
        <path
          d="M44 43 L79 18"
          stroke="#F8FAFC"
          strokeWidth="4.8"
        />
        {/* Right blade pointing up-left, handle bottom-right */}
        <path
          d="M76 43 L41 18"
          stroke="#E2E8F0"
          strokeWidth="4.8"
        />
        {/* Pivot screw */}
        <circle cx="60" cy="31.5" r="2.6" fill={`url(#${accentGradId})`} />
        {/* Gold finger rings */}
        <circle
          cx="40.5"
          cy="45.5"
          r="6.2"
          fill="#121216"
          stroke={`url(#${accentGradId})`}
          strokeWidth="3.6"
        />
        <circle
          cx="79.5"
          cy="45.5"
          r="6.2"
          fill="#121216"
          stroke={`url(#${accentGradId})`}
          strokeWidth="3.6"
        />
      </g>

      {/* Sleek PlayStation Controller (Lower Centerpiece) */}
      <g>
        <path
          d="M39 58 H81 C90.5 58 97.5 66 96.5 78.5 C95.7 88 89 92.5 83 89.2 L73.5 81 H46.5 L37 89.2 C31 92.5 24.3 88 23.5 78.5 C22.5 66 29.5 58 39 58 Z"
          fill="#1C1C22"
          stroke={`url(#${accentGradId})`}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {/* Left D-pad */}
        <path
          d="M39 65.5 V75.5 M34 70.5 H44"
          stroke="#F8FAFC"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Center m4m4 spark / touchpad bar */}
        <rect
          x="53"
          y="63"
          width="14"
          height="5"
          rx="2.5"
          fill={`url(#${borderGradId})`}
        />
        {/* Right PlayStation-inspired 4 action buttons */}
        <circle cx="80" cy="65.5" r="2.2" fill="#F59E0B" />
        <circle cx="80" cy="75.5" r="2.2" fill="#FF5E1A" />
        <circle cx="75" cy="70.5" r="2.2" fill="#F8FAFC" />
        <circle cx="85" cy="70.5" r="2.2" fill="#22C55E" />
      </g>

      {/* Subtle warm underline accent */}
      <rect
        x="38"
        y="99"
        width="44"
        height="4"
        rx="2"
        fill={`url(#${borderGradId})`}
        opacity="0.9"
      />
    </svg>
  );
}
