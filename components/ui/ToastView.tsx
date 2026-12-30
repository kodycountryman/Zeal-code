// SHARED UI: how one toast looks (icon, title, message, optional action). Look and sizes: theme/toast.ts.
// Rendered by ToastHost (toast.show).
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { BreakerGlass } from '@/components/BreakerGlass';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { SEMANTIC, themedSignal, toast as toastTheme } from '@/theme';
import type { ToastKind } from '@/services/toast';
import type { AppIconName } from '@/constants/iconMap';

const KIND: Record<ToastKind, { icon: AppIconName; color: string }> = {
  success: { icon: 'check-circle', color: SEMANTIC.success },
  info: { icon: 'info', color: SEMANTIC.info },
  warning: { icon: 'alert-triangle', color: SEMANTIC.warning },
  error: { icon: 'alert-circle', color: SEMANTIC.danger },
};

interface ToastViewProps {
  kind?: ToastKind;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionAccessibilityLabel?: string;
  /** Lines the message may use; default 1. Tips use more. */
  messageLines?: number;
}

export default function ToastView({ kind = 'success', title, message, actionLabel, onAction, actionAccessibilityLabel, messageLines = 1 }: ToastViewProps) {
  const { colors, accent, isDark } = useZealTheme();
  const k = KIND[kind];
  return (
    <BreakerGlass
      breaker="toastGlass"
      kind="popup"
      intensity={isDark ? toastTheme.blur.dark : toastTheme.blur.light}
      tint={isDark ? 'dark' : 'light'}
      style={[styles.toast, { backgroundColor: isDark ? toastTheme.fill.dark : toastTheme.fill.light }]}
    >
      <PlatformIcon name={k.icon} size={20} color={themedSignal(colors, k.color)} />
      <View style={styles.body}>
        <Text style={[toastTheme.titleText, { color: colors.text }]}>{title}</Text>
        {message ? <Text style={[toastTheme.messageText, styles.message, { color: colors.textSecondary }]} numberOfLines={messageLines}>{message}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button" accessibilityLabel={actionAccessibilityLabel ?? actionLabel}>
          <Text style={[toastTheme.actionText, { color: accent }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </BreakerGlass>
  );
}

const styles = StyleSheet.create({
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: toastTheme.gap,
    paddingHorizontal: toastTheme.paddingH,
    paddingVertical: toastTheme.paddingV,
    borderRadius: toastTheme.radius,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  body: { flex: 1 },
  message: { marginTop: 1 },
});
