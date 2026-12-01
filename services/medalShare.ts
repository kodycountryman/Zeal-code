import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Platform, type View } from 'react-native';

/** Capture a rendered card (laid out at 360x480) as a 1080x1440 PNG and open the share sheet. False if it could not. */
export async function captureAndShareCard(viewRef: React.RefObject<View | null>, filename: string, dialogTitle = 'Share'): Promise<boolean> {
  if (!viewRef.current || Platform.OS === 'web') return false;
  try {
    const uri = await captureRef(viewRef, { format: 'png', quality: 1, result: 'tmpfile', fileName: filename, width: 360, height: 480 });
    if (!(await Sharing.isAvailableAsync())) return false;
    await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle, UTI: 'public.png' });
    return true;
  } catch (e) {
    __DEV__ && console.log('[MedalShare] failed:', e);
    return false;
  }
}
