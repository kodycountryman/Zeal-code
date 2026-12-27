// DEV ONLY (Breaker Panel). The design gallery: every token and shared component in one place,
// with a theme switcher, so a change to theme/ can be checked on one screen.
// When you add a token or shared component, add it here.
import { availablePacks } from '@/theme/packs';
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { CheckRow, DateRow, GroupedSection, ListRow, MenuRow, OptionRow, SliderRow, SwitchRow } from '@/components/drawers/GroupedList';
import { Card, CardSection, EmptyState, Pill, Stat, ToastView, confirm } from '@/components/ui';
import Button from '@/components/Button';
import BrandButton from '@/components/ui/BrandButton';
import Chip from '@/components/Chip';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { useAppContext, useZealTheme, type AppTheme } from '@/context/AppContext';
import {
  BRAND_ORANGE,
  BRAND_PRO,
  SEMANTIC,
  WORKOUT_STYLE_COLORS,
  accentSoft,
  haptic,
  radius,
  swatch,
  text,
} from '@/theme';
import { FUN, funText } from '@/theme/fun';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const THEMES: { id: AppTheme; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  ...availablePacks().map((p) => ({ id: p.id, label: p.label })),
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

  const [sampleOn, setSampleOn] = useState(true);
  const [sampleMinutes, setSampleMinutes] = useState(45);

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

        <GroupedSection title="Palette">
          <View style={styles.swatchRow}>
            {Object.entries(swatch).map(([name, c]) => (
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

        <GroupedSection title="Fun Mode" footer="Set in theme/fun.ts. The switch is in Settings; the 3D scenes carry the same colors.">
          <View style={[styles.block, { backgroundColor: FUN.night }]}>
            <View style={styles.swatchRow}>
              {[...FUN.heat, ...FUN.ridges].map((c, i) => <Swatch key={`${c}${i}`} label={i < FUN.heat.length ? 'heat' : 'ridge'} color={c} />)}
            </View>
            {(Object.keys(funText) as (keyof typeof funText)[]).map((k) => (
              <Text key={k} style={[funText[k], { color: FUN.ink }]}>{k} 285</Text>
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
            <Card variant="shell">
              <Text style={[text.headline, { color: colors.text }]}>Shell</Text>
              <Text style={[text.footnote, { color: colors.textMuted }]}>The Home glass look</Text>
            </Card>
            <View style={{ height: 12 }} />
            <Card variant="glass">
              <Text style={[text.headline, { color: colors.text }]}>Glass</Text>
              <Text style={[text.footnote, { color: colors.textMuted }]}>Glass card used in older screens</Text>
            </Card>
            <View style={{ height: 12 }} />
            <Card variant="solid">
              <Text style={[text.headline, { color: colors.text }]}>Solid</Text>
              <Text style={[text.footnote, { color: colors.textMuted }]}>Plain card color</Text>
            </Card>
            <View style={{ height: 16 }} />
            <CardSection title="Title above a card" dotColor={accent}>
              <Text style={[text.body, { color: colors.text }]}>CardSection = CardTitle + Card</Text>
            </CardSection>
          </View>
        </GroupedSection>

        <GroupedSection title="Rows" footer="Grouped list rows used by every drawer.">
          <ListRow label="List row" value="Value" chevron onPress={() => {}} />
          <OptionRow label="Selected option" selected onPress={() => {}} />
          <OptionRow label="Unselected option" detail="With detail" selected={false} onPress={() => {}} />
          <MenuRow label="Menu row" options={[{ title: 'One' }, { title: 'Two', subtitle: 'With detail' }]} selectedIndex={0} onSelect={() => {}} />
          <DateRow label="Date row" value={new Date()} onChange={() => {}} />
          <ListRow label="With subtitle" subtitle="A second line under the label" icon="info" chevron onPress={() => {}} />
          <SwitchRow label="Switch row" subtitle="+5 min" value={sampleOn} onValueChange={setSampleOn} />
          <CheckRow label="Tick row" detail="With detail and info" checked={sampleOn} onPress={() => setSampleOn(!sampleOn)} onInfo={() => {}} />
          <SegmentedControl options={[{ key: 'on', label: 'One' }, { key: 'off', label: 'Two' }]} value={sampleOn ? 'on' : 'off'} onChange={(k) => setSampleOn(k === 'on')} />
          <SliderRow label="Slider row" valueText={`${sampleMinutes} min`} value={sampleMinutes} minimumValue={15} maximumValue={90} step={5} onValueChange={setSampleMinutes} />
        </GroupedSection>

        <GroupedSection title="Buttons and chips">
          <View style={[styles.block, { gap: 10 }]}>
            <Button label="Primary" onPress={() => {}} variant="primary" fullWidth />
            <Button label="Secondary" onPress={() => {}} variant="secondary" fullWidth />
            <Button label="Tertiary" onPress={() => {}} variant="tertiary" />
            <Button label="Destructive" onPress={() => {}} variant="primary" destructive fullWidth />
            <BrandButton label="Brand (Login, walkthrough)" onPress={() => {}} />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="Neutral" />
              <Chip label="Selected" variant="selectable" selected onPress={() => {}} />
              <Chip label="Unselected" variant="selectable" onPress={() => {}} />
            </View>
          </View>
        </GroupedSection>

        <GroupedSection title="Toast" footer="Look and timing are set in theme/toast.ts. Fire one with toast.show({ kind, title }).">
          <View style={[styles.block, { gap: 10 }]}>
            <ToastView kind="success" title="Logged" message="Strength · 45 min" actionLabel="Undo" onAction={() => {}} />
            <ToastView kind="info" title="Heads up" message="Info message" />
            <ToastView kind="warning" title="Careful" message="Warning message" />
            <ToastView kind="error" title="Something failed" message="Error message" />
          </View>
        </GroupedSection>

        <GroupedSection title="Pill, Stat, Empty state">
          <View style={[styles.block, { gap: 16 }]}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill text="Pro" color={BRAND_PRO} />
              <Pill text="+12%" color={SEMANTIC.success} />
              <Pill text="-8%" color={SEMANTIC.danger} />
            </View>
            <View style={{ flexDirection: 'row' }}>
              <Stat value="1,234" label="Volume" />
              <Stat value="85" label="Streak" color={accent} />
              <Stat value="4.8 h" label="Time" />
            </View>
            <EmptyState icon="info" title="Nothing here yet" message="Log a workout to fill this in." actionLabel="Log a workout" onAction={() => {}} />
          </View>
        </GroupedSection>

        <GroupedSection title="Confirm" footer="One confirm() / notice() for every alert in the app.">
          <ListRow label="Confirm" onPress={() => { void confirm({ title: 'Delete this workout?', message: 'This cannot be undone.', confirmLabel: 'Delete', destructive: true }); }} />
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
});
