/**
 * First-time tours (Phase 42): spotlight tours that teach each screen the first time it opens.
 *
 *   - The welcome sheet (components/tour/WelcomeSheet.tsx) asks once: "Show me around" turns the
 *     tours on, "I'll explore" leaves them off. Settings > Help can replay any of them.
 *   - A screen marks its parts with `useTourTarget('id')` (a ref on a View) and starts its tour
 *     with `useFirstTimeTour('home', ready)`. The tour runs once, then never again unless replayed.
 *   - The overlay (components/tour/SpotlightTour.tsx) is a transparent full-window layer, so it sits
 *     above sheets and Focus mode too. A step whose part is missing or off screen shows its card
 *     in the middle with no cut-out (or is skipped when the step says `optional`).
 *
 * Saved in AsyncStorage under `@zeal_tours_v1`.
 */
import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import React from 'react';
import { Dimensions, View, type ScrollView } from 'react-native';
import { useAppContext } from '@/context/AppContext';
import { useOpenSheets } from '@/services/openSheets';

export type TourId = 'home' | 'workout' | 'list' | 'focus' | 'run' | 'insights';
/** 'modes' is the List vs Focus sheet shown the first time a workout starts. */
export type TipId = TourId | 'modes';

export interface TourStep {
  /** The `useTourTarget` id to spotlight; null shows the card in the middle. */
  target: string | null;
  title: string;
  body: string;
  /** Skip the step when its part is not on screen (a card that only shows with history). */
  optional?: boolean;
  /** Used when `target` isn't on this screen (another workout style draws its list differently). */
  fallback?: string;
}

export const TOURS: Record<TourId, TourStep[]> = {
  home: [
    { target: 'home-calendar', title: 'Your week', body: 'Dots mark planned and finished days. Tap a day to see it, or the flame for your streak.' },
    { target: 'home-today', title: "Today's workout", body: 'Built from your settings, or from your plan once you start one. Tap Start to begin.' },
    { target: 'training-score-card', title: 'Training Score', body: 'Sums up how often and how hard you train. Tap it to open Insights.', optional: true },
    { target: 'dock-plus', title: 'The menu button', body: 'Bottom right: Favorites, Log Activity, Start a Plan and Track Live.' },
    { target: null, title: 'Swipe to train', body: 'Swipe left anywhere on Home to jump straight to the Workout tab.' },
  ],
  workout: [
    { target: 'workout-info-card', title: "Today's session", body: 'The style, time and focus of the workout Zeal built for you.' },
    { target: 'shuffle-workout', title: 'Shuffle', body: "Not feeling it? Shuffle builds a fresh workout with the same settings.", optional: true },
    { target: 'workout-sections', title: 'The parts of your session', body: 'Warm-up, workout and cool-down each have their own list, and they all fit inside your total time.', optional: true },
    { target: 'modify-workout-card', title: 'Make it yours', body: 'Change the style, time, split or equipment before you start.', optional: true },
    { target: 'start-workout-card', title: 'Start', body: "Starts the clock. You'll pick List or Focus mode the first time." },
  ],
  list: [
    { target: 'workout-first-row', fallback: 'workout-panel', title: 'List mode', body: 'Every exercise at once. Tap one to open its sets, roll the weight and reps, then tap the check to log a set.' },
    { target: 'train-focus-pill', title: 'Focus any time', body: 'Tap Focus for one set at a time, with big numbers and the rest timer.' },
  ],
  focus: [
    { target: 'focus-howto', title: 'One exercise at a time', body: 'Tap the name to see how to do it.' },
    { target: 'focus-log', title: 'Log the set', body: 'Drag the dial to set the weight, then log it. The rest timer starts by itself.', optional: true },
    { target: 'focus-swap', title: 'Swap', body: "Machine taken? Swap trades this exercise for one that works the same muscles.", optional: true },
    { target: 'focus-close', title: 'Back to the list', body: 'Your sets stay logged. Switch between List and Focus whenever you like.' },
  ],
  run: [
    { target: 'run-map', title: 'Ready to run', body: 'Your location and GPS status. Tap the map to make it bigger or plan a route.' },
    { target: 'run-setup', title: 'Pick a run, then Start', body: 'Choose easy, tempo, intervals and more. Your plan sets it for you once you start one.' },
    { target: 'run-week', title: 'This week', body: 'Your miles against your weekly goal. Your recent runs show here too; tap one for its map and splits.' },
    { target: null, title: 'While you run', body: 'Pace, distance and splits show live, with voice updates. Lock your phone and it keeps tracking.' },
  ],
  insights: [
    { target: 'insights-segments', title: 'Insights', body: 'Overview for the big picture, Strength and Running for the numbers, Awards for what you have earned.' },
    { target: 'insights-profile', title: 'Fitness profile', body: 'Your strength, endurance and other areas on one chart. Tap an area to see what feeds it.', optional: true },
    { target: null, title: 'Muscle readiness', body: 'Further down: green muscles are ready, amber are building, red still need rest. Zeal keeps your next workouts off the red ones.' },
  ],
};

