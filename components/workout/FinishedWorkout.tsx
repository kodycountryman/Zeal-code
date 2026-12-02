// The Workout tab once a workout is logged today. No cards: it all sits on the background and only
// the buttons are glass. The summary is centred; the buttons sit just above the tab bar.
import React, { useCallback, useRef, useState } from 'react';
import { ActionSheetIOS, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import PostWorkoutShareCard from '@/components/PostWorkoutShareCard';
import { useAppContext, useZealTheme, type SavedWorkout } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking, type WorkoutLog } from '@/context/WorkoutTrackingContext';
import { SF_SYMBOL_MAP, type AppIconName } from '@/constants/iconMap';
import { IS_IOS_27 } from '@/constants/platform';
import { useNativeUI } from '@/services/breakers';
import { GlassButton, isGlassButtonAvailable } from '@/modules/zeal-native-sheet/src';
import { showProGate } from '@/services/proGate';
import { getZealExerciseDatabase } from '@/mocks/exerciseDatabase';
import { captureAndShareWorkout } from '@/services/workoutShareService';
import { withAlpha } from '@/theme/color';
import { haptic } from '@/theme/motion';
import { space, TOUCH_MIN } from '@/theme/shape';
import { text } from '@/theme/type';

const ACTION_SIZE = TOUCH_MIN + space[4];
const CHECK_SIZE = TOUCH_MIN + space[2];
/** Height of the tab bar (both the iOS 27 one and the older floating dock). */
const TAB_BAR_HEIGHT = 62;
/** The same space above the wide button (to the labels) and below it (to the tab bar). */
const BUTTON_GAP = space[6];

interface Props {
  /** Height from the top of this view to the bottom of the screen. */
  height: number;
  /** The newest workout logged today. */
  log: WorkoutLog;
  accent: string;
  /** How many other workouts were logged today. */
  moreCount: number;
  /** The next planned session, when a plan is running. */
  next: { when: string; what: string } | null;
  onOpenSummary: (logId: string) => void;
  onShowMore: () => void;
  onQuickWorkout: () => void;
  onCustomWorkout: () => void;
}

