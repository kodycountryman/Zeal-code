import StagingConnections from '@/components/community/StagingConnections';
import { communityStagingConfigured, useStagingInvite } from '@/services/communityStaging';
import { useIsFocused } from '@react-navigation/native';
import { useCommunityPreview, usePreview, showPage } from '@/services/communityPreview';
import { CommunityPage, DemoSheet } from '@/components/community/HomePreview';
import React, { useCallback, useMemo, useState } from 'react';
import { AppState, ScrollView, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { journalDate, journalEntries, journalWeek, upcomingSession, type JournalSport } from '@/services/communityJournal';
import NativeHeaderScreen from '@/components/NativeHeaderScreen';
import TabHeader from '@/components/TabHeader';
import ThemeBackground from '@/components/ThemeBackground';
import Button from '@/components/Button';
import Chip from '@/components/Chip';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Card, CardSection, CardTitle, PopupCard } from '@/components/ui';
import PlanDayPreviewDrawer from '@/components/drawers/PlanDayPreviewDrawer';
import type { DayPrescription } from '@/services/planEngine';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import PostWorkoutSheet from '@/components/drawers/PostWorkoutSheet';
import { GUTTER, TOUCH_MIN, card, iconSize, space, text } from '@/theme';

const filters = [['all', 'All'], ['workout', 'Workouts'], ['run', 'Runs & walks']] as const;

function dateLabel(date: string) {
  return new Date(date + 'T12:00:00').toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

export default function CommunityScreen() {
  const preview = useCommunityPreview();
  const page = usePreview(s => s.page);
  if (communityStagingConfigured || !preview || page === 'journal') return <Journal />;
  return <Feed />;
}

function Feed() {
  const router = useRouter();
  const focused = useIsFocused();
  const { colors } = useZealTheme();
  const friends = usePreview(s => s.page === 'friends');
  const sheet = usePreview(s => s.sheet);
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ThemeBackground />
      <SafeAreaView edges={['top']}>
        <TabHeader
          title={friends ? 'Friends & Crews' : 'Community'}
          onAvatarPress={() => router.navigate({ pathname: '/', params: { openProfile: '1' } })}
          rightSlot={<Button variant="secondary" size="sm" label={friends ? '← Feed' : 'Friends & Crews'}
            onPress={() => showPage(friends ? 'feed' : 'friends')} />}
        />
      </SafeAreaView>
      <ScrollView key={friends ? 'friends' : 'feed'} testID="community-feed"
        contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[text.caption, { color: colors.textSecondary }]}>Private · Demo</Text>
        <CommunityPage />
      </ScrollView>
      {focused && sheet && <DemoSheet key={sheet} />}
    </View>
  );
}

