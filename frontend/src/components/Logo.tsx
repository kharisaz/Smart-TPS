import { useId } from 'react';

interface LogoProps {
  size?: number;
  /** Show "SMART-TPS / DLH Kota Malang" wordmark beside the mark */
  withWordmark?: boolean;
  className?: string;
}

/** Smart-TPS logo (Vision UI): kotak rounded gradien biru berisi ikon tempat sampah. */
export function Logo({ size = 44, withWordmark = false, className = '' }: LogoProps) {
  const gradId = `logo-bg-${useId().replace(/:/g, '')}`;
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        role="img"
        aria-label="Logo Smart-TPS"
        className="shrink-0 drop-shadow-[0_4px_12px_rgba(0,117,255,0.45)]"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0075FF" />
            <stop offset="1" stopColor="#2CD9FF" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="18" fill={`url(#${gradId})`} />
        <g
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M19 21h26" />
          <path d="M27 21v-3.5a2.5 2.5 0 0 1 2.5-2.5h5a2.5 2.5 0 0 1 2.5 2.5V21" />
          <path d="M22 21l2 24.5a3.5 3.5 0 0 0 3.5 3.5h9a3.5 3.5 0 0 0 3.5-3.5L42 21" />
          <path d="M29 28v14M35 28v14" />
        </g>
      </svg>
      {withWordmark ? (
        <span className="leading-tight">
          <span className="block bg-linear-to-br from-white from-70% to-white/0 bg-clip-text text-[13px] font-medium tracking-[0.2em] text-transparent">
            SMART-TPS
          </span>
          <span className="mt-0.5 block text-[10px] font-medium text-vui-gray">DLH Kota Malang</span>
        </span>
      ) : null}
    </span>
  );
}
