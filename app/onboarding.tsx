import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { PlatformIcon } from '@/components/PlatformIcon';
import BrandButton from '@/components/ui/BrandButton';
import { Face, SHORT_SCREEN, TallCard, WideCard, type CardField } from '@/components/onboarding/MemberCard';
import { FIRST_WEIGHTS, FLAT, MOST_BEATS, beats, goalShape, levelShape, readyShape, runningGoalShape, runsNowShape, setupShape, sideShape } from '@/components/onboarding/lineShapes';
import { useAppContext } from '@/context/AppContext';
import type { FitnessLevel, Sex } from '@/context/AppContext';
import WheelPicker from '@/components/WheelPicker';
import { UNANSWERED_BODY } from '@/constants/profileDefaults';
import { EQUIPMENT_SETUP_OPTIONS, type EquipmentSetupKey } from '@/mocks/equipmentData';
import { signUpEquipment } from '@/services/equipment';
import { TILES, TILE_GROUPS, exerciseCount, tileDetail, tileOn, toggleTile } from '@/services/gyms';
import { TRAINING_GOAL_KEYS, type TrainingGoal as Goal } from '@/constants/fitnessGoals';
import {
  RUNNING_GOAL_KEYS, RUNNING_GOAL_NOTE, RUNS_NOW, RUNS_NOW_LABEL, RUNS_NOW_SHORT, SIDES, SIDE_LABEL, SIDE_NOTE, SIDE_TITLE,
  type RunningGoal, type RunsNow, type Side,
} from '@/constants/sides';
import { goalEffect } from '@/services/goalRules';
import { saveAvatarPhoto } from '@/services/avatarPhoto';
import { askChoice, notice } from '@/services/confirm';
import { brandType, dawn, onDark } from '@/theme/brand';
import { haptic } from '@/theme/motion';
import { radius, space, circle, TOUCH_MIN, iconSize } from '@/theme/shape';
import { FONT, IOS_TEXT, text } from '@/theme/type';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PROFILE_SETUP_KEY } from '@/components/home/FinishProfileCard';

// ─────────────────────────────────────────────────────────────────
// Onboarding: five questions, then Home. "Your card at sunrise".
//
//   1 Name (+ a photo, optional)   2 Lift, run or both, then the goal   3 Experience
//   4 Sex and weight (can be skipped)   5 Where you train (+ Anything missing?)
//
// Someone who only runs gets four: a running goal in 2, and How often do you run? as 4. Where they train is asked
// the first time they start a workout.
//
// A member card (components/onboarding) stays at the top and fills in as you
// answer. A glowing line runs across it: your name gives it a heartbeat, your
// goal bends it into a barbell, a flame, a flag, and every answer brings the
// sunrise closer. On the finished card your photo is the sun. Sex and weight
// never go on the card.
//
// Always dark, like Login. Everything else (birthday, height, notifications,
// Health) is asked later, in context, so people reach Home quickly; the
// sensible defaults below are used until then.
// ─────────────────────────────────────────────────────────────────

const DEFAULT_PROFILE = {
  dateOfBirth: '1995-06-01',
  heightFt: 5,
  heightIn: 10,
  workoutStyle: 'Strength',
};

const LEVELS: { key: FitnessLevel; label: string; desc: string }[] = [
  { key: 'beginner', label: 'Beginner', desc: 'Less than 6 months' },
  { key: 'intermediate', label: 'Intermediate', desc: '6 months to 2 years' },
  { key: 'advanced', label: 'Advanced', desc: 'More than 2 years' },
];

const SEXES: { key: Sex; label: string }[] = [
  { key: 'female', label: 'Female' },
  { key: 'male', label: 'Male' },
  { key: 'prefer_not', label: 'Prefer not to say' },
];
const POUNDS = Array.from({ length: 321 }, (_, i) => i + 80);

