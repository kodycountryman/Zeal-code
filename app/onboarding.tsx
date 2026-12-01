import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Animated,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import Button from '@/components/Button';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import type { FitnessLevel } from '@/context/AppContext';
import { EQUIPMENT_CATEGORIES, EQUIPMENT_SETUP_OPTIONS, type EquipmentSetupKey } from '@/mocks/equipmentData';
import { type TrainingGoal as Goal } from '@/constants/fitnessGoals';
import { FONT } from '@/constants/typography';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PROFILE_SETUP_KEY } from '@/components/home/FinishProfileCard';

// ─────────────────────────────────────────────────────────────────
// Onboarding — four questions, then Home.
//
//   1 Name   2 Goal   3 Experience   4 Where you train (+ 5 Custom equipment)
//
// One question per screen on the theme's card color, a thin progress line, and
// a native glass Continue button on iOS 27+. Everything else (birthday, height,
// weight, notifications, Health) is asked later, in context, so people reach
// Home quickly; the sensible defaults below are used until then.
// ─────────────────────────────────────────────────────────────────

const ACCENT = '#f87116';

const DEFAULT_PROFILE = {
  dateOfBirth: '1995-06-01',
  heightFt: 5,
  heightIn: 10,
  weight: 160,
  sex: 'male' as const,
  workoutStyle: 'Strength',
};

const GOALS: { key: Goal; icon: AppIconName }[] = [
  { key: 'Build Muscle', icon: 'dumbbell' },
  { key: 'Get Stronger', icon: 'trending-up' },
  { key: 'Lose Weight', icon: 'flame' },
  { key: 'Better Conditioning', icon: 'activity' },
  { key: 'Improve Flexibility', icon: 'leaf' },
  { key: 'Sport Performance', icon: 'trophy' },
];

const LEVELS: { key: FitnessLevel; label: string; desc: string }[] = [
  { key: 'beginner', label: 'Beginner', desc: 'Less than 6 months of consistent training' },
  { key: 'intermediate', label: 'Intermediate', desc: '6 months to 2 years of consistent training' },
  { key: 'advanced', label: 'Advanced', desc: '2+ years of serious, consistent training' },
];

type Step = 'name' | 'goal' | 'level' | 'setup' | 'custom';

