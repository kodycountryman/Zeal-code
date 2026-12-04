// Pieces every share card uses: the 9:16 canvas size, the header, the stat row, the see-through
// overlay and the zeal+ mark. Cards are art: no glass boxes (BlurView does not export anyway).
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { BRAND_ORANGE, WHITE, black, white } from '@/theme/color';
import { space } from '@/theme/shape';
import { FONT, TYPE_SIZE } from '@/theme/type';

/** Story shape, exported at 3x (1080x1920). */
export const CARD_W = 360;
export const CARD_H = 640;
/** Keeps text clear of Instagram's own top and bottom bars. */
export const CARD_PAD_X = 28;
export const CARD_PAD_TOP = 48;
export const CARD_PAD_BOTTOM = 44;

export interface ShareStat {
  label: string;
  value: string;
  unit?: string;
}

export function Wordmark({ shadow }: { shadow?: boolean }) {
  return (
    <Text style={[styles.wordmark, shadow && styles.shadow]}>
      zeal<Text style={styles.plus}>+</Text>
    </Text>
  );
}

/** Top left: the date over the name of what was done. */
export function CardHeader({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <View style={styles.header}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.title} numberOfLines={2}>{title}</Text>
    </View>
  );
}

export function StatRow({ stats }: { stats: ShareStat[] }) {
  return (
    <View style={styles.statRow}>
      {stats.map((s) => (
        <View key={s.label}>
          <Text style={styles.statValue}>
            {s.value}
            {s.unit ? <Text style={styles.statUnit}> {s.unit}</Text> : null}
          </Text>
          <Text style={styles.statLabel}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Soft darkening so white text reads over a map or photo. */
export function Fades() {
  return (
    <>
      <LinearGradient colors={[black(0.85), black(0)]} style={styles.fadeTop} pointerEvents="none" />
      <LinearGradient colors={[black(0), black(0.7), black(0.95)]} style={styles.fadeBottom} pointerEvents="none" />
    </>
  );
}

/** The see-through vertical stack to put over a video or photo. No background of its own. */
export function OverlayStack({ stats, children }: { stats: ShareStat[]; children?: React.ReactNode }) {
  return (
    <View style={styles.overlay}>
      {stats.map((s) => (
        <View key={s.label} style={styles.overlayStat}>
          <Text style={[styles.overlayLabel, styles.shadow]}>{s.label}</Text>
          <Text style={[styles.overlayValue, styles.shadow]}>
            {s.value}
            {s.unit ? <Text style={styles.overlayUnit}> {s.unit}</Text> : null}
          </Text>
        </View>
      ))}
      {children}
      <Wordmark shadow />
    </View>
  );
}

/** See-through strip for the bottom of a video: the numbers side by side. */
export function OverlayRow({ stats, children }: { stats: ShareStat[]; children?: React.ReactNode }) {
  return (
    <View style={styles.rowOverlay}>
      {children}
      <View style={styles.rowStats}>
        {stats.map((s) => (
          <View key={s.label} style={styles.overlayStat}>
            <Text style={[styles.rowValue, styles.shadow]}>
              {s.value}
              {s.unit ? <Text style={styles.statUnitSolid}> {s.unit}</Text> : null}
            </Text>
            <Text style={[styles.overlayLabel, styles.shadow]}>{s.label}</Text>
          </View>
        ))}
      </View>
      <Wordmark shadow />
    </View>
  );
}

/** See-through single hero: art (the route) over one large number. */
export function OverlayHero({ value, unit, caption, children }: {
  value: string;
  unit: string;
  caption?: string;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.hero}>
      {children}
      <View style={styles.overlayStat}>
        <Text style={[styles.heroValue, styles.shadow]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        <Text style={[styles.heroUnit, styles.shadow]}>{unit}</Text>
        {caption ? <Text style={[styles.overlayLabel, styles.shadow]}>{caption}</Text> : null}
      </View>
      <Wordmark shadow />
    </View>
  );
}

/** The route as a line, fitted into the box with its true shape. */
export function RouteLine({ route, width, height, color, stroke = 4 }: {
  route: { latitude: number; longitude: number }[];
  width: number;
  height: number;
  color: string;
  stroke?: number;
}) {
  if (route.length < 2) return null;
  // A degree of longitude is shorter than one of latitude away from the equator.
  const k = Math.cos((route[0].latitude * Math.PI) / 180);
  const xs = route.map((p) => p.longitude * k);
  const ys = route.map((p) => p.latitude);
  const minX = Math.min(...xs);
  const maxY = Math.max(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = maxY - Math.min(...ys);
  if (spanX === 0 && spanY === 0) return null;
  const pad = stroke * 2;
  const scale = Math.min((width - pad) / Math.max(spanX, 1e-6), (height - pad) / Math.max(spanY, 1e-6));
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  const d = xs
    .map((x, i) => `${i === 0 ? 'M' : 'L'} ${(offX + (x - minX) * scale).toFixed(2)} ${(offY + (maxY - ys[i]) * scale).toFixed(2)}`)
    .join(' ');
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wordmark: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.title, letterSpacing: -0.8, color: WHITE },
  plus: { color: BRAND_ORANGE },
  header: { gap: space[1] },
  eyebrow: { ...FONT.medium, fontSize: TYPE_SIZE.footnote, color: white(0.65) },
  title: { ...FONT.bold, fontSize: TYPE_SIZE.headline, letterSpacing: -0.5, color: WHITE },
  statRow: { flexDirection: 'row', gap: space[6] + space[2] },
  statValue: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.title1, letterSpacing: -0.4, color: WHITE },
  statUnit: { ...FONT.medium, fontSize: TYPE_SIZE.footnote, color: white(0.65) },
  statLabel: { ...FONT.medium, fontSize: TYPE_SIZE.caption, color: white(0.6) },
  fadeTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 190 },
  fadeBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 300 },
  overlay: { width: 280, alignItems: 'center', paddingVertical: space[4], gap: space[4] },
  overlayStat: { alignItems: 'center' },
  overlayLabel: { ...FONT.semibold, fontSize: TYPE_SIZE.small, color: WHITE },
  overlayValue: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.hero, letterSpacing: -1, color: WHITE },
  overlayUnit: { ...FONT.semibold, fontSize: TYPE_SIZE.lead, color: WHITE },
  rowOverlay: { width: 340, alignItems: 'center', paddingVertical: space[4], gap: space[3] },
  rowStats: { flexDirection: 'row', justifyContent: 'center', gap: space[6] },
  rowValue: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.title1, letterSpacing: -0.6, color: WHITE },
  statUnitSolid: { ...FONT.semibold, fontSize: TYPE_SIZE.footnote, color: WHITE },
  hero: { width: 320, alignItems: 'center', paddingVertical: space[4], gap: space[3] },
  heroValue: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.poster, letterSpacing: -4, color: WHITE, paddingHorizontal: space[3] },
  heroUnit: { ...FONT.bold, fontSize: TYPE_SIZE.title, color: WHITE, marginTop: -space[2] },
  shadow: { textShadowColor: black(0.55), textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 },
});
