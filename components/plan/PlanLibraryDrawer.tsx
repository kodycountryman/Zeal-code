// Start a Plan: the curated plan library (Phase 41).
//   home     -> search, Types picker, "For you", plans grouped under their type, "Build your own"
//   types    -> tick the plan types to show (several at once)
//   quiz     -> goal, experience, days a week, equipment or event, event date
//   results  -> plans ranked against the answers
//   detail   -> goal, phases, who it's for, a typical week, race day, Start / Compare
//   week     -> one week's days in full (lifts with sets × reps)
//   pick     -> choose a second plan to compare with
//   compare  -> two plans side by side
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import Pill from '@/components/ui/Pill';
import { DateRow, GroupedSection, ListRow, MenuRow, OptionRow, SearchRow, useListLook } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import PlanCard, { PlanCardSection } from '@/components/plan/PlanCard';
import PlanPhotoHero from '@/components/plan/PlanPhotoHero';
import { planPhoto } from '@/components/plan/planPhotos';
import { useAppContext } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { confirm } from '@/services/confirm';
import { showProGate, PRO_GOLD } from '@/services/proGate';
import { toast } from '@/services/toast';
import {
  CATEGORY_LABEL, CATEGORY_ORDER, EQUIPMENT_LABEL, LEVEL_LABEL, canStartPlan, getCuratedPlan, planMeta, plansByCategory, sessionLengthLabel,
  type CuratedPlan, type PlanCategory, type PlanEquipment, type PlanLevel, type PlanSession, type PlanWeek, type WeekPhase,
} from '@/services/planLibrary';
import {
  GOAL_OPTIONS, eventOptionsFor, goalNeedsEquipment, planGoalFor, recommendPlans, type PlanAnswers, type PlanGoalAnswer,
} from '@/services/planLibrary/recommend';
import { buildCuratedActivePlan, exerciseName, planMode } from '@/services/planLibrary/toSchedule';
import type { AppIconName } from '@/constants/iconMap';
import { sideShown } from '@/services/sides';
import { haptic } from '@/theme/motion';
import { useZealTheme } from '@/context/AppContext';
import { withAlpha } from '@/theme/color';
import { text } from '@/theme/type';
import { radius } from '@/theme/shape';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** "Build your own": the old generated workout plan builder. */
  onSelectWorkout: () => void;
  /** "Build your own": the old generated running plan builder. */
  onSelectRun: () => void;
  /** Open showing only this type of plan. */
  initialType?: PlanCategory;
}

type Page =
  | { kind: 'home' }
  | { kind: 'quiz'; step: number }
  | { kind: 'results' }
  | { kind: 'detail'; id: string; from: 'home' | 'results' }
  | { kind: 'week'; id: string; week: number; from: 'home' | 'results' }
  | { kind: 'types' }
  | { kind: 'pick'; a: string; from: 'home' | 'results' }
  | { kind: 'compare'; a: string; b: string; from: 'home' | 'results' };

const CATEGORY_ICON: Record<PlanCategory, AppIconName> = {
  strength: 'dumbbell',
  bodybuilding: 'dumbbell',
  hybrid: 'shuffle',
  running: 'figure-run',
  triathlon: 'trophy',
  swim: 'waves',
  cycling: 'bike',
  walking: 'footprints',
};

const SESSION_ICON: Record<PlanSession['kind'], AppIconName> = {
  lift: 'dumbbell', run: 'figure-run', swim: 'waves', bike: 'bike', walk: 'footprints', brick: 'shuffle', mobility: 'activity',
};

const DAY_OPTIONS = [2, 3, 4, 5, 6];
const LEVELS: PlanLevel[] = ['beginner', 'intermediate', 'advanced'];
const EQUIPMENT: PlanEquipment[] = ['gym', 'dumbbells', 'none'];
const NO_EVENT = 'No event';

