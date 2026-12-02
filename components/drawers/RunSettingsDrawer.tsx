import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ZealSwitch from '@/components/ZealSwitch';
import { Drawer } from '@/components/ui';
import { FieldRow, GroupedSection, ListRow, MenuRow } from '@/components/drawers/GroupedList';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import RunAudioSettingsPage from '@/components/drawers/RunAudioSettingsPage';
import Animated, { FadeInLeft, FadeInRight } from 'react-native-reanimated';
import {
  DEFAULT_RUN_PREFERENCES,
  METERS_PER_MILE,
  METERS_PER_KM,
  type RunUnits,
} from '@/types/run';
import { runTrackingService } from '@/services/runTrackingService';
import { confirm, notice } from '@/services/confirm';
import { duration } from '@/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** Auto-pause sensitivity tiers in m/s. */
const AUTO_PAUSE_TIERS: { label: string; value: number; description: string }[] = [
  { label: 'Strict',   value: 0.45, description: 'Pause when slower than 1.0 mph' },
  { label: 'Balanced', value: 0.67, description: 'Pause when slower than 1.5 mph (default)' },
  { label: 'Relaxed',  value: 1.10, description: 'Pause only when nearly stopped (~2.5 mph)' },
];

const SOURCES = ['outdoor', 'treadmill'] as const;
const UNITS: RunUnits[] = ['imperial', 'metric'];

