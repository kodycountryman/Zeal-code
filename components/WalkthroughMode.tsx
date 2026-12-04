import { usePartnerSetValues } from '@/components/PartnerSetLine';
import { PartnerRestTime } from '@/components/PartnerRestPill';
import type { Partner } from '@/services/partners';
import { useActivePartner } from '@/services/partners';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  Platform,
  LayoutAnimation,
  UIManager,
  Animated,
  Easing,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import WheelPicker from '@/components/WheelPicker';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, useWorkoutElapsed, useRestTimeRemaining } from '@/context/WorkoutTrackingContext';
import type { GeneratedWorkout, WorkoutExercise } from '@/services/workoutEngine';
import {
  planSession,
  formatStepTarget,
  type SessionGroup,
  type SessionStep,
} from '@/services/workoutSession';
import { FONT, text, TYPE_SIZE } from '@/theme/type';
import { restProgressColor } from '@/utils/restColor';
import { GlassButton, isGlassButtonAvailable } from '@/modules/zeal-native-sheet/src';
import { useNativeUI } from '@/services/breakers';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection } from '@/components/drawers/GroupedList';
import { drawerNative } from '@/theme/drawer';
import { space, radiusStep, radius } from '@/theme/shape';
import { WHITE, white, black } from '@/theme/color';
import { sayWorkout } from '@/services/workoutVoice';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ─────────────────────────────────────────────────────────────────
// Walk-through mode — a guided, one-set-at-a-time view of a live workout.
//
//   top      List · movement progress · elapsed (left) / this exercise (right)
//   middle   exercise title, set dots, and either the rest ring (while resting)
//            or the movement's context (superset pair, circuit rail, last time)
//   bottom   weight/reps tiles (tap to open the wheel) · Up Next · Log Set ·
//            small back / next-movement controls
//
// What's next always comes from the session engine (services/workoutSession),
// the same source the list and the Live Activity use. Supersets alternate A→B
// with no rest between them; rest starts after the round's last movement.
// EMOM blocks switch to a minute clock.
// ─────────────────────────────────────────────────────────────────

// Wheel ranges mirror the compact log panel in workout.tsx so both modes
// always present identical pickers.
const WEIGHT_VALUES = Array.from({ length: 201 }, (_, i) => i * 5);
const DUMBBELL_WEIGHT_VALUES = Array.from({ length: 401 }, (_, i) => i * 2.5);
const REPS_VALUES = Array.from({ length: 50 }, (_, i) => i + 1);
const TIME_VALUES_SECONDS = Array.from({ length: 121 }, (_, i) => i * 5);

// Circuits longer than this show the active movement, the next two, and a count.
const RAIL_VISIBLE = 4;

interface Props {
  visible: boolean;
  workout: GeneratedWorkout;
  accent: string;
  onClose: () => void;
  /** The list's set-done handler (starts the workout, rest timer, superset rest skip). */
  onToggleSet: (exId: string, setIdx: number, exercise?: WorkoutExercise) => void;
}

function formatClock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatHold(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m > 0 ? `${m}:${String(sec).padStart(2, '0')}` : `${sec}s`;
}

function tap(style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) {
  if (Platform.OS !== 'web') void Haptics.impactAsync(style);
}

function isEmomGroup(workout: GeneratedWorkout, group: SessionGroup): boolean {
  return (workout.metconFormat ?? '').toUpperCase() === 'EMOM'
    && group.exercises.length > 0
    && (group.groupType === 'rounds' || group.groupType === 'circuit');
}

