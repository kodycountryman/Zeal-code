import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import ZealSwitch from '@/components/ZealSwitch';
import { PlatformIcon } from '@/components/PlatformIcon';
import { showProGate, PRO_GOLD, PRO_LOCKED_OPACITY, PRO_STYLES_SET } from '@/services/proGate';
import { recommendTodaysSplit } from '@/utils/training';
import { useZealTheme, useAppContext, type WorkoutOverride, type LastModifyState } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { WORKOUT_STYLE_COLORS } from '@/constants/colors';
import {
  getStyleConfig,
  getDurationSteps,
  clampDurationToStyle,
  showRestSlider,
  MUSCLE_CHIPS,
} from '@/services/workoutConfig';
import { SPLIT_TO_MUSCLES } from '@/services/engineConstants';
import CustomSlider from '@/components/CustomSlider';
import { ALL_EQUIPMENT_IDS } from '@/mocks/equipmentData';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { GroupedSection, ListRow, ExpandRow, OptionRow } from '@/components/drawers/GroupedList';
import { FONT, IOS_TEXT } from '@/constants/typography';
import PartnerDrawer from '@/components/drawers/PartnerDrawer';
import { usePartnerStore, type Partner } from '@/services/partners';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// Smooth, non-disruptive accordion animation
const ACCORDION_ANIM = {
  duration: 220,
  create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  update: { type: LayoutAnimation.Types.easeInEaseOut },
  delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
};

const WORKOUT_STYLES = [
  'Strength', 'Bodybuilding', 'CrossFit', 'Hyrox',
  'HIIT', 'Mobility', 'Pilates', 'Low-Impact', 'Hybrid',
];

interface Props {
  visible: boolean;
  onClose: () => void;
  onWorkoutChanged: (style: string, split: string, duration: number, muscles: string[], rest: number) => void;
}

