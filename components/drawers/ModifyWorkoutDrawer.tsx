import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
} from 'react-native';
import { drawerNative } from '@/theme/drawer';
import ZealSwitch from '@/components/ZealSwitch';
import { showProGate, PRO_STYLES_SET } from '@/services/proGate';
import { recommendTodaysSplit } from '@/utils/training';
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
import { SPLIT_TO_MUSCLES } from '@/services/engineConstants';
import CustomSlider from '@/components/CustomSlider';
import { ALL_EQUIPMENT_IDS } from '@/mocks/equipmentData';
import { Drawer } from '@/components/ui';
import { GroupedSection, ListRow, OptionRow, MenuRow } from '@/components/drawers/GroupedList';
import { FONT, IOS_TEXT } from '@/theme/type';
import PartnerDrawer from '@/components/drawers/PartnerDrawer';
import { usePartnerStore, type Partner } from '@/services/partners';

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

/** The style's own option for a saved or generated split name ("Push Day" is "Push"). */
function matchSlot(style: string, split: string | undefined): string | undefined {
  const plain = (v: string) => v.trim().toLowerCase().replace(/ day$/, '');
  return split ? getStyleConfig(style).slot_options.find(o => plain(o) === plain(split)) : undefined;
}

export default function ModifyWorkoutDrawer({ visible, onClose, onWorkoutChanged, today }: Props) {
  const { colors } = useZealTheme();
  const ctx = useAppContext();
  const { hasPro, openPaywall } = useSubscription();

  // ── Core workout settings ────────────────────────────────────────
  const [localStyle, setLocalStyle] = useState(ctx.workoutStyle);
  const [localSplit, setLocalSplit] = useState<string>('Auto');
  const [localDuration, setLocalDuration] = useState(ctx.targetDuration);
  const [localRest, setLocalRest] = useState(ctx.restBetweenSets);
  const [selectedMuscles, setSelectedMuscles] = useState<string[]>([]);
  const [musclesAutoFrom, setMusclesAutoFrom] = useState('');
  const [gymPreset, setGymPreset] = useState<'commercial' | 'no_equipment' | string>('commercial');

  // ── Added components ─────────────────────────────────────────────
  const [localWarmUp, setLocalWarmUp] = useState(ctx.warmUp);
  const [localCoolDown, setLocalCoolDown] = useState(ctx.coolDown);
  const [localRecovery, setLocalRecovery] = useState(ctx.recovery);
  const [localCardio, setLocalCardio] = useState(ctx.addCardio);
  const [localCoreFinisher, setLocalCoreFinisher] = useState(ctx.coreFinisher);

  // Muscles is a multi-select, so it opens as a second page inside the same sheet.
  const [page, setPage] = useState<'main' | 'muscles'>('main');
  const partners = usePartnerStore((st) => st.partners);
  const activePartnerId = usePartnerStore((st) => st.activeId);
  const setActivePartner = usePartnerStore((st) => st.setActive);
  const [partnerSheet, setPartnerSheet] = useState<{ open: boolean; editing: Partner | null }>({ open: false, editing: null });
  const activePartner = partners.find(pt => pt.id === activePartnerId) ?? null;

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

  const detectGymPreset = useCallback((c: typeof ctx): 'commercial' | 'no_equipment' | string => {
    const equip = c.selectedEquipment;
    const selectedCount = Object.values(equip).filter(v => v > 0).length;
    const totalCount = ALL_EQUIPMENT_IDS.length;
    if (selectedCount === 0) return 'no_equipment';
    if (selectedCount === totalCount) return 'commercial';
    for (const gym of c.savedGyms) {
      const gymKeys = Object.keys(gym.equipment).filter(k => gym.equipment[k] > 0);
      const equipKeys = Object.keys(equip).filter(k => equip[k] > 0);
      if (gymKeys.length === equipKeys.length && gymKeys.every(k => equip[k] > 0)) return gym.id;
    }
    return 'commercial';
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
      const savedFits = !!lm && (!now || (lm.style === now.style
        && (lm.split.toLowerCase() === 'auto' || matchSlot(now.style, now.split) === matchSlot(now.style, lm.split))));
      if (lm && savedFits) {
        setLocalStyle(lm.style);
        setLocalSplit(lm.split);
        setLocalDuration(lm.duration);
        setLocalRest(lm.rest);
        setSelectedMuscles(lm.muscles);
        setMusclesAutoFrom('');
        setGymPreset(lm.gymPreset ?? detectGymPreset(c));
      } else {
        const style = now?.style ?? c.workoutStyle;
        setLocalStyle(style);
        setLocalDuration(clampDurationToStyle(lm?.duration ?? c.targetDuration, style));
        setLocalRest(lm?.rest ?? c.restBetweenSets);
        const cfg = getStyleConfig(style);
        const validSplit = matchSlot(style, now?.split)
          ?? matchSlot(style, c.trainingSplit)
          ?? matchSlot(style, 'Auto')
          ?? cfg.slot_options[0]
          ?? 'Auto';
        setLocalSplit(validSplit);
        const autoMuscles = cfg.slot_is_format ? [] : (SPLIT_TO_MUSCLES[validSplit] ?? []);
        if (autoMuscles.length > 0) {
          const names = MUSCLE_CHIPS
            .filter(chip => chip.enums.some(e => autoMuscles.includes(e)))
            .map(chip => chip.display);
          setSelectedMuscles(names);
          setMusclesAutoFrom(validSplit);
        } else {
          setSelectedMuscles([]);
          setMusclesAutoFrom('');
        }
        setGymPreset(lm?.gymPreset ?? detectGymPreset(c));
      }
      // Always restore component toggles from live ctx
      setLocalWarmUp(c.warmUp);
      setLocalCoolDown(c.coolDown);
      setLocalRecovery(c.recovery);
      setLocalCardio(c.addCardio);
      setLocalCoreFinisher(c.coreFinisher);
      setPage('main');
    }
  }, [visible]);

  const styleAccent = WORKOUT_STYLE_COLORS[localStyle] ?? BRAND_ORANGE;

  const handleStyleSelect = useCallback((s: string) => {
    if (!hasPro && PRO_STYLES_SET.has(s)) { showProGate('workoutStyle', openPaywall); return; }
    const cfg = getStyleConfig(s);
    setLocalStyle(s);
    setLocalSplit(cfg.slot_options[0] ?? 'Auto');
    setSelectedMuscles([]);
    setMusclesAutoFrom('');
    // Keep the user's chosen duration (today's modify state), only clamped
    // to the new style's valid range — don't reset to the settings default.
    setLocalDuration(prev => clampDurationToStyle(prev, s));
  }, [hasPro, openPaywall]);

  const handleSlotSelect = useCallback((sp: string) => {
    setLocalSplit(sp);
    // Format slots (WOD style, session type) are orthogonal to muscle
    // targeting — changing the format must not clear the user's chips.
    if (getStyleConfig(localStyle).slot_is_format) return;
    const muscles = SPLIT_TO_MUSCLES[sp] ?? [];
    if (muscles.length > 0) {
      const names = MUSCLE_CHIPS
        .filter(chip => chip.enums.some(e => muscles.includes(e)))
        .map(chip => chip.display);
      setSelectedMuscles(names);
      setMusclesAutoFrom(sp);
    } else {
      setSelectedMuscles([]);
      setMusclesAutoFrom('');
    }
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

    if (gymPreset === 'no_equipment') {
      const none: Record<string, number> = {};
      ALL_EQUIPMENT_IDS.forEach(id => { none[id] = 0; });
      c.setSelectedEquipment(none);
    } else if (gymPreset === 'commercial') {
      const all: Record<string, number> = {};
      ALL_EQUIPMENT_IDS.forEach(id => { all[id] = 1; });
      c.setSelectedEquipment(all);
    } else {
      const gym = c.savedGyms.find(g => g.id === gymPreset);
      if (gym) {
        c.setSelectedEquipment({ ...gym.equipment });
      } else {
        const all: Record<string, number> = {};
        ALL_EQUIPMENT_IDS.forEach(id => { all[id] = 1; });
        c.setSelectedEquipment(all);
      }
    }

    // Apply component toggles
    c.setWarmUp(localWarmUp);
    c.setCoolDown(localCoolDown);
    c.setRecovery(localRecovery);
    c.setAddCardio(localCardio);
    c.setCoreFinisher(localCoreFinisher);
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
      localWarmUp, localCoolDown, localRecovery, localCardio, localCoreFinisher,
      config, onWorkoutChanged, onClose]);

  const durationMin = config.duration_min;
  const durationMax = config.duration_max;

  const componentsAddedMin = (localWarmUp ? 5 : 0) + (localCoolDown ? 5 : 0) + (localRecovery ? 10 : 0) + (localCardio ? 20 : 0);

  const musclesSummary = selectedMuscles.length > 0
    ? selectedMuscles.slice(0, 2).join(', ') + (selectedMuscles.length > 2 ? ` +${selectedMuscles.length - 2}` : '')
    : 'None';

  const splitLabel = slotTitle(config.slot_label);
  const restWord = localRest <= 0.3 ? 'Shorter' : localRest <= 0.55 ? 'Standard' : localRest <= 0.8 ? 'Longer' : 'Max';
  const autoRec = localSplit === 'Auto' && /^(Strength|Bodybuilding)$/.test(localStyle) && !musclesOverrideSplit
    ? recommendTodaysSplit(ctx.muscleReadiness)
    : null;

  const addOns = [
    { label: 'Warm-up', detail: '+5 min', val: localWarmUp, set: setLocalWarmUp },
    { label: 'Cool-down', detail: '+5 min', val: localCoolDown, set: setLocalCoolDown },
    { label: 'Recovery', detail: '+10 min', val: localRecovery, set: setLocalRecovery },
    { label: 'Cardio finisher', detail: '20 min', val: localCardio, set: setLocalCardio },
    { label: 'Core finisher', detail: 'Short core block', val: localCoreFinisher, set: setLocalCoreFinisher },
  ];

  const equipmentOptions = [
    { id: 'no_equipment', title: 'No Equipment' },
    { id: 'commercial', title: 'Commercial Gym' },
    ...ctx.savedGyms.map((gym) => {
      const count = Object.values(gym.equipment).filter(v => v > 0).length;
      return { id: gym.id, title: gym.name, subtitle: `${count} item${count !== 1 ? 's' : ''}` };
    }),
  ];
  // An unknown (deleted) gym falls back to Commercial Gym.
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
                : undefined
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
            placeholder="Commercial Gym"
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

        <GroupedSection
          title="Partner"
          footer={activePartner ? `${activePartner.name} gets their own weight and rest timer on every set.` : 'Training with someone? Add them to get their weights and rest timer.'}
        >
          <MenuRow
            label="Training with"
            options={[
              { title: 'Just me' },
              ...partners.map(pt => ({ title: pt.name, subtitle: `${pt.level.charAt(0).toUpperCase()}${pt.level.slice(1)}` })),
            ]}
            selectedIndex={partners.findIndex(pt => pt.id === activePartnerId) + 1}
            onSelect={(i) => setActivePartner(i === 0 ? null : partners[i - 1].id)}
            testID="modify-partner"
          />
          {activePartner ? (
            <ListRow label={`Edit ${activePartner.name}`} chevron onPress={() => setPartnerSheet({ open: true, editing: activePartner })} />
          ) : null}
          <ListRow label="Add partner" icon="plus" onPress={() => setPartnerSheet({ open: true, editing: null })} testID="modify-add-partner" />
        </GroupedSection>
        </>
      )}
    </Drawer>
    <PartnerDrawer visible={partnerSheet.open} partner={partnerSheet.editing} onClose={() => setPartnerSheet(st => ({ ...st, open: false }))} />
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
