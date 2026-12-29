// Asked once on Home, of people who signed up before goals did anything: keep the goal you gave, or
// pick another. Nothing about their workouts changes until they answer. Closing it leaves things as they are.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button, Card, Drawer, OptionRow } from '@/components/ui';
import { GroupedSection } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import { TRAINING_GOAL_KEYS } from '@/constants/fitnessGoals';
import { GOAL_ASKED_KEY, useAppContext, useZealTheme } from '@/context/AppContext';
import { useSidesCardShown } from '@/components/home/SidesCard';
import { useChangeGoal } from '@/hooks/useChangeGoal';
import { goalEffect, isTrainingGoal } from '@/services/goalRules';
import { radius, space, text } from '@/theme';
import { haptic } from '@/theme/motion';

export default function GoalCard() {
  const ctx = useAppContext();
  const { colors } = useZealTheme();
  const changeGoal = useChangeGoal();
  // Hidden until storage has answered, so it never flashes.
  const [asked, setAsked] = useState(true);
  const [picking, setPicking] = useState(false);
  // Someone who signed up as a runner was never asked for one.
  const given = ctx.trainingGoals.find(isTrainingGoal);
  const saved = given ?? 'Build Muscle';
  const [choice, setChoice] = useState<string>(saved);

  useEffect(() => {
    AsyncStorage.getItem(GOAL_ASKED_KEY).then((v) => setAsked(v !== null)).catch(() => {});
  }, [ctx.newUserResetToken, ctx.isLoggedIn]);

  const close = () => {
    setAsked(true);
    AsyncStorage.setItem(GOAL_ASKED_KEY, '1').catch(() => {});
  };
  const answer = (goal: string) => {
    haptic.success();
    setPicking(false);
    close();
    void changeGoal({ goal });
  };

  // Lift, run or both is asked first, and a runner has no use for a lifting goal.
  const sidesShown = useSidesCardShown();
  const show = ctx.loaded && ctx.onboardingComplete && ctx.workoutGoal === null && !asked && !sidesShown && ctx.sides.pick !== 'run';
  return (
    <>
      {show ? (
        <Card padded={false} radius={radius.group} testID="goal-card">
          <View style={styles.body}>
            <View style={styles.top}>
              <Text style={[text.headline, styles.words, { color: colors.text }]}>Your goal can shape your workouts</Text>
              <TouchableOpacity hitSlop={space[3]} onPress={close} accessibilityRole="button" accessibilityLabel="Close, keep my workouts as they are" testID="goal-card-close">
                <PlatformIcon name="x" size={14} color={colors.textMuted} strokeWidth={2.4} />
              </TouchableOpacity>
            </View>
            <Text style={[text.subhead, { color: colors.textSecondary }]}>{given ? `You chose ${given}: ${goalEffect(given)}.` : 'Pick one and every workout follows it.'}</Text>
            <View style={styles.actions}>
              <View style={styles.words}><Button variant="secondary" label={given ? 'Change' : 'Choose a Goal'} fullWidth onPress={() => { setChoice(saved); setPicking(true); }} testID="goal-card-change" /></View>
              {given ? <View style={styles.words}><Button variant="primary" label="Use This Goal" fullWidth onPress={() => answer(given)} testID="goal-card-keep" /></View> : null}
            </View>
          </View>
        </Card>
      ) : null}
      <Drawer visible={picking} onClose={() => setPicking(false)} title="Your goal" onDone={() => answer(choice)} doneTestID="goal-save" groupedBackground>
        <GroupedSection footer="Shapes your Strength, Bodybuilding and Hybrid workouts. Plans keep their own goal. Change it any time in About Me.">
          {TRAINING_GOAL_KEYS.map((g) => (
            <OptionRow
              key={g}
              label={g}
              detail={goalEffect(g)}
              selected={choice === g}
              onPress={() => setChoice(g)}
              testID={`goal-${g}`}
            />
          ))}
        </GroupedSection>
      </Drawer>
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[2], padding: space[4] },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  words: { flex: 1 },
  actions: { flexDirection: 'row', gap: space[2], marginTop: space[1] },
});
