import { useAppTour, TOUR_LABEL, type TipId, type TourId } from '@/context/AppTourContext';
import { toast } from '@/services/toast';
import { goalHasFinish, goalShapesStyle } from '@/services/goalRules';
import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import { findPack } from '@/theme/packs';
import {
  View,
  ActionSheetIOS,
  Platform,
  ActivityIndicator,
  Linking,
  DeviceEventEmitter,
} from 'react-native';
import { TEST_ACCOUNT_ENABLED } from '@/constants/testAccount';
import { BREAKER_PANEL_ENABLED } from '@/constants/devFlags';
import { CLOSE_DRAWERS_EVENT } from '@/components/drawers/BaseDrawer';

// Dev-only: the `__DEV__ &&` lets the bundler drop the panel from release builds.
const BreakerPanelSection: React.ComponentType<{ onCloseSettings?: () => void }> | null =
  BREAKER_PANEL_ENABLED ? require('@/components/drawers/BreakerPanelSection').default : null;
const TestPanelSection: React.ComponentType<{ onCloseSettings: () => void }> | null =
  __DEV__ && TEST_ACCOUNT_ENABLED ? require('@/components/drawers/TestPanelSection').default : null;
import { useRouter } from 'expo-router';
import Drawer from '@/components/ui/Drawer';
import { useFunMode } from '@/services/funMode';
import { isFunAvailable } from '@/modules/zeal-fun/src';
import { useSimpleMode } from '@/services/simpleMode';
import { DateRow, GroupedSection, ListRow, MenuRow, SliderRow, SwitchRow } from '@/components/drawers/GroupedList';
import { confirm, notice, askChoice } from '@/services/confirm';
import RunSettingsDrawer from '@/components/drawers/RunSettingsDrawer';
import VoiceDrawer from '@/components/drawers/VoiceDrawer';
import { useWorkoutVoice } from '@/services/workoutVoice';
import { PlatformIcon } from '@/components/PlatformIcon';
import { showProGate, PRO_GOLD, PRO_STYLES_SET } from '@/services/proGate';
import { useZealTheme, useAppContext, type NotifPrefs } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { healthPermissionTip, healthService } from '@/services/healthService';
import { loadHealthReview, useHealthReview, useHealthSyncStatus } from '@/services/healthSync';
import { mapHealthActivityToZealStyle, useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { useSyncHealthNow } from '@/components/HealthAutoSync';
import { WORKOUT_STYLE_COLORS, WORKOUT_STYLE_DESCRIPTIONS, SEMANTIC } from '@/theme/color';
import { getStyleConfig, getDurationSteps, slotTitle } from '@/services/workoutConfig';
import { SPLIT_CYCLES, nextInCycle, splitChoices, toSplitChoice } from '@/services/splitCycle';
import {
  requestNotificationPermissions,
  getNotificationPermissionStatus,
  scheduleDailyReminder,
  cancelDailyReminder,
  scheduleStreakReminder,
  cancelStreakReminder,
  cancelWeeklySummary,
  type NotifPermissionStatus,
} from '@/services/notificationService';
import * as WebBrowser from 'expo-web-browser';
import {
  beginLinkIdentity,
  unlinkIdentityByProvider,
  listLinkedIdentities,
  supabase,
  type LinkableProvider,
} from '@/services/supabase';

const OAUTH_LINK_REDIRECT = 'zeal-plus://auth/callback';

const WORKOUT_STYLES = [
  'Strength', 'Bodybuilding', 'CrossFit', 'Hyrox',
  'HIIT', 'Mobility', 'Pilates', 'Low-Impact', 'Hybrid',
];

/** A reminder time as a Date, for the time pill. */
function timeOfDay(hour: number, minute: number): Date {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** "Last synced 2 h ago", for the Health row. */
function healthSyncedLabel(lastSyncAt: number | null): string {
  if (!lastSyncAt) return 'Connected · tap to sync now';
  const mins = Math.max(0, Math.round((Date.now() - lastSyncAt) / 60000));
  if (mins < 2) return 'Last synced just now';
  if (mins < 60) return `Last synced ${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `Last synced ${hrs} h ago`;
  return `Last synced ${Math.round(hrs / 24)} d ago`;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onOpenColorTheme: () => void;
  onOpenEquipment: () => void;
  onOpenExerciseCatalog?: () => void;
  onOpenHelpFaq?: () => void;
  onReplayTour?: () => void;
  /** The Workouts page on its own, in the half-height sheet that can be pulled up (the Train tab's gear). */
  workoutsOnly?: boolean;
}

type SettingsPage = 'main' | 'training' | 'health' | 'notifications' | 'account' | 'help' | 'dev';

export default function SettingsDrawer({ visible, onClose, onOpenColorTheme, onOpenEquipment, onOpenExerciseCatalog, onOpenHelpFaq, onReplayTour, workoutsOnly }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const tours = useAppTour();
  const replayTours = (ids?: TipId[]) => {
    onClose();
    // Wait for the sheet to close so the tour doesn't start underneath it.
    setTimeout(() => tours.replay(ids), 450);
    toast.show({ kind: 'success', title: ids ? 'Tour reset' : 'Tours reset', message: 'It shows the next time you open that screen.' });
  };
  const ctx = useAppContext();
  const router = useRouter();
  const { hasPro, openPaywall } = useSubscription();

  const fun = useFunMode();
  const previewFun = () => {
    fun.setPreview(true);
    onClose();
    toast.show({ kind: 'info', title: 'Fun Mode preview', message: 'On until you close the app.', actionLabel: 'Get Pro', onAction: () => showProGate('fun_mode', openPaywall) });
  };

  const simple = useSimpleMode((s) => s.simple);
  const setSimple = useSimpleMode((s) => s.setSimple);
  const [localStyle, setLocalStyle] = useState(ctx.workoutStyle);
  const [localSplit, setLocalSplit] = useState(ctx.trainingSplit);
  const [localDuration, setLocalDuration] = useState(ctx.targetDuration);
  const [localRest, setLocalRest] = useState(ctx.restBetweenSets);
  const [localWarmUp, setLocalWarmUp] = useState(ctx.warmUp);
  const [localCoolDown, setLocalCoolDown] = useState(ctx.coolDown);
  const [localRecovery, setLocalRecovery] = useState(ctx.recovery);
  const [localCardio, setLocalCardio] = useState(ctx.addCardio);
  const [localFinish, setLocalFinish] = useState(ctx.goalFinish);
  const [localCoreFinisher, setLocalCoreFinisher] = useState(ctx.coreFinisher);
  const [healthConnecting, setHealthConnecting] = useState(false);
  const [dangerOpen, setDangerOpen] = useState(false);
  const [runSettingsVisible, setRunSettingsVisible] = useState(false);
  const [voiceVisible, setVoiceVisible] = useState(false);
  const workoutVoiceOn = useWorkoutVoice((v) => v.enabled);

  const [page, setPage] = useState<SettingsPage>('main');
  useEffect(() => { setPage(visible && workoutsOnly ? 'training' : 'main'); }, [visible, workoutsOnly]);
  const [notifPermStatus, setNotifPermStatus] = useState<NotifPermissionStatus>('undetermined');
  const [localNotif, setLocalNotif] = useState<NotifPrefs>(ctx.notifPrefs);

  // ── Connected accounts (provider linking) ─────────────────────────
  const [linkedProviders, setLinkedProviders] = useState<Set<string>>(new Set());
  const [linkingProvider, setLinkingProvider] = useState<LinkableProvider | null>(null);

  const refreshLinkedProviders = useCallback(async () => {
    try {
      const ids = await listLinkedIdentities();
      setLinkedProviders(new Set(ids.map((i) => i.provider)));
    } catch (e) {
      __DEV__ && console.warn('[Settings] refreshLinkedProviders error:', e);
    }
  }, []);

  useEffect(() => {
    if (visible) void refreshLinkedProviders();
  }, [visible, refreshLinkedProviders]);

  const handleLinkProvider = useCallback(async (provider: LinkableProvider) => {
    if (linkingProvider) return;
    setLinkingProvider(provider);
    try {
      const url = await beginLinkIdentity(provider, OAUTH_LINK_REDIRECT);
      const result = await WebBrowser.openAuthSessionAsync(url, OAUTH_LINK_REDIRECT);
      if (result.type === 'success') {
        // For linkIdentity (vs sign-in), the link is established by Supabase
        // server-side once the user authorizes the provider. The callback URL
        // does NOT carry a fresh code that should be exchanged for a session
        // — calling exchangeCodeForSession on it produces "invalid claim:
        // missing sub claim" because it's a link callback, not a sign-in.
        //
        // Just refresh the existing session so user.identities reflects the
        // newly attached provider, then re-read the linked-providers list.
        await supabase.auth.refreshSession().catch(() => {});

        // Verify the provider is now in the identities list. If not, the
        // link silently failed (rare — usually means the OAuth flow returned
        // before completing).
        const ids = await listLinkedIdentities();
        const linked = ids.some((i) => i.provider === provider);
        setLinkedProviders(new Set(ids.map((i) => i.provider)));
        if (linked) {
          void notice('Connected', `${provider === 'google' ? 'Google' : 'Apple'} is now linked to your account.`);
        } else {
          void notice('Link Incomplete', 'The connection didn\'t complete. Please try again.');
        }
      } else if (result.type === 'cancel' || result.type === 'dismiss') {
        // User cancelled — no-op.
      }
    } catch (e: any) {
      const msg = e?.message ?? 'Could not link this account. Please try again.';
      void notice('Link Failed', msg);
      __DEV__ && console.warn('[Settings] linkIdentity error:', e);
    } finally {
      setLinkingProvider(null);
    }
  }, [linkingProvider]);

  const handleUnlinkProvider = useCallback(async (provider: LinkableProvider) => {
    const ok = await confirm({
      title: 'Disconnect Account',
      message: `Disconnect ${provider === 'google' ? 'Google' : 'Apple'} from this account? You'll still be able to sign in with any other linked method.`,
      confirmLabel: 'Disconnect',
      destructive: true,
    });
    if (!ok) return;
    try {
      await unlinkIdentityByProvider(provider);
      await refreshLinkedProviders();
    } catch (e: any) {
      void notice('Disconnect Failed', e?.message ?? 'Could not disconnect this provider.');
      __DEV__ && console.warn('[Settings] unlinkIdentity error:', e);
    }
  }, [refreshLinkedProviders]);

  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const handleSignOut = useCallback(() => {
    __DEV__ && console.log('[Settings] Signing out...');
    ctx.logout();
    onClose();
    // Close the sheet below (Athlete Profile) only after this one is gone: UIKit
    // ignores a dismiss on a sheet whose child sheet is still animating away.
    setTimeout(() => {
      DeviceEventEmitter.emit(CLOSE_DRAWERS_EVENT);
      setTimeout(() => router.replace('/login'), 400);
    }, 450);
  }, [onClose, router, ctx]);

  // A guest has no account to sign out of: "Log In" opens the sign-in screen, and
  // signing in links the account to the data already on this device.
  const handleGuestLogIn = useCallback(() => {
    onClose();
    // Same sequencing as sign out: this sheet, then the one below, then navigate.
    setTimeout(() => {
      DeviceEventEmitter.emit(CLOSE_DRAWERS_EVENT);
      setTimeout(() => router.push('/login'), 400);
    }, 450);
  }, [onClose, router]);

  const handleDeleteAccount = useCallback(async () => {
    const ok = await confirm({
      title: 'Delete Account',
      message: 'This will permanently erase all your workout history, settings, streaks, PRs, and data. This cannot be undone.',
      confirmLabel: 'Delete Everything',
      destructive: true,
    });
    if (!ok) return;
    try {
      __DEV__ && console.log('[Settings] Deleting all account data...');
      await ctx.deleteAccount();
      __DEV__ && console.log('[Settings] Account fully deleted. Navigating to login.');
      onClose();
      setTimeout(() => {
        router.replace('/login');
      }, 350);
    } catch (e) {
      console.error('[Settings] Error deleting account:', e);
      void notice('Error', 'Could not delete account data. Please try again.');
    }
  }, [onClose, router, ctx]);

  const syncHealthNow = useSyncHealthNow();
  const healthSyncing = useHealthSyncStatus((s) => s.syncing);
  const askFirst = useHealthReview((s) => s.askFirst);
  const trackingForReview = useWorkoutTracking();
  const runForReview = useRun();
  const healthLastSyncAt = useHealthSyncStatus((s) => s.lastSyncAt);

  const runHealthSyncNow = useCallback(async () => {
    const added = await syncHealthNow();
    void notice(
      added > 0 ? 'Synced' : 'Up to date',
      added > 0
        ? `Added ${added} new ${added === 1 ? 'workout' : 'workouts'} from ${Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect'}.`
        : 'No new workouts found. Anything Zeal already has is skipped.',
    );
  }, [syncHealthNow]);

  const disconnectHealth = useCallback(() => {
    const c = ctxRef.current;
    c.setHealthSyncEnabled(false);
    c.setHealthConnected(false);
    c.saveState();
  }, []);

  const handleHealthToggle = useCallback(async () => {
    if (!hasPro) { showProGate('healthSync', openPaywall); return; }
    const c = ctxRef.current;
    if (c.healthConnected) {
      const name = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';
      if (Platform.OS === 'ios') {
        ActionSheetIOS.showActionSheetWithOptions(
          {
            title: name,
            message: 'Zeal adds new workouts from your watch automatically and skips ones it already has.',
            options: ['Sync now', 'Disconnect', 'Cancel'],
            destructiveButtonIndex: 1,
            cancelButtonIndex: 2,
          },
          (i) => {
            if (i === 0) void runHealthSyncNow();
            else if (i === 1) disconnectHealth();
          },
        );
      } else {
        askChoice(name, 'Zeal adds new workouts automatically and skips ones it already has.', [
          { label: 'Sync now', onPress: () => void runHealthSyncNow() },
          { label: 'Disconnect', destructive: true, onPress: disconnectHealth },
        ]);
      }
      return;
    }
    if (!healthService.isAvailable()) {
      void notice(
        'Native Build Required',
        Platform.OS === 'ios'
          ? 'Apple Health sync requires a native build. It will be fully active in the App Store version of Zeal.'
          : 'Health Connect sync requires a native build. It will be fully active in the Play Store version of Zeal.',
      );
      return;
    }
    const go = await confirm({
      title: Platform.OS === 'ios' ? 'Connect Apple Health' : 'Connect Health Connect',
      message: healthPermissionTip(),
      confirmLabel: 'Continue',
    });
    if (!go) return;
    setHealthConnecting(true);
    try {
      const result = await healthService.requestPermissions();
      if (result.granted) {
        c.setHealthSyncEnabled(true);
        c.setHealthConnected(true);
        c.saveState();
        void notice(
          'Connected!',
          Platform.OS === 'ios'
            ? 'Apple Health is connected. New workouts from your watch are added when you open Zeal, and your Zeal workouts are saved to Health.'
            : 'Health Connect is connected. New workouts are added when you open Zeal, and your Zeal workouts are saved to Health Connect.',
        );
        // First pull right away so the last 7 days show up.
        void syncHealthNow();
      } else {
        void notice(
          'Permission Denied',
          result.error ?? 'Health permissions were not granted. You can change this in device Settings.',
        );
      }
    } finally {
      setHealthConnecting(false);
    }
  }, [hasPro, openPaywall, runHealthSyncNow, disconnectHealth, syncHealthNow]);

  useEffect(() => {
    if (visible && Platform.OS !== 'web') {
      void getNotificationPermissionStatus().then(setNotifPermStatus);
      setLocalNotif(ctxRef.current.notifPrefs);
    }
  }, [visible]);

  const openDeviceSettings = useCallback(() => {
    if (Platform.OS === 'ios') void Linking.openURL('app-settings:');
    else void Linking.openSettings();
  }, []);

  const handleNotifToggle = useCallback(async (key: keyof NotifPrefs, value: boolean) => {
    if (Platform.OS === 'web') return;
    if (value) {
      const status = await requestNotificationPermissions();
      setNotifPermStatus(status);
      if (status !== 'granted') {
        const open = await confirm({
          title: 'Notifications Disabled',
          message: 'Enable notifications in your device settings to use this feature.',
          confirmLabel: 'Open Settings',
        });
        if (open) openDeviceSettings();
        return;
      }
    }
    setLocalNotif(prev => {
      const updated = { ...prev, [key]: value };
      ctxRef.current.saveNotifPrefs({ [key]: value });
      if (key === 'dailyEnabled') {
        if (value) void scheduleDailyReminder(updated.dailyHour, updated.dailyMinute, ctxRef.current.sides.pick === 'run');
        else void cancelDailyReminder();
      }
      if (key === 'streakEnabled') {
        if (value) void scheduleStreakReminder(updated.streakHour, updated.streakMinute);
        else void cancelStreakReminder();
      }
      if (key === 'weeklySummaryEnabled') {
        // Turning it on is picked up by hooks/useWeekRecap, which knows this week's numbers.
        if (!value) void cancelWeeklySummary();
      }
      return updated;
    });
  }, []);

  const handleTimeChange = useCallback((type: 'daily' | 'streak', date: Date) => {
    const hour = date.getHours();
    const minute = date.getMinutes();
    const patch = type === 'daily'
      ? { dailyHour: hour, dailyMinute: minute }
      : { streakHour: hour, streakMinute: minute };
    setLocalNotif(prev => ({ ...prev, ...patch }));
    ctxRef.current.saveNotifPrefs(patch);
    if (type === 'daily') void scheduleDailyReminder(hour, minute, ctxRef.current.sides.pick === 'run');
    else void scheduleStreakReminder(hour, minute);
  }, []);

  const handleZealTips = useCallback((v: boolean) => {
    setLocalNotif(prev => ({ ...prev, zealTipsEnabled: v }));
    ctxRef.current.saveNotifPrefs({ zealTipsEnabled: v });
  }, []);

  useEffect(() => {
    if (visible) {
      const c = ctxRef.current;
      setLocalStyle(c.workoutStyle);
      setLocalSplit(toSplitChoice(c.workoutStyle, c.trainingSplit));
      setLocalDuration(c.targetDuration);
      setLocalRest(c.restBetweenSets);
      setLocalWarmUp(c.warmUp);
      setLocalCoolDown(c.coolDown);
      setLocalRecovery(c.recovery);
      setLocalCardio(c.addCardio);
      setLocalFinish(c.goalFinish);
      setLocalCoreFinisher(c.coreFinisher);
      setDangerOpen(false);
    }
  }, [visible]);

  const handleSave = useCallback(() => {
    const c = ctxRef.current;
    // Nothing about workouts changed (say, only the app style or color theme did): keep today's
    // workout, with any swaps and edits in it.
    const same = localStyle === c.workoutStyle
      && localSplit === toSplitChoice(c.workoutStyle, c.trainingSplit)
      && localDuration === c.targetDuration
      && localRest === c.restBetweenSets
      && localWarmUp === c.warmUp
      && localCoolDown === c.coolDown
      && localRecovery === c.recovery
      && localCardio === c.addCardio
      && localFinish === c.goalFinish
      && localCoreFinisher === c.coreFinisher;
    if (same) { onClose(); return; }
    c.setWorkoutStyle(localStyle);
    c.setTrainingSplit(localSplit);
    c.setTargetDuration(localDuration);
    c.setRestBetweenSets(localRest);
    c.setWarmUp(localWarmUp);
    c.setCoolDown(localCoolDown);
    c.setRecovery(localRecovery);
    c.setAddCardio(localCardio);
    c.setGoalFinish(localFinish);
    c.setCoreFinisher(localCoreFinisher);
    c.clearWorkoutOverride();
    c.clearLastModifyState();
    c.saveSettingsToStorage({
      workoutStyle: localStyle,
      trainingSplit: localSplit,
      targetDuration: localDuration,
      restBetweenSets: localRest,
      warmUp: localWarmUp,
      coolDown: localCoolDown,
      recovery: localRecovery,
      addCardio: localCardio,
      goalFinish: localFinish,
      coreFinisher: localCoreFinisher,
    });
    __DEV__ && console.log('[SettingsDrawer] Saved settings permanently:', localStyle, localSplit);
    setTimeout(() => {
      c.bumpSettingsSaveVersion();
    }, 50);
    onClose();
  }, [localStyle, localSplit, localDuration, localRest, localWarmUp, localCoolDown, localRecovery, localCardio, localFinish, localCoreFinisher, onClose]);

  const handleStyleSelect = useCallback((s: string) => {
    if (!hasPro && PRO_STYLES_SET.has(s)) {
      showProGate('workoutStyle', openPaywall, s);
      return;
    }
    setLocalStyle(s);
    setLocalSplit((split) => toSplitChoice(s, split));
  }, [hasPro, openPaywall]);

  const styleAccent = WORKOUT_STYLE_COLORS[localStyle] ?? accent;
  const config = useMemo(() => getStyleConfig(localStyle), [localStyle]);
  const splitOptions = useMemo(() => splitChoices(localStyle).map((title) => ({
    title,
    subtitle: SPLIT_CYCLES[title] ? `Next: ${nextInCycle(SPLIT_CYCLES[title], trackingForReview.workoutHistory)}`
      : title === 'Auto' && !config.slot_is_format ? 'Whatever is most recovered' : undefined,
  })), [localStyle, config, trackingForReview.workoutHistory]);
  const durationSteps = useMemo(() => getDurationSteps(localStyle), [localStyle]);
  const styleDesc = WORKOUT_STYLE_DESCRIPTIONS[localStyle] ?? '';

  const selectedEquipCount = Object.values(ctx.selectedEquipment).filter((v) => v > 0).length;
  const appThemeLabel = findPack(ctx.appTheme)?.label ?? ctx.appTheme.charAt(0).toUpperCase() + ctx.appTheme.slice(1);

  const healthName = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';
  const healthStatus = !hasPro
    ? 'Sync workouts to Health'
    : ctx.healthConnected
      ? (healthSyncing ? 'Syncing…' : healthSyncedLabel(healthLastSyncAt))
      : healthConnecting
        ? 'Requesting permissions...'
        : 'Tap to connect and sync';
  const proCrown = <PlatformIcon name="crown" size={15} color={PRO_GOLD} strokeWidth={2} />;

  const addOns = [
    { label: 'Warm-up', detail: '+5 min', val: localWarmUp, set: setLocalWarmUp },
    { label: 'Cool-down', detail: '+5 min', val: localCoolDown, set: setLocalCoolDown },
    { label: 'Recovery', detail: '+10 min', val: localRecovery, set: setLocalRecovery },
    // The full block replaces the short finish, so only one of them is offered at a time.
    ...(goalHasFinish(ctx.workoutGoal) && goalShapesStyle(localStyle) && !localCardio
      ? [{ label: 'Short cardio finish', detail: '5 to 10 min, inside your time', val: localFinish, set: setLocalFinish }] : []),
    { label: 'Cardio finisher', detail: '+20 min', val: localCardio, set: setLocalCardio },
    { label: 'Core finisher', detail: 'Short core block', val: localCoreFinisher, set: setLocalCoreFinisher },
  ];

  const providers: { id: LinkableProvider; name: string }[] = [
    { id: 'google', name: 'Google' },
    ...(Platform.OS === 'ios' ? [{ id: 'apple' as const, name: 'Apple' }] : []),
  ];

  const PAGE_TITLES: Record<SettingsPage, string> = {
    main: 'Settings', training: 'Workouts', health: healthName, notifications: 'Notifications', account: 'Account', help: 'Help', dev: 'Developer',
  };
  const trainingSummary = [localStyle, `${localDuration} min`].join(' · ');

  return (
    <>
    <Drawer
      visible={visible}
      onClose={onClose}
      title={PAGE_TITLES[page]}
      onBack={page === 'main' || workoutsOnly ? undefined : () => setPage('main')}
      onDone={handleSave}
      doneTestID="settings-save"
      stackBehavior="push"
      scrollResetKey={page}
      groupedBackground
      {...(workoutsOnly ? { resizable: true } : { expand: true })}
    >
      {page === 'main' ? (
        <>
          <GroupedSection>
            <ListRow
            label="Subscription"
            icon={hasPro ? 'sparkles' : 'crown'}
            iconColor={PRO_GOLD}
            value={hasPro ? 'Zeal Pro' : 'Upgrade'}
            chevron
            onPress={() => showProGate('subscription', openPaywall)}
            testID="settings-subscription"
          />
          </GroupedSection>

          <GroupedSection title="Training">
            <ListRow label="Workouts" subtitle={trainingSummary} icon="dumbbell" iconColor={colors.textSecondary} chevron onPress={() => setPage('training')} testID="settings-page-training" />
            <ListRow
            label="Run settings"
            icon="figure-run"
            iconColor={colors.textSecondary}
            chevron
            onPress={() => setRunSettingsVisible(true)}
            testID="settings-run"
          />
          </GroupedSection>

          <GroupedSection title="App">
            {Platform.OS !== 'web' ? (
              <ListRow label={healthName} subtitle={healthStatus} icon="heart-pulse" iconColor={ctx.healthConnected ? SEMANTIC.danger : colors.textSecondary} chevron onPress={() => setPage('health')} testID="settings-page-health" />
            ) : null}
            {Platform.OS !== 'web' ? (
              <ListRow label="Notifications" icon="bell" iconColor={colors.textSecondary} chevron onPress={() => setPage('notifications')} testID="settings-page-notifications" />
            ) : null}
            <ListRow
            label="Color theme"
            icon="palette"
            iconColor={colors.textSecondary}
            value={appThemeLabel}
            chevron
            onPress={onOpenColorTheme}
            testID="settings-color-theme"
          />
            <MenuRow
              label="App style"
              icon="mouse-pointer-click"
              iconColor={colors.textSecondary}
              options={[{ title: 'Simple', subtitle: 'Names on buttons and short tips' }, { title: 'Advanced', subtitle: 'Icons only, no tips' }]}
              selectedIndex={simple ? 0 : 1}
              onSelect={(i) => setSimple(i === 0)}
              testID="settings-app-style"
            />
            {!isFunAvailable ? null : hasPro || fun.preview ? (
              <SwitchRow label="Fun Mode" subtitle={fun.preview ? 'Preview, until you close the app' : 'One glowing line through the whole app'} icon="sparkles" iconColor={colors.textSecondary}
                value={hasPro ? fun.on : fun.preview} onValueChange={hasPro ? fun.setOn : fun.setPreview} testID="settings-fun-mode" />
            ) : (
              <ListRow label="Fun Mode" badge="Pro" subtitle="One glowing line through the whole app" icon="sparkles" iconColor={colors.textSecondary} value="Preview" chevron onPress={previewFun} testID="settings-fun-mode" />
            )}
          </GroupedSection>

          <GroupedSection>
            <ListRow label="Account" icon="user" iconColor={colors.textSecondary} value={ctx.isGuest ? 'Guest' : undefined} chevron onPress={() => setPage('account')} testID="settings-page-account" />
            <ListRow label="Help" icon="help-circle" iconColor={colors.textSecondary} chevron onPress={() => setPage('help')} testID="settings-page-help" />
          </GroupedSection>

          {BreakerPanelSection || TestPanelSection ? (
            <GroupedSection footer="Only in development builds.">
              <ListRow label="Developer" icon="sliders-horizontal" iconColor={colors.textSecondary} chevron onPress={() => setPage('dev')} testID="settings-page-dev" />
            </GroupedSection>
          ) : null}
        </>
      ) : null}

      {page === 'training' ? (
        <>
          <GroupedSection title="Your workouts" footer={styleDesc || undefined}>
          <MenuRow
            label="Style"
            options={WORKOUT_STYLES.map(st => ({ title: st, subtitle: !hasPro && PRO_STYLES_SET.has(st) ? 'Pro' : undefined }))}
            selectedIndex={WORKOUT_STYLES.indexOf(localStyle)}
            onSelect={(i) => handleStyleSelect(WORKOUT_STYLES[i])}
            testID="settings-style"
          />
          <MenuRow
            label={slotTitle(config.slot_label)}
            options={splitOptions}
            selectedIndex={splitOptions.findIndex((o) => o.title === localSplit)}
            onSelect={(i) => setLocalSplit(splitOptions[i].title)}
            testID="settings-split"
          />
          <SliderRow
            label="Duration"
            valueText={`${localDuration} min`}
            value={localDuration}
            minimumValue={config.duration_min}
            maximumValue={config.duration_max}
            step={1}
            onValueChange={(v) => {
              const closest = durationSteps.reduce((prev, curr) =>
                Math.abs(curr - v) < Math.abs(prev - v) ? curr : prev
              );
              setLocalDuration(closest);
            }}
            tint={styleAccent}
          />
        </GroupedSection>

        <GroupedSection title="Add-ons">
          {addOns.map(item => (
            <SwitchRow key={item.label} label={item.label} subtitle={item.detail} value={item.val} onValueChange={item.set} />
          ))}
        </GroupedSection>

          <GroupedSection title="Your setup">
            <ListRow
            label="Equipment"
            icon="dumbbell"
            iconColor={colors.textSecondary}
            value={hasPro ? `${selectedEquipCount} items` : undefined}
            chevron={hasPro}
            trailing={hasPro ? undefined : proCrown}
            onPress={hasPro ? onOpenEquipment : () => showProGate('equipment', openPaywall)}
            testID="settings-equipment"
          />
          <ListRow
            label="Workout voice"
            icon="volume-2"
            iconColor={colors.textSecondary}
            value={workoutVoiceOn ? 'On' : 'Off'}
            chevron
            onPress={() => setVoiceVisible(true)}
            testID="settings-workout-voice"
          />
          <ListRow
            label="Exercises"
            icon="book-open"
            iconColor={colors.textSecondary}
            chevron
            onPress={() => onOpenExerciseCatalog?.()}
            testID="settings-catalog"
          />
          </GroupedSection>
        </>
      ) : null}

      {page === 'health' ? (
        <GroupedSection footer="Workouts and runs sync both ways. Anything Zeal already logged is skipped.">
            {Platform.OS !== 'web' ? (
            <ListRow
              label={healthName}
              subtitle={healthStatus}
              icon="heart-pulse"
              iconColor={ctx.healthConnected ? SEMANTIC.danger : colors.textSecondary}
              chevron
              trailing={
                healthConnecting || healthSyncing
                  ? <ActivityIndicator size="small" color={colors.textSecondary} />
                  : !hasPro ? proCrown : undefined
              }
              onPress={handleHealthToggle}
              testID="settings-health-sync"
            />
          ) : null}
          {Platform.OS !== 'web' && ctx.healthConnected ? (
            <>
              <SwitchRow
                label="Ask before importing"
                subtitle={`Review new ${healthName} workouts before they are added`}
                value={askFirst}
                onValueChange={(v) => useHealthReview.getState().setAskFirst(v)}
                testID="settings-health-ask-first"
              />
              <ListRow
                label="Review workouts to import"
                icon="clock"
                iconColor={colors.textSecondary}
                chevron
                onPress={() => void loadHealthReview(
                  { workouts: trackingForReview.workoutHistory, runs: runForReview.runHistory, mapStyle: mapHealthActivityToZealStyle },
                  30,
                )}
                testID="settings-health-review"
              />
            </>
          ) : null}
        </GroupedSection>
      ) : null}

      {page === 'notifications' ? (
            <GroupedSection
            title="Notifications"
            footer={notifPermStatus === 'denied' ? 'Notifications are turned off for Zeal+ on this phone.' : undefined}
          >
            <SwitchRow
              label="Daily workout reminder"
              value={localNotif.dailyEnabled}
              onValueChange={(v) => void handleNotifToggle('dailyEnabled', v)}
              testID="settings-notif-daily"
            />
            {localNotif.dailyEnabled ? (
              <DateRow
                label="Remind me at"
                mode="time"
                value={timeOfDay(localNotif.dailyHour, localNotif.dailyMinute)}
                onChange={(d) => handleTimeChange('daily', d)}
                testID="settings-notif-daily-time"
              />
            ) : null}
            <SwitchRow
              label="Streak reminder"
              value={localNotif.streakEnabled}
              onValueChange={(v) => void handleNotifToggle('streakEnabled', v)}
              testID="settings-notif-streak"
            />
            {localNotif.streakEnabled ? (
              <DateRow
                label="Remind me at"
                mode="time"
                value={timeOfDay(localNotif.streakHour, localNotif.streakMinute)}
                onChange={(d) => handleTimeChange('streak', d)}
                testID="settings-notif-streak-time"
              />
            ) : null}
            <SwitchRow
              label="Weekly summary"
              subtitle="Every Sunday evening"
              value={localNotif.weeklySummaryEnabled}
              onValueChange={(v) => void handleNotifToggle('weeklySummaryEnabled', v)}
              testID="settings-notif-weekly"
            />
            <SwitchRow
              label="Zeal Tips"
              subtitle="Coaching hints when you open the app"
              value={localNotif.zealTipsEnabled}
              onValueChange={handleZealTips}
              testID="settings-notif-tips"
            />
            {notifPermStatus === 'denied' ? (
              <ListRow label="Turn on in Settings" chevron onPress={openDeviceSettings} />
            ) : null}
          </GroupedSection>
      ) : null}

      {page === 'account' ? (
        <>
          <GroupedSection>
          {ctx.isGuest ? (
            <ListRow label="Log in" onPress={handleGuestLogIn} testID="log-in-btn" />
          ) : (
            <ListRow label="Sign out" destructive onPress={handleSignOut} testID="sign-out-btn" />
          )}
          <ListRow
            label="Danger zone"
            destructive
            chevron={dangerOpen ? 'up' : 'down'}
            onPress={() => setDangerOpen(o => !o)}
            testID="danger-zone-toggle"
          />
          {dangerOpen ? (
            <ListRow label="Delete account and all data" destructive onPress={() => void handleDeleteAccount()} testID="delete-account-btn" />
          ) : null}
        </GroupedSection>

        {/* Guests have no account to attach a provider to: they get "Log in" above instead. */}
        {ctx.isGuest ? null : (
          <GroupedSection title="Connected accounts">
            {providers.map(({ id, name }) => {
              const isLinked = linkedProviders.has(id);
              const busy = linkingProvider === id;
              return (
                <ListRow
                  key={id}
                  label={name}
                  value={isLinked ? 'Connected' : 'Connect'}
                  chevron
                  trailing={busy ? <ActivityIndicator size="small" color={colors.textSecondary} /> : undefined}
                  onPress={busy ? undefined : () => (isLinked ? void handleUnlinkProvider(id) : void handleLinkProvider(id))}
                  testID={`link-${id}-btn`}
                />
              );
            })}
          </GroupedSection>
        )}

        </>
      ) : null}

      {page === 'dev' ? (
        <>
      {/* Dev only: the Breaker Panel, and the test account's feature list. */}
        {BreakerPanelSection || TestPanelSection ? (
          <View>
            {BreakerPanelSection ? <BreakerPanelSection onCloseSettings={onClose} /> : null}
            {TestPanelSection ? <TestPanelSection onCloseSettings={onClose} /> : null}
          </View>
        ) : null}
        <GroupedSection title="Tours" footer="Back to a fresh install: the welcome sheet and every tour show again.">
          <ListRow label="Reset welcome and tours" icon="rotate-ccw" iconColor={colors.textSecondary}
            onPress={() => { tours.resetAll(); onClose(); toast.show({ kind: 'success', title: 'Tours reset', message: 'Go to Home to see the welcome sheet.' }); }}
            testID="settings-tour-reset" />
        </GroupedSection>
        </>
      ) : null}

      {page === 'help' ? (
        <>
          <GroupedSection>
            <ListRow
            label="Help and FAQ"
            icon="help-circle"
            iconColor={colors.textSecondary}
            chevron
            onPress={() => onOpenHelpFaq?.()}
            testID="settings-faq"
          />
          <ListRow
            label="Walkthrough"
            icon="compass"
            iconColor={colors.textSecondary}
            chevron
            onPress={() => onReplayTour?.()}
            testID="settings-walkthrough"
          />
          </GroupedSection>
          <GroupedSection title="Tours" footer="A tour shows the next time you open that screen.">
            {(['home', 'workout', 'run', 'insights'] as TourId[]).map((id) => (
              <ListRow key={id} label={TOUR_LABEL[id]} icon="rotate-ccw" iconColor={colors.textSecondary}
                onPress={() => replayTours([id])} testID={`settings-tour-${id}`} />
            ))}
            <ListRow label="List and Focus mode" icon="rotate-ccw" iconColor={colors.textSecondary}
              onPress={() => replayTours(['modes', 'list', 'focus'])} testID="settings-tour-modes" />
            <ListRow label="Show all tours again" icon="sparkles" iconColor={colors.textSecondary}
              onPress={() => replayTours()} testID="settings-tour-all" />
          </GroupedSection>
          <GroupedSection title="Legal">
          <ListRow label="Privacy Policy" chevron onPress={() => void Linking.openURL('https://zealplus.app/privacy-policy.html')} testID="legal-privacy-policy" />
          <ListRow label="Terms of Service" chevron onPress={() => void Linking.openURL('https://zealplus.app/terms-of-service.html')} testID="legal-terms-of-service" />
        </GroupedSection>

        </>
      ) : null}
    </Drawer>

    <RunSettingsDrawer
      visible={runSettingsVisible}
      onClose={() => setRunSettingsVisible(false)}
    />
    <VoiceDrawer mode="workout" visible={voiceVisible} onClose={() => setVoiceVisible(false)} />

    </>
  );
}
