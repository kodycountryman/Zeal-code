import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import GlassCard from '@/components/GlassCard';
import Button from '@/components/Button';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { testAccountSummary } from '@/services/testAccount/boot';
import { TEST_FEATURES, type TestFeature } from '@/services/testAccount/testFeatures';
import { radius } from '@/theme/shape';

/**
 * Settings → Test Panel. Only mounted for the test account (see SettingsDrawer
 * and constants/testAccount.ts), never for real users. One row per entry in
 * services/testAccount/testFeatures.ts; each Play button runs the real feature
 * code with sample data.
 */
export default function TestPanelSection({ onCloseSettings }: { onCloseSettings: () => void }) {
  const { colors, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();
  const router = useRouter();
  const [status, setStatus] = useState<Record<string, string>>({});
  const [running, setRunning] = useState<Record<string, boolean>>({});

  // Leaving Settings first: a screen can't be pushed while the sheet is up.
  const navigate = useCallback(
    (path: string) => {
      onCloseSettings();
      setTimeout(() => router.push(path as never), 450);
    },
    [onCloseSettings, router],
  );

  const play = useCallback(
    async (feature: TestFeature) => {
      setRunning((r) => ({ ...r, [feature.id]: true }));
      setStatus((s) => ({ ...s, [feature.id]: 'Running…' }));
      try {
        const result = await feature.run({ tracking, navigate });
        setStatus((s) => ({ ...s, [feature.id]: result }));
      } catch (e) {
        setStatus((s) => ({ ...s, [feature.id]: `Failed: ${e instanceof Error ? e.message : String(e)}` }));
      } finally {
        setRunning((r) => ({ ...r, [feature.id]: false }));
      }
    },
    [tracking, navigate],
  );

  return (
    <>
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>Test Panel</Text>
      <GlassCard variant={isDark ? 'glass' : 'solid'} style={[styles.card, { padding: 0, gap: 0 }]}>
        <View style={[styles.banner, { borderBottomColor: colors.border }]}>
          <Text style={[styles.bannerTitle, { color: colors.text }]}>Test account</Text>
          <Text style={[styles.bannerBody, { color: colors.textMuted }]}>
            {testAccountSummary || 'Sample data loaded'}. Real user data is untouched.
          </Text>
        </View>

        {TEST_FEATURES.map((feature, index) => (
          <View
            key={feature.id}
            style={[
              styles.row,
              index < TEST_FEATURES.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
            ]}
            testID={`test-row-${feature.id}`}
          >
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{feature.title}</Text>
              <Text style={[styles.rowDescription, { color: colors.textMuted }]}>{feature.description}</Text>
              {status[feature.id] ? (
                <Text style={[styles.rowStatus, { color: colors.textSecondary }]} testID={`test-status-${feature.id}`}>
                  {status[feature.id]}
                </Text>
              ) : null}
            </View>
            <Button
              variant="tertiary"
              size="sm"
              icon="play"
              label="Play"
              loading={!!running[feature.id]}
              onPress={() => void play(feature)}
              testID={`test-play-${feature.id}`}
            />
          </View>
        ))}
      </GlassCard>
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.semibold,
    letterSpacing: 0,
    marginTop: 6,
  },
  card: {
    borderRadius: radius.group,
    overflow: 'hidden',
  },
  banner: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  bannerTitle: {
    fontSize: TYPE_SIZE.subhead,
    ...FONT.semibold,
  },
  bannerBody: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.regular,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: TYPE_SIZE.subhead,
    ...FONT.semibold,
  },
  rowDescription: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.regular,
  },
  rowStatus: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.medium,
    marginTop: 2,
  },
});
