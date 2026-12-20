import React, { useEffect, useRef, useState } from 'react';
import { AppState, Dimensions, StyleSheet, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import receipts from '@/constants/exerciseVideos.json';

const videos: Record<string, string> = receipts;

interface Props {
  mediaUrl: string;
  visible: boolean;
  label: string;
  fit: 'cover' | 'contain';
  children: React.ReactNode;
  loading?: React.ReactNode;
}

// Keep the caller's original Image and its cache/error handling as the fallback.
export default function ExerciseVideo(props: Props) {
  const filename = props.mediaUrl.split(/[?#]/)[0].split('/exercise-gifs/')[1];
  const uri = filename && videos[filename];
  if (!uri) return props.children;
  if (!props.visible) return null;
  return <VideoSlot key={uri} {...props} uri={uri} />;
}

function VideoSlot({ uri, label, fit, children, loading }: Props & { uri: string }) {
  const slot = useRef<View>(null);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [inView, setInView] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);

  // The sheet stays mounted when its hero scrolls out of view.
  useEffect(() => {
    if (!active || failed) return;
    const timer = setInterval(() => {
      slot.current?.measureInWindow((x, y, width, height) => {
        const window = Dimensions.get('window');
        setInView(width > 0 && height > 0 && y + height > 0 && y < window.height &&
          x + width > 0 && x < window.width);
      });
    }, 500);
    return () => clearInterval(timer);
  }, [active, failed]);

  if (failed) return children;
  return (
    <View ref={slot} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {active && inView && (
        <Loop uri={uri} label={label} fit={fit} loading={loading} onFailure={setFailed} />
      )}
    </View>
  );
}

function Loop({ uri, label, fit, loading, onFailure }: Pick<Props, 'label' | 'fit' | 'loading'> & {
  uri: string;
  onFailure: (failed: boolean) => void;
}) {
  const [ready, setReady] = useState(false);
  const player = useVideoPlayer({ uri, useCaching: true }, video => {
    video.muted = true;
    video.loop = true;
    video.audioMixingMode = 'mixWithOthers';
    video.play();
  });

  useEffect(() => {
    const check = () => {
      if (player.status === 'error') onFailure(true);
    };
    const subscription = player.addListener('statusChange', check);
    check();
    // Also handle connections that stall without emitting a decoder error.
    let lastTime = player.currentTime;
    let lastProgress = Date.now();
    const timer = setInterval(() => {
      const time = player.currentTime;
      if (ready && time !== lastTime) lastProgress = Date.now();
      lastTime = time;
      if (Date.now() - lastProgress >= 10000) onFailure(true);
    }, 1000);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [player, ready, onFailure]);

  return (
    <>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit={fit}
        nativeControls={false}
        surfaceType="textureView"
        accessibilityLabel={label}
        accessible
        onFirstFrameRender={() => setReady(true)}
      />
      {!ready && loading}
    </>
  );
}
