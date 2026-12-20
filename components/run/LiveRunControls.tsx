import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import MapGlassButton from '@/components/run/MapGlassButton';
import PopupCard from '@/components/ui/PopupCard';
import { GroupedSection, SwitchRow } from '@/components/drawers/GroupedList';
import VoiceDrawer from '@/components/drawers/VoiceDrawer';
import { useZealTheme } from '@/context/AppContext';
import { TOUCH_MIN, circle, duration, space } from '@/theme';
import type { AppIconName } from '@/constants/iconMap';

interface Props {
  voiceOn: boolean;
  onToggleVoice: () => void;
  /** Off while paused: the sleep screen is only for a run that is recording. */
  canSleep: boolean;
  onSleep: () => void;
  /** Opens the run's own settings: intervals, goal, voice. */
  onAdjust?: () => void;
  /** On the map the buttons stack; in the treadmill status line they sit in a row. */
  inline?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Smaller than a full button; the hit slop makes up the rest of the touch target. */
const SIZE = 40;
const SLOP = (TOUCH_MIN - SIZE) / 2;

/** The live run's two small buttons, voice and sleep screen, each with its pop-up. */
export default function LiveRunControls({ voiceOn, onToggleVoice, canSleep, onSleep, onAdjust, inline = false, style }: Props) {
  const { colors, accent } = useZealTheme();
  const [popup, setPopup] = useState<'voice' | 'sleep' | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const close = () => setPopup(null);

  // iOS drops a new sheet if the pop-up is still leaving, so it opens a beat later.
  const afterPopup = (open: () => void) => {
    close();
    timer.current = setTimeout(open, duration.slow + duration.quick);
  };
  const startSleep = () => afterPopup(onSleep);

  const button = (icon: AppIconName, symbol: string, label: string, testID: string, onPress: () => void) => (
    <MapGlassButton symbol={symbol} onPress={onPress} testID={testID} diameter={SIZE}>
      <TouchableOpacity
        style={[styles.button, circle(SIZE), { backgroundColor: colors.card, borderColor: colors.border }]}
        onPress={onPress}
        hitSlop={SLOP}
        activeOpacity={0.7}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <PlatformIcon name={icon} size={16} color={accent} />
      </TouchableOpacity>
    </MapGlassButton>
  );

  return (
    <>
      <View style={[styles.group, inline && styles.row, style]}>
        {button(voiceOn ? 'volume-2' : 'volume-x', voiceOn ? 'speaker.wave.2.fill' : 'speaker.slash.fill', voiceOn ? 'Run voice, on' : 'Run voice, off', 'run-voice-btn', () => setPopup('voice'))}
        {onAdjust ? button('settings', 'gearshape.fill', 'Adjust this run', 'run-adjust-btn', onAdjust) : null}
        {canSleep ? button('moon', 'moon.fill', 'Sleep screen', 'run-sleep-screen-btn', () => setPopup('sleep')) : null}
      </View>

      <PopupCard
        visible={popup === 'voice'}
        onClose={close}
        title="Run voice"
        message="Your run callouts, spoken as you go."
        body={
          <GroupedSection style={styles.flush}>
            <SwitchRow label="Voice" value={voiceOn} onValueChange={onToggleVoice} testID="run-voice-switch" />
          </GroupedSection>
        }
        actions={[{ label: 'Done', onPress: close }]}
        link={{ label: 'Choose callouts', onPress: () => afterPopup(() => setDrawerOpen(true)), testID: 'run-voice-settings' }}
        testID="run-voice-popup"
      />
      <PopupCard
        visible={popup === 'sleep'}
        onClose={close}
        title="Sleep screen"
        message="Big stats on a black screen, with taps blocked. Long-press to wake it."
        actions={[{ label: 'Start sleep screen', onPress: startSleep, testID: 'run-sleep-start' }]}
        link={{ label: 'Not now', onPress: close }}
        testID="run-sleep-popup"
      />
      <VoiceDrawer mode="run" visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: space[2] },
  row: { flexDirection: 'row' },
  flush: { marginBottom: 0 },
  button: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