export default function RunSettingsDrawer({ visible, onClose }: Props) {
  const { accent } = useZealTheme();
  const ctx = useAppContext();
  const run = useRun();
  const prefs = run.preferences;

  // Audio coaching slides in as a page of this sheet rather than a second sheet on top.
  const [page, setPage] = useState<'main' | 'audio'>('main');
  const visited = useRef(false); // no slide on first open
  const [maxHRInput, setMaxHRInput] = useState(
    prefs.maxHeartRateOverride !== null ? String(prefs.maxHeartRateOverride) : ''
  );
  const goalDisplay = useCallback(() => {
    if (!prefs.weeklyMileageGoalMeters) return '';
    const perUnit = prefs.units === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
    return (prefs.weeklyMileageGoalMeters / perUnit).toFixed(1);
  }, [prefs.units, prefs.weeklyMileageGoalMeters]);
  const [weeklyGoalInput, setWeeklyGoalInput] = useState(goalDisplay);
  // Re-show the goal in the new unit after a units change.
  useEffect(() => { setWeeklyGoalInput(goalDisplay()); }, [goalDisplay]);

  // The number pads have no return key, so closing the drawer also saves what was typed.
  const edited = useRef({ maxHR: false, goal: false });

  // ─── Derived ─────────────────────────────────────────────────────────
  const ageEstimate = useMemo(() => {
    if (!ctx.dateOfBirth) return null;
    const [y, m, d] = ctx.dateOfBirth.split('-').map(Number);
    if (!y || !m || !d) return null;
    const birth = new Date(y, m - 1, d);
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const before = now.getMonth() < birth.getMonth() ||
      (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
    if (before) age--;
    return age > 0 && age < 120 ? age : null;
  }, [ctx.dateOfBirth]);

  const estimatedMaxHR = ageEstimate ? 220 - ageEstimate : null;

  // ─── Handlers ─────────────────────────────────────────────────────────
  const handleSaveMaxHR = useCallback(() => {
    edited.current.maxHR = false;
    const trimmed = maxHRInput.trim();
    if (!trimmed) {
      run.updatePreferences({ maxHeartRateOverride: null });
      return;
    }
    const parsed = parseInt(trimmed, 10);
    if (isNaN(parsed) || parsed < 100 || parsed > 230) {
      void notice('Invalid value', 'Max heart rate must be between 100 and 230 bpm.');
      return;
    }
    run.updatePreferences({ maxHeartRateOverride: parsed });
  }, [maxHRInput, run]);

  const handleSaveWeeklyGoal = useCallback(() => {
    edited.current.goal = false;
    const trimmed = weeklyGoalInput.trim();
    if (!trimmed) {
      run.updatePreferences({ weeklyMileageGoalMeters: null });
      return;
    }
    const parsed = parseFloat(trimmed);
    if (isNaN(parsed) || parsed <= 0) {
      void notice('Invalid value', 'Goal must be a positive number.');
      return;
    }
    const meters = parsed * (prefs.units === 'metric' ? METERS_PER_KM : METERS_PER_MILE);
    run.updatePreferences({ weeklyMileageGoalMeters: meters });
  }, [weeklyGoalInput, prefs.units, run]);

  const handleRequestPermissions = useCallback(async () => {
    const fg = await runTrackingService.requestForegroundPermission();
    if (!fg) {
      void notice(
        'Location Required',
        'Location access is required for GPS tracking. Please enable it in your device Settings.',
      );
      return;
    }
    const bg = await runTrackingService.requestBackgroundPermission();
    if (!bg) {
      void notice(
        'Background Tracking',
        'Tracking will work when Zeal+ is open. To continue tracking when the app is backgrounded or screen is locked, enable "Always Allow" location access in Settings.',
      );
    } else {
      void notice('All set', 'Location permissions granted. You\'re ready to run.');
    }
  }, []);

  const handleResetDefaults = useCallback(async () => {
    const ok = await confirm({
      title: 'Reset run preferences?',
      message: 'All run settings will be restored to defaults. Your run history is unaffected.',
      confirmLabel: 'Reset',
      destructive: true,
    });
    if (!ok) return;
    run.updatePreferences(DEFAULT_RUN_PREFERENCES);
    edited.current = { maxHR: false, goal: false };
    setMaxHRInput('');
    setWeeklyGoalInput('');
  }, [run]);

  const handleClose = useCallback(() => {
    if (edited.current.maxHR) handleSaveMaxHR();
    if (edited.current.goal) handleSaveWeeklyGoal();
    setPage('main');
    visited.current = false;
    onClose();
  }, [handleSaveMaxHR, handleSaveWeeklyGoal, onClose]);

  const tierIndex = AUTO_PAUSE_TIERS.findIndex(
    (t) => Math.abs(prefs.autoPauseSpeedThresholdMps - t.value) < 0.05,
  );

  return (
    <Drawer
      visible={visible}
      onClose={handleClose}
      title={page === 'audio' ? 'Audio Coaching' : 'Run Settings'}
      onBack={page === 'audio' ? () => setPage('main') : undefined}
      onDone={page === 'main' ? handleClose : undefined}
      scrollResetKey={page}
      look="native"
      resizable
      hasTextInput
    >
      {page === 'audio' ? (
        <Animated.View key="audio" entering={FadeInRight.duration(duration.normal)}>
          <RunAudioSettingsPage />
        </Animated.View>
      ) : (
      <Animated.View key="main" entering={visited.current ? FadeInLeft.duration(duration.normal) : undefined}>
      {/* Outdoor vs Treadmill is a persisted default, read from prefs.sourceMode when Start fires. */}
      <GroupedSection footer={prefs.sourceMode === 'treadmill' ? 'Indoor mode, no GPS. Adjust speed during your run.' : undefined}>
        <MenuRow
          label="Where"
          options={[{ title: 'Outdoor' }, { title: 'Treadmill' }]}
          selectedIndex={SOURCES.indexOf(prefs.sourceMode)}
          onSelect={(i) => run.updatePreferences({ sourceMode: SOURCES[i] })}
          testID="run-settings-where"
        />
        <MenuRow
          label="Units"
          options={[{ title: 'Miles' }, { title: 'Kilometers' }]}
          selectedIndex={UNITS.indexOf(prefs.units)}
          onSelect={(i) => run.updatePreferences({ units: UNITS[i] })}
          testID="run-settings-units"
        />
      </GroupedSection>

      <GroupedSection title="Auto-pause" footer="Pauses your run when you stop moving.">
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
        {prefs.autoPauseEnabled ? (
          <MenuRow
            label="Sensitivity"
            options={AUTO_PAUSE_TIERS.map((t) => ({ title: t.label, subtitle: t.description }))}
            selectedIndex={tierIndex}
            onSelect={(i) => run.updatePreferences({ autoPauseSpeedThresholdMps: AUTO_PAUSE_TIERS[i].value })}
            testID="run-settings-sensitivity"
          />
        ) : null}
      </GroupedSection>

      <GroupedSection title="During your run">
        <ListRow
          label="Audio coaching"
          value={prefs.audioCuesEnabled ? 'On' : 'Off'}
          chevron
          onPress={() => { visited.current = true; setPage('audio'); }}
        />
        <ListRow
          label="Keep screen awake"
          trailing={
            <ZealSwitch
              value={prefs.keepScreenAwake}
              onValueChange={(v) => run.updatePreferences({ keepScreenAwake: v })}
              trackColor={{ true: accent }}
              accessibilityLabel="Keep screen awake"
            />
          }
        />
      </GroupedSection>

      <GroupedSection title="Privacy" footer="Hides the first and last 200 m of routes on shared maps.">
        <ListRow
          label="Mask route start and end"
          trailing={
            <ZealSwitch
              value={prefs.privacyMaskRouteEdges}
              onValueChange={(v) => run.updatePreferences({ privacyMaskRouteEdges: v })}
              trackColor={{ true: accent }}
              accessibilityLabel="Mask route start and end"
            />
          }
        />
      </GroupedSection>

      <GroupedSection
        title="Heart rate"
        footer={estimatedMaxHR
          ? `From your age (${ageEstimate}), estimated max is ${estimatedMaxHR} bpm. Type a number to override it.`
          : 'Add your date of birth in your profile to estimate this automatically.'}
      >
        <FieldRow
          label="Max heart rate"
          unit="bpm"
          value={maxHRInput}
          onChangeText={(v) => { edited.current.maxHR = true; setMaxHRInput(v); }}
          onBlur={handleSaveMaxHR}
          placeholder={estimatedMaxHR ? String(estimatedMaxHR) : '180'}
          keyboardType="number-pad"
          maxLength={3}
        />
      </GroupedSection>

      <GroupedSection title="Weekly goal" footer="Sets the goal ring on the Mileage tracker.">
        <FieldRow
          label="Distance"
          unit={prefs.units === 'metric' ? 'km' : 'mi'}
          value={weeklyGoalInput}
          onChangeText={(v) => { edited.current.goal = true; setWeeklyGoalInput(v); }}
          onBlur={handleSaveWeeklyGoal}
          placeholder="25"
          keyboardType="decimal-pad"
        />
      </GroupedSection>

      <GroupedSection footer={'Run tracking needs location access. "Always Allow" keeps tracking with the screen locked.'}>
        <ListRow label="Request location access" chevron onPress={handleRequestPermissions} />
      </GroupedSection>

      <GroupedSection>
        <ListRow label="Reset to defaults" destructive onPress={handleResetDefaults} />
      </GroupedSection>

      </Animated.View>
      )}
    </Drawer>
  );
}