/** Someone who picked Run has their run on Home. */
const HOME_TODAY_RUN: TourStep = {
  target: 'home-today', title: "Today's run", body: 'Picked from your recent runs, or from your plan once you start one. Tap Go to Run to begin.',
};

/** Where a tour's overlay draws: Focus mode is its own native screen, so it hosts its own overlay. */
export const TOUR_HOST: Record<TourId, 'app' | 'focus'> = {
  home: 'app', workout: 'app', list: 'app', focus: 'focus', run: 'app', insights: 'app',
};

export const TOUR_LABEL: Record<TourId, string> = {
  home: 'Home', workout: 'Workout tab', list: 'List mode', focus: 'Focus mode', run: 'Run tab', insights: 'Insights',
};

const KEY = '@zeal_tours_v1';
interface Saved {
  /** The welcome sheet's answer. Undefined: not asked yet. */
  choice?: 'tour' | 'explore';
  seen: TipId[];
}

export interface HighlightRect { x: number; y: number; width: number; height: number }

/**
 * A native page sheet (iOS 27 drawers) measures its contents from the sheet's own top, not the
 * screen's. The sheet provides its body view here; its bottom is the screen's bottom, so the
 * sheet's top on screen is the window height minus the body's height.
 */
export const TourFrameContext = createContext<RefObject<View | null> | null>(null);

function measure(node: View | null | undefined) {
  return new Promise<HighlightRect | null>((resolve) => {
    if (!node || typeof node.measureInWindow !== 'function') { resolve(null); return; }
    node.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
  });
}

