# Zeal+ on Apple Watch

Status: **BUILDS AND RUNS IN THE SIMULATOR, ON A BRANCH** (2026-12-30). Branch `watch-link`, on top of `lift-run-both`. The watch app, its watch face piece and the whole iPhone app with both inside build with no errors, and every screen has been looked at on made-up days, 40 to 49 mm. Not yet tried: an iPhone and a watch together, and a real watch. Not merged, not released.

The owner asked for it on 2026-12-29, ahead of Amazfit, and picked: the **Edge** set screen, lifting and running in the first version together, a workout started on the iPhone can be logged from either one, and **reps that count themselves**.

## What it does

- **Today** as Home shows it: lifting and running the same size, or one leading with a line for the other.
- **Lifting:** a ring round the edge with a piece for every set, the crown for weight and reps, one tap (or a finger pinch) to log, rest that starts by itself and taps the wrist at the end, warm-ups, supersets, timed holds, undo, add a set, the whole workout as a list.
- **Reps that count themselves** on lifts where the hand travels. The count can be fixed with the crown before logging.
- **Running:** outdoor with GPS or on a treadmill, run and walk, repeats with a target pace, a card at every mile, heart zones.
- **Without the iPhone:** everything above. What was done goes over when the two are near again.
- **Watch face:** today's plan, and a ring with how much of it is done.

## How the two talk

`services/watchLink.ts` holds the formats and every rule. `targets/watch/Link/WatchFormats.swift` has the same names, and `npm run audit:watch` fails when they differ.

- Each side always sends its whole state, never a change to it. Lost, late, repeated and out of order messages do no harm.
- **Down, `WatchPlan`:** today, every set (done or not), the rest, the run and its parts, and how far each watch session has been taken in (`acks`).
- **Up, `WatchLog`:** every session the iPhone hasn't closed yet, each with a revision that only goes up.
- The iPhone keeps the workout while it has it open. The watch lays its newer sets over it until they are taken in.
- It goes as WatchConnectivity's application context (iOS keeps the newest and delivers it when it can) and, while both are awake, as a message too. Queued transfers (`transferUserInfo`) are not used: Apple says the simulator never delivers them.

| Part | Where |
|---|---|
| iPhone, native end | `modules/zeal-watch-link` |
| iPhone, applies and sends | `components/WatchSync.tsx`, `hooks/useWatchPlan.ts` |
| Which lifts can be counted | `services/repFeel.ts` |
| Watch, link and saving | `targets/watch/Link` |
| Watch, workout, run, Health, reps | `targets/watch/Session` |
| Watch, screens | `targets/watch/Views` |
| Watch face | `targets/watch-face` |

Apple Health gets one workout: the watch saves what it recorded and the iPhone then doesn't (`services/watchRecording.ts`). Zeal's own workouts are never imported back.

## See it in the simulator

1. `npx expo prebuild -p ios --clean`, then open the workspace in Xcode.
2. Pair an iPhone and a watch simulator (Xcode > Window > Devices and Simulators).
3. Run the app's own scheme on the iPhone. The watch app installs with it; if it doesn't, run the `ZealWatch` scheme on the watch.

Without an iPhone or a sign-in, a debug build shows made-up days:

```
xcrun simctl launch booted com.kodycountryman.zealplus.watchkitapp -demo both
```

The names are at the top of `targets/watch/Demo.swift`: every day and every moment of a workout or a run. `scripts/watch/build.sh` and `scripts/watch/pictures.sh` build it and take a picture of each.

`.github/workflows/watch.yml` does both on GitHub's Macs at every push to this branch, free for a public repository. With `[iphone]` in the commit message it also builds the whole iPhone app with the watch app inside. Nothing there is signed or sent to Apple.

In the simulator heart rate and distance are made up when none come, and only there.

## What needs a real watch

- Counting reps. The numbers in `RepCounter.swift` are worked out, not measured; `scripts/audit/rep-count-tests.js` tries them on made-up movement.
- The ring against the curved glass. Corner sizes in `EdgeShape.corner` come from the simulator.
- Taps on the wrist, the end of a rest most of all.
- Real heart rate, distance, GPS and battery over a full workout and a long run.
- A set logged while apart, sent when the two meet.

## Not as drawn

- The time is in the middle of the top line while a workout or run is going. On the right, where watchOS keeps it, it touches the ring.
- A small X on Finding GPS, to go back.

## Known limits

- The watch learns about a new day when Zeal+ is opened on the iPhone. Until then it offers an open run and says where to get the plan.
- With one-arm lifts only the arm wearing the watch is counted.
- A run going on the iPhone shows as going there; it can't be controlled from the watch.
- The watch app's version (`MARKETING_VERSION`) is the plugin's 1.0. Check what App Store Connect wants before the first upload.

## Building

- The iPhone app needs Xcode 27: Fun Mode's long sums (`LifterAssets`, `NightScene`, `RoadEngine`) are more than the Swift in Xcode 26.0.1 and 26.5 gets through. `eas.json` still names 26.0, so a cloud build there would stop on them.
- When `keep-workouts` joins this branch, pass each set's time to `applyExternalSetLogs` and the watch's start time into its saved session.

## Before any release

- [x] Compiles, and `npm run audit:watch` passes
- [x] Every screen looked at in the simulator, 40 to 49 mm
- [ ] A workout started on each side and finished on the other, in paired simulators
- [ ] One full workout and one run on a real watch
- [ ] Signing: the two new app ids with HealthKit and the App Group
- [ ] Owner sign-off, then merge and release on the owner's word
