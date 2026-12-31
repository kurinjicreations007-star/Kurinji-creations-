/** The logo's twin strands, blue turning to silver, used to divide the page. */
export function Strand({ className = "" }: { className?: string }) {
  return (
    <svg className={`strand ${className}`} viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="strand" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1200" y2="0">
          <stop offset="0" stopColor="#0b2a86" /><stop offset=".3" stopColor="#2f66d8" /><stop offset=".48" stopColor="#1b45b8" />
          <stop offset=".54" stopColor="#8f9ab3" /><stop offset=".75" stopColor="#f4f6fb" /><stop offset="1" stopColor="#7d879d" />
        </linearGradient>
      </defs>
      <path d="M0 14C200 14 400 32 600 20S1000 8 1200 26" /><path d="M0 26C200 26 400 8 600 20S1000 32 1200 14" />
    </svg>
  );
}
