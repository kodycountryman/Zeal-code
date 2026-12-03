import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useZealTheme } from '@/context/AppContext';
import { useActivePartner, usePartnerSession } from '@/services/partners';
import { FONT, IOS_TEXT } from '@/constants/typography';
import { workoutAccent, workoutRadius } from '@/theme/workout';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** The partner's own rest timer. Starts with yours when a set is logged; +15s to give them longer, tap Ready to skip. */
export default function PartnerRestPill({ accent }: { accent: string }) {
  const { colors } = useZealTheme();
  const partner = useActivePartner();
  const rest = usePartnerSession((s) => s.rest);
  const addRest = usePartnerSession((s) => s.addRest);
  const clearRest = usePartnerSession((s) => s.clearRest);
  const [, tick] = useState(0);

  useEffect(() => {
    if (!rest) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [rest]);

  if (!partner || !rest) return null;
  const remaining = Math.max(0, Math.ceil((rest.endsAt - Date.now()) / 1000));
  const ready = remaining === 0;

  return (
    <View style={[styles.pill, { backgroundColor: colors.card, borderColor: ready ? workoutAccent.ready : colors.border }]} testID="partner-rest-pill">
      <Text style={[styles.label, { color: colors.textSecondary }]} numberOfLines={1}>
        {partner.name} {ready ? 'is ready' : 'resting'}
      </Text>
      <View style={{ flex: 1 }} />
      {!ready ? <Text style={[styles.time, { color: accent }]}>{fmt(remaining)}</Text> : null}
      {!ready ? (
        <Pressable onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); addRest(15); }} hitSlop={8}>
          <Text style={[styles.action, { color: colors.textMuted }]}>+15s</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={clearRest} hitSlop={8} testID="partner-rest-ready">
        <Text style={[styles.action, { color: ready ? workoutAccent.ready : accent }]}>{ready ? 'Done' : 'Ready'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { marginHorizontal: 16, marginBottom: 10, minHeight: 44, borderRadius: workoutRadius.thumb, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  label: { ...IOS_TEXT.subheadline, ...FONT.medium, flexShrink: 1 },
  time: { ...IOS_TEXT.headline, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  action: { ...IOS_TEXT.subheadline, ...FONT.semibold },
});

/** Just the partner's time, small, for under your own time in the rest ring. Hidden when they have no timer. */
export function PartnerRestTime() {
  const { colors } = useZealTheme();
  const partner = useActivePartner();
  const rest = usePartnerSession((s) => s.rest);
  const [, tick] = useState(0);

  useEffect(() => {
    if (!rest) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [rest]);

  if (!partner || !rest) return null;
  const remaining = Math.max(0, Math.ceil((rest.endsAt - Date.now()) / 1000));
  if (remaining === 0) return null;
  return (
    <Text style={[timeStyles.text, { color: colors.textMuted }]} testID="partner-rest-time">
      {fmt(remaining)}
    </Text>
  );
}

const timeStyles = StyleSheet.create({
  text: { ...IOS_TEXT.title3, ...FONT.semibold, fontVariant: ['tabular-nums'], marginTop: 2 },
});
