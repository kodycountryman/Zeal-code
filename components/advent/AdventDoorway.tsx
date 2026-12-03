import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Trinket from '@/components/advent/Trinket';
import { adventColor } from '@/theme/advent';
import { radius } from '@/theme';

interface Props {
  day: number;
  trinketSize: number;
  style?: StyleProp<ViewStyle>;
  /** The closed door, shown swinging away. Leave out for a door that is already open. */
  leaf?: React.ReactNode;
  /** Wait this long before swinging (so several doors open one after another). */
  delay?: number;
  onOpened?: () => void;
}

/** An open Advent door: the trinket in a warm doorway, optionally behind a leaf that swings open. */
export default function AdventDoorway({ day, trinketSize, style, leaf, delay = 0, onOpened }: Props) {
  const swing = useRef(new Animated.Value(0)).current;
  const opening = leaf != null;
  const done = useRef(onOpened);
  done.current = onOpened;

  useEffect(() => {
    if (!opening) return;
    let anim: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (cancelled) return;
      anim = Animated.timing(swing, {
        toValue: 1,
        duration: reduce ? 0 : 900,
        delay,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      });
      anim.start(({ finished }) => { if (finished) done.current?.(); });
    });
    return () => { cancelled = true; anim?.stop(); };
  }, [opening, delay, swing]);

  return (
    <View style={[styles.frame, style]}>
      <View style={styles.inside}>
        <LinearGradient colors={[adventColor.doorway, adventColor.doorwayGlow]} style={StyleSheet.absoluteFill} />
        <Trinket day={day} size={trinketSize} />
        <View style={styles.hinge} />
      </View>
      {opening ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.leaf,
            {
              opacity: swing.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
              transform: [{ perspective: 600 }, { rotateY: swing.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-100deg'] }) }],
            },
          ]}
        >
          {leaf}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.sub, borderCurve: 'continuous' },
  inside: { ...StyleSheet.absoluteFillObject, borderRadius: radius.sub, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: adventColor.gold },
  hinge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: adventColor.goldDark },
  leaf: { transformOrigin: 'left center' },
});
