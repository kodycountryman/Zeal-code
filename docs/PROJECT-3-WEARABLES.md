# Project 3: Wearables (watch apps for Amazfit, Apple Watch and Garmin)

**2026-12-29: Apple Watch goes first now** (owner). It has its own file, [APPLE-WATCH.md](APPLE-WATCH.md), and it talks to the iPhone directly. A workout can be logged from either device, which replaces "the watch runs the workout alone" below for Apple Watch. The plan and log formats are settled in `services/watchLink.ts`; Amazfit and Garmin can use the same two.

Status: **PLANNING, spec first** (owner 2026-12-18). Amazfit goes first because the owner wears one (an Amazfit Balance family watch). Nothing here is built. Phase 38 stays the active phase of the main roadmap; the spikes below need no Zeal release.

This file is the plan. The roadmap (`docs/ROADMAP.md`, "Project 3") only points here. It replaces the old one-line Phase 26.

## Owner decisions (2026-12-18)

- Order: **Amazfit first**, then Apple Watch and Garmin (their order is decided after Amazfit).
- Watch: an **Amazfit Balance** (Balance, 2 or 3; the exact model and firmware are still to be told).
- First apps: a **lifting companion** and a **run companion**, lifting first. Runs already reach Zeal through Apple Health; lifting is where Zeal has no presence on the wrist.
- Working together: **the watch runs the workout alone and syncs after.** Today's plan goes to the watch beforehand; it logs sets and runs rest timers with no signal; it uploads when the workout ends. A live phone-and-watch mirror is a later option, not part of the first build.
- First goal: **it works on the owner's own watch** through developer preview. No store release, no outside testers yet.

## What the research found (docs.zepp.com, 2026-12-18)

Facts to build on:

- A Zepp OS app has up to three parts: the **Device App** (JavaScript, on the watch), the **Side Service** (JavaScript, runs inside the Zepp phone app, no screen) and a **Settings App** (a phone page for options). The Device App and Side Service talk over Bluetooth (the `@zeppos/zml` helper library is recommended). The Side Service can call the internet with its Fetch API. The Device App and Settings App cannot talk directly; they go through the Side Service.
- Tools: **Zeus CLI** (`npm i @zeppos/zeus-cli -g`; `zeus create`, `zeus dev`, `zeus preview`), a downloadable **simulator** with mock sensors, and a QR code that installs a preview on a real watch once developer mode is on in the Zepp app.
- Sensors exist for heart rate (`data:user.hd.heart_rate`), the workout state (`data:user.hd.workout`, API level 3.0+) and geolocation. A long-running **App Service** needs `device:os.bg_service` plus the user's consent, and each run of it is limited to 600 ms (it must be event-driven).
- Publishing: submit a package for review (about 1 to 5 working days); a paid app takes a 15% fee and needs corporate-developer status.
- A **Workout Extension** (a widget inside the watch's own workout screen) needs API level 3.6+ and is only on the T-Rex 3, Cheetah family, T-Rex Ultra and Falcon. **The Balance is not on that list**, so Zeal on the Balance is a normal stand-alone app, not a plug-in to the native workout.

Not found, so treated as unknown until a spike proves it:

- Whether a watch app keeps running, with the screen off, for a full hour (rest timers, vibration at the end of rest, heart rate).
- The exact API level of each Balance model.
- Whether an app can record a run's GPS and heart rate itself (the Run companion's big question), and what that costs in battery.
- How a Zepp app can be installed by other people before it is public.

## How the pieces connect

Zeal is not the Zepp app, so the watch cannot talk to Zeal directly:

```
Watch (Device App)  <-- Bluetooth -->  Zepp phone app (Side Service)  <-- internet -->  Zeal's cloud (Supabase)  <-->  Zeal app
```

