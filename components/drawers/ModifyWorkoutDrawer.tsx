import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
} from 'react-native';
import { drawerNative } from '@/theme/drawer';
import ZealSwitch from '@/components/ZealSwitch';
import { showProGate, PRO_STYLES_SET } from '@/services/proGate';
import { goalHasFinish, goalShapesStyle } from '@/services/goalRules';
import { recommendTodaysSplit, todaysSplit } from '@/utils/training';
import { matchSlot, mySplitChoices, splitMuscles, toSplitChoice } from '@/services/splitCycle';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useZealTheme, useAppContext, type WorkoutOverride, type LastModifyState } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { WORKOUT_STYLE_COLORS, WHITE, BRAND_ORANGE } from '@/theme/color';
import {
  getStyleConfig,
  getDurationSteps,
  clampDurationToStyle,
  showRestSlider,
  MUSCLE_CHIPS,
  slotTitle,
} from '@/services/workoutConfig';
import CustomSlider from '@/components/CustomSlider';
import { choiceEquipment, currentChoice, gymChoices, ownedCount } from '@/services/gyms';
import { Drawer } from '@/components/ui';
import { GroupedSection, ListRow, OptionRow, MenuRow } from '@/components/drawers/GroupedList';
import { FONT, IOS_TEXT } from '@/theme/type';
import { usePartnerStore } from '@/services/partners';

const WORKOUT_STYLES = [
  'Strength', 'Bodybuilding', 'CrossFit', 'Hyrox',
  'HIIT', 'Mobility', 'Pilates', 'Low-Impact', 'Hybrid',
];

interface Props {
  visible: boolean;
  onClose: () => void;
  onWorkoutChanged: (style: string, split: string, duration: number, muscles: string[], rest: number) => void;
  /** The workout on screen: the drawer opens on its style and split. */
  today?: { style: string; split: string };
}

