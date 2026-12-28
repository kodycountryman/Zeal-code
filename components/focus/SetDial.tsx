// Focus mode's dial (Phase 58): a glass face you drag to change the value, inside a ring
// with a piece for every set. Tapping a finished piece unlogs it, tapping the number types
// it, and during rest the ring is one line that drains with the clock.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InputAccessoryView, Keyboard, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { PlatformIcon } from '@/components/PlatformIcon';
import { PartnerRestTime } from '@/components/PartnerRestPill';
import { useZealTheme } from '@/context/AppContext';
import { pieceAt, ringPieces, stepValue } from '@/services/dialFocus';
import { black, white, withAlpha } from '@/theme/color';
import { circle, space, TOUCH_MIN } from '@/theme/shape';
import { FONT, TYPE_SIZE } from '@/theme/type';

/** Points of drag for one step of the value. */
const STEP_PT = 16;
/** A flick keeps going: fastest speed counted (pt/ms), slowest that glides, and the fade per frame. */
const FLICK_MAX = 0.9;
const FLICK_MIN = 0.6;
const FLICK_FADE = 0.86;

/** The face's share of the dial, and the ring's radius and width in its 300-wide drawing. */
const FACE = 244 / 300;
const RING_R = 141;
const RING_W = 9;
const RING_LENGTH = 2 * Math.PI * RING_R;
/** The bar above the number pad that closes it. */
const KEYS_ID = 'focus-dial-keys';
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface Stepper {
  /** What is being edited; a change of key stops a glide so it can't edit the next set. */
  key: string;
  values: number[];
  value: number;
  onChange: (v: number) => void;
}

/** Drag up or down to step through `stepper.values`, with a short glide after a flick. */
export function useStepDrag(stepper: Stepper | null) {
  const live = useRef(stepper);
  live.current = stepper;
  const frame = useRef<number | null>(null);
  const [shift, setShift] = useState(0);

  const stop = useCallback(() => {
    if (frame.current != null) { cancelAnimationFrame(frame.current); frame.current = null; }
  }, []);
  useEffect(() => () => { stop(); setShift(0); }, [stepper?.key, stop]);

  const gesture = useMemo(() => {
    // One object, because each gesture callback keeps its own copy of loose variables.
    const at: { last: number; acc: number; value: number; key: string | null } = { last: 0, acc: 0, value: 0, key: null };
    /** False once the set on screen changed under the finger: the new one is left alone. */
    const same = () => !!live.current && live.current.key === at.key;
    const slide = (points: number) => {
      const s = live.current;
      if (!s) return;
      at.acc += points;
      const steps = Math.trunc(at.acc / STEP_PT);
      if (steps !== 0) {
        at.acc -= steps * STEP_PT;
        const next = stepValue(s.values, at.value, steps);
        if (next !== at.value) {
          at.value = next;
          s.onChange(next);
          if (Platform.OS !== 'web') void Haptics.selectionAsync();
        }
      }
      setShift(at.acc / STEP_PT);
    };
    const settle = () => { at.acc = 0; setShift(0); };
    return Gesture.Pan()
      .runOnJS(true)
      .activeOffsetY([-6, 6])
      .failOffsetX([-20, 20])
      .onStart(() => {
        stop();
        at.key = live.current?.key ?? null;
        at.value = live.current?.value ?? 0;
        at.last = 0;
        at.acc = 0;
      })
      .onUpdate((e) => {
        if (!same()) return;
        const moved = at.last - e.translationY;
        at.last = e.translationY;
        slide(moved);
      })
      .onEnd((e) => {
        let speed = Math.max(-FLICK_MAX, Math.min(FLICK_MAX, -e.velocityY / 1000));
        if (Math.abs(speed) <= FLICK_MIN) { settle(); return; }
        const glide = () => {
          if (Math.abs(speed) < 0.08 || !same()) { frame.current = null; settle(); return; }
          slide(speed * STEP_PT);
          speed *= FLICK_FADE;
          frame.current = requestAnimationFrame(glide);
        };
        glide();
      });
  }, [stop]);

  return { gesture, shift };
}

export interface DialPiece {
  key: string;
  done: boolean;
  current: boolean;
}

export type DialFace =
  | { kind: 'value'; text: string; unit: string }
  | { kind: 'rest'; clock: string }
  | { kind: 'done'; label: string };

interface Props {
  size: number;
  accent: string;
  /** One list of pieces per set, or per round of a superset. */
  units: DialPiece[][];
  face: DialFace;
  /** Dragging edits this; null while resting or done. */
  stepper: Stepper | null;
  /** A tap on a finished piece. */
  onUndoPiece: (key: string) => void;
  /** A rest going: the ring shows its time left instead of the sets. */
  timer: { endsAt: number; total: number } | null;
}

