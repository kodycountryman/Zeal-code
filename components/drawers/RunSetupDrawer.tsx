// Modify (idle): the run type, what this run is aiming for (nothing, a distance, a time or a
// pace), the intervals (they open right under their switch) and routes. Choices apply to the
// next run only.
import React, { useEffect, useState } from 'react';
import { Drawer } from '@/components/ui';
import { GroupedSection, ListRow, MenuRow, SliderRow, SwitchRow } from '@/components/drawers/GroupedList';
import { IntervalSections } from '@/components/drawers/RunWalkDrawer';
import { DEFAULT_RUN_WALK, distanceLabel, perUnit, presetIndex } from '@/services/runWalk';
import { GOAL_KINDS, GOAL_LIMITS, paceText, parseGoalInput, type RunGoal } from '@/services/runGoal';
import type { RunUnits, RunWalkSettings } from '@/types/run';

interface Props {
  visible: boolean;
  onClose: () => void;
  units: RunUnits;
  goal: RunGoal;
  onGoalChange: (goal: RunGoal) => void;
  runType: { options: { value: string; label: string }[]; value: string; onChange: (value: string) => void };
  intervals: {
    on: boolean;
    /** An Intervals run always uses them. */
    forced: boolean;
    /** Today's plan run brings its own intervals. */
    planHas: boolean;
    onChange: (on: boolean) => void;
    settings: RunWalkSettings | undefined;
    onSave: (settings: RunWalkSettings) => void;
    voiceOn: boolean;
    onVoiceChange: (on: boolean) => void;
  };
  onPlanRoute?: () => void;
  onSavedRoutes?: () => void;
  chosenRoute?: { name: string; distanceLabel: string } | null;
  onClearRoute?: () => void;
}

const GOAL_FOOTERS: Record<RunGoal['kind'], string> = {
  free: 'No target. Run as far and as long as you like.',
  distance: 'A progress bar fills as you go, and you are told when you reach it. The run keeps recording after.',
  time: 'A progress bar fills with time, and you are told when it is up. The run keeps recording after.',
  pace: 'Your pace turns green, amber or red against this target, with spoken alerts if you drift.',
};

