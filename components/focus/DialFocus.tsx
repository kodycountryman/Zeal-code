// The Focus screen under its header (Phase 58). Each exercise is a page you drag sideways:
// its name (or the superset's rows, with weight and reps), the dial and the reps. The dots and
// the bottom buttons stay put. Adding sets stays in the list.
// It only draws; WalkthroughMode owns what the sets are and what the buttons do.
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import MovementScrubber from '@/components/MovementScrubber';
import { stepValue } from '@/services/dialFocus';
import SetDial, { useStepDrag, type DialFace, type DialPiece, type Stepper } from '@/components/focus/SetDial';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useZealTheme } from '@/context/AppContext';
import { black, white, WHITE, withAlpha } from '@/theme/color';
import { TAB_SLIDE } from '@/theme/motion';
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
/** The line under a single exercise's name. */
const SUB_H = 24;
const ROW_H = 56;
/** Both sides of a row are this wide, so the name between them is truly centred. */
const SIDE_W = 72;
/** Pulling past the first or last exercise gives a little, then comes back. */
const END_PULL = 0.25;
/** Let go past this share of the screen, counting the speed of the flick, and the page turns. */
const TURN_AT = 0.35;
const FLICK_S = 0.18;

export interface StackRow {
  key: string;
  mark: string;
  name: string;
  /** "35 lb" over "12 reps"; no weight for moves without one. */
  weight: string | null;
  amount: string;
  active: boolean;
  done: boolean;
  onPress?: () => void;
  /** A tap on the weight and reps: change them while resting. */
  onEdit?: () => void;
}

/** One exercise (or superset), as it looks on its own page. */
export interface FocusPage {
  key: string;
  index: number;
  title: string;
  /** A superset or circuit: a row for every movement, in place of the single title. */
  stack: StackRow[] | null;
  onTitle: () => void;
  /** Under a single exercise's name: the coming set while resting, else last time. */
  sub: { text: string; strong: boolean; onPress?: () => void } | null;
  dial: { units: DialPiece[][]; face: DialFace; stepper: Stepper | null; onUndoPiece: (key: string) => void; timer: { endsAt: number; total: number } | null };
  /** The quiet line under the dial. */
  note: { text: string; onPress?: () => void } | null;
  reps: (Stepper & { text: string }) | null;
  onAdjustRest?: (seconds: number) => void;
  /** Cardio still to do, when the lifting is finished. */
  finishWith?: string[];
}

export interface DialFocusProps {
  accent: string;
  /** The page on screen and the ones either side of it. */
  pages: FocusPage[];
  index: number;
  count: number;
  /** A drag settled on another page. */
  onPage: (i: number) => void;
  titleRef?: React.Ref<View>;
  /** Titles with the icons; advanced mode shows icons alone. */
  simple: boolean;
  onStop?: () => void;
  onSwap?: () => void;
  swapRef?: React.Ref<View>;
  /** Resting or finished: undo takes swap's place. */
  undoing: boolean;
  dots: { count: number; index: number; done: boolean[]; onChange: (i: number) => void };
  onUndo?: () => void;
  undoLabel?: string;
  primary: { label: string; spoken?: string; icon: AppIconName; onPress: () => void; testID: string } | null;
  primaryRef?: React.Ref<View>;
}

