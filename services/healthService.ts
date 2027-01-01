import { Platform } from 'react-native';
// HealthKit is iPhone-only — iPadOS reports Platform.OS === 'ios' but does not support HealthKit.
// Detect iPad by checking for iPad-specific user agent or the isPad flag.
const isIPad = (): boolean => {
  if (Platform.OS !== 'ios') return false;
  // React Native exposes Platform.isPad on iOS builds
  return !!(Platform as any).isPad;
};

export interface HealthPermissionResult {
  granted: boolean;
  error?: string;
}

export interface WorkoutWriteData {
  startDate: Date;
  endDate: Date;
  activityType: string;
  calories?: number;
  duration: number;
}

export interface RunWriteData {
  startDate: Date;
  endDate: Date;
  /** Total distance in meters. */
  distanceMeters: number;
  /** Total active duration in minutes. */
  duration: number;
  calories?: number;
  /** Sport: 'running' (default), 'walking', 'hiking', or another cardio sport. */
  runType?: 'running' | 'walking' | 'hiking' | 'cycling' | 'swimming' | 'rowing' | 'elliptical' | 'hiit' | 'other';
  /** Optional GPS route samples for HKWorkoutRoute (iOS). */
  route?: { latitude: number; longitude: number; altitude: number | null; timestamp: number }[];
}

export interface RunSession extends HealthWorkoutSession {
  /** Distance in meters, when reported by Health source. */
  distanceMeters?: number;
  /** Average heart rate during the run (bpm). */
  averageHeartRate?: number;
}

export interface HealthData {
  steps: number;
  activeCalories: number;
  restingHeartRate: number | null;
  /** Heart-rate variability (SDNN, ms), average of the last ~2 days. iOS only. */
  hrvMs: number | null;
  /** Hours asleep last night. iOS only. */
  sleepHours: number | null;
  /** Latest body weight in pounds. iOS only. */
  bodyWeightLbs: number | null;
}

export interface HealthWorkoutSession {
  id: string;
  startDate: Date;
  endDate: Date;
  duration: number;
  activityType: string;
  calories?: number;
  sourceName?: string;
  /** Bundle id of the app that recorded it (iOS). Used to tell Zeal's own writes from a watch's. */
  sourceId?: string;
  /** Distance in meters, when the workout has one (runs, rides, walks). */
  distanceMeters?: number;
  /** True when the user typed it into Health by hand instead of a device recording it. */
  userEntered?: boolean;
}

function loadAppleHealthKit(): any {
  try {
    // react-native-health builds its export with Object.assign({}, NativeModules.AppleHealthKit),
    // which copies nothing when React Native hands back the native module lazily (the new
    // architecture), and its CommonJS export has no `.default`. Either way the old code ended up
    // with an object that had no methods and Apple Health looked "not available" even in a native
    // build. So: use the library export if it actually has methods, otherwise talk to the native
    // module directly and attach the library's constants.
    const mod = require('react-native-health');
    const exported = mod?.default ?? mod;
    if (exported && typeof exported.initHealthKit === 'function') return exported;

    const { NativeModules } = require('react-native');
    const native = NativeModules?.AppleHealthKit;
    if (!native || typeof native.initHealthKit !== 'function') {
      __DEV__ && console.log('[HealthService] AppleHealthKit native module is missing from this build');
      return null;
    }
    const Constants = exported?.Constants ?? require('react-native-health/src/constants');
    return new Proxy({ Constants }, {
      get(target: any, prop: string | symbol) {
        if (prop === 'Constants') return target.Constants;
        const value = native[prop as string];
        return typeof value === 'function' ? value.bind(native) : value;
      },
    });
  } catch {
    __DEV__ && console.log('[HealthService] react-native-health not available (Expo Go / web)');
    return null;
  }
}

