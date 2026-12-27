// Run tab's start card, laid out like Today's Workout on the Workout tab (label, big title,
// chip + details, then the buttons inside the card). With no plan it is just the title and buttons.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import GlassCard from '@/components/GlassCard';
import Chip from '@/components/Chip';
import { useZealTheme } from '@/context/AppContext';
import { radius, space, text } from '@/theme';
import { funText } from '@/theme/fun';
import type { DayPrescription } from '@/services/planEngine';
import { formatPace } from '@/services/runTrackingService';
import { METERS_PER_KM, METERS_PER_MILE, type RunUnits } from '@/types/run';

interface Props {
  /** "Today's Run", or "Next Run · Thursday, Dec 3". */
  label?: string;
  /** Right of the label, e.g. "Week 1 of 8". */
  context?: string;
  title: string;
  planName?: string;
  /** The planned session; missing when nothing is left to run. */
  day?: DayPrescription | null;
  units: RunUnits;
  /** A quiet line under the details (interval spec, or what the plan calls for). */
  note?: string;
  /** Replaces the session details beside the chip (used for a challenge run). */
  meta?: string;
  /** Run/walk lengths, shown only while intervals are on. */
  intervals?: string;
  /** The Plan and Start Run buttons. */
  children?: React.ReactNode;
  testID?: string;
  /** The open layout (Fun Mode, Dark, Light): straight on the page, no card. */
  bare?: boolean;
}

function details(day: DayPrescription, units: RunUnits): string {
  const perMile = units === 'metric' ? METERS_PER_MILE / METERS_PER_KM : 1;
  const miles = day.target_distance_miles ?? 0;
  const min = day.target_pace_min_sec_per_mile;
  const max = day.target_pace_max_sec_per_mile;
  const pace = min && max ? formatPace(Math.round((min + max) / 2 / perMile)) : null;
  return [
    miles > 0 ? `${Number((miles * perMile).toFixed(1))} ${units === 'metric' ? 'km' : 'mi'}` : '',
    day.target_duration > 0 ? `${day.target_duration} min` : '',
    pace ? `${pace} /${units === 'metric' ? 'km' : 'mi'}` : '',
  ].filter(Boolean).join(' · ');
}

export default function RunPlanCard({ label, context, title, planName, day, units, note, meta, intervals, children, testID = 'run-plan-card', bare }: Props) {
  const { colors } = useZealTheme();
  const line = meta ?? (day ? details(day, units) : '');
  const body = (
    <>
      <View style={[styles.top, bare && styles.bare]} testID={testID}>
        {label ? (
          <View style={styles.labelRow}>
            <Text style={[text.caption, styles.label, { color: colors.textSecondary }]} numberOfLines={1}>{label}</Text>
            {context ? <Text style={[text.caption, { color: colors.textSecondary }]}>{context}</Text> : null}
          </View>
        ) : null}
        <Text style={[text.bigNumber, bare && funText.big, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{title}</Text>
        {planName ? (
          <View style={styles.metaRow}>
            <Chip variant="neutral" label={planName} />
            {line ? (
              <Text style={[text.footnote, styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>{line}</Text>
            ) : null}
          </View>
        ) : null}
        {note ? <Text style={[text.footnote, { color: colors.textMuted }]} numberOfLines={2}>{note}</Text> : null}
        {intervals ? <Text style={[text.footnote, { color: colors.textSecondary }]} numberOfLines={1}>{intervals}</Text> : null}
      </View>
      <View style={[styles.actions, bare && styles.bare]}>{children}</View>
    </>
  );
  return bare ? <View>{body}</View> : <GlassCard shell radius={radius.toast}>{body}</GlassCard>;
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[3], gap: space[2] },
  bare: { paddingHorizontal: space[1] },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  label: { flex: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], minWidth: 0 },
  meta: { flex: 1 },
  actions: { paddingHorizontal: space[4], paddingBottom: space[4], paddingTop: space[1] },
});
