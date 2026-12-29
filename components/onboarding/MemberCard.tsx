// SHARED UI: Login, sign-up and the profile drawer. The member card: dark metal with a night sky on it. It starts blank on Login, stays at
// the top of every question and fills in with each answer, and on the last screen your photo is the sun coming up.
import React, { useEffect, useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { onDark, dawn, memberCard } from '@/theme/brand';
import { circle, space } from '@/theme/shape';
import DawnArt, { type ArtSpace } from './DawnArt';
import type { LineShape } from './lineShapes';

/** Card words sit in fixed places, so they only grow a little with the phone's text size. */
const GROW = 1.12;
/** Below this height the card at the top of each question is the small one. */
export const SHORT_SCREEN = 740;

export type CardField = { label: string; value?: string | null; /** Being answered right now. */ active?: boolean };

/** A photo in a circle, or a plain head and shoulders. */
export function Face({ size, uri, ring = memberCard.faceEdge, ringWidth = 2 }: { size: number; uri: string | null; ring?: string; ringWidth?: number }) {
  return (
    <View style={[circle(size), styles.face]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Circle cx={50} cy={39} r={17} fill={memberCard.face} />
          <Path d="M14 104c0-24 16-38 36-38s36 14 36 38z" fill={memberCard.face} />
        </Svg>
      )}
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: ringWidth, borderColor: ring }]} />
    </View>
  );
}

function Field({ field, lines = 1 }: { field: CardField; lines?: number }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label} maxFontSizeMultiplier={GROW} numberOfLines={1}>{field.label}</Text>
      {field.value ? (
        <Animated.View key={field.value} entering={FadeIn.duration(dawn.bend / 2)}>
          <Text style={[styles.value, field.active && styles.valueNow]} maxFontSizeMultiplier={GROW} numberOfLines={lines} adjustsFontSizeToFit minimumFontScale={lines > 1 ? 0.85 : 0.68}>{field.value}</Text>
        </Animated.View>
      ) : <View style={styles.empty} />}
    </View>
  );
}

/** The metal: fine brushed lines, and a glint that crosses the card each time something new is written on it. */
function Metal({ width, height, glintKey }: { width: number; height: number; glintKey: string }) {
  const still = useReducedMotion();
  const cross = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    cross.value = 0;
    cross.value = withTiming(1, { duration: dawn.glint, easing: Easing.inOut(Easing.quad) });
  }, [glintKey, still, cross]);
  const glint = useAnimatedStyle(() => ({ transform: [{ translateX: -width + cross.value * width * 2 }] }));
  const grain = useMemo(() => {
    let d = '';
    for (let x = 1.5; x < width; x += 3) d += `M${x} 0V${height}`;
    return d;
  }, [width, height]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}><Path d={grain} stroke={memberCard.grain} strokeWidth={1} /></Svg>
      <LinearGradient colors={[onDark(0), memberCard.glint, onDark(0)]} locations={[0.34, 0.45, 0.56]} start={{ x: 0, y: 0.1 }} end={{ x: 1, y: 0.7 }} style={StyleSheet.absoluteFill} />
      <Animated.View style={[StyleSheet.absoluteFill, glint]}>
        <LinearGradient colors={[onDark(0), memberCard.glint, onDark(0)]} locations={[0.25, 0.5, 0.75]} start={{ x: 0, y: 0.1 }} end={{ x: 1, y: 0.7 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

function Shell({ space: at, shape, light, from, glintKey, children, spoken, parts }: {
  space: ArtSpace; shape: LineShape; light: number; from?: number; glintKey: string; children: React.ReactNode; spoken: string;
  /** The card has buttons on it, so VoiceOver reads its parts instead of the card as one. */
  parts?: boolean;
}) {
  const still = useReducedMotion();
  const up = useSharedValue(from ?? light);
  useEffect(() => { up.value = still ? light : withTiming(light, { duration: dawn.rise }); }, [light, still, up]);
  const night = useAnimatedStyle(() => ({ opacity: 1 - up.value }));
  const day = useAnimatedStyle(() => ({ opacity: up.value }));
  const box = { width: at.width, height: at.height, borderRadius: memberCard.radius };
  return (
    <View style={[box, { boxShadow: memberCard.lift }]} accessible={!parts} accessibilityLabel={parts ? undefined : spoken}>
      <Animated.View style={[StyleSheet.absoluteFill, box, { boxShadow: memberCard.glowNight }, night]} />
      <Animated.View style={[StyleSheet.absoluteFill, box, { boxShadow: memberCard.glowDay }, day]} />
      <View style={[box, styles.clip]}>
        <LinearGradient colors={memberCard.ground} style={StyleSheet.absoluteFill} />
        <DawnArt space={at} shape={shape} light={light} from={from} />
        <Metal width={at.width} height={at.height} glintKey={glintKey} />
        {children}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge]} />
      </View>
    </View>
  );
}

