import { StatusStripBackdrop } from '@/components/workout/WorkoutBackdrop';
import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ScreenStack,
  ScreenStackItem,
  ScreenStackHeaderRightView,
  ScreenStackHeaderCenterView,
} from 'react-native-screens';
import { NativeHeaderContext, NativeBarOffsetContext, NativeScreenRootContext } from '@/components/nativeHeaderContext';
import { useNavBarPhoto } from '@/components/useNavBarPhoto';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { IS_IOS_27 } from '@/constants/platform';
import { withAlpha } from '@/theme/color';
import { text } from '@/theme/type';

// Standard iOS navigation bar height (below the status bar), used until the
// real height is reported.
const DEFAULT_BAR_HEIGHT = 54;

// Space between the bar and the content below it, as the old in-content header had.
const BAR_CONTENT_GAP = 6;

// Where the system puts the leading bar button: its side margin (wider on large phones) and size.
const BAR_MARGIN = 16;
const BAR_MARGIN_WIDE = 20;
const WIDE_SCREEN = 414;
const BAR_BUTTON = 44;
const TITLE_GAP = 10;
// Room kept clear for the trailing controls.
const TITLE_RIGHT_ROOM = 150;

interface NativeHeaderScreenProps {
  inline?: boolean;
  /** Title shown in the navigation bar. */
  title: string;
  /** Tap handler for the profile avatar, a native bar button on the leading edge. */
  onAvatarPress?: () => void;
  /** Trailing custom items. Use native views here (React touch handling is unreliable in a bar item). */
  right?: React.ReactNode;
  /** Puts this text on the leading edge, right after the avatar, instead of centering `title`. */
  leftTitle?: string;
  /** Replaces the title with a custom view (e.g. a live timer). Same native-view caveat as `right`. */
  center?: React.ReactNode;
  /** The screen draws its own backdrop up under the bar, so the bar paints no band of its own. */
  transparentBar?: boolean;
  /** With transparentBar: no workout backdrop behind the bar (the screen draws its own, e.g. a map). */
  noBackdrop?: boolean;
  children: React.ReactNode;
}

/**
 * Gives a tab screen a real iOS navigation bar (UINavigationBar, Liquid Glass
 * bar items) on iOS 27+. Below iOS 27 it renders its children unchanged, and
 * the screen keeps drawing its own in-content header.
 *
 * The bar comes from a one-screen react-native-screens stack, so no routes
 * change. While it's active, TabHeader renders nothing (see
 * nativeHeaderContext) so the title isn't drawn twice.
 *
 * The avatar is a real UIBarButtonItem (an SF Symbol, or the user's photo),
 * not a React view hosted in the bar: touches on hosted React views were
 * dropped the first time after the bar rebuilt itself (e.g. when the user's
 * name loaded into the title).
 */
