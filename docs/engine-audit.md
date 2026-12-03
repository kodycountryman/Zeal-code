# Workout engine audit (2026-12-03)

No code was changed. Results come from running the real engine outside the app (thousands of generated workouts across style, split, equipment, level and shuffle) plus reading the code. Items marked *(code)* were found by reading and not reproduced on screen.

## The short version

- **One root bug breaks Strength and Bodybuilding structure.** The engine never labels anything a "secondary" lift, so whole slots in the session templates are never filled.
- **Safety filters are weak.** Injury text, pregnancy and beginner level let through things they should block.
- **Training plans are wrong in three ways.** Weights come out lighter, tapers don't taper, and body-part days aren't body-part days.
- **Equipment selection is partly ignored.** Heavier dumbbells are not recognised.
- **Several styles don't behave like their names** (HIIT formats, Pilates and Mobility splits, Hyrox stations).

## 1. Critical

### 1.1 No "secondary" lifts exist
Any compound that hits a target muscle is labelled "primary" (`workoutEngine.ts`, end of the scoring stage), and the pool is already limited to target muscles. Result: 0 secondary lifts in 1,200 checked exercises. Template slots that ask for a secondary lift are skipped, and leftovers fill the gap by popularity.

Strength, commercial gym, 60 min, 40 shuffles. Share of workouts **missing** the movement:

| Split | Missing |
|---|---|
| Upper | Overhead press **100%**, row **73%**, vertical pull 28% |
| Pull | Row **65%**, vertical pull 35% |
| Legs | Calves **73%**, knee-flexion hamstring work 15% |
| Push | Side delts **63%** |
| Full Body | No vertical pull or row 38%, no chest press 25% (100% with home equipment) |

Bodybuilding Upper is missing a vertical pull 73% of the time (95% at home) and an overhead press 55%.

The same bug means every compound gets main-lift reps (3 to 6 in Strength), main-lift load and rest rules.

### 1.2 Injury, pregnancy and level filters
- **Injury text only works for a few words.** "rotator cuff" filters nothing (bench, overhead press, dips still appear). "back pain" filters almost nothing (deadlift, back squat, Romanian deadlift). "torn ACL" still gives squats and lunges. "shoulder", "bad knee", "herniated disc", "wrist" work. Nothing tells the user when their text matched nothing.
- **Pregnant:** still programs lying flat on the back (hip thrust, glute bridge, dead bug), lying face down (lying leg curl, push-ups, prone raises), Star Jump and Chest-to-Bar Pull-Up. The due date is ignored, so there are no trimester rules.
- **"Disability" and "Chronic Pain" do nothing** *(code)*. The options promise adaptive and low-impact programming, but the engine never reads them.
- **Postpartum:** burpees, box jumps, jump squats and running still appear.
- **Beginners** get Power Clean, Clean & Jerk, Barbell Snatch, Front Squat and Toes-to-Bar.
- **Warm-up, cool-down, core finisher, cardio and swaps** don't apply these filters (warm-up and cool-down tested; the others *(code)*).

### 1.3 Training plans
- **Weights are lighter on plan days.** The plan's intensity number (0.75 to 0.88 in normal weeks) is multiplied onto a weight that was already chosen for the target reps. Example, same lifter: bench 170 lb without a plan, 140 lb in plan week 1, 155 lb in the "intensify" week.
- **Taper and volume changes get cancelled.** The time-filling step adds sets back. A taper (55% volume) averaged 28 sets against 27 in a normal week.
- **"Body Part Split" is broken.** The engine doesn't know "Chest", "Back", "Shoulders" or "Arms", so those days come out as random full-body sessions (the "Arms" day had bench, rows, squats and Romanian deadlifts, with no curls).
- **The rotation restarts every week.** Push/Pull/Legs at 4 days is always Push, Pull, Legs, Push, so Push is trained twice and the others once, forever.
- **Plan days are always built with cardio and recovery on**, so a 60 min slot stores an estimate of 73 min even with Add Cardio off.

### 1.4 Equipment
- **45 lb and 55 to 100 lb dumbbells are not recognised.** Selecting only those gives a bodyweight push day.
- Half rack, landmine, prowler and several machines are also not recognised *(code)*.
- **The Commercial Gym preset has no sled, SkiErg, med/wall balls, battle ropes or jump rope**, so Hyrox and CrossFit lose their signature movements.
- **"No Equipment" warm-ups and cool-downs still use gear** (foam roller, rower, SkiErg, bands, kettlebells, face pulls).
- **Core finisher** doesn't understand the app's equipment names, so it only ever picks bodyweight moves.
- **Cardio add-on** ignores equipment (treadmill, rower, assault bike with No Equipment).

## 2. High: styles

### Strength and Bodybuilding
- Strength isolation and core work is prescribed at 3 to 6 reps (skull crushers 5x6, curls 5x6), including unloaded moves (bodyweight tricep extension 5x6).
- Bodybuilding often supersets the conventional deadlift with pull-ups or rows (51 cases in 162 workouts).
- Deadlift appears on Upper and Pull days in Bodybuilding, because it counts as a lower-back exercise.
- **Bro Split and Arnold Split are just full-body mixes**, one session containing chest, back, legs, shoulders and arms.

