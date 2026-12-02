# Zeal+ Roadmap (single source of truth)

Written 2026-11-30 after v1.2 (build 39) went to TestFlight. Everything below was found by auditing the app, not guessed.

## Rules so we don't drift

1. **One phase is ACTIVE at a time.** The status line under each heading says `ACTIVE`, `NEXT`, `LATER` or `DONE`.
2. **No out-of-phase work.** If something new turns up, it goes in the *Parking lot* at the bottom with a one-line note. It is not built until the owner promotes it into a phase.
3. **Each phase has a "Done when" list.** A phase is finished only when every line is true and shown (test output or screenshot). Finished work is reported against that list, and the owner signs off before the next phase starts.
4. **Scope stays fixed.** A task does what its line says. If fixing it uncovers more, add it to the parking lot (or to a later phase) instead of widening the task.
5. **Engine changes must keep `npm run audit:generation` clean** (no crashes, no data errors, timing mismatches no worse than the last recorded number). Weight and load logic needs unit tests.
6. **Commit checkpoint between phases.** When the owner says "start a new wave", the finished phase is committed first (automatically, after typecheck and `npm run check:release`), then the new phase begins. Otherwise commits happen only when the owner asks. There are 200+ uncommitted files right now, so the first commit will be large.
7. **Dev flags stay safe:** `TEST_ACCOUNT_SWITCH` is `false` and `DEV_FORCE_PRO` is `null` whenever a phase ends (`npm run check:release`).
8. **Update this file** when a phase finishes (tick the boxes, record the audit numbers, change the status lines).

Current audit baseline (deterministic since Phase 1: the sweep pins the date and the random seed): 972 runs, 0 crashes, 0 duplicate names, 0 database errors, 33 timing mismatches. Run `npm run audit:generation` (database check, then the sweep).

---

## Phase 1: Data and engine correctness
Status: **DONE** (signed off and committed 2026-12-01)

Goal: the exercise database and generator are internally correct before anything is built on them.

