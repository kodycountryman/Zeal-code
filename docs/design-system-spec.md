# Design system ("hooks"): spec (DRAFT, 2026-12-01)

> Update 2026-12-03: the migration is finished. The shims and the audit baseline described below are gone; `npm run audit:theme` now fails on any hardcoded value. `theme/README.md` is current.

Status: **draft, open questions answered 2026-12-01, awaiting final go. Nothing built.** Parked in `docs/ROADMAP.md`; becomes a phase only when the owner promotes it.

## 1. Goal

Change how the app looks in **one place** and have every screen follow. Concretely:

| Change you want | Edit this one place |
| --- | --- |
| Card look (Workout card, Training Score, Calendar, Insights groups...) | `theme/card.ts` (the Card theme) |
| Drawer look (header, grouped lists, backdrop, detent) | `theme/drawer.ts` + `Drawer` shell |
| Toast look and timing | `theme/toast.ts` + one `toast.show()` API |
| Brand orange / accent rules | `theme/color.ts` |
| Type scale, radius, spacing | `theme/type.ts`, `theme/shape.ts` |
| Motion and haptics | `theme/motion.ts` |

Success test: change `card.radius` from 28 to 20 and **every** card changes with zero other edits; add a new screen and it looks right using only `theme/` imports.

## 2. Decisions already made (owner, 2026-12-01)

- Scope is the **full system** (not tokens-only).
- **Brand orange is fixed** (tab bar, Play, FAB, Pro badge). **Accent follows the user's color pick** (buttons, rings, selected chips, links).
- Semantic colors (success, warning, danger, info, recovery, Pro gold, readiness) and training-style colors get tokens, read from one place.
- **Card theme = one preset in code** (no user setting). Presets can be added later behind the same hook.
- Shared pieces beyond cards/drawers/toasts: buttons, chips, rows, typography and numbers, motion and haptics, alerts/empty states/copy.
- Migration is **screen by screen, one phase per area**, before/after screenshots each time.
- **Card look: the Home glass shell becomes the one card look for the whole app.** Phases A and B stay visually identical (no surprises while the hook is built); the switch to the shell happens in Phase C onward by flipping `theme/card.ts`, so Train, drawers and the rest follow as they migrate.
- **Paper theme is dropped.** Saved `paper` users fall back to Light (migration in Phase A); removed from `colors.ts`, the theme picker and the gallery.
- **Seasonal looks (Advent candy cane, plan medals) stay bespoke**, not tokenized.
- **Design gallery is Breaker Panel only** (hidden from users, including TestFlight).
- Guardrails: STYLE.md + CLAUDE.md index, header comments on shared components, design gallery in the Breaker Panel, **audit script that blocks new violations** (old ones grandfathered).

## 3. Where we are today (measured 2026-12-01)

Good foundations already exist; the gap is that they are optional and scattered.

| Existing | Where | Problem |
| --- | --- | --- |
| Color sets for 5 themes (dark, light, paper, zeal, neon), `glass.*`, `status.*`, `brand.*` | `constants/colors.ts`, `useZealTheme()` | Many screens still hardcode hex/rgba instead of reading these |
| `FONT` (SF vs Outfit by OS) and `IOS_TEXT` (iOS text styles) | `constants/typography.ts` | About 1,170 `fontSize` values; most skip `IOS_TEXT` |
| `GlassCard` (variant, `shell`, radius, 3 breakers) | `components/GlassCard.tsx` | 28 files use it, 27 use `colors.card` directly, Home uses `shell`; no single "card theme" |
| `Button`, `Chip` | `components/` | Not used everywhere (bespoke buttons remain) |
| `GroupedSection`, `ListRow`, `OptionRow`, `FieldRow`, `DrawerHeader`, `BaseDrawer` | `components/drawers/` | Newer drawers use them; older ones and Insights-style stacks differ |
| `SWIFT_SPRING`, `SWIFT_REANIMATED_SPRING` | `constants/animation.ts` | Only two presets; durations/fades/haptics are ad hoc |
| `LoggedWorkoutToast` | `components/` | Only one toast, hardcodes `#22c55e` and rgba fill; no shared API |
| `Alert.alert` | 79 call sites | No shared look |
| Raw values | `app/` + `components/` | ~690 hex, ~450 rgba, ~1,170 fontSize, ~780 borderRadius, 73 raw `#f87116`, ~211 literal white |

## 4. Target structure

```
theme/
  README.md        <- the map. First file any session opens. Lists every token + component and the rule "never hardcode".
  index.ts         <- re-exports everything below
  color.ts         <- brand, accent resolver, semantic, training-style lookup, per-theme surfaces (moves Colors out of constants/colors.ts, which re-exports for now)
  type.ts          <- named text styles (see 5.2)
  shape.ts         <- radius, spacing, hairline, icon sizes, touch targets
  card.ts          <- THE Card theme (fill, border, radius, padding, shadow, glass on/off per OS)
  drawer.ts        <- drawer header, section title, row heights, detent, backdrop
  toast.ts         <- toast fill, radius, position, duration, variants
  motion.ts        <- springs, durations, fades, press feedback, haptic map
components/ui/     <- the components that consume theme/ (Card, Button, Chip, Row, Section, Toast host, Sheet/Alert, EmptyState, Stat, Pill)
```

