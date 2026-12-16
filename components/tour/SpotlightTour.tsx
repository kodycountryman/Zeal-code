// SHARED UI: the first-time tour overlay (Phase 42). Mounted once in app/(tabs)/_layout.tsx.
// Dims the whole window except one part of the screen, with a card that says what it is.
// A transparent full-window layer, so it sits above sheets and Focus mode too. Tokens live in theme/.
import React, { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, useWindowDimensions, AccessibilityInfo } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { getContrastTextColor } from '@/theme/color';
import { useZealTheme } from '@/context/AppContext';
import { TOUR_HOST, useAppTour, type HighlightRect } from '@/context/AppTourContext';
import { haptic } from '@/theme/motion';
import { GUTTER, TOUCH_MIN, radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

/** Room around the spotlit part. */
const PAD = space[2];
/** Leave this much clear above the home indicator and below the status bar. */
const EDGE = space[6] * 2;

/** Round parts (the + button) get a round spotlight; everything else the group corner. */
const holeRadius = (r: HighlightRect) => (Math.abs(r.width - r.height) < space[1] && r.height < space[6] * 4
  ? r.height / 2 : Math.min(radius.group, r.height / 2, r.width / 2));

function holePath(r: HighlightRect, w: number, h: number): string {
  const rr = holeRadius(r);
  const { x, y, width: rw, height: rh } = r;
  // Outer rectangle, then the rounded hole drawn the other way (even-odd fill leaves it clear).
  return [
    `M0 0H${w}V${h}H0Z`,
    `M${x + rr} ${y}`,
    `H${x + rw - rr}`, `A${rr} ${rr} 0 0 1 ${x + rw} ${y + rr}`,
    `V${y + rh - rr}`, `A${rr} ${rr} 0 0 1 ${x + rw - rr} ${y + rh}`,
    `H${x + rr}`, `A${rr} ${rr} 0 0 1 ${x} ${y + rh - rr}`,
    `V${y + rr}`, `A${rr} ${rr} 0 0 1 ${x + rr} ${y}`, 'Z',
  ].join(' ');
}

/** `host`: 'app' (mounted in the tab layout) or 'focus' (inside Focus mode's own screen). */
export default function SpotlightTour({ host = 'app' }: { host?: 'app' | 'focus' }) {
  const { colors, accent } = useZealTheme();
  const { active, advanceStep, goBack, skipTour, measureTarget, hasTarget, scrollToTarget } = useAppTour();
  const { width: W, height: H } = useWindowDimensions();
  const [hole, setHole] = useState<HighlightRect | null>(null);
  const [measured, setMeasured] = useState(false);
  const [cardH, setCardH] = useState(0);

  const mine = active && TOUR_HOST[active.id] === host ? active : null;
  const steps = mine ? mine.steps : [];
  const step = mine ? steps[mine.step] : null;

  // Measure the part for this step (after the screen settles), skip optional steps that are not there.
  useEffect(() => {
    if (!step) return;
    let gone = false;
    setMeasured(false);
    const t = setTimeout(async () => {
      const target = step.target && !hasTarget(step.target) && step.fallback ? step.fallback : step.target;
      // A part that is off screen or cut off scrolls into view first.
      const first = await measureTarget(target);
      const fits = (x: HighlightRect) => x.y >= EDGE && x.y + Math.min(x.height, H * 0.5) <= H - EDGE * 2;
      if (target && first && !fits(first) && await scrollToTarget(target)) {
        await new Promise((res) => setTimeout(res, 450));
      }
      if (gone) return;
      // Measure until the part stops moving (a sheet may still be sliding up).
      let r = await measureTarget(target);
      for (let i = 0; i < 8 && r && !gone; i++) {
        await new Promise((res) => setTimeout(res, 120));
        const again = await measureTarget(target);
        const still = !!again && Math.abs(again.y - r.y) < 1 && Math.abs(again.x - r.x) < 1;
        r = again;
        if (still) break;
      }
      if (gone) return;
      const onScreen = r && r.y + r.height > EDGE && r.y < H - EDGE ? r : null;
      if (!onScreen && step.optional) { advanceStep(); return; }
      if (onScreen) {
        // Pad it, then keep it on screen (a tall part is cut at the screen's edges).
        const top = Math.max(space[1], onScreen.y - PAD);
        const bottom = Math.min(H - space[1], onScreen.y + onScreen.height + PAD);
        const left = Math.max(space[1], onScreen.x - PAD);
        const right = Math.min(W - space[1], onScreen.x + onScreen.width + PAD);
        setHole({ x: left, y: top, width: right - left, height: bottom - top });
      } else setHole(null);
      setMeasured(true);
      AccessibilityInfo.announceForAccessibility(`${step.title}. ${step.body}`);
    }, 120);
    return () => { gone = true; clearTimeout(t); };
  }, [mine?.id, mine?.step]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mine || !step) return null;

  const last = mine.step === steps.length - 1;
  const next = () => { haptic.select(); advanceStep(); };

  // The card goes under the spotlight when there's room, over it when not, in the middle without one.
  let cardTop: number;
  if (!hole) cardTop = (H - cardH) / 2;
  else if (hole.y + hole.height + space[4] + cardH < H - EDGE) cardTop = hole.y + hole.height + space[4];
  else cardTop = Math.max(EDGE, hole.y - space[4] - cardH);

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={skipTour}>
      <Pressable style={StyleSheet.absoluteFill} onPress={next} accessible={false}>
        <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
          {hole ? (
            <>
              <Path d={holePath(hole, W, H)} fill={colors.surface.overlay} fillRule="evenodd" />
              <Rect x={hole.x} y={hole.y} width={hole.width} height={hole.height}
                rx={holeRadius(hole)}
                fill="none" stroke={accent} strokeWidth={2} />
            </>
          ) : (
            <Rect x={0} y={0} width={W} height={H} fill={colors.surface.overlay} />
          )}
        </Svg>
      </Pressable>

      <View
        style={[styles.card, { top: cardTop, backgroundColor: colors.card, borderColor: colors.border, opacity: measured && cardH ? 1 : 0 }]}
        onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
        accessibilityViewIsModal
        testID="tour-card"
      >
        <Text style={[text.caption, { color: accent }]}>{`${mine.step + 1} of ${steps.length}`}</Text>
        <Text style={[text.headline, { color: colors.text }]} accessibilityRole="header">{step.title}</Text>
        <Text style={[text.subhead, { color: colors.textSecondary }]}>{step.body}</Text>
        <View style={styles.actions}>
          <View style={styles.dots}>
            {steps.map((_, i) => (
              <View key={i} style={[styles.dot, { backgroundColor: i === mine.step ? accent : colors.border }]} />
            ))}
          </View>
          {mine.step > 0 ? (
            <Pressable onPress={goBack} hitSlop={space[2]} accessibilityRole="button" testID="tour-back">
              <Text style={[text.subhead, { color: colors.textSecondary }]}>Back</Text>
            </Pressable>
          ) : null}
          {!last ? (
            <Pressable onPress={skipTour} hitSlop={space[2]} accessibilityRole="button" testID="tour-skip">
              <Text style={[text.subhead, { color: colors.textSecondary }]}>Skip</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={next}
            style={({ pressed }) => [styles.next, { backgroundColor: accent, opacity: pressed ? 0.8 : 1 }]}
            accessibilityRole="button"
            testID="tour-next"
          >
            <Text style={[text.headline, { color: getContrastTextColor(accent) }]}>{last ? 'Done' : 'Next'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: GUTTER,
    right: GUTTER,
    borderRadius: radius.group,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[4],
    gap: space[1],
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[4], marginTop: space[3] },
  next: { minHeight: TOUCH_MIN - space[2], paddingHorizontal: space[4], borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  dots: { flex: 1, flexDirection: 'row', gap: space[1] },
  dot: { width: space[1] + space[1] / 2, height: space[1] + space[1] / 2, borderRadius: radius.pill },
});
