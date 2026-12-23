// The paywall's swipeable pages: a headline and one glass card showing what Pro opens.
// Always dark, like the rest of the sales screens, so the glass here ignores the app theme.
import React, { forwardRef } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import GlassEdge from '@/components/GlassEdge';
import { PlatformIcon } from '@/components/PlatformIcon';
import { planPhoto } from '@/components/plan/planPhotos';
import type { AppIconName } from '@/constants/iconMap';
import FirstWeek from '@/components/paywall/FirstWeek';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { getTrainingLoadTrend } from '@/services/insightsEngine';
import type { OfferState } from '@/services/paywallOffer';
import { PAYWALL_PAGES, type PaywallPage } from '@/services/paywallTarget';
import { PLAN_LIBRARY, getCuratedPlan, planMeta } from '@/services/planLibrary';
import { DEFAULT_WEEK_STYLE } from '@/services/firstWeek';
import { PRO_STYLES, PRO_STYLES_SET } from '@/services/proGate';
import { brandType, onDark } from '@/theme/brand';
import { ON_ACCENT, black } from '@/theme/color';
import { circle, radius, space, GUTTER } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

const SHADE = [black(0), black(0.75)] as const;
const SHOWN_PLANS = ['strength-powerbuilding', 'run-half-beginner', 'hybrid-race-prep', 'bb-ppl'];

const INSIGHTS: { icon: AppIconName; label: string }[] = [
  { icon: 'bar-chart-3', label: 'Training load, week by week' },
  { icon: 'dumbbell', label: 'Strength trends and personal records' },
  { icon: 'calendar', label: 'Your full workout history' },
];
/** Bar heights (share of the chart) for people without two weeks of workouts yet. Labelled as an example. */
const EXAMPLE = [0.4, 0.52, 0.64, 0.38, 0.7, 0.82, 0.94, 0.55];
const MIN_WEEKS = 2;

const MORE: { gates: string[]; icon: AppIconName; label: string }[] = [
  { gates: ['routePlanner', 'runAudioCoaching'], icon: 'figure-run', label: 'Route planner' },
  { gates: ['healthSync'], icon: 'heart', label: 'Apple Health sync' },
  { gates: ['equipment'], icon: 'dumbbell', label: 'Workouts fit to your equipment' },
  { gates: ['savedWorkouts'], icon: 'bookmark', label: 'Unlimited saved workouts' },
  { gates: ['exercisePrefs', 'aboutMe'], icon: 'user', label: 'Exercise likes and full profile' },
  { gates: ['achievements', '75hard'], icon: 'trophy', label: 'Achievements and 75 Hard' },
];

function headline(page: PaywallPage, detail?: string): { title: string; sub: string } {
  if (page === 'week') {
    return detail && PRO_STYLES_SET.has(detail) && detail !== 'Hybrid'
      ? { title: `Your first week\nof ${detail}.`, sub: 'Built around your level and equipment. Tap a day.' }
      : { title: 'Your first week\non Pro.', sub: 'Lifting and running, built around you. Tap a day.' };
  }
  if (page === 'styles') {
    return {
      title: 'Train every\nway you like.',
      sub: `Strength is free. Pro adds ${PRO_STYLES.length} more styles.`,
    };
  }
  if (page === 'plans') return { title: 'A plan that\nbuilds with you.', sub: `${PLAN_LIBRARY.length} ready-made plans, or one built for your race date.` };
  if (page === 'insights') return { title: 'See the work\nadd up.', sub: 'What you lifted, ran and improved.' };
  return { title: 'And the rest\nof Zeal.', sub: 'One subscription, everything in the app.' };
}

/** Their own weekly weight lifted, once there is enough of it to be worth looking at. */
function Load({ accent }: { accent: string }) {
  const { workoutHistory } = useWorkoutTracking();
  const volumes = getTrainingLoadTrend(workoutHistory).weeks.map((w) => w.totalVolume);
  const top = Math.max(...volumes);
  const own = volumes.filter((v) => v > 0).length >= MIN_WEEKS;
  const bars = own ? volumes.map((v) => v / top) : EXAMPLE;
  return (
    <>
      <Text style={styles.chartTitle}>{own ? 'Your last 8 weeks, weight lifted' : 'Example: 8 weeks, weight lifted'}</Text>
      <View style={styles.chart} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {bars.map((h, i) => (
          <View key={i} style={[styles.bar, { height: `${Math.max(h, 0.03) * 100}%`, backgroundColor: accent }]} />
        ))}
      </View>
    </>
  );
}

function Glass({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.glass}>
      <GlassEdge radius={radius.card} />
      {children}
    </View>
  );
}

function Styles({ detail, accent }: { detail?: string; accent: string }) {
  // Four rows that fit above the price on any screen height.
  const height = Math.round(useWindowDimensions().height * 0.087);
  return (
    <View style={styles.grid}>
      {PRO_STYLES.map((name) => (
        <View key={name} style={[styles.tile, { height }, name === detail && { borderColor: accent }]}>
          <Image source={planPhoto({ style: name })} style={styles.tilePhoto} resizeMode="cover" />
          <LinearGradient colors={SHADE} style={StyleSheet.absoluteFill} />
          <Text style={styles.tileName}>{name}</Text>
        </View>
      ))}
    </View>
  );
}

