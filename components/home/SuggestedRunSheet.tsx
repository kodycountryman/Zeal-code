// The run Home suggests when no plan gives one: what it is, why it was picked, and a shorter, a longer or none.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Drawer, OptionRow, Row, Section } from '@/components/ui';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useSuggestedRun } from '@/hooks/useSuggestedRun';
import { useToday } from '@/hooks/useToday';
import { useRunPick } from '@/services/runPick';
import { RUNS_NOW_LABEL } from '@/constants/sides';
import { daysBetween, distanceText, paceText, resizeRun, runLine, tempoMiddle, type RunSize, type SuggestedRun } from '@/services/runSuggestion';
import { FONT, IOS_TEXT, space, TYPE_SIZE } from '@/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Today's workout trains legs. */
  legDay: boolean;
  onGo: (run: SuggestedRun) => void;
  onStartPlan: () => void;
}

const ago = (days: number) => (days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`);

export default function SuggestedRunSheet({ visible, onClose, legDay, onGo, onStartPlan }: Props) {
  const { colors } = useZealTheme();
  const { sides, fitnessLevel } = useAppContext();
  const { preferences: { units } } = useRun();
  const today = useToday();
  const suggested = useSuggestedRun(legDay);
  const choose = useRunPick((s) => s.choose);
  if (!suggested) return null;
  const { advice, size, usual } = suggested;
  const run = advice.rest ? advice.next : advice.run;
  const { lastRun, usualMeters } = advice.why;
  const quick = run.kind === 'tempo' ? tempoMiddle(run) : null;

  const option = (key: RunSize, label: string, detail: string) => (
    <OptionRow key={key} label={label} detail={detail} selected={size === key} onPress={() => choose(today, key)} testID={`run-size-${key}`} />
  );

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Today's run"
      groupedBackground
      footer={size === 'none' ? undefined : <Button variant="primary" icon="play" label="Go to Run" fullWidth onPress={() => onGo(run)} testID="suggested-run-go" />}
    >
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.text }]}>{run.title}</Text>
        <Text style={[styles.line, { color: colors.textSecondary }]}>
          {run.walk ? runLine(run, units) : `${runLine(run, units)} · around ${paceText(run.paceSecondsPerMeter, units)}`}
        </Text>
        {quick ? (
          <Text style={[styles.line, { color: colors.textSecondary }]}>
            {`The middle ${distanceText(quick.meters, units)} at about ${paceText(quick.paceSecondsPerMeter, units)}`}
          </Text>
        ) : null}
      </View>
      <Section title="Why This One">
        <Row label="Last run" value={lastRun ? `${ago(daysBetween(lastRun.date, today))}, ${distanceText(lastRun.meters, units)}` : 'None yet'} />
        {usualMeters !== null
          ? <Row label="Your usual run" value={distanceText(usualMeters, units)} />
          : lastRun ? <Row label="Your usual run" value="None lately" />
          : sides.runsNow ? <Row label="Running now" value={RUNS_NOW_LABEL[sides.runsNow]} />
          : <Row label="Your level" value={fitnessLevel.charAt(0).toUpperCase() + fitnessLevel.slice(1)} />}
        {legDay ? <Row label="Workout today" value="Legs, so it stays easy" /> : null}
      </Section>
      <Section title="Change It">
        {option('usual', usual.title, runLine(usual, units))}
        {option('shorter', 'Shorter', runLine(resizeRun(usual, 'shorter', units), units))}
        {option('longer', 'Longer', runLine(resizeRun(usual, 'longer', units), units))}
        {option('none', 'No run today', 'Home shows one line until tomorrow')}
      </Section>
      <Section>
        <Row icon="flag" iconColor={colors.textSecondary} label="Start a run plan" chevron onPress={onStartPlan} testID="suggested-run-plan" />
      </Section>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  head: { gap: space[1], marginBottom: space[5] },
  line: { ...IOS_TEXT.callout, ...FONT.regular },
  title: { fontSize: TYPE_SIZE.hero, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -0.6 },
});