function Page({ page: p, accent, live, titleRef }: { page: FocusPage; accent: string; live: boolean; titleRef?: React.Ref<View> }) {
  const { colors, isDark } = useZealTheme();
  const { width } = useWindowDimensions();
  const [area, setArea] = useState(0);
  const [headH, setHeadH] = useState(0);
  const line = isDark ? white(0.12) : black(0.1);

  const room = area - headH - UNDER_H - REPS_H - space[2];
  const size = Math.round(Math.max(DIAL_MIN, Math.min(DIAL_MAX, width - space[6] * 3, area > 0 ? room : DIAL_MAX)));
  const repsDrag = useStepDrag(p.reps);
  const stepReps = (n: number) => {
    const r = p.reps;
    if (!r) return;
    const next = stepValue(r.values, r.value, n);
    if (next !== r.value) r.onChange(next);
  };
  const quiet = (icon: 'minus' | 'plus', spoken: string, onPress: () => void, testID: string) => (
    <TouchableOpacity onPress={onPress} style={styles.quiet} activeOpacity={0.5} accessibilityRole="button" accessibilityLabel={spoken} testID={testID}>
      <PlatformIcon name={icon} size={20} color={colors.textSecondary} strokeWidth={2.2} />
    </TouchableOpacity>
  );

  return (
    <View
      style={styles.body}
      onLayout={(e) => setArea(e.nativeEvent.layout.height)}
      pointerEvents={live ? 'auto' : 'none'}
      accessibilityElementsHidden={!live}
      importantForAccessibility={live ? 'auto' : 'no-hide-descendants'}
    >
      <View ref={titleRef} collapsable={false} style={styles.head} onLayout={(e) => setHeadH(e.nativeEvent.layout.height)}>
        {p.stack ? (
          <View style={[styles.stack, { borderColor: line }]}>
            {p.stack.map((row, i) => {
              const spokenTarget = row.weight ? `${row.weight}, ${row.amount}` : row.amount;
              const tone = { color: row.active ? colors.text : colors.textSecondary };
              return (
                <View key={row.key} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line }, row.active && { backgroundColor: withAlpha(accent, isDark ? 0.16 : 0.1) }]}>
                  <TouchableOpacity
                    onPress={row.onPress}
                    disabled={!row.onPress}
                    activeOpacity={0.6}
                    style={styles.rowMain}
                    accessibilityRole="button"
                    accessibilityLabel={row.active ? `${row.name}. Show how to do it` : row.done ? `${row.name}, done, ${spokenTarget}` : `${row.name}, ${spokenTarget}. Do this one now`}
                    testID={row.active ? 'walkthrough-howto' : `walkthrough-move-${row.mark}`}
                  >
                    <View style={styles.side}>
                      <View style={[styles.mark, row.active && { backgroundColor: accent }]}>
                        {row.done
                          ? <PlatformIcon name="check" size={14} color={row.active ? WHITE : colors.textSecondary} strokeWidth={3} />
                          : <Text style={[styles.markText, { color: row.active ? WHITE : colors.textSecondary }]}>{row.mark}</Text>}
                      </View>
                    </View>
                    <Text style={[styles.rowName, row.active && styles.rowNameLive, tone]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>{row.name}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={row.onEdit ?? row.onPress}
                    disabled={!row.onEdit && !row.onPress}
                    activeOpacity={0.6}
                    style={[styles.side, styles.sideRight]}
                    accessibilityRole="button"
                    accessibilityLabel={row.onEdit ? `${spokenTarget}. Change it` : spokenTarget}
                    testID={`walkthrough-target-${row.mark}`}
                  >
                    {row.weight ? <Text style={[styles.rowWeight, tone]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{row.weight}</Text> : null}
                    <Text style={[row.weight ? styles.rowAmount : styles.rowWeight, row.weight ? { color: colors.textSecondary } : tone]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{row.amount}</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        ) : (
          <>
            <TouchableOpacity onPress={p.onTitle} activeOpacity={0.6} style={styles.titleRow} accessibilityRole="button" accessibilityLabel={`${p.title}. Show how to do it`} testID="walkthrough-howto">
              {/* The name is centred on its own: the arrow has an equal space opposite. */}
              <View style={styles.arrow} />
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>{p.title}</Text>
              <Text style={[styles.title, styles.arrow, { color: colors.textMuted }]}>{'\u203A'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={p.sub?.onPress} disabled={!p.sub?.onPress} hitSlop={space[2]} style={styles.sub} activeOpacity={0.6} testID="walkthrough-next-up" accessibilityRole={p.sub?.onPress ? 'button' : 'text'}>
              <Text style={p.sub?.strong ? [styles.subStrong, { color: colors.text }] : [styles.note, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{p.sub?.text ?? ''}</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
      <View style={styles.center}>
        <SetDial size={size} accent={accent} {...p.dial} />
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
  );
}

export default function DialFocus(p: DialFocusProps) {
  const { colors, isDark } = useZealTheme();
  const { width } = useWindowDimensions();

  // Where the strip of pages is, in pages. Each page sits at its own index, so a drag that turns
  // the page has nothing to reset when the new exercise becomes the live one.
  const at = useSharedValue(p.index);
  const from = useSharedValue(p.index);
  /** Where the strip is heading, known before React redraws: a second quick swipe counts from here. */
  const goal = useSharedValue(p.index);
  const settledOn = useRef(p.index);
  const openedAt = useRef(Date.now());
  useEffect(() => {
    if (settledOn.current === p.index) return;
    const apart = Math.abs(settledOn.current - p.index);
    settledOn.current = p.index;
    goal.value = p.index;
    // Opening jumps to your exercise, and far ones aren't drawn in between: no long slide for those.
    if (apart > 1 || Date.now() - openedAt.current < 400) at.value = p.index;
    else at.value = withSpring(p.index, TAB_SLIDE);
  }, [p.index, at, goal]);
  const turnTo = (i: number) => {
    if (i === settledOn.current) return;
    settledOn.current = i;
    p.onPage(i);
  };
  const { count } = p;
  const drag = Gesture.Pan()
    .activeOffsetX([-14, 14])
    .failOffsetY([-16, 16])
    .onStart(() => { from.value = at.value; })
    .onUpdate((e) => {
      const to = from.value - e.translationX / width;
      at.value = to < 0 ? to * END_PULL : to > count - 1 ? count - 1 + (to - count + 1) * END_PULL : to;
    })
    .onEnd((e) => {
      const moved = -(e.translationX + e.velocityX * FLICK_S) / width;
      const step = moved > TURN_AT ? 1 : moved < -TURN_AT ? -1 : 0;
      const to = Math.min(count - 1, Math.max(0, goal.value + step));
      goal.value = to;
      at.value = withSpring(to, { ...TAB_SLIDE, velocity: -e.velocityX / width });
      runOnJS(turnTo)(to);
    });
  const strip = useAnimatedStyle(() => ({ transform: [{ translateX: -at.value * width }] }));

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

  const current = p.pages.find((page) => page.index === p.index);

  return (
    <View style={styles.flex}>
      <GestureDetector gesture={drag}>
        <View style={styles.pages}>
          {/* As wide as every page together: VoiceOver skips what lies outside its parent. */}
          <Animated.View style={[styles.page, styles.strip, { width: width * count }, strip]}>
            {p.pages.map((page) => (
              <View key={page.key} style={[styles.page, { width, left: page.index * width }]}>
                <Page page={page} accent={p.accent} live={page.index === p.index} titleRef={page.index === p.index ? p.titleRef : undefined} />
              </View>
            ))}
          </Animated.View>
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

      <View style={styles.actions}>
        {roundButton('stop', 'Stop', 'End workout', 'walkthrough-stop', p.onStop)}
        <View ref={p.swapRef} collapsable={false}>
          {p.undoing
            ? roundButton('undo', 'Undo', p.undoLabel ?? 'Undo set', 'walkthrough-undo-set', p.onUndo)
            : roundButton('swap', 'Swap', `Swap ${current?.title ?? 'exercise'}`, 'walkthrough-swap', p.onSwap)}
        </View>
        <View ref={p.primaryRef} collapsable={false} style={styles.flex}>
          {p.primary ? (
            <TouchableOpacity onPress={p.primary.onPress} style={[styles.primary, { backgroundColor: p.accent }]} activeOpacity={0.85} testID={p.primary.testID} accessibilityRole="button" accessibilityLabel={p.primary.spoken ?? p.primary.label}>
              <PlatformIcon name={p.primary.icon} size={p.simple ? 22 : 28} color={WHITE} strokeWidth={3} />
              {p.simple ? <Text style={styles.primaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{p.primary.label}</Text> : null}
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
  pages: { flex: 1, overflow: 'hidden' },
  page: { position: 'absolute', top: 0, bottom: 0 },
  strip: { left: 0 },
  head: { alignItems: 'center', paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[3], transform: [{ translateY: -TITLE_LIFT }] },
  titleRow: { minHeight: TOUCH_MIN, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  arrow: { width: space[6], textAlign: 'right' },
  title: { fontSize: TYPE_SIZE.headline, ...FONT.bold, letterSpacing: -0.4, textAlign: 'center', flexShrink: 1 },
  sub: { height: SUB_H, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  subStrong: { fontSize: TYPE_SIZE.body, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  stack: { alignSelf: 'stretch', borderRadius: radius.group, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { height: ROW_H, flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: space[3] },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  side: { width: SIDE_W, justifyContent: 'center' },
  sideRight: { alignItems: 'flex-end' },
  mark: { ...circle(30), alignItems: 'center', justifyContent: 'center' },
  markText: { fontSize: TYPE_SIZE.small, ...FONT.bold },
  rowName: { flex: 1, textAlign: 'center', fontSize: TYPE_SIZE.body, ...FONT.medium },
  rowNameLive: { ...FONT.bold },
  rowWeight: { fontSize: TYPE_SIZE.body, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  rowAmount: { fontSize: TYPE_SIZE.small, ...FONT.regular, fontVariant: ['tabular-nums'] },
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
  pillShape: { borderRadius: radius.pill },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4] },
  round: { ...circle(BUTTON_H), alignItems: 'center', justifyContent: 'center', gap: 2 },
  off: { opacity: 0.3 },
  itemText: { fontSize: TYPE_SIZE.mini, ...FONT.semibold },
  primary: { height: BUTTON_H, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], paddingHorizontal: space[2] },
  primaryText: { color: WHITE, fontSize: TYPE_SIZE.heading, ...FONT.bold, letterSpacing: -0.3, flexShrink: 1 },
});