function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDaysLocal(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
function prettyDate(d: Date): string {
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

const restLabel = (s: number) => (s < 60 ? `${s} sec` : s % 60 === 0 ? `${s / 60} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`);
const sessionCount = (w: PlanWeek) => w.days.filter(Boolean).length;

/** The week shown as "a typical week": the first full week after the opening ones. */
function typicalWeek(plan: CuratedPlan): { index: number; week: PlanWeek } {
  const i = plan.schedule.findIndex((w, k) => k >= 1 && w.phase === 'Build');
  const index = i >= 0 ? i : Math.min(1, plan.schedule.length - 1);
  return { index, week: plan.schedule[index] };
}

/** "Beginner · 4 days · 8 wks" */
const rowMeta = (p: CuratedPlan) => `${LEVEL_LABEL[p.level]} · ${p.daysPerWeek} days · ${p.weeks} wks`;

/** Minutes of training in a typical week, as "4 h 30 min". */
function weeklyTime(plan: CuratedPlan): string {
  const mins = typicalWeek(plan).week.days.reduce((t, d) => t + (d?.minutes ?? 0), 0);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

/** How strongly each phase fills its segment of the phase strip. */
const PHASE_STRENGTH: Record<WeekPhase, number> = {
  Base: 0.35, Build: 0.6, Peak: 1, Deload: 0.18, Taper: 0.45, Race: 1, Test: 0.8,
};

function matchesSearch(p: CuratedPlan, q: string): boolean {
  if (!q) return true;
  const hay = [p.name, p.goal, p.event ?? '', CATEGORY_LABEL[p.category], LEVEL_LABEL[p.level]].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

/** Settings → quiz answers, for the "For you" row. */
const STYLE_GOAL: Record<string, PlanGoalAnswer> = {
  Strength: 'stronger', Bodybuilding: 'muscle', Hybrid: 'lift_and_run', Hyrox: 'lift_and_run',
  CrossFit: 'lift_and_run', HIIT: 'lift_and_run', Running: 'run',
};
function equipmentFrom(eq: Record<string, number> | undefined): PlanEquipment {
  const keys = Object.keys(eq ?? {}).filter((k) => (eq?.[k] ?? 0) > 0).map((k) => k.toLowerCase());
  if (keys.length === 0 || keys.some((k) => k.includes('barbell') || k.includes('rack') || k.includes('machine'))) return 'gym';
  if (keys.some((k) => k.includes('dumbbell'))) return 'dumbbells';
  return 'none';
}

/** The weeks of a plan as one strip, each week shaded by its phase. */
function PhaseStrip({ plan, compact }: { plan: CuratedPlan; compact?: boolean }) {
  const { accent, colors } = useZealTheme();
  const look = useListLook();
  const phases: WeekPhase[] = [];
  plan.schedule.forEach((w) => { if (!phases.includes(w.phase)) phases.push(w.phase); });
  return (
    <View style={compact ? styles.stripCompact : [styles.strip, look.rowStyle]}>
      <View style={styles.stripBar}>
        {plan.schedule.map((w, i) => (
          <View key={i} style={[styles.stripSeg, { backgroundColor: withAlpha(accent, PHASE_STRENGTH[w.phase]) }]} />
        ))}
      </View>
      {!compact ? (
        <View style={styles.legend}>
          {phases.map((ph) => (
            <View key={ph} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: withAlpha(accent, PHASE_STRENGTH[ph]) }]} />
              <Text style={[text.caption, { color: colors.textSecondary }]}>{ph}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** One line of the compare table: a label, then each plan's value. */
function CompareRow({ label, a, b }: { label: string; a: React.ReactNode; b: React.ReactNode }) {
  const { colors } = useZealTheme();
  const look = useListLook();
  const cell = (v: React.ReactNode) => (typeof v === 'string'
    ? <Text style={[text.subhead, styles.compareValue, { color: colors.text }]}>{v}</Text>
    : <View style={styles.compareValue}>{v}</View>);
  return (
    <View style={[styles.compareRow, look.rowStyle]}>
      <Text style={[text.footnote, styles.compareLabel, { color: look.note }]}>{label}</Text>
      {cell(a)}
      {cell(b)}
    </View>
  );
}

export default function PlanLibraryDrawer({ visible, onClose, onSelectWorkout, onSelectRun, initialType }: Props) {
  const ctx = useAppContext();
  const router = useRouter();
  const { hasPro, openPaywall } = useSubscription();
  const { colors } = useZealTheme();

  const [page, setPage] = useState<Page>({ kind: 'home' });
  const [goal, setGoal] = useState<PlanGoalAnswer | null>(null);
  const [level, setLevel] = useState<PlanLevel | null>(null);
  const [days, setDays] = useState<number | null>(null);
  const [equipment, setEquipment] = useState<PlanEquipment | null>(null);
  const [event, setEvent] = useState<string | null>(null);
  const [eventDate, setEventDate] = useState<Date>(() => addDaysLocal(new Date(), 84));
  const [startIndex, setStartIndex] = useState(0);
  const [starting, setStarting] = useState(false);
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<PlanCategory[]>([]);
  const [raceSet, setRaceSet] = useState(false);

  const close = useCallback(() => {
    onClose();
    setTimeout(() => { setPage({ kind: 'home' }); setQuery(''); }, 300);
  }, [onClose]);

  useEffect(() => {
    if (!visible) return;
    setTypes(initialType ? [initialType] : []);
    // Sent here for one type of plan: an old search would hide them.
    if (initialType) { setPage({ kind: 'home' }); setQuery(''); }
  }, [visible, initialType]);

  // ── For you: the quiz, answered from Settings ──
  const forYou = useMemo(() => {
    // Runners get runs. Everyone else gets plans for the goal they train to.
    const g = sideShown(ctx.sides) === 'run' ? 'run' : (ctx.workoutStyle === 'Running' ? null : planGoalFor(ctx.workoutGoal)) ?? STYLE_GOAL[ctx.workoutStyle] ?? 'stronger';
    const lv = (ctx.fitnessLevel as PlanLevel) ?? 'beginner';
    const d = ctx.activePlan?.daysPerWeek ?? (lv === 'beginner' ? 3 : 4);
    return recommendPlans({
      goal: g, level: lv, daysPerWeek: d,
      ...(goalNeedsEquipment(g) ? { equipment: equipmentFrom(ctx.selectedEquipment) } : {}),
    }).slice(0, 3).map((r) => r.plan);
  }, [ctx.sides, ctx.workoutStyle, ctx.workoutGoal, ctx.fitnessLevel, ctx.activePlan?.daysPerWeek, ctx.selectedEquipment]);

  const typesLabel = types.length === 0 ? 'All'
    : types.length <= 2 ? types.map((t) => CATEGORY_LABEL[t]).join(', ')
      : `${types.length} types`;
  const filteredGroups = useMemo(() => plansByCategory()
    .filter((g) => types.length === 0 || types.includes(g.category))
    .map((g) => ({ ...g, plans: g.plans.filter((p) => matchesSearch(p, query.trim())) }))
    .filter((g) => g.plans.length > 0), [types, query]);

  // ── Quiz steps (equipment for lifting goals, event + date for endurance goals) ──
  const events = useMemo(() => (goal ? eventOptionsFor(goal) : []), [goal]);
  const steps = useMemo(() => {
    const s: ('goal' | 'level' | 'days' | 'equipment' | 'event' | 'date')[] = ['goal', 'level', 'days'];
    if (goal && goalNeedsEquipment(goal)) s.push('equipment');
    if (goal && !goalNeedsEquipment(goal) && events.length > 0) {
      s.push('event');
      if (event && event !== NO_EVENT) s.push('date');
    }
    return s;
  }, [goal, events.length, event]);

  const answers: PlanAnswers | null = goal && level && days ? {
    goal, level, daysPerWeek: days,
    ...(goalNeedsEquipment(goal) && equipment ? { equipment } : {}),
    ...(event && event !== NO_EVENT ? { event, eventDate: localDate(eventDate) } : {}),
  } : null;
  const ranked = useMemo(() => (answers ? recommendPlans(answers) : []), [answers?.goal, answers?.level, answers?.daysPerWeek, answers?.equipment, answers?.event, answers?.eventDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextStep = useCallback((from: number) => {
    // Steps can change as answers come in, so read the list after this render.
    setTimeout(() => setPage((p) => (p.kind === 'quiz' && p.step === from ? { kind: 'quiz', step: from + 1 } : p)), 120);
  }, []);
  // The last answer opens the results.
  const advance = useCallback((from: number, total: number) => {
    haptic.select();
    if (from + 1 >= total) setTimeout(() => setPage({ kind: 'results' }), 120);
    else nextStep(from);
  }, [nextStep]);

  // ── Start ──
  const plan = page.kind === 'detail' || page.kind === 'week' ? getCuratedPlan(page.id) : undefined;
  const raceStart = useMemo(() => {
    if (!plan?.event) return null;
    const quizRace = !!event && event !== NO_EVENT && plan.event === event;
    if (!raceSet && !quizRace) return null;
    const s = addDaysLocal(eventDate, -(plan.weeks * 7 - 1));
    return s > addDaysLocal(new Date(), 0) ? s : null;
  }, [plan, event, eventDate, raceSet]);
  const raceTooSoon = !!plan?.event && raceSet && !raceStart;
  const startOptions = useMemo(() => {
    const today = new Date();
    const daysToMonday = ((8 - today.getDay()) % 7) || 7;
    const opts: { title: string; date: Date; subtitle?: string }[] = [
      { title: 'Today', date: today },
      { title: 'Tomorrow', date: addDaysLocal(today, 1) },
      { title: 'Next Monday', date: addDaysLocal(today, daysToMonday) },
    ];
    if (raceStart) opts.push({ title: 'Finish on race day', date: raceStart, subtitle: `Starts ${prettyDate(raceStart)}` });
    return opts;
  }, [raceStart]);

  const startPlan = useCallback(async (p: CuratedPlan) => {
    if (!canStartPlan(p, hasPro)) { showProGate('planBuilder', openPaywall); return; }
    const mode = planMode(p);
    const existing = mode === 'run' ? ctx.activeRunPlan : ctx.activePlan;
    if (existing) {
      const ok = await confirm({
        title: `Replace ${existing.name}?`,
        message: `${p.name} takes its place. Workouts you've already done stay in your history.`,
        confirmLabel: 'Replace',
        destructive: true,
      });
      if (!ok) return;
    }
    setStarting(true);
    const opt = startOptions[Math.min(startIndex, startOptions.length - 1)];
    const { plan: active, schedule } = buildCuratedActivePlan(p, localDate(opt.date), level ?? p.level);
    ctx.saveActivePlan(active, schedule);
    haptic.success();
    const first = p.schedule[0].days.find(Boolean);
    toast.show({ kind: 'success', title: `${p.name} started`, message: opt.title === 'Today' && first ? `Today: ${first.title}` : `Day 1 is ${prettyDate(opt.date)}` });
    setStarting(false);
    close();
    setTimeout(() => router.navigate('/' as never), 350);
  }, [hasPro, openPaywall, ctx, startOptions, startIndex, level, close, router]);

  // ── Shared rows ──
  const lockTrailing = (
    <View style={styles.locked}>
      <Pill text="Pro" color={PRO_GOLD} />
      <PlatformIcon name="lock" size={16} color={PRO_GOLD} />
    </View>
  );
  const planRow = (p: CuratedPlan, from: 'home' | 'results', subtitle?: string, onPick?: () => void) => {
    const locked = !canStartPlan(p, hasPro) && !onPick;
    return (
      <PlanCard
        key={p.id}
        plan={p}
        subtitle={subtitle ?? rowMeta(p)}
        trailing={locked ? lockTrailing : undefined}
        onPress={onPick ?? (() => { setStartIndex(0); setPage({ kind: 'detail', id: p.id, from }); })}
        testID={`plan-library-${p.id}`}
      />
    );
  };
  const sessionRow = (s: PlanSession | null, dayIdx: number, key: string, onPress?: () => void) => (
    <ListRow
      key={key}
      label={s ? `Day ${dayIdx + 1} · ${s.title}` : `Day ${dayIdx + 1} · Rest`}
      subtitle={s ? `${s.minutes} min · ${s.detail}` : undefined}
      icon={s ? SESSION_ICON[s.kind] : 'moon'}
      chevron={!!onPress}
      onPress={onPress}
    />
  );

  // ── Pages ──
  let title = 'Start a Plan';
  let onBack: (() => void) | undefined;
  let footer: React.ReactNode;
  let body: React.ReactNode;

  if (page.kind === 'quiz') {
    const step = steps[Math.min(page.step, steps.length - 1)];
    const total = steps.length;
    title = 'Find my plan';
    onBack = () => setPage(page.step === 0 ? { kind: 'home' } : { kind: 'quiz', step: page.step - 1 });
    const progress = `Question ${page.step + 1} of ${total}`;
    if (step === 'goal') {
      body = (
        <GroupedSection title="What's your goal?" footer={progress}>
          {GOAL_OPTIONS.map((g) => (
            <OptionRow key={g.id} label={g.label} detail={g.subtitle} selected={goal === g.id}
              onPress={() => { setGoal(g.id); setEvent(null); haptic.select(); nextStep(page.step); }} testID={`plan-quiz-goal-${g.id}`} />
          ))}
        </GroupedSection>
      );
    } else if (step === 'level') {
      body = (
        <GroupedSection title="How experienced are you?" footer={progress}>
          <OptionRow label="Beginner" detail="New, or back after a long break" selected={level === 'beginner'} onPress={() => { setLevel('beginner'); advance(page.step, total); }} testID="plan-quiz-level-beginner" />
          <OptionRow label="Intermediate" detail="Training steadily for 6 months or more" selected={level === 'intermediate'} onPress={() => { setLevel('intermediate'); advance(page.step, total); }} testID="plan-quiz-level-intermediate" />
          <OptionRow label="Advanced" detail="Years of training, ready for high volume" selected={level === 'advanced'} onPress={() => { setLevel('advanced'); advance(page.step, total); }} testID="plan-quiz-level-advanced" />
        </GroupedSection>
      );
    } else if (step === 'days') {
      body = (
        <GroupedSection title="How many days a week can you train?" footer={progress}>
          {DAY_OPTIONS.map((n) => (
            <OptionRow key={n} label={`${n} days`} selected={days === n} onPress={() => { setDays(n); advance(page.step, total); }} testID={`plan-quiz-days-${n}`} />
          ))}
        </GroupedSection>
      );
    } else if (step === 'equipment') {
      body = (
        <GroupedSection title="What can you train with?" footer={progress}>
          <OptionRow label="Full gym" detail="Barbells, racks, machines" selected={equipment === 'gym'} onPress={() => { setEquipment('gym'); advance(page.step, total); }} testID="plan-quiz-equip-gym" />
          <OptionRow label="Dumbbells at home" detail="A few pairs or adjustables, maybe a bench" selected={equipment === 'dumbbells'} onPress={() => { setEquipment('dumbbells'); advance(page.step, total); }} testID="plan-quiz-equip-dumbbells" />
          <OptionRow label="No equipment" detail="Body weight only" selected={equipment === 'none'} onPress={() => { setEquipment('none'); advance(page.step, total); }} testID="plan-quiz-equip-none" />
        </GroupedSection>
      );
    } else if (step === 'event') {
      body = (
        <GroupedSection title="Training for an event?" footer={progress}>
          {[...events, NO_EVENT].map((e) => (
            <OptionRow key={e} label={e} selected={event === e}
              onPress={() => { setEvent(e); haptic.select(); if (e === NO_EVENT) setTimeout(() => setPage({ kind: 'results' }), 120); else nextStep(page.step); }}
              testID={`plan-quiz-event-${e}`} />
          ))}
        </GroupedSection>
      );
    } else {
      body = (
        <GroupedSection title="When is it?" footer={`${progress}. Plans that fit before your date rank higher, and you can finish a plan on race day.`}>
          <DateRow label="Event date" value={eventDate} onChange={setEventDate} testID="plan-quiz-date" />
        </GroupedSection>
      );
      footer = (
        <View style={styles.footer}>
          <Button label="See my plans" onPress={() => setPage({ kind: 'results' })} size="lg" fullWidth testID="plan-quiz-see" />
        </View>
      );
    }
  } else if (page.kind === 'results') {
    title = 'Your plans';
    onBack = () => setPage({ kind: 'quiz', step: Math.max(0, steps.length - 1) });
    const [best, ...rest] = ranked;
    body = !best ? (
      <GroupedSection footer="No plan matches all of those answers. Try a different equipment or day count, or browse every plan.">
        <ListRow label="Browse all plans" chevron onPress={() => setPage({ kind: 'home' })} />
      </GroupedSection>
    ) : (
      <>
        <PlanCardSection title="Best match" footer={best.warning}>
          {planRow(best.plan, 'results', [planMeta(best.plan), ...best.reasons.slice(0, 1)].join(' · '))}
        </PlanCardSection>
        {rest.length > 0 ? (
          <PlanCardSection title="Also a good fit">
            {rest.slice(0, 5).map((r) => planRow(r.plan, 'results', r.warning ? `${planMeta(r.plan)} · ${r.warning}` : undefined))}
          </PlanCardSection>
        ) : null}
        <GroupedSection>
          <ListRow label="Browse all plans" icon="list-checks" chevron onPress={() => setPage({ kind: 'home' })} />
        </GroupedSection>
      </>
    );
  } else if (page.kind === 'detail' && plan) {
    title = CATEGORY_LABEL[plan.category];
    onBack = () => setPage(page.from === 'results' ? { kind: 'results' } : { kind: 'home' });
    const typical = typicalWeek(plan);
    const locked = !canStartPlan(plan, hasPro);
    body = (
      <>
        <PlanPhotoHero source={planPhoto({ curatedPlanId: plan.id })} title={plan.name} />
        <GroupedSection footer={plan.summary}>
          <ListRow label="Goal" subtitle={plan.goal} />
          <ListRow label="Level" value={LEVEL_LABEL[plan.level]} />
          <ListRow label="Length" value={`${plan.weeks} weeks`} />
          <ListRow label="Days a week" value={String(plan.daysPerWeek)} />
          <ListRow label="Sessions" value={sessionLengthLabel(plan)} />
          {plan.category === 'strength' || plan.category === 'bodybuilding' || plan.category === 'hybrid'
            ? <ListRow label="Equipment" value={EQUIPMENT_LABEL[plan.equipment]} /> : null}
          {plan.event ? <ListRow label="Builds to" value={plan.event} /> : null}
        </GroupedSection>

        <GroupedSection title={`Phases · ${plan.weeks} weeks`}>
          <PhaseStrip plan={plan} />
        </GroupedSection>

        <GroupedSection title="Who it's for">
          {plan.whoFor.map((w) => <ListRow key={w} label={w} icon="check" />)}
        </GroupedSection>

        <GroupedSection title={`A typical week (week ${typical.index + 1})`} footer={typical.week.note}>
          {typical.week.days.map((s, i) => sessionRow(s, i, `t-${i}`))}
        </GroupedSection>

        <GroupedSection title="Week by week">
          {plan.schedule.map((w, i) => (
            <ListRow key={i} label={`Week ${i + 1} · ${w.phase}`} value={`${sessionCount(w)} sessions`} chevron
              onPress={() => setPage({ kind: 'week', id: plan.id, week: i, from: page.from })} testID={`plan-week-${i + 1}`} />
          ))}
        </GroupedSection>

        {plan.event && !locked ? (
          <GroupedSection
            title="Race day"
            footer={raceTooSoon
              ? `This plan needs ${plan.weeks} weeks, so it can't finish by that date. Pick a later race or start today.`
              : raceStart ? `Start ${prettyDate(raceStart)} and the last week ends on race day.`
                : `Set your ${plan.event} date and Zeal works out when to start.`}
          >
            <DateRow label="Race date" value={eventDate}
              onChange={(d) => { setEventDate(d); setRaceSet(true); setStartIndex(3); }} testID="plan-race-date" />
          </GroupedSection>
        ) : null}

        {!locked ? (
          <GroupedSection footer={startOptions[startIndex]?.subtitle}>
            <MenuRow label="Start" options={startOptions.map((o) => ({ title: o.title, subtitle: o.subtitle ?? prettyDate(o.date) }))}
              selectedIndex={Math.min(startIndex, startOptions.length - 1)} onSelect={setStartIndex} testID="plan-start-when" />
          </GroupedSection>
        ) : null}
      </>
    );
    footer = (
      <View style={[styles.footer, styles.footerRow]}>
        <Button
          label="Compare"
          icon="arrow-left-right"
          variant="secondary"
          size="lg"
          onPress={() => setPage({ kind: 'pick', a: plan.id, from: page.from })}
          testID="plan-compare"
        />
        <View style={styles.footerGrow}>
          <Button
            label={locked ? 'Unlock with Pro' : 'Start plan'}
            icon={locked ? 'lock' : 'play'}
            onPress={() => void startPlan(plan)}
            loading={starting}
            size="lg"
            fullWidth
            testID="plan-start"
          />
        </View>
      </View>
    );
  } else if (page.kind === 'week' && plan) {
    const w = plan.schedule[page.week];
    title = `Week ${page.week + 1}`;
    onBack = () => setPage({ kind: 'detail', id: plan.id, from: page.from });
    body = (
      <>
        <GroupedSection title={`${plan.name} · ${w.phase}`} footer={w.note}>
          {w.days.map((s, i) => sessionRow(s, i, `w-${i}`))}
        </GroupedSection>
        {w.days.map((s, i) => (s?.lifts ? (
          <GroupedSection key={`l-${i}`} title={`Day ${i + 1} · ${s.title}`}>
            {s.lifts.map((l, k) => (
              <ListRow key={`${l.id}-${k}`} label={exerciseName(l.id)} subtitle={l.note} value={`${l.sets} × ${l.reps} · ${restLabel(l.rest)}`} />
            ))}
          </GroupedSection>
        ) : null))}
      </>
    );
  } else if (page.kind === 'types') {
    title = 'Types';
    onBack = () => setPage({ kind: 'home' });
    const toggle = (c: PlanCategory) => {
      haptic.select();
      setTypes((t) => (t.includes(c) ? t.filter((x) => x !== c) : CATEGORY_ORDER.filter((x) => x === c || t.includes(x))));
    };
    body = (
      <>
        <GroupedSection>
          <OptionRow label="All types" selected={types.length === 0} onPress={() => { haptic.select(); setTypes([]); }} testID="plan-types-all" />
        </GroupedSection>
        <GroupedSection title="Show these" footer="Pick as many as you like. Each one gets its own heading in the list.">
          {CATEGORY_ORDER.map((c) => (
            <OptionRow key={c} label={CATEGORY_LABEL[c]}
              detail={`${plansByCategory().find((g) => g.category === c)?.plans.length ?? 0} plans`}
              selected={types.includes(c)} onPress={() => toggle(c)} testID={`plan-types-${c}`} />
          ))}
        </GroupedSection>
      </>
    );
    footer = (
      <View style={styles.footer}>
        <Button label="Show plans" onPress={() => setPage({ kind: 'home' })} size="lg" fullWidth testID="plan-types-done" />
      </View>
    );
  } else if (page.kind === 'pick') {
    const a = getCuratedPlan(page.a);
    title = 'Compare with';
    onBack = () => setPage({ kind: 'detail', id: page.a, from: page.from });
    const pick = (id: string) => { haptic.select(); setPage({ kind: 'compare', a: page.a, b: id, from: page.from }); };
    const same = plansByCategory().find((g) => g.category === a?.category)?.plans.filter((p) => p.id !== page.a) ?? [];
    const others = filteredGroups.filter((g) => g.category !== a?.category);
    body = (
      <>
        {same.length > 0 ? (
          <PlanCardSection title={`More ${CATEGORY_LABEL[a?.category ?? 'strength']}`} footer={a ? `Pick a plan to set beside ${a.name}.` : undefined}>
            {same.map((p) => planRow(p, page.from, undefined, () => pick(p.id)))}
          </PlanCardSection>
        ) : null}
        {others.map(({ category, plans }) => (
          <PlanCardSection key={category} title={CATEGORY_LABEL[category]}>
            {plans.map((p) => planRow(p, page.from, undefined, () => pick(p.id)))}
          </PlanCardSection>
        ))}
      </>
    );
  } else if (page.kind === 'compare') {
    const a = getCuratedPlan(page.a);
    const b = getCuratedPlan(page.b);
    title = 'Compare';
    onBack = () => setPage({ kind: 'pick', a: page.a, from: page.from });
    if (a && b) {
      const nameCell = (p: CuratedPlan) => (
        <Pressable onPress={() => { setStartIndex(0); setPage({ kind: 'detail', id: p.id, from: page.from }); }} accessibilityRole="button">
          <Text style={[text.headline, { color: colors.text }]} numberOfLines={3}>{p.name}</Text>
          <Text style={[text.caption, { color: colors.textSecondary }]}>{CATEGORY_LABEL[p.category]}</Text>
        </Pressable>
      );
      const openBtn = (p: CuratedPlan) => (
        <Button label="Open" variant="secondary" size="sm" fullWidth
          onPress={() => { setStartIndex(0); setPage({ kind: 'detail', id: p.id, from: page.from }); }} testID={`plan-compare-open-${p.id}`} />
      );
      const lifting = (p: CuratedPlan) => p.category === 'strength' || p.category === 'bodybuilding' || p.category === 'hybrid';
      body = (
        <>
          <GroupedSection>
            <CompareRow label="" a={nameCell(a)} b={nameCell(b)} />
            <CompareRow label="Level" a={LEVEL_LABEL[a.level]} b={LEVEL_LABEL[b.level]} />
            <CompareRow label="Days a week" a={String(a.daysPerWeek)} b={String(b.daysPerWeek)} />
            <CompareRow label="Length" a={`${a.weeks} weeks`} b={`${b.weeks} weeks`} />
            <CompareRow label="Sessions" a={`About ${a.sessionMinutes} min`} b={`About ${b.sessionMinutes} min`} />
            <CompareRow label="Weekly time" a={weeklyTime(a)} b={weeklyTime(b)} />
            <CompareRow label="Equipment" a={lifting(a) ? EQUIPMENT_LABEL[a.equipment] : 'None'} b={lifting(b) ? EQUIPMENT_LABEL[b.equipment] : 'None'} />
            {a.event || b.event ? <CompareRow label="Builds to" a={a.event ?? 'No event'} b={b.event ?? 'No event'} /> : null}
            <CompareRow label="Goal" a={a.goal} b={b.goal} />
            <CompareRow label="Phases" a={<PhaseStrip plan={a} compact />} b={<PhaseStrip plan={b} compact />} />
            <CompareRow label="" a={openBtn(a)} b={openBtn(b)} />
          </GroupedSection>
        </>
      );
    }
  } else {
    const filtering = types.length > 0 || query.trim().length > 0;
    body = (
      <>
        <GroupedSection>
          <SearchRow value={query} onChangeText={setQuery} placeholder="Search plans, like 5K or Ironman" returnKeyType="search" testID="plan-library-search" />
          <ListRow label="Types" value={typesLabel} icon="sliders-horizontal" chevron onPress={() => setPage({ kind: 'types' })} testID="plan-library-types" />
        </GroupedSection>

        {!filtering ? (
          <>
            {forYou.length > 0 ? (
              <PlanCardSection title="For you" footer={ctx.workoutStyle !== 'Running' && planGoalFor(ctx.workoutGoal) ? 'Picked from your main goal and level in About Me.' : 'Picked from your training style and level.'}>
                {forYou.map((p) => planRow(p, 'home', `${CATEGORY_LABEL[p.category]} · ${rowMeta(p)}`))}
              </PlanCardSection>
            ) : null}
            <GroupedSection>
              <ListRow label="Find my plan" subtitle="Answer a few questions for a closer match" icon="sparkles" chevron
                onPress={() => { if (!goal) setGoal(planGoalFor(ctx.workoutGoal)); setPage({ kind: 'quiz', step: 0 }); }} testID="plan-library-find" />
            </GroupedSection>
          </>
        ) : null}

        {filteredGroups.length === 0 ? (
          <GroupedSection footer={`No plans match "${query.trim()}". Try another word or clear the types.`}>
            <ListRow label="Clear search and types" icon="x" onPress={() => { setQuery(''); setTypes([]); }} />
          </GroupedSection>
        ) : filteredGroups.map(({ category, plans }) => (
          <PlanCardSection key={category} title={`${CATEGORY_LABEL[category]} · ${plans.length}`}>
            {plans.map((p) => planRow(p, 'home'))}
          </PlanCardSection>
        ))}

        <GroupedSection title="Build your own" footer="Makes a plan from your settings, with workouts picked fresh each day instead of a set schedule.">
          <ListRow label="Custom workout plan" icon={CATEGORY_ICON.strength} chevron onPress={onSelectWorkout} testID="plan-chooser-workout" />
          <ListRow label="Custom running plan" icon={CATEGORY_ICON.running}
            iconColor={hasPro ? undefined : PRO_GOLD}
            chevron={hasPro}
            trailing={hasPro ? undefined : lockTrailing}
            onPress={() => (hasPro ? onSelectRun() : showProGate('runPlans', openPaywall))}
            testID="plan-chooser-run" />
        </GroupedSection>
      </>
    );
  }

  return (
    <Drawer
      visible={visible}
      onClose={close}
      onBack={onBack}
      title={title}
      pinnedFooter={footer}
      scrollResetKey={`${page.kind}-${'step' in page ? page.step : ''}-${'id' in page ? page.id : ''}-${'week' in page ? page.week : ''}`}
      expand
      groupedBackground
    >
      {body}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  locked: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  footer: { paddingHorizontal: drawerNative.gutter, paddingVertical: space[2] },
  footerRow: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
  footerGrow: { flex: 1 },
  strip: { paddingVertical: space[3], gap: space[2], justifyContent: 'center' },
  stripCompact: { alignSelf: 'stretch', paddingTop: space[1] },
  stripBar: { flexDirection: 'row', gap: space[1] / 2, height: space[2] + space[1] / 2 },
  stripSeg: { flex: 1, borderRadius: radius.bar },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[3], rowGap: space[1] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  legendDot: { width: space[2], height: space[2], borderRadius: radius.bar },
  compareRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], paddingVertical: space[3] },
  compareLabel: { width: 84, paddingTop: space[1] / 2 },
  compareValue: { flex: 1 },
});
