import Connections from './Connections';
import FriendProfile, { people } from './FriendProfile';
import FinishPreview from './FinishPreview';
import { Photo } from './Photo';
import React, { useRef, useState } from 'react';
import { Animated, View, Text, Pressable, StyleSheet, TextInput } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useRouter } from 'expo-router';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRunDock } from '@/services/runDock';
import { openFriend, updateReaction, usePreview, showPage, showSheet } from '@/services/communityPreview';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { text } from '@/theme/type';
import { black, WHITE } from '@/theme/color';
import { FONT } from '@/theme/type';
import { radius } from '@/theme/shape';
import { PlatformIcon } from '@/components/PlatformIcon';
import GlassCard from '@/components/GlassCard';
import Button from '@/components/Button';
import Drawer from '@/components/ui/Drawer';
import type { TrendOption } from '@/components/TrainingScoreCard';

const workouts = [
  ['conventional_deadlift', 'Conventional deadlift', 4, '3'],
  ['bulgarian_split_squat', 'Bulgarian split squat', 3, '8'],
  ['hip_thrust', 'Hip thrust', 3, '10'],
  ['leg_curl', 'Leg curl', 3, '12'],
  ['standing_calf_raise', 'Standing calf raise', 3, '12'],
  ['side_plank', 'Side plank', 3, '30s'],
] as const;
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  pad: { padding: 16, gap: 13 },
  card: { overflow: 'hidden' },
  center: { alignItems: 'center', gap: 3 },
  shade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 68,
  },
  byline: { padding: 14 },
  actions: { paddingHorizontal: 16, paddingVertical: 10, gap: 16, minHeight: 56, flexWrap: 'wrap' },
  comment: { paddingVertical: 12, gap: 6 },
  caption: { paddingHorizontal: 16, paddingBottom: 16 },
  reaction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },

  input: { borderWidth: 1, borderRadius: radius.card, padding: 14 },
  ring: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center' },
});
function Copy({
  children,
  size = 15,
  muted = false,
  tint = false,
}: {
  children: React.ReactNode;
  size?: number;
  muted?: boolean;
  tint?: boolean;
}) {
  const { colors, accent } = useZealTheme();
  return (
    <Text
      style={[
        muted ? FONT.regular : FONT.semibold,
        { fontSize: size, color: tint ? accent : muted ? colors.textSecondary : colors.text },
      ]}
    >
      {children}
    </Text>
  );
}
export function ScoreRing({ score, open }: { score: number; open: () => void }) {
  const { colors, accent } = useZealTheme();
  return (
    <Pressable
      accessibilityLabel={`Training score ${score} of 1000. View details`}
      accessibilityRole="button"
      testID="training-score-card"
      onPress={(e) => {
        e.stopPropagation();
        open();
      }}
      style={s.ring}
    >
      <Svg width={58} height={58} style={StyleSheet.absoluteFill}>
        <Circle cx={29} cy={29} r={26} fill="none" stroke={colors.border} strokeWidth={5} />
        {score > 0 && (
          <Circle
            cx={29}
            cy={29}
            r={26}
            fill="none"
            stroke={accent}
            strokeWidth={5}
            strokeDasharray={[163.36, 163.36]}
            strokeDashoffset={163.36 * (1 - score / 1000)}
            rotation={-90}
            origin="29,29"
            strokeLinecap="round"
          />
        )}
      </Svg>
      <Copy size={17} tint>
        {score || '—'}
      </Copy>
    </Pressable>
  );
}
export function Trend({ option }: { option: TrendOption }) {
  const { accent } = useZealTheme();
  const max = Math.max(1, ...option.values);
  return (
    <GlassCard style={s.pad}>
      <View style={s.row}>
        <View style={s.grow}>
          <Copy>{option.label}</Copy>
        </View>
        <Copy tint>{option.format(option.values[4])}</Copy>
      </View>
      <Svg width="100%" height={90} viewBox="0 0 308 90" preserveAspectRatio="none">
        <Polyline
          points={option.values.map((v, k) => `${4 + k * 75},${84 - (78 * v) / max}`).join(' ')}
          fill="none"
          stroke={accent}
          strokeWidth={3}
        />
      </Svg>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        {['4w', '3w', '2w', '1w', 'Now'].map((t) => (
          <Copy key={t} muted size={12}>
            {t}
          </Copy>
        ))}
      </View>
    </GlassCard>
  );
}
function Crew({ second = false }) {
  const { accent, colors } = useZealTheme();
  return (
    <GlassCard style={s.pad} onPress={() => showSheet(second ? 'miles' : 'crew')}>
      <View style={s.row}>
        <Photo id={second ? 8 : 6} size={44} />
        <View style={s.grow}>
          <Copy>{second ? 'Weekend Miles' : 'The 6 AM Club'}</Copy>
          <Copy muted size={13}>
            {second ? '32 of 50 miles' : '18 of 24 sessions'} this week
          </Copy>
        </View>
        <Copy tint>{second ? '64%' : '75%'}</Copy>
      </View>
      <View style={{ backgroundColor: colors.border, borderRadius: radius.pill }}>
        <View
          style={{
            height: 6,
            width: second ? '64%' : '75%',
            backgroundColor: accent,
            borderRadius: radius.pill,
          }}
        />
      </View>
    </GlassCard>
  );
}
// Only the original three demo athletes have feed posts and comment fixtures.
const authors = people.slice(0, 3);
function useFriendList() {
  const connections = usePreview((s) => s.connections);
  const muted = usePreview((s) => s.muted);
  const connected = (i: number) => connections[i] === 'friends';
  const inFeed = (i: number) => connected(i) && !muted[i];
  return { connections, connected, inFeed };
}
export function FriendsPreview() {
  const router = useRouter();
  const { inFeed } = useFriendList();
  const { colors } = useZealTheme();
  return (
    <>
      <View style={s.row}>
        <View style={s.grow}>
          <Copy size={13} muted>
            Friend activity · Demo
          </Copy>
        </View>
        <Button
          size="sm"
          variant="tertiary"
          label="Friends & Crews"
          onPress={() => {
            showPage('friends');
            router.navigate('/community' as any);
          }}
        />
      </View>
      <GlassCard style={[s.pad, s.row, { justifyContent: 'space-between' }]}>
        {authors.map(
          (p, i) =>
            inFeed(i) && (
              <Pressable
                accessibilityRole="button"
                key={p.name}
                style={s.center}
                onPress={() => openFriend(i)}
              >
                <Photo id={p.image} size={42} />
                <Copy size={14}>{p.name.split(' ')[0]}</Copy>
                <Copy muted size={12}>
                  {p.time}
                </Copy>
              </Pressable>
            ),
        )}
        <Pressable accessibilityRole="button" style={s.center} onPress={() => showSheet('invite')}>
          <PlatformIcon name="plus" size={42} color={colors.textSecondary} />
          <Copy size={14}>Invite</Copy>
          <Copy muted size={12}>
            Friends
          </Copy>
        </Pressable>
      </GlassCard>
      <Copy size={13} muted>
        My crews
      </Copy>
      <Crew />
    </>
  );
}
function Post({ index }: { index: number }) {
  const { colors, accent } = useZealTheme();
  const p = people[index];
  const { connected } = useFriendList();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const scale = useRef(new Animated.Value(1)).current;
  const { rep, comments } = usePreview((s) => s.reactions[index]) ?? {
    rep: false,
    comments: index ? ['What a view!'] : ['That last rep was strong!', 'Huge milestone, Maya.'],
  };
  const visibleCount = comments.filter(
    (comment, k) => comment.startsWith('You · ') || connected((index + k + 1) % authors.length),
  ).length;
  const total = [24, 12, 8][index] + Number(rep);
  const giveRep = () => {
    updateReaction(index, { rep: !rep, comments });
    void Haptics.selectionAsync();
    scale.setValue(rep ? 0.9 : 1.28);
    Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  };
  const send = () => {
    if (!draft.trim()) return;
    updateReaction(index, { rep, comments: [...comments, 'You · ' + draft.trim()] });
    setDraft('');
  };
  return (
    <>
      <GlassCard style={s.card}>
        <Pressable
          testID={'feed-profile-' + index}
          accessibilityRole="button"
          accessibilityLabel={'View ' + p.name}
          onPress={() => openFriend(index)}
          style={[s.row, s.byline]}
        >
          <Photo id={p.image} size={40} />
          <View style={s.grow}>
            <Copy size={16}>{p.name}</Copy>
            <Copy muted size={13}>
              {index === 1 ? 'Running' : 'Strength'} · {p.time}
            </Copy>
          </View>
        </Pressable>
        <View>
          <Photo id={[0, 1, 7][index]} />
          <LinearGradient pointerEvents="none" colors={[black(0), black(0.78)]} style={s.shade}>
            <Text style={[text.title, { color: WHITE }]}>{p.title}</Text>
            <Text style={[text.subhead, { color: WHITE }]}>
              {['6 exercises · 19 sets', '5.2 mi · 8′14″ / mi', '5 exercises · 15 sets'][index]}
            </Text>
          </LinearGradient>
        </View>
        <View style={[s.row, s.actions]}>
          <Pressable
            testID={'feed-rep-' + index}
            accessibilityRole="button"
            accessibilityLabel={rep ? 'Remove rep' : 'Give a rep'}
            accessibilityValue={{ text: total + ' reps' }}
            accessibilityState={{ selected: rep }}
            onPress={giveRep}
            style={s.reaction}
          >
            <Animated.View style={{ transform: [{ scale }] }}>
              <PlatformIcon name="dumbbell" color={rep ? accent : colors.text} size={22} />
            </Animated.View>
            <Copy tint={rep}>{total} reps</Copy>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Comments"
            accessibilityValue={{ text: String(visibleCount) }}
            style={s.reaction}
            onPress={() => setOpen(true)}
          >
            <PlatformIcon name="message-circle" color={colors.text} size={20} />
            <Copy>{visibleCount}</Copy>
          </Pressable>

          {index === 0 && (
            <Button
              style={{ marginLeft: 'auto' }}
              label="Try workout"
              size="sm"
              variant="secondary"
              onPress={() => showSheet('workout')}
            />
          )}
        </View>
        <View style={s.caption}>
          <Text style={[text.subhead, { color: colors.text }]}>
            {
              ['Finally pulled 225 for three!', 'Caught the last of the light.', 'Back at it with the crew.'][
                index
              ]
            }
          </Text>
        </View>
      </GlassCard>
      {open && (
        <Drawer visible title="Comments" hasTextInput onClose={() => setOpen(false)}>
          <View style={s.pad}>
            <Copy muted size={13}>
              {p.title} · Demo only
            </Copy>
            {comments.map((comment, k) => {
              const mine = comment.startsWith('You · ');
              const friendIndex = (index + k + 1) % authors.length;
              if (!mine && !connected(friendIndex)) return null;
              const friend = people[friendIndex];
              return (
                <Pressable
                  key={k}
                  disabled={mine}
                  accessibilityRole="button"
                  onPress={() => {
                    setOpen(false);
                    openFriend(friendIndex);
                  }}
                  style={s.row}
                >
                  {mine ? (
                    <PlatformIcon name="user" color={accent} size={34} />
                  ) : (
                    <Photo id={friend.image} size={34} />
                  )}
                  <View style={[s.comment, s.grow]}>
                    <Copy size={14}>{mine ? 'You' : friend.name}</Copy>
                    <Text style={[text.subhead, { color: colors.text }]}>
                      {mine ? comment.slice(6) : comment}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
            <View style={s.row}>
              <TextInput
                style={[s.input, s.grow, { color: colors.text, borderColor: colors.border }]}
                accessibilityLabel="Comment"
                placeholder="Add a comment"
                placeholderTextColor={colors.textSecondary}
                value={draft}
                onChangeText={setDraft}
                returnKeyType="send"
                onSubmitEditing={send}
              />
              <Button label="Post" size="sm" disabled={!draft.trim()} onPress={send} />
            </View>
          </View>
        </Drawer>
      )}
    </>
  );
}
export function CommunityPage() {
  const { connections, inFeed, connected } = useFriendList();
  const incoming = Object.values(connections).filter((x) => x === 'incoming').length;
  const friends = usePreview((x) => x.page === 'friends');
  return (
    <>
      {friends ? (
        <>
          <Button
            testID="find-friends"
            variant="secondary"
            label={
              incoming
                ? 'Find friends · ' + incoming + (incoming === 1 ? ' request' : ' requests')
                : 'Find friends'
            }
            onPress={() => showSheet('invite')}
          />
          <Copy muted>Recently trained</Copy>
          <GlassCard style={s.pad}>
            {!people.some((_, i) => connected(i)) && <Copy muted>No friend activity yet.</Copy>}
            {people.map(
              (p, i) =>
                connected(i) && (
                  <Pressable
                    key={p.name}
                    accessibilityRole="button"
                    onPress={() => openFriend(i)}
                    style={s.row}
                  >
                    <Photo id={p.image} size={44} />
                    <View style={s.grow}>
                      <Copy>{p.name}</Copy>
                      <Copy muted size={14}>
                        {p.title}
                      </Copy>
                    </View>
                    <Copy muted>{p.time}</Copy>
                  </Pressable>
                ),
            )}
          </GlassCard>
          <Copy muted>My crews</Copy>
          <Crew />
          <Crew second />
        </>
      ) : authors.some((_, i) => inFeed(i)) ? (
        authors.map((p, k) => inFeed(k) && <Post key={p.name} index={k} />)
      ) : (
        <Copy muted>No posts to show. Manage connections in Friends &amp; Crews.</Copy>
      )}
    </>
  );
}
export function DemoSheet() {
  const { connected } = useFriendList();
  const sheet = usePreview((x) => x.sheet);
  const ctx = useAppContext(),
    router = useRouter(),
    tracking = useWorkoutTracking(),
    live = useRunDock((x) => x.live);
  const [draft, setDraft] = useState(''),
    [saved, setSaved] = useState(false);
  const { colors } = useZealTheme();
  if (!sheet || tracking.isWorkoutActive || live) return null;
  if (sheet === 'invite') return <Connections />;
  if (sheet === 'friend') return <FriendProfile />;
  if (sheet === 'share') return <FinishPreview close={() => showSheet(null)} />;
  const title = {
    crew: 'The 6 AM Club',
    partner: 'Invite to train',
    workout: 'Deadlift day',
    activity: 'Activity',
    miles: 'Weekend Miles',
    create: 'Create a crew',
  }[sheet];
  const load = () => {
    if (tracking.isWorkoutActive || useRunDock.getState().live) return;
    const now = new Date().toISOString();
    ctx.setLoadedWorkout({
      id: 'demo-deadlift',
      name: title,
      exercises: workouts.map(([exerciseId, name, sets, reps]) => ({ exerciseId, name, sets, reps })),
      defaultFocus: 'Legs',
      createdAt: now,
      lastUsed: now,
    });
    ctx.setCurrentWorkoutTitle(title);
    showPage('today');
    router.push('/train?mode=workout');
  };
  return (
    <Drawer visible onClose={() => showSheet(null)} title={title} hasTextInput>
      <View style={s.pad}>
        <Copy muted>Demo · Nothing is sent or published.</Copy>
        {sheet === 'workout' ? (
          <>
            <Copy size={18}>Maya Reyes · 6 exercises · 19 sets</Copy>
            {workouts.map(([id, name, sets, reps]) => (
              <View key={id} style={s.row}>
                <View style={s.grow}>
                  <Copy>{name}</Copy>
                </View>
                <Copy muted>
                  {sets} × {reps}
                </Copy>
              </View>
            ))}
            <Button fullWidth label="Open in Train" onPress={load} />
          </>
        ) : sheet === 'activity' || sheet === 'crew' || sheet === 'miles' ? (
          <>
            {!people.some((_, i) => connected(i)) && <Copy muted>No friend activity yet.</Copy>}
            {people.map(
              (p, i) =>
                connected(i) && (
                  <Pressable
                    key={p.name}
                    accessibilityRole="button"
                    onPress={() => openFriend(i)}
                    style={s.row}
                  >
                    <Photo id={p.image} size={40} />
                    <View style={s.grow}>
                      <Copy>{p.name}</Copy>
                      <Copy muted>{connected(i) ? p.title + ' · ' + p.time : 'Private profile'}</Copy>
                    </View>
                  </Pressable>
                ),
            )}
            <Button
              label="View feed"
              onPress={() => {
                showPage('feed');
                router.navigate('/community' as any);
              }}
            />
          </>
        ) : saved ? (
          <Copy>Preview complete. No changes were saved.</Copy>
        ) : (
          <>
            <Copy>{sheet === 'create' ? 'Private crew' : 'Deadlift day · One session'}</Copy>
            <TextInput
              placeholder={sheet === 'create' ? 'Crew name' : 'Friend’s name'}
              placeholderTextColor={colors.textSecondary}
              style={[s.input, { borderColor: colors.border, color: colors.text }]}
              value={draft}
              onChangeText={setDraft}
            />
            <Button label="Finish demo" disabled={!draft.trim()} onPress={() => setSaved(true)} />
          </>
        )}
      </View>
    </Drawer>
  );
}
