import React from 'react';
import { useNativeUI } from '@/services/breakers';
import { useZealTheme } from '@/context/AppContext';
import { onFill } from '@/theme/packs';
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
  /** Diameter of an icon-only button (default 34). */
  diameter?: number;
  /** Fill an icon-only button with the tint (the confirm checkmark). */
  prominent?: boolean;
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
  diameter = ICON_DIAMETER,
  prominent = false,
  children,
}: DrawerHeaderButtonProps) {
  const native27 = useNativeUI('controls');
  const { look } = useZealTheme();
  if (!native27 || !isGlassButtonAvailable) return children;

  const iconOnly = !title && !!symbol;
  // The fallback button already says what it does; the glass one says the same.
  const spoken = (children.props as { accessibilityLabel?: string }).accessibilityLabel;
  return (
    <GlassButton
      title={title}
      symbol={symbol}
      kind={iconOnly && !prominent ? 'secondary' : kind}
      tint={tint}
      ink={onFill(look)}
      size={iconOnly ? 'medium' : 'small'}
      diameter={iconOnly ? diameter : undefined}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityLabel={title ?? spoken ?? (symbol === 'xmark' ? 'Close' : symbol === 'chevron.left' ? 'Back' : symbol === 'checkmark' ? 'Done' : symbol)}
    />
  );
}
