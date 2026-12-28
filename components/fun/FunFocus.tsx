// Fun Mode's Focus: the lifter holds the weight you are about to lift and warms up as sets are logged.
// Stands in for the middle of Focus mode only: the session, the buttons and what gets logged stay in WalkthroughMode.
import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PartnerRestTime } from '@/components/PartnerRestPill';
import { PlatformIcon } from '@/components/PlatformIcon';
import WheelPicker from '@/components/WheelPicker';
import { FunBeats, type Beat } from '@/components/fun/FunBeats';
import { FunLifter } from '@/components/fun/FunLifter';
import { libraryMuscles } from '@/components/fun/FunTrainHero';
import { barLoad, lifterFor } from '@/services/funLifter';
import type { WorkoutExercise } from '@/services/workoutEngine';
import { withAlpha } from '@/theme/color';
import { FUN, FUN_LINE, FUN_SIZE, funText } from '@/theme/fun';
import { circle, GUTTER, iconSize, radius, space, TOUCH_MIN } from '@/theme/shape';

const FADE = [withAlpha(FUN.night, 0), withAlpha(FUN.night, 0.86), withAlpha(FUN.night, 0.86), withAlpha(FUN.night, 0)] as const;
const FADE_AT = [0, 0.3, 0.8, 1] as const;
/** Points per metre for the lifter on the board: wide enough for the plates to reach the sides. */
const BODY = 172;

export interface FocusMember {
  /** A, B, C, or 1, 2 for warm-up sets. */
  mark: string; key: string; name: string; target: string; done: boolean; active: boolean }

interface Props {
  exercise: WorkoutExercise;
  /** What is on the bar, or in the hands. 0 for body weight. */
  weight: number;
  /** Working sets logged, 0 to 1. */
  progress: number;
  playing: boolean;
  /** "Superset", "Circuit". */
  group?: string | null;
  members?: FocusMember[];
  lastTime?: string | null;
  beats: Beat[];
  beatsLabel: string;
  /** Unlogs a finished beat. */
  onUndoBeat?: (index: number) => void;
  /** Unlogs a finished superset partner. */
  onUndoMember?: (key: string) => void;
  /** Simple mode's tip under the beats. */
  tip?: string | null;
  onAddSet?: () => void;
  onTitle: () => void;
  titleRef?: React.Ref<View>;
  /** The numbers, the rest, or the check. */
  children: React.ReactNode;
}

