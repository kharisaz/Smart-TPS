interface LogoProps {
  size?: number;
  /** Show "Smart-TPS / DLH Kota Malang" wordmark beside the mark */
  withWordmark?: boolean;
  className?: string;
}

/** Smart-TPS logo: map pin (location) + leaf (eco) + signal arcs (IoT sensor). */
export function Logo({ size = 44, withWordmark = false, className = '' }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        role="img"
        aria-label="Logo Smart-TPS"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#1D3D2B" />
            <stop offset="1" stopColor="#0F2A1D" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="18" fill="url(#logo-bg)" />
        <path
          d="M32 12C23.7 12 17 18.7 17 27c0 10 11 18 15 24 4-6 15-14 15-24 0-8.300-6.700-15-15-15Z"
          fill="#E3EED4"
        />
        <path d="M32 35.500c-6-2.500-7-8.500 0-15 7 6.500 6 12.500 0 15Z" fill="#375534" />
        <path d="M32 34V25" stroke="#E3EED4" strokeWidth="1.400" strokeLinecap="round" />
        <path
          d="M45 13a6 6 0 0 1 6 6M45 8a11 11 0 0 1 11 11"
          fill="none"
          stroke="#6B9071"
          strokeWidth="2.600"
          strokeLinecap="round"
        />
      </svg>
      {withWordmark ? (
        <span className="leading-tight">
          <span className="block text-[15px] font-extrabold tracking-tight text-[#0F2A1D]">
            Smart-TPS
          </span>
          <span className="block text-[10px] font-semibold text-[#6B9071]">DLH Kota Malang</span>
        </span>
      ) : null}
    </span>
  );
}