- [x] Sled Push and Sled Pull tracked in distance (meters), with sensible ranges and pace
- [x] Wall Sit tracked in seconds; scan every other hold or isometric still tracked in reps
- [x] Fix the 10 `substitutes` ids that point at exercises that don't exist; give the 3 exercises with none a substitute
- [x] Hip abduction and adduction muscle mapping finished
- [x] Add a database integrity check to `scripts/audit/sweep.js` (substitutes exist, tracking metric vs rep range makes sense, required fields present) so these can't return
- [x] Remaining timing misses: 20-min Pilates and Mobility fixed; Hybrid 75-90 min improved (see parking lot for what's left)
- [x] Small note in the UI that Hyrox Half/Full Simulation ignore the duration slider

Not in scope: new exercises, new content, UI redesigns.
Done when: the integrity check passes with 0 errors; the sweep shows 0 crashes and fewer timing mismatches than the baseline; Sled and Wall Sit generate with correct units (shown in a sample workout).

## Phase 2: Suggested weight overhaul
Status: **DONE** (signed off and committed 2026-12-01)

Goal: the weight suggested for each exercise is close to what the user can actually do for the target reps, finishing at or near failure.

What the audit found (2026-11-30): two calculators (engine `stage5` and `getSuggestedWeight` in `WorkoutTrackingContext`); the user-facing one uses all-time best 1RM, adds +10/5/2.5 lb on top of the failure weight, has no reps-in-reserve target, ignores style, uses bodyweight almost never, gives every set the same weight, and ignores whether last session was easy or missed.

- [x] One shared calculator (pure functions, no UI) used by both the engine and the context
- [x] Inputs: recent history (last ~6 weeks, recent sessions weighted more), target reps, style, role (main lift vs accessory), equipment, sex, level, bodyweight
- [x] Target reps in reserve by style and role (for example main lifts 1-2, isolation 0-1; Strength heavier and lower-rep than Bodybuilding)
- [x] Progression from performance: add weight only if every rep was hit with reps left; hold if it was close; drop about 5% after a miss
- [x] Better first-time weights from bodyweight and strength standards (use the unused `multiplier` field in the load table) instead of a fixed table
- [x] Ramp: heavy main lifts (Strength, 4+ sets) open with a set at 90% of the working weight
- [x] Quick "too light / just right / too heavy" check after the first set of a weighted exercise (once per exercise); light adds 5%, heavy takes off 7% on the remaining sets (not yet seen on screen: Phase 3)
- [x] Unit tests covering: new user, returning user, long layoff, high-rep sets, missed reps, dumbbells vs barbells, each style

Not in scope: changing rep targets, rest times, exercise selection.
Done when: the unit tests pass; a table of sample users (new, intermediate, returning) shows suggested weights that land within about 1-3 reps of failure; the two old calculators are gone or call the shared one; audit baseline unchanged.

Calibration 2 (2026-12-01, owner feedback): strength now follows bodyweight^0.7 (anchored at 160 lb men / 135 lb women) so heavier people aren't suggested straight-line heavier loads; dumbbell bench and incline dumbbell bench tables raised 20%; dumbbells round to real rack sizes (2.5 lb to 25 lb, then 5 lb). 22 load tests.

Calibration (2026-12-01, owner feedback): first-time weights were about 1.5x too light, so `STANDARDS_SCALE = 1.5` now scales the load table. A 160 lb intermediate man starts at 155 lb for 6 Strength reps on the bench (he actually lifts 165 for 5-7); an advanced 160 lb man starts at 215.

Notes: the context keeps one last-resort bodyweight guess (for custom exercises with no table weight); everything else calls `services/loadSuggestion.ts`. Barbell lifts never go below the empty bar (45 lb). The audit now runs `npm run audit:generation` = database check, 17 load tests, then the sweep (baseline unchanged at 33 timing mismatches).

## Phase 3: Verify what was never seen
Status: **DONE** (signed off and committed 2026-12-01; two items confirmed in code only, photo resize needs the 1.2 build)

Goal: everything built in v1.2 and after has been seen working, or fixed.

- [x] Advent medal celebration and the profile medal shelf (seen: Gold Wreath celebration, finale banner, Christmas medals shelf)
- [~] Start Run uses the challenge distance as its target (code at `run.tsx` 350 confirmed; not run live because the fake date was in the finale, not the active window)
- [~] "Start Plan Run" label and the run-type menu on plan days (run-type menu and "Start Run" seen on a rest day; "Start Plan Run" confirmed in code only, the test plan has no run today)
- [x] Smart Auto "Recommended today" hint in the Modify drawer (seen earlier in this phase)
- [x] Avatar and title no longer vanish after closing a sheet (seen after closing the profile sheet)
- [ ] Profile photo resize (needs the 1.2 build; native module, cannot be tested in this sim build)
- [x] New suggested weights shown correctly on the workout screen, including the ramp set and the "How did that set feel?" check (seen earlier in this phase)
- [x] Training Score screens that might still read the old lifetime score (none display it; remaining `ctx.trainingScore` uses are writers, removal is Phase 4)

Not in scope: new features.
Done when: each item has a screenshot or a fix plus a screenshot; anything broken is fixed in this phase.

## Phase 4: Cleanup
Status: **DONE** (signed off and committed 2026-12-01)

- [x] Three TypeScript errors fixed: `run.tsx` cast (the plan's run types and the app's differ; the `.some` check guards it), and the unsupported `activeOffsetX` and `failOffsetY` props removed from `MealEntryRow` and `SwipeableExerciseRow` (the installed Swipeable ignored them, so behavior is unchanged)
- [x] Old lifetime `ctx.trainingScore` removed: state, persistence, all writers, and the seed data. The per-session score on each log stays
- [x] Zeal Tip capped at one per 24 hours (remembered between launches); it used to show on every launch from the 2nd open
- [x] `style_popularity` reviewed: all 267 exercises have values in a sensible range and the top picks per style look right (Squat, Deadlift, Bench for Strength; Lateral Raise, Incline DB Press for Bodybuilding). No change; data-driven version stays in the Parking lot
- [x] Dead code: 8 unused files deleted (about 2,500 lines: AppWalkthrough, PanDownHandle, PaywallModal_Legacy, PlusSpotlight, PostWorkoutFlow, WorkoutWalkthrough, useDrawerSizing, engineBridge). `SeventyFiveHardProgressDrawer` is unreferenced but belongs to the live 75 Hard feature, so it stayed

Result: `npx tsc --noEmit` shows 0 errors; audit: database 0 errors, 23 load tests pass, 972 runs ok; `check:release` passes.

## Phase 5: Release 1.2.1
Status: **WAITING** (1.2.1 build submitted from commit e2384d6; device checklist still to tick)

- [ ] Commit checkpoint (owner approves)
- [ ] `npm run check:release` passes
- [ ] EAS iOS production build, then TestFlight
- [ ] TestFlight regression checklist: workout generation, Auto split, No Equipment, weights, Run tab, Advent, exercise page, Training Score

Done when: the build is processed in TestFlight and the checklist is ticked on a real device.

## Phase 6: Content and media (v1.3)
Status: **DONE** (owner approved how-to samples 2026-12-01; art production continues from the worksheet, no build yet)

- [x] How-to steps for every exercise: 267 of 267 written (2026-12-01) in batches: chest 11 (owner approved with screenshot), quads 31, then glutes/hamstrings/calves/hips (47), back/core/obliques (47), arms/shoulders/traps (39). Chest approved; the rest await owner spot-check
- [x] Add-to-workout from the exercise catalog (2026-12-01): the catalog's exercise page has an "Add to today's workout" button when today's workout exists and no session is live; seen working with a screenshot (Workout tab went from 6 to 7 exercises)
- [~] Media: MuscleWiki's API terms read in full 2026-12-01: no downloading or storing media, no re-encoding or altering, branding must stay, attribution line required in our Terms, no AI training; so it can only be streamed live through their API (paid plans). Decision still open with the owner
  - **DECIDED 2026-12-01 (owner): Option A, original art.** ChatGPT draws 3 frames per exercise (start, middle, end) from our own how-to text, so we own the result. Applies to new art; never restyle ExerciseDB or MuscleWiki frames. Worksheet: `docs/gif-cleanup-worksheet.md`. Existing 168 ExerciseDB GIFs: KEEP FOR NOW (owner, 2026-12-01), swap exercise by exercise as new art is approved. Look: ask ChatGPT for 1-2 "3D model styles", lock one with an anchor image and style card so the figure never drifts (worksheet Step 0)
- [~] Confirm where the current GIFs came from and that they can be used. FOUND 2026-12-01: they are ExerciseDB animations; ExerciseDB's terms forbid storing or re-hosting them and forbid derivatives, and we host them in our own Supabase bucket. Needs an owner decision (see `docs/gif-cleanup-worksheet.md`)

Done when: every exercise has hand-written steps; the media decision is made and recorded here (decision made: original art; the art itself is produced from the worksheet).

---

## Phase 7: Advent Start Run
Status: **DONE** (committed) (promoted by the owner 2026-12-01)

- [x] The Advent card's "Today" box gets a **Start Run · N mi** button that opens the Run start screen (seen on simulator 2026-12-01)
- [x] The Run start screen shows an "Advent Run target · N mi" pill (Christmas styled) and the run starts with that target (the target feeds the run's halfway/pace audio cues; the live run screen itself does not display it)
- [x] Verified on the simulator with screenshots (card button, start screen with pill, a started run; test run discarded)

Done when: tapping the Advent card, then Start Run, lands on the Run start screen with today's distance shown and set as the target, and a started run carries it.

---

## Phase 8: Close out Phase 6 (no build)
Status: **DONE** (chosen by the owner 2026-12-01; TestFlight build deliberately skipped for now)

- [x] Owner spot-check of the how-to steps: Olympic lifts and Pilates samples approved
- [x] Phase 6 marked DONE in this file (media art itself is produced separately from the worksheet)

Done when: the owner approves the sampled how-to steps and Phase 6 is closed. No new build is made in this phase.

---

## Phase 9: Advent Run Christmas wrap
Status: **DONE** (owner signed off 2026-12-01) (owner answers 2026-12-01)

Rules from the owner: whole flow (start, live, Run Complete), shown **only when the run is started from the Advent banner or drawer** (other runs look normal and still count toward the challenge). Subtle effects.

- [x] Start screen (revised after owner feedback "too messy"): calm. Festive only inside the Advent banner; no tint, lights, snow or pill; Start button stays orange and reads "Start Run · 3.1 mi" on Advent runs; This Week, Run Plan and Last Run merged into one iOS-style grouped list (seen)
- [x] Live run (revised after owner feedback): frosted winter-glass stat cards over a navy night sky with gentle snow, frosted frame on the map, door progress inside the Distance card (no separate door card); controls unchanged (seen)
- [x] Run Complete: festive card showing the door result and progress toward 100 mi (seen in the "not yet" state; the "Door opened!" state is code-only, a 0 mi test run can't open it)
- [x] Normal runs unchanged (orange button, no pill, no tint; seen). The target pill now only shows on Advent-started runs

Done when: starting from the Advent drawer gives the wrapped flow end to end, starting from the normal Start Run button looks exactly as before.

---

## Phase 10: Plan medals
Status: **DONE (owner approved, committed with the 1.2.2 TestFlight build)**

Owner decisions 2026-12-01:
- Medals for **finishing a workout plan** and **finishing a run plan**. PR medals dropped (can return via the Parking lot).
- **Tiers by completion percentage** when the plan is finished: Bronze 70%, Silver 85%, Gold 100% of planned days done.
- A plan counts as finished when the **user ends it as complete**. (The app has no "finish plan" action today; one must be added to the plan screens.)
- Shown in: a **full-screen celebration** when earned, a **profile medal shelf**, and the **plan finish screen**.
- **Shareable card**, free for everyone (not Pro-gated).
- **Past history awarded once**, quietly, on first launch after the update (no celebration spam).
- Same visual family as the Advent medals (reuse `AdventMedal` art and the celebration pattern).

- Below 70% done when ended: **no medal**, a friendly message ("Plan ended. Finish 70% next time to earn Bronze.").
- Finishing: a **"Finish plan" button** in the plan screen, plus an **automatic prompt** when the last planned day is completed.
- The tier is **locked at the moment Finish is tapped** (completion % at that time); no later upgrades.

Built 2026-12-01 (what was seen on the simulator: Run Plan screen with Finish Plan button, confirm dialog with tier, full-screen Silver celebration, medal on the profile shelf):
- [x] `services/planMedals.ts` (tiers, progress rules, store), `components/medals/` (art, celebration host, finish hook), Finish Plan button on the Run Plan and Workout Plan screens, "Plan medals" shelf on the Athlete Profile, last-day "Finish plan?" prompt, Share (text share sheet)
- Not seen on screen: the Workout Plan screen's button, the under-70% message, the last-day prompt (code only). Dev flag `PLAN_MEDAL_FAKE_PCT` lets the flow be tested.
- Past history: nothing to award; ended plans were never stored, so only plans finished from now on earn medals.
- Share is a text share, not an image card yet.

Done when: finishing a plan (workout and run) from the app shows the celebration with the right tier, the medal appears on the profile shelf and finish screen, a share card works, and past plans are awarded once. Screenshots of each.

---

## Phase 11: Partner workouts, medal share card, finishing touches
Status: **BUILT 2026-12-01, awaiting owner sign-off, a TestFlight build, and the device checklist (11d)**

Owner decisions: partner = quick profile only (name, sex, level, bodyweight; no learning, no own score); one shared set with two rest timers; turned on inside the Modify drawer; several saved partners, pick per workout. Medal card = poster on a tinted gradient, showing plan name + tier, days done and percent, Zeal+ wordmark.

**11a-0. Change Workout drawer rebuild (first, partner row goes into it)**
Owner decisions 2026-12-01: iOS-native grouped list; each setting is one row showing its value, tap to expand inline; Style opens a checkmark list (colored dot per style, lock on Pro); bottom pinned "Update Workout" button (header keeps only a close button); Partner is its own group near the bottom.
- [x] Rebuild `components/drawers/ModifyWorkoutDrawer.tsx` with GroupedSection / ExpandRow / OptionRow (no ALL-CAPS labels, no chip clouds); Duration and Rest as slider rows with the value on the right
- [x] Groups: Workout (Duration, Style, Split), Focus (Muscles, Equipment), Add-ons (warm-up, cool-down, recovery, cardio, core finisher), Partner (Training with, added in the next step)
- [x] Memory: when not on a plan, the drawer's choices (style, split, duration, rest, muscles, equipment, add-ons) stick across Shuffle, a new workout, closing the app and the next day, until the owner changes them. Today `lastModifyState` exists in AppContext; confirm it survives restart and Shuffle, and fix any gap
- [x] On a plan, plan settings still win (unchanged behavior)
- [x] Seen on simulator: new drawer, change style, Update Workout, Shuffle, relaunch app, settings still there

Built 2026-12-01: grouped list, checkmark style list, pinned "Update Workout" button (new `pinnedFooter` on BaseDrawer; native sheet only, other sheets show it after the content). Memory: the saved choices no longer expire at midnight; with no plan they apply every day (Update, Shuffle, new workout, relaunch); with a plan they only win on the day set. Seen: drawer, style list, Update Workout, Shuffle keeps Bodybuilding. Not seen: relaunch persistence, next-day behavior (code-only).

**11a. Partner workouts (in person, one phone)**
- [x] Partner store: several profiles saved on the phone (name, sex, level, bodyweight); last used pre-selected
- [x] Modify drawer: "Training with" row; pick a partner, add or edit one in a small native sheet
- [x] Workout screen: with a partner on, each set shows a second line for them with their own suggested weight (same shared calculator, using their profile and standards), editable
- [x] One shared set: tapping done logs both; two rest timers start together, each labeled; next set unlocks when both finish or you skip
- [x] Session summary and workout log record "with Name"; their sets are not saved to history
- [x] Partner off: workout screen identical to today (no extra taps or clutter)
- [x] Seen on the simulator: add partner, start workout, shared set, two timers, finish

Built 2026-12-01 (not yet signed off): `services/partners.ts` (store + weight helper), `components/drawers/PartnerDrawer.tsx`, `components/PartnerSetLine.tsx`, `components/PartnerRestPill.tsx`; wired into the Change Workout drawer, the one-exercise-at-a-time workout screen (WalkthroughMode) and the list view, and the finished log (`partnerName`).
How it works: partner weight = your suggested weight scaled by the ratio of the two people's strength on paper (sex, level, bodyweight; same numbers as the generator), rounded to a real weight, min 45 lb for barbell lifts; tap - / + to change it. Logging a set starts the partner's timer for the same rest; +15s adds time, Ready skips it.
Seen on simulator: add partner, select, Update Workout, Start Workout, partner line under the tiles, Log Set, both timers, next set's partner weight. Not seen: list view partner line, finishing a workout with a partner ("with Name" in the saved log is recorded but not shown anywhere yet), remove/edit partner.
Differences from the plan: the next set is not locked until both finish (the partner pill just shows resting / ready); a partner's own sets are not saved to any history.

**11b. Medal share card**
- [x] Poster image rendered from the medal (portrait, tinted gradient in the medal's own color: ribbon by plan type, tier metal, festive for Advent), plan name + tier, "22 of 24 days · 92%", small Zeal+ wordmark
- [x] Share sheet sends the image (text kept as the caption)
- [x] Seen on screen: Gold poster captured and shared (1080x1440 PNG). Bronze, Silver and the Advent medal poster use the same card with their own colors and are code-only

**11c. Finishing touches**
- [x] Training Score "what moves it" sheet: it already exists behind the (i) button on the Home score card; check it on a device and polish any rough spots
- [x] Advent runs: the Run Complete stat cards get the same frosted winter look as the live run screen (today they are plain dark)
- [ ] Workout Plan Finish button, under-70% message and last-day prompt seen on screen
- [ ] Santa-voice callouts: dropped

Built 2026-12-01: `components/medals/MedalShareCard.tsx` and `services/medalShare.ts`; Share on the plan medal celebration and on the Advent drawer (when a medal is earned) sends the poster as an image, with text as fallback. Run Complete stat cards frosted on Advent runs (`RunSummary winter`). Not seen on screen: the frosted Run Complete cards, the Training Score (i) sheet (it already existed), the Workout Plan Finish button, under-70% message, last-day prompt (the test profile had no plans).

**11d. Phase 5 device checklist**
- [ ] `docs/device-checklist.md` written (one page, tap-through); owner runs it on the newest TestFlight build and reports failures

Done when: partner mode works end to end on the simulator, the medal card shares as an image, the checklist doc exists, and each item above is seen on screen or noted as not seen.

## Phase 12: Home redesign (iOS glass, one card shell, simpler Home)
Status: **BUILT 2026-12-01, awaiting owner sign-off**

Principle: Home answers "what do I do now?" in two seconds. Few cards, one main card, as little resistance as possible.

Owner decisions:
- Direction: Liquid Glass cards (translucent, tinted, rounded continuous corners). Faint glow behind, tinted to today's workout style color. Only the main workout card gets a tint; everything else is neutral glass.
- Main workout card: ONE shell with four states (same size, position, tint): Ready (Start), In progress (Resume), Done (short summary: time, volume, PRs, plus "Tomorrow: next session"; tap for the full log), Rest day (recovery: muscle readiness glance plus what's next). New user with no plan: the same card with a ready-made first workout and Start; offer a plan afterwards. When a workout plan and a run plan are both due today: one card, two rows (workout on top, run below).
- Training Score card: ring (about 80pt, number inside) on the left; tier, weekly change and a 28-day sparkline on the right, all one card. Tap opens Insights; the (i) opens the "what moves it" sheet. Below it, keep the four quick metric slots (`useMetricSlots`, `constants/metricSlots.ts`): stock picks fill the first three (starting with Readiness and Weekly Target as a live ring; third to be chosen), the far-right slot stays empty with the + button. Tapping a slot opens its detail; each slot shows live data. Readiness can act as a quick button. Nutrition is not a live feature, so no nutrition slot or card.
- Cards on Home: week strip (stays the glass pill, top), main workout card, Training Score card, Run Plan (only with a run plan, folded into the main card as a second row when due today), Advent banner kept as it is through its season.
- Slim down: "Finish your profile" becomes a small dismissible banner; "No insights yet" hidden until there is data; the quote becomes one small line.
- Order top to bottom: week strip, main card, score card (with slots), extras.
- Motion: subtle (numbers count up, soft haptics, cards ease in). Dock and + button unchanged.
- Open to adding or removing cards later if they cut friction; each must save a tap or help a decision.

Build list (proposed):
- [x] `HomeTodayCard` shell with Ready / In progress / Done / Rest day states, tinted to the style color; replaces the "Day 1", "For Today", Run Plan and logged-today rows on Home
- [x] Day-one / no-plan state uses a ready-made first workout
- [x] Two-row variant when workout and run plans are both due
- [x] Faint style-colored glow behind the cards; glass card treatment (continuous corners, thin edge, neutral tint)
- [x] Training Score card: ring + sparkline layout; keep the four metric slots with new stock picks and the empty + slot; make sure each metric updates live
- [x] Slim "Finish your profile" banner; hide "No insights yet" without data; one-line quote
- [x] Subtle motion and haptics
- [x] Seen on simulator: Ready, In progress, Done, Rest day (via the dev-only HOME_FORCE_MODE flag) and the two-row variant. Not seen: new user with no plan, the slim profile banner and its dismiss, hidden 'No insights yet'

Done when: Home looks and behaves as above in every state, matches the glass language of the redesigned drawers, and each state has been seen on screen.

Built: `components/home/HomeTodayCard.tsx` (one tinted glass card, four states, optional run row), ring plus sparkline in `TrainingScoreCard` (trend from `computeTrainingScore` at 8 past dates), live progress rings on the Readiness and Weekly Target slots, new default slots (Readiness, Weekly Target, Streak, empty +; an untouched old default is upgraded, custom choices are kept), slim dismissible "Finish your profile", "No insights yet" hidden, smaller quote, glow raised to 0.16 in the style color. Revised after owner feedback: one shared glass shell (`GlassCard shell` + `GlassEdge`: translucent fill, fading light edge, top sheen) on the calendar, Advent banner, main card and score card; no corner background glows at all; the main card is clear glass with one soft style-colored "sun spot" in the top-left corner (not a full tint); the trend graph no longer repeats the score: it shows five weekly dots (4w to Now) of Time trained by default (tap the title to cycle Time trained, Volume, Sessions, and Mileage when there are runs; the choice is remembered), last dot ringed and labeled. Changed from the plan: the done-state spot stays the style color (green dot only); the 75 Hard Home stack is untouched.

### Streak rule (owner request 2026-12-01, built with Phase 12)
Every calendar day since the streak started counts, rest days included, so it rises by one each day, starting at one. It ends only after 3 days in a row with no logged workout or run, then restarts at one. Derived from logged workouts and runs (`services/streakMath.ts`, `hooks/useStreak.ts`); the start date is persisted, and an existing login streak is carried over as the starting point. Seen: Home shows the derived streak (85 on the test profile). Unit-checked: new user, rest days, 3-day reset, counting up after a reset, carry-over.

## Phase 13: Insights drawer rebuild
Status: **SIGNED OFF** (owner, 2026-12-02; light theme, Android and free view still not seen on screen)

- [x] Insights is now a thin shell (`InsightsDrawer.tsx`) with a segmented control (Overview, Awards, Stats, Running); each tab is its own file in `components/insights/` and only computes while showing
- [x] Same drawer language as About Me / Settings: grouped lists, muted titles, footers instead of info popups, theme colors only (light theme works)
- [x] Fixed: partial week or month judged against full ones (Deload false alarm, -75% week, -100% month, volume vs 4 weeks ago), Sunday/Monday week start, free-tier gating applied once to every analytic, scroll resets per tab, "1/1" on locked one-shot run badges, unformatted numbers, truncated labels, radar label overlap, Sunday streak mismatch (now the shared `calcCurrentStreak`)
- [ ] Not yet seen on screen: light theme, Android, free (non-Pro) view

## Phase 14: Design system, Phase A (foundation)
Status: **SIGNED OFF** (owner, 2026-12-02)

Done when:
- [x] `theme/` exists with color, type, shape, card, drawer, toast, motion tokens, `index.ts` and a README map; old `constants/colors|typography|animation` paths re-export from it
- [x] Paper theme removed (saved Paper users fall back to Light)
- [x] First proof of the hook: `GlassCard`, `LoggedWorkoutToast` and `GroupedList` read their look from `theme/` with identical values
- [x] Design gallery in the Breaker Panel shows tokens and shared components in every theme
- [x] `npm run audit:theme` blocks new hardcoded values; baseline saved (3,591 today)
- [x] CLAUDE.md and STYLE.md point to `theme/README.md`
- [x] Screens look identical before and after (screenshots), tsc and check:release clean

## Phase 14B: Design system, shared components
Status: **SIGNED OFF** (owner, 2026-12-02)

- [x] `components/ui/`: Card (shell/glass/solid), CardTitle + CardSection, Drawer shell, Pill, Stat, EmptyState, ToastView + ToastHost, index that also re-exports Section/Row/Button/Chip
- [x] `toast.show()` with one queue and kinds (success, info, warning, error, action); `LoggedWorkoutToast` renders through the same `ToastView`
- [x] `confirm()` / `notice()` wrapper (one place to restyle the 79 alerts later)
- [x] `theme/card.ts defaultVariant` is the one switch for the app-wide card look (Phase C flips it to the Home shell)
- [x] Everything in the Design gallery; `theme/README.md` lists the kit
- [x] `npm run audit:theme` still passes (new files have zero hardcoded values)

## Phase 14C: Design system, Home and Run cards
Status: **SIGNED OFF** (owner, 2026-12-02)

- [x] `card.defaultVariant` flipped to the Home glass shell; `Card` gained `chevron` and `radius`, `CardTitle` an inline `accessory`, `CardSection` a `cardStyle`
- [x] Home on `Card` / `CardSection`: Today card, Training Score, Calendar, Finish-your-profile banner, "No insights yet" (now `EmptyState`)
- [x] Run on `Card` / `CardTitle`: This week / plan / last run list, PRs and trends (title, trend card, 3 PR cards), treadmill panel, plus the unused-but-kept ring and last-run cards
- [x] Proof: changing `radius.card` once changed Home and Run together (tested at 12, reverted to 28)
- Left for later phases: Home's Outdoor / 75 Hard cards and Run's in-run section cards (`run.tsx`), Nutrition, Workout tab (Phase D)

## Phase 15 (proposed): Real iOS glass for drawers and toasts
Status: **PROPOSED, not started.** Owner likes the native Liquid Glass sheet look.
- Drawers: clear sheet background so system glass shows, translucent section fills, solid-enough text rows; tune per theme in the Design gallery
- Toasts: lower the 94% fill so the glass layer shows; optional native Swift glass toast (merged shapes, press response, morph from the tab bar)
- Watch: contrast over busy backgrounds (Light, Earth), no glass-on-glass stacking, Reduce Transparency fallback, older iOS and Android keep today's look

## Phase 14D: Design system, Train and Workout (first pass)
Status: **SIGNED OFF** (owner, 2026-12-02)

- [x] Brand orange and semantic colors in the Workout tab and its parts now come from `theme/` (`BRAND_ORANGE`, `SEMANTIC.*`): 63 exact-match swaps across `workout.tsx`, `ModeToggleIcons`, `RestTimerBar`, `WorkoutTimerCard`, `WorkoutOverviewCard`, `SwipeableSetRow`, `WorkoutLogDetail` (values identical, so no visual change)
- [x] Screen checked on the simulator: Workout tab looks the same
- Still hardcoded in these files (next passes, only with owner OK on the look): greys, white, cyan, ~150 rgba values, radii and font sizes in `workout.tsx` (484 values), and the Workout cards still use the older glass card (not the Home shell) because the Workout tab is meant to stay as it is

## Phase 14F: Workout tab fixes and Run tab layout
Status: **ACTIVE** (promoted by the owner 2026-12-02, ahead of the rest of the design system)

Done when:
- [x] List view: an open exercise shows only your own sets; no partner line (one-set-at-a-time view and the partner rest timer unchanged)
- [x] Supersets read as one continuous card: no boxed header or link bands; the accent bar runs unbroken from header to last movement, open set logger included
- [x] Run tab order: map (about 25% shorter), run type + Start Run buttons (same buttons as Modify + Start Workout), This Week, Challenges (hidden with its header when there is none), Recent Activity (See All), Personal Records
- [x] Standard bottom bar with + on the idle Run tab; Pause / End stay there only while a run is live
- [x] Each seen on screen

Built 2026-12-02, committed the same day (phase sign-off still open). Choices made: the run type button is the selector (iOS opens the type menu; Android keeps its chips above Start Run); the run plan row sits under This Week; the next planned run card stays under the buttons on rest days; PR card order unchanged. Seen: Run tab top to bottom, live run with Pause / End, Advent candy cane button (forced on for the screenshot), superset list and open set logger with a partner on. Not seen: Android, light theme, no-challenge state, rest-day frost with the new buttons.

Follow-up (owner, 2026-12-02): with a run plan started, the buttons live in a plan card laid out like Today's Workout (`components/run/RunPlanCard.tsx`): label, week, run type title, plan chip and details, then Plan (Change Run Type, View Run Plan) and Start Run. It shows today's run or the next one. No plan: run type + Start Run under the map. This replaced the "next planned run" card. Seen: plan card, Plan menu, type override, rest-day frost over the card and no-plan row (both forced for the check). Not seen: a day with a run due, hybrid plan, intervals note, Android.

Follow-up (owner, 2026-12-02): the 8-week trend is now the third row of the This Week card (titled "Last 8 weeks", since the mileage row already gives this week's total).

### Finished-workout screen (built 2026-12-02 in `components/workout/FinishedWorkout.tsx`, committed 2026-12-02; phase sign-off still open)
- No cards: small check, "<name> complete" (tap opens the summary), then stats on the background.
- Stats: time, volume, sets; PRs and points (hidden when zero). Then "Next: <day> · <session>" when a plan is started.
- Three round glass buttons: Share (the share card), Rate (stars, effort, mood), Save (to Build Workout's Saved tab).
- One wide button below: Start another workout (opens Quick or Custom).
- Two or more in a day: show the newest with a quiet "+1 more today" that opens the day's logs.
- Fix "1 exercises" wording. Run tab gets the same look later, after this one is approved.
- Owner, after the first build: buttons sit just above the tabs; the summary is centred in the space above them.
- Owner, second pass: Finish no longer opens the rating sheet (rating is only from Rate or the summary); the gap below the wide button matches the gap above it. A later rating now scores from the saved log (it used the live session, which could zero the points). The PR celebration that sat in the auto-opened sheet no longer appears; the PR count shows on the screen.
- Seen in the simulator (dark): the screen, Save, Rate, Share, summary tap, Quick/Custom menu, Custom sheet, "+1 more" list (forced for the test). Quick Workout run through to Finish and a later 5-star rating also seen (4 to 6 pts). Not seen: finishing from Log a Workout's live screen, light theme, Android (no Quick/Custom menu there: the button opens Custom), free-account save limit.
- Noticed, not fixed: the summary can mark "Personal record" on a set while the log counts no PRs; Home's done card shows "0 min" for a very short workout; the rating sheet's chosen stars look the same shape as empty ones.
- Owner, third pass: Home's "<name> complete" title is muted ("+1 pts" now reads "+1 pt"), and a logged workout now matches Today's Run: opens at half height (headline volume, sets/PRs/score, rating, notes), pull up for exercises, details, Share and Delete Workout. Tapping the done card on Home opens it there instead of jumping to the Workout tab. The rating sheet can now open over Home too.
- Seen in the simulator: half and full height, Share, edit mode, rating sheet from Home and Workout. Not seen: Delete Workout, a manual log, opening from the calendar, light theme, Android and older iOS.
- Owner, fourth pass (log drawer approved): Home gets a "Challenges" header with Advent Run under it, after Today and Training Score. When Start Run is armed for the challenge, the Run tab's plan card shows the challenge instead (day, distance, miles so far) and the Plan button becomes the run type button. Both seen in the simulator; starting that run from the new card not exercised. Way back (owner asked): in challenge mode the left button reads My Plan (Cancel with no plan), and opening the run plan also drops it; both seen with a plan, not without one.

## Design system: what is still planned (owner asked to keep this, 2026-12-02)
In order, after Phase 14F:
1. **Finish 14E, drawers:** see the drawers not seen yet; light theme; a check that flags drawers skipping the shared pieces; the run summary inside Run Log; decide the centered pop-ups (superset prompt, plan choice, warm-up/cool-down/recovery info, PR celebration, Pro style intro, mileage goal, medals, paywall).
2. **Insights, Athlete Profile, Awards** on the shared pieces; fix the Awards mismatch.
3. **Onboarding, Paywall, Login and the rest.**
4. **Alerts and toasts:** move the system alerts to `confirm()` / `notice()` and every toast to `toast.show()`.
5. **Workout tab, second pass:** greys, rgba values, radii and font sizes in `workout.tsx` (only with the owner's OK on any look change).
6. **Leftover cards:** Home Outdoor / 75 Hard, in-run section cards, Nutrition.
7. **Lock down:** remove old shims and aliases; audit at zero hardcoded values.
8. **Phase 15 (proposed):** real iOS glass for drawers and toasts.

## Phase 14E: Design system, drawers (native iOS look)
Status: **PAUSED** (owner approved the target look 2026-12-02; paused the same day for Phase 14F; drawer work committed 2026-12-02)

Target: as close to iOS 26/27 sheets as possible. System glass surface (see-through at half height, more solid when full); round glass X and round accent checkmark; sentence-case section titles; rounder groups (about 26), taller rows (about 52), dividers inset both sides; pop-up menus for choices; Apple's compact date/time pills; content fades under the header; sub-pages slide inside the same sheet.

Done when:
- [x] Reference screenshots of Apple's own iOS 27 drawers taken and the numbers matched to them
- [x] The look comes from shared pieces and `theme/drawer.ts`; since 2026-12-02 it is the default for every drawer (owner)
- [x] Pilot: Run Settings rebuilt; **owner approved it 2026-12-02**
- [ ] The other drawers moved in small batches, with screenshots

### Drawer sweep (2026-12-02)
Outer sheet (2026-12-02): the new look is the default for every drawer (`DEFAULT_DRAWER_LOOK`); Metric picker, Metric detail and Advent moved onto the shared drawer and header.
Insides rebuilt: Run Settings, Log a Run, About Me, Edit Partner, Log a Workout, Change Workout.
Profile and settings rebuilt (2026-12-02, committed 2026-12-02): Athlete Profile, Achievement, Settings, Color Theme, Equipment, Help/FAQ, Health import, Finish Profile, Training Score, Insights, Metric picker, Metric detail, Streak. Seen in the simulator: all but Health import and Finish Profile. Not exercised: reminder time pills (notifications are off in the simulator), saving Settings with the checkmark, account linking.
Also fixed: a profile photo showed as a large square in the iOS 27 top bar; photos can now be removed.
Remaining 26 insides rebuilt (2026-12-02, committed 2026-12-02): Workout 15, Plans 5, Run 5, Zeal Tip 1.
Seen in the simulator (19, dark mode only): Full Calendar, Workout Log Detail, Build Workout, Exercise Detail, Muscle Readiness, Rest Editor, Add to Workout, Post-Workout (top half), Day Logs, Plan Type Chooser, Workout Plan (step 1), Active Plan, Plan Schedule, Plan Day Preview, Run History, Run Log, Run Plan Builder, Run Active Plan, Advent.
Not seen yet (7): Exercise Catalog, Plan Workout, Workout Preview, Start Another Workout, How to log sets, Style Tracker, Zeal Tip.
Fixed while checking: Add to Workout opened short and see-through, with the Finish Workout button showing through; it now opens full height.
Still the old look inside: the run summary in Run Log (`RunSummary`, shared with the post-run screen).
Still to do: a check that flags drawers skipping the shared pieces.

Centered pop-ups (not drawers; decide separately): superset prompt, plan choice, warm-up/cool-down/recovery info, PR celebration, Pro style intro, mileage goal, medals, paywall.
Not reachable today: 6 nutrition sheets (tab hidden), 75 Hard progress drawer (unused).

Pickers (owner decision 2026-12-02): picker rows no longer pop a menu. The options slide in as a page inside the drawer, like iOS Settings. One switch, `DEFAULT_PICKER_STYLE` in `theme/drawer.ts`, covers every picker row; the rebuild for Apple's pop-up menu is no longer needed.
Tab headers (2026-12-02): Home's name sits left like Workout and Run, all the same size and closer to the profile button.
- **View Workout Plan from the Workout tab shows nothing** (seen 2026-12-02): the Active Plan drawer is mounted only on Home, so it appears later, when you switch to Home.
- **Active Plan "Start Today's Run/Workout" uses old routes** (found in code 2026-12-02, not tried): pushes `/run` and `/(tabs)/workout`; Day Preview uses `/(tabs)/train?mode=`.
- **Pace can read "8:60"** (seen 2026-12-02, Run History): `formatPace` rounds the seconds up to 60 without carrying the minute.
- **Calendar leaves out runs** (seen 2026-12-02): a day with a logged run says "Nothing logged this day".
- **Workout tab stopped taking taps once** (seen 2026-12-02 in the simulator): the dock still worked; a relaunch fixed it; three retries did not reproduce it. Watch for it on a phone.
- **Discarding a finished run asks twice** (seen 2026-12-02): one prompt from the summary, then a second from the Run tab.
- **Run Plan marks a rest day done when any run was logged that day** (seen 2026-12-02).

## Parking lot (not scheduled; promote only when the owner says so)

Rule: nothing leaves this list unless it was built (move it to a phase) or the owner drops it. Review it at every phase end.

### Big features (own phases, need a spec first)
- **Friends, workout partners and Community** (owner note 2026-11-30): Strava-style friends, shared plans and progress, activity feed, shared runs. Build a workout and send it to a group; everyone can start it right away and see who finished. Possibly a Community tab. Needs Supabase tables and privacy controls; keep data shareable (route, splits, PRs, summary cards). Ask before building.
- **Design system ("hooks")** (owner note 2026-12-01, decisions made, spec drafted in `docs/design-system-spec.md`, not started): one `theme/` home so a single edit restyles the whole app.
  - Scope: full system. Brand orange fixed (tab bar, Play, FAB, Pro); accent follows the user's color pick; semantic colors (success, warning, destructive, Pro gold, muscle/readiness) and training-style colors get tokens.
  - Shared pieces: `Card` (one preset in code), `Drawer` shell, `Toast`, Button/Chip/ListRow, named text styles and big-number style, radius/spacing, motion + haptics presets, one alert/confirm sheet and empty-state look.
  - Guardrails: STYLE.md and CLAUDE.md open with "look in theme/ first, never hardcode" plus a token/component map; every shared component carries a "used by N screens, edit here" header; a design gallery screen in the Breaker Panel shows everything in all 5 themes; an audit script blocks NEW raw hex/rgba/radius/fontSize outside theme/ (existing ones grandfathered until migrated).
  - Migration: build the system first, then one phase per area (Home, Run, Train/Workout, drawers, Insights, onboarding/paywall) with before/after screenshots. Today: ~690 hex, ~450 rgba, ~1,170 fontSize, ~780 borderRadius, 79 Alert.alert, 73 raw `#f87116`.
- **Plans overhaul** (workout and run plans): the look, the drawers once started, what starting one looks like, the steps, the toasts. All iOS native looking.
- **App-wide visual refresh** (owner note 2026-12-01; ideas first): Exercise catalog drawer (new look, better browsing), equipment selection (more equipment, new look, rethink picking), Athlete profile redesign, Home page cards (cleaner still).
- **Wearables** (owner note 2026-12-01, wants this relatively soon): (1) Apple Watch app (watchOS) and (2) an Amazfit app on Zepp OS (partner with Amazfit). Both should track workouts and runs, with heart rate, and sync back to Zeal+. Needs a spec first: what the watch shows live, how data syncs (HealthKit on Apple, the Zepp phone-app bridge on Amazfit), and whether the watch can start a run without the phone.
- **Original exercise art** (Option A, owner note 2026-12-01): ChatGPT draws 3 frames per exercise in one locked 3D style. See `docs/gif-cleanup-worksheet.md` Step 0. Keep the 168 ExerciseDB GIFs for now.

### Owner notes 2026-12-01 (small)
- **Run tab section header:** add a header above the Advent run card that covers it and the This week / Last run card.
- **Fitness profile radar gradient:** the fill has a hard line; it should flow and blend softly (smooth radial/angular gradient, no visible seam).
- **Awards mismatch:** Insights > Awards does not line up with what Athlete Profile shows (counts and items differ). Pick one source of truth (`computeMilestoneProgress` + `computeBadges`) and use it in both.

### Deadlines (owner heads-up 2026-12-01)
- **Xcode 27 / iOS 27 SDK by April 2027.** Apple warning 90725 on build 43: builds made with the iOS 26 SDK still upload today, but from April 2027 App Store Connect will reject them. `eas.json` still pins the `macos-sequoia-15.5-xcode-26.0` image. When Expo offers an Xcode 27 image, switch the production profile, then re-check the native sheets, tab bar and glass (iOS 27 behaviors can change once the app links the new SDK) and run the device checklist before shipping.
- **Rest timers and the workout time slider: dialed-in output** (owner note 2026-12-02): rest timers and the workout length slider should produce output that matches what was asked (rest lengths that fit the style and set, a workout that really fits the chosen time). Needs a look at how rest is chosen per style and how the slider feeds `getTargetExerciseCount` before changing anything.

- **"Run setup" button on the Run map** (owner idea 2026-12-02, "not now"): a small glass button on the map that opens a short sheet (run type, outdoor or treadmill, optional distance goal, Start run). Play stays the one-tap quick start. If it works well, the run type pill and "Tap Play to start run" hint (which overlaps scrolling cards) could go.

### Finishing touches on built things
- Plan medals: PR medals (dropped for now, can return); past plans can't be backfilled.
- Not seen on screen yet: door-opened state in an Advent run.
- Phase 5: owner's device checklist on the TestFlight build is still open.

### Engine and data
- Data-driven exercise popularity (from completions and swaps instead of hand-set numbers).
- Preference learning from skips and deletions.
- Timing, found in Phase 1: with warm-up and cool-down off, Strength, Bodybuilding, Hybrid and Low-Impact land about 15-20% under the slider. Decide whether the slider means total time or working time.
- Timing, found in Phase 1: 90-min Bodybuilding with No Equipment or dumbbells only is pool-limited (about 50-65% of the slider); 20-min CrossFit, Hybrid and Low-Impact still run a bit long because of fixed minimum exercise counts.
- Hyrox station reps: Sled Push/Pull now generate in meters; check how the workout screen logs distance sets.
- Tracking metric oddities found in Phase 6: Inchworm to Push-Up, Star Jump, Shuttle Run and Stair Climber are tracked in calories; reps, time or distance would make more sense. Check each before changing.
- Sled/carry and other small oddities found later go here first.

### Run tab
- **Route planner** (owner note 2026-12-01, its own wave, big build-out): tap the pre-run map to open "Plan Route". Quick options generated from where you are (1 mi, 5K, 10K, 10 mi and so on) that loop back to the start, plus custom pin drops. Needs a routing source (Apple Maps / MapKit directions or a routing API), a loop generator, route preview on the map, and follow-the-route guidance during the run. Spec first.
- Run tab extras: shoe tracking, goal chips, audio and auto-pause shortcuts.
- Run recovery gap (found 2026-12-01): if the OS kills location updates for a while, the route draws a straight line between the last and next point. Could fill the gap from Apple Health / Health Connect distance samples.

### Dev tools
- Native iOS tab bar pill can't be switched off by the breaker; fonts and header text only change on reload.
- Remaining breaker panels: Generation, Features, Motion and haptics, Debug overlays, Health and sensors.

### Bugs noticed
- **Change Workout opens on the wrong split** (seen 2026-12-02): today's card said Lower, the drawer opened showing Push; tapping the checkmark untouched would rebuild today as Push. The starting-value logic predates the drawer rebuild.
- **Tap outside the date calendar also presses the row underneath** (seen 2026-12-02 in the simulator, Log a Workout; check the other date rows and a real phone).
- **Export my data sends nothing** (seen 2026-12-02): Settings only shows "requested, email within 48 hours". Build it or remove the row before the next release.
- **Help > Reviews is hardcoded** (seen 2026-12-02): "4.8 Athlete Approved" and the named quotes are written into the app. If they are not real, remove them (App Store and trust risk).
- **Light theme while the phone is in dark mode** (seen 2026-12-02): off switches are nearly invisible and the sheet's X looks grey.
- **Profile photo may not survive an app update** (not verified): it is saved as an absolute file path.
- **Training Score "Best next step" says Maxed out below full marks** (seen 2026-12-02): Progress at 243 / 250 reads "Maxed out".
- (moved to Phase 14F) **Supersets don't sit seamlessly on the Workout tab** (owner note 2026-12-02, screenshot): the Superset header strip, the link strip and the accent bar read as separate boxed bands against the plain exercise rows. Should look like one continuous list.
