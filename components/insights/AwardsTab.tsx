// Insights > Awards: how many earned, what's closest, then shelves of medals (strength awards and run badges).
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GroupedSection } from '@/components/drawers/GroupedList';
import AchievementModal, { getAchievementIcon, type Achievement } from '@/components/drawers/AchievementModal';
import { AwardRing, toAchievement, type AwardRowItem } from '@/components/insights/AwardRow';
import { Meter } from '@/components/insights/parts';
import ProgressRing from '@/components/ui/ProgressRing';
import { useInsightsSource } from '@/components/insights/useInsightsSource';
import { useZealTheme } from '@/context/AppContext';
import { computeAwards } from '@/services/awards';
import { computeAllRunBadges, type RunBadgeCategory } from '@/services/runBadges';
import { MEDAL } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { circle, space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

const RUN_LABELS: Record<RunBadgeCategory, string> = {
  distance: 'Run distance',
  pace: 'Run pace',
  consistency: 'Run consistency',
  variety: 'Run variety',
  special: 'Run specials',
};
const RUN_ORDER: RunBadgeCategory[] = ['distance', 'pace', 'consistency', 'variety', 'special'];
const MEDAL_SIZE = 56;
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

interface Shelf { key: string; label: string; items: AwardRowItem[] }

function Medal({ item, onPress }: { item: AwardRowItem; onPress: () => void }) {
  const { colors } = useZealTheme();
  const sub = item.earned ? 'Earned' : item.target > 1 && item.current > 0 ? `${Math.min(99, Math.floor((item.current / item.target) * 100))}%` : 'Locked';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={item.name} style={styles.medalCell}>
      <ProgressRing progress={item.target > 0 ? item.current / item.target : 0} ring={!item.earned} size={MEDAL_SIZE + 12} strokeWidth={4}>
        {item.earned ? (
          <LinearGradient colors={[MEDAL.light, MEDAL.dark]} start={{ x: 0.3, y: 0.2 }} end={{ x: 0.8, y: 1 }} style={styles.medal}>
            {getAchievementIcon(item.icon, MEDAL.ink, 24)}
          </LinearGradient>
        ) : (
          <View style={[styles.medal, { backgroundColor: colors.border, opacity: 0.6 }]}>
            {getAchievementIcon(item.icon, colors.textMuted, 24)}
          </View>
        )}
      </ProgressRing>
      <Text style={[text.chartLabel, FONT.medium, styles.medalName, { color: colors.text }]} numberOfLines={2}>{item.name}</Text>
      <Text style={[text.chartLabel, { color: colors.textSecondary }]} numberOfLines={1}>{sub}</Text>
    </Pressable>
  );
}

export default function AwardsTab() {
  const { colors, accent } = useZealTheme();
  const { ctx, fullHistory, fullPRs, runHistory } = useInsightsSource();
  const [detail, setDetail] = useState<Achievement | null>(null);

  const strength = useMemo(() => computeAwards(fullHistory, fullPRs, ctx.weight), [fullHistory, fullPRs, ctx.weight]);
  const runItems = useMemo<AwardRowItem[]>(
    () => computeAllRunBadges(runHistory).map((b) => ({
      id: b.id, icon: b.iconName, name: b.label, description: b.description,
      current: b.current ?? 0, target: b.target ?? 1, earned: b.unlocked, group: b.category,
    } as AwardRowItem & { group: RunBadgeCategory })),
    [runHistory],
  );

  const shelves = useMemo<Shelf[]>(() => {
    const run = RUN_ORDER.map((c) => ({
      key: `run-${c}`, label: RUN_LABELS[c],
      items: runItems.filter((i) => (i as AwardRowItem & { group: string }).group === c),
    }));
    return [...strength.groups.map((g) => ({ key: g.key, label: g.label, items: g.items })), ...run].filter((s) => s.items.length > 0);
  }, [strength.groups, runItems]);

  const all = useMemo(() => shelves.flatMap((s) => s.items), [shelves]);
  const earned = all.filter((i) => i.earned).length;
  const nextUp = useMemo(
    () => all.filter((i) => !i.earned && i.target > 1 && i.current > 0)
      .sort((a, b) => b.current / b.target - a.current / a.target).slice(0, 3),
    [all],
  );
  const open = (i: AwardRowItem) => setDetail(toAchievement(i));

  return (
    <>
      <View style={styles.hero}>
        <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>EARNED</Text>
        <View style={styles.heroRow}>
          <Text style={[text.historyTotal, { color: colors.text }]}>{earned}</Text>
          <Text style={[text.title, FONT.semibold, { color: colors.textSecondary }]}>of {all.length}</Text>
        </View>
        <Meter value={all.length ? earned / all.length : 0} color={accent} height={8} />
      </View>

      {nextUp.length > 0 ? (
        <GroupedSection title="Next up">
          {nextUp.map((i) => (
            <Pressable key={i.id} onPress={() => open(i)} accessibilityRole="button" style={styles.nextRow}>
              <AwardRing item={i} size={48} />
              <View style={styles.nextWords}>
                <Text style={[text.body, { color: colors.text }]} numberOfLines={1}>{i.name}</Text>
                <Text style={[text.footnote, { color: colors.textSecondary }]} numberOfLines={1}>{fmt(i.current)} of {fmt(i.target)}</Text>
                <View style={styles.nextBar}><Meter value={i.current / i.target} /></View>
              </View>
            </Pressable>
          ))}
        </GroupedSection>
      ) : null}

      {shelves.map((s) => (
        <GroupedSection key={s.key} title={s.label}>
          <View style={styles.shelf}>
            {s.items.map((i) => <Medal key={i.id} item={i} onPress={() => open(i)} />)}
          </View>
        </GroupedSection>
      ))}

      <AchievementModal visible={!!detail} achievement={detail} onClose={() => setDetail(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: drawerNative.rowPaddingH, paddingTop: space[4], paddingBottom: space[4], gap: space[1] },
  eyebrow: { ...text.chartLabel, ...FONT.semibold, letterSpacing: 0.6 },
  heroRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], marginBottom: space[2] },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[3] },
  nextWords: { flex: 1 },
  nextBar: { marginTop: space[2] },
  shelf: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: space[4], paddingHorizontal: space[1], rowGap: space[4] },
  medalCell: { width: '25%', alignItems: 'center', paddingHorizontal: space[1] },
  medal: { ...circle(MEDAL_SIZE), alignItems: 'center', justifyContent: 'center' },
  medalName: { marginTop: space[2], textAlign: 'center' },
});
