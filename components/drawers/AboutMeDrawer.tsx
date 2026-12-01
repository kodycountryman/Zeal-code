import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  LayoutAnimation,
  Platform,
  UIManager,
  Pressable,
  Alert,
} from 'react-native';
import WheelPicker from '@/components/WheelPicker';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { useZealTheme, useAppContext, SpecialLifeCase, FitnessLevel, Sex, ActivityLevel } from '@/context/AppContext';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { GroupedSection, ListRow, ExpandRow, OptionRow, FieldRow } from '@/components/drawers/GroupedList';
import { FONT, IOS_TEXT } from '@/constants/typography';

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

const TRAINING_GOALS = [
  'Build Muscle',
  'Get Stronger',
  'Lose Weight',
  'Better Conditioning',
  'Improve Flexibility',
  'Sport Performance',
];

const ACTIVITY_LEVELS: { id: ActivityLevel; label: string; sub: string }[] = [
  { id: 'sedentary',        label: 'Sedentary',      sub: 'Little to no exercise' },
  { id: 'lightly_active',   label: 'Lightly Active', sub: '1–3 days/week' },
  { id: 'moderately_active',label: 'Moderate',       sub: '3–5 days/week' },
  { id: 'very_active',      label: 'Very Active',    sub: '6–7 days/week' },
];

