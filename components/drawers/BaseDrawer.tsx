import React, { useRef, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetScrollView,
  type BottomSheetBackgroundProps,
} from '@gorhom/bottom-sheet';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { drawerNative, DEFAULT_DRAWER_LOOK, type DrawerLook } from '@/theme/drawer';
import { DrawerLookContext } from '@/components/drawers/drawerLook';
import { DrawerPickerContext, useDrawerPickerState } from '@/components/drawers/drawerPicker';
import PickerList from '@/components/drawers/PickerPage';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNativeUI } from '@/services/breakers';
import { LinearGradient } from 'expo-linear-gradient';
import { SheetConfigurator, type SheetDetent } from '@/modules/zeal-native-sheet/src';
import { radiusStep } from '@/theme/shape';
import SurfaceLayers from '@/components/ui/SurfaceLayers';
import { TourFrameContext } from '@/context/AppTourContext';
import { useOpenSheets } from '@/services/openSheets';

/** Emit (DeviceEventEmitter) to close drawers that stay open under a navigation (e.g. sign in/out). */
export const CLOSE_DRAWERS_EVENT = 'zeal:closeDrawers';

const SCREEN_HEIGHT = Dimensions.get('window').height;

// Native sheet sizing (iOS 27+).
const UNMEASURED_FRACTION = 0.6;
// Space between the system grabber and the drawer header.
const SHEET_TOP_PADDING = 18;
// Gap kept between the top of the screen safe area and a fully open sheet.
const FULL_TOP_MARGIN = 10;
// Fun Mode: iOS turns a sheet solid at its full height, so tall drawers rest this far short of it and stay glass.
const GLASS_TOP_MARGIN = 16;
// How far a floating header's fade runs below its buttons.
const OVERLAY_FADE_TAIL = 20;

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
  /** For a drawer with its own art (Advent): paints the whole sheet, in either look. */
  sheetColor?: string;
  /** iOS 27+: always open at the full-height detent (for content that changes height, e.g. forms with expanding rows). */
  expand?: boolean;
  /** Scrolls the content back to the top whenever this value changes (e.g. a tab switch). */
  scrollResetKey?: string | number;
  /** 'native' = the iOS 27 look (system sheet surface, Apple's sizes). Default: DEFAULT_DRAWER_LOOK. */
  look?: DrawerLook;
  /** iOS 27+: rests at half height or full, like Apple's own long sheets. */
  resizable?: boolean;
  /** With resizable: open at this share of the screen height (0-1) instead of the medium detent. */
  openFraction?: number;
  /**
   * Float the header (close and action buttons) over the content, which then starts at the
   * sheet's top edge. For drawers whose content opens with full-bleed artwork (the exercise demo).
   */
  overlayHeader?: boolean;
  /** With overlayHeader: past this scroll distance (the artwork's height), content fades out under the buttons. */
  overlayFadeAfter?: number;
}

/**
 * The sheet's own color for the native look. `glass` leaves it to the system (see-through
 * at partial height, solid when full), which only matches when the app's theme and the
 * phone's light/dark setting agree.
 */
