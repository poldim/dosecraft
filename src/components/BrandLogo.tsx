import { useId } from 'react';
import type { LogoId } from '../lib/types.js';

interface BrandLogoProps {
  logoId: LogoId;
  accentColor: string;
  accentLightColor: string;
  className?: string;
}

export function BrandLogo({
  logoId,
  accentColor,
  accentLightColor,
  className = 'w-8 h-8'
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');

  if (logoId === 'drop') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#151520" />
            <stop offset="100%" stopColor="#232236" />
          </linearGradient>
          <linearGradient id={`drop-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentLightColor} />
            <stop offset="100%" stopColor={accentColor} />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="15"
          fill={`url(#bg-${uid})`}
          stroke={accentColor}
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <path
          d="M32 11 C32 11 48 28 48 39 A16 16 0 1 1 16 39 C16 28 32 11 32 11 Z"
          fill={`url(#drop-${uid})`}
        />
        <path
          d="M18 40 L25 40 L29 29 L35 45 L40 36 L46 36"
          fill="none"
          stroke="#151520"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="29" cy="29" r="2.2" fill="#ffffff" />
      </svg>
    );
  }

  if (logoId === 'rings') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#151520" />
            <stop offset="100%" stopColor="#232236" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="15"
          fill={`url(#bg-${uid})`}
          stroke={accentColor}
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <circle cx="32" cy="32" r="20" fill="none" stroke={accentColor} strokeOpacity="0.3" strokeWidth="4.5" />
        <path
          d="M 32 12 A 20 20 0 1 1 13.5 39.5"
          fill="none"
          stroke={accentLightColor}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <circle cx="32" cy="32" r="12.5" fill="none" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="3.5" />
        <path
          d="M 22 28 L 29 33 L 34 30 L 42 38"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="42" cy="38" r="3" fill={accentLightColor} />
      </svg>
    );
  }

  // Default: A · Phase Orbit
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#151520" />
          <stop offset="100%" stopColor="#232236" />
        </linearGradient>
        <radialGradient id={`glow-${uid}`} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.55" />
          <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="15"
        fill={`url(#bg-${uid})`}
        stroke={accentColor}
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#glow-${uid})`} />
      <circle
        cx="32"
        cy="33"
        r="19"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.16"
        strokeWidth="3"
        strokeDasharray="14 6"
      />
      <path
        d="M 32 14 A 19 19 0 0 1 51 33"
        fill="none"
        stroke={accentLightColor}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="32" cy="14" r="4.5" fill={accentLightColor} />
      <circle cx="32" cy="14" r="2" fill="#ffffff" />
      <path
        d="M 16 39 C 22 39, 25 24, 31 24 C 37 24, 39 40, 48 42"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="31" cy="24" r="3" fill={accentLightColor} />
    </svg>
  );
}
