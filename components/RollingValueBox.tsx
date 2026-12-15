/**
 * RollingValueBox — a weight or reps box in the workout list that works like Focus mode's
 * value tiles: the box *is* the wheel. Closed it shows one number; drag it and the numbers
 * roll under your finger, flick it and they keep rolling and settle. A quick tap opens three
 * rows in place, another closes it.
 *
 * The box drives the wheel with its own drag gesture rather than letting the wheel scroll
 * natively: inside a set row the row's swipe gesture holds the first part of a slow vertical
 * drag, so a native wheel only follows fast flicks. This gesture claims vertical drags at
 * once (the page scroll waits for it) and still lets a sideways swipe reach the row.
 *
 * The open height is animated by the screen (one shared spring for the one open box), so the
 * row grows smoothly; the wheel sits centred in it, so opening reveals the rows above and below.
 */
import React, { useMemo, useRef } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated, { runOnJS } from 'react-native-reanimated';
import { Gesture, GestureDetector, type GestureType } from 'react-native-gesture-handler';
import WheelPicker, { type WheelScroller } from '@/components/WheelPicker';
import { radius } from '@/theme/shape';
import { TYPE_SIZE } from '@/theme/type';

type Props = {
  value: number;
  values: readonly number[];
  onCommit: (v: number) => void;
  open: boolean;
  /** A quick tap: opens a closed box, closes an open one. */
  onToggle: () => void;
  interactive: boolean;
  formatValue?: (v: number) => string;
  /** One row's height; the open box shows three. */
  rowHeight: number;
  flex: number;
  chipBg: string;
  borderColor: string;
  openBorderColor: string;
  textColor: string;
  mutedColor: string;
  /** Behind the open wheel's top and bottom fades. */
  wheelBg: string;
  /** The animated height while open. */
  expandStyle?: StyleProp<ViewStyle>;
  /** The page's scroll: it waits while a drag on this box decides, so the page never moves instead. */
  scrollGesture?: GestureType;
};

/** Movement (pt) before a touch becomes a drag rather than a tap. */
const TAP_SLOP = 6;
/** How far a flick carries, per pt/s of release speed (the wheel's own deceleration, 0.993). */
const FLICK_CARRY_S = 0.14;
/** Long enough for the settle animation to finish before the new value is saved. */
const SETTLE_MS = 340;

function nearestIndex(values: readonly number[], target: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < values.length; i++) {
    const d = Math.abs(values[i] - target);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

function RollingValueBox({
  value, values, onCommit, open, onToggle, interactive, formatValue, rowHeight, flex,
  chipBg, borderColor, openBorderColor, textColor, mutedColor, wheelBg, expandStyle, scrollGesture,
}: Props) {
  const isOpen = open && interactive;
  const wheel = useRef<WheelScroller | null>(null);
  const startOffset = useRef(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Latest props for the gesture callbacks, so the gesture itself is built once.
  const latest = useRef({ value, values, onCommit, onToggle, rowHeight });
  latest.current = { value, values, onCommit, onToggle, rowHeight };

  const clampOffset = (y: number) => {
    const { values: vs, rowHeight: h } = latest.current;
    return Math.max(0, Math.min((vs.length - 1) * h, y));
  };
  const begin = () => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    const { values: vs, value: v, rowHeight: h } = latest.current;
    startOffset.current = nearestIndex(vs, v) * h;
  };
  const move = (dy: number) => {
    wheel.current?.scrollTo(clampOffset(startOffset.current - dy), false);
  };
  const end = (dy: number, vy: number) => {
    const { values: vs, value: v, rowHeight: h } = latest.current;
    const carried = clampOffset(startOffset.current - dy - vy * FLICK_CARRY_S);
    const idx = Math.round(carried / h);
    wheel.current?.scrollTo(idx * h, true);
    const picked = vs[idx];
    settleTimer.current = setTimeout(() => {
      if (picked !== v) latest.current.onCommit(picked);
    }, SETTLE_MS);
  };
  const tap = () => latest.current.onToggle();

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(interactive)
      .activeOffsetY([-TAP_SLOP, TAP_SLOP])
      .failOffsetX([-14, 14])
      .onStart(() => { runOnJS(begin)(); })
      .onUpdate((e) => { runOnJS(move)(e.translationY); })
      .onEnd((e) => { runOnJS(end)(e.translationY, e.velocityY); });
    if (scrollGesture) pan.blocksExternalGesture(scrollGesture);
    const tapG = Gesture.Tap().enabled(interactive).maxDistance(TAP_SLOP).onEnd((_e, ok) => { if (ok) runOnJS(tap)(); });
    return Gesture.Exclusive(pan, tapG);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive, scrollGesture]);

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View
        style={[
          styles.box,
          { flex, height: rowHeight, backgroundColor: isOpen ? wheelBg : chipBg, borderColor: isOpen ? openBorderColor : borderColor },
          isOpen ? expandStyle : null,
        ]}
        // Take the touch in React Native's own system too, so the set row behind the box
        // (which logs the set on press) never sees a tap meant for the box.
        onStartShouldSetResponder={() => true}
        accessibilityRole="adjustable"
        accessibilityValue={{ text: formatValue ? formatValue(value) : String(value) }}
        accessibilityHint={interactive ? 'Swipe up or down to change. Double tap to open the wheel.' : undefined}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
        onAccessibilityAction={(ev) => {
          if (!interactive) return;
          const i = nearestIndex(values, value);
          if (ev.nativeEvent.actionName === 'increment' && i < values.length - 1) onCommit(values[i + 1]);
          else if (ev.nativeEvent.actionName === 'decrement' && i > 0) onCommit(values[i - 1]);
          else if (ev.nativeEvent.actionName === 'activate') onToggle();
        }}
      >
        <WheelPicker
          values={values as number[]}
          selectedValue={value}
          // The box's gesture moves the wheel and saves the value; the wheel only draws.
          onValueChange={NOOP}
          scrollEnabled={false}
          scrollRef={wheel}
          textColor={textColor}
          mutedColor={mutedColor}
          bgColor={isOpen ? wheelBg : undefined}
          visibleItems={isOpen ? 3 : 1}
          itemHeight={rowHeight}
          selectedFontSize={TYPE_SIZE.title}
          formatValue={formatValue}
        />
      </Reanimated.View>
    </GestureDetector>
  );
}

const NOOP = () => {};

export default React.memo(RollingValueBox);

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.sub,
    borderWidth: 1,
    // A taller wheel sits centred, so the open box reveals the rows above and below.
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
