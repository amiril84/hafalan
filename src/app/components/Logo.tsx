interface LogoProps {
  size?: number;
  className?: string;
}

/** Logo Hafalan Ku: bintang segi-8 (dua persegi berputar) dengan titik emas. */
export function LogoMark({ size = 30, className }: LogoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="7" y="7" width="18" height="18" rx="2" />
        <rect x="7" y="7" width="18" height="18" rx="2" transform="rotate(45 16 16)" />
      </g>
      <circle cx="16" cy="16" r="3.5" fill="currentColor" />
    </svg>
  );
}

/** Ornamen garis bintang segi-8 yang samar untuk header (§13.3). */
export function HeaderOrnament({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={className}>
      <g fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="30" y="30" width="60" height="60" />
        <rect x="30" y="30" width="60" height="60" transform="rotate(45 60 60)" />
        <circle cx="60" cy="60" r="18" />
      </g>
    </svg>
  );
}
