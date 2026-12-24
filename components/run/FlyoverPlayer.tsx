// The Flyover: a run played back as a trail of light over a dark satellite world. This file holds the way in
// from the run map, the full-screen player, and the page at the front of the share screen. What it shows comes
// from services/flyover.ts; the drawing is native (modules/zeal-flyover).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlatformIcon } from '@/components/PlatformIcon';
import FlyoverVideoDrawer from '@/components/run/FlyoverVideoDrawer';
import { flyoverRecord, flyoverScript } from '@/components/run/flyoverScript';
import type { SharePage } from '@/components/share/ShareViewer';
import { CARD_H, CARD_PAD_BOTTOM, CARD_PAD_TOP, CARD_W } from '@/components/share/shareParts';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { FlyoverView, type FlyoverViewHandle } from '@/modules/zeal-flyover/src';
import { canFlyover } from '@/services/flyover';
import { BLACK, WHITE, black, white } from '@/theme/color';
import { haptic } from '@/theme/motion';
import { GUTTER, TOUCH_MIN, circle, radius, space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';
import type { RunLog, RunPR } from '@/types/run';

const LIVE_SECONDS = 30;
const PREVIEW_SECONDS = 15;

/** The button on a run's map. Nothing where the run has no route or the build has no flyover. */
export function FlyoverButton({ log }: { log: RunLog }) {
  const { colors } = useZealTheme();
  const [open, setOpen] = useState(false);
  if (!FlyoverView || !canFlyover(log)) return null;
  return (
    <>
      <Pressable
        onPress={() => { haptic.light(); setOpen(true); }}
        hitSlop={space[2]}
        style={({ pressed }) => [styles.button, { backgroundColor: colors.card, borderColor: colors.border }, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel="Play flyover"
        testID="run-flyover"
      >
        <PlatformIcon name="play" size={14} color={colors.text} />
        <Text style={[text.footnote, styles.buttonText, { color: colors.text }]}>Flyover</Text>
      </Pressable>
      <Modal visible={open} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setOpen(false)}>
        {open ? <Player log={log} onClose={() => setOpen(false)} /> : null}
      </Modal>
    </>
  );
}

function Player({ log, onClose }: { log: RunLog; onClose: () => void }) {
  const run = useRun();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const view = useRef<FlyoverViewHandle>(null);
  const track = useRef<View>(null);
  const box = useRef({ x: 0, width: 1 });
  const record = flyoverRecord(log, run?.runPRs ?? []);
  const script = useMemo(() => flyoverScript(log, record), [log, record]);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [playing, setPlaying] = useState(!reduceMotion);
  const [ended, setEnded] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Someone who asked for less motion starts on the still, finished route.
    if (ready && reduceMotion) { void view.current?.seek(1); setProgress(1); setEnded(true); }
  }, [ready, reduceMotion]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') setPlaying(false); });
    return () => sub.remove();
  }, []);

  const toggle = () => {
    haptic.light();
    if (ended) {
      void view.current?.seek(0);
      setProgress(0);
      setEnded(false);
      setPlaying(true);
    } else setPlaying((p) => !p);
  };
  const seek = (value: number) => {
    const v = Math.min(1, Math.max(0, value));
    setProgress(v);
    setEnded(v >= 1);
    void view.current?.seek(v);
  };
  const seekTo = (pageX: number) => seek((pageX - box.current.x) / box.current.width);

  if (!FlyoverView || !script) return null;
  const bar = insets.bottom + space[3];
  const icon = ended ? 'rotate-ccw' : playing ? 'pause' : 'play';
  const label = ended ? 'Play again' : playing ? 'Pause' : 'Play';

  return (
    <View style={styles.root} testID="flyover">
      <FlyoverView
        ref={view}
        style={StyleSheet.absoluteFill}
        script={script}
        length={LIVE_SECONDS}
        playing={playing && !dragging && !saving}
        haptics
        topInset={insets.top + TOUCH_MIN + space[6]}
        bottomInset={bar + TOUCH_MIN + space[5]}
        onReady={(e) => { setReady(true); setOffline(!e.nativeEvent.imagery); }}
        onProgress={(e) => { if (!dragging) setProgress(e.nativeEvent.progress); }}
        onFinish={() => setEnded(true)}
      />
      <Pressable style={StyleSheet.absoluteFill} onPress={ready ? toggle : undefined} accessible={false} />

      {!ready ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color={WHITE} />
          <Text style={[text.subhead, styles.dim]}>Lighting up your route</Text>
        </View>
      ) : null}

      <View style={[styles.top, { top: insets.top + space[2] }]} pointerEvents="box-none">
        <Pressable onPress={onClose} style={styles.round} accessibilityRole="button" accessibilityLabel="Close" testID="flyover-close">
          <PlatformIcon name="x" size={space[5]} color={WHITE} />
        </Pressable>
        {offline ? <Text style={[text.footnote, styles.dim]}>No connection, so no satellite view</Text> : null}
      </View>

      {ready ? (
        <View style={[styles.controls, { bottom: bar }]}>
          <Pressable onPress={toggle} style={styles.round} accessibilityRole="button" accessibilityLabel={label} testID="flyover-play">
            <PlatformIcon name={icon} size={space[5]} color={WHITE} />
          </Pressable>
          <View
            ref={track}
            style={styles.scrub}
            onLayout={() => track.current?.measureInWindow((x, _y, width) => { box.current = { x, width: Math.max(1, width) }; })}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => { setDragging(true); seekTo(e.nativeEvent.pageX); }}
            onResponderMove={(e) => seekTo(e.nativeEvent.pageX)}
            onResponderRelease={() => setDragging(false)}
            onResponderTerminate={() => setDragging(false)}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Position"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => seek(progress + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))}
            testID="flyover-scrub"
          >
            <View style={styles.track} pointerEvents="none"><View style={[styles.fill, { width: `${progress * 100}%` }]} /></View>
          </View>
          <Pressable onPress={() => { haptic.light(); setSaving(true); }} style={styles.round} accessibilityRole="button" accessibilityLabel="Share as video" testID="flyover-share">
            <PlatformIcon name="share" size={space[5]} color={WHITE} />
          </Pressable>
        </View>
      ) : null}
      <FlyoverVideoDrawer visible={saving} onClose={() => setSaving(false)} log={log} record={record} />
    </View>
  );
}