function plural(n: number, word: string): string {
  return `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
}

/** The logged exercises as saved-workout references, matched to the exercise library by name. */
function toSavedRefs(log: WorkoutLog): SavedWorkout['exercises'] {
  const db = getZealExerciseDatabase();
  return log.exercises.map(e => ({
    exerciseId: db.find(z => z.name === e.exerciseName)?.id ?? e.exerciseId,
    name: e.exerciseName,
  }));
}

function RoundAction({ icon, symbol, label, accent, onPress, testID }: {
  icon: AppIconName;
  symbol: string;
  label: string;
  accent: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useZealTheme();
  const native = useNativeUI('controls') && IS_IOS_27 && isGlassButtonAvailable;
  return (
    <View style={styles.action}>
      {native ? (
        <GlassButton
          kind="secondary"
          symbol={symbol}
          tint={accent}
          diameter={ACTION_SIZE}
          onPress={onPress}
          testID={testID}
          accessibilityLabel={label}
        />
      ) : (
        <Pressable
          style={({ pressed }) => [styles.actionFallback, { backgroundColor: withAlpha(accent, pressed ? 0.24 : 0.14) }]}
          onPress={onPress}
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <PlatformIcon name={icon} size={space[5]} color={accent} />
        </Pressable>
      )}
      <Text style={[text.caption, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

export default function FinishedWorkout({
  height, log, accent, moreCount, next, onOpenSummary, onShowMore, onQuickWorkout, onCustomWorkout,
}: Props) {
  const { colors } = useZealTheme();
  const ctx = useAppContext();
  // Mirrors where each tab bar places itself (ZealTabBar, FloatingDock).
  const nativeTabBar = useNativeUI('tabBar');
  const insets = useSafeAreaInsets();
  const tabBarBottom = nativeTabBar ? Math.max(insets.bottom - 13, 8) : insets.bottom || space[4];
  const tabBarClearance = tabBarBottom + TAB_BAR_HEIGHT + BUTTON_GAP;
  const tracking = useWorkoutTracking();
  const { hasPro, openPaywall } = useSubscription();

  const name = log.workoutName || log.split || log.workoutStyle;
  const stats = [
    log.duration > 0 ? `${log.duration} min` : '',
    log.totalVolume > 0 ? `${Math.round(log.totalVolume).toLocaleString()} lb` : '',
    log.totalSets > 0 ? plural(log.totalSets, 'set') : '',
  ].filter(Boolean).join(' · ');
  const wins = [
    log.prsHit > 0 ? plural(log.prsHit, 'PR') : '',
    log.trainingScore > 0 ? `+${log.trainingScore} ${log.trainingScore === 1 ? 'pt' : 'pts'}` : '',
  ].filter(Boolean).join(' · ');

  const isSaved = ctx.savedWorkouts.some(w =>
    w.name === name
    && w.exercises.length === log.exercises.length
    && w.exercises.every((e, i) => e.name === log.exercises[i].exerciseName));

  const save = useCallback(() => {
    if (isSaved || log.exercises.length === 0) return;
    if (!hasPro && ctx.savedWorkouts.length >= 1) {
      showProGate('savedWorkouts', openPaywall);
      return;
    }
    const now = new Date().toISOString();
    ctx.saveSavedWorkouts([
      { id: `saved_${log.id}`, name, exercises: toSavedRefs(log), defaultFocus: 'Custom', createdAt: now, lastUsed: now },
      ...ctx.savedWorkouts,
    ]);
    haptic.success();
  }, [isSaved, log, name, hasPro, openPaywall, ctx]);

  // The share card is drawn off screen and captured as an image.
  const shareCardRef = useRef<View | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const share = useCallback(async () => {
    if (isSharing) return;
    haptic.medium();
    setIsSharing(true);
    try {
      await captureAndShareWorkout({ viewRef: shareCardRef });
    } finally {
      setIsSharing(false);
    }
  }, [isSharing]);

  const startAnother = useCallback(() => {
    if (Platform.OS !== 'ios') { onCustomWorkout(); return; }
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['Quick Workout', 'Custom Workout', 'Cancel'], cancelButtonIndex: 2 },
      (i) => {
        if (i === 0) onQuickWorkout();
        // Wait for this sheet to leave before showing the next one.
        if (i === 1) setTimeout(onCustomWorkout, 350);
      },
    );
  }, [onQuickWorkout, onCustomWorkout]);

  return (
    <View style={[styles.wrap, { minHeight: Math.max(height - tabBarClearance, 0) }]}>
      <View style={styles.middle}>
        <View style={[styles.check, { backgroundColor: withAlpha(accent, 0.14) }]}>
          <PlatformIcon name="check" size={space[6]} color={accent} strokeWidth={2.5} />
        </View>

        <Pressable
          style={({ pressed }) => [styles.summary, pressed && styles.pressed]}
          onPress={() => onOpenSummary(log.id)}
          testID="post-workout-hero"
          accessibilityRole="button"
          accessibilityHint="Opens the workout summary"
        >
          <View style={styles.titleRow}>
            <Text style={[text.title, styles.title, { color: colors.text }]} numberOfLines={2}>
              {name} complete
            </Text>
            <PlatformIcon name="chevron-right" size={space[4]} color={colors.textMuted} />
          </View>
          {stats ? <Text style={[text.subhead, styles.center, { color: colors.textSecondary }]}>{stats}</Text> : null}
          {wins ? <Text style={[text.headline, styles.center, { color: accent }]}>{wins}</Text> : null}
          {next ? (
            <Text style={[text.footnote, styles.next, { color: colors.textSecondary }]}>
              Next: {next.when} · {next.what}
            </Text>
          ) : null}
        </Pressable>

        {moreCount > 0 ? (
          <Pressable style={styles.more} onPress={onShowMore} testID="post-workout-more" accessibilityRole="button">
            <Text style={[text.footnote, { color: colors.textSecondary }]}>+{moreCount} more today</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.actions}>
        <RoundAction icon="image" symbol="square.and.arrow.up" label="Share" accent={accent} onPress={share} testID="post-workout-share" />
        <RoundAction icon="star" symbol={SF_SYMBOL_MAP.star} label="Rate" accent={accent} onPress={() => tracking.openFeedbackForLog(log.id)} testID="post-workout-rate" />
        {log.exercises.length > 0 ? (
          <RoundAction
            icon={isSaved ? 'check' : 'bookmark'}
            symbol={isSaved ? 'bookmark.fill' : SF_SYMBOL_MAP.bookmark}
            label={isSaved ? 'Saved' : 'Save'}
            accent={accent}
            onPress={save}
            testID="post-workout-save"
          />
        ) : null}
      </View>

      <Button label="Start another workout" variant="secondary" size="lg" fullWidth onPress={startAnother} testID="post-workout-start-another" />

      <View pointerEvents="none" style={styles.shareCardHost} collapsable={false}>
        <PostWorkoutShareCard ref={shareCardRef} log={log} accent={accent} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: BUTTON_GAP },
  middle: { flexGrow: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: space[5] },
  check: { width: CHECK_SIZE, height: CHECK_SIZE, borderRadius: CHECK_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  summary: { alignItems: 'center', alignSelf: 'stretch', gap: space[2] },
  pressed: { opacity: 0.6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[1], paddingHorizontal: space[4] },
  title: { textAlign: 'center', flexShrink: 1 },
  center: { textAlign: 'center' },
  next: { textAlign: 'center', marginTop: space[1] },
  more: { minHeight: TOUCH_MIN, justifyContent: 'center', marginVertical: -space[3] },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: space[6] * 2 },
  action: { alignItems: 'center', gap: space[2] },
  actionFallback: { width: ACTION_SIZE, height: ACTION_SIZE, borderRadius: ACTION_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  shareCardHost: { position: 'absolute', left: -9999, top: -9999, opacity: 0 },
});