type OpenKey = 'birthday' | 'sex' | 'height' | 'weight' | 'bodyfat' | 'level' | 'activity' | 'health';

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
  if (bmi < 18.5) return { label: 'Underweight', color: '#60a5fa' };
  if (bmi < 25)   return { label: 'Normal',      color: '#22c55e' };
  if (bmi < 30)   return { label: 'Overweight',  color: '#eab308' };
  return                   { label: 'Obese',      color: '#ef4444' };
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
  const ctx = useAppContext();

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
  const [localGoals, setLocalGoals] = useState<string[]>(ctx.trainingGoals);
  const [localSLC, setLocalSLC] = useState<SpecialLifeCase>(ctx.specialLifeCase);
  const [localSLCDetail, setLocalSLCDetail] = useState(ctx.specialLifeCaseDetail);

  // One row open at a time, like the Change Workout drawer.
  const [open, setOpen] = useState<OpenKey | null>(null);
  const [androidDobOpen, setAndroidDobOpen] = useState(false);

  const toggleOpen = useCallback((key: OpenKey) => {
    LayoutAnimation.configureNext(ACCORDION_ANIM);
    setOpen((cur) => (cur === key ? null : key));
  }, []);

  const dobDate = useMemo(
    () => new Date(localDOBYear, localDOBMonth - 1, localDOBDay),
    [localDOBYear, localDOBMonth, localDOBDay]
  );

  const handleDOBChange = useCallback((_: any, date?: Date) => {
    if (Platform.OS === 'android') setAndroidDobOpen(false);
    if (date) {
      setLocalDOBYear(date.getFullYear());
      setLocalDOBMonth(date.getMonth() + 1);
      setLocalDOBDay(date.getDate());
    }
  }, []);

  const wheelText = isDark ? '#ffffff' : '#111111';
  const wheelMuted = isDark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.3)';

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
      setLocalGoals(ctx.trainingGoals);
      setLocalSLC(ctx.specialLifeCase);
      setLocalSLCDetail(ctx.specialLifeCaseDetail);
      setOpen(null);
      setAndroidDobOpen(false);
    }
  }, [visible, ctx.userName, ctx.dateOfBirth, ctx.heightFt, ctx.heightIn, ctx.weight, ctx.sex, ctx.bodyFat, ctx.fitnessLevel, ctx.activityLevel, ctx.trainingGoals, ctx.specialLifeCase, ctx.specialLifeCaseDetail]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasChanges = useMemo(() => {
    const dob = parseDOB(ctx.dateOfBirth);
    return (
      localName.trim() !== ctx.userName ||
      localDOBDay !== dob.day || localDOBMonth !== dob.month || localDOBYear !== dob.year ||
      localHFt !== ctx.heightFt || localHIn !== ctx.heightIn ||
      localWeight !== ctx.weight || localSex !== ctx.sex ||
      localBodyFat !== ctx.bodyFat || localFitnessLevel !== ctx.fitnessLevel ||
      localActivityLevel !== (ctx.activityLevel ?? 'moderately_active') ||
      JSON.stringify(localGoals) !== JSON.stringify(ctx.trainingGoals) ||
      localSLC !== ctx.specialLifeCase || localSLCDetail !== ctx.specialLifeCaseDetail
    );
  }, [localName, localDOBDay, localDOBMonth, localDOBYear, localHFt, localHIn, localWeight, localSex, localBodyFat, localFitnessLevel, localActivityLevel, localGoals, localSLC, localSLCDetail, ctx]);

  const handleCancel = useCallback(() => {
    if (hasChanges) {
      Alert.alert('Discard changes?', 'You have unsaved changes that will be lost.', [
        { text: 'Keep Editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: onClose },
      ]);
    } else {
      onClose();
    }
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
    ctx.setTrainingGoals(localGoals);
    ctx.setSpecialLifeCase(localSLC);
    ctx.setSpecialLifeCaseDetail(localSLCDetail);
    ctx.saveState();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose();
  };

  const toggleGoal = (goal: string) => {
    setLocalGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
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

  const birthdayValue = `${MONTH_NAMES[localDOBMonth - 1].slice(0, 3)} ${localDOBDay}, ${localDOBYear}`;
  const sexValue = SEX_OPTIONS.find((s) => s.id === localSex)?.label ?? '';
  const levelValue = FITNESS_LEVELS.find((l) => l.id === localFitnessLevel)?.label ?? '';
  const activityValue = ACTIVITY_LEVELS.find((a) => a.id === localActivityLevel)?.label ?? '';
  const slcValue = SPECIAL_LIFE_CASES.find((s) => s.id === localSLC)?.label ?? 'None';
  const goalsValue = localGoals.length === 0 ? 'None' : `${localGoals.length} selected`;

  const detailLabel =
    localSLC === 'pregnant' ? 'Due date' :
    localSLC === 'postpartum' ? 'Notes' :
    localSLC === 'injury' ? 'Injury location' :
    localSLC === 'disability' ? 'Description' : 'Affected area';
  const detailPlaceholder =
    localSLC === 'pregnant' ? 'mm/dd/yyyy' :
    localSLC === 'postpartum' ? 'Optional' :
    localSLC === 'injury' ? 'e.g. Left knee' :
    localSLC === 'disability' ? 'Optional' : 'e.g. Hip flexors';

  const saveButton = (
    <View style={[styles.footer, { backgroundColor: colors.background }]}>
      <Pressable
        onPress={handleSave}
        disabled={!hasChanges}
        testID="about-done"
        accessibilityRole="button"
        accessibilityLabel="Save"
        accessibilityState={{ disabled: !hasChanges }}
        style={({ pressed }) => [
          styles.saveBtn,
          { backgroundColor: accent, opacity: !hasChanges ? 0.35 : pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={styles.saveBtnText}>Save</Text>
      </Pressable>
    </View>
  );

  return (
    <BaseDrawer
      visible={visible}
      onClose={handleCancel}
      header={<DrawerHeader title="About Me" onClose={handleCancel} />}
      hasTextInput
      stackBehavior="push"
      snapPoints={['90%']}
      backgroundColor={colors.background}
      pinnedFooter={saveButton}
    >
      <View style={styles.content}>
        <GroupedSection title="Identity">
          <FieldRow
            label="Name"
            value={localName}
            onChangeText={setLocalName}
            placeholder="First name"
            autoCapitalize="words"
            autoCorrect={false}
            testID="about-name"
          />
          {Platform.OS === 'ios' ? (
            <ExpandRow
              label="Birthday"
              value={computedAge !== null ? `${birthdayValue} · ${computedAge}` : birthdayValue}
              expanded={open === 'birthday'}
              onToggle={() => toggleOpen('birthday')}
              testID="about-birthday"
            >
              <View style={styles.pickerWrap}>
                <DateTimePicker
                  value={dobDate}
                  mode="date"
                  display="spinner"
                  onChange={handleDOBChange}
                  maximumDate={new Date()}
                  themeVariant={isDark ? 'dark' : 'light'}
                  textColor={wheelText}
                  style={{ height: 150 }}
                />
              </View>
            </ExpandRow>
          ) : (
            <ListRow
              label="Birthday"
              value={birthdayValue}
              chevron
              onPress={() => setAndroidDobOpen(true)}
            />
          )}
          <ExpandRow label="Biological sex" value={sexValue} expanded={open === 'sex'} onToggle={() => toggleOpen('sex')} testID="about-sex">
            {SEX_OPTIONS.map((s) => (
              <OptionRow key={s.id} label={s.label} selected={localSex === s.id} onPress={() => setLocalSex(s.id)} />
            ))}
          </ExpandRow>
        </GroupedSection>
        {Platform.OS === 'android' && androidDobOpen ? (
          <DateTimePicker value={dobDate} mode="date" display="calendar" onChange={handleDOBChange} maximumDate={new Date()} />
        ) : null}
        <Text style={[styles.hint, { color: colors.textMuted }]}>Sex is used for metabolism and BMI estimates.</Text>

        <GroupedSection title="Body">
          <ExpandRow
            label="Height"
            value={`${localHFt} ft ${localHIn} in`}
            expanded={open === 'height'}
            onToggle={() => toggleOpen('height')}
            testID="about-height"
          >
            <View style={styles.wheelRow}>
              <WheelPicker values={HEIGHT_FT_VALUES} selectedValue={localHFt} onValueChange={setLocalHFt}
                width={90} visibleItems={3} suffix=" ft" textColor={wheelText} mutedColor={wheelMuted} accentColor={accent} bgColor={colors.card} />
              <WheelPicker values={HEIGHT_IN_VALUES} selectedValue={localHIn} onValueChange={setLocalHIn}
                width={90} visibleItems={3} suffix=" in" textColor={wheelText} mutedColor={wheelMuted} accentColor={accent} bgColor={colors.card} />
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
                width={130} visibleItems={3} suffix=" lbs" textColor={wheelText} mutedColor={wheelMuted} accentColor={accent} bgColor={colors.card} />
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
                width={130} visibleItems={3} textColor={wheelText} mutedColor={wheelMuted} accentColor={accent} bgColor={colors.card}
                formatValue={bodyFatFormatValue} />
            </View>
            <ListRow label="I'm not sure" onPress={() => setLocalBodyFat(0)} />
          </ExpandRow>
          <View style={styles.bmiBlock}>
            <View style={styles.bmiTop}>
              <Text style={[styles.bmiLabel, { color: colors.text }]}>BMI</Text>
              <View style={{ flex: 1 }} />
              <Text style={[styles.bmiValue, { color: colors.text }]}>{bmi}</Text>
              <Text style={[styles.bmiCat, { color: bmiCat.color }]}>{bmiCat.label}</Text>
            </View>
            <View style={styles.bmiBarWrap}>
              <View style={styles.bmiTrack}>
                <View style={[styles.bmiSegment, { backgroundColor: '#60a5fa', flex: 1 }]} />
                <View style={[styles.bmiSegment, { backgroundColor: '#22c55e', flex: 1.3 }]} />
                <View style={[styles.bmiSegment, { backgroundColor: '#eab308', flex: 1 }]} />
                <View style={[styles.bmiSegment, { backgroundColor: '#ef4444', flex: 1.2 }]} />
              </View>
              <View style={[styles.bmiMarker, { left: `${bmiMarkerPos}%` as any }]} />
            </View>
          </View>
        </GroupedSection>
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          {localBodyFat > 0
            ? `Lean ${leanMass} lbs · Fat ${fatMass} lbs. BMI is estimated from your height and weight.`
            : 'BMI is estimated from your height and weight. A body fat estimate is fine.'}
        </Text>

        <GroupedSection title="Fitness profile">
          <ExpandRow label="Fitness level" value={levelValue} expanded={open === 'level'} onToggle={() => toggleOpen('level')} testID="about-level">
            {FITNESS_LEVELS.map((l) => (
              <OptionRow key={l.id} label={l.label} selected={localFitnessLevel === l.id} onPress={() => setLocalFitnessLevel(l.id)} />
            ))}
          </ExpandRow>
          <ExpandRow label="Activity level" value={activityValue} expanded={open === 'activity'} onToggle={() => toggleOpen('activity')} testID="about-activity">
            {ACTIVITY_LEVELS.map((a) => (
              <OptionRow key={a.id} label={a.label} detail={a.sub} selected={localActivityLevel === a.id} onPress={() => setLocalActivityLevel(a.id)} />
            ))}
          </ExpandRow>
        </GroupedSection>
        <Text style={[styles.hint, { color: colors.textMuted }]}>Activity level is outside of structured workouts.</Text>

        <GroupedSection title="Training goals" footer={`Select all that apply. ${goalsValue}.`}>
          {TRAINING_GOALS.map((g) => (
            <OptionRow key={g} label={g} selected={localGoals.includes(g)} onPress={() => toggleGoal(g)} />
          ))}
        </GroupedSection>

        <GroupedSection title="Health">
          <ExpandRow label="Considerations" value={slcValue} expanded={open === 'health'} onToggle={() => toggleOpen('health')} testID="about-health">
            {SPECIAL_LIFE_CASES.map((s) => (
              <OptionRow
                key={s.id}
                label={s.label}
                detail={s.sub}
                selected={localSLC === s.id}
                onPress={() => {
                  setLocalSLC(s.id);
                  setLocalSLCDetail('');
                }}
              />
            ))}
          </ExpandRow>
          {localSLC !== 'none' ? (
            <FieldRow
              label={detailLabel}
              value={localSLCDetail}
              onChangeText={setLocalSLCDetail}
              placeholder={detailPlaceholder}
            />
          ) : null}
        </GroupedSection>

        <View style={{ height: 24 }} />
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 },
  hint: {
    ...IOS_TEXT.footnote,
    ...FONT.regular,
    marginHorizontal: 16,
    marginTop: -15,
    marginBottom: 22,
  },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
  saveBtn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { ...IOS_TEXT.headline, ...FONT.semibold, color: '#fff' },

  pickerWrap: { alignItems: 'center', paddingVertical: 4 },
  wheelRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 4 },

  bmiBlock: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  bmiTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bmiLabel: { ...IOS_TEXT.body, ...FONT.regular },
  bmiValue: { ...IOS_TEXT.body, ...FONT.semibold },
  bmiCat: { ...IOS_TEXT.footnote, ...FONT.semibold },
  bmiBarWrap: { position: 'relative', paddingBottom: 2 },
  bmiTrack: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2 },
  bmiSegment: { height: '100%' },
  bmiMarker: {
    position: 'absolute', top: -4, width: 14, height: 14, borderRadius: 7,
    backgroundColor: '#ffffff', borderWidth: 2.5, borderColor: '#333', marginLeft: -7,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 2, elevation: 3,
  },
});
