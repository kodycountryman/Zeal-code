import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Share, Modal, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Circle } from 'react-native-svg';
import Drawer from '@/components/ui/Drawer';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import AdventMedal from '@/components/advent/AdventMedal';
import { LightString, Snowfall } from '@/components/advent/ChristmasEffects';
import { PlatformIcon } from '@/components/PlatformIcon';
import AdventDoorway from '@/components/advent/AdventDoorway';
import Trinket, { TRINKETS } from '@/components/advent/Trinket';
import { useAppContext } from '@/context/AppContext';
import { useSyncHealthNow } from '@/components/HealthAutoSync';
import { useLogRun } from '@/services/logRun';
import { toast } from '@/services/toast';
import { useAdventDoors } from '@/services/adventDoors';
import { adventColor } from '@/theme/advent';
import { space, text } from '@/theme';
import ShareViewer from '@/components/share/ShareViewer';
import { medalShareText, medalSharePages, type ShareMedal } from '@/components/share/medalSharePages';
import { FONT, IOS_TEXT, TYPE_SIZE } from '@/theme/type';
import { drawerNative } from '@/theme/drawer';
import {
  MEDAL_TIERS,
  daysToChristmas,
  earnedTiers,
  manualBackfillAllowed,
  todayForAdvent,
  useAdventStore,
  type AdventDay,
  type AdventState,
} from '@/services/adventChallenge';
import { WHITE, white, withAlpha } from '@/theme/color';
import { dayBreakdown } from '@/services/dailyChallenge';
import { swatch } from '@/theme/palette';
import { radiusStep } from '@/theme/shape';

const RED = swatch.red600;
const GREEN = swatch.green700;
const GOLD = swatch.gold300;
const DEEP_RED = swatch.crimson900;
const GOLD_FILL = withAlpha(swatch.gold300, 0.3);
const fmtMiles = (m: number) => (Number.isInteger(m) ? String(m) : m.toFixed(1));
const fmt1 = (m: number) => (Math.round(m * 10) / 10).toFixed(1);


interface Props {
  visible: boolean;
  onClose: () => void;
  advent: AdventState;
  /** Opens the Run start screen with today's distance preset. */
  onStartRun?: () => void;
}

