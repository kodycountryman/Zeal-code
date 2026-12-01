import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import ZealSwitch from '@/components/ZealSwitch';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext, AppTheme } from '@/context/AppContext';
import { getContrastTextColor } from '@/constants/colors';
import { LinearGradient } from 'expo-linear-gradient';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';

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
  { id: 'paper', label: 'Paper' },
  { id: 'earth', label: 'Earth' },
  { id: 'mythril', label: 'Mythril' },
];

// Swatch previews for the flat custom palettes. Zeal/Neon keep their
// bespoke previews below.
const SWATCH_PREVIEWS: Partial<Record<AppTheme, {
  bg: string; card: string; accent: string; text: string; sub: string; caption: string;
}>> = {
  paper: {
    bg: '#fafaf8', card: '#ffffff', accent: '#37352f', text: '#37352f',
    sub: '#787066', caption: 'Minimal paper white with ink accents',
  },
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
  const { colors, accent } = useZealTheme();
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

  const headerContent = (
    <View style={styles.header}>
      <DrawerHeaderButton symbol="xmark" onPress={onClose} testID="drawer-close">
        <TouchableOpacity
          style={styles.headerCircleBtn}
          onPress={onClose}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <PlatformIcon name="x" size={16} color="#888" strokeWidth={2.5} />
        </TouchableOpacity>
      </DrawerHeaderButton>
      <View style={styles.headerLeft}>
        <View style={[styles.headerIcon, { backgroundColor: `${accent}22` }]}>
          <PlatformIcon name="palette" size={16} color={accent} />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>Color Theme</Text>
      </View>
      <DrawerHeaderButton title="Apply" tint={accent} onPress={handleApply} testID="theme-apply">
        <TouchableOpacity
          style={[styles.headerApplyBtn, { backgroundColor: accent }]}
          onPress={handleApply}
          activeOpacity={0.85}
        >
          <Text style={[styles.headerApplyText, { color: getContrastTextColor(accent) }]}>Apply</Text>
        </TouchableOpacity>
      </DrawerHeaderButton>
    </View>
  );

  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      header={headerContent}
      stackBehavior="push"
    >
      <View style={styles.container}>
        <View style={styles.content}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>APP THEME</Text>

          <View style={[styles.tabStrip, { backgroundColor: colors.cardSecondary ?? colors.background ?? '#191715' }]}>
            {THEMES.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[
                  styles.tab,
                  localTheme === t.id && { backgroundColor: accent, borderRadius: 8 },
                ]}
                onPress={() => handleThemeSelect(t.id)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.tabText,
                    { color: localTheme === t.id ? getContrastTextColor(accent) : colors.textSecondary },
                    localTheme === t.id && { fontWeight: '700' as const },
                  ]}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {SWATCH_PREVIEWS[localTheme] && (() => {
            const p = SWATCH_PREVIEWS[localTheme]!;
            return (
              <View style={styles.themePreview}>
                <View style={[styles.swatchPreview, { backgroundColor: p.bg }]}>
                  <View style={[styles.swatchCard, { backgroundColor: p.card, borderColor: `${p.text}1a` }]}>
                    <View style={[styles.swatchAccentDot, { backgroundColor: p.accent }]} />
                    <View style={styles.swatchLines}>
                      <View style={[styles.swatchLineWide, { backgroundColor: p.text }]} />
                      <View style={[styles.swatchLineNarrow, { backgroundColor: p.sub }]} />
                    </View>
                  </View>
                  <Text style={[styles.swatchCaption, { color: p.sub }]}>{p.caption}</Text>
                </View>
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

          {showReflect && (
            <View style={[styles.toggleRow, { backgroundColor: colors.cardSecondary ?? colors.card }]}>
              <View style={styles.toggleInfo}>
                <Text style={[styles.toggleLabel, { color: colors.text }]}>Reflect Workout Color</Text>
                <Text style={[styles.toggleSub, { color: colors.textSecondary }]}>
                  Auto-matches accent color to your current workout style
                </Text>
              </View>
              <ZealSwitch
                value={localReflect}
                onValueChange={handleReflectToggle}
                trackColor={{ false: colors.border, true: `${accent}88` }}
                thumbColor={localReflect ? accent : colors.textSecondary}
              />
            </View>
          )}


        </View>
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 14,
    gap: 8,
  },
  headerCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(128,128,128,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  headerIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  headerApplyBtn: {
    borderRadius: 19,
    width: 80,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerApplyText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600' as const,
  },
  content: { paddingHorizontal: 20, gap: 16 },
  sectionLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  tabStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: 12,
    padding: 4,
    gap: 2,
  },
  tab: {
    flexGrow: 1,
    flexBasis: '23%',
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: { fontSize: 12, fontWeight: '500' },
  themePreview: { borderRadius: 14, overflow: 'hidden' },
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  toggleInfo: { flex: 1, gap: 3 },
  toggleLabel: { fontSize: 14, fontWeight: '600' },
  toggleSub: { fontSize: 12 },
  applyBtn: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  applyBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