export function FunFocus({ exercise, weight, progress, playing, group, members, lastTime, beats, beatsLabel, onUndoBeat, onUndoMember, tip, onAddSet, onTitle, titleRef, children }: Props) {
  const { width, height: screen } = useWindowDimensions();
  const root = useRef<View>(null);
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);
  const [low, setLow] = useState(0);
  const show = useMemo(
    () => lifterFor(exercise, libraryMuscles(exercise.name), weight, 0.22 + 0.78 * Math.min(1, progress)),
    [exercise, weight, progress],
  );
  const load = barLoad(exercise, weight);
  const lineY = screen * FUN_LINE - (box?.top ?? 0);
  const footY = lineY + ((1.47 * BODY) / FUN_SIZE.board) * screen;

  return (
    <View ref={root} collapsable={false} style={styles.root} testID="fun-focus"
      onLayout={(e) => { const h = e.nativeEvent.layout.height; root.current?.measureInWindow((_x, y) => setBox((was) => ({ top: was?.top ?? y, height: h }))); }}>
      {box && low > 0 ? (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.scene, { width, height: box.height }]}>
          <FunLifter show={show} lineY={lineY} footY={footY} playing={playing} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={FADE} locations={FADE_AT} style={[styles.fade, { top: low - space[6] }]} />
        </View>
      ) : null}

      <View style={styles.head}>
        {group ? <Text style={[funText.small, { color: FUN.light }]}>{group}</Text> : null}
        <TouchableOpacity ref={titleRef} onPress={onTitle} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={`${exercise.name}. Show how to do it`} testID="walkthrough-howto">
          <Text style={[funText.focus, styles.ink]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.65}>{exercise.name}</Text>
        </TouchableOpacity>
        {load || lastTime ? <Text style={[funText.line, styles.sub]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{load ?? `Last time ${lastTime}`}</Text> : null}
        {members && members.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.members} contentContainerStyle={styles.membersIn}>
            {members.map((m) => (
              <TouchableOpacity key={m.key} disabled={!m.done || !onUndoMember} onPress={() => onUndoMember?.(m.key)} activeOpacity={0.6} style={[styles.member, m.active && styles.memberOn]}
                accessibilityLabel={`${m.name}, ${m.target}${m.done ? ', done. Tap to undo' : m.active ? ', now' : ''}`}>
                {m.done ? <PlatformIcon name="check" size={iconSize.sm} color={FUN.ready} strokeWidth={3} /> : <Text style={[funText.small, { color: m.active ? FUN.light : FUN.sub }]}>{m.mark}</Text>}
                <Text style={[funText.small, { color: m.active ? FUN.ink : FUN.sub }]} numberOfLines={1}>{m.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}
      </View>

      <View style={styles.space} />

      <View onLayout={(e) => setLow(e.nativeEvent.layout.y)}>
        {beats.length ? (
          <View style={styles.beats}>
            <Text style={[funText.small, styles.ink]}>{beatsLabel}</Text>
            <FunBeats beats={beats} onUndo={onUndoBeat} />
            {onAddSet ? (
              <TouchableOpacity onPress={onAddSet} hitSlop={space[2]} style={styles.add} accessibilityRole="button" accessibilityLabel="Add a set" testID="fun-add-set">
                <PlatformIcon name="plus" size={iconSize.sm} color={FUN.sub} />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
        {tip ? <Text style={[funText.small, styles.sub, styles.tip]} numberOfLines={1}>{tip}</Text> : null}
        <View style={styles.numbers}>{children}</View>
      </View>
    </View>
  );
}

/** A number you roll up or down: the ones before and after show faintly. */
export function FunWheel({ label, values, value, onChange, format }: { label: string; values: number[]; value: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <View style={styles.wheel} accessibilityRole="adjustable" accessibilityLabel={`${label}, ${format ? format(value) : value}. Swipe up or down to change.`}>
      <WheelPicker values={values} selectedValue={value} onValueChange={onChange} textColor={FUN.ink} visibleItems={3} itemHeight={FUN_SIZE.wheel} selectedFontSize={funText.roll.fontSize} formatValue={format} scrollEnabled />
      <Text style={[funText.small, styles.sub, styles.centre]}>{label}</Text>
    </View>
  );
}

/** The rest countdown, in the numbers' place. */
export function FunRest({ clock, next, onNext, onSkip, onAdjust }: { clock: string; next?: string | null; onNext?: () => void; onSkip: () => void; onAdjust: (seconds: number) => void }) {
  return (
    <View style={styles.rest}>
      <View style={styles.restRow}>
        <TouchableOpacity onPress={() => onAdjust(-15)} style={styles.restSide} accessibilityRole="button" accessibilityLabel="15 seconds less rest"><Text style={[funText.line, styles.sub]}>−15s</Text></TouchableOpacity>
        <View style={styles.restMid}>
          <Text style={[funText.small, styles.sub]}>Rest</Text>
          <Text style={[funText.count, styles.ink]} maxFontSizeMultiplier={1.2} accessibilityLiveRegion="none">{clock}</Text>
          <PartnerRestTime />
        </View>
        <TouchableOpacity onPress={() => onAdjust(15)} style={styles.restSide} accessibilityRole="button" accessibilityLabel="15 seconds more rest"><Text style={[funText.line, styles.sub]}>+15s</Text></TouchableOpacity>
      </View>
      <View style={styles.restFoot}>
        {next ? (
          <TouchableOpacity onPress={onNext} style={styles.restNext} accessibilityRole="button" accessibilityLabel={`Next set ${next}. Tap to change`} testID="walkthrough-rest-next">
            <Text style={[funText.line, styles.sub]} numberOfLines={1}>Next set <Text style={styles.ink}>{next}</Text></Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={onSkip} style={styles.restNext} accessibilityRole="button" testID="walkthrough-skip-rest"><Text style={[funText.line, { color: FUN.light }]}>Skip</Text></TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scene: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  head: { paddingHorizontal: GUTTER + space[1], paddingTop: space[1], gap: space[1] },
  ink: { color: FUN.ink },
  sub: { color: FUN.sub },
  centre: { textAlign: 'center' },
  space: { flex: 1, minHeight: space[6] },
  members: { flexGrow: 0, marginHorizontal: -GUTTER - space[1], marginTop: space[1] },
  membersIn: { gap: space[2], paddingHorizontal: GUTTER + space[1] },
  member: { flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[3], paddingVertical: space[2], borderRadius: radius.pill, backgroundColor: withAlpha(FUN.night, 0.6), borderWidth: 1, borderColor: withAlpha(FUN.sub, 0.25) },
  memberOn: { borderColor: FUN.light, backgroundColor: withAlpha(FUN.road[1], 0.25) },
  beats: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: GUTTER + space[1] },
  tip: { paddingHorizontal: GUTTER + space[1] },
  add: { ...circle(space[6] + space[1]), alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: withAlpha(FUN.sub, 0.5) },
  numbers: { flexDirection: 'row', justifyContent: 'center', minHeight: FUN_SIZE.wheel * 3 + space[6], paddingBottom: space[2] },
  wheel: { flex: 1, alignItems: 'stretch' },
  rest: { flex: 1, justifyContent: 'center' },
  restRow: { flexDirection: 'row', alignItems: 'center' },
  restSide: { width: TOUCH_MIN * 2, minHeight: TOUCH_MIN, alignItems: 'center', justifyContent: 'center' },
  restMid: { flex: 1, alignItems: 'center' },
  restFoot: { flexDirection: 'row', justifyContent: 'center', gap: space[6] },
  restNext: { minHeight: TOUCH_MIN, justifyContent: 'center' },
});