export default function NativeHeaderScreen({ inline, title, onAvatarPress, leftTitle, right, center, transparentBar, noBackdrop, children }: NativeHeaderScreenProps) {
  const { colors, look } = useZealTheme();
  // A picture theme's picture runs up behind the bar on every tab (ThemePicture draws it there).
  const picture = look.background.id === 'picture';
  const clearBar = transparentBar || picture;
  const { userPhotoUri } = useAppContext();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // The bar can't size or round a photo itself, so it gets a small round copy.
  const barPhoto = useNavBarPhoto(userPhotoUri, IS_IOS_27);
  const barPhotoUri = barPhoto.source?.uri;
  const [headerHeight, setHeaderHeight] = useState(0);
  const rootRef = useRef<View>(null);

  // Stable press handler + memoized items: a new array/closure every render makes the native
  // bar rebuild its items, and the avatar and title could vanish after a sheet closed.
  const avatarPressRef = useRef(onAvatarPress);
  avatarPressRef.current = onAvatarPress;
  const hasAvatar = !!onAvatarPress;
  const leftItems = useMemo(
    () =>
      hasAvatar
        ? [
            {
              type: 'button' as const,
              icon: barPhoto.source
                ? { type: 'imageSource' as const, imageSource: barPhoto.source }
                : { type: 'sfSymbol' as const, name: 'person.crop.circle' as const },
              onPress: () => avatarPressRef.current?.(),
              tintColor: colors.textSecondary,
              accessibilityLabel: 'Open profile',
            },
          ]
        : undefined,
    // barPhoto.source is a new object every render; its uri says when it really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasAvatar, barPhotoUri, colors.textSecondary],
  );

  if (inline || !IS_IOS_27) return <>{children}</>;

  // The bar is translucent, so content extends under it, and the screens'
  // own top safe-area handling only knows about the status bar. Pad by the
  // bar's own height (reported total minus the status bar) so content starts
  // just below it. Falls back to the standard bar height until measured.
  const barExtra = headerHeight > 0 ? Math.max(headerHeight - insets.top, 0) : DEFAULT_BAR_HEIGHT;

  return (
    <NativeHeaderContext.Provider value>
      <View style={styles.stack}>
      <ScreenStack style={styles.stack}>
        <ScreenStackItem
          screenId="zeal-tab-root"
          activityState={2}
          style={StyleSheet.absoluteFill}
          onHeaderHeightChange={(e) => setHeaderHeight(e.nativeEvent.headerHeight)}
          headerConfig={{
            // With a leading title, the centered one is blanked so it isn't drawn twice.
            title: leftTitle ? '' : title,
            titleColor: colors.text,
            titleFontSize: 17,
            titleFontWeight: '600',
            hideShadow: true,
            translucent: true,
            // Keep the theme's own background behind the bar (bar items stay glass).
            backgroundColor: clearBar ? withAlpha(colors.background, 0.004) : colors.background,
            headerLeftBarButtonItems: leftItems,
            // Keyed by title: when the title changes the bar rebuilds its items, and
            // remounting this gives it fresh native layout.
            children: right || center ? (
              <>
                {center ? (
                  <ScreenStackHeaderCenterView key={`center-${title}`}>{center}</ScreenStackHeaderCenterView>
                ) : null}
                {right ? (
                  <ScreenStackHeaderRightView key={`right-${title}`} hidesSharedBackground>{right}</ScreenStackHeaderRightView>
                ) : null}
              </>
            ) : undefined,
          }}
        >
          <View ref={rootRef} collapsable={false} style={[styles.content, { backgroundColor: colors.background, paddingTop: barExtra + BAR_CONTENT_GAP }]}>
            {transparentBar && !noBackdrop && !picture ? <StatusStripBackdrop /> : null}
            <NativeScreenRootContext.Provider value={rootRef}>
              <NativeBarOffsetContext.Provider value={barExtra + BAR_CONTENT_GAP}>{children}</NativeBarOffsetContext.Provider>
            </NativeScreenRootContext.Provider>
            {barPhoto.node}
          </View>
        </ScreenStackItem>
      </ScreenStack>
      {leftTitle ? (
        // Drawn over the bar rather than as a bar item: the system leaves a wide gap between items.
        <View
          pointerEvents="none"
          style={[styles.leftTitle, {
            top: insets.top,
            height: BAR_BUTTON,
            left: (width >= WIDE_SCREEN ? BAR_MARGIN_WIDE : BAR_MARGIN) + (hasAvatar ? BAR_BUTTON + TITLE_GAP : 0),
            right: TITLE_RIGHT_ROOM,
          }]}
        >
          <Text style={[text.tabTitle, { color: colors.text }]} numberOfLines={1} accessibilityRole="header">
            {leftTitle}
          </Text>
        </View>
      ) : null}
      </View>
    </NativeHeaderContext.Provider>
  );
}

const styles = StyleSheet.create({
  stack: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  leftTitle: {
    position: 'absolute',
    justifyContent: 'center',
  },
});
