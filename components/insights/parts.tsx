import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { SEMANTIC, withAlpha } from '@/theme/color';
import { radius } from '@/theme/shape';
import { FONT, IOS_TEXT, text as textStyle } from '@/theme/type';
import { PRO_GOLD } from '@/services/proGate';

// Small building blocks shared by the Insights tabs. Everything sits inside a GroupedSection
// (the same inset-grouped list the other drawers use), so a "block" is just a padded row.

/** A padded custom row inside a GroupedSection. */
export function Block({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.block, style]}>{children}</View>;
}

/** A row of big numbers with small labels under them. */
export function StatTiles({ items }: { items: { label: string; value: string; color?: string }[] }) {
  const { colors } = useZealTheme();
  return (
    <Block style={styles.tilesRow}>
      {items.map((it) => (
        <View key={it.label} style={styles.tile}>
          <Text style={[styles.tileValue, { color: it.color ?? colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {it.value}
          </Text>
          <Text style={[styles.tileLabel, { color: colors.textSecondary }]} numberOfLines={1}>{it.label}</Text>
        </View>
      ))}
    </Block>
  );
}

/** Vertical bars with a label under each; the highlighted one uses the accent, the rest a softer tint. */
export function Bars({
  values,
  labels,
  highlight,
  height = 56,
  minValue = 0,
}: {
  values: number[];
  labels: string[];
  /** Index drawn in full accent (defaults to the last bar). */
  highlight?: number;
  height?: number;
  minValue?: number;
}) {
  const { colors, accent } = useZealTheme();
  const hi = highlight ?? values.length - 1;
  const peak = Math.max(...values, minValue, 0.0001);
  return (
    <Block>
      <View style={[styles.barsRow, { height }]}>
        {values.map((v, i) => (
          <View key={i} style={styles.barCol}>
            <View
              style={{
                height: Math.max(v > 0 ? 4 : 2, (v / peak) * height),
                borderRadius: radius.bar,
                backgroundColor: v > 0 ? (i === hi ? accent : withAlpha(accent, 0.4)) : colors.border,
              }}
            />
          </View>
        ))}
      </View>
      <View style={styles.barsLabels}>
        {labels.map((l, i) => (
          <Text key={i} style={[styles.barLabel, { color: i === hi ? accent : colors.textSecondary }]} numberOfLines={1}>{l}</Text>
        ))}
      </View>
    </Block>
  );
}

/** A trend line that fills the row's width. */
export function Spark({ values, color, height = 44 }: { values: number[]; color?: string; height?: number }) {
  const { accent } = useZealTheme();
  const [w, setW] = useState(0);
  const stroke = color ?? accent;
  const pad = 6;
  let content: React.ReactNode = null;
  if (w > 0 && values.length >= 2) {
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const span = Math.max(hi - lo, 1);
    const pts = values.map((v, i) => ({
      x: pad + (i / (values.length - 1)) * (w - pad * 2),
      y: pad + (1 - (v - lo) / span) * (height - pad * 2),
    }));
    const last = pts[pts.length - 1];
    content = (
      <Svg width={w} height={height}>
        <Polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={last.x} cy={last.y} r={4} fill={stroke} />
      </Svg>
    );
  }
  return (
    <Block>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>{content}</View>
    </Block>
  );
}

/** A thin progress meter. */
export function Meter({ value, color, height = 6 }: { value: number; color?: string; height?: number }) {
  const { colors, accent } = useZealTheme();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: colors.border, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height, borderRadius: height / 2, backgroundColor: color ?? accent }} />
    </View>
  );
}

/** A label with a bar and a value, for lists of comparable amounts (muscle volume, readiness). */
export function MeterRow({ label, value, valueText, color, onPress }: { label: string; value: number; valueText: string; color?: string; onPress?: () => void }) {
  const { colors } = useZealTheme();
  const body = (
    <View style={styles.meterRow}>
      <Text style={[styles.meterLabel, { color: colors.text }]} numberOfLines={1}>{label}</Text>
      <View style={{ flex: 1 }}><Meter value={value} color={color} /></View>
      <Text style={[styles.meterValue, { color: color ?? colors.textSecondary }]} numberOfLines={1}>{valueText}</Text>
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{body}</Pressable> : body;
}

export function Pill({ text, color }: { text: string; color: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: withAlpha(color, 0.13) }]}>
      <Text style={[styles.pillText, { color }]}>{text}</Text>
    </View>
  );
}

/** A quiet "nothing here yet" row. */
export function EmptyRow({ text }: { text: string }) {
  const { colors } = useZealTheme();
  return (
    <Block>
      <Text style={[styles.empty, { color: colors.textSecondary }]}>{text}</Text>
    </Block>
  );
}

/** Pro upsell row (gold crown), used where free users hit a limit. */
export function ProRow({ text, onPress }: { text: string; onPress: () => void }) {
  const { colors } = useZealTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.proRow}>
      <PlatformIcon name="crown" size={16} color={PRO_GOLD} strokeWidth={1.8} />
      <Text style={[styles.proText, { color: colors.text }]}>{text}</Text>
      <View style={{ flex: 1 }} />
      <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} strokeWidth={2.6} />
    </Pressable>
  );
}

/** A trend arrow + text, green when good, red when bad. */
export function Trend({ dir, text }: { dir: 'up' | 'down' | 'flat'; text: string }) {
  const { colors } = useZealTheme();
  const color = dir === 'up' ? SEMANTIC.success : dir === 'down' ? SEMANTIC.danger : colors.textMuted;
  return (
    <View style={styles.trend}>
      <PlatformIcon name={dir === 'up' ? 'trending-up' : dir === 'down' ? 'trending-down' : 'minus'} size={14} color={color} />
      <Text style={[styles.trendText, { color }]}>{text}</Text>
    </View>
  );
}

export const fmtNum = (n: number) => Math.round(n).toLocaleString('en-US');

export const fmtDuration = (min: number) => {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};

const styles = StyleSheet.create({
  block: { paddingHorizontal: 16, paddingVertical: 14 },
  tilesRow: { flexDirection: 'row', gap: 8, paddingVertical: 10 },
  tile: { flex: 1, alignItems: 'center', gap: 0 },
  tileValue: { ...textStyle.statCompact },
  tileLabel: { ...textStyle.chartLabel, ...FONT.regular },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  barCol: { flex: 1, justifyContent: 'flex-end' },
  barsLabels: { flexDirection: 'row', gap: 6, marginTop: 6 },
  barLabel: { flex: 1, textAlign: 'center', ...textStyle.chartLabel },
  meterRow: { minHeight: 46, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  meterLabel: { width: 112, ...IOS_TEXT.body, ...FONT.regular },
  meterValue: { minWidth: 48, textAlign: 'right', ...IOS_TEXT.subheadline, ...FONT.semibold },
  pill: { borderRadius: radius.meta, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { ...textStyle.chartLabel, ...FONT.semibold },
  empty: { ...IOS_TEXT.subheadline, ...FONT.regular, textAlign: 'center' },
  proRow: { minHeight: 50, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  proText: { ...IOS_TEXT.body, ...FONT.medium },
  trend: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  trendText: { ...IOS_TEXT.subheadline, ...FONT.semibold },
});
