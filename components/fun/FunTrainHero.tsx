// Fun Mode's Train: the line is the barbell, held by a lifter made of light. Exercises are plates; tap one to see that lift.
// Stands in for the workout card only. Every action comes from the Train screen, and the exercise list stays below.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Button from '@/components/Button';
import SplitMenu from '@/components/SplitMenu';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { FunLifter } from '@/components/fun/FunLifter';
import { useTopOnScreen } from '@/components/nativeHeaderContext';
import { FunRoundButton } from '@/components/fun/FunRoundButton';
import { getZealExerciseDatabase } from '@/mocks/exerciseDatabase';
import { lifterFor, plannedLb, type LifterShow } from '@/services/funLifter';
import type { WorkoutExercise } from '@/services/workoutEngine';
import { withAlpha } from '@/theme/color';
import { FUN, FUN_LINE, FUN_SIZE, funText } from '@/theme/fun';
import { haptic } from '@/theme/motion';
import { circle, GUTTER, iconSize, space, TOUCH_MIN } from '@/theme/shape';

let byName: Map<string, { primary: string[]; secondary: string[] }> | null = null;

/** The exercise's own muscles from the library, found by name (workout rows carry their own ids). */
export function libraryMuscles(name: string) {
  byName ??= new Map(getZealExerciseDatabase().map((e) => [e.name.toLowerCase(), { primary: e.primary_muscles as string[], secondary: e.secondary_muscles as string[] }]));
  return byName.get(name.trim().toLowerCase()) ?? null;
}

const FADE = [withAlpha(FUN.night, 0), withAlpha(FUN.night, 0.86), withAlpha(FUN.night, 0)] as const;
const FADE_AT = [0, 0.62, 1] as const;

const STANDING: LifterShow = { motion: '', back: false, heat: {}, plates: [] };

/** What goes on a plate: the weight, or the reps or time when there is none. */
function plateText(ex: WorkoutExercise): string {
  const lb = plannedLb(ex);
  if (lb > 0) return String(lb);
  const short = (ex.reps ?? '').replace(/\s*(seconds?|secs?)$/i, 's').replace(/\s*(minutes?|mins?)$/i, 'm').trim();
  return ex.trackingMetric && ex.trackingMetric !== 'reps' && short.length > 0 && short.length <= 5 ? short : 'BW';
}

interface Props {
  exercises: WorkoutExercise[];
  title: string;
  /** The workout's style, for the title's menu of splits. */
  workoutStyle: string;
  onPickSplit: (split: string) => void;
  subtitle: string;
  /** What their goal did to this workout. */
  note?: string | null;
  /** "285 lb · 5×5", following any logged sets. */
  metaLine: (ex: WorkoutExercise) => string;
  /** The part of the screen this fills. */
  height: number;
  /** The Train tab is showing and has not been scrolled past this. */
  playing: boolean;
  secondary: { label: string; icon: AppIconName; onPress: () => void };
  onStart: () => void;
  onShuffle: () => void;
  onEdit: () => void;
  onOpenExercise: (ex: WorkoutExercise) => void;
  onWarmup?: () => void;
  onCooldown?: () => void;
  refs?: { shuffle?: React.Ref<View>; secondary?: React.Ref<View>; start?: React.Ref<View> };
}

function Plate({ text, icon, label, on, onPress, testID }: { text?: string; icon?: AppIconName; label: string; on: boolean; onPress: () => void; testID: string }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}
      testID={testID} style={[styles.plate, on && styles.plateOn]}>
      <View style={[styles.plateRing, on && styles.plateRingOn]}>
        {icon ? <PlatformIcon name={icon} size={iconSize.md} color={FUN.sub} />
          : <Text style={[funText.plate, { color: on ? FUN.ink : FUN.sub }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>{text}</Text>}
      </View>
    </TouchableOpacity>
  );
}

