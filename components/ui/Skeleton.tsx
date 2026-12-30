import clsx from "clsx";

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={clsx("skeleton-shimmer rounded-lg bg-slate-100", className)} style={style} />;
}

/** A single list-row skeleton: avatar circle + two text lines + trailing pill. */
export function SkeletonRow({ withAvatar = true }: { withAvatar?: boolean }) {
  return (
    <div className="flex items-center gap-4 p-4 rounded-2xl border border-slate-100">
      {withAvatar && <Skeleton className="w-9 h-9 rounded-full shrink-0" />}
      <div className="flex-1 min-w-0 space-y-2">
        <Skeleton className="h-3.5 w-1/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <Skeleton className="h-5 w-16 rounded-full shrink-0" />
    </div>
  );
}

export function SkeletonRows({ count = 5, withAvatar = true }: { count?: number; withAvatar?: boolean }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonRow key={i} withAvatar={withAvatar} />
      ))}
    </div>
  );
}

/** A table skeleton: header bar + N data rows of columns, matching a data table layout. */
export function SkeletonTable({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="rounded-2xl border border-slate-100 overflow-hidden">
      <div className="flex items-center gap-4 px-4 py-3 bg-slate-50/70 border-b border-slate-100">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-4 py-3.5 border-b border-slate-100 last:border-0">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className={clsx("h-3", c === 0 ? "w-8 h-8 rounded-full flex-none" : "flex-1")} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** A stat/metric card skeleton matching MetricCard's footprint. */
export function SkeletonMetricCard() {
  return (
    <div className="bg-white rounded-3xl p-5 shadow-premium ring-1 ring-slate-200 space-y-4">
      <div className="flex items-center gap-3">
        <Skeleton className="w-10 h-10 rounded-2xl" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="h-7 w-20" />
      <Skeleton className="h-2 w-full rounded-full" />
    </div>
  );
}

/** A chart card skeleton: title bar + block matching a ResponsiveContainer's area. */
export function SkeletonChartCard({ height = 260 }: { height?: number }) {
  return (
    <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
      <Skeleton className="h-3.5 w-40 mb-5" />
      <Skeleton className="w-full rounded-2xl" style={{ height }} />
    </div>
  );
}
