import React, { useEffect, useRef } from 'react';
import { View, Share, StyleSheet } from 'react-native';
import PopupCard from '@/components/ui/PopupCard';
import MedalShareCard from '@/components/medals/MedalShareCard';
import { captureAndShareCard } from '@/services/medalShare';
import { PLAN_SHARE_GRADIENTS as SHARE_GRADIENTS } from '@/components/medals/shareStyles';
import PlanMedalArt from '@/components/medals/PlanMedalArt';
import { Snowfall } from '@/components/advent/ChristmasEffects';
import { useAppContext } from '@/context/AppContext';
import { usePlanFinish, usePlanProgressFn } from '@/components/medals/usePlanFinish';
import { tierLabel, usePlanMedalStore } from '@/services/planMedals';
import { confirm } from '@/services/confirm';

/**
 * Mounted once in the tab layout: shows the full-screen medal celebration, and asks
 * "Finish plan?" once when the last planned day of a plan has been completed.
 */
export default function PlanMedalHost() {
  const ctx = useAppContext();
  const progressOf = usePlanProgressFn();
  const finish = usePlanFinish();
  const celebrate = usePlanMedalStore((s) => s.celebrate);
  const clear = usePlanMedalStore((s) => s.clearCelebrate);
  const loaded = usePlanMedalStore((s) => s.loaded);
  const prompted = usePlanMedalStore((s) => s.prompted);
  const markPrompted = usePlanMedalStore((s) => s.markPrompted);

  const plans = [ctx.activePlan, ctx.activeRunPlan];
  const key = plans.map((p) => (p ? `${p.id}:${progressOf(p).done}/${progressOf(p).total}` : '-')).join('|');
  useEffect(() => {
    // A second finished plan waits until the medal screen for the first is closed.
    if (!loaded || celebrate) return;
    for (const p of plans) {
      if (!p || p.is75Hard || prompted.includes(p.id)) continue;
      const { done, total } = progressOf(p);
      if (total > 0 && done >= total) {
        markPrompted(p.id);
        void confirm({ title: 'Plan complete!', message: `You finished every planned day of ${p.name}.`, cancelLabel: 'Later', confirmLabel: 'Finish plan' }).then((yes) => {
          if (yes) finish(p);
        });
        break;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, loaded, celebrate]);

  const cardRef = useRef<View>(null);
  if (!celebrate) return null;
  const label = tierLabel(celebrate.tier);
  const share = async () => {
    // Preferred: the poster as an image. If capture fails, fall back to a text share.
    const ok = await captureAndShareCard(cardRef, `zeal-medal-${celebrate.planId}.png`, 'Share your medal');
    if (ok) return;
    Share.share({
      message: `I earned a ${label} medal for finishing ${celebrate.planName} on Zeal+! ${celebrate.daysDone} of ${celebrate.daysTotal} days (${celebrate.pct}%).`,
    }).catch(() => {});
  };
  const g = SHARE_GRADIENTS[celebrate.tier];
  return (
    <PopupCard
      visible
      onClose={clear}
      art={<PlanMedalArt tier={celebrate.tier} mode={celebrate.mode} size={150} />}
      title={`${label} medal earned`}
      message={`${celebrate.planName}\n${celebrate.daysDone} of ${celebrate.daysTotal} days · ${celebrate.pct}%\nIt's saved on your profile.`}
      actions={[{ label: 'Done', onPress: clear, testID: 'plan-medal-done' }]}
      link={{ label: 'Share', onPress: share, testID: 'plan-medal-share' }}
      backdrop={<Snowfall height={900} count={18} subtle />}
      dismissOnBackdrop={false}
      testID="plan-medal-celebration"
    >
      {/* Off-screen poster that the Share button captures as an image. */}
      <View style={styles.offscreen} pointerEvents="none">
        <MedalShareCard
          ref={cardRef}
          art={<PlanMedalArt tier={celebrate.tier} mode={celebrate.mode} size={170} />}
          gradient={g.gradient}
          glow={g.glow}
          eyebrow="PLAN FINISHED"
          title={`${label} Medal`}
          name={celebrate.planName}
          stat={`${celebrate.daysDone} of ${celebrate.daysTotal} days · ${celebrate.pct}%`}
        />
      </View>
    </PopupCard>
  );
}


const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -2000, top: 0 },
});
