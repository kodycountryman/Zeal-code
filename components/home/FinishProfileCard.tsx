import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeviceEventEmitter, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import GlassCard from '@/components/GlassCard';
import Button from '@/components/Button';
import WheelPicker from '@/components/WheelPicker';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import type { Sex } from '@/context/AppContext';
import { requestNotificationPermissions } from '@/services/notificationService';
import { healthService } from '@/services/healthService';
import { FONT } from '@/constants/typography';

// ─────────────────────────────────────────────────────────────────
// "Finish your profile" — the questions onboarding no longer asks up front
// (birthday, sex, height, weight, notifications, Apple Health; plus a name for
// guests who skipped sign-in). One question at a time, in a sheet, from a card
// on Home. Each answer is saved as it's given; the card disappears when done.
//
// Shown only for profiles created by the short onboarding or guest mode
// (they write PROFILE_SETUP_KEY); existing users never see it.
// ─────────────────────────────────────────────────────────────────

export const PROFILE_SETUP_KEY = '@zeal_profile_setup_v1';
/** The slim banner can be dismissed; it returns the next day. */
const BANNER_HIDDEN_KEY = '@zeal_profile_banner_hidden_v1';
const todayKey = () => new Date().toISOString().slice(0, 10);
/** Emit (DeviceEventEmitter) after writing PROFILE_SETUP_KEY elsewhere. */
export const PROFILE_SETUP_CHANGED = 'zeal:profileSetupChanged';

type StepId = 'name' | 'birthday' | 'sex' | 'height' | 'weight' | 'notifications' | 'health';

const STEP_META: Record<StepId, { title: string; subtitle: string; icon: AppIconName }> = {
  name: { title: 'What should we call you?', subtitle: 'Shown on your Home screen.', icon: 'user' },
  birthday: { title: "When's your birthday?", subtitle: 'Used for age-appropriate programming.', icon: 'calendar' },
  sex: { title: 'Biological sex', subtitle: 'Used for accurate calorie and strength estimates.', icon: 'user' },
  height: { title: 'How tall are you?', subtitle: 'Used for accurate fitness calculations.', icon: 'move' },
  weight: { title: 'What do you weigh?', subtitle: 'Sets your starting weights and calorie burn.', icon: 'scale' },
  notifications: { title: 'Stay on track', subtitle: 'A daily reminder, and a ping when your rest is over.', icon: 'bell' },
  health: { title: 'Connect Apple Health', subtitle: 'Sleep, heart rate and weight sharpen your readiness; workouts save back to Health.', icon: 'heart-pulse' },
};

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 88 }, (_, i) => CURRENT_YEAR - 100 + i);
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FEET = [4, 5, 6, 7];
const INCHES = Array.from({ length: 12 }, (_, i) => i);
const POUNDS = Array.from({ length: 321 }, (_, i) => i + 80);

