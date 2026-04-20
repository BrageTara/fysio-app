'use client'

import { useState, useEffect, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, BarChart, Bar, ComposedChart, Cell,
} from 'recharts'
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { useDraggable, useDroppable } from '@dnd-kit/core'

const REGION_COLORS: Record<string, string> = {
  legs:       '#6366f1',
  upper_body: '#3b82f6',
  shoulders:  '#8b5cf6',
  arms:       '#ec4899',
  core:       '#f59e0b',
}

const REGION_LABELS: Record<string, string> = {
  legs: 'Ben',
  upper_body: 'Overkropp',
  shoulders: 'Skuldre',
  arms: 'Armer',
  core: 'Kjerne',
}

type WorkoutCategory = 'styrke' | 'kondisjon' | 'idrettsspesifikk' | null

type PlannedWorkout = {
  id: string
  planned_date: string
  title: string
  notes: string | null
  duration_min: number | null
  completed_workout_id: string | null
  is_template: boolean
  category: WorkoutCategory
  exercises_plan: { name: string; sets: { set_number: number; reps: number | null; weight_kg: number | null }[] }[]
}

type CompletedWorkout = {
  id: string
  title: string | null
  date: string
  duration_min: number | null
  notes: string | null
}

type DailyParams = {
  id?: string
  date: string
  fysisk_klar: number | null
  mentalt_klar: number | null
  hvilepuls: number | null
  sovn_kvalitet: number | null
  sovn_lengde: string | null
  kommentar: string | null
  tags: string[]
}

type MuscleLoad = {
  muscle: string
  body_region: string
  value: number
}

type RawSetRow = {
  reps: number | null
  weight_kg: number | null
  exercises: {
    exercise_library_id: string | null
    workouts: { user_id: string; date: string }
  }
}

function DraggableWorkout({ workout, compact = false, dragId, onSelect }: { workout: PlannedWorkout; compact?: boolean; dragId?: string; onSelect?: (w: PlannedWorkout) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: dragId ?? workout.id,
    data: workout,
  })

  if (compact) {
    return (
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        onClick={() => onSelect?.(workout)}
        className={`w-full text-left text-xs rounded px-1.5 py-1 mb-0.5 truncate cursor-grab active:cursor-grabbing
          ${workout.completed_workout_id ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}
          ${isDragging ? 'opacity-30' : ''}
        `}
      >
        {workout.title}
      </div>
    )
  }

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => onSelect?.(workout)}
      className={`bg-white border border-slate-200 rounded-lg p-3 cursor-pointer hover:border-blue-300 active:cursor-grabbing transition
        ${isDragging ? 'opacity-30' : 'hover:shadow-sm'}
      `}
    >
      <div className="flex items-center gap-1.5 mb-1">
        {workout.is_template && (
          <span className="text-xs bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-medium">Mal</span>
        )}
        <p className="font-medium text-sm text-slate-800 truncate">{workout.title}</p>
      </div>
      {!workout.is_template && (
        <p className="text-xs text-slate-400">{workout.planned_date}</p>
      )}
      {workout.duration_min && (
        <p className="text-xs text-slate-400">{workout.duration_min} min</p>
      )}
      {workout.exercises_plan?.length > 0 && (
        <p className="text-xs text-slate-400">{workout.exercises_plan.length} øvelser</p>
      )}
    </div>
  )
}

function DroppableDay({ dateStr, workouts, isToday, day, onSelect }: {
  dateStr: string
  workouts: PlannedWorkout[]
  isToday: boolean
  day: number
  onSelect: (w: PlannedWorkout) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dateStr })

  return (
    <div
      ref={setNodeRef}
      className={`min-h-20 rounded-lg p-1.5 transition border
        ${isToday ? 'bg-blue-50 border-blue-200' : 'border-transparent hover:border-slate-200'}
        ${isOver ? 'bg-green-50 border-green-300' : ''}
      `}
    >
      <p className={`text-xs font-semibold mb-1 ${isToday ? 'text-blue-600' : 'text-slate-400'}`}>{day}</p>
      {workouts.map(w => (
        <DraggableWorkout key={w.id} workout={w} compact dragId={`cal-${w.id}`} onSelect={onSelect} />
      ))}
    </div>
  )
}