function useNativeSurface() {
  const { isDark, look } = useZealTheme();
  const scheme = useColorScheme();
  // A theme pack paints its own sheet; System, Dark and Light keep the system glass when it matches.
  const plain = !look.drawer.custom;
  const glass = plain && (scheme === 'dark') === isDark;
  const solid = look.drawer.sheet;
  return { glass, solid, tallGlass: glass && look.drawer.allGlass };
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
  // Counted so first-time tours wait until no sheet covers the screen.
  useEffect(() => {
    if (!props.visible) return;
    useOpenSheets.getState().opened();
    return () => useOpenSheets.getState().closed();
  }, [props.visible]);
  return (
    <DrawerLookContext.Provider value={props.look ?? DEFAULT_DRAWER_LOOK}>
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
  sheetColor,
  expand = false,
  scrollResetKey,
  look = DEFAULT_DRAWER_LOOK,
  resizable = false,
  openFraction,
  overlayHeader = false,
  overlayFadeAfter,
}: BaseDrawerProps) {
  const { colors, look: themeLook } = useZealTheme();
  const surface = useNativeSurface();
  const [scrolled, setScrolled] = useState(false);
  const glass = look === 'native' && surface.glass && !sheetColor;
  const fadeColor = sheetColor ?? surface.solid;
  const bodyColor = sheetColor ?? (look === 'native'
    ? (surface.glass ? 'transparent' : surface.solid)
    : backgroundColor ?? colors.card);
  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [pinnedHeight, setPinnedHeight] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  // First-time tours measure parts of this sheet from its top; this gives them the sheet's place on screen.
  const sheetFrameRef = useRef<View>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); setScrolled(false); }, [scrollResetKey]);
  const picker = useDrawerPickerState();
  const { reset: resetPicker } = picker;
  const { width } = useWindowDimensions();
  const [pickerHeaderHeight, setPickerHeaderHeight] = useState(0);
  const [pickerContentHeight, setPickerContentHeight] = useState(0);

  // One sizing language for every drawer (callers' maxHeight / snapPoints no
  // longer apply on iOS 27+): a drawer opens straight to its own full size,
  // which is exactly its content height when the content fits on screen,
  // otherwise the full viewport with the content scrolling.
  const tallGlass = glass && surface.tallGlass;
  const detents = useMemo<SheetDetent[]>(() => {
    const full: SheetDetent = tallGlass ? SCREEN_HEIGHT - insets.top - insets.bottom - GLASS_TOP_MARGIN : 'large';
    if (resizable) return openFraction ? [Math.round(SCREEN_HEIGHT * openFraction), full] : ['medium', full];
    if (expand) return [full];
    // Until the content has been measured (a frame or two, while the sheet is
    // still sliding in), use a neutral mid height.
    if (contentHeight <= 0) return [SCREEN_HEIGHT * UNMEASURED_FRACTION];

    // A floating header sits over the content, so it adds no height of its own.
    const own = (overlayHeader ? 0 : SHEET_TOP_PADDING + headerHeight) + contentHeight + pinnedHeight;
    // A picker page with a longer list than the drawer makes the sheet taller while it's open.
    const fit = picker.isOpen
      ? Math.max(own, SHEET_TOP_PADDING + pickerHeaderHeight + pickerContentHeight + insets.bottom)
      : own;
    const fullViewport = SCREEN_HEIGHT - Math.max(insets.top, 0) - FULL_TOP_MARGIN;
    return fit < fullViewport ? [fit] : [full];
  }, [tallGlass, resizable, openFraction, expand, overlayHeader, headerHeight, contentHeight, pinnedHeight, insets.top, insets.bottom, picker.isOpen, pickerHeaderHeight, pickerContentHeight]);

  // Reset measurements so the drawer re-fits on the next open. This runs from the
  // Modal's onDismiss (after the close animation has finished), not when `visible`
  // flips: resetting at the start of the close re-rendered the content and changed
  // the detents under a sheet that was mid-dismiss, which made the close stutter.
  const resetMeasurements = useCallback(() => {
    setHeaderHeight(0);
    setContentHeight(0);
    setPinnedHeight(0);
    setScrolled(false);
    setPickerHeaderHeight(0);
    setPickerContentHeight(0);
    resetPicker();
  }, [resetPicker]);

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
      onScroll={look === 'native' ? (e) => {
        const y = e.nativeEvent.contentOffset.y;
        // A floating header only needs its fade once the artwork under it has scrolled away.
        setScrolled(overlayHeader ? overlayFadeAfter !== undefined && y > overlayFadeAfter : y > 2);
      } : undefined}
      scrollEventThrottle={look === 'native' ? 16 : undefined}
      style={pinnedFooter ? { flexShrink: 1 } : undefined}
      contentContainerStyle={{ paddingBottom: pinnedFooter ? 0 : insets.bottom }}
    >
      {children}
      {footer}
    </ScrollView>
  );

  const body = (
    <TourFrameContext.Provider value={sheetFrameRef}>
    <View
      ref={sheetFrameRef}
      collapsable={false}
      style={[
        styles.nativeSheet,
        { backgroundColor: bodyColor, paddingTop: overlayHeader ? 0 : SHEET_TOP_PADDING },
      ]}
    >
      <View style={styles.flex}>
        {/* The drawer itself. A picker page pushes it aside; it stays mounted so nothing is lost.
            Both slide the full width with no fade: fading a parent stops Apple's glass buttons drawing. */}
        <Animated.View
          style={[styles.flex, {
            transform: [{ translateX: picker.progress.interpolate({ inputRange: [0, 1], outputRange: [0, -width] }) }],
          }]}
          pointerEvents={picker.isOpen ? 'none' : 'auto'}
          accessibilityElementsHidden={picker.isOpen}
        >
          {header && !overlayHeader ? (
            <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>{header}</View>
          ) : null}
          {look === 'native' ? (
            <View style={styles.flex}>
              {scroller}
              {scrolled && !overlayHeader && tallGlass ? (
                // A solid fade would show as a dark band on glass: a hairline marks the edge instead.
                <View pointerEvents="none" style={[styles.headerLine, { backgroundColor: themeLook.drawer.divider }]} />
              ) : null}
              {scrolled && !overlayHeader && !tallGlass ? (
                // Content fades out under the header instead of being cut off.
                <LinearGradient
                  pointerEvents="none"
                  colors={[fadeColor, `${fadeColor}00`]}
                  style={styles.headerFade}
                />
              ) : null}
              {scrolled && overlayHeader ? (
                // Floating header over plain content: solid behind the buttons, fading out below them.
                <LinearGradient
                  pointerEvents="none"
                  colors={[fadeColor, fadeColor, `${fadeColor}00`]}
                  locations={[0, 0.6, 1]}
                  style={[styles.headerFade, { height: SHEET_TOP_PADDING + headerHeight + OVERLAY_FADE_TAIL }]}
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
          {header && overlayHeader ? (
            <View pointerEvents="box-none" onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)} style={[styles.overlayHeader, { top: SHEET_TOP_PADDING }]}>{header}</View>
          ) : null}
        </Animated.View>
        {picker.spec ? (
          <Animated.View
            style={[StyleSheet.absoluteFill, {
              transform: [{ translateX: picker.progress.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }],
            }]}
            pointerEvents={picker.isOpen ? 'auto' : 'none'}
          >
            <View onLayout={(e) => setPickerHeaderHeight(e.nativeEvent.layout.height)}>
              <DrawerHeader title={picker.spec.title} onBack={picker.close} onClose={picker.close} />
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentInsetAdjustmentBehavior="never"
              onContentSizeChange={(_w, h) => setPickerContentHeight(h)}
              contentContainerStyle={{ paddingBottom: insets.bottom }}
            >
              <PickerList spec={picker.spec} onPicked={picker.close} />
            </ScrollView>
          </Animated.View>
        ) : null}
      </View>
    </View>
    </TourFrameContext.Provider>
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
      <DrawerPickerContext.Provider value={picker.host}>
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
      </DrawerPickerContext.Provider>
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
  sheetColor,
  scrollResetKey,
  look = DEFAULT_DRAWER_LOOK,
  overlayHeader = false,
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
  // Same picker pages as the native sheet, swapped in without the slide.
  const picker = useDrawerPickerState();
  const { reset: resetPicker } = picker;
  const page = picker.isOpen ? picker.spec : null;

  const maxContentSize = maxHeight ?? SCREEN_HEIGHT * 0.88;

  useEffect(() => {
    if (visible) {
      dismissingRef.current = false;
      ref.current?.present();
    } else {
      dismissingRef.current = true;
      ref.current?.dismiss();
      resetPicker();
    }
  }, [visible, ref, resetPicker]);

  const handleDismiss = useCallback(() => {
    resetPicker();
    if (!dismissingRef.current) {
      onClose();
    }
    dismissingRef.current = false;
  }, [onClose, resetPicker]);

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

  const sheetBgColor = sheetColor ?? (look === 'native' ? surface.solid : backgroundColor ?? colors.card);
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
      backgroundComponent={FauxSheetBackground}
      handleIndicatorStyle={[styles.handle, { backgroundColor: colors.border }]}
      enablePanDownToClose
      enableOverDrag={false}
      stackBehavior={stackBehavior}
      {...keyboardProps}
    >
      <DrawerPickerContext.Provider value={picker.host}>
        {header && !(overlayHeader && !page) ? (
          <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
            {page ? <DrawerHeader title={page.title} onBack={picker.close} onClose={picker.close} /> : header}
          </View>
        ) : null}
        <BottomSheetScrollView
          ref={gorhomScrollRef}
          showsVerticalScrollIndicator={false}
          bounces={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={header ? { paddingBottom: headerHeight } : undefined}
        >
          <View style={page ? styles.hidden : undefined}>
            {children}
            {footer}
            {pinnedFooter}
          </View>
          {page ? <PickerList spec={page} onPicked={picker.close} /> : null}
        </BottomSheetScrollView>
        {header && overlayHeader && !page ? (
          <View pointerEvents="box-none" style={[styles.overlayHeader, { top: 0 }]}>{header}</View>
        ) : null}
      </DrawerPickerContext.Provider>
    </BottomSheetModal>
  );
}

/** Sheet surface for phones with no real glass: the solid sheet colour plus the soft top wash, rim and sheen (Phase 29). */
function FauxSheetBackground({ style }: BottomSheetBackgroundProps) {
  return (
    <View pointerEvents="none" style={[style, styles.fauxSheet]}>
      <SurfaceLayers kind="sheet" radius={radiusStep.r26} />
    </View>
  );
}

export { BaseDrawer };
export type { BaseDrawerProps };

const styles = StyleSheet.create({
  hidden: {
    display: 'none',
  },
  flex: {
    flex: 1,
  },
  nativeSheet: {
    flex: 1,
  },
  overlayHeader: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 2,
  },
  headerLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  headerFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 24,
  },
  fauxSheet: {
    overflow: 'hidden',
  },
  sheetBg: {
    borderTopLeftRadius: radiusStep.r26,
    borderTopRightRadius: radiusStep.r26,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: radiusStep.r2,
  },
});
