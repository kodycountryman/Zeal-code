import React, { memo } from 'react';
import { styleTint } from '@/theme/packs';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import { CardSection } from '@/components/ui';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutElapsed } from '@/context/WorkoutTrackingContext';
import { WORKOUT_STYLE_COLORS, SEMANTIC, withAlpha } from '@/theme/color';
import { FONT, IOS_TEXT, TYPE_SIZE } from '@/theme/type';
import { funText } from '@/theme/fun';
import { minutesLabel } from '@/utils/duration';
import { swatch } from '@/theme/palette';
import { TOUCH_MIN, circle, radius, space } from '@/theme/shape';

export type TodayMode = 'ready' | 'progress' | 'done' | 'rest';

export interface TodayRunRow {
  /** due = a run to do today, done = already run, quiet = nothing planned today. */
  state: 'due' | 'done' | 'quiet';
  title: string;
  sub?: string;
  onView: () => void;
  onStart: () => void;
}

interface Props {
  /** Fun Mode: straight on the page, no card. */
  bare?: boolean;
  scoreSlot?: React.ReactNode;
  mode: TodayMode;
  styleName: string;
  title: string;
  duration: string;
  exerciseCount?: number;
  formatLabel?: string | null;
  /** Done state. */
  done?: { name: string; minutes: number; volume: number; prs: number; score: number } | null;
  /** Heading for a day with no lifting: "Rest day" unless set. */
  restTitle?: string;
  /** "Tomorrow" or "Next" line shown on rest days. */
  next?: { when: string; what: string } | null;
  /** The run block, under the workout (above it on a lifting rest day with a run due). */
  run?: TodayRunRow | null;
  onView?: () => void;
  onStart: () => void;
}

const REST_GREEN = swatch.iosGreen;
const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const fmtNum = (n: number) => Math.round(n).toLocaleString();
const splitOf = (name: string) => name.match(/\(([^)]+)\)/)?.[1] ?? name.trim();

/** The round runner or check that says what a block is. */
function Badge({ tint, children }: { tint: string; children: React.ReactNode }) {
  return <View style={[styles.badge, { backgroundColor: withAlpha(tint, 0.16) }]}>{children}</View>;
}

/** Deliberately quiet, so Start is the one bright button. The icon is no taller than the word. */
export function ViewButton({ onView, testID }: { onView: () => void; testID: string }) {
  const { colors } = useZealTheme();
  return (
    <Pressable onPress={onView} hitSlop={space[2]} style={[styles.view, { backgroundColor: colors.glass.chip }]} accessibilityRole="button" testID={`${testID}-view`}>
      <PlatformIcon name="binoculars" size={14} color={colors.textSecondary} fill={colors.textSecondary} />
      <Text style={[styles.viewText, { color: colors.textSecondary }]}>View</Text>
    </Pressable>
  );
}

/** A small View button beside the wide start button. Also used by the Active Plan drawer. */
export function Actions({ onView, onStart, label, testID }: { onView?: () => void; onStart: () => void; label: string; testID: string }) {
  const start = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onStart();
  };
  return (
    <View style={styles.actions}>
      {onView ? <ViewButton onView={onView} testID={testID} /> : null}
      <View style={styles.start}>
        <Button variant="primary" icon="play" label={label} fullWidth onPress={start} testID={`${testID}-start`} />
      </View>
    </View>
  );
}

/**
 * Home's one main card, always headed "Today": the workout (ready, in progress, done or rest) and, under it,
 * the run. Tinted to the workout's style colour.
 */
