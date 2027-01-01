import { cn } from '@productmap/ui';

interface VoteTallyProps {
  boosts: number;
  cools: number;
  score: number;
  /** compact = cards and list rows; full = page and pane headers. */
  size?: 'compact' | 'full';
  label: string;
  scoreTestId: string;
}

export function formatScore(score: number) {
  if (score > 0) return `+${score}`;
  if (score < 0) return `−${Math.abs(score)}`;
  return '0';
}

/** The vote counts as plain text, for people who can read a project but not vote in it. */
export function VoteTally({
  boosts,
  cools,
  score,
  size = 'full',
  label,
  scoreTestId,
}: VoteTallyProps) {
  const compact = size === 'compact';
  const count = cn(
    'inline-flex items-center gap-1 font-medium tabular-nums text-muted-ink',
    compact ? 'px-1 py-0.5 text-xs' : 'px-1.5 py-1 text-sm',
  );
  return (
    <div
      className={cn('flex items-center', compact ? 'gap-1' : 'gap-1.5')}
      role="group"
      aria-label={label}
    >
      <span className={count}>
        <span aria-hidden>🚀</span>
        {boosts}
        <span className="sr-only">{boosts === 1 ? 'boost' : 'boosts'}</span>
      </span>
      <span
        data-testid={scoreTestId}
        className={cn(
          'font-medium tabular-nums',
          compact ? 'px-0.5 text-xs' : 'px-1 text-sm',
          score === 0 ? 'text-muted-ink' : 'text-ink',
        )}
      >
        {formatScore(score)}
      </span>
      <span className={count}>
        <span aria-hidden>🧊</span>
        {cools}
        <span className="sr-only">{cools === 1 ? 'cool' : 'cools'}</span>
      </span>
    </div>
  );
}
