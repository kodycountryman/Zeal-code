import React, { useRef, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useColorScheme,
} from 'react-native';
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { drawerNative, type DrawerLook } from '@/theme/drawer';
import { DrawerLookContext } from '@/components/drawers/drawerLook';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IS_IOS_27 } from '@/constants/platform';
import { useNativeUI } from '@/services/breakers';
import { LinearGradient } from 'expo-linear-gradient';
import { SheetConfigurator, type SheetDetent } from '@/modules/zeal-native-sheet/src';

/** Emit (DeviceEventEmitter) to close drawers that stay open under a navigation (e.g. sign in/out). */
export const CLOSE_DRAWERS_EVENT = 'zeal:closeDrawers';

const SCREEN_HEIGHT = Dimensions.get('window').height;

// Native sheet sizing (iOS 27+).
const UNMEASURED_FRACTION = 0.6;
// Space between the system grabber and the drawer header.
const SHEET_TOP_PADDING = 18;
// Gap kept between the top of the screen safe area and a fully open sheet.
const FULL_TOP_MARGIN = 10;

interface BaseDrawerProps {
  visible: boolean;
  onClose: () => void;
  maxHeight?: number;
  header?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** A footer that stays pinned under the scrolling content (native sheet). Other sheets show it after the content. */
  pinnedFooter?: ReactNode;
  hasTextInput?: boolean;
  sheetRef?: React.RefObject<BottomSheetModal>;
  stackBehavior?: 'push' | 'replace';
  snapPoints?: string[];
  backgroundColor?: string;
  /** iOS 27+: always open at the full-height detent (for content that changes height, e.g. forms with expanding rows). */
  expand?: boolean;
  /** Scrolls the content back to the top whenever this value changes (e.g. a tab switch). */
  scrollResetKey?: string | number;
  /** 'native' = the iOS 27 look (system sheet surface, Apple's sizes). Default 'classic'. */
  look?: DrawerLook;
  /** iOS 27+: rests at half height or full, like Apple's own long sheets. */
  resizable?: boolean;
}

/**
 * The sheet's own color for the native look. `glass` leaves it to the system (see-through
 * at partial height, solid when full), which only matches when the app's theme and the
 * phone's light/dark setting agree.
 */
function useNativeSurface() {
  const { colors, isDark } = useZealTheme();
  const { appTheme } = useAppContext();
  const scheme = useColorScheme();
  const plain = appTheme === 'system' || appTheme === 'dark' || appTheme === 'light';
  const glass = plain && (scheme === 'dark') === isDark;
  const solid = plain ? drawerNative[isDark ? 'dark' : 'light'].sheet : colors.background;
  return { glass, solid };
}

/**
 * Bottom-sheet drawer used across the app.
 *
 * iOS 27+: a native page sheet (UISheetPresentationController) with system
 * detents, grabber, corner radius, Liquid Glass sheet chrome, and swipe-to-
 * dismiss. Sibling drawers stack natively (see scripts/patch-modal-presenter.js).
 * Older iOS and Android: the original gorhom bottom sheet, unchanged.
 */
export default function BaseDrawer(props: BaseDrawerProps) {
  const native27 = useNativeUI('sheets');
  return (
    <DrawerLookContext.Provider value={props.look ?? 'classic'}>
      {native27 ? <NativeSheetDrawer {...props} /> : <GorhomDrawer {...props} />}
    </DrawerLookContext.Provider>
  );
}

// ─────────────────────────────────────────────────────────────────
// iOS 27+: native sheet
// ─────────────────────────────────────────────────────────────────