export default function WalkthroughMode({ visible, workout, accent, onClose, onToggleSet }: Props) {
  const { colors, isDark } = useZealTheme();
  const ctx = useAppContext();
  const insets = useSafeAreaInsets();
  const tracking = useWorkoutTracking();
  const elapsed = useWorkoutElapsed();
  const restRemaining = useRestTimeRemaining();
  const restActive = tracking.isRestActive && restRemaining > 0;
  const partner = useActivePartner();

  const plan = useMemo(
    () => planSession(workout, tracking.previewSets, ctx.restBetweenSets),
    [workout, tracking.previewSets, ctx.restBetweenSets],
  );
  const groups = plan.groups;

  const stepsOf = useCallback(
    (g: SessionGroup) => plan.allSteps.filter(s => s.group.key === g.key),
    [plan],
  );
  const isGroupDone = useCallback((g: SessionGroup) => stepsOf(g).every(s => s.done), [stepsOf]);

  const [groupIndex, setGroupIndex] = useState(0);
  const [howToVisible, setHowToVisible] = useState(false);

  // On open: jump to the first movement that still has work left.
  useEffect(() => {
    if (!visible) return;
    const firstIncomplete = groups.findIndex(g => !isGroupDone(g));
    setGroupIndex(firstIncomplete === -1 ? Math.max(0, groups.length - 1) : firstIncomplete);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const index = Math.min(groupIndex, Math.max(0, groups.length - 1));
  const group = groups[index];
  const isLast = index >= groups.length - 1;
  const groupSteps = useMemo(() => (group ? stepsOf(group) : []), [group, stepsOf]);
  const target = groupSteps.find(s => !s.done) ?? null;
  const allDone = !!group && !target;
  const emom = !!group && isEmomGroup(workout, group);

  // Make sure the on-screen movements have logs the wheels can edit.
  useEffect(() => {
    if (!visible || !group) return;
    group.exercises.forEach(ex => tracking.initExerciseLog(ex));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, group?.key]);

  // Auto-advance once a movement's last set is logged. The rest keeps running,
  // so the next movement's weight is on screen while setting up equipment.
  const advancedForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!visible || !group || !allDone || isLast || emom) return;
    if (advancedForRef.current === group.key) return;
    advancedForRef.current = group.key;
    const t = setTimeout(() => {
      setGroupIndex(i => Math.min(i + 1, groups.length - 1));
      tap();
    }, 450);
    return () => clearTimeout(t);
  }, [visible, group, allDone, isLast, emom, groups.length]);

  // ── Editing the target set (tap a tile to open its wheel) ─────────────
  const [activeField, setActiveField] = useState<'weight' | 'reps' | 'pWeight' | 'pReps' | null>(null);
  const [pendingApply, setPendingApply] = useState<{ exId: string; setIdx: number; field: 'weight' | 'reps'; value: number } | null>(null);
  useEffect(() => {
    setActiveField(null);
    setPendingApply(null);
  }, [target?.key]);

  const toggleField = useCallback((field: 'weight' | 'reps' | 'pWeight' | 'pReps') => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setActiveField(prev => (prev === field ? null : field));
  }, []);

  const editValue = useCallback((field: 'weight' | 'reps', value: number) => {
    if (!target) return;
    // The wheel reports its value when it settles, including on mount: only real changes count.
    if ((field === 'weight' ? target.weight : target.reps) === value) return;
    tracking.updateSetLog(target.exercise.id, target.setIndex, field, value);
    setPendingApply({ exId: target.exercise.id, setIdx: target.setIndex, field, value });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, tracking.updateSetLog]);

  const applyToRemaining = useCallback(() => {
    if (!pendingApply) return;
    tracking.applyValueToRemainingSets(pendingApply.exId, pendingApply.setIdx, pendingApply.field, pendingApply.value);
    setPendingApply(null);
    tap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingApply, tracking.applyValueToRemainingSets]);

  const handleLog = useCallback(() => {
    if (!target) return;
    setActiveField(null);
    tap(Haptics.ImpactFeedbackStyle.Medium);
    onToggleSet(target.exercise.id, target.setIndex, target.exercise);
  }, [target, onToggleSet]);

  const goPrev = useCallback(() => { setGroupIndex(i => Math.max(0, i - 1)); tap(); }, []);
  const goNext = useCallback(() => {
    if (isLast) { onClose(); return; }
    setGroupIndex(i => Math.min(i + 1, groups.length - 1));
    tap();
  }, [isLast, onClose, groups.length]);

  const hasStageForAnim = restActive;
  useLayoutEffect(() => {
    // Ease the title/tiles block between centered and docked-low when a rest starts or ends.
    LayoutAnimation.configureNext(LayoutAnimation.create(260, 'easeInEaseOut', 'opacity'));
  }, [hasStageForAnim]);

  if (!group) return null;

  const groupLabel = emom ? 'EMOM'
    : group.groupType === 'superset' ? 'SUPERSET'
    : group.groupType === 'circuit' ? 'CIRCUIT'
    : group.groupType === 'rounds' ? 'ROUNDS'
    : null;
  const isGroup = group.exercises.length > 1;

  const focusStep: SessionStep = target ?? groupSteps[groupSteps.length - 1];
  const title = focusStep?.exercise.name ?? group.exercises[0].name;

  // Dots: sets for a single movement, rounds for a superset/circuit.
  const rounds = Math.max(0, ...groupSteps.map(s => s.round + 1));
  const dots = isGroup
    ? Array.from({ length: rounds }, (_, r) => ({
        done: groupSteps.filter(s => s.round === r).every(s => s.done),
        current: !!target && target.round === r,
      }))
    : groupSteps.map(s => ({ done: s.done, current: !!target && target.key === s.key }));

  // Up next: the superset partner / next station, else the next movement.
  const upNext = ((): { label: string; title: string } | null => {
    if (!target) return null;
    const after = plan.allSteps.slice(plan.allSteps.findIndex(s => s.key === target.key) + 1).find(s => !s.done);
    if (!after) return null;
    if (after.exercise.id === target.exercise.id) {
      // Same movement's next set: show the next movement instead.
      const nextOther = plan.allSteps.find(s => !s.done && s.group.key !== group.key && plan.allSteps.indexOf(s) > plan.allSteps.indexOf(after));
      if (!nextOther) return null;
      return { label: 'NEXT EXERCISE', title: nextOther.exercise.name };
    }
    const sameGroup = after.group.key === group.key;
    return {
      label: sameGroup ? (group.groupType === 'superset' ? 'THEN' : 'NEXT STATION') : 'NEXT EXERCISE',
      title: after.exercise.name,
    };
  })();

  const lastTime = (() => {
    if (!target || isGroup) return null;
    const last = tracking.getLastSetsForExercise(target.exercise.name).find(s => s.done);
    if (!last) return null;
    return formatStepTarget({ weight: last.weight, reps: last.reps, showWeight: target.showWeight, metric: target.metric });
  })();

  const muted = isDark ? white(0.14) : black(0.1);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, {
        backgroundColor: colors.background,
        paddingTop: Math.max(insets.top, 16) + 2,
        paddingBottom: Math.max(insets.bottom, 12),
      }]}>
        {/* Movement progress: a thin segmented line across the top. */}
        <View style={styles.progressLine} accessibilityLabel={`Movement ${index + 1} of ${groups.length}`}>
          {groups.map((g, i) => (
            <View
              key={g.key}
              style={[styles.movementSeg, {
                backgroundColor: i === index ? accent : isGroupDone(g) ? `${accent}70` : muted,
              }]}
            />
          ))}
        </View>

        {/* ── Header: clock centered, mode switch right (mirrors the list header) ── */}
        <View style={styles.header}>
          {/* Elapsed sits just left of the mode switch, no pill around it. */}
          <Text style={[styles.clockValue, { color: colors.textSecondary }]}>{formatClock(elapsed)}</Text>
          {isGlassButtonAvailable ? (
            <GlassButton
              title="List"
              symbol="checklist"
              kind="secondary"
              size="small"
              onPress={onClose}
              testID="walkthrough-close"
              accessibilityLabel="Back to list"
            />
          ) : (
            <TouchableOpacity
              onPress={onClose}
              style={[styles.listBtn, { backgroundColor: colors.card }]}
              activeOpacity={0.7}
              testID="walkthrough-close"
              accessibilityLabel="Back to list"
            >
              <PlatformIcon name="list-checks" size={15} color={colors.textSecondary} />
              <Text style={[styles.listBtnText, { color: colors.textSecondary }]}>List</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── Main: [stage] + the title/dots/tiles block ──
            Idle: the block is centered in the space. Resting (or a superset rail):
            the stage takes the top and the block docks low, next to the thumb. */}
        {(() => {
          const stage = emom ? (
            <EmomPanel
              workout={workout}
              group={group}
              steps={groupSteps}
              accent={accent}
              visible={visible}
              onFinished={() => { if (!isLast) setGroupIndex(i => i + 1); }}
            />
          ) : restActive ? (
            <RestRing
              remaining={restRemaining}
              endsAtRef={tracking.restEndsAtRef}
              total={tracking.restTimeTotal || restRemaining}
              accent={accent}
              onSkip={() => { tracking.cancelRestTimer(); tap(); }}
              onAdjust={(d) => { tracking.adjustRestTimer(d); tap(); }}
            />
          ) : allDone ? (
            <View style={styles.complete}>
              <View style={[styles.completeCircle, { backgroundColor: `${accent}20` }]}>
                <PlatformIcon name="check" size={36} color={accent} strokeWidth={2.5} />
              </View>
              <Text style={[styles.completeText, { color: colors.text }]}>
                {isGroup ? 'Round complete' : 'Movement complete'}
              </Text>
              {!isLast && <Text style={[styles.completeSub, { color: colors.textSecondary }]}>Moving on…</Text>}
            </View>
          ) : isGroup ? (
            <GroupRail group={group} steps={groupSteps} target={target} accent={accent} />
          ) : null;

          const block = (
            <View style={styles.block}>
              {groupLabel && (
                <Text style={[styles.groupLabel, { color: accent }]}>{groupLabel}</Text>
              )}
              <View style={styles.titleRow}>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {emom ? `${workout.metconTimeCap ?? group.exercises.length} min EMOM` : title}
                </Text>
                {!emom && (
                  isGlassButtonAvailable ? (
                    <GlassButton
                      symbol="play.fill"
                      kind="secondary"
                      size="small"
                      diameter={34}
                      onPress={() => setHowToVisible(true)}
                      testID="walkthrough-howto"
                      accessibilityLabel={`How to do ${title}`}
                    />
                  ) : (
                    <TouchableOpacity
                      onPress={() => setHowToVisible(true)}
                      style={[styles.howToBtn, { backgroundColor: colors.card }]}
                      accessibilityLabel={`How to do ${title}`}
                    >
                      <PlatformIcon name="play" size={14} color={colors.textSecondary} />
                    </TouchableOpacity>
                  )
                )}
              </View>

              {!emom && dots.length > 0 && (
                <View style={styles.dotsRow}>
                  {dots.map((d, i) => (
                    d.current
                      ? <PulsingDot key={i} color={accent} />
                      : <View key={i} style={[styles.dot, { backgroundColor: d.done ? accent : muted }]} />
                  ))}
                  {target && !isGroup && (
                    <TouchableOpacity
                      onPress={() => tracking.addSet(target.exercise.id)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityLabel="Add a set"
                      style={[styles.addDot, { borderColor: muted }]}
                    >
                      <PlatformIcon name="plus" size={9} color={colors.textMuted} />
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {!emom && !restActive && lastTime && !isGroup && (
                <Text style={[styles.lastTime, { color: colors.textMuted }]}>Last time · {lastTime}</Text>
              )}

              {!emom && target && (
                <View style={styles.tiles}>
                  {target.showWeight && (
                    <ValueTile
                      label="WEIGHT"
                      unit="lb"
                      values={(target.exercise.equipment ?? '').toLowerCase().includes('dumbbell') ? DUMBBELL_WEIGHT_VALUES : WEIGHT_VALUES}
                      value={target.weight}
                      onChange={(v) => editValue('weight', v)}
                      open={activeField === 'weight'}
                      onToggle={() => toggleField('weight')}
                      accent={accent}
                    />
                  )}
                  <ValueTile
                    label={target.metric === 'hold' ? 'HOLD' : target.metric === 'cals' ? 'CALS' : target.metric === 'dist' ? 'DIST' : 'REPS'}
                    values={target.metric === 'hold' ? TIME_VALUES_SECONDS : REPS_VALUES}
                    value={target.reps}
                    onChange={(v) => editValue('reps', v)}
                    open={activeField === 'reps'}
                    onToggle={() => toggleField('reps')}
                    accent={accent}
                    formatValue={target.metric === 'hold' ? formatHold : undefined}
                  />
                </View>
              )}

              {!emom && target && partner ? (
                <PartnerTiles
                  partner={partner}
                  target={target}
                  accent={accent}
                  activeField={activeField}
                  toggleField={toggleField}
                />
              ) : null}
            </View>
          );

          if (emom) {
            return (
              <ScrollView style={styles.flex} contentContainerStyle={styles.emomScroll} showsVerticalScrollIndicator={false}>
                {block}
                {stage}
              </ScrollView>
            );
          }
          return stage ? (
            <View style={styles.main}>
              <ScrollView style={styles.flex} contentContainerStyle={styles.stage} showsVerticalScrollIndicator={false}>
                {stage}
              </ScrollView>
              {block}
            </View>
          ) : (
            <View style={[styles.main, styles.mainCentered]}>{block}</View>
          );
        })()}

        {/* ── Bottom: apply · up next (while resting) · log ── */}
        {!emom && target && (
          <View style={styles.bottom}>
            {pendingApply && (
              <TouchableOpacity
                onPress={applyToRemaining}
                style={[styles.applyPill, { backgroundColor: `${accent}14` }]}
                activeOpacity={0.8}
              >
                <PlatformIcon name="copy" size={13} color={accent} />
                <Text style={[styles.applyPillText, { color: accent }]}>
                  Use {pendingApply.field === 'weight' ? `${pendingApply.value} lb` : `${pendingApply.value}`} for remaining sets
                </Text>
              </TouchableOpacity>
            )}

            {/* Up next: a quiet line above Log Set, shown only while resting. */}
            {upNext && restActive && (
              <Text
                style={[styles.upNext, { color: colors.textMuted }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                <Text style={styles.upNextLabel}>{upNext.label}  </Text>
                <Text style={{ color: colors.textSecondary }}>{upNext.title}</Text>
              </Text>
            )}

            <TouchableOpacity
              onPress={handleLog}
              style={[styles.logBtn, { backgroundColor: accent }]}
              activeOpacity={0.85}
              testID="walkthrough-log-set"
              accessibilityLabel={`Log set: ${formatStepTarget(target)}`}
            >
              <PlatformIcon name="check" size={22} color={WHITE} strokeWidth={3} />
              <Text style={styles.logBtnText}>Log Set</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.nav}>
          {isGlassButtonAvailable ? (
            <>
              <GlassButton
                symbol="chevron.left"
                kind="secondary"
                size="small"
                diameter={34}
                disabled={index === 0}
                onPress={goPrev}
                accessibilityLabel="Previous movement"
              />
              <GlassButton
                title={isLast ? 'Done' : 'Next movement'}
                kind="secondary"
                size="small"
                onPress={goNext}
                testID="walkthrough-next"
              />
            </>
          ) : (
            <>
              <TouchableOpacity
                onPress={goPrev}
                disabled={index === 0}
                style={[styles.navBack, { backgroundColor: colors.card, opacity: index === 0 ? 0.35 : 1 }]}
                activeOpacity={0.7}
                accessibilityLabel="Previous movement"
              >
                <PlatformIcon name="chevron-left" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={goNext}
                style={[styles.navNext, { backgroundColor: colors.card }]}
                activeOpacity={0.7}
                testID="walkthrough-next"
              >
                <Text style={[styles.navNextText, { color: colors.textSecondary }]}>
                  {isLast ? 'Done' : 'Next movement'}
                </Text>
                {!isLast && <PlatformIcon name="chevron-right" size={14} color={colors.textSecondary} />}
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
      <HowToSheet
        visible={howToVisible}
        onClose={() => setHowToVisible(false)}
        exercise={focusStep?.exercise ?? group.exercises[0]}
        accent={accent}
      />
    </Modal>
  );
}

// ─── Pieces ──────────────────────────────────────────────────────

/**
 * "How to" sheet for the movement on screen: its GIF/video still (mediaUrl) when
 * the exercise has one, plus its coaching notes. Exercises without media show the
 * notes alone, so the button always has something to open.
 */
function HowToSheet({
  visible, onClose, exercise, accent,
}: {
  visible: boolean;
  onClose: () => void;
  exercise: WorkoutExercise;
  accent: string;
}) {
  const { colors } = useZealTheme();
  const insets = useSafeAreaInsets();
  const cues = (exercise.notes ?? '').split(/\n|(?<=\.)\s+/).map(c => c.trim()).filter(c => c && c.toLowerCase() !== exercise.name.toLowerCase());
  const nativeSheets = useNativeUI('sheets');
  const media = exercise.mediaUrl ? (
    <Image source={{ uri: exercise.mediaUrl }} style={[styles.howToMedia, { backgroundColor: colors.card }]} contentFit="contain" autoplay />
  ) : (
    <View style={[styles.howToMedia, styles.howToMediaEmpty, { backgroundColor: colors.card }]}>
      <PlatformIcon name="play" size={28} color={colors.textMuted} />
      <Text style={[styles.howToEmptyText, { color: colors.textMuted }]}>Form video coming soon</Text>
    </View>
  );
  const meta = [exercise.muscleGroup, exercise.equipment].filter(Boolean).join('  ·  ');

  if (nativeSheets) {
    return (
      <Drawer visible={visible} onClose={onClose} title="How to" expand groupedBackground>
        <GroupedSection title={exercise.name} footer={meta}>
          {media}
        </GroupedSection>
        {cues.length > 0 ? (
          <GroupedSection title="Coaching notes">
            <View style={styles.howToNotes}>
              {cues.map((c, i) => (
                <Text key={i} style={[styles.howToNote, { color: colors.text }]}>{c}</Text>
              ))}
            </View>
          </GroupedSection>
        ) : null}
      </Drawer>
    );
  }

  // Older iOS and Android: their bottom sheet would open behind the full-screen walk-through.
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.howToRoot, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.howToHeader}>
          <Text style={[styles.howToTitle, { color: colors.text }]} numberOfLines={2}>{exercise.name}</Text>
          <TouchableOpacity onPress={onClose} style={[styles.howToClose, { backgroundColor: colors.card }]} accessibilityLabel="Close">
            <PlatformIcon name="x" size={14} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.howToBody} showsVerticalScrollIndicator={false}>
          {media}
          <Text style={[styles.howToMeta, { color: accent }]}>
            {meta.toUpperCase()}
          </Text>
          {cues.map((c, i) => (
            <Text key={i} style={[styles.howToCue, { color: colors.textSecondary }]}>{c}</Text>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** The current set's dot: breathes between full and 50% opacity. */
function PulsingDot({ color }: { color: string }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.5, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[styles.dot, styles.dotCurrent, { backgroundColor: color, opacity }]} />;
}

/** A big value tile; tapping opens its wheel in place. */
function ValueTile({
  label, unit, values, value, onChange, open, onToggle, accent, formatValue, muted, hideHead,
}: {
  label: string;
  unit?: string;
  values: number[];
  value: number;
  onChange: (v: number) => void;
  open: boolean;
  onToggle: () => void;
  accent: string;
  formatValue?: (v: number) => string;
  /** A quieter, smaller tile (used for the partner's numbers). */
  muted?: boolean;
  /** Leave out the label above the tile. */
  hideHead?: boolean;
}) {
  const { colors } = useZealTheme();
  // Drag the tile to change the value, open or closed; a quick tap on a closed
  // tile expands it. The tap is detected from raw touches (not a button wrapper),
  // so a drag can never be mistaken for a tap.
  const touch = useRef({ y: 0, t: 0 });
  return (
    <View style={styles.tileWrap}>
      {/* The label sits above the tile; tapping it expands or collapses the wheel. */}
      {hideHead ? null : (
        <TouchableOpacity activeOpacity={0.7} onPress={onToggle} style={styles.tileHead}>
          <Text style={[styles.tileLabel, { color: colors.textMuted }]}>{label}</Text>
          {unit && <Text style={[styles.tileUnit, { color: accent }]}>{unit}</Text>}
        </TouchableOpacity>
      )}
      <View
        style={[styles.tile, { backgroundColor: colors.card, borderColor: open ? `${accent}99` : 'transparent' }, muted && { opacity: 0.62 }]}
        onTouchStart={(e) => { touch.current = { y: e.nativeEvent.pageY, t: Date.now() }; }}
        onTouchEnd={(e) => {
          const moved = Math.abs(e.nativeEvent.pageY - touch.current.y);
          if (!open && moved < 8 && Date.now() - touch.current.t < 300) onToggle();
        }}
        accessibilityLabel={`${label} ${formatValue ? formatValue(value) : value}${unit ? ` ${unit}` : ''}. Swipe up or down to change.`}
        accessibilityRole="adjustable"
      >
        <WheelPicker
          values={values}
          selectedValue={value}
          onValueChange={onChange}
          textColor={colors.text}
          visibleItems={open ? 3 : 1}
          itemHeight={open ? 50 : muted ? 44 : 58}
          selectedFontSize={open ? 34 : muted ? 30 : 42}
          scrollEnabled
          formatValue={formatValue}
        />
      </View>
    </View>
  );
}

/** The partner's weight and reps as a second, quieter row of tiles under yours. */
function PartnerTiles({
  partner, target, accent, activeField, toggleField,
}: {
  partner: Partner;
  target: SessionStep;
  accent: string;
  activeField: 'weight' | 'reps' | 'pWeight' | 'pReps' | null;
  toggleField: (field: 'weight' | 'reps' | 'pWeight' | 'pReps') => void;
}) {
  const { colors } = useZealTheme();
  const v = usePartnerSetValues(partner, target.exercise.id, target.setIndex, target.showWeight ? target.weight : 0, target.reps, target.exercise.equipment ?? '');
  const showWeight = target.showWeight && v.weight > 0;
  return (
    <View style={styles.partnerBlock}>
      <Text style={[styles.partnerName, { color: colors.textMuted }]} numberOfLines={1}>{partner.name.toUpperCase()}</Text>
      <View style={styles.partnerTiles}>
        {showWeight ? (
          <ValueTile
            muted
            hideHead
            label={partner.name}
            values={v.dumbbell ? DUMBBELL_WEIGHT_VALUES : WEIGHT_VALUES}
            value={v.weight}
            onChange={v.setWeight}
            open={activeField === 'pWeight'}
            onToggle={() => toggleField('pWeight')}
            accent={accent}
          />
        ) : null}
        <ValueTile
          muted
          hideHead
          label="Reps"
          values={target.metric === 'hold' ? TIME_VALUES_SECONDS : REPS_VALUES}
          value={v.reps}
          onChange={v.setReps}
          open={activeField === 'pReps'}
          onToggle={() => toggleField('pReps')}
          accent={accent}
          formatValue={target.metric === 'hold' ? formatHold : undefined}
        />
      </View>
    </View>
  );
}

/** Rest countdown woven into the flow: a ring that drains, with skip and ±15s. */
function RestRing({
  remaining, endsAtRef, total, accent, onSkip, onAdjust,
}: {
  remaining: number;
  endsAtRef: React.MutableRefObject<number>;
  total: number;
  accent: string;
  onSkip: () => void;
  onAdjust: (deltaSeconds: number) => void;
}) {
  const { colors, isDark } = useZealTheme();
  const size = 196;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  // Redraw every frame from the rest's end time so the ring sweeps smoothly
  // instead of ticking once a second.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let raf = 0;
    const loop = () => { setNow(Date.now()); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const endsAt = endsAtRef.current;
  const progress = total > 0
    ? Math.min(1, Math.max(0, endsAt > 0 ? (endsAt - now) / (total * 1000) : remaining / total))
    : 0;
  // Green → yellow → red as the rest runs out.
  const ringColor = restProgressColor(progress);
  return (
    <View style={styles.rest}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={isDark ? white(0.08) : black(0.07)} strokeWidth={stroke} fill="none" />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={ringColor}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - progress)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={styles.restCenter} pointerEvents="none">
          <Text style={[styles.restLabel, { color: colors.textMuted }]}>REST</Text>
          <Text style={[styles.restValue, { color: colors.text }]}>{formatClock(remaining)}</Text>
          <PartnerRestTime />
        </View>
      </View>
      <View style={styles.restControls}>
        <TouchableOpacity onPress={() => onAdjust(-15)} style={[styles.restBtn, { backgroundColor: colors.card }]} activeOpacity={0.7}>
          <Text style={[styles.restBtnText, { color: colors.textSecondary }]}>−15s</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onSkip} style={[styles.restBtn, { backgroundColor: `${accent}1f` }]} activeOpacity={0.7} testID="walkthrough-skip-rest">
          <Text style={[styles.restBtnText, { color: accent }]}>Skip rest</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onAdjust(15)} style={[styles.restBtn, { backgroundColor: colors.card }]} activeOpacity={0.7}>
          <Text style={[styles.restBtnText, { color: colors.textSecondary }]}>+15s</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/**
 * Superset / circuit members for the current round. The active movement is
 * highlighted; done ones are checked. Long circuits show the active movement,
 * the next two, and how many more.
 */
function GroupRail({
  group, steps, target, accent,
}: {
  group: SessionGroup;
  steps: SessionStep[] & { done?: boolean }[];
  target: SessionStep | null;
  accent: string;
}) {
  const { colors } = useZealTheme();
  const round = target?.round ?? 0;
  const roundSteps = (steps as (SessionStep & { done: boolean })[]).filter(s => s.round === round);
  const activeIdx = Math.max(0, roundSteps.findIndex(s => s.key === target?.key));
  const long = roundSteps.length > RAIL_VISIBLE;
  const shown = long ? roundSteps.slice(activeIdx, activeIdx + 3) : roundSteps;
  const doneBefore = long ? activeIdx : 0;
  const moreAfter = long ? Math.max(0, roundSteps.length - (activeIdx + 3)) : 0;

  return (
    <View style={styles.rail}>
      {doneBefore > 0 && (
        <Text style={[styles.railMore, { color: colors.textMuted }]}>{doneBefore} done this round</Text>
      )}
      {shown.map(s => {
        const active = s.key === target?.key;
        return (
          <View
            key={s.key}
            style={[styles.railRow, {
              backgroundColor: active ? `${accent}14` : 'transparent',
              borderColor: active ? `${accent}55` : colors.border,
            }]}
          >
            <View style={[styles.railMark, { backgroundColor: s.done ? accent : active ? `${accent}33` : 'transparent', borderColor: s.done || active ? accent : colors.border }]}>
              {s.done && <PlatformIcon name="check" size={11} color={WHITE} strokeWidth={3} />}
            </View>
            <Text style={[styles.railName, { color: s.done ? colors.textMuted : colors.text }]} numberOfLines={1}>
              {s.exercise.name}
            </Text>
            <Text style={[styles.railTarget, { color: active ? accent : colors.textMuted }]}>{formatStepTarget(s)}</Text>
          </View>
        );
      })}
      {moreAfter > 0 && (
        <Text style={[styles.railMore, { color: colors.textMuted }]}>+{moreAfter} more</Text>
      )}
      {group.groupType === 'superset' && (
        <Text style={[styles.railHint, { color: colors.textMuted }]}>No rest between movements. Rest after the round.</Text>
      )}
    </View>
  );
}

/**
 * EMOM: every minute on the minute. A ring fills each minute; the station for the
 * current minute is front and center with the next minute's below. "Done" logs the
 * station's work; when the clock runs out the whole block is logged.
 */
function EmomPanel({
  workout, group, steps, accent, visible, onFinished,
}: {
  workout: GeneratedWorkout;
  group: SessionGroup;
  steps: (SessionStep & { done?: boolean })[];
  accent: string;
  visible: boolean;
  onFinished: () => void;
}) {
  const { colors, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();
  const totalMinutes = Math.max(1, workout.metconTimeCap ?? group.exercises.length);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [doneMinute, setDoneMinute] = useState(-1);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (!startedAt || !visible) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt, visible]);

  const elapsedMs = startedAt ? now - startedAt : 0;
  const minute = Math.floor(elapsedMs / 60000);
  const secLeft = startedAt ? 60 - Math.floor((elapsedMs % 60000) / 1000) : 60;
  const finished = !!startedAt && minute >= totalMinutes;
  const station = group.exercises[minute % group.exercises.length];
  const nextStation = group.exercises[(minute + 1) % group.exercises.length];
  const stationStep = steps.find(s => s.exercise.id === station.id);

  // Haptic at each new minute.
  const lastMinuteRef = useRef(-1);
  useEffect(() => {
    if (!startedAt || finished) return;
    if (minute !== lastMinuteRef.current) {
      lastMinuteRef.current = minute;
      if (minute > 0) tap(Haptics.ImpactFeedbackStyle.Heavy);
    }
  }, [minute, startedAt, finished]);

  const logEntries = useCallback((exercises: WorkoutExercise[]) => {
    const entries = exercises.flatMap(ex => steps
      .filter(s => s.exercise.id === ex.id && !(s as { done?: boolean }).done)
      .map(s => ({ exercise: ex, setIndex: s.setIndex })));
    if (entries.length) tracking.applyExternalSetLogs(entries, null);
  }, [steps, tracking]);

  useEffect(() => {
    if (!finished || finishedRef.current) return;
    finishedRef.current = true;
    sayWorkout('timerDone', 'Time. Block complete.');
    logEntries(group.exercises);
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const t = setTimeout(onFinished, 900);
    return () => clearTimeout(t);
  }, [finished, group.exercises, logEntries, onFinished]);

  const size = 196;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = startedAt ? 1 - secLeft / 60 : 0;

  return (
    <View style={styles.rest}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={isDark ? white(0.08) : black(0.07)} strokeWidth={stroke} fill="none" />
          <Circle
            cx={size / 2} cy={size / 2} r={r}
            stroke={accent} strokeWidth={stroke} fill="none" strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - progress)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={styles.restCenter} pointerEvents="none">
          <Text style={[styles.restLabel, { color: colors.textMuted }]}>
            {finished ? 'DONE' : startedAt ? `MINUTE ${minute + 1} / ${totalMinutes}` : `${totalMinutes} MINUTES`}
          </Text>
          <Text style={[styles.restValue, { color: colors.text }]}>{finished ? '✓' : secLeft >= 60 ? '1:00' : `0:${String(secLeft).padStart(2, '0')}`}</Text>
        </View>
      </View>

      {!finished && (
        <>
          <Text style={[styles.emomStation, { color: colors.text }]} numberOfLines={1}>{station.name}</Text>
          {stationStep && <Text style={[styles.emomTarget, { color: accent }]}>{formatStepTarget(stationStep)}</Text>}
          {group.exercises.length > 1 && (
            <Text style={[styles.emomNext, { color: colors.textMuted }]}>Next minute · {nextStation.name}</Text>
          )}
          {startedAt ? (
            <TouchableOpacity
              onPress={() => { setDoneMinute(minute); logEntries([station]); tap(Haptics.ImpactFeedbackStyle.Medium); }}
              disabled={doneMinute === minute}
              style={[styles.emomBtn, { backgroundColor: doneMinute === minute ? colors.card : accent }]}
              activeOpacity={0.85}
            >
              <Text style={[styles.logBtnText, doneMinute === minute && { color: colors.textSecondary }]}>
                {doneMinute === minute ? 'Rest until the minute' : 'Done'}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => { setStartedAt(Date.now()); setNow(Date.now()); tap(Haptics.ImpactFeedbackStyle.Heavy); }}
              style={[styles.emomBtn, { backgroundColor: accent }]}
              activeOpacity={0.85}
              testID="walkthrough-start-emom"
            >
              <Text style={styles.logBtnText}>Start EMOM</Text>
            </TouchableOpacity>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  partnerBlock: { alignSelf: 'stretch', marginTop: 24, alignItems: 'center' },
  partnerName: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 1.2, marginBottom: 8, textAlign: 'center' },
  partnerTiles: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  root: { flex: 1 },
  flex: { flex: 1 },
  progressLine: { flexDirection: 'row', gap: 4, paddingHorizontal: 16, marginTop: 2 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 14, paddingHorizontal: 16, paddingTop: 10 },
  listBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: radius.pill },
  listBtnText: { fontSize: TYPE_SIZE.footnote, ...FONT.semibold },
  movementSeg: { flex: 1, height: 3, borderRadius: radiusStep.r2 },
  clockValue: { fontSize: TYPE_SIZE.body, ...FONT.semibold, fontVariant: ['tabular-nums'], letterSpacing: 0.2 },
  main: { flex: 1 },
  mainCentered: { justifyContent: 'center' },
  block: { alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14 },
  stage: { paddingHorizontal: 22, paddingTop: 16, alignItems: 'center', flexGrow: 1, justifyContent: 'center' },
  emomScroll: { paddingHorizontal: 22, paddingTop: 30, paddingBottom: 12, alignItems: 'center', flexGrow: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, alignSelf: 'stretch', paddingHorizontal: 6 },
  howToBtn: { width: 34, height: 34, borderRadius: radiusStep.r17, alignItems: 'center', justifyContent: 'center' },
  addDot: { width: 16, height: 16, borderRadius: radius.meta, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  groupLabel: { fontSize: TYPE_SIZE.mini, ...FONT.bold, letterSpacing: 1.6, marginBottom: 6 },
  title: { flexShrink: 1, fontSize: TYPE_SIZE.largeTitle, lineHeight: 40, ...FONT.bold, letterSpacing: -0.8, textAlign: 'center' },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14 },
  dot: { width: 9, height: 9, borderRadius: radiusStep.r4_5 },
  dotCurrent: { width: 11, height: 11, borderRadius: radiusStep.r5_5 },
  calm: { flex: 1, justifyContent: 'center', paddingVertical: 24 },
  lastTime: { fontSize: TYPE_SIZE.small, ...FONT.medium, marginTop: 12 },
  complete: { alignItems: 'center', gap: 10, paddingVertical: 32 },
  completeCircle: { width: 76, height: 76, borderRadius: radiusStep.r38, alignItems: 'center', justifyContent: 'center' },
  completeText: { fontSize: TYPE_SIZE.title3, ...FONT.bold },
  completeSub: { fontSize: TYPE_SIZE.small, ...FONT.regular },
  rest: { alignItems: 'center', gap: 16, paddingVertical: 18 },
  restCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  restLabel: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 1.4 },
  restValue: { fontSize: TYPE_SIZE.huge, ...FONT.bold, fontVariant: ['tabular-nums'], letterSpacing: -1 },
  restControls: { flexDirection: 'row', gap: 10 },
  restBtn: { paddingHorizontal: 16, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  restBtnText: { fontSize: TYPE_SIZE.small, ...FONT.semibold },
  rail: { alignSelf: 'stretch', gap: 8, marginTop: 22 },
  railRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, height: 50, borderRadius: radiusStep.r25, borderWidth: 1 },
  railMark: { width: 20, height: 20, borderRadius: radiusStep.r10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  railName: { flex: 1, fontSize: TYPE_SIZE.subhead, ...FONT.semibold },
  railTarget: { fontSize: TYPE_SIZE.footnote, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  railMore: { fontSize: TYPE_SIZE.caption, ...FONT.medium, textAlign: 'center' },
  railHint: { fontSize: TYPE_SIZE.caption, ...FONT.regular, textAlign: 'center', marginTop: 4 },
  emomStation: { fontSize: TYPE_SIZE.title, ...FONT.bold },
  emomTarget: { fontSize: TYPE_SIZE.callout, ...FONT.semibold, marginTop: -8 },
  emomNext: { fontSize: TYPE_SIZE.footnote, ...FONT.medium },
  emomBtn: { alignSelf: 'stretch', height: 58, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  bottom: { paddingHorizontal: 16, gap: 10 },
  // The extra bottom margin lifts the tiles toward the middle of the screen.
  tiles: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 26 },
  tileWrap: { flex: 1, gap: 8 },
  tile: { borderRadius: radiusStep.r34, borderCurve: 'continuous', borderWidth: 1.5, paddingVertical: 8, overflow: 'hidden' },
  tileHead: { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'baseline', gap: 6, paddingHorizontal: 18 },
  tileLabel: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 1.2 },
  tileUnit: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 0.6 },
  applyPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 32, borderRadius: radius.pill },
  applyPillText: { fontSize: TYPE_SIZE.footnote, ...FONT.semibold },
  upNext: { fontSize: TYPE_SIZE.footnote, ...FONT.medium, textAlign: 'center', paddingHorizontal: 8 },
  upNextLabel: { fontSize: TYPE_SIZE.micro, ...FONT.semibold, letterSpacing: 1.2 },
  logBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 62, borderRadius: radius.pill },
  logBtnText: { color: WHITE, fontSize: TYPE_SIZE.heading, ...FONT.bold, letterSpacing: -0.3 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 10 },
  navBack: { width: 34, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  navNext: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, height: 34, borderRadius: radius.pill },
  navNextText: { fontSize: TYPE_SIZE.footnote, ...FONT.semibold },
  howToRoot: { flex: 1 },
  howToHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 12 },
  howToTitle: { flex: 1, fontSize: TYPE_SIZE.title1, ...FONT.bold, letterSpacing: -0.4 },
  howToClose: { width: 34, height: 34, borderRadius: radiusStep.r17, alignItems: 'center', justifyContent: 'center' },
  howToBody: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  howToMedia: { width: '100%', aspectRatio: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  howToMediaEmpty: { alignItems: 'center', justifyContent: 'center', gap: 10 },
  howToEmptyText: { fontSize: TYPE_SIZE.small, ...FONT.medium },
  howToMeta: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 1.2, marginTop: 6 },
  howToCue: { fontSize: TYPE_SIZE.callout, lineHeight: 23, ...FONT.regular },
  howToNotes: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[3], gap: space[3] },
  howToNote: { ...text.body },
});
