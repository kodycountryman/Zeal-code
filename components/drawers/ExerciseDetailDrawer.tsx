import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Share,
  useWindowDimensions,
} from 'react-native';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import MuscleMap from '@/components/exercise/MuscleMap';
import { EXERCISE_HOW_TO } from '@/mocks/exerciseHowTo';
import { PlatformIcon } from '@/components/PlatformIcon';
import ExerciseAnimationView from '@/components/ExerciseAnimationView';
import Svg, { Polyline, Circle as SvgCircle } from 'react-native-svg';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { onFill } from '@/theme/packs';
import PreferenceControl from '@/components/exercise/PreferenceControl';
import { useExercisePreference } from '@/hooks/useExercisePreference';
import { lbUnit } from '@/services/dumbbells';
import { useWorkoutTracking, type WorkoutLog } from '@/context/WorkoutTrackingContext';
import { withAlpha, ON_ACCENT, MUSCLE_MAP, DEMO_BG, WHITE } from '@/theme/color';
import Blur from '@/components/ui/Blur';
import type { WorkoutExercise } from '@/services/workoutEngine';
import { getZealExerciseDatabase } from '@/mocks/exerciseDatabase';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

/** The page overlaps the demo's bottom by this much; LIP_BAND of it shows as the glass band. */
const LIP_OVERLAP = 44;
const LIP_BAND = 7;

// ─── Helpers ────────────────────────────────────────────────────────────────

function fmt(s: string): string { return s.replace(/_/g, ' '); }

function generateSetup(ref: any): string {
  if (!ref) return 'Set up according to the exercise prescription.';
  const rawEquip: string[] = ref.equipment_required ?? ref.equipment ?? [];
  const equipment = rawEquip.filter((e: string) => e !== 'bodyweight');
  const equipStr = equipment.length > 0
    ? `Set up with ${equipment.map((e: string) => e.replace(/_/g, ' ')).join(' and ')}.`
    : 'No equipment required — bodyweight only.';
  const positionMap: Record<string, string> = {
    standing: 'Feet shoulder-width apart, spine tall.',
    seated: 'Sit upright, back supported, feet flat.',
    supine: 'Lie on your back, neutral spine.',
    prone: 'Lie face down, body fully extended.',
    incline: 'Set bench to target incline before loading.',
    decline: 'Set bench to decline, feet secured.',
    hanging: 'Grip bar shoulder-width, arms extended.',
    kneeling: 'Kneel, hips over knees, spine neutral.',
    quadruped: 'All fours — hands under shoulders, knees under hips.',
    side_lying: 'Lie on your side, body in a straight line.',
  };
  const posStr = positionMap[ref.position ?? ''] ?? '';
  const unilateral = (ref.is_unilateral ?? false) ? ' Unilateral — complete all reps before switching.' : '';
  return `${equipStr}${posStr ? ' ' + posStr : ''}${unilateral}`.trim();
}

