export default function Loading() {
  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-2xl mx-auto animate-pulse">
        <div className="h-4 bg-slate-200 rounded w-20 mb-6" />
        <div className="h-8 bg-slate-200 rounded w-48 mb-2" />
        <div className="h-4 bg-slate-200 rounded w-32 mb-6" />
        {[1,2].map(i => (
          <div key={i} className="h-48 bg-slate-200 rounded-xl mb-4" />
        ))}
      </div>
    </div>
  )
}
