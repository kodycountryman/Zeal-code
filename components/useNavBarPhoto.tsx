import React, { useCallback, useRef, useState } from 'react';
import { Image, PixelRatio, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

/** Diameter, in points, of the profile photo in the navigation bar. */
export const NAV_AVATAR_SIZE = 34;

/**
 * A native bar button draws an image at its own size, square. This turns the profile photo into a
 * small round PNG for the bar: render it once off screen, clipped to a circle, and capture that.
 *
 * Returns the image source for the bar (null until it's ready) and the off-screen view, which the
 * caller must render.
 */
export function useNavBarPhoto(photoUri: string | null, enabled: boolean) {
  const ref = useRef<View>(null);
  const [round, setRound] = useState<{ from: string; uri: string } | null>(null);

  const capture = useCallback(async () => {
    if (!photoUri) return;
    try {
      const uri = await captureRef(ref, { format: 'png', result: 'tmpfile' });
      setRound({ from: photoUri, uri });
    } catch (e) {
      __DEV__ && console.warn('[useNavBarPhoto] capture failed:', e);
    }
  }, [photoUri]);

  const ready = !!photoUri && round?.from === photoUri;
  const source = ready
    ? { uri: round.uri, width: NAV_AVATAR_SIZE, height: NAV_AVATAR_SIZE, scale: PixelRatio.get() }
    : null;

  const node = enabled && photoUri && !ready ? (
    <View style={styles.offscreen} pointerEvents="none">
      <View ref={ref} collapsable={false} style={styles.circle}>
        {/* A frame's wait after load, so the picture is on screen before it's captured. */}
        <Image key={photoUri} source={{ uri: photoUri }} style={styles.image} fadeDuration={0} onLoad={() => setTimeout(() => void capture(), 50)} />
      </View>
    </View>
  ) : null;

  return { source, node };
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -2000, top: 0 },
  circle: { width: NAV_AVATAR_SIZE, height: NAV_AVATAR_SIZE, borderRadius: NAV_AVATAR_SIZE / 2, overflow: 'hidden' },
  image: { width: NAV_AVATAR_SIZE, height: NAV_AVATAR_SIZE },
});