function generateSteps(ref: any, exerciseName?: string): string[] {
  if (!ref) {
    if (exerciseName) return [
      `Get into starting position for ${exerciseName}.`,
      'Move with full control and intentional muscle engagement.',
      'Complete all reps maintaining consistent form.',
    ];
    return ['Set up with appropriate equipment.', 'Perform the movement with control.', 'Complete all prescribed reps.'];
  }

  if (ref.description && !ref.movement_pattern && !ref.movementPattern) {
    const desc: string = ref.description;
    const sentences = desc.split(/\.\s+/).map((s: string) => s.trim()).filter(Boolean);
    return sentences.slice(0, 4).map((s: string) => s.endsWith('.') ? s : `${s}.`);
  }

  const name = exerciseName || ref.name || 'this exercise';
  const pattern: string = ref.movement_pattern ?? ref.movementPattern ?? '';
  const position: string = ref.position ?? '';
  const rawEquip: string[] = ref.equipment_required ?? ref.equipment ?? [];
  const equip = rawEquip.filter((e: string) => e !== 'bodyweight');
  const primaryMuscles: string[] = ref.primary_muscles ?? ref.primaryMuscles ?? [];
  const isUnilateral: boolean = ref.is_unilateral ?? false;
  const isCompound: boolean = ref.is_compound ?? true;
  const difficulty: string = ref.difficulty_tier ?? 'intermediate';

  const mainEquip = equip.length > 0 ? fmt(equip[0]) : null;
  const primaryStr = primaryMuscles.slice(0, 2).map(fmt).join(' and ');

  const positionDesc: Record<string, string> = {
    standing: 'Stand hip-width, spine tall, core lightly braced.',
    seated: 'Sit upright, back flat against the pad, feet planted.',
    supine: 'Lie flat, neutral spine, head down, feet flat.',
    prone: 'Lie face down, body fully extended.',
    incline: 'Set bench to angle, sit back firmly against pad.',
    decline: 'Secure feet, lie back, spine neutral.',
    hanging: 'Hang full extension, shoulder-width grip.',
    kneeling: 'Kneel on mat, hips over knees, spine neutral.',
    quadruped: 'All fours — hands under shoulders, knees under hips.',
    side_lying: 'Lie on side, straight line head to heels.',
  };

  const steps: string[] = [];

  if (pattern === 'cardio') {
    if (mainEquip) steps.push(`Set up on the ${mainEquip} at target resistance.`);
    else steps.push('Establish pacing target before beginning.');
    steps.push('Warm up at easy pace for 60 seconds, then increase output.');
    steps.push('Hold target effort — steady breathing, consistent cadence.');
    steps.push('Ease off gradually in the final minute.');
    return steps;
  }

  if (pattern === 'mobility') {
    const posDesc = positionDesc[position];
    if (posDesc) steps.push(posDesc);
    steps.push(`Move into ${name} slowly — only to pain-free range.`);
    steps.push('Breathe deeply; exhale to soften and release each time.');
    if (isUnilateral) steps.push('Hold prescribed time, then mirror on the other side.');
    else steps.push('Hold end position with active muscular control.');
    return steps;
  }

  if (pattern === 'pilates') {
    steps.push('Find neutral spine, activate deep core (TVA) before moving.');
    steps.push(`Inhale to prepare, exhale to initiate ${name} — breath drives everything.`);
    steps.push('Precision over range: controlled always beats large and sloppy.');
    if (isUnilateral) steps.push('Complete reps one side, match quality before switching.');
    return steps;
  }

  if (pattern === 'plyometric') {
    steps.push('Athletic stance — knees soft, weight balanced, ready to explode.');
    steps.push(`Initiate ${name} generating maximal force in minimal time.`);
    steps.push('Land soft — absorb through ankles, knees, hips in sequence.');
    if (difficulty === 'advanced') steps.push('Minimize ground contact, reset explosively each rep.');
    else steps.push('Full reset between reps — quality first.');
    return steps;
  }

  if (pattern === 'carry') {
    if (mainEquip) steps.push(`Pick up the ${mainEquip} with firm neutral grip, brace before lifting.`);
    else steps.push('Firm grip on implement, core braced before moving.');
    steps.push('Shoulders packed, ribcage over hips — no lean.');
    steps.push('Deliberate pace, smooth steps, no lateral sway.');
    steps.push('Set down under control by hinging at the hips.');
    return steps;
  }

  const posDesc = positionDesc[position] ?? '';
  if (mainEquip && posDesc) {
    steps.push(`${mainEquip} in hand. ${posDesc}`);
  } else if (mainEquip) {
    steps.push(`Grip the ${mainEquip} and establish starting position.`);
  } else if (posDesc) {
    steps.push(posDesc);
  } else {
    steps.push(`Start position for ${name} — stable, balanced base.`);
  }

  if (isCompound) {
    steps.push('Belly breath in, brace core hard, stabilize before moving.');
  } else {
    steps.push(`Lock body still — only the target joint moves. ${primaryStr || 'Target muscle'} does all the work.`);
  }

  const movementCues: Record<string, string> = {
    push: `Press through full range — ${primaryStr || 'chest and shoulders'} drive it, not the joints.`,
    pull: `Lead with elbows toward body — ${primaryStr || 'lats and back'} pull, hands just hold.`,
    hinge: `Push hips back (not down) — load ${primaryStr || 'hamstrings and glutes'} through full stretch, back flat.`,
    squat: `Knees out in line with toes, load ${primaryStr || 'quads and glutes'} — reach parallel or full depth.`,
    lunge: `Drop back knee toward floor with control — ${primaryStr || 'glutes and quads'} drive every inch.`,
    rotation: `Core initiates the turn — ${primaryStr || 'obliques'} rotate, eyes and chest move together.`,
    isolation: `Full range at target joint, ${primaryStr || 'target muscle'} contracted deliberately — slow beats sloppy.`,
  };

  steps.push(movementCues[pattern] ?? `Full range of motion for ${name}, ${primaryStr || 'target muscles'} under tension.`);

  if (pattern === 'hinge') {
    steps.push('Drive hips forward to standing with hard glute squeeze — no lower back hyperextension.');
  } else if (isCompound) {
    steps.push(`Full extension at top — feel ${primaryStr || 'target muscles'} contract before reversing.`);
  } else {
    steps.push(`Pause at peak, squeeze hard, then return under full control.`);
  }

  if (isUnilateral) {
    steps.push('All reps on one side before switching — match quality on both.');
  } else if (difficulty === 'advanced') {
    steps.push('Slow negative — eccentric builds as much strength as the lift.');
  } else {
    steps.push('Control the negative — never let momentum or gravity take over.');
  }

  return steps.slice(0, 4);
}

