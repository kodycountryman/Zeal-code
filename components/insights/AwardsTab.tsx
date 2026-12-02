import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { GroupedSection } from '@/components/drawers/GroupedList';
import AchievementModal, { getAchievementIcon, type Achievement } from '@/components/drawers/AchievementModal';
import { Block, EmptyRow, fmtNum } from '@/components/insights/parts';
import { useInsightsSource } from '@/components/insights/useInsightsSource';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { computeMilestoneProgress, calcCurrentStreak } from '@/services/milestonesData';
import { computeBadges, getConsistencyData, type Badge } from '@/services/insightsEngine';
import { FONT, IOS_TEXT } from '@/constants/typography';

const CATEGORY_LABELS: Record<Badge['category'], string> = {
  volume: 'Volume',
  duration: 'Duration',
  style: 'Style explorer',
  strength: 'Strength',
  consistency: 'Consistency',
  pattern: 'Patterns',
  progression: 'Progression',
  endurance: 'Endurance',
};
const CATEGORY_ORDER: Badge['category'][] = ['volume', 'duration', 'style', 'strength', 'consistency', 'pattern', 'progression', 'endurance'];

interface Item {
  id: string;
  icon: string;
  name: string;
  description: string;
  current: number;
  target: number;
  earned: boolean;
}

/** One award: a progress ring with its icon, name and progress; orange when earned. */
function AwardRow({ item, onPress }: { item: Item; onPress: () => void }) {
  const { colors, accent } = useZealTheme();
  const r = 16;
  const c = 2 * Math.PI * r;
  const frac = item.target > 0 ? Math.min(1, item.current / item.target) : item.earned ? 1 : 0;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: `${colors.border}55` }]}>
      <View style={styles.ringWrap}>
        <Svg width={40} height={40} viewBox="0 0 40 40">
          <Circle cx={20} cy={20} r={r} fill="none" stroke={colors.border} strokeWidth={3} />
          {frac > 0 ? (
            <Circle
              cx={20} cy={20} r={r} fill="none" stroke={item.earned ? accent : `${accent}88`} strokeWidth={3} strokeLinecap="round"
              strokeDasharray={`${c * frac} ${c}`} transform="rotate(-90 20 20)"
            />
          ) : null}
        </Svg>
        <View style={styles.ringIcon}>
          {item.earned ? <PlatformIcon name="check" size={15} color={accent} strokeWidth={3} /> : getAchievementIcon(item.icon, colors.textMuted, 15)}
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
        <Text style={[styles.sub, { color: colors.textMuted }]} numberOfLines={1}>{item.description}</Text>
      </View>
      <Text style={[styles.progress, { color: item.earned ? accent : colors.textSecondary }]}>
        {item.earned ? 'Earned' : item.target > 1 ? `${fmtNum(item.current)}/${fmtNum(item.target)}` : 'Not yet'}
      </Text>
    </Pressable>
  );
}

export default function AwardsTab() {
  const { colors, accent } = useZealTheme();
  const { ctx, fullHistory, fullPRs } = useInsightsSource();
  const [detail, setDetail] = useState<Achievement | null>(null);
  const [gridW, setGridW] = useState(0);

  const streak = useMemo(() => calcCurrentStreak(fullHistory.map((l) => l.date)), [fullHistory]);
  const milestones = useMemo(
    () => computeMilestoneProgress(fullHistory.length, fullPRs.length, streak),
    [fullHistory.length, fullPRs.length, streak],
  );
  const badges = useMemo(() => computeBadges(fullHistory, fullPRs, ctx.weight || 160), [fullHistory, fullPRs, ctx.weight]);
  const consistency = useMemo(() => getConsistencyData(fullHistory, 17), [fullHistory]);

  const milestoneItems: Item[] = milestones.map((m) => ({
    id: m.id, icon: m.icon, name: m.name, description: m.description, current: m.current, target: m.target, earned: m.completed,
  }));
  const earnedCount = milestoneItems.filter((i) => i.earned).length + badges.filter((b) => b.earned).length;
  const totalCount = milestoneItems.length + badges.length;

  const open = (i: Item) =>
    setDetail({ id: i.id, iconName: i.icon, label: i.name, description: i.description, unlocked: i.earned, current: i.current, target: i.target });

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
  const gap = 4;
  const cell = weeks.length > 0 && gridW > 0 ? Math.max(6, Math.min(18, (gridW - gap * (weeks.length - 1)) / weeks.length)) : 12;

  return (
    <>
      <GroupedSection footer="Everything you've earned across strength, consistency and milestones.">
        <Block style={styles.summary}>
          <Text style={[styles.summaryBig, { color: colors.text }]}>{earnedCount} of {totalCount}</Text>
          <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>awards earned</Text>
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
                        borderRadius: 4,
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

      <GroupedSection title="Milestones">
        {milestoneItems.map((m) => (
          <AwardRow key={m.id} item={m} onPress={() => open(m)} />
        ))}
      </GroupedSection>

      {CATEGORY_ORDER.map((cat) => {
        const list = badges.filter((b) => b.category === cat);
        if (list.length === 0) return null;
        return (
          <GroupedSection key={cat} title={CATEGORY_LABELS[cat]}>
            {list.map((b) => (
              <AwardRow
                key={b.id}
                item={{ id: b.id, icon: b.icon, name: b.name, description: b.description, current: b.current, target: b.target, earned: b.earned }}
                onPress={() => open({ id: b.id, icon: b.icon, name: b.name, description: b.description, current: b.current, target: b.target, earned: b.earned })}
              />
            ))}
          </GroupedSection>
        );
      })}

      <AchievementModal visible={!!detail} achievement={detail} onClose={() => setDetail(null)} />
    </>
  );
}


const styles = StyleSheet.create({
  summary: { alignItems: 'center', paddingVertical: 20 },
  summaryBig: { fontSize: 34, lineHeight: 38, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -0.8 },
  summaryLabel: { ...IOS_TEXT.subheadline, ...FONT.regular, marginTop: 2 },
  row: { minHeight: 62, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  ringWrap: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  ringIcon: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  name: { ...IOS_TEXT.body, ...FONT.medium },
  sub: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 1 },
  progress: { ...IOS_TEXT.subheadline, ...FONT.semibold },
  heatRow: { flexDirection: 'row' },
  heatSummary: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 10 },
});
