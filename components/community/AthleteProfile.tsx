import { usePreview } from '@/services/communityPreview';
import { SwitchRow } from '@/components/drawers/GroupedList';
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, Image, StyleSheet, TextInput } from 'react-native';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { useStreak } from '@/hooks/useStreak';
import { computeTrainingScore } from '@/services/trainingScore';
import { prTypeLabel } from '@/services/runPRService';
import type { RunPR } from '@/types/run';
import type { Award } from '@/services/awards';
import { text } from '@/theme/type';
import { radius } from '@/theme/shape';
import { withAlpha } from '@/theme/color';
import { PlatformIcon } from '@/components/PlatformIcon';
import Button from '@/components/Button';
import GlassCard from '@/components/GlassCard';
import AwardRow from '@/components/insights/AwardRow';
import { Photo } from './Photo';

const tabs = [
  { key: 'posts', label: 'Posts' },
  { key: 'records', label: 'Records' },
  { key: 'stats', label: 'Stats' },
  { key: 'achievements', label: 'Achievements' },
];
const posts = [
  [7, 'Pull day', 'Five clean sets of pull-ups.'],
  [8, 'Race morning', 'One mile at a time.'],
  [6, 'Saturday miles', 'Better with the crew.'],
  [1, 'Sunset run', 'Easy miles by the water.'],
  [0, 'Deadlift day', 'A new personal best.'],
  [4, 'Recovery day', 'Taking the long way home.'],
] as const;

