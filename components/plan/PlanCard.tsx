// One plan in the Start a Plan list: a solid card with the title on the left and a photo on the right
// that fades into the card. The photo is picked by plan type (photos from Unsplash, in assets/plans).
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { withAlpha } from '@/theme/color';
import { text } from '@/theme/type';
import { radius, space } from '@/theme/shape';
import { drawerNative } from '@/theme/drawer';
import type { CuratedPlan } from '@/services/planLibrary/types';

const PHOTO = {
  strength: require('@/assets/plans/plan-strength.jpg'),
  dumbbell: require('@/assets/plans/plan-dumbbell.jpg'),
  running: require('@/assets/plans/plan-running.jpg'),
  walking: require('@/assets/plans/plan-walking.jpg'),
  swim: require('@/assets/plans/plan-swim.jpg'),
  cycling: require('@/assets/plans/plan-cycling.jpg'),
  bodyweight: require('@/assets/plans/plan-bodyweight.jpg'),
} as const;

/** Which photo a plan wears. Dumbbell plans get the dumbbell shot; types without their own photo share the closest one. */
export function planPhoto(plan: CuratedPlan) {
  if (plan.category === 'bodybuilding' || (plan.category === 'strength' && plan.equipment === 'dumbbells')) return PHOTO.dumbbell;
  if (plan.category === 'strength' && plan.equipment === 'none') return PHOTO.bodyweight;
  switch (plan.category) {
    case 'running': return PHOTO.running;
    case 'walking': return PHOTO.walking;
    case 'swim':
    case 'triathlon': return PHOTO.swim;
    case 'cycling': return PHOTO.cycling;
    default: return PHOTO.strength;
  }
}

const CARD_HEIGHT = 112;
const PHOTO_WIDTH = '66%';
/** Where the title column stops, so long names wrap before the photo's brightest part. */
const TEXT_WIDTH = '72%';

interface Props {
  plan: CuratedPlan;
  subtitle: string;
  /** Replaces the chevron, e.g. the Pro badge on a locked plan. */
  trailing?: React.ReactNode;
  onPress: () => void;
  testID?: string;
}

export default function PlanCard({ plan, subtitle, trailing, onPress, testID }: Props) {
  const { colors, isDark } = useZealTheme();
  const solid = isDark ? drawerNative.dark.groupSolid : drawerNative.light.groupSolid;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${plan.name}, ${subtitle}`}
      testID={testID}
      style={({ pressed }) => [styles.card, { backgroundColor: solid, opacity: pressed ? 0.85 : 1 }]}
    >
      <Image source={planPhoto(plan)} style={styles.photo} contentFit="cover" accessible={false} />
      <View pointerEvents="none" style={[styles.photo, { backgroundColor: withAlpha(solid, 0.1) }]} />
      <LinearGradient
        pointerEvents="none"
        colors={[solid, withAlpha(solid, 0.35), withAlpha(solid, 0)]}
        locations={[0, 0.35, 0.75]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.photo}
      />
      <View style={styles.textCol}>
        <Text style={[text.headline, { color: colors.text }]} numberOfLines={2}>{plan.name}</Text>
        <Text style={[text.footnote, { color: colors.textSecondary }]} numberOfLines={2}>{subtitle}</Text>
      </View>
      <View style={styles.trailing}>
        {trailing ?? <PlatformIcon name="chevron-right" size={20} color={colors.text} />}
      </View>
    </Pressable>
  );
}

/** A titled stack of plan cards, laid out like a GroupedSection (same title, footer and spacing). */
export function PlanCardSection({ title, footer, children }: { title?: string; footer?: string; children: React.ReactNode }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.section}>
      {title ? <Text style={[text.headline, styles.sectionTitle, { color: colors.textSecondary }]} accessibilityRole="header">{title}</Text> : null}
      {children}
      {footer ? <Text style={[text.footnote, styles.sectionFooter, { color: colors.textSecondary }]}>{footer}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: drawerNative.sectionGap - space[3] },
  sectionTitle: { marginLeft: drawerNative.rowPaddingH, marginBottom: 10 },
  sectionFooter: { marginHorizontal: drawerNative.rowPaddingH, marginTop: -space[1] },
  card: {
    height: CARD_HEIGHT,
    borderRadius: radius.group,
    overflow: 'hidden',
    marginBottom: space[3],
  },
  photo: { position: 'absolute', top: 0, right: 0, bottom: 0, width: PHOTO_WIDTH },
  textCol: {
    position: 'absolute', top: 0, bottom: 0, left: 0, width: TEXT_WIDTH,
    justifyContent: 'center', gap: space[1], paddingLeft: drawerNative.rowPaddingH,
  },
  trailing: { position: 'absolute', right: space[3], top: 0, bottom: 0, justifyContent: 'center' },
});
