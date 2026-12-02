import React, { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import Pill from '@/components/ui/Pill';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useSubscription } from '@/context/SubscriptionContext';
import { showProGate, PRO_GOLD } from '@/services/proGate';
import { space } from '@/theme/shape';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelectWorkout: () => void;
  onSelectRun: () => void;
  /** @deprecated Hybrid is now a workout style inside the Workout Plan flow.
   *  Kept as an optional prop so existing callers continue to compile while
   *  they're migrated. New callers should not pass it.
   */
  onSelectHybrid?: () => void;
  /** @deprecated Renamed to onSelectWorkout. Old name kept for transitional callers. */
  onSelectStrength?: () => void;
}

/**
 * "Start a Plan" chooser — Phase 5a.
 *
 * Two top-level options: Workout Plan (covers every style — Strength,
 * Bodybuilding, CrossFit, Hyrox, HIIT, Pilates, Mobility, Low-Impact,
 * Hybrid) and Running Plan. Hybrid is no longer a separate top-level
 * choice; it's a workout style picked inside the Workout Plan flow,
 * because a hybrid plan is fundamentally a workout schedule that mixes
 * in run segments.
 *
 * The user can have one active Workout Plan AND one active Running Plan
 * simultaneously (Phase 5b). Picking a plan type that's already active
 * replaces it.
 *
 * Pattern: stateless sheet. The parent owns each builder drawer's
 * visibility and fires the respective callback. Callers typically dismiss
 * this sheet first, then open the matching builder drawer after a short
 * delay to avoid stacked-sheet animation jank.
 */
function PlanTypeChooserSheet({
  visible,
  onClose,
  onSelectWorkout,
  onSelectRun,
  onSelectStrength,
}: Props) {
  const { hasPro, openPaywall } = useSubscription();

  // Bridge old prop name to new behavior
  const handleWorkoutTap = onSelectWorkout ?? onSelectStrength ?? (() => {});

  const handleRunTap = () => {
    if (!hasPro) {
      showProGate('run_plan', openPaywall);
      return;
    }
    onSelectRun();
  };

  return (
    <Drawer visible={visible} onClose={onClose} title="Start a Plan" groupedBackground>
      <GroupedSection footer="Pick the kind of plan that matches your goal. You can run a workout plan and a running plan at the same time.">
        <ListRow
          label="Workout Plan"
          subtitle="Strength, Bodybuilding, CrossFit, HIIT, Pilates, Mobility, Hybrid. Pick your style next."
          icon="dumbbell"
          chevron
          onPress={handleWorkoutTap}
          testID="plan-chooser-workout"
          accessibilityLabel="Start a Workout Plan"
        />
        {/* Run Plan — Pro only */}
        <ListRow
          label="Running Plan"
          subtitle="5K, 10K, Half Marathon, Marathon, or general run training."
          icon="figure-run"
          iconColor={hasPro ? undefined : PRO_GOLD}
          chevron={hasPro}
          trailing={hasPro ? undefined : (
            <View style={styles.locked}>
              <Pill text="Pro" color={PRO_GOLD} />
              <PlatformIcon name="lock" size={16} color={PRO_GOLD} />
            </View>
          )}
          onPress={handleRunTap}
          testID="plan-chooser-run"
          accessibilityLabel="Start a Running Plan"
        />
      </GroupedSection>
    </Drawer>
  );
}

export default memo(PlanTypeChooserSheet);

const styles = StyleSheet.create({
  locked: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