const speak = (name: string | null, fields: CardField[], kind?: CardKind) =>
  [name ? `${name}'s card` : 'Your card, still blank', kind?.value, ...fields.filter((f) => f.value).map((f) => `${f.label}: ${f.value}`)].filter(Boolean).join('. ');

/** The line under the name: Lifter, Runner or both. A short bar until it is answered. */
export type CardKind = Pick<CardField, 'value' | 'active'>;
function Kind({ kind }: { kind: CardKind }) {
  if (!kind.value) return <View style={[styles.empty, styles.emptyKind]} />;
  return (
    <Animated.View key={kind.value} entering={FadeIn.duration(dawn.bend / 2)}>
      <Text style={[styles.value, kind.active && styles.valueNow]} maxFontSizeMultiplier={GROW} numberOfLines={1}>{kind.value}</Text>
    </Animated.View>
  );
}

/** The card at the top of each question. */
export function WideCard({ name, kind, photo, fields, shape, light }: { name: string; kind: CardKind; photo: string | null; fields: CardField[]; shape: LineShape; light: number }) {
  const { width: screen, height: tall } = useWindowDimensions();
  const short = tall < SHORT_SCREEN;
  const size = short ? memberCard.wideShort : memberCard.wide;
  const width = Math.min(screen - space[6] * 2, 420);
  return (
    <Shell
      space={{ width, height: size.height, horizon: size.horizon, center: width - 88, unit: size.unit }}
      shape={shape} light={light} spoken={speak(name || null, fields, kind)} glintKey={[kind, ...fields].map((f) => f.value ?? '').join('|') + (photo ?? '')}
    >
      <View style={[styles.wideTop, { top: short ? space[3] : space[5] }]}>
        <Face size={size.photo} uri={photo} />
        {name ? (
          <View style={styles.flex}>
            <Text style={styles.nameWide} maxFontSizeMultiplier={GROW} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{name}</Text>
            <Kind kind={kind} />
          </View>
        ) : <View style={[styles.empty, styles.emptyName]} />}
      </View>
      <View style={[styles.wideFields, { top: short ? 106 : 154 }]}>
        {fields.map((f) => <Field key={f.label} field={f} lines={short ? 1 : 2} />)}
      </View>
    </Shell>
  );
}

/** The blank card on Login, as tall as the room it is given. */
export function BlankCard({ width, height, shape }: { width: number; height: number; shape: LineShape }) {
  const horizon = Math.round(height * 0.46);
  return (
    <Shell
      space={{ width, height, horizon, center: width / 2, unit: Math.min((width * 0.8) / 200, (horizon - space[6] * 2) / 45) }}
      shape={shape} light={0.1} spoken={speak(null, [])} glintKey=""
    >
      <Text style={styles.mark} maxFontSizeMultiplier={GROW}>zeal+</Text>
      <View style={[styles.wideFields, styles.blankFields]}>
        {['Name', 'Goal', 'Level'].map((label) => <Field key={label} field={{ label }} />)}
      </View>
    </Shell>
  );
}

/** How much the tall card shrinks to fit the room it has. */
const useTallScale = (height: number) => {
  const { width: screen } = useWindowDimensions();
  return Math.min(1, height / memberCard.tall.height, (screen - space[6] * 2) / memberCard.tall.width);
};

