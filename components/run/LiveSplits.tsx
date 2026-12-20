import React, { useState } from 'react';
import { Text, StyleSheet, Pressable } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { PlatformIcon } from '@/components/PlatformIcon';
import Drawer from '@/components/ui/Drawer';
import SplitTable from '@/components/run/SplitTable';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import type { RunUnits, Split } from '@/types/run';
import { FONT, space, text } from '@/theme';
import { SEMANTIC } from '@/theme/color';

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

  const empty = splits.length === 0;
  const items = highlights(splits);
  return (
    <>
      <Pressable
        style={[styles.row, { borderColor: colors.border }, dense && styles.rowDense]}
        onPress={empty ? undefined : () => setListVisible(true)}
        disabled={empty}
        accessibilityRole={empty ? 'text' : 'button'}
        accessibilityLabel={empty ? `Splits. First split after 1 ${units === 'metric' ? 'kilometer' : 'mile'}` : 'Splits, show all'}
        testID="live-splits"
      >
        {empty ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            First split after 1 {units === 'metric' ? 'kilometer' : 'mile'}
          </Text>
        ) : (
          <>
            {items.map(({ split, tone }) => (
              <Text
                key={split.index}
                style={[styles.label, { color: colors.textSecondary }]}
                accessibilityLabel={`${LABELS[tone]} split, ${unit} ${split.index}, pace ${pace(split)}`}
              >
                {LABELS[tone]}{' '}
                <Text style={[styles.pace, { color: tone === 'fastest' ? SEMANTIC.success : colors.text }]}>{pace(split)}</Text>
              </Text>
            ))}
            <PlatformIcon name="chevron-right" size={14} color={colors.textMuted} />
          </>
        )}
      </Pressable>

      <Drawer visible={listVisible} onClose={() => setListVisible(false)} title="Splits">
        <SplitTable splits={splits} units={units} showElevation={false} />
      </Drawer>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space[3], borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginHorizontal: space[1] },
  rowDense: { paddingVertical: space[2] },
  empty: { ...text.subhead, flex: 1, textAlign: 'center' },
  label: { ...text.footnote },
  pace: { ...text.subhead, ...FONT.semibold, fontVariant: ['tabular-nums'] },
});
