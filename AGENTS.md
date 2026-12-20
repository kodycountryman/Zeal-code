# Zeal+ — Codex Context

## Authorization
Full read/write access to all files in this project is authorized. Make edits directly without asking for permission on individual files.

## What This App Is
**Zeal+** is an AI-powered fitness training app for iOS and Android. It generates personalized workouts using AI, tracks training plans, syncs with Apple Health/Google Health Connect, and monetizes via RevenueCat subscriptions (Free and Pro tiers).

- **Platform**: Expo 54 / React Native 0.81 / React 19
- **Routing**: Expo Router (file-based, app/ directory)
- **AI**: Vercel AI SDK (`ai` + `@ai-sdk/google`) with Gemini 2.0 Flash + Zod schemas for structured workout output
- **State**: React Context (3 providers) + Zustand + AsyncStorage + React Query
- **Styling**: NativeWind + React Native StyleSheet + glass-morphism design language
- **Fonts**: Outfit (primary, 400–800) + Playfair Display (headings)
- **Subscriptions**: RevenueCat
- **Health**: react-native-health (iOS) + react-native-health-connect (Android)

## Key File Map

| Path | What it is |
|------|-----------|
| `app/(tabs)/index.tsx` | Home/Dashboard tab |
| `app/(tabs)/workout.tsx` | Workout execution tab — 6000+ lines, core experience |
| `app/(tabs)/_layout.tsx` | Tab layout with FloatingDock |
| `app/_layout.tsx` | Root layout with all providers |
| `app/onboarding.tsx` | Multi-step onboarding flow |
| `app/login.tsx` | Auth screen |
| `services/workoutEngine.ts` | Exercise DB, AI orchestration (102KB) |
| `services/aiWorkoutGenerator.ts` | Zod schemas + AI prompt generation |
| `services/styleRules.ts` | Training style definitions (36KB) |
| `services/styleFormats.ts` | Style-specific AI prompts (38KB) |
| `services/planEngine.ts` | Multi-week training plan generation |
| `services/healthService.ts` | Apple Health / Health Connect integration |
| `services/purchases.ts` | RevenueCat subscription logic |
| `services/proGate.ts` | Pro feature gating |
| `context/AppContext.tsx` | Theme, user prefs, muscle readiness |
| `context/WorkoutTrackingContext.tsx` | Real-time workout state |
| `context/SubscriptionContext.tsx` | RevenueCat + paywall state |
| `theme/` | Design system tokens. README is the map |
| `components/drawers/` | 16 bottom-sheet drawer modals |
| `components/FloatingDock.tsx` | Custom bottom tab bar |
| `components/GlassCard.tsx` | Reusable glass-morphism card |
| `components/SwipeableExerciseRow.tsx` | Drag-to-delete exercise rows |

## Design System
- **Primary reference**: Apple Human Interface Guidelines (Lists & Tables)
- **Pattern**: Glass-morphism — semi-transparent cards with subtle borders
- **Theme system**: system / dark / light / zeal / neon (set in AppContext)
- **Accent colors**: mapped per training style
- App should feel native, clean, and intentional — consistent with iOS design language
- **→ Read `STYLE.md` before making any visual or structural change.** It contains border radius rules, color hierarchy, typography scale, component constraints, interaction patterns, and a pre-edit checklist.

## Training Styles
- **Free tier**: Strength only (workout plans)
- **Pro tier**: Bodybuilding, CrossFit, HIIT, Pilates, Mobility, Low-Impact, Hybrid, Hyrox + all Running plans

## Project 2 — Friends and Community

For Project 2 or a release while Community is in progress, read [the master roadmap](docs/ROADMAP.md#project-2-friends-and-community) first, then [the shared build plan](docs/PROJECT-2.md). Claude Code and Codex use the same phase IDs, evidence and handoff. The master roadmap controls activation. The [workshop](docs/PROJECT-2-WORKSHOP.md) records decisions and ideas, not an implementation queue.

Before each Project 2 phase, read the shared handoff and workshop answers. Ask the owner the remaining phase-specific questions in manageable rounds, explain the tradeoffs and recommend defaults. Record answers and open issues in the shared plan before dependent work. Do not repeat settled questions or treat silence as approval.

Preserve the [floating dock layout](docs/project-2/dock.png). Keep the round quick action separate on the right. The owner approved Home · Train · Run with Community off and Home · Community · Train · Run when enabled. Community remains off for ordinary builds and stays hidden during active training. Use the [P2-2a master switch and release guard](docs/project-2/P2-2a.md). Ordinary production and hotfix builds must default off. Run `npm run test:community` and `npm run check:release` for release work. Recheck both modes after every build phase. Record the last verified step, remaining checks and owner sign-off in the shared handoff before switching assistants. Never infer approval from a checked box.

## Git Workflow
- Main branch: `main`
- Always `git push` before switching Macs; `git pull` on the other Mac before coding
- Repo: https://github.com/kodycountryman/Zeal-code (push target)

## Dev Server
```bash
npm install          # first time in a new folder location
npx expo start --tunnel   # start dev server (tunnel for physical device)
```
Scan QR code with Expo Go app on iPhone.

## Recent Fixes (from PLAN.md)
1. Fixed drag-and-drop drop position offset (measureInWindow, removed double scroll subtraction)
2. Fixed swipe-left accidentally triggering scroll (increased PanResponder thresholds)
3. Fixed time slider not affecting workout length (added getTargetExerciseCount, inject into AI prompt)
4. Added Core Finisher toggle in SettingsDrawer

## Active Notes
- `workout.tsx` is intentionally massive — avoid splitting unless necessary
- For releases, verify `DEV_FORCE_PRO` is `null` and `TEST_ACCOUNT_SWITCH` resolves to `false` in `constants/devFlags.ts`. Run `npm run check:release` and check derived values too.
- 1 moderate npm vulnerability present (non-blocking, from `npm audit`)

## Exercise animation production

When the owner sends exercise GIF links for Zeal+, treat each linked animation as approved for its exact matching Storage replacement. Process each link in order without another approval request. Inspect the motion and match the exercise ID, filename and URL before writing. If a match is ambiguous, leave that object unchanged and clarify. Newly generated artwork still requires review.

Before creating or revising any exercise animation, read [animation-production/STYLE_GUIDE.md](animation-production/STYLE_GUIDE.md) and inspect all three owner-supplied master GIFs in `animation-production/references/`. Pause generation if either is missing. Follow [the production workflow](animation-production/README.md) one exercise at a time. Only the owner may authorize a creative direction change or approve a specific production replacement.
