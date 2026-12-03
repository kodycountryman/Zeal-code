import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { GroupedSection } from '@/components/drawers/GroupedList';
import AchievementModal, { type Achievement } from '@/components/drawers/AchievementModal';
import AwardRow, { toAchievement } from '@/components/insights/AwardRow';
import { Block, EmptyRow } from '@/components/insights/parts';
import { useInsightsSource } from '@/components/insights/useInsightsSource';
import { useZealTheme } from '@/context/AppContext';
import { computeAwards } from '@/services/awards';
import { getConsistencyData } from '@/services/insightsEngine';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

export default function AwardsTab() {
  const { colors, accent } = useZealTheme();
  const { ctx, fullHistory, fullPRs } = useInsightsSource();
  const [detail, setDetail] = useState<Achievement | null>(null);
  const [gridW, setGridW] = useState(0);

  const awards = useMemo(() => computeAwards(fullHistory, fullPRs, ctx.weight), [fullHistory, fullPRs, ctx.weight]);
  const consistency = useMemo(() => getConsistencyData(fullHistory, 17), [fullHistory]);

  // Heatmap geometry: one column per week.
  const weeks = useMemo(() => {
    const byWeek = new Map<number, typeof consistency.cells>();
    consistency.cells.forEach((cell) => {
      const list = byWeek.get(cell.weekIndex) ?? [];
      list.push(cell);
      byWeek.set(cell.weekIndex, list);
    });
    return Array.from(byWeek.entries()).sort((a, b) => a[0] - b[0]).map(([, cells]) => cells);
  }, [consistency]);
  const gap = space[1];
  const cell = weeks.length > 0 && gridW > 0 ? Math.max(6, Math.min(18, (gridW - gap * (weeks.length - 1)) / weeks.length)) : 12;

  return (
    <>
      <GroupedSection footer="Everything you've earned across strength, consistency and milestones.">
        <Block style={styles.summary}>
          <Text style={[text.bigNumber, { color: colors.text }]}>{awards.earned} of {awards.total}</Text>
          <Text style={[text.subhead, { color: colors.textSecondary }]}>awards earned</Text>
        </Block>
      </GroupedSection>

      <GroupedSection title="Consistency" footer="Your last 17 weeks. Darker squares are days with more than one workout.">
        {consistency.cells.length === 0 ? (
          <EmptyRow text="Log workouts to fill in your calendar." />
        ) : (
          <Block>
            <View style={styles.heatRow} onLayout={(e) => setGridW(e.nativeEvent.layout.width)}>
              {weeks.map((cells, wi) => (
                <View key={wi} style={{ gap, marginRight: wi === weeks.length - 1 ? 0 : gap }}>
                  {cells.sort((a, b) => a.dayOfWeek - b.dayOfWeek).map((c) => (
                    <View
                      key={c.date}
                      style={{
                        width: cell,
                        height: cell,
                        borderRadius: radius.bar,
                        backgroundColor: c.workoutCount === 0 ? colors.border : accent,
                        opacity: c.workoutCount === 0 ? 0.5 : c.workoutCount >= 2 ? 1 : 0.55,
                      }}
                    />
                  ))}
                </View>
              ))}
            </View>
            <Text style={[styles.heatSummary, { color: colors.textSecondary }]}>
              {consistency.activeDays} of {consistency.totalDays} days active
            </Text>
          </Block>
        )}
      </GroupedSection>

      {awards.groups.map((g) => (
        <GroupedSection key={g.key} title={g.label}>
          {g.items.map((item) => (
            <AwardRow key={item.id} item={item} onPress={() => setDetail(toAchievement(item))} />
          ))}
        </GroupedSection>
      ))}

      <AchievementModal visible={!!detail} achievement={detail} onClose={() => setDetail(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  summary: { alignItems: 'center', paddingVertical: space[5] },
  heatRow: { flexDirection: 'row' },
  heatSummary: { ...text.footnote, marginTop: space[3] },
});
