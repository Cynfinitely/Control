export default function Loading() {
  return (
    <div className="space-y-6" role="status" aria-busy="true">
      <span className="sr-only">Loading report…</span>
      <div className="skeleton h-8 w-40" />
      <div className="skeleton h-16 w-full rounded-xl" />
      <div className="card grid gap-6 lg:grid-cols-[auto_1fr_1fr]">
        <div className="skeleton h-28 w-28 rounded-full" />
        <div className="space-y-3">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-10 w-full" />
          <div className="skeleton h-10 w-full" />
        </div>
        <div className="space-y-3">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-10 w-full" />
          <div className="skeleton h-10 w-full" />
        </div>
      </div>
      {[0, 1].map(i => (
        <div key={i} className="card space-y-4">
          <div className="skeleton h-6 w-32" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map(j => (
              <div key={j} className="skeleton h-20" />
            ))}
          </div>
          <div className="skeleton h-[200px] w-full" />
        </div>
      ))}
    </div>
  );
}
