export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#20352A" />
      <path
        d="M9.5 22.5C9.5 15 22.5 17 22.5 9.5"
        stroke="#A7D94B"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="9.5" cy="22.5" r="3.2" fill="#fff" />
      <circle cx="22.5" cy="9.5" r="3.2" fill="#A7D94B" />
    </svg>
  );
}
