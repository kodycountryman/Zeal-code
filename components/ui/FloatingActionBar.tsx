// SHARED UI: the glass bar that floats over the bottom of a finish or saved-workout/run drawer: a round delete
// button, a round share button and one wide primary pill. Content scrolls under it. Look from theme/drawer.ts.
import React from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { BreakerGlass } from '@/components/BreakerGlass';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { actionFill, onFill } from '@/theme/packs';
import { ON_ACCENT } from '@/theme/color';
import { floatingBar } from '@/theme/drawer';
import { FONT, TYPE_SIZE } from '@/theme/type';

interface Props {
  primaryLabel: string;
  onPrimary: () => void;
  primaryLoading?: boolean;
  onShare?: () => void;
  /** Taps ask first, so this only fires after the caller's own confirmation. */
  onDelete?: () => void;
  deleteLabel?: string;
  testID?: string;
}

function RoundButton({ icon, color, label, onPress, testID }: { icon: 'trash' | 'share'; color: string; label: string; onPress: () => void; testID?: string }) {
  const { colors } = useZealTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: colors.cardSecondary },
        pressed && styles.pressed,
      ]}
    >
      <PlatformIcon name={icon} size={20} color={color} />
    </Pressable>
  );
}

export default function FloatingActionBar({ primaryLabel, onPrimary, primaryLoading, onShare, onDelete, deleteLabel = 'Delete', testID }: Props) {
  const { colors, accent, isDark, look } = useZealTheme();
  return (
    <View pointerEvents="box-none" style={styles.wrap} testID={testID}>
      <BreakerGlass breaker="floatingGlass" kind="bar" tint={isDark ? 'dark' : 'light'} style={styles.bar}>
        <View style={styles.row}>
          {onDelete ? <RoundButton icon="trash" color={colors.status.danger} label={deleteLabel} onPress={onDelete} testID={testID ? `${testID}-delete` : undefined} /> : null}
          {onShare ? <RoundButton icon="share" color={colors.text} label="Share" onPress={onShare} testID={testID ? `${testID}-share` : undefined} /> : null}
          <Pressable
            onPress={onPrimary}
            disabled={primaryLoading}
            accessibilityRole="button"
            accessibilityLabel={primaryLabel}
            testID={testID ? `${testID}-primary` : undefined}
            style={({ pressed }) => [styles.primary, { backgroundColor: actionFill(look, accent) }, pressed && styles.pressed]}
          >
            {primaryLoading ? <ActivityIndicator color={onFill(look, ON_ACCENT)} /> : <Text style={[styles.primaryText, { color: onFill(look, ON_ACCENT) }]} numberOfLines={1}>{primaryLabel}</Text>}
          </Pressable>
        </View>
      </BreakerGlass>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: floatingBar.inset, paddingBottom: floatingBar.bottomGap },
  bar: { height: floatingBar.height, borderRadius: floatingBar.height / 2, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: floatingBar.gap, paddingHorizontal: floatingBar.padding },
  round: { width: floatingBar.control, height: floatingBar.control, borderRadius: floatingBar.control / 2, alignItems: 'center', justifyContent: 'center' },
  primary: { flex: 1, height: floatingBar.control, borderRadius: floatingBar.control / 2, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: ON_ACCENT, fontSize: TYPE_SIZE.callout, ...FONT.semibold },
  pressed: { opacity: 0.7 },
});
