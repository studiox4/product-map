import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Link2 } from 'lucide-react';
import type { FeatureWithDocs } from '@productmap/shared';
import { cn } from '@productmap/ui';
import { apiPath, fetchJson, queryKeys, useFeatures } from '@/lib/api';
import { useCanEdit, useProjectId } from '@/lib/project';
import { makeHoverPrefetch, prefersReducedMotion, SPRING_EASING } from '@/lib/delight';
import { morphStyle } from '@/lib/transitions';
import { StatusBadge } from '@/components/StatusBadge';
import { DocTypeChip } from '@/components/DocTypeChip';
import { VoteWidget } from '@/components/VoteWidget';

interface FeatureCardProps {
  feature: FeatureWithDocs;
  onOpen: (id: string) => void;
}

export function FeatureCard({ feature, onOpen }: FeatureCardProps) {
  const canEdit = useCanEdit();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: feature.id,
    // Viewers can open cards but never reorder/move them (mirrors the gated
    // "Add feature" control + the no-op drag handler in Board).
    disabled: !canEdit,
    // Spring-feel settle on drop: slight overshoot, transform-only.
    transition: prefersReducedMotion() ? null : { duration: 200, easing: SPRING_EASING },
  });
  const queryClient = useQueryClient();
  const pid = useProjectId();

  // Blocked badge (D4): amber while any blocker is unshipped. The board holds
  // every feature in the (already-fetched) features query, so derive locally —
  // the badge clears live when a blocker ships.
  const { data: allFeatures } = useFeatures();
  const isBlocked = useMemo(() => {
    const blockerIds = feature.blockerIds ?? [];
    if (blockerIds.length === 0 || !allFeatures) return false;
    const statusById = new Map(allFeatures.map((f) => [f.id, f.status]));
    return blockerIds.some((id) => statusById.get(id) !== undefined && statusById.get(id) !== 'shipped');
  }, [feature.blockerIds, allFeatures]);

  // Hover-prefetch the detail query so opening feels instant.
  const hoverPrefetch = useMemo(
    () =>
      makeHoverPrefetch(() => {
        void queryClient.prefetchQuery({
          queryKey: queryKeys.feature(pid, feature.id),
          queryFn: () => fetchJson<FeatureWithDocs>(apiPath(pid, 'features', feature.id)),
        });
      }),
    [queryClient, pid, feature.id],
  );

  return (
    <div
      ref={setNodeRef}
      style={{
        ...morphStyle('feature', feature.id),
        transform: isDragging
          ? `${CSS.Transform.toString(transform) ?? ''} rotate(1deg)`
          : CSS.Transform.toString(transform),
        transition,
      }}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      aria-label={feature.title}
      onClick={() => onOpen(feature.id)}
      onMouseEnter={hoverPrefetch.onMouseEnter}
      onMouseLeave={hoverPrefetch.onMouseLeave}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onOpen(feature.id);
        }
      }}
      className={cn(
        canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
        'rounded-xl border border-transparent bg-surface p-3 shadow-sm-card',
        'transition-[box-shadow,transform] duration-150 ease-out',
        'hover:-translate-y-px hover:shadow-card-hover',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        isDragging && 'opacity-50 shadow-card-hover',
      )}
    >
      <p className="text-sm font-medium leading-snug text-ink">{feature.title}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <StatusBadge status={feature.status} />
        {isBlocked ? (
          <span
            aria-label="Blocked"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-warm-soft px-2 py-0.5 text-xs font-medium text-warm"
          >
            <Link2 className="h-3 w-3" aria-hidden />
            Blocked
          </span>
        ) : null}
        {feature.size ? (
          <span
            aria-label={`Size ${feature.size.toUpperCase()}`}
            className="inline-flex items-center whitespace-nowrap rounded-full bg-inset px-2 py-0.5 text-xs font-semibold uppercase text-muted-ink"
          >
            {feature.size}
          </span>
        ) : null}
        {feature.documents.map((doc) => (
          <DocTypeChip key={doc.id} type={doc.type} />
        ))}
      </div>
      <div className="mt-2">
        <VoteWidget featureId={feature.id} summary={feature} size="compact" />
      </div>
    </div>
  );
}
