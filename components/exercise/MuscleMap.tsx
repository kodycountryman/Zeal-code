import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Body, { type ExtendedBodyPart, type Slug } from 'react-native-body-highlighter';
import { FONT, TYPE_SIZE } from '@/theme/type';

/**
 * Front and back body diagram with the worked muscles highlighted, drawn by react-native-body-highlighter.
 * `primary` muscles are solid accent and `secondary` ones a lighter tint. For a finer picture pass `weights`
 * (muscle -> 0..1, for example the share of a workout's work), which shades each muscle on its own.
 * Everything else stays a quiet anatomy outline.
 */

/** Our muscle names -> the library's body parts. A muscle with no entry is left unlit. */
const SLUG: Record<string, Slug> = {
  chest: 'chest',
  upper_chest: 'chest',
  lower_chest: 'chest',
  front_delt: 'deltoids',
  side_delt: 'deltoids',
  rear_delt: 'deltoids',
  shoulders: 'deltoids',
  traps: 'trapezius',
  rhomboids: 'upper-back',
  upper_back: 'upper-back',
  lats: 'upper-back',
  lower_back: 'lower-back',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearm',
  core: 'abs',
  abs: 'abs',
  transverse_abdominis: 'abs',
  obliques: 'obliques',
  adductors: 'adductors',
  quads: 'quadriceps',
  glutes: 'gluteal',
  hamstrings: 'hamstring',
  calves: 'calves',
  neck: 'neck',
};

/** Parts that are never muscles worked: drawn in the quiet silhouette colour. */
const SILHOUETTE: Slug[] = ['head', 'hair', 'neck', 'hands', 'feet', 'ankles'];

/** `#rrggbb` + alpha (0..1) as `#rrggbbaa`. Anything else is returned as it is. */
function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  return color + Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, '0');
}

interface Props {
  primary?: string[];
  secondary?: string[];
  /** Muscle -> 0..1. When given it replaces primary and secondary. */
  weights?: Record<string, number>;
  /** Muscle -> its own fill colour (for example recovery). Replaces `weights`, `primary` and `secondary`. */
  colors?: Record<string, string>;
  accent: string;
  /** Silhouette colour (head, neck, hands, feet). Use an opaque colour. */
  base: string;
  /** Colour of muscles that are not worked. Use an opaque colour. */
  idle: string;
  labelColor: string;
  /** Width of each of the two figures. */
  figureWidth?: number;
  gender?: 'male' | 'female';
  /** Hide the "Front" and "Back" captions. */
  hideLabels?: boolean;
}

export default function MuscleMap({
  primary = [],
  secondary = [],
  weights,
  colors,
  accent,
  base,
  idle,
  labelColor,
  figureWidth = 96,
  gender = 'male',
  hideLabels = false,
}: Props) {
  const data = useMemo<ExtendedBodyPart[]>(() => {
    // Strongest weight wins when two of our muscles share one body part (e.g. three deltoid heads).
    const level = new Map<Slug, number>();
    const raise = (muscle: string, w: number) => {
      const slug = SLUG[muscle.trim().toLowerCase().replace(/[\s-]+/g, '_')];
      if (slug && w > (level.get(slug) ?? 0)) level.set(slug, w);
    };
    if (weights) Object.entries(weights).forEach(([m, w]) => raise(m, w));
    else {
      secondary.forEach((m) => raise(m, 0.45));
      primary.forEach((m) => raise(m, 1));
    }
    const own = new Map<Slug, string>();
    if (colors) Object.entries(colors).forEach(([m, c]) => {
      const slug = SLUG[m.trim().toLowerCase().replace(/[\s-]+/g, '_')];
      if (slug) own.set(slug, c);
    });
    const lit: ExtendedBodyPart[] = colors
      ? [...own.entries()].map(([slug, fill]) => ({ slug, styles: { fill } }))
      : [...level.entries()].map(([slug, w]) => ({ slug, styles: { fill: withAlpha(accent, 0.3 + 0.7 * w) } }));
    if (colors) { level.clear(); own.forEach((_, k) => level.set(k, 1)); }
    const silhouette: ExtendedBodyPart[] = SILHOUETTE.filter((s) => !level.has(s)).map((slug) => ({ slug, styles: { fill: base } }));
    return [...silhouette, ...lit];
  }, [primary, secondary, weights, colors, accent, base]);

  const scale = figureWidth / 200;
  const figure = (side: 'front' | 'back') => (
    <View style={styles.fig}>
      <Body data={data} gender={gender} side={side} scale={scale} border="none" defaultFill={idle} />
      {hideLabels ? null : <Text style={[styles.label, { color: labelColor }]}>{side === 'front' ? 'Front' : 'Back'}</Text>}
    </View>
  );

  return (
    <View style={styles.row}>
      {figure('front')}
      {figure('back')}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  fig: { alignItems: 'center', gap: 6 },
  label: { fontSize: TYPE_SIZE.caption, ...FONT.medium },
});