export default function OnboardingScreen() {
  const router = useRouter();
  const ctx = useAppContext();
  const { colors } = useZealTheme();

  const [step, setStep] = useState<Step>('name');
  const [name, setName] = useState(ctx.googlePrefill?.name ?? '');
  const [goal, setGoal] = useState<Goal | null>(null);
  const [level, setLevel] = useState<FitnessLevel | null>(null);
  const [setup, setSetup] = useState<EquipmentSetupKey | null>(null);
  const [customEquip, setCustomEquip] = useState<Record<string, number>>({});
  const [generating, setGenerating] = useState(false);

  const progressAnim = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(0)).current;
  const slideDir = useRef(1);

  // Progress counts the four questions; the Custom picker is part of the last one.
  const stepNumber = step === 'name' ? 1 : step === 'goal' ? 2 : step === 'level' ? 3 : 4;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: stepNumber / 4,
      duration: 300,
      useNativeDriver: false,
    }).start();
    contentAnim.setValue(slideDir.current * 32);
    Animated.timing(contentAnim, { toValue: 0, duration: 260, useNativeDriver: true }).start();
  }, [step, stepNumber, progressAnim, contentAnim]);

  const canContinue = useMemo(() => {
    switch (step) {
      case 'name': return name.trim().length > 0;
      case 'goal': return goal !== null;
      case 'level': return level !== null;
      case 'setup': return setup !== null;
      case 'custom': return true;
    }
  }, [step, name, goal, level, setup]);

  const finish = useCallback(async () => {
    setGenerating(true);
    try {
      const option = EQUIPMENT_SETUP_OPTIONS.find((o) => o.key === setup);
      const equipment = option?.equipment ?? customEquip;

      // Reset any previous user's data before applying this profile.
      await ctx.resetForNewUser();

      ctx.saveOnboardingProfile({
        userName: name.trim(),
        userPhotoUri: ctx.googlePrefill?.photoUri ?? null,
        dateOfBirth: DEFAULT_PROFILE.dateOfBirth,
        heightFt: DEFAULT_PROFILE.heightFt,
        heightIn: DEFAULT_PROFILE.heightIn,
        weight: DEFAULT_PROFILE.weight,
        sex: DEFAULT_PROFILE.sex,
        fitnessLevel: level ?? 'beginner',
        trainingGoals: [goal ?? 'Build Muscle'],
        workoutStyle: DEFAULT_PROFILE.workoutStyle,
        selectedEquipment: equipment,
        gymType: setup === 'commercial' ? 'commercial' : 'home',
        warmUp: true,
        coolDown: true,
        recovery: false,
        addCardio: false,
        coreFinisher: false,
        healthSyncEnabled: ctx.healthSyncEnabled,
        healthConnected: ctx.healthConnected,
      });

      ctx.completeOnboarding();
      // The questions skipped here are asked later from a Home card.
      AsyncStorage.setItem(PROFILE_SETUP_KEY, JSON.stringify({ done: [] })).catch(() => {});
      setGenerating(false);

      // If RN's navigation stalls, force the replace so the user always lands on Home.
      const safetyTimer = setTimeout(() => router.replace('/(tabs)'), 4000);
      requestAnimationFrame(() => {
        clearTimeout(safetyTimer);
        router.replace('/(tabs)');
      });
    } catch (e) {
      console.error('[Onboarding] Failed to save profile:', e);
      setGenerating(false);
      Alert.alert('Something went wrong', "We couldn't save your profile. Please try again.", [{ text: 'OK' }]);
    }
  }, [ctx, name, goal, level, setup, customEquip, router]);

  const goNext = useCallback(() => {
    slideDir.current = 1;
    switch (step) {
      case 'name': setStep('goal'); break;
      case 'goal': setStep('level'); break;
      case 'level': setStep('setup'); break;
      case 'setup':
        if (setup === 'custom') setStep('custom');
        else void finish();
        break;
      case 'custom': void finish(); break;
    }
  }, [step, setup, finish]);

  const goBack = useCallback(() => {
    slideDir.current = -1;
    switch (step) {
      case 'goal': setStep('name'); break;
      case 'level': setStep('goal'); break;
      case 'setup': setStep('level'); break;
      case 'custom': setStep('setup'); break;
    }
  }, [step]);

  const continueLabel =
    step === 'custom' || (step === 'setup' && setup !== 'custom') ? 'Start Training' : 'Continue';

  if (generating) {
    return (
      <View style={[styles.generating, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={ACCENT} />
        <Text style={[styles.generatingTitle, { color: colors.text }]}>
          Building your first workout, {name.trim()}...
        </Text>
        <Text style={[styles.generatingSub, { color: colors.textSecondary }]}>
          Calibrating your personalized training engine
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <SafeAreaView style={styles.safe}>
        <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
          <Animated.View
            style={[
              styles.progressFill,
              { width: progressAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
            ]}
          />
        </View>

        <View style={styles.navRow}>
          {step !== 'name' ? (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={goBack}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              testID="onboarding-back"
              accessibilityLabel="Back"
            >
              <PlatformIcon name="arrow-left" size={22} color={colors.text} strokeWidth={2} />
            </TouchableOpacity>
          ) : (
            <View style={styles.backBtn} />
          )}
        </View>

        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Animated.View
            style={[
              styles.flex,
              {
                opacity: contentAnim.interpolate({ inputRange: [-32, 0, 32], outputRange: [0, 1, 0] }),
                transform: [{ translateX: contentAnim }],
              },
            ]}
          >
            {step === 'name' && <NameStep name={name} onChange={setName} onSubmit={goNext} />}
            {step === 'goal' && <GoalStep value={goal} onChange={setGoal} />}
            {step === 'level' && <LevelStep value={level} onChange={setLevel} />}
            {step === 'setup' && <SetupStep value={setup} onChange={setSetup} />}
            {step === 'custom' && <CustomEquipmentStep value={customEquip} onChange={setCustomEquip} />}
          </Animated.View>

          <View style={styles.bottomBar}>
            <Button
              label={continueLabel}
              onPress={goNext}
              size="lg"
              fullWidth
              disabled={!canContinue}
              testID="onboarding-continue"
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

// ─── Shared pieces ───────────────────────────────────────────────

function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.heading}>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
    </View>
  );
}

/** A selectable row/card: the theme's card color, an accent ring and a check when chosen. */
function ChoiceCard({
  selected, onPress, children, style,
}: {
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
  style?: object;
}) {
  const { colors } = useZealTheme();
  return (
    <TouchableOpacity
      style={[
        styles.choice,
        { backgroundColor: colors.card, borderColor: selected ? ACCENT : 'transparent' },
        style,
      ]}
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      {children}
    </TouchableOpacity>
  );
}

// ─── Steps ───────────────────────────────────────────────────────

function NameStep({ name, onChange, onSubmit }: { name: string; onChange: (v: string) => void; onSubmit: () => void }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.step}>
      <Heading title="What should we call you?" subtitle="We'll use this to personalize your experience." />
      <TextInput
        style={[styles.nameInput, { backgroundColor: colors.card, color: colors.text }]}
        placeholder="First name"
        placeholderTextColor={colors.textSecondary}
        value={name}
        onChangeText={onChange}
        returnKeyType="next"
        onSubmitEditing={onSubmit}
        autoFocus
        autoCapitalize="words"
        autoCorrect={false}
        selectionColor={ACCENT}
      />
    </View>
  );
}

