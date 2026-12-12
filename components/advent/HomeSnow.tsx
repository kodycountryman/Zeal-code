// Subtle snow behind the Home screen for everyone in December and January (switch in Color Theme).
import React, { useState } from 'react';
import { Dimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Snowfall } from '@/components/advent/ChristmasEffects';
import { isSnowSeason, useSnowSetting } from '@/services/seasonalSnow';

const HEIGHT = Dimensions.get('window').height;

export default function HomeSnow() {
  const enabled = useSnowSetting((st) => st.enabled);
  const [focused, setFocused] = useState(true);

  // Only animate while Home is the visible tab.
  useFocusEffect(
    React.useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  if (!enabled || !isSnowSeason() || !focused) return null;
  return <Snowfall height={HEIGHT} count={24} subtle slow={3} />;
}