export function FunTrainHero({ exercises, title, workoutStyle, onPickSplit, subtitle, note, metaLine, height, playing, secondary, onStart, onShuffle, onEdit, onOpenExercise, onWarmup, onCooldown, refs }: Props) {
  const { width, height: screen } = useWindowDimensions();
  const [picked, setPicked] = useState(0);
  const [platesY, setPlatesY] = useState(0);
  const root = useRef<View>(null);
  const { top, measure } = useTopOnScreen(root, height);
  const row = useRef<ScrollView>(null);
  const index = Math.min(picked, Math.max(0, exercises.length - 1));
  const ex = exercises[index] as WorkoutExercise | undefined;

  // A new workout starts on its first lift.
  const firstId = exercises[0]?.id;
  useEffect(() => { setPicked(0); row.current?.scrollTo({ x: 0, animated: false }); }, [firstId]);

  const show = useMemo(() => (ex ? lifterFor(ex, libraryMuscles(ex.name)) : STANDING), [ex]);

  const pick = (i: number) => {
    if (i === index && ex) { onOpenExercise(ex); return; }
    haptic.select();
    setPicked(i);
    row.current?.scrollTo({ x: Math.max(0, (i + (onWarmup ? 1 : 0) - 2) * (FUN_SIZE.plate + space[3])), animated: true });
  };

  // The line keeps its place on the screen unless something above pushed this down too far for the title to fit.
  const lineY = Math.max(screen * FUN_LINE - (top ?? 0), 130);
  // Feet stand behind the plates and fade out there, so the lifter fills the screen.
  const footY = platesY + FUN_SIZE.plate * 0.8;
  const ready = top !== null && platesY > 0;

  return (
    <View ref={root} collapsable={false} onLayout={measure} style={[styles.root, { height }]} testID="fun-train-hero">
      {ready ? (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.scene, { width, height }]}>
          <FunLifter show={show} lineY={lineY} footY={footY} playing={playing} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={FADE} locations={FADE_AT} style={[styles.fade, { top: platesY - space[6], height: FUN_SIZE.plate + space[6] * 2 }]} />
        </View>
      ) : null}

      <View style={styles.head}>
        <View style={styles.headText}>
          <SplitMenu style={workoutStyle} split={title} onPick={onPickSplit} color={FUN.sub}>
            <Text style={[funText.title, styles.ink]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header">{title}</Text>
          </SplitMenu>
          <Text style={[funText.line, styles.sub]} numberOfLines={1}>{subtitle}</Text>
          {note ? <Text style={[funText.line, styles.sub]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{note}</Text> : null}
        </View>
        <View ref={refs?.shuffle} collapsable={false}>
          <FunRoundButton icon="shuffle" label="Shuffle workout" onPress={onShuffle} testID="shuffle-workout" />
        </View>
      </View>

      <View style={styles.space} />

      <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} style={styles.plates} contentContainerStyle={styles.platesIn}
        onLayout={(e) => setPlatesY(e.nativeEvent.layout.y + space[6])}>
        {onWarmup ? <Plate icon="flame" label="Warm-Up" on={false} onPress={onWarmup} testID="fun-warmup" /> : null}
        {exercises.map((e, i) => (
          <Plate key={e.id} text={plateText(e)} label={`${e.name}, ${metaLine(e)}`} on={i === index} onPress={() => pick(i)} testID={`fun-plate-${i}`} />
        ))}
        {onCooldown ? <Plate icon="heart" label="Cool-Down" on={false} onPress={onCooldown} testID="fun-cooldown" /> : null}
      </ScrollView>

      <View style={styles.nameRow}>
        <TouchableOpacity style={styles.headText} activeOpacity={0.7} disabled={!ex} onPress={() => ex && onOpenExercise(ex)} accessibilityRole="button" accessibilityHint="Opens the exercise">
          <Text style={[funText.name, styles.ink]} numberOfLines={1}>{ex?.name ?? ' '}</Text>
          <Text style={[funText.line, styles.sub]} numberOfLines={1}>{ex ? metaLine(ex) : ' '}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onEdit} activeOpacity={0.7} style={styles.edit} accessibilityRole="button" accessibilityLabel="Edit workout" testID="fun-edit-workout">
          <Text style={[funText.line, { color: FUN.light }]}>Edit</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.buttons}>
        <View ref={refs?.secondary} collapsable={false} style={styles.side}>
          <Button variant="secondary" size="lg" icon={secondary.icon} label={secondary.label} fullWidth onPress={secondary.onPress} testID="modify-workout-card" />
        </View>
        <View ref={refs?.start} collapsable={false} style={styles.main}>
          <Button variant="primary" size="lg" icon="play" label="Start Workout" fullWidth onPress={onStart} testID="start-workout-card" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Runs edge to edge: the line has to reach both sides of the screen.
  root: { marginHorizontal: -GUTTER, paddingBottom: FUN_SIZE.dock },
  scene: { position: 'absolute', top: 0, left: 0 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], paddingHorizontal: GUTTER + space[1] },
  headText: { flex: 1 },
  ink: { color: FUN.ink },
  sub: { color: FUN.sub },
  space: { flex: 1 },
  fade: { position: 'absolute', left: 0, right: 0 },
  // Room for the glow round the chosen plate, which a scroll view would cut off.
  plates: { flexGrow: 0, marginVertical: -space[4] },
  platesIn: { gap: space[3], paddingHorizontal: GUTTER + space[1], paddingVertical: space[6] },
  plate: { ...circle(FUN_SIZE.plate), padding: 3, borderWidth: 1.5, borderColor: withAlpha(FUN.sub, 0.45), backgroundColor: withAlpha(FUN.night, 0.72) },
  plateOn: { borderColor: FUN.light, shadowColor: FUN.light, shadowOpacity: 0.8, shadowRadius: 12, shadowOffset: { width: 0, height: 0 }, backgroundColor: withAlpha(FUN.road[1], 0.3) },
  plateRing: { flex: 1, ...circle(FUN_SIZE.plate - 9), alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: withAlpha(FUN.sub, 0.22), paddingHorizontal: 3 },
  plateRingOn: { borderColor: withAlpha(FUN.light, 0.7) },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: GUTTER + space[1], paddingTop: space[1] },
  edit: { minWidth: TOUCH_MIN, minHeight: TOUCH_MIN, alignItems: 'flex-end', justifyContent: 'center' },
  buttons: { flexDirection: 'row', gap: space[3], paddingHorizontal: GUTTER + space[1], paddingTop: space[3] },
  side: { flex: 1 },
  main: { flex: 2 },
});
