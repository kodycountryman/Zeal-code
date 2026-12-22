// One challenge's medals: the three to earn this month, then the ones from earlier months.
import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection } from '@/components/drawers/GroupedList';
import MonthlyMedalArt from '@/components/medals/MonthlyMedalArt';
import { useZealTheme } from '@/context/AppContext';
import { MONTHLY_TARGETS, medalTitle, monthName, useMonthlyStore, type MonthlyKind, type MonthlyTier } from '@/services/monthlyChallenge';
import { space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

const TIERS: { tier: MonthlyTier; label: string }[] = [
  { tier: 'bronze', label: 'Bronze' },
  { tier: 'silver', label: 'Silver' },
  { tier: 'gold', label: 'Gold' },
];
const RANK: Record<MonthlyTier, number> = { bronze: 0, silver: 1, gold: 2 };

export default function MonthlyMedalsDrawer({ kind, month, onClose }: { kind: MonthlyKind; month: string; onClose: () => void }) {
  const { colors } = useZealTheme();
  const medals = useMonthlyStore((s) => s.medals).filter((m) => m.kind === kind);
  const current = medals.find((m) => m.month === month);
  const past = medals.filter((m) => m.month !== month).sort((a, b) => b.month.localeCompare(a.month));
  const unit = kind === 'run' ? 'mi' : 'days';
  const note = kind === 'run' ? 'Runs and walks count. Miles typed in by hand do not.' : 'One workout a day counts. Two on the same day count once.';

  return (
    <Drawer visible onClose={onClose} title={kind === 'run' ? 'Running' : 'Workouts'} resizable openFraction={0.6} groupedBackground>
      <GroupedSection title={`${monthName(month)} medals`} footer={note}>
        <View style={styles.tiers}>
          {TIERS.map((t) => {
            const got = !!current && RANK[current.tier] >= RANK[t.tier];
            return (
              <View key={t.tier} style={styles.tier} accessible accessibilityLabel={`${t.label}, ${MONTHLY_TARGETS[kind][t.tier]} ${unit}${got ? ', earned' : ', locked'}`}>
                <MonthlyMedalArt kind={kind} month={month} tier={t.tier} size={84} locked={!got} />
                <Text style={[text.footnote, FONT.semibold, { color: colors.text }]}>{t.label}</Text>
                <Text style={[text.footnote, { color: colors.textSecondary }]}>{MONTHLY_TARGETS[kind][t.tier]} {unit}</Text>
              </View>
            );
          })}
        </View>
      </GroupedSection>

      {past.length > 0 ? (
        <GroupedSection title="Earlier months">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {past.map((m) => (
              <View key={m.month} style={styles.tier} accessible accessibilityLabel={`${m.tier} medal, ${medalTitle(m)}`}>
                <MonthlyMedalArt kind={kind} month={m.month} tier={m.tier} size={72} />
                <Text style={[text.footnote, { color: colors.textSecondary }]}>{medalTitle(m)}</Text>
              </View>
            ))}
          </ScrollView>
        </GroupedSection>
      ) : null}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  tiers: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: space[4] },
  tier: { alignItems: 'center', gap: space[1] },
  shelf: { gap: space[4], padding: space[4] },
});
