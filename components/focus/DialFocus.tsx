// The Focus screen under its header (Phase 58): name (or the superset's names), the dial,
// reps, the exercise dots, what's next during rest, and the bottom buttons. Adding sets stays
// in the list.
// It only draws; WalkthroughMode owns what the sets are and what the buttons do.
import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { GestureDetector, type PanGesture } from 'react-native-gesture-handler';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import MovementScrubber from '@/components/MovementScrubber';
import { stepValue } from '@/services/dialFocus';
import SetDial, { useStepDrag, type DialFace, type DialPiece, type Stepper } from '@/components/focus/SetDial';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useZealTheme } from '@/context/AppContext';
import { actionFill, onFill } from '@/theme/packs';
import { black, white } from '@/theme/color';
import { circle, radius, space, TOUCH_MIN } from '@/theme/shape';
import { FONT, TYPE_SIZE } from '@/theme/type';

const DIAL_MAX = 300;
const DIAL_MIN = 168;
/** The line under the dial and the reps row, which the dial must leave room for. */
const UNDER_H = 24;
const REPS_H = 62;
/** The bottom buttons: round ones, and Log set as tall as they are. */
const BUTTON_H = 64;
/** The name sits this far above its place, without moving the dial. */
const TITLE_LIFT = space[3] / 2;
/** Kept free above the buttons for "Next", so nothing moves when a rest starts. */
const NEXT_H = 32;

export interface StackRow {
  key: string;
  mark: string;
  name: string;
  /** "35 lb × 12", shown small under a movement you're not on. */
  detail: string;
  active: boolean;
  done: boolean;
  onPress?: () => void;
}

export interface DialFocusProps {
  accent: string;
  title: string;
  /** A superset or circuit: every movement's name, in place of the single title. */
  stack: StackRow[] | null;
  onTitle: () => void;
  titleRef?: React.Ref<View>;
  dial: { units: DialPiece[][]; face: DialFace; stepper: Stepper | null; onUndoPiece: (key: string) => void; timer: { endsAt: number; total: number } | null };
  /** What comes after this rest; tapping it (when it can be) changes its weight and reps. */
  next: { text: string; onPress?: () => void } | null;
  /** Titles with the icons; advanced mode shows icons alone. */
  simple: boolean;
  onStop?: () => void;
  onSwap?: () => void;
  swapRef?: React.Ref<View>;
  /** Resting or finished: undo takes swap's place. */
  undoing: boolean;
  /** The quiet line under the dial. */
  note: { text: string; onPress?: () => void } | null;
  reps: (Stepper & { text: string }) | null;
  onAdjustRest?: (seconds: number) => void;
  /** Cardio still to do, when the lifting is finished. */
  finishWith?: string[];
  dots: { count: number; index: number; done: boolean[]; onChange: (i: number) => void };
  onUndo?: () => void;
  undoLabel?: string;
  primary: { label: string; spoken?: string; icon: AppIconName; onPress: () => void; testID: string } | null;
  primaryRef?: React.Ref<View>;
  /** Left or right across the middle of the screen moves between exercises. */
  swipe: PanGesture;
  /** Tells a picture theme where the middle of the dial is, from the top of the screen. */
  onDial?: (y: number) => void;
}

