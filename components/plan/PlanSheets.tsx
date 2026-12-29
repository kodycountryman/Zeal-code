// The workout plan sheets (view, new, edit). Mounted once in the tab layout, so
// any tab can open them through the tracking context.
import React, { useState } from 'react';
import { create } from 'zustand';
import ActivePlanDrawer from '@/components/drawers/ActivePlanDrawer';
import PlanLibraryDrawer from '@/components/plan/PlanLibraryDrawer';
import RunPlanBuilderDrawer from '@/components/drawers/RunPlanBuilderDrawer';
import WorkoutPlanDrawer from '@/components/drawers/WorkoutPlanDrawer';
import MountWhenOpened from '@/components/MountWhenOpened';
import { useAppContext, type WorkoutPlan } from '@/context/AppContext';
import type { PlanCategory } from '@/services/planLibrary';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';

/** Which tab the plan view opens on; unset means its own default. */
export const usePlanViewTab = create<{ tab: 0 | 1 | 2 | undefined; setTab: (tab: 0 | 1 | 2 | undefined) => void }>((set) => ({
  tab: undefined,
  setTab: (tab) => set({ tab }),
}));

/** The type of plan the library opens on; unset shows them all. */
export const usePlanLibraryType = create<{ type: PlanCategory | undefined; setType: (type: PlanCategory | undefined) => void }>((set) => ({
  type: undefined,
  setType: (type) => set({ type }),
}));

export default function PlanSheets() {
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const tab = usePlanViewTab((st) => st.tab);
  const setTab = usePlanViewTab((st) => st.setTab);
  const [editingPlan, setEditingPlan] = useState<WorkoutPlan | undefined>(undefined);
  const libraryType = usePlanLibraryType((st) => st.type);
  const setLibraryType = usePlanLibraryType((st) => st.setType);
  const [runBuilderVisible, setRunBuilderVisible] = useState(false);

  return (
    <>
      <MountWhenOpened open={tracking.workoutPlanVisible}>
        <WorkoutPlanDrawer
          visible={tracking.workoutPlanVisible}
          onClose={() => { tracking.setWorkoutPlanVisible(false); setEditingPlan(undefined); }}
          editPlan={editingPlan}
          onPickTriathlon={() => {
            tracking.setWorkoutPlanVisible(false);
            setEditingPlan(undefined);
            setLibraryType('triathlon');
            setTimeout(() => tracking.setPlanChooserVisible(true), 250);
          }}
        />
      </MountWhenOpened>

      <MountWhenOpened open={tracking.planChooserVisible}>
        <PlanLibraryDrawer
          visible={tracking.planChooserVisible}
          initialType={libraryType}
          onClose={() => { tracking.setPlanChooserVisible(false); setLibraryType(undefined); }}
          onSelectWorkout={() => {
            tracking.setPlanChooserVisible(false);
            setLibraryType(undefined);
            setTimeout(() => tracking.setWorkoutPlanVisible(true), 250);
          }}
          onSelectRun={() => {
            tracking.setPlanChooserVisible(false);
            setLibraryType(undefined);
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
