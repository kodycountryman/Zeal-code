import React, { useRef, useEffect, useState } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import ExerciseVideo from './ExerciseVideo';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { workoutInk, workoutRadius } from '@/theme/workout';
import { radius as shapeRadius } from '@/theme/shape';

// Use the deployed GIF's SHA-256 prefix to refresh disk entries without changing Storage URLs.
const gifVersions: Record<string, string> = {
  'barbell_back_squat.gif': '44b53c0b28d5',
  'barbell_bench_press.gif': 'df54322e86b1',
  'dumbbell_curl.gif': 'd576fd972229',
  'conventional_deadlift.gif': '1566e7651194',
  'standing_overhead_press.gif': '0e012da838e0',
  'barbell_bent_over_row.gif': 'a631e80b4875',
  'dumbbell_lateral_raise.gif': 'baf9d2810398',
  'lat_pulldown.gif': 'a41d929fc324',
  'dumbbell_bench_press.gif': 'e8f9c16e9135',
  'cable_tricep_pushdown.gif': 'c510d1980478',
  'cable_seated_row.gif': 'dfec6dadf3d7',
  'bulgarian_split_squat.gif': 'afedbc1d2170',
  'hammer_curl.gif': '862d36a54b77',
  'incline_dumbbell_bench.gif': '958c2ef814fe',
  'cable_chest_fly.gif': '313a4619407c',
  'leg_extension.gif': '0783b4cd9ecf',
  'pull_up.gif': 'f48645c83ceb',
  'walking_lunge.gif': 'b1114ed2e0aa',
  'incline_barbell_bench.gif': '43ed1dc73da9',
  'seated_dumbbell_shoulder_press.gif': '7d28f477861a',
  'cable_lateral_raise.gif': 'f8bf5048c8c0',
  'front_squat.gif': '480da93c7302',
  'rear_delt_fly.gif': 'a399b37c5217',
  'barbell_shrug.gif': '78d8905a3ef0',
  'step_up.gif': '1436634187cc',
  'dumbbell_rdl.gif': 'ef6ff18eb1a1',
  'preacher_curl.gif': '303df492576e',
  'goblet_squat.gif': 'a42503e348f2',
  'hip_thrust.gif': '395f2e940af4',
};

interface Props {
  mediaUrl?: string;
  visible?: boolean;
  exerciseName: string;
  cardBg: string;
  /** Shown instead of the small gradient when there's no media or it fails to load. */
  fallback?: React.ReactNode;
  /** Corner radius of the media box (default 16). */
  radius?: number;
  /** Space under the box (default 12). */
  marginBottom?: number;
  /** Fade the bottom edge into the card color (default true). */
  fade?: boolean;
}

export default function ExerciseAnimationView(props: Props) {
  return <ExerciseMedia key={props.mediaUrl} {...props} />;
}

function ExerciseMedia({ mediaUrl, visible = true, exerciseName, cardBg, fallback, radius = 16, marginBottom = 12, fade = true }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const hasMedia = !!mediaUrl;
  const gradientColors: [string, string] = [`${cardBg}00`, cardBg];

  if ((!hasMedia || failed) && fallback) {
    return <View style={{ width: '100%', aspectRatio: 1, borderRadius: radius, overflow: 'hidden', marginBottom }}>{fallback}</View>;
  }

  if (!hasMedia || failed) {
    return (
      <View style={styles.fallback}>
        <LinearGradient
          colors={workoutInk.art}
          style={StyleSheet.absoluteFillObject}
        />
        <LinearGradient
          colors={gradientColors}
          style={styles.bottomGradient}
          pointerEvents="none"
        />
      </View>
    );
  }

  const filename = mediaUrl?.split('/exercise-gifs/')[1];
  const version = filename && gifVersions[filename];
  return (
    <View style={[styles.container, { borderRadius: radius, marginBottom }]}>
      <ExerciseVideo mediaUrl={mediaUrl} visible={visible} label={exerciseName} fit="cover" loading={<SkeletonPulse />}>
        {!loaded && <SkeletonPulse />}
        <Image
          source={{ uri: mediaUrl, cacheKey: version ? `${mediaUrl}#${version}` : undefined }}
          style={styles.image}
          contentFit="cover"
          transition={300}
          cachePolicy="disk"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          accessibilityLabel={exerciseName}
          autoplay={true}
        />
      </ExerciseVideo>
      {fade ? (
        <LinearGradient
          colors={gradientColors}
          style={styles.bottomGradient}
          pointerEvents="none"
        />
      ) : null}
    </View>
  );
}

function SkeletonPulse() {
  const pulse = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.7,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.3,
          duration: 400,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <Animated.View style={[styles.skeleton, { opacity: pulse }]} />
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: workoutRadius.block,
    overflow: 'hidden',
    backgroundColor: workoutInk.artBase,
    marginBottom: 12,
  },
  fallback: {
    width: '100%',
    height: 80,
    borderRadius: shapeRadius.sub,
    overflow: 'hidden',
    marginBottom: 12,
  },
  image: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  skeleton: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: workoutInk.artFrame,
    borderRadius: workoutRadius.block,
  },
  bottomGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 70,
  },
});
