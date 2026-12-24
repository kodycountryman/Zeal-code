// Full-screen share viewer used by every Share button (runs, workouts, medals): swipe between the
// card styles, then share the one on screen. What you see is what gets exported.
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions,
  type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import { captureAndShare } from '@/services/shareImage';
import { notice } from '@/services/confirm';
import { haptic } from '@/theme/motion';
import { BLACK, WHITE, black, white } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { GUTTER, TOUCH_MIN, circle, radius, space } from '@/theme/shape';
import { text } from '@/theme/type';
import { CARD_H, CARD_W } from '@/components/share/shareParts';

export interface SharePage {
  key: string;
  /** Name under the card ("Map", "Overlay"). */
  label: string;
  /** See-through card: captured at its own size, previewed over a checkerboard. */
  transparent?: boolean;
  /** Needs the user's own photo before it can be shared. */
  needsPhoto?: boolean;
  /** Wait before capture (map tiles). */
  settleMs?: number;
  render: (photoUri: string | null) => React.ReactNode;
  /** A page that plays instead of being a picture: its button opens a sheet that makes the video. Only drawn while on screen. */
  video?: { label: string; sheet: (visible: boolean, onClose: () => void) => React.ReactNode };
}

interface Props {
  visible: boolean;
  onClose: () => void;
  pages: SharePage[];
  /** Shared as plain text if the image cannot be made. */
  fallbackText?: string;
}

const CHROME_H = 190;
const CHECK = 20;

export default function ShareViewer({ visible, onClose, pages, fallbackText }: Props) {
  if (!visible) return null;
  return (
    <Modal visible animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Viewer onClose={onClose} pages={pages} fallbackText={fallbackText} />
    </Modal>
  );
}

function Viewer({ onClose, pages, fallbackText }: Omit<Props, 'visible'>) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const refs = useRef<Record<string, View | null>>({});

  const scale = Math.min((width - space[6] * 2) / CARD_W, (height - insets.top - insets.bottom - CHROME_H) / CARD_H);
  const page = pages[Math.min(index, pages.length - 1)];
  const wantsPhoto = !!page?.needsPhoto && !photoUri;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    if (next !== index && next >= 0 && next < pages.length) setIndex(next);
  };

  const pickPhoto = useCallback(async () => {
    // The system photo picker needs no permission prompt.
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
  }, []);

  const takePhoto = useCallback(async () => {
    haptic.light();
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      void notice('Camera is off', 'Allow camera access for Zeal+ in Settings, or choose a photo instead.');
      return;
    }
    try {
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
      if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
    } catch {
      // No camera on this device (the iOS simulator).
      void notice('Camera unavailable', 'Choose a photo instead.');
    }
  }, []);

  const share = async () => {
    if (busy || !page) return;
    haptic.medium();
    setBusy(true);
    const ok = await captureAndShare({
      viewRef: refs.current[page.key],
      size: page.transparent ? undefined : { width: CARD_W, height: CARD_H },
      settleMs: page.settleMs,
    });
    setBusy(false);
    if (ok) return;
    if (fallbackText) Share.share({ message: fallbackText }).catch(() => {});
    else void notice('Share unavailable', 'Could not make the image. Please try again.');
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + space[2] }]} testID="share-viewer">
      <View style={styles.header}>
        <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close" testID="share-close">
          <PlatformIcon name="x" size={space[5]} color={WHITE} />
        </Pressable>
        <Text style={styles.title}>{page?.label}</Text>
        <View style={styles.close_spacer} />
      </View>

      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} style={styles.pager}>
        {pages.map((p) => (
          <View key={p.key} style={[styles.page, { width }]}>
            <View style={[styles.frame, { width: CARD_W * scale, height: CARD_H * scale }]}>
              <View style={[styles.canvas, { transform: [{ scale }] }]}>
                {p.transparent ? <Checkerboard /> : null}
                <View ref={(v) => { refs.current[p.key] = v; }} collapsable={false}>
                  {p.video && p.key !== page?.key ? <View style={styles.rest} /> : p.render(photoUri)}
                </View>
              </View>
              {/* Floats over the card; outside the captured view, so it is never in the image. */}
              {p.needsPhoto ? (
                <Pressable
                  onPress={takePhoto}
                  style={[styles.camera, photoUri ? styles.cameraCorner : styles.cameraCentre]}
                  accessibilityRole="button"
                  accessibilityLabel={photoUri ? 'Retake photo' : 'Take a photo'}
                  testID="share-camera"
                >
                  <PlatformIcon name="camera" size={space[6]} color={WHITE} />
                </Pressable>
              ) : null}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.dots}>
        {pages.length > 1 ? pages.map((p, i) => <View key={p.key} style={[styles.dot, i === index && styles.dotOn]} />) : null}
      </View>

      <View style={styles.actions}>
        {page?.needsPhoto && photoUri ? (
          <Pressable onPress={pickPhoto} style={styles.change} accessibilityRole="button">
            <Text style={styles.changeText}>Change photo</Text>
          </Pressable>
        ) : null}
        <View style={styles.main}>
          <Button
            label={page?.video ? page.video.label : wantsPhoto ? 'Choose Photo' : 'Share'}
            icon={page?.video ? 'play' : 'image'}
            size="lg"
            fullWidth
            onPress={page?.video ? () => setVideoOpen(true) : wantsPhoto ? pickPhoto : share}
            testID="share-go"
          />
        </View>
        {busy ? <ActivityIndicator color={WHITE} /> : null}
      </View>
      {page?.video?.sheet(videoOpen, () => setVideoOpen(false))}
    </View>
  );
}

