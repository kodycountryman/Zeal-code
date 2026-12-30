// Runs the app's real workout tracker without a phone: just enough of React, storage and time to log sets, close the
// app and open it again. Used by workout-recovery-tests.js. Closing throws everything in memory away, as iOS does.
const Module = require('module');

// ── Time, moved by hand ──
const RealDate = Date;
let clock = new RealDate(2026, 11, 30, 17).getTime();
let timers = [];
let nextTimer = 1;
global.Date = class extends RealDate {
  constructor(...a) { if (a.length === 0) super(clock); else super(...a); }
  static now() { return clock; }
};
const add = (fn, ms, every) => { const id = nextTimer++; timers.push({ id, fn, at: clock + (ms || 0), every }); return id; };
const drop = (id) => { timers = timers.filter((t) => t.id !== id); };
const breath = setImmediate;
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => breath(r)); };
global.setTimeout = (fn, ms) => add(fn, ms, 0);
global.setInterval = (fn, ms) => add(fn, ms, ms);
global.clearTimeout = global.clearInterval = drop;
global.requestAnimationFrame = (fn) => add(fn, 16, 0);
/** Let `ms` go by, running what falls due. */
async function pass(ms) {
  const end = clock + ms;
  await settle();
  for (;;) {
    const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
    if (!due) break;
    clock = Math.max(clock, due.at);
    if (due.every) due.at = clock + due.every; else drop(due.id);
    due.fn();
    await settle();
  }
  clock = end;
  await settle();
}

// ── The phone's storage: all that survives ──
const store = new Map();
const storage = { failNext: null, sets: [], full: false };
const AsyncStorage = {
  getItem: async (k) => (store.has(k) ? store.get(k) : null),
  setItem: async (k, v) => { if (storage.full && storage.full(k)) throw new Error('disk full'); storage.sets.push(k); store.set(k, v); },
  removeItem: async (k) => { store.delete(k); },
  multiRemove: async (ks) => { ks.forEach((k) => store.delete(k)); },
  getAllKeys: async () => [...store.keys()],
  clear: async () => store.clear(),
};

// ── React ──
let app = null; // the running app
const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
const slot = (make) => { const i = app.at++; if (!(i in app.slots)) app.slots[i] = make(); return app.slots[i]; };
const React = {
  useState(init) {
    const mine = app;
    const s = slot(() => { const c = { value: typeof init === 'function' ? init() : init }; c.set = (v) => { if (mine.dead) return; mine.queue.push([c, v]); mine.dirty(); }; return c; });
    return [s.value, s.set];
  },
  useRef: (v) => slot(() => ({ current: v })),
  useMemo(fn, deps) { const s = slot(() => ({})); if (!same(s.deps, deps)) { s.value = fn(); s.deps = deps; } return s.value; },
  useCallback: (fn, deps) => React.useMemo(() => fn, deps),
  useEffect(fn, deps) { const s = slot(() => ({ effect: true })); s.fn = fn; s.due = !deps || !same(s.deps, deps); s.deps = deps; },
};
React.useLayoutEffect = React.useEffect;
React.default = React;
React.__esModule = true;

const zustand = { __esModule: true, create: (make) => {
  const wire = (fn) => {
    let state; const subs = new Set();
    const set = (c, replace) => { const next = typeof c === 'function' ? c(state) : c; state = replace ? next : { ...state, ...next }; subs.forEach((f) => f(state)); };
    const api = { getState: () => state, setState: set, subscribe: (f) => { subs.add(f); return () => subs.delete(f); } };
    state = fn(set, api.getState, api);
    return Object.assign((pick) => (pick ? pick(state) : state), api);
  };
  return make ? wire(make) : wire;
} };

const appState = { subs: new Set(), currentState: 'active' };
const lockScreen = { queue: null, pending: [], ended: 0, published: 0 };
const nothing = async () => {};
const said = [];