function GoalStep({ value, onChange }: { value: Goal | null; onChange: (v: Goal) => void }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.step}>
      <Heading title="What's your main goal?" subtitle="You can change this any time." />
      <View style={styles.goalGrid}>
        {GOALS.map((g) => {
          const selected = value === g.key;
          return (
            <ChoiceCard key={g.key} selected={selected} onPress={() => onChange(g.key)} style={styles.goalCard}>
              <PlatformIcon name={g.icon} size={26} color={selected ? ACCENT : colors.textSecondary} strokeWidth={2} />
              <Text style={[styles.goalLabel, { color: colors.text }]}>{g.key}</Text>
            </ChoiceCard>
          );
        })}
      </View>
    </View>
  );
}

function LevelStep({ value, onChange }: { value: FitnessLevel | null; onChange: (v: FitnessLevel) => void }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.step}>
      <Heading title="What's your experience level?" subtitle="This sets how hard your first workouts are." />
      <View style={styles.list}>
        {LEVELS.map((l) => (
          <ChoiceCard key={l.key} selected={value === l.key} onPress={() => onChange(l.key)}>
            <View style={styles.flex}>
              <Text style={[styles.choiceTitle, { color: colors.text }]}>{l.label}</Text>
              <Text style={[styles.choiceDesc, { color: colors.textSecondary }]}>{l.desc}</Text>
            </View>
            {value === l.key && <PlatformIcon name="check" size={20} color={ACCENT} strokeWidth={3} />}
          </ChoiceCard>
        ))}
      </View>
    </View>
  );
}

function SetupStep({ value, onChange }: { value: EquipmentSetupKey | null; onChange: (v: EquipmentSetupKey) => void }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.step}>
      <Heading title="Where do you train?" subtitle="We'll build workouts around what you actually have." />
      <View style={styles.list}>
        {EQUIPMENT_SETUP_OPTIONS.map((o) => {
          const selected = value === o.key;
          return (
            <ChoiceCard key={o.key} selected={selected} onPress={() => onChange(o.key)}>
              <View style={[styles.iconWrap, { backgroundColor: selected ? `${ACCENT}22` : colors.background }]}>
                <PlatformIcon name={o.icon} size={20} color={selected ? ACCENT : colors.textSecondary} strokeWidth={2} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.choiceTitle, { color: colors.text }]}>{o.label}</Text>
                <Text style={[styles.choiceDesc, { color: colors.textSecondary }]} numberOfLines={2}>{o.desc}</Text>
              </View>
              {selected && <PlatformIcon name="check" size={20} color={ACCENT} strokeWidth={3} />}
            </ChoiceCard>
          );
        })}
      </View>
    </View>
  );
}

