// List mode rest timer (Phase 38 canvas, owner-approved 2026-12-16).
//
//  • While resting: a glass pill floats above the dock with a draining ring, the
//    time left, what comes next, and −15 / +15. The list behind it stays put.
//  • Tap the pill: a short sheet with a Clock-style ring, −15 / +15 either side,
//    Skip rest, and the rest length in a menu (which also holds Auto rest).
//  • When the rest runs out: the context already buzzes and says "Rest over";
//    the pill turns green and says Go, then fades, and the next set opens.
//  • With Auto rest off and no rest running, a small pill starts one by hand.
//
// Focus mode keeps its own rest display (WalkthroughMode): this is List mode only.
// Look from theme/workout.ts (`restTimer`, `restTimerText`).
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Blur from '@/components/ui/Blur';
import { PlatformIcon } from '@/components/PlatformIcon';
import Drawer from '@/components/ui/Drawer';
import ChoicePrompt, { type Choice } from '@/components/ui/ChoicePrompt';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, useRestTimeRemaining } from '@/context/WorkoutTrackingContext';
import { planSession, formatStepTarget } from '@/services/workoutSession';
import { warmupSlot } from '@/services/warmupSets';
import { restProgressColor } from '@/utils/restColor';
import { FONT, IOS_TEXT } from '@/theme/type';
import { getContrastTextColor, withAlpha } from '@/theme/color';
import { circle, radius } from '@/theme/shape';
import { restTimer, restTimerText, workoutAccent } from '@/theme/workout';

