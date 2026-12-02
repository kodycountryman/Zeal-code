# Insights drawer: visual and function audit (2026-12-01)

Scope: `components/drawers/InsightsDrawer.tsx` (2,466 lines, four tabs: Insights, Awards, Stats, Running) plus `components/run/RunInsights.tsx` and `services/runBadges.ts`. Checked in the simulator (dark theme, test profile, Pro on) and by reading the code. Not yet checked: light theme, Android, free (non-Pro) state on screen.

## A. What it should look like (matching what we've leaned into)

The newer drawers (About Me, Athlete Profile, Settings, Modify) share one language: native-feeling sheet, round glass X, plain grouped lists on `colors.card`, sentence-case muted section titles above each group, one accent, no per-card chrome. Insights is still the old "stack of glass cards" language.

| Today | Target |
| --- | --- |
| 28 `GlassCard`s stacked with 12 pt gaps, each with its own border and padding | Grouped sections: muted title above (same as Home), one rounded group per topic, hairline row dividers. STYLE.md already says drawers use `colors.card`, not GlassCard |
| Section titles are ALL CAPS, 11 pt bold, letter-spaced 1 pt ("FITNESS PROFILE") | Sentence case, 13 pt medium muted, left-aligned above the group ("Fitness profile") |
| Custom 4-item tab pill with hardcoded white text (`rgba(255,255,255,.3)`) | One native-style segmented control (the Run/Workout switch look), theme colors. Also fixes light mode (see bugs) |
| Every card has its own info "i" toast (custom Modal) | One ⓘ button in the title row opening a small native sheet or alert; drop the custom Modal |
| Mixed gold, orange and per-style colors for the same idea (earned = gold check here, orange ring in Athlete Profile) | Orange (`accent`) for earned/progress, muted gray for locked; gold only for Pro |
| About 120 font-size declarations across 14 different sizes (7 to 28 pt), many under 11 pt | Type scale from STYLE.md: 11 minimum, title 13, row 15/17, big number 28/30 Outfit 800 like the Home cards |
| Radii 2, 3, 4, 6, 8, 10, 12, 16, 20, 23 | Fixed set from STYLE.md: 20 group, 12 sub-card, 8 chips, 4 bar caps |
| Two tab names for one drawer ("Insights" title on the Insights tab, "Achievements" on Awards, "Stats for Nerds") | Title stays "Insights"; the segmented control carries the tab names ("Overview, Awards, Stats, Running") |

Recommended structure per tab (what "done" looks like):
- **Overview:** Fitness profile (radar, simplified) -> Readiness -> This week -> Training load -> Strength -> Duration/peak window -> Health today.
- **Awards:** Summary row ("N of M earned" like Athlete Profile), then grouped lists by category with ring badges; tap opens the existing AchievementModal.
- **Stats:** one grouped list per topic as label/value rows (it already mostly is), charts only where a chart earns its place.
- **Running:** same Awards pattern for run badges; weekly/monthly volume group on top.

## B. Bugs and wrong numbers found

Seen on screen:
1. **Radar legend overlaps the Core axis label** ("Benchmark / Volume estimate / Recent runs" print over "65% ADVANCED"). Axis labels also sit on the FITNESS PROFILE title row ("Upper Push" shares the line with the title), and the empty axis shows "Conditioning / Log conditioning" in 10 pt gray.
2. **Scroll offset carries across tabs.** Switching to Awards or Running opens mid-list because all four tabs share one ScrollView. Reset to top on tab change.
3. **Cards cut off hard under the pinned tab bar** (no fade or inset), so partial cards peek out below the pill.
4. **Training load calls a partial week a "Deload Week".** The current (unfinished) week is compared with full weeks, so on any Monday/Tuesday it reads as a collapse. Same family: **"This week vs your first week: -75% volume"** and **"This month vs last month: 0 / 0 / 0, -100%"** on the 1st of a month. All three need "so far" logic (compare to the same point in the previous period) or a "not enough data yet" state.
5. **Average session duration sparkline fills only ~65% of the card width** and leaves a big empty band underneath (SVG width is not tied to the container).
6. **Workout time of day:** the "0" labels float at different heights above empty bars.
7. **Running tab: "First half" and "First marathon" show "1/1" while still locked.** In `evaluateBadge` those cases return `unlocked` with no `current`, so the tile falls back to showing the target as progress. Show nothing (or "Not yet") for one-shot badges.
8. **Awards: "880717.5/1000000"** (unformatted decimal on The Millionaire). Format with commas and round.
9. **Duplicate content:** Avg session duration and Peak performance appear on both the Insights and Stats tabs.
10. **The big empty area under the last Insights card** (no bottom inset logic, content ends mid-sheet).

From the code:
11. **Light theme is broken in the tab bar.** Tab labels and icons are hardcoded white at 30% / 95% (`InsightsDrawer.tsx` ~l.645), and the pill is white-on-white. Roughly 24 other hardcoded white/rgba values (+ 64 hex colors).
12. **`InfoHeader` is defined inside the component**, so every render makes a new component type: all headers remount, and any pending tap on one is lost. Move it out.
13. **Free-tier gating is inconsistent.** Free users are told "Showing last 7 days", but radar, coach tips, strength insights, PRs, style insights, readiness, durations and every Stats calculation use the full `tracking.workoutHistory`, only some cards use `displayHistory`. Either gate all of it or none; right now it leaks more than the banner promises.
14. **Streak mismatch.** The drawer computes its own "workout streak" (consecutive workout days; shows "1d") while Home now shows the login-based streak (85). Two different numbers named "streak". Pick one meaning or label the drawer's "Workout streak".
15. **Week start mismatch.** This drawer's "this week" starts Sunday (`getWeekStartDate`), the Run tab and run stats start Monday. The same Monday run lands in different weeks on different screens.
16. **~35 `useMemo` computations run while the drawer is closed** (it is always mounted) and all four tabs are computed even though one is visible. Compute per active tab and only when `visible`.
17. **Health fetch** has no error or empty state: if Health is connected but returns nothing, the card shows zeros as if real. No refetch while the drawer stays open.
18. **Imported workouts (from Apple Watch)** have no exercises, volume or score detail, so they dilute averages (session quality, volume trends, "most popular"). Decide: count them in totals only, or exclude them from strength analytics (`importedFrom` is now on every imported log).
19. **Tab pill measures itself with `onLayout` offsets** (4 state setters, re-rendering the whole 2,400-line component on each); a transform from a shared value or the native segmented control avoids this.
20. **Radar with fewer than 3 scored axes** draws a flat triangle/line instead of an empty state ("Log a few workouts to see your profile").

## C. Suggested work order (smallest wins first)

1. Quick fixes with no redesign: items 2, 4, 7, 8, 11 (use theme colors), 12, 15.
2. Gating and numbers: 13, 14, 16, 18.
3. The look: swap the tab pill for the segmented control, sentence-case grouped sections, one type scale/radius set, merge duplicates (item 9). Do the Overview tab first, then Awards (reuse the Athlete Profile summary + list pattern), then Stats, then Running.
4. Real glass only where it earns it (the segmented control and the close button); keep lists flat.

Rough size: quick fixes about half a day; the full visual rebuild is a phase of its own (the file is 2,466 lines; split it into one file per tab while rebuilding).
