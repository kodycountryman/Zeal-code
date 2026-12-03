import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import type { SFSymbol } from 'sf-symbols-typescript';
import type { AppIconName } from '@/constants/iconMap';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useLogRun } from '@/services/logRun';

export interface DockQuickAction {
  key: string;
  label: string;
  /** PlatformIcon name used by the custom dock (iOS < 27). */
  iconName: AppIconName;
  /** SF Symbol used by the native menu (iOS 27+). */
  sfSymbol: SFSymbol;
  onPress: () => void;
  locked: boolean;
}

/**
 * The "+" quick actions, shared by the custom FloatingDock and the native
 * iOS 27 tab bar so both offer the same actions in the same order.
 *
 * @param closeMenu  Called first, to dismiss whichever menu is showing.
 * @param openDelayMs Delay before opening the next surface, so the menu has
 *                    finished dismissing (the custom menu animates out).
 */
export function useDockQuickActions(closeMenu: () => void, openDelayMs: number): DockQuickAction[] {
  const router = useRouter();
  const tracking = useWorkoutTracking();
  const isLiveSession = tracking.isWorkoutActive && tracking.activeWorkout?.style === 'Freestyle';

  return [
    {
      key: 'track-live',
      label: isLiveSession ? 'Resume Workout' : 'Track Live',
      iconName: 'dumbbell',
      sfSymbol: 'dumbbell',
      onPress: () => {
        closeMenu();
        // Guard: a planned (non-Freestyle) workout is already active —
        // don't clobber it. Prompt the user instead.
        if (tracking.isWorkoutActive && !isLiveSession) {
          setTimeout(() => Alert.alert(
            'Workout in Progress',
            'Finish your current workout before starting a new Live Track session.',
            [{ text: 'OK' }],
          ), openDelayMs);
          return;
        }
        setTimeout(() => router.push('/live-track' as any), openDelayMs);
      },
      locked: false,
    },
    {
      key: 'build-workout',
      label: 'Build Workout',
      iconName: 'hammer',
      sfSymbol: 'hammer',
      onPress: () => { closeMenu(); setTimeout(() => tracking.setBuildWorkoutVisible(true), openDelayMs); },
      locked: false,
    },
    {
      key: 'start-run',
      label: 'Start a Run',
      iconName: 'figure-run',
      sfSymbol: 'figure.run',
      onPress: () => { closeMenu(); setTimeout(() => router.push('/train?mode=run' as any), openDelayMs); },
      locked: false,
    },
    {
      key: 'start-plan',
      label: 'Start a Plan',
      iconName: 'sparkles',
      sfSymbol: 'sparkles',
      onPress: () => {
        closeMenu();
        // Opens the unified PlanTypeChooserSheet (mounted in the tab layout).
        // User picks Strength / Run / Hybrid from the sheet, which routes
        // to the appropriate builder drawer.
        setTimeout(() => tracking.setPlanChooserVisible(true), openDelayMs);
      },
      locked: false,
    },
    {
      key: 'log-previous',
      label: 'Log a Workout',
      iconName: 'clipboard-list',
      sfSymbol: 'list.clipboard',
      onPress: () => {
        closeMenu();
        setTimeout(() => tracking.setLogPreviousVisible(true), openDelayMs);
      },
      locked: false,
    },
    {
      key: 'log-run',
      label: 'Log a Run',
      iconName: 'figure-run',
      sfSymbol: 'figure.run',
      onPress: () => {
        closeMenu();
        setTimeout(() => useLogRun.getState().open(), openDelayMs);
      },
      locked: false,
    },
  ];
}
