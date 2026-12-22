// The Active Plan drawer's main pieces: the progress hero, the week strip and the plan facts grid.
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import Card from '@/components/ui/Card';
import ProgressRing from '@/components/ui/ProgressRing';
import ToastView from '@/components/ui/ToastView';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import type { DayPrescription } from '@/services/planEngine';
import { SEMANTIC, getContrastTextColor } from '@/theme/color';
import { circle, radius, space } from '@/theme/shape';
import { toast as toastTheme } from '@/theme/toast';
import { FONT, IOS_TEXT, TYPE_SIZE } from '@/theme/type';

export interface HeroStat {
  key: string;
  value: string;
  label: string;
  color: string;
  detail: string;
}

interface HeroProps {
  name: string;
  subtitle: string;
  done: number;
  total: number;
  week: number;
  weeks: number;
  tint: string;
  stats: HeroStat[];
}

/** One ring for workouts done, a segment per week, and small stats that explain themselves on tap. */
export function PlanHero({ name, subtitle, done, total, week, weeks, tint, stats }: HeroProps) {
  const { colors } = useZealTheme();
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setOpen(null), toastTheme.askMs);
    return () => clearTimeout(t);
  }, [open]);
  const picked = stats.find((s) => s.key === open);

  return (
    <View style={styles.above}>
      <Card>
        <View style={styles.hero}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>{name}</Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>{subtitle}</Text>
          <View style={styles.ring} accessible accessibilityLabel={`${done} of ${total} workouts done`}>
            <ProgressRing progress={total > 0 ? done / total : 0} size={148} strokeWidth={12} color={tint}>
              <Text style={[styles.count, { color: colors.text }]}>{done}</Text>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>of {total} workouts</Text>
            </ProgressRing>
          </View>
          <View style={styles.weeks} accessible accessibilityLabel={`Week ${week} of ${weeks}`}>
            {Array.from({ length: weeks }, (_, i) => (
              <View key={i} style={[styles.segment, { backgroundColor: i < week ? tint : colors.border }, i === week - 1 && styles.current]} />
            ))}
          </View>
          <View style={styles.stats}>
            {stats.map((s) => (
              <Pressable key={s.key} style={styles.stat} onPress={() => setOpen((cur) => (cur === s.key ? null : s.key))} accessibilityRole="button" accessibilityLabel={`${s.value} ${s.label}. Details`} testID={`plan-stat-${s.key}`}>
                <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
                <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Card>
      {picked ? (
        <Animated.View key={picked.key} entering={FadeInDown.duration(toastTheme.fadeInMs)} exiting={FadeOutDown.duration(toastTheme.fadeOutMs)} style={[styles.toast, { backgroundColor: colors.background }]}>
          <Pressable onPress={() => setOpen(null)}>
            <ToastView kind="info" title={`${picked.value} ${picked.label}`} message={picked.detail} messageLines={4} />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

interface WeekProps {
  days: DayPrescription[];
  today: string;
  completed: string[];
  missed: string[];
  tint: string;
  onPick: (day: DayPrescription) => void;
}

/** Seven columns: what each day holds, and whether it happened. Rest days fade back. */
export function PlanWeekStrip({ days, today, completed, missed, tint, onPick }: WeekProps) {
  const { colors } = useZealTheme();
  return (
    <Card>
      <View style={styles.week}>
        {days.map((day) => {
          const date = new Date(`${day.date}T00:00:00`);
          const isToday = day.date === today;
          const isDone = !day.is_rest && completed.includes(day.date);
          const isMissed = !day.is_rest && !isDone && missed.includes(day.date);
          const isRun = day.activity_type === 'run';
          const label = day.is_rest ? 'Rest' : isRun ? 'Run' : (day.session_type || day.style);
          const fill = isDone ? SEMANTIC.success : isMissed ? SEMANTIC.danger : isToday ? tint : colors.glass.chip;
          const onFill = isDone || isMissed || isToday ? getContrastTextColor(fill) : colors.text;
          return (
            <Pressable
              key={day.date}
              style={[styles.day, day.is_rest && !isToday && styles.rest]}
              disabled={day.is_rest}
              onPress={() => onPick(day)}
              accessibilityRole="button"
              accessibilityLabel={`${date.toLocaleDateString('en-US', { weekday: 'long' })}, ${label}${isDone ? ', done' : isMissed ? ', missed' : ''}`}
              testID={`plan-day-${day.date}`}
            >
              <Text style={[styles.statLabel, { color: isToday ? tint : colors.textSecondary }]}>{date.toLocaleDateString('en-US', { weekday: 'narrow' })}</Text>
              <View style={[styles.dot, { backgroundColor: fill }]}>
                {isDone ? <PlatformIcon name="check" size={16} color={onFill} strokeWidth={3} />
                  : isMissed ? <PlatformIcon name="x" size={14} color={onFill} strokeWidth={3} />
                  : <Text style={[styles.date, { color: onFill }]}>{date.getDate()}</Text>}
              </View>
              <Text style={[styles.dayLabel, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

/** The plan's settings as a compact two-column grid. */
export function PlanFacts({ facts }: { facts: { label: string; value: string }[] }) {
  const { colors } = useZealTheme();
  return (
    <Card>
      <View style={styles.facts}>
        {facts.map((f) => (
          <View key={f.label} style={styles.fact}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{f.label}</Text>
            <Text style={[styles.factValue, { color: colors.text }]} numberOfLines={1}>{f.value}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  above: { zIndex: 1 },
  hero: { alignItems: 'center', gap: space[1] },
  name: { ...IOS_TEXT.title3, ...FONT.bold, textAlign: 'center' },
  sub: { ...IOS_TEXT.footnote, ...FONT.regular },
  ring: { marginTop: space[3], marginBottom: space[3] },
  count: { fontSize: TYPE_SIZE.display, fontFamily: 'Outfit_800ExtraBold', fontVariant: ['tabular-nums'] },
  weeks: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', gap: space[1] },
  segment: { flex: 1, height: 4, borderRadius: radius.bar },
  current: { height: 8 },
  stats: { flexDirection: 'row', alignSelf: 'stretch', marginTop: space[3] },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { ...IOS_TEXT.title3, ...FONT.bold },
  statLabel: { ...IOS_TEXT.footnote, ...FONT.regular },
  toast: { position: 'absolute', left: 0, right: 0, top: '100%', borderRadius: radius.toast },
  week: { flexDirection: 'row' },
  day: { flex: 1, alignItems: 'center', gap: space[1] },
  rest: { opacity: 0.45 },
  dot: { ...circle(36), alignItems: 'center', justifyContent: 'center' },
  date: { ...IOS_TEXT.subheadline, ...FONT.semibold },
  dayLabel: { ...IOS_TEXT.footnote, ...FONT.medium },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space[3] },
  fact: { width: '50%' },
  factValue: { ...IOS_TEXT.body, ...FONT.semibold },
});
