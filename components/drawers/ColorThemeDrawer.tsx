import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext, AppTheme } from '@/context/AppContext';
import { LinearGradient } from 'expo-linear-gradient';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, OptionRow, SwitchRow } from '@/components/drawers/GroupedList';
import { drawerNative } from '@/theme/drawer';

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
    bg: '#f2ede3', card: '#faf6ee', accent: '#b0653a', text: '#3b3128',
    sub: '#7d7264', caption: 'Warm sand, espresso, and terracotta',
  },
  mythril: {
    bg: '#16151d', card: '#201e2b', accent: '#8b78f0', text: '#e8e6f2',
    sub: '#9a94b8', caption: 'Deep violet dark with soft purple',
  },
};

export default function ColorThemeDrawer({ visible, onClose }: Props) {
  const { appTheme, setAppTheme, reflectWorkoutColor, setReflectWorkoutColor, saveState } = useAppContext();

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
            colors={['#191715', '#1f1715']}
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
            colors={['#06060f', '#0d0d1e']}
            style={styles.neonPreview}
          >
            <View style={styles.neonTitleRow}>
              <PlatformIcon name="zap" size={18} color="#00e5ff" />
              <Text style={[styles.neonPreviewText, { color: '#00e5ff' }]}>NEON</Text>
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
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'stretch',
  },
  swatchAccentDot: { width: 18, height: 18, borderRadius: 9 },
  swatchLines: { flex: 1, gap: 5 },
  swatchLineWide: { height: 6, borderRadius: 3, width: '70%', opacity: 0.85 },
  swatchLineNarrow: { height: 5, borderRadius: 2.5, width: '45%', opacity: 0.5 },
  swatchCaption: { fontSize: 11, textAlign: 'center' },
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
    borderRadius: 60,
    backgroundColor: 'rgba(248,113,22,0.12)',
    top: -30,
    left: -20,
  },
  zealCircle2: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(139,92,246,0.1)',
    bottom: -20,
    right: 20,
  },
  zealCircle3: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(34,197,94,0.08)',
    top: 10,
    right: 60,
  },
  zealPreviewText: { color: 'rgba(255,255,255,0.7)', fontSize: 12, textAlign: 'center', zIndex: 1 },
  neonPreview: {
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  neonTitleRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
  neonPreviewText: { fontSize: 22, fontWeight: '900' as const, letterSpacing: 4 },
  neonSub: { color: 'rgba(200,200,255,0.5)', fontSize: 11 },
});
