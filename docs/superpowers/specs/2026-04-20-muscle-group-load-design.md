# Muskelgruppe-belastning — Design spec
**Dato:** 2026-04-20

## Oversikt
Legge til et øvelsebibliotek med faste muskelgruppekoblinger, erstatte fritekst-øvelseinnlegging med valg fra biblioteket, og vise belastning per muskelgruppe under Statistikk-fanen.

---

## 1. Datamodell

### Ny tabell: `muscle_groups`
| Felt | Type | Beskrivelse |
|---|---|---|
| id | uuid (PK) | |
| name | text | Visningsnavn, f.eks. "Quadriceps" |
| name_latin | text (nullable) | Latinsk navn, f.eks. "Rectus femoris m.fl." |
| body_region | text | "legs", "upper_body", "shoulders", "arms", "core" |

### Ny tabell: `exercise_library`
| Felt | Type | Beskrivelse |
|---|---|---|
| id | uuid (PK) | |
| name | text | Øvelsesnavn, f.eks. "Knebøy" |

### Ny tabell: `exercise_muscle_groups` (mange-til-mange)
| Felt | Type | Beskrivelse |
|---|---|---|
| exercise_library_id | uuid (FK → exercise_library) | |
| muscle_group_id | uuid (FK → muscle_groups) | |
| is_primary | boolean | True = primærmuskel, False = sekundærmuskel |

### Endring i eksisterende tabell: `exercises`
- Nytt felt: `exercise_library_id` (uuid FK → exercise_library, **nullable** for å bevare eksisterende data)

---

## 2. Muskelgrupper

### Ben (Underkropp)
| Navn | Latin |
|---|---|
| Quadriceps | Rectus femoris m.fl. |
| Hamstrings | Biceps femoris m.fl. |
| Glutes | Gluteus maximus m.fl. |
| Tibialis | Tibialis anterior |
| Calves | Gastrocnemius/Soleus |

### Overkropp
| Navn | Latin |
|---|---|
| Bryst | Pectoralis |
| Lats | Latissimus Dorsi |
| Øvre rygg/nakke | Trapezius |
| Ryggstrekkerne | Erector Spinae |

### Skuldre
| Navn | Latin |
|---|---|
| Fremre skulder | Anterior Deltoid |
| Side skulder | Lateral Deltoid |
| Bakre skulder | Posterior Deltoid |
| Rotatorcuffen | — |

### Armer
| Navn | Latin |
|---|---|
| Biceps | — |
| Triceps | — |
| Underarmer | — |

### Kjerne
| Navn | Latin |
|---|---|
| Core / Abs | — |

---

## 3. Øvelsebibliotek (seed-data)

Et startbibliotek med vanlige styrkeøvelser med tilhørende muskelkoblinger. Eksempler:

| Øvelse | Primær | Sekundær |
|---|---|---|
| Knebøy | Quadriceps, Glutes | Hamstrings, Ryggstrekkerne |
| Markløft | Glutes, Hamstrings | Ryggstrekkerne, Quadriceps |
| Benkpress | Bryst | Triceps, Fremre skulder |
| Skulderpress | Fremre skulder, Side skulder | Triceps |
| Chins / Pull-up | Lats | Biceps, Bakre skulder |
| Roing | Lats, Øvre rygg/nakke | Biceps, Bakre skulder |
| Bicepscurl | Biceps | Underarmer |
| Triceps pushdown | Triceps | — |
| Leg press | Quadriceps, Glutes | Calves |
| Leg curl | Hamstrings | — |
| Calf raise | Calves | Tibialis |
| Planke | Core / Abs | Ryggstrekkerne |

Biblioteket utvides over tid uten kodeendring.

---

## 4. UI-endringer

### A) Øvelsevalg i treningsøkt (`/dashboard/workouts/[id]`)
- Tekstfeltet "Legg til øvelse" erstattes med et søkbart dropdown.
- Brukeren skriver og får filtrerte forslag fra `exercise_library`.
- Valgt øvelse lagres med `exercise_library_id` i `exercises`-tabellen.
- `name`-feltet populeres automatisk fra bibliotekets navn.

### B) Muskelgruppe-belastning under Statistikk-fanen (`/dashboard/plan`)
- Ny seksjon under eksisterende grafer.
- **Stående stolpediagram** (BarChart fra Recharts): muskelgrupper på X-aksen, belastning på Y-aksen.
- **Toggle 1:** Totalt volum (sett × reps × vekt) / Totale reps
- **Toggle 2:** 7 dager / 30 dager
- Fargekoding etter kroppsregion: ben, overkropp, skuldre, armer, kjerne.

---

## 5. Statistikk-logikk

For valgt tidsvindu:
1. Hent alle `exercises` for brukeren med `exercise_library_id` satt.
2. Join til `sets` for å hente `reps` og `weight_kg`.
3. Join til `exercise_muscle_groups` → `muscle_groups`.
4. Aggreger per muskelgruppe:
   - **Volum:** `SUM(reps × weight_kg)` per muskelgruppe
   - **Reps:** `SUM(reps)` per muskelgruppe
5. Vis kun primærmuskel-koblinger (`is_primary = true`) i grafen for å unngå dobbelttelling.

---

## 6. Hva endres ikke
- Eksisterende treningsøkter med fritekst-øvelser (`exercise_library_id = null`) vises som før, men teller ikke i muskelgruppe-statistikken.
- Ingen endringer i `workouts`, `sets`, eller auth-logikk.