Rules:
1. `theme/` is the **only** place raw hex/rgba/radius/fontSize/duration numbers may live.
2. Screens import from `@/theme` and `@/components/ui`. They never import `constants/colors.ts` directly (kept as a re-export shim until migration ends).
3. `useZealTheme()` stays as the hook; it gains `theme.card`, `theme.type`, `theme.accent` etc. so existing call sites keep working.

## 5. Tokens

### 5.1 Color
- `brand.orange` (fixed `#f87116`), `brand.pro` (gold). Used only by: tab bar, Play, FAB, Pro badge, paywall.
- `accent` (user's pick, from `ZEAL_ACCENT_COLORS`): buttons, rings, selected chips, links, progress, active states. `accentOn` (contrast text color via `getContrastTextColor`), `accentSoft` (12% fill), `accentBorder`.
- `semantic`: success, warning, danger, info, recovery, readiness, score. `semanticSoft` fills.
- `trainingStyle(styleId)`: single lookup replacing scattered `WORKOUT_STYLE_COLORS` reads.
- Themes: system, dark, light, zeal, neon, earth, mythril (paper removed).
- Surfaces per theme: background, card, cardSecondary, groupedFill, input, overlay, divider, hairline, glass tint.
- Text: primary, secondary, muted, inverse, onAccent.
- Rule: no `'#fff'`, `'white'`, `'black'`, `rgba(255,255,255,x)` in screens; use `text.onAccent`, `surface.*`, `overlay.*`.

### 5.2 Type
Named styles (each = size, line height, family via `FONT`): `largeTitle`, `title`, `headline`, `body`, `row`, `subhead`, `footnote`, `caption`, `sectionTitle` (muted 13 pt), plus numbers: `bigNumber` (Outfit 800, 30 pt like Home cards), `statNumber` (22), `numberSmall`. Minimum size 11. Replaces ~1,170 fontSize literals over migration.

### 5.3 Shape
- Radius: `group` 20, `card` (from Card theme), `sub` 12, `chip` 8, `bar` 4, `pill` full. (Matches STYLE.md section 4; confirm numbers during Phase A.)
- Spacing: 4, 8, 12, 16, 20, 24 (`space.1..6`); screen gutter 16; card padding from Card theme.
- Icon sizes (16, 20, 24), stroke weights, min touch target 44.

### 5.4 Motion and haptics
`motion.spring.swift`, `motion.fade.{quick,normal}`, `motion.press` (scale/opacity), `motion.sheet`. `haptic.{select, success, warning, error, impact}` mapped to events so "set completed", "goal reached", "delete" always feel the same.

## 6. Components (public API sketch)

| Component | Replaces | Notes |
| --- | --- | --- |
| `Card` (`variant: 'standard' | 'hero' | 'inset'`, `onPress`, `padding`) | `GlassCard` usages, `colors.card` boxes, Home `shell` | Reads `theme/card.ts`. `GlassCard` becomes a thin alias, then is deleted. |
| `CardTitle` (title above the card, optional chevron top-right) | per-card title code on Home/Run | Bakes in the "titles above cards" rule |
| `Section` + `Row` (+ `OptionRow`, `FieldRow`, `ExpandRow`) | `GroupedSection/ListRow` | Moves from `components/drawers/GroupedList` unchanged in behavior |
| `Drawer` (shell: header, scroll, reset key, detent, backdrop) | `BaseDrawer` + `DrawerHeader` wiring in each drawer | Keeps native iOS-27 sheet vs gorhom switch inside |
| `Button`, `IconButton`, `Chip`, `Pill` | existing `Button`, `Chip`, bespoke pills | One tap-feedback + haptic |
| `Toast` host + `toast.show({ kind, title, message, action })` | `LoggedWorkoutToast`, ad hoc banners | Kinds: success, info, warning, error, undo. One queue, one position, one duration table |
| `confirm()` / `ActionSheet` / `Alert` wrapper | 79 `Alert.alert` | Same API shape so migration is mechanical |
| `EmptyState`, `Stat`, `StatTiles`, `Meter`, `Spark` | Insights `parts.tsx`, various | Promote Insights parts to shared |

Every shared component starts with:
```
// SHARED UI: used by N screens. Edit here to change it everywhere.
// Tokens live in theme/. Do not hardcode colors, radii or font sizes in this file.
```
(N is kept by the gallery/audit; see section 8.)

## 7. Migration plan (one phase per area, owner sign-off between)

| Phase | Work | Done when |
| --- | --- | --- |
| **A. Foundation** | Create `theme/`, drop Paper (saved users fall back to Light), move tokens, `useZealTheme` returns the new groups, `constants/colors.ts` re-exports. No visual change. Gallery screen v1. Audit script v1 (baseline snapshot of existing violations). | App looks identical (screenshots of 8 screens match); gallery shows tokens; audit passes against baseline |
| **B. Shared components** | `Card`, `CardTitle`, `Section/Row`, `Drawer`, `Button/Chip/Pill`, `Toast`, `confirm`. Old components become aliases. | Each component in gallery in every theme; no screen migrated yet |
| **C. Home + Run** | Move Home cards, Run cards and run dock to `Card`/`CardTitle`/tokens. | Change `card.radius` once and Home + Run both follow |
| **D. Train / Workout** | Training list, preview, `workout.tsx` surfaces (layout unchanged per owner rule, only tokens). | Same layout; no hex left in train files |
| **E. Drawers** | All 30+ drawers to `Drawer` + `Section/Row`. | Every drawer header/title/list identical |
| **F. Insights, Athlete Profile, Awards** | Already grouped-list; swap to shared parts, fix Awards mismatch while here. | One Awards source shown in both |
| **G. Onboarding, Paywall, Login, misc** | Remaining screens, toasts and 79 alerts to shared API. | Audit baseline count is 0 |
| **H. Lock down** | Remove old aliases/shims, switch audit to "zero violations anywhere". | `constants/colors.ts` shim deleted |

Each phase ends with before/after screenshots and the audit count going down.

## 8. Keeping it consistent (guardrails)

1. **`theme/README.md`** is the single map. `CLAUDE.md` gets a first-line rule: "UI work: read `theme/README.md` and `STYLE.md` first; never hardcode colors, radii, font sizes or durations; use `@/theme` and `@/components/ui`." `STYLE.md` opens with the same line and defers numbers to `theme/` (so numbers are not duplicated in prose and drift).
2. **Header comment** on every shared component (section 6).
3. **Design gallery** (`Settings > Breaker Panel > Design gallery`): every Card variant, Row, Button, Chip, Toast kind, Drawer, EmptyState, type style and color swatch in every theme with a theme switcher. This is how a change is verified in one place.
4. **Audit script** `npm run audit:theme` (added to `check:release` flow): scans `app/`, `components/`, `context/` for raw hex, `rgba(`, `borderRadius:`, `fontSize:`, `Alert.alert`, `'#fff'`/`'white'` outside `theme/`. Keeps `scripts/audit/theme-baseline.json` (count per file). **Fails if any file's count rises or a new file has any.** The baseline shrinks each phase and can only go down.
5. **Commit rule** (added to STYLE.md pre-edit checklist): run `npm run audit:theme` before every commit touching UI.
6. **Memory note** for the owner's Claude memory: "design system lives in `theme/`; read README first."

## 9. Risks and how we handle them

- **Subtle visual shifts** during migration: each phase screenshots before/after on iPhone sim in dark and light; keep numeric values identical in Phase A/B.
- **Liquid-glass (iOS 27) vs fallback paths** differ: `card.ts` exposes `glass` on/off per OS and keeps the existing breakers (`cardGlass`, `liquidCards`).
- **workout.tsx (6000+ lines)**: tokens only, layout frozen, done in Phase D with small commits.
- **Native modules** (tab bar, segmented, sheets) take colors from JS props: tokens feed them the same way, no native changes expected.
- **Scope creep**: new ideas go to the Parking lot; each phase has a "Done when" list.

## 10. Open questions

Resolved 2026-12-01: card look (Home glass shell for all, after identical A/B), seasonal tokens (no), Paper theme (drop), gallery access (Breaker Panel only).

Still open (small, decide in Phase A):
1. Folder names: `theme/` and `components/ui/`, or `design/`?
2. Exact radius/spacing numbers: confirm STYLE.md section 4 values against the Home shell (28) before they become tokens.

## 11. Drawer reference: Apple's own sheet (measured 2026-12-02)

Source: Calendar > new event, iPhone 18 Pro Max simulator, iOS 27, dark, full height. Values in points, rounded.

| Part | Apple |
| --- | --- |
| Side inset of groups | 20 |
| Close and confirm buttons | 44 round glass, 20 from the sheet's top and sides; confirm is greyed until valid |
| Section title | 17 semibold, secondary color, sentence case, text aligned with row text (40 from screen edge), about 12 above its group |
| Group radius | about 26 (a single row reads as a capsule) |
| Row height | 54 (57 for rows holding date pills) |
| Row side padding | 20 |
| Divider | inset on both sides (16 to 20); starts at the label when rows have icons |
| Row text | 17 regular; values secondary with an up/down chevron (pop-up menu) |
| Date and time | capsule pills about 37 tall |
| Colors (dark, full height) | sheet #1c1c1e, group #2c2c2e |
