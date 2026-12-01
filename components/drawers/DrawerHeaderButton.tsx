import React from 'react';
import { IS_IOS_27 } from '@/constants/platform';
import { useNativeUI } from '@/services/breakers';
import {
  GlassButton,
  isGlassButtonAvailable,
  type GlassButtonKind,
} from '@/modules/zeal-native-sheet/src';

interface DrawerHeaderButtonProps {
  /** Text label (Save, Apply, Done, Cancel). Omit for an icon-only button. */
  title?: string;
  /** SF Symbol for icon-only buttons, e.g. "xmark". */
  symbol?: string;
  /** primary = prominent glass in `tint`; secondary = regular glass. */
  kind?: GlassButtonKind;
  tint?: string;
  onPress: () => void;
  /** Dims the native glass button and ignores taps. */
  disabled?: boolean;
  testID?: string;
  /** The drawer's existing button, rendered below iOS 27 (and if the native view is missing). */
  children: React.ReactElement;
}

/** Diameter of icon-only header buttons (the close "X"). */
const ICON_DIAMETER = 34;

/**
 * A drawer header button. iOS 27+: the native glass UIButton. Otherwise:
 * `children`, the button the drawer already had, unchanged.
 */
export default function DrawerHeaderButton({
  title,
  symbol,
  kind = 'primary',
  tint,
  onPress,
  disabled,
  testID,
  children,
}: DrawerHeaderButtonProps) {
  const native27 = useNativeUI('controls');
  if (!native27 || !isGlassButtonAvailable) return children;

  const iconOnly = !title && !!symbol;
  return (
    <GlassButton
      title={title}
      symbol={symbol}
      kind={iconOnly ? 'secondary' : kind}
      tint={tint}
      size={iconOnly ? 'medium' : 'small'}
      diameter={iconOnly ? ICON_DIAMETER : undefined}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityLabel={title ?? (symbol === 'xmark' ? 'Close' : symbol)}
    />
  );
}