const STEPS = ['name', 'goal', 'level', 'body', 'setup'] as const;
const RUN_STEPS = ['name', 'goal', 'level', 'runs'] as const;
type Question = typeof STEPS[number] | typeof RUN_STEPS[number];
type Step = Question | 'photo' | 'side' | 'gear';
/** The question each extra page belongs to. */
const PART_OF: Partial<Record<Step, Question>> = { photo: 'name', side: 'goal', gear: 'setup' };
const RUNS_NOTE: Record<RunsNow, string> = { none: 'Starts with run and walk', some: 'Starts around 2 miles', often: 'Starts around 3 miles' };
const FIRST_NOTE: Record<Side, string> = { lift: 'Your first workout is ready.', run: 'Your first run is ready.', both: 'Your first workout and your first run are ready.' };
/** Lift, run or both moves on by itself, once the card has shown the answer. */
const SIDE_PAUSE = 450;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Trains at" on the card, where the answer's own name wouldn't read as a place. */
const PLACE: Partial<Record<EquipmentSetupKey, string>> = { bodyweight: 'Anywhere' };
const SETTLE = Easing.bezier(0.16, 1, 0.3, 1);

export default function OnboardingScreen() {
  const router = useRouter();
  const ctx = useAppContext();
  const still = useReducedMotion();

  const [step, setStep] = useState<Step>('name');
  const [name, setName] = useState(ctx.googlePrefill?.name ?? '');
  // Kept aside until the end: saving it now would replace the photo of a profile this person may still go back to.
  const [photo, setPhoto] = useState<string | null>(ctx.googlePrefill?.photoUri ?? null);
  const [side, setSide] = useState<Side | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [runGoal, setRunGoal] = useState<RunningGoal | null>(null);
  const [runsNow, setRunsNow] = useState<RunsNow | null>(null);
  const [level, setLevel] = useState<FitnessLevel | null>(null);
  const [sex, setSex] = useState<Sex | null>(null);
  const [weight, setWeight] = useState(150);
  const [bodySkipped, setBodySkipped] = useState(false);
  const [setup, setSetup] = useState<EquipmentSetupKey | null>(null);
  const [gear, setGear] = useState<Record<string, number>>({});
  /** The rows the chosen gym type starts with: they stay listed when unticked. */
  const [gearRows, setGearRows] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);

  const contentAnim = useRef(new Animated.Value(0)).current;
  const readyAnim = useRef(new Animated.Value(0)).current;
  const slideDir = useRef(1);

  // Progress counts the questions; the photo, the side and the equipment list belong to theirs.
  const runner = side === 'run';
  const questions: readonly Question[] = runner ? RUN_STEPS : STEPS;
  const stepNumber = questions.indexOf(PART_OF[step] ?? (step as Question)) + 1;
  const firstName = name.trim().split(/\s+/)[0] ?? '';
  const called = firstName.length > 0 && firstName.length <= 14 ? firstName : null;

  useEffect(() => {
    if (still) return;
    contentAnim.setValue(slideDir.current * 32);
    Animated.timing(contentAnim, { toValue: 0, duration: 320, easing: SETTLE, useNativeDriver: true }).start();
  }, [step, contentAnim, still]);

  const letters = Math.min(MOST_BEATS, firstName.length);
  const shape = useMemo(() => {
    switch (step) {
      case 'name': return beats(letters);
      case 'photo': return FLAT;
      case 'side': return side ? sideShape(side) : FLAT;
      case 'goal': return runner ? (runGoal ? runningGoalShape(runGoal) : FLAT) : goal ? goalShape(goal) : FLAT;
      case 'level': return level ? levelShape(level) : FLAT;
      case 'runs': return runsNow ? runsNowShape(runsNow) : FLAT;
      case 'body': return FIRST_WEIGHTS;
      case 'setup': return setup ? setupShape(setup) : FLAT;
      case 'gear': return setup ? setupShape(setup) : FLAT;
    }
  }, [step, letters, side, runner, goal, runGoal, level, runsNow, setup]);

  const canContinue = useMemo(() => {
    switch (step) {
      case 'name': return name.trim().length > 0;
      case 'photo': return true;
      case 'side': return side !== null;
      case 'goal': return runner ? runGoal !== null : goal !== null;
      case 'level': return level !== null;
      case 'runs': return runsNow !== null;
      case 'body': return sex !== null;
      case 'setup': return setup !== null;
      case 'gear': return true;
    }
  }, [step, name, side, runner, goal, runGoal, level, runsNow, sex, setup]);

  const pickPhoto = useCallback(async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (!result.canceled && result.assets[0]) { setPhoto(result.assets[0].uri); haptic.success(); }
    } catch (e) {
      __DEV__ && console.warn('[Onboarding] photo picker failed:', e);
      void notice('Photos didn\'t open', 'You can add a photo later from your profile.');
    }
  }, []);

  const changePhoto = useCallback(() => {
    askChoice('Profile photo', undefined, [
      { label: 'Choose another', onPress: () => void pickPhoto() },
      { label: 'Remove photo', destructive: true, onPress: () => setPhoto(null) },
    ]);
  }, [pickPhoto]);

  // Saving the profile changes the context, so `finish` calls whichever version is current by then.
  const completeRef = useRef(ctx.completeOnboarding);
  completeRef.current = ctx.completeOnboarding;

  const finish = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      // Answers given before changing to Run on the way back don't count.
      const place = runner ? null : setup;
      const equipment = signUpEquipment(runner ? 'bodyweight' : setup, gear);

      const answered = !runner && !bodySkipped && sex !== null;
      const body = answered ? { sex, weight } : UNANSWERED_BODY;

      // Reset any previous user's data before applying this profile.
      await ctx.resetForNewUser();
      const photoUri = photo && photo !== ctx.googlePrefill?.photoUri ? await saveAvatarPhoto(photo) : photo;

      ctx.saveOnboardingProfile({
        userName: name.trim(),
        userPhotoUri: photoUri,
        dateOfBirth: DEFAULT_PROFILE.dateOfBirth,
        heightFt: DEFAULT_PROFILE.heightFt,
        heightIn: DEFAULT_PROFILE.heightIn,
        weight: body.weight,
        sex: body.sex,
        fitnessLevel: level ?? 'beginner',
        trainingGoals: runner ? [] : [goal ?? 'Build Muscle'],
        sides: { pick: side ?? 'both', runningGoal: runner ? runGoal : null, runsNow: runner ? runsNow : null, askGym: runner, asked: true, askedOn: null },
        workoutStyle: DEFAULT_PROFILE.workoutStyle,
        selectedEquipment: equipment,
        gymName: place && place !== 'bodyweight' ? EQUIPMENT_SETUP_OPTIONS.find((o) => o.key === place)!.label : null,
        warmUp: true,
        coolDown: true,
        recovery: false,
        addCardio: false,
        coreFinisher: false,
        healthSyncEnabled: ctx.healthSyncEnabled,
        healthConnected: ctx.healthConnected,
      });

      // The questions skipped here are asked later from a Home card.
      AsyncStorage.setItem(PROFILE_SETUP_KEY, JSON.stringify({ done: answered ? ['sex', 'weight'] : [] })).catch(() => {});

      // Marking it complete is what lets the root layout leave this screen.
      completeRef.current();
      router.replace('/(tabs)');
    } catch (e) {
      console.error('[Onboarding] Failed to save profile:', e);
      setSaving(false);
      void notice('Something went wrong', "We couldn't save your profile. Please try again.");
    }
  }, [ctx, name, photo, side, runner, goal, runGoal, level, runsNow, sex, weight, bodySkipped, setup, gear, router, saving]);

  /** All answered: the sun comes up on the finished card. */
  const showCard = useCallback(() => {
    setReady(true);
    haptic.success();
    Animated.timing(readyAnim, { toValue: 1, duration: still ? 0 : 700, easing: SETTLE, useNativeDriver: true }).start();
  }, [readyAnim, still]);

  const goNext = useCallback(() => {
    slideDir.current = 1;
    switch (step) {
      case 'name': Keyboard.dismiss(); setStep('photo'); break;
      case 'photo': setStep('side'); break;
      case 'side': setStep('goal'); break;
      case 'goal': setStep('level'); break;
      case 'level': setStep(runner ? 'runs' : 'body'); break;
      case 'runs': showCard(); break;
      case 'body': setBodySkipped(false); setStep('setup'); break;
      case 'setup':
        if (setup === 'bodyweight') showCard();
        else setStep('gear');
        break;
      case 'gear': showCard(); break;
    }
  }, [step, runner, setup, showCard]);

  const pauseRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelPause = () => { if (pauseRef.current) clearTimeout(pauseRef.current); };
  useEffect(() => cancelPause, []);
  /** One tap: the card shows the answer, then the goals for it slide in. */
  const pickSide = useCallback((picked: Side) => {
    setSide(picked);
    cancelPause();
    pauseRef.current = setTimeout(() => { slideDir.current = 1; setStep('goal'); }, SIDE_PAUSE);
  }, []);

  const goBack = useCallback(() => {
    cancelPause();
    slideDir.current = -1;
    switch (step) {
      case 'photo': setStep('name'); break;
      case 'side': setStep('photo'); break;
      case 'goal': setStep('side'); break;
      case 'level': setStep('goal'); break;
      case 'runs':
      case 'body': setStep('level'); break;
      case 'setup': setStep('body'); break;
      case 'gear': setStep('setup'); break;
    }
  }, [step]);

  const skipBody = useCallback(() => {
    slideDir.current = 1;
    setBodySkipped(true);
    setStep('setup');
  }, []);

  /** A different gym type starts its list over; the same one keeps any changes. */
  const pickSetup = useCallback((key: EquipmentSetupKey) => {
    if (key === setup) return;
    const start = EQUIPMENT_SETUP_OPTIONS.find((o) => o.key === key)!.equipment;
    setSetup(key);
    setGear({ ...start });
    setGearRows(key === 'bodyweight' ? [] : TILES.filter((t) => tileOn(start, t)).map((t) => t.id));
  }, [setup]);

  const levelLabel = LEVELS.find((l) => l.key === level)?.label;
  const setupLabel = setup && (PLACE[setup] ?? EQUIPMENT_SETUP_OPTIONS.find((o) => o.key === setup)?.label);
  const fields: CardField[] = [
    { label: 'Goal', value: runner ? runGoal : goal, active: step === 'goal' },
    { label: 'Level', value: levelLabel, active: step === 'level' },
    runner ? { label: 'Runs now', value: runsNow && RUNS_NOW_SHORT[runsNow], active: step === 'runs' } : { label: 'Trains at', value: setupLabel, active: PART_OF[step] === 'setup' || step === 'setup' },
  ];
  const light = (stepNumber - 1 + (step === 'photo' ? 0.8 : step === 'side' ? 0 : canContinue ? 0.6 : 0)) / (questions.length + 0.5);
  const kind = { value: side && SIDE_TITLE[side], active: step === 'side' };

  if (ready) {
    const today = new Date();
    return (
      <View style={styles.root}>
        <StatusBar barStyle="light-content" />
        <SafeAreaView style={styles.safe}>
          <FinishedCard
            enter={readyAnim}
            card={(room) => (
              <TallCard
                height={room} name={firstName} kind={SIDE_TITLE[side ?? 'both']} photo={photo} shape={readyShape(side ?? 'both')} from={light}
                fields={[...fields.map((f) => ({ ...f, active: false })), { label: 'Member since', value: `${MONTHS[today.getMonth()]} ${today.getFullYear()}` }]}
              />
            )}
          />
          <Animated.View style={[styles.readyWords, { opacity: readyAnim }]}>
            <Text style={styles.readyTitle} accessibilityRole="header">{called ? `It's yours, ${called}.` : "It's yours."}</Text>
            <Text style={styles.readyNote}>{FIRST_NOTE[side ?? 'both']}</Text>
          </Animated.View>
          <View style={styles.bottomBar}>
            <BrandButton label="Start Training" onPress={() => void finish()} disabled={saving} testID="onboarding-start" />
            {!photo && <TextButton label="Add a Photo" onPress={() => void pickPhoto()} disabled={saving} testID="onboarding-late-photo" />}
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={styles.safe}>
        <View style={styles.navRow}>
          {step !== 'name' ? (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={goBack}
              testID="onboarding-back"
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <PlatformIcon name="arrow-left" size={22} color={dawn.ink} strokeWidth={2} />
            </TouchableOpacity>
          ) : (
            <View style={styles.backBtn} />
          )}
          <Text style={styles.count} accessibilityLabel={`Question ${stepNumber} of ${questions.length}`}>{stepNumber} of {questions.length}</Text>
        </View>

        <View style={styles.card}>
          <WideCard name={firstName} kind={kind} photo={photo} fields={fields} shape={shape} light={light} />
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
            {step === 'name' && <NameStep name={name} onChange={setName} onSubmit={() => { if (canContinue) goNext(); }} />}
            {step === 'photo' && <PhotoStep who={called} photo={photo} onPress={() => (photo ? changePhoto() : void pickPhoto())} />}
            {step === 'side' && <SideStep value={side} onChange={pickSide} />}
            {step === 'goal' && (runner
              ? <GoalStep goals={RUNNING_GOAL_KEYS} value={runGoal} onChange={setRunGoal} note={runGoal ? RUNNING_GOAL_NOTE[runGoal] : 'It shapes the runs you get.'} />
              : <GoalStep goals={TRAINING_GOAL_KEYS} value={goal} onChange={setGoal} note={goal ? sentence(goalEffect(goal)) : 'It shapes every workout you get.'} />)}
            {step === 'level' && <LevelStep value={level} onChange={setLevel} />}
            {step === 'runs' && <RunsStep value={runsNow} onChange={setRunsNow} />}
            {step === 'body' && <BodyStep sex={sex} onSex={setSex} weight={weight} onWeight={setWeight} />}
            {step === 'setup' && <SetupStep value={setup} onChange={pickSetup} />}
            {step === 'gear' && <GearStep place={setupLabel ?? ''} rows={gearRows} value={gear} onChange={setGear} />}
          </Animated.View>

          <View style={styles.bottomBar}>
            {step === 'photo' && !photo ? (<>
              <BrandButton label="Add a Photo" onPress={() => void pickPhoto()} testID="onboarding-photo" />
              <TextButton label="Skip for Now" onPress={goNext} testID="onboarding-skip-photo" />
            </>) : step === 'side' ? null : (<>
              <BrandButton label="Continue" onPress={goNext} disabled={!canContinue} testID="onboarding-continue" />
              {step === 'photo' && <TextButton label="Change Photo" onPress={changePhoto} testID="onboarding-change-photo" />}
              {step === 'body' && <TextButton label="Skip" onPress={skipBody} testID="onboarding-skip-body" />}
            </>)}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

// ─── Shared pieces ───────────────────────────────────────────────

/** iPhone SE and the like: the card, the question and the button share very little room, so everything sits closer. */
const useShortScreen = () => useWindowDimensions().height < SHORT_SCREEN;

/** The quiet second choice under the big button. */
function TextButton({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID: string }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} style={styles.textButton} activeOpacity={0.7} accessibilityRole="button" testID={testID}>
      <Text style={styles.textButtonLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Gives the finished card whatever room the words and buttons leave, and lifts it into place. */
function FinishedCard({ enter, card }: { enter: Animated.Value; card: (room: number) => React.ReactNode }) {
  const [room, setRoom] = useState(0);
  return (
    <Animated.View
      onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
      style={[styles.finished, {
        opacity: enter.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
      }]}
    >
      {room > 0 && card(room)}
    </Animated.View>
  );
}

function StepPage({ children }: { children: React.ReactNode }) {
  return <View style={[styles.step, useShortScreen() && styles.stepShort]}>{children}</View>;
}

/** An answer as a pill, for short words that can share a line. */
function Pill({ label, selected, onPress, tight }: { label: string; selected: boolean; onPress: () => void; tight?: boolean }) {
  return (
    <TouchableOpacity
      style={[styles.pill, tight && styles.pillTight, selected && styles.pillPicked]}
      onPress={() => { haptic.select(); onPress(); }}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Text style={[styles.pillLabel, selected && styles.pillLabelPicked]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.heading}>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

/** One answer: big words on the dark ground, lit when picked. */
function Answer({ label, note, selected, onPress }: { label: string; note?: string; selected: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.answer, selected && styles.answerPicked]}
      onPress={() => { haptic.select(); onPress(); }}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <View style={styles.flex}>
        <Text style={styles.answerLabel}>{label}</Text>
        {note ? <Text style={styles.answerNote}>{note}</Text> : null}
      </View>
      {selected && <PlatformIcon name="check" size={iconSize.md} color={dawn.line} strokeWidth={3} />}
    </TouchableOpacity>
  );
}

function Answers({ children }: { children: React.ReactNode }) {
  return <ScrollView style={styles.flex} contentContainerStyle={styles.answers} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>{children}</ScrollView>;
}

// ─── Steps ───────────────────────────────────────────────────────

function NameStep({ name, onChange, onSubmit }: { name: string; onChange: (v: string) => void; onSubmit: () => void }) {
  const short = useShortScreen();
  return (
    <StepPage>
      <Heading title="What should we call you?" />
      <TextInput
        style={[styles.nameInput, short && styles.nameInputShort]}
        placeholder="First name"
        placeholderTextColor={onDark(0.5)}
        accessibilityLabel="First name"
        value={name}
        onChangeText={onChange}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={onSubmit}
        autoFocus
        autoCapitalize="words"
        autoCorrect={false}
        keyboardAppearance="dark"
        maxLength={40}
        selectionColor={dawn.line}
      />
    </StepPage>
  );
}

function PhotoStep({ who, photo, onPress }: { who: string | null; photo: string | null; onPress: () => void }) {
  const size = useShortScreen() ? 132 : 168;
  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.photoStep} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={styles.photo} accessibilityRole="button" accessibilityLabel={photo ? 'Change your photo' : 'Add a photo'}>
        <Face size={size} uri={photo} ring={photo ? dawn.line : onDark(0.35)} ringWidth={photo ? 3 : 2} />
      </TouchableOpacity>
      <Heading
        title={photo ? (who ? `Looking good, ${who}` : 'Looking good') : 'Put a face on your card'}
        subtitle={photo ? 'You can change it any time.' : 'Optional. You can add or change it any time.'}
      />
    </ScrollView>
  );
}

const sentence = (words: string) => (words ? `${words[0].toUpperCase()}${words.slice(1)}.` : '');

/** One tap and it moves on, so there is no Continue. */
function SideStep({ value, onChange }: { value: Side | null; onChange: (v: Side) => void }) {
  return (
    <StepPage>
      <Heading title="Do you lift, run or both?" subtitle="Home follows it. Change it any time." />
      <Answers>
        {SIDES.map((s) => <Answer key={s} label={SIDE_LABEL[s]} note={SIDE_NOTE[s]} selected={value === s} onPress={() => onChange(s)} />)}
      </Answers>
    </StepPage>
  );
}

function RunsStep({ value, onChange }: { value: RunsNow | null; onChange: (v: RunsNow) => void }) {
  return (
    <StepPage>
      <Heading title="How often do you run?" subtitle="It sets your first run." />
      <Answers>
        {RUNS_NOW.map((r) => <Answer key={r} label={RUNS_NOW_LABEL[r]} note={RUNS_NOTE[r]} selected={value === r} onPress={() => onChange(r)} />)}
      </Answers>
    </StepPage>
  );
}

function GoalStep<G extends string>({ goals, value, onChange, note }: { goals: readonly G[]; value: G | null; onChange: (v: G) => void; note: string }) {
  const short = useShortScreen();
  return (
    <StepPage>
      <Heading
        title="What's your main goal?"
        subtitle={note}
      />
      <ScrollView style={styles.flex} contentContainerStyle={[styles.pills, short && styles.pillsShort]} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
        {goals.map((g) => <Pill key={g} label={g} selected={value === g} onPress={() => onChange(g)} />)}
      </ScrollView>
    </StepPage>
  );
}

function LevelStep({ value, onChange }: { value: FitnessLevel | null; onChange: (v: FitnessLevel) => void }) {
  return (
    <StepPage>
      <Heading title="What's your experience?" subtitle="It sets how hard you start." />
      <Answers>
        {LEVELS.map((l) => <Answer key={l.key} label={l.label} note={l.desc} selected={value === l.key} onPress={() => onChange(l.key)} />)}
      </Answers>
    </StepPage>
  );
}

function BodyStep({ sex, onSex, weight, onWeight }: { sex: Sex | null; onSex: (v: Sex) => void; weight: number; onWeight: (v: number) => void }) {
  const short = useShortScreen();
  return (
    <StepPage>
      <Heading title="Set your starting weights" subtitle="Your sex and weight only set your first weights. They never show on your card." />
      <Answers>
        {/* On a small screen the three share one line, so the weight wheel is in sight. */}
        {short
          ? <View style={styles.pillRow}>{SEXES.map((s) => <Pill key={s.key} tight label={s.label} selected={sex === s.key} onPress={() => onSex(s.key)} />)}</View>
          : SEXES.map((s) => <Answer key={s.key} label={s.label} selected={sex === s.key} onPress={() => onSex(s.key)} />)}
        <View style={styles.weightRow}>
          <Text style={[styles.answerLabel, styles.flex]}>Weight</Text>
          <WheelPicker values={POUNDS} selectedValue={weight} onValueChange={onWeight} formatValue={(v) => `${v} lb`} width={130} textColor={dawn.ink} mutedColor={dawn.sub} accentColor={dawn.line} bgColor={dawn.ground} />
        </View>
      </Answers>
    </StepPage>
  );
}

function SetupStep({ value, onChange }: { value: EquipmentSetupKey | null; onChange: (v: EquipmentSetupKey) => void }) {
  return (
    <StepPage>
      <Heading title="Where do you train?" subtitle="Workouts are built around what you have." />
      <Answers>
        {EQUIPMENT_SETUP_OPTIONS.map((o) => <Answer key={o.key} label={o.label} note={o.desc} selected={value === o.key} onPress={() => onChange(o.key)} />)}
      </Answers>
    </StepPage>
  );
}

/** What that kind of gym usually has, ticked, ready to have things taken off or added. */
function GearStep({ place, rows, value, onChange }: {
  place: string;
  rows: string[];
  value: Record<string, number>;
  onChange: (v: Record<string, number>) => void;
}) {
  const [all, setAll] = useState(false);
  const { can, total } = exerciseCount(value);
  const groups = all ? TILE_GROUPS : [{ name: '', tiles: TILES.filter((t) => rows.includes(t.id)) }];

  return (
    <StepPage>
      <Heading title="Anything missing?" subtitle={`A ${place.toLowerCase()} usually has these. Tap to remove.`} />
      <ScrollView style={styles.flex} showsVerticalScrollIndicator={false} contentContainerStyle={styles.answers}>
        {groups.map((group) => (
          <View key={group.name}>
            {group.name ? <Text style={styles.groupName} accessibilityRole="header">{group.name}</Text> : null}
            {group.tiles.map((t) => {
              const on = tileOn(value, t);
              const note = tileDetail(value, t);
              return (
                <TouchableOpacity
                  key={t.id}
                  style={styles.gearRow}
                  onPress={() => { haptic.select(); onChange(toggleTile(value, t)); }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  activeOpacity={0.6}
                  testID={`onboarding-gear-${t.id}`}
                >
                  <View style={styles.flex}>
                    <Text style={[styles.gearName, { color: on ? dawn.ink : dawn.sub }]}>{t.name}</Text>
                    {note ? <Text style={styles.answerNote}>{note}</Text> : null}
                  </View>
                  <View style={[styles.checkbox, { borderColor: on ? dawn.line : onDark(0.3), backgroundColor: on ? dawn.line : 'transparent' }]}>
                    {on && <PlatformIcon name="check" size={12} color={dawn.onLine} strokeWidth={3} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
        {!all && <TextButton label="Add More Equipment" onPress={() => setAll(true)} testID="onboarding-more-gear" />}
      </ScrollView>
      <Text style={styles.gearCount}>{can} of {total} exercises</Text>
    </StepPage>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: dawn.ground },
  safe: { flex: 1 },
  flex: { flex: 1 },
  navRow: { height: TOUCH_MIN, paddingHorizontal: space[3], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: { width: TOUCH_MIN, height: TOUCH_MIN, alignItems: 'center', justifyContent: 'center' },
  count: { ...text.subhead, ...FONT.medium, color: dawn.ink, paddingRight: space[2], fontVariant: ['tabular-nums'] },
  card: { alignItems: 'center', paddingTop: space[2] },
  step: { flex: 1, paddingTop: space[5], gap: space[3] },
  stepShort: { paddingTop: space[3], gap: space[1] },
  photoStep: { paddingTop: space[6], gap: space[5], paddingBottom: space[3] },
  photo: { alignSelf: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] + 2, paddingHorizontal: space[6], paddingBottom: space[3] },
  pill: { minHeight: TOUCH_MIN, justifyContent: 'center', paddingHorizontal: space[4], paddingVertical: space[2], borderRadius: radius.pill, borderWidth: 1.5, borderColor: dawn.outline },
  pillsShort: { gap: space[2], paddingTop: space[1], paddingBottom: space[1] },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingHorizontal: space[3], paddingVertical: space[1] },
  pillTight: { paddingHorizontal: space[3] },
  pillPicked: { backgroundColor: dawn.line, borderColor: dawn.line },
  pillLabel: { ...IOS_TEXT.callout, ...FONT.semibold, color: dawn.ink },
  pillLabelPicked: { color: dawn.onLine },
  heading: { gap: space[2], paddingHorizontal: space[6] },
  title: { ...brandType.question, color: dawn.ink },
  subtitle: { ...IOS_TEXT.callout, lineHeight: 22, ...FONT.regular, color: dawn.sub },
  nameInput: { ...brandType.nameEntry, color: dawn.ink, paddingHorizontal: space[6], paddingVertical: space[2] },
  nameInputShort: { paddingVertical: space[1] },
  answers: { paddingHorizontal: space[3], paddingBottom: space[3] },
  answer: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[3], paddingVertical: space[2], borderRadius: radius.group },
  answerPicked: { backgroundColor: dawn.picked },
  answerLabel: { ...brandType.answer, color: dawn.ink },
  answerNote: { ...text.subhead, color: dawn.sub },
  weightRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3], marginTop: space[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: dawn.rule },
  groupName: { ...text.subhead, ...FONT.semibold, color: dawn.sub, paddingHorizontal: space[3], paddingTop: space[4], paddingBottom: space[1] },
  gearRow: {
    minHeight: TOUCH_MIN,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: dawn.rule,
  },
  gearName: { ...brandType.answer },
  gearCount: { ...text.subhead, color: dawn.sub, textAlign: 'center', fontVariant: ['tabular-nums'] },
  checkbox: { ...circle(22), borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  textButton: { height: TOUCH_MIN, alignItems: 'center', justifyContent: 'center' },
  textButtonLabel: { ...IOS_TEXT.callout, ...FONT.semibold, color: dawn.ink },
  bottomBar: { paddingHorizontal: space[6], paddingTop: space[2], paddingBottom: space[3] },
  finished: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: space[4], marginBottom: space[5] },
  readyWords: { paddingHorizontal: space[6], gap: space[1], paddingBottom: space[5] },
  readyTitle: { ...brandType.cardHeadline, color: dawn.ink },
  readyNote: { ...IOS_TEXT.body, ...FONT.regular, color: dawn.sub },
});
