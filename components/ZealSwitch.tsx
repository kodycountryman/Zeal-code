import React from 'react';
import { Switch, type SwitchProps } from 'react-native';
import { IS_IOS_27 } from '@/constants/platform';
import { useNativeUI } from '@/services/breakers';
import { BRAND_ORANGE } from '@/theme/color';

// The "on" color of switches: the brand orange (tint), like a tinted iOS control.
const ON_TINT = BRAND_ORANGE;

/**
 * The system switch (UISwitch). On iOS 27+ it's drawn exactly as the system
 * draws it, apart from the brand-orange "on" tint: the per-screen track and
 * thumb color overrides are ignored. Below iOS 27 and on Android it behaves
 * as before, honoring those props.
 */
export default function ZealSwitch(props: SwitchProps) {
  const native27 = useNativeUI('controls');
  if (native27) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { trackColor, thumbColor, ios_backgroundColor, ...rest } = props;
    return <Switch {...rest} trackColor={{ true: ON_TINT }} />;
  }
  return <Switch {...props} />;
}
