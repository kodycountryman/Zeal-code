import type { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import type { GeneratedWorkout, WorkoutExercise } from '@/services/workoutEngine';
import {
  requestNotificationPermissions,
  scheduleRestCompleteNotification,
  showRestTimerNotification,
  dismissRestTimerNotification,
  presentRunMilestoneNotification,
} from '@/services/notificationService';
import { isLiveActivityAvailable } from '@/modules/zeal-live-activity/src';

/**
 * TEST PANEL FEATURES
 *
 * The list behind Settings → Test Panel (only shown for the test account, see
 * constants/testAccount.ts). Each entry is one row with a Play button that runs
 * the REAL feature code with sample data, so a feature can be tried in
 * seconds instead of a full workout.
 *
 * To add a testable feature as you build it: append one object to
 * TEST_FEATURES below. That's all; the panel renders it.
 */

export interface TestFeatureContext {
  tracking: ReturnType<typeof useWorkoutTracking>;
  /** Navigate to a route. Closes the Settings drawer first, then goes. */
  navigate: (path: string) => void;
}

export interface TestFeature {
  id: string;
  title: string;
  /** One line: what Play does, and what to look/listen for. */
  description: string;
  /** Runs the real code path. The returned text is shown under the row. */
  run: (ctx: TestFeatureContext) => Promise<string> | string;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Empty Live Track session shell: the same shape the Live Track screen starts with. */
function sampleSession(): GeneratedWorkout {
  return {
    warmup: [],
    workout: [],
    cardio: [],
    cooldown: [],
    recovery: [],
    estimatedDuration: 45,
    style: 'Freestyle',
    split: 'Test Session',
    metconFormat: null,
    metconTimeCap: null,
    metconRounds: null,
  };
}

/**
 * A demo built from today's real generated workout: its exercises regrouped as a
 * superset, a circuit or an EMOM so the walk-through and Live Activity can be
 * tried on each layout. Returns null until today's workout has been generated.
 */
function demoWorkout(
  tracking: TestFeatureContext['tracking'],
  kind: 'superset' | 'circuit' | 'emom',
): GeneratedWorkout | null {
  const base = tracking.currentGeneratedWorkout;
  const pool = base?.workout ?? [];
  if (!base || pool.length < 2) return null;
  const strip = (ex: WorkoutExercise, i: number): WorkoutExercise => ({ ...ex, id: `demo_${kind}_${i}_${ex.id}`, groupId: null, groupType: null });
  const exercises = pool.map(strip);
  const group = (list: WorkoutExercise[], type: WorkoutExercise['groupType'], sets: number) =>
    list.map(ex => ({ ...ex, groupId: `demo_${kind}`, groupType: type, sets }));
  let workout: WorkoutExercise[];
  if (kind === 'superset') workout = [...group(exercises.slice(0, 2), 'superset', 3), ...exercises.slice(2, 3)];
  else if (kind === 'circuit') workout = group(exercises.slice(0, Math.min(5, exercises.length)), 'circuit', 3);
  else workout = group(exercises.slice(0, Math.min(3, exercises.length)), 'rounds', 1);
  return {
    ...base,
    workout,
    coreFinisher: [],
    split: `Demo ${kind === 'emom' ? 'EMOM' : kind[0].toUpperCase() + kind.slice(1)}`,
    metconFormat: kind === 'emom' ? 'EMOM' : null,
    metconTimeCap: kind === 'emom' ? 6 : null,
    metconRounds: kind === 'emom' ? 6 : null,
  };
}

function startDemo(ctx: TestFeatureContext, kind: 'superset' | 'circuit' | 'emom'): string {
  const demo = demoWorkout(ctx.tracking, kind);
  if (!demo) return "Open the Train tab once so today's workout is generated, then try again";
  ctx.tracking.resetWorkout();
  ctx.tracking.startWorkout(demo, false);
  ctx.navigate('/train?mode=workout&walkthrough=1');
  return `Started "${demo.split}" in the walk-through`;
}

export const TEST_FEATURES: TestFeature[] = [
  {
    id: 'notification-permission',
    title: 'Notification permission',
    description: 'Asks for notification permission (needed by every notification test below).',
    run: async () => {
      const status = await requestNotificationPermissions();
      return status === 'granted' ? 'Permission granted' : `Permission ${status}: enable it in Settings → Notifications`;
    },
  },
  {
    id: 'rest-timer',
    title: 'Rest timer (15 s)',
    description: 'Starts a Live Track session and runs the real rest timer. At zero the app buzzes (haptic).',
    run: ({ tracking, navigate }) => {
      if (!tracking.isWorkoutActive) tracking.startWorkout(sampleSession(), false);
      tracking.startRestTimer(15);
      navigate('/live-track');
      return 'Rest timer running: 15 s on the Live Track screen';
    },
  },
  {
    id: 'rest-complete-alert',
    title: 'Rest-complete alert (5 s)',
    description: 'Schedules the real "Rest Complete" notification, as the app does when you background it mid-rest. Banner + sound.',
    run: async () => {
      await scheduleRestCompleteNotification(5);
      return 'Scheduled: "Rest Complete" fires in 5 s (turn the volume up)';
    },
  },
  {
    id: 'live-rest-notification',
    title: 'Live rest notification',
    description: 'Shows the rest-timer notification and updates it every second for 10 s, then dismisses it.',
    run: async () => {
      const total = 10;
      for (let remaining = total; remaining > 0; remaining--) {
        await showRestTimerNotification(remaining, total);
        await wait(1000);
      }
      await dismissRestTimerNotification();
      return 'Counted down 10 → 0 and dismissed';
    },
  },
  {
    id: 'run-milestone-notification',
    title: 'Run milestone notification',
    description: 'Fires the real "new PR" notification a run produces on save.',
    run: async () => {
      await presentRunMilestoneNotification('New 5K PR! 🏆', 'You ran your fastest 5K yet: 24:12.', `test_${Date.now()}`);
      return 'Queued: arrives in about 1 s';
    },
  },
  {
    id: 'live-activity',
    title: 'Live Activity + Lock Screen log',
    description: "Starts today's workout. Lock the phone (⌘L in the Simulator): the activity shows the NEXT set and a live rest bar. Tap Log there; reopen the app and the set is logged.",
    run: ({ tracking, navigate }) => {
      if (!isLiveActivityAvailable()) {
        return 'Live Activities are off or unavailable (Settings → zeal+ → Live Activities, iOS 17+)';
      }
      const today = tracking.currentGeneratedWorkout;
      if (!today || today.workout.length === 0) return "Open the Train tab once so today's workout is generated, then try again";
      if (!tracking.isWorkoutActive) tracking.startWorkout(today, false);
      navigate('/train?mode=workout&walkthrough=1');
      return 'Workout started: log a set in the app, then lock the phone';
    },
  },
  {
    id: 'walkthrough-superset',
    title: 'Walk-through: superset',
    description: 'A 2-movement superset (A → B, no rest between) followed by a straight set. Rest starts after each round.',
    run: (ctx) => startDemo(ctx, 'superset'),
  },
  {
    id: 'walkthrough-circuit',
    title: 'Walk-through: circuit',
    description: 'A 5-station circuit: the rail shows the active station, the next two, and "+N more".',
    run: (ctx) => startDemo(ctx, 'circuit'),
  },
  {
    id: 'walkthrough-emom',
    title: 'Walk-through: EMOM',
    description: 'A 6-minute EMOM over 3 stations: the minute ring, the station for this minute, and the next one.',
    run: (ctx) => startDemo(ctx, 'emom'),
  },
  {
    id: 'rest-day-frost',
    title: 'Rest-day frost',
    description: "Clears today's reveal so the frost covers Train and Run again (shows on plan rest days; the test plan's today is one).",
    run: async ({ navigate }) => {
      await AsyncStorage.multiRemove(['@zeal_rest_reveal_v1', '@zeal_run_rest_reveal_v1']);
      navigate('/train?mode=workout');
      return 'Frost reset: Train shows it now (Run on its next open)';
    },
  },
  {
    id: 'finish-profile',
    title: 'Finish-your-profile card',
    description: 'Shows the Home card new users get after the short onboarding: one question at a time (birthday, sex, height, weight, notifications, Apple Health).',
    run: async ({ navigate }) => {
      await AsyncStorage.setItem('@zeal_profile_setup_v1', JSON.stringify({ done: [] }));
      DeviceEventEmitter.emit('zeal:profileSetupChanged');
      navigate('/');
      return 'Card shown on Home (answers here change the test profile only)';
    },
  },
  {
    id: 'reset-session',
    title: 'Reset sample session',
    description: 'Cancels the rest timer and ends any sample Live Track session started above.',
    run: ({ tracking }) => {
      tracking.cancelRestTimer();
      tracking.resetWorkout();
      return 'Session and rest timer reset';
    },
  },
];
