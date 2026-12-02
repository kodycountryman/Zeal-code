// SHARED UI: the drawer shell (native sheet on iOS 27, bottom sheet elsewhere) with the standard header
// and content padding. Look from theme/drawer.ts. Build new drawers with this, not BaseDrawer directly.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { useZealTheme } from '@/context/AppContext';
import { drawer, drawerNative, type DrawerLook } from '@/theme/drawer';

interface DrawerProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Show a back chevron instead of X (nested drawers). */
  onBack?: () => void;
  /** Right side of the header (Save / Done). */
  rightContent?: React.ReactNode;
  /** Extra header content under the title (e.g. a segmented control). */
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  pinnedFooter?: React.ReactNode;
  /** Open at full height. */
  expand?: boolean;
  /** Scroll back to the top when this changes (tab switches). */
  scrollResetKey?: string | number;
  snapPoints?: string[];
  hasTextInput?: boolean;
  /** Use the screen background instead of the drawer default (grouped-list drawers). */
  groupedBackground?: boolean;
  /** 'native' = the iOS 27 look. Default 'classic'. */
  look?: DrawerLook;
  /** Native look only: round accent checkmark on the right. */
  onDone?: () => void;
  /** iOS 27+: open at half height (see-through), drag up for full. */
  resizable?: boolean;
}

export default function Drawer({
  visible, onClose, title, onBack, rightContent, headerExtra, children, footer, pinnedFooter,
  expand, scrollResetKey, snapPoints, hasTextInput, groupedBackground = false, look, onDone, resizable,
}: DrawerProps) {
  const { colors } = useZealTheme();
  const header = (
    <View style={headerExtra ? styles.headerWithExtra : undefined}>
      <DrawerHeader title={title} onBack={onBack} onClose={onClose} rightContent={rightContent} onDone={onDone} />
      {headerExtra}
    </View>
  );
  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      header={header}
      footer={footer}
      pinnedFooter={pinnedFooter}
      expand={expand}
      scrollResetKey={scrollResetKey}
      snapPoints={snapPoints}
      hasTextInput={hasTextInput}
      backgroundColor={groupedBackground ? colors.background : undefined}
      look={look}
      resizable={resizable}
    >
      <View style={[styles.content, look === 'native' && styles.contentNative]}>{children}</View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  headerWithExtra: { paddingBottom: 12 },
  content: { paddingTop: drawer.contentTop, paddingBottom: drawer.contentBottom, paddingHorizontal: drawer.gutter },
  contentNative: {
    paddingTop: drawerNative.contentTop,
    paddingBottom: drawerNative.contentBottom,
    paddingHorizontal: drawerNative.gutter,
  },
});
