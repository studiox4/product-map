/**
 * Product Map's new mark: one line that sets off from a dot and loops back.
 * The line takes the pen blue, the dot the pink of a customer's first word.
 */
export function LoopMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Product Map">
      <circle cx="30" cy="97" r="13" fill="var(--pm-dot)" />
      <path
        d="M30 64V49A26 26 0 0 1 56 23H70A26 26 0 0 1 70 75H61"
        fill="none"
        stroke="var(--pm-action)"
        strokeWidth="22"
        strokeLinecap="round"
      />
    </svg>
  );
}
