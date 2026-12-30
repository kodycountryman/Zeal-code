# theme/: the design system (read this first)

**Rule: never hardcode colors, radii, font sizes, spacing or durations in a screen. Import them from `@/theme`.**
If a token you need does not exist, add it here (and to the gallery), do not invent a number in the screen.

Why: one edit here restyles the whole app. Spec and roadmap: `docs/design-system-spec.md`. Numbers and rules in prose: `STYLE.md` (defers to this folder when they disagree).

## The map

| Want to change... | Edit this file | Used by |
| --- | --- | --- |
| Brand orange, accent, semantic colors, theme surfaces (dark, light) | `theme/color.ts` | everything via `useZealTheme()` and direct imports |
| Text styles, fonts (`FONT`, `IOS_TEXT`, named `text.*`) | `theme/type.ts` | everything |
| Radius, spacing, icon sizes, touch target | `theme/shape.ts` | everything |
| Named color swatches (art, medals, share cards, map, theme previews) | `theme/palette.ts` | components with their own look |
| **Card look** (radius, glass fill, blur, padding, gap) | `theme/card.ts` | `components/GlassCard.tsx` (Home, Run, Train, Insights, drawers) |
| **Drawer and grouped-list look** | `theme/drawer.ts` | `components/drawers/GroupedList.tsx`, DrawerHeader, BaseDrawer |
| **iOS 27 drawer look** (every drawer by default via `DEFAULT_DRAWER_LOOK`; sizes measured from Apple's sheet) | `drawerNative` in `theme/drawer.ts` | Header checkmark: `onDone` / `doneDisabled`. A drawer with its own art paints the sheet with `sheetColor` (Advent only) |
| **Tab header title** (the name beside the profile button on Home, Workout, Run) | `text.tabTitle` in `theme/type.ts` | `components/NativeHeaderScreen.tsx` |
| **Toast look and timing** | `theme/toast.ts` | `components/ui/ToastView.tsx` |
| First-run and sales screens (always-dark Login, sign-up, walkthrough, Paywall) | `theme/brand.ts` | `app/login.tsx`, `app/onboarding.tsx`, `app/walkthrough.tsx`, `PaywallModal` |
| **Member card at sign-up** (metal, sizes, glow; night-to-sunrise colors and timings) | `memberCard` and `dawn` in `theme/brand.ts` | `components/onboarding/*` |
| **Color themes** (the list in Settings > Color theme) | `theme/packs.ts`; picture themes in `theme/pictures.ts`, one-light themes in `theme/concepts.ts` | everything via `useZealTheme()`; pictures drawn by `components/ThemePicture.tsx` |
| Workout tab and its parts (set logger, rest timer, section checklists) | `theme/workout.ts` | `app/(tabs)/workout.tsx`, `RestTimerBar`, `WorkoutTimerCard`, `WorkoutOverviewCard` |
| **Fun Mode** (night colors, big type, where the line crosses the screen, its theme pack) | `theme/fun.ts` | `components/fun/*`, the 3D scenes in `modules/zeal-fun`, `FUN_PACK` while the switch is on |
| **Run screen's light** (the colors over the map at night, sunrise, day and sunset, on Dark and Light) | `theme/daylight.ts` | `components/run/DaylightMap.tsx` |
| Springs, durations, haptics (`haptic.success()` etc.) | `theme/motion.ts` | animations everywhere |

Import from `@/theme` (or the single file, e.g. `@/theme/color`). The old `@/constants/colors|typography|animation` paths are gone.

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
| `CheckRow` (from `components/drawers/GroupedList`) | A tick list: checkmark in front, an optional (i) behind | `theme/drawer.ts` |
| `SegmentedControl` (`components/ui/SegmentedControl`) | A few choices side by side, as in iOS | `theme/drawer.ts` |
| `DateRow` (from `components/drawers/GroupedList`) | A date, or a time with `mode="time"`: Apple's compact pill on iOS, system dialog on Android | `theme/drawer.ts` |
| `Button`, `Chip`, `Pill` | Actions, selectors, small tinted labels | `theme/` tokens |
| `ProgressRing` (`components/ui/ProgressRing`) | A ring that fills to a share (awards, run badges, weekly goal) | `theme/color.ts` |
| `BrandButton` (`components/ui/BrandButton`) | The big gradient button of Login, sign-up and the walkthrough | `theme/brand.ts` |
| `PopupCard` | The one centered pop-up (record, medal, Pro intro): art, title, short line, one big button | `theme/` tokens; anything with a list or a field is a `Drawer` instead |
| `ChoicePrompt` | A question with a few answers: system alert on iOS, `PopupCard` elsewhere | system |
| `Stat`, `EmptyState` | Big number + label; "nothing here yet" | `theme/type.ts`, `theme/shape.ts` |
| `toast.show({ kind, title, message, actionLabel, onAction })` | Every toast (one queue; `ToastHost` is mounted in `app/(tabs)/_layout.tsx`) | `theme/toast.ts` |
| `confirm({ title, message, destructive })`, `notice(...)` | Every "are you sure?" and message alert | `services/confirm.ts` |

Note: `toast` from `@/components/ui` is the imperative API; the toast look tokens are `toast` in `@/theme` (import as `toast as toastTheme`).
`GlassCard` and `GroupedList` are what the kit's `Card` and `Section` / `Row` are built on; new code uses the kit names.

## Colors that change with the theme

A theme can sit on black, deep red or bright yellow, so a fixed color that reads on one can vanish on another. In a component:

- Success, warning, danger, info, recovery: `colors.status.*`, not `SEMANTIC.*`. For a color picked in a constant outside the component, `themedSignal(colors, color)`.
- A training style's color: `look.styleHues[style]`, not `WORKOUT_STYLE_COLORS[style]` (`themedStyle(look, color)` for a constant), or `styleTint` where the theme may want its accent instead.
- A filled button Zeal+ draws itself: `actionFill(look, accent)` for the fill and `onFill(look)` for the words. Never white on the accent: some accents are pale.

### Picture themes

Chapel, Vinyl, Shallows, Homestretch, Mended and Noon stand on a still picture (`assets/themes`): one for Home, Workout and Run, one for Focus with its light around the dial. To add one, draw both pictures at 804 x 1748 with the dial's middle at 385 of 874, keep them quiet where loose words sit, add the colors to `theme/pictures.ts` and the files to `components/ThemePicture.tsx`. `look.paint` is set only on these themes, so anything that depends on it leaves the others and Fun Mode alone.

## Checking a change

1. Open **Settings > Breaker Panel > Design gallery**: every token and shared component in every theme (dev builds only).
2. Run `npm run audit:theme`. It fails on any hardcoded color, radius, font size or `Alert.alert` in `app/`, `components/` or `context/`.
3. Run `npm run audit:themes` after touching a theme. It checks every picture theme's words against its cards, and that nothing of theirs reaches the other themes or Fun Mode.
4. Run `npm run audit:drawers` after adding a sheet or pop-up. It fails when a file uses a raw `Modal`, `BaseDrawer`, `DrawerHeader` or the bottom-sheet library outside the listed exceptions in `scripts/audit/drawer-check.js`.

## Adding to the system

- New token: add to the right file above, add a sample to `components/drawers/DesignGalleryDrawer.tsx`, add a row to the map here.
- New shared component: give it a header comment `// SHARED UI: used by N screens. Edit here to change it everywhere. Tokens live in theme/.`
- Art with its own look (Advent, plan medals, share cards, map style) takes its colors from `swatch` (`theme/palette.ts`) or `theme/advent.ts`, not from the UI roles, so restyling the UI leaves it alone.
- `radiusStep` and the odd `TYPE_SIZE` names hold sizes the app already used, at their exact values. Prefer `radius` and `text.*` in new UI.
