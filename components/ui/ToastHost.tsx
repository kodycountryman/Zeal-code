// SHARED UI: shows toasts queued with toast.show(). Mount once (app/(tabs)/_layout.tsx).
// Position and timing: theme/toast.ts.
import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ToastView from '@/components/ui/ToastView';
import { useToastStore } from '@/services/toast';
import { toast as toastTheme } from '@/theme';

/** `top` places it under a full-screen view's header (Focus covers the usual host). */
export default function ToastHost({ top }: { top?: number } = {}) {
  const current = useToastStore((s) => s.current);
  const dismiss = useToastStore((s) => s.dismiss);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => dismiss(current.id), current.durationMs ?? toastTheme.visibleMs);
    return () => clearTimeout(t);
  }, [current, dismiss]);

  if (!current) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, top !== undefined ? { top } : { bottom: Math.max(insets.bottom - 13, 8) + toastTheme.aboveDock }]}>
      <Animated.View key={current.id} entering={FadeInDown.duration(toastTheme.fadeInMs)} exiting={FadeOutDown.duration(toastTheme.fadeOutMs)}>
        <ToastView
          kind={current.kind}
          title={current.title}
          message={current.message}
          actionLabel={current.actionLabel}
          onAction={current.onAction ? () => { current.onAction?.(); dismiss(current.id); } : undefined}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 20, zIndex: 50 },
});