function HomeTodayCard({ bare, scoreSlot, mode, styleName, title, duration, exerciseCount, formatLabel, done, restTitle = 'Rest day', next, run, onView, onStart }: Props) {
  const { colors, accent, isDark, look } = useZealTheme();
  const elapsed = useWorkoutElapsed();
  const tint = mode === 'rest' ? REST_GREEN : styleTint(look, accent, WORKOUT_STYLE_COLORS[styleName]);
  const split = formatLabel || splitOf(title);

  const heading = mode === 'rest' ? restTitle : mode === 'done' ? `${splitOf(done?.name ?? title)} done` : split;
  const line = (
    mode === 'done' && done
      ? [minutesLabel(done.minutes), done.volume > 0 ? `${fmtNum(done.volume)} lb` : '', done.prs > 0 ? `${done.prs} PR${done.prs === 1 ? '' : 's'}` : '']
    : mode === 'rest'
      ? [next ? `${next.when}: ${next.what}` : '']
    : mode === 'progress'
      ? [`In progress ${fmtClock(elapsed)}`]
      : [duration, exerciseCount ? `${exerciseCount} exercises` : '']
  ).filter(Boolean).join(' · ');

  const workout = (
    <View style={styles.block} key="workout">
      <View style={styles.head}>
        {mode === 'done' ? <Badge tint={tint}><PlatformIcon name="check-circle" size={20} color={tint} /></Badge> : null}
        <View style={styles.words}>
          {/* Wraps rather than shrinks: shrink-to-fit text can stick at a tiny size when a card above it appears. */}
          <Text style={[styles.title, bare && funText.title, { color: colors.text }]} numberOfLines={2}>{heading}</Text>
          {line ? <Text style={[styles.line, { color: colors.textSecondary }]} numberOfLines={2}>{line}</Text> : null}
        </View>
        {scoreSlot ?? (mode === 'done' && onView ? <ViewButton onView={onView} testID="home-today" /> : null)}
      </View>
      {mode === 'ready' || mode === 'progress' ? (
        <Actions onView={onView} onStart={onStart} label={mode === 'ready' ? 'Start Workout' : 'Resume Workout'} testID="home-today" />
      ) : null}
    </View>
  );

  const runBlock = !run ? null : run.state === 'quiet' ? (
    <Pressable key="run" onPress={run.onView} accessibilityRole="button" testID="home-today-run-row" style={styles.quiet}>
      <PlatformIcon name="footprints" size={15} color={colors.textSecondary} />
      <Text style={[styles.quietText, { color: colors.textSecondary }]} numberOfLines={1}>{[run.title, run.sub].filter(Boolean).join(' · ')}</Text>
      <PlatformIcon name="chevron-right" size={12} color={colors.textMuted} strokeWidth={2} />
    </Pressable>
  ) : (
    <View key="run" style={styles.block} testID="home-today-run-row">
      <Pressable onPress={run.onView} style={styles.head} accessibilityRole="button" accessibilityLabel={`${run.title}. View`}>
        <Badge tint={SEMANTIC.info}>
          <PlatformIcon name={run.state === 'done' ? 'check-circle' : 'footprints'} size={20} color={SEMANTIC.info} />
        </Badge>
        <View style={styles.words}>
          <Text style={[styles.runTitle, { color: colors.text }]} numberOfLines={1}>{run.title}</Text>
          {run.sub ? <Text style={[styles.line, { color: colors.textSecondary }]} numberOfLines={1}>{run.sub}</Text> : null}
        </View>
      </Pressable>
      {run.state === 'due' ? <Actions onView={run.onView} onStart={run.onStart} label="Go to Run" testID="home-today-run" /> : null}
    </View>
  );

  const blocks = mode === 'rest' && run?.state === 'due' ? [runBlock, workout] : [workout, runBlock];

  if (bare) return <View style={styles.bare} testID="home-today-card">{blocks}</View>;

  // The card itself isn't tappable: a tap on the native play button would reach it too and open the glance.
  return (
    <CardSection title="Today" dotColor={mode === 'done' ? swatch.iosGreen : tint} padded={false} cardStyle={styles.card} testID="home-today-card">
      {/* A soft "sun spot" of the style colour in the top-left corner; the rest of the card stays clear glass. */}
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="sun" cx="8%" cy="-15%" rx="78%" ry="115%" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor={tint} stopOpacity={isDark ? 0.42 : 0.3} />
            <Stop offset="0.45" stopColor={tint} stopOpacity={isDark ? 0.12 : 0.09} />
            <Stop offset="0.75" stopColor={tint} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#sun)" />
      </Svg>
      {blocks[0]}
      {blocks[1] ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
      {blocks[1]}
    </CardSection>
  );
}

export default memo(HomeTodayCard);

const styles = StyleSheet.create({
  card: { padding: space[4], gap: space[4], overflow: 'hidden' },
  bare: { paddingHorizontal: space[1], gap: space[5] },
  block: { gap: space[3] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  badge: { ...circle(TOUCH_MIN), alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: space[1] },
  title: { fontSize: TYPE_SIZE.display, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -0.6, lineHeight: 34 },
  runTitle: { ...IOS_TEXT.title3, ...FONT.bold },
  line: { ...IOS_TEXT.subheadline, ...FONT.regular },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  start: { flex: 1 },
  view: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[1], paddingVertical: space[2], alignSelf: 'stretch', paddingHorizontal: space[4], borderRadius: radius.pill },
  viewText: { ...IOS_TEXT.subheadline, ...FONT.semibold },
  divider: { height: StyleSheet.hairlineWidth },
  quiet: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  quietText: { ...IOS_TEXT.subheadline, ...FONT.regular, flex: 1 },
});