/** The full Christmas card: countdown, sleigh trail, 24 doors, medals. */
export default function AdventSheet({ visible, onClose, advent, onStartRun }: Props) {
  const { width } = useWindowDimensions();
  // Four doors a row: the content is inset 20 a side with 8 between doors.
  const doorWidth = Math.floor((width - 40 - 3 * 8) / 4);
  const join = useAdventStore((s) => s.join);
  const leave = useAdventStore((s) => s.leave);
  const joined = advent.phase !== 'invite';
  const earned = earnedTiers(advent);
  const left = daysToChristmas(todayForAdvent());
  // Finished doors that haven't swung open yet do so now, one after another.
  const doorsYear = useAdventDoors((s) => s.year);
  const openedDays = useAdventDoors((s) => s.days);
  const doorsLoaded = useAdventDoors((s) => s.loaded);
  const markOpened = useAdventDoors((s) => s.markOpened);
  const opened = doorsYear === advent.year ? openedDays : [];
  const toOpen = advent.days.filter((d) => d.done && !opened.includes(d.day)).map((d) => d.day);
  const [looking, setLooking] = useState<AdventDay | null>(null);
  // Days so far, plus any later day already holding rolled miles.
  const { healthConnected } = useAppContext();
  const syncHealth = useSyncHealthNow();
  const openLogRun = useLogRun((s) => s.open);
  const [importing, setImporting] = useState(false);
  const importFromHealth = async () => {
    if (!healthConnected) {
      toast.info('Connect Apple Health in Settings first');
      return;
    }
    setImporting(true);
    try {
      const added = await syncHealth();
      toast.success(added > 0 ? `Imported ${added} ${added === 1 ? 'run' : 'runs'} from Health` : 'No new runs in Health');
    } catch {
      toast.error('Could not read Apple Health');
    } finally {
      setImporting(false);
    }
  };

  const [sharing, setSharing] = useState(false);
  const bestTier = earned.length > 0 ? earned[earned.length - 1] : null;
  const medal: ShareMedal | null = bestTier
    ? { kind: 'advent', tier: bestTier, year: advent.year, progress: `${advent.totalMiles.toFixed(1)} of 100 mi · ${advent.daysDone} of 24 days` }
    : null;
  const share = () => {
    // With a medal earned, share it as an image; otherwise share text.
    if (medal) { setSharing(true); return; }
    Share.share({
      message: `Advent Run ${advent.year}: ${advent.totalMiles.toFixed(1)} of 100 miles, ${advent.daysDone} of 24 days done. Run with me on Zeal+!`,
    }).catch(() => {});
  };

  const shareButton = (
    <DrawerHeaderButton title="Share" kind="secondary" onPress={share} testID="advent-share">
      <Pressable onPress={share} accessibilityRole="button" accessibilityLabel="Share progress" style={styles.shareBtn}>
        <Text style={styles.shareText}>Share</Text>
      </Pressable>
    </DrawerHeaderButton>
  );

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      expand
      title="Advent Run"
      titleColor={WHITE}
      sheetColor={DEEP_RED}
      rightContent={shareButton}
      bleed
    >
      <View style={styles.root}>
        <LinearGradient colors={[DEEP_RED, swatch.forest800, swatch.forest900, DEEP_RED]} locations={[0, 0.4, 0.88, 1]} style={StyleSheet.absoluteFill} />
        <Snowfall height={900} count={26} />

        <View style={styles.content}>
          {/* Hero */}
          <View style={styles.hero}>
            <LightString count={16} size={7} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} />
            <Text style={styles.eyebrow}>ADVENT RUN {advent.year}</Text>
            <Text style={styles.bigNumber}>
              {advent.totalMiles.toFixed(1)}
              <Text style={styles.bigUnit}> / 100 mi</Text>
            </Text>
            <Text style={styles.countdown}>
              {left === 0 ? 'Merry Christmas!' : `${left} ${left === 1 ? 'day' : 'days'} until Christmas`}
            </Text>
          </View>

          <SleighTrail width={width - 40} fraction={Math.min(1, advent.totalMiles / advent.goalMiles)} />

          {/* Today */}
          {advent.today && advent.phase === 'active' ? (
            <View style={styles.todayCard}>
              <Text style={styles.todayLabel}>TODAY · DAY {advent.today.day}</Text>
              <Text style={styles.todayMiles}>
                {fmtMiles(advent.today.miles)} mi
                {advent.today.done ? '  ✓' : ''}
              </Text>
              <Text style={styles.todaySub}>
                {advent.today.done ? 'Done. Rest up, Santa.' : 'Start a run and it counts automatically.'}
              </Text>
              {!advent.today.done && onStartRun ? (
                <Pressable onPress={onStartRun} style={styles.startBtn} accessibilityRole="button" testID="advent-start-run">
                  <PlatformIcon name="play" size={18} color={WHITE} />
                  <Text style={styles.startText}>Start Run · {fmtMiles(advent.today.miles)} mi</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Doors */}
          <Text style={styles.sectionTitle}>The 24 doors</Text>
          <View style={styles.doors}>
            {advent.days.map((d) => (
              <Door
                key={d.day}
                day={d}
                // Closed until the sheet is up and the saved list is read.
                swing={visible && doorsLoaded && toOpen.includes(d.day) ? 600 + toOpen.indexOf(d.day) * 250 : null}
                waiting={toOpen.includes(d.day) && !(visible && doorsLoaded)}
                onOpened={() => markOpened(advent.year, [d.day])}
                onLook={() => setLooking(d)}
                width={doorWidth}
              />
            ))}
          </View>
          <Text style={styles.footnote}>
            Every run and walk on a day adds up. Extra miles roll into the next day and on; a door they cover opens on its own date. A short day keeps its miles but stays shut. {manualBackfillAllowed(advent.year) ? 'GPS, treadmill, manual and Health runs count.' : 'GPS, treadmill and Apple Health runs count.'}
          </Text>

          {/* Medals */}
          <Text style={styles.sectionTitle}>Your {advent.year} medals</Text>
          <View style={styles.medalRow}>
            {MEDAL_TIERS.map((m) => {
              const got = earned.includes(m.tier);
              return (
                <View key={m.tier} style={styles.medalCell}>
                  <AdventMedal tier={m.tier} size={64} locked={!got} />
                  <Text style={styles.medalLabel}>{m.label}</Text>
                  <Text style={styles.medalBlurb}>{m.blurb}</Text>
                </View>
              );
            })}
          </View>

          {/* Late sign-up: catch up on doors already missed */}
          {advent.catchUp ? (
            <View style={styles.catchUp} testID="advent-catchup">
              <Text style={styles.catchUpTitle}>Catch up</Text>
              <Text style={styles.catchUpBody}>
                {advent.catchUp.manual
                  ? `${advent.catchUp.missed} ${advent.catchUp.missed === 1 ? 'door is' : 'doors are'} still shut. Because this is the first year, you can log runs by hand or import them from Apple Health. From next year only Apple Health counts.`
                  : `${advent.catchUp.missed} ${advent.catchUp.missed === 1 ? 'door is' : 'doors are'} still shut. Import your runs from Apple Health to fill them.`}
              </Text>
              <Pressable onPress={importFromHealth} disabled={importing} style={styles.catchUpBtn} accessibilityRole="button" testID="advent-import-health">
                <PlatformIcon name="heart-pulse" size={16} color={WHITE} />
                <Text style={styles.catchUpBtnText}>{importing ? 'Importing…' : 'Import from Apple Health'}</Text>
              </Pressable>
              {advent.catchUp.manual ? (
                <Pressable onPress={() => { onClose(); setTimeout(openLogRun, 350); }} style={styles.catchUpBtn} accessibilityRole="button" testID="advent-log-run">
                  <PlatformIcon name="plus" size={16} color={WHITE} />
                  <Text style={styles.catchUpBtnText}>Log a past run</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Join / leave */}
          {joined ? (
            <Pressable onPress={() => { leave(); onClose(); }} style={styles.leaveBtn} accessibilityRole="button">
              <Text style={styles.leaveText}>Leave challenge</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => join(advent.year)} style={styles.joinBtn} accessibilityRole="button" testID="advent-join">
              <Text style={styles.joinText}>Join the challenge</Text>
            </Pressable>
          )}
        </View>
      </View>
      <TrinketViewer day={looking} onClose={() => setLooking(null)} />
      {medal ? <ShareViewer visible={sharing} onClose={() => setSharing(false)} pages={medalSharePages(medal)} fallbackText={medalShareText(medal)} /> : null}
    </Drawer>
  );
}

interface DoorProps {
  day: AdventDay;
  /** Delay before this finished door swings open, or null if it is already open. */
  swing: number | null;
  /** Finished but not yet allowed to open: stays shut. */
  waiting: boolean;
  onOpened: () => void;
  onLook: () => void;
  width: number;
}

function Door({ day, swing, waiting, onOpened, onLook, width }: DoorProps) {
  // Once a door starts swinging it keeps its leaf until the animation is over.
  const [swung, setSwung] = useState<number | null>(null);
  if (swing !== null && swung === null) setSwung(swing);
  const done = day.status === 'done' && !waiting;
  const today = day.status === 'today';
  const missed = day.status === 'missed';
  const front = <DoorFront day={day} height={styles.door.height} />;
  // Any door with miles on it (or today's) opens the viewer with its breakdown.
  const canLook = done || today || day.progress > 0;
  return (
    <View style={[{ width }, !done && !waiting && !today && !missed && !day.banked && day.progress === 0 && { opacity: 0.6 }]}>
      {done ? (
        <Pressable
          onPress={onLook}
          accessibilityRole="button"
          accessibilityLabel={`Door ${day.day}, ${TRINKETS[day.day - 1].name}`}
          testID={`advent-door-${day.day}`}
        >
          <AdventDoorway
            day={day.day}
            trinketSize={50}
            style={styles.doorway}
            leaf={swung !== null ? front : undefined}
            delay={swung ?? 0}
            onOpened={() => { setSwung(null); onOpened(); }}
          />
        </Pressable>
      ) : canLook ? (
        <Pressable
          onPress={onLook}
          accessibilityRole="button"
          accessibilityLabel={`Door ${day.day}, ${fmt1(day.progress)} of ${fmtMiles(day.miles)} miles`}
          testID={`advent-door-${day.day}`}
        >
          {front}
        </Pressable>
      ) : front}
      {done ? <Text style={styles.doorSub}>Dec {day.day}</Text>
        : missed ? <Text style={[styles.doorSub, { color: swatch.yellow500 }]}>missed</Text>
        : <View style={{ height: 14 }} />}
    </View>
  );
}

/**
 * A shut door: its day, and a soft yellow fill sweeping left to right as miles come in.
 * The small line reads the distance, then the miles left, then 'ready' once rolled-in
 * miles cover a door whose date hasn't come.
 */
function DoorFront({ day, height }: { day: AdventDay; height: number }) {
  const today = day.status === 'today';
  const missed = day.status === 'missed';
  const colors: [string, string] = day.day % 2 ? [swatch.crimson600, swatch.crimson900] : [swatch.green700, swatch.green900];
  const share = day.banked ? 1 : day.miles > 0 ? Math.min(1, day.progress / day.miles) : 0;
  const label = day.banked ? 'ready' : day.progress > 0 ? `${fmt1(Math.max(0, day.miles - day.progress))} left` : `${fmtMiles(day.miles)} mi`;
  return (
    <LinearGradient
      colors={colors}
      style={[styles.door, { height }, today && { borderColor: GOLD, borderWidth: 2 }, missed && { borderColor: swatch.yellow500, borderWidth: 1.5 }]}
    >
      {share > 0 ? <View pointerEvents="none" style={[styles.doorFill, { width: `${share * 100}%` }]} /> : null}
      <Text style={styles.doorNum}>{day.day}</Text>
      <Text style={styles.doorMiles}>{label}</Text>
    </LinearGradient>
  );
}

/** One collected trinket, large, with the day it came from. */
function TrinketViewer({ day, onClose }: { day: AdventDay | null; onClose: () => void }) {
  if (!day) return null;
  const { parts, rolledOut } = dayBreakdown(day);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.viewer} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="advent-trinket-viewer">
        {day.done ? (
          <>
            <Trinket day={day.day} size={220} />
            <Text style={styles.viewerName}>{TRINKETS[day.day - 1].name}</Text>
          </>
        ) : (
          <>
            <View style={{ width: 160 }}>
              <DoorFront day={day} height={200} />
            </View>
            <Text style={styles.viewerName}>Door {day.day}</Text>
          </>
        )}
        <Text style={styles.viewerSub}>
          Dec {day.day} · {fmt1(day.progress)} of {fmtMiles(day.miles)} mi
          {day.done ? '' : day.banked ? ' · opens on its day' : day.status === 'missed' ? ' · missed' : ''}
        </Text>
        {parts.length > 0 ? <Text style={styles.viewerParts}>{parts.join('\n')}</Text> : (
          <Text style={styles.viewerParts}>No runs yet</Text>
        )}
        {rolledOut ? <Text style={styles.viewerRolled}>{rolledOut}</Text> : null}
        <Text style={styles.viewerHint}>Tap to close</Text>
      </Pressable>
    </Modal>
  );
}

/** A winding trail from start to Christmas with the sleigh at your progress. */
function SleighTrail({ width, fraction }: { width: number; fraction: number }) {
  const H = 84;
  const pts = useMemo(() => {
    const n = 80;
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      return { x: 14 + t * (width - 28), y: H / 2 + Math.sin(t * Math.PI * 3) * 20 };
    });
  }, [width]);
  const idx = Math.round(fraction * (pts.length - 1));
  const full = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const done = pts.slice(0, Math.max(1, idx + 1)).map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const at = pts[idx];
  const mark = (f: number) => pts[Math.round(f * (pts.length - 1))];
  return (
    <View style={{ width, height: H + 10, marginTop: 6 }}>
      <Svg width={width} height={H + 10}>
        <Path d={full} stroke={white(0.25)} strokeWidth={4} strokeDasharray="2 7" strokeLinecap="round" fill="none" />
        <Path d={done} stroke={GOLD} strokeWidth={4} strokeLinecap="round" fill="none" />
        {[0.5, 0.75].map((f) => (
          <Circle key={f} cx={mark(f).x} cy={mark(f).y} r={4} fill={fraction >= f ? GOLD : white(0.4)} />
        ))}
      </Svg>
      <Text style={[styles.sleigh, { left: at.x - 14, top: at.y - 18 }]}>🛷</Text>
      <Text style={[styles.star, { left: pts[pts.length - 1].x - 10, top: pts[pts.length - 1].y - 24 }]}>⭐</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 700 },
  content: { paddingHorizontal: 20, paddingBottom: 90 },
  shareBtn: { height: 36, paddingHorizontal: 14, borderRadius: radiusStep.r18, backgroundColor: white(0.18), alignItems: 'center', justifyContent: 'center' },
  shareText: { color: WHITE, ...IOS_TEXT.subheadline, ...FONT.semibold },
  hero: { alignItems: 'center', paddingTop: 22, paddingBottom: 6 },
  eyebrow: { color: GOLD, ...IOS_TEXT.footnote, ...FONT.bold, letterSpacing: 1.4, marginTop: 6 },
  bigNumber: { color: WHITE, fontSize: TYPE_SIZE.countdown, lineHeight: 60, ...FONT.bold, marginTop: 4 },
  bigUnit: { fontSize: TYPE_SIZE.title3, ...FONT.medium, color: white(0.75) },
  countdown: { color: white(0.85), ...IOS_TEXT.subheadline, ...FONT.medium, marginTop: 2 },
  sleigh: { position: 'absolute', fontSize: TYPE_SIZE.headline },
  star: { position: 'absolute', fontSize: TYPE_SIZE.title3 },
  todayCard: { marginTop: 14, padding: 16, borderRadius: drawerNative.groupRadius, borderCurve: 'continuous', backgroundColor: white(0.12), borderWidth: 1, borderColor: white(0.18) },
  todayLabel: { color: GOLD, ...IOS_TEXT.caption1, ...FONT.bold, letterSpacing: 0.8 },
  todayMiles: { color: WHITE, fontSize: TYPE_SIZE.display, lineHeight: 36, ...FONT.bold, marginTop: 2 },
  todaySub: { color: white(0.75), ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 2 },
  sectionTitle: { color: WHITE, ...IOS_TEXT.headline, ...FONT.semibold, marginTop: 24, marginBottom: 10 },
  doors: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  doorway: { height: 64 },
  viewer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6], gap: space[2], backgroundColor: adventColor.doorway },
  viewerName: { ...text.title, color: adventColor.gold, textAlign: 'center', marginTop: space[4] },
  viewerSub: { ...text.subhead, color: adventColor.white, textAlign: 'center' },
  viewerParts: { ...text.body, color: adventColor.white, textAlign: 'center', fontVariant: ['tabular-nums'] },
  viewerRolled: { ...text.subhead, color: adventColor.gold, textAlign: 'center' },
  viewerHint: { ...text.footnote, color: adventColor.snow, marginTop: space[5] },
  doorFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: GOLD_FILL },
  door: { height: 64, overflow: 'hidden', borderRadius: radiusStep.r14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: white(0.15) },
  doorNum: { color: WHITE, fontSize: TYPE_SIZE.title, lineHeight: 26, ...FONT.bold },
  doorMiles: { color: white(0.85), fontSize: TYPE_SIZE.mini, ...FONT.semibold },
  doorSub: { color: white(0.7), fontSize: TYPE_SIZE.micro, textAlign: 'center', marginTop: 3, height: 11 },
  footnote: { color: white(0.6), ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 10 },
  medalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  medalCell: { alignItems: 'center', width: '24%' },
  medalLabel: { color: WHITE, ...IOS_TEXT.footnote, ...FONT.semibold, marginTop: 4 },
  medalBlurb: { color: white(0.6), fontSize: TYPE_SIZE.mini, textAlign: 'center' },
  startBtn: { marginTop: 14, height: 50, borderRadius: radiusStep.r25, backgroundColor: RED, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  startText: { color: WHITE, ...IOS_TEXT.headline },
  catchUp: { marginTop: 24, padding: space[4], borderRadius: radiusStep.r26, backgroundColor: white(0.1), gap: space[2] },
  catchUpTitle: { color: WHITE, ...IOS_TEXT.headline },
  catchUpBody: { color: white(0.8), ...IOS_TEXT.subheadline },
  catchUpBtn: { flexDirection: 'row', gap: space[2], height: 44, borderRadius: radiusStep.r26, backgroundColor: white(0.18), alignItems: 'center', justifyContent: 'center' },
  catchUpBtnText: { color: WHITE, ...IOS_TEXT.subheadline, ...FONT.semibold },
  joinBtn: { marginTop: 28, height: 52, borderRadius: radiusStep.r26, backgroundColor: RED, alignItems: 'center', justifyContent: 'center' },
  joinText: { color: WHITE, ...IOS_TEXT.headline },
  leaveBtn: { marginTop: 28, alignItems: 'center', paddingVertical: 10 },
  leaveText: { color: white(0.55), ...IOS_TEXT.subheadline },
});
