// SHARED UI: the "nothing here yet" look (icon, title, message, optional action). Use instead of ad hoc empty text.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import Button from '@/components/Button';
import { useZealTheme } from '@/context/AppContext';
import { iconSize, space, text } from '@/theme';
import type { AppIconName } from '@/constants/iconMap';

interface EmptyStateProps {
  icon?: AppIconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function EmptyState({ icon, title, message, actionLabel, onAction }: EmptyStateProps) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.wrap}>
      {icon ? <PlatformIcon name={icon} size={iconSize.lg + 8} color={colors.textMuted} /> : null}
      <Text style={[text.headline, { color: colors.text }]}>{title}</Text>
      {message ? <Text style={[text.subhead, styles.message, { color: colors.textMuted }]}>{message}</Text> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} variant="tertiary" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space[2], paddingVertical: space[6], paddingHorizontal: space[4] },
  message: { textAlign: 'center' },
});
