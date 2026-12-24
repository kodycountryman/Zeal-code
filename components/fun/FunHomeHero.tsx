// Fun Mode's Home: the streak, and this week's days along the line. The line itself is drawn by FunRidges behind the page.
import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useNativeBarOffset } from '@/components/nativeHeaderContext';
import { FunRoundButton } from '@/components/fun/FunRoundButton';
import { lineDays } from '@/services/funScenes';
import { FUN, FUN_LINE, FUN_SIZE, funText } from '@/theme/fun';
import { GUTTER, space, TOUCH_MIN } from '@/theme/shape';

interface Props {
  today: string;
  streak: number;
  trained: Record<string, number>;
  onStreak: () => void;
  onCalendar: () => void;
  onDay: (date: string, offset: number) => void;
}

/** Where the scene puts each day, on a board 390 wide (RidgesEngine.dayX), and today's lowest point under the line. */
const DAY_X = [20, 54, 88, 176, 302, 336, 368];
const TODAY_DROP = 84;
const DAY_DROP = 38;
const DAY_WIDTH = 34;

export function FunHomeHero({ today, streak, trained, onStreak, onCalendar, onDay }: Props) {
  const { width, height } = useWindowDimensions();
  const [top, setTop] = useState<number | null>(null);
  const root = useRef<View>(null);
  // The native bar pushes the page down without the measurement knowing.
  const bar = useNativeBarOffset();
  const s = height / FUN_SIZE.board;
  const line = height * FUN_LINE - (top ?? 0) - bar;

  return (
    <View ref={root} collapsable={false} testID="fun-home-hero" onLayout={() => root.current?.measureInWindow((_x, y) => setTop((was) => was ?? y))}
      style={[styles.root, { height: Math.max(line + (TODAY_DROP + 52) * s, 200) }]}>
      <View style={styles.head}>
        <TouchableOpacity onPress={onStreak} activeOpacity={0.7} style={styles.streak} accessibilityRole="button" accessibilityLabel={`${streak} days in a row. View details`} testID="fun-streak">
          <Text style={[funText.big, styles.ink]}>{streak}</Text>
          <Text style={[funText.line, styles.ink]}>{streak === 1 ? 'day in a row' : 'days in a row'}</Text>
        </TouchableOpacity>
        <FunRoundButton icon="calendar" label="All activity" onPress={onCalendar} testID="fun-calendar" />
      </View>
      {top === null ? null : lineDays(today).map((d, i) => {
        const now = d.offset === 0, done = d.date in trained;
        const color = now ? FUN.ink : done ? FUN.light : FUN.sub;
        return (
          <TouchableOpacity key={d.date} onPress={() => onDay(d.date, d.offset)} activeOpacity={0.6} testID={`fun-day-${d.offset}`}
            accessibilityRole="button" accessibilityLabel={`${now ? 'Today, ' : ''}${d.spoken}${done ? ', trained' : ''}`}
            style={[styles.day, now && styles.today, { left: width / 2 + (DAY_X[i] - 195) * s - (now ? TOUCH_MIN : DAY_WIDTH) / 2, top: line + (now ? TODAY_DROP : DAY_DROP) * s }]}>
            <Text style={[funText.small, { color }]} maxFontSizeMultiplier={1.15}>{now ? 'Today' : d.letter}</Text>
            <Text style={[funText.small, { color }]} maxFontSizeMultiplier={1.15}>{d.num}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Edge to edge, so the days sit under their beats.
  root: { marginHorizontal: -GUTTER },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: GUTTER + space[1] },
  streak: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], minHeight: TOUCH_MIN },
  ink: { color: FUN.ink },
  day: { position: 'absolute', width: DAY_WIDTH, minHeight: TOUCH_MIN, alignItems: 'center' },
  today: { width: TOUCH_MIN },
});