export default function ModifyWorkoutDrawer({ visible, onClose, onWorkoutChanged }: Props) {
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
  const [savedGymsOpen, setSavedGymsOpen] = useState(false);

  // ── Added components ─────────────────────────────────────────────
  const [localWarmUp, setLocalWarmUp] = useState(ctx.warmUp);
  const [localCoolDown, setLocalCoolDown] = useState(ctx.coolDown);
  const [localRecovery, setLocalRecovery] = useState(ctx.recovery);
  const [localCardio, setLocalCardio] = useState(ctx.addCardio);
  const [localCoreFinisher, setLocalCoreFinisher] = useState(ctx.coreFinisher);

  // ── Accordion state (only bottom sections are collapsible) ───────
  const [open, setOpen] = useState<null | 'style' | 'split' | 'muscles' | 'equipment' | 'partner'>(null);
  const partners = usePartnerStore((st) => st.partners);
  const activePartnerId = usePartnerStore((st) => st.activeId);
  const setActivePartner = usePartnerStore((st) => st.setActive);
  const [partnerSheet, setPartnerSheet] = useState<{ open: boolean; editing: Partner | null }>({ open: false, editing: null });
  const activePartner = partners.find(pt => pt.id === activePartnerId) ?? null;

  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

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
      if (lm) {
        setLocalStyle(lm.style);
        setLocalSplit(lm.split);
        setLocalDuration(lm.duration);
        setLocalRest(lm.rest);
        setSelectedMuscles(lm.muscles);
        setMusclesAutoFrom('');
        setGymPreset(lm.gymPreset ?? detectGymPreset(c));
      } else {
        setLocalStyle(c.workoutStyle);
        setLocalDuration(c.targetDuration);
        setLocalRest(c.restBetweenSets);
        const cfg = getStyleConfig(c.workoutStyle);
        const validSplit = cfg.slot_options.includes(c.trainingSplit)
          ? c.trainingSplit
          : (cfg.slot_options[0] ?? 'Auto');
        setLocalSplit(validSplit);
        const autoMuscles = SPLIT_TO_MUSCLES[validSplit] ?? [];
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
        setGymPreset(detectGymPreset(c));
      }
      // Always restore component toggles from live ctx
      setLocalWarmUp(c.warmUp);
      setLocalCoolDown(c.coolDown);
      setLocalRecovery(c.recovery);
      setLocalCardio(c.addCardio);
      setLocalCoreFinisher(c.coreFinisher);
      setSavedGymsOpen(false);
      setOpen(null);
    }
  }, [visible]);

  const styleAccent = WORKOUT_STYLE_COLORS[localStyle] ?? '#f87116';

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

  const handleSelectNoEquipment = useCallback(() => { setGymPreset('no_equipment'); setSavedGymsOpen(false); }, []);
  const handleSelectCommercial = useCallback(() => { setGymPreset('commercial'); setSavedGymsOpen(false); }, []);
  const handleToggleSavedGyms = useCallback(() => setSavedGymsOpen(v => !v), []);
  const handleSelectGym = useCallback((gymId: string) => { setGymPreset(gymId); setSavedGymsOpen(false); }, []);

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

  const activeGymLabel = useMemo(() => {
    if (gymPreset === 'no_equipment') return 'No Equipment';
    if (gymPreset === 'commercial') return 'Commercial Gym';
    return ctx.savedGyms.find(g => g.id === gymPreset)?.name ?? 'Commercial Gym';
  }, [gymPreset, ctx.savedGyms]);

  const savedGymsBtnLabel = useMemo(() => {
    if (gymPreset && gymPreset !== 'commercial' && gymPreset !== 'no_equipment') {
      return ctx.savedGyms.find(g => g.id === gymPreset)?.name ?? 'Saved Gyms';
    }
    return 'Saved Gyms';
  }, [gymPreset, ctx.savedGyms]);

  const componentsActiveCount = [localWarmUp, localCoolDown, localRecovery, localCardio, localCoreFinisher].filter(Boolean).length;
  const componentsAddedMin = (localWarmUp ? 5 : 0) + (localCoolDown ? 5 : 0) + (localRecovery ? 10 : 0) + (localCardio ? 20 : 0);

  const musclesSummary = selectedMuscles.length > 0
    ? selectedMuscles.slice(0, 2).join(', ') + (selectedMuscles.length > 2 ? ` +${selectedMuscles.length - 2}` : '')
    : 'None';
  const componentsSummary = componentsActiveCount > 0
    ? `${componentsActiveCount} active`
    : 'None';

  const toggleOpen = useCallback((key: 'style' | 'split' | 'muscles' | 'equipment' | 'partner') => {
    LayoutAnimation.configureNext(ACCORDION_ANIM);
    setOpen(cur => (cur === key ? null : key));
  }, []);

  const splitLabel = config.slot_label.charAt(0) + config.slot_label.slice(1).toLowerCase();
  const musclesLabel = 'Muscles';
  const restWord = localRest <= 0.3 ? 'Shorter' : localRest <= 0.55 ? 'Standard' : localRest <= 0.8 ? 'Longer' : 'Max';
  const splitValue = musclesOverrideSplit ? 'Custom' : (localSplit || 'Custom');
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

  const updateButton = (
    <View style={[styles.footer, { backgroundColor: colors.background }]}>
      <Pressable
        onPress={handleApply}
        testID="modify-apply"
        accessibilityRole="button"
        accessibilityLabel="Update Workout"
        style={({ pressed }) => [styles.updateBtn, { backgroundColor: styleAccent }, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.updateBtnText}>Update Workout</Text>
      </Pressable>
    </View>
  );

  return (
    <>
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      header={<DrawerHeader title="Change Workout" onClose={onClose} />}
      stackBehavior="push"
      snapPoints={['90%']}
      backgroundColor={colors.background}
      pinnedFooter={updateButton}
    >
      <View style={styles.content}>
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

          <ExpandRow label="Style" value={localStyle} expanded={open === 'style'} onToggle={() => toggleOpen('style')} testID="modify-style">
            {WORKOUT_STYLES.map(s => {
              const locked = !hasPro && PRO_STYLES_SET.has(s);
              const selected = localStyle === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => { handleStyleSelect(s); if (!locked) toggleOpen('style'); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [styles.styleRow, pressed && { backgroundColor: `${colors.border}55` }]}
                >
                  <View style={[styles.styleDot, { backgroundColor: WORKOUT_STYLE_COLORS[s] ?? '#f87116' }]} />
                  <Text style={[styles.rowLabel, { color: colors.text, opacity: locked ? PRO_LOCKED_OPACITY : 1 }]}>{s}</Text>
                  <View style={{ flex: 1 }} />
                  {locked ? <PlatformIcon name="crown" size={13} color={PRO_GOLD} strokeWidth={2} /> : null}
                  {selected ? <PlatformIcon name="check" size={16} color={styleAccent} strokeWidth={3} /> : null}
                </Pressable>
              );
            })}
          </ExpandRow>

          <ExpandRow label={splitLabel} value={splitValue} expanded={open === 'split'} onToggle={() => toggleOpen('split')} testID="modify-split">
            {config.slot_options.map(sp => (
              <OptionRow
                key={sp}
                label={sp}
                selected={localSplit === sp && !musclesOverrideSplit}
                onPress={() => { handleSlotSelect(sp); toggleOpen('split'); }}
              />
            ))}
          </ExpandRow>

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
            <ExpandRow label={musclesLabel} value={musclesSummary} expanded={open === 'muscles'} onToggle={() => toggleOpen('muscles')} testID="modify-muscles">
              {MUSCLE_CHIPS.map(({ display }) => (
                <OptionRow
                  key={display}
                  label={display}
                  selected={selectedMuscles.includes(display)}
                  onPress={() => handleMuscleToggle(display)}
                />
              ))}
              {selectedMuscles.length > 0 ? (
                <ListRow label="Clear selection" onPress={handleClearMuscles} destructive />
              ) : null}
            </ExpandRow>
          ) : null}

          <ExpandRow label="Equipment" value={activeGymLabel} expanded={open === 'equipment'} onToggle={() => toggleOpen('equipment')} testID="modify-equipment">
            <OptionRow label="No Equipment" selected={gymPreset === 'no_equipment'} onPress={() => { handleSelectNoEquipment(); toggleOpen('equipment'); }} />
            <OptionRow label="Commercial Gym" selected={gymPreset === 'commercial'} onPress={() => { handleSelectCommercial(); toggleOpen('equipment'); }} />
            {ctx.savedGyms.map(gym => {
              const count = Object.values(gym.equipment).filter(v => v > 0).length;
              return (
                <OptionRow
                  key={gym.id}
                  label={gym.name}
                  detail={`${count} item${count !== 1 ? 's' : ''}`}
                  selected={gymPreset === gym.id}
                  onPress={() => { handleSelectGym(gym.id); toggleOpen('equipment'); }}
                />
              );
            })}
          </ExpandRow>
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
                  <Text style={[styles.rowDetail, { color: colors.textMuted }]}>{item.detail}</Text>
                  <ZealSwitch
                    value={item.val}
                    onValueChange={v => item.set(v)}
                    trackColor={{ false: colors.border, true: `${styleAccent}99` }}
                    thumbColor="#ffffff"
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
          <ExpandRow label="Training with" value={activePartner?.name ?? 'Just me'} expanded={open === 'partner'} onToggle={() => toggleOpen('partner')} testID="modify-partner">
            <OptionRow label="Just me" selected={!activePartner} onPress={() => { setActivePartner(null); toggleOpen('partner'); }} />
            {partners.map(pt => (
              <OptionRow key={pt.id} label={pt.name} detail={`${pt.level.charAt(0).toUpperCase()}${pt.level.slice(1)}`} selected={activePartnerId === pt.id} onPress={() => { setActivePartner(pt.id); toggleOpen('partner'); }} />
            ))}
            {activePartner ? (
              <ListRow label={`Edit ${activePartner.name}`} chevron onPress={() => setPartnerSheet({ open: true, editing: activePartner })} />
            ) : null}
            <ListRow label="Add partner" icon="plus" onPress={() => setPartnerSheet({ open: true, editing: null })} testID="modify-add-partner" />
          </ExpandRow>
        </GroupedSection>
      </View>
    </BaseDrawer>
    <PartnerDrawer visible={partnerSheet.open} partner={partnerSheet.editing} onClose={() => setPartnerSheet(st => ({ ...st, open: false }))} />
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16 },
  rowLabel: { ...IOS_TEXT.body, ...FONT.regular },
  rowValue: { ...IOS_TEXT.body, ...FONT.regular },
  rowDetail: { ...IOS_TEXT.footnote, ...FONT.regular, marginRight: 12 },
  sliderRow: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 },
  sliderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  slider: { marginTop: 4 },
  styleRow: { minHeight: 46, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center' },
  styleDot: { width: 10, height: 10, borderRadius: 5, marginRight: 12 },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  updateBtn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  updateBtnText: { ...IOS_TEXT.headline, ...FONT.semibold, color: '#fff' },
});
