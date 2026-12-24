// Fun Mode's List: the whole workout as one winding line, a beat for every set, lit as they are logged.
// Tapping an exercise opens the same logging panel the normal list uses, so single sets are edited there.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type ViewProps } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import { beatColor, beatPath } from '@/components/fun/FunBeats';
import { useAppContext } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { formatStepTarget, planSession, type SessionStep } from '@/services/workoutSession';
import type { GeneratedWorkout, WorkoutExercise } from '@/services/workoutEngine';
import { FUN, funText } from '@/theme/fun';
import { iconSize, space, TOUCH_MIN } from '@/theme/shape';

/** Stands in for the list's card: the line sits straight on the night. */
export function FunPanel({ padded: _padded, ...rest }: ViewProps & { padded?: boolean }) {
  return <View {...rest} />;
}

/** The line runs this far in from each side, turns with this radius, and crosses this far down each row. */
const EDGE = 10;
const TURN = 24;
const MID = 34;

type Step = SessionStep & { done: boolean };
interface Row { ex: WorkoutExercise; steps: Step[]; first: number; tag: string | null }

interface Props {
  workout: GeneratedWorkout;
  openId: string | null;
  metaLine: (ex: WorkoutExercise) => string;
  onToggle: (id: string, ex: WorkoutExercise) => void;
  onInfo: (ex: WorkoutExercise) => void;
  onLog: (id: string, setIndex: number, ex: WorkoutExercise) => void;
  onRowLayout: (id: string, layout: { y: number; height: number }) => void;
  renderPanel: (ex: WorkoutExercise) => React.ReactNode;
}

const TAGS: Record<string, string> = { superset: 'Superset', circuit: 'Circuit', rounds: 'Rounds' };

export function FunWorkoutLine({ workout, openId, metaLine, onToggle, onInfo, onLog, onRowLayout, renderPanel }: Props) {
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const [width, setWidth] = useState(0);
  const { rows, total, done, now } = useMemo(() => {
    const plan = planSession(workout, tracking.previewSets, ctx.restBetweenSets, tracking.previewWarmups);
    const steps = plan.allSteps as Step[];
    let first = 0;
    const out: Row[] = workout.workout.map((ex) => {
      const own = steps.filter((s) => s.exercise.id === ex.id).sort((a, b) => a.round - b.round);
      const mates = ex.groupId ? workout.workout.filter((e) => e.groupId === ex.groupId) : [];
      const row = { ex, steps: own, first, tag: mates.length > 1 && ex.groupType ? `${TAGS[ex.groupType] ?? 'Group'} ${String.fromCharCode(65 + mates.indexOf(ex))}` : null };
      first += own.length;
      return row;
    });
    const shown = out.flatMap((r) => r.steps);
    // The next set in the order the session runs, which alternates through a superset.
    return { rows: out, total: first, done: shown.filter((s) => s.done).length, now: steps.find((s) => !s.done && shown.includes(s)) ?? null };
  }, [workout, tracking.previewSets, tracking.previewWarmups, ctx.restBetweenSets]);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} testID="fun-workout-line">
      <View style={styles.count} accessible accessibilityLabel={`${done} of ${total} sets done`}>
        <Text style={[funText.big, styles.ink]}>{done}</Text>
        <Text style={[funText.line, styles.sub, styles.of]}>{`of ${total} sets`}</Text>
      </View>
      {width > 0 ? rows.map((row, i) => (
        <LineRow key={row.ex.id} row={row} index={i} reached={i > 0 && rows[i - 1].steps.length > 0 && rows[i - 1].steps.every((s) => s.done)} last={i === rows.length - 1} total={total} width={width} now={now?.exercise.id === row.ex.id ? now : null}
          open={openId === row.ex.id} meta={metaLine(row.ex)} onToggle={onToggle} onInfo={onInfo} onLog={onLog} onRowLayout={onRowLayout}
          panel={openId === row.ex.id ? renderPanel(row.ex) : null} />
      )) : null}
    </View>
  );
}

