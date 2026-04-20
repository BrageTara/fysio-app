# Muskelgruppe-belastning — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Legg til et øvelsebibliotek med faste muskelgruppekoblinger, erstatt fritekst-øvelseinnlegging med søkbart valg fra biblioteket, og vis belastning per muskelgruppe under Statistikk-fanen.

**Architecture:** Tre nye Supabase-tabeller (`muscle_groups`, `exercise_library`, `exercise_muscle_groups`) kobles til eksisterende `exercises`-tabell via `exercise_library_id`. En ny `ExerciseSearch`-komponent erstatter fritekst-input i treningsøkt. Statistikk-fanen i plan/page.tsx får et nytt stolpediagram som aggregerer reps/volum per muskelgruppe.

**Tech Stack:** Next.js 16, Supabase, TypeScript, Recharts (allerede installert), Tailwind CSS

---

## Filstruktur

| Fil | Handling | Ansvar |
|---|---|---|
| `supabase/muscle_groups.sql` | Opprett | SQL for tabeller + seed-data (kjøres i Supabase dashboard) |
| `components/ExerciseSearch.tsx` | Opprett | Søkbart dropdown for øvelsevalg |
| `app/dashboard/workouts/[id]/page.tsx` | Endre | Bruk ExerciseSearch istedenfor fritekst |
| `app/dashboard/plan/page.tsx` | Endre | Legg til muskelgruppe-belastningsgraf under Statistikk-fanen |

---

## Task 1: Opprett databasetabeller i Supabase

**Files:**
- Create: `supabase/muscle_groups.sql`

- [ ] **Steg 1: Opprett SQL-filen**

Lag filen `supabase/muscle_groups.sql` med følgende innhold:

