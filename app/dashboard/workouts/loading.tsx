export default function Loading() {
  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-2xl mx-auto animate-pulse">
        <div className="flex justify-between mb-6">
          <div className="h-8 bg-slate-200 rounded w-48" />
          <div className="h-10 bg-slate-200 rounded w-24" />
        </div>
        {[1,2,3].map(i => (
          <div key={i} className="h-20 bg-slate-200 rounded-xl mb-3" />
        ))}
      </div>
    </div>
  )
}
