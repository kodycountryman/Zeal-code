import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Card } from '@/components/ui';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useZealTheme } from '@/context/AppContext';
import { FONT, IOS_TEXT } from '@/theme/type';
import { radiusStep } from '@/theme/shape';

export interface RunListRow {
  key: string;
  icon: AppIconName;
  title: string;
  value?: string;
  subtitle?: string;
  /** 0 to 1; draws a thin progress line under the text. */
  progress?: number;
  onPress?: () => void;
}

/**
 * One iOS-style grouped list (thin dividers, chevrons) instead of a stack of separate cards.
 * `footer` sits after the rows (e.g. the weekly trend bars), then `trailer` rows, all inside the
 * same card.
 */
export default function RunGroupedList({ rows, footer, trailer }: {
  rows: RunListRow[];
  /** Extra last section of the same card (e.g. the weekly trend bars). */
  footer?: React.ReactNode;
  /** Rows after the footer, e.g. the last run. */
  trailer?: RunListRow[];
}) {
  const { colors, accent } = useZealTheme();
  if (rows.length === 0 && !trailer?.length) return null;
  const divider = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border };
  const renderRow = (r: RunListRow, i: number, divided: boolean) => (
    <Pressable
      key={r.key}
      onPress={r.onPress}
      disabled={!r.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${r.title}. ${r.value ?? ''} ${r.subtitle ?? ''}`}
      style={({ pressed }) => [
        styles.row,
        (divided || i > 0) && divider,
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.cardSecondary }]}>
        <PlatformIcon name={r.icon} size={16} color={accent} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.top}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{r.title}</Text>
          {r.value ? <Text style={[styles.value, { color: colors.textSecondary }]} numberOfLines={1}>{r.value}</Text> : null}
        </View>
        {r.subtitle ? <Text style={[styles.sub, { color: colors.textMuted }]} numberOfLines={2}>{r.subtitle}</Text> : null}
        {r.progress != null ? (
          <View style={[styles.track, { backgroundColor: colors.cardSecondary }]}>
            <View style={[styles.fill, { width: `${Math.min(1, Math.max(0, r.progress)) * 100}%`, backgroundColor: accent }]} />
          </View>
        ) : null}
      </View>
      {r.onPress ? <PlatformIcon name="chevron-right" size={16} color={colors.textMuted} /> : null}
    </Pressable>
  );
  return (
    <Card padded={false} style={styles.card}>
      {rows.map((r, i) => renderRow(r, i, false))}
      {footer ? <View style={rows.length > 0 ? divider : undefined}>{footer}</View> : null}
      {trailer?.map((r) => renderRow(r, 0, true))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 2, paddingHorizontal: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  icon: { width: 32, height: 32, borderRadius: radiusStep.r16, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  title: { ...IOS_TEXT.body, ...FONT.semibold, flexShrink: 1 },
  value: { ...IOS_TEXT.subheadline, ...FONT.medium },
  sub: { ...IOS_TEXT.footnote, marginTop: 2 },
  track: { height: 4, borderRadius: radiusStep.r2, marginTop: 8, overflow: 'hidden' },
  fill: { height: 4, borderRadius: radiusStep.r2 },
});