export default function DialFocus(p: DialFocusProps) {
  const { colors, isDark, look } = useZealTheme();
  const ink = onFill(look);
  const dialRef = useRef<View>(null);
  const { width } = useWindowDimensions();
  const [area, setArea] = useState(0);
  const [headH, setHeadH] = useState(0);

  const room = area - headH - UNDER_H - REPS_H - space[2];
  const size = Math.round(Math.max(DIAL_MIN, Math.min(DIAL_MAX, width - space[6] * 3, area > 0 ? room : DIAL_MAX)));
  const repsDrag = useStepDrag(p.reps);
  const stepReps = (n: number) => {
    const r = p.reps;
    if (!r) return;
    const next = stepValue(r.values, r.value, n);
    if (next !== r.value) r.onChange(next);
  };
  const glass = (
    <>
      <GlassView intensity={isDark ? 50 : 40} tint={isDark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, styles.pillShape]} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pillShape, { backgroundColor: isDark ? white(0.05) : white(0.6), borderColor: isDark ? white(0.14) : black(0.08), borderWidth: StyleSheet.hairlineWidth }]} />
    </>
  );
  // Kept in its place and dimmed when there's nothing to do, so nothing shifts under a thumb.
  const roundButton = (icon: AppIconName, title: string, spoken: string, testID: string, onPress?: () => void) => (
    <TouchableOpacity onPress={onPress} disabled={!onPress} style={[styles.round, !onPress && styles.off]} activeOpacity={0.6} testID={testID} accessibilityRole="button" accessibilityLabel={spoken} accessibilityState={{ disabled: !onPress }}>
      {glass}
      <PlatformIcon name={icon} size={p.simple ? 20 : 24} color={colors.text} fill={icon === 'stop' ? colors.text : undefined} strokeWidth={2.2} />
      {p.simple ? <Text style={[styles.itemText, { color: colors.text }]} numberOfLines={1}>{title}</Text> : null}
    </TouchableOpacity>
  );
  const quiet = (icon: 'minus' | 'plus', spoken: string, onPress: () => void, testID: string) => (
    <TouchableOpacity onPress={onPress} style={styles.quiet} activeOpacity={0.5} accessibilityRole="button" accessibilityLabel={spoken} testID={testID}>
      <PlatformIcon name={icon} size={20} color={colors.textSecondary} strokeWidth={2.2} />
    </TouchableOpacity>
  );

  return (
    <View style={styles.flex}>
      <GestureDetector gesture={p.swipe}>
        <View style={styles.flex}>
          <View style={styles.body} onLayout={(e) => setArea(e.nativeEvent.layout.height)}>
            <View ref={p.titleRef} collapsable={false} style={styles.head} onLayout={(e) => setHeadH(e.nativeEvent.layout.height)}>
              {p.stack ? (
                <View style={styles.stack}>
                  {p.stack.map((row) => (
                    <Text key={`size-${row.key}`} style={[styles.activeName, styles.sizer]} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{row.name}</Text>
                  ))}
                  {p.stack.map((row) => (
                    <TouchableOpacity
                      key={row.key}
                      onPress={row.onPress}
                      disabled={!row.onPress}
                      activeOpacity={0.6}
                      style={styles.stackRow}
                      accessibilityRole="button"
                      accessibilityLabel={row.active ? `${row.name}. Show how to do it` : row.done ? `${row.name}, done, ${row.detail}` : `${row.name}, ${row.detail}. Do this one now`}
                      testID={row.active ? 'walkthrough-howto' : `walkthrough-move-${row.mark}`}
                    >
                      <View style={[styles.mark, row.active && { backgroundColor: p.accent }, !row.active && styles.dim]}>
                        {row.done
                          ? <PlatformIcon name="check" size={14} color={row.active ? ink : colors.textSecondary} strokeWidth={3} />
                          : <Text style={[styles.markText, { color: row.active ? ink : colors.text }]}>{row.mark}</Text>}
                      </View>
                      <View style={styles.stackText}>
                        <Text style={[row.active ? styles.activeName : styles.otherName, { color: colors.text }, !row.active && styles.dim]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                          {row.name}
                        </Text>
                        {row.detail ? <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={1}>{row.detail}</Text> : null}
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <TouchableOpacity onPress={p.onTitle} activeOpacity={0.6} style={styles.titleRow} accessibilityRole="button" accessibilityLabel={`${p.title}. Show how to do it`} testID="walkthrough-howto">
                  {/* The name is centred on its own: the arrow has an equal space opposite. */}
                  <View style={styles.arrow} />
                  <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>{p.title}</Text>
                  <Text style={[styles.title, styles.arrow, { color: colors.textMuted }]}>{'\u203A'}</Text>
                </TouchableOpacity>
              )}
            </View>
            <View ref={dialRef} collapsable={false} style={styles.center}
              onLayout={p.onDial ? () => dialRef.current?.measureInWindow((_x, y, _w, h) => p.onDial?.(y + h / 2)) : undefined}>
              <SetDial size={size} accent={p.accent} {...p.dial} />
            </View>
            <TouchableOpacity onPress={p.note?.onPress} disabled={!p.note?.onPress} style={styles.under} accessibilityRole={p.note?.onPress ? 'button' : 'text'}>
              <Text style={[styles.note, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit>{p.note?.text ?? ''}</Text>
            </TouchableOpacity>
            <View style={styles.repsSlot}>
              {p.reps ? (
                <GestureDetector gesture={repsDrag.gesture}>
                  <View style={styles.repsRow} accessible accessibilityRole="adjustable" accessibilityLabel={p.reps.text}
                    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                    onAccessibilityAction={(e) => stepReps(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
                    {quiet('minus', 'Fewer', () => stepReps(-1), 'walkthrough-reps-minus')}
                    <Text style={[styles.reps, { color: colors.text }]} testID="walkthrough-reps">{p.reps.text}</Text>
                    {quiet('plus', 'More', () => stepReps(1), 'walkthrough-reps-plus')}
                  </View>
                </GestureDetector>
              ) : p.onAdjustRest ? (
                <View style={styles.repsRow}>
                  {[-15, 15].map((s) => (
                    <TouchableOpacity key={s} onPress={() => p.onAdjustRest?.(s)} style={styles.restStep} activeOpacity={0.5} accessibilityRole="button" accessibilityLabel={s < 0 ? '15 seconds less rest' : '15 seconds more rest'}>
                      <Text style={[styles.restStepText, { color: colors.textSecondary }]}>{s < 0 ? '−15s' : '+15s'}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : p.finishWith && p.finishWith.length > 0 ? (
                <View style={styles.center} testID="walkthrough-cardio">
                  <Text style={[styles.note, { color: colors.textSecondary }]}>Finish with</Text>
                  {p.finishWith.map((c) => <Text key={c} style={[styles.cardio, { color: colors.text }]}>{c}</Text>)}
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </GestureDetector>

      <View style={styles.dots}>
        <MovementScrubber
          count={p.dots.count}
          index={p.dots.index}
          done={p.dots.done}
          accent={p.accent}
          doneColor={colors.textSecondary}
          idleColor={isDark ? white(0.16) : black(0.14)}
          onChange={p.dots.onChange}
        />
      </View>

      <View style={styles.next}>
        {p.next ? (
          <TouchableOpacity onPress={p.next.onPress} disabled={!p.next.onPress} style={styles.nextTap} activeOpacity={0.6} testID="walkthrough-next-up" accessibilityRole={p.next.onPress ? 'button' : 'text'}>
            <Text style={[styles.nextText, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {'Next  \u00B7  '}<Text style={[styles.nextValue, { color: colors.text }]}>{p.next.text}</Text>
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.actions}>
        {roundButton('stop', 'Stop', 'End workout', 'walkthrough-stop', p.onStop)}
        <View ref={p.swapRef} collapsable={false}>
          {p.undoing
            ? roundButton('undo', 'Undo', p.undoLabel ?? 'Undo set', 'walkthrough-undo-set', p.onUndo)
            : roundButton('swap', 'Swap', `Swap ${p.title}`, 'walkthrough-swap', p.onSwap)}
        </View>
        <View ref={p.primaryRef} collapsable={false} style={styles.flex}>
          {p.primary ? (
            <TouchableOpacity onPress={p.primary.onPress} style={[styles.primary, { backgroundColor: actionFill(look, p.accent) }]} activeOpacity={0.85} testID={p.primary.testID} accessibilityRole="button" accessibilityLabel={p.primary.spoken ?? p.primary.label}>
              <PlatformIcon name={p.primary.icon} size={p.simple ? 22 : 28} color={ink} strokeWidth={3} />
              {p.simple ? <Text style={[styles.primaryText, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{p.primary.label}</Text> : null}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center' },
  body: { flex: 1, justifyContent: 'center' },
  head: { alignItems: 'center', paddingHorizontal: space[6], paddingTop: space[2], paddingBottom: space[3], transform: [{ translateY: -TITLE_LIFT }] },
  titleRow: { minHeight: TOUCH_MIN, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  arrow: { width: space[6], textAlign: 'right' },
  title: { fontSize: TYPE_SIZE.headline, ...FONT.bold, letterSpacing: -0.4, textAlign: 'center', flexShrink: 1 },
  stack: { alignSelf: 'center', maxWidth: '100%' },
  // Every name, unseen, at its largest: the column is as wide as the longest, whichever is up.
  sizer: { height: 0, opacity: 0, marginLeft: 30 + space[3] },
  stackRow: { height: TOUCH_MIN, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  stackText: { flexShrink: 1 },
  mark: { ...circle(30), alignItems: 'center', justifyContent: 'center' },
  markText: { fontSize: TYPE_SIZE.small, ...FONT.bold },
  activeName: { fontSize: TYPE_SIZE.title, ...FONT.bold, letterSpacing: -0.3 },
  otherName: { fontSize: TYPE_SIZE.callout, ...FONT.semibold },
  detail: { fontSize: TYPE_SIZE.small, ...FONT.regular, fontVariant: ['tabular-nums'] },
  dim: { opacity: 0.6 },
  cardio: { fontSize: TYPE_SIZE.body, ...FONT.semibold },
  under: { height: UNDER_H, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] },
  note: { fontSize: TYPE_SIZE.small, ...FONT.medium },
  repsSlot: { minHeight: REPS_H, justifyContent: 'center' },
  repsRow: { height: REPS_H, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space[3] },
  quiet: { ...circle(52), alignItems: 'center', justifyContent: 'center' },
  reps: { minWidth: 110, textAlign: 'center', fontSize: TYPE_SIZE.headline, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  restStep: { minWidth: 96, height: 52, alignItems: 'center', justifyContent: 'center' },
  restStepText: { fontSize: TYPE_SIZE.lead, ...FONT.medium, fontVariant: ['tabular-nums'] },
  dots: { height: TOUCH_MIN, flexDirection: 'row', marginHorizontal: space[6] + space[2], marginBottom: space[1] },
  next: { height: NEXT_H, paddingHorizontal: space[6], justifyContent: 'center' },
  nextTap: { height: NEXT_H, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  nextText: { fontSize: TYPE_SIZE.body, ...FONT.medium },
  nextValue: { ...FONT.semibold, fontVariant: ['tabular-nums'] },
  pillShape: { borderRadius: radius.pill },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4] },
  round: { ...circle(BUTTON_H), alignItems: 'center', justifyContent: 'center', gap: 2 },
  off: { opacity: 0.3 },
  itemText: { fontSize: TYPE_SIZE.mini, ...FONT.semibold },
  primary: { height: BUTTON_H, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], paddingHorizontal: space[2] },
  primaryText: { fontSize: TYPE_SIZE.heading, ...FONT.bold, letterSpacing: -0.3, flexShrink: 1 },
});
