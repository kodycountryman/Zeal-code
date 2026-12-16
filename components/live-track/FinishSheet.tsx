/**
 * FinishSheet: the last stop of a Live Track session. Shows how the session went (time,
 * volume, sets, PRs, the muscles worked) with a Save to Favorites switch, then finishes.
 */
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Drawer, Button } from '@/components/ui';
import { GroupedSection, SwitchRow } from '@/components/drawers/GroupedList';
import MuscleMap from '@/components/exercise/MuscleMap';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, type ExerciseLog } from '@/context/WorkoutTrackingContext';
import { normalizeSetCounts } from '@/utils/muscleReadiness';
import { MUSCLE_MAP, withAlpha } from '@/theme/color';
import { space, radius } from '@/theme/shape';
import { text } from '@/theme/type';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Called with the Save to Favorites choice; the screen saves and ends the session. */
  onFinish: (saveToFavorites: boolean) => void;
  elapsedSeconds: number;
}

function clock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)} min`;
}

function Stat({ value, label }: { value: string; label: string }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.stat}>
      <Text style={[text.bigNumber, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[text.caption, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

export function summarize(logs: Record<string, ExerciseLog>) {
  let sets = 0;
  let volume = 0;
  const raw: Record<string, number> = {};
  for (const log of Object.values(logs)) {
    for (const s of log.sets) {
      if (!s.done) continue;
      sets += 1;
      volume += s.weight * s.reps;
      raw[log.muscleGroup] = (raw[log.muscleGroup] ?? 0) + 1;
    }
  }
  return { sets, volume, muscles: normalizeSetCounts(raw) };
}

export default function FinishSheet({ visible, onClose, onFinish, elapsedSeconds }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();
  const [save, setSave] = useState(false);
  const { sets, volume, muscles } = useMemo(() => summarize(tracking.exerciseLogs), [tracking.exerciseLogs]);
  const prs = tracking.sessionPRs.length;
  const tone = MUSCLE_MAP[isDark ? 'dark' : 'light'];
  const max = Math.max(1, ...Object.values(muscles));
  const weights: Record<string, number> = {};
  Object.entries(muscles).forEach(([m, n]) => { weights[m] = n / max; });

  return (
    <Drawer visible={visible} onClose={onClose} title="Finish workout" expand>
      <View style={styles.stats}>
        <Stat value={clock(elapsedSeconds)} label="Time" />
        <Stat value={volume > 0 ? Math.round(volume).toLocaleString() : '0'} label="Volume (lb)" />
        <Stat value={String(sets)} label={sets === 1 ? 'Set' : 'Sets'} />
      </View>

      {prs > 0 ? (
        <View style={[styles.prPill, { backgroundColor: withAlpha(accent, 0.14) }]}>
          <Text style={[text.headline, { color: accent }]}>{prs === 1 ? '1 new PR' : `${prs} new PRs`}</Text>
        </View>
      ) : null}

      {Object.keys(weights).length > 0 ? (
        <View style={[styles.mapCard, { backgroundColor: tone.card }]}>
          <MuscleMap weights={weights} accent={accent} base={tone.silhouette} idle={tone.idle} labelColor={colors.textMuted} figureWidth={120} hideLabels />
        </View>
      ) : null}

      <GroupedSection footer="Keep this workout as a template in Favorites.">
        <SwitchRow label="Save to Favorites" value={save} onValueChange={setSave} testID="finish-save-toggle" />
      </GroupedSection>

      <View style={styles.cta}>
        <Button label="Finish workout" onPress={() => onFinish(save)} variant="primary" size="lg" fullWidth testID="finish-confirm" />
      </View>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', paddingVertical: space[4], gap: space[3] },
  stat: { flex: 1, alignItems: 'center', gap: space[1] },
  prPill: { alignSelf: 'center', paddingHorizontal: space[4], paddingVertical: space[2], borderRadius: radius.pill, marginBottom: space[4] },
  mapCard: { alignItems: 'center', paddingVertical: space[4], borderRadius: radius.group, marginBottom: space[4] },
  cta: { paddingTop: space[3], paddingBottom: space[4] },
});
