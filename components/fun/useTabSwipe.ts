// Fun Mode: swipe left and right between the tabs. The page follows the finger and the next tab rides in beside it, so the
// one glowing line carries on from Home to Train to Run. The tab navigator still does the switching and the slide; a drag
// only moves the same values it animates.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, useWindowDimensions } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { FUN_SIZE } from '@/theme/fun';
import { haptic, TAB_SLIDE } from '@/theme/motion';

/** Route names, left to right. */
type Order = readonly string[];
interface Bar { state: { index: number; routes: { key: string; name: string }[] }; navigation: { navigate: (name: string) => void } }

/** Sideways travel before a drag counts, and how far up or down gives it to the page's own scroll instead. */
const START = 22;
const GIVE_UP = 14;
/** Let go past this share of the screen, or this fast, and the next tab comes in. */
const FAR = 0.32;
const FAST = 520;
/** The next tab is taken off screen at exactly 1, so a drag starts it a hair inside. */
const ON_SCREEN = 0.998;
/** Off-screen tabs are made ready this long after launch, so the first swipe has something to show. */
const WARM_MS = 2500;

export function useTabSwipe(on: boolean, order: Order) {
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const slides = on && !still;
  const bar = useRef<Bar | null>(null);
  const places = useRef<Record<string, Animated.Value>>({});
  const drag = useRef<{ from: string; left?: string; right?: string } | null>(null);
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setWarm(true), WARM_MS);
    return () => clearTimeout(t);
  }, [on]);

  const options = useCallback((name: string) => (!slides ? {} : {
    transitionSpec: { animation: 'spring' as const, config: TAB_SLIDE },
    sceneStyleInterpolator: ({ current }: { current: { progress: Animated.Value } }) => {
      places.current[name] = current.progress;
      return { sceneStyle: { transform: [{ translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-width, 0, width] }) }] } };
    },
  }), [slides, width]);

  const gesture = useMemo(() => {
    const move = (x: number) => {
      const d = drag.current;
      if (!d) return;
      // Nothing on that side: the page gives a little and comes back.
      const open = x < 0 ? d.right : d.left;
      const share = Math.max(-ON_SCREEN, Math.min(ON_SCREEN, (x / width) * (open ? 1 : 0.18)));
      places.current[d.from]?.setValue(share);
      if (d.right) places.current[d.right]?.setValue(share < 0 ? Math.min(ON_SCREEN, 1 + share) : 1);
      if (d.left) places.current[d.left]?.setValue(Math.max(-1, share - 1));
    };
    const settle = () => {
      const d = drag.current;
      if (!d) return;
      const to = (name: string | undefined, toValue: number) => {
        const place = name ? places.current[name] : undefined;
        if (place) Animated.spring(place, { ...TAB_SLIDE, toValue, useNativeDriver: true }).start();
      };
      to(d.from, 0); to(d.right, 1); to(d.left, -1);
    };
    return Gesture.Pan()
      .enabled(on)
      .runOnJS(true)
      .maxPointers(1)
      .activeOffsetX([-START, START])
      .failOffsetY([-GIVE_UP, GIVE_UP])
      // The floating dock has its own sideways drag.
      .hitSlop({ bottom: -FUN_SIZE.dock })
      .onStart(() => {
        const now = bar.current;
        const from = now?.state.routes[now.state.index]?.name;
        const at = from ? order.indexOf(from) : -1;
        drag.current = from && at >= 0 ? { from, left: order[at - 1], right: order[at + 1] } : null;
      })
      .onUpdate((e) => { if (slides) move(e.translationX); })
      .onEnd((e, ok) => {
        const d = drag.current;
        if (!d) return;
        const next = e.translationX < 0 ? d.right : d.left;
        const sameWay = e.velocityX * e.translationX > 0;
        const go = ok && next && (Math.abs(e.translationX) > width * FAR ? sameWay || Math.abs(e.velocityX) < FAST : sameWay && Math.abs(e.velocityX) > FAST);
        if (go) { haptic.select(); bar.current?.navigation.navigate(next); } else if (slides) settle();
      })
      .onFinalize(() => { drag.current = null; });
  }, [on, slides, order, width]);

  return {
    gesture,
    options,
    /** Make every tab ready before it is first opened. */
    ready: on && warm,
    /** Call with the tab bar's props, which know the current tab. */
    onBar: useCallback((props: unknown) => { bar.current = props as Bar; }, []),
  };
}
