export default function Loading() {
  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto animate-pulse">
        <div className="flex justify-between mb-6">
          <div className="h-8 bg-slate-200 rounded w-48" />
          <div className="h-10 bg-slate-200 rounded w-24" />
        </div>
        <div className="grid grid-cols-5 gap-6">
          <div className="col-span-1 space-y-3">
            {[1,2,3].map(i => <div key={i} className="h-20 bg-slate-200 rounded-xl" />)}
          </div>
          <div className="col-span-3 h-96 bg-slate-200 rounded-xl" />
          <div className="col-span-1 h-48 bg-slate-200 rounded-xl" />
        </div>
      </div>
    </div>
  )
}