export default function FinishProfileCard({ variant }: { variant: 'glass' | 'solid' }) {
  const ctx = useAppContext();
  const { colors, accent } = useZealTheme();
  const [done, setDone] = useState<StepId[] | null>(null);
  const [open, setOpen] = useState(false);
  const [hiddenToday, setHiddenToday] = useState(false);

  // Re-read on focus, and when another screen changes it (onboarding, guest
  // sign-up, the Test Panel) while Home stays focused underneath.
  const load = useCallback(() => {
    AsyncStorage.getItem(BANNER_HIDDEN_KEY).then(v => setHiddenToday(v === todayKey())).catch(() => {});
    AsyncStorage.getItem(PROFILE_SETUP_KEY)
      .then(raw => setDone(raw ? (JSON.parse(raw).done ?? []) : null))
      .catch(() => setDone(null));
  }, []);
  useFocusEffect(load);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(PROFILE_SETUP_CHANGED, load);
    return () => sub.remove();
  }, [load]);

  const steps = useMemo<StepId[]>(() => {
    const all: StepId[] = ['birthday', 'sex', 'height', 'weight', 'notifications'];
    if (Platform.OS !== 'web' && !(Platform as { isPad?: boolean }).isPad) all.push('health');
    if (!ctx.userName.trim()) all.unshift('name');
    return all;
  }, [ctx.userName]);

  const remaining = done ? steps.filter(s => !done.includes(s)) : [];

  const markDone = useCallback((id: StepId) => {
    setDone(prev => {
      const next = Array.from(new Set([...(prev ?? []), id]));
      AsyncStorage.setItem(PROFILE_SETUP_KEY, JSON.stringify({ done: next })).catch(() => {});
      return next;
    });
  }, []);

  if (!done || remaining.length === 0) return null;

  const answered = steps.length - remaining.length;

  return (
    <>
      {hiddenToday ? null : (
        <GlassCard variant={variant} style={styles.slim} onPress={() => setOpen(true)} testID="finish-profile-card">
          <View style={styles.slimRow}>
            <PlatformIcon name="sparkles" size={16} color={accent} />
            <Text style={[styles.slimText, { color: colors.text }]} numberOfLines={1}>
              Finish your profile
              <Text style={{ color: colors.textSecondary, ...FONT.regular }}>{`  ${remaining.length} question${remaining.length === 1 ? '' : 's'} left`}</Text>
            </Text>
            <TouchableOpacity
              hitSlop={10}
              accessibilityLabel="Dismiss for today"
              testID="finish-profile-dismiss"
              onPress={() => { setHiddenToday(true); AsyncStorage.setItem(BANNER_HIDDEN_KEY, todayKey()).catch(() => {}); }}
            >
              <PlatformIcon name="x" size={14} color={colors.textMuted} strokeWidth={2.4} />
            </TouchableOpacity>
          </View>
        </GlassCard>
      )}

      <FinishProfileSheet
        visible={open}
        step={remaining[0]}
        position={answered + 1}
        total={steps.length}
        onDone={(id) => {
          markDone(id);
          if (remaining.length <= 1) setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function FinishProfileSheet({
  visible, step, position, total, onDone, onClose,
}: {
  visible: boolean;
  step: StepId | undefined;
  position: number;
  total: number;
  onDone: (id: StepId) => void;
  onClose: () => void;
}) {
  const ctx = useAppContext();
  const { colors, accent } = useZealTheme();

  // Draft values for the step on screen.
  const dob = ctx.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(ctx.dateOfBirth) ? ctx.dateOfBirth.split('-').map(Number) : [1995, 6, 1];
  const [name, setName] = useState(ctx.userName);
  const [year, setYear] = useState(dob[0]);
  const [month, setMonth] = useState(dob[1]);
  const [day, setDay] = useState(dob[2]);
  const [sex, setSex] = useState<Sex | null>(null);
  const [ft, setFt] = useState(ctx.heightFt || 5);
  const [inch, setInch] = useState(ctx.heightIn ?? 10);
  const [lbs, setLbs] = useState(ctx.weight || 160);
  const [busy, setBusy] = useState(false);

  // Prefill weight from Apple Health when it's connected.
  useEffect(() => {
    if (!visible || step !== 'weight' || !ctx.healthConnected) return;
    void healthService.getLatestWeightLbs().then(w => { if (w) setLbs(w); });
  }, [visible, step, ctx.healthConnected]);

  // ctx.saveState() reads the values of the render it was created in, so save
  // after the new values have rendered rather than right after setting them.
  const saveAfterRender = useRef(false);
  useEffect(() => {
    if (!saveAfterRender.current) return;
    saveAfterRender.current = false;
    ctx.saveState();
  }, [ctx.userName, ctx.dateOfBirth, ctx.sex, ctx.heightFt, ctx.heightIn, ctx.weight, ctx.healthConnected, ctx]);

  if (!step) return null;
  const meta = STEP_META[step];

  const save = async () => {
    setBusy(true);
    try {
      saveAfterRender.current = true;
      switch (step) {
        case 'name': ctx.setUserName(name.trim()); break;
        case 'birthday': ctx.setDateOfBirth(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`); break;
        case 'sex': if (sex) ctx.setSex(sex); break;
        case 'height': ctx.setHeightFt(ft); ctx.setHeightIn(inch); break;
        case 'weight': ctx.setWeight(lbs); break;
        case 'notifications': {
          saveAfterRender.current = false;
          const status = await requestNotificationPermissions();
          if (status === 'granted') ctx.saveNotifPrefs({ dailyEnabled: true, dailyHour: 8, dailyMinute: 0 });
          break;
        }
        case 'health': {
          const result = await healthService.requestPermissions();
          if (result.granted) {
            ctx.setHealthSyncEnabled(true);
            ctx.setHealthConnected(true);
          } else {
            saveAfterRender.current = false;
          }
          break;
        }
      }
      onDone(step);
    } finally {
      setBusy(false);
    }
  };

  const canSave = step === 'name' ? name.trim().length > 0 : step === 'sex' ? sex !== null : true;
  const primaryLabel = step === 'notifications' ? 'Allow Notifications' : step === 'health' ? 'Connect Apple Health' : 'Save';

  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      hasTextInput={step === 'name'}
      header={<DrawerHeader title={`${position} of ${total}`} onClose={onClose} />}
    >
      <View style={styles.sheet}>
        <View style={[styles.stepIcon, { backgroundColor: colors.background }]}>
          <PlatformIcon name={meta.icon} size={22} color={accent} />
        </View>
        <Text style={[styles.stepTitle, { color: colors.text }]}>{meta.title}</Text>
        <Text style={[styles.stepSub, { color: colors.textSecondary }]}>{meta.subtitle}</Text>

        {step === 'name' && (
          <TextInput
            style={[styles.input, { backgroundColor: colors.background, color: colors.text }]}
            value={name}
            onChangeText={setName}
            placeholder="First name"
            placeholderTextColor={colors.textSecondary}
            autoFocus
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="done"
            selectionColor={accent}
          />
        )}

        {step === 'birthday' && (
          <View style={styles.wheels}>
            <WheelPicker values={MONTHS} selectedValue={month} onValueChange={setMonth} formatValue={(v) => MONTH_NAMES[v - 1]} width={86} textColor={colors.text} />
            <WheelPicker values={DAYS} selectedValue={day} onValueChange={setDay} width={64} textColor={colors.text} />
            <WheelPicker values={YEARS} selectedValue={year} onValueChange={setYear} width={92} textColor={colors.text} />
          </View>
        )}

        {step === 'sex' && (
          <View style={styles.choices}>
            {([['male', 'Male'], ['female', 'Female']] as [Sex, string][]).map(([key, label]) => (
              <TouchableOpacity
                key={key}
                onPress={() => setSex(key)}
                activeOpacity={0.8}
                style={[styles.choice, { backgroundColor: colors.background, borderColor: sex === key ? accent : 'transparent' }]}
              >
                <Text style={[styles.choiceText, { color: colors.text }]}>{label}</Text>
                {sex === key && <PlatformIcon name="check" size={18} color={accent} strokeWidth={3} />}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {step === 'height' && (
          <View style={styles.wheels}>
            <WheelPicker values={FEET} selectedValue={ft} onValueChange={setFt} formatValue={(v) => `${v} ft`} width={96} textColor={colors.text} />
            <WheelPicker values={INCHES} selectedValue={inch} onValueChange={setInch} formatValue={(v) => `${v} in`} width={96} textColor={colors.text} />
          </View>
        )}

        {step === 'weight' && (
          <View style={styles.wheels}>
            <WheelPicker values={POUNDS} selectedValue={lbs} onValueChange={setLbs} formatValue={(v) => `${v} lb`} width={140} textColor={colors.text} />
          </View>
        )}

        <View style={styles.actions}>
          <Button label={primaryLabel} onPress={() => { void save(); }} size="lg" fullWidth disabled={!canSave || busy} loading={busy} />
          <TouchableOpacity onPress={() => onDone(step)} style={styles.skip} activeOpacity={0.7}>
            <Text style={[styles.skipText, { color: colors.textSecondary }]}>
              {step === 'notifications' || step === 'health' ? 'Not now' : 'Skip'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { padding: 16, gap: 12 },
  slim: { borderRadius: 20, borderCurve: 'continuous' },
  slimRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  slimText: { flex: 1, fontSize: 14, ...FONT.semibold },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, ...FONT.semibold },
  cardSub: { fontSize: 13, ...FONT.regular, marginTop: 2 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  sheet: { paddingHorizontal: 20, paddingBottom: 12, alignItems: 'center' },
  stepIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  stepTitle: { fontSize: 24, lineHeight: 30, ...FONT.bold, textAlign: 'center', marginTop: 14 },
  stepSub: { fontSize: 15, lineHeight: 21, ...FONT.regular, textAlign: 'center', marginTop: 6, paddingHorizontal: 8 },
  input: { alignSelf: 'stretch', height: 56, borderRadius: 18, paddingHorizontal: 18, fontSize: 19, ...FONT.medium, marginTop: 22 },
  wheels: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 18 },
  choices: { alignSelf: 'stretch', gap: 10, marginTop: 22 },
  choice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56, paddingHorizontal: 18, borderRadius: 18, borderWidth: 1.5 },
  choiceText: { fontSize: 17, ...FONT.semibold },
  actions: { alignSelf: 'stretch', marginTop: 24, gap: 4 },
  skip: { alignItems: 'center', justifyContent: 'center', height: 44 },
  skipText: { fontSize: 15, ...FONT.semibold },
});
