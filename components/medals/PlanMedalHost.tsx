import React, { useEffect } from 'react';
import { Modal, View, Text, Pressable, Share, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import PlanMedalArt from '@/components/medals/PlanMedalArt';
import { Snowfall } from '@/components/advent/ChristmasEffects';
import { useAppContext } from '@/context/AppContext';
import { usePlanFinish, usePlanProgressFn } from '@/components/medals/usePlanFinish';
import { tierLabel, usePlanMedalStore } from '@/services/planMedals';
import { FONT, IOS_TEXT } from '@/constants/typography';
import { Alert } from 'react-native';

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
    if (!loaded) return;
    for (const p of plans) {
      if (!p || p.is75Hard || prompted.includes(p.id)) continue;
      const { done, total } = progressOf(p);
      if (total > 0 && done >= total) {
        markPrompted(p.id);
        Alert.alert('Plan complete!', `You finished every planned day of ${p.name}.`, [
          { text: 'Later', style: 'cancel' },
          { text: 'Finish plan', onPress: () => finish(p) },
        ]);
        break;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, loaded]);

  if (!celebrate) return null;
  const label = tierLabel(celebrate.tier);
  const share = () => {
    Share.share({
      message: `I earned a ${label} medal for finishing ${celebrate.planName} on Zeal+! ${celebrate.daysDone} of ${celebrate.daysTotal} days (${celebrate.pct}%).`,
    }).catch(() => {});
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={clear}>
      <View style={styles.root} testID="plan-medal-celebration">
        <LinearGradient colors={['#101826', '#0a0f1a', '#06080f']} style={StyleSheet.absoluteFill} />
        <Snowfall height={900} count={18} subtle />
        <View style={styles.card}>
          <Text style={styles.eyebrow}>PLAN FINISHED</Text>
          <Text style={styles.title}>{label} medal earned</Text>
          <PlanMedalArt tier={celebrate.tier} mode={celebrate.mode} size={160} />
          <Text style={styles.name}>{celebrate.planName}</Text>
          <Text style={styles.sub}>{celebrate.daysDone} of {celebrate.daysTotal} days · {celebrate.pct}%</Text>
          <Text style={styles.sub2}>It's saved on your profile.</Text>
          <Pressable onPress={share} style={styles.shareBtn} accessibilityRole="button" testID="plan-medal-share">
            <Text style={styles.shareText}>Share</Text>
          </Pressable>
          <Pressable onPress={clear} style={styles.doneBtn} accessibilityRole="button" testID="plan-medal-done">
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { alignItems: 'center', gap: 8, width: '100%' },
  eyebrow: { color: '#ffd54a', ...IOS_TEXT.footnote, ...FONT.bold, letterSpacing: 1.4 },
  title: { color: '#fff', fontSize: 26, lineHeight: 32, ...FONT.bold, textAlign: 'center', marginBottom: 14 },
  name: { color: '#fff', fontSize: 20, ...FONT.bold, marginTop: 12, textAlign: 'center' },
  sub: { color: 'rgba(255,255,255,0.8)', ...IOS_TEXT.subheadline },
  sub2: { color: 'rgba(255,255,255,0.55)', ...IOS_TEXT.footnote },
  shareBtn: { marginTop: 22, height: 50, alignSelf: 'stretch', borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  shareText: { color: '#fff', ...IOS_TEXT.headline },
  doneBtn: { height: 50, alignSelf: 'stretch', borderRadius: 25, backgroundColor: '#f87116', alignItems: 'center', justifyContent: 'center' },
  doneText: { color: '#fff', ...IOS_TEXT.headline },
});
