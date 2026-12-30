// SHARED UI: the still picture a picture theme stands on (theme/pictures.ts). One picture for Home, Workout and Run,
// and one for Focus whose light is drawn around the dial. Nothing moves, so there is nothing to stop for Reduce Motion.
import React from 'react';
import { StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { useNativeBarOffset } from '@/components/nativeHeaderContext';
import { useZealTheme } from '@/context/AppContext';
import { pictureFrame } from '@/services/themePicture';

const PICTURES: Record<string, { home: ImageSourcePropType; focus: ImageSourcePropType }> = {
  chapel: { home: require('@/assets/themes/chapel-home.jpg'), focus: require('@/assets/themes/chapel-focus.jpg') },
  vinyl: { home: require('@/assets/themes/vinyl-home.jpg'), focus: require('@/assets/themes/vinyl-focus.jpg') },
  shallows: { home: require('@/assets/themes/shallows-home.jpg'), focus: require('@/assets/themes/shallows-focus.jpg') },
  homestretch: { home: require('@/assets/themes/homestretch-home.jpg'), focus: require('@/assets/themes/homestretch-focus.jpg') },
  mended: { home: require('@/assets/themes/mended-home.jpg'), focus: require('@/assets/themes/mended-focus.jpg') },
  noon: { home: require('@/assets/themes/noon-home.jpg'), focus: require('@/assets/themes/noon-focus.jpg') },
};

interface Props {
  /** Focus mode's picture. */
  focus?: boolean;
  /** Where the middle of the dial is, from the top of the screen: the light is placed around it. */
  dialY?: number | null;
}

function ThemePicture({ focus = false, dialY }: Props) {
  const { width, height } = useWindowDimensions();
  // Reaches back up behind the native title bar, so it always sits on the screen itself, not on the page.
  const barOffset = useNativeBarOffset();
  const { packId } = useZealTheme().look;
  const art = packId ? PICTURES[packId] : undefined;
  if (!art) return null;
  const frame = pictureFrame(width, height, focus ? dialY : null);
  return (
    <View pointerEvents="none" style={[styles.clip, { top: focus ? 0 : -barOffset, width, height }]}>
      {/* expo-image keeps one decoded copy for every tab. */}
      <Image source={focus ? art.focus : art.home} style={[styles.picture, frame]} contentFit="fill" accessible={false} />
    </View>
  );
}

export default React.memo(ThemePicture);

const styles = StyleSheet.create({
  clip: { position: 'absolute', left: 0, overflow: 'hidden' },
  picture: { position: 'absolute' },
});
