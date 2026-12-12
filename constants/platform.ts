import { Platform } from 'react-native';

/**
 * True on iOS 27 and later. Gates the native iOS treatment (native tab bar,
 * navigation bars, sheets, SF Pro text, Liquid Glass) so older iOS versions
 * keep the app's existing custom appearance unchanged.
 *
 * `Platform.Version` is a string such as "27.2" on iOS. The OS version can't
 * change while the app runs, so this is resolved once at module load.
 */
/**
 * Dev only: start Metro with `EXPO_PUBLIC_FORCE_OLDER_LOOK=1` to see the pre-iOS 27 / Android look on an
 * iOS 27 phone or simulator (the only runtime we can install). Always false in release builds.
 */
export const FORCE_OLDER_LOOK = __DEV__ && process.env.EXPO_PUBLIC_FORCE_OLDER_LOOK === '1';

export const IS_IOS_27 =
  !FORCE_OLDER_LOOK && Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 27;

/**
 * Card style toggle. `true`: on iOS 27+ cards become dark-tinted Liquid Glass
 * with no border. `false`: the original card design (blur + hairline border).
 * Only the cards are affected; the tab bar, "+", avatar and Train/Run control
 * are always native.
 */
export const LIQUID_GLASS_CARDS = true;

/**
 * The lighter look: solid cards and menus with no live blur. Every phone below iOS 27 (and
 * Android) gets it, because a blur behind every card is what makes older phones stutter.
 * Colours and layout stay the same; only iOS 27 keeps the glass.
 */
export const LIGHT_LOOK = !IS_IOS_27;
