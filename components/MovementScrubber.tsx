import React from 'react';
import { View, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import { circle, radius } from '@/theme/shape';

// ─────────────────────────────────────────────────────────────────
// A row of dots, one per movement, that you can drag along. The movement on
// screen follows the finger: each dot is an equal slice of the row, and
// crossing into a new slice calls onChange once. Tapping a dot jumps to it.
//   current   short accent pill
//   done      solid dot
//   upcoming  faint dot
// ─────────────────────────────────────────────────────────────────

const DOT = 6;
const PILL_W = 18;

type Props = {
  count: number;
  index: number;
  done: boolean[];
  accent: string;
  doneColor: string;
  idleColor: string;
  onChange: (index: number) => void;
};

export default function MovementScrubber({ count, index, done, accent, doneColor, idleColor, onChange }: Props) {
  const width = useSharedValue(0);
  const last = useSharedValue(index);

  const onLayout = (e: LayoutChangeEvent) => { width.value = e.nativeEvent.layout.width; };

  const pick = (x: number) => {
    'worklet';
    if (width.value <= 0 || count <= 0) return;
    const i = Math.min(count - 1, Math.max(0, Math.floor(x / (width.value / count))));
    if (i !== last.value) {
      last.value = i;
      runOnJS(onChange)(i);
    }
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-4, 4])
    .onBegin(() => { last.value = index; })
    .onUpdate((e) => { pick(e.x); });
  const tapDot = Gesture.Tap()
    .onBegin(() => { last.value = index; })
    .onEnd((e) => { pick(e.x); });

  return (
    <GestureDetector gesture={Gesture.Race(pan, tapDot)}>
      <View
        style={styles.row}
        onLayout={onLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Movements"
        accessibilityValue={{ text: `${index + 1} of ${count}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'increment' && index < count - 1) onChange(index + 1);
          if (e.nativeEvent.actionName === 'decrement' && index > 0) onChange(index - 1);
        }}
        testID="walkthrough-scrubber"
      >
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={styles.cell}>
            <View
              style={
                i === index
                  ? [styles.pill, { backgroundColor: accent }]
                  : [styles.dot, { backgroundColor: done[i] ? doneColor : idleColor }]
              }
            />
          </View>
        ))}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, alignSelf: 'stretch', flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { ...circle(DOT) },
  pill: { width: PILL_W, height: DOT, borderRadius: radius.pill },
});
