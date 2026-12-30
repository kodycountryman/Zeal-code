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

## Fine-tuning roadmap (reordered 2026-12-12, owner) <- READ THIS FIRST

The app is feature-rich; the goal now is that it looks and works the same for everyone. Numbers 33 and 35 keep their numbers (they are built and committed under them). 28 stays as is. Old 29 to 34 were reordered; numbers 31, 32 and 34 are retired. Friends and Community is no longer a phase: it is Project 2.

| Order | Phase | Status | Why here |
| --- | --- | --- | --- |
| 1 | **29. Look-alike glass for every phone below iOS 27 and Android** (new) | **SIGNED OFF** | Owner: super important. Those phones see a different, flatter app |
| 2 | **30. Cross-platform bug and lag sweep** (new) | BUILT · device checks open | See the detailed Phase 30 handoff |
| 2c | **43. Focus mode set bar, finish and last-workout weights** (owner-promoted 2026-12-20) | **SIGNED OFF** (2026-12-22) | Owner asked for it before the next TestFlight build; design signed off in `design/focus-mode-redesign.html` |
| 2d | **44. Finish the paywall** (planned 2026-12-22) | **ACTIVE** · Wave 1 | Two fixes must ship with the next App Store release: a used-up trial still offers 7 free days, and the price is typed in |
| 2e | **45. Coach: a plan that changes when life does** (planned 2026-12-22) | PLANNED, 4 waves | The stand-out feature. Wave 1 also makes good on what the plan screen already says about missed days |
| 2g | **47. Fun Mode** (owner-promoted 2026-12-23, ahead of 46) | ACTIVE, 4 waves | A second look for the whole app behind a switch in Settings; Pro, with a preview |
| 2h | **48. Keep a run when the app closes** (owner-promoted 2026-12-26) | BUILT, awaiting a real run | People lose real runs. Must be fixed before App Review |
| 2i | **49. Goals that shape workouts** (owner-promoted 2026-12-26) | BUILT, awaiting sign-off | Sign-up asks for a goal and nothing uses it; first weights assume a 160 lb man |
| 2j | **50. Sign-up redesign: your card at sunrise** (owner-promoted 2026-12-26) | BUILT, awaiting sign-off | First thing anyone sees; owner asked for something themed and premium |
| 2f | **46. Change a workout midway** (planned 2026-12-22) | BUILT, awaiting sign-off | Same idea as 45, inside one session |
| 2b | **42. First-time walkthrough (spotlight tours)** (owner-promoted 2026-12-16) | **SIGNED OFF** | New users need to be taught each tab; owner asked for it as the next phase |
| 3 | Sign-off pass (no new work): Phase 28 guided runs, Phase 33 Health import, Phase 20B, Phase 23R voice, Phase 35 (tentative) | WAITING | Needs a real phone, outdoors for 28 |
| 4 | 36. Remodel the finish screens and Insights (was 34) | PLANNED | Restyle once, after glass is settled |
| 5 | **38. Live Activity and Dynamic Island, finish and prove it** (was 31) | PAUSED during Project 2 (Phase 37 deleted) | Artboards first, then Swift; needs a real phone to sign off |
| 6 | 39. Run Replay video (was 32) | BUILT, WAITING on sign-off | Owner moved it ahead of 46 on 2026-12-23; phone check open |
| Project 2 | **Friends and Community** (was Phase 29): its own project with its own phases, see "Project 2" at the bottom | **ACTIVE** · P2-2c | Opt-in pilot identities and friend connections. |
| Dates | 22. iOS 27 SDK (Apple rejects iOS 26 SDK builds from April 2027); 24. Android release (after 29 and 30, so Android ships looking right); 25. Exercise art (alongside); Project 3 (was 26) Wearables; 27. Plans overhaul | LATER | Slot in by date, not by number |

The older "Game plan" table below is superseded by this one.

---

## Game plan (written 2026-12-02, PROPOSED until the owner approves the order)

Covers every open item in this file, `docs/design-system-spec.md` and `docs/gif-cleanup-worksheet.md`. Details for each phase are under "Game plan phases" near the bottom. Nothing here is built until the owner says so; still one ACTIVE phase at a time.

Fact that drives the order: the public App Store listing still shows **1.0** (checked 2026-12-02), so people have no Advent Run or anything else since May. The Advent Run ends Dec 24.

| Order | Phase | When | Needs from the owner first |
| --- | --- | --- | --- |
| 1 | 16. Fix what bites | now | Export my data: build or remove. Reviews: real or remove |
| 2 | 17. Ship to the App Store | right after 16 | Device checklist, sign off 11 and 12, Nutrition/Coach: ship or strip |
| 3 | 18. Advent trinkets | December (ends Dec 24) | Trinket art style and the four choices |
| 4 | 19. Remaining bugs and never-seen screens | late December | nothing |
| 5 | 20. Finish the drawers (rest of 14E) | January | Look for centered pop-ups |
| 5b | 20B. Apple Health merge and radar scores | right after 20 | Phase 20 signed off and committed; a phone with watch data |
| 6 | 21. Design system, the rest | January | OK for any Workout tab look change |
| 7 | 23. Workout engine accuracy | now (owner moved it ahead of 22 on 2026-12-03) | Does the time slider mean total or working time? |
| 8 | 22. iOS 27 SDK | by Feb 2027 (Apple rejects iOS 26 SDK builds from April) | nothing, waits on an Expo image |
| 9 | 24. Android release | when wanted | Play Console steps, deploy delete-account page |
| 10 | 25. Original exercise art | runs alongside | Lock a 3D style, produce frames |
| 11 | 26. Wearables, now **Project 3** (Amazfit first; spec first) | owner wants soon | Owner setup: Zepp developer account, simulator, developer mode (see the plan file) |
| 12 | 27. Plans overhaul and visual refresh | in progress | Plan engine Wave 1 built 2026-12-22, waiting for sign-off; Waves 2 and 3 next; visual refresh still an ideas pass |
| 13 | 28. Run: route planner and guided runs (spec approved) | after 23E sign-off | Real phone outdoor run |
| 14 | 29. Friends and Community (spec first) | later | Spec, privacy |
| 15 | 31. Live Activity, finish and prove it (already built) | after 23E sign-off | A real phone |
| 16 | 32. Run Replay video | after 31 | Real phone with a run that has a route |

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

Changed by the owner 2026-12-04: partner profiles, partner weights and reps, and "with Name" on new logs are removed. One switch in Change Workout ("Training with a partner") keeps just the partner's rest timer.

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

## Phase 15: Real iOS glass for drawers and toasts
Status: **DROPPED** (owner, 2026-12-03). Kept for reference.
- Drawers: clear sheet background so system glass shows, translucent section fills, solid-enough text rows; tune per theme in the Design gallery
- Toasts: lower the 94% fill so the glass layer shows; optional native Swift glass toast (merged shapes, press response, morph from the tab bar)
- Watch: contrast over busy backgrounds (Light, Earth), no glass-on-glass stacking, Reduce Transparency fallback, older iOS and Android keep today's look

## Phase 14D: Design system, Train and Workout (first pass)
Status: **SIGNED OFF** (owner, 2026-12-02)

- [x] Brand orange and semantic colors in the Workout tab and its parts now come from `theme/` (`BRAND_ORANGE`, `SEMANTIC.*`): 63 exact-match swaps across `workout.tsx`, `ModeToggleIcons`, `RestTimerBar`, `WorkoutTimerCard`, `WorkoutOverviewCard`, `SwipeableSetRow`, `WorkoutLogDetail` (values identical, so no visual change)
- [x] Screen checked on the simulator: Workout tab looks the same
- Still hardcoded in these files (next passes, only with owner OK on the look): greys, white, cyan, ~150 rgba values, radii and font sizes in `workout.tsx` (484 values), and the Workout cards still use the older glass card (not the Home shell) because the Workout tab is meant to stay as it is

## Phase 14F: Workout tab fixes and Run tab layout
Status: **SIGNED OFF** (owner, 2026-12-02; promoted the same day ahead of the rest of the design system)

Done when:
- [x] List view: an open exercise shows only your own sets; no partner line (one-set-at-a-time view and the partner rest timer unchanged)
- [x] Supersets read as one continuous card: no boxed header or link bands; the accent bar runs unbroken from header to last movement, open set logger included
- [x] Run tab order: map (about 25% shorter), run type + Start Run buttons (same buttons as Modify + Start Workout), This Week, Challenges (hidden with its header when there is none), Recent Activity (See All), Personal Records
- [x] Standard bottom bar with + on the idle Run tab; Pause / End stay there only while a run is live
- [x] Each seen on screen

Built 2026-12-02, committed the same day (phase sign-off still open). Choices made: the run type button is the selector (iOS opens the type menu; Android keeps its chips above Start Run); the run plan row sits under This Week; the next planned run card stays under the buttons on rest days; PR card order unchanged. Seen: Run tab top to bottom, live run with Pause / End, Advent candy cane button (forced on for the screenshot), superset list and open set logger with a partner on. Not seen: Android, light theme, no-challenge state, rest-day frost with the new buttons.

Follow-up (owner, 2026-12-02): with a run plan started, the buttons live in a plan card laid out like Today's Workout (`components/run/RunPlanCard.tsx`): label, week, run type title, plan chip and details, then Plan (Change Run Type, View Run Plan) and Start Run. It shows today's run or the next one. No plan: run type + Start Run under the map. This replaced the "next planned run" card. Seen: plan card, Plan menu, type override, rest-day frost over the card and no-plan row (both forced for the check). Not seen: a day with a run due, hybrid plan, intervals note, Android.

