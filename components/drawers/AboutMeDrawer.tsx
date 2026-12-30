import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import WheelPicker from '@/components/WheelPicker';
import * as Haptics from 'expo-haptics';
import { useZealTheme, useAppContext, SpecialLifeCase, FitnessLevel, Sex, ActivityLevel } from '@/context/AppContext';
import { themedSignal } from '@/theme/packs';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { GroupedSection, ListRow, ExpandRow, OptionRow, FieldRow, MenuRow, DateRow, SwitchRow } from '@/components/drawers/GroupedList';
import { FONT, IOS_TEXT } from '@/theme/type';
import { confirm } from '@/components/ui';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useChangeGoal } from '@/hooks/useChangeGoal';
import { TRAINING_GOAL_KEYS } from '@/constants/fitnessGoals';
import { goalEffect, isTrainingGoal } from '@/services/goalRules';
import { FOCUS_AREAS, MOST_FOCUS_AREAS } from '@/services/focusAreas';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BODY_AREAS, formatHealthDetail, parseHealthDetail, pregnancyTrimester, usesBodyAreas, type BodyArea, type HealthDetail } from '@/services/safety';
import { drawerNative } from '@/theme/drawer';
import { WHITE, BLACK, INK_DARK, SEMANTIC, white, black } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radiusStep } from '@/theme/shape';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const ACCORDION_ANIM = {
  duration: 220,
  create: { type: 'easeInEaseOut', property: 'opacity' },
  update: { type: 'easeInEaseOut' },
  delete: { type: 'easeInEaseOut', property: 'opacity' },
} as const;

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const HEIGHT_FT_VALUES = [3, 4, 5, 6, 7, 8];
const HEIGHT_IN_VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const WEIGHT_VALUES = Array.from({ length: 361 }, (_, i) => 40 + i);
const BODY_FAT_VALUES = Array.from({ length: 95 }, (_, i) => Math.round((3 + i * 0.5) * 10) / 10);

const SEX_OPTIONS: { id: Sex; label: string }[] = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'prefer_not', label: 'Prefer not to say' },
];

const FITNESS_LEVELS: { id: FitnessLevel; label: string }[] = [
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
];

const SPECIAL_LIFE_CASES: { id: SpecialLifeCase; label: string; sub: string }[] = [
  { id: 'none',         label: 'None',         sub: 'No special considerations' },
  { id: 'pregnant',     label: 'Pregnant',     sub: 'Safe prenatal programming' },
  { id: 'postpartum',   label: 'Postpartum',   sub: 'Recovery-focused workouts' },
  { id: 'injury',       label: 'Injury',       sub: 'Work around limitations' },
  { id: 'disability',   label: 'Disability',   sub: 'Adaptive programming' },
  { id: 'chronic_pain', label: 'Chronic Pain', sub: 'Low-impact alternatives' },
];

const TRIMESTER_NAMES = ['First', 'Second', 'Third'];

const ACTIVITY_LEVELS: { id: ActivityLevel; label: string; sub: string }[] = [
  { id: 'sedentary',        label: 'Sedentary',      sub: 'Little to no exercise' },
  { id: 'lightly_active',   label: 'Lightly Active', sub: '1–3 days/week' },
  { id: 'moderately_active',label: 'Moderate',       sub: '3–5 days/week' },
  { id: 'very_active',      label: 'Very Active',    sub: '6–7 days/week' },
];

type OpenKey = 'height' | 'weight' | 'bodyfat';

function parseDOB(dob: string): { day: number; month: number; year: number } {
  if (!dob) return { day: 1, month: 1, year: 1990 };
  const parts = dob.split('-').map(Number);
  return { year: parts[0] || 1990, month: parts[1] || 1, day: parts[2] || 1 };
}

function calcBMI(weightLbs: number, heightFt: number, heightIn: number): number {
  const totalInches = heightFt * 12 + heightIn;
  if (totalInches === 0) return 0;
  return parseFloat(((703 * weightLbs) / (totalInches * totalInches)).toFixed(1));
}

function bmiCategory(bmi: number): { label: string; color: string } {
  if (bmi < 18.5) return { label: 'Underweight', color: swatch.blue400 };
  if (bmi < 25)   return { label: 'Normal',      color: SEMANTIC.success };
  if (bmi < 30)   return { label: 'Overweight',  color: SEMANTIC.warning };
  return                   { label: 'Obese',      color: SEMANTIC.danger };
}