export default function RunSetupDrawer({ visible, onClose, units, goal, onGoalChange, runType, intervals, onPlanRoute, onSavedRoutes, chosenRoute, onClearRoute }: Props) {
  const update = (changes: Partial<RunGoal>) => onGoalChange({ ...goal, ...changes });
  const kindIndex = Math.max(0, GOAL_KINDS.findIndex((k) => k.kind === goal.kind));
  const unitWord = units === 'metric' ? 'km' : 'mi';
  const typeIndex = Math.max(0, runType.options.findIndex((o) => o.value === runType.value));
  const [draft, setDraft] = useState<RunWalkSettings>(intervals.settings ?? DEFAULT_RUN_WALK);
  const [custom, setCustom] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const saved = intervals.settings ?? DEFAULT_RUN_WALK;
    setDraft(saved);
    setCustom(presetIndex(saved) < 0);
    // Only when it opens: a save while it's open must not undo edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const updateIntervals = (changes: Partial<RunWalkSettings>) => {
    const next = { ...draft, ...changes };
    setDraft(next);
    intervals.onSave(next);
  };
  const intervalsShown = intervals.forced || intervals.on;
  const intervalFooter = intervals.planHas
    ? "Today's plan run has its own intervals, so those are used for it."
    : intervals.forced
      ? 'An Intervals run always uses these.'
      : 'Alternate running and walking, by time or distance.';
  return (
    <Drawer visible={visible} onClose={onClose} title="Modify" onDone={onClose} doneTestID="run-setup-done" expand>
      <GroupedSection title="Run type" footer="Walk switches to a walk. Intervals turns the intervals below on. The rest are saved with the run.">
        <MenuRow
          label="Type"
          options={runType.options.map((o) => ({ title: o.label }))}
          selectedIndex={typeIndex}
          onSelect={(i) => runType.onChange(runType.options[i].value)}
          testID="run-setup-type"
        />
      </GroupedSection>

      <GroupedSection title="Goal" footer={`${GOAL_FOOTERS[goal.kind]}${goal.kind === 'free' ? '' : ' Tap the number to type it.'}`}>
        <MenuRow
          label="Goal"
          options={GOAL_KINDS.map((k) => ({ title: k.title }))}
          selectedIndex={kindIndex}
          onSelect={(i) => update({ kind: GOAL_KINDS[i].kind })}
          testID="run-setup-goal-kind"
        />
        {goal.kind === 'distance' ? (
          <SliderRow
            label="Distance"
            valueText={distanceLabel(goal.distance * perUnit(units), units)}
            value={Math.min(goal.distance, GOAL_LIMITS.distance.max[units])}
            minimumValue={GOAL_LIMITS.distance.min}
            maximumValue={GOAL_LIMITS.distance.max[units]}
            step={GOAL_LIMITS.distance.step}
            onValueChange={(distance) => update({ distance })}
            typed={{ onCommit: (raw) => { const v = parseGoalInput('distance', raw, units); if (v !== null) update({ distance: v }); }, testID: 'run-setup-distance-input' }}
          />
        ) : null}
        {goal.kind === 'time' ? (
          <SliderRow
            label="Time"
            valueText={`${goal.minutes} min`}
            value={Math.min(goal.minutes, GOAL_LIMITS.minutes.max)}
            minimumValue={GOAL_LIMITS.minutes.min}
            maximumValue={GOAL_LIMITS.minutes.max}
            step={GOAL_LIMITS.minutes.step}
            onValueChange={(minutes) => update({ minutes: Math.round(minutes) })}
            typed={{ onCommit: (raw) => { const v = parseGoalInput('time', raw, units); if (v !== null) update({ minutes: v }); }, keyboardType: 'number-pad', testID: 'run-setup-time-input' }}
          />
        ) : null}
        {goal.kind === 'pace' ? (
          <SliderRow
            label={`Pace per ${unitWord}`}
            valueText={paceText(goal.paceSeconds, units)}
            value={Math.min(Math.max(goal.paceSeconds, GOAL_LIMITS.pace.min), GOAL_LIMITS.pace.max)}
            minimumValue={GOAL_LIMITS.pace.min}
            maximumValue={GOAL_LIMITS.pace.max}
            step={GOAL_LIMITS.pace.step}
            onValueChange={(paceSeconds) => update({ paceSeconds: Math.round(paceSeconds) })}
            typed={{ onCommit: (raw) => { const v = parseGoalInput('pace', raw, units); if (v !== null) update({ paceSeconds: v }); }, keyboardType: 'numbers-and-punctuation', testID: 'run-setup-pace-input' }}
          />
        ) : null}
      </GroupedSection>

      <GroupedSection title="Intervals" footer={intervalFooter}>
        <SwitchRow
          label="Use intervals"
          value={intervalsShown}
          onValueChange={(on) => { if (!intervals.forced) intervals.onChange(on); }}
          testID="run-setup-intervals"
        />
        {intervalsShown ? (
          <SwitchRow
            label="Spoken callouts"
            subtitle="Same setting as voice cues in Run Settings"
            value={intervals.voiceOn}
            onValueChange={intervals.onVoiceChange}
            testID="run-setup-voice"
          />
        ) : null}
      </GroupedSection>

      {intervalsShown ? (
        <IntervalSections draft={draft} custom={custom} setCustom={setCustom} update={updateIntervals} units={units} />
      ) : null}

      {onPlanRoute ? (
        <GroupedSection title="Routes" footer="Plan a loop or a route on the map. Loops and saved routes are part of Zeal Pro.">
          {chosenRoute ? (
            <ListRow icon="flag" label={chosenRoute.name} subtitle={`${chosenRoute.distanceLabel} · turn by turn on your next run`} value="Remove" onPress={() => onClearRoute?.()} testID="run-setup-chosen-route" />
          ) : null}
          <ListRow icon="compass" label="Plan a route" chevron onPress={onPlanRoute} testID="run-setup-plan-route" />
          {onSavedRoutes ? (
            <ListRow icon="bookmark" label="Saved routes" chevron onPress={onSavedRoutes} testID="run-setup-saved-routes" />
          ) : null}
        </GroupedSection>
      ) : null}
    </Drawer>
  );
}