Follow-up (owner, 2026-12-02): the 8-week trend is now the third row of the This Week card (titled "Last 8 weeks", since the mileage row already gives this week's total).

Re-checked on the simulator 2026-12-02 against all five "Done when" lines (dark, iOS): all hold. The list view's missing partner line was confirmed in code (partner was off), and the one-set-at-a-time view and partner rest timer were not re-checked. "How to log sets" (one of the unseen 14E drawers) appeared during the check and looks right.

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
In order (now Phases 20 and 21 of the game plan):
1. **Finish 14E, drawers:** see the drawers not seen yet; light theme; a check that flags drawers skipping the shared pieces; the run summary inside Run Log; decide the centered pop-ups (superset prompt, plan choice, warm-up/cool-down/recovery info, PR celebration, Pro style intro, mileage goal, medals, paywall).
2. **Insights, Athlete Profile, Awards** on the shared pieces; fix the Awards mismatch.
3. **Onboarding, Paywall, Login and the rest.**
4. **Alerts and toasts:** move the system alerts to `confirm()` / `notice()` and every toast to `toast.show()`.
5. **Workout tab, second pass:** greys, rgba values, radii and font sizes in `workout.tsx` (only with the owner's OK on any look change).
6. **Leftover cards:** Home Outdoor / 75 Hard, in-run section cards, Nutrition.
7. **Lock down:** remove old shims and aliases; audit at zero hardcoded values.
8. ~~Phase 15: real iOS glass for drawers and toasts.~~ Dropped by owner 2026-12-03.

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

## Game plan phases

### Phase 16: Fix what bites
Status: **BUILT, in the 2026-12-02 App Store build** (formal sign-off still open)

Owner decisions 2026-12-02: remove "Export my data"; keep the ExerciseDB GIFs; remove Help > Reviews.

- A swipe over a closed set box scrolls the page and never changes the weight or reps
- Change Workout opens on today's real split
- View Workout Plan opens from the Workout tab
- Active Plan "Start Today's Run/Workout" goes to the right place
- Pace never reads "8:60"
- Discarding a finished run asks once
- Build a Superset no longer says "Add at least 0 more"
- Export my data: built, or the row is removed
- Help > Reviews: real quotes only, or removed

Done when: each item is seen working (screenshot), tsc, theme audit and check:release pass.

Built 2026-12-02. tsc, theme audit, check:release and audit:generation (972 runs, 33 timing mismatches, same as before) pass.

- Seen on the iOS simulator (dark): swipe over a weight box scrolls and keeps the weight; View Workout Plan opens from the Workout tab; "Start Today's Workout" lands on the Workout tab; Change Workout opens on today's Bro Split; superset text at 1 and 2 picked; Legal has no "Export my data"; discarding a run asks once.
- Not seen: pace rounding on screen (formatter checked by script only); "Start Today's Run" on a run day; Start Today from Home or while the Train tab is on Run; Change Workout when the saved choice no longer matches today; the Live Track boxes, now tap-only.
- Help > Reviews removed; seen: Help and FAQ has only FAQ and Our Science.
- Also in this batch (owner requests 2026-12-02): run voice cues give music back right after speaking; live run screen shows elapsed time in the header, one full-width Splits card, no elevation, Mute voice button; live map is a rounded card with a closer zoom, pinch zoom and a center-on-me button; pre-run map opens zoomed in on the current spot. Seen on the simulator except the music ducking, which needs a real phone.

### Phase 17: Ship to the App Store
Status: **NEXT**, waiting on the owner (owner asked for the build 2026-12-02; absorbs the open parts of Phase 5, 11 and 12)

- `docs/device-checklist.md` brought up to date (14F, finished-workout screen, new drawers), then run by the owner on a real phone
- Phase 11 and Phase 12 signed off, or their failures fixed
- Profile photo: resize works, and the photo survives an app update
- Nutrition and Coach: STRIPPED 2026-12-02 (screens, services, camera library; meal and photo permission wording). Still open: App Store Connect privacy answers (and privacy policy) drop the nutrition and voice items
- ExerciseDB GIFs: owner reconfirmed "keep for now" 2026-12-02 (their terms forbid our hosting)
- Purchase and restore tried with a sandbox account; free account view checked
- Dev flags off, build, submit for review

Done when: the new version is live on the App Store.

### Phase 18: Advent trinkets
Status: **BUILT 2026-12-02, in the App Store build** (owner pulled it ahead of the build)

Owner choices: flat ornaments drawn in the app; trinkets picked by Claude; door opens on Run Complete and the next time the Advent sheet opens.

- 24 trinkets (`components/advent/Trinket.tsx`), swinging door, trinket in the doorway, tap for name, date, distance and "made up"
- Seen on the simulator: open doors in the Advent sheet, the large viewer, all 24 trinkets, a door filled on Run Complete
- Not seen: the swing itself mid-motion; the sheet and Run Complete on a real phone
- Not built: a collection on Athlete Profile (not asked)

Done when: finishing a day opens its door to a trinket (screenshots), and the update is submitted early enough to matter.

### Phase 19: Remaining bugs and never-seen screens
Status: **DONE** (owner signed off 2026-12-02; the "Not seen" items below stay on the phone checklist)

Bugs: summary says "Personal record" while the log counts 0 PRs; Home done card "0 min" for a short workout; pull-to-refresh spinner stays stuck after Cancel on "Generate New Workout?"; rating stars chosen vs empty look alike; calendar leaves out runs; rest day marked done by any run; tap outside the date calendar presses the row underneath; light theme with the phone in dark mode (switches, X); Training Score "Maxed out" below full marks; Workout tab once stopped taking taps (watch on a phone).

See on screen (fix what is broken): light theme and Android passes; free view of Insights; new user with no plan, profile banner, hidden "No insights yet"; Plan Finish button, under-70% message, last-day prompt; frosted Advent Run Complete; Training Score (i) on a device; finished screen (Delete Workout, manual log, open from calendar, Log a Workout finish, free save limit); Run tab (no challenge, run due today, hybrid plan, intervals note, starting from the challenge card). Also: Advent run target on a live run and the "Start Plan Run" label; partner edit and remove, and where "with Name" shows on a saved workout; Change Workout choices after a relaunch and the next day; Bronze, Silver and Advent share posters.

Done when: every line is fixed or seen, or written down as accepted by the owner.

Fixed (simulator, iOS, dark and light):
- The listed bugs: "Personal record" only when a stored record is beaten; "Under 1 min" instead of "0 min"; pull-to-refresh spinner clears after Cancel; filled vs outline stars; calendar shows runs; a rest day is no longer done by any run; date calendar sits inside its row; switches and X follow the app theme; "Maxed out" only at full marks
- Found on the way: every GPS run saved from Run Complete was stored twice (doubles totals and Advent miles; existing doubles are cleaned on launch); a run-plan run ticked off the workout plan's day (type-checked only, not seen); hybrid plans had no Workout / Run switch; "Log a Workout" from the Train tab did nothing; hard-edged glow boxes; route legend covered the Apple map credit; free Insights footer promised taps that are locked; second "Plan complete!" alert stacked over the medal screen
- Change Workout add-on switches and equipment were never saved, so a relaunch lost them
- "with Name" now shows on a saved workout

Seen: light theme, free Insights and free save limit, new user with no plan, plan finish screens and under-70% message, Advent live target and frosted Run Complete, finished screen items, Run tab states, partner edit and remove, Change Workout choices after a relaunch and with yesterday's date, Gold Wreath / Bronze / Silver posters.

Not seen, owner to check on a phone or accept: Android pass (no emulator on this Mac); Training Score (i) on a device; "Workout tab stopped taking taps" (did not reproduce); the candy cane "Start 4 mi run" button ignored one tap once.

No longer applies: there is no "Start Plan Run" label in the app (the plan card says "Start Run"); "No insights yet" only exists on the 75 Hard path, so new users do not see it.


### Phase 20: Finish the drawers (rest of 14E)
Status: **DONE** (owner signed off and committed 2026-12-02; the "Not seen" items below stay on the phone checklist)

- See Exercise Catalog, Plan Workout, Workout Preview, Start Another Workout, Style Tracker, Zeal Tip, Health import, Finish Profile
- Run summary inside Run Log moves to the new look
- Reminder time pills, saving Settings and account linking tried
- A check that flags drawers skipping the shared pieces
- Decide and apply the look for centered pop-ups

Done when: every reachable drawer has a screenshot in the new look and the check passes.

Result 2026-12-02:
- Seen in the new look: Exercise Catalog, Plan Workout, Workout Preview, Start Another Workout, Style Tracker, Zeal Tip, Health import, Finish Profile, Run Log
- Moved to the new look: Run Log summary, exercise and section info panels, walk-through How to, live-track Add Exercise
- Removed: four hand-built Workout tab panels nothing could open
- Fixed on the way: blank Core icon, "None rest" in Workout Preview, Connected accounts hidden for guests
- Check added: `npm run audit:drawers` (passes)
- Saving Settings works. Owner to try on a phone: reminder time pills (notifications are off in the simulator) and account linking (needs a real sign-in). Older-iOS and Android versions of these sheets not seen
- Pop-ups decided and applied: one shared glass card (`PopupCard`) for the run record, Advent medal, plan medal and Pro style intro; interval segment list and weekly mileage goal are drawers; superset question is the system alert (`ChoicePrompt`). Paywall unchanged. Seen on screen: record, Advent medal, goal drawer, superset alert. Not seen: plan medal, Pro intro, interval list

Added by the owner 2026-12-02 (done, same commit):
- Radar redrawn: straight-edged colored hexagon (owner changed from the smooth blob), no chips; tapping a name opens a half-height glass drawer with the score and how to improve; areas with no data dimmed
- Run screen (just finished and Run Log) in the drawer look; "Keep this run" row replaces the unsaved-draft banner
- Pace graph redrawn as a heat line with fastest and slowest marked
- Elevation worked out from smoothed altitude, saved runs and the elevation record recalculated
- Not seen: the just-finished "Run Complete" screen and its Advent version (need a real run)
- Noticed, not changed: Insights > Running > Pace trend is a nearly flat line too

### Phase 20B: Apple Health merge and radar scores
Status: **BUILT 2026-12-02 and committed, phone check open** (owner moved on to Phase 21 the same day)

Apple Health (built first):
- 20B-a Fix the unit Zeal saves calories in (check a Zeal workout in the Health app before and after)
- 20B-b A Health workout that overlaps a Zeal run or workout is merged into it: average and max heart rate, measured calories, source. Zeal's own distance, route and sets stay
- 20B-c Runs also get heart rate per split, so the chart and zones work
- 20B-d Heart rate is read for the session's time window even without a Health workout
- 20B-e Checked again later for data that arrives late; past sessions filled in once
- 20B-f Zeal does not save its own copy to Health when a watch already recorded that session

Radar scores:
- 20B-g Lifts matched by muscle data, not by words in the name; pull-ups count bodyweight; max estimated only from sets of 12 reps or fewer
- 20B-h Conditioning scored on weekly hard minutes, including interval, tempo and race runs; easy distance stays in Cardio

Done when: matching and scoring have unit tests; a run and a workout recorded on a watch at the same time show heart rate and calories on the phone, once each in Apple Health; the sample lifts from the 2026-12-02 audit score in the right areas.

Progress 2026-12-02: 20B-a to 20B-h built.
- Tests: `npm run audit:health` (11 matching + 13 merge) and `npm run audit:radar` (9) pass; engine sweep 972 of 972 ok
- Radar seen in the simulator: Conditioning now scores from the test account's runs
- Saving to Health: once a watch workout has been seen, Zeal's copy waits 30 minutes (written at the next app open) and is dropped if the watch recorded the session
- Past sessions: the first merge looks back 90 days
- Not verified, needs the owner's phone: calories in the Health app, heart rate and calories merged into a run and a workout, one entry each in Apple Health

### Phase 21: Design system, the rest
Status: **DONE** (owner asked to start 2026-12-02; 21a signed off 2026-12-02, 21b to 21f 2026-12-03; 21g dropped; committed 2026-12-03)

- 21a Insights, Athlete Profile, Awards on shared pieces; one Awards source (Athlete Profile lists milestones only, Insights adds badges); radar done in Phase 20
  - DONE 2026-12-02 (owner sign-off): one awards list (`services/awards.ts`) in both places; shared `AwardRow` and `ProgressRing`; Running tab and mileage tracker moved off nested cards onto grouped rows; every 21a file reads zero hardcoded values (audit 1680)
  - Fixed on the way: pace trend drew almost flat with its labels swapped; the weekly goal ring did not follow the real percentage; run badge names are no longer all capitals
- 21b Onboarding, Paywall, Login and the rest
  - DONE 2026-12-03 (owner sign-off, built 2026-12-02): Login, walkthrough, Paywall, onboarding, auth callback, not-found and error screens read zero hardcoded values (audit 1680 to 1528); new `theme/brand.ts` and shared `BrandButton`; their 6 system alerts already use `confirm()` / `notice()`; unused template `app/modal.tsx` removed
  - Fixed on the way: Login was cramped for a returning user; walkthrough glow showed hard edges; Paywall price line ran to the screen edges
  - Left for 21d to 21f: component leftovers (share cards, run pieces, in-workout walk-through and others)
- 21c System alerts to `confirm()` / `notice()`, toasts to `toast.show()`
  - DONE 2026-12-03 (owner sign-off): every system alert goes through `services/confirm.ts` (new `askText`); the Logged (Undo) and Apple Health toasts go through `toast.show()`; `LoggedWorkoutToast` removed (audit 1528 to 1489)
  - Seen in the simulator: Logged toast and Undo, one notice, the Live Track finish, remove and save-template pop-ups. Not seen: the other pop-ups, the Health toast, the Android branches
  - Left as is: the inline "Apply X lb to remaining sets?" button (21d candidate); the Zeal Tip and Health import banners are tappable cards, not toasts
- 21d Workout tab second pass (owner OK for look changes); Run finished screen moved to the drawer look in Phase 20
  - DONE 2026-12-03 (owner sign-off): the Workout tab and eight of its parts read zero hardcoded values (audit 1489 to 1019); new `theme/workout.ts`; 111 unused styles removed. No look changes: a script resolved every changed line back to its old value (304 lines, 0 differences)
  - Seen in the simulator, dark: list, open exercise, running workout with rest timer, warm-up. Not seen: light theme, Android, cool-down and recovery, cardio, core finisher, the generating cover, add menus
  - Left for 21f: Live Track, the one-set-at-a-time view (`WalkthroughMode`), share cards
  - Owner look changes before 21e (DONE 2026-12-03): rest timer buttons on the Workout tab fully rounded (Live Track's bar unchanged); warm-up, cool-down and recovery on the plain card (no tint or side bar); "Apply X lb to remaining sets?" is a toast with an Apply button that leaves after 8 s, or when the exercise closes or the workout starts or ends
- 21e Leftover cards: Home Outdoor / 75 Hard, in-run section cards
  - DONE 2026-12-03 (owner sign-off): 75 Hard banner and checklist, Outdoor Workout and the in-run cards use the shared card; accent and green borders gone; outdoor card has pill buttons and a theme-ink selection color (was invisible on light themes); 58 unused styles removed from Run; audit 1019 → 928
  - Not seen on screen: light theme, Android, location permission and run-type cards, "Previous run found" card, completed outdoor and checklist states
  - Left for 21f: run metric tiles (`RunMetrics`), `IntervalRunner`
- 21f Lock down: old shims removed, theme audit at zero
  - DONE 2026-12-03 (owner moved on to Phase 23): audit 928 → 0 and now strict (no baseline); the values moved into `theme/` unchanged (new `theme/palette.ts`, `radiusStep`, more `TYPE_SIZE` names); removed the three `constants/` shims, the baseline file and two unused drawers
  - Look changes: run metric tiles and the interval card use the shared card (Advent winter keeps its frosted tiles)
  - Seen in the simulator, dark, same as before: Home, Run tab, Advent sheet, Color Theme, Live Track, one-set-at-a-time; run tiles seen paused. Not seen: interval runner, Advent winter tiles, share cards, medals, light theme, Android
- 21g Real iOS glass for drawers and toasts (Phase 15): DROPPED by owner 2026-12-03

Done when: the audit reads zero hardcoded values and each step has before/after screenshots.

### Phase 23R: Advent look, Run fixes, intervals and voice
Status: **BUILT, phone checks open** (waves 1 to 4 committed 2026-12-04; owner request 2026-12-03, ahead of 23D). Still to check on a phone: how the voice sounds, music dipping, and a locked-screen run.

- **Wave 1 Advent and live screen:** snow cap on the Run cards during an Advent run only, one light string on the main card; live run screen fits without scrolling; splits show last (gray), fastest (green), slowest (red), each split once
- **Wave 2 Run records (ship a build after this):** deleting a run stays deleted after relaunch and sync (and Apple Health doesn't re-import it); PRs recomputed from the full history on save, sync, import and delete, each remembering its run; tappable PR chips open the run; history opens on the last 7 days with month / 30 days / all, PR badge on rows, totals on top
- **Wave 3 Run/walk intervals:** own run and walk lengths (presets and custom), saved; spoken at every switch; current interval and countdown on screen; interval splits on the summary
- **Wave 4 Voice for Run and Workout:** a drawer per mode with independent callouts, master Voice on/off tied to mute, music dips only while speaking, Test voice button. Background audio needs a new build and an App Review note. Nicer voice (owner 2026-12-03, "if possible"; applies to wave 3 callouts too): default to the best English voice on the phone (premium or enhanced) instead of the plain system one, more natural wording and pacing, remember the chosen voice
  - Buttons (owner 2026-12-03): built early, see "Live screen buttons and cards" below. The voice pop-up grows with this wave

Wave 3 decisions (owner 2026-12-04): repeats until the run ends by default, or a set number of rounds (then "Intervals complete" and the run keeps recording); no warm-up or cool-down; each step in time or distance; an "Intervals" row below the plan card and Start Run, shown only when the Intervals run type is picked, opens the drawer (changed by owner 2026-12-04); presets 1:00/2:00, 2:00/1:00, 3:00/1:00, 5:00/1:00 plus Custom; 3-2-1 buzz before a switch; a plan day with its own intervals wins

Owner-reported 2026-12-04: ending a run played the goal cue, "keep going" and the summary back to back. End now cuts off earlier cues so only the summary is spoken, and the goal cue is shorter

Wave 4 decisions (owner 2026-12-04): one mute per mode; run voice defaults to each mile (with pace), interval switches and the finish summary; workout voice is off until switched on; voice keeps talking with the screen locked (new build and App Review note)

Live screen buttons and cards DONE 2026-12-04 (owner signed off with wave 3; pulled forward from wave 4; no build):
- Decisions: two small round buttons stacked at the top left of the live map (beside TRACKING on a treadmill); simple pop-ups for now (voice: one on/off switch; sleep screen: one line and Start); Pace, Distance, Splits and interval cards centered and larger
- Seen on the simulator (iPhone 17e): outdoor and treadmill layouts, both pop-ups, mute changes the icon, sleep button hidden while paused, live screen fits without scrolling
- Fixed on the way: the treadmill Time card showed a dot instead of the time; the sleep screen clock could be minutes old; the sleep screen clipped the last digit
- Not seen: Android, light theme, Advent look with the new buttons

Wave 1 DONE 2026-12-04 (owner signed off):
- Snow caps and one light string on the live run screen during an Advent run; live screen fits without scrolling; Last / Fastest / Slowest splits
- Treadmill panel and interval card tightened; denser layout on short screens while intervals show
- Seen in the simulator (iPhone 18 Pro Max and 17e), not on a real phone
- For wave 2: a run never saved or discarded stays in history and counts as done
- Later: no snow caps on Run Complete

Wave 2 decisions (owner 2026-12-04):
- Chips stay Fastest mile, Fastest 5K, Longest run
- Manual and Apple Health runs (no route) can set Longest run only
- PR badge marks current records only
- A run left on Run Complete asks Save or Discard on next open and counts for nothing until then
- History switcher: 7d (default), Month, 30d, All
- Deleting a run leaves Apple Health alone; zeal+ remembers it and never imports it again

Wave 2 built and committed 2026-12-04 (no build yet):
- Seen on the simulator: a logged 9.5 mi run moved the Longest run chip without a restart and the chip opened it; after deleting it and force closing, it stayed gone and the chip showed 8.40 mi; history opens on 7d with totals, All shows PR badges; a run left on Run Complete came back for Save or Discard after a force close, and Discard removed it
- Covered by tests only (`npm run audit:runs`): cloud sync and Apple Health never bringing a deleted run back. Needs a real signed-in phone
- Known edge: a second device still running an old build could re-upload a deleted run

Owner-reported before moving on (2026-12-04; simulator, debug build; committed with wave 2):
- Lag: fixed. Each snowflake and bulb had its own animation, and Home idled at 60-92% CPU. They now move in three layers: Home 17%, Run tab 21%, drawer open 19%, Advent sheet 20-37%
- Crash: no app change. The memory crashes reproduced when the development launcher started the app twice (8 of 8 with an immediate dev link, 0 of 8 plain). Release builds have no launcher; not checked on a phone
- Tab that will not scroll or click: only a brief dead moment reproduced (a swipe the instant a tab opens is dropped; 1 s later it works). No lasting freeze seen, nothing changed. Owner to watch for it on a phone

Wave 3 DONE 2026-12-04 (owner signed off; no build):
- Seen on the simulator (iPhone 17e, simulated GPS route): Intervals row on the Run screen; drawer with presets, custom time or distance, set rounds; the setting survives a relaunch; live card with countdown and round; interval on the sleep screen; "Intervals complete" after 5 rounds with the run still recording; 10 interval splits and totals on Run Complete
- Covered by tests only (`npm run audit:runs`): switching on exact boundaries, catching up after a gap, open-ended repeats, distance steps
- Not heard or felt: the spoken switches, the 3-2-1 buzz and the End fix need a real phone
- Not run: a distance step during a live run, treadmill mode, a plan day with its own intervals winning
- Owner changes 2026-12-04: Skip segment removed; the drawer has no on/off switch, picking the Intervals run type turns run/walk on; seen on iPhone 18 Pro Max
- Distance steps get no 3-2-1 buzz (the switch cannot be predicted)
- Known edge: a mile split and the goal cue can still play back to back when the goal falls on a mile

Owner-reported 2026-12-04: Run tab laggy before and after a run. Looked at, not fixed; owner chose to move on to wave 4 (simulator, debug build):
- App CPU is normal: Run idle 11-13%, live 34%, Run Complete 15%
- Memory: 305 MB on Home, about 870 MB once the Train tab opens (Workout and Run both stay loaded), about 930 MB after a run
- Run Complete builds three maps: the visible one and two hidden ones for the share images
- The Mac was also nearly out of swap. Frame drops not measured; not checked on a phone

Wave 4 built 2026-12-04 (owner approved commit and TestFlight build; not yet heard on a phone):
- Run Voice (Run settings, or the voice pop-up on the live screen) and Workout voice (Settings), each with its own on/off and callouts; one voice choice for both, defaulting to the best English voice on the phone; Test voice
- Seen on the simulator (iPhone 18 Pro Max): both drawers with the agreed defaults, the voice picker, the workout setting surviving a relaunch. The app's system log shows speech starting when each set was logged, when an exercise finished and when a rest ran out
- Covered by tests only (`npm run audit:runs`): callout timing and wording, voice ranking, the finish summary lines
- Not heard: nothing has been listened to. Music dipping, how the voices sound and the locked-screen run need a real phone with a new build
- Not run: a live run with the new callouts, the workout finish summary, "Timer done" (EMOM block only)
- Limits: workout callouts need the app on screen; treadmill runs have no background GPS, so they probably go quiet when locked; the voice choice and workout callouts are saved on the phone only

App Review note for the next build (new `audio` background mode):
> Zeal+ speaks run updates (distance, pace, run/walk switches and a finish summary) while an outdoor run is being recorded, including with the screen locked. To test: open the Run tab, start an outdoor run, lock the phone and move; callouts play over other audio, which gets quieter while the voice talks. Choose callouts under Settings, Run settings, Voice.

Done when: each wave's lines are shown working (screenshot or test), including log, delete, force close, reopen for wave 2 and a locked-screen check on a real phone for wave 4.

### Phase 23: Workout engine accuracy
Status: **PAUSED during Project 2** · Previous marker from 23D (owner 2026-12-04). Existing sign-offs below stand.

Findings: `docs/engine-audit.md`. Ask the owner tappable questions before each wave.

- **23A Safety:** injury, pregnancy, postpartum, disability, chronic pain and level filters, on every path (workout, warm-up, cool-down, finisher, cardio, swaps)
- **23B Split structure:** secondary lifts exist; required movements per split; database tag fixes (pulled forward from 23G, owner 2026-12-03)
- **23C Equipment:** every selectable item recognised; add-ons respect it
- **23D Training plans:** weights, taper and volume, body-part days, rotation, forced cardio
- **23E Timing and rest (DONE, signed off by owner 2026-12-12; shipped in 1.3.0 build 55 on TestFlight):** the chosen time is the whole session (warm-up and cool-down included, owner 2026-12-03); one rest value for screen and timer; reps, ramp-up sets and timed blocks counted
- **23F Styles:** Strength, Bodybuilding, CrossFit, HIIT, Hybrid, Hyrox, Mobility, Pilates, Low-Impact
- **23G Leftovers and database tags:** rest slider, variety, saved workouts, calorie-tracked oddities, Hyrox sled distance; later, popularity from real use and learning from skips

23D decisions (owner 2026-12-04): normal weight is the base (early weeks match it, hard weeks go a bit heavier, only deloads and tapers go lighter); easy weeks have about 40% fewer sets, slightly lighter weight and may end early; the rotation carries on into the next week; plan days follow the Add-ons switches for cardio and recovery
23E DONE (signed off by owner 2026-12-12). Known gaps carried forward, not blockers: rest timer layout, post-run Share/Save/... screen and live-run expanded map not seen on screen; Health route maps from a real Zepp run not seen on a phone; cool-down offer after a real last set, thumbs-down swap prompt and the Undo tap not exercised. Next up: 23F Styles, then phases 28, 31, 32 (owner picks the order).

23D DONE (signed off by owner 2026-12-04; 23E started): `npm run audit:plans` covers weights, easy weeks, body-part days, rotation and add-ons (new `services/planLoad.ts`). HIIT, Hyrox, CrossFit and Low-Impact easy weeks cut 31 to 41% of sets; a Hyrox easy week builds a half simulation, not a full one. Timing mismatches unchanged (31 on both this change and the commit before it, same day). Plans saved earlier get the new weights, easy weeks and body-part days; their rotation order stays as stored.
23E Run tab (owner 2026-12-05, promoted into 23E): the This Week card holds mileage, the trend, the last run and All runs. With no plan started, the buttons sit in their own card under the map: the run type as the title, then hourglass, Change and Start (no plan details); a plan card looks as before. The three personal records are one card with three tappable sections. The location warning card under the start card is gone (the map badge already says Location Required). The separate Intervals row is gone: the start card shows the run/walk lengths while intervals are on. A round glass hourglass left of the run-type pill opens Run Setup for intervals, on every run including the Advent run. Walk is a choice in the run type pop-up (on the Advent card too, which also holds the way out of the challenge). The Train tab always opens on Workout after an app launch. A walk is saved as runType `walk`: it counts toward weekly mileage and the Advent challenge, but not pace, race predictions, pace charts or records.
- **23E Detailed heart rate and pace graphs** (owner 2026-12-05, promoted into 23E): run summaries and workout logs draw every Apple Health heart rate reading over time, with zones from age (220 minus age, else 190), recovery heart rate after 1 and 2 minutes, and VO2 max when Health has it; the pace graph runs over time with the slowest pace at the bottom so walk breaks show. Both graphs draw 70 points over the session and read out under a sliding finger. Runs without Health readings keep the per-split chart. Not wanted: Zepp power, stride, grade-adjusted pace or route.
- **23E Warm-up and cool-down as part of the session** (owner 2026-12-11): the Warm-Up tab is red-tinted glass and the Cool-Down tab blue (tab pill and card header). Start Workout asks `Start with warm-up` / `Skip warm-up`; the warm-up runs in a full-screen one-move-at-a-time focus mode (`components/PrepFocus.tsx`) with `Skip warm-up` always on screen, on the same session clock, and ends in the workout. When the last exercise is logged and the cool-down option is on, an offer opens the same focus mode in blue. Swipe buttons are now small glass discs with no labels; edge swipes move between Workout and Run. Seen in the simulator: the tinted tab, the start choice, the warm-up screen and Skip. Not exercised: the full cool-down offer after a real last set.
- **23E Focus page tools and one-card prep lists** (owner 2026-12-11): the walkthrough bottom row is now back, thumbs up, thumbs down and how-to play on the left with Next movement on the right, 16 pt under Log Set. Thumbs save the exercise preference (Pro); a thumbs-down offers a swap. Warm-up and cool-down lists sit inside the same card as the tab bar with a faint red or blue tint. The count lines ("N of M moves", "N exercises") show only once the workout has started. Seen in the simulator: the bottom row and the hidden count before start. Not exercised: thumbs-down swap prompt, merged card while a workout is running.
- **23E Swipe left, rebuilt** (owner 2026-12-11): exercise rows (`SwipeableExerciseRow`) now reveal three solid iOS-style pills (Info, Swap, Delete with icon and label) with a softer spring, a haptic when the reveal opens and when a drag locks into a full swipe, and a starts-only-when-clearly-sideways drag (18pt) so scrolling and reorder pass through. A full swipe deletes, and the screen shows a `Removed <name>` toast with Undo (restores the workout and the exercise's logged sets; `restoreExerciseLog` in the tracking context). Seen in the simulator (pills, full-swipe delete, Undo toast); the Undo tap itself was not exercised.
- **23E Polish pass** (owner 2026-12-11): Home/Workout tab pill is a native `UISegmentedControl` (iOS glass, dark selected bubble, flat 0.4 wash, fixed width); Edit button sits above the first row when there is no group label; Add to workout turns into a blue Close row when open; focus mode has a red X (confirm) top-left; live-track Cancel replaces Finish when nothing is logged; Winter snow on Home in December and January with a Theme toggle; Badges card and drawer on the profile (Milestones and Achievements below it); Personal Records are three centered cards; Run History icons are colored by run type with a source icon (watch, treadmill, pencil); rest timer has plain -15s / +15s beside the ring and Skip inside it, Weight and Reps shrink to 60% and dim while resting; Last time line is dimmer; post-run actions are Share + Save Run with Discard behind a ... menu (still confirms); expand button on both run maps opens a full-screen interactive map (recenter, map style, and on a live run follow and a stats strip). Seen in the simulator: tab pill, red X and confirm, Edit and Close row, Personal Records, Run History colors, expanded home map and style toggle. Not exercised: rest timer layout, post-run screen, live-run expanded map, light mode.
- **23E Walkthrough next-up** (owner 2026-12-11): the Next Exercise line now always shows above Log Set (not only while resting) with sets and target, e.g. `Bodyweight Squat · 3 sets · 10 reps`; `LAST EXERCISE` on the final movement. EMOM shows the next two minutes (Next / After) with weight and reps. Repeated movements no longer share group or step keys (fixes the red 'two children with the same key' toast). Bigger EMOM text (current move 44pt, target 26pt, Next/After 17pt) and bigger metcon rail rows (AMRAP, For Time, Chipper, Ladder, supersets). Seen in the simulator (EMOM).
- **23E Live-run settings and lighter look** (owner 2026-12-11): (1) a settings button on the live run opens Adjust Run: turn run/walk intervals on from now (distance so far stays a normal run), change their lengths (restarts them from now), turn them off, set/change/clear the distance goal, voice. Engine: `startRunWalkNow`/`stopIntervals`; context: `startIntervalsNow`, `stopIntervalsNow`, `setRunGoal`; tests in `advent-tests.js`. (2) `LIGHT_LOOK` (every phone below iOS 27 and Android): cards, dock, workout menus and the Train frost use solid fills instead of live blur (`components/ui/Blur.tsx`, `GlassCard`), for older phones that lag. iOS 27 keeps glass. Not yet seen on a phone.
- **23E Exercise line follows edits** (owner 2026-12-11): the line under an exercise title now reads from the logged sets: weight · sets×reps (e.g. `135 lb · 3×10`, mixed sets `10/8/6`, mixed weights `95–135 lb`), updating as you change reps, weight or set count. Plan values show until a set exists. Strength, bodybuilding and default rows (`exerciseMetaLine` in `workout.tsx`). Not yet seen in the simulator.
- **23E Advent doors and Health routes** (owner 2026-12-11): a day's runs and walks are added together for the Advent doors (2 mi walk + 2 mi run opens the 4 mile door; different days still do not combine). Runs and walks imported from Apple Health bring their map (new Health route permission; older imports are filled in 8 per sync). Map path lines are a fixed burnt orange (`ROUTE_LINE`, #cc5500) on the live map, run review and share map, not the theme accent. Checks: `npm run audit:runs` (adds `advent-tests.js`). Not yet seen on a phone with a real Zepp run.
- **23E Warm-up and cool-down match the session** (owner 2026-12-05, all styles): main muscles (most sets) are always warmed and stretched, one or two mobility moves then activation moves, unrelated moves left out, each move has its own instructions; moves added for lats, triceps, side delts, forearms and adductors. Check: `npm run audit:warmup`. Not yet seen in the app.

23E decisions (owner 2026-12-04): the chosen time is real gym time (warm-up, cool-down, work, rest, setup and water breaks all counted); heavy main Strength lifts rest about 2:30, other big lifts 1:30 to 2:00, small ones 1:00, with the rest slider still moving it, and card and timer show the same value; ramp-up sets are counted and built for the main lifts as real, muted lighter sets in the set list (changed 2026-12-04 from a text note; they never count toward records, volume or set totals, and collapsed rows stay the same height); when it doesn't fit, pair accessories, then cut sets, then drop the last accessories, main lifts keeping full rest

23A DONE 2026-12-03 (owner signed off):
- One filter (`services/safety.ts`) for workout, warm-up, cool-down, finisher, cardio, race simulation and swap suggestions; search still finds blocked moves, with a caution label
- Injury, disability and chronic pain pick body areas; pregnancy tightens by trimester from the due date; beginners get no advanced or Olympic moves
- Also fixed: About Me and other screens saved the old values, so changes could be lost on restart
- Check: `npm run audit:safety` (4212 workouts, 13 profiles). Generation audit has 34 timing mismatches (was 33; smaller beginner pool at 90 min), for 23E
- For later: some restricted profiles get fewer than 3 exercises; database tags are thin (e.g. deadlift stays with a knee injury, barbell row and trap bar deadlift in pregnancy)
- Seen in the simulator: injury pickers, setting kept after restart, rebuilt workout, caution labels. Not seen: pregnancy, postpartum and disability workouts on screen, plan-day swap sheet, live-track picker, catalog

23B DONE 2026-12-03 (owner signed off):
- Strength and Bodybuilding (`services/splitStructure.ts`): every split gets its required movements; 1 main lift (2 on Upper and Full Body), other compounds are second lifts (6 to 10 reps in Strength); no deadlift on Pull or Upper; no superset with a main lift or two compounds
- Database: stricter injury and pregnancy tags on barbell and heavy lifts; 10 mobility drills back to reps; Inchworm, Star Jump, A-Skip, Butt Kicks, Shuttle Run, High Knees, Mountain Climber counted correctly; Nordic Curl needs a GHD or Roman chair, Chair Step-Up a bench
- Check: `npm run audit:splits` (3456 workouts). Generation audit timing mismatches 33 → 30
- Not possible with no equipment: side delts (and, for some levels, overhead press)
- Still open: Strength isolation work at 3 to 6 reps (23F); cool-down gaps for side delts, forearms and abductors (later)

23C DONE 2026-12-03 (owner signed off):
- One reading of the equipment list (`services/equipment.ts`) for workout, warm-up, cool-down, core finisher, cardio, saved workouts and swap suggestions; search finds everything and says what a move needs
- Dumbbell and kettlebell weights stop at the heaviest owned, with reps raised (up to 20)
- 33 new exercises (no photos or videos yet; starting weights are estimates), 9 new picker items, much larger Commercial Gym preset (unedited old setups pick it up)
- Hip Adduction Machine, Stair Climber and Ring Dip now need the right gear; HIIT runs are 100 to 300 m; a saved gym with nothing in it is bodyweight only (it used to give a full gym)
- Check: `npm run audit:equipment` (2496 workouts, 6 setups). Generation audit timing mismatches 31
- Seen in the simulator: new machines in the picker, "Needs …" labels in the catalog. Not seen: weight cap, cardio and warm-up with limited gear, swap sheets, the empty-gym fix
- Still open: race simulations ignore equipment (23F)

Timing before any change (2026-12-03): warm-up and cool-down on, 33 misses (CrossFit long 10, Bodybuilding short 8, Hybrid short 6 and long 2, HIIT long 3, Low-Impact 3, Strength 1); off, 154 misses (mostly Bodybuilding 49, Strength 37, Low-Impact 27, Hybrid 20). Still to cover: 90-min Bodybuilding with little equipment; 20-min CrossFit, Hybrid, Low-Impact long.

Done when: each wave's audit findings no longer reproduce, shown with sample workouts and checks that stay in the repo; `npm run audit:generation` stays clean with fewer than 33 timing mismatches.

### Phase 22: iOS 27 SDK
Status: **LATER** (deadline April 2027)

- Move the EAS production profile to an Xcode 27 image when Expo offers one; re-check sheets, tab bar, glass; run the device checklist

Done when: an iOS 27 SDK build is accepted and checked on a phone.

### Phase 24: Android release
Status: **LATER**

- New AAB matching iOS; Play listing finished; delete-account page live on zealplus.app; Android pass on a device

Done when: the app is submitted to Google Play.

### Phase 25: Original exercise art
Status: **LATER** (can run alongside other phases since the owner produces the art)

- Lock one 3D style, pilot 20, then replace the 168 ExerciseDB GIFs and fill the 99 gaps

Done when: the pilot is approved in the app; full replacement when no ExerciseDB GIF remains.

### Phase 26: Wearables
Status: **MOVED to Project 3** (owner 2026-12-18; see [PROJECT-3-WEARABLES.md](PROJECT-3-WEARABLES.md))

- Apple Watch app and an Amazfit (Zepp OS) app: workouts and runs, heart rate, sync back. Garmin added. Amazfit goes first.

### Phase 27: Plans overhaul and visual refresh
Status: **IN PROGRESS** (owner promoted the plan-engine work 2026-12-22; the visual list below is still LATER)

Plan engine, Wave 1 (broken things) BUILT 2026-12-22, not signed off:
- [x] Custom 10K runs its full 10 weeks (it stopped at week 4)
- [x] Custom run mileage (`services/runMileage.ts`): at most 10% more per hard week, long runs ease in recovery weeks, tapers before the race; the builder quotes the real start, peak and longest run
- [x] Custom hybrid: safe mileage, and Push/Pull/Legs carries on week to week so legs are trained
- [x] Custom Hyrox: real Hyrox sessions, with simulations only at the end of hard blocks (it used to get plain lifting splits)
- [x] Library deload, taper and percent weeks change the weight, set by set
- [x] Library lifting days respect the health settings (swap, lighten, or drop when nothing fits)
- [x] `scripts/audit/plan-engine-check.js`, part of `npm run audit:plans`

New plans only, except deload weights and health swaps, which reach current plans too.
Known limits: with shoulders set to Avoid, 9 of 53 library lifting days keep fewer than 3 lifts. `audit:warmup` fails at some clock seconds (a 30 min Arms day can get one unrelated warm-up move); it did before this wave too.

Wave 2 (events, progression, race day) BUILT 2026-12-22, not signed off. Owner answers: train for the event, ask for the date, recent time and goal, triathlon to the library and Olympic Weightlifting dropped.
- [x] Each event gets its own training (`services/eventPlans.ts`): races are run plans plus 1 to 2 lifting days, Powerlifting Meet is squat, bench and deadlift, Bodybuilding Show builds muscle, CrossFit Competition is CrossFit, Obstacle Race and Military/Police Test mix runs and circuits. Hyrox unchanged. Triathlon opens the library's five plans
- [x] Race date in both builders: the plan is 4 to 16 weeks and ends on the day, with the event on the calendar, Home, Train and Run. Skippable
- [x] Paces (`services/runPaces.ts`) from a recent time; race-pace runs use the goal; with neither, the level
- [x] Intervals build week to week (`services/runWorkouts.ts`); reps drop and weights rise by phase in custom plans (`services/planReps.ts`)
- [x] Run days no longer fill the Train tab with an unrelated workout, and lifting on a run day no longer ticks off the run
- [x] `plan-engine-check.js` covers every event, level, day count and length from 4 to 16 weeks

New plans only. Free users see events that need a Pro style as locked in the event list.

Wave 3 (library tuning) BUILT 2026-12-22, not signed off. Owner answers: one set on two lifts a week, real times with long days trimmed, Race Prep swaps a strength day for an easy run, muscle plans end on an easy week.
- [x] Muscle plans add 10 to 13% more sets a week instead of about 31%, peak 20 to 25% above week 1 instead of 60 to 67%, and finish on a deload
- [x] Tapers cut the work to 80% or less of the biggest week, and the biggest week is never labelled Taper (5K, 10K, Lift + 10K, 70.3, Ironman, Gran Fondo)
- [x] Hybrid Race Prep: one full-body strength day, intervals, a growing easy run, a circuit of all eight stations, and run + stations
- [x] Circuits play as circuits: station to station, 20 sec between, 2 min after each round
- [x] Dumbbell plans train the back about as much as the chest
- [x] Session times come from the app's own clock (`services/planLibrary/liftTime.ts`); plans with long days say so ("About 50 min, up to 70 min")
- [x] Library lifting days show the lighter lead-in sets other workouts have
- [x] Lift + 10K and Lift + Half: the hard run no longer follows leg day
- [x] The walk-through logs distances up to 2000 m and calories up to 150 (both stopped at 50)
- [x] `plan-library-check.js` covers all of the above

New plans only, except the lead-in sets and the distance wheel, which reach everyone.

Visual refresh (LATER, ideas first):

- Workout and run plans: look, start flow, steps, toasts
- Exercise catalog, equipment selection, Athlete Profile, Home cards

Done when: agreed mockups, then each screen seen built.

### Phase 29: Look-alike glass for every phone below iOS 27 and Android
Status: **SIGNED OFF** (owner, 2026-12-12; the real older-iPhone and Android smoothness check is still unproven and stays on the Phase 30 sweep)

Why: `constants/platform.ts` sets `LIGHT_LOOK = !IS_IOS_27`, so every phone below iOS 27 and all of Android get solid cards and menus with no blur or sheen ("the lighter look"), added to stop old phones stuttering. Those people see a flatter, different app. Real Liquid Glass shipped in iOS 26 but the app only turns it on at 27.

Owner decisions (2026-12-12, tappable answers): everything below iOS 27 plus Android gets the same new look; drawn in layers with NO live blur (translucent tinted fill, soft gradient, the fading light edge and top sheen we already have in `GlassEdge`, at most a static backdrop on big surfaces) so it still runs smoothly; this phase goes first; first-wave surfaces are cards (Home, Train, Run) and drawers/sheets.

Owner decisions, second round (2026-12-12): copy the iOS 27 cards exactly (dark tint, no border, fading light edge and top sheen); NO backdrop (tint only, no glow or snapshot behind the cards); 3 waves (1 switch + cards, 2 drawers/sheets + Plus menu, 3 press feedback, fixes and Android check); testing only on the iOS 27 phone and simulator for now (older look forced on the simulator; no real older iPhone or Android yet, so "feels smooth" stays unproven until one is tried).

Done when:
- [ ] One faux-glass shell used by cards, menus and drawers, set in `theme/` (no hardcoded values), shown when `LIGHT_LOOK` is on; iOS 27 real glass unchanged
- [ ] Home, Train, Run cards and the drawers look like the iOS 27 versions on the same screens, side by side screenshots (forced pre-27 mode on the 27 simulator, since only the iOS 27 runtime is installed) plus Android if an emulator is available
- [ ] Press and open behavior matches (spring, press feedback), no extra lag on scroll
- [ ] The dock Plus menu is one glass card with its rows on every phone (see phase 30 for the Android bug)
- [ ] `audit:theme`, `audit:drawers` and tsc clean; no new live blur layers

Wave 1 DONE 2026-12-12 (not signed off): `FORCE_OLDER_LOOK` in `constants/platform.ts` (dev only; start Metro with `EXPO_PUBLIC_FORCE_OLDER_LOOK=1` to see the pre-27 look on the iOS 27 simulator; also turns off real glass in `GlassView`). `GlassCard` now draws look-alike glass on `LIGHT_LOOK` phones: card colour, a soft light wash from the top, the fading rim and the top sheen, no border, no live blur; tokens in `theme/card.ts` (`card.faux`). Seen on Home, Workout and Run with the older look forced. Not yet matched: the week strip, dock, avatar and Plus button, drawers, menus (waves 2 and 3). The card rim is a touch crisper than real iOS 27 glass; tune from your eye.

Wave 2 DONE 2026-12-12 (not signed off): the dock Plus menu is now ONE glass card with six rows and hairline dividers (`FloatingDock.tsx`, used by every phone without the native iOS 27 bar) instead of six separate pills; the sheet surface on those phones (`BaseDrawer.tsx`, `FauxSheetBackground`) gets the same soft top wash, rim and sheen as the cards. Seen with the older look forced: Plus menu, Build Workout drawer opened from it. Not yet: other pop-ups and menus (`PopupCard`, `Blur` users), press feedback (wave 3). Could not reproduce "Plus does not start building a workout" on iOS (that is Phase 30, Android).

Wave 3 DONE 2026-12-12 (not signed off): one look for every phone without real glass. `theme/surface.ts` holds the values (wash, rim and sheen per kind: card, sheet, menu, popup, control, bar); `components/ui/SurfaceLayers.tsx` is the only code that draws it. Used by `GlassCard`, the drawer sheet (`BaseDrawer`), the shared `GlassView` (so the dock pill, Plus button, toasts, tip banner, pop-ups, mode toggle and swipe rows follow automatically, and the live-blur fallback is gone on these phones) and the Plus menu (through `GlassCard`). New check `npm run audit:surfaces` fails if any other file imports `expo-blur`, `expo-glass-effect`, draws a `<GlassEdge`, or reads the surface tokens. Proof: changing one token (wash colour to red, then put back) recoloured Home cards, the week strip, the dock, the Plus button, the Plus menu and a drawer together. Still hand-set, by design (colours, not surfaces): dividers and chip fills read `colors.glass.*`; plain `colors.card` fills on small rows. Not done: press feedback (spring and press shimmer) and any real older-phone or Android check. Fixes found by the owner on screen the same day: the pill rim drew as an ellipse on the dock, Plus button and Workout/Run toggle (rim radius now capped to half the shorter side in `GlassEdge`); on older phones the Run settings gear sat inside the toggle pill, now its own round glass button beside it like the native bar (`train.tsx`); the live run map was cut off under the overlay header with its Expand button hidden, now the live screen holds the header row's space (`run.tsx`).

Wave 4 DONE 2026-12-12: press feedback for the look-alike glass. `components/ui/PressScale.tsx` (`usePressScale`) gives cards and the Plus button a small spring shrink while held; values in `press` in `theme/motion.ts`; does nothing on iOS 27 (real glass has its own touch response). Seen: cards and the Plus menu still work with the older look forced; the press animation itself is not captured (cannot screenshot mid-press).

Splash and login: `assets/images/splash.png` and `app/login.tsx` (logo-blue.png) are already blue in the code (commit b43c316). The orange splash on the simulator is the OLD native build; the splash is baked into the native app, so it turns blue only after the next native build (EAS builds are blocked until Jan 1 2027; a local Xcode build also works).

Needs: a way to force the pre-27 look on the 27 simulator (a Breaker Panel switch in devFlags), and ideally one real older iPhone and one Android phone for the final check.

### Phase 30: Cross-platform bug and lag sweep
Status: **BUILT, WAITING on a real Android phone and older iPhone** (waves 1 to 3 committed 2026-12-12; owner OK'd moving on)

Wave 1 DONE (`d28daf3`): `WheelPicker` now sits in its own gesture root and uses the gesture-handler list, so a wheel claims the touch from a sheet or page (seen on iOS 27 and the forced older look; the Height wheel turns, the sheet stays put).
Wave 2 DONE (`5fd8f38`): Log a Workout Duration used an iOS-only countdown picker, so on Android it showed nothing; it is now an hours and minutes wheel pair there.
Wave 3 DONE (`4ab7495`): lag pass by code reading. Looping animations (snow, lights, pulses) already run natively; the look-alike glass redrew on every parent update, so `GlassEdge` and `SurfaceLayers` are memoized and the rim ignores same-size layout events. No profiler numbers: this Mac has no older iPhone or Android.
Discrepancy list (iOS 27 vs the rest) was delivered in chat, every item has a fallback; gaps that need a real Android phone: Health Connect, Google Maps, the foreground run-tracking service.
Cosmetic, parked: on the older look the About Me wheels sit on a slightly lighter rectangle (`wheelBg` is `groupSolid`, not the look-alike card colour).

Friend's Android checklist: (1) height, weight and time wheels turn without moving the sheet; (2) Plus shows one card with six rows; (3) Plus > Build Workout starts and finishes; (4) Log a Workout > Duration wheels; (5) scroll Home, Workout and Insights for lag; (6) Health Connect connect and import; (7) a run with Google Maps and tracking with the screen locked.

What a tester on a non-iOS-27 phone found: it feels laggy; scrolling the height picker scrolled the whole screen instead of turning the wheel; the Plus button did not let him start building a workout; the Plus button opened six separate cards instead of the one glass card with six rows that iOS shows.

Plan: a full sweep with the lighter look forced on, then on Android and an older iPhone if available, covering every wheel picker (`WheelPicker`, height, weight, time) inside scrolling drawers, the Plus menu and each of its six actions, the Build Workout flow, lists and long scrolls for lag, and every spot where the iOS 27 path and the other path differ (`IS_IOS_27`, `LIGHT_LOOK`, `Platform.OS`). Findings go in a list here, each fixed or parked with a reason.

Done when:
- [ ] Every wheel picker turns without scrolling the screen behind it, on the non-27 path
- [ ] Plus button opens one card with six rows on every phone, and each row starts its flow
- [ ] Build Workout can be started and finished from the Plus menu on the non-27 path
- [ ] A written discrepancy list (iOS 27 vs the rest) with each item fixed or parked
- [ ] Scroll lag checked on the heaviest screens (Home, Workout, Insights) with numbers or a clear before/after
  - Workout (2026-12-14, `137172e`, `ffb5b78`): screen no longer redraws every second; idle render work 1,830 → 24 ms per 18 s; Log Set redraws only the changed row.
  - Home (2026-12-14, simulator dev build, React Profiler + Hermes CPU samples, 3 cold starts each): scrolling does almost no JS work (two ~1 ms renders over four swipes, no stalls), so scroll lag on Home is not JS. Start-up was the cost: Home kept ~24 drawers mounted but hidden, and each re-rendered on every shared-state change while data loaded. Hidden drawers are now built on first open (`MountWhenOpened`; Profile stays mounted because it records award dates). First render 263 → ~132 ms, start-up re-renders 301 → ~190 ms total (worst 125 → ~65 ms). One ~500 ms start-up stall remains, spread across first-use module loading (much faster in release) and the visible cards; no single hotspot left. Insights not measured yet.

### Phase 28: Run, route planner and guided runs
Status: **BUILT, WAITING on real-phone checks** (was ACTIVE; all 3 waves committed 2026-12-12; owner put Phase 29 first). Waves: 1 module + engine + tests; 2 planner screen, loops, saved routes, entry points (TestFlight build after this wave); 3 guided run, off-route, plan link, gating. Commit and push after each wave.

Wave 1 DONE 2026-12-12 (not signed off): `modules/zeal-route` (Swift `MKDirections` walking legs; compiled and run on the simulator), `services/routePlanner.ts` (legs joined into a route, loop and out-and-back that scale to the target, markers per mile or km, time at the user's pace, wording), `scripts/audit/route-planner-tests.js` (12 tests, part of `npm run audit:runs`). Spike on the real Apple service from the simulator (a Central Park test point): a 647 m leg returned 23 points and 5 turn steps in under a second; a 5K loop came back 4820 m (3.6% short, inside the 5% target) in 0.43 s using 4 legs per try. Found: Apple's step text is plain ('Take a right') and often has no street name, so spoken prompts say 'Turn right in 200 feet' and add the street only when Apple includes it; Apple allows about 50 directions requests a minute, and a loop uses 4 per try (up to 6 tries), so Shuffle is rate-limited in the screen (one loop at a time). Not yet seen: a real phone, trails and parks, a loop in your own area (owner still to name the test area).

Wave 2 DONE 2026-12-12 (not signed off): `RoutePlannerModal` (full-screen map with a bottom glass panel: Tap points / Loop / Out and back, preset chips 1 mi, 5K, 10K, 10 mi plus a stepper, Shuffle, Undo, Clear, Save), `SavedRoutesDrawer` (name, distance, kind, a drawn shape thumbnail, a ... menu to rename or delete), `services/savedRoutes.ts` (phone storage), entry points: a Plan route button on the expanded map, a Routes section in Run Setup (Plan a route, Saved routes), and "Run this route again" on a past run with a GPS line. Pro gate on Loop, Out and back, Save and Saved routes (tap points stays free). Loops now try up to three directions and keep the one that retraces itself least (`routeOverlapRatio`, tests added; 17 tests in `audit:runs`). Seen on the simulator at the Upper Tampa Bay Trail: two tapped points snap to Americana, Honey Hill Dr and Gardner Rd (0.60 mi); a 5K loop from the trail came out as a clean 3.31 mi loop with mile markers 1 to 3 (target 3.11, 6% over); the first version doubled back along Sheldon Rd and went 15% over, which is why the direction picker was added; save prompt, saved list with thumbnail, reopening a saved route, and Run Setup to Saved routes. Not yet seen: the free/Pro gate (the dev flag keeps Pro on), out and back, Shuffle, rename and delete, "Run this route again", Android (routing is iOS only), light mode, other phone sizes. Known limits: a loop can land 5 to 10% off the target in a street grid with barriers (the panel says so past 10%); Apple's walking routes follow paths in parks and may use roads.

Wave 3 DONE 2026-12-12 (not signed off): guided runs. `services/routeGuidance.ts` (pure: where on the line, next turn, spoken heads-up at about 120 m and "now" at 30 m, off-route after two fixes past 100 m, rejoin leg; reads Apple's step text), `services/guidedRoute.ts` (the picked route kept on the phone, listens to the run's GPS itself so prompts keep coming with the screen locked; Ignore and Rejoin), `RouteGuidanceBanner` (glass banner above the live map: arrow, distance, "Right on W Linebaugh Ave", then-line; amber Off route with Rejoin route / Ignore), the planned line drawn lighter under the live line (live map, expanded map, and a preview on the idle map), a "Run this route" button in the planner (Pro), a chosen-route row in Run Setup with Remove, and a Route row on a planned run day (`services/planDayRoutes.ts`; Start Run that day begins guided unless a route was picked by hand). Tests: `scripts/audit/route-guidance-tests.js`, 11 tests, part of `audit:runs`. Seen on the simulator with a fake GPS along a real 3.1 mi loop at the Upper Tampa Bay Trail: "350 ft, Right on W Linebaugh Ave, then right" at 110 m out; "Now" at the corner; amber "Off route, 480 ft away" with Rejoin and Ignore at 146 m off; Rejoin found a walking route back and guided it; the banner and planned line cleared when the run was discarded; the picked route survived an app restart; Route row and saved-route picker on a plan day. Found: Apple's step text includes "Walk over the bridge", "Proceed to the route" and "Arrive at the destination" at every pin, so only left, right, bear, sharp and U-turn steps are prompted and a turn in the first 15 m (the way to set off) is skipped. Not heard: the spoken prompts (the simulator has no way to play them back here; the wording is tested). Not yet seen: a real outdoor walk or run, the free/Pro gate (the dev flag keeps Pro on), a plan day starting guided end to end, Android (routing is iOS only), metric wording on screen, light mode.

Status before this: **LATER** (spec approved by owner answers 2026-12-12; builds after 23E sign-off). Shoe tracking, goal chips, audio and auto-pause shortcuts and "fill GPS gaps from Health" moved to the Run tab parking lot.

Goal: plan a route on the map, save it, and run it with the planned line, turn prompts and an off-route warning.

Owner decisions (2026-12-12):
- **Start from**: a "Plan route" button on the expanded map, a row in Run setup / Run plan, and "Run this route again" on a past run.
- **Build**: tap points that snap to streets and paths; "Loop from here" for a chosen distance (1 mi, 5K, 10K, 10 mi, custom); out and back. Loops prefer quiet streets and paths, give one best loop with a Shuffle button.
- **Routing**: Apple MapKit directions (walking), no key, no cost. Needs a new native module `modules/zeal-route` (Swift wrapper around `MKDirections`, like zeal-native-sheet); native rebuild and a TestFlight check. Loop generator is our own: pick out-and-back or ring waypoints around the start at the right radius, ask MapKit for the legs, measure, adjust radius until within about 5% of the target.
- **While planning**: distance and estimated time (from the user's usual pace), mile / km markers on the line. Units follow the app's setting.
- **Saved routes**: on the phone, with a Saved Routes list (name, distance, thumbnail map). Shaped so a later Supabase sync (Phase 29) can be added.
- **Run plans**: a planned run in a training plan can carry a chosen route and start guided.
- **During the run**: planned line (lighter) under the live burnt-orange line; on-screen next turn ("Left on Main St in 200 ft"); spoken turn prompts through `runAudioService`; off-route warning at 100 m with a re-route offer. Route line, turn list and street names are stored with the route so guidance works with no signal (the map may be blank).
- **Tiers**: Free = tap points and save nothing beyond the current run; Pro = loops, out and back, saved routes, guided turns, plan link. Gate through `proGate.ts`.

Plan:
1. Spike `zeal-route` (walking directions between 2 to 10 points, steps with street names) and read back distance. Decide the loop algorithm from real results.
2. `services/routePlanner.ts` (waypoints to legs to route, loop generator, markers every mile / km), `services/savedRoutes.ts` (AsyncStorage store, thumbnails), tests in `audit:runs` for the loop distance and marker maths.
3. Planner screen: full-screen map mode on `ExpandedMapModal` (tap to add, drag to move, undo, clear, distance and time chip, Loop / Out and back sheet, Shuffle, Save).
4. Entry points: Run setup row, plan day, history "Run this route again".
5. Guidance: `routeGuidance.ts` (next step, distance to it, off-route check at 100 m, re-route), banner on the live run screen, spoken prompts, planned line under the live line in `RunMap`.
6. Gating, unit handling, empty and error states (no route found, no signal, location off).

Risks: MapKit walking directions are weaker on trails and parks; a loop can come out lopsided; spoken prompts must not fight with music or heart-rate cues; guidance must keep working with the screen locked (background location already runs).

Done when:
- [ ] Simulator: plan by tapping, make a loop, shuffle, save, start a guided run and watch turns advance on a simulated GPS route
- [ ] Real phone: one outdoor walk or run with spoken prompts, and an off-route test at 100 m
- [ ] Screenshots of every planner state: empty, building, loop options, saved list, in-run banner, off-route warning
- [ ] Free vs Pro gate check (free: tap points only; Pro: loops, save, guidance, plan link)
- [ ] A planned run in a Run plan starts guided
- [ ] `tsc`, `audit:theme`, `audit:drawers`, `audit:runs`, `check:release` pass

## Project 2: Friends and Community
Status: **ACTIVE** · P2-2c. Owner signed off P2-1 with remaining device checks carried forward. [Prototype](project-2/prototype.html) · [Baseline and test plan](project-2/P2-1.md). [P2-2a switch and release guard](project-2/P2-2a.md) implemented with 10 passing local tests. Signed builds and device checks remain open. [P2-2b implementation and simulator review](project-2/P2-2b.md) approved by owner. P2-2c started with signed-build and device checks carried forward.

[Phase-by-phase build plan and shared handoff](PROJECT-2.md#shared-handoff) · [Community product roadmap](project-2/COMMUNITY-DIRECTION.md) · [Owner questions and idea bank](PROJECT-2-WORKSHOP.md)

The first proposed pilot lets friends send a workout, start their own version, share a finish and repeat together. Shared runs, plans, a feed, challenges, live partners, clubs and public discovery follow in stages. Owner approved Home · Train · Run, with Community between Home and Train when enabled. Keep Community off for now. Training Score stays on Home. Require one master switch to hide Community while preserving Home, Train and Run for unrelated releases. Prove the off path before adding social features and at every phase. Remaining scope and order await review.

Done when (project level): the owner approves the data and privacy spec, then signs off each adopted phase against its evidence and checklist. This file controls activation.

### Phase 43: Focus mode set bar, finish and last-workout weights (owner-promoted 2026-12-20)
Status: **SIGNED OFF** (owner, 2026-12-22). Built in `8c7adf0`; the boxes below were not re-checked one by one at sign-off.
Plan: `design/focus-mode-plan.md`. Artboards: `design/focus-mode-redesign.html`.
- [ ] Weights: every recommendation (wheels, generated plans, Modify, added exercises, all styles) comes from the last finished workout of that exercise plus the 1RM from the best set
- [ ] Focus mode: one-line muted set bar with a + at the end, Next up under Log Set, name and wheels mid-screen, borderless superset list with weight x reps on both rows
- [ ] Exercise done: short check, then straight into the next exercise with rest running (auto-advance bug fixed)
- [ ] Last set of the workout: no rest timer, "Workout complete" check, glass Finish workout button
- [ ] Triceps missing on the finish screen muscle map
- [ ] Pre-start list edits carry into focus mode (done, uncommitted)

### Phase 44: Finish the paywall
Status: **ACTIVE** · Waves 1 and 2 built, neither signed off. The redesign (glass on grain, five pages, opens on what was tapped) is built.

Wave 1, fixes needed before the next App Store release. BUILT 2026-12-22, not signed off (`services/paywallOffer.ts`, `npm run audit:paywall`). Seen on the simulator: live no-trial state from RevenueCat's test store, and faked trial and no-connection states. Still to check on a phone: a real App Store price, a new Apple ID getting the trial, and one that has used it:
- [x] The trial offer shows only to people Apple will give one to; everyone else sees the plain monthly price (unknown counts as no trial)
- [x] The price comes from the App Store in the person's own currency (dev builds show the test store's $0.99); while it loads or fails, the button never shows a wrong or empty price
- [x] The "Pro Training Style" pop-up on Home follows the same trial rule

Wave 2, the pitch. BUILT 2026-12-22, not signed off (`services/firstWeek.ts`, `services/trialReminder.ts`, `components/paywall/FirstWeek.tsx`). Seen on the simulator with a faked trial. Still to check on a phone: the reminder prompt after a real sandbox trial:
- [x] First page is "Your first week on Pro": a real week from the plan builder and workout engine, using their level, equipment and session length; tap a day to see the workout. Sign-up doesn't ask for training days, so everyone sees four
- [x] Trial timeline (today, day 5, day 8) and a real day 5 reminder. Promise the reminder only when notifications are allowed; cancel it if the trial is canceled or the person is already paying
- [x] Locked features open the paywall directly, without the "See Pro" alert first
- [x] Progress page shows their own last 8 weeks once two of them have lifting; before that, bars labelled "Example" (instead of a screenshot)

Owner's answers (2026-12-22): the week goes first, before styles; Hybrid (lifting and running) when nothing was tapped, otherwise the tapped style; a day opens the full workout, nothing blurred; the reminder is offered right after the trial starts, and the timeline says "We can remind you".

Done when: every line above seen on the simulator as a free user; trial and no-trial checked with sandbox accounts on a phone; `tsc`, `audit:theme`, `audit:drawers`, `check:release` pass.

### Phase 45: Coach, a plan that changes when life does
Status: **ACTIVE** (2026-12-22). Wave 1 **signed off 2026-12-22**. Wave 2 **dropped 2026-12-23**. Waves 3 and 4 **built together 2026-12-23** (owner's request), waiting for sign-off. Questions before each wave.

Why: Zeal has lifting, running, race dates, muscle readiness, injuries and equipment in one place, but a started plan barely reacts. On a missed day `handleMissedDays` (`services/planEngine.ts`) returns "will slide forward" or "will be repeated"; `ActivePlanDrawer` shows the sentence and no code was found that moves anything.

Rules for every wave:
- Suggest, never change silently: one card on Home with the change, the reason, **Accept** and **Keep original**. At most one card a day. Accepted changes can be undone.
- Fixed rules, not generated text, so each one can be tested. No "AI" wording.
- Never move the race date, never exceed the weekly mileage limits in `services/runMileage.ts`, keep hard runs away from leg day, respect health settings.
- A lifting plan and a run plan can be active together (`activePlan`, `activeRunPlan`); the coach looks at both.
- Finished days are never rewritten. Changes survive a restart and sync like the rest of the plan.

Wave 1, missed days really move:
- [x] New `services/planCoach.ts`: takes the schedule, missed and finished days, returns a proposed schedule plus a reason
- [x] One missed day moves to the next day that fits, or is dropped when nothing safe fits; an easy run is dropped before a long run or a main lift
- [x] A missed week repeats when there is time; with a race date it picks up at a safe load instead
- [x] Two weeks or more offers a restart of the current phase
- [x] Home card with Accept, Keep original and Undo; Train, Run and the week strip follow. Reminders are not tied to single plan days today, so there was nothing to move
- [x] The plan screen only says what the app will do
- [x] New audit covering every library plan and custom plan type against 1, 3, 7 and 14 missed days

Wave 2, tired days: **DROPPED** (owner, 2026-12-23). The app can't know when someone is tired, so it doesn't guess.
- [x] Removed the automatic lighter day that already existed (`services/adaptivePlanOverride.ts`): it cut a plan lifting day to about 60% of its sets when any muscle was under 50% ready or the last five workouts averaged 7.5 or more effort, and normal Home never said so. Scheduled easy weeks stay. The small adjustment from the effort people rate themselves (`stage8FeedbackAdjustment`, 10% fewer or 5% more sets) stays

Wave 3, travel:
- [x] "Away until Sunday" with a gym type rebuilds only those days, then returns to the normal gym (`services/planTrip.ts`, `hooks/useTravel.ts`, `TravelDrawer`)
- [x] Days you can't train: those sessions move to a day that fits, or are skipped. The screen shows every change before it is saved, and End trip now puts back what is still ahead

Wave 4, race paces and the Sunday recap:
- [x] Clearly faster or slower runs offer new paces (`services/runPaces.ts`), from several runs, never one
- [x] Sunday recap: what got done, what changed, what is next; builds on `scheduleWeeklySummary`, which now carries the week's real numbers (it always sent the empty message before)
- [ ] On a phone: the Sunday 7 pm notification arrives and tapping it opens the recap (the simulator has notifications off for the app)

Owner's answers (Wave 1, 2026-12-22): Pro only, free users just see "You missed X yesterday."; the coach has the owner's model as its face; plans already started are included; the card shows the next morning; it is one slim line with the suggestion, slides in once, and expands in place to answer; when the answer is to skip a session nothing shows on Home and the plan screen says why; a missed week with no race date repeats and the plan ends one week later.

Owner's answers (Waves 3 and 4, 2026-12-23): Travel starts from the plan screen only, and Home shows a slim line while away; people mark the days they can't train; new paces change training runs only and the race goal stays; the recap is a Home card from Sunday 5 pm through Monday, plus the Sunday notification when Weekly Summary is on.

Wave 3 and 4 limits: with 3 or 4 sessions a week about 70% of single days off find a new day, with 5 or 6 most are skipped. New paces need three hard runs (tempo, threshold, intervals) in a row at least 3% off the plan, change by 5% at most, and stay quiet in the last 14 days before a race. Library run plans have no target paces, so they never get a pace card. Easy runs and runs typed in by hand don't count.

Wave 1 limits: Undo works the same day, on the phone that accepted. Swims, rides and circuits have no finish button, so they only count as missed if the person has logged one on that plan. A missed session never lands beside the other active plan's hard run or leg day, so busy weeks often say "skip it and carry on".

Done when, per wave: its lines are true, the audit passes, screenshots given, owner signs off.

### Phase 46: Change a workout midway
Status: **BUILT, awaiting sign-off** (2026-12-26; planned 2026-12-22, promoted from the "Wow" ideas).

- [x] A button during a workout: **Short on time** (10, 20, 30 min left), **Something hurts** (pick the area), **Equipment is taken**
- [x] Only the unfinished part is rebuilt; logged sets stay. Main lifts are kept over accessories when time is short
- [x] "Something hurts" reuses the health swaps in `services/safety.ts` for this session only, and says to stop if it hurts
- [x] Preview before it applies, and one-tap undo
- [x] Works in List and Focus mode, including supersets and circuits; timed formats such as EMOMs get a clear answer even if it is "not for this one"

Chosen while the owner had it running without stops (2026-12-26, open to change): the button is called **Adjust**, beside Edit in List and at the top left in Focus. Free for everyone, since part of it is about safety.

How it works: `services/midway.ts` (rules), `services/midwayUndo.ts` (undo), `components/workout/AdjustWorkoutDrawer.tsx` (sheet), tests in `npm run audit:midway` (`DAY=n` tries another day).
- Short on time: the next main lift gets two sets before anything else; cardio and cool-down give way first; a long circuit can lose stations. Clock and round formats (CrossFit, HIIT, Hyrox, Cardio, Mobility, Pilates, EMOM and the like) say it isn't for them.
- Something hurts: moves that load the area are swapped or left out for this workout only, and later swaps in the same workout keep avoiding it.
- Equipment is taken: only the next lift that needs it changes.
- Checked over 40 days of generated workouts (about 9,600 cuts): all but 6 days' worth of odd cases land within 10%. The misses are single Hybrid circuits with a few long stations left, 1 to 3 minutes short; the preview shows the real time.
- Found on the way and fixed: a swapped or added exercise you had never done started from an old rough formula (a single-leg deadlift at 140 lb a hand). It now starts where a newly built workout would (35 lb).

Done when: each choice seen in both modes, the new length lands within 10% of the time asked, tests cover it, `tsc` and the UI audits pass.

### Phase 47: Fun Mode
Status: **ACTIVE** (owner, 2026-12-23: before Phase 46; 2026-12-24: all four waves back to back, no stop between them).

Goal: a switch in Settings that swaps the app into the "one line" look. One glowing line runs through every screen: a heartbeat on Home, the barbell on Train, the road on Run. Off, the app looks exactly as it does today.

Board: https://claude.ai/artifact/1gCuLscahfk3HDjn82nFJR (three tabs, workout list, focus, run in progress). Design only, drawn 2026-12-23.

Owner decisions (2026-12-23):
- The three tabs come first, then the workout and run in progress.
- Full moving 3D: the lifter does the rep.
- Pro. Free users can see a preview in Settings.
- Goes before Phase 46.

Checked before planning (2026-12-23):
- The squat, deadlift and bench files in the Animation Studio share one body and one 56-bone skeleton, each with a 3 second loop. So the app needs one lifter and a small motion file per exercise. Curl, overhead press and row have files too, not opened yet.
- The body is about 200,000 triangles. It has to be slimmed for a phone, from a copy; the studio originals are never changed.
- The flyover module (Phase 39) already draws live 3D light on iPhone, so its approach can be reused.

Rules for every wave:
- A look, not a second app: same data, same buttons, same logic. Nothing is reachable in one look and missing in the other (Advent banner, daily verse, Warm-Up, weekly history all keep a place).
- Starting, logging and finishing never wait on the 3D. If a scene fails to load, the normal screen shows.
- Always dark while on. Reduce Motion and Low Power Mode show a still scene. Scenes stop drawing when they are off screen.
- An exercise without its own motion shows the lifter standing with the right muscles lit, never the wrong lift.
- Only animations the owner has approved ship.
- iPhone first. Android and older builds do not show the switch.
- Colors, type and spacing come from `@/theme`; new values go there.

Wave 1, the switch and Train:
- [x] Settings > App > Fun Mode: a switch for Pro, a preview for free users, remembered after a restart
- [x] Slimmed lifter and the first motions, with the size they add to the app written down: 0.97 MB for one lifter and four motions (back squat, bench press, deadlift, dumbbell curl). Row and overhead press are still In Review in the studio, so they are left out
- [x] Native 3D view: the lifter moves, worked muscles glow, the lifter turns around for back muscles
- [x] Train: exercises as plates, tap one to change the lift, Start, Plan, Shuffle, Edit and Warm-Up all work
- [ ] Speed, heat and battery checked on a real phone (owner; Waves 2 to 4 went ahead without it, 2026-12-24)

Wave 2, Home and Run:
- [x] Home: past weeks as ridges from real training history, today as the big beat, everything else on Home still there
- [x] Run: the week's miles as the road, lit as far as you have run, with the runs still to come as stops
- [x] The line crosses every tab at the same height (35.5% of the screen), with the dock as it is today

Wave 3, workout in progress:
- [x] Focus: the bar loads the real plates, the muscle warms up each set, rest countdown
- [x] List: the winding heartbeat line, one beat per set, with single sets still editable
- [x] Dumbbells, machines, bodyweight, supersets and circuits have a layout in Focus and List
- [ ] Timed formats: CrossFit, Hyrox, HIIT, cardio, mobility and Pilates lists, and EMOM in Focus, keep their own rows and clocks on the night background. A drawn layout for them is not built

Wave 4, run in progress:
- [x] The road drawn from the real route as you run, with splits and the finish
- [ ] Battery test on a real outdoor run (owner); if it costs too much, a lighter version ships instead

Owner feedback round (2026-12-24):
- [x] Drawers are glass in Fun Mode, tall ones included. Still their own look: the Advent sheet, the exercise picker inside a workout, and plan photo headers
- [x] Home's upside-down heartbeat removed, the rows behind it kept
- [x] Day labels sit in the right place on a cold start and after switching Fun Mode on; the weight and reps numbers in Focus are no longer clipped
- [x] Swipe between Home, Train and Run. Off during a workout or a run
- [ ] Cleaner Home, Focus and List: drawn in `design/fun-mode-cleaner/`, waiting for the owner's go. Ideas on the same board (not scheduled): the year as ridges, a finished workout as a poster, a gold line for a new best

Owner feedback round (2026-12-26, not Fun Mode only):
- [x] Weights held one in each hand say "lb ea" (dumbbell bench press 40 lb ea). Lifts done with one dumbbell, such as a goblet squat, stay "lb". The rule is in `services/dumbbells.ts`
- [x] Glass drawers switch in Color Theme, for the regular look. Off by default; Fun Mode is always glass. Same three exceptions as above
- [x] Medals in the profile and Badges are the medal alone, no ribbon. The full medal page keeps its ribbon
- [x] Monthly challenges on Home before January: the card now shows both with "Starts January 1". They had only shown in December in test builds
- [x] Dynamic Island fixes, listed under Phase 38
- [x] Today's workout and its name stay the same when the app is closed and reopened with a plan active
- [x] Superset rest starts once every movement has done the round, in the list, walk-through, Live Track and Dynamic Island. Finishing the first movement no longer starts one, and a rest left over from the last round ends when the next set is logged
- [x] Showcase is always one row of four at most. Pin up to three in Badges (Pin medals); the newest of the highest medals fill the rest. Rules in `services/showcase.ts`
- [ ] Owner check on the phone

Done when, per wave: its lines are true, Fun Mode off matches today's screens (before and after screenshots), `tsc`, `audit:theme`, `audit:drawers`, `audit:runs` and `test:community` pass, and the owner signs off.

### Phase 48: Keep a run when the app closes
Status: **BUILT, awaiting a real run** (2026-12-26). The bug is written up in the Parking lot under "A run is lost if the app closes in the middle of it".

- [x] Reopening the app mid-run brings back the distance, time, splits and map line
- [x] Resume restarts GPS and carries on; the gap while the app was closed is not counted as distance
- [x] An empty run can never be saved over one that has data
- [x] Resume, Save or Discard shows wherever the app opens, not only on one page
- [x] The run's goal comes back too, and Home offers the run without opening the Run tab first

Done when: a run closed partway comes back whole in the simulator with a simulated route, a test covers the overwrite, `audit:runs` and `tsc` pass, and the owner has tried it on a real run.

Built 2026-12-26:
- Second cause found and fixed: pausing, switching apps and coming back wiped the route (300 points became 0 in the test). Distance and map now survive it.
- The question is "Pick up your run?" with Resume, Finish, Discard and Not Now. Finish opens the usual summary and ends the run when the app closed, not when it was reopened.
- Running that iOS recorded while the app was closed is added. Ground covered before Resume is not.
- Checked in the simulator on a made-up route: closed at 0.20 mi, came back with 0.31 mi in 1:30, resumed to 0.38 mi, then paused, closed, reopened and finished at 0.40 mi.
- 13 tests in `scripts/audit/run-recovery-tests.js`, part of `audit:runs`.
- [ ] Owner: try it on a real run (force-close the app partway, reopen, Resume)

### Phase 49: Goals that shape workouts
Status: **BUILT 2026-12-26, awaiting sign-off** (owner: "run automatically til all are done").

Goal: two people with different goals get different workouts, on the free tier too.

Checked before planning (2026-12-26):
- The sign-up goal is saved and synced, but nothing that builds a workout reads it. 100 pairs of workouts with and without "Lose Weight", everything else fixed, were identical.
- Sex and body weight change the suggested weights only. In the same test, exercises, sets and reps matched 100 of 100.
- Sign-up never asks sex or weight, so everyone starts as a 160 lb man. One intermediate example: squat 190 lb for 4 reps, against 105 lb for 6 reps for a 140 lb woman.
- About Me lets people tick several goals, from its own copy of the list.
- The existing cardio add-on is a 20 minute block, too long for a finish.
- The plan finder has no weight loss or toning answer, and the library has no plans written for them.

Owner decisions (2026-12-26):
- The goal shapes every lifting day (Strength, Bodybuilding, Hybrid), free and Pro. HIIT, CrossFit, Hyrox, Mobility, Pilates and set plans keep their own rules.
- Add Tone Up and keep the six goals there now.
- Sex and weight go on one sign-up page that can be skipped. Skipping gives lighter first weights.
- Current users are asked once on Home. Nothing changes until they confirm.
- Focus areas are optional, in About Me, up to two, built last.
- Lose Weight and Tone Up get a short cardio finish, taken out of the chosen time, and it can be turned off.

Draft numbers (starting point, owner to approve sample workouts in Wave 2). Rest is main lift / other big lifts / small lifts:

| Goal | Main lifts | Other lifts | Rest | Finish |
| --- | --- | --- | --- | --- |
| Get Stronger | 3 to 6 reps | 6 to 10 | 2:30 / 2:00 / 1:00 | None |
| Build Muscle | 6 to 10 | 8 to 15, more sets | 2:00 / 1:30 / 1:00 | None |
| Tone Up | 8 to 12 | 10 to 15 | 1:30 / 1:15 / 0:45 | About 5 min cardio |
| Lose Weight | 8 to 12 | 10 to 15, more supersets | 1:15 / 1:00 / 0:45 | 8 to 10 min cardio |
| Better Conditioning | 8 to 12 | 12 to 15 | 1:00 / 1:00 / 0:45 | About 10 min cardio |
| Improve Flexibility | As the style has it | As the style has it | As the style has it | Longer stretch |
| Sport Performance | 3 to 6, a jump or throw first | 6 to 10 | 2:30 / 2:00 / 1:00 | None |

Rules that win over the goal: health and injury limits, beginner rep floors, each lift's own safe rep range, a plan's own goal, and anything changed by hand for that day.

**Wave 1: right first weights** (built 2026-12-26)
- [x] Sign-up page for sex and weight, with a line saying they set the starting weights, and Skip
- [x] No answer means the lighter starting weights, never the 160 lb man
- [x] The Home profile card doesn't ask again for what sign-up already has
- [x] People already signed up keep their logged weights
- Also covers guests who skip sign-in. No answer means the lighter table at 135 lb until they say otherwise.

**Wave 2: the goal builds the workout** (built 2026-12-26)
- [x] One rules file for goals (reps, sets, rest, finish), read by the workout builder everywhere a workout is made
- [x] A short cardio finish of 5 to 10 minutes using the equipment they have; the total stays inside the chosen time
- [x] Tests: goals give different workouts, the time still fits, and health limits still win
- [ ] Sample workouts for each goal shown to the owner (the owner said to run on without stopping, so they come with the final report)
- Rules: `services/goalRules.ts`. Tests: `npm run audit:goals`.
- Numbers changed from the draft: small lifts are 8 to 12 reps for Get Stronger and Sport Performance (6 is too heavy for a lateral raise). "More sets" was dropped for Build Muscle: the session is fitted to the chosen time, so longer sets leave no room for extra ones.
- Pull-ups, dips and other hard bodyweight lifts stay at 6 to 10 reps for every goal, because they can't be made lighter (found in the sample workouts: Tone Up asked for 15 pull-ups).
- The finish is 5 minutes in a 30 minute session, up to 8 at 45 and up to 10 at an hour. Under 30 minutes there is none. It is switched off in Settings or Modify ("Short cardio finish"), and the 20 minute cardio add-on replaces it.
- Plan days follow their plan, whether it came from the library or was built. A goal does nothing until it is confirmed: 648 workouts with no goal came out identical to the build before this wave.

**Wave 3: choosing it** (built 2026-12-26)
- [x] Tone Up in sign-up and About Me, from one shared list; About Me picks one main goal
- [x] The one-time Home card for current users: confirm or change
- [x] The workout says what the goal did, in a few words ("Tone Up: 10 to 15 reps, short rests")
- [x] Changing the goal offers to rebuild today's workout, never one already started
- Also: signing out clears the goal, so a second account on the phone never trains to the first one's. Focus names the cardio finish when the lifting is done. Heavy lifts such as a deadlift are never supersetted by a goal.

**Wave 4: plans and focus areas** (built 2026-12-26)
- [x] The plan finder starts from their goal, with Tone up and Lose weight as answers. Both point to the muscle and lift-and-run plans already in the library; no new plans in this phase
- [x] Building your own plan starts from their goal
- [x] Focus areas in About Me: a little more work for up to two areas, without skipping the rest of the day
- "For you" in Start a Plan follows the goal too. Runners still see runs.
- Rules: `services/focusAreas.ts`. A focus adds a set to the lifts that train it, and can bring in one lift when the small one it replaces has its muscles covered elsewhere. Heavy lifts are never the ones replaced, lifts eased for a sore area get no extra work, the time stays inside the chosen length, and days that don't train the area don't change. Plan days ignore it.

Copy: no promised pounds or dates, and nothing that suggests women and men need different exercises. The goal decides, not sex.

Ask before Wave 1: approve mockups of the sign-up page and the Home card.

Done when: the same person gets a visibly different workout for each lifting goal (side-by-side screenshots), the free tier included; a new sign-up who skips the page gets light first weights; current users see no change until they confirm; `tsc`, `audit:generation`, `audit:load`, `audit:timing`, `audit:plans`, `audit:theme` and `audit:drawers` are no worse than before; and the owner signs off.

### Phase 50: Sign-up redesign, your card at sunrise
Status: **BUILT 2026-12-26, awaiting sign-off**. The owner turned down the first look, saw seven drawn options, and approved a mix of two of them ("I like it! Build it!").

Goal: signing up feels like getting something of your own. A dark metal member card sits at the top of every page and fills in with each answer while the sun comes up on it.

Owner decisions (2026-12-26):
- The card and the sunrise together, with a glowing line that bends into a shape for each answer
- A photo can go on the card. It can be skipped, leaving a blank silhouette

Built:
- [x] Sign-in opens on the blank card. Get Started, Apple, Google, Continue as, and Skip Sign In all stay
- [x] Same five questions (name, goal, experience, sex and weight, where you train). The photo is part of question 1
- [x] The photo is the normal profile picture. It is saved only at the end, so backing out leaves an existing profile alone. Change or remove it on the same page
- [x] The finished card has the photo as the sun between the plates of a barbell, plus goal, level, where they train and the month they joined. Without a photo there is a late "Add a Photo"
- [x] It waits for Start Training instead of moving on by itself
- [x] Sex and weight never show on the card, and the page says so
- [x] On the card, No Equipment reads "Anywhere" and Custom reads "My Own Gym"
- [x] iPhone SE has a shorter card and tighter pages, so every goal, the weight wheel and Custom are in sight
- [x] Reduce Motion: shapes and light change at once, and nothing travels
- Code: `components/onboarding/MemberCard.tsx` (the card), `DawnArt.tsx` (its picture), `lineShapes.ts` (the shapes), tokens `dawn` and `memberCard` in `theme/brand.ts`. Tests: `npm run audit:onboarding`.
- Not checked: Android, and a real phone.

Fix (2026-12-27): picking No Equipment, or Custom with nothing ticked, saved an empty list, which reads as a commercial gym (in every build through 94). Sign-up now saves explicit bodyweight only, and so does applying an empty saved gym in Modify Workout. Checked by `npm run audit:equipment`. A profile saved before the fix can't be told apart from a full gym, so those people pick No Equipment again in Modify Workout.

Done when: a new person can finish sign-up with and without a photo on a large and a small phone, everything lands in their profile, the theme and drawer audits pass, and the owner signs off.

### Phase 51: Equipment selector redesign (owner-approved 2026-12-27)
Status: **BUILT, waiting for owner sign-off** (2026-12-27). The owner saw seven drawn options, asked for an iOS-clean version with no icons, and approved the list version ("Yes build").

Goal: setting up a gym and switching gyms take a few taps, and the screens look like Apple's own lists.

Owner decisions (2026-12-27):
- List rows with a tick in front and a detail button behind. No equipment icons
- Gyms switch from a segmented control in the drawer and from a menu on the workout screen
- Sign-up keeps the sunrise look: "Where do you train?" then "Anything missing?"
- Gym names are Commercial gym, Garage gym, Home basics, Hotel gym and No equipment
- Only gyms the person set up are listed. Untouched starter gyms are removed, edited ones stay

Built:
- Equipment drawer: gym switcher and add button, search, exercise count bar, grouped tick lists with Select all / Clear, a detail page per row (dumbbells: Full rack, Adjustable, or Pairs with the heaviest weight), Delete gym
- Gym menu on the workout card when there is no plan. A plan day keeps the plan's own equipment
- Sign-up: the new gym types and an "Anything missing?" page
- Starter gyms nobody changed are removed, and an empty gym list can't wipe cloud gyms before they have loaded
- Fixed: opening the Equipment drawer could overwrite a saved gym (Parking lot, 2026-12-03)
- Fixed: Change Workout replaced a custom equipment list on Apply

Done when:
- [ ] The owner has set up and switched gyms on a phone
- [ ] A workout on a day without a plan follows the gym picked in the menu
- [ ] A new sign-up saves what was left ticked

### Phase 52: Your pass, and exercise choices (owner-promoted 2026-12-27)
Status: **BUILT, waiting for owner sign-off** (2026-12-27, owner: "Build it"). Checked in the simulator; committed as ebd7fcf, in the TestFlight build after 94. Screens are on the design canvas, page "Pass and exercises".

Goal: the profile drawer shows the card made at sign-up, and each exercise can be turned off or asked for more often.

Owner decisions (2026-12-27):
- The full sign-up card replaces the big photo in the profile drawer. Tapping flips it to workouts, miles run, week streak and training score. Sex and weight never show
- No camera button in the drawer header. Tapping the picture on the card adds a photo, or shows the one there with Choose new photo and Remove photo
- Exercise screen: one control under the name, with four choices and a color for each: Never (red), Normal (grey), More (green), Favorite (gold)
- Never means everywhere: workouts, plans, swaps, warm-ups and finishers. More is picked more often. Favorite goes in whenever the day and style fit it
- Current likes become More. Your own dislikes become Never; the 16 moves every profile started with switched off go back to Normal
- A "Reset all to Normal" button in the library clears every choice
- Library: swipe a row for More, Favorite or Never, with All, Favorites and Never tabs
- Never is free. More and Favorite are Pro
- More favorites than fit: they fill up to about half the workout and take turns
- A plan day with a Never move swaps in a similar one for the same muscle and gear

Done when:
- [ ] The profile drawer shows the sign-up card, and it flips to the four totals
- [ ] A move set to Never does not appear in a new workout, a plan day, a swap, a warm-up or a finisher
- [ ] Favorites show up more, take turns, and stay within about half the workout
- [ ] Old likes read as More, your own dislikes as Never, and the old switched-off defaults as Normal
- [ ] Reset all sets every move to Normal

Left as you wrote them, on purpose: your own saved workouts and the workout log. The Hyrox race simulation keeps its official stations.

Checks: `npm run audit:prefs` (25 checks).

Found while designing: today's Dislike ("Recommend less often" on the workout menu) only blocks newly built lifting workouts. Swaps, plan days, midway changes, warm-ups and finishers ignore it.

### Phase 53: Run screen in the light of the hour (owner-promoted 2026-12-27)
Status: **BUILT, waiting for owner sign-off** (2026-12-27). Checked in the simulator. The owner saw the pictures and said "great", and asked for it on TestFlight (the build after 94); phone check still open. Designs are on the design canvas, pages "Home backgrounds" and "Run screen".

Goal: the normal Run screen is laid out like Fun Mode's, calmer, with your real map lit by the time of day.

Owner decisions (2026-12-27):
- Home keeps its plain background on Dark and Light. Seven backgrounds and five softer ones were drawn and passed over
- Run: the "Quiet map" design. The week's miles up top, the map in the middle, the next run and Start at the bottom, no card
- The map's light follows the day: night, first light, sunrise, day, sunset, last light, night
- Dark and Light only. Color themes keep the card over the map; Fun Mode keeps its city

How it works: the sun's real height is worked out on the phone from the place and date (`services/daylight.ts`), so the light shifts slowly, follows the seasons and glows on the side the sun is on. It never asks for location; without it, the phone's time zone is used. The theme still decides dark or light. A treadmill run shows the light without the map.

Also in this wave: the Warm-Up, Workout, Cool-Down tab bar follows the theme (it stayed dark on Light). The Run screen says Treadmill Ready as soon as you pick Treadmill (it used to say GPS Ready until you pressed Start). The Plan button on the color themes' card has room for its word (it read "Pl…").

Done when:
- [ ] Run on Dark and on Light shows the new layout, and looks right in the morning, midday, evening and night
- [ ] The color themes and Fun Mode look as they did
- [ ] The tab bar on Train is light on Light

Checks: `npm run audit:daylight` (sunrise and sunset within 5 minutes in four cities; the light never jumps).

### Phase 54: Splits that move on, and tab titles (owner-promoted 2026-12-28)
Status: **BUILT, waiting for owner sign-off** (2026-12-28). Checked in the simulator. Needs a new app build (the tab bar is native).

Goal: nobody opens the app to the same split two days running, and the tabs say what they are.

Cause: the split setting held one day ("Pull"), so it was Pull every day. A one-day pick in Change Workout was also kept for good when there was no plan. New accounts started on Push every day.

Owner decisions (2026-12-28):
- The setting offers Auto, Push / Pull / Legs, Upper / Lower and Full Body. Single days stay in Change Workout
- The next day is the next in order, from the last lifting workout done. A missed day does not skip one
- A split or muscles picked in Change Workout are for that day only. Style, time and rest are still remembered
- Tab titles show by default. Color Theme has a switch that brings back icons only

How it works: `services/splitCycle.ts` works out the next day from workout history. Old settings move over by themselves (Push, Pull or Legs becomes Push / Pull / Legs; Upper or Lower becomes Upper / Lower). A plan still decides the split when there is one.

Also in this wave: an app left open overnight builds the new day's workout and moves the date strip on. The Change Workout row is called Today's split.

Done when:
- [ ] The day after Pull opens on Legs, with the same time and style
- [ ] A split picked in Change Workout is gone the next day
- [ ] Home, Train and Run show their names on Dark, Light and Fun Mode, and the switch turns them off

Checks: `npm run audit:splits` (includes `scripts/audit/split-cycle-tests.js`).

### Phase 55: Easier to figure out (owner-promoted 2026-12-28)
Status: **BUILT, waiting for owner sign-off** (2026-12-28). Checked in the simulator on a small phone.

Goal: someone new can change the day, swap an exercise, and take back a set without being shown how.

Cause: a first-time user could not find Swap in Edit, logged a set by accident in Focus with no way back, and unlogging it in the list left the rest timer running.

Owner decisions (2026-12-28):
- Everyone starts on Simple: names on buttons and short tips. Settings > App style > Advanced is icons only with no tips, and it stays
- The split is changed from its title on the Train tab, for today only
- Edit has a swap button on every exercise in both styles. In Simple an open exercise has one too
- Focus has Undo set after logging, and any finished set can be tapped to undo it. Either way the rest stops

How it works:
- `services/simpleMode.ts` holds the choice. Picking a style also turns the tab titles on or off; the Tab titles switch still changes just those
- `components/SplitMenu.tsx` is the title menu. Whole programs (Auto, Arnold Split, Bro Split) stay in Change Workout
- Drag an exercise onto the middle of another and hold a moment to make a superset, or into a superset to join it. The toast has Undo. Rules are in `services/supersets.ts`. Off for CrossFit, Hyrox, HIIT, Cardio, Mobility and Pilates
- Unlogging a set also takes back a record it set (`services/setRecords.ts`)

Also fixed in this wave:
- Unticking the last set of an exercise marked it finished again
- The rest bar said "Rest over" when a rest was stopped early
- Done in Settings rebuilt today's workout even when no workout setting had changed, losing swaps and edits
- Edit showed the wrong rest for a superset whose exercises rest for different times
- The "How to log sets" guide described buttons that no longer exist, and now covers undo

Done when:
- [ ] Legs to Pull in two taps, same time and gym
- [ ] Dragging one exercise onto another makes a superset, and Undo puts it back
- [ ] Swap is easy to find in Edit
- [ ] An accidental set can be undone in Focus and in the list, and the timer stops both times
- [ ] Advanced looks the way the app did before, plus the swap icon in Edit

Checks: `npm run audit:undo`.

### Phase 56: Insights stays free (owner-promoted 2026-12-28)
Status: **BUILT, waiting for owner sign-off** (2026-12-28). Checked in the simulator as a free account.

Goal: free accounts keep Insights and muscle readiness, as in 1.3.0.

Cause: in 1.3.0 the Training Score card on Home opened Insights for everyone. The Home redesign (2528b15) left only the profile row and the "See ... insights" rows, which sent free accounts to the upgrade screen.

Owner decision (2026-12-28): Insights and muscle readiness stay free. The limits inside are unchanged: free sees the last 7 days of Overview and Strength, muscle readiness in full, all Running insights and all awards. Older history, the fitness profile detail and the 8 week training load trend are Pro.

Done when:
- [ ] A free account opens Insights from the profile and from every "See ... insights" row
- [ ] The Pro limits inside still show their upgrade lines

### Phase 57: First exercise open, whole splits (owner-promoted 2026-12-28)

Built, waiting for sign-off.

Done when:
- [x] Train opens the first exercise still to do; closing it sticks, and Edit shows closed rows
- [x] The title menu has "My split" (Push / Pull / Legs and Upper / Lower as one pick each) above today's days
- [x] Change Workout has a "My split" row, and today's split follows it
- [x] Checked across styles (2026-12-28): a Hyrox run is skipped when opening the first row, Edit no longer covers the HIIT time or a Hyrox arrow, and changing style in Change Workout stays on your split
- [ ] Seen on the owner's phone (the grouped menu needs a new build)

### Phase 58: Focus mode dial (owner-promoted 2026-12-28)

Built, waiting for sign-off. Fun Mode and EMOM keep their own screens.

Done when:
- [x] One dial for the weight (or reps, hold, distance): drag it, with a ring that has a piece per set
- [x] Reps have quiet minus and plus; a weight change carries to later sets that had the same weight
- [x] No set, warm-up or round line: the ring shows the sets. Sets are added and removed in List, and a removed set stays removed
- [x] During rest the ring drains with the clock, with minus and plus 15 seconds, Undo and Skip rest; a Next line above the buttons edits the next weight and reps (owner, 2026-12-28)
- [x] Tap the number on the dial for its wheel; dragging still works. The exercise name is centred, the arrow not counted (owner, 2026-12-28)
- [x] Owner fix, 2026-12-29: hitting the reps on every set moves the next weight up a step; the exercise card's numbers come from the same calculator, and a tap on a graph day shows its sets
- [x] View top right. Along the bottom, Stop and Swap (Undo while resting) as their own round glass buttons, and a wide Log set or Skip rest; titles in simple mode, icons alone in advanced, Back and View included (owner, 2026-12-29)
- [x] History graph keeps your first ever day, then the four most recent
- [x] Supersets list both names; tap one to do it first; rest comes after the round
- [x] Dots above Log set, scrubbable; no up-next line
- [x] Back top left goes to Home with the workout still going (Resume Workout there); List top right. Stop and Swap are icons at either end of the bottom row; Adjust stays in List (owner, 2026-12-28)
- [x] Tapping a finished piece of the ring unlogs that set
- [ ] Seen on the owner's phone (dial drag and haptics)
- [ ] Not yet seen running: circuits of four or more, holds and distance, the Finish screen with cardio, EMOM

### Phase 59: Lift, run or both (owner-promoted 2026-12-29)

Built on the branch `lift-run-both`, not seen in the simulator yet. How it works and what to look at: [docs/lift-run-both.md](lift-run-both.md).

Owner decisions (2026-12-29): one Lift, Run or Both switch; asked at sign-up in one tap; people already here start on Both; for Run, lifting stays on Home as a small line; for Both, the workout and the run are the same size with the workout on top; a runner with no plan gets a run for today; nothing about the tabs changes. On a day with only a run, the run is on top.

Done when:
- [x] The pick is saved with the profile and syncs; no pick reads as Both and changes nothing else
- [x] Home's Today card for each pick, with live, done and rest days, in Fun Mode too
- [x] A run for today from the runs already logged, with why, other lengths, No run today and Start a run plan; Go to Run sets the Run screen up with it
- [x] Sign-up asks it, with running goals and How often do you run? for runners; the member card carries it
- [x] The switch at the top of the profile, and the question once on Home for people already here
- [x] For runners: the daily reminder, welcome sheet, Home tour, Challenges and For you talk about running; where they train is asked at their first workout
- [x] Starting a plan for the other side moves the switch to Both and says so
- [x] `npm run audit:sides`, and the other checks no worse than before
- [ ] Seen in the simulator for each pick, on Dark, Light, a color theme and Fun Mode
- [ ] Owner sign-off

Later: tapping a coming day to plan a run; Insights and Log Activity opening on running; a running goal in About Me; the reminder's name in Settings; a week of runs on the Pro screen; Fun Mode on a small phone; running answers in Help.

### Phase 60: Keep a workout when the app closes (owner-promoted 2026-12-29)
Status: **BUILT on the branch `keep-workouts` (from `lift-run-both`), not seen on a phone or in the simulator yet.** The same protection runs got in Phase 48.

- [x] Reopening the app mid-workout brings back the workout as it was changed, every logged set, the clock, a rest still running, ticked warm-ups, records so far, and Adjust's Undo. No new screens: Home says Resume Workout
- [x] Train opens on the same row, or back in Focus mode (same movement) or the guided warm-up (same move)
- [x] Track Live comes back the same way, through Resume Workout and its floating pill
- [x] Sets logged on the Lock Screen while the app was closed are added, with their time
- [x] The copy goes when the workout is saved or thrown away, and stays if saving fails. A copy with no sets never replaces one that has them
- [x] A workout never shows in another account. A damaged copy, or one from another version, never stops the app opening
- [x] `npm run audit:recovery`: 39 tests that run the app's real tracker, close it and open it again
- [x] Type check with the app's packages (2026-12-29, at 0784369): no errors, and no check worse than before
- [x] Home calls an unfinished workout by its own name and length on a plan's rest day (it said "Rest Day" above Resume Workout)
- [ ] Simulator: start, log sets, swap a move, open Focus, force-close, reopen; then the same with Track Live and with a rest running
- [ ] Owner: try it on a real workout

How it works: `services/workoutRecovery.ts` (what is kept, reading and writing it), `services/sessionScreen.ts` (what only the Train screen knows), `context/WorkoutTrackingContext.tsx` (`buildSession`, `bringBack`). Logged sets are written at once, everything else within a third of a second, the clock every ten seconds.

Chosen on the way:
- Time while the app was closed is not counted, as for runs. The clock waits until the workout is opened again.
- A workout left overnight or for days waits on Home until it is finished or discarded, as one does today when the app stays open. Until then the Run tab stays hidden and today's workout isn't built. Finished without logging more, it is saved on the day it was done.
- Not kept: an EMOM's minute clock (its logged stations are), a Track Live list that was never started, and a question or drawer that was open.

### Apple Watch before Amazfit? (open question, 2026-12-22)
The owner chose Amazfit first on 2026-12-18 and that stands. Suggestion to weigh before P3-1 starts: Amazfit suits the owner's own watch, but more iPhone customers are likely to wear an Apple Watch, and it talks to the phone directly with no cloud step. Both use the same plan and log contract, so P3-0 work is not wasted either way.

### Phase 38: Live Activity and Dynamic Island, finish and prove it (was 31)
Status: **PAUSED during Project 2** (owner 2026-12-16), was PLANNED (found already built 2026-12-11; needs a real-phone check and polish)

Owner decisions 2026-12-16 (look like iOS: glass, native Swift; artboards in a canvas before any Swift):
- Lock screen: Apple's system glass that picks up the wallpaper (not the 82% black tint).
- Rest: a ring drains around the round Log Set button with the countdown inside.
- Accent: the app accent (follows the theme, blue by default), replacing the hard-coded orange.
- Collapsed island changes with what you're doing: lifting shows the set (Bench 3/5) and elapsed time, rest shows the ring and countdown, a run shows distance and pace.
- Artboards cover: lifting (mid-set, rest, last set, done), run (running, paused, auto-pause), walk and intervals (work and recover, rep count). Warm-up is not covered.
- Log Set logs the planned weight and reps in one tap and starts rest.
- Finish: a short "Done" summary card that iOS clears after a few minutes.
- The next exercise shows only during rest.
- Added 2026-12-16 (owner): a skip rest button. Tapping the rest ring now skips the rest (`SkipRestIntent`), so the Log button comes back. In-app rest timer redesign, artboards first (same canvas, third row): List mode loses the big top block for a floating glass pill above the dock (ring, time left, up next, −15/+15). Tap it for a short sheet with a Clock-style ring, −15/+15 on either side, Skip, and rest length in a menu. Auto Rest moves to the workout's ••• menu. The ring goes green → yellow → red. When rest ends: haptic, chime, the pill says Go and fades, and the next set opens. Focus mode uses the same ring.

Owner fixes 2026-12-26 (asked for directly; the phase stays paused):
- [x] Beside music the times read in full instead of dots. The text narrows to fit (checked next to playing audio in the simulator)
- [x] Log is there for the whole rest, inside the draining ring, so a finished rest never blocks it. This replaces tapping the ring to skip the rest: logging the next set ends the rest
- [x] A second tap within 2 seconds of a logged set is ignored, so a double tap cannot log two sets
- [x] The card moves on to the next set by itself after a rest. Limit set by iOS: with the app asleep it redraws no sooner than about 2 minutes after the last update, so a short rest can still show 0:00 until then (seen in the simulator with the app frozen)
- [ ] Owner check on the phone, with music playing

What already exists (found in the code, not new work): `targets/widget/` (ZealLiveActivityWidget with lock screen and Dynamic Island, `LogNextSetIntent`, shared session store), `modules/zeal-live-activity` (JS bridge) and `plugins/withLiveActivity.js`. A workout shows the next exercise and set, a rest line that drains and shifts green to red, a countdown and a Log button; a run shows live stats. The build already signs `com.kodycountryman.zealplus.LiveActivity`.

Owner wish 2026-12-11 (what the lifting activity must show): rest countdown ring, current exercise and set (e.g. Bench 3/5) with what is next, a Log Set button on the lock screen, workout elapsed time.

Plan:
- Check each of the four against the existing layout and list what is missing (elapsed time and set count are the likely gaps; a ring instead of a bar if wanted).
- The widget's fallback accent is the old orange (`#f87116`, hard-coded in Swift); follow the app accent (the blue trial) or the chosen style color.
- Test on a real phone: start, update, rest, Log Set from the lock screen, end, cancel, force quit (no stuck activity). The simulator does not show Live Activities reliably.
- Confirm a run activity updates while the phone is locked and that the 2026-12 Run changes (walk, intervals) show correctly.
- Keep behind a flag until the device pass is clean.

Done when:
- [ ] The four wished items are on the lock screen and in the island (device screenshots)
- [ ] Log Set from the lock screen adds the set and starts its rest
- [ ] A run shows time, distance, pace while locked
- [ ] Ending or cancelling removes the activity; a force quit leaves nothing stuck
- [ ] Accent matches the app; `tsc` and `check:release` pass

### Phase 39: Run Replay (shareable flyover video) (was 32)
Status: **BUILT, WAITING on sign-off** (owner asked for it 2026-12-23, ahead of Phase 46; phone check still open)

Goal: after a run, a short 3D flyover of the route, the line colored by pace, stats counting up, saved as a video to share.

Owner decisions (2026-12-23):
- Look: **Light trail**. A dark satellite world where the run burns across as a wall of light. Height is the hills, color is the pace, and the ground lights up where you have been. This is the only look, so the planned "map style" setting is dropped.
- Privacy: the saved video leaves out the first and last 1/8 mile by default, with a switch to show them. In the app you always see the whole run. The totals stay the whole run.
- Free for everyone. Every video carries the zeal+ mark (the plus follows the app's brand color).
- Opened from a Flyover button on the map in every run summary, and it is the first page when you tap Share.

Built 2026-12-23:
- `modules/zeal-flyover` (new native iOS module): draws the scene itself (SceneKit and Metal over Apple satellite pictures) instead of filming the map, so the player and the video show the same frames and a slow phone never drops one. The sky follows the time of day of the run.
- Each mile sends up a beam with its split, the fastest mile is gold, and the closing shot shows the whole route with the totals and any record.
- Player: play, pause, replay, drag to any moment, a tap you feel at each mile. Reduce Motion opens on the finished route.
- Video: 1080 x 1920, 15 / 30 / 60 seconds, numbers on or off, progress and Cancel, then the share sheet.
- Laps on a track dim so they do not wash out. No connection: a drawn grid replaces the satellite pictures.
- Tests: `scripts/audit/flyover-tests.js` (12), part of `audit:runs`.

Seen on the simulator with made-up runs: road loop, hills, track laps, a rough 40-point route. A 15 second video took about 25 seconds to make and is 19 MB.

Still open (needs a phone and a new build): speed on a real phone, sending to Messages, a real recorded run. iPhone only for now; Android and older builds show no button.

Done when:
- [x] Replay plays for a run with a route (screenshots)
- [x] Line colored by pace; stats overlay matches the run
- [ ] Export makes a playable MP4 that shares to Photos (done on the simulator) and Messages (needs a phone)
- [x] Runs without a route show no replay button
- [x] `tsc`, `audit:theme`, `audit:drawers` pass

### Phase 33: Apple Health import review and All Activity
Status: **BUILT, WAITING on sign-off** (owner asked for it 2026-12-12; real Health data check still open)

Owner decisions (2026-12-12):
- Import pop-up appears only when Health has items Zeal does not. A picker at the top sets how far back (30 days, 6 months, 1 year, all).
- Checklist, all ticked. Each row: type, date and time, distance and duration, source device, mini route map. All workout types are offered.
- Same workout in Zeal and Health (same time window) is hidden and merged quietly: Zeal's data stays, watch heart rate or route fills what Zeal lacks.
- Skip asks again when something new arrives; skipped items stay in All Activity with an Import button.
- Imports count toward PRs, score and streaks.
- Big imports show a progress bar and run in the background.
- Settings keeps Sync now and gets an "Ask before importing" switch, on by default.
- All Activity: bottom row of the first Home card, opens as a drawer that looks like Run History. One list of runs and workouts, grouped by month, with select buttons for time range, type and source, plus search. Row tap opens the full detail. Swipe or long-press: Delete, Hide from stats, Share, Re-sync from Health.

Waves:
- Wave 1 (built 2026-12-12, reworked same day): one Activity drawer with a Calendar | List switch, opened from the calendar icon in the Home strip (icon enlarged; the card row was removed). List has search, then three native pop-up pills (30D / Type / Source). Type is one choice, not several. The Workout tab had no way to open the old calendar, so its unused mount was removed (`FullCalendarModal` is now unused). Not yet: "Not imported" rows, custom date range, swipe actions.
- Wave 2 (built 2026-12-12): with "Ask before importing" on (default, in Settings under the Health row), opening the app scans Health (last 30 days, at most every 3 hours) and opens a review sheet when something new exists: checklist, new ones ticked, 30 days / 6 months / 1 year / All picker, route sketch on runs, Import N or Not now. Skipped items are remembered and shown unticked later; they do not bring the sheet back alone. Import runs in batches with a progress bar and ends with a toast. Same de-duplication as the silent sync; Zeal's copy always wins. Settings also has "Review workouts to import". Seen on the simulator with sample rows only (Health has no data there); the real scan and import need a phone with Health data. Not yet: "Not imported" rows inside All Activity.
- Wave 3 (built 2026-12-12): in All Activity, swipe a row left for a red Delete (asks first), press and hold for Share, Re-sync from Health (only when connected) and Delete; with Health connected, workouts Health has that Zeal does not appear at the top as "Not imported" with an Import button each (follows the Date, Search and Source filters). The Ask-before-importing switch shipped in wave 2. Seen on the simulator: swipe, long-press menu, Share; not exercised: Delete confirm, Re-sync and Not imported rows (they need Health data on a phone). Hide from stats was skipped by the owner decision and is in the Parking lot.

Also shipped 2026-12-12 (run fixes): tap the map on a run summary opens a full-screen map; the pace chart shades stretches with no GPS.
Run fixes found from the owner's 6.00 mi run recorded on Zeal and an Amazfit (2026-12-12, read from the cloud copy):
- Cause of the blank first half: while recording, Zeal kept at most 2,000 points and past that ran shape-based simplification on everything older. A 6 mile run at one point a second crosses that around halfway, so the first half became one point per straight road (100 to 250 seconds apart). Now older points are thinned by time (one every 8 s) at 4,000 points, so nothing collapses. The saved copy was also thinned by position, which kept sparse stretches sparse; it is now thinned by time (`services/routeThin.ts`), so a sparse stretch keeps all its points.
- Best of both: runs already saved with holes get the watch's route added into the holes, never moving or replacing Zeal's own points (`mergeRouteGaps`, runs once per run when the Health copy arrives). Heart rate and calories were already merged this way.
- Records: the cloud shows Fastest 5K 28:07 matches Zeal's full-resolution GPS (the thinned copy gives 28:23, slower, so Zeal was not flattering itself). Longest distance: the run (5.996 mi) lost to a typed-in 6.00 mi from Dec 5 although both show 6.00 mi; two runs that show the same distance now go to the newer one. Fastest times still keep the earlier run on a tie.
- Not fixed: this run's own saved distance and splits were never wrong (they are totalled while running); only the route shape and chart were. If the Amazfit shows a different 5K or distance than Zeal, that is two devices measuring differently, not a bug.

Quick updates 2026-12-12 (owner asked, outside the waves): the splash image is now the blue logo (native splash, shows after the next native build); the login screen's logo is the blue lockup (`assets/images/logo-blue.png`, no longer a remote orange image); the Connect Health step (Home card) and Settings now tell people to tap "Turn On All" before Apple's sheet opens, because an app cannot pre-tick that sheet. A fade or left-to-right sweep from orange to blue on app open was tried and dropped: the blue layer would not draw reliably over the native splash.

Done when:
- [ ] Wave 1 seen on the simulator (drawer, Type picker, workout and run detail opened from it, expanded run map)
- [ ] Waves 2 and 3 built and seen
- [ ] `tsc`, `audit:theme`, `audit:drawers`, `audit:runs`, `check:release` pass

### Phase 40: Exercise catalog redesign (iOS style)
Status: **SIGNED OFF** (owner, 2026-12-14). Built and pushed in d76b047.

Owner asks: redesign the exercise catalog all the way to a native iOS look; give the muscle map in each exercise drawer real contrast.

Owner decisions (2026-12-14): drill-down pages like iOS Settings (muscle groups list, tap one for its page grouped by equipment); rows show name and a gray "muscles · compound/isolation" line, with a small glyph only when liked or disliked; like and dislike by swipe (right like, left dislike, Clear on a marked one) plus a long-press menu; filters: an equipment pull-down (My equipment / All, and which kinds), Liked and Disliked lists, and a Compound / Isolation switch on each group page. The current Muscle groups / Equipment switch goes. Demo framing: owner tried a blurred-fill version and chose to keep the plain edge-to-edge demo (2026-12-14); a demo that runs out of frame gets its GIF replaced instead.

Done so far:
- Muscle map contrast (2026-12-14, not committed): the exercise drawer's "Muscles worked" map and its no-video hero now sit on the near-black `MUSCLE_MAP.card` backdrop, the same as Workout Complete. Seen on the simulator.
- Artboard (2026-12-14): https://claude.ai/artifact/9ioBMUBA8znttAwy1DUcvF with five screens: catalog home, a muscle group page, swipe actions and long-press menu, the filter menu, and the Liked list. **Approved by the owner 2026-12-14 ("perfect").**
- Exercise drawer redesign added to this phase (owner 2026-12-14): the demo header should run almost edge to edge with a top bleed, finished by a thin glass rim that rounds it off. Options on the same canvas; **owner picked A, the glass lip (2026-12-14)**: demo full width from the sheet's top edge, close/share/like/dislike as glass circles over it, the page sliding up over its bottom with a thin frosted band around its rounded top, large title below.

Done when:
- [x] Owner approves the artboard
- [x] Owner picks an exercise drawer header (A, glass lip)
- [x] Exercise drawer header built (2026-12-14, not signed off): demo full width from the sheet's top (`Drawer overlayHeader`, buttons float as glass circles), page slides up over it with a thin frosted band (`LIP_OVERLAP`/`LIP_BAND`, shared `Blur`), muscle map hero when there's no demo, liked/disliked buttons fill blue/orange (`DISLIKE` token), content fades under the buttons once the demo has scrolled away. Stretch on pull not possible: pulling down at the top drags the native sheet closed. Seen on the simulator with a photo demo, a white GIF and no demo
- [x] Catalog rebuilt on the shared drawer pieces as drill-down pages, with swipe like/dislike, filters and Liked/Disliked lists (2026-12-14, not signed off; `ExerciseCatalogDrawer.tsx`). Home: search, Liked/Disliked counts, muscle groups. Group page: All/Compound/Isolation switch with counts, sections by equipment. Rows: name + muscles/equipment · compound/isolation, blue heart / orange minus, swipe right like, left dislike (Clear on a marked one), long press for Like / Dislike / View exercise. Equipment filter is the native pull-down from the header (All, My equipment, or one kind at a time: the native menu picks one option, so it is single-choice rather than the artboard's several ticks); the button turns blue while on. Old Muscle groups / Equipment switch removed. Seen on the simulator: every page, a swipe each way (data restored), the filter, search, long press, opening an exercise
- [x] Search still finds exercises across every group (results grouped by muscle)
- [x] Muscle map contrast signed off (with the phase, 2026-12-14)
- [x] `tsc`, `audit:theme`, `audit:drawers` pass

### Phase 36: Remodel the finish screens and Insights (was 34)
Status: **SIGNED OFF** (owner, 2026-12-14). Built and committed, not signed off: floating action bar, Workout Complete and saved workout (one drawer), Run History list, post-run and saved run (one drawer), Athlete Profile Badges card, all four Insights tabs (Overview, Strength, Running, Awards), and quick links. Quick links (2026-12-14, owner's choices: a row at the bottom, Insights stacks on top, free users see a crown that opens the upgrade prompt): Workout Complete and a saved workout open Strength; the run drawer (post-run and saved) and Run History open Running; the Athlete Profile and the Badges drawer open Awards (`InsightsLinkRow`, `InsightsDrawer initialTab`). A run opened from inside Insights has no link back. All five checked on the simulator; the free-user crown path was not (DEV_FORCE_PRO on). Not seen on a phone: post-run drawer with a live run, timer ring, light theme, Android. Done alongside, outside the phase at the owner's request (2026-12-14): workout list rows slide open and closed, closed weight and reps boxes can be dragged to change, focus-mode wheel closes on tap, faster row open (commits ad7dd89 and earlier perf commits). Then (2026-12-14, owner's ask, outside any phase): the workout list's weight and reps boxes work like Focus mode's tiles: each box is the wheel (`RollingValueBox`), drag and the numbers roll under the finger, flick and they carry on and settle, tap opens three rows in place, tap again closes. The box drives the wheel with its own drag gesture, because inside a set row the swipe-to-delete gesture held the first ~30 pt of a slow drag. The old step-per-drag box (`DragValueChip`) is gone. Seen on the simulator: slow drag, flick, open, close, page scroll beside the boxes, no accidental set log. Then (2026-12-15, owner's ask, outside any phase): Focus mode cleanup in `WalkthroughMode.tsx`: bottom row is back · swap · next glass circles (like, dislike and play removed; swap opens the swap picker); tapping the exercise name (with a small chevron) opens the exercise drawer; up-next shows name and weight only; warm-up/weight unit in grey; during rest the boxes become one 'NEXT SET 60 lb × 5' line, tap to edit; swipe left/right between movements. Seen on the simulator (2026-12-15): back/swap/next row, swap picker and return to focus, name opens the exercise drawer, short up-next line, grey unit, rest line and tap to edit, swipe to the next movement, wheels still take vertical drags.

Owner asks:
- Remodel the post-workout drawer and the post-run drawer (what you see right after you finish).
- Remodel every tab in the Insights drawer.
- Quick links from other drawers straight to the matching Insights tab (for example from a run summary to the run insights, from a workout summary to its muscle or volume tab).
- A friend's feedback is to be added right after the Phase 33 run-records fixes (owner will share it).

Done when:
- [ ] Owner has answered the design questions and approved a layout per screen
- [ ] Post-workout and post-run drawers rebuilt on the shared drawer pieces
- [x] Each Insights tab rebuilt, and linkable
- [x] Links from other drawers open the right Insights tab
- [ ] `tsc`, `audit:theme`, `audit:drawers`, `check:release` pass

### Phase 35: Injury-smart workouts (from a friend's feedback)
Status: **TENTATIVELY SIGNED OFF** (owner, 2026-12-12; all 3 waves committed. Reopen if the owner brings it up: hand-check of the ~30 most common lifts and real injured-user testing are not done).

What the friend found (a tester with shoulder, neck, lower back, hip, knee and ankle ticked): a 60 min push day became 2 tricep exercises. Today any movement tagged for a ticked area is removed (`services/safety.ts`), nothing replaces it and nothing is explained.

Owner decisions (2026-12-12):
- Each body area gets a level: **Avoid** (movement removed) or **Be careful** (kept, in a gentler form). Default for a newly ticked area is Be careful, so ticking many areas does not gut the workout.
- One switch under Health picks the style for Be careful: **Safer exercise** or **Lighter weight**. Default Safer exercise; falls back to Lighter weight when no safe swap exists.
- Lighter weight means about 60% of normal load, 12 to 15 reps, slow tempo, never to failure, with a one-line tip on the exercise.
- Always fill to the chosen workout time: when safe options run short, pad with the gentlest safe exercises rather than shrinking the workout.
- Not chosen (left out for now): a "why this changed" note on the workout, and a warning when 4 or more areas are ticked.
- Owner decisions on build (2026-12-12): swaps come from rules over the existing tags (same movement pattern, doesn't load the flagged area), then the 30 or so most common lifts are hand-checked; no AI-picked swaps. In About Me, tapping a ticked area cycles Careful / Avoid. Three waves: 1 engine (levels per area, swaps, fill to length, tests), 2 the About Me screen (levels and the style switch), 3 Lighter weight style (60% load, 12 to 15 reps, slow tempo, tip on the exercise) with real-workout screenshots.
- Wave 1 DONE 2026-12-12 (engine only, not signed off; no screen change yet): each ticked area now has a level, stored in the Health detail as `;avoid:shoulder,knee` (older notes and typed text stay strict = Avoid; a freshly ticked area is Be careful). Avoid drops every move tagged for the area, as before. Be careful keeps plain "loads this area" moves but still drops specific-condition tags (impingement, herniated disc, ACL tear), advanced lifts, impact for lower-body areas, heavy spine load for neck and back, and Olympic lifts; moves that load a careful area rank 40 points lower so unloaded ones come first (`areasToWatch`, `careful_area_penalty`). A day left with fewer exercises than the chosen time needs is padded from the wider safe pool (`runEngine`), so every style fills the time. Friend's case (shoulder, neck, lower back, hip, knee, ankle, 60 min Push Day): was 3 tricep moves; now 6 on Be careful (landmine press, shoulder press machine, push-ups) and 5 on Avoid-everything, 57 of 60 min. `audit:safety` has the levels, round trip, a thin-day case and the fill-time case (4,536 workouts, passing). Swaps by tag rules: the Be careful/Avoid split is the swap; a hand-check of the 30 most common lifts is still to do. `audit:warmup` shows an intermittent failure ("Ankle Circles" for unused muscles) that also happens without these changes.
- Wave 2 DONE 2026-12-12 (not signed off): About Me body areas cycle on tap: off, Be careful, Avoid, off, with the level shown under the area name and a footer that explains it (injury and chronic pain; disability stays a plain "avoid" list). Seen on the simulator (Shoulder = Be careful, Knee = Avoid). The Safer exercise / Lighter weight switch is held for wave 3, since it does nothing until Lighter weight exists.
- Wave 3 DONE 2026-12-12 (not signed off): Lighter weight and the Health switch. About Me shows "When a move loads a careful area": Safer exercise (default: loading moves rank last, any that still make the workout are lightened) or Lighter weight (loading moves stay in the rotation, all lightened). A lightened move is done at 60% of the usual weight, 12 to 15 reps, 1.5x slower reps (`LIGHTER_LOAD_FACTOR`, `LIGHTER_TEMPO_FACTOR`), with a one-line tip ("Lighter and slower for your shoulder. Stop if it hurts.") carried as `safetyTip`, shown in the walkthrough cues, and a "Light and slow" marker on the exercise row. Stored as `;mode:lighter` in the Health detail. Seen on the simulator: shoulder on Be careful plus Lighter weight gave a Push day of five moves at 12 to 14 reps, each marked. Not done: weights are not forced to a failure limit (nothing in the app stops a set early; the tip says stop if it hurts), the hand-check of the 30 most common lifts, and testing with real injured users.
- Needs checking in wave 1: the exercise data has a `substitutes` field that looks empty, so the swap rules lean on tags, movement pattern and joints loaded.

Done when:
- [ ] Per-area Avoid / Be careful in the About Me drawer
- [ ] Safer-exercise and Lighter-weight styles work and fall back correctly
- [ ] A push day with shoulder ticked stays a full push day
- [ ] A workout is never shorter than the chosen time because of the filter (test in `audit:safety`)
- [ ] `tsc`, `audit:theme`, `audit:drawers`, `check:release` pass

### Not scheduled
- Dev tools: tab bar breaker, live font reload, the other breaker panels
- PR medals and Santa-voice callouts: dropped
- "Run tab section header" note: looks built by 14F (This Week and Challenges headers); owner to confirm

---

## Project 3: Wearables (Amazfit first, then Apple Watch and Garmin)
Status: **PLANNING, spec first** (owner 2026-12-18). Replaces the old one-line Phase 26. Does not take over the active phase; the spikes need no Zeal release.

[Plan, research, shared contract, phases and owner setup](PROJECT-3-WEARABLES.md)

Owner decisions 2026-12-18: Amazfit first (the owner wears a Balance); the first apps are a lifting companion and a run companion, lifting first; the watch runs the workout alone and syncs afterwards (plan goes down before, logs come up after, works with no signal); the first goal is that it works on the owner's own watch through developer preview, with no store release yet. The Balance cannot plug into the watch's own workout screen (that is limited to the sport line), so Zeal on it is a stand-alone app. Data goes watch to the Zepp phone app to Zeal's cloud (Supabase) to Zeal, because Zeal is not the Zepp app. One shared plan/log contract (reusing the Live Activity session shape) serves all three watches.

Phases: P3-0 spec and spikes on the real watch (hello-world, internet from the phone side, a 60 minute screen-off rest timer, heart rate, can the app record a run), P3-1 link and plan down, P3-2 lifting on the wrist, P3-3 logs up and merged into Zeal, P3-4 run companion, P3-5 own-watch sign-off. Apple Watch and Garmin follow as their own specs.

Done when (project level): the owner signs off each phase on the watch against its evidence. Next step for the owner: the four setup items in the plan file.

---

## Monthly challenges (promoted by owner 2026-12-22, target Jan 1 2027)

Two challenges every calendar month, separate from one-off challenges such as Advent.

- **Running:** gold 40 mi, silver 25, bronze 10. Walks count, as they do for Advent; December miles count for both.
- **Workouts:** gold 16 days, silver 12, bronze 8. One per day.
- **Joining:** automatic; progress counts from the 1st.
- **Medals:** season coin (a new symbol each month). Running is a round coin, workouts a shield (owner chose 2026-12-22). Saved on the medal shelf as month and year.

Done when:
- [ ] Owner has approved the medal art (both shapes, three tiers, January symbol)
- [ ] Progress for both challenges shows in the app
- [ ] Earning a tier shows a celebration; the medal is on the shelf as "January 2027"
- [ ] A new month starts fresh without losing earlier medals
- [ ] Tests for tiers and month rollover pass; screenshots given

## Parking lot (not scheduled; promote only when the owner says so)

### A fleet of earnable badges (owner asked 2026-12-13)
- [x] **Screen freeze on Home, fixed 2026-12-23** (owner asked). Two monthly medals earned at once plus the Welcome sheet: the second medal opened while the first was closing over the sheet, iOS dropped it, and an invisible screen blocked every touch. Medals now share one screen, and medals and the Welcome sheet wait for each other
- [x] **Today's workout changes every time the app opens, when a plan is active** (found and fixed 2026-12-26). The stored plan loading at launch was read as a new plan, which cleared the saved workout
- [x] **A lifting workout is lost if the app closes in the middle of it** (found 2026-12-26 while testing Phase 46; there all along). Logged sets are only held in memory until Finish, so a crash, a phone restart or iOS closing the app loses them; Home then offers Start Workout as if nothing happened. The run got the same protection in Phase 48. Suggested as the next fix **Promoted to Phase 60, 2026-12-29.**
- [x] **A run is lost if the app closes in the middle of it** (found 2026-12-24, there since the first run build). On reopening, the Run tab shows it paused at 0.00 mi. Resume says Tracking but never restarts GPS, and 30 seconds later the empty run is saved over the good one (133 points became 0 in the test). The Resume or Discard question that would bring it back properly sits on a page that can't show while a run is paused. The run's goal is not saved either, and Home doesn't offer the run until the Run tab has been opened once **Promoted to Phase 48, 2026-12-26.**
- [x] **Profile button on Run, fixed 2026-12-24** (owner asked). It did nothing until Train had been opened, because the drawer lived on Train. Profile, Insights, Settings and the drawers behind them now sit above the tabs, one shared set
- [x] **Train hidden during a run, 2026-12-23** (owner asked). A live run shows Home and Run; Home's swipe to Train is off too. Train stays if a workout is also going. Community guard updated in `test:community`
- [ ] The run summary shows the "Most climbing" record in miles (0.04 mi) instead of feet; found 2026-12-23, there before Phase 39
- [ ] `npm run audit:warmup` fails on one of 2,160 workouts (bodybuilding Arms, 30 min: Ankle Circles in the warm-up); it already failed before Phase 45 Wave 3
- [ ] `npm run audit:surfaces` fails since the paywall redesign: `components/paywall/PaywallPages.tsx` draws `GlassEdge` directly (always dark there, so `SurfaceLayers`, which follows the theme, isn't a drop-in)
- Today badges come only from Advent Run and plan medals, so the Profile Badges card is nearly empty outside December. Idea: bronze, silver and gold tiers using the existing medal art for:
  - Streaks (7, 30, 100, 365 days) and lifetime distance (25, 100, 500, 1,000 mi)
  - Firsts (first run, 5K, 10K, half marathon, workout, PR)
  - Strength (lb moved 100k, 500k, 1M; 10, 50, 100 workouts)
  - Consistency (a plan week, a full plan, 4 weeks hitting the weekly goal) and variety (3 and 5 training styles, run and workout on one day)
  - More yearly seasonal challenges next to Advent Run
- Profile Badges card would show the latest earned plus the closest to unlocking with progress; "See all" opens the full shelf. Needs owner answers on the list and art before any build.

### Hide a run or workout from stats (owner chose to skip it in Phase 33 wave 3, 2026-12-12)
- A row action in All Activity that keeps an item in the log but out of records, weekly mileage, streaks, training score and Advent. Touches about 45 files that read `runHistory` and `workoutHistory`, so it needs a plan first.

Rule: nothing leaves this list unless it was built (move it to a phase) or the owner drops it. Review it at every phase end. The game plan above says which phase each note belongs to; the notes stay here as the detail.

### "Wow" feature ideas (owner asked 2026-12-11; ranked, not scheduled)
- **Strength map of the body**: a body figure that glows by muscle readiness and recent volume; tap a muscle to get a workout for it. Muscle readiness data already exists in `AppContext`.
- Adaptive workout mid-session: promoted, now Phase 46.
- Run tab, seen 2026-12-22 while checking the Coach: the week label can move to the next week an evening early ("Week 3" on the last day of week 2; `app/(tabs)/run.tsx` week maths), and the Plan button is cut to "Pl…" when Modify shows.
- Dev only: test-account saved data piles up under repeated `zeal_test_account::` prefixes on the simulator.
- **Apple Watch app**: log sets and see rest from the wrist. Most requested, biggest build (see Phase 26 wearables).
- **Ghost partner**: race your last run, or a friend's, as a dot on the live map. Pairs with Phase 29 friends.
- **Year in review**: a "Wrapped"-style story of miles, lifts, PRs and streaks from the share-card engine; only pays off once a year.

### Plan a run on the map, with turn directions
- Promoted: now Phase 28 (spec approved 2026-12-12).

### Type or dictate a workout, no AI (owner idea 2026-12-05, likely next feature)
- Type or dictate e.g. "5 sets bench press, 3 sets incline bench, 4 sets shoulder fly"; the app reads set counts and exercise names with plain rules (no AI), shows them in a pop-up to check and fix, then "Load into Workout tab". Not to be built until promoted.
- Also wanted (same day): say supersets, circuits, rounds and blocks, e.g. "strength block: bench press and shoulder press, then a 20-minute EMOM:" followed by 5 exercises. Today the app has one timed block per workout, shown with a strength block only in the CrossFit layout.

### Equipment screen can overwrite a saved gym (found 2026-12-03, during 23C) (FIXED in Phase 51)
- `EquipmentDrawer` always marks some saved gym as active, even when the selection matches none, and saves the selection into it on close. Picking No Equipment or Commercial Gym, then reopening and closing, replaces that gym's list.

### Radar score ideas left out of Phase 20B (audit 2026-12-02)
- Only 10 barbell and machine lifts are benchmarks; add dumbbell and machine lifts.
- Best lifts never age out; consider fading them after about 6 months and showing the change over a month.
- Free accounts score 28-day areas from 7 days of history.
- Android has no heart rate or distance read from Health Connect.

### Advent: doors that open onto a trinket (owner idea 2026-12-02, built the same day, see Phase 18)
- Every finished Advent day opens its door, and a Christmas trinket sits in the doorway (24 doors, so up to 24 trinkets to collect). Today a finished door in the Advent sheet only turns gold with a check mark.
- To decide first: the 24 trinkets and their art style (our own art only); when the door-opening animation plays (Run Complete, the next time the Advent sheet opens, or both); what tapping an open door shows (the trinket larger, with its name, date and distance); whether collected trinkets also appear on the Athlete Profile.
- Made-up days should open their door too, and days finished before this ships should already show their trinket.
- Time-sensitive: the challenge runs Dec 1 to 24.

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
- **Awards mismatch:** Insights > Awards does not line up with what Athlete Profile shows (counts and items differ). Pick one source of truth (`computeMilestoneProgress` + `computeBadges`) and use it in both.

### Deadlines (owner heads-up 2026-12-01)
- **Xcode 27 / iOS 27 SDK by April 2027.** Apple warning 90725 on build 43: builds made with the iOS 26 SDK still upload today, but from April 2027 App Store Connect will reject them. `eas.json` still pins the `macos-sequoia-15.5-xcode-26.0` image. When Expo offers an Xcode 27 image, switch the production profile, then re-check the native sheets, tab bar and glass (iOS 27 behaviors can change once the app links the new SDK) and run the device checklist before shipping.
- **Rest timers and the workout time slider: dialed-in output** (owner note 2026-12-02): rest timers and the workout length slider should produce output that matches what was asked (rest lengths that fit the style and set, a workout that really fits the chosen time). Needs a look at how rest is chosen per style and how the slider feeds `getTargetExerciseCount` before changing anything.

- **"Run setup" button on the Run map** (owner idea 2026-12-02, "not now"): a small glass button on the map that opens a short sheet (run type, outdoor or treadmill, optional distance goal, Start run). Play stays the one-tap quick start. If it works well, the run type pill and "Tap Play to start run" hint (which overlaps scrolling cards) could go.

### Finishing touches on built things
- Plan medals: PR medals (dropped for now, can return); past plans can't be backfilled.
- Door-opened state on Run Complete seen on the simulator 2026-12-02 (see Phase 18).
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
- Route planner: now Phase 28.
- Run tab extras: shoe tracking, goal chips, audio and auto-pause shortcuts, fill GPS gaps from Health (moved out of Phase 28).
- Run recovery gap (found 2026-12-01): if the OS kills location updates for a while, the route draws a straight line between the last and next point. Could fill the gap from Apple Health / Health Connect distance samples.

### Dev tools
- Native iOS tab bar pill can't be switched off by the breaker; fonts and header text only change on reload.
- Remaining breaker panels: Generation, Features, Motion and haptics, Debug overlays, Health and sensors.

### Bugs noticed
- Canceling Apple's purchase sheet shows a "Purchase Failed" alert with raw error text (found 2026-12-22 in `PaywallModal.tsx`, not new).
- (fixed 2026-12-03) **Apply weight to remaining sets also changed logged sets**: it now changes only the unlogged sets from the edited one on.
- (fixed 2026-12-03) **Shuffle on a plan rest day built a workout with 0 exercises**: the Workout tab passed the engine the blank rest-day entry; it now uses the next planned session.
- (fixed 2026-12-03) **Cool-down listed cardio intervals as stretches**: 11 cardio, carry, hinge and isolation moves no longer count as cool-down; `audit:db` now rejects any.
- **Deleting or undoing a workout does not keep the Weekly Target lower** (found 2026-12-03): `removeWorkoutLog` writes to the old `@zeal_app_state_v3` key and then saves the old total, so the removed score returns after a restart.
- **Android pop-ups stop at three buttons** (seen in code 2026-12-03): the exercise menu and Live Track finish offer more; Save Template uses an iOS-only text prompt.
- **Home and Workout Preview disagree on today's workout** (seen 2026-12-02): Home card says 60 min, 8 exercises; Workout Preview says 50 min, 9; Workout tab says 9.
- **Insights bodybuilding weekly sets count every style** (seen 2026-12-02): `getStyleInsights` counts all workouts in 7 days, the Bodybuilding Tracker only Bodybuilding logs (Quads 7 vs 0).
- **Small text oddities** (seen 2026-12-02): live tracking shows "+ + Add Set"; a superset header on the Workout tab shows "None" as its rest time.
- (removed 2026-12-03, Phases 21b and 21f) **Unused files** (seen 2026-12-02): `components/drawers/SheetCompat.tsx`, `components/drawers/SeventyFiveHardProgressDrawer.tsx`, `app/modal.tsx`.
- **Build 47 has the doubled-run, hybrid switch and Change Workout saving bugs** (found 2026-12-02, fixed in Phase 19): ship a new build before submitting for review.
- **Dev test-account storage keys repeat their prefix** (seen 2026-12-02, dev only): keys like `zeal_test_account::zeal_test_account::...` pile up in the simulator.
- (fixed in Phase 16) **Change Workout opens on the wrong split** (seen 2026-12-02): today's card said Lower, the drawer opened showing Push; tapping the checkmark untouched would rebuild today as Push. The starting-value logic predates the drawer rebuild.
- (fixed in Phase 19) **Tap outside the date calendar also presses the row underneath** (seen 2026-12-02 in the simulator, Log a Workout; check the other date rows and a real phone).
- (fixed in Phase 16) **Export my data sends nothing** (seen 2026-12-02): Settings only shows "requested, email within 48 hours". Build it or remove the row before the next release.
- (removed 2026-12-02) **Help > Reviews is hardcoded** (seen 2026-12-02): "4.8 Athlete Approved" and the named quotes are written into the app. If they are not real, remove them (App Store and trust risk).
- (fixed in Phase 19) **Light theme while the phone is in dark mode** (seen 2026-12-02): off switches are nearly invisible and the sheet's X looks grey.
- **Profile photo may not survive an app update** (not verified): it is saved as an absolute file path.
- (fixed in Phase 19) **Training Score "Best next step" says Maxed out below full marks** (seen 2026-12-02): Progress at 243 / 250 reads "Maxed out".
- (moved to Phase 14F) **Supersets don't sit seamlessly on the Workout tab** (owner note 2026-12-02, screenshot): the Superset header strip, the link strip and the accent bar read as separate boxed bands against the plain exercise rows. Should look like one continuous list.
- (fixed in Phase 16) **Scrolling over a set box changes the weight** (seen 2026-12-02): a swipe meant to scroll the page, started on a closed weight box, moved the value from 285 to 440 and the page did not scroll. The closed boxes are live wheels (`WheelPicker` with `visibleItems={1}`).
- (fixed in Phase 16, not committed) **Build a Superset reads "Add at least 0 more"** once two exercises are picked (seen 2026-12-02).
- (fixed in Phase 19) **Pull-to-refresh spinner stays stuck** (seen 2026-12-02): pull on the Workout tab, tap Cancel on "Generate New Workout?", and the spinner stays. `handlePullRefresh` never sets refreshing to true before asking.
- (fixed 2026-12-02, not committed; owner to confirm on a phone with music) **Run voice cues left music ducked**: the audio session was activated by the first cue and never released. `runAudioService` now releases it as soon as nothing is left to say.
- Fixed 2026-12-02 (owner request, not committed): live run screen shows the elapsed time in the top bar, no elevation, one full-width Splits card, a Mute voice button; the live map sits at the top as its own rounded card, zooms in much closer, keeps your pinch zoom and has a center-on-me button; the map before a run opens tight on your location (simulator only; treadmill and Android not checked).

## Built outside the active phase (2026-12-15, owner-approved)
- **+ menu redesign:** two-line menu glyph on the floating button (right-aligned short line); items Track Live, Start a Plan, Log Activity, Favorites.
- **Favorites:** saved-workout list with search and Recent / All / A-Z, a workout page (Do this today, Edit, Delete), and a builder that picks exercises from the catalog, each with sets × reps.
- **Log Activity:** one drawer with a Type menu (Workout, Run, Walk / Hike, Cycling, Swimming, Rowing, Elliptical, HIIT, Other cardio). Cardio counts toward history, calendar, score, streak and Apple Health. Advent still counts run, walk and hike only.
- **Next, its own phase:** Start a Plan types (Strength, Run, Hybrid, Triathlon / Ironman, Swim, Cycling, Walking / Hiking). Now Phase 41 below. The per-sport weekly totals card is still unscheduled.

### Phase 41: Curated plan library (owner-approved 2026-12-15, runs beside Phase 30)
Status: **IN PROGRESS** (wave 1)

Start a Plan stops generating random plans. It offers hand-built plans with a set workout on each day, set rest days, deloads and tapers.

Owner answers (2026-12-15): ship Strength, Bodybuilding, Running, Hybrid, Triathlon / Ironman, Swim, Cycling and Walking / Hiking in wave 1, 4 to 6 plans per type. Keep the old generators as "Build a custom plan". Free users get 2 Strength plans and 1 Run plan (Couch to 5K); the rest is Pro. CrossFit, HIIT, Pilates, Mobility, Low-Impact and Hyrox plans come in a later wave.

- [ ] Plan data as a typed module (`services/planLibrary/`): level, weeks, days per week, goal and who it's for. Lifting days list exercises from `mocks/exerciseSchema.json` with sets × reps and rest; run, bike, swim and walk days give distance or time, effort or zone, and intervals
- [ ] A short question flow (goal, experience, days per week, equipment, event date) that ranks the plans
- [ ] A browse list grouped by type and a plan page (who it's for, a typical week, week by week) with a Start button
- [ ] Start makes the plan active: lifting and hybrid plans in the workout slot, endurance plans in the run slot. A curated lifting day builds exactly its listed exercises, not an engine pick
- [ ] Home, the Workout tab and the Run tab show that day's set session
- [x] Browse redo (2026-12-16, owner-approved): search, a multi-pick Types picker, "For you" picks from Settings, rows reading "Beginner · 4 days · 8 wks", a phase strip on the plan page, race date that works out the start day, and Compare (two plans side by side). Checked on the simulator

Done when: a user can answer the questions, see recommended plans, open one, start it and see day 1's session on Home (simulator screenshots), and `npm run audit:theme`, `npm run audit:drawers` and `tsc --noEmit` are clean.

### Phase 42: First-time walkthrough (spotlight tours)
Status: **SIGNED OFF** (owner, 2026-12-16). Checked on the simulator on Dark and Solaris, and on a brand-new test user (Developer > Test profile data > Brand new).

Owner asks: when people open the app for the first time, teach them everything the way iOS would. Each tab teaches itself the first time it opens: Home, the Workout tab (including the difference between Focus mode and List mode), the Run tab and Insights.

Owner decisions (2026-12-16):
- Style: spotlight tours. The screen dims except one control, a short callout explains it, with Next and Skip. 3 to 5 steps per tab, shown the first time that tab opens.
- Focus vs List: a sheet shows both modes side by side with what each is for, then the user picks the one to start in. A short spotlight tour of the chosen mode follows.
- Coverage: Home, Workout tab, Run tab, Insights. Plans, Track Live and Favorites are not part of this phase.

Plan:
- [x] `services/tips.ts`: remembers which tours and steps each person has seen (AsyncStorage now, synced later so a new phone does not repeat them); a dev switch in the Breaker Panel resets them
- [x] One shared `SpotlightTour` component: dimmed overlay with a rounded cut-out around a measured target, a callout card (title, one sentence, step dots, Next / Skip), haptics, Reduce Motion respected, VoiceOver reads each step. All tokens from `@/theme`, so every theme pack looks right
- [x] A short welcome sheet after onboarding: four rows (Today's workout, Plans, Runs, Insights), "Show me around" or "I'll explore" (explore skips the tours)
- [x] Home tour: today's card, the week strip, Training Score, the + button, swipe right to the Workout tab
- [x] Workout tab: the List vs Focus side-by-side sheet, then the tour of the chosen mode (List: rows, rolling weight and reps, swap, shuffle, reorder; Focus: back / swap / next, tap the name for the exercise drawer, rest timer); the other mode gets its own short tour the first time it is opened
- [x] Run tab tour: run types, start a run, the live screen, splits and history
- [x] Insights tour: readiness, the muscle map colours, Training Score, trends
- [x] Settings > Help: "Replay the tour" per tab and "Show tips again"

Notes (2026-12-16): starting a workout used to open Focus at once; the first time with tours on, the List vs Focus sheet asks first. Focus mode is its own native screen, so it hosts its own overlay. iOS 27 drawers are native page sheets that measure from the sheet's top; `TourFrameContext` in BaseDrawer adds the sheet's place on screen. The Focus pill in the native header can't be measured, so its step shows the card centred. Not shown on screen: the Run tour mid-run (it only runs while idle) and an Android device.

Done when: a fresh install shows the welcome sheet and each tab's tour once, Skip and finishing both stop it for good, Replay brings it back, and it looks right on Dark, Light and a theme pack (simulator screenshots of every step); `npm run audit:theme`, `npm run audit:drawers` and `tsc --noEmit` are clean.

## Challenge mile rollover (2026-12-18, built outside the active phase, owner-asked)
Advent Run (and any day-by-day distance challenge) now runs on `services/dailyChallenge.ts`. Owner decisions: miles move forward only; a day's runs and walks add up; extra over a day's distance rolls into the next day and on through the last day; a door covered by rolled miles opens on its own date; a short day keeps its progress and stays shut (later miles never go back); Gold Wreath needs all 24 doors finished on their own date (own or banked rolled miles), Bronze/Silver/Gold stay on total miles. The Advent sheet shows today's bar ("1.6 of 3.1 mi", "Walk 1.2 · +0.4 from Dec 17"), a Day by day list (empty missed days folded into one line), progress under doors ("2.0/4", "covered"), and the breakdown in the door viewer. Tests in `scripts/audit/advent-tests.js`. Seen on the simulator with sample runs; not seen on a phone.

## Theme packs + Atmosphere (2026-12-16, built outside the active phase)
- Theme packs (`theme/packs.ts`): colors, accent, card look, drawer look (solid or system glass), background (glow, gradient, or `atmosphere`: radial lights, film grain, slow drift that stops under Reduce Motion), style-color switch, tab bar button tint. Applied live through `useZealTheme().look`.
- Color theme is now System / Dark / Light plus Themes. Atmosphere Dark and Atmosphere Light ship as the first two.
- Not themeable yet (parking lot): fonts and the general corner scale (fixed at startup, ~120 files); the top header strip on Home / Workout / Run stays the plain background color; switches keep their own blue; some Workout-tab parts (set table, rest bar, add menu) still use the fixed `workoutInk` tones; about 24 places still take a training style's color directly instead of `styleTint`.
