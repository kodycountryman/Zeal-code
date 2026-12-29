# Lift, run or both

One pick, `sides.pick`: Lift, Run or Both. It decides what is full size on Home's Today card and what is offered first. Plans, history, score, streak and the tabs never follow it. No pick yet reads as Both.

## Where it lives
- `constants/sides.ts`: the words. `services/sides.ts`: the saved answers and the rules around them.
- `services/todayLayout.ts`: which side is full size and in what order. `components/home/HomeTodayCard.tsx` draws it, `app/(tabs)/index.tsx` (`todayParts`) fills it.
- `services/runSuggestion.ts`: the run for today with no run plan. `services/runPick.ts`: shorter, longer or none for the day, and the run handed to the Run screen.
- Saved with the profile and inside the settings record that already syncs (`ProfileSettings.sides`). No database change.
- Tests: `npm run audit:sides`, and the sign-up shapes in `npm run audit:onboarding`.

## Walk through it in the simulator
The full test profile has a run plan, so it never gets a suggested run. For that: Settings > Developer > Test profile data > Light (a week of history, no plans), then reload. Brand new with Run picked shows Run and Walk. Both start after sign-up, so for sign-up itself sign out, tap Get Started, then Continue Anyway. Only do that on the test profile: it replaces the profile on the phone, and changing Test profile data brings the sample one back.

JavaScript only, so a dev build of the current app can load it: `git fetch && git switch lift-run-both && npm install && npx expo start --dev-client`.

1. **Already here.** Open Home on an account that has never answered. The question sits above Today. Close it: nothing takes its place that day and nothing else moves, and someone who has never run still has the small Start a run line. The goal question, for members who still have it, comes back the next day.
2. **The switch.** Profile, top: Lift, Run, Both. Each saves on tap, and the card's line under the name and its drawing change with it: a loaded bar, a track, or the end of the bar and a track.
3. **Run.** Home leads with a run, lifting is one line, Challenges shows Running only. View opens the sheet: Shorter, Longer, No run today, Start a run plan. No run today leaves tomorrow's run with View to undo it. With no run due and a workout planned, the title is No run today; Rest day is only for a day with neither. Lift says No lifting today the same way.
4. **Go to Run.** The Run screen has the type and distance set. For Run and Walk, Modify shows its lengths, and your own intervals are unchanged afterwards.
5. **Both.** Workout on top, run under it, the same size. On a leg day the run stays easy. With a run plan, a day with no run in it shows the run as one line, and a day with neither is one Rest day.
6. **Lift.** The run is one line. Start a run plan: a message says Home shows both now, and the switch reads Both.
7. **New account, Run.** Sign out in Settings, then Get Started and Continue Anyway: Lift, run or both moves on by itself, the count reads 4, and the last screen says the first run is ready. Tap Start a workout, then Start: it asks where you train once, then starts the rebuilt workout.
8. **New account, Both and Lift.** Five questions, as before, plus the one tap.
9. Look again in Light, one color theme, Fun Mode, kilometers, a small iPhone, and with Community on and off.
