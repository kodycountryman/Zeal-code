// SHARED UI: the one centered pop-up (records, medals, Pro style intro). A glass card over a dimmed
// screen: art, title, a short line, one big button, and at most a quiet text link under it.
import React from 'react';
import { Modal, View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Button from '@/components/Button';
import GlassEdge from '@/components/GlassEdge';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useZealTheme } from '@/context/AppContext';
import { card } from '@/theme';
import { LIGHT_LOOK } from '@/constants/platform';
import { GUTTER, TOUCH_MIN, radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

export interface PopupAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  testID?: string;
}

interface PopupCardProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  message?: React.ReactNode;
  /** One control under the message (a switch row). */
  body?: React.ReactNode;
  /** Icon or artwork above the title. */
  art?: React.ReactNode;
  /** Buttons, the main one first. Pop-ups have one; a choice prompt may have a few. */
  actions: PopupAction[];
  /** Quiet text action under the buttons (Share, Not now). */
  link?: PopupAction;
  /** Drawn over the dimmed screen, behind the card (snow). */
  backdrop?: React.ReactNode;
  /** Tapping outside closes it. Off when the user has to pick. */
  dismissOnBackdrop?: boolean;
  /** Off-screen extras that must live inside the pop-up (a share poster). */
  children?: React.ReactNode;
  testID?: string;
}

export default function PopupCard({
  visible, onClose, title, message, body, art, actions, link, backdrop, dismissOnBackdrop = true, children, testID,
}: PopupCardProps) {
  const { colors, isDark } = useZealTheme();
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      {children}
      <View style={styles.root} testID={testID}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface.overlay }]}
          onPress={dismissOnBackdrop ? onClose : undefined}
          accessible={false}
        />
        {backdrop ? <View style={StyleSheet.absoluteFill} pointerEvents="none">{backdrop}</View> : null}
        <View style={[styles.card, { backgroundColor: colors.glass.tint }]} accessibilityViewIsModal>
          <GlassView
            intensity={isDark ? card.blur.dark : card.blur.light}
            tint={isDark ? 'dark' : 'light'}
            kind="popup"
            style={StyleSheet.absoluteFill}
          />
          {LIGHT_LOOK ? null : <GlassEdge radius={radius.card} />}
          <ScrollView contentContainerStyle={styles.content} bounces={false} showsVerticalScrollIndicator={false}>
            {art ? <View style={styles.art}>{art}</View> : null}
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">{title}</Text>
            {message ? <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text> : null}
            {body ? <View style={styles.body}>{body}</View> : null}
            <View style={styles.actions}>
              {actions.map((action, i) => (
                <Button
                  key={action.label}
                  label={action.label}
                  onPress={action.onPress}
                  variant={i === 0 && !action.destructive ? 'primary' : 'secondary'}
                  destructive={action.destructive}
                  size="lg"
                  fullWidth
                  testID={action.testID}
                />
              ))}
              {link ? (
                <Pressable onPress={link.onPress} style={styles.link} accessibilityRole="button" testID={link.testID}>
                  <Text style={[text.body, { color: colors.textSecondary }]}>{link.label}</Text>
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: GUTTER + space[2] },
  card: { width: '100%', maxWidth: 360, maxHeight: '84%', borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  content: { alignItems: 'center', padding: space[6] },
  art: { marginBottom: space[4] },
  title: { ...text.title, textAlign: 'center' },
  message: { ...text.subhead, textAlign: 'center', marginTop: space[2] },
  body: { alignSelf: 'stretch', marginTop: space[4] },
  actions: { alignSelf: 'stretch', marginTop: space[6], gap: space[2] },
  link: { minHeight: TOUCH_MIN, alignItems: 'center', justifyContent: 'center' },
});