export const [AppTourProvider, useAppTour] = createContextHook(() => {
  const runner = useAppContext().sides.pick === 'run';
  const [saved, setSaved] = useState<Saved>({ seen: [] });
  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState<{ id: TourId; step: number; steps: TourStep[] } | null>(null);
  /** The List vs Focus sheet. */
  const [modesVisible, setModesVisible] = useState(false);
  const targets = useRef(new Map<string, { ref: RefObject<View | null>; frame: RefObject<View | null> | null; scroll: RefObject<ScrollView | null> | null }>());

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) setSaved({ seen: [], ...JSON.parse(raw) }); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const persist = useCallback((next: Saved) => {
    setSaved(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const markSeen = useCallback((id: TipId) => {
    setSaved((s) => {
      if (s.seen.includes(id)) return s;
      const next = { ...s, seen: [...s.seen, id] };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  // Optional steps whose part isn't on this screen at all are left out up front, so "2 of 4" counts right.
  const startTour = useCallback((id: TourId) => {
    const all = TOURS[id].map((st) => (id === 'home' && st.target === 'home-today' && runner ? HOME_TODAY_RUN : st));
    const steps = all.filter((st) => !st.optional || (st.target && !!targets.current.get(st.target)?.ref.current));
    setActive({ id, step: 0, steps });
  }, [runner]);
  const finish = useCallback(() => {
    setActive((a) => { if (a) markSeen(a.id); return null; });
  }, [markSeen]);
  const advanceStep = useCallback(() => {
    setActive((a) => {
      if (!a) return a;
      if (a.step + 1 >= a.steps.length) { markSeen(a.id); return null; }
      return { ...a, step: a.step + 1 };
    });
  }, [markSeen]);
  const goBack = useCallback(() => setActive((a) => (a && a.step > 0 ? { ...a, step: a.step - 1 } : a)), []);

  /** The welcome sheet's answer. */
  const choose = useCallback((choice: 'tour' | 'explore') => persist({ ...saved, choice }), [persist, saved]);
  /** Settings > Help: show one tour (or all of them) again. */
  const replay = useCallback((ids?: TipId[]) => {
    persist({ choice: 'tour', seen: ids ? saved.seen.filter((s) => !ids.includes(s)) : [] });
  }, [persist, saved.seen]);
  /** Developer: back to a fresh install (the welcome sheet shows again). */
  const resetAll = useCallback(() => { setActive(null); persist({ seen: [] }); }, [persist]);

  const registerRef = useCallback((
    id: string, ref: RefObject<View | null>, frame: RefObject<View | null> | null = null, scroll: RefObject<ScrollView | null> | null = null,
  ) => {
    targets.current.set(id, { ref, frame, scroll });
  }, []);
  const hasTarget = useCallback((id: string) => !!targets.current.get(id)?.ref.current, []);
  /** Scrolls the screen so the part sits a little below the top. False when it has no scroll view. */
  const scrollToTarget = useCallback((id: string) => new Promise<boolean>((resolve) => {
    const t = targets.current.get(id);
    const scroll = t?.scroll?.current as (ScrollView & { getInnerViewRef?: () => View | null }) | null | undefined;
    const inner = scroll?.getInnerViewRef?.();
    const node = t?.ref.current;
    if (!scroll || !inner || !node || typeof node.measureLayout !== 'function') { resolve(false); return; }
    node.measureLayout(
      inner as never,
      (_x, y) => { scroll.scrollTo({ y: Math.max(0, y - Dimensions.get('window').height * 0.18), animated: true }); resolve(true); },
      () => resolve(false),
    );
  }), []);
  const unregisterRef = useCallback((id: string, ref: RefObject<View | null>) => {
    if (targets.current.get(id)?.ref === ref) targets.current.delete(id);
  }, []);
  const measureTarget = useCallback(async (id: string | null): Promise<HighlightRect | null> => {
    const t = id ? targets.current.get(id) : undefined;
    const r = await measure(t?.ref.current);
    if (!r || !t?.frame) return r;
    const f = await measure(t.frame.current);
    if (!f) return r;
    const sheetTop = Dimensions.get('window').height - (f.y + f.height);
    return { ...r, y: r.y + sheetTop };
  }, []);

  const wantsTours = saved.choice === 'tour';
  return useMemo(() => ({
    loaded,
    choice: saved.choice,
    wantsTours,
    seen: saved.seen,
    active,
    tourActive: !!active,
    modesVisible,
    setModesVisible,
    startTour,
    advanceStep,
    goBack,
    skipTour: finish,
    markSeen,
    choose,
    replay,
    resetAll,
    registerRef,
    unregisterRef,
    measureTarget,
    hasTarget,
    scrollToTarget,
    // Kept for older callers.
    tourCompleted: !active,
    currentStep: active?.step ?? 0,
    resetTour: async () => resetAll(),
  }), [loaded, saved.choice, wantsTours, saved.seen, active, modesVisible, startTour, advanceStep, goBack, finish, markSeen, choose, replay, resetAll, registerRef, unregisterRef, measureTarget, hasTarget, scrollToTarget]);
});

/** A ref for a part of the screen a tour can point at. Put it on a View (collapsable={false}). */
export function useTourTarget(id: string, opts?: { scroll?: RefObject<ScrollView | null> }) {
  const ref = useRef<View>(null);
  const frame = useContext(TourFrameContext);
  const { registerRef, unregisterRef } = useAppTour();
  const scroll = opts?.scroll ?? null;
  useEffect(() => {
    registerRef(id, ref, frame, scroll);
    return () => unregisterRef(id, ref);
  }, [id, frame, scroll, registerRef, unregisterRef]);
  return ref;
}

/** A part a tour can point at, registered from where it renders (inside a sheet, it knows the sheet). */
export function TourTarget({ id, children }: { id: string; children: React.ReactNode }) {
  const ref = useTourTarget(id);
  return <View ref={ref} collapsable={false}>{children}</View>;
}

/**
 * Runs a screen's tour the first time it opens, once the user asked for tours.
 * `ready`: the screen is focused and its parts are laid out.
 */
export function useFirstTimeTour(id: TourId, ready: boolean, delayMs = 700, sheetsAllowed = 0) {
  const { loaded, wantsTours, seen, active, modesVisible, startTour } = useAppTour();
  // Wait while a sheet covers the screen (a tour inside a sheet allows its own one).
  const sheets = useOpenSheets((s) => s.count);
  const due = loaded && wantsTours && ready && !seen.includes(id) && !active && !modesVisible && sheets <= sheetsAllowed;
  useEffect(() => {
    if (!due) return;
    const t = setTimeout(() => startTour(id), delayMs);
    return () => clearTimeout(t);
  }, [due, id, delayMs, startTour]);
}
