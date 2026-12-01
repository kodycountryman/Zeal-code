import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useZealTheme } from '@/context/AppContext';
import { useActivePartner, usePartnerSession } from '@/services/partners';
import { FONT, IOS_TEXT } from '@/constants/typography';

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
    <View style={[styles.pill, { backgroundColor: colors.card, borderColor: ready ? '#34c759' : colors.border }]} testID="partner-rest-pill">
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
        <Text style={[styles.action, { color: ready ? '#34c759' : accent }]}>{ready ? 'Done' : 'Ready'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { marginHorizontal: 16, marginBottom: 10, minHeight: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  label: { ...IOS_TEXT.subheadline, ...FONT.medium, flexShrink: 1 },
  time: { ...IOS_TEXT.headline, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  action: { ...IOS_TEXT.subheadline, ...FONT.semibold },
});

/** Quiet one-line version for the rest screen: "Sarah  1:44  +15s  Ready", under your own ring. */
export function PartnerRestLine({ accent }: { accent: string }) {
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
    <View style={lineStyles.row} testID="partner-rest-line">
      <Text style={[lineStyles.text, { color: colors.textMuted }]} numberOfLines={1}>
        {partner.name}
      </Text>
      <Text style={[lineStyles.time, { color: ready ? '#34c759' : colors.textSecondary }]}>
        {ready ? 'Ready' : fmt(remaining)}
      </Text>
      {!ready ? (
        <Pressable onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); addRest(15); }} hitSlop={8}>
          <Text style={[lineStyles.action, { color: colors.textMuted }]}>+15s</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={clearRest} hitSlop={8} testID="partner-rest-ready">
        <Text style={[lineStyles.action, { color: accent }]}>{ready ? 'Done' : 'Skip'}</Text>
      </Pressable>
    </View>
  );
}

const lineStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 14 },
  text: { ...IOS_TEXT.subheadline, ...FONT.medium },
  time: { ...IOS_TEXT.subheadline, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  action: { ...IOS_TEXT.subheadline, ...FONT.semibold },
});