```sql
-- ── 1. Tabeller ──────────────────────────────────────────────────────────────

create table if not exists muscle_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_latin text,
  body_region text not null  -- 'legs', 'upper_body', 'shoulders', 'arms', 'core'
);

create table if not exists exercise_library (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

create table if not exists exercise_muscle_groups (
  exercise_library_id uuid references exercise_library(id) on delete cascade,
  muscle_group_id     uuid references muscle_groups(id) on delete cascade,
  is_primary          boolean not null default true,
  primary key (exercise_library_id, muscle_group_id)
);

-- Legg til kobling til øvelsebibliotek i eksisterende exercises-tabell
alter table exercises
  add column if not exists exercise_library_id uuid references exercise_library(id) on delete set null;

-- ── 2. Seed: Muskelgrupper ────────────────────────────────────────────────────

insert into muscle_groups (name, name_latin, body_region) values
  -- Ben
  ('Quadriceps',       'Rectus femoris m.fl.',        'legs'),
  ('Hamstrings',       'Biceps femoris m.fl.',         'legs'),
  ('Glutes',           'Gluteus maximus m.fl.',        'legs'),
  ('Tibialis',         'Tibialis anterior',            'legs'),
  ('Calves',           'Gastrocnemius/Soleus',         'legs'),
  -- Overkropp
  ('Bryst',            'Pectoralis',                   'upper_body'),
  ('Lats',             'Latissimus Dorsi',             'upper_body'),
  ('Øvre rygg/nakke',  'Trapezius',                    'upper_body'),
  ('Ryggstrekkerne',   'Erector Spinae',               'upper_body'),
  -- Skuldre
  ('Fremre skulder',   'Anterior Deltoid',             'shoulders'),
  ('Side skulder',     'Lateral Deltoid',              'shoulders'),
  ('Bakre skulder',    'Posterior Deltoid',            'shoulders'),
  ('Rotatorcuffen',    null,                           'shoulders'),
  -- Armer
  ('Biceps',           null,                           'arms'),
  ('Triceps',          null,                           'arms'),
  ('Underarmer',       null,                           'arms'),
  -- Kjerne
  ('Core / Abs',       null,                           'core');

-- ── 3. Seed: Øvelsebibliotek ─────────────────────────────────────────────────

-- Hjelpefunksjon for å hente muskelgruppe-id etter navn
-- (brukes kun under seed, ikke i appkode)

with exercises_seed as (
  insert into exercise_library (name) values
    ('Knebøy'),
    ('Markløft'),
    ('Benkpress'),
    ('Skulderpress'),
    ('Chins / Pull-up'),
    ('Roing'),
    ('Bicepscurl'),
    ('Triceps pushdown'),
    ('Leg press'),
    ('Leg curl'),
    ('Calf raise'),
    ('Planke'),
    ('Romanian deadlift'),
    ('Hip thrust'),
    ('Lateral raises'),
    ('Face pull'),
    ('Dips'),
    ('Hammer curl')
  returning id, name
)
insert into exercise_muscle_groups (exercise_library_id, muscle_group_id, is_primary)
select e.id, mg.id, links.is_primary
from (values
  -- Knebøy
  ('Knebøy',           'Quadriceps',      true),
  ('Knebøy',           'Glutes',          true),
  ('Knebøy',           'Hamstrings',      false),
  ('Knebøy',           'Ryggstrekkerne',  false),
  -- Markløft
  ('Markløft',         'Glutes',          true),
  ('Markløft',         'Hamstrings',      true),
  ('Markløft',         'Ryggstrekkerne',  true),
  ('Markløft',         'Quadriceps',      false),
  -- Benkpress
  ('Benkpress',        'Bryst',           true),
  ('Benkpress',        'Triceps',         false),
  ('Benkpress',        'Fremre skulder',  false),
  -- Skulderpress
  ('Skulderpress',     'Fremre skulder',  true),
  ('Skulderpress',     'Side skulder',    true),
  ('Skulderpress',     'Triceps',         false),
  -- Chins / Pull-up
  ('Chins / Pull-up',  'Lats',            true),
  ('Chins / Pull-up',  'Biceps',          false),
  ('Chins / Pull-up',  'Bakre skulder',   false),
  -- Roing
  ('Roing',            'Lats',            true),
  ('Roing',            'Øvre rygg/nakke', true),
  ('Roing',            'Biceps',          false),
  ('Roing',            'Bakre skulder',   false),
  -- Bicepscurl
  ('Bicepscurl',       'Biceps',          true),
  ('Bicepscurl',       'Underarmer',      false),
  -- Triceps pushdown
  ('Triceps pushdown', 'Triceps',         true),
  -- Leg press
  ('Leg press',        'Quadriceps',      true),
  ('Leg press',        'Glutes',          true),
  ('Leg press',        'Calves',          false),
  -- Leg curl
  ('Leg curl',         'Hamstrings',      true),
  -- Calf raise
  ('Calf raise',       'Calves',          true),
  ('Calf raise',       'Tibialis',        false),
  -- Planke
  ('Planke',           'Core / Abs',      true),
  ('Planke',           'Ryggstrekkerne',  false),
  -- Romanian deadlift
  ('Romanian deadlift','Hamstrings',      true),
  ('Romanian deadlift','Glutes',          true),
  ('Romanian deadlift','Ryggstrekkerne',  false),
  -- Hip thrust
  ('Hip thrust',       'Glutes',          true),
  ('Hip thrust',       'Hamstrings',      false),
  -- Lateral raises
  ('Lateral raises',   'Side skulder',    true),
  -- Face pull
  ('Face pull',        'Bakre skulder',   true),
  ('Face pull',        'Rotatorcuffen',   true),
  ('Face pull',        'Øvre rygg/nakke', false),
  -- Dips
  ('Dips',             'Triceps',         true),
  ('Dips',             'Bryst',           false),
  ('Dips',             'Fremre skulder',  false),
  -- Hammer curl
  ('Hammer curl',      'Biceps',          true),
  ('Hammer curl',      'Underarmer',      true)
) as links(exercise_name, muscle_name, is_primary)
join exercises_seed e  on e.name  = links.exercise_name
join muscle_groups  mg on mg.name = links.muscle_name;
```

- [ ] **Steg 2: Kjør SQL i Supabase dashboard**

