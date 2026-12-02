// The next run on the plan, shown on run-plan rest days (it sits behind the rest-day frost until revealed).
// Look comes from the shared Card and theme/.
import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { Card } from '@/components/ui';
import { useZealTheme } from '@/context/AppContext';
import { space, text } from '@/theme';
import type { DayPrescription } from '@/services/planEngine';
import { METERS_PER_KM, METERS_PER_MILE, type RunUnits } from '@/types/run';

interface Props {
  day: DayPrescription;
  units: RunUnits;
  /** Hold a minimum height while the frost covers the card. */
  tall?: boolean;
}

export default function NextRunCard({ day, units, tall }: Props) {
  const { colors } = useZealTheme();
  const when = new Date(`${day.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  const miles = day.target_distance_miles ?? 0;
  const distance = miles > 0
    ? units === 'metric' ? `${((miles * METERS_PER_MILE) / METERS_PER_KM).toFixed(1)} km` : `${Number(miles.toFixed(1))} mi`
    : '';
  const details = [distance, day.target_duration > 0 ? `~${day.target_duration} min` : ''].filter(Boolean).join(' · ');

  return (
    <Card style={[styles.card, tall && styles.tall]} testID="next-run-card">
      <Text style={[text.sectionTitle, { color: colors.textSecondary }]}>Next planned run · {when}</Text>
      <Text style={[text.title, { color: colors.text }]}>{day.run_description || day.session_type}</Text>
      {details ? <Text style={[text.subhead, { color: colors.textSecondary }]}>{details}</Text> : null}
      <Text style={[text.footnote, { color: colors.textMuted }]}>Tap Play when you want to run it.</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[1], marginBottom: space[4] },
  tall: { minHeight: 170, justifyContent: 'center', marginBottom: 0 },
});
