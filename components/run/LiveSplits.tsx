import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { Card } from '@/components/ui';
import Drawer from '@/components/ui/Drawer';
import SplitTable from '@/components/run/SplitTable';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import type { RunUnits, Split } from '@/types/run';
import { radius, space, text } from '@/theme';
import { SEMANTIC, grey, withAlpha } from '@/theme/color';

type Tone = 'last' | 'fastest' | 'slowest';

const LABELS: Record<Tone, string> = { last: 'Last', fastest: 'Fastest', slowest: 'Slowest' };

/** Last, fastest and slowest split. A split that is two of those appears once, as fastest or slowest. */
function highlights(splits: Split[]): { split: Split; tone: Tone }[] {
  if (splits.length === 0) return [];
  const last = splits[splits.length - 1];
  if (splits.length === 1) return [{ split: last, tone: 'last' }];
  const fastest = splits.reduce((a, b) => (b.paceSecondsPerMeter < a.paceSecondsPerMeter ? b : a));
  const slowest = splits.reduce((a, b) => (b.paceSecondsPerMeter > a.paceSecondsPerMeter ? b : a));
  const out: { split: Split; tone: Tone }[] = [];
  if (last !== fastest && last !== slowest) out.push({ split: last, tone: 'last' });
  out.push({ split: fastest, tone: 'fastest' });
  if (slowest !== fastest) out.push({ split: slowest, tone: 'slowest' });
  return out;
}

/** The live run's splits on one line; tap for the full list. `dense` drops the title for short screens. */
export default function LiveSplits({ splits, units, dense = false }: { splits: Split[]; units: RunUnits; dense?: boolean }) {
  const { colors } = useZealTheme();
  const [listVisible, setListVisible] = useState(false);
  const unit = units === 'metric' ? 'km' : 'mi';
  const pace = (s: Split) =>
    formatPace(units === 'metric' ? paceToSecondsPerKm(s.paceSecondsPerMeter) : paceToSecondsPerMile(s.paceSecondsPerMeter));
  const toneColor: Record<Tone, string> = { last: colors.textSecondary, fastest: SEMANTIC.success, slowest: SEMANTIC.danger };

  return (
    <>
      <Card padded={false} style={[styles.card, dense && styles.cardDense]} chevron={splits.length > 0 && !dense} onPress={splits.length > 0 ? () => setListVisible(true) : undefined} testID="live-splits">
        {dense && splits.length > 0 ? null : <Text style={[styles.title, { color: colors.textSecondary }]}>Splits</Text>}
        {splits.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            Your first split shows after 1 {units === 'metric' ? 'kilometer' : 'mile'}.
          </Text>
        ) : (
          <View style={styles.row}>
            {highlights(splits).map(({ split, tone }) => (
              <View
                key={split.index}
                style={[styles.cell, dense && styles.cellDense, { backgroundColor: tone === 'last' ? grey(0.16) : withAlpha(toneColor[tone], 0.16) }]}
                accessible
                accessibilityLabel={`${LABELS[tone]} split, ${unit} ${split.index}, pace ${pace(split)}`}
              >
                <Text style={[styles.label, { color: toneColor[tone] }]} numberOfLines={1}>{LABELS[tone]} · {unit} {split.index}</Text>
                <Text style={[styles.pace, { color: tone === 'last' ? colors.text : toneColor[tone] }]}>{pace(split)}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <Drawer visible={listVisible} onClose={() => setListVisible(false)} title="Splits">
        <SplitTable splits={splits} units={units} showElevation={false} />
      </Drawer>
    </>
  );
}

const styles = StyleSheet.create({
  card: { padding: space[3], gap: space[2] },
  cardDense: { padding: space[2] },
  title: { ...text.headline, textAlign: 'center' },
  empty: { ...text.subhead, textAlign: 'center' },
  row: { flexDirection: 'row', gap: space[2] },
  cell: { flex: 1, borderRadius: radius.sub, borderCurve: 'continuous', paddingVertical: space[2], alignItems: 'center' },
  cellDense: { paddingVertical: space[1] },
  label: { ...text.footnote },
  pace: { ...text.title },
});