function Plans() {
  return (
    <>
      {SHOWN_PLANS.map((id, i) => {
        const plan = getCuratedPlan(id);
        if (!plan) return null;
        return (
          <View key={id} style={[styles.row, i > 0 && styles.rowLine]}>
            <Image source={planPhoto({ curatedPlanId: id })} style={styles.thumb} resizeMode="cover" />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={1}>{plan.name}</Text>
              <Text style={styles.rowSub} numberOfLines={1}>{planMeta(plan)}</Text>
            </View>
          </View>
        );
      })}
    </>
  );
}

function IconRow({ icon, label, line, lit, accent }: { icon: AppIconName; label: string; line: boolean; lit?: boolean; accent: string }) {
  return (
    <View style={[styles.row, styles.iconRow, line && styles.rowLine]}>
      <View style={styles.iconSlot}>
        <PlatformIcon name={icon} size={18} color={lit ? accent : ON_ACCENT} strokeWidth={2} />
      </View>
      <Text style={[styles.rowTitle, styles.rowText, lit && { color: accent }]}>{label}</Text>
      <PlatformIcon name="check" size={14} color={accent} strokeWidth={2.5} />
    </View>
  );
}

interface Props {
  width: number;
  first: number;
  detail?: string;
  accent: string;
  offer: OfferState;
  onPage: (index: number) => void;
}

const PaywallPages = forwardRef<ScrollView, Props>(function PaywallPages({ width, first, detail, accent, offer, onPage }, ref) {
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => onPage(Math.round(e.nativeEvent.contentOffset.x / width));
  return (
    <ScrollView
      ref={ref}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      contentOffset={{ x: first * width, y: 0 }}
      onMomentumScrollEnd={settle}
      style={styles.pager}
    >
      {PAYWALL_PAGES.map((key) => {
        const { title, sub } = headline(key, detail);
        return (
          <ScrollView key={key} style={{ width }} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
            <Text style={styles.headline}>{title}</Text>
            <Text style={styles.sub}>{sub}</Text>
            {/* The photos stand on the backdrop by themselves; the lists sit on glass. */}
            {key === 'week' ? (
              <FirstWeek style={detail && PRO_STYLES_SET.has(detail) ? detail : DEFAULT_WEEK_STYLE} accent={accent} offer={offer} Glass={Glass} />
            ) : key === 'styles' ? <Styles detail={detail} accent={accent} /> : (
            <Glass>
              {key === 'plans' ? <Plans /> : null}
              {key === 'insights' ? (
                <>
                  <Load accent={accent} />
                  {INSIGHTS.map((r) => <IconRow key={r.label} icon={r.icon} label={r.label} line accent={accent} />)}
                </>
              ) : null}
              {key === 'more' ? MORE.map((r, i) => (
                <IconRow key={r.label} icon={r.icon} label={r.label} line={i > 0} lit={!!detail && r.gates.includes(detail)} accent={accent} />
              )) : null}
            </Glass>
            )}
          </ScrollView>
        );
      })}
    </ScrollView>
  );
});

export default PaywallPages;

const styles = StyleSheet.create({
  pager: { flex: 1 },
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: GUTTER },
  headline: { ...brandType.paywallHeadline, color: ON_ACCENT, textAlign: 'center' },
  sub: { ...text.subhead, color: onDark(0.65), textAlign: 'center', marginTop: space[2], marginBottom: space[4] },
  glass: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: onDark(0.07), padding: space[3] },

  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space[2] },
  tile: { width: '48.6%', borderRadius: radius.group, borderCurve: 'continuous', overflow: 'hidden', justifyContent: 'flex-end', borderWidth: 2, borderColor: 'transparent' },
  tilePhoto: { position: 'absolute', width: '100%', height: '100%' },
  tileName: { ...text.footnote, ...FONT.bold, color: ON_ACCENT, paddingHorizontal: space[3], paddingBottom: space[2] },

  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingHorizontal: space[1] },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: onDark(0.14) },
  rowText: { flex: 1 },
  rowTitle: { ...text.subhead, ...FONT.semibold, color: ON_ACCENT },
  rowSub: { ...text.caption, color: onDark(0.55) },
  iconRow: { paddingVertical: space[2] },
  thumb: { width: 52, height: 52, borderRadius: radius.sub },
  iconSlot: { ...circle(32), alignItems: 'center', justifyContent: 'center', backgroundColor: onDark(0.08) },

  chartTitle: { ...text.caption, color: onDark(0.55), paddingHorizontal: space[2], paddingTop: space[1] },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 96, gap: space[2], padding: space[2] },
  bar: { flex: 1, borderRadius: radius.bar },
});
