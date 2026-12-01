import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ScreenStack,
  ScreenStackItem,
  ScreenStackHeaderRightView,
  ScreenStackHeaderCenterView,
} from 'react-native-screens';
import { NativeHeaderContext } from '@/components/nativeHeaderContext';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { IS_IOS_27 } from '@/constants/platform';

// Standard iOS navigation bar height (below the status bar), used until the
// real height is reported.
const DEFAULT_BAR_HEIGHT = 54;

// Space between the bar and the content below it, as the old in-content header had.
const BAR_CONTENT_GAP = 6;

interface NativeHeaderScreenProps {
  /** Title shown in the navigation bar. */
  title: string;
  /** Tap handler for the profile avatar, a native bar button on the leading edge. */
  onAvatarPress?: () => void;
  /** Trailing custom items. Use native views here (React touch handling is unreliable in a bar item). */
  right?: React.ReactNode;
  /** Pins this text on the leading edge, beside the avatar, instead of centering `title`. */
  leftTitle?: string;
  /** Replaces the title with a custom view (e.g. a live timer). Same native-view caveat as `right`. */
  center?: React.ReactNode;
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
export default function NativeHeaderScreen({ title, onAvatarPress, leftTitle, right, center, children }: NativeHeaderScreenProps) {
  const { colors } = useZealTheme();
  const { userPhotoUri } = useAppContext();
  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);

  // Stable press handler + memoized items: a new array/closure every render makes the native
  // bar rebuild its items, and the avatar and title could vanish after a sheet closed.
  const avatarPressRef = useRef(onAvatarPress);
  avatarPressRef.current = onAvatarPress;
  const hasAvatar = !!onAvatarPress;
  const leftItems = useMemo(
    () =>
      hasAvatar
        ? [
            ...(leftTitle
              ? [
                  {
                    type: 'button' as const,
                    title: leftTitle,
                    onPress: () => {},
                    titleStyle: { fontSize: 20, fontWeight: '800' as const, color: colors.text },
                    tintColor: colors.text,
                    hidesSharedBackground: true,
                    accessibilityLabel: leftTitle,
                  },
                ]
              : []),
            {
              type: 'button' as const,
              icon: userPhotoUri
                ? { type: 'imageSource' as const, imageSource: { uri: userPhotoUri } }
                : { type: 'sfSymbol' as const, name: 'person.crop.circle' as const },
              onPress: () => avatarPressRef.current?.(),
              tintColor: colors.textSecondary,
              accessibilityLabel: 'Open profile',
            },
          ]
        : undefined,
    [hasAvatar, leftTitle, userPhotoUri, colors.text, colors.textSecondary],
  );

  if (!IS_IOS_27) return <>{children}</>;

  // The bar is translucent, so content extends under it, and the screens'
  // own top safe-area handling only knows about the status bar. Pad by the
  // bar's own height (reported total minus the status bar) so content starts
  // just below it. Falls back to the standard bar height until measured.
  const barExtra = headerHeight > 0 ? Math.max(headerHeight - insets.top, 0) : DEFAULT_BAR_HEIGHT;

  return (
    <NativeHeaderContext.Provider value>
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
            backgroundColor: colors.background,
            // The bar lays leading items out last-to-first, so the avatar goes last to sit
            // at the far left with the title right after it.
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
          <View style={[styles.content, { backgroundColor: colors.background, paddingTop: barExtra + BAR_CONTENT_GAP }]}>
            {children}
          </View>
        </ScreenStackItem>
      </ScreenStack>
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
});