/** The first page of the share screen: the flyover playing in a card. Its button makes the video. */
export function flyoverSharePages(log: RunLog, prs: RunPR[]): SharePage[] {
  if (!FlyoverView || !canFlyover(log)) return [];
  const record = flyoverRecord(log, prs);
  return [{
    key: 'flyover',
    label: 'Flyover',
    render: () => <SharePreview log={log} record={record} />,
    video: { label: 'Make Video', sheet: (visible, onClose) => <FlyoverVideoDrawer visible={visible} onClose={onClose} log={log} record={record} /> },
  }];
}

function SharePreview({ log, record }: { log: RunLog; record: string | null }) {
  // The same thing people will get: the ends are hidden here too whenever they can be.
  const script = useMemo(() => flyoverScript(log, record, true) ?? flyoverScript(log, record), [log, record]);
  const reduceMotion = useReducedMotion();
  const view = useRef<FlyoverViewHandle>(null);
  const [ready, setReady] = useState(false);
  if (!FlyoverView || !script) return null;
  return (
    <View style={styles.preview}>
      <FlyoverView
        ref={view}
        style={StyleSheet.absoluteFill}
        script={script}
        length={PREVIEW_SECONDS}
        playing={!reduceMotion}
        loops
        topInset={CARD_PAD_TOP}
        bottomInset={CARD_PAD_BOTTOM}
        onReady={() => { setReady(true); if (reduceMotion) void view.current?.seek(1); }}
      />
      {!ready ? <View style={styles.loading} pointerEvents="none"><ActivityIndicator color={WHITE} /></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BLACK },
  // Bottom right of the map: Apple's credit sits bottom left, the full-screen button top right.
  button: { position: 'absolute', right: space[2], bottom: space[2], flexDirection: 'row', alignItems: 'center', gap: space[1] + 2, height: 34, paddingHorizontal: space[3], borderRadius: radius.pill, borderWidth: 1 },
  buttonText: { ...FONT.semibold },
  pressed: { opacity: 0.7 },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: space[3] },
  dim: { color: white(0.7) },
  top: { position: 'absolute', left: GUTTER, right: GUTTER, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  round: { ...circle(TOUCH_MIN), alignItems: 'center', justifyContent: 'center', backgroundColor: black(0.45), borderWidth: StyleSheet.hairlineWidth, borderColor: white(0.2) },
  controls: { position: 'absolute', left: GUTTER, right: GUTTER, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  scrub: { flex: 1, height: TOUCH_MIN, justifyContent: 'center' },
  track: { height: space[1], borderRadius: radius.pill, backgroundColor: white(0.28), overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: WHITE },
  preview: { width: CARD_W, height: CARD_H, backgroundColor: BLACK },
});
