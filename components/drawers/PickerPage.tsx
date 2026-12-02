// SHARED UI: the list of choices a picker row slides in. Used by BaseDrawer.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { GroupedSection, OptionRow } from '@/components/drawers/GroupedList';
import { useDrawerLook } from '@/components/drawers/drawerLook';
import type { PickerSpec } from '@/components/drawers/drawerPicker';
import { drawer, drawerNative } from '@/theme/drawer';
import { haptic } from '@/theme/motion';

export default function PickerList({ spec, onPicked }: { spec: PickerSpec; onPicked: () => void }) {
  const native = useDrawerLook() === 'native';
  return (
    <View style={native ? styles.contentNative : styles.content}>
      <GroupedSection>
        {spec.options.map((option, i) => (
          <OptionRow
            key={option.title}
            label={option.title}
            detail={option.subtitle}
            selected={i === spec.selectedIndex}
            onPress={() => {
              haptic.select();
              spec.onSelect(i);
              onPicked();
            }}
            testID={`picker-option-${i}`}
          />
        ))}
      </GroupedSection>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: drawer.contentTop, paddingBottom: drawer.contentBottom, paddingHorizontal: drawer.gutter },
  contentNative: {
    paddingTop: drawerNative.contentTop,
    paddingBottom: drawerNative.contentBottom,
    paddingHorizontal: drawerNative.gutter,
  },
});
