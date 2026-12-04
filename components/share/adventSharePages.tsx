// Advent Run share cards, for a run that opens a door: your photo under string lights, the
// 24-door calendar with this one open, and a tree that fills with every day done.
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import type { SharePage } from '@/components/share/ShareViewer';
import { CARD_H, CARD_PAD_BOTTOM, CARD_PAD_TOP, CARD_PAD_X, CARD_W, Fades, Wordmark } from '@/components/share/shareParts';
import { computeAdvent, daysToChristmas, type AdventDay } from '@/services/adventChallenge';
import { formatPace, paceToSecondsPerMile } from '@/services/runTrackingService';
import { METERS_PER_MILE, type RunLog } from '@/types/run';
import { adventColor } from '@/theme/advent';
import { WHITE, white, withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { space } from '@/theme/shape';
import { FONT, TYPE_SIZE } from '@/theme/type';

interface AdventShare {
  year: number;
  door: AdventDay;
  days: AdventDay[];
  daysDone: number;
  total: string;
  miles: string;
  time: string;
  pace: string;
  sleeps: number;
}

/** What the cards say, as things stood when this run finished. Null when it opened no door. */
function adventShareData(log: RunLog, runs: RunLog[], joinedYear: number | null): AdventShare | null {
  const year = Number(log.date.slice(0, 4));
  if (joinedYear !== year || log.date.slice(5, 7) !== '12') return null;
  const finished = new Date(log.startTime).getTime();
  const earlier = runs.filter((r) => r.id !== log.id && new Date(r.startTime).getTime() <= finished);
  const asOf = new Date(year, 11, 24, 12);
  const before = computeAdvent(asOf, joinedYear, earlier);
  const after = computeAdvent(asOf, joinedYear, [...earlier, log]);
  const door = after.days.find((d, i) => d.done && !before.days[i].done);
  if (!door) return null;
  const s = Math.max(0, Math.floor(log.durationSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return {
    year,
    door,
    days: after.days,
    daysDone: after.daysDone,
    total: after.totalMiles.toFixed(1),
    miles: (log.distanceMeters / METERS_PER_MILE).toFixed(1),
    time: h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`,
    pace: formatPace(paceToSecondsPerMile(log.averagePaceSecondsPerMeter)),
    sleeps: daysToChristmas(new Date(finished)),
  };
}

const sleepsLine = (n: number) => (n === 0 ? 'Merry Christmas' : `${n} ${n === 1 ? 'sleep' : 'sleeps'} to Christmas`);

/** The three Advent pages, or none when this run did not open a door. */
export function adventSharePages(log: RunLog, runs: RunLog[], joinedYear: number | null): SharePage[] {
  const a = adventShareData(log, runs, joinedYear);
  if (!a) return [];
  return [
    { key: 'advent-photo', label: 'Advent · Your photo', needsPhoto: true, render: (uri) => <PhotoCard a={a} photoUri={uri} /> },
    { key: 'advent-door', label: 'Advent · Open door', render: () => <DoorCard a={a} /> },
    { key: 'advent-tree', label: 'Advent · The tree', render: () => <TreeCard a={a} /> },
  ];
}

const SNOW = [
  [30, 50], [326, 36], [66, 160], [303, 183], [20, 352], [350, 410], [50, 550], [316, 586], [200, 30], [345, 270], [14, 470], [180, 600],
] as const;

function Snow() {
  return (
    <Svg width={CARD_W} height={CARD_H} style={StyleSheet.absoluteFill}>
      {SNOW.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={i % 3 ? 2.2 : 3.4} fill={WHITE} opacity={0.5} />)}
    </Svg>
  );
}

const BULB_COLORS = [adventColor.red, adventColor.gold, adventColor.green, adventColor.snow];
const BULBS = [
  [18, 28], [52, 45], [88, 50], [128, 43], [162, 33], [202, 33], [236, 43], [274, 50], [310, 45], [344, 29],
] as const;

/** A still string of lights across the top (the animated one would export mid-blink). */
function Lights() {
  return (
    <Svg width={CARD_W} height={80} style={styles.lights}>
      <Path d="M -6 18 Q 88 78 180 30 Q 272 78 366 18" stroke={white(0.3)} strokeWidth={2} fill="none" />
      {BULBS.map(([x, y], i) => <Ellipse key={i} cx={x} cy={y + 9} rx={6} ry={9} fill={BULB_COLORS[i % BULB_COLORS.length]} />)}
    </Svg>
  );
}

/** One dot per day, lit when it is done. */
function DayDots({ days }: { days: AdventDay[] }) {
  return (
    <View style={styles.dots}>
      {days.map((d) => (
        <View
          key={d.day}
          style={[styles.dayDot, d.done ? { backgroundColor: d.day % 2 ? adventColor.red : adventColor.green } : styles.dayDotOff]}
        />
      ))}
    </View>
  );
}

function PhotoCard({ a, photoUri }: { a: AdventShare; photoUri: string | null }) {
  return (
    <View style={[styles.card, styles.night]}>
      {photoUri ? (
        <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <View style={styles.noPhoto}><Text style={styles.noPhotoText}>Your photo goes here</Text></View>
      )}
      <Fades />
      <Lights />
      <View style={styles.photoTop}>
        <Text style={styles.eyebrowWhite}>Advent Run {a.year}</Text>
        <Text style={styles.dayTitle}>Day {a.door.day}</Text>
        <Text style={styles.line}>{sleepsLine(a.sleeps)}</Text>
      </View>
      <View style={styles.photoBottom}>
        <Text style={styles.number}>
          {a.miles}
          <Text style={styles.numberUnit}> mi · {a.time} · {a.pace} /mi</Text>
        </Text>
        <DayDots days={a.days} />
        <View style={styles.footRow}>
          <Text style={styles.line}>{a.total} of 100 miles</Text>
          <Wordmark />
        </View>
      </View>
    </View>
  );
}

const DOOR_W = 68;
const DOOR_H = 52;
const GAP = 8;
const GRID_W = DOOR_W * 4 + GAP * 3;
const GRID_H = DOOR_H * 6 + GAP * 5;

function DoorCard({ a }: { a: AdventShare }) {
  return (
    <View style={[styles.card, styles.night]}>
      <Snow />
      <View style={styles.centerTop}>
        <Text style={styles.eyebrow}>Advent Run {a.year}</Text>
        <Text style={styles.heading}>Door {a.door.day} is open</Text>
      </View>
      <View style={styles.grid}>
        <Svg width={GRID_W + 8} height={GRID_H + 8}>
          {a.days.map((d, i) => {
            const x = 4 + (i % 4) * (DOOR_W + GAP);
            const y = 4 + Math.floor(i / 4) * (DOOR_H + GAP);
            const cx = x + DOOR_W / 2;
            const cy = y + DOOR_H / 2;
            if (d.day === a.door.day) {
              return (
                <React.Fragment key={d.day}>
                  <Rect x={x - 3} y={y - 3} width={DOOR_W + 6} height={DOOR_H + 6} rx={8} fill={adventColor.gold} />
                  <SvgText x={cx} y={cy + 8} fontFamily="Outfit_800ExtraBold" fontSize={TYPE_SIZE.title1} fill={swatch.midnight} textAnchor="middle">{a.miles}</SvgText>
                </React.Fragment>
              );
            }
            if (d.done) {
              return (
                <React.Fragment key={d.day}>
                  <Rect x={x} y={y} width={DOOR_W} height={DOOR_H} rx={6} fill={d.day % 2 ? adventColor.redDark : adventColor.greenDark} />
                  <Path d={`M ${cx - 9} ${cy} l 6 6 l 12 -13`} stroke={WHITE} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </React.Fragment>
              );
            }
            return (
              <React.Fragment key={d.day}>
                <Rect x={x} y={y} width={DOOR_W} height={DOOR_H} rx={6} fill="none" stroke={white(0.25)} strokeWidth={1} />
                <SvgText x={cx} y={cy + 6} fontFamily="Outfit_600SemiBold" fontSize={TYPE_SIZE.body} fill={white(0.45)} textAnchor="middle">{d.day}</SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
      </View>
      <View style={styles.bottom}>
        <View style={styles.footRow}>
          <View>
            <Text style={styles.number}>{a.miles} mi</Text>
            <Text style={styles.faint}>{a.time} · {a.pace} /mi</Text>
          </View>
          <View style={styles.right}>
            <Text style={[styles.number, styles.gold]}>{a.total}</Text>
            <Text style={styles.faint}>of 100 miles</Text>
          </View>
        </View>
        <View style={styles.markRow}><Wordmark /></View>
      </View>
    </View>
  );
}

// Baubles per row, top to bottom; the last row is the trunk. 24 in all.
const TREE_ROWS = [1, 2, 3, 4, 5, 6, 3];
const TREE_H = 320;
const BAUBLE_R = 17;

function TreeCard({ a }: { a: AdventShare }) {
  const full = a.daysDone >= 24;
  let n = 0;
  return (
    <View style={[styles.card, styles.crimson]}>
      <Snow />
      <View style={styles.centerTop}>
        <Text style={styles.eyebrow}>Advent Run {a.year}</Text>
      </View>
      <View style={styles.tree}>
        <Svg width={CARD_W} height={TREE_H}>
          <Polygon
            points="180,6 187,25 207,25 191,37 197,56 180,45 163,56 169,37 153,25 173,25"
            fill={full ? adventColor.gold : 'none'}
            stroke={adventColor.gold}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {TREE_ROWS.map((count, row) =>
            Array.from({ length: count }, (_, i) => {
              const day = a.days[n++];
              const x = CARD_W / 2 + (i - (count - 1) / 2) * (row === TREE_ROWS.length - 1 ? 37 : 45);
              const y = 82 + row * 36;
              const here = day.day === a.door.day;
              const fill = here ? adventColor.gold : day.done ? (day.day % 2 ? adventColor.snow : adventColor.green) : 'none';
              const ink = here || (day.done && day.day % 2) ? swatch.midnight : day.done ? WHITE : white(0.7);
              return (
                <React.Fragment key={day.day}>
                  <Circle cx={x} cy={y} r={BAUBLE_R} fill={fill} stroke={day.done ? 'none' : withAlpha(adventColor.gold, 0.45)} strokeWidth={1} />
                  <SvgText x={x} y={y + 5} fontFamily="Outfit_700Bold" fontSize={TYPE_SIZE.small} fill={ink} textAnchor="middle">{day.day}</SvgText>
                </React.Fragment>
              );
            }),
          )}
        </Svg>
      </View>
      <View style={[styles.bottom, styles.center]}>
        <Text style={styles.treeNumber}>{a.miles} mi</Text>
        <Text style={styles.line}>Day {a.door.day} · {a.time} · {a.total} of 100</Text>
        <Text style={styles.faint}>{full ? 'All 24 days. The star is lit.' : 'The star lights up when all 24 are done'}</Text>
        <View style={styles.markRow}><Wordmark /></View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: CARD_W, height: CARD_H, overflow: 'hidden' },
  night: { backgroundColor: swatch.midnight },
  crimson: { backgroundColor: swatch.crimson900 },
  lights: { position: 'absolute', top: 0, left: 0 },
  noPhoto: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: swatch.navy800 },
  noPhotoText: { ...FONT.medium, fontSize: TYPE_SIZE.body, color: white(0.55) },
  photoTop: { position: 'absolute', top: CARD_PAD_TOP + space[6] + space[1], left: CARD_PAD_X, right: CARD_PAD_X },
  photoBottom: { position: 'absolute', bottom: CARD_PAD_BOTTOM, left: CARD_PAD_X, right: CARD_PAD_X, gap: space[3] },
  eyebrowWhite: { ...FONT.semibold, fontSize: TYPE_SIZE.small, color: WHITE },
  dayTitle: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.massive, letterSpacing: -2, color: WHITE, paddingRight: space[1] },
  line: { ...FONT.medium, fontSize: TYPE_SIZE.small, color: white(0.85) },
  number: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.hero, letterSpacing: -1, color: WHITE, paddingRight: space[1] },
  numberUnit: { ...FONT.medium, fontSize: TYPE_SIZE.small, letterSpacing: 0, color: white(0.85) },
  dots: { flexDirection: 'row', justifyContent: 'space-between' },
  dayDot: { width: space[2], height: space[2], borderRadius: space[1] },
  dayDotOff: { borderWidth: 1, borderColor: white(0.5) },
  footRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  centerTop: { position: 'absolute', top: CARD_PAD_TOP, left: 0, right: 0, alignItems: 'center', gap: space[1] },
  eyebrow: { ...FONT.semibold, fontSize: TYPE_SIZE.small, color: adventColor.gold },
  heading: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.largeTitle, letterSpacing: -1, color: WHITE, paddingHorizontal: space[1] },
  grid: { position: 'absolute', top: 124, left: (CARD_W - GRID_W - 8) / 2 },
  bottom: { position: 'absolute', bottom: CARD_PAD_BOTTOM, left: CARD_PAD_X, right: CARD_PAD_X, gap: space[2] },
  right: { alignItems: 'flex-end' },
  gold: { color: adventColor.gold },
  faint: { ...FONT.medium, fontSize: TYPE_SIZE.footnote, color: white(0.6) },
  markRow: { alignItems: 'center', marginTop: space[2] },
  center: { alignItems: 'center' },
  tree: { position: 'absolute', top: 100, left: 0 },
  treeNumber: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.giant, letterSpacing: -2, color: WHITE, paddingHorizontal: space[2] },
});
