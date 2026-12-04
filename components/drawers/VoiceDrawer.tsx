// The Voice drawer for a run or a workout.
import React from 'react';
import Drawer from '@/components/ui/Drawer';
import VoiceSettings, { type VoiceMode } from '@/components/drawers/VoiceSettings';

interface Props {
  mode: VoiceMode;
  visible: boolean;
  onClose: () => void;
}

export default function VoiceDrawer({ mode, visible, onClose }: Props) {
  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      onDone={onClose}
      title={mode === 'run' ? 'Run Voice' : 'Workout Voice'}
      resizable
    >
      <VoiceSettings mode={mode} />
    </Drawer>
  );
}