function Journal() {
  const previewEnabled = useCommunityPreview() && !communityStagingConfigured;
  const title = previewEnabled ? 'Private journal' : 'Community';
  const router = useRouter();
  const { colors } = useZealTheme();
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const run = useRun();
  const [today, setToday] = useState(() => journalDate(new Date()));
  const [filter, setFilter] = useState<'all' | JournalSport>('all');
  const [runId, setRunId] = useState<string | null>(null);
  const [day, setDay] = useState<DayPrescription | null>(null);
  const [preview, setPreview] = useState(false);
  const [friendsFor, setFriendsFor] = useState<string | null>(null);
  const incoming = useStagingInvite(s => s.incoming);
  const userId = !ctx.isGuest ? ctx.currentUserId : null;
  const linkToken = userId && incoming?.userId === userId ? incoming.token : undefined;
  const closeStaging = () => {
    setFriendsFor(null);
    useStagingInvite.setState({ incoming: null });
  };
  const metric = run.preferences.units === 'metric';
  const openProfile = () => router.navigate({ pathname: '/', params: { openProfile: '1' } });

  useFocusEffect(useCallback(() => {
    const refresh = () => setToday(journalDate(new Date()));
    refresh();
    const subscription = AppState.addEventListener('change', refresh);
    const timer = setInterval(refresh, 60000);
    return () => { clearInterval(timer); subscription.remove(); };
  }, []));

  const entries = useMemo(() => journalEntries(tracking.workoutHistory, run.runHistory),
    [tracking.workoutHistory, run.runHistory]);
  const week = useMemo(() => journalWeek(entries, today), [entries, today]);
  const rows = useMemo(() => filter === 'all' ? entries : entries.filter(e => e.sport === filter), [entries, filter]);
  const next = useMemo(() => upcomingSession(today, ctx.plannedWorkouts, [
    ctx.activePlan ? ctx.planSchedule : null,
    ctx.activeRunPlan ? ctx.runPlanSchedule : null,
  ]), [today, ctx.plannedWorkouts, ctx.activePlan, ctx.activeRunPlan, ctx.planSchedule, ctx.runPlanSchedule]);

  return (
    <NativeHeaderScreen inline={previewEnabled} title={title} leftTitle={title} onAvatarPress={openProfile}>
      {communityStagingConfigured && userId && (linkToken || friendsFor === userId) && (
        <StagingConnections key={userId + ':' + (linkToken ?? 'list')} userId={userId} invite={linkToken} close={closeStaging} />
      )}
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <ThemeBackground />
        <SafeAreaView edges={['top']}>
          <TabHeader title={title} onAvatarPress={openProfile}
            rightSlot={previewEnabled ? <Button label="Feed" size="sm" variant="secondary" onPress={() => showPage('feed')} /> : undefined} />
        </SafeAreaView>
        <FlatList
          testID="community-journal"
          data={rows}
          keyExtractor={item => item.sport + ':' + item.id}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={styles.stack}>
              <CardSection title="This week" right={<Chip label="Private" icon="lock" />}>
                <View style={styles.metrics}>
                  {[[week.count, 'Sessions'], [week.days, 'Active days'], [week.minutes, 'Minutes']].map(([value, label]) => (
                    <View key={label} style={styles.metric}>
                      <Text style={[text.title, { color: colors.text }]}>{value}</Text>
                      <Text style={[text.footnote, { color: colors.textSecondary }]}>{label}</Text>
                    </View>
                  ))}
                </View>
                {next && (
                  <Pressable accessibilityRole="button" onPress={() => next.day ? setDay(next.day) : router.navigate('/train?mode=workout')}
                    style={[styles.upcoming, { borderColor: colors.border }]}>
                    <View style={styles.flex}>
                      <Text style={[text.footnote, { color: colors.textSecondary }]}>Up next · {dateLabel(next.date)}</Text>
                      <Text style={[text.headline, { color: colors.text }]}>{next.title}</Text>
                    </View>
                    <PlatformIcon name="chevron-right" size={iconSize.sm} color={colors.textSecondary} />
                  </Pressable>
                )}
              </CardSection>
              <CardSection title="Friends">
                {communityStagingConfigured ? (
                  <Button label="Find friends · Staging" icon="users" variant="secondary" fullWidth
                    disabled={!userId} onPress={() => setFriendsFor(userId)} />
                ) : <View style={styles.group}>
                  <Text style={[text.title, { color: colors.text }]}>Train with a friend</Text>
                  <Text style={[text.subhead, { color: colors.textSecondary }]}>Share a workout or run. Your journal stays private.</Text>
                  <Button label="Preview invitation" icon="users" variant="secondary" fullWidth onPress={() => setPreview(true)} />
                </View>}
              </CardSection>
              <CardTitle title="Private journal" />
              <View style={styles.filters}>
                {filters.map(([key, label]) => (
                  <Chip key={key} label={label} variant="selectable" selected={filter === key}
                    onPress={() => setFilter(key)} testID={'journal-' + key} />
                ))}
              </View>
            </View>
          }
          ListEmptyComponent={
            <Card>
              <Text style={[text.body, { color: colors.textSecondary }]}>
                {entries.length ? 'No matching sessions. Choose another filter.' : 'Your first saved workout or run will appear here.'}
              </Text>
            </Card>
          }
          renderItem={({ item }) => (
            <Card testID={'journal-entry-' + item.sport} onPress={() => {
              if (item.sport === 'run') setRunId(item.id);
              else tracking.openFeedbackForLog(item.id);
            }}>
              <View style={styles.row}>
                <PlatformIcon name={item.sport === 'workout' ? 'dumbbell' : item.title === 'Walk' ? 'footprints' : 'figure-run'}
                  size={iconSize.lg} color={colors.textSecondary} />
                <View style={styles.flex}>
                  <Text style={[text.headline, { color: colors.text }]}>{item.title}</Text>
                  <Text style={[text.footnote, { color: colors.textSecondary }]}>
                    {dateLabel(item.date)} · {Math.round(item.minutes)} min
                    {item.meters != null && item.meters > 0 ? ' · ' + (item.meters / (metric ? 1000 : 1609.344)).toFixed(2) + (metric ? ' km' : ' mi') : ''}
                  </Text>
                </View>
                <PlatformIcon name="chevron-right" size={iconSize.sm} color={colors.textSecondary} />
              </View>
            </Card>
          )}
        />
        <PopupCard visible={preview} onClose={() => setPreview(false)} title="Invitation preview"
          message="Your friend would see your display name, the session and a 48-hour invitation. Your location, personal targets and history stay private. Sending is unavailable in this preview."
          actions={[{ label: 'Done', onPress: () => setPreview(false) }]} />
        {day && <PlanDayPreviewDrawer visible day={day} onClose={() => setDay(null)} onClosePlan={() => setDay(null)} />}
        {runId && <RunLogDrawer visible runId={runId} onClose={() => setRunId(null)} />}
        <PostWorkoutSheet />
      </View>
    </NativeHeaderScreen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, gap: space[1] },
  content: { paddingHorizontal: GUTTER, paddingTop: space[1], paddingBottom: space[6] * 6, gap: card.gap },
  stack: { gap: card.gap },
  group: { gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: TOUCH_MIN },
  metrics: { flexDirection: 'row', gap: space[2] },
  metric: { flex: 1, alignItems: 'center', gap: space[1] },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  upcoming: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[4], paddingTop: space[3], borderTopWidth: StyleSheet.hairlineWidth },
});
