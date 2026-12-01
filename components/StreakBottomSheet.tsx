import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';

interface Props {
  visible: boolean;
  streak: number;
  onClose: () => void;
}

export default function StreakBottomSheet({ visible, streak, onClose }: Props) {
  const { colors, accent } = useZealTheme();

  const header = (
    <View>
      <DrawerHeader title={`${streak}-Day Streak`} onClose={onClose} />
      <Text style={[styles.streakSubtitle, { color: colors.textSecondary, textAlign: 'center', marginTop: -6, marginBottom: 6 }]}>
        Keep it going
      </Text>
    </View>
  );

  return (
    <BaseDrawer visible={visible} onClose={onClose} header={header}>
      <View style={styles.cardsContainer}>
        <View style={[styles.infoCard, { backgroundColor: colors.cardSecondary }]}>
          <Text style={[styles.infoCardTitle, { color: accent }]}>HOW IT WORKS</Text>
          <Text style={[styles.infoCardBody, { color: colors.textSecondary }]}>
            Open Zeal+ each day to grow your streak. It counts up once per day you show up — training, checking your plan, or logging anything at all.
          </Text>
        </View>

        <View style={[styles.infoCard, { backgroundColor: colors.cardSecondary }]}>
          <Text style={[styles.infoCardTitle, { color: colors.textSecondary }]}>GRACE PERIOD</Text>
          <Text style={[styles.infoCardBody, { color: colors.textSecondary }]}>
            {'Life happens — missing a day or two won\'t break your streak. It only resets after '}
            <Text style={[styles.infoCardBody, { color: colors.text, fontWeight: '700' as const }]}>
              3 consecutive missed days
            </Text>
            {', so a rest weekend never costs you the fire.'}
          </Text>
        </View>

        <View style={[styles.infoCard, { backgroundColor: colors.cardSecondary }]}>
          <Text style={[styles.infoCardTitle, { color: colors.textSecondary }]}>PROTECT YOUR STREAK</Text>
          <Text style={[styles.infoCardBody, { color: colors.textSecondary }]}>
            {'A ten-second check-in keeps the fire alive — open the app on rest days to review tomorrow\'s session or log your recovery.'}
          </Text>
        </View>
      </View>
      <View style={{ height: 40 }} />
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  streakTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  streakSubtitle: {
    fontSize: 13,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardsContainer: {
    paddingHorizontal: 16,
    gap: 10,
  },
  infoCard: {
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  infoCardTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  infoCardBody: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '400',
  },
});
