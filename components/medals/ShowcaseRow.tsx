// The Showcase: four medals in a row, pinned ones first. Used on the profile and at the top of Badges.
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import AdventMedal from '@/components/advent/AdventMedal';
import MonthlyMedalArt from '@/components/medals/MonthlyMedalArt';
import PlanMedalArt from '@/components/medals/PlanMedalArt';
import { useZealTheme } from '@/context/AppContext';
import { useMedalStore } from '@/services/adventChallenge';
import { monthName, useMonthlyStore } from '@/services/monthlyChallenge';
import { usePlanMedalStore } from '@/services/planMedals';
import { SHOWCASE_SLOTS, adventMedalKey, monthlyMedalKey, pickShowcase, planMedalKey, useShowcasePins, type ShowcaseMedal } from '@/services/showcase';
import { getContrastTextColor } from '@/theme/color';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

const SIZE = 48;
const PIN = 18;

type Item = ShowcaseMedal & { sub: string; art: React.ReactElement };

/** Every medal earned, of any kind. */
export function useEarnedMedals(): Item[] {
  const plans = usePlanMedalStore((s) => s.medals);
  const advent = useMedalStore((s) => s.medals);
  const monthly = useMonthlyStore((s) => s.medals);
  return useMemo(() => [
    ...plans.map((m) => ({
      key: planMedalKey(m), tier: m.tier, date: m.finishedAt, sub: m.planName,
      art: <PlanMedalArt tier={m.tier} mode={m.mode} size={SIZE} coin />,
    })),
    ...advent.map((m) => ({
      key: adventMedalKey(m), tier: m.tier, date: m.earnedAt, sub: `Advent ’${String(m.year).slice(2)}`,
      art: <AdventMedal tier={m.tier} size={SIZE} coin />,
    })),
    ...monthly.map((m) => ({
      key: monthlyMedalKey(m), tier: m.tier,
      date: `${m.month}-31`, // a month's medal sorts at the end of its month
      sub: `${monthName(m.month).slice(0, 3)} ${m.month.slice(0, 4)}`,
      art: <MonthlyMedalArt kind={m.kind} month={m.month} tier={m.tier} size={SIZE} />,
    })),
  ], [plans, advent, monthly]);
}

/** The small pin on a pinned medal's corner. */
export function PinMark() {
  const { accent } = useZealTheme();
  return (
    <View style={[styles.pin, { backgroundColor: accent }]} pointerEvents="none">
      <PlatformIcon name="pin" size={10} color={getContrastTextColor(accent)} fill={getContrastTextColor(accent)} />
    </View>
  );
}

interface Props {
  onPress: (key: string) => void;
  /** Mark the pinned ones (Badges). The profile shows the medals alone. */
  showPins?: boolean;
  hint?: string;
}

export default function ShowcaseRow({ onPress, showPins = false, hint }: Props) {
  const { colors } = useZealTheme();
  const medals = useEarnedMedals();
  const pins = useShowcasePins((s) => s.pins);
  const shown = useMemo(() => pickShowcase(medals, pins), [medals, pins]);
  return (
    <View style={styles.row} testID="showcase-row">
      {shown.map((m) => {
        const pinned = pins.includes(m.key);
        return (
          <Pressable key={m.key} onPress={() => onPress(m.key)} style={styles.item} accessibilityRole="button"
            accessibilityLabel={`${m.tier} medal, ${m.sub}${showPins && pinned ? ', pinned' : ''}`} accessibilityHint={hint}>
            <View>
              {m.art}
              {showPins && pinned ? <PinMark /> : null}
            </View>
            <Text style={[styles.caption, { color: colors.textSecondary }]} numberOfLines={1}>{m.sub}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  item: { width: `${100 / SHOWCASE_SLOTS}%`, alignItems: 'center', paddingHorizontal: 2 },
  caption: { ...text.caption, marginTop: space[1], textAlign: 'center' },
  pin: { position: 'absolute', top: -4, right: -6, width: PIN, height: PIN, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
