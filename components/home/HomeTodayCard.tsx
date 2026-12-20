import React, { memo } from 'react';
import { styleTint } from '@/theme/packs';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import { PlatformIcon } from '@/components/PlatformIcon';
import { CardSection } from '@/components/ui';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutElapsed } from '@/context/WorkoutTrackingContext';
import { WORKOUT_STYLE_COLORS, WHITE, SEMANTIC, white, black } from '@/theme/color';
import { FONT, IOS_TEXT, TYPE_SIZE } from '@/theme/type';
import { minutesLabel } from '@/utils/duration';
import { swatch } from '@/theme/palette';
import { radiusStep, radius } from '@/theme/shape';

export type TodayMode = 'ready' | 'progress' | 'done' | 'rest';

export interface TodayRunRow {
  title: string;
  sub?: string;
  done: boolean;
  onPress: () => void;
}

interface Props {
  scoreSlot?: React.ReactNode;
  mode: TodayMode;
  styleName: string;
  title: string;
  duration: string;
  exerciseCount?: number;
  formatLabel?: string | null;
  /** Done state. */
  done?: { name: string; minutes: number; volume: number; prs: number; score: number } | null;
  /** "Tomorrow" or "Next" line shown on done and rest days. */
  next?: { when: string; what: string } | null;
  /** Rest state. */
  readinessPct?: number;
  restNote?: string;
  /** Second row when a run plan is due today as well. */
  run?: TodayRunRow | null;
  onPressCard?: () => void;
  onStart: () => void;
}

const REST_GREEN = swatch.iosGreen;
const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const fmtNum = (n: number) => Math.round(n).toLocaleString();

/**
 * Home's one main card. Same shell in every state (ready, in progress, done, rest day), tinted to the workout's
 * style colour; only the content changes, so Home never jumps around. A run plan due today adds a second row.
 */
function HomeTodayCard({ scoreSlot, mode, styleName, title, duration, exerciseCount, formatLabel, done, next, readinessPct, restNote, run, onPressCard, onStart }: Props) {
  const { colors, accent, isDark, look } = useZealTheme();
  const elapsed = useWorkoutElapsed();
  const tintBase = mode === 'rest' ? REST_GREEN : styleTint(look, accent, WORKOUT_STYLE_COLORS[styleName]);
  const chipBg = isDark ? white(0.12) : black(0.06);

  const label =
    mode === 'ready' ? `Today · ${styleName}`
    : mode === 'progress' ? `In progress · ${fmtClock(elapsed)}`
    : mode === 'done' ? 'Today · done'
    : 'Rest day';

  const heading =
    mode === 'done' ? `${(done?.name ?? title).replace(/\s*\([^)]+\)\s*/g, '').trim()} complete`
    : mode === 'rest' ? 'Recover today'
    : title.replace(/\s*\([^)]+\)\s*/g, '').trim();

  const chips: string[] =
    mode === 'done' && done
      ? [minutesLabel(done.minutes), done.volume > 0 ? `${fmtNum(done.volume)} lb` : '', done.prs > 0 ? `${done.prs} PR${done.prs === 1 ? '' : 's'}` : '', done.score > 0 ? `+${done.score} ${done.score === 1 ? 'pt' : 'pts'}` : ''].filter(Boolean)
    : mode === 'rest'
      ? [readinessPct != null ? `Readiness ${readinessPct}%` : '', restNote ?? ''].filter(Boolean)
      : [duration, exerciseCount ? `${exerciseCount} exercises` : '', formatLabel ?? ''].filter(Boolean);

  const start = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onStart();
  };

  const summary = (
    <>
      <Text style={[styles.title, { color: mode === 'done' ? colors.textSecondary : colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{heading}</Text>

      {chips.length > 0 ? (
        <View style={styles.chipRow}>
          {chips.map((c) => (
            <View key={c} style={[styles.chip, { backgroundColor: chipBg }]}>
              <Text style={[styles.chipText, { color: colors.text }]}>{c}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );

  return (
    <CardSection
      title={label}
      dotColor={mode === 'done' ? swatch.iosGreen : tintBase}
      onPress={onPressCard}
      chevron={!!onPressCard && !scoreSlot}
      padded={false}
      cardStyle={styles.card}
      testID="home-today-card"
    >
      {/* A soft "sun spot" of the style colour in the top-left corner; the rest of the card stays clear glass. */}
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="sun" cx="8%" cy="-15%" rx="78%" ry="115%" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor={tintBase} stopOpacity={isDark ? 0.42 : 0.3} />
            <Stop offset="0.45" stopColor={tintBase} stopOpacity={isDark ? 0.12 : 0.09} />
            <Stop offset="0.75" stopColor={tintBase} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#sun)" />
      </Svg>
      {scoreSlot ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, gap: 10 }}>{summary}</View>
          {scoreSlot}
        </View>
      ) : summary}

      {mode === 'ready' || mode === 'progress' ? (
        <Pressable
          onPress={start}
          accessibilityRole="button"
          accessibilityLabel={mode === 'ready' ? 'Start workout' : 'Resume workout'}
          testID="home-today-start"
          style={({ pressed }) => [styles.cta, { backgroundColor: tintBase, opacity: pressed ? 0.85 : 1 }]}
        >
          <PlatformIcon name="play" size={16} color={WHITE} />
          <Text style={styles.ctaText}>{mode === 'ready' ? 'Start workout' : 'Resume workout'}</Text>
        </Pressable>
      ) : null}

      {(mode === 'done' || mode === 'rest') && next ? (
        <View style={[styles.rowLine, { borderTopColor: colors.border }]}>
          <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>{next.when}</Text>
          <Text style={[styles.rowValue, { color: colors.text }]} numberOfLines={1}>{next.what}</Text>
        </View>
      ) : null}

      {run ? (
        <Pressable onPress={run.onPress} accessibilityRole="button" testID="home-today-run-row" style={[styles.rowLine, { borderTopColor: colors.border }]}>
          <PlatformIcon name={run.done ? 'check-circle' : 'footprints'} size={15} color={run.done ? SEMANTIC.info : colors.textSecondary} />
          <Text style={[styles.rowValue, { color: colors.text, flex: 1, marginLeft: 8 }]} numberOfLines={1}>{run.title}</Text>
          {run.sub ? <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>{run.sub}</Text> : null}
          <PlatformIcon name="chevron-right" size={12} color={colors.textMuted} strokeWidth={2} style={{ marginLeft: 6 }} />
        </Pressable>
      ) : null}
    </CardSection>
  );
}

export default memo(HomeTodayCard);

const styles = StyleSheet.create({
  card: { padding: 18, paddingTop: 14, gap: 10, overflow: 'hidden' },
  title: { fontSize: TYPE_SIZE.display, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -0.6, lineHeight: 34 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.sub },
  chipText: { ...IOS_TEXT.footnote, ...FONT.medium },
  cta: { marginTop: 4, height: 50, borderRadius: radiusStep.r25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { color: WHITE, ...IOS_TEXT.headline, ...FONT.semibold },
  rowLine: { marginTop: 2, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowLabel: { ...IOS_TEXT.footnote, ...FONT.regular },
  rowValue: { ...IOS_TEXT.subheadline, ...FONT.medium },
});
