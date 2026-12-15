export function FeedPostSkeleton() {
  return (
    <article className="lantern-post" aria-hidden="true">
      {/* Author header skeleton */}
      <div className="lantern-post-head">
        <div className="w-8 h-8 rounded-full lantern-skeleton shrink-0" />
        <div className="flex items-center gap-2 flex-1">
          <div className="h-3.5 w-32 rounded-md lantern-skeleton" />
          <div className="h-3 w-14 rounded-md lantern-skeleton" />
        </div>
        <div className="w-6 h-6 rounded-md lantern-skeleton ml-auto" />
      </div>

      {/* 16:9 Media skeleton */}
      <div className="lantern-media relative">
        <div className="w-full h-full lantern-skeleton" />
        <div
          className="absolute right-2.5 bottom-2.5 h-5 w-12 rounded-md lantern-skeleton opacity-70"
        />
      </div>

      {/* Title skeleton */}
      <div className="mt-5 h-6 w-3/4 rounded-lg lantern-skeleton" />

      {/* Meta date skeleton */}
      <div className="mt-2 h-3.5 w-24 rounded-md lantern-skeleton" />

      {/* 2-line body skeleton */}
      <div className="mt-3.5 space-y-2">
        <div className="h-3.5 w-full rounded-md lantern-skeleton" />
        <div className="h-3.5 w-5/6 rounded-md lantern-skeleton" />
      </div>

      {/* Show more button skeleton */}
      <div className="mt-3 h-8 w-24 rounded-lg lantern-skeleton" />

      {/* 6 action buttons skeleton */}
      <div className="lantern-actions">
        <div className="h-8 w-9 rounded-[10px] lantern-skeleton" />
        <div className="h-8 w-14 rounded-[10px] lantern-skeleton" />
        <div className="h-8 w-12 rounded-[10px] lantern-skeleton" />
        <div className="h-8 w-9 rounded-[10px] lantern-skeleton" />
        <div className="h-8 w-9 rounded-[10px] lantern-skeleton" />
        <div className="h-8 w-9 rounded-[10px] lantern-skeleton" />
      </div>
    </article>
  );
}

export function FeedSkeleton({ count = 3, className = '' }) {
  return (
    <div role="status" aria-label="Loading feed" className={className}>
      {Array.from({ length: count }).map((_, idx) => (
        <FeedPostSkeleton key={idx} />
      ))}
    </div>
  );
}

export default FeedSkeleton;