function NativeSheetDrawer({
  visible,
  onClose,
  header,
  children,
  footer,
  pinnedFooter,
  hasTextInput = false,
  backgroundColor,
  expand = false,
  scrollResetKey,
  look = 'classic',
  resizable = false,
}: BaseDrawerProps) {
  const { colors } = useZealTheme();
  const surface = useNativeSurface();
  const [scrolled, setScrolled] = useState(false);
  const glass = look === 'native' && surface.glass;
  const bodyColor = look === 'native'
    ? (surface.glass ? 'transparent' : surface.solid)
    : backgroundColor ?? colors.card;
  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [pinnedHeight, setPinnedHeight] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); setScrolled(false); }, [scrollResetKey]);

  // One sizing language for every drawer (callers' maxHeight / snapPoints no
  // longer apply on iOS 27+): a drawer opens straight to its own full size,
  // which is exactly its content height when the content fits on screen,
  // otherwise the full viewport with the content scrolling.
  const detents = useMemo<SheetDetent[]>(() => {
    if (resizable) return ['medium', 'large'];
    if (expand) return ['large'];
    // Until the content has been measured (a frame or two, while the sheet is
    // still sliding in), use a neutral mid height.
    if (contentHeight <= 0) return [SCREEN_HEIGHT * UNMEASURED_FRACTION];

    const fit = SHEET_TOP_PADDING + headerHeight + contentHeight + pinnedHeight;
    const fullViewport = SCREEN_HEIGHT - Math.max(insets.top, 0) - FULL_TOP_MARGIN;
    return fit < fullViewport ? [fit] : ['large'];
  }, [resizable, expand, headerHeight, contentHeight, pinnedHeight, insets.top]);

  // Reset measurements so the drawer re-fits on the next open. This runs from the
  // Modal's onDismiss (after the close animation has finished), not when `visible`
  // flips: resetting at the start of the close re-rendered the content and changed
  // the detents under a sheet that was mid-dismiss, which made the close stutter.
  const resetMeasurements = useCallback(() => {
    setHeaderHeight(0);
    setContentHeight(0);
    setPinnedHeight(0);
    setScrolled(false);
  }, []);

  // A swipe-down dismisses natively and only then reports onRequestClose, so the
  // sheet is already off screen here; onDismiss doesn't fire on that path.
  const handleSwipeClose = useCallback(() => {
    resetMeasurements();
    onClose();
  }, [resetMeasurements, onClose]);

  const scroller = (
    <ScrollView
      ref={scrollRef}
      showsVerticalScrollIndicator={false}
      bounces={false}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="never"
      onContentSizeChange={(_w, h) => setContentHeight(h)}
      onScroll={look === 'native' ? (e) => setScrolled(e.nativeEvent.contentOffset.y > 2) : undefined}
      scrollEventThrottle={look === 'native' ? 16 : undefined}
      style={pinnedFooter ? { flexShrink: 1 } : undefined}
      contentContainerStyle={{ paddingBottom: pinnedFooter ? 0 : insets.bottom }}
    >
      {children}
      {footer}
    </ScrollView>
  );

  const body = (
    <View
      style={[
        styles.nativeSheet,
        { backgroundColor: bodyColor, paddingTop: SHEET_TOP_PADDING },
      ]}
    >
      {header ? (
        <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>{header}</View>
      ) : null}
      {look === 'native' ? (
        <View style={styles.flex}>
          {scroller}
          {scrolled ? (
            // Content fades out under the header instead of being cut off.
            <LinearGradient
              pointerEvents="none"
              colors={[surface.solid, `${surface.solid}00`]}
              style={styles.headerFade}
            />
          ) : null}
        </View>
      ) : (
        scroller
      )}
      {pinnedFooter ? (
        <View onLayout={(e) => setPinnedHeight(e.nativeEvent.layout.height + insets.bottom)} style={{ paddingBottom: insets.bottom }}>
          {pinnedFooter}
        </View>
      ) : null}
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      // Let the swipe dismiss natively. Without this, React Native marks the sheet
      // modalInPresentation: a grabber drag springs back up, then JS closes it with a
      // second slide down (the "bounce").
      allowSwipeDismissal
      backdropColor={glass ? 'transparent' : undefined}
      onRequestClose={handleSwipeClose}
      onDismiss={resetMeasurements}
    >
      <SheetConfigurator detents={detents} grabberVisible transparentBackground={glass} />
      {hasTextInput ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────────────
// iOS < 27 and Android: the original gorhom bottom sheet
// ─────────────────────────────────────────────────────────────────

function GorhomDrawer({
  visible,
  onClose,
  maxHeight,
  header,
  children,
  footer,
  pinnedFooter,
  hasTextInput = false,
  sheetRef,
  stackBehavior,
  snapPoints,
  backgroundColor,
  scrollResetKey,
  look = 'classic',
}: BaseDrawerProps) {
  const { colors } = useZealTheme();
  const surface = useNativeSurface();
  const insets = useSafeAreaInsets();
  const topOffset = Math.max(insets.top, 0) + 32;
  const internalRef = useRef<BottomSheetModal>(null);
  const ref = sheetRef ?? internalRef;
  const dismissingRef = useRef(false);
  const [headerHeight, setHeaderHeight] = useState(0);
  const gorhomScrollRef = useRef<any>(null);
  useEffect(() => { gorhomScrollRef.current?.scrollTo?.({ y: 0, animated: false }); }, [scrollResetKey]);

  const maxContentSize = maxHeight ?? SCREEN_HEIGHT * 0.88;

  useEffect(() => {
    if (visible) {
      dismissingRef.current = false;
      ref.current?.present();
    } else {
      dismissingRef.current = true;
      ref.current?.dismiss();
    }
  }, [visible, ref]);

  const handleDismiss = useCallback(() => {
    if (!dismissingRef.current) {
      onClose();
    }
    dismissingRef.current = false;
  }, [onClose]);

  const renderBackdrop = useCallback(
    (props: any) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        opacity={0.6}
        pressBehavior="close"
      />
    ),
    [],
  );

  const keyboardProps = hasTextInput
    ? {
        // 'extend' keeps the sheet at full height when keyboard opens (used with snap points).
        // 'interactive' moves the sheet up with the keyboard (used for dynamic-sized drawers).
        keyboardBehavior: snapPoints ? 'extend' as const : 'interactive' as const,
        keyboardBlurBehavior: 'restore' as const,
        android_keyboardInputMode: 'adjustResize' as const,
      }
    : {};

  const sheetBgColor = look === 'native' ? surface.solid : backgroundColor ?? colors.card;
  const dynamicProps = snapPoints
    ? { snapPoints, enableDynamicSizing: false, topInset: topOffset }
    : { enableDynamicSizing: true, maxDynamicContentSize: maxContentSize, topInset: topOffset };

  return (
    <BottomSheetModal
      ref={ref}
      {...dynamicProps}
      onDismiss={handleDismiss}
      backdropComponent={renderBackdrop}
      backgroundStyle={[styles.sheetBg, { backgroundColor: sheetBgColor }]}
      handleIndicatorStyle={[styles.handle, { backgroundColor: colors.border }]}
      enablePanDownToClose
      enableOverDrag={false}
      stackBehavior={stackBehavior}
      {...keyboardProps}
    >
      {header ? (
        <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
          {header}
        </View>
      ) : null}
      <BottomSheetScrollView
        ref={gorhomScrollRef}
        showsVerticalScrollIndicator={false}
        bounces={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={header ? { paddingBottom: headerHeight } : undefined}
      >
        {children}
        {footer}
        {pinnedFooter}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

export { BaseDrawer };
export type { BaseDrawerProps };

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  nativeSheet: {
    flex: 1,
  },
  headerFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 24,
  },
  sheetBg: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
});
