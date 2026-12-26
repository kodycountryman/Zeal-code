/**
 * The profile drawer and everything reached from it (About Me, Insights, Settings and its pages), mounted once above
 * the tabs. Open them with services/profileSheets. They used to live in Home and Train, so Run had no copy of its own.
 */
import React from 'react';
import { useRouter } from 'expo-router';
import MountWhenOpened from '@/components/MountWhenOpened';
import AboutMeDrawer from '@/components/drawers/AboutMeDrawer';
import AthleteProfileDrawer from '@/components/drawers/AthleteProfileDrawer';
import ColorThemeDrawer from '@/components/drawers/ColorThemeDrawer';
import EquipmentDrawer from '@/components/drawers/EquipmentDrawer';
import ExerciseCatalogDrawer from '@/components/drawers/ExerciseCatalogDrawer';
import HelpFaqDrawer from '@/components/drawers/HelpFaqDrawer';
import InsightsDrawer from '@/components/drawers/InsightsDrawer';
import SettingsDrawer from '@/components/drawers/SettingsDrawer';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useProfileSheets } from '@/services/profileSheets';

export default function ProfileSheets() {
  const router = useRouter();
  const { open, workoutsOnly, show, hide, hideAll } = useProfileSheets();
  const { exerciseCatalogVisible, setExerciseCatalogVisible } = useWorkoutTracking();
  const closeCatalog = () => setExerciseCatalogVisible(false);

  return (
    <>
      <AthleteProfileDrawer
        visible={!!open.profile}
        onClose={() => hide('profile')}
        onOpenAboutMe={() => show('aboutMe')}
        onOpenInsights={() => show('insights')}
        onOpenSettings={() => show('settings')}
      />
      <MountWhenOpened open={!!open.aboutMe}>
        <AboutMeDrawer visible={!!open.aboutMe} onClose={() => hide('aboutMe')} />
      </MountWhenOpened>
      <MountWhenOpened open={!!open.insights}>
        <InsightsDrawer visible={!!open.insights} onClose={() => hide('insights')} />
      </MountWhenOpened>
      <MountWhenOpened open={!!open.settings}>
        <SettingsDrawer
          workoutsOnly={workoutsOnly}
          visible={!!open.settings}
          onClose={() => hide('settings')}
          onOpenColorTheme={() => show('colorTheme')}
          onOpenEquipment={() => show('equipment')}
          onOpenExerciseCatalog={() => setExerciseCatalogVisible(true)}
          onOpenHelpFaq={() => show('help')}
          onReplayTour={() => {
            hideAll();
            // Let the drawers leave before the walkthrough page comes in.
            setTimeout(() => router.push('/walkthrough'), 350);
          }}
        />
      </MountWhenOpened>
      <MountWhenOpened open={!!open.colorTheme}>
        <ColorThemeDrawer visible={!!open.colorTheme} onClose={() => hide('colorTheme')} />
      </MountWhenOpened>
      <MountWhenOpened open={!!open.equipment}>
        <EquipmentDrawer visible={!!open.equipment} onClose={() => hide('equipment')} />
      </MountWhenOpened>
      <MountWhenOpened open={exerciseCatalogVisible}>
        <ExerciseCatalogDrawer visible={exerciseCatalogVisible} onClose={closeCatalog} onBack={closeCatalog} />
      </MountWhenOpened>
      <MountWhenOpened open={!!open.help}>
        <HelpFaqDrawer visible={!!open.help} onClose={() => hide('help')} onBack={() => hide('help')} />
      </MountWhenOpened>
    </>
  );
}
