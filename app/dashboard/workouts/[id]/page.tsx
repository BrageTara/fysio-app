'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useParams } from 'next/navigation'
import Link from 'next/link'

type Set = {
  id: string
  set_number: number
  reps: number | null
  weight_kg: number | null
  rpe: number | null
}

type Exercise = {
  id: string
  name: string
  order_index: number
  notes: string | null
  sets: Set[]
}

type Workout = {
  id: string
  title: string | null
  date: string
  duration_min: number | null
  notes: string | null
}

export default function WorkoutDetailPage() {
  const { id } = useParams()
  const supabase = createClient()

  const [workout, setWorkout] = useState<Workout | null>(null)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [newExerciseName, setNewExerciseName] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchWorkout()
  }, [id])

  async function fetchWorkout() {
    const { data: workoutData } = await supabase
      .from('workouts')
      .select('*')
      .eq('id', id)
      .single()

    const { data: exercisesData } = await supabase
      .from('exercises')
      .select('*, sets(*)')
      .eq('workout_id', id)
      .order('order_index')

    if (workoutData) setWorkout(workoutData)
    if (exercisesData) setExercises(exercisesData)
    setLoading(false)
  }

  async function addExercise() {
    if (!newExerciseName.trim()) return

    const { data } = await supabase
      .from('exercises')
      .insert({
        workout_id: id,
        name: newExerciseName,
        order_index: exercises.length,
      })
      .select()
      .single()

    if (data) {
      setExercises([...exercises, { ...data, sets: [] }])
      setNewExerciseName('')
    }
  }

  async function addSet(exerciseId: string) {
    const exercise = exercises.find(e => e.id === exerciseId)
    if (!exercise) return

    const { data } = await supabase
      .from('sets')
      .insert({
        exercise_id: exerciseId,
        set_number: exercise.sets.length + 1,
        reps: null,
        weight_kg: null,
      })
      .select()
      .single()

    if (data) {
      setExercises(exercises.map(e =>
        e.id === exerciseId
          ? { ...e, sets: [...e.sets, data] }
          : e
      ))
    }
  }

  async function updateSet(exerciseId: string, setId: string, field: string, value: string) {
    const numValue = value === '' ? null : parseFloat(value)

    await supabase
      .from('sets')
      .update({ [field]: numValue })
      .eq('id', setId)

    setExercises(exercises.map(e =>
      e.id === exerciseId
        ? {
            ...e,
            sets: e.sets.map(s =>
              s.id === setId ? { ...s, [field]: numValue } : s
            )
          }
        : e
    ))
  }

  if (loading) return <div className="p-8">Laster...</div>
  if (!workout) return <div className="p-8">Økt ikke funnet</div>

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-2xl mx-auto">
        <Link href="/dashboard/workouts" className="text-sm text-gray-500 hover:underline">
          ← Tilbake
        </Link>

        <div className="mt-4 mb-6">
          <h1 className="text-2xl font-bold">{workout.title || 'Økt uten navn'}</h1>
          <p className="text-gray-500">{workout.date} {workout.duration_min && `· ${workout.duration_min} min`}</p>
          {workout.notes && <p className="text-gray-600 mt-1">{workout.notes}</p>}
        </div>

        {/* Exercises */}
        <div className="space-y-4">
          {exercises.map((exercise) => (
            <div key={exercise.id} className="bg-white rounded-lg shadow-sm border p-4">
              <h2 className="font-semibold text-lg mb-3">{exercise.name}</h2>

              {/* Sets table */}
              <table className="w-full text-sm mb-3">
                <thead>
                  <tr className="text-gray-500 text-left">
                    <th className="pb-2">Sett</th>
                    <th className="pb-2">Reps</th>
                    <th className="pb-2">Vekt (kg)</th>
                    <th className="pb-2">RPE</th>
                  </tr>
                </thead>
                <tbody>
                  {exercise.sets
                    .sort((a, b) => a.set_number - b.set_number)
                    .map((set) => (
                      <tr key={set.id}>
                        <td className="py-1 text-gray-500">{set.set_number}</td>
                        <td className="py-1">
                          <input
                            type="number"
                            defaultValue={set.reps ?? ''}
                            onBlur={(e) => updateSet(exercise.id, set.id, 'reps', e.target.value)}
                            className="w-16 border rounded p-1 text-center"
                            placeholder="-"
                          />
                        </td>
                        <td className="py-1">
                          <input
                            type="number"
                            defaultValue={set.weight_kg ?? ''}
                            onBlur={(e) => updateSet(exercise.id, set.id, 'weight_kg', e.target.value)}
                            className="w-20 border rounded p-1 text-center"
                            placeholder="-"
                          />
                        </td>
                        <td className="py-1">
                          <input
                            type="number"
                            defaultValue={set.rpe ?? ''}
                            onBlur={(e) => updateSet(exercise.id, set.id, 'rpe', e.target.value)}
                            className="w-16 border rounded p-1 text-center"
                            placeholder="-"
                            min="1"
                            max="10"
                          />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>

              <button
                onClick={() => addSet(exercise.id)}
                className="text-sm text-blue-600 hover:underline"
              >
                + Legg til sett
              </button>
            </div>
          ))}
        </div>

        {/* Add exercise */}
        <div className="mt-4 bg-white rounded-lg shadow-sm border p-4">
          <h2 className="font-semibold mb-3">Legg til øvelse</h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={newExerciseName}
              onChange={(e) => setNewExerciseName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addExercise()}
              className="flex-1 border rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="f.eks. Knebøy, Benkpress..."
            />
            <button
              onClick={addExercise}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
            >
              Legg til
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}