/** Shows that a card is see-through. Drawn behind the captured view, never part of the image. */
function Checkerboard() {
  const cols = CARD_W / CHECK;
  const rows = CARD_H / CHECK;
  return (
    <View style={[StyleSheet.absoluteFill, styles.board]} pointerEvents="none">
      {Array.from({ length: cols * rows }, (_, i) => (
        <View key={i} style={[styles.check, (Math.floor(i / cols) + (i % cols)) % 2 === 0 && styles.checkAlt]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BLACK },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: GUTTER, minHeight: TOUCH_MIN + space[2] },
  close: { ...circle(TOUCH_MIN), alignItems: 'center', justifyContent: 'center', backgroundColor: white(0.12) },
  close_spacer: { width: TOUCH_MIN },
  title: { ...text.headline, color: WHITE },
  pager: { flex: 1 },
  page: { alignItems: 'center', justifyContent: 'center' },
  frame: { borderRadius: radius.group, borderCurve: 'continuous', overflow: 'hidden' },
  // Laid out at full design size, then shrunk to fit; the capture ignores the shrink.
  canvas: { width: CARD_W, height: CARD_H, transformOrigin: 'top left', alignItems: 'center', justifyContent: 'center' },
  rest: { width: CARD_W, height: CARD_H, backgroundColor: BLACK },
  camera: { position: 'absolute', ...circle(TOUCH_MIN + space[3]), alignItems: 'center', justifyContent: 'center', backgroundColor: black(0.5), borderWidth: StyleSheet.hairlineWidth, borderColor: white(0.35) },
  cameraCentre: { alignSelf: 'center', top: '34%' },
  cameraCorner: { right: space[3], top: space[3] },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[2], height: space[6], alignItems: 'center' },
  dot: { ...circle(space[2] - 1), backgroundColor: white(0.28) },
  dotOn: { backgroundColor: WHITE },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: GUTTER },
  main: { flex: 1 },
  change: { minHeight: TOUCH_MIN, justifyContent: 'center', paddingHorizontal: space[2] },
  changeText: { ...text.body, color: WHITE },
  board: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: swatch.gray750 },
  check: { width: CHECK, height: CHECK },
  checkAlt: { backgroundColor: swatch.gray650 },
});
