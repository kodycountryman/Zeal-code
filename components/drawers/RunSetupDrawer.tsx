// Run Setup (idle): what this run is aiming for (nothing, a distance, a time or a pace), the
// intervals (their own drawer) and routes. Choices apply to the next run only.
import React from 'react';
import { Drawer } from '@/components/ui';
import { GroupedSection, ListRow, MenuRow, SliderRow } from '@/components/drawers/GroupedList';
import { distanceLabel, perUnit } from '@/services/runWalk';
import { GOAL_KINDS, GOAL_LIMITS, paceText, type RunGoal } from '@/services/runGoal';
import type { RunUnits } from '@/types/run';

interface Props {
  visible: boolean;
  onClose: () => void;
  units: RunUnits;
  goal: RunGoal;
  onGoalChange: (goal: RunGoal) => void;
  /** Short state shown on the Intervals row, e.g. "Run 1:00 · Walk 1:00" or "Off". */
  intervalsValue: string;
  onOpenIntervals: () => void;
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

export default function RunSetupDrawer({ visible, onClose, units, goal, onGoalChange, intervalsValue, onOpenIntervals, onPlanRoute, onSavedRoutes, chosenRoute, onClearRoute }: Props) {
  const update = (changes: Partial<RunGoal>) => onGoalChange({ ...goal, ...changes });
  const kindIndex = Math.max(0, GOAL_KINDS.findIndex((k) => k.kind === goal.kind));
  const unitWord = units === 'metric' ? 'km' : 'mi';
  return (
    <Drawer visible={visible} onClose={onClose} title="Run Setup" onDone={onClose} doneTestID="run-setup-done" expand>
      <GroupedSection title="Goal" footer={GOAL_FOOTERS[goal.kind]}>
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
            value={goal.distance}
            minimumValue={GOAL_LIMITS.distance.min}
            maximumValue={GOAL_LIMITS.distance.max[units]}
            step={GOAL_LIMITS.distance.step}
            onValueChange={(distance) => update({ distance })}
          />
        ) : null}
        {goal.kind === 'time' ? (
          <SliderRow
            label="Time"
            valueText={`${goal.minutes} min`}
            value={goal.minutes}
            minimumValue={GOAL_LIMITS.minutes.min}
            maximumValue={GOAL_LIMITS.minutes.max}
            step={GOAL_LIMITS.minutes.step}
            onValueChange={(minutes) => update({ minutes: Math.round(minutes) })}
          />
        ) : null}
        {goal.kind === 'pace' ? (
          <SliderRow
            label={`Pace per ${unitWord}`}
            valueText={paceText(goal.paceSeconds, units)}
            value={goal.paceSeconds}
            minimumValue={GOAL_LIMITS.pace.min}
            maximumValue={GOAL_LIMITS.pace.max}
            step={GOAL_LIMITS.pace.step}
            onValueChange={(paceSeconds) => update({ paceSeconds: Math.round(paceSeconds) })}
          />
        ) : null}
      </GroupedSection>

      <GroupedSection title="Intervals" footer="Alternate running and walking, by time or distance.">
        <ListRow icon="hourglass" label="Intervals" value={intervalsValue} chevron onPress={onOpenIntervals} testID="run-setup-intervals" />
      </GroupedSection>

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
