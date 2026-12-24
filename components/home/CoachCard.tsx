// The Coach on Home: one slim card after a missed session, saying the change it suggests. Tap it to
// read why and answer. Nothing changes until it is accepted. Free accounts see one line saying what was missed.
import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Button, Card } from '@/components/ui';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useCoach, type CoachState } from '@/hooks/useCoach';
import { useRecapOpen, useWeekRecap } from '@/hooks/useWeekRecap';
import type { WeekRecap } from '@/services/weekRecap';
import { coachDay, type CoachChange } from '@/services/planCoach';
import { circle, radius, space, text } from '@/theme';
import { duration, EASE_STANDARD, haptic } from '@/theme/motion';

const COACH = require('@/assets/images/coach/coach.jpg');
const FACE = 40;
/** More rows than this say less than the sentence above them. */
const MAX_ROWS = 4;
/** The last suggestion that slid in, so each one does it once. */
const SEEN_KEY = '@zeal_coach_seen_v1';
const EASE = Easing.bezier(...EASE_STANDARD);

const shortDay = (date: string, today: string) => {
  const day = coachDay(date, today);
  return /^to/.test(day) ? day.charAt(0).toUpperCase() + day.slice(1) : day === 'yesterday' ? 'Yesterday' : day.slice(0, 3);
};

/** Opens to the height of its content, so everything below moves with it. No fade: glass inside a fading parent loses its glass. */
function Grow({ open, children }: { open: boolean; children: React.ReactNode }) {
  const height = useSharedValue(0);
  const shown = useSharedValue(open ? 1 : 0);
  useEffect(() => { shown.value = withTiming(open ? 1 : 0, { duration: duration.expand, easing: EASE }); }, [open, shown]);
  const style = useAnimatedStyle(() => ({ height: height.value * shown.value }));
  return (
    <Animated.View style={[styles.clip, style]} pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
      <View style={styles.measured} onLayout={(e) => { height.value = e.nativeEvent.layout.height; }}>{children}</View>
    </Animated.View>
  );
}

