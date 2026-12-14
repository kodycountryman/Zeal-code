/**
 * DragValueChip — a closed weight or reps box. Drag up or down to change the number one
 * step per short finger travel (with a light tick each step); a tap opens the full wheel.
 *
 * Built on gesture-handler: the page's scroll waits for this box to decide on the
 * native thread, so a drag that starts here never moves the page. The number moves
 * locally while the finger is down and is saved once on release, so a drag never
 * re-renders the screen.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector, type GestureType } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { DRAG_STEP_PT, duration, haptic } from '@/theme/motion';
import { radius } from '@/theme/shape';
import { TYPE_SIZE } from '@/theme/type';
import { PlatformIcon } from '@/components/PlatformIcon';

type Props = {
  value: number;
  values: readonly number[];
  onCommit: (v: number) => void;
  onTap: () => void;
  interactive: boolean;
  formatValue?: (v: number) => string;
  height: number;
  flex: number;
  chipBg: string;
  borderColor: string;
  textColor: string;
  chevronColor: string;
  /** The page's scroll gesture: it waits while a drag on this box decides. */
  scrollGesture?: GestureType;
};

/** Movement (pt) before a touch becomes a drag rather than a tap. */
const TAP_SLOP = 6;

function nearestIndex(values: readonly number[], target: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < values.length; i++) {
    const d = Math.abs(values[i] - target);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

function DragValueChip({
  value, values, onCommit, onTap, interactive, formatValue, height, flex,
  chipBg, borderColor, textColor, chevronColor, scrollGesture,
}: Props) {
  const [shown, setShown] = useState(value);
  useEffect(() => { setShown(value); }, [value]);

  const startIdx = useRef(0);
  const idx = useRef(0);
  // Plain native-driven value: cheaper to set up than a Reanimated style, and a panel mounts many boxes.
  const roll = useRef(new Animated.Value(0)).current;

  // Latest props for the gesture callbacks, so the gesture itself is built once.
  const latest = useRef({ value, values, onCommit, onTap });
  latest.current = { value, values, onCommit, onTap };

  const begin = () => {
    const { values: vs, value: v } = latest.current;
    startIdx.current = nearestIndex(vs, v);
    idx.current = startIdx.current;
  };
  const move = (dy: number) => {
    const { values: vs } = latest.current;
    const next = Math.max(0, Math.min(vs.length - 1, startIdx.current + Math.round(dy / DRAG_STEP_PT)));
    if (next === idx.current) return;
    const dir = next > idx.current ? -1 : 1;
    idx.current = next;
    setShown(vs[next]);
    haptic.select();
    // Roll the number in from the direction of travel.
    roll.setValue(dir * 8);
    Animated.timing(roll, { toValue: 0, duration: duration.quick, useNativeDriver: true }).start();
  };
  const end = () => {
    const { values: vs, value: v, onCommit: commit } = latest.current;
    const picked = vs[idx.current];
    if (picked !== v) commit(picked);
  };
  const tap = () => latest.current.onTap();

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(interactive)
      .activeOffsetY([-TAP_SLOP, TAP_SLOP])
      .failOffsetX([-14, 14])
      .onStart(() => { runOnJS(begin)(); })
      .onUpdate((e) => { runOnJS(move)(-e.translationY); })
      .onEnd(() => { runOnJS(end)(); });
    if (scrollGesture) pan.blocksExternalGesture(scrollGesture);
    const tapG = Gesture.Tap().enabled(interactive).maxDistance(TAP_SLOP).onEnd((_e, ok) => { if (ok) runOnJS(tap)(); });
    return Gesture.Exclusive(pan, tapG);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive, scrollGesture]);

  const rollStyle = useMemo(() => ({
    transform: [{ translateY: roll }],
    opacity: roll.interpolate({ inputRange: [-8, 0, 8], outputRange: [0.5, 1, 0.5] }),
  }), [roll]);

  return (
    <GestureDetector gesture={gesture}>
    <View
      style={[styles.chip, { flex, height, backgroundColor: chipBg, borderColor }]}
      // Take the touch in React Native's own system too, so the set row behind the box
      // (which logs the set on press) never sees a tap meant for the box.
      onStartShouldSetResponder={() => true}
      accessibilityRole="adjustable"
      accessibilityValue={{ text: formatValue ? formatValue(shown) : String(shown) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
      onAccessibilityAction={(ev) => {
        const i = nearestIndex(values, value);
        if (ev.nativeEvent.actionName === 'increment' && i < values.length - 1) onCommit(values[i + 1]);
        else if (ev.nativeEvent.actionName === 'decrement' && i > 0) onCommit(values[i - 1]);
        else if (ev.nativeEvent.actionName === 'activate') onTap();
      }}
    >
      <Animated.View style={rollStyle} pointerEvents="none">
        <Text style={[styles.value, { color: textColor }]}>
          {formatValue ? formatValue(shown) : String(shown)}
        </Text>
      </Animated.View>
      {interactive && (
        <PlatformIcon name="chevron-down" size={12} color={chevronColor} style={styles.chevron} />
      )}
    </View>
    </GestureDetector>
  );
}

export default React.memo(DragValueChip);

const styles = StyleSheet.create({
  chip: {
    borderRadius: radius.sub,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // Matches the selected line of WheelPicker so the box looks the same open or closed.
  value: {
    fontSize: TYPE_SIZE.title,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  chevron: { position: 'absolute', right: 5, bottom: 3 },
});
