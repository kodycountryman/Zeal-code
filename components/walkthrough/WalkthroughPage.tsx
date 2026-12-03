import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { ON_ACCENT, withAlpha } from '@/theme/color';
import { brandType, onDark } from '@/theme/brand';
import { circle, space } from '@/theme/shape';
import { FONT, IOS_TEXT } from '@/theme/type';

const { width: SW } = Dimensions.get('window');
const PAGE_PAD = 28;

interface Props {
  icon: AppIconName;
  iconAccent: string;
  title: string;
  body: string;
}

/**
 * One full-screen page in the walkthrough pager.
 *
 * Visual layout: large iconographic art block at top (60% of screen height),
 * headline + body text in the middle, dot indicator + CTA owned by the
 * parent pager screen.
 */
export default function WalkthroughPage({ icon, iconAccent, title, body }: Props) {
  return (
    <View style={[styles.page, { width: SW }]}>
      <View style={styles.artBlock}>
        <LinearGradient
          colors={['transparent', withAlpha(iconAccent, 0.12), 'transparent']}
          style={styles.glow}
        />
        <View style={[styles.iconWrap, { borderColor: withAlpha(iconAccent, 0.25) }]}>
          <PlatformIcon name={icon} size={68} color={iconAccent} strokeWidth={1.6} />
        </View>
      </View>

      <View style={styles.copyBlock}>
        <Text style={styles.title} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.7}>{title}</Text>
        <Text style={styles.body} numberOfLines={5} adjustsFontSizeToFit minimumFontScale={0.85}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    paddingHorizontal: PAGE_PAD,
    justifyContent: 'space-between',
  },
  artBlock: {
    flex: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  // Fades out top and bottom and runs to the screen edges, so it never shows a hard edge.
  glow: {
    position: 'absolute',
    top: 0,
    left: -PAGE_PAD,
    right: -PAGE_PAD,
    bottom: 0,
  },
  iconWrap: {
    ...circle(160),
    borderWidth: 1.5,
    backgroundColor: onDark(0.03),
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyBlock: {
    flex: 1,
    paddingTop: 12,
    gap: 16,
    alignItems: 'center',
  },
  title: {
    ...brandType.headline,
    color: ON_ACCENT,
    textAlign: 'center',
  },
  body: {
    ...IOS_TEXT.callout,
    ...FONT.regular,
    color: onDark(0.65),
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: space[2],
  },
});
