import React from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { IS_IOS_27 } from '@/constants/platform';

/**
 * Text input for use inside drawers. On iOS 27+ drawers are native sheets, so
 * a plain TextInput is right (BottomSheetTextInput requires a gorhom sheet and
 * throws outside one). Below iOS 27 it stays the gorhom input.
 */
export default function SheetTextInput(props: TextInputProps) {
  return IS_IOS_27 ? <TextInput {...props} /> : <BottomSheetTextInput {...props} />;
}
