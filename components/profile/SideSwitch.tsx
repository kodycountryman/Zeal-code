// Lift, Run or Both, at the top of the profile. It saves on tap, and only Home and what is offered follow it.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { SIDES, SIDE_LABEL, SIDE_LINE, type Side } from '@/constants/sides';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { sideShown } from '@/services/sides';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

const OPTIONS = SIDES.map((key) => ({ key, label: SIDE_LABEL[key] }));

export default function SideSwitch() {
  const { sides, saveSides } = useAppContext();
  const { colors } = useZealTheme();
  const side = sideShown(sides);
  return (
    <View style={styles.wrap} testID="profile-side-switch">
      <SegmentedControl options={OPTIONS} value={side} onChange={(key) => saveSides({ pick: key as Side, asked: true })} />
      <Text style={[text.footnote, styles.line, { color: colors.textSecondary }]}>{SIDE_LINE[side]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2], paddingHorizontal: space[4], marginBottom: drawerNative.sectionGap },
  line: { textAlign: 'center' },
});