/** Comes in from the left the first time a suggestion is seen, while the space for it opens. Reduce Motion skips the movement. */
function SlideIn({ play, gap, children }: { play: boolean; gap: number; children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const shown = useSharedValue(play ? 0 : 1);
  // One line of text until it is measured, so the first frame is already right.
  const height = useSharedValue(FACE + space[3] * 2);
  useEffect(() => {
    if (!play) return;
    shown.value = withTiming(1, { duration: duration.slow, easing: EASE });
    haptic.light();
  }, [play, shown]);
  const style = useAnimatedStyle(() => ({
    // The space opens ahead of the card, so it never slides over Today.
    marginBottom: -(height.value + gap) * Math.max(0, 1 - shown.value * 2),
    transform: [{ translateX: -width * (1 - shown.value) }],
  }));
  return <Animated.View style={style} onLayout={(e) => { height.value = e.nativeEvent.layout.height; }}>{children}</Animated.View>;
}

function ChangeRow({ change, today }: { change: CoachChange; today: string }) {
  const { colors } = useZealTheme();
  const to = change.to ? shortDay(change.to, today) : 'Skipped';
  return (
    <View style={styles.change} accessible accessibilityLabel={`${change.name}, ${shortDay(change.from, today)}, ${change.to ? `moves to ${to}` : 'skipped'}`}>
      <Text style={[text.subhead, styles.words, { color: change.to ? colors.text : colors.textSecondary }]} numberOfLines={1}>{change.name}</Text>
      <Text style={[text.subhead, { color: colors.textSecondary }]}>{shortDay(change.from, today)}</Text>
      <PlatformIcon name="arrow-right" size={12} color={colors.textMuted} />
      <Text style={[text.subhead, { color: change.to ? colors.text : colors.textSecondary }]}>{to}</Text>
    </View>
  );
}

/** The face, "Coach" and one line. The same before and after an answer, so accepting does not make Home jump. */
function CoachLine({ title, label = 'Coach' }: { title: string; label?: string }) {
  const { colors } = useZealTheme();
  return (
    <>
      <Image source={COACH} style={circle(FACE)} accessible={false} />
      <View style={styles.words}>
        <Text style={[text.footnote, { color: colors.textSecondary }]}>{label}</Text>
        <Text style={[text.headline, { color: colors.text }]} numberOfLines={2}>{title}</Text>
      </View>
    </>
  );
}

function Suggestion({ coach }: { coach: Extract<CoachState, { state: 'suggest' }> }) {
  const { colors } = useZealTheme();
  const { suggestion, today, accept, keep } = coach;
  const [open, setOpen] = useState(false);
  const answered = useRef(false);
  const rows = suggestion.kind === 'move' && suggestion.changes.length <= MAX_ROWS ? suggestion.changes : [];
  // Close first, then answer, so the card folds away instead of vanishing.
  const answer = (save: () => void) => {
    if (answered.current) return;
    answered.current = true;
    setOpen(false);
    setTimeout(save, duration.expand);
  };
  return (
    <Card padded={false} radius={radius.group} testID="coach-card">
      <TouchableOpacity
        style={styles.slim}
        activeOpacity={0.7}
        onPress={() => { haptic.select(); setOpen((o) => !o); }}
        accessibilityRole="button"
        accessibilityLabel={`Coach suggests: ${suggestion.title}`}
        accessibilityState={{ expanded: open }}
        testID="coach-toggle"
      >
        <CoachLine title={suggestion.title} />
        <PlatformIcon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </TouchableOpacity>
      <Grow open={open}>
        <View style={styles.body}>
          <Text style={[text.subhead, { color: colors.textSecondary }]}>{suggestion.reason}</Text>
          {rows.length ? <View style={styles.rows}>{rows.map((c) => <ChangeRow key={`${c.from}${c.name}`} change={c} today={today} />)}</View> : null}
          <View style={styles.actions}>
            <View style={styles.words}><Button variant="secondary" label="Keep original" fullWidth onPress={() => answer(keep)} testID="coach-keep" /></View>
            <View style={styles.words}><Button variant="primary" label="Accept" fullWidth onPress={() => { haptic.success(); answer(accept); }} testID="coach-accept" /></View>
          </View>
        </View>
      </Grow>
    </Card>
  );
}

/** The Sunday recap: one line, opened to what got done, what changed and what is next. */
function Recap({ recap, dismiss }: { recap: WeekRecap; dismiss: () => void }) {
  const { colors } = useZealTheme();
  const { open, set } = useRecapOpen();
  const rows = [['Done', recap.done], ...(recap.changed.length ? [['Changed', recap.changed.join('. ')]] : []), ['Next', recap.next]];
  return (
    <Card padded={false} radius={radius.group} testID="coach-recap">
      <TouchableOpacity
        style={styles.slim} activeOpacity={0.7} onPress={() => { haptic.select(); set(!open); }}
        accessibilityRole="button" accessibilityLabel={`Your week: ${recap.title}`} accessibilityState={{ expanded: open }} testID="recap-toggle"
      >
        <CoachLine label="Your week" title={recap.title} />
        <PlatformIcon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </TouchableOpacity>
      <Grow open={open}>
        <View style={styles.body}>
          {rows.map(([label, value]) => (
            <View key={label} accessible>
              <Text style={[text.footnote, { color: colors.textSecondary }]}>{label}</Text>
              <Text style={[text.subhead, { color: colors.text }]}>{value}</Text>
            </View>
          ))}
          <Button variant="secondary" label="Got it" fullWidth onPress={() => { set(false); setTimeout(dismiss, duration.expand); }} testID="recap-done" />
        </View>
      </Grow>
    </Card>
  );
}

/** `gap` is the space Home leaves between cards. A suggestion comes first; the recap waits until it is answered. */
export default function CoachCard({ gap }: { gap: number }) {
  const coach = useCoach();
  const { recap, dismiss } = useWeekRecap();
  return (
    <>
      <CoachNow gap={gap} coach={coach} />
      {recap && coach?.state !== 'suggest' ? <Recap recap={recap} dismiss={dismiss} /> : null}
    </>
  );
}

function CoachNow({ gap, coach }: { gap: number; coach: CoachState }) {
  const { colors, accent } = useZealTheme();
  const focused = useIsFocused();
  const id = coach?.state === 'suggest' ? `${coach.today}:${coach.suggestion.title}` : null;
  /** The suggestion now on screen, and whether it slides in. */
  const [shown, setShown] = useState<{ id: string; play: boolean } | null>(null);

  // Wait until Home is on screen, so the slide is not spent behind another tab.
  useEffect(() => {
    if (!id || !focused || shown?.id === id) return;
    let live = true;
    AsyncStorage.getItem(SEEN_KEY).catch(() => null).then((seen) => {
      if (!live) return;
      setShown({ id, play: seen !== id });
      if (seen !== id) AsyncStorage.setItem(SEEN_KEY, id).catch(() => {});
    });
    return () => { live = false; };
  }, [id, focused, shown?.id]);

  if (!coach) return null;

  if (coach.state === 'missed') {
    return (
      <Card padded={false} radius={radius.group} testID="coach-missed">
        <View style={styles.slim}>
          <PlatformIcon name="calendar" size={16} color={colors.textSecondary} />
          <Text style={[text.subhead, styles.words, { color: colors.textSecondary }]}>{`You missed ${coach.name} yesterday.`}</Text>
        </View>
      </Card>
    );
  }

  if (coach.state === 'accepted') {
    return (
      <Card padded={false} radius={radius.group} testID="coach-accepted">
        <View style={styles.slim}>
          <CoachLine title={coach.title} />
          {coach.undo ? (
            <TouchableOpacity onPress={coach.undo} hitSlop={space[3]} accessibilityRole="button" testID="coach-undo">
              <Text style={[text.headline, { color: accent }]}>Undo</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </Card>
    );
  }

  if (coach.state === 'trip') {
    return (
      <Card padded={false} radius={radius.group} testID="coach-trip">
        <View style={styles.slim}>
          <PlatformIcon name="plane" size={16} color={colors.textSecondary} />
          <Text style={[text.subhead, styles.words, { color: colors.textSecondary }]}>{`Traveling until ${coach.until} · ${coach.gear}`}</Text>
        </View>
      </Card>
    );
  }

  if (shown?.id !== id) return null;
  return <SlideIn key={id} play={shown.play} gap={gap}><Suggestion coach={coach} /></SlideIn>;
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  measured: { position: 'absolute', top: 0, left: 0, right: 0 },
  slim: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3] },
  words: { flex: 1 },
  body: { gap: space[3], paddingHorizontal: space[4], paddingBottom: space[4] },
  rows: { gap: space[1] },
  change: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  actions: { flexDirection: 'row', gap: space[2] },
});
