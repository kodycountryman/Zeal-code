// The paywall's first page: the week Pro would really build for this person, and what the trial does day by day.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useAppContext } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { dayTitle, firstWeek, firstWeekWorkout } from '@/services/firstWeek';
import type { OfferState } from '@/services/paywallOffer';
import type { DayPrescription } from '@/services/planEngine';
import { getNotificationPermissionStatus } from '@/services/notificationService';
import { formatRunDistance, formatRunPace } from '@/services/planRunText';
import { reminderDay } from '@/services/trialReminder';
import type { GeneratedWorkout } from '@/services/workoutEngine';
import { onDark } from '@/theme/brand';
import { ON_ACCENT } from '@/theme/color';
import { circle, space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const weekday = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' });

/** "3 × 10", "3 × 30s", "4 × 450 m". */
function setsLine(ex: GeneratedWorkout['workout'][number]): string {
  const unit = ex.trackingMetric === 'distance_meters' ? ' m' : ex.trackingMetric === 'calories' ? ' cal' : '';
  return `${ex.sets} × ${ex.reps}${unit && !/[a-z]/i.test(ex.reps) ? unit : ''}`;
}

interface Props {
  style: string;
  accent: string;
  offer: OfferState;
  Glass: React.ComponentType<{ children: React.ReactNode }>;
}

export default function FirstWeek({ style, accent, offer, Glass }: Props) {
  const ctx = useAppContext();
  const { preferences } = useRun();
  const [open, setOpen] = useState<string | null>(null);

  // Built once per opening: the paywall unmounts its pages when it closes.
  const days = useMemo(() => {
    const person = {
      restSlider: ctx.restBetweenSets, availableEquipment: ctx.selectedEquipment, fitnessLevel: ctx.fitnessLevel, sex: ctx.sex,
      specialLifeCase: ctx.specialLifeCase, specialLifeCaseDetail: ctx.specialLifeCaseDetail,
      warmUp: ctx.warmUp, coolDown: ctx.coolDown, recovery: ctx.recovery, addCardio: false,
    };
    try {
      return firstWeek({ style, level: ctx.fitnessLevel, minutes: ctx.targetDuration, startDate: localToday() })
        .map((day, i) => ({ day, workout: day.activity_type === 'run' ? null : firstWeekWorkout(day, i, person) }));
    } catch (e) {
      __DEV__ && console.warn('[paywall] first week failed:', e);
      return [];
    }
  }, [style]); // eslint-disable-line react-hooks/exhaustive-deps

  const detailRows = (day: DayPrescription, workout: GeneratedWorkout | null): [string, string][] => {
    if (workout) return workout.workout.map((ex) => [ex.name, setsLine(ex)]);
    const rows: [string, string | null][] = [
      ['Distance', formatRunDistance(day.target_distance_miles, preferences.units)],
      ['Pace', formatRunPace(day, preferences.units)],
      ['Time', `About ${day.target_duration} min`],
    ];
    return rows.filter((r): r is [string, string] => !!r[1]);
  };

  return (
    <>
      <Glass>
        {days.map(({ day, workout }, i) => {
          const isOpen = open === day.date;
          const meta = workout
            ? `${workout.workout.length} exercises · ${workout.estimatedDuration} min`
            : [formatRunDistance(day.target_distance_miles, preferences.units), `${day.target_duration} min`].filter(Boolean).join(' · ');
          return (
            <View key={day.date} style={i > 0 && styles.line}>
              <Pressable
                onPress={() => setOpen(isOpen ? null : day.date)}
                style={styles.row}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={`${weekday(day.date)}, ${dayTitle(day, workout)}, ${meta}`}
                testID={`paywall-day-${i}`}
              >
                <Text style={[styles.weekday, { color: accent }]}>{weekday(day.date)}</Text>
                <View style={styles.rowText}>
                  <Text style={styles.title} numberOfLines={1}>{dayTitle(day, workout)}</Text>
                  <Text style={styles.meta} numberOfLines={1}>{meta}</Text>
                </View>
                <PlatformIcon name={workout ? 'dumbbell' : 'figure-run'} size={16} color={onDark(0.5)} />
                <PlatformIcon name={isOpen ? 'chevron-up' : 'chevron-down'} size={14} color={onDark(0.5)} />
              </Pressable>
              {isOpen ? (
                <View style={styles.detail}>
                  {detailRows(day, workout).map(([name, value], n) => (
                    <View key={`${name}${n}`} style={styles.detailRow}>
                      <Text style={styles.detailName} numberOfLines={1}>{name}</Text>
                      <Text style={styles.detailValue}>{value}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </Glass>
      {offer.status === 'ready' && offer.trialDays > 0 ? <Timeline trialDays={offer.trialDays} accent={accent} /> : null}
    </>
  );
}

function Timeline({ trialDays, accent }: { trialDays: number; accent: string }) {
  // No reminder on offer when notifications are already turned off: we couldn't send it.
  const [canRemind, setCanRemind] = useState(true);
  useEffect(() => { void getNotificationPermissionStatus().then((s) => setCanRemind(s !== 'denied')); }, []);
  const remind = canRemind ? reminderDay(trialDays) : null;
  const steps: { icon: AppIconName; when: string; what: string }[] = [
    { icon: 'crown', when: 'Today', what: 'Everything unlocks' },
    ...(remind ? [{ icon: 'bell' as const, when: `Day ${remind}`, what: 'We can remind you' }] : []),
    { icon: 'calendar', when: `Day ${trialDays + 1}`, what: 'First charge' },
  ];
  return (
    <View style={styles.timeline}>
      {steps.map((s, i) => (
        <View key={s.when} style={styles.step} accessible accessibilityLabel={`${s.when}: ${s.what}`}>
          {i > 0 ? <View style={styles.connector} /> : null}
          <View style={styles.stepIcon}>
            <PlatformIcon name={s.icon} size={14} color={accent} strokeWidth={2} />
          </View>
          <Text style={styles.when}>{s.when}</Text>
          <Text style={styles.what}>{s.what}</Text>
        </View>
      ))}
    </View>
  );
}

const ICON = 30;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2], paddingHorizontal: space[1], minHeight: 52 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: onDark(0.14) },
  weekday: { ...text.footnote, ...FONT.bold, width: 36 },
  rowText: { flex: 1 },
  title: { ...text.subhead, ...FONT.semibold, color: ON_ACCENT },
  meta: { ...text.caption, color: onDark(0.55) },
  detail: { paddingLeft: 36 + space[3] + space[1], paddingRight: space[1], paddingBottom: space[3], gap: space[1] },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space[3] },
  detailName: { ...text.footnote, color: onDark(0.8), flex: 1 },
  detailValue: { ...text.footnote, ...FONT.medium, color: onDark(0.55) },

  timeline: { flexDirection: 'row', marginTop: space[4] },
  step: { flex: 1, alignItems: 'center' },
  connector: { position: 'absolute', top: ICON / 2, left: '-50%', right: '50%', marginHorizontal: ICON / 2 + space[2], height: 1, backgroundColor: onDark(0.18) },
  stepIcon: { ...circle(ICON), alignItems: 'center', justifyContent: 'center', backgroundColor: onDark(0.1), marginBottom: space[1] },
  when: { ...text.caption, ...FONT.bold, color: ON_ACCENT },
  what: { ...text.chartLabel, color: onDark(0.6), textAlign: 'center' },
});
