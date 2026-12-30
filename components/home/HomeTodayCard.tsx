import React, { memo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import { CardSection } from '@/components/ui';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutElapsed } from '@/context/WorkoutTrackingContext';
import { withAlpha } from '@/theme/color';
import { FONT, IOS_TEXT, TYPE_SIZE } from '@/theme/type';
import { funText } from '@/theme/fun';
import { SIDE_ICON } from '@/constants/sides';
import { swatch } from '@/theme/palette';
import { TOUCH_MIN, circle, radius, space } from '@/theme/shape';

export type TodayMode = 'ready' | 'progress' | 'done' | 'rest';

/** One side at full size: something to do today, something just done, or a rest day. */
export interface TodayFull {
  key: 'lift' | 'run' | 'rest';
  title: string;
  line?: string;
  done?: boolean;
  /** The colour of the check, and of the light in the corner when this block is on top. */
  tint: string;
  /** Shows the running clock of the workout that is going instead of `line`. */
  clock?: boolean;
  action?: { label: string; onPress: () => void };
  onView?: () => void;
  testID: string;
}

/** The other side as one line. A tap starts it, or shows what it says. */
export interface TodayLine {
  key: 'lift' | 'run';
  text: string;
  done?: boolean;
  onPress: () => void;
  testID: string;
}

export type TodayPart = { full: TodayFull } | { small: TodayLine };

interface Props {
  /** Fun Mode: straight on the page, no card. */
  bare?: boolean;
  scoreSlot?: React.ReactNode;
  /** One or two, in order (services/todayLayout.ts decides). */
  parts: TodayPart[];
}

const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** The round check on something done. */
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

/** The clock ticks here, so the rest of the card doesn't redraw every second. */
function Clock({ style }: { style: React.ComponentProps<typeof Text>['style'] }) {
  const elapsed = useWorkoutElapsed();
  return <Text style={style} numberOfLines={1}>{`In progress ${fmtClock(elapsed)}`}</Text>;
}

/**
 * Home's one main card, always headed "Today": the workout and the run, in the order and size today calls for.
 * Tinted to whatever is on top.
 */
function HomeTodayCard({ bare, scoreSlot, parts }: Props) {
  const { colors, isDark, look } = useZealTheme();
  const top = parts[0];
  const tint = 'full' in top ? top.full.tint : colors.status.info;
  // A picture theme lights the corner in its own color, gently: the picture already has a light.
  const wash = look.paint?.wash ?? tint;
  const glow = look.paint ? (isDark ? [0.3, 0.09] : [0.24, 0.09]) : isDark ? [0.42, 0.12] : [0.3, 0.09];
  const allDone = parts.every((p) => ('full' in p ? p.full.done : true)) && parts.some((p) => 'full' in p);

  const fullBlock = (b: TodayFull, first: boolean) => {
    const lineStyle = [styles.line, { color: colors.textSecondary }];
    const words = (
      <View style={styles.words}>
        {/* Wraps rather than shrinks: shrink-to-fit text can stick at a tiny size when a card above it appears. */}
        <Text style={[styles.title, bare && funText.title, { color: colors.text }]} numberOfLines={2}>{b.title}</Text>
        {b.clock ? <Clock style={lineStyle} /> : b.line ? <Text style={lineStyle} numberOfLines={2}>{b.line}</Text> : null}
      </View>
    );
    return (
      <View style={styles.block} key={b.key} testID={b.testID}>
        <View style={styles.head}>
          {b.done ? <Badge tint={b.tint}><PlatformIcon name="check-circle" size={20} color={b.tint} /></Badge> : null}
          {words}
          {(first ? scoreSlot : null) ?? (!b.action && b.onView ? <ViewButton onView={b.onView} testID={b.testID} /> : null)}
        </View>
        {b.action ? <Actions onView={b.onView} onStart={b.action.onPress} label={b.action.label} testID={b.testID} /> : null}
      </View>
    );
  };

  const smallBlock = (b: TodayLine) => (
    <Pressable key={b.key} onPress={b.onPress} hitSlop={space[3]} accessibilityRole="button" testID={b.testID} style={styles.quiet}>
      <PlatformIcon name={b.done ? 'check' : SIDE_ICON[b.key]} size={15} color={colors.textSecondary} strokeWidth={b.done ? 2.6 : undefined} />
      <Text style={[styles.quietText, { color: colors.textSecondary }]} numberOfLines={1}>{b.text}</Text>
      <PlatformIcon name="chevron-right" size={12} color={colors.textMuted} strokeWidth={2} />
    </Pressable>
  );

  const blocks = parts.map((p, i) => ('full' in p ? fullBlock(p.full, i === 0) : smallBlock(p.small)));

  if (bare) return <View style={styles.bare} testID="home-today-card">{blocks}</View>;

  // The card itself isn't tappable: a tap on the native play button would reach it too and open the glance.
  return (
    <CardSection title="Today" dotColor={allDone ? swatch.iosGreen : tint} padded={false} cardStyle={styles.card} testID="home-today-card">
      {/* A soft "sun spot" of the style colour in the top-left corner; the rest of the card stays clear glass. */}
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="sun" cx="8%" cy="-15%" rx="78%" ry="115%" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor={wash} stopOpacity={glow[0]} />
            <Stop offset="0.45" stopColor={wash} stopOpacity={glow[1]} />
            <Stop offset="0.75" stopColor={wash} stopOpacity={0} />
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
  line: { ...IOS_TEXT.subheadline, ...FONT.regular },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  start: { flex: 1 },
  view: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[1], paddingVertical: space[2], alignSelf: 'stretch', paddingHorizontal: space[4], borderRadius: radius.pill },
  viewText: { ...IOS_TEXT.subheadline, ...FONT.semibold },
  divider: { height: StyleSheet.hairlineWidth },
  quiet: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  quietText: { ...IOS_TEXT.subheadline, ...FONT.regular, flex: 1 },
});