1. Åpne [app.supabase.com](https://app.supabase.com) → ditt prosjekt → **SQL Editor**
2. Lim inn innholdet fra `supabase/muscle_groups.sql`
3. Klikk **Run**
4. Forventet resultat: ingen feilmeldinger, tabellene vises i **Table Editor**

- [ ] **Steg 3: Verifiser i Table Editor**

Sjekk at disse tabellene finnes med data:
- `muscle_groups` — 17 rader
- `exercise_library` — 18 rader
- `exercise_muscle_groups` — ~50 rader
- `exercises` — har nå kolonnen `exercise_library_id`

- [ ] **Steg 4: Commit SQL-filen**

```bash
git add supabase/muscle_groups.sql
git commit -m "feat: add muscle groups and exercise library SQL"
```

---

## Task 2: ExerciseSearch-komponent

**Files:**
- Create: `components/ExerciseSearch.tsx`

- [ ] **Steg 1: Opprett komponenten**

Lag filen `components/ExerciseSearch.tsx`:

```tsx
'use client'

import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'

type ExerciseOption = {
  id: string
  name: string
}

type Props = {
  onSelect: (exercise: ExerciseOption) => void
  placeholder?: string
}

export default function ExerciseSearch({ onSelect, placeholder = 'Søk etter øvelse...' }: Props) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<ExerciseOption[]>([])
  const [open, setOpen] = useState(false)
  const supabase = createClient()
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (query.length < 1) {
      setOptions([])
      setOpen(false)
      return
    }

    const timeout = setTimeout(async () => {
      const { data } = await supabase
        .from('exercise_library')
        .select('id, name')
        .ilike('name', `%${query}%`)
        .order('name')
        .limit(10)

      setOptions(data ?? [])
      setOpen(true)
    }, 150)

    return () => clearTimeout(timeout)
  }, [query])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function handleSelect(exercise: ExerciseOption) {
    onSelect(exercise)
    setQuery('')
    setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative flex-1">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && options.length > 0) handleSelect(options[0])
        }}
        className="w-full border rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
        placeholder={placeholder}
      />
      {open && options.length > 0 && (
        <ul className="absolute z-10 left-0 right-0 bg-white border rounded-lg shadow-md mt-1 max-h-48 overflow-y-auto">
          {options.map((opt) => (
            <li
              key={opt.id}
              onMouseDown={() => handleSelect(opt)}
              className="px-3 py-2 hover:bg-blue-50 cursor-pointer text-sm"
            >
              {opt.name}
            </li>
          ))}
        </ul>
      )}
      {open && options.length === 0 && query.length > 0 && (
        <div className="absolute z-10 left-0 right-0 bg-white border rounded-lg shadow-md mt-1 px-3 py-2 text-sm text-gray-400">
          Ingen øvelser funnet
        </div>
      )}
    </div>
  )
}
```

- [ ] **Steg 2: Start dev-server og test komponenten manuelt**

```bash
npm run dev
```

Gå til en treningsøkt på `http://localhost:3000/dashboard/workouts/<id>` — komponenten er ikke i bruk ennå, men sjekk at appen kompilerer uten feil.

- [ ] **Steg 3: Commit**

```bash
git add components/ExerciseSearch.tsx
git commit -m "feat: add ExerciseSearch component"
```

---

## Task 3: Koble ExerciseSearch inn i treningsøkt-siden

**Files:**
- Modify: `app/dashboard/workouts/[id]/page.tsx`

- [ ] **Steg 1: Oppdater Exercise-typen og addExercise-funksjonen**

Øverst i filen, legg til `exercise_library_id` i `Exercise`-typen:

```tsx
type Exercise = {
  id: string
  name: string
  order_index: number
  notes: string | null
  exercise_library_id: string | null   // ← legg til denne
  sets: Set[]
}
```

Erstatt `addExercise`-funksjonen med:

```tsx
async function addExercise(selected: { id: string; name: string }) {
  const { data } = await supabase
    .from('exercises')
    .insert({
      workout_id: id,
      name: selected.name,
      exercise_library_id: selected.id,
      order_index: exercises.length,
    })
    .select()
    .single()

  if (data) {
    setExercises([...exercises, { ...data, sets: [] }])
  }
}
```

- [ ] **Steg 2: Erstatt fritekst-input med ExerciseSearch**

Legg til import øverst i filen:

```tsx
import ExerciseSearch from '@/components/ExerciseSearch'
```

Finn seksjonen "Legg til øvelse" nederst i return-blokken og erstatt:

```tsx
{/* Add exercise */}
<div className="mt-4 bg-white rounded-lg shadow-sm border p-4">
  <h2 className="font-semibold mb-3">Legg til øvelse</h2>
  <div className="flex gap-2">
    <ExerciseSearch
      onSelect={addExercise}
      placeholder="Søk etter øvelse, f.eks. Knebøy..."
    />
  </div>
</div>
```

Slett den gamle `newExerciseName`-staten og tilhørende kode siden den ikke lenger brukes:
- Fjern: `const [newExerciseName, setNewExerciseName] = useState('')`

- [ ] **Steg 3: Test manuelt i browser**

1. Gå til `http://localhost:3000/dashboard/workouts/<id>`
2. Skriv "kne" i søkefeltet — forvent at "Knebøy" dukker opp
3. Velg "Knebøy" — forvent at øvelsen legges til i listen
4. Sjekk i Supabase Table Editor at `exercises`-raden har `exercise_library_id` satt

- [ ] **Steg 4: Commit**

```bash
git add app/dashboard/workouts/[id]/page.tsx
git commit -m "feat: replace free text exercise input with ExerciseSearch"
```

---

## Task 4: Muskelgruppe-belastningsgraf i Statistikk-fanen

**Files:**
- Modify: `app/dashboard/plan/page.tsx`

Dette er den største endringen. Vi legger til ny state, en fetch-funksjon og et nytt grafkort under eksisterende grafer i Statistikk-fanen (`tab === 'dagbok'`).

- [ ] **Steg 1: Legg til typer og state**

Finn der de andre typene er definert øverst i filen (rundt linje 20-52). Legg til:

```tsx
type MuscleLoad = {
  muscle: string
  body_region: string
  value: number  // reps eller volum avhengig av valgt modus
}
```

Finn der de andre useState-kallene er (rundt linje 36-40). Legg til:

```tsx
const [muscleLoad, setMuscleLoad] = useState<MuscleLoad[]>([])
const [muscleMetric, setMuscleMetric] = useState<'reps' | 'volume'>('reps')
const [muscleDays, setMuscleDays] = useState<7 | 30>(30)
```

- [ ] **Steg 2: Legg til fetch-funksjon**

Legg til denne funksjonen etter `fetchDailyStats` (rundt linje 462):

```tsx
async function fetchMuscleLoad(days: 7 | 30, metric: 'reps' | 'volume') {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const fromDate = new Date()
  fromDate.setDate(fromDate.getDate() - days)
  const fromStr = fromDate.toISOString().split('T')[0]

  // Hent alle sets med exercise_library_id for brukeren i tidsvinduet
  const { data: setsData } = await supabase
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

  if (!setsData || setsData.length === 0) {
    setMuscleLoad([])
    return
  }

  // Hent exercise_library_id → primære muskelgrupper
  const exerciseIds = [...new Set(
    setsData.map((s: any) => s.exercises.exercise_library_id).filter(Boolean)
  )]

  const { data: muscleData } = await supabase
    .from('exercise_muscle_groups')
    .select('exercise_library_id, muscle_groups(name, body_region)')
    .in('exercise_library_id', exerciseIds)
    .eq('is_primary', true)

  if (!muscleData) {
    setMuscleLoad([])
    return
  }

  // Bygg opp map: exercise_library_id → [{ name, body_region }]
  const exerciseToMuscles: Record<string, { name: string; body_region: string }[]> = {}
  for (const row of muscleData as any[]) {
    const eid = row.exercise_library_id
    if (!exerciseToMuscles[eid]) exerciseToMuscles[eid] = []
    exerciseToMuscles[eid].push(row.muscle_groups)
  }

  // Aggreger belastning per muskelgruppe
  const totals: Record<string, { body_region: string; value: number }> = {}
  for (const s of setsData as any[]) {
    const eid = s.exercises.exercise_library_id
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
```

- [ ] **Steg 3: Kall fetch-funksjonen**

Finn `useEffect` som kaller `fetchPlan`, `fetchCompletedWorkouts`, `fetchDailyStats` (rundt linje 452). Legg til kall:

```tsx
useEffect(() => {
  fetchPlan()
  fetchCompletedWorkouts()
  fetchDailyStats()
  fetchMuscleLoad(muscleDays, muscleMetric)
}, [])
```

Legg også til en egen `useEffect` som re-fetcher når toggles endres:

```tsx
useEffect(() => {
  fetchMuscleLoad(muscleDays, muscleMetric)
}, [muscleDays, muscleMetric])
```

- [ ] **Steg 4: Legg til fargekart for kroppsregioner**

Legg til denne konstanten rett etter importene, utenfor komponenten:

```tsx
const REGION_COLORS: Record<string, string> = {
  legs:       '#6366f1',
  upper_body: '#3b82f6',
  shoulders:  '#8b5cf6',
  arms:       '#ec4899',
  core:       '#f59e0b',
}
```

- [ ] **Steg 5: Legg til grafkortet i Statistikk-fanen**

Finn seksjonen `{tab === 'dagbok' && (` og legg til dette kortet etter de eksisterende grafkortene (etter søvn-grafen og treningsvolumsgrafen):

```tsx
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
        <Bar
          dataKey="value"
          radius={[3, 3, 0, 0]}
          fill="#6366f1"
        >
          {muscleLoad.map((entry, index) => (
            <rect
              key={`cell-${index}`}
              fill={REGION_COLORS[entry.body_region] ?? '#94a3b8'}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )}

  {/* Legend */}
  <div className="flex flex-wrap gap-3 mt-3 justify-center">
    {Object.entries(REGION_COLORS).map(([region, color]) => (
      <div key={region} className="flex items-center gap-1 text-xs text-slate-500">
        <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: color }} />
        {{ legs: 'Ben', upper_body: 'Overkropp', shoulders: 'Skuldre', arms: 'Armer', core: 'Kjerne' }[region]}
      </div>
    ))}
  </div>
</div>
```

- [ ] **Steg 6: Rett opp Bar-fargekoding med Cell**

Recharts bruker `Cell` for per-bar farger. Legg til `Cell` i importen fra recharts øverst i filen:

```tsx
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, BarChart, Bar, ComposedChart, Cell,
} from 'recharts'
```

Erstatt `<Bar>`-blokken med korrekt `Cell`-bruk:

```tsx
<Bar dataKey="value" radius={[3, 3, 0, 0]}>
  {muscleLoad.map((entry, index) => (
    <Cell
      key={`cell-${index}`}
      fill={REGION_COLORS[entry.body_region] ?? '#94a3b8'}
    />
  ))}
</Bar>
```

- [ ] **Steg 7: Test manuelt i browser**

1. Gå til `http://localhost:3000/dashboard/plan`
2. Klikk fanen **Statistikk**
3. Uten øvelser fra biblioteket: forvent tom tilstand med forklaringstekst
4. Logg en treningsøkt med f.eks. Knebøy og noen sett med reps + vekt
5. Gå tilbake til Statistikk → forvent stolpediagram med Quadriceps og Glutes
6. Toggle mellom Reps / Volum og 7d / 30d — forvent at grafen oppdateres

- [ ] **Steg 8: Commit**

```bash
git add app/dashboard/plan/page.tsx
git commit -m "feat: add muscle group load chart to stats tab"
```

---

## Ferdig

Alle fire tasks fullført gir:
- Øvelsebibliotek med 18 øvelser og 17 muskelgrupper i Supabase
- Søkbart øvelsevalg i treningsøkt
- Muskelgruppe-belastningsgraf under Statistikk med reps/volum-toggle og 7/30-dagers tidsvindu
