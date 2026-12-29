// The card made at sign-up, at the top of the profile drawer. Tap it to flip to the totals.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { TallCard, TallCardBack, type CardField } from '@/components/onboarding/MemberCard';
import { readyShape } from '@/components/onboarding/lineShapes';
import { RUNS_NOW_SHORT, SIDE_TITLE } from '@/constants/sides';
import { useAppContext } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useStreak } from '@/hooks/useStreak';
import { currentChoice, gymChoices, NONE_CHOICE } from '@/services/gyms';
import { sideShown } from '@/services/sides';
import { memberSince, totalDistance } from '@/services/memberPass';
import { useStreakStartStore, ymd } from '@/services/streak';
import { supabase } from '@/services/supabase';
import { computeTrainingScore } from '@/services/trainingScore';
import { memberCard } from '@/theme/brand';

interface Props {
  flipped: boolean;
  onFlip: () => void;
  onPhoto: () => void;
  onName: () => void;
  /** Shown in place of the name while it is being typed. */
  nameEditor?: React.ReactNode;
}

export default function ProfilePass({ flipped, onFlip, onPhoto, onName, nameEditor }: Props) {
  const ctx = useAppContext();
  const { workoutHistory } = useWorkoutTracking();
  const { runHistory, runPRs, preferences } = useRun();
  const streak = useStreak();
  const streakStart = useStreakStartStore((s) => s.start);
  const [joined, setJoined] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void supabase.auth.getSession().then(({ data }) => { if (live) setJoined(data.session?.user?.created_at ?? null); });
    return () => { live = false; };
  }, [ctx.currentUserId]);

  const name = ctx.userName.trim() || 'Athlete';
  const since = useMemo(
    () => memberSince([joined, streakStart, ...workoutHistory.map((w) => w.date), ...runHistory.map((r) => r.date)], ymd(new Date())),
    [joined, streakStart, workoutHistory, runHistory],
  );
  const gym = currentChoice(ctx.selectedEquipment, ctx.savedGyms);
  const trainsAt = gym === NONE_CHOICE ? 'Anywhere' : gymChoices(ctx.selectedEquipment, ctx.savedGyms).find((g) => g.id === gym)?.name;
  const level = ctx.fitnessLevel.charAt(0).toUpperCase() + ctx.fitnessLevel.slice(1);
  const side = sideShown(ctx.sides);
  const shape = readyShape(side);
  const { runningGoal, runsNow, askGym } = ctx.sides;
  const goals = side === 'run' ? [runningGoal, ctx.trainingGoals[0]] : [ctx.trainingGoals[0], runningGoal];
  const fields: CardField[] = [
    { label: 'Goal', value: goals.find(Boolean) ?? 'Stay fit' },
    { label: 'Level', value: level },
    // A runner hasn't been asked where they train yet, so their card keeps the answer it was made with.
    askGym && runsNow && gym === NONE_CHOICE ? { label: 'Runs now', value: RUNS_NOW_SHORT[runsNow] } : { label: 'Trains at', value: trainsAt },
    { label: 'Member since', value: since },
  ];
  const score = useMemo(() => computeTrainingScore(workoutHistory, runHistory, runPRs, streak).score, [workoutHistory, runHistory, runPRs, streak]);
  const distance = totalDistance(runHistory, preferences.units);
  const totals = [
    { label: 'workouts', value: String(workoutHistory.length) },
    distance,
    { label: 'day streak', value: String(streak) },
    { label: 'training score', value: String(score) },
  ];

  const still = useReducedMotion();
  const turn = useSharedValue(flipped ? 180 : 0);
  useEffect(() => {
    const to = flipped ? 180 : 0;
    turn.value = still ? to : withTiming(to, { duration: memberCard.flip, easing: Easing.inOut(Easing.cubic) });
  }, [flipped, still, turn]);
  // Each face hides once it has turned edge on, so neither shows through mirrored.
  const front = useAnimatedStyle(() => ({ opacity: turn.value < 90 ? 1 : 0, transform: [{ perspective: memberCard.perspective }, { rotateY: `${turn.value}deg` }] }));
  const back = useAnimatedStyle(() => ({ opacity: turn.value < 90 ? 0 : 1, transform: [{ perspective: memberCard.perspective }, { rotateY: `${turn.value - 180}deg` }] }));

  return (
    <View style={styles.center}>
      <Pressable onPress={onFlip} accessible={false} testID="profile-pass">
        <Animated.View style={front} pointerEvents={flipped ? 'none' : 'auto'} accessibilityElementsHidden={flipped} importantForAccessibility={flipped ? 'no-hide-descendants' : 'auto'}>
          <TallCard height={memberCard.tall.height} name={name} kind={SIDE_TITLE[side]} photo={ctx.userPhotoUri} fields={fields} shape={shape} from={1} onPhoto={onPhoto} onName={onName} nameEditor={nameEditor} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, back]} pointerEvents="none" accessibilityElementsHidden={!flipped} importantForAccessibility={flipped ? 'auto' : 'no-hide-descendants'}>
          <TallCardBack height={memberCard.tall.height} name={name} since={since} totals={totals} shape={shape} />
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center' } });
