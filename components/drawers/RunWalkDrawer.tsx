// Run/walk intervals for an Intervals run: a preset or your own lengths, and how many rounds.
// Changes are saved when the drawer closes.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { space, text } from '@/theme';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, MenuRow, OptionRow, SliderRow, SwitchRow } from '@/components/drawers/GroupedList';
import {
  DEFAULT_RUN_WALK,
  RUN_WALK_LIMITS,
  RUN_WALK_PRESETS,
  clock,
  distanceLabel,
  perUnit,
  presetIndex,
  presetSteps,
} from '@/services/runWalk';
import type { RunUnits, RunWalkSettings, RunWalkStep } from '@/types/run';

const DEFAULT_ROUNDS = 8;
const MEASURES = [{ title: 'Time' }, { title: 'Distance' }];

interface Props {
  visible: boolean;
  onClose: () => void;
  settings: RunWalkSettings | undefined;
  onSave: (settings: RunWalkSettings) => void;
  units: RunUnits;
  voiceOn: boolean;
  /** Today's plan run brings its own intervals, which win over these. */
  planHasIntervals: boolean;
}

export default function RunWalkDrawer({ visible, onClose, settings, onSave, units, voiceOn, planHasIntervals }: Props) {
  const [draft, setDraft] = useState(settings ?? DEFAULT_RUN_WALK);
  const [custom, setCustom] = useState(false);
  const { colors } = useZealTheme();

  useEffect(() => {
    if (!visible) return;
    const saved = settings ?? DEFAULT_RUN_WALK;
    setDraft(saved);
    setCustom(presetIndex(saved) < 0);
    // Only when it opens: a save or sync while it's open must not undo edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const close = () => {
    if (JSON.stringify(draft) !== JSON.stringify(settings ?? DEFAULT_RUN_WALK)) onSave(draft);
    onClose();
  };
  const update = (changes: Partial<RunWalkSettings>) => setDraft((d) => ({ ...d, ...changes }));
  const selected = custom ? -1 : presetIndex(draft);

  return (
    <Drawer visible={visible} onClose={close} title="Intervals" onDone={close} doneTestID="run-walk-done" expand>
      <GroupedSection
        title="Run and walk"
        footer={planHasIntervals ? "Today's plan run has its own intervals, so those are used for it." : undefined}
      >
        {RUN_WALK_PRESETS.map((p, i) => (
          <OptionRow
            key={`${p.run}-${p.walk}`}
            label={`Run ${clock(p.run)} · Walk ${clock(p.walk)}`}
            selected={selected === i}
            onPress={() => { setCustom(false); update(presetSteps(i)); }}
            testID={`run-walk-preset-${i}`}
          />
        ))}
        <OptionRow label="Custom" selected={selected < 0} onPress={() => setCustom(true)} testID="run-walk-custom" />
      </GroupedSection>

      {selected < 0 ? (
        <>
          <StepSection title="Run" step={draft.run} units={units} onChange={(run) => update({ run })} />
          <StepSection title="Walk" step={draft.walk} units={units} onChange={(walk) => update({ walk })} />
        </>
      ) : null}

      <GroupedSection
        title="Rounds"
        footer={draft.rounds
          ? 'After the last round the run keeps recording until you end it.'
          : 'Repeats until you end the run.'}
      >
        <SwitchRow
          label="Stop after set rounds"
          value={draft.rounds !== null}
          onValueChange={(on) => update({ rounds: on ? DEFAULT_ROUNDS : null })}
          testID="run-walk-rounds-switch"
        />
        {draft.rounds !== null ? (
          <SliderRow
            label="Rounds"
            valueText={String(draft.rounds)}
            value={draft.rounds}
            minimumValue={RUN_WALK_LIMITS.rounds.min}
            maximumValue={RUN_WALK_LIMITS.rounds.max}
            step={RUN_WALK_LIMITS.rounds.step}
            onValueChange={(rounds) => update({ rounds: Math.round(rounds) })}
          />
        ) : null}
      </GroupedSection>

      <Text style={[styles.note, { color: colors.textSecondary }]}>
        {voiceOn ? 'Each switch is spoken.' : 'Voice cues are muted, so switches are not spoken.'} A buzz counts down the last 3 seconds of a timed step.
      </Text>
    </Drawer>
  );
}

function StepSection({ title, step, units, onChange }: {
  title: string;
  step: RunWalkStep;
  units: RunUnits;
  onChange: (step: RunWalkStep) => void;
}) {
  const byTime = step.measure === 'time';
  const limits = byTime ? RUN_WALK_LIMITS.seconds : RUN_WALK_LIMITS[units];
  return (
    <GroupedSection title={title}>
      <MenuRow
        label="Measured in"
        options={MEASURES}
        selectedIndex={byTime ? 0 : 1}
        onSelect={(i) => onChange({ ...step, measure: i === 0 ? 'time' : 'distance' })}
        testID={`run-walk-${title.toLowerCase()}-measure`}
      />
      <SliderRow
        label="Length"
        valueText={byTime ? clock(step.seconds) : distanceLabel(step.meters, units)}
        value={byTime ? step.seconds : step.meters / perUnit(units)}
        minimumValue={limits.min}
        maximumValue={limits.max}
        step={limits.step}
        onValueChange={(v) => onChange(byTime
          ? { ...step, seconds: Math.round(v) }
          : { ...step, meters: Math.round(v * 100) / 100 * perUnit(units) })}
      />
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  note: { ...text.caption, paddingHorizontal: space[4] },
});
