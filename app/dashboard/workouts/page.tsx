import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function WorkoutsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/auth/login')

  const { data: workouts } = await supabase
    .from('workouts')
    .select('*')
    .order('date', { ascending: false })

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold">🏋️ Treningsdagbok</h1>
          <Link
            href="/dashboard/workouts/new"
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
          >
            + Ny økt
          </Link>
        </div>

        {workouts && workouts.length === 0 && (
          <div className="bg-white rounded-lg shadow-sm border p-8 text-center text-gray-500">
            Ingen økter ennå. Legg til din første økt!
          </div>
        )}

        <div className="space-y-3">
          {workouts?.map((workout) => (
            <Link
              key={workout.id}
              href={`/dashboard/workouts/${workout.id}`}
              className="block bg-white rounded-lg shadow-sm border p-4 hover:border-blue-300 transition"
            >
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="font-semibold">{workout.title || 'Økt uten navn'}</h2>
                  <p className="text-sm text-gray-500">{workout.date}</p>
                </div>
                {workout.duration_min && (
                  <span className="text-sm text-gray-400">{workout.duration_min} min</span>
                )}
              </div>
              {workout.notes && (
                <p className="text-sm text-gray-600 mt-2">{workout.notes}</p>
              )}
            </Link>
          ))}
        </div>

        <div className="mt-6">
          <Link href="/dashboard" className="text-sm text-gray-500 hover:underline">
            ← Tilbake til dashboard
          </Link>
        </div>
      </div>
    </div>
  )
}