const LENGTHS = [60, 90, 120, 180] as const;

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A ring that shows the share of rest left, in the rest colour. */
function RestRing({ size, stroke, share, track, children }: { size: number; stroke: number; share: number; track: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const mid = size / 2;
  const left = Math.max(0, Math.min(1, share));
  return (
    <View style={circle(size)}>
      <Svg width={size} height={size}>
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {left > 0 ? (
          <Circle
            cx={mid} cy={mid} r={r} fill="none"
            stroke={restProgressColor(left)}
            strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${c * left} ${c}`}
            transform={`rotate(-90 ${mid} ${mid})`}
          />
        ) : null}
      </Svg>
      <View style={styles.ringCenter} pointerEvents="none">{children}</View>
    </View>
  );
}

/** Frosted glass behind a pill: a blur plus a light tint so it reads over a busy list. */
function PillSurface({ style, tint, wash, rim, children }: { style: object; tint: 'dark' | 'light'; wash: string; rim: string; children: React.ReactNode }) {
  return (
    <View style={[style, styles.surface, { backgroundColor: wash, borderColor: rim }]}>
      <Blur intensity={40} tint={tint} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

function RoundButton({ label, size, onPress, a11y, bg, color }: { label: string; size: number; onPress: () => void; a11y: string; bg: string; color: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={4}
      style={({ pressed }) => [circle(size), styles.center, { backgroundColor: bg }, pressed && styles.pressed]}
    >
      <Text style={[styles.nudgeText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function RestTimerPill({ accent, onRestOver }: { accent: string; onRestOver?: () => void }) {
  const { colors, isDark } = useZealTheme();
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const remaining = useRestTimeRemaining();
  const insets = useSafeAreaInsets();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [goLine, setGoLine] = useState<string | null>(null);

  const resting = tracking.isRestActive && remaining > 0;
  const total = Math.max(1, tracking.restTimeTotal);
  const share = remaining / total;

  // What comes next: the set after the rest, from the same session plan the Live Activity uses.
  const workout = tracking.activeWorkout;
  const plan = useMemo(
    () => (workout && workout.workout.length > 0 ? planSession(workout, tracking.previewSets, ctx.restBetweenSets, tracking.previewWarmups) : null),
    [workout, tracking.previewSets, tracking.previewWarmups, ctx.restBetweenSets],
  );
  const nextLine = useMemo(() => {
    const head = plan?.remaining[0];
    if (!head) return null;
    const target = formatStepTarget(head);
    const prev = [...(plan?.allSteps ?? [])].reverse().find(st => st.done);
    const same = prev && prev.exercise.id === head.exercise.id;
    const setLabel = head.warmup ? `Warm-up ${warmupSlot(head.setIndex) + 1}` : `Set ${head.setIndex + 1}`;
    const lead = same || head.setIndex > 0 ? setLabel : head.exercise.name;
    return target ? `${lead} · ${target}` : lead;
  }, [plan]);

  // 3-2-1 ticks; the context gives the buzz and "Rest over" at zero.
  const lastTick = useRef(0);
  useEffect(() => {
    if (!resting || remaining > 3 || remaining === lastTick.current) return;
    lastTick.current = remaining;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [remaining, resting]);

  // Rest ran out by itself (not skipped): Go, then fade, and open the next set.
  const wasResting = useRef(false);
  const skipped = useRef(false);
  useEffect(() => {
    if (resting) {
      wasResting.current = true;
      skipped.current = false;
      return;
    }
    if (!wasResting.current) return;
    wasResting.current = false;
    lastTick.current = 0;
    setSheetOpen(false);
    if (skipped.current) return;
    // Ended early from somewhere else (a set was unlogged, the last set was logged): no rest ran out.
    if (Date.now() < tracking.restEndsAtRef.current - 500) return;
    setGoLine(nextLine ? `Rest over · ${nextLine}` : 'Rest over');
    onRestOver?.();
    const t = setTimeout(() => setGoLine(null), restTimer.goMs);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resting]);

  useEffect(() => {
    if (!tracking.isWorkoutActive) { setGoLine(null); setSheetOpen(false); }
  }, [tracking.isWorkoutActive]);

  const nudge = useCallback((delta: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    tracking.adjustRestTimer(delta);
  }, [tracking]);

  const skip = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    skipped.current = true;
    tracking.cancelRestTimer();
    setSheetOpen(false);
  }, [tracking]);

  const startRest = useCallback((seconds: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGoLine(null);
    tracking.setRestPreset(seconds);
  }, [tracking]);

  const openLengthMenu = useCallback(() => {
    const current = tracking.restTimeTotal;
    setChoice({
      title: 'Rest length',
      message: resting ? 'Restarts this rest at the new length.' : undefined,
      actions: [
        ...LENGTHS.map(s => ({ label: `${s === current ? '✓ ' : ''}${clock(s)}`, onPress: () => { setChoice(null); startRest(s); } })),
        {
          label: tracking.autoRestTimer ? '✓ Auto rest after each set' : 'Auto rest after each set',
          onPress: () => { setChoice(null); tracking.setAutoRestTimer(!tracking.autoRestTimer); },
        },
      ],
    });
  }, [tracking, resting, startRest]);

  if (!tracking.isWorkoutActive) return null;

  const bottom = Math.max(insets.bottom - 13, 8) + restTimer.dockClearance;
  const track = withAlpha(colors.text, 0.16);
  const nudgeBg = withAlpha(colors.textMuted, 0.28);
  const tint = isDark ? 'dark' : 'light';
  const wash = withAlpha(colors.card, 0.6);
  const rim = colors.glass.borderStrong;
  const idleLength = tracking.restTimeTotal > 0 ? tracking.restTimeTotal : LENGTHS[1];

  return (
    <>
      <View pointerEvents="box-none" style={[styles.layer, { bottom }]}>
        {resting ? (
          <Animated.View entering={FadeIn} exiting={FadeOut}>
            <Pressable
              onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSheetOpen(true); }}
              accessibilityRole="button"
              accessibilityLabel={`Rest, ${clock(remaining)} left. Opens the rest timer.`}
              testID="rest-pill"
            >
              <PillSurface tint={tint} wash={wash} rim={rim} style={styles.pill}>
                <View style={styles.pillRow}>
                <RestRing size={restTimer.pillRing} stroke={restTimer.pillRingStroke} share={share} track={track} />
                <View style={styles.pillText}>
                  <Text style={[styles.pillTime, { color: colors.text }]}>{clock(remaining)}</Text>
                  {nextLine ? (
                    <Text style={[styles.pillSub, { color: colors.textSecondary }]} numberOfLines={1}>Up next · {nextLine}</Text>
                  ) : null}
                </View>
                <RoundButton label="−15" size={restTimer.nudge} a11y="Take 15 seconds off" bg={nudgeBg} color={colors.text} onPress={() => nudge(-15)} />
                <RoundButton label="+15" size={restTimer.nudge} a11y="Add 15 seconds" bg={nudgeBg} color={colors.text} onPress={() => nudge(15)} />
                </View>
              </PillSurface>
            </Pressable>
          </Animated.View>
        ) : goLine ? (
          <Animated.View entering={FadeIn} exiting={FadeOut} testID="rest-go-pill">
            <PillSurface tint={tint} wash={wash} rim={rim} style={styles.pill}>
              <View style={styles.pillRow}>
              <View style={[circle(restTimer.pillRing), styles.center, { backgroundColor: workoutAccent.ready }]}>
                <PlatformIcon name="arrow-right" size={20} color={getContrastTextColor(workoutAccent.ready)} strokeWidth={2.8} />
              </View>
              <View style={styles.pillText}>
                <Text style={[styles.pillTime, { color: colors.text }]}>Go</Text>
                <Text style={[styles.pillSub, { color: colors.textSecondary }]} numberOfLines={1}>{goLine}</Text>
              </View>
              </View>
            </PillSurface>
          </Animated.View>
        ) : !tracking.autoRestTimer ? (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.idleWrap}>
            <Pressable
              onPress={() => startRest(idleLength)}
              onLongPress={openLengthMenu}
              accessibilityRole="button"
              accessibilityLabel={`Start a ${clock(idleLength)} rest`}
              accessibilityHint="Long press to change the rest length or turn on auto rest"
              testID="rest-start-pill"
            >
              <PillSurface tint={tint} wash={wash} rim={rim} style={styles.idlePill}>
                <View style={styles.idleRow}>
                  <PlatformIcon name="timer" size={18} color={accent} />
                  <Text style={[styles.idleText, { color: colors.text }]}>Rest {clock(idleLength)}</Text>
                </View>
              </PillSurface>
            </Pressable>
          </Animated.View>
        ) : null}
      </View>

      <Drawer visible={sheetOpen && resting} onClose={() => setSheetOpen(false)} title="Rest">
        <View style={styles.sheetBody} testID="rest-sheet">
          {nextLine ? <Text style={[styles.sheetNext, { color: colors.textSecondary }]}>Up next · {nextLine}</Text> : null}
          <View style={styles.sheetRow}>
            <RoundButton label="−15" size={restTimer.side} a11y="Take 15 seconds off" bg={nudgeBg} color={colors.text} onPress={() => nudge(-15)} />
            <RestRing size={restTimer.sheetRing} stroke={restTimer.sheetRingStroke} share={share} track={track}>
              <Text style={[styles.sheetDigits, { color: colors.text }]}>{clock(remaining)}</Text>
              <Text style={[styles.sheetOf, { color: colors.textSecondary }]}>of {clock(total)}</Text>
            </RestRing>
            <RoundButton label="+15" size={restTimer.side} a11y="Add 15 seconds" bg={nudgeBg} color={colors.text} onPress={() => nudge(15)} />
          </View>
          <View style={styles.sheetActions}>
            <Pressable
              onPress={skip}
              accessibilityRole="button"
              testID="rest-skip"
              style={({ pressed }) => [styles.skip, { backgroundColor: nudgeBg }, pressed && styles.pressed]}
            >
              <Text style={[styles.actionText, { color: colors.text }]}>Skip rest</Text>
            </Pressable>
            <Pressable
              onPress={openLengthMenu}
              accessibilityRole="button"
              accessibilityLabel={`Rest length ${clock(total)}`}
              testID="rest-length"
              style={({ pressed }) => [styles.length, { backgroundColor: withAlpha(colors.textMuted, 0.18) }, pressed && styles.pressed]}
            >
              <PlatformIcon name="timer" size={18} color={colors.text} />
              <Text style={[styles.actionText, { color: colors.text }]}>{clock(total)}</Text>
              <PlatformIcon name="chevron-down" size={14} color={colors.textSecondary} strokeWidth={2.4} />
            </Pressable>
          </View>
          <Text style={[styles.sheetNote, { color: colors.textMuted }]}>
            Auto rest is {tracking.autoRestTimer ? 'on' : 'off'}. Change it in the rest length menu.
          </Text>
        </View>
      </Drawer>

      <ChoicePrompt choice={choice} onCancel={() => setChoice(null)} />
    </>
  );
}

export default memo(RestTimerPill);

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: restTimer.pillInset, right: restTimer.pillInset },
  pill: { height: restTimer.pillHeight, borderRadius: restTimer.pillHeight / 2, justifyContent: 'center' },
  surface: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, paddingRight: 11 },
  pillText: { flex: 1, minWidth: 0 },
  pillTime: { ...IOS_TEXT.title3, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  pillSub: { ...IOS_TEXT.footnote },
  nudgeText: { ...IOS_TEXT.subheadline, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  idleWrap: { alignItems: 'flex-end' },
  idlePill: { height: restTimer.nudge + 2, borderRadius: (restTimer.nudge + 2) / 2, justifyContent: 'center' },
  idleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  idleText: { ...IOS_TEXT.subheadline, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  center: { alignItems: 'center', justifyContent: 'center' },
  ringCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  sheetBody: { paddingBottom: 24, alignItems: 'stretch' },
  sheetNext: { ...IOS_TEXT.subheadline, textAlign: 'center' },
  sheetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, marginTop: 22 },
  sheetDigits: { ...restTimerText.sheetDigits, fontVariant: ['tabular-nums'] },
  sheetOf: { ...IOS_TEXT.subheadline, fontVariant: ['tabular-nums'] },
  sheetActions: { flexDirection: 'row', gap: 12, marginTop: 28 },
  skip: { flex: 1, height: restTimer.action, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  length: { height: restTimer.action, borderRadius: radius.pill, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionText: { ...IOS_TEXT.headline },
  sheetNote: { ...IOS_TEXT.footnote, textAlign: 'center', marginTop: 14 },
});