function RestRing({ endsAt, total, color, track }: { endsAt: number; total: number; color: string; track: string }) {
  const left = useSharedValue(1);
  useEffect(() => {
    const ms = Math.max(0, endsAt - Date.now());
    left.value = total > 0 ? Math.min(1, ms / (total * 1000)) : 0;
    // It's the clock, not decoration: it runs with Reduce Motion on too.
    left.value = withTiming(0, { duration: ms, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
    return () => cancelAnimation(left);
  }, [endsAt, total, left]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: RING_LENGTH * (1 - left.value) }));
  return (
    <>
      <Circle cx={150} cy={150} r={RING_R} stroke={track} strokeWidth={RING_W} fill="none" />
      <AnimatedCircle cx={150} cy={150} r={RING_R} stroke={color} strokeWidth={RING_W} strokeLinecap="round" fill="none"
        strokeDasharray={RING_LENGTH} animatedProps={animatedProps} transform="rotate(-90 150 150)" />
    </>
  );
}

function arc(start: number, end: number): string {
  const point = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${150 + RING_R * Math.cos(rad)} ${150 + RING_R * Math.sin(rad)}`;
  };
  // A full turn would start and end on one point and draw nothing.
  const to = Math.min(end, start + 359.5);
  return `M ${point(start)} A ${RING_R} ${RING_R} 0 ${to - start > 180 ? 1 : 0} 1 ${point(to)}`;
}

export default function SetDial({ size, accent, units, face, stepper, onUndoPiece, timer }: Props) {
  const { colors, isDark } = useZealTheme();
  // What has been typed into the number; null while it's just showing.
  const [typed, setTyped] = useState<string | null>(null);
  const typedRef = useRef<string | null>(null);
  typedRef.current = typed;
  useEffect(() => { setTyped(null); }, [stepper?.key]);
  const typing = typed !== null && !!stepper;
  const drag = useStepDrag(typing ? null : stepper);
  const startTyping = () => { if (stepper && face.kind === 'value') setTyped(''); };
  const finishTyping = () => {
    const n = Number((typedRef.current ?? '').replace(',', '.'));
    if (stepper && typedRef.current && Number.isFinite(n) && n >= 0) {
      const whole = stepper.values.every(Number.isInteger);
      const next = Math.min(9999, whole ? Math.round(n) : Math.round(n * 10) / 10);
      if (next !== stepper.value) stepper.onChange(next);
    }
    typedRef.current = null;
    setTyped(null);
  };
  const pieces = useMemo(() => ringPieces(units.map((u) => u.map((p) => p.key))), [units]);
  const byKey = new Map(units.flat().map((p) => [p.key, p]));
  const faceSize = size * FACE;
  const idle = isDark ? white(0.14) : black(0.12);

  // A short, still touch only: a swipe to the next exercise must not count.
  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDistance(12)
    .onEnd((e, ok) => {
      if (!ok || typing) return;
      const key = timer ? null : pieceAt(pieces, e.x, e.y, size);
      if (key) { if (byKey.get(key)?.done) onUndoPiece(key); return; }
      startTyping();
    });

  const step = (n: number) => {
    if (!stepper) return;
    const next = stepValue(stepper.values, stepper.value, n);
    if (next !== stepper.value) stepper.onChange(next);
  };
  const lastDone = [...units.flat()].reverse().find((p) => p.done);
  const spoken = face.kind === 'value' ? `${face.text} ${face.unit}. Swipe up or down to change, or double tap to type.`
    : face.kind === 'rest' ? `Resting, ${face.clock}`
    : face.label;
  // Big numbers shrink with the dial, and again when they run long.
  const long = face.kind === 'value' && face.text.length > 3;
  const small = size < 240;
  const numberSize = small ? (long ? TYPE_SIZE.giant : TYPE_SIZE.colossal) : (long ? TYPE_SIZE.colossal : TYPE_SIZE.poster);

  return (
    <GestureDetector gesture={Gesture.Exclusive(drag.gesture, tap)}>
      <View
        style={{ width: size, height: size }}
        accessible={!typing}
        accessibilityRole={stepper ? 'adjustable' : 'summary'}
        accessibilityLabel={spoken}
        accessibilityActions={[
          ...(stepper ? [{ name: 'increment' }, { name: 'decrement' }] : []),
          ...(lastDone ? [{ name: 'undo', label: 'Undo last set' }] : []),
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'increment') step(1);
          if (e.nativeEvent.actionName === 'decrement') step(-1);
          if (e.nativeEvent.actionName === 'undo' && lastDone) onUndoPiece(lastDone.key);
        }}
        onAccessibilityTap={stepper ? startTyping : undefined}
        testID="walkthrough-dial"
      >
        <Svg width={size} height={size} viewBox="0 0 300 300">
          {timer ? <RestRing endsAt={timer.endsAt} total={timer.total} color={accent} track={idle} /> : pieces.map((p) => {
            const state = byKey.get(p.key);
            return (
              <Path
                key={p.key}
                d={arc(p.start, p.end)}
                stroke={state?.done ? accent : state?.current ? colors.text : idle}
                strokeWidth={RING_W}
                strokeLinecap="round"
                fill="none"
              />
            );
          })}
        </Svg>
        <View style={styles.faceSlot} pointerEvents={typing ? 'box-none' : 'none'}>
          <View style={[styles.face, circle(faceSize), { borderColor: isDark ? white(0.14) : black(0.06) }]}>
            {/* The glass is round itself: a square one clipped to a circle shows flat edges top and bottom. */}
            <GlassView intensity={isDark ? 40 : 30} tint={isDark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { borderRadius: faceSize / 2 }]} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(accent, isDark ? 0.18 : 0.1) }]} />
            {face.kind === 'value' ? (
              <View style={[styles.center, { transform: [{ translateY: -drag.shift * 20 }] }]}>
                {typing ? (
                  <TextInput
                    autoFocus
                    value={typed ?? ''}
                    onChangeText={(t) => setTyped(t.replace(/[^0-9.,]/g, '').slice(0, 5))}
                    onBlur={finishTyping}
                    onSubmitEditing={finishTyping}
                    keyboardType="decimal-pad"
                    keyboardAppearance={isDark ? 'dark' : 'light'}
                    placeholder={String(stepper?.value ?? '')}
                    placeholderTextColor={colors.textMuted}
                    inputAccessoryViewID={Platform.OS === 'ios' ? KEYS_ID : undefined}
                    style={[styles.number, styles.input, { color: colors.text, fontSize: numberSize, width: faceSize * 0.84 }]}
                    testID="walkthrough-dial-input"
                  />
                ) : (
                  <Text style={[styles.number, { color: colors.text, fontSize: numberSize }]} numberOfLines={1} testID="walkthrough-dial-value">{face.text}</Text>
                )}
                <Text style={[styles.unit, { color: colors.textSecondary }]}>{face.unit}</Text>
              </View>
            ) : face.kind === 'rest' ? (
              <View style={styles.center}>
                <Text style={[styles.unit, { color: colors.textSecondary }]}>Rest</Text>
                <Text style={[styles.clock, { color: colors.text, fontSize: small ? TYPE_SIZE.massive : TYPE_SIZE.colossal }]}>{face.clock}</Text>
                <PartnerRestTime />
              </View>
            ) : (
              <View style={styles.center}>
                <PlatformIcon name="check" size={size * 0.22} color={accent} strokeWidth={2.4} />
                <Text style={[styles.doneLabel, { color: colors.text }]}>{face.label}</Text>
              </View>
            )}
          </View>
        </View>
        {typing && Platform.OS === 'ios' ? (
          <InputAccessoryView nativeID={KEYS_ID}>
            <View style={[styles.keysBar, { backgroundColor: colors.card }]}>
              <TouchableOpacity onPress={() => Keyboard.dismiss()} style={styles.keysDone} accessibilityRole="button">
                <Text style={[styles.keysText, { color: colors.text }]}>Done</Text>
              </TouchableOpacity>
            </View>
          </InputAccessoryView>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  faceSlot: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  face: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1 },
  center: { alignItems: 'center', paddingHorizontal: space[3] },
  number: { ...FONT.semibold, fontVariant: ['tabular-nums'], letterSpacing: -2 },
  unit: { fontSize: TYPE_SIZE.body, ...FONT.regular },
  clock: { ...FONT.semibold, fontVariant: ['tabular-nums'], letterSpacing: -1 },
  input: { textAlign: 'center', padding: 0 },
  keysBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: space[3] },
  keysDone: { minWidth: 64, height: TOUCH_MIN, alignItems: 'center', justifyContent: 'center' },
  keysText: { fontSize: TYPE_SIZE.callout, ...FONT.semibold },
  doneLabel: { fontSize: TYPE_SIZE.title3, ...FONT.semibold, textAlign: 'center', marginTop: space[2] },
});
