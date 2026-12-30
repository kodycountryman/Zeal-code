import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { actionFill } from '@/theme/packs';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { IS_IOS_27 } from '@/constants/platform';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { FONT, IOS_TEXT, TYPE_SIZE } from '@/theme/type';
import { drawerNative } from '@/theme/drawer';
import { useDrawerLook } from '@/components/drawers/drawerLook';
import { grey } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radiusStep } from '@/theme/shape';

interface DrawerHeaderProps {
  title: string;
  /**
   * Provide to show a back chevron (left side) instead of X.
   * This is the canonical signal that the drawer is a nested child.
   */
  onBack?: () => void;
  /**
   * Provide to show an X close button (left side).
   * Only shown when onBack is NOT provided.
   */
  onClose?: () => void;
  /** Optional right-side slot (Done / Save / Apply button, etc.) */
  rightContent?: React.ReactNode;
  /** Native look only: a round accent checkmark on the right. */
  onDone?: () => void;
  /** Dims the checkmark while there is nothing to save. */
  doneDisabled?: boolean;
  doneTestID?: string;
  /** For a drawer with its own sheet color. */
  titleColor?: string;
}

/**
 * Standardized drawer header.
 *
 * Layout:
 *   [ ← back | ✕ close ]   Title (centered)   [ rightContent ]
 *
 * When onBack is provided, the whole header area also handles a
 * rightward horizontal swipe gesture as a back trigger.
 */
export default function DrawerHeader({ title, onBack, onClose, rightContent, onDone, doneDisabled, doneTestID = 'drawer-done', titleColor }: DrawerHeaderProps) {
  const { colors, accent, look } = useZealTheme();
  // The iOS 27 look: bigger round glass buttons, inset like Apple's sheets.
  const native = useDrawerLook() === 'native';
  const buttonSize = native ? drawerNative.headerButton : undefined;
  // Equal side widths keep the title centered.
  const sideStyle = native ? (rightContent ? styles.sideWide : styles.sideNative) : null;

  // Horizontal swipe-right gesture for back navigation (only active for nested drawers).
  const swipeBack = onBack
    ? Gesture.Pan()
        .activeOffsetX([20, Infinity])
        .failOffsetY([-8, 8])
        .onEnd((e) => {
          if (e.velocityX > 300 || e.translationX > 60) {
            runOnJS(onBack)();
          }
        })
    : null;

  const header = (
    <View style={[styles.header, native && styles.headerNative]}>
      {/* Left control */}
      {onBack && native ? (
        <View style={[styles.leftBtn, sideStyle]}>
          <DrawerHeaderButton symbol="chevron.left" diameter={buttonSize} onPress={onBack} testID="drawer-back">
            <TouchableOpacity onPress={onBack} activeOpacity={0.7} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <PlatformIcon name="chevron-left" size={24} color={colors.text} strokeWidth={2.2} />
            </TouchableOpacity>
          </DrawerHeaderButton>
        </View>
      ) : onBack ? (
        <TouchableOpacity
          style={styles.leftBtn}
          onPress={onBack}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <PlatformIcon name="chevron-left" size={24} color={colors.text} strokeWidth={2.2} />
        </TouchableOpacity>
      ) : onClose ? (
        <View style={[styles.leftBtn, sideStyle]}>
          <DrawerHeaderButton symbol="xmark" diameter={buttonSize} onPress={onClose} testID="drawer-close">
            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <View style={[styles.circleBtn, { backgroundColor: grey(0.15) }]}>
                <PlatformIcon name="x" size={16} color={swatch.gray500} strokeWidth={2.5} />
              </View>
            </TouchableOpacity>
          </DrawerHeaderButton>
        </View>
      ) : (
        <View style={[styles.leftBtn, sideStyle]} />
      )}

      {/* Title */}
      <Text
        style={[styles.title, IS_IOS_27 && styles.titleIOS, native && styles.titleSystem, { color: titleColor ?? colors.text }]}
        numberOfLines={1}
        accessibilityRole="header"
      >
        {title}
      </Text>

      {/* Right slot */}
      <View style={[styles.rightSlot, sideStyle]}>
        {rightContent ?? (native && onDone ? (
          <DrawerHeaderButton symbol="checkmark" prominent tint={actionFill(look, accent)} diameter={buttonSize} onPress={onDone} disabled={doneDisabled} testID={doneTestID}>
            <TouchableOpacity
              onPress={onDone}
              disabled={doneDisabled}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={doneDisabled ? styles.disabled : null}
              testID={doneTestID}
              accessibilityRole="button"
              accessibilityLabel="Done"
            >
              <PlatformIcon name="check" size={22} color={accent} strokeWidth={2.6} />
            </TouchableOpacity>
          </DrawerHeaderButton>
        ) : null)}
      </View>
    </View>
  );

  if (swipeBack) {
    return <GestureDetector gesture={swipeBack}>{header}</GestureDetector>;
  }
  return header;
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  headerNative: {
    paddingHorizontal: drawerNative.gutter,
    paddingTop: 2,
  },
  disabled: { opacity: 0.35 },
  sideNative: { width: drawerNative.headerButton },
  sideWide: { width: 80 },
  leftBtn: {
    width: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  circleBtn: {
    width: 32,
    height: 32,
    borderRadius: radiusStep.r16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: TYPE_SIZE.lead,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  // iOS 27+: the system navigation-title style (headline: 17pt semibold).
  titleIOS: {
    ...IOS_TEXT.headline,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  // The native look uses the system font for the title, like Apple's sheets.
  titleSystem: { fontFamily: undefined, fontWeight: '600' },
  rightSlot: {
    width: 80,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
