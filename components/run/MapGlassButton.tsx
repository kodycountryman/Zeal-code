import React from 'react';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';

/** A small round glass button over a map. iOS 27+: native glass; otherwise the `children` fallback. */
export default function MapGlassButton({
  symbol, onPress, testID, children, diameter = 34,
}: {
  symbol: string;
  onPress: () => void;
  testID?: string;
  label?: string;
  diameter?: number;
  children: React.ReactElement;
}) {
  return (
    <DrawerHeaderButton symbol={symbol} onPress={onPress} testID={testID} diameter={diameter}>
      {children}
    </DrawerHeaderButton>
  );
}
