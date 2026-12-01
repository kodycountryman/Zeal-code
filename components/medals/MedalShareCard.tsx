import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export const SHARE_CARD_W = 360;
export const SHARE_CARD_H = 480;

interface Props {
  /** The medal art (already sized). */
  art: React.ReactNode;
  /** Two or three dark gradient colours tinted to the medal. */
  gradient: [string, string, ...string[]];
  /** Glow colour behind the medal. */
  glow: string;
  eyebrow: string;
  title: string;
  name: string;
  stat: string;
}

/**
 * The poster that gets shared as an image: a portrait card (4:5) tinted to the medal's own colour, with the
 * medal, what it was for, how it went, and a small Zeal+ mark. Laid out at 360x480 and captured at 1080x1440.
 */
const MedalShareCard = React.forwardRef<View, Props>(function MedalShareCard({ art, gradient, glow, eyebrow, title, name, stat }, ref) {
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <LinearGradient colors={gradient} style={StyleSheet.absoluteFill} />
      <View style={[styles.glow, { backgroundColor: glow }]} />
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <View style={styles.art}>{art}</View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.name} numberOfLines={2}>{name}</Text>
      <Text style={styles.stat}>{stat}</Text>
      <View style={styles.footer}>
        <Text style={styles.wordmark}>ZEAL</Text>
        <Text style={[styles.wordmark, styles.plus]}>+</Text>
      </View>
    </View>
  );
});

export default MedalShareCard;

const styles = StyleSheet.create({
  card: { width: SHARE_CARD_W, height: SHARE_CARD_H, alignItems: 'center', paddingTop: 34, overflow: 'hidden' },
  glow: { position: 'absolute', top: 74, width: 214, height: 214, borderRadius: 107, opacity: 0.2 },
  eyebrow: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '700', letterSpacing: 2.2 },
  art: { marginTop: 26, height: 204, alignItems: 'center', justifyContent: 'center' },
  title: { marginTop: 24, color: '#fff', fontSize: 28, fontWeight: '800', textAlign: 'center' },
  name: { marginTop: 6, color: 'rgba(255,255,255,0.92)', fontSize: 18, fontWeight: '600', textAlign: 'center', paddingHorizontal: 28 },
  stat: { marginTop: 10, color: 'rgba(255,255,255,0.66)', fontSize: 15, fontWeight: '500' },
  footer: { position: 'absolute', bottom: 24, flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  wordmark: { color: 'rgba(255,255,255,0.85)', fontSize: 15, fontWeight: '800', letterSpacing: 3 },
  plus: { color: '#f87116', letterSpacing: 0 },
});