function LineRow({ row, index, reached, last, total, width, now, open, meta, onToggle, onInfo, onLog, onRowLayout, panel }: {
  row: Row; index: number; /** The exercise before is done, so the light runs on into this one. */ reached: boolean; last: boolean; total: number; width: number; now: Step | null; open: boolean; meta: string; panel: React.ReactNode;
} & Pick<Props, 'onToggle' | 'onInfo' | 'onLog' | 'onRowLayout'>) {
  const [height, setHeight] = useState(0);
  const { ex, steps, first, tag } = row;
  const way = index % 2 === 0 ? 1 : -1;
  const from = way > 0 ? EDGE : width - EDGE, to = width - from;
  const a = from + way * TURN, b = to - way * TURN;
  const seg = (b - a) / Math.max(1, steps.length);
  const tall = Math.min(20, Math.abs(seg) * 0.8);
  const all = steps.length > 0 && steps.every((s) => s.done);
  const lead = index === 0 ? steps.some((s) => s.done) || !!now : reached;
  const at = steps.filter((s) => s.done).length;

  const draw = (d: string, lit: boolean, color: string, key: string, glow = false) => (
    <React.Fragment key={key}>
      {glow ? <Path d={d} stroke={color} strokeWidth={9} strokeOpacity={0.3} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
      <Path d={d} stroke={lit ? color : FUN.sub} strokeWidth={glow ? 3 : 2.4} strokeOpacity={lit ? 1 : 0.32} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </React.Fragment>
  );

  return (
    <View onLayout={(e) => { setHeight(e.nativeEvent.layout.height); onRowLayout(ex.id, { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }); }}>
      {height > 0 ? (
        <Svg pointerEvents="none" width={width} height={height} style={styles.line}>
          {draw(index === 0 ? `M${from} ${MID} L${a} ${MID}` : `M${from} 0 V${MID - TURN} Q${from} ${MID} ${a} ${MID}`, lead, beatColor(first, total), 'in')}
          {steps.map((s, j) => {
            const x = a + seg * j;
            const current = now?.key === s.key;
            return draw(`M${x} ${MID} ${beatPath(x + seg / 2, MID, tall * (s.warmup ? 0.55 : current ? 1.15 : 0.85), way)} L${x + seg} ${MID}`, s.done || current, beatColor(first + j, total), s.key, current);
          })}
          {last
            ? <Circle cx={b} cy={MID} r={5} fill={all ? beatColor(total - 1, total) : FUN.night} stroke={all ? beatColor(total - 1, total) : FUN.sub} strokeWidth={2} />
            : draw(`M${b} ${MID} Q${to} ${MID} ${to} ${MID + TURN} V${height}`, all, beatColor(first + steps.length - 1, total), 'out')}
        </Svg>
      ) : null}
      <TouchableOpacity onPress={() => onToggle(ex.id, ex)} onLongPress={() => onInfo(ex)} activeOpacity={0.7} style={styles.tap} testID={`fun-line-${index}`}
        accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${tag ? `${tag}, ` : ''}${ex.name}, ${meta}, ${all ? 'done' : `${at} of ${steps.length} sets done`}`} accessibilityHint="Opens its sets">
        <View style={styles.words}>
          {tag ? <Text style={[funText.small, { color: FUN.light }]}>{tag}</Text> : null}
          <Text style={[funText.name, { color: all ? FUN.sub : FUN.ink }]} numberOfLines={2}>{ex.name}</Text>
          <Text style={[funText.small, styles.sub]} numberOfLines={1}>{meta}</Text>
        </View>
        {all ? <PlatformIcon name="check" size={iconSize.md} color={FUN.ready} strokeWidth={3} />
          : <Text style={[funText.small, { color: now ? FUN.ink : FUN.sub }]}>{now ? (now.warmup ? 'Warm-up' : `Set ${now.setIndex + 1} of ${now.setCount}`) : at ? `${at} of ${steps.length}` : ''}</Text>}
      </TouchableOpacity>
      {now && !open ? (
        <View style={styles.log}>
          <Button variant="primary" icon="check" label={`Log ${formatStepTarget(now)}`} fullWidth onPress={() => onLog(ex.id, now.setIndex, ex)} testID="fun-log-set" />
        </View>
      ) : null}
      {panel ? <View style={styles.panel}>{panel}</View> : null}
    </View>
  );
}

const SIDE = EDGE + TURN;
const styles = StyleSheet.create({
  ink: { color: FUN.ink },
  sub: { color: FUN.sub },
  count: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2], paddingHorizontal: space[1] },
  of: { paddingBottom: space[1] },
  line: { position: 'absolute', top: 0, left: 0 },
  tap: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingTop: MID + space[4], paddingHorizontal: SIDE, paddingBottom: space[3], minHeight: MID + TOUCH_MIN },
  words: { flex: 1 },
  log: { paddingHorizontal: SIDE, paddingBottom: space[4] },
  panel: { paddingHorizontal: space[5], paddingBottom: space[4] },
});