function CustomEquipmentStep({
  value, onChange,
}: {
  value: Record<string, number>;
  onChange: (v: Record<string, number>) => void;
}) {
  const { colors } = useZealTheme();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const total = Object.values(value).filter((v) => v > 0).length;

  return (
    <View style={styles.step}>
      <Heading
        title="What do you have?"
        subtitle={total > 0 ? `${total} item${total !== 1 ? 's' : ''} selected` : 'Tap a category, then tick your equipment.'}
      />
      <ScrollView style={styles.flex} showsVerticalScrollIndicator={false} contentContainerStyle={styles.customList}>
        {EQUIPMENT_CATEGORIES.map((cat) => {
          const selectedInCat = cat.items.filter((i) => (value[i.id] ?? 0) > 0).length;
          const open = expanded[cat.id] ?? false;
          return (
            <View key={cat.id} style={[styles.category, { backgroundColor: colors.card }]}>
              <TouchableOpacity
                style={styles.categoryHeader}
                onPress={() => setExpanded((p) => ({ ...p, [cat.id]: !p[cat.id] }))}
                activeOpacity={0.7}
              >
                <Text style={[styles.categoryName, { color: colors.text }]}>{cat.name}</Text>
                <View style={styles.categoryRight}>
                  {selectedInCat > 0 && <Text style={styles.categoryCount}>{selectedInCat}</Text>}
                  <PlatformIcon name={open ? 'chevron-up' : 'chevron-down'} size={17} color={colors.textSecondary} />
                </View>
              </TouchableOpacity>
              {open && cat.items.map((item) => {
                const on = (value[item.id] ?? 0) > 0;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.itemRow, { borderTopColor: colors.border }]}
                    onPress={() => onChange({ ...value, [item.id]: on ? 0 : 1 })}
                    activeOpacity={0.6}
                  >
                    <Text style={[styles.itemName, { color: on ? colors.text : colors.textSecondary }]}>{item.name}</Text>
                    <View style={[styles.checkbox, { borderColor: on ? ACCENT : colors.border, backgroundColor: on ? ACCENT : 'transparent' }]}>
                      {on && <PlatformIcon name="check" size={12} color="#fff" strokeWidth={3} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  flex: { flex: 1 },
  progressTrack: { height: 2 },
  progressFill: { height: 2, backgroundColor: ACCENT },
  navRow: { height: 44, paddingHorizontal: 16, justifyContent: 'center' },
  backBtn: { width: 36, height: 36, alignItems: 'flex-start', justifyContent: 'center' },
  step: { flex: 1, paddingHorizontal: 20, paddingTop: 4, gap: 24 },
  heading: { gap: 8 },
  title: { fontSize: 32, lineHeight: 38, letterSpacing: -0.5, ...FONT.bold },
  subtitle: { fontSize: 16, lineHeight: 22, ...FONT.regular },
  nameInput: { height: 58, borderRadius: 18, paddingHorizontal: 18, fontSize: 20, ...FONT.medium },
  list: { gap: 10 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  choiceTitle: { fontSize: 17, ...FONT.semibold },
  choiceDesc: { fontSize: 14, lineHeight: 19, marginTop: 2, ...FONT.regular },
  iconWrap: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  goalCard: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 18,
  },
  goalLabel: { fontSize: 16, ...FONT.semibold },
  customList: { gap: 10, paddingBottom: 16 },
  category: { borderRadius: 18, overflow: 'hidden' },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  categoryName: { fontSize: 16, ...FONT.semibold },
  categoryRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryCount: { color: ACCENT, fontSize: 14, ...FONT.semibold },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  itemName: { fontSize: 15, ...FONT.regular, flex: 1, paddingRight: 12 },
  checkbox: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  bottomBar: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  generating: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 32 },
  generatingTitle: { fontSize: 22, textAlign: 'center', ...FONT.bold },
  generatingSub: { fontSize: 15, textAlign: 'center', ...FONT.regular },
});