function loadHealthConnect(): any {
  try {
    return require('react-native-health-connect');
  } catch {
    __DEV__ && console.log('[HealthService] react-native-health-connect not available (Expo Go / web)');
    return null;
  }
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

class HealthService {
  private _initialized = false;
  private _permissionsGranted = false;
  private _initPromise: Promise<HealthPermissionResult> | null = null;
  private _appleHealthKit: any = null;
  private _healthConnect: any = null;
  private _loadAttempted = false;

  private _ensureLoaded() {
    if (this._loadAttempted) return;
    this._loadAttempted = true;
    if (Platform.OS === 'ios') {
      this._appleHealthKit = loadAppleHealthKit();
    } else if (Platform.OS === 'android') {
      this._healthConnect = loadHealthConnect();
    }
  }

  isAvailable(): boolean {
    if (Platform.OS === 'web') return false;
    // HealthKit is not available on iPad — guard before loading the module
    if (Platform.OS === 'ios' && isIPad()) return false;
    this._ensureLoaded();
    if (Platform.OS === 'ios') return this._appleHealthKit !== null;
    if (Platform.OS === 'android') return this._healthConnect !== null;
    return false;
  }

  isConnected(): boolean {
    return this._initialized && this._permissionsGranted;
  }

  setConnectedFromStorage(value: boolean) {
    if (value && this.isAvailable()) {
      // HealthKit (and Health Connect) must be re-initialized on every app
      // launch — flipping the flags alone leaves every query silently
      // failing. Permissions were already granted, so this re-init is
      // non-interactive (no permission sheet is shown again).
      void this.requestPermissions().then((res) => {
        __DEV__ && console.log('[HealthService] Silent re-init from storage:', res.granted, res.error ?? '');
      });
    }
  }

  // Queries issued while a (re-)init is still in flight wait for it instead
  // of failing the initialized-flags check with empty results.
  private async _waitForPendingInit(): Promise<void> {
    if (!this._initialized && this._initPromise) {
      try { await this._initPromise; } catch { /* handled by caller flags */ }
    }
  }

  /** Resolves once any launch re-init has settled; true when Health can be read. */
  async ready(): Promise<boolean> {
    await this._waitForPendingInit();
    return this.isConnected();
  }

  /**
   * For the automatic sync, when storage says Health is connected: waits for the launch re-init
   * and, if that failed (it can when it runs before the app is fully active), tries once more.
   * iOS only: HealthKit's init shows no sheet for permissions already answered, while Health
   * Connect's request could open its permission screen unasked.
   */
  async ensureConnected(): Promise<boolean> {
    if (await this.ready()) return true;
    if (Platform.OS !== 'ios' || !this.isAvailable()) return false;
    const res = await this.requestPermissions();
    __DEV__ && console.log('[HealthService] Re-init before auto sync:', res.granted, res.error ?? '');
    return this.isConnected();
  }

  async requestPermissions(): Promise<HealthPermissionResult> {
    __DEV__ && console.log('[HealthService] Requesting permissions on', Platform.OS);
    this._ensureLoaded();
    const inFlight = this._doRequestPermissions();
    this._initPromise = inFlight;
    try {
      return await inFlight;
    } finally {
      if (this._initPromise === inFlight) this._initPromise = null;
    }
  }

  private async _doRequestPermissions(): Promise<HealthPermissionResult> {
    try {
      if (Platform.OS === 'ios') return await this._requestHealthKit();
      if (Platform.OS === 'android') return await this._requestHealthConnect();
      return { granted: false, error: 'Health sync not supported on web' };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      __DEV__ && console.log('[HealthService] Permission error:', msg);
      return { granted: false, error: msg };
    }
  }

  private async _requestHealthKit(): Promise<HealthPermissionResult> {
    if (!this._appleHealthKit) {
      return { granted: false, error: 'Apple Health not available on this device or build' };
    }
    return new Promise((resolve) => {
      const AHK = this._appleHealthKit;
      const permissions = {
        permissions: {
          read: [
            AHK.Constants.Permissions.StepCount,
            AHK.Constants.Permissions.ActiveEnergyBurned,
            AHK.Constants.Permissions.RestingHeartRate,
            AHK.Constants.Permissions.HeartRate,
            // Read workouts recorded by watches (Garmin/Fitbit/Amazfit → Apple Health)
            AHK.Constants.Permissions.Workout,
            AHK.Constants.Permissions.DistanceWalkingRunning,
            // Recovery signals for readiness, and body weight for the profile.
            AHK.Constants.Permissions.HeartRateVariability,
            AHK.Constants.Permissions.SleepAnalysis,
            AHK.Constants.Permissions.Weight,
            // Shown beside a run or workout's heart rate graph.
            AHK.Constants.Permissions.Vo2Max,
            // The map a watch or phone saved with a run or walk.
            AHK.Constants.Permissions.WorkoutRoute,
          ],
          write: [
            AHK.Constants.Permissions.Workout,
            AHK.Constants.Permissions.ActiveEnergyBurned,
          ],
        },
      };
      AHK.initHealthKit(permissions, (err: any) => {
        if (err) {
          __DEV__ && console.log('[HealthService] HealthKit init error:', err);
          resolve({ granted: false, error: String(err) });
        } else {
          __DEV__ && console.log('[HealthService] HealthKit initialized successfully');
          this._appleHealthKit = AHK;
          this._initialized = true;
          this._permissionsGranted = true;
          resolve({ granted: true });
        }
      });
    });
  }

  private async _requestHealthConnect(): Promise<HealthPermissionResult> {
    if (!this._healthConnect) {
      return { granted: false, error: 'Health Connect not available on this device or build' };
    }
    try {
      const { initialize, requestPermission } = this._healthConnect;
      __DEV__ && console.log('[HealthService] Initializing Health Connect');
      await initialize();
      const results = await requestPermission([
        { accessType: 'read', recordType: 'Steps' },
        { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
        { accessType: 'read', recordType: 'RestingHeartRate' },
        { accessType: 'read', recordType: 'ExerciseSession' },
        { accessType: 'write', recordType: 'ExerciseSession' },
        { accessType: 'write', recordType: 'ActiveCaloriesBurned' },
        { accessType: 'write', recordType: 'Distance' },
      ]);
      const allGranted = Array.isArray(results) && results.every((r: any) => r.granted);
      __DEV__ && console.log('[HealthService] Health Connect permissions:', results);
      if (allGranted) {
        this._initialized = true;
        this._permissionsGranted = true;
      }
      return { granted: allGranted };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      __DEV__ && console.log('[HealthService] Health Connect error:', msg);
      return { granted: false, error: msg };
    }
  }

  async getSteps(date: Date = new Date()): Promise<number> {
    await this._waitForPendingInit();
    if (!this._initialized || !this._permissionsGranted) return 0;
    this._ensureLoaded();
    if (Platform.OS === 'ios' && this._appleHealthKit) {
      return new Promise((resolve) => {
        const options = { date: date.toISOString() };
        this._appleHealthKit.getStepCount(options, (err: any, result: any) => {
          if (err) { resolve(0); return; }
          resolve(result?.value ?? 0);
        });
      });
    }
    if (Platform.OS === 'android' && this._healthConnect) {
      try {
        const { readRecords } = this._healthConnect;
        const start = startOfToday();
        const { records } = await readRecords('Steps', {
          timeRangeFilter: {
            operator: 'between',
            startTime: start.toISOString(),
            endTime: date.toISOString(),
          },
        });
        return records.reduce((sum: number, r: any) => sum + (r.count ?? 0), 0);
      } catch (e) {
        __DEV__ && console.log('[HealthService] getSteps Android error:', e);
        return 0;
      }
    }
    return 0;
  }

  async getActiveEnergy(date: Date = new Date()): Promise<number> {
    await this._waitForPendingInit();
    if (!this._initialized || !this._permissionsGranted) return 0;
    this._ensureLoaded();
    if (Platform.OS === 'ios' && this._appleHealthKit) {
      return new Promise((resolve) => {
        const start = startOfToday();
        const options = {
          startDate: start.toISOString(),
          endDate: date.toISOString(),
          ascending: false,
          limit: 0,
        };
        this._appleHealthKit.getActiveEnergyBurned(options, (err: any, results: any[]) => {
          if (err || !results?.length) { resolve(0); return; }
          const total = results.reduce((sum: number, r: any) => sum + (r.value ?? 0), 0);
          resolve(Math.round(total));
        });
      });
    }
    if (Platform.OS === 'android' && this._healthConnect) {
      try {
        const { readRecords } = this._healthConnect;
        const start = startOfToday();
        const { records } = await readRecords('ActiveCaloriesBurned', {
          timeRangeFilter: {
            operator: 'between',
            startTime: start.toISOString(),
            endTime: date.toISOString(),
          },
        });
        const total = records.reduce((sum: number, r: any) => sum + (r.energy?.inKilocalories ?? 0), 0);
        return Math.round(total);
      } catch (e) {
        __DEV__ && console.log('[HealthService] getActiveEnergy Android error:', e);
        return 0;
      }
    }
    return 0;
  }

  async getHeartRate(date: Date = new Date()): Promise<number | null> {
    await this._waitForPendingInit();
    if (!this._initialized || !this._permissionsGranted) return null;
    this._ensureLoaded();
    if (Platform.OS === 'ios' && this._appleHealthKit) {
      return new Promise((resolve) => {
        const sevenDaysAgo = new Date(date);
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const options = {
          startDate: sevenDaysAgo.toISOString(),
          endDate: date.toISOString(),
          ascending: false,
          limit: 5,
        };
        this._appleHealthKit.getHeartRateSamples(options, (err: any, results: any[]) => {
          if (err || !results?.length) { resolve(null); return; }
          const avg = results.reduce((sum: number, r: any) => sum + (r.value ?? 0), 0) / results.length;
          resolve(Math.round(avg) || null);
        });
      });
    }
    if (Platform.OS === 'android' && this._healthConnect) {
      try {
        const { readRecords } = this._healthConnect;
        const sevenDaysAgo = new Date(date);
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const { records } = await readRecords('RestingHeartRate', {
          timeRangeFilter: {
            operator: 'between',
            startTime: sevenDaysAgo.toISOString(),
            endTime: date.toISOString(),
          },
        });
        if (!records.length) return null;
        const latest = records[records.length - 1];
        return Math.round(latest.beatsPerMinute ?? 0) || null;
      } catch (e) {
        __DEV__ && console.log('[HealthService] getHeartRate Android error:', e);
        return null;
      }
    }
    return null;
  }

  /** Run an Apple Health query with a callback API; resolves null on error or off iOS. */
  private async _ahk<T>(call: (ahk: any, done: (err: any, res: any) => void) => void, map: (res: any) => T | null): Promise<T | null> {
    await this._waitForPendingInit();
    if (!this._initialized || !this._permissionsGranted) return null;
    this._ensureLoaded();
    if (Platform.OS !== 'ios' || !this._appleHealthKit) return null;
    return new Promise((resolve) => {
      try {
        call(this._appleHealthKit, (err, res) => {
          if (err || res == null) { resolve(null); return; }
          try { resolve(map(res)); } catch { resolve(null); }
        });
      } catch {
        resolve(null);
      }
    });
  }

  /** The latest resting heart rate (bpm) from the last 7 days. iOS only. */
  async getRestingHeartRateBpm(): Promise<number | null> {
    const end = new Date();
    const start = new Date(end.getTime() - 7 * 86400000);
    return this._ahk(
      (ahk, done) => ahk.getRestingHeartRateSamples({ startDate: start.toISOString(), endDate: end.toISOString(), ascending: false, limit: 1 }, done),
      (res: any[]) => (res.length ? Math.round(res[0].value) || null : null),
    );
  }

  /** Heart-rate variability (SDNN, ms), averaged over the last 2 days. iOS only. */
  async getHrvMs(): Promise<number | null> {
    const end = new Date();
    const start = new Date(end.getTime() - 2 * 86400000);
    return this._ahk(
      (ahk, done) => ahk.getHeartRateVariabilitySamples({ startDate: start.toISOString(), endDate: end.toISOString(), ascending: false, limit: 20 }, done),
      (res: any[]) => {
        if (!res.length) return null;
        const avg = res.reduce((sum, r) => sum + (r.value ?? 0), 0) / res.length;
        // HealthKit reports SDNN in seconds through this library; show milliseconds.
        const ms = avg < 1 ? avg * 1000 : avg;
        return Math.round(ms) || null;
      },
    );
  }

  /** Hours asleep since 6 pm yesterday (asleep stages only, not time in bed). iOS only. */
  async getLastNightSleepHours(): Promise<number | null> {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - 1);
    start.setHours(18, 0, 0, 0);
    return this._ahk(
      (ahk, done) => ahk.getSleepSamples({ startDate: start.toISOString(), endDate: end.toISOString(), limit: 200 }, done),
      (res: any[]) => {
        const asleepMs = res
          .filter(r => typeof r.value === 'string' && r.value.toUpperCase().includes('ASLEEP') || ['CORE', 'DEEP', 'REM'].includes(String(r.value).toUpperCase()))
          .reduce((sum, r) => sum + Math.max(0, new Date(r.endDate).getTime() - new Date(r.startDate).getTime()), 0);
        return asleepMs > 0 ? Math.round((asleepMs / 3600000) * 10) / 10 : null;
      },
    );
  }

  /** The latest body weight in pounds. iOS only. */
  async getLatestWeightLbs(): Promise<number | null> {
    return this._ahk(
      (ahk, done) => ahk.getLatestWeight({ unit: 'pound' }, done),
      (res: any) => (res?.value ? Math.round(res.value) : null),
    );
  }

  async getAllHealthData(): Promise<HealthData> {
    const now = new Date();
    const [steps, activeCalories, recentHeartRate, restingBpm, hrvMs, sleepHours, bodyWeightLbs] = await Promise.all([
      this.getSteps(now),
      this.getActiveEnergy(now),
      this.getHeartRate(now),
      this.getRestingHeartRateBpm(),
      this.getHrvMs(),
      this.getLastNightSleepHours(),
      this.getLatestWeightLbs(),
    ]);
    // Prefer the true resting heart rate; fall back to recent heart-rate samples.
    return { steps, activeCalories, restingHeartRate: restingBpm ?? recentHeartRate, hrvMs, sleepHours, bodyWeightLbs };
  }

  /** The newest VO2 max (ml/kg/min) in the 30 days up to `date`. iOS only. */
  async getVo2Max(date: Date): Promise<number | null> {
    const day = 86400000;
    return this._ahk(
      (ahk, done) => ahk.getVo2MaxSamples({
        startDate: new Date(date.getTime() - 30 * day).toISOString(),
        endDate: new Date(date.getTime() + day).toISOString(),
        ascending: false,
        limit: 1,
      }, done),
      (res: any[]) => (res[0]?.value > 0 ? Math.round(res[0].value as number) : null),
    );
  }

  /** Every heart rate reading between two times. iOS only. */
  async getHeartRateSamples(start: Date, end: Date): Promise<{ t: number; bpm: number; sourceName?: string }[]> {
    const samples = await this._ahk(
      (ahk, done) => ahk.getHeartRateSamples({ startDate: start.toISOString(), endDate: end.toISOString(), ascending: true }, done),
      (res: any[]) => res.map((r) => ({ t: new Date(r.startDate).getTime(), bpm: r.value as number, sourceName: r.sourceName as string | undefined })),
    );
    return samples ?? [];
  }

  /** Active calories Health holds between two times, overlapping devices counted once. iOS only. */
  async getActiveEnergyBetween(start: Date, end: Date): Promise<number | null> {
    return this._ahk(
      (ahk, done) => ahk.getActiveEnergyBurned({ startDate: start.toISOString(), endDate: end.toISOString(), period: 1, ascending: true }, done),
      (res: any[]) => {
        const sum = res
          .filter((r) => new Date(r.startDate).getTime() < end.getTime())
          .reduce((n, r) => n + (typeof r.value === 'number' ? r.value : 0), 0);
        return sum >= 1 ? Math.round(sum) : null;
      },
    );
  }

  /** The GPS route Health holds for one workout (iOS), oldest point first. Empty when it has none. */
  async getWorkoutRoute(workoutId: string): Promise<{ latitude: number; longitude: number; altitude: number | null; timestamp: number }[]> {
    if (Platform.OS !== 'ios' || !this._appleHealthKit || !this.isConnected()) return [];
    return new Promise((resolve) => {
      try {
        this._appleHealthKit.getWorkoutRouteSamples({ id: workoutId }, (err: any, results: any) => {
          const rows: any[] = Array.isArray(results?.data?.locations) ? results.data.locations : [];
          if (err || rows.length === 0) { resolve([]); return; }
          resolve(rows
            .map((r) => ({
              latitude: Number(r.latitude),
              longitude: Number(r.longitude),
              altitude: typeof r.altitude === 'number' ? r.altitude : null,
              timestamp: new Date(r.timestamp).getTime(),
            }))
            .filter((r) => isFinite(r.latitude) && isFinite(r.longitude))
            .sort((a, b) => a.timestamp - b.timestamp));
        });
      } catch {
        resolve([]);
      }
    });
  }

  async getRecentWorkouts(days: number = 7, limit: number = 100): Promise<HealthWorkoutSession[]> {
    await this._waitForPendingInit();
    if (!this._initialized || !this._permissionsGranted) {
      __DEV__ && console.log('[HealthService] getRecentWorkouts skipped — not connected');
      return [];
    }
    this._ensureLoaded();
    const now = new Date();
    const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    __DEV__ && console.log('[HealthService] Reading workouts since', since.toISOString());

    if (Platform.OS === 'ios' && this._appleHealthKit) {
      return new Promise((resolve) => {
        // react-native-health has no "getWorkoutSamples"; workouts come from the anchored query.
        // Each item: { id, activityName, calories (kcal), distance (miles), start, end,
        // duration (seconds), sourceName, sourceId, device, tracked }.
        const options = {
          startDate: since.toISOString(),
          endDate: now.toISOString(),
          limit,
        };
        this._appleHealthKit.getAnchoredWorkouts(options, (err: any, results: any) => {
          const rows: any[] = Array.isArray(results?.data) ? results.data : [];
          if (err || !Array.isArray(results?.data)) {
            __DEV__ && console.log('[HealthService] getAnchoredWorkouts error:', err);
            resolve([]);
            return;
          }
          const sessions: HealthWorkoutSession[] = rows.map((r: any, idx: number) => {
            const start = new Date(r.start ?? since);
            const end = new Date(r.end ?? now);
            const seconds = typeof r.duration === 'number' && r.duration > 0 ? r.duration : (end.getTime() - start.getTime()) / 1000;
            const miles = typeof r.distance === 'number' ? r.distance : 0;
            return {
              id: r.id ?? `ahk_${idx}_${start.getTime()}`,
              startDate: start,
              endDate: end,
              duration: Math.round(seconds / 60),
              activityType: r.activityName ?? 'Workout',
              calories: typeof r.calories === 'number' && r.calories > 0 ? Math.round(r.calories) : undefined,
              sourceName: r.sourceName ?? undefined,
              sourceId: r.sourceId ?? undefined,
              distanceMeters: miles > 0 ? Math.round(miles * 1609.344) : undefined,
              userEntered: r.tracked === false,
            };
          }).filter(s => s.duration > 0);
          // Newest first, like the Android path.
          sessions.sort((x, y) => y.startDate.getTime() - x.startDate.getTime());
          __DEV__ && console.log('[HealthService] iOS workouts found:', sessions.length);
          resolve(sessions);
        });
      });
    }

    if (Platform.OS === 'android' && this._healthConnect) {
      try {
        const { readRecords } = this._healthConnect;
        const { records } = await readRecords('ExerciseSession', {
          timeRangeFilter: {
            operator: 'between',
            startTime: since.toISOString(),
            endTime: now.toISOString(),
          },
        });
        const sessions: HealthWorkoutSession[] = (records as any[]).map((r: any, idx: number) => {
          const start = new Date(r.startTime);
          const end = new Date(r.endTime);
          const durationMin = Math.round((end.getTime() - start.getTime()) / 60000);
          return {
            id: r.metadata?.id ?? `hc_${idx}_${start.getTime()}`,
            startDate: start,
            endDate: end,
            duration: durationMin,
            activityType: r.title ?? String(r.exerciseType ?? 'Workout'),
            calories: undefined,
            sourceName: r.metadata?.dataOrigin ?? undefined,
          };
        }).filter((s: HealthWorkoutSession) => s.duration > 0);
        __DEV__ && console.log('[HealthService] Android workouts found:', sessions.length);
        return sessions;
      } catch (e) {
        __DEV__ && console.log('[HealthService] getRecentWorkouts Android error:', e);
        return [];
      }
    }
    return [];
  }

  async writeWorkout(data: WorkoutWriteData): Promise<boolean> {
    await this._waitForPendingInit();
    if (!this._initialized || !this._permissionsGranted) {
      __DEV__ && console.log('[HealthService] writeWorkout skipped — not connected');
      return false;
    }
    this._ensureLoaded();
    __DEV__ && console.log('[HealthService] Writing workout:', data.activityType, data.duration, 'min');
    if (Platform.OS === 'ios' && this._appleHealthKit) {
      return new Promise((resolve) => {
        const options = {
          type: this._mapActivityTypeIOS(data.activityType),
          startDate: data.startDate.toISOString(),
          endDate: data.endDate.toISOString(),
          duration: data.duration,
          // The library only knows small calories; 1 kcal is 1000 of them.
          energyBurned: (data.calories ?? 0) * 1000,
          energyBurnedUnit: 'calorie',
        };
        this._appleHealthKit.saveWorkout(options, (err: any, result: any) => {
          if (err) {
            __DEV__ && console.log('[HealthService] writeWorkout iOS error:', err);
            resolve(false);
          } else {
            __DEV__ && console.log('[HealthService] writeWorkout iOS success:', result);
            resolve(true);
          }
        });
      });
    }
    if (Platform.OS === 'android' && this._healthConnect) {
      try {
        const { insertRecords } = this._healthConnect;
        await insertRecords([
          {
            recordType: 'ExerciseSession',
            startTime: data.startDate.toISOString(),
            endTime: data.endDate.toISOString(),
            exerciseType: this._mapActivityTypeAndroid(data.activityType),
            title: data.activityType,
          },
        ]);
        __DEV__ && console.log('[HealthService] writeWorkout Android success');
        return true;
      } catch (e: unknown) {
        __DEV__ && console.log('[HealthService] writeWorkout Android error:', e);
        return false;
      }
    }
    return false;
  }

  // ─── Run-Specific Methods ──────────────────────────────────────────────

  /**
   * Write a run/walk/hike to Apple Health or Health Connect, including distance.
   * Returns true on success.
   */
  async writeRunWorkout(data: RunWriteData): Promise<boolean> {
    await this._waitForPendingInit();
    if (!this._initialized || !this._permissionsGranted) {
      __DEV__ && console.log('[HealthService] writeRunWorkout skipped — not connected');
      return false;
    }
    this._ensureLoaded();
    const runType = data.runType ?? 'running';
    __DEV__ && console.log('[HealthService] Writing run:', runType, data.distanceMeters, 'm', data.duration, 'min');

    if (Platform.OS === 'ios' && this._appleHealthKit) {
      return new Promise((resolve) => {
        const options = {
          type: this._mapRunTypeIOS(runType),
          startDate: data.startDate.toISOString(),
          endDate: data.endDate.toISOString(),
          duration: data.duration,
          energyBurned: (data.calories ?? 0) * 1000,
          energyBurnedUnit: 'calorie',
          distance: data.distanceMeters,
          distanceUnit: 'meter',
        };
        this._appleHealthKit.saveWorkout(options, (err: any, result: any) => {
          if (err) {
            __DEV__ && console.log('[HealthService] writeRunWorkout iOS error:', err);
            resolve(false);
          } else {
            __DEV__ && console.log('[HealthService] writeRunWorkout iOS success:', result);
            resolve(true);
          }
        });
      });
    }

    if (Platform.OS === 'android' && this._healthConnect) {
      try {
        const { insertRecords } = this._healthConnect;
        const exerciseTypeCode = this._mapRunTypeAndroid(runType);
        await insertRecords([
          {
            recordType: 'ExerciseSession',
            startTime: data.startDate.toISOString(),
            endTime: data.endDate.toISOString(),
            exerciseType: exerciseTypeCode,
            title: this._runTypeTitle(runType),
          },
          {
            recordType: 'Distance',
            startTime: data.startDate.toISOString(),
            endTime: data.endDate.toISOString(),
            distance: { value: data.distanceMeters, unit: 'meters' },
          },
        ]);
        __DEV__ && console.log('[HealthService] writeRunWorkout Android success');
        return true;
      } catch (e) {
        __DEV__ && console.log('[HealthService] writeRunWorkout Android error:', e);
        return false;
      }
    }
    return false;
  }

  /**
   * Read recent run/walk/hike sessions from Health Kit / Health Connect.
   * Returns sessions ordered most-recent first.
   */
  async getRecentRuns(days: number = 30): Promise<RunSession[]> {
    const all = await this.getRecentWorkouts(days);
    const isRunLike = (activity: string) => {
      const a = activity.toLowerCase();
      return a.includes('run') || a.includes('walk') || a.includes('hik');
    };
    return all.filter(s => isRunLike(s.activityType));
  }

  private _runTypeTitle(runType: NonNullable<RunWriteData['runType']>): string {
    const map: Record<string, string> = {
      walking: 'Walk', hiking: 'Hike', cycling: 'Ride', swimming: 'Swim', rowing: 'Row',
      elliptical: 'Elliptical', hiit: 'HIIT', other: 'Workout',
    };
    return map[runType] ?? 'Run';
  }

  private _mapRunTypeIOS(runType: NonNullable<RunWriteData['runType']>): string {
    const map: Record<string, string> = {
      walking: 'Walking',
      hiking: 'Hiking',
      cycling: 'Cycling',
      swimming: 'Swimming',
      rowing: 'Rowing',
      elliptical: 'Elliptical',
      hiit: 'HighIntensityIntervalTraining',
      other: 'Other',
    };
    return map[runType] ?? 'Running';
  }

  private _mapRunTypeAndroid(runType: NonNullable<RunWriteData['runType']>): number {
    // Health Connect ExerciseType numeric codes
    const map: Record<string, number> = {
      walking: 79,
      hiking: 37,
      cycling: 8,
      swimming: 74,
      rowing: 53,
      elliptical: 25,
      hiit: 36,
      other: 0,
    };
    return map[runType] ?? 56; // running
  }

  private _mapActivityTypeIOS(style: string): string {
    const map: Record<string, string> = {
      Strength: 'TraditionalStrengthTraining',
      Bodybuilding: 'TraditionalStrengthTraining',
      CrossFit: 'CrossTraining',
      HIIT: 'HighIntensityIntervalTraining',
      Hyrox: 'CrossTraining',
      Mobility: 'Flexibility',
      Pilates: 'Pilates',
    };
    return map[style] ?? 'Fitness';
  }

  private _mapActivityTypeAndroid(style: string): number {
    const map: Record<string, number> = {
      Strength: 80,
      Bodybuilding: 80,
      CrossFit: 3,
      HIIT: 60,
      Hyrox: 60,
      Mobility: 44,
      Pilates: 52,
    };
    return map[style] ?? 4;
  }
}

export const healthService = new HealthService();

/** What to tell someone right before the system Health sheet opens: apps cannot pre-tick its switches. */
export function healthPermissionTip(): string {
  return Platform.OS === 'ios'
    ? 'On the next screen, tap "Turn On All" at the top so Zeal can read everything it needs.'
    : 'On the next screen, tick "Allow all" so Zeal can read everything it needs.';
}
