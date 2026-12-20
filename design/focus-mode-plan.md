# Focus mode: layout, weights and finish

Artboards: `design/focus-mode-redesign.html` (round 3, approved). Nothing here is built yet.

## What changes and what doesn't
Only these change: the set progress bar, the position of the name and wheels, the superset list, and the end-of-exercise and end-of-workout moments. Wheels, Log Set button, title type, rest timer, dock and colours stay as they look today.

## 1. Layout (components/WalkthroughMode.tsx and components/walkthrough/)
1. **Set bar:** replace the dots with one muted row: the word "Set" (or "Round" in a superset), one dash per set, and a + at the end. No "2 of 5" text. Done and current dashes use a dimmed accent, upcoming are dark grey. + calls `tracking.addSet`.
2. **Move Next up** under Log Set as a quiet one-liner ("Next  Dumbbell Fly"; "Then" in a superset).
3. **Positions:** name and wheels sit about halfway between the top bar and the set bar. Set bar, Log Set and Next up stay at the bottom, above the dock.
4. **Superset:** drop the boxed cards and the weight and reps column. Show A and B as plain rows with hairline dividers, full names wrapping. The current movement is bright, the other muted. The header becomes the one-line set bar ("Round").
5. Tokens only from `@/theme`; add any new ones there. Run `audit:theme`.

## 2. End of exercise and workout
1. **Exercise done:** a 1 to 1.5 second check animation ("Exercise complete"), then straight into the next exercise with the rest timer already running. No "Moving on…" text, no stuck state.
2. **Auto-advance bug:** the advance is a 450 ms timeout inside an effect that depends on `group`. If anything re-renders in that window, the cleanup cancels the timer and the effect then sees "already done" and never re-arms. Move the timer into a ref that survives re-renders, trigger it once per group on the transition to done, and clear it only when the screen closes or the user moves on manually.
3. **Last set of the last exercise:** no rest timer starts. Same check animation, labelled "Workout complete", then an iOS glass **Finish workout** button (blur material, hairline border). The button calls the existing `onFinishWorkout`. Check the Live Activity and list mode show the same last-set behaviour.

## 3. Weights from your last sessions
Goal: the weight always comes from your last one or two sessions of that exercise, in the wheels, the generated plan, Modify, and any exercise you add.
1. **Reproduce first:** the incline press showed "last 60 x 8" while the plan said 25 x 12. The suggestion code (`getSuggestedWeight` in `context/WorkoutTrackingContext.tsx`) already reads history, matched by exercise name, so this is likely a name mismatch (barbell vs dumbbell incline, or a renamed exercise) or a stale snapshot. Find the actual cause before changing anything.
2. **One source of truth:** make the generator, Modify, Add exercise and the wheels all call the same history-first function, using the last one or two sessions (weighted to the latest). Fall back to PR, then the engine's estimate, as now.
3. **Snapshots:** the day's generated workout is cached (`DAILY_GENERATED_SNAPSHOT_KEY`). Re-sync weights after a session is saved so tomorrow's plan, and today's unstarted plan, don't keep old numbers.
4. **Pre-start edits** (already fixed, uncommitted): edits made in list mode now carry into focus mode.
5. Add tests for the weight function: two recent sessions, one session, name mismatch, no history.

## 4. Muscle map missing triceps
On your finish screen the map showed Chest 100% and Shoulders 25% only. The per-muscle set counts are built when the workout is saved from the primary `muscleGroup` of each exercise and the sets marked done. Chest 12 and Shoulders 3 suggests the last two exercises (lateral raise and the pushdown) were counted as zero sets. Reproduce a superset-then-finish run in the simulator and check whether those sets were marked done when the workout was saved. Fix at the source, then confirm the legend and map show triceps.

## 5. Verification
- `tsc --noEmit`, `audit:theme`, `audit:drawers`, `audit:runs`.
- Simulator: single exercise, superset, last set of an exercise, last set of the workout, add and remove a set, list-mode edits before Start. Screenshots of each.
- Not testable here: real rest-timer haptics and Lock Screen buttons on a device.

## 6. Roadmap
Phase 38 (Live Activity) is the active phase. This is a new piece of work, so it needs the owner to promote it to a phase before code starts. Suggested name: Focus mode set bar and finish.
