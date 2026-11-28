export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="তথ্য লোড হচ্ছে">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="h-3.5 w-28 bg-slate-200 rounded" />
            <div className="h-8 w-36 bg-slate-200 rounded" />
            <div className="h-3 w-24 bg-slate-100 rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 h-72">
          <div className="h-4 w-44 bg-slate-200 rounded mb-4" />
          <div className="h-52 bg-slate-100 rounded-lg" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 h-72">
          <div className="h-4 w-44 bg-slate-200 rounded mb-4" />
          <div className="h-52 bg-slate-100 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse">
      <div className="h-11 bg-slate-50 border-b border-slate-200 px-5 flex items-center gap-4">
        <div className="h-3 w-24 bg-slate-200 rounded" />
        <div className="h-3 w-32 bg-slate-200 rounded" />
        <div className="h-3 w-20 bg-slate-200 rounded ml-auto" />
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-12 px-5 flex items-center gap-4">
            <div className="h-3.5 w-20 bg-slate-100 rounded" />
            <div className="h-3.5 w-44 bg-slate-200 rounded" />
            <div className="h-3.5 w-24 bg-slate-100 rounded ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}
