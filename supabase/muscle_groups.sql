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
  ('Knebøy',           'Quadriceps',      true),
  ('Knebøy',           'Glutes',          true),
  ('Knebøy',           'Hamstrings',      false),
  ('Knebøy',           'Ryggstrekkerne',  false),
  ('Markløft',         'Glutes',          true),
  ('Markløft',         'Hamstrings',      true),
  ('Markløft',         'Ryggstrekkerne',  true),
  ('Markløft',         'Quadriceps',      false),
  ('Benkpress',        'Bryst',           true),
  ('Benkpress',        'Triceps',         false),
  ('Benkpress',        'Fremre skulder',  false),
  ('Skulderpress',     'Fremre skulder',  true),
  ('Skulderpress',     'Side skulder',    true),
  ('Skulderpress',     'Triceps',         false),
  ('Chins / Pull-up',  'Lats',            true),
  ('Chins / Pull-up',  'Biceps',          false),
  ('Chins / Pull-up',  'Bakre skulder',   false),
  ('Roing',            'Lats',            true),
  ('Roing',            'Øvre rygg/nakke', true),
  ('Roing',            'Biceps',          false),
  ('Roing',            'Bakre skulder',   false),
  ('Bicepscurl',       'Biceps',          true),
  ('Bicepscurl',       'Underarmer',      false),
  ('Triceps pushdown', 'Triceps',         true),
  ('Leg press',        'Quadriceps',      true),
  ('Leg press',        'Glutes',          true),
  ('Leg press',        'Calves',          false),
  ('Leg curl',         'Hamstrings',      true),
  ('Calf raise',       'Calves',          true),
  ('Calf raise',       'Tibialis',        false),
  ('Planke',           'Core / Abs',      true),
  ('Planke',           'Ryggstrekkerne',  false),
  ('Romanian deadlift','Hamstrings',      true),
  ('Romanian deadlift','Glutes',          true),
  ('Romanian deadlift','Ryggstrekkerne',  false),
  ('Hip thrust',       'Glutes',          true),
  ('Hip thrust',       'Hamstrings',      false),
  ('Lateral raises',   'Side skulder',    true),
  ('Face pull',        'Bakre skulder',   true),
  ('Face pull',        'Rotatorcuffen',   true),
  ('Face pull',        'Øvre rygg/nakke', false),
  ('Dips',             'Triceps',         true),
  ('Dips',             'Bryst',           false),
  ('Dips',             'Fremre skulder',  false),
  ('Hammer curl',      'Biceps',          true),
  ('Hammer curl',      'Underarmer',      true)
) as links(exercise_name, muscle_name, is_primary)
join exercises_seed e  on e.name  = links.exercise_name
join muscle_groups  mg on mg.name = links.muscle_name;
