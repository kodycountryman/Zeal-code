import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { useStreak } from '@/hooks/useStreak';
import { computeTrainingScore } from '@/services/trainingScore';
import React, { useState } from 'react';
import { View, Pressable, Text, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { usePreview, showSheet, setFriendship, type Friendship } from '@/services/communityPreview';
import { text } from '@/theme/type';
import { radius } from '@/theme/shape';
import { PlatformIcon } from '@/components/PlatformIcon';
import Button from '@/components/Button';
import GlassCard from '@/components/GlassCard';
import Drawer from '@/components/ui/Drawer';
import { Photo } from './Photo';

export const people = [
  {
    handle: 'maya',
    name: 'Maya Reyes',
    time: '12m ago',
    title: 'Deadlift day',
    image: 2,
    bio: 'Early lifts, late breakfasts. Always up for a trail run.',
    styles: 'Strength · Trail running',
    goal: 'Deadlift 250 lb',
    crew: 'The 6 AM Club',
    mutual: 4,
    posts: [0, 6, 8],
    records: ['Deadlift · 225 lb × 3', '5K · 24:18'],
    score: 847,
    awards: ['First 10', 'PR Machine'],
  },
  {
    handle: 'andre',
    name: 'Andre Brooks',
    time: '38m ago',
    title: 'Sunset miles',
    image: 3,
    bio: 'Chasing sunsets one mile at a time.',
    styles: 'Running · Mobility',
    goal: 'Half marathon under 1h 40m',
    crew: 'Weekend Miles',
    mutual: 2,
    posts: [1, 8, 6],
    records: ['Half marathon · 1:44:16'],
    score: null,
    awards: ['50 miles'],
  },
  {
    handle: 'liv',
    name: 'Liv Kim',
    time: '1h ago',
    title: 'Upper body',
    image: 5,
    bio: 'Training for my first obstacle race.',
    styles: 'Hybrid · Strength',
    goal: '10 strict pull-ups',
    crew: 'The 6 AM Club',
    mutual: 3,
    posts: [7, 6, 8],
    records: [],
    score: 712,
    awards: ['First 5'],
  },
  {
    handle: 'jordan',
    name: 'Jordan Lee',
    time: '2h ago',
    title: 'Morning run',
    image: 4,
    bio: 'Here for the long runs.',
    styles: 'Running',
    goal: 'Finish a marathon',
    crew: 'Weekend Miles',
    mutual: 1,
    posts: [1],
    records: [],
    score: null,
    awards: ['First 5'],
  },
  {
    handle: 'samruns',
    name: 'Sam Ellis',
    time: '3h ago',
    title: 'Trail loop',
    image: 8,
    bio: 'On the trails.',
    styles: 'Running',
    goal: 'First 10K',
    crew: 'Weekend Miles',
    mutual: 1,
    posts: [8],
    records: [],
    score: null,
    awards: ['First 5'],
  },
];
const tabs = ['Posts', 'Records', 'Stats', 'Achievements'];
function ScoreComparison({ score, name }: { score: number; name: string }) {
  const { workoutHistory } = useWorkoutTracking();
  const { runHistory, runPRs } = useRun();
  const streak = useStreak();
  const { colors, accent } = useZealTheme();
  const [compare, setCompare] = useState(false);
  const shared = usePreview((s) => s.profile.visible.score);
  const mine = React.useMemo(
    () => computeTrainingScore(workoutHistory, runHistory, runPRs, streak).score,
    [workoutHistory, runHistory, runPRs, streak],
  );
  return (
    <>
      <Text style={[text.headline, { color: colors.text }]}>Training score · 28 days</Text>
      <Text style={[text.row, { color: colors.text }]}>
        {name} · {score}
      </Text>
      {shared && compare && <Text style={[text.row, { color: accent }]}>You · {mine}</Text>}
      {shared && (
        <Button
          variant="secondary"
          label={compare ? 'Hide comparison' : 'Compare scores'}
          onPress={() => setCompare(!compare)}
        />
      )}
    </>
  );
}
export default function FriendProfile() {
  const { colors, accent } = useZealTheme();
  const id = usePreview((s) => s.friend),
    friend = people[id];
  const status = usePreview((s) => s.connections[id] ?? 'removed'),
    muted = usePreview((s) => s.muted[id]);
  const [page, setPage] = useState('profile'),
    [tab, setTab] = useState('Posts'),
    [photo, setPhoto] = useState<number | null>(null);
  const [session, setSession] = useState('Strength');
  const title = [text.headline, { color: colors.text }],
    note = [text.subhead, { color: colors.textSecondary }];
  const connected = status === 'friends';
  function connect(value: Friendship) {
    setFriendship(id, value);
    setPhoto(null);
    setTab('Posts');
    setPage('profile');
  }
  const back = () => {
    setPhoto(null);
    setPage('profile');
  };
  const heading =
    page === 'profile'
      ? friend.name
      : page === 'inviteReview'
        ? 'Invitation preview'
        : page === 'invite'
          ? 'Invite to Train'
          : page === 'report'
            ? 'Report preview'
            : 'Friendship';
  return (
    <Drawer
      visible
      expand
      title={heading}
      scrollResetKey={page}
      onClose={() => showSheet(null)}
      onBack={
        page === 'profile' && photo === null
          ? undefined
          : page === 'inviteReview'
            ? () => setPage('invite')
            : back
      }
    >
      <View style={s.body}>
        <View style={s.row}>
          <Photo id={friend.image} size={76} />
          <View style={s.grow}>
            <Text style={[text.title, { color: colors.text }]}>{friend.name}</Text>
            <Text style={note}>{connected ? friend.styles : 'Private athlete profile'}</Text>
          </View>
        </View>
        {page === 'manage' ? (
          <>
            {connected && (
              <>
                <Button
                  label={muted ? 'Unmute posts' : 'Mute posts'}
                  variant="secondary"
                  fullWidth
                  onPress={() => {
                    usePreview.setState((s) => ({ muted: { ...s.muted, [id]: !muted } }));
                    back();
                  }}
                />
                <Button
                  fullWidth
                  variant="secondary"
                  label="Remove friend"
                  onPress={() => connect('removed')}
                />
              </>
            )}
            <Button label="Report" fullWidth variant="secondary" onPress={() => setPage('report')} />
            <Button
              label={status === 'blocked' ? 'Unblock' : 'Block'}
              destructive
              fullWidth
              onPress={() => connect(status === 'blocked' ? 'removed' : 'blocked')}
            />
            <Text style={note}>These demo controls only change this device.</Text>
          </>
        ) : page === 'report' ? (
          <GlassCard style={s.card}>
            <Text style={title}>Report an issue</Text>
            <Text style={note}>Reporting is unavailable in this preview. No report has been sent.</Text>
            <Button label="Back to profile" onPress={back} />
          </GlassCard>
        ) : page === 'invite' ? (
          <>
            <Text style={title}>Choose a session</Text>
            {['Strength', 'Running'].map((kind) => (
              <GlassCard key={kind} onPress={() => setSession(kind)} style={[s.row, s.card]}>
                <PlatformIcon
                  name={kind === 'Strength' ? 'dumbbell' : 'figure-run'}
                  color={accent}
                  size={22}
                />
                <View style={s.grow}>
                  <Text style={title}>{kind === 'Strength' ? 'Lower body' : 'Easy run'}</Text>
                  <Text style={note}>
                    {kind === 'Strength' ? '6 exercises · 19 sets' : '30 min · Conversational pace'}
                  </Text>
                </View>
                <PlatformIcon
                  name={session === kind ? 'check-circle' : 'circle'}
                  color={session === kind ? accent : colors.textSecondary}
                  size={20}
                />
              </GlassCard>
            ))}
            <Text style={note}>
              One free session for {friend.name.split(' ')[0]}. The invitation expires in 48 hours. This
              preview sends nothing.
            </Text>
            <Button label="Preview invitation" fullWidth onPress={() => setPage('inviteReview')} />
          </>
        ) : page === 'inviteReview' ? (
          <GlassCard style={s.card}>
            <Text style={title}>{session === 'Strength' ? 'Lower body' : 'Easy run'}</Text>
            <Text style={note}>You and {friend.name} · Invite only</Text>
            <Text style={note}>
              Each person trains on their own schedule. Finishes stay private unless shared.
            </Text>
            <Button fullWidth label="Finish preview" onPress={back} />
          </GlassCard>
        ) : !connected ? (
          <>
            <Text style={note}>
              {status === 'blocked'
                ? 'Blocked'
                : status === 'requested'
                  ? 'Awaiting a mutual connection.'
                  : 'Only friends can see shared activity.'}
            </Text>
            <Button
              fullWidth
              label={
                status === 'blocked' ? 'Unblock' : status === 'requested' ? 'Cancel request' : 'Add friend'
              }
              onPress={() => connect(status === 'removed' ? 'requested' : 'removed')}
            />
            <Text style={note}>Demo only · No requests are sent.</Text>
          </>
        ) : (
          <>
            <Text style={[text.body, { color: colors.text }]}>{friend.bio}</Text>
            <View style={s.row}>
              <PlatformIcon name="target" color={accent} size={18} />
              <Text style={[text.row, s.grow, { color: colors.text }]}>{friend.goal}</Text>
            </View>
            <Text style={note}>
              {friend.mutual} mutual friends · {friend.crew}
            </Text>
            <View style={s.row}>
              <Button style={s.grow} label="Invite to Train" onPress={() => setPage('invite')} />
              <Button
                variant="secondary"
                label={muted ? 'Muted' : 'Friends'}
                onPress={() => setPage('manage')}
              />
            </View>
            <View accessibilityRole="tablist" style={[s.tabs, { borderColor: colors.border }]}>
              {tabs.map((t) => (
                <Pressable
                  key={t}
                  testID={'friend-' + t}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: t === tab }}
                  style={[s.tab, { borderBottomColor: t === tab ? colors.text : 'transparent' }]}
                  onPress={() => {
                    setPhoto(null);
                    setTab(t);
                  }}
                >
                  <Text
                    style={[
                      text.subhead,
                      { fontWeight: '600', color: t === tab ? colors.text : colors.textSecondary },
                    ]}
                  >
                    {t}
                  </Text>
                </Pressable>
              ))}
            </View>
            {tab === 'Posts' ? (
              photo === null ? (
                <View style={s.grid}>
                  {friend.posts.map((n, k) => (
                    <Pressable
                      key={n}
                      accessibilityLabel={k === 0 ? friend.title : 'Open photo'}
                      accessibilityRole="button"
                      style={s.grow}
                      onPress={() => setPhoto(n)}
                    >
                      <Photo id={n} square />
                    </Pressable>
                  ))}
                </View>
              ) : (
                <GlassCard style={s.clip}>
                  <Photo id={photo} />
                  <View style={s.card}>
                    <Text style={title}>
                      {photo === friend.posts[0] ? friend.title : photo === 6 ? 'Crew miles' : 'Race day'}
                    </Text>
                    {photo === 0 && <Button label="Try workout" onPress={() => showSheet('workout')} />}
                    <Button label="All posts" variant="secondary" onPress={() => setPhoto(null)} />
                  </View>
                </GlassCard>
              )
            ) : (
              <GlassCard style={s.card}>
                {tab === 'Stats' ? (
                  friend.score === null ? (
                    <Text style={title}>No shared stats</Text>
                  ) : (
                    <ScoreComparison name={friend.name} score={friend.score} />
                  )
                ) : (
                  (tab === 'Records'
                    ? friend.records.length
                      ? friend.records
                      : ['No shared records']
                    : friend.awards
                  ).map((label) => (
                    <Text key={label} style={title}>
                      {label}
                    </Text>
                  ))
                )}
              </GlassCard>
            )}
            <Text style={[text.footnote, { color: colors.textSecondary }]}>Demo profile · Friends only</Text>
          </>
        )}
      </View>
    </Drawer>
  );
}
const s = StyleSheet.create({
  body: { paddingVertical: 12, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, gap: 4 },
  card: { padding: 16, gap: 14 },
  tabs: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    paddingHorizontal: 3,
  },
  grid: { flexDirection: 'row', gap: 2, borderRadius: radius.card, overflow: 'hidden' },
  clip: { overflow: 'hidden' },
});
