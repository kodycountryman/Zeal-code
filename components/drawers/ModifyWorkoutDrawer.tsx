import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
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
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { FONT } from '@/constants/typography';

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
  const [musclesOpen, setMusclesOpen] = useState(false);
  const [equipOpen, setEquipOpen] = useState(false);
  const [componentsOpen, setComponentsOpen] = useState(false);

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
    ? selectedMuscles.slice(0, 3).join(' · ') + (selectedMuscles.length > 3 ? ` +${selectedMuscles.length - 3}` : '')
    : 'None';
  const componentsSummary = componentsActiveCount > 0
    ? `${componentsActiveCount} active`
    : 'None';

  // ── Accordion toggle helper ──────────────────────────────────────
  const toggleMuscles = useCallback(() => {
    LayoutAnimation.configureNext(ACCORDION_ANIM);
    setMusclesOpen(v => !v);
  }, []);
  const toggleEquip = useCallback(() => {
    LayoutAnimation.configureNext(ACCORDION_ANIM);
    setEquipOpen(v => !v);
  }, []);
  const toggleComponents = useCallback(() => {
    LayoutAnimation.configureNext(ACCORDION_ANIM);
    setComponentsOpen(v => !v);
  }, []);

  // ── Header ───────────────────────────────────────────────────────
  const headerContent = (
    <View style={styles.header}>
      <DrawerHeaderButton symbol="xmark" onPress={onClose} testID="drawer-close">
        <TouchableOpacity
          style={styles.headerCloseBtn}
          onPress={onClose}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <PlatformIcon name="x" size={16} color="#888" strokeWidth={2.5} />
        </TouchableOpacity>
      </DrawerHeaderButton>
      <View style={styles.headerTitleWrap}>
        <Text style={[styles.title, { color: colors.text }]}>Change Workout</Text>
      </View>
      <DrawerHeaderButton title="Apply" tint={styleAccent} onPress={handleApply} testID="modify-apply">
        <TouchableOpacity
          style={[styles.headerApplyBtn, { backgroundColor: styleAccent, shadowColor: styleAccent }]}
          onPress={handleApply}
          activeOpacity={0.85}
        >
          <Text style={styles.headerApplyText}>Apply</Text>
        </TouchableOpacity>
      </DrawerHeaderButton>
    </View>
  );

  return (
    <BaseDrawer visible={visible} onClose={onClose} header={headerContent} stackBehavior="push" snapPoints={['90%']}>
      <View style={styles.content}>

        {/* ── Duration ── always visible ─────────────────────────── */}
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>TARGET DURATION</Text>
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
        <View style={styles.rangeLabels}>
          {durationSteps.map(s => (
            <Text key={s} style={[styles.rangeLabel, { color: colors.textMuted }]}>{s}m</Text>
          ))}
        </View>
        {localStyle === 'Hyrox' && /simulation/i.test(localSplit) ? (
          <Text style={[styles.autoHint, { color: colors.textMuted }]}>
            Simulations follow the real race format, so the time slider doesn't change them.
          </Text>
        ) : null}

        {/* ── Rest Between Sets ── style-gated (formats govern their own timing) ── */}
        {showRestSlider(localStyle, localSplit) && (
          <>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.restHeaderRow}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>REST BETWEEN SETS</Text>
              <Text style={[styles.restValue, { color: styleAccent }]}>
                {localRest <= 0.3 ? 'Shorter' : localRest <= 0.55 ? 'Standard' : localRest <= 0.8 ? 'Longer' : 'Max'}
              </Text>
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
            <View style={styles.rangeLabels}>
              {['0.5×', '1×', '1.5×', '2×'].map(s => (
                <Text key={s} style={[styles.rangeLabel, { color: colors.textMuted }]}>{s}</Text>
              ))}
            </View>
          </>
        )}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* ── Workout Style ── always visible ───────────────────── */}
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>WORKOUT STYLE</Text>
        <View style={styles.chipWrap}>
          {WORKOUT_STYLES.map(s => {
            const sc = WORKOUT_STYLE_COLORS[s] ?? '#f87116';
            const isSelected = localStyle === s;
            const isLocked = !hasPro && PRO_STYLES_SET.has(s);
            return (
              <TouchableOpacity
                key={s}
                style={[
                  styles.styleChip,
                  { borderColor: colors.border, backgroundColor: colors.cardSecondary },
                  isSelected && { backgroundColor: sc, borderColor: sc },
                  isLocked && { opacity: PRO_LOCKED_OPACITY },
                ]}
                onPress={() => handleStyleSelect(s)}
                activeOpacity={0.7}
              >
                <View style={styles.chipInner}>
                  <Text style={[styles.chipText, { color: isSelected ? '#fff' : colors.text }]}>{s}</Text>
                  {isLocked && <PlatformIcon name="crown" size={11} color={PRO_GOLD} strokeWidth={2} />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* ── Training Split ── always visible, horizontal scroll ── */}
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{config.slot_label}</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.splitScrollContent}
        >
          {config.slot_options.map(sp => {
            const isSelected = localSplit === sp && !musclesOverrideSplit;
            return (
              <TouchableOpacity
                key={sp}
                style={[
                  styles.splitChip,
                  { backgroundColor: isSelected ? styleAccent : colors.cardSecondary, borderColor: isSelected ? styleAccent : colors.border },
                ]}
                onPress={() => handleSlotSelect(sp)}
                activeOpacity={0.7}
              >
                <Text style={[styles.splitChipText, { color: isSelected ? '#fff' : colors.text }]}>{sp}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        {localSplit === 'Auto' && /^(Strength|Bodybuilding)$/.test(localStyle) && !musclesOverrideSplit ? (() => {
          const rec = recommendTodaysSplit(ctx.muscleReadiness);
          return (
            <Text style={[styles.autoHint, { color: colors.textMuted }]}>
              Recommended today: <Text style={{ color: styleAccent, fontWeight: '700' }}>{rec.split}</Text>. {rec.reason}.
            </Text>
          );
        })() : null}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* ── Specific Muscles ── collapsible ───────────────────── */}
        {config.show_specific_muscles && (
          <>
            <TouchableOpacity style={styles.accordionHeader} onPress={toggleMuscles} activeOpacity={0.7}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{config.muscles_label}</Text>
              <View style={styles.accordionHeaderRight}>
                {!musclesOpen && (
                  <Text style={[styles.accordionSummary, { color: selectedMuscles.length > 0 ? colors.text : colors.textMuted }]} numberOfLines={1}>
                    {musclesSummary}
                  </Text>
                )}
                {musclesOpen ? <PlatformIcon name="chevron-up" size={14} color={colors.textMuted} /> : <PlatformIcon name="chevron-down" size={14} color={colors.textMuted} />}
              </View>
            </TouchableOpacity>

            {musclesOpen && (
              <View>
                {musclesAutoFrom !== '' && !musclesOverrideSplit && (
                  <View style={styles.autoSetRow}>
                    <Text style={[styles.autoSetText, { color: colors.textMuted }]}>
                      Auto-set from {musclesAutoFrom}
                    </Text>
                    <TouchableOpacity onPress={handleClearMuscles} activeOpacity={0.7}>
                      <Text style={[styles.clearLink, { color: styleAccent }]}>Clear</Text>
                    </TouchableOpacity>
                  </View>
                )}
                <View style={styles.muscleGrid}>
                  {MUSCLE_CHIPS.map(({ display }) => {
                    const isSelected = selectedMuscles.includes(display);
                    return (
                      <TouchableOpacity
                        key={display}
                        style={[
                          styles.muscleChip,
                          { borderColor: colors.border, backgroundColor: colors.cardSecondary },
                          isSelected && { backgroundColor: `${styleAccent}4D`, borderColor: styleAccent },
                        ]}
                        onPress={() => handleMuscleToggle(display)}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.muscleChipText, { color: isSelected ? styleAccent : colors.text }]}>
                          {display}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
          </>
        )}

        {/* ── Gym Equipment ── collapsible ───────────────────────── */}
        <TouchableOpacity style={styles.accordionHeader} onPress={toggleEquip} activeOpacity={0.7}>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>GYM EQUIPMENT</Text>
          <View style={styles.accordionHeaderRight}>
            {!equipOpen && (
              <Text style={[styles.accordionSummary, { color: colors.text }]} numberOfLines={1}>
                {activeGymLabel}
              </Text>
            )}
            {equipOpen ? <PlatformIcon name="chevron-up" size={14} color={colors.textMuted} /> : <PlatformIcon name="chevron-down" size={14} color={colors.textMuted} />}
          </View>
        </TouchableOpacity>

        {equipOpen && (
          <View style={styles.equipSection}>
            <View style={styles.gymPresetsTopRow}>
              <TouchableOpacity
                style={[
                  styles.gymPresetBtn,
                  { backgroundColor: colors.cardSecondary, borderColor: colors.border },
                  gymPreset === 'no_equipment' && { backgroundColor: `${styleAccent}18`, borderColor: styleAccent },
                ]}
                onPress={handleSelectNoEquipment}
                activeOpacity={0.7}
              >
                <PlatformIcon name="user" size={14} color={gymPreset === 'no_equipment' ? styleAccent : colors.textSecondary} />
                <Text style={[styles.gymPresetBtnText, { color: gymPreset === 'no_equipment' ? styleAccent : colors.text }]}>
                  No Equipment
                </Text>
                {gymPreset === 'no_equipment' && (
                  <View style={[styles.gymCheckDot, { backgroundColor: styleAccent }]}>
                    <PlatformIcon name="check" size={8} color="#fff" strokeWidth={3} />
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.gymPresetBtn,
                  { backgroundColor: colors.cardSecondary, borderColor: colors.border },
                  gymPreset === 'commercial' && { backgroundColor: `${styleAccent}18`, borderColor: styleAccent },
                ]}
                onPress={handleSelectCommercial}
                activeOpacity={0.7}
              >
                <PlatformIcon name="building" size={14} color={gymPreset === 'commercial' ? styleAccent : colors.textSecondary} />
                <Text style={[styles.gymPresetBtnText, { color: gymPreset === 'commercial' ? styleAccent : colors.text }]}>
                  Commercial
                </Text>
                {gymPreset === 'commercial' && (
                  <View style={[styles.gymCheckDot, { backgroundColor: styleAccent }]}>
                    <PlatformIcon name="check" size={8} color="#fff" strokeWidth={3} />
                  </View>
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[
                styles.gymPresetBtnFull,
                { backgroundColor: colors.cardSecondary, borderColor: colors.border },
                (gymPreset !== 'commercial' && gymPreset !== 'no_equipment') && { backgroundColor: `${styleAccent}18`, borderColor: styleAccent },
                savedGymsOpen && { borderColor: styleAccent },
              ]}
              onPress={handleToggleSavedGyms}
              activeOpacity={0.7}
            >
              <PlatformIcon name="bookmark" size={14} color={(gymPreset !== 'commercial' && gymPreset !== 'no_equipment') || savedGymsOpen ? styleAccent : colors.textSecondary} />
              <Text
                style={[styles.gymPresetBtnText, { color: (gymPreset !== 'commercial' && gymPreset !== 'no_equipment') || savedGymsOpen ? styleAccent : colors.text, flex: 1 }]}
                numberOfLines={1}
              >
                {savedGymsBtnLabel}
              </Text>
              {savedGymsOpen ? <PlatformIcon name="chevron-up" size={12} color={colors.textMuted} /> : <PlatformIcon name="chevron-down" size={12} color={colors.textMuted} />}
            </TouchableOpacity>

            {savedGymsOpen && (
              <View style={[styles.savedGymsList, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}>
                {ctx.savedGyms.length === 0 ? (
                  <Text style={[styles.noGymsText, { color: colors.textMuted }]}>
                    No saved gyms. Add gyms in the Equipment settings.
                  </Text>
                ) : ctx.savedGyms.map(gym => {
                  const isActive = gymPreset === gym.id;
                  const itemCount = Object.values(gym.equipment).filter(v => v > 0).length;
                  return (
                    <TouchableOpacity
                      key={gym.id}
                      style={[styles.savedGymRow, { borderBottomColor: colors.border }, isActive && { backgroundColor: `${styleAccent}12` }]}
                      onPress={() => handleSelectGym(gym.id)}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.savedGymIconWrap, { backgroundColor: isActive ? `${styleAccent}25` : `${colors.border}60` }]}>
                        <PlatformIcon name="bookmark" size={11} color={isActive ? styleAccent : colors.textSecondary} />
                      </View>
                      <View style={styles.savedGymInfo}>
                        <Text style={[styles.savedGymName, { color: isActive ? styleAccent : colors.text }]}>{gym.name}</Text>
                        <Text style={[styles.savedGymCount, { color: colors.textMuted }]}>{itemCount} item{itemCount !== 1 ? 's' : ''}</Text>
                      </View>
                      {isActive && (
                        <View style={[styles.activeIndicator, { backgroundColor: styleAccent }]}>
                          <PlatformIcon name="check" size={9} color="#fff" strokeWidth={3} />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* ── Added Components ── collapsible ───────────────────── */}
        <TouchableOpacity style={styles.accordionHeader} onPress={toggleComponents} activeOpacity={0.7}>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>ADDED COMPONENTS</Text>
          {componentsOpen ? <PlatformIcon name="chevron-up" size={14} color={colors.textMuted} /> : <PlatformIcon name="chevron-down" size={14} color={colors.textMuted} />}
        </TouchableOpacity>

        {componentsOpen && (
          <View style={[styles.componentsCard, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}>
            {([
              { label: 'Warm-Up',       tag: '+5m',  val: localWarmUp,       set: setLocalWarmUp },
              { label: 'Cool-Down',     tag: '+5m',  val: localCoolDown,     set: setLocalCoolDown },
              { label: 'Recovery',      tag: '+10m', val: localRecovery,     set: setLocalRecovery },
              { label: 'Cardio Finisher', tag: '20m', val: localCardio,       set: setLocalCardio },
              { label: 'Core Finisher', tag: 'AI',   val: localCoreFinisher, set: setLocalCoreFinisher },
            ] as const).map((item, idx, arr) => (
              <TouchableOpacity
                key={item.label}
                style={[
                  styles.componentRow,
                  idx < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                ]}
                onPress={() => item.set(v => !v)}
                activeOpacity={0.7}
              >
                <View style={styles.componentRowLeft}>
                  <Text style={[styles.componentLabel, { color: item.val ? colors.text : colors.textSecondary }]}>
                    {item.label}
                  </Text>
                  <View style={[styles.componentTag, { backgroundColor: `${colors.border}80` }]}>
                    <Text style={[styles.componentTagText, { color: colors.textMuted }]}>
                      {item.tag}
                    </Text>
                  </View>
                </View>
                <ZealSwitch
                  value={item.val}
                  onValueChange={v => item.set(v)}
                  trackColor={{ false: colors.border, true: `${styleAccent}60` }}
                  thumbColor="#ffffff"
                  ios_backgroundColor={colors.border}
                />
              </TouchableOpacity>
            ))}

            {componentsAddedMin > 0 && (
              <View style={[styles.componentsFooter, { borderTopColor: colors.border }]}>
                <Text style={[styles.componentsFooterText, { color: colors.textMuted }]}>
                  +{componentsAddedMin}m added to workout length
                </Text>
              </View>
            )}
          </View>
        )}

        <View style={{ height: 32 }} />
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  autoHint: { fontSize: 13, lineHeight: 18, marginTop: 8, marginHorizontal: 4 },
  // ── Header ───────────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  headerCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(128,128,128,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    ...FONT.bold,
    letterSpacing: -0.3,
  },
  headerSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 4,
  },
  headerPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 20,
    borderWidth: 1,
  },
  headerPillText: {
    fontSize: 10,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
  },
  headerApplyBtn: {
    borderRadius: 19,
    width: 96,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerApplyText: {
    color: '#fff',
    fontSize: 15,
    ...FONT.semibold,
    fontWeight: '600' as const,
  },

  // ── Content ───────────────────────────────────────────────────────
  content: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
  },

  // ── Section labels ────────────────────────────────────────────────
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700' as const,
    letterSpacing: 0.8,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionLabelValue: {
    fontSize: 11,
    fontWeight: '700' as const,
  },
  customBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  customBadgeText: {
    fontSize: 9,
    fontWeight: '700' as const,
    letterSpacing: 0.6,
  },

  // ── Slider ────────────────────────────────────────────────────────
  restHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  restValue: {
    fontSize: 12,
    ...FONT.bold,
    letterSpacing: 0.2,
  },
  slider: { width: '100%' },
  rangeLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  rangeLabel: { fontSize: 10 },

  // ── Style chips ───────────────────────────────────────────────────
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  styleChip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 20, borderWidth: 1.5 },
  chipInner: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4 },
  chipText: { fontSize: 13, fontWeight: '500' as const },

  // ── Split horizontal scroll ───────────────────────────────────────
  splitScrollContent: { gap: 7, paddingBottom: 2 },
  splitChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  splitChipText: { fontSize: 13, fontWeight: '600' as const },

  // ── Accordion ────────────────────────────────────────────────────
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    marginTop: 4,
  },
  accordionHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    justifyContent: 'flex-end',
  },
  accordionSummary: {
    fontSize: 11,
    fontWeight: '600' as const,
    flexShrink: 1,
    textAlign: 'right',
  },

  // ── Muscles ───────────────────────────────────────────────────────
  autoSetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  autoSetText: { fontSize: 11, fontWeight: '500' as const },
  clearLink: { fontSize: 11, fontWeight: '700' as const },
  muscleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  muscleChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1.5 },
  muscleChipText: { fontSize: 12, fontWeight: '500' as const },

  // ── Equipment ─────────────────────────────────────────────────────
  equipSection: { gap: 8 },
  gymPresetsTopRow: { flexDirection: 'row', gap: 8 },
  gymPresetBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 10, paddingVertical: 10,
  },
  gymPresetBtnFull: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 10, paddingVertical: 10,
  },
  gymPresetBtnText: { fontSize: 13, fontWeight: '600' as const },
  gymCheckDot: {
    width: 16, height: 16, borderRadius: 8, alignItems: 'center',
    justifyContent: 'center', marginLeft: 'auto',
  },
  savedGymsList: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  noGymsText: { fontSize: 13, textAlign: 'center', paddingVertical: 14, paddingHorizontal: 12 },
  savedGymRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  savedGymIconWrap: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  savedGymInfo: { flex: 1 },
  savedGymName: { fontSize: 13, fontWeight: '600' as const },
  savedGymCount: { fontSize: 11, marginTop: 1 },
  activeIndicator: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },

  // ── Added Components ──────────────────────────────────────────────
  activeCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 20,
    borderWidth: 1,
  },
  activeCountText: {
    fontSize: 10,
    fontWeight: '700' as const,
    letterSpacing: 0.2,
  },
  componentsCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  componentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  componentRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  componentLabel: {
    fontSize: 14,
    fontWeight: '500' as const,
  },
  componentTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  componentTagText: {
    fontSize: 11,
    fontWeight: '600' as const,
  },
  componentsFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: 'center',
  },
  componentsFooterText: {
    fontSize: 12,
    fontWeight: '500' as const,
  },
});
