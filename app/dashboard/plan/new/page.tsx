'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

type PlannedSet = {
  set_number: number
  reps: number | null
  weight_kg: number | null
}

type PlannedExercise = {
  id: string
  name: string
  sets: PlannedSet[]
}

export default function NewPlanPage() {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(new Date().toISOString().split('T')[0])
  const [duration, setDuration] = useState('')
  const [notes, setNotes] = useState('')
  const [category, setCategory] = useState<string>('')
  const [isTemplate, setIsTemplate] = useState(false)
  const [exercises, setExercises] = useState<PlannedExercise[]>([])
  const [newExerciseName, setNewExerciseName] = useState('')
  const [distance, setDistance] = useState('')
  const [avgBpm, setAvgBpm] = useState('')
  const [elevation, setElevation] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const supabase = createClient()

  function addExercise() {
    if (!newExerciseName.trim()) return
    const newEx: PlannedExercise = {
      id: crypto.randomUUID(),
      name: newExerciseName,
      sets: [{ set_number: 1, reps: null, weight_kg: null }],
    }
    setExercises([...exercises, newEx])
    setNewExerciseName('')
  }

  function addSet(exerciseId: string) {
    setExercises(exercises.map(e =>
      e.id === exerciseId
        ? { ...e, sets: [...e.sets, { set_number: e.sets.length + 1, reps: null, weight_kg: null }] }
        : e
    ))
  }

  function removeSet(exerciseId: string, setIndex: number) {
    setExercises(exercises.map(e =>
      e.id === exerciseId
        ? { ...e, sets: e.sets.filter((_, i) => i !== setIndex).map((s, i) => ({ ...s, set_number: i + 1 })) }
        : e
    ))
  }

  function updateSet(exerciseId: string, setIndex: number, field: 'reps' | 'weight_kg', value: string) {
    setExercises(exercises.map(e =>
      e.id === exerciseId
        ? {
            ...e,
            sets: e.sets.map((s, i) =>
              i === setIndex ? { ...s, [field]: value === '' ? null : parseFloat(value) } : s
            )
          }
        : e
    ))
  }

  function removeExercise(exerciseId: string) {
    setExercises(exercises.filter(e => e.id !== exerciseId))
  }

  async function handleSubmit() {
    if (!title.trim()) {
      setError('Navn på økt er påkrevd')
      return
    }

    setLoading(true)
    setError(null)

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { error } = await supabase
      .from('planned_workouts')
      .insert({
        user_id: user.id,
        title,
        planned_date: isTemplate ? '2000-01-01' : date,
        duration_min: duration ? parseInt(duration) : null,
        notes: notes || null,
        is_template: isTemplate,
        category: category || null,
        exercises_plan: category === 'kondisjon'
          ? { type: 'kondisjon', distance_km: distance ? parseFloat(distance) : null, avg_bpm: avgBpm ? parseInt(avgBpm) : null, elevation_m: elevation ? parseInt(elevation) : null }
          : category === 'idrettsspesifikk'
          ? { type: 'idrettsspesifikk', avg_bpm: avgBpm ? parseInt(avgBpm) : null }
          : exercises.map(e => ({
              name: e.name,
              sets: e.sets,
            })),
      })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    router.push('/dashboard/plan')
  }

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-2xl mx-auto">

        <Link href="/dashboard/plan" className="text-sm text-slate-500 hover:underline">
          ← Tilbake
        </Link>

        <h1 className="text-2xl font-semibold text-slate-800 mt-4 mb-6">Planlegg økt</h1>

        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded mb-4 text-sm">{error}</div>
        )}

        {/* Template toggle */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4 flex justify-between items-center">
          <div>
            <p className="font-medium text-slate-800">Mal (gjenbrukbar økt)</p>
            <p className="text-sm text-slate-500">
              {isTemplate
                ? 'Denne økten er en mal – dra den til flere datoer i kalenderen'
                : 'Engangsøkt – planlegges til én bestemt dato'}
            </p>
          </div>
          <button
            onClick={() => setIsTemplate(!isTemplate)}
            className={`relative w-12 h-6 rounded-full transition-colors ${isTemplate ? 'bg-blue-600' : 'bg-slate-200'}`}
          >
            <span className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${isTemplate ? 'translate-x-7' : 'translate-x-1'}`} />
          </button>
        </div>

        {/* Basic info */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 mb-4">
          <h2 className="font-semibold text-slate-700">Øktinfo</h2>

          <div>
            <label className="block text-sm font-medium text-slate-600 mb-1">Kategori</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="">Velg kategori...</option>
              <option value="styrke">💪 Styrke</option>
              <option value="kondisjon">🫀 Kondisjon</option>
              <option value="idrettsspesifikk">⚽ Idrettsspesifikk</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-600 mb-1">
              Navn <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder={category === 'kondisjon' ? 'F.eks. Løping eller Sykling' : category === 'idrettsspesifikk' ? 'F.eks. Fotball eller Tennis' : 'f.eks. Beindag, Push, Skulder'}
            />
          </div>

          {!isTemplate && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-600 mb-1">Dato</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600 mb-1">Varighet (min)</label>
                <input
                  type="number"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="60"
                />
              </div>
            </div>
          )}

          {isTemplate && (
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Varighet (min)</label>
              <input
                type="number"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="60"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-600 mb-1">Notater</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={2}
              placeholder="Instruksjoner fra fysioterapeut..."
            />
          </div>
        </div>

        {category === 'kondisjon' || category === 'idrettsspesifikk' ? (
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 mb-6">
            <h2 className="font-semibold text-slate-700">{category === 'kondisjon' ? 'Kondisjon' : 'Idrettsspesifikk'}</h2>
            <div className="grid grid-cols-3 gap-4">
              {category === 'kondisjon' && (
              <div>
                <label className="block text-sm font-medium text-slate-600 mb-1">Distanse (km)</label>
                <input type="number" step="0.1" value={distance} onChange={e => setDistance(e.target.value)} className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="0" />
              </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-600 mb-1">Snitt BPM</label>
                <input type="number" value={avgBpm} onChange={e => setAvgBpm(e.target.value)} className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="0" />
              </div>
              {category === 'kondisjon' && (
              <div>
                <label className="block text-sm font-medium text-slate-600 mb-1">Høydemeter</label>
                <input type="number" value={elevation} onChange={e => setElevation(e.target.value)} className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="0" />
              </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Exercises */}
            <div className="space-y-3 mb-4">
              {exercises.map((exercise) => (
                <div key={exercise.id} className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="font-semibold text-slate-800">{exercise.name}</h3>
                    <button onClick={() => removeExercise(exercise.id)} className="text-slate-400 hover:text-red-500 text-sm">
                      Fjern
                    </button>
                  </div>

                  <table className="w-full text-sm mb-2">
                    <thead>
                      <tr className="text-slate-400 text-left">
                        <th className="pb-2 w-12">Sett</th>
                        <th className="pb-2">Reps</th>
                        <th className="pb-2">Vekt (kg)</th>
                        <th className="pb-2 w-8"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {exercise.sets.map((set, i) => (
                        <tr key={i}>
                          <td className="py-1 text-slate-400">{set.set_number}</td>
                          <td className="py-1">
                            <input
                              type="number"
                              value={set.reps ?? ''}
                              onChange={(e) => updateSet(exercise.id, i, 'reps', e.target.value)}
                              className="w-16 border border-slate-200 rounded p-1 text-center"
                              placeholder="-"
                            />
                          </td>
                          <td className="py-1">
                            <input
                              type="number"
                              value={set.weight_kg ?? ''}
                              onChange={(e) => updateSet(exercise.id, i, 'weight_kg', e.target.value)}
                              className="w-20 border border-slate-200 rounded p-1 text-center"
                              placeholder="-"
                            />
                          </td>
                          <td className="py-1">
                            <button onClick={() => removeSet(exercise.id, i)} className="text-slate-300 hover:text-red-400 ml-2">✕</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <button onClick={() => addSet(exercise.id)} className="text-sm text-blue-600 hover:underline">
                    + Legg til sett
                  </button>
                </div>
              ))}
            </div>

            {/* Add exercise */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 mb-6">
              <h2 className="font-semibold text-slate-700 mb-3">Legg til øvelse</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newExerciseName}
                  onChange={(e) => setNewExerciseName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addExercise()}
                  className="flex-1 border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="f.eks. Knebøy, Benkpress..."
                />
                <button onClick={addExercise} className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
                  Legg til
                </button>
              </div>
            </div>
          </>
        )}

        <div className="flex gap-3">
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Lagrer...' : 'Planlegg økt'}
          </button>
          <Link href="/dashboard/plan" className="px-6 py-2 rounded-lg border border-slate-200 hover:bg-slate-50">
            Avbryt
          </Link>
        </div>
      </div>
    </div>
  )
}