export default function PlanPage() {
  type EditableSet = { set_number: number; reps: string; weight_kg: string }
  type EditableExercise = { name: string; exercise_library_id?: string | null; sets: EditableSet[] }

  type CompletedExerciseDetail = { name: string; sets: { set_number: number; reps: number | null; weight_kg: number | null }[] }

  const [planned, setPlanned] = useState<PlannedWorkout[]>([])
  const [loading, setLoading] = useState(true)
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [selected, setSelected] = useState<PlannedWorkout | null>(null)
  const [selectedExerciseDetails, setSelectedExerciseDetails] = useState<CompletedExerciseDetail[] | null>(null)
  const [activeWorkout, setActiveWorkout] = useState<PlannedWorkout | null>(null)
  const [doingWorkout, setDoingWorkout] = useState<PlannedWorkout | null>(null)
  const [editableExercises, setEditableExercises] = useState<EditableExercise[]>([])
  const [newDoExerciseName, setNewDoExerciseName] = useState('')
  const [savingWorkout, setSavingWorkout] = useState(false)
  const [tab, setTab] = useState<'plan' | 'dagbok'>('plan')
  const [completedWorkouts, setCompletedWorkouts] = useState<CompletedWorkout[]>([])
  const [showDayParams, setShowDayParams] = useState(false)
  const [dayParamsDate, setDayParamsDate] = useState(new Date().toISOString().split('T')[0])
  const [dayParams, setDayParams] = useState<DailyParams>({ date: '', fysisk_klar: null, mentalt_klar: null, hvilepuls: null, sovn_kvalitet: null, sovn_lengde: null, kommentar: null, tags: [] })
  const [savingDayParams, setSavingDayParams] = useState(false)
  const [showPlanned, setShowPlanned] = useState(false)
  const [showLogModal, setShowLogModal] = useState(false)
  const [logTitle, setLogTitle] = useState('')
  const [logDate, setLogDate] = useState(new Date().toISOString().split('T')[0])
  const [logDuration, setLogDuration] = useState('')
  const [logNotes, setLogNotes] = useState('')
  const [logCategory, setLogCategory] = useState<WorkoutCategory>(null)
  const [logExercises, setLogExercises] = useState<EditableExercise[]>([{ name: '', sets: [{ set_number: 1, reps: '', weight_kg: '' }] }])
  const [logDistance, setLogDistance] = useState('')
  const [logAvgBpm, setLogAvgBpm] = useState('')
  const [logElevation, setLogElevation] = useState('')
  const [savingLog, setSavingLog] = useState(false)
  const [dailyStats, setDailyStats] = useState<{ date: string; sovn_lengde: string | null; sovn_kvalitet: number | null; fysisk_klar: number | null; mentalt_klar: number | null; hvilepuls: number | null }[]>([])
  const [showCompleted, setShowCompleted] = useState(false)
  const [expandedWorkoutId, setExpandedWorkoutId] = useState<string | null>(null)
  const [expandedExercises, setExpandedExercises] = useState<CompletedExerciseDetail[]>([])
  const [expandedPlannedId, setExpandedPlannedId] = useState<string | null>(null)
  const [plannedListMonth, setPlannedListMonth] = useState(new Date())
  const [completedListMonth, setCompletedListMonth] = useState(new Date())
  const [showSleepQuality, setShowSleepQuality] = useState(true)
  const [muscleLoad, setMuscleLoad] = useState<MuscleLoad[]>([])
  const [muscleMetric, setMuscleMetric] = useState<'reps' | 'volume'>('reps')
  const [muscleDays, setMuscleDays] = useState<7 | 30>(30)
  const [correlationSeries, setCorrelationSeries] = useState<Record<string, boolean>>({
    søvn: true, søvnKvalitet: true, trening: true, fysisk: true, mentalt: true, hvilepuls: true,
  })
  const supabase = createClient()

  async function toggleExpandWorkout(workoutId: string) {
    if (expandedWorkoutId === workoutId) {
      setExpandedWorkoutId(null)
      setExpandedExercises([])
      return
    }
    setExpandedWorkoutId(workoutId)
    setExpandedExercises([])

    const { data: exercises } = await supabase
      .from('exercises')
      .select('id, name, order_index')
      .eq('workout_id', workoutId)
      .order('order_index', { ascending: true })

    if (!exercises) return

    const details: CompletedExerciseDetail[] = []
    for (const ex of exercises) {
      const { data: sets } = await supabase
        .from('sets')
        .select('set_number, reps, weight_kg')
        .eq('exercise_id', ex.id)
        .order('set_number', { ascending: true })
      details.push({ name: ex.name, sets: sets ?? [] })
    }
    setExpandedExercises(details)
  }

  async function selectWorkout(workout: PlannedWorkout | null) {
    setSelected(workout)
    setSelectedExerciseDetails(null)
    if (!workout?.completed_workout_id) return

    // Fetch actual exercise + set data for the completed workout
    const { data: exercises } = await supabase
      .from('exercises')
      .select('id, name, order_index')
      .eq('workout_id', workout.completed_workout_id)
      .order('order_index', { ascending: true })

    if (!exercises) return

    const details: CompletedExerciseDetail[] = []
    for (const ex of exercises) {
      const { data: sets } = await supabase
        .from('sets')
        .select('set_number, reps, weight_kg')
        .eq('exercise_id', ex.id)
        .order('set_number', { ascending: true })
      details.push({ name: ex.name, sets: sets ?? [] })
    }
    setSelectedExerciseDetails(details)
  }

  const TAG_OPTIONS = [
    { value: 'skadet', label: 'Skadet', icon: '🤕' },
    { value: 'syk', label: 'Syk', icon: '🤒' },
    { value: 'reise', label: 'På reise', icon: '✈️' },
    { value: 'fridag', label: 'Fridag', icon: '🔋' },
    { value: 'konkurranse', label: 'Konkurranse', icon: '🏆' },
  ]

  async function openDayParamsModal(date?: string) {
    const d = date ?? new Date().toISOString().split('T')[0]
    setDayParamsDate(d)
    setDayParams({ date: d, fysisk_klar: null, mentalt_klar: null, hvilepuls: null, sovn_kvalitet: null, sovn_lengde: null, kommentar: null, tags: [] })
    setShowDayParams(true)

    const { data } = await supabase
      .from('daily_parameters')
      .select('*')
      .eq('date', d)
      .maybeSingle()

    if (data) {
      setDayParams({
        id: data.id,
        date: data.date,
        fysisk_klar: data.fysisk_klar,
        mentalt_klar: data.mentalt_klar,
        hvilepuls: data.hvilepuls,
        sovn_kvalitet: data.sovn_kvalitet,
        sovn_lengde: data.sovn_lengde,
        kommentar: data.kommentar,
        tags: data.tags ?? [],
      })
    }
  }

  async function saveDayParams() {
    setSavingDayParams(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setSavingDayParams(false); return }

    const payload = {
      user_id: user.id,
      date: dayParamsDate,
      fysisk_klar: dayParams.fysisk_klar,
      mentalt_klar: dayParams.mentalt_klar,
      hvilepuls: dayParams.hvilepuls,
      sovn_kvalitet: dayParams.sovn_kvalitet,
      sovn_lengde: dayParams.sovn_lengde || null,
      kommentar: dayParams.kommentar || null,
      tags: dayParams.tags,
    }

    if (dayParams.id) {
      await supabase.from('daily_parameters').update(payload).eq('id', dayParams.id)
    } else {
      await supabase.from('daily_parameters').insert(payload)
    }

    setSavingDayParams(false)
    setShowDayParams(false)
    fetchDailyStats()
  }

  function shiftDayParamsDate(days: number) {
    const d = new Date(dayParamsDate)
    d.setDate(d.getDate() + days)
    openDayParamsModal(d.toISOString().split('T')[0])
  }

  function toggleTag(tag: string) {
    setDayParams(p => ({
      ...p,
      tags: p.tags.includes(tag) ? p.tags.filter(t => t !== tag) : [...p.tags, tag],
    }))
  }

  function openDoWorkoutModal(workout: PlannedWorkout) {
    const exercises: EditableExercise[] = (workout.exercises_plan ?? []).map(ex => ({
      name: ex.name,
      exercise_library_id: (ex as any).exercise_library_id ?? null,
      sets: ex.sets.length > 0
        ? ex.sets.map(s => ({ set_number: s.set_number, reps: s.reps?.toString() ?? '', weight_kg: s.weight_kg?.toString() ?? '' }))
        : [{ set_number: 1, reps: '', weight_kg: '' }],
    }))
    setEditableExercises(exercises)
    setNewDoExerciseName('')
    setDoingWorkout(workout)
  }

  async function saveCompletedWorkout() {
    if (!doingWorkout) return
    setSavingWorkout(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setSavingWorkout(false); return }

    const { data: workoutData, error } = await supabase
      .from('workouts')
      .insert({ user_id: user.id, title: doingWorkout.title, date: doingWorkout.planned_date, duration_min: doingWorkout.duration_min, notes: doingWorkout.notes })
      .select()
      .single()
    if (error || !workoutData) { setSavingWorkout(false); return }

    for (let i = 0; i < editableExercises.length; i++) {
      const ex = editableExercises[i]
      const { data: exData } = await supabase
        .from('exercises')
        .insert({ workout_id: workoutData.id, name: ex.name, order_index: i, exercise_library_id: ex.exercise_library_id ?? null })
        .select()
        .single()
      if (!exData) continue
      for (const s of ex.sets) {
        await supabase.from('sets').insert({
          exercise_id: exData.id,
          set_number: s.set_number,
          reps: s.reps !== '' ? parseInt(s.reps) : null,
          weight_kg: s.weight_kg !== '' ? parseFloat(s.weight_kg) : null,
        })
      }
    }

    await supabase.from('planned_workouts').update({ completed_workout_id: workoutData.id }).eq('id', doingWorkout.id)
    setPlanned(prev => prev.map(p => p.id === doingWorkout.id ? { ...p, completed_workout_id: workoutData.id } : p))
    if (selected?.id === doingWorkout.id) setSelected(s => s ? { ...s, completed_workout_id: workoutData.id } : s)
    setCompletedWorkouts(prev => [workoutData, ...prev])
    setDoingWorkout(null)
    setSavingWorkout(false)
  }

  function openLogModal() {
    setLogTitle('')
    setLogDate(new Date().toISOString().split('T')[0])
    setLogDuration('')
    setLogNotes('')
    setLogCategory(null)
    setLogExercises([{ name: '', sets: [{ set_number: 1, reps: '', weight_kg: '' }] }])
    setLogDistance('')
    setLogAvgBpm('')
    setLogElevation('')
    setShowLogModal(true)
  }

  async function saveLoggedWorkout() {
    if (!logTitle.trim()) return
    setSavingLog(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setSavingLog(false); return }

    const { data: workoutData, error } = await supabase
      .from('workouts')
      .insert({
        user_id: user.id,
        title: logTitle.trim(),
        date: logDate,
        duration_min: logDuration ? parseInt(logDuration) : null,
        notes: logNotes.trim() || null,
      })
      .select()
      .single()
    if (error || !workoutData) { setSavingLog(false); return }

    let exercisesPlan: any
    if (logCategory === 'kondisjon') {
      exercisesPlan = { type: 'kondisjon', distance_km: logDistance ? parseFloat(logDistance) : null, avg_bpm: logAvgBpm ? parseInt(logAvgBpm) : null, elevation_m: logElevation ? parseInt(logElevation) : null }
    } else if (logCategory === 'idrettsspesifikk') {
      exercisesPlan = { type: 'idrettsspesifikk', avg_bpm: logAvgBpm ? parseInt(logAvgBpm) : null }
    } else {
      const validExercises = logExercises.filter(ex => ex.name.trim())
      for (let i = 0; i < validExercises.length; i++) {
        const ex = validExercises[i]
        const { data: exData } = await supabase
          .from('exercises')
          .insert({ workout_id: workoutData.id, name: ex.name.trim(), order_index: i })
          .select()
          .single()
        if (!exData) continue
        for (const s of ex.sets) {
          await supabase.from('sets').insert({
            exercise_id: exData.id,
            set_number: s.set_number,
            reps: s.reps !== '' ? parseInt(s.reps) : null,
            weight_kg: s.weight_kg !== '' ? parseFloat(s.weight_kg) : null,
          })
        }
      }
      exercisesPlan = validExercises.map(ex => ({
        name: ex.name.trim(),
        sets: ex.sets.map(s => ({
          set_number: s.set_number,
          reps: s.reps !== '' ? parseInt(s.reps) : null,
          weight_kg: s.weight_kg !== '' ? parseFloat(s.weight_kg) : null,
        })),
      }))
    }

    const { data: plannedData } = await supabase
      .from('planned_workouts')
      .insert({
        user_id: user.id,
        title: logTitle.trim(),
        planned_date: logDate,
        duration_min: logDuration ? parseInt(logDuration) : null,
        notes: logNotes.trim() || null,
        is_template: false,
        category: logCategory,
        exercises_plan: exercisesPlan,
        completed_workout_id: workoutData.id,
      })
      .select()
      .single()

    if (plannedData) setPlanned(prev => [...prev, plannedData])
    setCompletedWorkouts(prev => [workoutData, ...prev])
    setShowLogModal(false)
    setSavingLog(false)
  }

  const sensors = useSensors(useSensor(PointerSensor, {
    activationConstraint: { distance: 8 },
  }))

  useEffect(() => { fetchPlan(); fetchCompletedWorkouts(); fetchDailyStats() }, [])

  useEffect(() => {
    fetchMuscleLoad(muscleDays, muscleMetric)
  }, [muscleDays, muscleMetric])

  async function fetchCompletedWorkouts() {
    const { data } = await supabase
      .from('workouts')
      .select('id, title, date, duration_min, notes')
      .order('date', { ascending: false })
    if (data) setCompletedWorkouts(data)
  }

  async function fetchDailyStats() {
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    const fromDate = thirtyDaysAgo.toISOString().split('T')[0]
    const { data } = await supabase
      .from('daily_parameters')
      .select('date, sovn_lengde, sovn_kvalitet, fysisk_klar, mentalt_klar, hvilepuls')
      .gte('date', fromDate)
      .order('date', { ascending: true })
    if (data) setDailyStats(data)
  }

  async function fetchMuscleLoad(days: 7 | 30, metric: 'reps' | 'volume') {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const fromDate = new Date()
    fromDate.setDate(fromDate.getDate() - days)
    const fromStr = fromDate.toISOString().split('T')[0]

    const { data: setsData, error: setsError } = await supabase
      .from('sets')
      .select(`
        reps,
        weight_kg,
        exercises!inner(
          exercise_library_id,
          workouts!inner(user_id, date)
        )
      `)
      .eq('exercises.workouts.user_id', user.id)
      .gte('exercises.workouts.date', fromStr)
      .not('exercises.exercise_library_id', 'is', null)

    if (setsError) { console.error('fetchMuscleLoad sets error:', setsError); setMuscleLoad([]); return }

    if (!setsData || setsData.length === 0) {
      setMuscleLoad([])
      return
    }

    const exerciseIds = [...new Set(
      (setsData as unknown as RawSetRow[]).map(s => s.exercises.exercise_library_id).filter(Boolean)
    )]

    const { data: muscleData, error: muscleError } = await supabase
      .from('exercise_muscle_groups')
      .select('exercise_library_id, muscle_groups(name, body_region)')
      .in('exercise_library_id', exerciseIds)
      .eq('is_primary', true)

    if (muscleError) { console.error('fetchMuscleLoad muscle error:', muscleError); setMuscleLoad([]); return }

    if (!muscleData) {
      setMuscleLoad([])
      return
    }

    type RawMuscleRow = {
      exercise_library_id: string
      muscle_groups: { name: string; body_region: string } | null
    }
    const exerciseToMuscles: Record<string, { name: string; body_region: string }[]> = {}
    for (const row of muscleData as unknown as RawMuscleRow[]) {
      const eid = row.exercise_library_id
      if (!exerciseToMuscles[eid]) exerciseToMuscles[eid] = []
      if (row.muscle_groups) exerciseToMuscles[eid].push(row.muscle_groups)
    }

    const totals: Record<string, { body_region: string; value: number }> = {}
    for (const s of setsData as unknown as RawSetRow[]) {
      const eid = s.exercises.exercise_library_id
      if (!eid) continue
      const muscles = exerciseToMuscles[eid] ?? []
      const reps = s.reps ?? 0
      const weight = s.weight_kg ?? 0
      const contribution = metric === 'reps' ? reps : reps * weight

      for (const m of muscles) {
        if (!totals[m.name]) totals[m.name] = { body_region: m.body_region, value: 0 }
        totals[m.name].value += contribution
      }
    }

    const result: MuscleLoad[] = Object.entries(totals).map(([muscle, data]) => ({
      muscle,
      body_region: data.body_region,
      value: Math.round(data.value),
    })).sort((a, b) => b.value - a.value)

    setMuscleLoad(result)
  }

  async function fetchPlan() {
    const { data } = await supabase
      .from('planned_workouts')
      .select('*')
      .order('planned_date', { ascending: true })
    if (data) setPlanned(data)
    setLoading(false)
  }

  async function deletePlanned(id: string) {
    await supabase.from('planned_workouts').delete().eq('id', id)
    setPlanned(planned.filter(p => p.id !== id))
    setSelected(null)
  }

  function handleDragStart(event: DragStartEvent) {
    const rawId = (event.active.id as string).replace(/^(sidebar|cal)-/, '')
    const workout = planned.find(p => p.id === rawId)
    if (workout) setActiveWorkout(workout)
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    setActiveWorkout(null)
    if (!over) return

    const newDate = over.id as string
    if (!newDate.match(/^\d{4}-\d{2}-\d{2}$/)) return

    const rawId = (active.id as string).replace(/^(sidebar|cal)-/, '')
    const workout = planned.find(p => p.id === rawId)
    if (!workout) return

    if (workout.is_template) {
      // Templates: always create a new copy
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data } = await supabase
        .from('planned_workouts')
        .insert({
          user_id: user.id,
          title: workout.title,
          planned_date: newDate,
          duration_min: workout.duration_min,
          notes: workout.notes,
          is_template: false,
          category: workout.category,
          exercises_plan: workout.exercises_plan,
        })
        .select()
        .single()

      if (data) setPlanned(prev => [...prev, data])
    } else {
      // Regular sessions: move to new date
      if (workout.planned_date === newDate) return

      await supabase
        .from('planned_workouts')
        .update({ planned_date: newDate })
        .eq('id', workout.id)

      setPlanned(prev => prev.map(p =>
        p.id === workout.id ? { ...p, planned_date: newDate } : p
      ))

      if (selected?.id === workout.id) {
        setSelected({ ...selected, planned_date: newDate })
      }
    }
  }

  const year = currentMonth.getFullYear()
  const month = currentMonth.getMonth()
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const today = new Date().toISOString().split('T')[0]
  const startOffset = firstDay === 0 ? 6 : firstDay - 1

  const monthNames = ['Januar', 'Februar', 'Mars', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Desember']
  const dayNames = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn']

  function getWorkoutsForDay(day: number) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    return planned.filter(p => !p.is_template && p.planned_date === dateStr)
  }

  function getISOWeek(d: Date) {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
    date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7))
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
    return Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
  }

  // Build weeks: array of { weekNum, days: (number | null)[] (7 slots) }
  function getCalendarWeeks() {
    const weeks: { weekNum: number; days: (number | null)[] }[] = []
    let currentWeekDays: (number | null)[] = Array(startOffset).fill(null)

    for (let day = 1; day <= daysInMonth; day++) {
      currentWeekDays.push(day)
      if (currentWeekDays.length === 7) {
        const firstRealDay = currentWeekDays.find(d => d !== null) ?? 1
        const weekDate = new Date(year, month, firstRealDay)
        weeks.push({ weekNum: getISOWeek(weekDate), days: [...currentWeekDays] })
        currentWeekDays = []
      }
    }
    if (currentWeekDays.length > 0) {
      while (currentWeekDays.length < 7) currentWeekDays.push(null)
      const firstRealDay = currentWeekDays.find(d => d !== null) ?? daysInMonth
      const weekDate = new Date(year, month, firstRealDay)
      weeks.push({ weekNum: getISOWeek(weekDate), days: [...currentWeekDays] })
    }
    return weeks
  }

  function getWeekStats(days: (number | null)[]) {
    const realDays = days.filter((d): d is number => d !== null)
    const dateParts = realDays.map(d => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
    const weekWorkouts = planned.filter(p => !p.is_template && dateParts.includes(p.planned_date))
    const plannedMin = weekWorkouts.reduce((sum, w) => sum + (w.duration_min ?? 0), 0)
    const doneMin = weekWorkouts.filter(w => w.completed_workout_id).reduce((sum, w) => sum + (w.duration_min ?? 0), 0)

    const byCat = (cat: WorkoutCategory) => weekWorkouts.filter(w => w.category === cat).reduce((s, w) => s + (w.duration_min ?? 0), 0)
    return { plannedMin, doneMin, styrke: byCat('styrke'), kondisjon: byCat('kondisjon'), idrett: byCat('idrettsspesifikk') }
  }

  const calendarWeeks = getCalendarWeeks()

  const templates = planned.filter(p => p.is_template)
  const oneTime = planned.filter(p => !p.is_template)

  // Chart data: merge dailyStats + training minutes per day (last 30 days)
  const chartData = useMemo(() => {
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    const days: { date: string; label: string; søvn: number | null; søvnKvalitet: number | null; trening: number; fysisk: number | null; mentalt: number | null; hvilepuls: number | null }[] = []

    for (let i = 0; i < 30; i++) {
      const d = new Date()
      d.setDate(d.getDate() - 29 + i)
      const dateStr = d.toISOString().split('T')[0]
      const label = `${d.getDate()}.${d.getMonth() + 1}`

      const dp = dailyStats.find(s => s.date === dateStr)
      const dayWorkouts = completedWorkouts.filter(w => w.date === dateStr)
      const totalMin = dayWorkouts.reduce((sum, w) => sum + (w.duration_min ?? 0), 0)

      // Parse sovn_lengde "7:30" → 7.5
      let sovn: number | null = null
      if (dp?.sovn_lengde) {
        const parts = dp.sovn_lengde.split(':')
        sovn = parseInt(parts[0]) + (parts[1] ? parseInt(parts[1]) / 60 : 0)
      }

      days.push({
        date: dateStr,
        label,
        søvn: sovn,
        søvnKvalitet: dp?.sovn_kvalitet ?? null,
        trening: totalMin,
        fysisk: dp?.fysisk_klar ?? null,
        mentalt: dp?.mentalt_klar ?? null,
        hvilepuls: dp?.hvilepuls ?? null,
      })
    }
    return days
  }, [dailyStats, completedWorkouts])

  if (loading) return <div className="p-8">Laster...</div>

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="min-h-screen bg-slate-50 p-8">
        <div className="max-w-7xl mx-auto">

          {/* Header + tabs */}
          <div className="flex justify-between items-center mb-2">
            <h1 className="text-2xl font-semibold text-slate-800">🏋️ Trening</h1>
            <div className="flex gap-2 items-center">
              <button
                onClick={() => openDayParamsModal()}
                className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 text-sm"
              >
                📋 Dagsparametere
              </button>
              {tab === 'plan'
                ? <>
                    <button onClick={openLogModal} className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm">+ Logg økt</button>
                    <Link href="/dashboard/plan/new" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm">+ Planlegg økt</Link>
                  </>
                : null
              }
              <Link href="/dashboard/profile" className="w-9 h-9 rounded-full bg-slate-200 hover:bg-slate-300 flex items-center justify-center text-slate-500 transition" title="Min profil">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              </Link>
            </div>
          </div>

          <div className="flex gap-1 mb-6 border-b border-slate-200">
            <button
              onClick={() => setTab('plan')}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition ${tab === 'plan' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
            >
              Treningsplan
            </button>
            <button
              onClick={() => setTab('dagbok')}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition ${tab === 'dagbok' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
            >
              Statistikk
            </button>
          </div>

          {/* ── DAGBOK TAB ── */}
          {tab === 'dagbok' && (
            <div className="space-y-6">

              {/* Stats charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                {/* Sleep chart */}
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-700">😴 Søvn (siste 30 dager)</h3>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={showSleepQuality} onChange={(e) => setShowSleepQuality(e.target.checked)} className="rounded border-slate-300 text-amber-500 focus:ring-amber-500" />
                      <span className="text-xs text-slate-500">Vis kvalitet</span>
                    </label>
                  </div>
                  <ResponsiveContainer width="100%" height={200}>
                    <ComposedChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis yAxisId="left" domain={[0, 12]} tick={{ fontSize: 10 }} unit="t" />
                      {showSleepQuality && <YAxis yAxisId="right" orientation="right" domain={[0, 10]} tick={{ fontSize: 10 }} />}
                      <Tooltip
                        formatter={(value: any, name: any) => {
                          if (name === 'søvn') return [`${Number(value).toFixed(1)} timer`, 'Lengde']
                          return [`${value}/10`, 'Kvalitet']
                        }}
                        labelFormatter={(label) => `Dato: ${label}`}
                      />
                      <Legend formatter={(value) => value === 'søvn' ? 'Lengde (timer)' : 'Kvalitet (1-10)'} />
                      <Bar yAxisId="left" dataKey="søvn" fill="#6366f1" radius={[3, 3, 0, 0]} barSize={12} />
                      {showSleepQuality && <Line yAxisId="right" type="monotone" dataKey="søvnKvalitet" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} connectNulls />}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                {/* Training volume chart */}
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3">🏋️ Trening (siste 30 dager)</h3>
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10 }} unit="m" />
                      <Tooltip
                        formatter={(value: any) => [`${value} min`, 'Trening']}
                        labelFormatter={(label) => `Dato: ${label}`}
                      />
                      <Bar dataKey="trening" fill="#10b981" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Readiness chart */}
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3">💪 Beredskap (siste 30 dager)</h3>
                  <ResponsiveContainer width="100%" height={180}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis domain={[0, 10]} tick={{ fontSize: 10 }} />
                      <Tooltip labelFormatter={(label) => `Dato: ${label}`} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey="fysisk" name="Fysisk klar" stroke="#16a34a" strokeWidth={2} dot={false} connectNulls />
                      <Line type="monotone" dataKey="mentalt" name="Mentalt klar" stroke="#7c3aed" strokeWidth={2} dot={false} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* BPM / Hvilepuls chart */}
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3">❤️ Hvilepuls (siste 30 dager)</h3>
                  <ResponsiveContainer width="100%" height={180}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis domain={['dataMin - 5', 'dataMax + 5']} tick={{ fontSize: 10 }} unit=" bpm" />
                      <Tooltip
                        formatter={(value: any) => [`${value} bpm`, 'Hvilepuls']}
                        labelFormatter={(label) => `Dato: ${label}`}
                      />
                      <Line type="monotone" dataKey="hvilepuls" name="Hvilepuls" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Combined correlation chart */}
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h3 className="text-sm font-semibold text-slate-700">📊 Korrelasjonsoversikt (normalisert 0–10)</h3>
                  <div className="flex flex-wrap gap-3">
                    {([
                      { key: 'søvn', label: 'Søvn', color: '#6366f1' },
                      { key: 'søvnKvalitet', label: 'Søvnkvalitet', color: '#f59e0b' },
                      { key: 'trening', label: 'Trening', color: '#10b981' },
                      { key: 'fysisk', label: 'Fysisk klar', color: '#16a34a' },
                      { key: 'mentalt', label: 'Mentalt klar', color: '#7c3aed' },
                      { key: 'hvilepuls', label: 'Hvilepuls', color: '#ef4444' },
                    ] as const).map(s => (
                      <label key={s.key} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={correlationSeries[s.key]}
                          onChange={() => setCorrelationSeries(prev => ({ ...prev, [s.key]: !prev[s.key] }))}
                          className="rounded border-slate-300"
                          style={{ accentColor: s.color }}
                        />
                        <span className="text-xs" style={{ color: s.color }}>{s.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={chartData.map(d => {
                    const maxTrening = Math.max(...chartData.map(x => x.trening || 0), 1)
                    return {
                      label: d.label,
                      ...(correlationSeries.søvn ? { søvnNorm: d.søvn != null ? Math.round((d.søvn / 12) * 100) / 10 : null } : {}),
                      ...(correlationSeries.søvnKvalitet ? { søvnKvalitetNorm: d.søvnKvalitet } : {}),
                      ...(correlationSeries.trening ? { treningNorm: d.trening ? Math.round((d.trening / maxTrening) * 100) / 10 : null } : {}),
                      ...(correlationSeries.fysisk ? { fysiskNorm: d.fysisk } : {}),
                      ...(correlationSeries.mentalt ? { mentaltNorm: d.mentalt } : {}),
                      ...(correlationSeries.hvilepuls ? { hvilepulsNorm: d.hvilepuls != null ? Math.round(((100 - d.hvilepuls) / 60) * 100) / 10 : null } : {}),
                    }
                  })}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis domain={[0, 10]} tick={{ fontSize: 10 }} />
                    <Tooltip
                      formatter={(value: any, name: any) => {
                        const labels: Record<string, string> = {
                          søvnNorm: 'Søvn', søvnKvalitetNorm: 'Søvnkvalitet', treningNorm: 'Trening',
                          fysiskNorm: 'Fysisk klar', mentaltNorm: 'Mentalt klar', hvilepulsNorm: 'Hvilepuls (inv.)',
                        }
                        return [Number(value).toFixed(1), labels[name] ?? name]
                      }}
                      labelFormatter={(label) => `Dato: ${label}`}
                    />
                    {correlationSeries.søvn && <Line type="monotone" dataKey="søvnNorm" name="søvnNorm" stroke="#6366f1" strokeWidth={2} dot={false} connectNulls />}
                    {correlationSeries.søvnKvalitet && <Line type="monotone" dataKey="søvnKvalitetNorm" name="søvnKvalitetNorm" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls />}
                    {correlationSeries.trening && <Line type="monotone" dataKey="treningNorm" name="treningNorm" stroke="#10b981" strokeWidth={2} dot={false} connectNulls />}
                    {correlationSeries.fysisk && <Line type="monotone" dataKey="fysiskNorm" name="fysiskNorm" stroke="#16a34a" strokeWidth={2} dot={false} connectNulls />}
                    {correlationSeries.mentalt && <Line type="monotone" dataKey="mentaltNorm" name="mentaltNorm" stroke="#7c3aed" strokeWidth={2} dot={false} connectNulls />}
                    {correlationSeries.hvilepuls && <Line type="monotone" dataKey="hvilepulsNorm" name="hvilepulsNorm" stroke="#ef4444" strokeWidth={2} dot={false} connectNulls />}
                  </LineChart>
                </ResponsiveContainer>
                <p className="text-[10px] text-slate-400 mt-2">Alle verdier normalisert til 0–10 skala. Hvilepuls er invertert (lavere = bedre).</p>
              </div>

              {/* Muscle group load chart */}
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                  <h3 className="text-sm font-semibold text-slate-700">💪 Belastning per muskelgruppe</h3>
                  <div className="flex gap-2">
                    <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
                      <button
                        onClick={() => setMuscleMetric('reps')}
                        className={`px-3 py-1 ${muscleMetric === 'reps' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                      >
                        Reps
                      </button>
                      <button
                        onClick={() => setMuscleMetric('volume')}
                        className={`px-3 py-1 ${muscleMetric === 'volume' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                      >
                        Volum (kg)
                      </button>
                    </div>
                    <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
                      <button
                        onClick={() => setMuscleDays(7)}
                        className={`px-3 py-1 ${muscleDays === 7 ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                      >
                        7d
                      </button>
                      <button
                        onClick={() => setMuscleDays(30)}
                        className={`px-3 py-1 ${muscleDays === 30 ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                      >
                        30d
                      </button>
                    </div>
                  </div>
                </div>

                {muscleLoad.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-8">
                    Ingen data — logg treningsøkter med øvelser fra biblioteket for å se belastning.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={muscleLoad} margin={{ top: 4, right: 8, left: 0, bottom: 60 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="muscle"
                        tick={{ fontSize: 10 }}
                        angle={-40}
                        textAnchor="end"
                        interval={0}
                      />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip
                        formatter={(value: any) => [
                          muscleMetric === 'reps' ? `${value} reps` : `${value} kg`,
                          muscleMetric === 'reps' ? 'Totale reps' : 'Totalt volum'
                        ]}
                      />
                      <Bar dataKey="value" radius={[3, 3, 0, 0]}>
                        {muscleLoad.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={REGION_COLORS[entry.body_region] ?? '#94a3b8'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}

                <div className="flex flex-wrap gap-3 mt-3 justify-center">
                  {Object.entries(REGION_COLORS).map(([region, color]) => (
                    <div key={region} className="flex items-center gap-1 text-xs text-slate-500">
                      <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: color }} />
                      {REGION_LABELS[region]}
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* ── PLAN TAB ── */}
          {tab === 'plan' && (
          <div className="space-y-4">

            {/* Collapsible Planlagte økter */}
            <div className="bg-white rounded-xl border border-slate-200">
              <button
                onClick={() => setShowPlanned(!showPlanned)}
                className="w-full flex items-center justify-between px-5 py-3 hover:bg-slate-50 transition rounded-xl"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-700">Planlagte økter</span>
                  <span className="text-xs text-slate-400">({oneTime.length})</span>
                </div>
                <span className={`text-slate-400 transition-transform ${showPlanned ? 'rotate-180' : ''}`}>▾</span>
              </button>

              {showPlanned && (
                <div className="px-5 pb-4 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between mb-3">
                    <button onClick={() => setPlannedListMonth(prev => { const d = new Date(prev); d.setMonth(d.getMonth() - 1); return d })} className="text-slate-400 hover:text-slate-600 text-sm px-1">‹</button>
                    <span className="text-xs font-medium text-slate-600">{plannedListMonth.toLocaleString('no-NO', { month: 'long', year: 'numeric' })}</span>
                    <button onClick={() => setPlannedListMonth(prev => { const d = new Date(prev); d.setMonth(d.getMonth() + 1); return d })} className="text-slate-400 hover:text-slate-600 text-sm px-1">›</button>
                  </div>
                  {(() => {
                    const filtered = oneTime.filter(w => {
                      const d = new Date(w.planned_date)
                      return d.getMonth() === plannedListMonth.getMonth() && d.getFullYear() === plannedListMonth.getFullYear()
                    })
                    return filtered.length === 0
                    ? <p className="text-xs text-slate-400">Ingen planlagte økter denne måneden.</p>
                    : <div className="space-y-2 max-h-96 overflow-y-auto">
                        {filtered.map(w => {
                          const isPlannedExpanded = expandedPlannedId === w.id
                          return (
                          <div key={w.id} className="bg-slate-50 rounded-lg overflow-hidden">
                            <div
                              onClick={() => setExpandedPlannedId(isPlannedExpanded ? null : w.id)}
                              className="flex justify-between items-center p-3 cursor-pointer hover:bg-slate-100 transition"
                            >
                              <div className="flex items-center gap-2">
                                <span className={`text-slate-400 text-xs transition-transform ${isPlannedExpanded ? 'rotate-90' : ''}`}>▶</span>
                                <div>
                                  <p className="font-medium text-sm text-slate-800">{w.title}</p>
                                  <p className="text-xs text-slate-400">{w.planned_date}</p>
                                </div>
                              </div>
                              {w.duration_min && (
                                <span className="text-xs text-slate-400 ml-2 shrink-0">{w.duration_min} min</span>
                              )}
                            </div>
                            {isPlannedExpanded && w.exercises_plan && w.exercises_plan.length > 0 && (
                              <div className="px-4 pb-3 border-t border-slate-200 pt-3 space-y-3">
                                {w.exercises_plan.map((ex, i) => (
                                  <div key={i} className="bg-slate-100 rounded-lg p-3">
                                    <p className="text-sm font-semibold text-slate-700 mb-2">{ex.name}</p>
                                    <div className="grid grid-cols-3 gap-1 text-xs">
                                      <span className="font-medium text-slate-500">Sett</span>
                                      <span className="font-medium text-slate-500">Reps</span>
                                      <span className="font-medium text-slate-500">Kg</span>
                                      {ex.sets.map(s => (
                                        <>
                                          <span key={`${s.set_number}-n`} className="text-slate-700 py-0.5">{s.set_number}</span>
                                          <span key={`${s.set_number}-r`} className="text-slate-700 py-0.5">{s.reps ?? '-'}</span>
                                          <span key={`${s.set_number}-w`} className="text-slate-700 py-0.5">{s.weight_kg ?? '-'}</span>
                                        </>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          )
                        })}
                      </div>
                  })()}
                </div>
              )}
            </div>

            {/* Collapsible Gjennomførte økter */}
            <div className="bg-white rounded-xl border border-slate-200">
              <button
                onClick={() => setShowCompleted(!showCompleted)}
                className="w-full flex items-center justify-between px-5 py-3 hover:bg-slate-50 transition rounded-xl"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-700">Gjennomførte økter</span>
                  <span className="text-xs text-slate-400">({completedWorkouts.length})</span>
                </div>
                <span className={`text-slate-400 transition-transform ${showCompleted ? 'rotate-180' : ''}`}>▾</span>
              </button>

              {showCompleted && (
                <div className="px-5 pb-4 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between mb-3">
                    <button onClick={() => setCompletedListMonth(prev => { const d = new Date(prev); d.setMonth(d.getMonth() - 1); return d })} className="text-slate-400 hover:text-slate-600 text-sm px-1">‹</button>
                    <span className="text-xs font-medium text-slate-600">{completedListMonth.toLocaleString('no-NO', { month: 'long', year: 'numeric' })}</span>
                    <button onClick={() => setCompletedListMonth(prev => { const d = new Date(prev); d.setMonth(d.getMonth() + 1); return d })} className="text-slate-400 hover:text-slate-600 text-sm px-1">›</button>
                  </div>
                  {(() => {
                    const filtered = completedWorkouts.filter(w => {
                      const d = new Date(w.date)
                      return d.getMonth() === completedListMonth.getMonth() && d.getFullYear() === completedListMonth.getFullYear()
                    })
                    return filtered.length === 0
                    ? <p className="text-xs text-slate-400">Ingen gjennomførte økter denne måneden.</p>
                    : <div className="space-y-2 max-h-96 overflow-y-auto">
                        {filtered.map(w => {
                          const isExpanded = expandedWorkoutId === w.id
                          return (
                          <div key={w.id} className="bg-slate-50 rounded-lg overflow-hidden">
                            <div
                              onClick={() => toggleExpandWorkout(w.id)}
                              className="flex justify-between items-center p-3 cursor-pointer hover:bg-slate-100 transition"
                            >
                              <div className="flex items-center gap-2">
                                <span className={`text-slate-400 text-xs transition-transform ${isExpanded ? 'rotate-90' : ''}`}>▶</span>
                                <div>
                                  <p className="font-medium text-sm text-slate-800">{w.title ?? 'Økt uten navn'}</p>
                                  <p className="text-xs text-slate-400">{w.date}</p>
                                </div>
                              </div>
                              {w.duration_min && (
                                <span className="text-xs text-slate-400 ml-2 shrink-0">{w.duration_min} min</span>
                              )}
                            </div>
                            {isExpanded && (
                              <div className="px-4 pb-3 border-t border-slate-200 pt-3 space-y-3">
                                {expandedExercises.length === 0
                                  ? <p className="text-xs text-slate-400">Laster...</p>
                                  : expandedExercises.map((ex, i) => (
                                    <div key={i} className="bg-slate-100 rounded-lg p-3">
                                      <p className="text-sm font-semibold text-slate-700 mb-2">{ex.name}</p>
                                      <div className="grid grid-cols-3 gap-1 text-xs">
                                        <span className="font-medium text-slate-500">Sett</span>
                                        <span className="font-medium text-slate-500">Reps</span>
                                        <span className="font-medium text-slate-500">Kg</span>
                                        {ex.sets.map(s => (
                                          <>
                                            <span key={`${s.set_number}-n`} className="text-slate-700 py-0.5">{s.set_number}</span>
                                            <span key={`${s.set_number}-r`} className="text-slate-700 py-0.5">{s.reps ?? '-'}</span>
                                            <span key={`${s.set_number}-w`} className="text-slate-700 py-0.5">{s.weight_kg ?? '-'}</span>
                                          </>
                                        ))}
                                      </div>
                                    </div>
                                  ))
                                }
                              </div>
                            )}
                          </div>
                          )
                        })}
                      </div>
                  })()}
                </div>
              )}
            </div>

            {/* Maler sidebar + Calendar + detail panel */}
            <div className="grid grid-cols-[200px_1fr_280px] gap-4">

            {/* Maler sidebar – always visible */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 self-start sticky top-4 max-h-[80vh] overflow-y-auto">
              <h2 className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-3">Maler</h2>
              {templates.length === 0
                ? <p className="text-xs text-slate-400">Ingen maler ennå.</p>
                : <div className="space-y-2">
                    {templates.map(w => <DraggableWorkout key={w.id} workout={w} />)}
                  </div>
              }
              <p className="text-[10px] text-slate-300 mt-4">Dra til kalenderen for å planlegge</p>
            </div>

            {/* Calendar */}
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="flex justify-between items-center mb-5">
                <button onClick={() => setCurrentMonth(new Date(year, month - 1, 1))} className="text-slate-400 hover:text-slate-700 px-3 text-xl">‹</button>
                <h2 className="font-semibold text-slate-800 text-lg">{monthNames[month]} {year}</h2>
                <button onClick={() => setCurrentMonth(new Date(year, month + 1, 1))} className="text-slate-400 hover:text-slate-700 px-3 text-xl">›</button>
              </div>

              {/* Header row: week col + 7 day cols */}
              <div className="grid grid-cols-[80px_repeat(7,1fr)] mb-2">
                <div className="text-center text-xs font-semibold text-slate-400 py-2 border-b border-slate-100">Uke</div>
                {dayNames.map(d => (
                  <div key={d} className="text-center text-xs font-semibold text-slate-400 py-2 border-b border-slate-100">{d}</div>
                ))}
              </div>

              {/* Week rows */}
              {calendarWeeks.map((week) => {
                const stats = getWeekStats(week.days)
                return (
                  <div key={week.weekNum} className="grid grid-cols-[80px_repeat(7,1fr)] gap-0.5 mb-0.5">
                    {/* Week summary column */}
                    <div className="rounded-lg p-1.5 bg-slate-50 border border-slate-100 flex flex-col justify-center text-center">
                      <p className="text-xs font-bold text-slate-600 mb-1">Uke {week.weekNum}</p>
                      <div className="text-[10px] text-slate-500 space-y-0.5 whitespace-nowrap">
                        <p>Planlagt: <span className="font-medium">{stats.plannedMin}m</span></p>
                        <p>Utført: <span className="font-medium text-green-600">{stats.doneMin}m</span></p>
                      </div>
                      {(stats.styrke > 0 || stats.kondisjon > 0 || stats.idrett > 0) && (
                        <div className="mt-1 text-[9px] text-slate-400 space-y-0.5">
                          {stats.styrke > 0 && <p>💪 {stats.styrke}m</p>}
                          {stats.kondisjon > 0 && <p>🫀 {stats.kondisjon}m</p>}
                          {stats.idrett > 0 && <p>⚽ {stats.idrett}m</p>}
                        </div>
                      )}
                    </div>
                    {/* Day cells */}
                    {week.days.map((day, i) => {
                      if (day === null) return <div key={`empty-${i}`} />
                      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
                      return (
                        <DroppableDay
                          key={day}
                          day={day}
                          dateStr={dateStr}
                          workouts={getWorkoutsForDay(day)}
                          isToday={dateStr === today}
                          onSelect={selectWorkout}
                        />
                      )
                    })}
                  </div>
                )
              })}
            </div>

            {/* Detail panel */}
            <div id="detail-panel">
              {selected ? (
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-semibold text-slate-800">{selected.title}</h3>
                      <p className="text-sm text-slate-500">{selected.planned_date}</p>
                      {selected.duration_min && <p className="text-sm text-slate-500">{selected.duration_min} min</p>}
                    </div>
                    <button onClick={() => selectWorkout(null)} className="text-slate-300 hover:text-slate-500">✕</button>
                  </div>

                  {selected.notes && (
                    <p className="text-sm text-slate-600 bg-slate-50 rounded-lg p-3 mb-3">{selected.notes}</p>
                  )}

                  {/* Show completed exercise details if available */}
                  {selected.completed_workout_id && selectedExerciseDetails && selectedExerciseDetails.length > 0 && (
                    <div className="mb-4">
                      <h4 className="text-xs font-medium text-green-600 uppercase tracking-wider mb-2">Gjennomført</h4>
                      <div className="space-y-3">
                        {selectedExerciseDetails.map((ex, i) => (
                          <div key={i} className="bg-green-50 rounded-lg p-3">
                            <p className="font-medium text-sm text-slate-800 mb-1">{ex.name}</p>
                            <div className="space-y-0.5">
                              <div className="grid grid-cols-3 gap-1 text-[10px] font-medium text-slate-400">
                                <span>Sett</span><span>Reps</span><span>Vekt</span>
                              </div>
                              {ex.sets.map((s, si) => (
                                <div key={si} className="grid grid-cols-3 gap-1 text-xs text-slate-600">
                                  <span>{s.set_number}</span>
                                  <span>{s.reps ?? '—'}</span>
                                  <span>{s.weight_kg != null ? `${s.weight_kg} kg` : '—'}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Show planned exercises if NOT completed yet */}
                  {!selected.completed_workout_id && selected.exercises_plan?.length > 0 && (
                    <div className="mb-4">
                      <h4 className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">Planlagte øvelser</h4>
                      <div className="space-y-3">
                        {selected.exercises_plan.map((ex, i) => (
                          <div key={i} className="bg-slate-50 rounded-lg p-3">
                            <p className="font-medium text-sm text-slate-800 mb-1">{ex.name}</p>
                            <div className="space-y-0.5">
                              <div className="grid grid-cols-3 gap-1 text-[10px] font-medium text-slate-400">
                                <span>Sett</span><span>Reps</span><span>Vekt</span>
                              </div>
                              {ex.sets.map((s, si) => (
                                <div key={si} className="grid grid-cols-3 gap-1 text-xs text-slate-600">
                                  <span>{s.set_number}</span>
                                  <span>{s.reps ?? '—'}</span>
                                  <span>{s.weight_kg != null ? `${s.weight_kg} kg` : '—'}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2 mt-4">
                    {!selected.completed_workout_id && (
                      <button
                        onClick={() => openDoWorkoutModal(selected)}
                        className="text-center text-sm bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-700"
                      >
                        Gjennomfør økt
                      </button>
                    )}
                    {selected.completed_workout_id && (
                      <span className="text-center text-sm bg-green-50 text-green-700 px-3 py-2 rounded-lg">
                        ✓ Gjennomført
                      </span>
                    )}
                    <button onClick={() => deletePlanned(selected.id)} className="text-sm text-red-500 hover:underline">
                      Slett økt
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-slate-400 text-sm">
                  Trykk på en økt for detaljer
                </div>
              )}
            </div>
          {/* end grid */}
          </div>
          {/* end space-y-4 */}
          </div>
          )}
        </div>
      </div>

      {doingWorkout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">{doingWorkout.title}</h2>
                <p className="text-xs text-slate-400">{doingWorkout.planned_date}{doingWorkout.duration_min ? ` · ${doingWorkout.duration_min} min` : ''}</p>
              </div>
              <button onClick={() => setDoingWorkout(null)} className="text-slate-400 hover:text-slate-600 text-xl leading-none">✕</button>
            </div>

            <div className="overflow-y-auto px-6 py-4 space-y-6">
              {editableExercises.length === 0 && (
                <p className="text-sm text-slate-400 text-center py-8">Ingen øvelser i denne økten.</p>
              )}
              {editableExercises.map((ex, exIdx) => (
                <div key={exIdx}>
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="font-medium text-slate-700">{ex.name}</h3>
                    <button
                      onClick={() => setEditableExercises(editableExercises.filter((_, i) => i !== exIdx))}
                      className="text-xs text-slate-400 hover:text-red-500"
                    >Fjern øvelse</button>
                  </div>
                  <div className="space-y-2">
                    <div className="grid grid-cols-4 gap-2 text-xs font-medium text-slate-400 px-1">
                      <span>Sett</span><span>Reps</span><span>Vekt (kg)</span><span></span>
                    </div>
                    {ex.sets.map((set, setIdx) => (
                      <div key={setIdx} className="grid grid-cols-4 gap-2 items-center">
                        <span className="text-sm text-slate-500 px-1">{set.set_number}</span>
                        <input
                          type="number"
                          value={set.reps}
                          onChange={e => {
                            const updated = editableExercises.map((ex2, ei) => ei !== exIdx ? ex2 : {
                              ...ex2,
                              sets: ex2.sets.map((s, si) => si !== setIdx ? s : { ...s, reps: e.target.value })
                            })
                            setEditableExercises(updated)
                          }}
                          className="border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="—"
                          min="0"
                        />
                        <input
                          type="number"
                          value={set.weight_kg}
                          onChange={e => {
                            const updated = editableExercises.map((ex2, ei) => ei !== exIdx ? ex2 : {
                              ...ex2,
                              sets: ex2.sets.map((s, si) => si !== setIdx ? s : { ...s, weight_kg: e.target.value })
                            })
                            setEditableExercises(updated)
                          }}
                          className="border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="—"
                          min="0"
                          step="0.5"
                        />
                        <button
                          onClick={() => {
                            const updated = editableExercises.map((ex2, ei) => ei !== exIdx ? ex2 : {
                              ...ex2,
                              sets: ex2.sets.filter((_, si) => si !== setIdx).map((s, si) => ({ ...s, set_number: si + 1 }))
                            })
                            setEditableExercises(updated)
                          }}
                          className="text-slate-300 hover:text-red-400 text-xs"
                        >✕</button>
                      </div>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      const updated = editableExercises.map((ex2, ei) => ei !== exIdx ? ex2 : {
                        ...ex2,
                        sets: [...ex2.sets, { set_number: ex2.sets.length + 1, reps: '', weight_kg: '' }]
                      })
                      setEditableExercises(updated)
                    }}
                    className="text-xs text-blue-600 hover:underline mt-2"
                  >+ Legg til sett</button>
                </div>
              ))}

              {/* Add new exercise */}
              <div className="border-t pt-4">
                <h3 className="text-sm font-medium text-slate-600 mb-2">Legg til øvelse</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newDoExerciseName}
                    onChange={e => setNewDoExerciseName(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && newDoExerciseName.trim()) {
                        setEditableExercises([...editableExercises, { name: newDoExerciseName.trim(), sets: [{ set_number: 1, reps: '', weight_kg: '' }] }])
                        setNewDoExerciseName('')
                      }
                    }}
                    className="flex-1 border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Øvelsesnavn..."
                  />
                  <button
                    onClick={() => {
                      if (!newDoExerciseName.trim()) return
                      setEditableExercises([...editableExercises, { name: newDoExerciseName.trim(), sets: [{ set_number: 1, reps: '', weight_kg: '' }] }])
                      setNewDoExerciseName('')
                    }}
                    className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-blue-700"
                  >Legg til</button>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t flex gap-3">
              <button
                onClick={saveCompletedWorkout}
                disabled={savingWorkout}
                className="flex-1 bg-green-600 text-white py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium"
              >
                {savingWorkout ? 'Lagrer...' : 'Lagre økt'}
              </button>
              <button
                onClick={() => setDoingWorkout(null)}
                className="px-4 py-2 rounded-lg border text-sm hover:bg-slate-50"
              >
                Avbryt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Daily Parameters Modal */}
      {showDayParams && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
            {/* Header with date nav */}
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <div className="flex items-center gap-3">
                <button onClick={() => shiftDayParamsDate(-1)} className="text-slate-400 hover:text-slate-700 text-lg">‹</button>
                <button onClick={() => shiftDayParamsDate(1)} className="text-slate-400 hover:text-slate-700 text-lg">›</button>
                <div>
                  <h2 className="text-lg font-semibold text-slate-800">Dagsparametere</h2>
                  <p className="text-xs text-slate-400">
                    {new Date(dayParamsDate + 'T12:00:00').toLocaleDateString('no-NO', { weekday: 'long', day: 'numeric', month: 'long' })}
                  </p>
                </div>
              </div>
              <button onClick={() => setShowDayParams(false)} className="text-slate-400 hover:text-slate-600 text-xl leading-none">✕</button>
            </div>

            {/* Scrollable content */}
            <div className="overflow-y-auto px-6 py-5 space-y-6">

              {/* Tags */}
              <div className="flex flex-wrap gap-2">
                {TAG_OPTIONS.map(t => (
                  <button
                    key={t.value}
                    onClick={() => toggleTag(t.value)}
                    className={`flex flex-col items-center gap-1 px-3 py-2 rounded-xl border text-xs transition
                      ${dayParams.tags.includes(t.value) ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}
                  >
                    <span className="text-lg">{t.icon}</span>
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Fysisk klar 1-10 */}
              <div>
                <h3 className="font-medium text-slate-700 mb-2">Fysisk klar</h3>
                <div className="flex gap-1">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map(v => (
                    <button
                      key={v}
                      onClick={() => setDayParams(p => ({ ...p, fysisk_klar: p.fysisk_klar === v ? null : v }))}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium transition
                        ${dayParams.fysisk_klar === v ? 'bg-green-600 text-white' : dayParams.fysisk_klar && v <= dayParams.fysisk_klar ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-[10px] text-slate-400 mt-1 px-1">
                  <span>Ikke klar</span><span>Svært klar</span>
                </div>
              </div>

              {/* Mentalt klar 1-10 */}
              <div>
                <h3 className="font-medium text-slate-700 mb-2">Mentalt klar</h3>
                <div className="flex gap-1">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map(v => (
                    <button
                      key={v}
                      onClick={() => setDayParams(p => ({ ...p, mentalt_klar: p.mentalt_klar === v ? null : v }))}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium transition
                        ${dayParams.mentalt_klar === v ? 'bg-purple-600 text-white' : dayParams.mentalt_klar && v <= dayParams.mentalt_klar ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-[10px] text-slate-400 mt-1 px-1">
                  <span>Ikke klar</span><span>Svært klar</span>
                </div>
              </div>

              {/* Hvilepuls */}
              <div>
                <h3 className="font-medium text-slate-700 mb-2">Hvilepuls</h3>
                <input
                  type="number"
                  value={dayParams.hvilepuls ?? ''}
                  onChange={e => setDayParams(p => ({ ...p, hvilepuls: e.target.value ? parseInt(e.target.value) : null }))}
                  className="border border-slate-200 rounded-lg px-3 py-2 w-28 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="bpm"
                  min="30"
                  max="200"
                />
              </div>

              {/* Søvnkvalitet 1-10 */}
              <div>
                <h3 className="font-medium text-slate-700 mb-2">Søvnkvalitet</h3>
                <div className="flex gap-1">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map(v => (
                    <button
                      key={v}
                      onClick={() => setDayParams(p => ({ ...p, sovn_kvalitet: p.sovn_kvalitet === v ? null : v }))}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium transition
                        ${dayParams.sovn_kvalitet === v ? 'bg-indigo-600 text-white' : dayParams.sovn_kvalitet && v <= dayParams.sovn_kvalitet ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-[10px] text-slate-400 mt-1 px-1">
                  <span>Dårlig søvn</span><span>Perfekt søvn</span>
                </div>
              </div>

              {/* Søvnlengde */}
              <div>
                <h3 className="font-medium text-slate-700 mb-2">Søvnlengde (timer:minutter)</h3>
                <input
                  type="text"
                  value={dayParams.sovn_lengde ?? ''}
                  onChange={e => setDayParams(p => ({ ...p, sovn_lengde: e.target.value || null }))}
                  className="border border-slate-200 rounded-lg px-3 py-2 w-32 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="7:30"
                />
              </div>

              {/* Kommentar */}
              <div>
                <h3 className="font-medium text-slate-700 mb-2">Kommentar til dagen</h3>
                <textarea
                  value={dayParams.kommentar ?? ''}
                  onChange={e => setDayParams(p => ({ ...p, kommentar: e.target.value || null }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={3}
                  placeholder="Hvordan var dagen..."
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t flex gap-3">
              <button
                onClick={saveDayParams}
                disabled={savingDayParams}
                className="flex-1 bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium"
              >
                {savingDayParams ? 'Lagrer...' : 'Lagre'}
              </button>
              <button onClick={() => setShowDayParams(false)} className="px-4 py-2 rounded-lg border text-sm hover:bg-slate-50">
                Avbryt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Log Unplanned Workout Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h2 className="text-lg font-semibold text-slate-800">Logg økt</h2>
              <button onClick={() => setShowLogModal(false)} className="text-slate-400 hover:text-slate-600 text-xl leading-none">✕</button>
            </div>

            <div className="overflow-y-auto px-6 py-4 space-y-5">
              {/* Category */}
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Kategori</label>
                <select
                  value={logCategory ?? ''}
                  onChange={e => setLogCategory((e.target.value || null) as WorkoutCategory)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Ingen</option>
                  <option value="styrke">💪 Styrke</option>
                  <option value="kondisjon">🫀 Kondisjon</option>
                  <option value="idrettsspesifikk">⚽ Idrettsspesifikk</option>
                </select>
              </div>

              {/* Title */}
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Tittel *</label>
                <input
                  type="text"
                  value={logTitle}
                  onChange={e => setLogTitle(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder={logCategory === 'kondisjon' ? 'F.eks. Løping eller Sykling' : logCategory === 'idrettsspesifikk' ? 'F.eks. Fotball eller Tennis' : 'F.eks. Styrke overkropp'}
                />
              </div>

              {/* Date + Duration row */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">Dato</label>
                  <input
                    type="date"
                    value={logDate}
                    onChange={e => setLogDate(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">Varighet (min)</label>
                  <input
                    type="number"
                    value={logDuration}
                    onChange={e => setLogDuration(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="60"
                    min="0"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Notater</label>
                <textarea
                  value={logNotes}
                  onChange={e => setLogNotes(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={2}
                  placeholder="Valgfritt..."
                />
              </div>

              {/* Conditional fields based on category */}
              {logCategory === 'kondisjon' || logCategory === 'idrettsspesifikk' ? (
                <div className="space-y-4">
                  <h3 className="text-sm font-medium text-slate-700">{logCategory === 'kondisjon' ? 'Kondisjon-detaljer' : 'Idrettsspesifikk-detaljer'}</h3>
                  <div className="grid grid-cols-3 gap-4">
                    {logCategory === 'kondisjon' && (
                    <div>
                      <label className="text-sm font-medium text-slate-700 mb-1 block">Distanse (km)</label>
                      <input
                        type="number"
                        value={logDistance}
                        onChange={e => setLogDistance(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="0.0"
                        min="0"
                        step="0.1"
                      />
                    </div>
                    )}
                    <div>
                      <label className="text-sm font-medium text-slate-700 mb-1 block">Snitt BPM</label>
                      <input
                        type="number"
                        value={logAvgBpm}
                        onChange={e => setLogAvgBpm(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="0"
                        min="0"
                      />
                    </div>
                    {logCategory === 'kondisjon' && (
                    <div>
                      <label className="text-sm font-medium text-slate-700 mb-1 block">Høydemeter</label>
                      <input
                        type="number"
                        value={logElevation}
                        onChange={e => setLogElevation(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="0"
                        min="0"
                      />
                    </div>
                    )}
                  </div>
                </div>
              ) : (
              <div>
                <h3 className="text-sm font-medium text-slate-700 mb-3">Øvelser</h3>
                <div className="space-y-4">
                  {logExercises.map((ex, exIdx) => (
                    <div key={exIdx} className="bg-slate-50 rounded-lg p-3">
                      <div className="flex items-center gap-2 mb-2">
                        <input
                          type="text"
                          value={ex.name}
                          onChange={e => {
                            const updated = logExercises.map((ex2, ei) => ei !== exIdx ? ex2 : { ...ex2, name: e.target.value })
                            setLogExercises(updated)
                          }}
                          className="flex-1 border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Øvelsesnavn"
                        />
                        <button
                          onClick={() => setLogExercises(logExercises.filter((_, ei) => ei !== exIdx))}
                          className="text-slate-300 hover:text-red-400 text-sm"
                        >✕</button>
                      </div>
                      <div className="space-y-1">
                        <div className="grid grid-cols-4 gap-2 text-xs font-medium text-slate-400 px-1">
                          <span>Sett</span><span>Reps</span><span>Vekt (kg)</span><span></span>
                        </div>
                        {ex.sets.map((set, setIdx) => (
                          <div key={setIdx} className="grid grid-cols-4 gap-2 items-center">
                            <span className="text-sm text-slate-500 px-1">{set.set_number}</span>
                            <input
                              type="number"
                              value={set.reps}
                              onChange={e => {
                                const updated = logExercises.map((ex2, ei) => ei !== exIdx ? ex2 : {
                                  ...ex2,
                                  sets: ex2.sets.map((s, si) => si !== setIdx ? s : { ...s, reps: e.target.value })
                                })
                                setLogExercises(updated)
                              }}
                              className="border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                              placeholder="—"
                              min="0"
                            />
                            <input
                              type="number"
                              value={set.weight_kg}
                              onChange={e => {
                                const updated = logExercises.map((ex2, ei) => ei !== exIdx ? ex2 : {
                                  ...ex2,
                                  sets: ex2.sets.map((s, si) => si !== setIdx ? s : { ...s, weight_kg: e.target.value })
                                })
                                setLogExercises(updated)
                              }}
                              className="border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                              placeholder="—"
                              min="0"
                              step="0.5"
                            />
                            <button
                              onClick={() => {
                                const updated = logExercises.map((ex2, ei) => ei !== exIdx ? ex2 : {
                                  ...ex2,
                                  sets: ex2.sets.filter((_, si) => si !== setIdx).map((s, si) => ({ ...s, set_number: si + 1 }))
                                })
                                setLogExercises(updated)
                              }}
                              className="text-slate-300 hover:text-red-400 text-xs"
                            >✕</button>
                          </div>
                        ))}
                      </div>
                      <button
                        onClick={() => {
                          const updated = logExercises.map((ex2, ei) => ei !== exIdx ? ex2 : {
                            ...ex2,
                            sets: [...ex2.sets, { set_number: ex2.sets.length + 1, reps: '', weight_kg: '' }]
                          })
                          setLogExercises(updated)
                        }}
                        className="text-xs text-blue-600 hover:underline mt-2"
                      >+ Legg til sett</button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => setLogExercises([...logExercises, { name: '', sets: [{ set_number: 1, reps: '', weight_kg: '' }] }])}
                  className="text-sm text-blue-600 hover:underline mt-3"
                >+ Legg til øvelse</button>
              </div>
              )}
            </div>

            <div className="px-6 py-4 border-t flex gap-3">
              <button
                onClick={saveLoggedWorkout}
                disabled={savingLog || !logTitle.trim()}
                className="flex-1 bg-green-600 text-white py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium"
              >
                {savingLog ? 'Lagrer...' : 'Lagre økt'}
              </button>
              <button
                onClick={() => setShowLogModal(false)}
                className="px-4 py-2 rounded-lg border text-sm hover:bg-slate-50"
              >
                Avbryt
              </button>
            </div>
          </div>
        </div>
      )}

      <DragOverlay>
        {activeWorkout && (
          <div className="bg-white border-2 border-blue-400 rounded-lg p-3 shadow-lg opacity-90 cursor-grabbing">
            <p className="font-medium text-sm text-slate-800">{activeWorkout.title}</p>
            <p className="text-xs text-slate-400">{activeWorkout.is_template ? 'Lager ny kopi' : 'Flyttes'}</p>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}