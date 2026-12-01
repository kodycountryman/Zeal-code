import React, { memo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { partnerWeightFor, usePartnerSession, type Partner } from '@/services/partners';
import { FONT, IOS_TEXT } from '@/constants/typography';


/** The partner's weight and reps for a set: your numbers scaled to them, unless they changed them by hand. */
export function usePartnerSetValues(
  partner: Partner,
  exId: string,
  setIdx: number,
  userWeight: number,
  userReps: number,
  equipment: string,
) {
  const ctx = useAppContext();
  const key = `${exId}_${setIdx}`;
  const weightOverride = usePartnerSession((s) => s.overrides[key]);
  const repsOverride = usePartnerSession((s) => s.repsOverrides[key]);
  const setOverride = usePartnerSession((s) => s.setOverride);
  const setRepsOverride = usePartnerSession((s) => s.setRepsOverride);
  const dumbbell = equipment.toLowerCase().includes('dumbbell');
  const suggested = partnerWeightFor(
    userWeight,
    { sex: ctx.sex, level: ctx.fitnessLevel, bodyweightLbs: ctx.weight },
    partner,
    { equipment, dumbbell },
  );
  return {
    weight: weightOverride ?? suggested,
    reps: repsOverride ?? userReps,
    setWeight: (v: number) => setOverride(key, v),
    setReps: (v: number) => setRepsOverride(key, v),
    dumbbell,
    step: dumbbell ? 2.5 : 5,
  };
}

interface Props {
  partner: Partner;
  exId: string;
  setIdx: number;
  /** The user's weight and reps for this set. */
  userWeight: number;
  reps: number;
  /** True once the shared set is logged. */
  done: boolean;
  equipment: string;
  accent: string;
}

/** One quiet line under a set: the partner's weight and reps. Tap − / + to change their weight. */
function PartnerSetLine({ partner, exId, setIdx, userWeight, reps, done, equipment, accent }: Props) {
  const { colors } = useZealTheme();
  const key = `${exId}_${setIdx}`;
  const { weight, reps: shownReps, setWeight, step } = usePartnerSetValues(partner, exId, setIdx, userWeight, reps, equipment);
  const adjust = (delta: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setWeight(Math.max(0, weight + delta));
  };

  return (
    <View style={[styles.row, { opacity: done ? 0.5 : 1 }]} testID={`partner-set-${key}`}>
      <View style={[styles.dot, { backgroundColor: accent }]} />
      <Text style={[styles.name, { color: colors.textSecondary }]} numberOfLines={1}>{partner.name}</Text>
      <View style={{ flex: 1 }} />
      {weight > 0 && !done ? (
        <Pressable onPress={() => adjust(-step)} hitSlop={8} accessibilityLabel={`Lower ${partner.name}'s weight`}>
          <PlatformIcon name="minus" size={14} color={colors.textMuted} strokeWidth={2.4} />
        </Pressable>
      ) : null}
      <Text style={[styles.value, { color: colors.text }]}>
        {weight > 0 ? `${weight} lb × ${shownReps}` : `${shownReps} reps`}
      </Text>
      {weight > 0 && !done ? (
        <Pressable onPress={() => adjust(step)} hitSlop={8} accessibilityLabel={`Raise ${partner.name}'s weight`}>
          <PlatformIcon name="plus" size={14} color={colors.textMuted} strokeWidth={2.4} />
        </Pressable>
      ) : null}
      {done ? <PlatformIcon name="check" size={14} color={accent} strokeWidth={3} /> : null}
    </View>
  );
}

export default memo(PartnerSetLine);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10, marginTop: -2 },
  dot: { width: 6, height: 6, borderRadius: 3, marginLeft: 6 },
  name: { ...IOS_TEXT.subheadline, ...FONT.medium },
  value: { ...IOS_TEXT.subheadline, ...FONT.semibold, minWidth: 80, textAlign: 'center' },
});