- **Plan down:** Zeal's phone app writes today's workout to the cloud; the Side Service fetches it and hands it to the watch.
- **Logs up:** the watch stores sets as they are logged; when the workout ends (or the phone is near) it sends them through the Side Service to the cloud; Zeal's phone app reads them and applies them to the workout.
- **Heart rate and Health:** Zeal already saves its workouts to Apple Health (`saveSessionToHealth`), so a lift logged from the watch reaches Health the same way. Runs recorded by the watch's own Workout app keep coming in through Zepp, Apple Health and the existing import.
- **Linking an account (proposed, to confirm in the spec):** Zeal > Settings shows a short code; the owner types it into the Zeal page of the Zepp app; the Side Service trades it for a token that can only read plans and write logs. The watch never holds the Zeal password.

## One shared contract for all three watches

The Live Activity (Phase 38) already holds what any watch needs: a queue of sets still to do, a rest window, a few totals. The watch contract reuses its shape, so Zeal's phone side is written once:

- **WatchPlan v1** (down): date, workout name, accent colour, units, default rest, and the ordered steps (`key`, `exerciseId`, `setIndex`, `setCount`, title, planned weight and reps, rest after, warm-up flag). For runs: distance or time target, and interval segments (work/recover with seconds or metres).
- **WatchLog v1** (up): plan key, start and end time, the sets logged (`key`, weight, reps, `loggedAt`), rest actually taken, heart rate average and maximum, and for runs the distance, time and splits.
- **Zeal side:** a "watch inbox" turns a WatchLog into the calls the app already has (`applyExternalSetLogs` for lifts, run import for runs), with the same de-duplication the Lock Screen Log button uses.
- **Apple Watch** will not need the cloud (it talks to the iPhone directly), but it uses the same two shapes. **Garmin** (Connect IQ, written in Monkey C) will have its own transport and the same two shapes.

## Phases

Each phase ends with the owner checking it on the watch (or the Zepp simulator for steps that need none) and signing off. Screenshots of the watch screen are the evidence.

- **P3-0 Spec and spikes** (no Zeal release). Owner setup below. Then, on the real watch: S1 a hello-world through `zeus preview`; S2 a Side Service fetch to a test address; S3 an app that runs a rest timer with vibration for 60+ minutes with the screen off; S4 live heart rate during a session and its battery cost; S5 whether a run can be recorded (GPS and heart rate) by the app; S6 the exact API level and screen size of the owner's Balance. Output: a short results note here, the final WatchPlan/WatchLog fields, and the cloud tables and token design.
- **P3-1 Link and plan down.** Zeal: "Link a watch" in Settings and the plan upload. Watch: a Today screen with the workout and its exercises.
- **P3-2 Lifting on the wrist.** Set screen (exercise, set 3 of 5, weight × reps), a big Log button, +/- for weight and reps, a rest ring with a vibration at the end (the owner's artboard style: green to red), skip rest, finish, a no-signal queue.
- **P3-3 Logs up and merged.** The watch inbox in Zeal; heart rate in the log; de-duplication; a "watch" badge on the workout; the finished workout saved to Apple Health as today.
- **P3-4 Run companion.** Decided by spike S5. If the app can record runs: its own run screen with run/walk and interval cues. If not: today's run plan on the wrist plus an interval timer with vibrations, while the run is recorded by the Zepp Workout app and imported as it is today.
- **P3-5 Own-watch sign-off.** Battery, a full week of real use, then the owner decides about testers or a Zepp App Store release.
- **Later tracks:** Apple Watch app (watchOS, SwiftUI, direct link to the iPhone and HealthKit), then Garmin (Connect IQ). Each gets its own spec after Amazfit, reusing the contract.

Where the code lives (proposed): `wearables/amazfit/` in this repository, a separate Zeus project with its own `package.json`. Expo and the app audits do not read it.

## Owner setup (only you can do these)

1. Tell me the exact Balance model (Balance, 2 or 3) and its firmware version.
2. Make a Zepp developer account at the Zepp OS developer site and sign in to the Zepp app with it.
3. Download the Zepp OS simulator from the developer site's device-simulator page (a Mac app).
4. Turn on developer mode in the Zepp app and bind the watch, as the "Preview on a Watch" guide describes.

I can install Zeus CLI and create the project once the model is known.

## Handoff log

- 2026-12-18: research done, decisions above recorded, no code written.
- 2026-12-29: the owner put Apple Watch ahead of Amazfit; its app is written on the branch `watch-link` and waits for a first compile.
