import { Platform } from 'react-native';

/**
 * True on iOS 27 and later. Gates the native iOS treatment (native tab bar,
 * navigation bars, sheets, SF Pro text, Liquid Glass) so older iOS versions
 * keep the app's existing custom appearance unchanged.
 *
 * `Platform.Version` is a string such as "27.2" on iOS. The OS version can't
 * change while the app runs, so this is resolved once at module load.
 */
export const IS_IOS_27 =
  Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 27;

/**
 * Card style toggle. `true`: on iOS 27+ cards become dark-tinted Liquid Glass
 * with no border. `false`: the original card design (blur + hairline border).
 * Only the cards are affected; the tab bar, "+", avatar and Train/Run control
 * are always native.
 */
export const LIQUID_GLASS_CARDS = true;
