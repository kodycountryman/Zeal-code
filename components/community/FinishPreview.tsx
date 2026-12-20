import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useZealTheme } from '@/context/AppContext';
import { black, WHITE } from '@/theme/color';
import { text } from '@/theme/type';
import { radius } from '@/theme/shape';
import Button from '@/components/Button';
import GlassCard from '@/components/GlassCard';
import Drawer from '@/components/ui/Drawer';
import { SwitchRow } from '@/components/drawers/GroupedList';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Photo } from './Photo';

const sessions = {
  strength: {
    title: 'Deadlift day',
    image: 0,
    avatar: 2,
    name: 'Maya Reyes',
    duration: '48:12',
    highlight: '225 lb × 3',
    detail: 'Deadlift personal record',
    metrics: [
      ['Exercises', '6'],
      ['Sets', '19'],
      ['Volume', '12,480 lb'],
    ],
    summary: '6 exercises · 19 sets',
  },
  running: {
    title: 'Sunset miles',
    image: 1,
    avatar: 3,
    name: 'Andre Brooks',
    duration: '42:49',
    highlight: '5.2 mi',
    detail: 'Evening run',
    metrics: [
      ['Distance', '5.2 mi'],
      ['Time', '42:49'],
      ['Pace', '8′14″ / mi'],
    ],
    summary: '5.2 mi',
  },
};
const sports = [
  { key: 'strength', label: 'Strength' },
  { key: 'running', label: 'Running' },
];
const audiences = [
  { key: 'friends', label: 'Friends' },
  { key: 'crew', label: 'The 6 AM Club' },
];