export default function ModifyWorkoutDrawer({ visible, onClose, onWorkoutChanged, today }: Props) {
  const { colors } = useZealTheme();
  const ctx = useAppContext();
  const { hasPro, openPaywall } = useSubscription();
  const { workoutHistory } = useWorkoutTracking();
  // The split you follow, when changed here. Saved with Done, like the rest.
  const [newMySplit, setNewMySplit] = useState<string | null>(null);
  useEffect(() => { if (visible) setNewMySplit(null); }, [visible]);

  // ── Core workout settings ────────────────────────────────────────
  const [localStyle, setLocalStyle] = useState(ctx.workoutStyle);
  const [localSplit, setLocalSplit] = useState<string>('Auto');
  const [localDuration, setLocalDuration] = useState(ctx.targetDuration);
  const [localRest, setLocalRest] = useState(ctx.restBetweenSets);
  const [selectedMuscles, setSelectedMuscles] = useState<string[]>([]);
  const [musclesAutoFrom, setMusclesAutoFrom] = useState('');
  const [gymPreset, setGymPreset] = useState('');

  // ── Added components ─────────────────────────────────────────────
  const [localWarmUp, setLocalWarmUp] = useState(ctx.warmUp);
  const [localCoolDown, setLocalCoolDown] = useState(ctx.coolDown);
  const [localRecovery, setLocalRecovery] = useState(ctx.recovery);
  const [localCardio, setLocalCardio] = useState(ctx.addCardio);
  const [localFinish, setLocalFinish] = useState(ctx.goalFinish);
  const [localCoreFinisher, setLocalCoreFinisher] = useState(ctx.coreFinisher);

  // Muscles is a multi-select, so it opens as a second page inside the same sheet.
  const [page, setPage] = useState<'main' | 'muscles'>('main');
  const partnerOn = usePartnerStore((st) => st.on);
  const setPartnerOn = usePartnerStore((st) => st.setOn);

  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const todayRef = useRef(today);
  todayRef.current = today;

  // The add-on switches and equipment live in the saved profile. saveState()
  // reads the values of the render it was created in, so Apply bumps this and
  // the save runs once the new values have rendered.
  const [saveRequest, setSaveRequest] = useState(0);
  useEffect(() => {
    if (saveRequest > 0) ctxRef.current.saveState();
  }, [saveRequest]);

  /** The gym choice on opening. Equipment is only changed if another one is picked. */
  const openedGym = useRef('');
  const detectGymPreset = useCallback((c: typeof ctx): string => {
    const choice = currentChoice(c.selectedEquipment, c.savedGyms);
    openedGym.current = choice;
    return choice;
  }, []);

  const config = useMemo(() => getStyleConfig(localStyle), [localStyle]);
  const durationSteps = useMemo(() => getDurationSteps(localStyle), [localStyle]);
  const musclesOverrideSplit = selectedMuscles.length > 0 && localSplit === '';

  useEffect(() => {
    if (visible) {
      const c = ctxRef.current;
      const lm = c.lastModifyState;
      const now = todayRef.current;
      // Saved choices apply only while they still describe the workout on screen
      // ("Auto" does: the engine picks the day).
      const saved = lm?.split;
      const savedFits = saved !== undefined && (!now || (lm?.style === now.style
        && (saved.toLowerCase() === 'auto' || matchSlot(now.style, now.split) === matchSlot(now.style, saved))));
      if (lm && savedFits) {
        setLocalStyle(lm.style);
        setLocalSplit(saved);
        setLocalDuration(lm.duration);
        setLocalRest(lm.rest);
        setSelectedMuscles(lm.muscles);
        setMusclesAutoFrom('');
        setGymPreset(detectGymPreset(c));
      } else {
        const style = now?.style ?? c.workoutStyle;
        setLocalStyle(style);
        setLocalDuration(clampDurationToStyle(lm?.duration ?? c.targetDuration, style));
        setLocalRest(lm?.rest ?? c.restBetweenSets);
        const cfg = getStyleConfig(style);
        const validSplit = matchSlot(style, now?.split)
          ?? matchSlot(style, toSplitChoice(style, c.trainingSplit))
          ?? matchSlot(style, 'Auto')
          ?? cfg.slot_options[0]
          ?? 'Auto';
        setLocalSplit(validSplit);
        const names = splitMuscles(style, validSplit);
        setSelectedMuscles(names);
        setMusclesAutoFrom(names.length > 0 ? validSplit : '');
        setGymPreset(detectGymPreset(c));
      }
      // Always restore component toggles from live ctx
      setLocalWarmUp(c.warmUp);
      setLocalCoolDown(c.coolDown);
      setLocalRecovery(c.recovery);
      setLocalCardio(c.addCardio);
      setLocalFinish(c.goalFinish);
      setLocalCoreFinisher(c.coreFinisher);
      setPage('main');
    }
  }, [visible]);

  const styleAccent = WORKOUT_STYLE_COLORS[localStyle] ?? BRAND_ORANGE;

  const handleStyleSelect = useCallback((s: string) => {
    if (!hasPro && PRO_STYLES_SET.has(s)) { showProGate('workoutStyle', openPaywall, s); return; }
    const cfg = getStyleConfig(s);
    setLocalStyle(s);
    // Today stays on the split you follow, at its next day. A plan sets its own days.
    const mine = ctx.activePlan ? 'Auto' : toSplitChoice(s, newMySplit ?? ctx.trainingSplit);
    const next = mine === 'Auto' ? mine : todaysSplit(mine, s, ctx.muscleReadiness, workoutHistory);
    const day = matchSlot(s, next) ?? cfg.slot_options[0] ?? 'Auto';
    setLocalSplit(day);
    const names = splitMuscles(s, day);
    setSelectedMuscles(names);
    setMusclesAutoFrom(names.length > 0 ? day : '');
    // Keep the user's chosen duration (today's modify state), only clamped
    // to the new style's valid range — don't reset to the settings default.
    setLocalDuration(prev => clampDurationToStyle(prev, s));
  }, [hasPro, openPaywall, newMySplit, ctx.activePlan, ctx.trainingSplit, ctx.muscleReadiness, workoutHistory]);

  const handleSlotSelect = useCallback((sp: string) => {
    setLocalSplit(sp);
    // Format slots (WOD style, session type) are orthogonal to muscle
    // targeting — changing the format must not clear the user's chips.
    if (getStyleConfig(localStyle).slot_is_format) return;
    const names = splitMuscles(localStyle, sp);
    setSelectedMuscles(names);
    setMusclesAutoFrom(names.length > 0 ? sp : '');
  }, [localStyle]);

  const handleMuscleToggle = useCallback((muscle: string) => {
    // For muscle-split styles, picking muscles replaces the split. For
    // format styles (CrossFit WOD style, Hyrox format, Mobility/Pilates
    // session type) the slot is orthogonal to targeting and must survive.
    if (!getStyleConfig(localStyle).slot_is_format) {
      setLocalSplit('');
    }
    setMusclesAutoFrom('');
    setSelectedMuscles(prev =>
      prev.includes(muscle) ? prev.filter(m => m !== muscle) : [...prev, muscle]
    );
  }, [localStyle]);

  const handleClearMuscles = useCallback(() => {
    setMusclesAutoFrom('');
    setSelectedMuscles([]);
  }, []);

  const handleDurationChange = useCallback((v: number) => {
    const closest = durationSteps.reduce((prev, curr) =>
      Math.abs(curr - v) < Math.abs(prev - v) ? curr : prev
    );
    setLocalDuration(closest);
  }, [durationSteps]);

  const handleApply = useCallback(() => {
    const effectiveSplit = localSplit === '' ? (config.slot_options[0] ?? 'Full Body') : localSplit;
    const c = ctxRef.current;

    if (gymPreset !== openedGym.current) {
      c.setSelectedEquipment(choiceEquipment(gymPreset, c.savedGyms, c.selectedEquipment));
    }

    // Apply component toggles
    c.setWarmUp(localWarmUp);
    c.setCoolDown(localCoolDown);
    c.setRecovery(localRecovery);
    c.setAddCardio(localCardio);
    c.setGoalFinish(localFinish);
    c.setCoreFinisher(localCoreFinisher);
    if (newMySplit) c.setTrainingSplit(newMySplit);
    setSaveRequest(n => n + 1);

    const lmState: LastModifyState = {
      style: localStyle, split: effectiveSplit, duration: localDuration,
      rest: localRest, muscles: selectedMuscles, gymPreset,
    };
    c.saveLastModifyState(lmState);

    const override: WorkoutOverride = {
      style: localStyle, split: effectiveSplit, duration: localDuration,
      rest: localRest, muscles: selectedMuscles, setDate: '',
    };
    c.applyWorkoutOverride(override);
    onWorkoutChanged(localStyle, effectiveSplit, localDuration, selectedMuscles, localRest);
    onClose();
  }, [localStyle, localSplit, localDuration, localRest, selectedMuscles, gymPreset,
      localWarmUp, localCoolDown, localRecovery, localCardio, localFinish, localCoreFinisher,
      config, newMySplit, onWorkoutChanged, onClose]);

  const durationMin = config.duration_min;
  const durationMax = config.duration_max;

  const componentsAddedMin = (localWarmUp ? 5 : 0) + (localCoolDown ? 5 : 0) + (localRecovery ? 10 : 0) + (localCardio ? 20 : 0);

  const musclesSummary = selectedMuscles.length > 0
    ? selectedMuscles.slice(0, 2).join(', ') + (selectedMuscles.length > 2 ? ` +${selectedMuscles.length - 2}` : '')
    : 'None';

  const mySplit = newMySplit ?? toSplitChoice(localStyle, ctx.trainingSplit);
  const mySplits = ctx.activePlan ? [] : mySplitChoices(localStyle);
  const splitLabel = config.slot_is_format ? slotTitle(config.slot_label) : "Today's split";
  const restWord = localRest <= 0.3 ? 'Shorter' : localRest <= 0.55 ? 'Standard' : localRest <= 0.8 ? 'Longer' : 'Max';
  const autoRec = localSplit === 'Auto' && /^(Strength|Bodybuilding)$/.test(localStyle) && !musclesOverrideSplit
    ? recommendTodaysSplit(ctx.muscleReadiness)
    : null;

  // A day picked here is for today; say what tomorrow goes back to.
  const splitNote = config.slot_is_format || localSplit === 'Seated Circuit' ? undefined
    : ctx.activePlan ? 'The split and muscles you pick are for today. Your plan carries on tomorrow.'
      : `The split and muscles you pick are for today. After that, your ${mySplit} split carries on.`;

  const addOns = [
    { label: 'Warm-up', detail: '+5 min', val: localWarmUp, set: setLocalWarmUp },
    { label: 'Cool-down', detail: '+5 min', val: localCoolDown, set: setLocalCoolDown },
    { label: 'Recovery', detail: '+10 min', val: localRecovery, set: setLocalRecovery },
    // The full block replaces the short finish, so only one of them is offered at a time.
    ...(goalHasFinish(ctx.workoutGoal) && goalShapesStyle(localStyle) && !localCardio
      ? [{ label: 'Short cardio finish', detail: '5 to 10 min, inside your time', val: localFinish, set: setLocalFinish }] : []),
    { label: 'Cardio finisher', detail: '20 min', val: localCardio, set: setLocalCardio },
    { label: 'Core finisher', detail: 'Short core block', val: localCoreFinisher, set: setLocalCoreFinisher },
  ];

  const equipmentOptions = gymChoices(ctx.selectedEquipment, ctx.savedGyms).map((choice) => {
    const gym = ctx.savedGyms.find(g => g.id === choice.id);
    const count = gym ? ownedCount(gym.equipment) : 0;
    return { id: choice.id, title: choice.name, ...(gym ? { subtitle: `${count} item${count !== 1 ? 's' : ''}` } : {}) };
  });
  const equipmentIndex = equipmentOptions.findIndex(o => o.id === gymPreset);

  return (
    <>
    <Drawer
      visible={visible}
      onClose={onClose}
      title={page === 'main' ? 'Change Workout' : 'Muscles'}
      onBack={page === 'main' ? undefined : () => setPage('main')}
      onDone={page === 'main' ? handleApply : () => setPage('main')}
      doneTestID={page === 'main' ? 'modify-apply' : 'modify-muscles-done'}
      scrollResetKey={page}
      stackBehavior="push"
      snapPoints={['90%']}
      resizable
    >
      {page === 'muscles' ? (
        <>
          <GroupedSection footer={config.slot_is_format ? undefined : 'Picking muscles replaces the split.'}>
            {MUSCLE_CHIPS.map(({ display }) => (
              <OptionRow
                key={display}
                label={display}
                selected={selectedMuscles.includes(display)}
                onPress={() => handleMuscleToggle(display)}
              />
            ))}
          </GroupedSection>
          {selectedMuscles.length > 0 ? (
            <GroupedSection>
              <ListRow label="Clear selection" onPress={handleClearMuscles} destructive />
            </GroupedSection>
          ) : null}
        </>
      ) : (
        <>
        <GroupedSection
          title="Workout"
          footer={
            localStyle === 'Hyrox' && /simulation/i.test(localSplit)
              ? "Simulations follow the real race format, so the time slider doesn't change them."
              : autoRec
                ? `Recommended today: ${autoRec.split}. ${autoRec.reason}.`
                : splitNote
          }
        >
          <View style={styles.sliderRow}>
            <View style={styles.sliderHead}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>Duration</Text>
              <Text style={[styles.rowValue, { color: colors.textSecondary }]}>{localDuration} min</Text>
            </View>
            <CustomSlider
              value={localDuration}
              minimumValue={durationMin}
              maximumValue={durationMax}
              step={1}
              onValueChange={handleDurationChange}
              minimumTrackColor={styleAccent}
              maximumTrackColor={colors.border}
              thumbColor={styleAccent}
              style={styles.slider}
            />
          </View>

          <MenuRow
            label="Style"
            options={WORKOUT_STYLES.map(st => ({ title: st, subtitle: !hasPro && PRO_STYLES_SET.has(st) ? 'Pro' : undefined }))}
            selectedIndex={WORKOUT_STYLES.indexOf(localStyle)}
            onSelect={(i) => handleStyleSelect(WORKOUT_STYLES[i])}
            testID="modify-style"
          />

          <MenuRow
            label={splitLabel}
            placeholder="Custom"
            options={config.slot_options.map(sp => ({ title: sp }))}
            selectedIndex={musclesOverrideSplit ? -1 : config.slot_options.indexOf(localSplit)}
            onSelect={(i) => handleSlotSelect(config.slot_options[i])}
            testID="modify-split"
          />

          {mySplits.length > 0 ? (
            <MenuRow
              label="My split"
              options={mySplits.map(title => ({ title }))}
              selectedIndex={mySplits.indexOf(mySplit)}
              onSelect={(i) => {
                setNewMySplit(mySplits[i]);
                // Today follows to that split's next day.
                handleSlotSelect(todaysSplit(mySplits[i], localStyle, ctx.muscleReadiness, workoutHistory));
              }}
              testID="modify-my-split"
            />
          ) : null}

          {showRestSlider(localStyle, localSplit) ? (
            <View style={styles.sliderRow}>
              <View style={styles.sliderHead}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>Rest between sets</Text>
                <Text style={[styles.rowValue, { color: colors.textSecondary }]}>{restWord}</Text>
              </View>
              <CustomSlider
                value={localRest}
                minimumValue={0.25}
                maximumValue={1}
                step={0.25}
                onValueChange={setLocalRest}
                minimumTrackColor={styleAccent}
                maximumTrackColor={colors.border}
                thumbColor={styleAccent}
                style={styles.slider}
              />
            </View>
          ) : null}
        </GroupedSection>

        <GroupedSection title="Focus">
          {config.show_specific_muscles ? (
            <ListRow label="Muscles" value={musclesSummary} chevron onPress={() => setPage('muscles')} testID="modify-muscles" />
          ) : null}

          <MenuRow
            label="Equipment"
            placeholder="Commercial gym"
            options={equipmentOptions}
            selectedIndex={equipmentIndex}
            onSelect={(i) => setGymPreset(equipmentOptions[i].id)}
            testID="modify-equipment"
          />
        </GroupedSection>

        <GroupedSection
          title="Add-ons"
          footer={componentsAddedMin > 0 ? `+${componentsAddedMin} min added to your workout length.` : undefined}
        >
          {addOns.map(item => (
            <ListRow
              key={item.label}
              label={item.label}
              onPress={() => item.set(v => !v)}
              trailing={
                <>
                  <Text style={[styles.rowDetail, { color: colors.textSecondary }]}>{item.detail}</Text>
                  <ZealSwitch
                    value={item.val}
                    onValueChange={v => item.set(v)}
                    trackColor={{ false: colors.border, true: `${styleAccent}99` }}
                    thumbColor={WHITE}
                    ios_backgroundColor={colors.border}
                  />
                </>
              }
            />
          ))}
        </GroupedSection>

        <GroupedSection title="Partner" footer="Adds a second rest timer for the person you're training with.">
          <ListRow
            label="Training with a partner"
            trailing={
              <ZealSwitch
                value={partnerOn}
                onValueChange={setPartnerOn}
                trackColor={{ false: colors.border, true: `${styleAccent}99` }}
                thumbColor={WHITE}
                ios_backgroundColor={colors.border}
                testID="modify-partner"
              />
            }
          />
        </GroupedSection>
        </>
      )}
    </Drawer>
    </>
  );
}

const styles = StyleSheet.create({
  rowLabel: { ...IOS_TEXT.body, ...FONT.regular },
  rowValue: { ...IOS_TEXT.body, ...FONT.regular },
  rowDetail: { ...IOS_TEXT.footnote, ...FONT.regular, marginRight: 12 },
  sliderRow: { paddingHorizontal: drawerNative.rowPaddingH, paddingTop: 12, paddingBottom: 6 },
  sliderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  slider: { marginTop: 4 },
});
