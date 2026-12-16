// Phase 42: the first time a workout starts, show List and Focus side by side and let the
// user pick the one to start in. Its tour follows (the 'list' or 'focus' tour).
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { useZealTheme } from '@/context/AppContext';
import { useAppTour } from '@/context/AppTourContext';
import { haptic } from '@/theme/motion';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';
import { withAlpha } from '@/theme/color';

/** A tiny drawing of the workout list: a few exercise rows with set boxes. */
function ListPicture() {
  const { colors, accent } = useZealTheme();
  return (
    <View style={styles.pic}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.listRow, { backgroundColor: colors.card }]}>
          <View style={[styles.line, { width: '55%', backgroundColor: colors.text }]} />
          <View style={styles.setRow}>
            {[0, 1, 2].map((k) => (
              <View key={k} style={[styles.setBox, { backgroundColor: k === 0 && i === 0 ? withAlpha(accent, 0.6) : colors.border }]} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** A tiny drawing of Focus mode: one exercise, a big number, one button. */
function FocusPicture() {
  const { colors, accent } = useZealTheme();
  return (
    <View style={[styles.pic, styles.focusPic, { backgroundColor: colors.card }]}>
      <View style={[styles.line, { width: '60%', backgroundColor: colors.text }]} />
      <Text style={[text.statNumber, { color: colors.text }]}>135 × 8</Text>
      <View style={[styles.focusBtn, { backgroundColor: accent }]} />
    </View>
  );
}

export default function TrainModesSheet({ onPickFocus }: { onPickFocus: () => void }) {
  const { colors, accent } = useZealTheme();
  const { modesVisible, setModesVisible, markSeen, startTour } = useAppTour();

  const pick = (mode: 'list' | 'focus') => {
    haptic.select();
    markSeen('modes');
    setModesVisible(false);
    if (mode === 'focus') setTimeout(onPickFocus, 350);
    else setTimeout(() => startTour('list'), 600);
  };

  const option = (mode: 'list' | 'focus', title: string, line: string, picture: React.ReactNode) => (
    <Pressable
      onPress={() => pick(mode)}
      style={({ pressed }) => [styles.option, { borderColor: colors.border, backgroundColor: pressed ? withAlpha(accent, 0.08) : 'transparent' }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${line}`}
      testID={`modes-${mode}`}
    >
      {picture}
      <Text style={[text.headline, { color: colors.text }]}>{title}</Text>
      <Text style={[text.footnote, { color: colors.textSecondary }]}>{line}</Text>
    </Pressable>
  );

  return (
    <Drawer
      visible={modesVisible}
      onClose={() => pick('list')}
      title="How do you want to train?"
      groupedBackground
    >
      <View style={styles.body}>
        <Text style={[text.subhead, { color: colors.textSecondary }]}>
          Same workout, two ways to see it. Switch any time with the Focus button at the top.
        </Text>
        <View style={styles.row}>
          {option('list', 'List', 'Every exercise at once. Good for supersets and moving around.', <ListPicture />)}
          {option('focus', 'Focus', 'One set at a time, big numbers, rest timer between sets.', <FocusPicture />)}
        </View>
      </View>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: drawerNative.gutter, gap: space[4], paddingBottom: space[6] },
  row: { flexDirection: 'row', gap: space[3] },
  option: { flex: 1, borderRadius: radius.group, borderWidth: StyleSheet.hairlineWidth, padding: space[3], gap: space[1] },
  pic: { height: space[6] * 5, gap: space[1], marginBottom: space[2] },
  focusPic: { borderRadius: radius.sub, alignItems: 'center', justifyContent: 'center', gap: space[2] },
  listRow: { flex: 1, borderRadius: radius.meta, padding: space[2], justifyContent: 'space-between' },
  line: { height: space[1] + space[1] / 2, borderRadius: radius.pill, opacity: 0.8 },
  setRow: { flexDirection: 'row', gap: space[1] },
  setBox: { flex: 1, height: space[2] + space[1] / 2, borderRadius: radius.bar },
  focusBtn: { width: '60%', height: space[4], borderRadius: radius.pill },
});
