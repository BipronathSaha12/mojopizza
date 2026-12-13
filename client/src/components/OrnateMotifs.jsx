export function OrnateDivider({ label }) {
  return (
    <div className="flex items-center justify-center gap-3 my-4" aria-hidden="true">
      <span className="h-px w-12 sm:w-20 bg-gradient-to-r from-transparent to-[#D97706]/60" />
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        className="text-[#C2410C] shrink-0"
      >
        <path
          d="M12 2C13.6 5.4 16.6 8.4 20 10C16.6 11.6 13.6 14.6 12 18C10.4 14.6 7.4 11.6 4 10C7.4 8.4 10.4 5.4 12 2Z"
          stroke="currentColor"
          strokeWidth="1.5"
          fill="#FEE2E2"
        />
        <circle cx="12" cy="10" r="2" fill="#B91C1C" />
      </svg>
      {label && (
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9A3412]">
          {label}
        </span>
      )}
      <span className="h-px w-12 sm:w-20 bg-gradient-to-l from-transparent to-[#D97706]/60" />
    </div>
  );
}

export function FloralCorner({ className = '' }) {
  return (
    <svg
      width="64"
      height="64"
      viewBox="0 0 64 64"
      fill="none"
      className={`pointer-events-none select-none text-[#D97706]/25 ${className}`}
      aria-hidden="true"
    >
      <path
        d="M4 60C4 34 22 14 58 6C42 20 34 36 30 56"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M16 48C14 34 24 24 38 22C30 32 24 40 16 48Z"
        fill="#FEE2E2"
        stroke="#C2410C"
        strokeOpacity="0.35"
        strokeWidth="1.2"
      />
      <circle cx="44" cy="16" r="3" fill="#D97706" fillOpacity="0.45" />
    </svg>
  );
}