/** The finished card. Your photo sits on the horizon as the sun, between the plates of a loaded bar or on the track. */
export function TallCard({ height, name, kind, photo, fields, shape, from, onPhoto, onName, nameEditor }: {
  /** The room it has; it shrinks to fit. */ height: number; name: string; kind: string; photo: string | null; fields: CardField[]; shape: LineShape; from: number;
  /** In the profile: the photo and the name are buttons, and the name can be swapped for a field. */
  onPhoto?: () => void; onName?: () => void; nameEditor?: React.ReactNode;
}) {
  const k = useTallScale(height);
  const w = memberCard.tall.width * k;
  const h = memberCard.tall.height * k;
  const horizon = 186 * k;
  const face = 128 * k;
  return (
    <Shell space={{ width: w, height: h, horizon, center: w / 2, unit: 1.45 * k }} shape={shape} light={1} from={from} spoken={speak(name, fields, { value: kind })} glintKey={photo ?? ''} parts={!!(onPhoto || onName)}>
      <Text style={styles.mark} maxFontSizeMultiplier={GROW}>zeal+</Text>
      <Pressable
        onPress={onPhoto} disabled={!onPhoto} accessible={!!onPhoto} accessibilityRole="button" testID="profile-avatar-picker"
        accessibilityLabel={photo ? 'View profile photo' : 'Add profile photo'}
        style={{ position: 'absolute', left: (w - face) / 2, top: horizon - face / 2 }}
      >
        <Face size={face} uri={photo} ring={dawn.lineDay} ringWidth={3} />
      </Pressable>
      <View style={[styles.tallWords, { top: 262 * k, bottom: 18 * k }]}>
        <View>
          {nameEditor ?? (
            <Pressable onPress={onName} disabled={!onName} accessible={!!onName} accessibilityRole="button" accessibilityLabel={`${name}. Edit name`} testID="profile-name-edit" style={styles.nameHit}>
              <Text style={[memberCard.name, { fontSize: memberCard.name.fontSize * k, color: dawn.ink }]} maxFontSizeMultiplier={GROW} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{name}</Text>
            </Pressable>
          )}
          <Kind kind={{ value: kind }} />
        </View>
        {[0, 2].map((i) => <View key={i} style={styles.row}>{fields.slice(i, i + 2).map((f) => <Field key={f.label} field={f} />)}</View>)}
      </View>
    </Shell>
  );
}

export type CardTotal = { label: string; value: string };

/** The back of the tall card: four totals in the sky over the same loaded bar. */
export function TallCardBack({ height, name, since, totals, shape }: { height: number; name: string; since: string; totals: CardTotal[]; shape: LineShape }) {
  const k = useTallScale(height);
  const w = memberCard.tall.width * k;
  const h = memberCard.tall.height * k;
  return (
    <Shell
      space={{ width: w, height: h, horizon: memberCard.back.horizon * k, center: w / 2, unit: 1.45 * k }}
      shape={shape} light={1} from={1} glintKey="" spoken={[`${name}, member since ${since}`, ...totals.map((t) => `${t.value} ${t.label}`)].join('. ')}
    >
      <Text style={styles.mark} maxFontSizeMultiplier={GROW}>zeal+</Text>
      <View style={[styles.backWords, { top: 70 * k }]}>
        <Text style={[memberCard.value, { color: dawn.ink }]} maxFontSizeMultiplier={GROW} numberOfLines={1}>{`${name} · since ${since}`}</Text>
        {[0, 2].map((i) => (
          <View key={i} style={styles.row}>
            {totals.slice(i, i + 2).map((t) => (
              <View key={t.label} style={styles.flex}>
                <Text style={[memberCard.stat, { color: dawn.ink }]} maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{t.value}</Text>
                <Text style={styles.label} maxFontSizeMultiplier={GROW} numberOfLines={1}>{t.label}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </Shell>
  );
}

const styles = StyleSheet.create({
  nameHit: { alignSelf: 'flex-start' },
  backWords: { position: 'absolute', left: space[5], right: space[4], gap: space[6] },
  flex: { flex: 1 },
  clip: { overflow: 'hidden' },
  edge: { borderRadius: memberCard.radius, borderWidth: 1, borderColor: memberCard.edge },
  face: { overflow: 'hidden', backgroundColor: memberCard.faceGround },
  field: { flex: 1 },
  label: { ...memberCard.label, color: dawn.sub },
  value: { ...memberCard.value, color: dawn.ink, marginTop: 1 },
  valueNow: { color: dawn.line },
  empty: { height: 2, width: 54, marginTop: 11, backgroundColor: memberCard.empty },
  emptyName: { width: 96, marginTop: 0 },
  emptyKind: { marginTop: space[2] },
  mark: { ...memberCard.mark, color: dawn.ink, position: 'absolute', left: space[5], top: space[4] },
  nameWide: { ...memberCard.nameWide, color: dawn.ink },
  wideTop: { position: 'absolute', left: space[5], right: space[5], flexDirection: 'row', alignItems: 'center', gap: space[3] },
  wideFields: { position: 'absolute', left: space[5], right: space[4], flexDirection: 'row', gap: space[2] },
  blankFields: { bottom: space[5], height: 34 },
  tallWords: { position: 'absolute', left: space[5], right: space[4], justifyContent: 'space-between' },
  row: { flexDirection: 'row', gap: space[3] },
});
