import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext, AppTheme } from '@/context/AppContext';
import { LinearGradient } from 'expo-linear-gradient';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, OptionRow, SwitchRow } from '@/components/drawers/GroupedList';
import { useSnowSetting } from '@/services/seasonalSnow';
import { drawerNative } from '@/theme/drawer';
import { BRAND_ORANGE, white, withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { TYPE_SIZE } from '@/theme/type';
import { radiusStep, radius } from '@/theme/shape';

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

// Swatch previews for the flat custom palettes. Zeal/Neon keep their
// bespoke previews below.
const SWATCH_PREVIEWS: Partial<Record<AppTheme, {
  bg: string; card: string; accent: string; text: string; sub: string; caption: string;
}>> = {
  earth: {
    bg: swatch.sand, card: swatch.cream, accent: swatch.terracotta, text: swatch.espresso,
    sub: swatch.taupe, caption: 'Warm sand, espresso, and terracotta',
  },
  mythril: {
    bg: swatch.mythrilBg, card: swatch.mythrilCard, accent: swatch.periwinkle, text: swatch.lavender50,
    sub: swatch.lavenderGray, caption: 'Deep violet dark with soft purple',
  },
};

export default function ColorThemeDrawer({ visible, onClose }: Props) {
  const { appTheme, setAppTheme, reflectWorkoutColor, setReflectWorkoutColor, saveState } = useAppContext();

  const snowOn = useSnowSetting((st) => st.enabled);
  const setSnowOn = useSnowSetting((st) => st.setEnabled);
  const [localTheme, setLocalTheme] = useState<AppTheme>(appTheme);
  const [localReflect, setLocalReflect] = useState(reflectWorkoutColor);

  useEffect(() => {
    if (visible) {
      setLocalTheme(appTheme);
      setLocalReflect(reflectWorkoutColor);
    }
  }, [visible, appTheme, reflectWorkoutColor]);

  const handleThemeSelect = (t: AppTheme) => {
    setLocalTheme(t);
    setAppTheme(t);
  };

  const handleReflectToggle = (v: boolean) => {
    setLocalReflect(v);
    setReflectWorkoutColor(v);
  };

  const handleApply = () => {
    setAppTheme(localTheme);
    setReflectWorkoutColor(localReflect);
    saveState();
    onClose();
  };

  const showReflect = localTheme === 'system' || localTheme === 'dark' || localTheme === 'light';

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Color Theme"
      onDone={handleApply}
      doneTestID="theme-apply"
      stackBehavior="push"
      groupedBackground
      expand
    >
      {SWATCH_PREVIEWS[localTheme] && (() => {
        const p = SWATCH_PREVIEWS[localTheme]!;
        return (
          <View style={[styles.themePreview, styles.swatchPreview, { backgroundColor: p.bg }]}>
            <View style={[styles.swatchCard, { backgroundColor: p.card, borderColor: `${p.text}1a` }]}>
              <View style={[styles.swatchAccentDot, { backgroundColor: p.accent }]} />
              <View style={styles.swatchLines}>
                <View style={[styles.swatchLineWide, { backgroundColor: p.text }]} />
                <View style={[styles.swatchLineNarrow, { backgroundColor: p.sub }]} />
              </View>
            </View>
            <Text style={[styles.swatchCaption, { color: p.sub }]}>{p.caption}</Text>
          </View>
        );
      })()}

      {localTheme === 'zeal' && (
        <View style={styles.themePreview}>
          <LinearGradient
            colors={[swatch.earthInk, swatch.umber]}
            style={styles.zealPreview}
          >
            <View style={styles.zealCircle1} />
            <View style={styles.zealCircle2} />
            <View style={styles.zealCircle3} />
            <Text style={styles.zealPreviewText}>✦ Zeal theme: dark + gradient orbs + randomized accents</Text>
          </LinearGradient>
        </View>
      )}

      {localTheme === 'neon' && (
        <View style={styles.themePreview}>
          <LinearGradient
            colors={[swatch.neonInk, swatch.neonCard]}
            style={styles.neonPreview}
          >
            <View style={styles.neonTitleRow}>
              <PlatformIcon name="zap" size={18} color={swatch.neonCyan} />
              <Text style={[styles.neonPreviewText, { color: swatch.neonCyan }]}>NEON</Text>
            </View>
            <Text style={styles.neonSub}>Electric cyan on deep dark</Text>
          </LinearGradient>
        </View>
      )}

      <GroupedSection title="App theme">
        {THEMES.map((t) => (
          <OptionRow
            key={t.id}
            label={t.label}
            selected={localTheme === t.id}
            onPress={() => handleThemeSelect(t.id)}
            testID={`theme-${t.id}`}
          />
        ))}
      </GroupedSection>

      {showReflect && (
        <GroupedSection footer="Matches the accent color to your current workout style.">
          <SwitchRow label="Reflect workout color" value={localReflect} onValueChange={handleReflectToggle} />
        </GroupedSection>
      )}

      <GroupedSection footer="Gentle snow on Home through December and January.">
        <SwitchRow label="Winter snow" value={snowOn} onValueChange={setSnowOn} />
      </GroupedSection>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  themePreview: { marginBottom: drawerNative.sectionGap },
  swatchPreview: {
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  swatchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radius.sub,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'stretch',
  },
  swatchAccentDot: { width: 18, height: 18, borderRadius: radiusStep.r9 },
  swatchLines: { flex: 1, gap: 5 },
  swatchLineWide: { height: 6, borderRadius: radiusStep.r3, width: '70%', opacity: 0.85 },
  swatchLineNarrow: { height: 5, borderRadius: radiusStep.r2_5, width: '45%', opacity: 0.5 },
  swatchCaption: { fontSize: TYPE_SIZE.mini, textAlign: 'center' },
  zealPreview: {
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  zealCircle1: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: radiusStep.r60,
    backgroundColor: withAlpha(BRAND_ORANGE, 0.12),
    top: -30,
    left: -20,
  },
  zealCircle2: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: radiusStep.r50,
    backgroundColor: withAlpha(swatch.violet500, 0.1),
    bottom: -20,
    right: 20,
  },
  zealCircle3: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: radiusStep.r40,
    backgroundColor: withAlpha(swatch.green500, 0.08),
    top: 10,
    right: 60,
  },
  zealPreviewText: { color: white(0.7), fontSize: TYPE_SIZE.caption, textAlign: 'center', zIndex: 1 },
  neonPreview: {
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  neonTitleRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
  neonPreviewText: { fontSize: TYPE_SIZE.title, fontWeight: '900' as const, letterSpacing: 4 },
  neonSub: { color: withAlpha(swatch.lavender200, 0.5), fontSize: TYPE_SIZE.mini },
});