function bmiToPercent(bmi: number): number {
  return ((Math.min(Math.max(bmi, 13), 40) - 13) / 27) * 100;
}

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function AboutMeDrawer({ visible, onClose }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  // Wheels fade into the group they sit on.
  const wheelBg = drawerNative[isDark ? 'dark' : 'light'].groupSolid;
  const ctx = useAppContext();
  const { discardGeneratedWorkout } = useWorkoutTracking();

  const parsedDOB = useMemo(() => parseDOB(ctx.dateOfBirth), [ctx.dateOfBirth]);

  const [localName, setLocalName] = useState(ctx.userName);
  const [localDOBDay, setLocalDOBDay] = useState(parsedDOB.day);
  const [localDOBMonth, setLocalDOBMonth] = useState(parsedDOB.month);
  const [localDOBYear, setLocalDOBYear] = useState(parsedDOB.year);
  const [localHFt, setLocalHFt] = useState(ctx.heightFt);
  const [localHIn, setLocalHIn] = useState(ctx.heightIn);
  const [localWeight, setLocalWeight] = useState(ctx.weight);
  const [localSex, setLocalSex] = useState<Sex>(ctx.sex);
  const [localBodyFat, setLocalBodyFat] = useState(ctx.bodyFat);
  const [localFitnessLevel, setLocalFitnessLevel] = useState<FitnessLevel>(ctx.fitnessLevel);
  const [localActivityLevel, setLocalActivityLevel] = useState<ActivityLevel>(ctx.activityLevel ?? 'moderately_active');
  // The goal in use, or the one they gave before goals did anything. Saving only puts it to work once it is tapped.
  const goalNow = ctx.workoutGoal ?? ctx.trainingGoals.find(isTrainingGoal) ?? null;
  const [localGoal, setLocalGoal] = useState<string | null>(goalNow);
  const [goalTapped, setGoalTapped] = useState(false);
  const changeGoal = useChangeGoal();
  const [localFocus, setLocalFocus] = useState<string[]>(ctx.focusAreas);
  const [localSLC, setLocalSLC] = useState<SpecialLifeCase>(ctx.specialLifeCase);
  const [localSLCDetail, setLocalSLCDetail] = useState(ctx.specialLifeCaseDetail);

  // One row open at a time, like the Change Workout drawer.
  const [open, setOpen] = useState<OpenKey | null>(null);

  const toggleOpen = useCallback((key: OpenKey) => {
    LayoutAnimation.configureNext(ACCORDION_ANIM);
    setOpen((cur) => (cur === key ? null : key));
  }, []);

  const dobDate = useMemo(
    () => new Date(localDOBYear, localDOBMonth - 1, localDOBDay),
    [localDOBYear, localDOBMonth, localDOBDay]
  );

  const handleDOBChange = useCallback((date: Date) => {
    setLocalDOBYear(date.getFullYear());
    setLocalDOBMonth(date.getMonth() + 1);
    setLocalDOBDay(date.getDate());
  }, []);

  const wheelText = isDark ? WHITE : INK_DARK;
  const wheelMuted = isDark ? white(0.3) : black(0.3);

  useEffect(() => {
    if (visible) {
      const dob = parseDOB(ctx.dateOfBirth);
      setLocalName(ctx.userName);
      setLocalDOBDay(dob.day);
      setLocalDOBMonth(dob.month);
      setLocalDOBYear(dob.year);
      setLocalHFt(ctx.heightFt);
      setLocalHIn(ctx.heightIn);
      setLocalWeight(ctx.weight);
      setLocalSex(ctx.sex);
      setLocalBodyFat(ctx.bodyFat);
      setLocalFitnessLevel(ctx.fitnessLevel);
      setLocalActivityLevel(ctx.activityLevel ?? 'moderately_active');
      setLocalGoal(goalNow);
      setGoalTapped(false);
      setLocalFocus(ctx.focusAreas);
      setLocalSLC(ctx.specialLifeCase);
      setLocalSLCDetail(ctx.specialLifeCaseDetail);
      setOpen(null);
    }
  }, [visible, ctx.userName, ctx.dateOfBirth, ctx.heightFt, ctx.heightIn, ctx.weight, ctx.sex, ctx.bodyFat, ctx.fitnessLevel, ctx.activityLevel, goalNow, ctx.focusAreas, ctx.specialLifeCase, ctx.specialLifeCaseDetail]); // eslint-disable-line react-hooks/exhaustive-deps

  const goalChanged = goalTapped && localGoal !== ctx.workoutGoal;
  const focusChanged = [...localFocus].sort().join() !== [...ctx.focusAreas].sort().join();
  const hasChanges = useMemo(() => {
    const dob = parseDOB(ctx.dateOfBirth);
    return (
      localName.trim() !== ctx.userName ||
      localDOBDay !== dob.day || localDOBMonth !== dob.month || localDOBYear !== dob.year ||
      localHFt !== ctx.heightFt || localHIn !== ctx.heightIn ||
      localWeight !== ctx.weight || localSex !== ctx.sex ||
      localBodyFat !== ctx.bodyFat || localFitnessLevel !== ctx.fitnessLevel ||
      localActivityLevel !== (ctx.activityLevel ?? 'moderately_active') ||
      goalChanged || focusChanged ||
      localSLC !== ctx.specialLifeCase || localSLCDetail !== ctx.specialLifeCaseDetail
    );
  }, [localName, localDOBDay, localDOBMonth, localDOBYear, localHFt, localHIn, localWeight, localSex, localBodyFat, localFitnessLevel, localActivityLevel, goalChanged, focusChanged, localSLC, localSLCDetail, ctx]);

  const handleCancel = useCallback(async () => {
    if (!hasChanges) { onClose(); return; }
    const discard = await confirm({
      title: 'Discard changes?',
      message: 'You have unsaved changes that will be lost.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep Editing',
      destructive: true,
    });
    if (discard) onClose();
  }, [hasChanges, onClose]);

  const handleSave = () => {
    const dob = `${localDOBYear}-${String(localDOBMonth).padStart(2, '0')}-${String(localDOBDay).padStart(2, '0')}`;
    ctx.setUserName(localName.trim() || ctx.userName);
    ctx.setDateOfBirth(dob);
    ctx.setHeightFt(localHFt);
    ctx.setHeightIn(localHIn);
    ctx.setWeight(localWeight);
    ctx.setSex(localSex);
    ctx.setBodyFat(localBodyFat);
    ctx.setFitnessLevel(localFitnessLevel);
    ctx.setActivityLevel(localActivityLevel);
    ctx.setSpecialLifeCase(localSLC);
    ctx.setSpecialLifeCaseDetail(localSLCDetail);
    ctx.saveState();
    const safetyChanged = localSLC !== ctx.specialLifeCase
      || localSLCDetail !== ctx.specialLifeCaseDetail
      || localFitnessLevel !== ctx.fitnessLevel;
    if (safetyChanged) {
      discardGeneratedWorkout();
      // Workouts built under the old settings must not come back from the cache.
      AsyncStorage.getAllKeys()
        .then((keys) => AsyncStorage.multiRemove(keys.filter((k) => k.startsWith('@zeal_plan_day_workout_'))))
        .catch(() => {})
        .finally(ctx.bumpSettingsSaveVersion);
    }
    // The new health or level settings rebuild today's workout anyway, so there is nothing to offer.
    if (goalChanged || focusChanged) {
      void changeGoal({
        ...(goalChanged && localGoal ? { goal: localGoal } : {}),
        ...(focusChanged ? { focusAreas: localFocus } : {}),
        quiet: safetyChanged,
      });
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose();
  };

  const bmi = calcBMI(localWeight, localHFt, localHIn);
  const bmiCat = bmiCategory(bmi);
  const leanMass = Math.round(localWeight * (1 - localBodyFat / 100));
  const fatMass = Math.round(localWeight * (localBodyFat / 100));
  const bmiMarkerPos = bmiToPercent(bmi);

  const bodyFatFormatValue = useCallback((v: number) => (v === 0 ? '—' : `${v}%`), []);

  const computedAge = useMemo(() => {
    if (!localDOBYear || localDOBYear < 1900) return null;
    const today = new Date();
    const birthDate = new Date(localDOBYear, localDOBMonth - 1, localDOBDay);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) age--;
    return age > 0 ? age : null;
  }, [localDOBDay, localDOBMonth, localDOBYear]);


  const health = parseHealthDetail(localSLCDetail);
  const setHealth = (next: Partial<HealthDetail>) => setLocalSLCDetail(formatHealthDetail({ ...health, ...next }));
  // Not picked, then Be careful, then Avoid, then off. A disability list is always Avoid.
  const cycleArea = (area: BodyArea) => {
    const picked = health.areas.includes(area);
    const avoiding = health.avoid.includes(area);
    if (localSLC === 'disability') {
      setHealth({
        areas: picked ? health.areas.filter((x) => x !== area) : [...health.areas, area],
        avoid: picked ? health.avoid.filter((x) => x !== area) : [...health.avoid, area],
      });
    } else if (!picked) {
      setHealth({ areas: [...health.areas, area] });
    } else if (!avoiding) {
      setHealth({ avoid: [...health.avoid, area] });
    } else {
      setHealth({ areas: health.areas.filter((x) => x !== area), avoid: health.avoid.filter((x) => x !== area) });
    }
  };

  const trimester = localSLC === 'pregnant' ? pregnancyTrimester(localSLCDetail) : null;
  const healthFooter =
    localSLC === 'pregnant'
      ? `${trimester ? `${TRIMESTER_NAMES[trimester - 1]} trimester rules.` : 'Without a due date the strictest rules apply.'} Check with your doctor or midwife before training.`
      : localSLC === 'postpartum'
        ? 'No jumping, running, heavy loading or crunches. Check with your doctor before training.'
        : undefined;
  const areasFooter =
    localSLC === 'chronic_pain'
      ? 'Tap an area to be careful with it, tap again to avoid it. Careful keeps gentler moves, avoid leaves out everything that loads it. No jumping, running or heavy loading.'
      : localSLC === 'disability'
        ? (health.areas.length === 0 && !health.seatedOnly ? 'Pick at least one area, or nothing is left out.' : 'Movements that load these areas are left out.')
        : health.areas.length === 0
          ? 'Pick at least one area, or nothing is changed.'
          : 'Tap an area to be careful with it, tap again to avoid it. Careful keeps gentler moves, avoid leaves out everything that loads it.';

  return (
    <BaseDrawer
      visible={visible}
      onClose={handleCancel}
      header={(
        <DrawerHeader
          title="About Me"
          onClose={handleCancel}
          onDone={handleSave}
          doneDisabled={!hasChanges}
          doneTestID="about-done"
        />
      )}
      hasTextInput
      stackBehavior="push"
      snapPoints={['90%']}
      expand
    >
      <View style={styles.content}>
        <GroupedSection
          title="Identity"
          footer={`${computedAge !== null ? `Age ${computedAge}. ` : ''}Sex is used for metabolism and BMI estimates.`}
        >
          <FieldRow
            label="Name"
            value={localName}
            onChangeText={setLocalName}
            placeholder="First name"
            autoCapitalize="words"
            autoCorrect={false}
            testID="about-name"
          />
          <DateRow label="Birthday" value={dobDate} onChange={handleDOBChange} maximumDate={new Date()} testID="about-birthday" />
          <MenuRow
            label="Biological sex"
            options={SEX_OPTIONS.map((o) => ({ title: o.label }))}
            selectedIndex={SEX_OPTIONS.findIndex((o) => o.id === localSex)}
            onSelect={(i) => setLocalSex(SEX_OPTIONS[i].id)}
            testID="about-sex"
          />
        </GroupedSection>

        <GroupedSection
          title="Body"
          footer={localBodyFat > 0
            ? `Lean ${leanMass} lbs · Fat ${fatMass} lbs. BMI is estimated from your height and weight.`
            : 'BMI is estimated from your height and weight. A body fat estimate is fine.'}
        >
          <ExpandRow
            label="Height"
            value={`${localHFt} ft ${localHIn} in`}
            expanded={open === 'height'}
            onToggle={() => toggleOpen('height')}
            testID="about-height"
          >
            <View style={styles.wheelRow}>
              <WheelPicker values={HEIGHT_FT_VALUES} selectedValue={localHFt} onValueChange={setLocalHFt}
                width={90} visibleItems={3} suffix=" ft" textColor={wheelText} mutedColor={wheelMuted} accentColor={accent} bgColor={wheelBg} />
              <WheelPicker values={HEIGHT_IN_VALUES} selectedValue={localHIn} onValueChange={setLocalHIn}
                width={90} visibleItems={3} suffix=" in" textColor={wheelText} mutedColor={wheelMuted} accentColor={accent} bgColor={wheelBg} />
            </View>
          </ExpandRow>
          <ExpandRow
            label="Weight"
            value={`${localWeight} lbs`}
            expanded={open === 'weight'}
            onToggle={() => toggleOpen('weight')}
            testID="about-weight"
          >
            <View style={styles.wheelRow}>
              <WheelPicker values={WEIGHT_VALUES} selectedValue={localWeight} onValueChange={setLocalWeight}
                width={130} visibleItems={3} suffix=" lbs" textColor={wheelText} mutedColor={wheelMuted} accentColor={accent} bgColor={wheelBg} />
            </View>
          </ExpandRow>
          <ExpandRow
            label="Body fat"
            value={localBodyFat === 0 ? 'Not set' : `${localBodyFat}%`}
            expanded={open === 'bodyfat'}
            onToggle={() => toggleOpen('bodyfat')}
            testID="about-bodyfat"
          >
            <View style={styles.wheelRow}>
              <WheelPicker values={BODY_FAT_VALUES} selectedValue={localBodyFat || BODY_FAT_VALUES[0]} onValueChange={setLocalBodyFat}
                width={130} visibleItems={3} textColor={wheelText} mutedColor={wheelMuted} accentColor={accent} bgColor={wheelBg}
                formatValue={bodyFatFormatValue} />
            </View>
            <ListRow label="I'm not sure" onPress={() => setLocalBodyFat(0)} />
          </ExpandRow>
          <View style={styles.bmiBlock}>
            <View style={styles.bmiTop}>
              <Text style={[styles.bmiLabel, { color: colors.text }]}>BMI</Text>
              <View style={{ flex: 1 }} />
              <Text style={[styles.bmiValue, { color: colors.text }]}>{bmi}</Text>
              <Text style={[styles.bmiCat, { color: themedSignal(colors, bmiCat.color) }]}>{bmiCat.label}</Text>
            </View>
            <View style={styles.bmiBarWrap}>
              <View style={styles.bmiTrack}>
                <View style={[styles.bmiSegment, { backgroundColor: swatch.blue400, flex: 1 }]} />
                <View style={[styles.bmiSegment, { backgroundColor: colors.status.success, flex: 1.3 }]} />
                <View style={[styles.bmiSegment, { backgroundColor: colors.status.warning, flex: 1 }]} />
                <View style={[styles.bmiSegment, { backgroundColor: colors.status.danger, flex: 1.2 }]} />
              </View>
              <View style={[styles.bmiMarker, { left: `${bmiMarkerPos}%` as any }]} />
            </View>
          </View>
        </GroupedSection>
        <GroupedSection title="Fitness profile" footer="Activity level is outside of structured workouts.">
          <MenuRow
            label="Fitness level"
            options={FITNESS_LEVELS.map((l) => ({ title: l.label }))}
            selectedIndex={FITNESS_LEVELS.findIndex((l) => l.id === localFitnessLevel)}
            onSelect={(i) => setLocalFitnessLevel(FITNESS_LEVELS[i].id)}
            testID="about-level"
          />
          <MenuRow
            label="Activity level"
            options={ACTIVITY_LEVELS.map((l) => ({ title: l.label, subtitle: l.sub }))}
            selectedIndex={ACTIVITY_LEVELS.findIndex((l) => l.id === localActivityLevel)}
            onSelect={(i) => setLocalActivityLevel(ACTIVITY_LEVELS[i].id)}
            testID="about-activity"
          />
        </GroupedSection>

        <GroupedSection title="Main goal" footer="Shapes your Strength, Bodybuilding and Hybrid workouts. Plans keep their own goal.">
          {TRAINING_GOAL_KEYS.map((g) => (
            <OptionRow
              key={g}
              label={g}
              detail={localGoal === g ? goalEffect(g) : undefined}
              selected={localGoal === g}
              onPress={() => { setLocalGoal(g); setGoalTapped(true); }}
              testID={`about-goal-${g}`}
            />
          ))}
        </GroupedSection>

        <GroupedSection
          title="Focus areas"
          footer={localFocus.length >= MOST_FOCUS_AREAS
            ? 'Two picked. Tap one to take it off.'
            : 'Optional, up to two. A little more work on the lifting days that train them. Nothing else is skipped.'}
        >
          {FOCUS_AREAS.map((area) => {
            const on = localFocus.includes(area);
            return (
              <OptionRow
                key={area}
                label={area}
                selected={on}
                onPress={() => setLocalFocus((prev) => (on ? prev.filter((a) => a !== area) : prev.length < MOST_FOCUS_AREAS ? [...prev, area] : prev))}
                testID={`about-focus-${area}`}
              />
            );
          })}
        </GroupedSection>

        <GroupedSection title="Health" footer={healthFooter}>
          <MenuRow
            label="Considerations"
            options={SPECIAL_LIFE_CASES.map((c) => ({ title: c.label, subtitle: c.id === 'none' ? undefined : c.sub }))}
            selectedIndex={SPECIAL_LIFE_CASES.findIndex((c) => c.id === localSLC)}
            onSelect={(i) => {
              setLocalSLC(SPECIAL_LIFE_CASES[i].id);
              setLocalSLCDetail('');
            }}
            testID="about-health"
          />
          {localSLC === 'pregnant' ? (
            <FieldRow label="Due date" value={localSLCDetail} onChangeText={setLocalSLCDetail} placeholder="mm/dd/yyyy" />
          ) : localSLC === 'postpartum' ? (
            <FieldRow label="Notes" value={localSLCDetail} onChangeText={setLocalSLCDetail} placeholder="Optional" />
          ) : null}
        </GroupedSection>

        {usesBodyAreas(localSLC) ? (
          <>
            <GroupedSection title={localSLC === 'disability' ? 'Areas to avoid' : 'Body areas'} footer={areasFooter}>
              {BODY_AREAS.map((area) => (
                <OptionRow
                  key={area.id}
                  label={area.label}
                  selected={health.areas.includes(area.id)}
                  detail={localSLC !== 'disability' && health.areas.includes(area.id) ? (health.avoid.includes(area.id) ? 'Avoid' : 'Be careful') : undefined}
                  onPress={() => cycleArea(area.id)}
                  testID={`about-area-${area.id}`}
                />
              ))}
            </GroupedSection>
            {localSLC !== 'disability' && health.areas.some((a) => !health.avoid.includes(a)) ? (
              <GroupedSection
                title="When a move loads a careful area"
                footer={health.mode === 'lighter'
                  ? 'Keeps your usual moves but about 40% lighter, 12 to 15 slow reps, with a tip on each one.'
                  : 'Swaps in a safer move first. If none fits, it goes lighter instead.'}
              >
                <OptionRow label="Safer exercise" selected={health.mode === 'safer'} onPress={() => setHealth({ mode: 'safer' })} testID="about-mode-safer" />
                <OptionRow label="Lighter weight" selected={health.mode === 'lighter'} onPress={() => setHealth({ mode: 'lighter' })} testID="about-mode-lighter" />
              </GroupedSection>
            ) : null}
            <GroupedSection>
              {localSLC === 'disability' ? (
                <SwitchRow label="Seated and lying only" value={health.seatedOnly} onValueChange={(seatedOnly) => setHealth({ seatedOnly })} testID="about-seated" />
              ) : null}
              <FieldRow label="Note" value={health.note} onChangeText={(note) => setHealth({ note })} placeholder="Optional" />
            </GroupedSection>
          </>
        ) : null}
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: drawerNative.gutter,
    paddingTop: drawerNative.contentTop,
    paddingBottom: drawerNative.contentBottom,
  },
  wheelRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 4 },

  bmiBlock: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: 12, gap: 10 },
  bmiTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bmiLabel: { ...IOS_TEXT.body, ...FONT.regular },
  bmiValue: { ...IOS_TEXT.body, ...FONT.semibold },
  bmiCat: { ...IOS_TEXT.footnote, ...FONT.semibold },
  bmiBarWrap: { position: 'relative', paddingBottom: 2 },
  bmiTrack: { flexDirection: 'row', height: 6, borderRadius: radiusStep.r3, overflow: 'hidden', gap: 2 },
  bmiSegment: { height: '100%' },
  bmiMarker: {
    position: 'absolute', top: -4, width: 14, height: 14, borderRadius: radiusStep.r7,
    backgroundColor: WHITE, borderWidth: 2.5, borderColor: swatch.gray700, marginLeft: -7,
    shadowColor: BLACK, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 2, elevation: 3,
  },
});