function get1RMTip(pattern: string): string {
  const tips: Record<string, string> = {
    push: 'Train heavy triples weekly and use leg drive into the floor — the 1RM is a neural event, not just muscle size.',
    pull: 'Weighted pulls in the 3–5 rep range build your max fastest. Drive elbows to hips, not just chin over the bar.',
    hinge: 'Brace before the bar leaves the floor and lock your lats hard. Deficit pulls deepen your strength from the bottom.',
    squat: 'Work pause squats to kill the bounce and own the hole — that is where 1RMs are won or lost.',
    lunge: 'Heavy step-ups and split squats build single-leg power fast — bilateral max follows directly.',
    rotation: 'Anti-rotation loading and heavy landmine work build rotational ceiling strength quickly.',
    isolation: 'Add a 2-second pause at peak contraction and slow negatives — that is where isolation lifts grow their max.',
    plyometric: 'Increase power output with loaded jumps and depth drops at low volume — rate of force development is the ceiling.',
    cardio: 'Interval work near lactate threshold raises your aerobic ceiling and improves sustained output.',
    mobility: 'Gradually extend hold time and active range each session — mobility PRs come from daily consistency.',
  };
  return tips[pattern] ?? 'Work in the 1–3 rep range at 85–95% weekly to train your nervous system for max output.';
}

interface ExerciseHistoryPoint {
  date: string;
  orm: number;
  sets: { weight: number; reps: number }[];
}

function pointFrom(date: string, sets: { weight: number; reps: number }[]): ExerciseHistoryPoint {
  const orm = Math.round(Math.max(...sets.map((s) => s.weight * (1 + s.reps / 30))));
  return { date, orm, sets: sets.map(({ weight, reps }) => ({ weight, reps })) };
}

function getExerciseHistory(
  exerciseName: string,
  workoutHistory: WorkoutLog[],
): ExerciseHistoryPoint[] {
  const results: ExerciseHistoryPoint[] = [];
  for (const log of workoutHistory) {
    const exerciseLog = log.exercises.find(
      e => e.exerciseName.toLowerCase() === exerciseName.toLowerCase()
    );
    if (!exerciseLog) continue;
    const doneSets = exerciseLog.sets.filter(s => s.done && s.weight > 0 && s.reps > 0);
    if (doneSets.length === 0) continue;
    results.push(pointFrom(log.date, doneSets));
  }
  // Oldest to newest (history order isn't guaranteed).
  return results.sort((a, b) => a.date.localeCompare(b.date));
}

