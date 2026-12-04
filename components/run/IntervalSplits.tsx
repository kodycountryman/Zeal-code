// Each interval as it was run, on the run summary and in the run log.
import React, { useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { formatPace, paceToSecondsPerKm, paceToSecondsPerMile } from '@/services/runTrackingService';
import { clock, distanceLabel } from '@/services/runWalk';
import type { IntervalSplit, RunUnits } from '@/types/run';

/** More than this and the list starts folded. */
const SHOWN_AT_FIRST = 8;

function detail(split: IntervalSplit, units: RunUnits): string {
  const distance = distanceLabel(split.distanceMeters, units);
  if (split.distanceMeters <= 0 || split.durationSeconds <= 0) return distance;
  const perMeter = split.durationSeconds / split.distanceMeters;
  const pace = units === 'metric' ? paceToSecondsPerKm(perMeter) : paceToSecondsPerMile(perMeter);
  return `${distance} · ${formatPace(pace)} /${units === 'metric' ? 'km' : 'mi'}`;
}

/** "Run 12:00 total · Walk 4:00 total" */
function totals(splits: IntervalSplit[]): string {
  const byName = new Map<string, number>();
  for (const s of splits) byName.set(s.name, (byName.get(s.name) ?? 0) + s.durationSeconds);
  return [...byName].map(([name, seconds]) => `${name} ${clock(seconds)} total`).join(' · ');
}

export default function IntervalSplits({ splits, units, groupStyle, style }: {
  splits: IntervalSplit[];
  units: RunUnits;
  groupStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
}) {
  const [showAll, setShowAll] = useState(false);
  const folded = !showAll && splits.length > SHOWN_AT_FIRST;
  return (
    <GroupedSection title="Intervals" footer={totals(splits)} style={style} groupStyle={groupStyle}>
      {(folded ? splits.slice(0, SHOWN_AT_FIRST) : splits).map((split, i) => (
        <ListRow
          key={i}
          label={split.round ? `${split.name} ${split.round}` : split.name}
          subtitle={detail(split, units)}
          value={clock(split.durationSeconds)}
        />
      ))}
      {folded ? (
        <ListRow label={`Show all ${splits.length}`} chevron="down" onPress={() => setShowAll(true)} testID="run-intervals-show-all" />
      ) : null}
    </GroupedSection>
  );
}