/** What the tracker reads from the rest of the app. */
const world = {
  user: 'user-a', loaded: true, title: '', planSchedule: null, activePlan: null, daysDone: [], targetDone: 0, health: [], resetToken: 0, built: 0,
};
const ctx = () => ({
  loaded: world.loaded, currentUserId: world.user, currentWorkoutTitle: world.title,
  setCurrentWorkoutTitle: (t) => { world.title = t; if (app) app.dirty(); },
  workoutStyle: 'Strength', trainingSplit: 'Push/Pull/Legs', targetDuration: 60, restBetweenSets: 0.5, fitnessLevel: 'intermediate', sex: 'male', weight: 170,
  selectedEquipment: world.gym, muscleReadiness: [], exercisePreferences: {}, activePlan: world.activePlan, planSchedule: world.planSchedule,
  getTodayPrescription: () => world.planSchedule?.weeks.flatMap((w) => w.days).find((d) => d.date === world.today()) ?? null,
  markDayCompleted: (d) => world.daysDone.push(d), setMuscleReadiness() {}, saveState() {}, setHoursTrainedToday() {},
  targetDone: world.targetDone, setTargetDone: (n) => { world.targetDone = n; }, healthSyncEnabled: true, healthConnected: true,
  newUserResetToken: world.resetToken, warmUp: true, coolDown: true, workoutOverride: null,
});
world.today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const mocks = {
  react: React,
  zustand,
  '@nkzw/create-context-hook': { __esModule: true, default: (hook) => [hook, () => app.tracking] },
  '@react-native-async-storage/async-storage': { __esModule: true, default: AsyncStorage },
  'react-native': { Platform: { OS: 'ios' }, AppState: { get currentState() { return appState.currentState; }, addEventListener: (_e, f) => { appState.subs.add(f); return { remove: () => appState.subs.delete(f) }; } } },
  'expo-haptics': { NotificationFeedbackType: {}, notificationAsync: nothing, impactAsync: nothing, ImpactFeedbackStyle: {} },
  '@/context/AppContext': { useAppContext: ctx, useZealTheme: () => ({ accent: '#f60' }) },
  '@/context/SubscriptionContext': { useSubscription: () => ({ hasPro: true, proStatusReady: true }) },
  '@/services/cloudSync': { pullWorkoutHistory: async () => null, pullPersonalRecords: async () => null, pushWorkoutHistory: nothing, pushPersonalRecords: nothing },
  '@/services/healthSync': { saveSessionToHealth: async (s) => { world.health.push(s.data); } },
  '@/services/notificationService': { scheduleRestCompleteNotification: nothing, cancelRestCompleteNotification: nothing },
  '@/services/workoutVoice': { sayWorkout: (kind) => { said.push(kind); }, stopWorkoutVoice() {} },
  '@/services/aiWorkoutGenerator': { generateWorkoutAsync: async () => { world.built += 1; return world.build(100 + world.built); } },
  '@/modules/zeal-live-activity/src': {
    syncWorkoutSession: async (p) => { if (lockScreen.pending.length) return 'pending'; lockScreen.queue = p.queue; lockScreen.published += 1; return 'ok'; },
    consumePendingLogs: () => { const logs = lockScreen.pending; lockScreen.pending = []; return { logs, rest: null }; },
    endWorkoutSession: async () => { lockScreen.queue = null; lockScreen.pending = []; lockScreen.ended += 1; },
    addExternalLogListener: () => ({ remove() {} }),
  },
};
const load = Module._load;
Module._load = function (id, ...rest) { return mocks[id] ?? load.call(this, id, ...rest); };
const { ROOT, require: req } = require('./harness.js');

/** Files that hold state in memory: loaded afresh each time the app opens. */
const FRESH = ['context/WorkoutTrackingContext.tsx', 'components/LiveActivitySync.tsx', 'services/workoutRecovery.ts', 'services/sessionScreen.ts',
  'services/midwayUndo.ts', 'services/partners.ts', 'services/toast.ts', 'services/exerciseAffinity.ts', 'hooks/useFirstSessions.ts', 'hooks/useToday.ts'];

function render(mine) {
  if (mine.dead) return;
  mine.waiting = false;
  for (let turn = 0; turn < 60; turn++) {
    for (const [c, v] of mine.queue.splice(0)) c.value = typeof v === 'function' ? v(c.value) : v;
    mine.again = false;
    mine.at = 0;
    mine.tracking = mine.provider();
    mine.lockScreen();
    for (const s of mine.slots) if (s.effect && s.due) { s.due = false; if (typeof s.undo === 'function') s.undo(); s.undo = s.fn(); }
    if (!mine.queue.length && !mine.again) return;
  }
  throw new Error('The app never stops drawing');
}

/** Open the app: a cold start from what the phone kept. */
async function open() {
  for (const f of FRESH) delete require.cache[require.resolve(`${ROOT}/${f}`)];
  appState.subs.clear();
  app = { slots: [], at: 0, queue: [], dead: false, waiting: false };
  const mine = app;
  mine.dirty = () => { mine.again = true; if (!mine.waiting) { mine.waiting = true; Promise.resolve().then(() => { if (mine.waiting) render(mine); }); } };
  mine.provider = req('context/WorkoutTrackingContext.tsx').WorkoutTrackingProvider;
  mine.lockScreen = req('components/LiveActivitySync.tsx').default;
  render(mine);
  await pass(50);
}

/** The app is gone: nothing gets to tidy up or save. `away` seconds later it can be opened again. */
function close(away = 0) { app.dead = true; app = null; timers = []; clock += away * 1000; }

const leave = async () => { appState.currentState = 'background'; [...appState.subs].forEach((f) => f('background')); await settle(); };
const back = async () => { appState.currentState = 'active'; [...appState.subs].forEach((f) => f('active')); await settle(); };

module.exports = {
  open, close, leave, back, pass, settle, store, storage, world, lockScreen, said, req,
  now: () => clock, at: (ms) => { clock = ms; },
  get app() { return app.tracking; },
  get screen() { return req('services/sessionScreen.ts'); },
  get undo() { return req('services/midwayUndo.ts').useMidwayUndo; },
  get partner() { return req('services/partners.ts').usePartnerSession; },
  get toasts() { return req('services/toast.ts').useToastStore.getState(); },
};
