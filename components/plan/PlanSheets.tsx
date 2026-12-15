// The workout plan sheets (view, new, edit). Mounted once in the tab layout, so
// any tab can open them through the tracking context.
import React, { useState } from 'react';
import { create } from 'zustand';
import ActivePlanDrawer from '@/components/drawers/ActivePlanDrawer';
import PlanTypeChooserSheet from '@/components/drawers/PlanTypeChooserSheet';
import RunPlanBuilderDrawer from '@/components/drawers/RunPlanBuilderDrawer';
import WorkoutPlanDrawer from '@/components/drawers/WorkoutPlanDrawer';
import MountWhenOpened from '@/components/MountWhenOpened';
import { useAppContext, type WorkoutPlan } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';

/** Which tab the plan view opens on; unset means its own default. */
export const usePlanViewTab = create<{ tab: 0 | 1 | 2 | undefined; setTab: (tab: 0 | 1 | 2 | undefined) => void }>((set) => ({
  tab: undefined,
  setTab: (tab) => set({ tab }),
}));

export default function PlanSheets() {
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const tab = usePlanViewTab((st) => st.tab);
  const setTab = usePlanViewTab((st) => st.setTab);
  const [editingPlan, setEditingPlan] = useState<WorkoutPlan | undefined>(undefined);
  const [runBuilderVisible, setRunBuilderVisible] = useState(false);

  return (
    <>
      <MountWhenOpened open={tracking.workoutPlanVisible}>
        <WorkoutPlanDrawer
          visible={tracking.workoutPlanVisible}
          onClose={() => { tracking.setWorkoutPlanVisible(false); setEditingPlan(undefined); }}
          editPlan={editingPlan}
        />
      </MountWhenOpened>

      <MountWhenOpened open={tracking.planChooserVisible}>
        <PlanTypeChooserSheet
          visible={tracking.planChooserVisible}
          onClose={() => tracking.setPlanChooserVisible(false)}
          onSelectWorkout={() => {
            tracking.setPlanChooserVisible(false);
            setTimeout(() => tracking.setWorkoutPlanVisible(true), 250);
          }}
          onSelectRun={() => {
            tracking.setPlanChooserVisible(false);
            setTimeout(() => setRunBuilderVisible(true), 250);
          }}
        />
      </MountWhenOpened>

      <MountWhenOpened open={runBuilderVisible}>
        <RunPlanBuilderDrawer visible={runBuilderVisible} onClose={() => setRunBuilderVisible(false)} />
      </MountWhenOpened>

      <MountWhenOpened open={tracking.activePlanVisible}>
        <ActivePlanDrawer
          visible={tracking.activePlanVisible}
          initialTab={tab}
          onClose={() => { tracking.setActivePlanVisible(false); setTab(undefined); }}
          onStartNewPlan={() => tracking.setPlanChooserVisible(true)}
          onEditPlan={() => {
            setEditingPlan(ctx.activePlan ?? undefined);
            tracking.setWorkoutPlanVisible(true);
          }}
        />
      </MountWhenOpened>
    </>
  );
}