### CrossFit
- Chippers prescribe 30 to 50 reps of heavy lifts at full working weight (Front Squat 50 reps at 135 lb).
- The strength block and the WOD often repeat the same lift family (23 of 108), for example Clean & Jerk in both.
- WOD movements sometimes keep their own sets and rest inside the timed block, and "For Time" movements can have different round counts (5,5,5,5,5,2 against 5 rounds).
- EMOM minutes don't always divide by the number of movements (20 min, 6 movements).

### HIIT
- The format (Tabata, EMOM, circuit, intervals) is picked at random and **changes nothing** about reps or rest. "Tabata" can show 3x19 with 90 s rest.
- When the random pick is "emom", the walk-through treats the session as a real EMOM *(code)*.
- Circuit moves have different round counts (5,3,2,2,2,5).
- Push-ups, lunges and squats rest 90 s.
- "Inchworm 400 to 900 m" appears.
- Anything above 30 min gives the same short session (the cap is deliberate; check the app says so).

### Hybrid
- The conditioning circuit lands in the **middle** of the lifting.
- Odd prescriptions such as 3 burpees, or an 80 m ruck.

### Hyrox
- SkiErg, wall balls, burpee broad jumps and sandbag lunges never appeared in the three non-simulation splits, even with all equipment.
- The three splits are the same kind of run-and-bodyweight circuit.
- Simulations ignore equipment, warm-up and cool-down.

### Mobility and Pilates
- **Timed drills show as 2 to 8 seconds** ("Forward Leg Swings 2 x 2s", "Cat-Cow 2 x 5s").
- "Inchworm 700 m".
- Splits barely differ: Classical Mat and "Reformer" share 86% of their moves, the same as two shuffles of one split. Reformer Flow has no reformer moves. Foam Rolling + Stretch has about two foam rolls.
- Pilates caps at 50 min and Mobility at 45, whatever the slider says.

### Low-Impact
- Has no rest rules of its own, so it uses Strength rest (90 s on nearly everything).
- Includes heavy leg press and barbell hip thrusts. "Seated Circuit" is neither seated nor a circuit.

## 3. Medium

- **Rest slider:** the lower half does nothing for most lifts (0, 0.25 and 0.5 all give 1:30 on bench). The timer uses different numbers from the ones shown on the exercise.
- **Variety:** 89 of 267 exercises never appeared in the sweep, including Arnold Press, Machine Chest Press, Dumbbell Fly, most band moves and several rear-delt moves. Popularity scores outweigh the shuffle. The penalty meant to stop near-duplicate picks never fires *(code)*; a separate limit of two per family still applies.
- **Swaps and Add Exercise** search the whole database, ignoring equipment, injury and level *(code)*. A swapped-in exercise gets generic sets and 90 s rest.
- **Saved workouts** reload as 4x10 (or 3x10) with 90 s rest and no weight, including planks and runs.
- **Core finisher** shows "Mountain Climber 2x1" or "3x3" (a calorie value read as reps) and repeats all day.
- **Dislikes and bodyweight are not passed** by some paths: plan day preview, plan workout sheet, and regenerating an edited plan *(code)*.
- **Cool-down text** says "Hold 30-45 seconds each side" for moving drills; warm-up and cool-down repeat the same move in about 3 of 10 no-equipment sessions.

## 4. Database tags to correct
- 10 mobility drills are marked as timed with 2 to 8 seconds.
- Inchworm is tracked by distance; Inchworm to Push-Up, Star Jump, A-Skip, Butt Kicks and Shuttle Run by calories.
- Nordic Hamstring Curl and Chair Step-Up list bodyweight only but need an anchor or a chair.
- 33 warm-up moves need equipment.
- No equipment-free cool-down stretch for side delts, forearms or abductors.
- Fine: no broken substitute links, duplicate names, or missing load values.

## Timing (found earlier, still open)
- Warm-up and cool-down are added on top of the chosen time.
- Ramp-up sets and CrossFit time caps aren't counted properly.
- The HIIT total on the Workout tab misreads "1m 30s" as 1 second *(code)*.

## What works
- 0 crashes and 0 duplicate names in the standard sweep.
- Disliked exercises are never programmed in the main workout.
- Muscle targeting is accurate: picking a muscle gives only that muscle (though sometimes very few exercises).
- Weights scale sensibly with level, sex and logged history outside plans.

## Not checked
Running plans and live runs, weekly-volume nudges, learned preferences, and on-screen behaviour in the simulator.

## Suggested fix order
1. Safety: injury, pregnancy, level (1.2).
2. Secondary-lift bug and required movements per split (1.1).
3. Equipment recognition (1.4).
4. Plans (1.3).
5. Timing and rest (the original Phase 23).
6. Style by style (section 2), then section 3 and the database.
