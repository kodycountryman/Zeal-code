import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutElapsed } from '@/context/WorkoutTrackingContext';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { radius, radiusStep, space } from '@/theme/shape';
import { WHITE, withAlpha } from '@/theme/color';

export interface PrepItem {
  name: string;
  description: string;
}

interface Props {
  visible: boolean;
  /** Warm-up is red, cool-down is blue. */
  kind: 'warmup' | 'cooldown';
  items: PrepItem[];
  tint: string;
  /** Every move done. */
  onFinish: () => void;
  /** Leave early; the "Skip" button is always on screen. */
  onSkip: () => void;
  /** The move to open on, and the one it is on now: kept with the workout in case the app closes. */
  startAt?: number;
  onMove?: (index: number) => void;
}

/**
 * Full-screen focus mode for the warm-up and the cool-down: one move at a time,
 * a tinted glass look, and a skip button that never goes away. The session clock
 * keeps running underneath (the warm-up counts toward the session).
 */
export default function PrepFocus({ visible, kind, items, tint, onFinish, onSkip, startAt = 0, onMove }: Props) {
  const { colors } = useZealTheme();
  const insets = useSafeAreaInsets();
  const elapsed = useWorkoutElapsed();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (visible) setIndex(Math.min(startAt, Math.max(0, items.length - 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only as it opens
  }, [visible]);
  useEffect(() => {
    if (visible) onMove?.(index);
  }, [visible, index, onMove]);

  const label = kind === 'warmup' ? 'Warm-Up' : 'Cool-Down';
  const skipLabel = kind === 'warmup' ? 'Skip warm-up' : 'Skip cool-down';
  const item = items[index];
  const last = index >= items.length - 1;
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  const clock = `${m}:${s.toString().padStart(2, '0')}`;

  const next = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    if (last) onFinish();
    else setIndex(i => i + 1);
  };
  const back = () => setIndex(i => Math.max(0, i - 1));

  if (!item) return null;

  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={onSkip}>
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + space[2], paddingBottom: insets.bottom + space[4] }]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(tint, 0.06) }]} pointerEvents="none" />

        <View style={styles.top}>
          <View style={[styles.badge, { backgroundColor: withAlpha(tint, 0.22) }]}>
            <PlatformIcon name={kind === 'warmup' ? 'flame' : 'snowflake'} size={14} color={tint} />
            <Text style={[styles.badgeText, { color: tint }]}>{label}</Text>
          </View>
          <Text style={[styles.clock, { color: colors.textSecondary }]}>{clock}</Text>
          <TouchableOpacity
            onPress={onSkip}
            style={[styles.skip, { backgroundColor: withAlpha(tint, 0.2), borderColor: withAlpha(tint, 0.5) }]}
            accessibilityRole="button"
            accessibilityLabel={skipLabel}
            testID="prep-skip"
          >
            <Text style={[styles.skipText, { color: colors.text }]}>{skipLabel}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.dots}>
          {items.map((_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: i <= index ? tint : withAlpha(tint, 0.25) }]} />
          ))}
        </View>

        <View style={styles.center}>
          <Text style={[styles.count, { color: tint }]}>{`MOVE ${index + 1} OF ${items.length}`}</Text>
          <Text style={[styles.title, { color: colors.text }]} adjustsFontSizeToFit numberOfLines={3} minimumFontScale={0.6}>
            {item.name}
          </Text>
          <Text style={[styles.desc, { color: colors.textSecondary }]}>{item.description}</Text>
        </View>

        <View style={styles.bottom}>
          {!last && (
            <Text style={[styles.upNext, { color: colors.textMuted }]} numberOfLines={1}>
              {`Next: ${items[index + 1].name}`}
            </Text>
          )}
          <View style={styles.row}>
            <TouchableOpacity
              onPress={back}
              disabled={index === 0}
              style={[styles.backBtn, { backgroundColor: colors.card, opacity: index === 0 ? 0.35 : 1 }]}
              accessibilityLabel="Previous move"
            >
              <PlatformIcon name="chevron-left" size={22} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={next}
              style={[styles.nextBtn, { backgroundColor: tint }]}
              accessibilityRole="button"
              testID="prep-next"
            >
              <Text style={styles.nextText}>{last ? (kind === 'warmup' ? 'Start workout' : 'Finish') : 'Next move'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: space[5] },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space[3], height: 34, borderRadius: radius.pill },
  badgeText: { fontSize: TYPE_SIZE.footnote, ...FONT.bold },
  clock: { flex: 1, fontSize: TYPE_SIZE.subhead, ...FONT.semibold },
  skip: { paddingHorizontal: space[4], height: 40, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontSize: TYPE_SIZE.subhead, ...FONT.semibold },
  dots: { flexDirection: 'row', gap: 6, marginTop: space[5] },
  dot: { flex: 1, height: 4, borderRadius: radiusStep.r2 },
  center: { flex: 1, justifyContent: 'center', gap: space[3] },
  count: { fontSize: TYPE_SIZE.footnote, ...FONT.bold, letterSpacing: 1.2 },
  title: { fontSize: TYPE_SIZE.big, ...FONT.bold },
  desc: { fontSize: TYPE_SIZE.lead, lineHeight: 26, ...FONT.medium },
  bottom: { gap: space[3] },
  upNext: { fontSize: TYPE_SIZE.subhead, ...FONT.medium, textAlign: 'center' },
  row: { flexDirection: 'row', gap: space[3] },
  backBtn: { width: 60, height: 60, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  nextBtn: { flex: 1, height: 60, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  nextText: { color: WHITE, fontSize: TYPE_SIZE.lead, ...FONT.bold },
});