function fmtDate(d: string): string {
  const parts = d.split('-');
  if (parts.length < 3) return d;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // A day from an earlier year says which.
  const year = Number(parts[0]) === new Date().getFullYear() ? '' : ` '${parts[0].slice(2)}`;
  return `${months[parseInt(parts[1], 10) - 1]} ${parseInt(parts[2], 10)}${year}`;
}

// ─── Sparkline ───────────────────────────────────────────────────────────────

interface SparklineProps {
  data: ExerciseHistoryPoint[];
  accent: string;
  textMuted: string;
  textStrong: string;
  picked: number | null;
  onPick: (index: number) => void;
}

function Sparkline({ data, accent, textMuted, textStrong, picked, onPick }: SparklineProps) {
  const [containerWidth, setContainerWidth] = useState<number>(280);
  const graphHeight = 60;
  const padX = 10;
  const padY = 8;

  const minVal = Math.min(...data.map(d => d.orm));
  const maxVal = Math.max(...data.map(d => d.orm));
  const range = maxVal - minVal || 1;

  const pts = useMemo(() => data.map((d, i) => {
    const x = padX + (data.length > 1 ? (i / (data.length - 1)) : 0.5) * (containerWidth - padX * 2);
    const y = padY + (1 - (d.orm - minVal) / range) * (graphHeight - padY * 2);
    return { x, y, date: d.date, orm: d.orm };
  }), [data, containerWidth, minVal, range]);

  const polyPoints = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <View onLayout={e => setContainerWidth(e.nativeEvent.layout.width)} style={sparkStyles.container}>
      <Svg width={containerWidth} height={graphHeight} style={sparkStyles.svg}>
        {pts.length > 1 && (
          <Polyline
            points={polyPoints}
            fill="none"
            stroke={accent}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.9}
          />
        )}
        {pts.map((p, i) => (
          <SvgCircle
            key={i}
            cx={p.x}
            cy={p.y}
            r={picked === i ? 6 : 3.5}
            fill={accent}
          />
        ))}
      </Svg>
      <View style={sparkStyles.labelRow}>
        {pts.map((p, i) => (
          <Text key={i} style={[sparkStyles.label, { color: picked === i ? textStrong : textMuted }]}>
            {fmtDate(p.date)}
          </Text>
        ))}
      </View>
      <View style={sparkStyles.ormRow}>
        {pts.map((p, i) => (
          <Text key={i} style={[sparkStyles.ormLabel, { color: picked === i ? textStrong : textMuted }]}>
            {p.orm}
          </Text>
        ))}
      </View>
      {/* A column per day over the dot and its labels, so the whole strip is easy to tap. */}
      <View style={sparkStyles.taps}>
        {pts.map((p, i) => (
          <TouchableOpacity
            key={i}
            style={sparkStyles.tap}
            onPress={() => onPick(i)}
            accessibilityRole="button"
            accessibilityLabel={`${fmtDate(p.date)}, estimated max ${p.orm}. Show sets`}
            testID={`exercise-history-day-${i}`}
          />
        ))}
      </View>
    </View>
  );
}

const sparkStyles = StyleSheet.create({
  container: { width: '100%' },
  svg: { display: 'flex' },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[1] },
  label: { ...text.caption, textAlign: 'center', flex: 1 },
  ormRow: { flexDirection: 'row', justifyContent: 'space-between' },
  hint: { ...text.caption, textAlign: 'center', marginTop: space[2] },
  taps: { ...StyleSheet.absoluteFillObject, flexDirection: 'row' },
  tap: { flex: 1 },
  ormLabel: { ...text.caption, fontWeight: '600', textAlign: 'center', flex: 1 },
});

