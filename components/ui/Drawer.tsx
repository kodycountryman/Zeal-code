// SHARED UI: the drawer shell (native sheet on iOS 27, bottom sheet elsewhere) with the standard header
// and content padding. Look from theme/drawer.ts. Build new drawers with this, not BaseDrawer directly.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { DeepSheetContext, HintContext } from '@/components/drawers/GroupedList';
import ToastView from '@/components/ui/ToastView';
import { useZealTheme } from '@/context/AppContext';
import { drawer, drawerNative, DEFAULT_DRAWER_LOOK, type DrawerLook } from '@/theme/drawer';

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
  /** Dark theme only: a near-black sheet with lighter cards, for chart-heavy screens like Insights. */
  deep?: boolean;
  /** Stack over an open drawer instead of replacing it (non-native sheets). */
  stackBehavior?: 'push' | 'replace';
  /** Use the screen background instead of the drawer default (grouped-list drawers). */
  groupedBackground?: boolean;
  /** 'native' = the iOS 27 look. Default: DEFAULT_DRAWER_LOOK. */
  look?: DrawerLook;
  /** Native look only: round accent checkmark on the right. */
  onDone?: () => void;
  doneDisabled?: boolean;
  doneTestID?: string;
  /** iOS 27+: open at half height (see-through), drag up for full. */
  resizable?: boolean;
  openFraction?: number;
  /** For a drawer with its own artwork: sheet color, title color, and no content padding. */
  sheetColor?: string;
  titleColor?: string;
  bleed?: boolean;
  /** Float the header buttons over the content, which starts at the sheet's top edge (pair with bleed). */
  overlayHeader?: boolean;
  /** With overlayHeader: past this scroll distance, fade the content out under the floating buttons. */
  overlayFadeAfter?: number;
}

export default function Drawer({
  visible, onClose, title, onBack, rightContent, headerExtra, children, footer, pinnedFooter,
  expand, scrollResetKey, snapPoints, hasTextInput, groupedBackground = false, look = DEFAULT_DRAWER_LOOK, onDone, doneDisabled, doneTestID, resizable, openFraction, stackBehavior, sheetColor, titleColor, bleed, deep, overlayHeader, overlayFadeAfter,
}: DrawerProps) {
  const { colors, isDark, look: themeLook } = useZealTheme();
  // Fun Mode's drawers are all glass, so none of them goes solid black.
  const deepOn = !!deep && isDark && !themeLook.drawer.allGlass;
  const [hint, setHint] = useState<{ title: string; message: string } | null>(null);
  const showHint = useCallback((title: string, message: string) => setHint({ title, message }), []);
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 7000);
    return () => clearTimeout(t);
  }, [hint]);
  useEffect(() => { if (!visible) setHint(null); }, [visible]);
  const header = (
    <View style={headerExtra ? styles.headerWithExtra : undefined}>
      <DrawerHeader title={title} onBack={onBack} onClose={onClose} rightContent={rightContent} onDone={onDone} doneDisabled={doneDisabled} doneTestID={doneTestID} titleColor={titleColor} />
      {headerExtra}
    </View>
  );
  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      header={header}
      footer={footer}
      pinnedFooter={hint ? (
        <Pressable onPress={() => setHint(null)} style={styles.hint} accessibilityRole="button" accessibilityLabel="Dismiss tip">
          <ToastView kind="info" title={hint.title} message={hint.message} messageLines={6} />
        </Pressable>
      ) : pinnedFooter}
      expand={expand}
      scrollResetKey={scrollResetKey}
      snapPoints={snapPoints}
      hasTextInput={hasTextInput}
      backgroundColor={groupedBackground ? colors.background : undefined}
      look={look}
      resizable={resizable}
      openFraction={openFraction}
      stackBehavior={stackBehavior}
      sheetColor={sheetColor ?? (deepOn ? drawerNative.dark.deepSheet : undefined)}
      overlayHeader={overlayHeader}
      overlayFadeAfter={overlayFadeAfter}
    >
      <HintContext.Provider value={showHint}>
        <DeepSheetContext.Provider value={deepOn}>
          {bleed ? children : <View style={[styles.content, look === 'native' && styles.contentNative]}>{children}</View>}
        </DeepSheetContext.Provider>
      </HintContext.Provider>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  headerWithExtra: { paddingBottom: 12 },
  hint: { paddingHorizontal: drawer.gutter, paddingBottom: 12 },
  content: { paddingTop: drawer.contentTop, paddingBottom: drawer.contentBottom, paddingHorizontal: drawer.gutter },
  contentNative: {
    paddingTop: drawerNative.contentTop,
    paddingBottom: drawerNative.contentBottom,
    paddingHorizontal: drawerNative.gutter,
  },
});