function distance(meters: number, metric: boolean) {
  return (meters / (metric ? 1000 : 1609.344)).toFixed(1) + (metric ? ' km' : ' mi');
}
function time(seconds: number) {
  const total = Math.round(seconds),
    hours = Math.floor(total / 3600),
    minutes = Math.floor((total % 3600) / 60);
  return (
    (hours ? hours + ':' + String(minutes).padStart(2, '0') : minutes) +
    ':' +
    String(total % 60).padStart(2, '0')
  );
}
function formatRun(record: RunPR, metric: boolean) {
  if (record.unit === 'seconds') return time(record.value);
  if (record.type === 'highest_elevation_gain')
    return metric ? Math.round(record.value) + ' m' : Math.round(record.value * 3.28084) + ' ft';
  return distance(record.value, metric);
}
type Props = {
  preview: boolean;
  setPreview: (active: boolean) => void;
  awards: Award[];
  onAward: (award: Award) => void;
  onAwards: () => void;
  onMore: () => void;
  onPhoto: () => void;
  name: string;
  onName: (name: string) => void;
  onSave: () => void;
};
export default function AthleteProfile({
  preview,
  setPreview,
  awards,
  onAward,
  onAwards,
  onMore,
  onPhoto,
  name,
  onName,
  onSave,
}: Props) {
  const { userPhotoUri, userName } = useAppContext();
  const { colors, accent } = useZealTheme();
  const { workoutHistory, prHistory } = useWorkoutTracking();
  const { runHistory, runPRs, preferences } = useRun();
  const metric = preferences.units === 'metric';
  const streak = useStreak();
  const score = useMemo(
    () => computeTrainingScore(workoutHistory, runHistory, runPRs, streak),
    [workoutHistory, runHistory, runPRs, streak],
  );
  const [tab, setTab] = useState('posts');
  const [selected, setSelected] = useState<number | null>(null);
  const friendCount = usePreview(s=>Object.values(s.connections).filter(v=>v==="friends").length);
  const profile = usePreview((s) => s.profile);
  const [settings, setSettings] = useState(false);
  const [draft, setDraft] = useState(profile);
  const fields = [
    ['bio', 'Short bio'],
    ['styles', 'Training styles'],
    ['goal', 'Current goal'],
  ] as const;
  const visibility = (key: string, label: string) => (
    <SwitchRow
      key={key}
      testID={'visible-' + key}
      label={label}
      value={!!draft.visible[key]}
      onValueChange={(v) => setDraft((old) => ({ ...old, visible: { ...old.visible, [key]: v } }))}
    />
  );
  const [editing, setEditing] = useState(false);

  const heading = [text.headline, { color: colors.text }],
    note = [text.footnote, { color: colors.textSecondary }];
  const nameLabel = userName.trim() || 'Athlete';
  const records = useMemo(
    () =>
      [
        ...prHistory.map((p) => ({
          id: JSON.stringify([p.sessionId, p.exerciseName, p.type, p.value]),
          label: p.exerciseName + ' · ' + p.type,
          value: p.value.toLocaleString() + (p.type === 'reps' ? ' reps' : ' lb'),
          date: p.date,
        })),
        ...runPRs.map((p) => ({
          id: JSON.stringify([p.runId, p.type, p.value]),
          label: prTypeLabel(p.type),
          value: formatRun(p, metric),
          date: p.date,
        })),
      ].sort((a, b) => b.date.localeCompare(a.date)),
    [prHistory, runPRs, metric],
  );
  const change = (key: string) => {
    setTab(key);
    setSelected(null);
  };
  const metricCell = (label: string, value: string | number) => (
    <View key={label} style={s.metric}>
      <Text numberOfLines={1} style={[text.statNumber, { color: colors.text }]}>
        {value}
      </Text>
      <Text style={note}>{label}</Text>
    </View>
  );
  const row = (label: string, value: string | number, date?: string) => (
    <View key={label} style={s.row}>
      <View style={s.flex}>
        <Text style={[text.subhead, { color: colors.text }]}>{label}</Text>
        {date && <Text style={note}>{date.slice(0, 10)}</Text>}
      </View>
      <Text style={heading}>{value}</Text>
    </View>
  );
  const stats = [
    ['Strength sessions', workoutHistory.length],
    ['Runs', runHistory.length],
    [
      'Distance',
      distance(
        runHistory.reduce((a, r) => a + r.distanceMeters, 0),
        metric,
      ),
    ],
    [
      'Time trained',
      time(
        runHistory.reduce((a, r) => a + r.durationSeconds, 0) +
          workoutHistory.reduce((a, w) => a + 60 * w.duration, 0),
      ),
    ],
    ['Personal records', records.length],
  ] as const;
  if (settings && !preview)
    return (
      <View style={s.root}>
        <Text style={heading}>Profile &amp; visibility</Text>
        <Text style={note}>
          Choose what friends can see. These settings are local to this preview and reset when Community is
          turned off.
        </Text>
        <GlassCard style={s.card}>
          {fields.map(([key, label]) => (
            <View key={key}>
              <Text style={note}>{label}</Text>
              <TextInput
                style={[text.body, { color: colors.text, paddingVertical: 10 }]}
                accessibilityLabel={label}
                placeholder={
                  key === 'bio'
                    ? 'A little about you'
                    : key === 'styles'
                      ? 'Strength, running'
                      : 'Your next milestone'
                }
                placeholderTextColor={colors.textSecondary}
                maxLength={key === 'bio' ? 140 : 80}
                multiline
                value={draft[key]}
                onChangeText={(v) => setDraft((old) => ({ ...old, [key]: v }))}
              />
            </View>
          ))}
        </GlassCard>
        <Text style={heading}>Visible to friends</Text>
        <GlassCard style={s.post}>
          {fields.map(([k, label]) => visibility(k, label))}
          {visibility('photo', 'Profile photo')}
          {visibility('counts', 'Friend and crew counts')}
          {visibility('score', 'Training score')}
          {visibility('stats', 'Training totals')}
          {visibility('awards', 'Earned achievements')}
          {visibility('posts', 'Sample posts')}
        </GlassCard>
        <Text style={heading}>Individual records</Text>
        {records.length ? (
          <GlassCard style={s.post}>
            {records.map((r) => visibility(r.id, r.label + ' · ' + r.value))}
          </GlassCard>
        ) : (
          <Text style={note}>
            New records start private. Choose which to show here after your first personal best.
          </Text>
        )}
        <Button
          fullWidth
          label="Save visibility"
          onPress={() => {
            usePreview.setState({ profile: draft });
            if (name === userName) setEditing(false);
            setSettings(false);
          }}
        />
        <Button fullWidth variant="secondary" label="Cancel" onPress={() => setSettings(false)} />
      </View>
    );
  const sharedRecords = records.filter((r) => profile.visible[r.id]);
  return (
    <View style={s.root}>
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change profile photo"
          onPress={onPhoto}
          disabled={preview}
          style={[s.avatar, { backgroundColor: withAlpha(accent, 0.16) }]}
        >
          {userPhotoUri && (!preview || profile.visible.photo) ? (
            <Image source={{ uri: userPhotoUri }} style={StyleSheet.absoluteFill} />
          ) : (
            <Text style={[text.largeTitle, { color: accent }]}>{nameLabel.charAt(0).toUpperCase()}</Text>
          )}
        </Pressable>
        {(!preview || profile.visible.posts) && metricCell('Posts', posts.length)}
        {(!preview || profile.visible.counts) && metricCell('Friends', friendCount)}
        {(!preview || profile.visible.counts) && metricCell('Crews', 2)}
      </View>
      <View style={{ gap: 4 }}>
        <Text style={[text.title, { color: colors.text }]}>{nameLabel}</Text>
        <View style={s.row}>
          <PlatformIcon name="lock" size={14} color={colors.textSecondary} />
          <Text style={note}>Private · Demo profile</Text>
        </View>
      </View>
      {fields.map(([k, label]) =>
        profile[k].trim() && (!preview || profile.visible[k]) ? (
          <Text style={[text.subhead, { color: colors.text }]} key={k}>
            {k === 'bio' ? '' : label + ' · '}
            {profile[k]}
          </Text>
        ) : null,
      )}
      {editing ? (
        <GlassCard style={s.card}>
          <Text style={note}>Display name</Text>
          <TextInput
            accessibilityLabel="Display name"
            style={[text.body, { color: colors.text }]}
            autoFocus
            value={name}
            onChangeText={onName}
            returnKeyType="done"
            onSubmitEditing={() => {
              if (name.trim()) {
                onSave();
                setEditing(false);
              }
            }}
          />
          <Button fullWidth label="Change photo" variant="secondary" onPress={onPhoto} />
          <Text style={note}>Photo changes save immediately.</Text>
          <View style={s.row}>
            <Button
              style={s.flex}
              label="Cancel name"
              variant="tertiary"
              onPress={() => {
                onName(userName);
                setEditing(false);
              }}
            />
            <Button
              style={s.flex}
              label="Save name"
              disabled={!name.trim()}
              onPress={() => {
                onSave();
                setEditing(false);
              }}
            />
          </View>
        </GlassCard>
      ) : preview ? (
        <>
          <Text style={note}>Only selected details appear here. Nothing has been shared.</Text>
          {profile.visible.score && row('Training score', score.score)}
          {profile.visible.stats && stats.slice(0, 4).map(([k, v]) => row(k, v))}
          {profile.visible.awards &&
            awards
              .filter((a) => a.earned)
              .map((a) => (
                <Text key={a.id} style={heading}>
                  {a.name}
                </Text>
              ))}
          {sharedRecords.map((r) => row(r.label, r.value))}
          <Button
            fullWidth
            variant="secondary"
            label="Back to my profile"
            onPress={() => setPreview(false)}
          />
        </>
      ) : (
        <>
          <View style={s.row}>
            <Button
              size="sm"
              variant="secondary"
              style={s.flex}
              label="Edit profile"
              onPress={() => setEditing(true)}
            />
            <Button
              size="sm"
              variant="secondary"
              style={s.flex}
              label="Friend preview"
              onPress={() => {
                change('posts');
                setPreview(true);
              }}
            />
          </View>
          <View accessibilityRole="tablist" style={[s.tabs, { borderColor: colors.border }]}>
            {tabs.map(({ key, label }) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  testID={'athlete-' + key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => change(key)}
                  style={[s.tab, { borderBottomColor: active ? colors.text : 'transparent' }]}
                >
                  <Text
                    style={[
                      text.subhead,
                      { fontWeight: '600', color: active ? colors.text : colors.textSecondary },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
      {editing || (preview && !profile.visible.posts) ? null : tab === 'posts' ? (
        selected === null ? (
          <>
            <View style={s.grid}>
              {posts.map(([id, label], i) => (
                <Pressable
                  key={id}
                  accessibilityLabel={label}
                  accessibilityRole="button"
                  style={s.cell}
                  onPress={() => setSelected(i)}
                >
                  <Photo id={id} square />
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <GlassCard style={s.post}>
            <Photo id={posts[selected][0]} />
            <View style={s.card}>
              <Text style={heading}>{posts[selected][1]}</Text>
              <Text style={note}>{posts[selected][2]}</Text>
              <Button label="All sample posts" variant="secondary" onPress={() => setSelected(null)} />
            </View>
          </GlassCard>
        )
      ) : tab === 'achievements' ? (
        <>
          <Text style={heading}>{awards[0]?.earned ? 'Recently earned' : 'Up next'}</Text>
          {awards.length > 0 && (
            <GlassCard style={s.post}>
              {awards.map((award) => (
                <AwardRow key={award.id} item={award} onPress={() => onAward(award)} />
              ))}
            </GlassCard>
          )}
          <Button fullWidth variant="secondary" label="All achievements" onPress={onAwards} />
        </>
      ) : tab === 'records' ? (
        <GlassCard style={s.card}>
          <Text style={heading}>Personal records</Text>
          {records.length ? (
            records.map((r) => row(r.label, r.value, r.date))
          ) : (
            <Text style={note}>Your first strength or running record will appear here.</Text>
          )}
        </GlassCard>
      ) : (
        <>
          <GlassCard style={s.card}>
            <View style={[s.row, s.divider, { borderColor: colors.border }]}>
              <View style={s.flex}>
                <Text style={heading}>Training score</Text>
                <Text style={note}>{score.tier} · Last 28 days</Text>
              </View>
              <Text style={[text.bigNumber, { color: accent }]}>{score.score}</Text>
            </View>
            {row('Active days', score.details.activeDays)}
            {row('Consistency', score.breakdown.consistency + ' / 400')}
            {row('Volume', score.breakdown.volume + ' / 350')}
            {row('Progress', score.breakdown.progress + ' / 250')}
          </GlassCard>
          <GlassCard style={s.card}>
            <Text style={heading}>All time</Text>
            {stats.map(([label, value]) => row(label, value))}
          </GlassCard>
        </>
      )}
      {!preview && editing && (
        <Button
          fullWidth
          label="Bio & visibility"
          onPress={() => {
            setDraft(profile);
            setSettings(true);
          }}
        />
      )}
      {!preview && editing && (
        <Button variant="secondary" label="Account, medals & health sync" onPress={onMore} />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  root: { gap: 16, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  metric: { flex: 1, alignItems: 'center', gap: 3 },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  card: { padding: 16, gap: 14 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 12 },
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: '0.5%',
    rowGap: 2,
    overflow: 'hidden',
    borderRadius: radius.card,
  },
  cell: { width: '33%', aspectRatio: 1, overflow: 'hidden' },
  post: { overflow: 'hidden' },
});
