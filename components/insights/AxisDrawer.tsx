// What's behind one Fitness profile score. The shared drawer, opened at half height so the glass shows
// the chart through it. Opens when a radar name is tapped.
import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { Pill, fmtNum } from '@/components/insights/parts';
import {
  RADAR_IMPROVE_COPY,
  RADAR_MISSING_PROMPTS,
  RADAR_SOURCE_COPY,
  RADAR_SOURCE_LABELS,
} from '@/components/insights/RadarChart';
import { useZealTheme } from '@/context/AppContext';
import { findStandard, getNextTierTarget, TIER_COLORS, type RadarCategory, type RadarPercentileResult } from '@/constants/strengthStandards';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

interface Props {
  /** The tapped area, or null when closed. */
  category: RadarCategory | null;
  data: RadarPercentileResult[];
  sex: 'male' | 'female';
  bodyweight: number;
  onClose: () => void;
}

export default function AxisDrawer({ category, data, sex, bodyweight, onClose }: Props) {
  const { colors } = useZealTheme();
  // Keeps the content in place while the sheet slides away.
  const [last, setLast] = useState(category);
  if (category && category !== last) setLast(category);
  const shown = category ?? last;
  const area = data.find((d) => d.category === shown);
  const scored = area != null && area.percentile !== null;
  const next = area?.drivingExercise
    ? getNextTierTarget(sex, area.drivingExercise, bodyweight, area.percentile ?? 0)
    : null;

  return (
    <Drawer visible={category !== null} onClose={onClose} title={area?.label ?? ''} resizable stackBehavior="push">
      {area && shown ? (
        <>
          {scored ? (
            <GroupedSection footer={`${RADAR_SOURCE_COPY[area.source]}${area.confidence === 'none' ? '' : ` ${area.confidence[0].toUpperCase()}${area.confidence.slice(1)} confidence.`}`}>
              <ListRow
                label="Score"
                trailing={
                  <View style={styles.score}>
                    <Text style={[text.headline, { color: colors.text }]}>{area.percentile}%</Text>
                    {area.tier ? <Pill text={area.tier} color={TIER_COLORS[area.tier]} /> : null}
                  </View>
                }
              />
              {area.drivingExercise ? (
                <ListRow label={area.drivingExercise} subtitle={findStandard(area.drivingExercise)?.exerciseName === 'Pull-Up' ? 'Best lift, including bodyweight' : 'Based on your best lift'} value={`${fmtNum(area.drivingE1RM ?? 0)} lb`} />
              ) : (
                <ListRow label="Based on" value={RADAR_SOURCE_LABELS[area.source]} />
              )}
              {next ? <ListRow label={`To reach ${next.tier}`} value={`${fmtNum(next.target1RM)} lb`} /> : null}
            </GroupedSection>
          ) : (
            <GroupedSection footer="There isn't enough logged yet to score this area.">
              <ListRow label="Score" value="Needs data" />
              <ListRow label="Next step" value={RADAR_MISSING_PROMPTS[shown]} />
            </GroupedSection>
          )}
          <GroupedSection title="How to improve">
            <Text style={[styles.tip, { color: colors.text }]}>{RADAR_IMPROVE_COPY[shown]}</Text>
          </GroupedSection>
        </>
      ) : null}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  score: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  tip: { ...text.body, paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4] },
});
