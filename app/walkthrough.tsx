import React, { useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Dimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import WalkthroughPage from '@/components/walkthrough/WalkthroughPage';
import type { AppIconName } from '@/constants/iconMap';
import { setWalkthroughPromptState } from '@/services/walkthroughPrompt';
import BrandButton from '@/components/ui/BrandButton';
import { ACCENT_CHOICES, BRAND_ORANGE, SEMANTIC } from '@/theme/color';
import { brandScreen, onDark } from '@/theme/brand';
import { radius, space, circle } from '@/theme/shape';
import { text, FONT } from '@/theme/type';
import { card } from '@/theme/card';

const { width: SW } = Dimensions.get('window');
const [, CYAN, PINK, GREEN, VIOLET] = ACCENT_CHOICES;

interface Page {
  icon: AppIconName;
  iconAccent: string;
  title: string;
  body: string;
}

const PAGES: Page[] = [
  {
    icon: 'zap',
    iconAccent: BRAND_ORANGE,
    title: 'Welcome to Zeal+',
    body: 'A training studio in your pocket — workouts and runs that adapt to you, day by day.',
  },
  {
    icon: 'dumbbell',
    iconAccent: SEMANTIC.info,
    title: 'Today\'s Workout',
    body: 'Open Train and your session is already built — sets, reps, rest, all dialed in.',
  },
  {
    icon: 'calendar',
    iconAccent: GREEN,
    title: 'Workout & Running Plans',
    body: 'Run a workout plan and a running plan side by side. Hybrid days mix both into one session.',
  },
  {
    icon: 'figure-run',
    iconAccent: CYAN,
    title: 'Outdoor Runs',
    body: 'Track every step with GPS, real-time pace, splits, and a route that keeps drawing — even when your screen is locked.',
  },
  {
    icon: 'trending-up',
    iconAccent: VIOLET,
    title: 'Streaks & 75 Hard',
    body: 'Build streaks that stick. Tackle 75 Hard with the full checklist: workouts, water, reading, photo.',
  },
  {
    icon: 'user',
    iconAccent: PINK,
    title: 'Your Profile, Your Pace',
    body: 'Tweak your goals, themes, and equipment in Settings. Replay this walkthrough anytime.',
  },
  {
    icon: 'party-popper',
    iconAccent: GREEN,
    title: 'You\'re Ready',
    body: 'That\'s the tour. Let\'s go build something great.',
  },
];

export default function WalkthroughScreen() {
  const router = useRouter();
  const listRef = useRef<FlatList<Page>>(null);
  const [page, setPage] = useState(0);

  const isLastPage = page === PAGES.length - 1;

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / SW);
    if (idx !== page) {
      setPage(idx);
      void Haptics.selectionAsync().catch(() => {});
    }
  }, [page]);

  const goToPage = useCallback((idx: number) => {
    listRef.current?.scrollToOffset({ offset: idx * SW, animated: true });
    setPage(idx);
  }, []);

  const handleNext = useCallback(() => {
    if (isLastPage) {
      void setWalkthroughPromptState('completed');
      router.back();
    } else {
      goToPage(page + 1);
    }
  }, [isLastPage, page, goToPage, router]);

  const handleSkip = useCallback(() => {
    void setWalkthroughPromptState('completed');
    router.back();
  }, [router]);

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={brandScreen.wash}
        locations={brandScreen.washStops}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {/* Skip button */}
        <View style={styles.topBar}>
          {!isLastPage ? (
            <TouchableOpacity onPress={handleSkip} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          ) : (
            <View />
          )}
        </View>

        {/* Pager */}
        <FlatList
          ref={listRef}
          data={PAGES}
          keyExtractor={(_, i) => `wt-${i}`}
          renderItem={({ item }) => (
            <WalkthroughPage
              icon={item.icon}
              iconAccent={item.iconAccent}
              title={item.title}
              body={item.body}
            />
          )}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          style={styles.pager}
        />

        {/* Dots + CTA */}
        <View style={styles.bottomBlock}>
          <View style={styles.dots}>
            {PAGES.map((_, i) => (
              <View
                key={`dot-${i}`}
                style={[
                  styles.dot,
                  i === page && styles.dotActive,
                ]}
              />
            ))}
          </View>

          <BrandButton label={isLastPage ? 'Get Started' : 'Next'} onPress={handleNext} testID="walkthrough-cta" />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: brandScreen.bg,
  },
  safe: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: space[6],
    paddingTop: space[2],
    height: 36,
  },
  skipText: {
    ...text.subhead,
    ...FONT.medium,
    color: onDark(0.55),
  },
  pager: {
    flex: 1,
  },
  bottomBlock: {
    paddingHorizontal: 28,
    paddingBottom: space[2],
    gap: space[6],
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space[2],
  },
  dot: {
    ...circle(card.titleDot),
    backgroundColor: onDark(0.18),
  },
  dotActive: {
    width: 22,
    borderRadius: radius.bar,
    backgroundColor: BRAND_ORANGE,
  },
});
