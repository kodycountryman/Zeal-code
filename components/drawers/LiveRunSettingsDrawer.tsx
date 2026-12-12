// The gear during a live run: a short list where each row opens its own drawer.
import React from 'react';
import ZealSwitch from '@/components/ZealSwitch';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow, MenuRow } from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { METERS_PER_KM, METERS_PER_MILE, type RunUnits } from '@/types/run';

interface Props {
  visible: boolean;
  onClose: () => void;
  intervalsActive: boolean;
  onOpenIntervals: () => void;
  onOpenVoice: () => void;
  onOpenGoal: () => void;
}

const UNITS: RunUnits[] = ['imperial', 'metric'];

export default function LiveRunSettingsDrawer({ visible, onClose, intervalsActive, onOpenIntervals, onOpenVoice, onOpenGoal }: Props) {
  const { accent } = useZealTheme();
  const run = useRun();
  const prefs = run.preferences;
  const goal = run.liveMetrics.goalMeters ?? null;
  const metric = prefs.units === 'metric';
  const goalText = goal
    ? `${(goal / (metric ? METERS_PER_KM : METERS_PER_MILE)).toFixed(1)} ${metric ? 'km' : 'mi'}`
    : 'None';

  return (
    <Drawer visible={visible} onClose={onClose} onDone={onClose} title="Run Settings" resizable>
      <GroupedSection title="This run">
        <ListRow label="Intervals" value={intervalsActive ? 'On' : 'Off'} chevron onPress={onOpenIntervals} testID="live-settings-intervals" />
        <ListRow label="Goal" value={goalText} chevron onPress={onOpenGoal} testID="live-settings-goal" />
        <ListRow label="Voice" value={prefs.audioCuesEnabled ? 'On' : 'Off'} chevron onPress={onOpenVoice} testID="live-settings-voice" />
      </GroupedSection>
      <GroupedSection title="Tracking">
        <ListRow
          label="Auto-pause"
          trailing={
            <ZealSwitch
              value={prefs.autoPauseEnabled}
              onValueChange={(v) => run.updatePreferences({ autoPauseEnabled: v })}
              trackColor={{ true: accent }}
              accessibilityLabel="Auto-pause"
            />
          }
        />
        <MenuRow
          label="Units"
          options={[{ title: 'Miles' }, { title: 'Kilometers' }]}
          selectedIndex={UNITS.indexOf(prefs.units)}
          onSelect={(i) => run.updatePreferences({ units: UNITS[i] })}
          testID="live-settings-units"
        />
      </GroupedSection>
    </Drawer>
  );
}
