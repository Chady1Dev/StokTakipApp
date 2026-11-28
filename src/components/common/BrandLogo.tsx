import { useId } from 'react';

export interface BrandLogoProps {
  className?: string;
}

/**
 * Samsung × Teknosa kurumsal "Kenetli T + S" altıgen küp logosu.
 */
export function BrandLogo({ className = 'w-9 h-9 rounded-2xl' }: BrandLogoProps) {
  const uid = useId();
  const bgId = `ts-bg-${uid}`;
  const orangeId = `ts-orange-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={bgId} x1="460" y1="36" x2="64" y2="480" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E46D6" />
          <stop offset="100%" stopColor="#10248F" />
        </linearGradient>
        <linearGradient id={orangeId} x1="200" y1="88" x2="200" y2="317" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7C1A" />
          <stop offset="100%" stopColor="#EE5C08" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="118" fill={`url(#${bgId})`} />
      <rect
        x="4"
        y="4"
        width="504"
        height="504"
        rx="114"
        stroke="#FFFFFF"
        strokeOpacity="0.18"
        strokeWidth="8"
      />
      <polygon
        points="256,88 110,172 110,232 172,196 172,272 250,317 250,257 221,240 221,168 308,118"
        fill={`url(#${orangeId})`}
      />
      <polygon
        points="320,125 395,168 342,199 320,186 284,207 402,275 402,334 235,238 235,174"
        fill="#FFFFFF"
      />
      <polygon points="402,179 402,235 354,207" fill="#FFFFFF" />
      <polygon points="110,281 250,362 250,421 110,340" fill="#FFFFFF" />
      <polygon points="262,362 342,316 393,345 262,421" fill="#FFFFFF" />
    </svg>
  );
}
