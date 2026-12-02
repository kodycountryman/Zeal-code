// DEV ONLY (Breaker Panel). The design gallery: every token and shared component in one place,
// with a theme switcher, so a change to theme/ can be checked on one screen.
// When you add a token or shared component, add it here.
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { GroupedSection, ListRow, OptionRow } from '@/components/drawers/GroupedList';
import GlassCard from '@/components/GlassCard';
import Button from '@/components/Button';
import Chip from '@/components/Chip';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useAppContext, useZealTheme, type AppTheme } from '@/context/AppContext';
import {
  BRAND_ORANGE,
  BRAND_PRO,
  SEMANTIC,
  WORKOUT_STYLE_COLORS,
  accentSoft,
  haptic,
  radius,
  text,
  toast as toastTheme,
} from '@/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const THEMES: { id: AppTheme; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'zeal', label: 'Zeal' },
  { id: 'neon', label: 'Neon' },
  { id: 'earth', label: 'Earth' },
  { id: 'mythril', label: 'Mythril' },
];

function Swatch({ label, color }: { label: string; color: string }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.swatchWrap}>
      <View style={[styles.swatch, { backgroundColor: color, borderColor: colors.border }]} />
      <Text style={[text.caption, { color: colors.textMuted }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export default function DesignGalleryDrawer({ visible, onClose }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const { appTheme, setAppTheme } = useAppContext();

  // The switcher is for looking only: put the owner's theme back when the gallery closes.
  const original = useRef<AppTheme | null>(null);
  useEffect(() => {
    if (visible) {
      original.current = appTheme;
    } else if (original.current) {
      setAppTheme(original.current);
      original.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const header = <DrawerHeader title="Design gallery" onClose={onClose} />;

  return (
    <BaseDrawer visible={visible} onClose={onClose} header={header} expand backgroundColor={colors.background} snapPoints={['90%']}>
      <View style={styles.body}>
        <GroupedSection title="Theme" footer="For looking only. Your own theme comes back when this closes.">
          {THEMES.map((t) => (
            <OptionRow key={t.id} label={t.label} selected={appTheme === t.id} onPress={() => setAppTheme(t.id)} />
          ))}
        </GroupedSection>

        <GroupedSection title="Brand and accent" footer="Brand orange is fixed. Accent follows the user's pick.">
          <View style={styles.swatchRow}>
            <Swatch label="Brand" color={BRAND_ORANGE} />
            <Swatch label="Pro" color={BRAND_PRO} />
            <Swatch label="Accent" color={accent} />
            <Swatch label="Accent soft" color={accentSoft(accent)} />
          </View>
        </GroupedSection>

        <GroupedSection title="Semantic">
          <View style={styles.swatchRow}>
            <Swatch label="Success" color={SEMANTIC.success} />
            <Swatch label="Warning" color={SEMANTIC.warning} />
            <Swatch label="Danger" color={SEMANTIC.danger} />
            <Swatch label="Info" color={SEMANTIC.info} />
            <Swatch label="Recovery" color={SEMANTIC.recovery} />
          </View>
        </GroupedSection>

        <GroupedSection title="Training styles">
          <View style={styles.swatchRow}>
            {Object.entries(WORKOUT_STYLE_COLORS).map(([name, c]) => (
              <Swatch key={name} label={name} color={c} />
            ))}
          </View>
        </GroupedSection>

        <GroupedSection title="Surfaces and text">
          <View style={styles.swatchRow}>
            <Swatch label="Background" color={colors.background} />
            <Swatch label="Card" color={colors.card} />
            <Swatch label="Card 2" color={colors.cardSecondary} />
            <Swatch label="Border" color={colors.border} />
            <Swatch label="Text" color={colors.text} />
            <Swatch label="Secondary" color={colors.textSecondary} />
            <Swatch label="Muted" color={colors.textMuted} />
          </View>
        </GroupedSection>

        <GroupedSection title="Type">
          <View style={styles.block}>
            {(Object.keys(text) as (keyof typeof text)[]).map((k) => (
              <Text key={k} style={[text[k], { color: colors.text, marginBottom: 6 }]}>
                {k}: Zeal+ 1,234
              </Text>
            ))}
          </View>
        </GroupedSection>

        <GroupedSection title="Radius">
          <View style={styles.swatchRow}>
            {(Object.keys(radius) as (keyof typeof radius)[]).map((k) => (
              <View key={k} style={styles.swatchWrap}>
                <View style={{ width: 44, height: 44, borderWidth: 1.5, borderColor: accent, borderRadius: radius[k] }} />
                <Text style={[text.caption, { color: colors.textMuted }]}>{k} {radius[k]}</Text>
              </View>
            ))}
          </View>
        </GroupedSection>

        <GroupedSection title="Card" footer="Look is set in theme/card.ts. Change it once and every card follows.">
          <View style={styles.block}>
            <GlassCard shell style={{ padding: 16 }}>
              <Text style={[text.headline, { color: colors.text }]}>Shell card</Text>
              <Text style={[text.footnote, { color: colors.textMuted }]}>The Home glass look</Text>
            </GlassCard>
            <View style={{ height: 12 }} />
            <GlassCard style={{ padding: 16 }}>
              <Text style={[text.headline, { color: colors.text }]}>Standard card</Text>
              <Text style={[text.footnote, { color: colors.textMuted }]}>Glass card used in older screens</Text>
            </GlassCard>
          </View>
        </GroupedSection>

        <GroupedSection title="Rows" footer="Grouped list rows used by every drawer.">
          <ListRow label="List row" value="Value" chevron onPress={() => {}} />
          <OptionRow label="Selected option" selected onPress={() => {}} />
          <OptionRow label="Unselected option" detail="With detail" selected={false} onPress={() => {}} />
        </GroupedSection>

        <GroupedSection title="Buttons and chips">
          <View style={[styles.block, { gap: 10 }]}>
            <Button label="Primary" onPress={() => {}} variant="primary" fullWidth />
            <Button label="Secondary" onPress={() => {}} variant="secondary" fullWidth />
            <Button label="Tertiary" onPress={() => {}} variant="tertiary" />
            <Button label="Destructive" onPress={() => {}} variant="primary" destructive fullWidth />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="Neutral" />
              <Chip label="Selected" variant="selectable" selected onPress={() => {}} />
              <Chip label="Unselected" variant="selectable" onPress={() => {}} />
            </View>
          </View>
        </GroupedSection>

        <GroupedSection title="Toast" footer="Look and timing are set in theme/toast.ts.">
          <View style={styles.block}>
            <View
              style={[
                styles.toast,
                {
                  backgroundColor: isDark ? toastTheme.fill.dark : toastTheme.fill.light,
                  borderRadius: toastTheme.radius,
                  paddingHorizontal: toastTheme.paddingH,
                  paddingVertical: toastTheme.paddingV,
                  gap: toastTheme.gap,
                  borderColor: colors.border,
                },
              ]}
            >
              <PlatformIcon name="check-circle" size={20} color={SEMANTIC.success} />
              <View style={{ flex: 1 }}>
                <Text style={[text.row, { color: colors.text }]}>Logged</Text>
                <Text style={[text.footnote, { color: colors.textSecondary }]}>Strength · 45 min</Text>
              </View>
              <Text style={[text.row, { color: accent }]}>Undo</Text>
            </View>
          </View>
        </GroupedSection>

        <GroupedSection title="Haptics" footer="Tap to feel each one.">
          <ListRow label="Select" onPress={haptic.select} />
          <ListRow label="Light" onPress={haptic.light} />
          <ListRow label="Medium" onPress={haptic.medium} />
          <ListRow label="Success" onPress={haptic.success} />
          <ListRow label="Warning" onPress={haptic.warning} />
          <ListRow label="Error" onPress={haptic.error} />
        </GroupedSection>
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 4, paddingBottom: 32, paddingHorizontal: 16 },
  block: { padding: 16 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 14, padding: 16 },
  swatchWrap: { alignItems: 'center', gap: 6, minWidth: 52 },
  swatch: { width: 44, height: 44, borderRadius: radius.sub, borderWidth: StyleSheet.hairlineWidth },
  toast: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth },
});