/** The graph, and under it the weight and reps of whichever day is tapped. */
function HistoryGraph({ data, accent, unit }: { data: ExerciseHistoryPoint[]; accent: string; unit: string }) {
  const { colors } = useZealTheme();
  const [picked, setPicked] = useState<number | null>(null);
  const day = picked !== null ? data[picked] : undefined;
  return (
    <View>
      <View style={styles.sparkWrap}>
        <Sparkline data={data} accent={accent} textMuted={colors.textMuted} textStrong={colors.text} picked={picked} onPick={(i) => setPicked((was) => (was === i ? null : i))} />
        <Text style={[sparkStyles.hint, { color: colors.textSecondary }]}>
          {day ? `What you did ${fmtDate(day.date)}` : 'Estimated 1-rep max. Tap a day to see your sets.'}
        </Text>
      </View>
      {day?.sets.map((set, i) => <ListRow key={i} label={`Set ${i + 1}`} value={`${set.weight} ${unit} × ${set.reps}`} />)}
    </View>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

interface Props {
  visible: boolean;
  exercise: WorkoutExercise | null;
  workoutStyle: string;
  onClose: () => void;
  /** Optional main action at the bottom, e.g. "Swap exercise" from inside a workout. */
  primaryAction?: { label: string; onPress: () => void };
}

/** The database entry behind a workout exercise (its id may carry a suffix). */
function findDbExercise(exercise: WorkoutExercise) {
  const db = getZealExerciseDatabase();
  const refId = (exercise.exerciseRef as any)?.id as string | undefined;
  if (refId) {
    const exact = db.find((z) => z.id === refId);
    if (exact) return exact;
  }
  let best: (typeof db)[number] | undefined;
  for (const z of db) {
    if (exercise.id.startsWith(z.id) && (!best || z.id.length > best.id.length)) best = z;
  }
  return best;
}

const titleCase = (m: string) => {
  const t = m.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export default function ExerciseDetailDrawer({ visible, exercise, workoutStyle, onClose, primaryAction }: Props) {
  const { colors, accent, isDark, look } = useZealTheme();
  // Glass drawers: the page is the sheet itself, so it starts under the picture instead of sliding over it.
  const { allGlass } = look.drawer;
  const ctx = useAppContext();
  const setPreference = useExercisePreference();
  const { workoutHistory, firstSessions, getExerciseSuggestion, exerciseLogs } = useWorkoutTracking();
  const { width } = useWindowDimensions();
  const styleAccent = look.styleHues[workoutStyle] ?? accent;

  if (!exercise) return null;

  const ref = exercise.exerciseRef as any;
  const dbEx = findDbExercise(exercise);
  // Choices are kept under the move's own id, not the id it has in one workout.
  const moveId: string = dbEx?.id ?? ref?.id ?? exercise.id;
  const pref = ctx.exercisePreferences[moveId] ?? 'neutral';

  const primaryMuscles: string[] = (ref?.primary_muscles ?? ref?.primaryMuscles ?? dbEx?.primary_muscles ?? []);
  const primarySet = new Set(primaryMuscles.map((m: string) => m.toLowerCase()));
  const secondaryMuscles: string[] = (ref?.secondary_muscles ?? ref?.secondaryMuscles ?? dbEx?.secondary_muscles ?? [])
    .filter((m: string) => !primarySet.has(m.toLowerCase()));
  const movementPattern: string = ref?.movement_pattern ?? ref?.movementPattern ?? '';

  // Hand-written steps when we have them, the generated ones otherwise.
  const steps = (dbEx && EXERCISE_HOW_TO[dbEx.id]) || generateSteps(ref, exercise.name);
  const equipDisplay = exercise.equipment === 'Bodyweight'
    ? 'Bodyweight'
    : exercise.equipment.replace(/_/g, ' ');

  const logged = getExerciseHistory(exercise.name, workoutHistory);
  // Where you started is always first, even once that workout has left the saved history.
  const first = firstSessions[exercise.name.toLowerCase()];
  const allHistory = first && (logged.length === 0 || first.date < logged[0].date) ? [pointFrom(first.date, first.sets), ...logged] : logged;
  const exerciseHistory = allHistory.length > 5 ? [allHistory[0], ...allHistory.slice(-4)] : allHistory;
  const hasHistory = allHistory.length > 0;
  const best = allHistory.reduce<ExerciseHistoryPoint | null>((top, h) => (!top || h.orm > top.orm ? h : top), null);
  // The same calculator that fills the workout, so these numbers agree with the rows.
  const suggestion = getExerciseSuggestion(exercise);
  const est1RM = suggestion.oneRepMax > 0 ? `~${Math.round(suggestion.oneRepMax)} lb` : '';
  const nextRow = exerciseLogs[exercise.id]?.sets.find((set) => !set.done);
  const targetWeight = nextRow ? nextRow.weight : hasHistory ? suggestion.suggestedWeight : 0;
  const targetReps = nextRow ? nextRow.reps : parseInt(exercise.reps, 10) || 0;

  const mediaUrl = exercise.mediaUrl || dbEx?.media_url || '';
  // Full sheet width; the demos are square.
  const heroWidth = width;

  // The map sits on its own darker backdrop (same as Workout Complete) so the body reads against it.
  const mapTone = MUSCLE_MAP[isDark ? 'dark' : 'light'];
  const mapProps = {
    primary: primaryMuscles,
    secondary: secondaryMuscles,
    accent: styleAccent,
    base: mapTone.silhouette,
    idle: mapTone.idle,
    labelColor: colors.textMuted,
  };

  const mapHero = (
    <View style={[styles.heroFallback, { backgroundColor: mapTone.card }]}>
      <MuscleMap {...mapProps} figureWidth={Math.round(heroWidth * 0.3)} />
    </View>
  );

  const subtitle = [
    primaryMuscles.slice(0, 3).map(titleCase).join(', '),
    equipDisplay.charAt(0).toUpperCase() + equipDisplay.slice(1),
  ].filter(Boolean).join('  ·  ');

  const share = () => {
    const how = steps.map((s: string, i: number) => `${i + 1}. ${s}`).join('\n');
    Share.share({
      message: `${exercise.name}\nWorks: ${primaryMuscles.map(titleCase).join(', ') || 'full body'}\n\n${how}\n\nFrom Zeal+`,
    }).catch(() => {});
  };

  const headerActions = (
    <View style={styles.headerActions}>
      <DrawerHeaderButton symbol="square.and.arrow.up" onPress={share} testID="exercise-share">
        <TouchableOpacity onPress={share} hitSlop={8} style={styles.fallbackShare} accessibilityLabel="Share">
          <Text style={[text.footnote, { color: colors.textSecondary, fontWeight: '600' }]}>Share</Text>
        </TouchableOpacity>
      </DrawerHeaderButton>
    </View>
  );

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title=""
      rightContent={headerActions}
      stackBehavior="push"
      groupedBackground
      bleed
      overlayHeader
      overlayFadeAfter={heroWidth - (allGlass ? 0 : LIP_OVERLAP)}
    >
        {/* ── Media hero: the demo runs edge to edge from the sheet's top; a muscle map when there's no demo ── */}
        <View style={{ width: heroWidth, height: heroWidth, backgroundColor: mediaUrl ? DEMO_BG : mapTone.card }}>
          {mediaUrl ? (
            <ExerciseAnimationView
              visible={visible}
              mediaUrl={mediaUrl}
              exerciseName={exercise.name}
              cardBg={DEMO_BG}
              radius={0}
              marginBottom={0}
              fade={false}
              fallback={mapHero}
            />
          ) : mapHero}
        </View>

        {/* ── The page slides up over the demo's bottom, its rounded top finished by a thin glass band ── */}
        <View style={allGlass ? undefined : styles.lipWrap}>
          {allGlass ? null : <Blur intensity={40} tint={isDark ? 'dark' : 'light'} style={[styles.lip, { backgroundColor: withAlpha(WHITE, 0.16), borderTopColor: withAlpha(WHITE, 0.7) }]} />}
          <View style={[styles.panel, { backgroundColor: allGlass ? 'transparent' : colors.background }]}>

        {/* ── Title ── */}
        <View style={styles.titleBlock}>
          <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={2}>{exercise.name}</Text>
          {subtitle ? <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>{subtitle}</Text> : null}
        </View>

        {/* ── How often it shows up ── */}
        <View style={styles.choice}>
          <PreferenceControl value={pref} onChange={(next) => { void setPreference(moveId, exercise.name, next); }} />
        </View>

        {/* ── How to ── */}
        <GroupedSection title="How to">
          {steps.map((step: string, idx: number) => (
            <View key={idx} style={styles.stepRow}>
              <View style={[styles.stepNum, { backgroundColor: look.paint ? accent : styleAccent }]}>
                <Text style={[styles.stepNumText, { color: onFill(look, ON_ACCENT) }]}>{idx + 1}</Text>
              </View>
              <Text style={[styles.stepText, { color: colors.text }]}>{step}</Text>
            </View>
          ))}
        </GroupedSection>

        {/* ── Muscles ── */}
        <GroupedSection title="Muscles worked">
          {mediaUrl ? (
            <View style={[styles.mapWrap, { backgroundColor: mapTone.card }]}>
              <MuscleMap {...mapProps} figureWidth={120} />
            </View>
          ) : null}
          {primaryMuscles.length > 0 ? (
            <LegendRow dot={styleAccent} label="Primary" value={primaryMuscles.map(titleCase).join(', ')} />
          ) : null}
          {secondaryMuscles.length > 0 ? (
            <LegendRow dot={styleAccent} dim label="Secondary" value={secondaryMuscles.map(titleCase).join(', ')} />
          ) : null}
        </GroupedSection>

        {/* ── History ── */}
        <GroupedSection
          title="Your history"
          footer={!hasHistory ? 'Complete this exercise to start tracking it.' : undefined}
        >
          {hasHistory ? <HistoryGraph key={exercise.id} data={exerciseHistory} accent={styleAccent} unit={lbUnit(exercise)} /> : null}
          <ListRow label="Est. 1RM now" value={est1RM || '—'} />
          {best ? <ListRow label="Best est. 1RM" value={`${best.orm} lb · ${fmtDate(best.date)}`} /> : null}
          {targetWeight > 0 ? <ListRow label={nextRow ? 'Today' : 'Next target'} value={`${targetWeight} ${lbUnit(exercise)} × ${targetReps}`} /> : null}
        </GroupedSection>

        {primaryAction ? (
          <Button label={primaryAction.label} onPress={primaryAction.onPress} size="lg" fullWidth testID="exercise-primary-action" />
        ) : null}
          </View>
        </View>
    </Drawer>
  );
}

function LegendRow({ dot, label, value, dim }: { dot: string; label: string; value: string; dim?: boolean }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.legendRow}>
      <View style={[styles.legendDot, { backgroundColor: dot, opacity: dim ? 0.45 : 1 }]} />
      <Text style={[styles.legendLabel, { color: colors.text }]}>{label}</Text>
      <View style={{ flex: 1 }} />
      <Text style={[styles.legendValue, { color: colors.textSecondary }]} numberOfLines={2}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  fallbackShare: { height: 34, paddingHorizontal: space[2], alignItems: 'center', justifyContent: 'center' },
  heroFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // How far the page rises over the demo, and the glass band showing above it.
  lipWrap: { marginTop: -LIP_OVERLAP },
  lip: {
    position: 'absolute', top: 0, left: 0, right: 0, height: LIP_OVERLAP,
    borderTopLeftRadius: radius.card + LIP_BAND, borderTopRightRadius: radius.card + LIP_BAND,
    borderTopWidth: StyleSheet.hairlineWidth, overflow: 'hidden',
  },
  panel: {
    marginTop: LIP_BAND,
    borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card,
    paddingHorizontal: drawerNative.gutter, paddingTop: space[5], paddingBottom: drawerNative.contentBottom,
  },
  titleBlock: { marginBottom: space[3], paddingHorizontal: space[1] },
  choice: { marginBottom: drawerNative.sectionGap },
  exerciseName: { ...text.largeTitle },
  subtitle: { ...text.subhead, marginTop: space[1] },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[3] },
  stepNum: { width: 24, height: 24, borderRadius: radius.sub, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { ...text.footnote, fontWeight: '700' },
  stepText: { ...text.body, flex: 1 },
  mapWrap: { paddingVertical: space[4], alignItems: 'center' },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[3], minHeight: drawerNative.rowMinHeight },
  legendDot: { width: 10, height: 10, borderRadius: radius.bar },
  legendLabel: { ...text.body },
  legendValue: { ...text.body, textAlign: 'right', maxWidth: '62%' },
  sparkWrap: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4] },
});
