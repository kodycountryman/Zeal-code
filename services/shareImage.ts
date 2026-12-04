/**
 * Captures a rendered share card as a PNG and opens the system share sheet. PNG keeps transparency,
 * so the see-through stats overlay stays see-through.
 */
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Platform, type View } from 'react-native';

interface ShareOptions {
  /** The card to capture. Needs collapsable={false}. */
  viewRef: View | null;
  /** Output size in points. Omit to capture the view at its own size. */
  size?: { width: number; height: number };
  /** Wait before capturing (map tiles still painting). */
  settleMs?: number;
}

/** False when the card could not be captured or shared. */
export async function captureAndShare({ viewRef, size, settleMs = 0 }: ShareOptions): Promise<boolean> {
  if (!viewRef || Platform.OS === 'web') return false;
  if (settleMs > 0) await new Promise((r) => setTimeout(r, settleMs));
  try {
    const uri = await captureRef(viewRef, { format: 'png', quality: 1, result: 'tmpfile', ...size });
    if (!(await Sharing.isAvailableAsync())) return false;
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share' });
    return true;
  } catch (e) {
    __DEV__ && console.log('[Share] failed:', e);
    return false;
  }
}
