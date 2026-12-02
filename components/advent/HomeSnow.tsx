// Subtle snow behind the Home screen, only while the Advent challenge is in its window
// (same dates as the Advent banner: Nov 17 through Dec 27 for joined users, Nov 17 to Dec 6 to invite).
import React, { useState } from 'react';
import { Dimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Snowfall } from '@/components/advent/ChristmasEffects';
import { useAdvent } from '@/components/AdventChallengeCard';

const HEIGHT = Dimensions.get('window').height;

export default function HomeSnow() {
  const advent = useAdvent();
  const [focused, setFocused] = useState(true);

  // Only animate while Home is the visible tab.
  useFocusEffect(
    React.useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  if (advent.phase === 'hidden' || !focused) return null;
  return <Snowfall height={HEIGHT} count={24} subtle slow={3} />;
}
