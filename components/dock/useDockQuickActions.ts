import { isCommunityEnabled } from '@/services/breakers';
import { usePreview, useCommunityPreview, showSheet } from '@/services/communityPreview';
import { usePathname, useRouter } from 'expo-router';
import type { SFSymbol } from 'sf-symbols-typescript';
import type { AppIconName } from '@/constants/iconMap';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { notice } from '@/services/confirm';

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

  const preview = useCommunityPreview();
  const page = usePreview(s => s.page);
  const path = usePathname();
  if (preview && page !== 'journal' && path === '/community') {
    const items = [
      ['share', 'Share a workout', 'share', 'square.and.arrow.up'],
      ['invite', 'Invite a friend', 'user', 'person.badge.plus'],
      ['create', 'Create a crew', 'users', 'person.2.fill'],
      ['partner', 'Invite to train', 'dumbbell', 'dumbbell.fill'],
    ] as const;
    return items.map(([key, label, iconName, sfSymbol]) => ({
      key, label, iconName, sfSymbol, locked: false,
      onPress: () => {
        closeMenu();
        setTimeout(() => {
          if (isCommunityEnabled() && usePreview.getState().page !== 'journal') showSheet(key);
        }, openDelayMs);
      },
    }));
  }
  return [
    {
      key: 'track-live',
      label: isLiveSession ? 'Resume Workout' : 'Track Live',
      iconName: 'sparkles',
      sfSymbol: 'sparkles',
      onPress: () => {
        closeMenu();
        // Guard: a planned (non-Freestyle) workout is already active —
        // don't clobber it. Prompt the user instead.
        if (tracking.isWorkoutActive && !isLiveSession) {
          setTimeout(() => void notice('Workout in Progress', 'Finish your current workout before starting a new Live Track session.'), openDelayMs);
          return;
        }
        setTimeout(() => router.push('/live-track' as any), openDelayMs);
      },
      locked: false,
    },
    {
      key: 'start-plan',
      label: 'Start a Plan',
      iconName: 'calendar-range',
      sfSymbol: 'calendar.badge.clock',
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
      label: 'Log Activity',
      iconName: 'clipboard-list',
      sfSymbol: 'list.clipboard',
      // One drawer for everything you did elsewhere: a Type menu picks workout, run, bike, swim...
      onPress: () => { closeMenu(); setTimeout(() => tracking.setLogPreviousVisible(true), openDelayMs); },
      locked: false,
    },
    {
      key: 'favorites',
      label: 'Favorites',
      iconName: 'heart',
      sfSymbol: 'heart',
      // Saved workouts, with "New custom workout" on top (the old Build Workout drawer).
      onPress: () => { closeMenu(); setTimeout(() => tracking.setBuildWorkoutVisible(true), openDelayMs); },
      locked: false,
    },
  ];
}