// Development-only design review. No account, storage, media picker or network access.
export default function FinishPreview({ close }: { close: () => void }) {
  const { colors, accent } = useZealTheme();
  const [sport, setSport] = useState('strength');
  const [step, setStep] = useState<'recap' | 'compose' | 'preview'>('recap');
  const [audience, setAudience] = useState('friends');
  const [duration, setDuration] = useState(false);
  const [record, setRecord] = useState(false);
  const [allow, setAllow] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [caption, setCaption] = useState('');
  const running = sport === 'running';
  const session = running ? sessions.running : sessions.strength;
  const recap = step === 'recap',
    compose = step === 'compose';
  const title = recap ? 'Session complete' : compose ? 'Share a finish' : 'Post preview';
  const target = audiences.find((a) => a.key === audience)!.label;
  const heading = [text.headline, { color: colors.text }],
    note = [text.footnote, { color: colors.textSecondary }];
  const detail = [
    session.summary,
    duration && session.duration,
    !running && record && session.highlight + ' PR',
  ]
    .filter(Boolean)
    .join(' · ');
  const hero = (
    <View>
      <Photo id={session.image} />
      <LinearGradient colors={[black(0), black(0.86)]} style={s.shade}>
        <Text style={[text.bigNumber, s.white]}>{session.title}</Text>
        <Text style={[text.subhead, s.white]}>{recap ? session.detail : detail}</Text>
      </LinearGradient>
    </View>
  );
  function reset() {
    setPhoto(false);
    setAllow(false);
    setDuration(false);
    setRecord(false);
    setCaption('');
    setAudience('friends');
  }
  return (
    <Drawer
      visible
      expand
      hasTextInput
      title={title}
      scrollResetKey={step}
      onClose={close}
      onBack={recap ? undefined : () => setStep(compose ? 'recap' : 'compose')}
    >
      <View style={s.root}>
        {recap ? (
          <>
            <InsightsSegments
              testIDPrefix="finish"
              items={sports}
              value={sport}
              onChange={(k) => {
                reset();
                setSport(k);
              }}
            />
            <GlassCard style={s.clip}>
              {hero}
              <View style={[s.row, s.pad]}>
                {session.metrics.map(([label, value]) => (
                  <View style={s.stat} key={label}>
                    <Text style={heading}>{value}</Text>
                    <Text style={note}>{label}</Text>
                  </View>
                ))}
              </View>
            </GlassCard>
            <GlassCard style={[s.row, s.pad]}>
              <PlatformIcon name={running ? 'figure-run' : 'trophy'} color={accent} size={24} />
              <View style={s.flex}>
                <Text style={heading}>{running ? 'Weekly distance' : 'New personal record'}</Text>
                <Text style={note}>{running ? '18.4 of 20 miles' : 'Conventional deadlift'}</Text>
              </View>
              <Text style={[text.headline, { color: accent }]}>{running ? '92%' : session.highlight}</Text>
            </GlassCard>
            <View style={s.center}>
              <PlatformIcon name="lock" size={14} color={colors.textSecondary} />
              <Text style={note}>Private recap · Sample session</Text>
            </View>
            <Button label="Keep private" fullWidth onPress={close} />
            <Button
              label="Create post"
              icon="share"
              fullWidth
              variant="secondary"
              onPress={() => setStep('compose')}
            />
          </>
        ) : compose ? (
          <>
            <GlassCard style={s.pad}>
              <View style={s.row}>
                {photo && <Photo id={session.image} size={56} />}
                <View style={s.flex}>
                  <Text style={heading}>{session.title}</Text>
                  <Text style={note}>{session.summary}</Text>
                </View>
                <Button
                  label={photo ? 'Remove' : 'Add photo'}
                  icon="image"
                  size="sm"
                  variant="secondary"
                  onPress={() => setPhoto(!photo)}
                />
              </View>
              <TextInput
                multiline
                maxLength={240}
                style={[text.body, { color: colors.text, minHeight: 54 }]}
                accessibilityLabel="Caption"
                placeholder="What stood out today?"
                placeholderTextColor={colors.textSecondary}
                value={caption}
                onChangeText={setCaption}
              />
            </GlassCard>
            <Text style={heading}>Who can see this?</Text>
            <InsightsSegments
              testIDPrefix="audience"
              items={audiences}
              value={audience}
              onChange={setAudience}
            />
            <GlassCard style={s.clip}>
              <SwitchRow label="Show duration" icon="clock" value={duration} onValueChange={setDuration} />
              {!running && (
                <>
                  <SwitchRow
                    label="Show personal record"
                    icon="trophy"
                    value={record}
                    onValueChange={setRecord}
                  />
                  <SwitchRow
                    label="Allow Try workout"
                    subtitle="Share the exercises without your weights."
                    icon="dumbbell"
                    value={allow}
                    onValueChange={setAllow}
                  />
                </>
              )}
            </GlassCard>
            <Text style={note}>
              {running
                ? 'Route, location and heart rate stay private.'
                : 'Your full log and private notes stay private.'}{' '}
              This preview sends nothing.
            </Text>
            <Button fullWidth label="Preview post" onPress={() => setStep('preview')} />
            <Button
              fullWidth
              label="Discard draft"
              variant="tertiary"
              onPress={() => {
                reset();
                setStep('recap');
              }}
            />
          </>
        ) : (
          <>
            <GlassCard style={s.clip}>
              <View style={[s.row, s.pad]}>
                <Photo id={session.avatar} size={42} />
                <View>
                  <Text style={heading}>{session.name}</Text>
                  <Text style={note}>{target} · Just now</Text>
                </View>
              </View>
              {photo ? (
                hero
              ) : (
                <View style={s.pad}>
                  <Text style={[text.title, { color: colors.text }]}>{session.title}</Text>
                  <Text style={note}>{detail}</Text>
                </View>
              )}
              {!!caption.trim() && (
                <Text style={[s.pad, text.body, { color: colors.text }]}>{caption.trim()}</Text>
              )}
              {!running && allow && (
                <View style={[s.row, s.pad]}>
                  <PlatformIcon name="dumbbell" color={accent} size={20} />
                  <Text style={heading}>Try workout</Text>
                </View>
              )}
            </GlassCard>
            <Text style={note}>Visible to {target} in this example. Nothing will be posted.</Text>
            <Button fullWidth label="Edit post" onPress={() => setStep('compose')} />
            <Button fullWidth variant="secondary" label="Finish preview" onPress={close} />
          </>
        )}
      </View>
    </Drawer>
  );
}
const s = StyleSheet.create({
  root: { gap: 14, paddingVertical: 12 },
  pad: { padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  flex: { flex: 1 },
  white: { color: WHITE },
  clip: { borderRadius: radius.card, overflow: 'hidden' },
  center: { flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 18, paddingTop: 80, gap: 4 },
});
