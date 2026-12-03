# theme/: the design system (read this first)

**Rule: never hardcode colors, radii, font sizes, spacing or durations in a screen. Import them from `@/theme`.**
If a token you need does not exist, add it here (and to the gallery), do not invent a number in the screen.

Why: one edit here restyles the whole app. Spec and roadmap: `docs/design-system-spec.md`. Numbers and rules in prose: `STYLE.md` (defers to this folder when they disagree).

## The map

| Want to change... | Edit this file | Used by |
| --- | --- | --- |
| Brand orange, accent, semantic colors, theme surfaces (dark, light, zeal, neon, earth, mythril) | `theme/color.ts` | everything via `useZealTheme()` and direct imports |
| Text styles, fonts (`FONT`, `IOS_TEXT`, named `text.*`) | `theme/type.ts` | everything |
| Radius, spacing, icon sizes, touch target | `theme/shape.ts` | everything |
| **Card look** (radius, glass fill, blur, padding, gap) | `theme/card.ts` | `components/GlassCard.tsx` (Home, Run, Train, Insights, drawers) |
| **Drawer and grouped-list look** | `theme/drawer.ts` | `components/drawers/GroupedList.tsx`, DrawerHeader, BaseDrawer |
| **iOS 27 drawer look** (every drawer by default via `DEFAULT_DRAWER_LOOK`; sizes measured from Apple's sheet) | `drawerNative` in `theme/drawer.ts` | Header checkmark: `onDone` / `doneDisabled`. A drawer with its own art paints the sheet with `sheetColor` (Advent only) |
| **Tab header title** (the name beside the profile button on Home, Workout, Run) | `text.tabTitle` in `theme/type.ts` | `components/NativeHeaderScreen.tsx` |
| **Toast look and timing** | `theme/toast.ts` | `components/ui/ToastView.tsx` |
| First-run and sales screens (always-dark Login, walkthrough, Paywall) | `theme/brand.ts` | `app/login.tsx`, `app/walkthrough.tsx`, `PaywallModal`, onboarding headings |
| Workout tab and its parts (set logger, rest timer, section checklists) | `theme/workout.ts` | `app/(tabs)/workout.tsx`, `RestTimerBar`, `WorkoutTimerCard`, `WorkoutOverviewCard` |
| Springs, durations, haptics (`haptic.success()` etc.) | `theme/motion.ts` | animations everywhere |

Old import paths `@/constants/colors`, `@/constants/typography`, `@/constants/animation` still work (they re-export from here). New code imports `@/theme`.

## The shared UI kit: `@/components/ui`

Build screens from these (import from `@/components/ui`), not from raw `View`s with hardcoded styles:

| Component | Use for | Look comes from |
| --- | --- | --- |
| `Card` (`variant: shell / glass / solid`, `padded`, `onPress`) | Every card | `theme/card.ts` (`defaultVariant` picks the app-wide look) |
| `CardTitle`, `CardSection` | The muted title above a card (dot, right accessory) | `theme/card.ts`, `theme/type.ts` |
| `Drawer` (title, back/close, `headerExtra`, content padding) | Every new drawer | `theme/drawer.ts` |
| `Section`, `Row`, `OptionRow`, `FieldRow`, `ExpandRow` | Grouped lists in drawers | `theme/drawer.ts` |
| `MenuRow` (from `components/drawers/GroupedList`) | A choice from a short list (`placeholder` shows until something is picked). In a drawer the options slide in as a page, like iOS Settings | `DEFAULT_PICKER_STYLE` in `theme/drawer.ts`: `'page'` or `'menu'` (system pop-up) changes every picker row |
| `SwitchRow`, `SliderRow` (from `components/drawers/GroupedList`; `ListRow` also takes `subtitle` and `iconColor`) | An on/off setting, or a value on a slider, inside a grouped list | `theme/drawer.ts` |
| `DateRow` (from `components/drawers/GroupedList`) | A date, or a time with `mode="time"`: Apple's compact pill on iOS, system dialog on Android | `theme/drawer.ts` |
| `Button`, `Chip`, `Pill` | Actions, selectors, small tinted labels | `theme/` tokens |
| `ProgressRing` (`components/ui/ProgressRing`) | A ring that fills to a share (awards, run badges, weekly goal) | `theme/color.ts` |
| `BrandButton` (`components/ui/BrandButton`) | The orange gradient button of Login and the walkthrough | `theme/brand.ts` |
| `PopupCard` | The one centered pop-up (record, medal, Pro intro): art, title, short line, one big button | `theme/` tokens; anything with a list or a field is a `Drawer` instead |
| `ChoicePrompt` | A question with a few answers: system alert on iOS, `PopupCard` elsewhere | system |
| `Stat`, `EmptyState` | Big number + label; "nothing here yet" | `theme/type.ts`, `theme/shape.ts` |
| `toast.show({ kind, title, message, actionLabel, onAction })` | Every toast (one queue; `ToastHost` is mounted in `app/(tabs)/_layout.tsx`) | `theme/toast.ts` |
| `confirm({ title, message, destructive })`, `notice(...)` | Every "are you sure?" and message alert | `services/confirm.ts` |

Note: `toast` from `@/components/ui` is the imperative API; the toast look tokens are `toast` in `@/theme` (import as `toast as toastTheme`).
Old components (`GlassCard`, `GroupedList`) still exist and now share the same tokens; new code uses the kit.

## Checking a change

1. Open **Settings > Breaker Panel > Design gallery**: every token and shared component in every theme (dev builds only).
2. Run `npm run audit:theme`. It fails if any file gets MORE hardcoded values than `scripts/audit/theme-baseline.json` (new files must have none). The baseline only goes down: after migrating a screen run `npm run audit:theme -- --update` to lock the lower number in.
3. Run `npm run audit:drawers` after adding a sheet or pop-up. It fails when a file uses a raw `Modal`, `BaseDrawer`, `DrawerHeader` or the bottom-sheet library outside the listed exceptions in `scripts/audit/drawer-check.js`.

## Adding to the system

- New token: add to the right file above, add a sample to `components/drawers/DesignGalleryDrawer.tsx`, add a row to the map here.
- New shared component: give it a header comment `// SHARED UI: used by N screens. Edit here to change it everywhere. Tokens live in theme/.`
- Bespoke exceptions (seasonal Advent look, plan medals) stay in their own components; say why in a comment.
