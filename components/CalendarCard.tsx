import React, { useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Dimensions,
} from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useToday } from '@/hooks/useToday';
import { getContrastTextColor, white, black } from '@/theme/color';
import { actionFill, onFill } from '@/theme/packs';
import type { PlannedWorkout } from '@/context/AppContext';
import { Card } from '@/components/ui';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { radiusStep, radius } from '@/theme/shape';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CELL_WIDTH = 50;
const CELL_GAP = 6;
const STREAK_WIDTH = 56;
const CAL_BTN_WIDTH = 48;
const SIDE_PADDING = 12;

interface CalendarDay {
  abbr: string;
  num: number;
  fullDate: string;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  dayOffset: number;
}

function buildDays(): CalendarDay[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days: CalendarDay[] = [];
  for (let i = -7; i <= 6; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.push({
      abbr: i === 0 ? 'Today' : dayNames[d.getDay()],
      num: d.getDate(),
      fullDate: dateStr,
      isToday: i === 0,
      isPast: i < 0,
      isFuture: i > 0,
      dayOffset: i,
    });
  }
  return days;
}

interface Props {
  streak: number;
  onStreakPress: () => void;
  /** The streak is shown elsewhere (Home's header), so the days get the room. */
  hideStreak?: boolean;
  onCalendarPress?: () => void;
  onDayPress?: (dateStr: string, dayOffset: number) => void;
  completedDates?: Set<string>;
  /** Date (YYYY-MM-DD) → training style of the workout logged that day; draws that style's dot even when nothing was planned. */
  completedStyles?: Record<string, string>;
  plannedWorkouts?: PlannedWorkout[];
  /** Set of dates (YYYY-MM-DD) on which a run was completed. Renders a blue dot. */
  completedRunDates?: Set<string>;
  /** Set of dates (YYYY-MM-DD) with an upcoming planned run. Renders a blue dot. */
  plannedRunDates?: Set<string>;
  variant?: 'solid' | 'glass';
}

export default function CalendarCard({
  streak,
  onStreakPress,
  hideStreak = false,
  onCalendarPress,
  onDayPress,
  completedDates,
  completedStyles,
  plannedWorkouts,
  completedRunDates,
  plannedRunDates,
  variant = 'solid',
}: Props) {
  const { colors, accent, isDark, look } = useZealTheme();
  const scrollRef = useRef<ScrollView>(null);
  const today = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new day moves the strip on
  const days = useMemo(() => buildDays(), [today]);

  const plannedMap = useMemo(() => {
    const map: Record<string, PlannedWorkout> = {};
    if (plannedWorkouts) {
      for (const pw of plannedWorkouts) {
        map[pw.date] = pw;
      }
    }
    return map;
  }, [plannedWorkouts]);

  useEffect(() => {
    const todayIndex = days.findIndex(d => d.isToday);
    // Default open position: yesterday → today → two days ahead.
    // Each item = CELL_WIDTH + divider (hairlineWidth + CELL_GAP margins both sides).
    const itemStep = CELL_WIDTH + StyleSheet.hairlineWidth + CELL_GAP;
    const startIdx = Math.max(0, todayIndex - 1);
    const scrollTo = startIdx * itemStep;
    setTimeout(() => {
      scrollRef.current?.scrollTo({ x: Math.max(0, scrollTo), animated: false });
    }, 50);
  }, [days]);

  const cardShadow = !isDark ? {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  } : {};

  const cardBorder = colors.glass.borderSubtle;

  const CardContent = (
    <View style={styles.row}>
        <TouchableOpacity
          style={styles.calendarBtn}
          onPress={onCalendarPress}
          testID="calendar-all"
          activeOpacity={0.7}
        >
          <PlatformIcon name="calendar" size={40} color={colors.textSecondary} strokeWidth={1.8} />
        </TouchableOpacity>

        <View style={[styles.edgeDivider, { backgroundColor: colors.glass.controlStrong }]} pointerEvents="none" />

        <View style={styles.datesStripWrap}>
          <ScrollView
            ref={scrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            style={{ flex: 1 }}
            contentContainerStyle={styles.scrollContent}
          >
            {days.map((day, idx) => {
              const isCompleted = completedDates?.has(day.fullDate) ?? false;
              const isRunCompleted = completedRunDates?.has(day.fullDate) ?? false;
              const isRunPlanned = plannedRunDates?.has(day.fullDate) ?? false;
              const planned = plannedMap[day.fullDate];
              const doneStyle = completedStyles?.[day.fullDate];
              // What you actually logged wins over what was planned.
              const plannedColor = doneStyle
                ? (look.styleHues[doneStyle] ?? accent)
                : planned ? (look.styleHues[planned.style] ?? accent) : null;
              const RUN_DOT_COLOR = colors.status.info;
              const COMBO_DOT_COLOR = colors.status.danger;
              const shouldShowRunDot = isRunCompleted || isRunPlanned;
              const hasMultiplePlans = shouldShowRunDot && !!plannedColor;

              return (
                <View key={day.fullDate} style={styles.dayWithDivider}>
                  <TouchableOpacity
                    style={styles.dayCell}
                    activeOpacity={0.7}
                    testID={`calendar-day-${day.num}`}
                    onPress={() => onDayPress?.(day.fullDate, day.dayOffset)}
                  >
                    <Text
                      style={[
                        styles.dayAbbr,
                        {
                          color: day.isToday
                            ? accent
                            : day.isPast
                            ? colors.textMuted
                            : colors.textSecondary,
                        },
                        day.isToday && { ...FONT.bold },
                      ]}
                    >
                      {day.abbr}
                    </Text>

                    <View
                      style={[
                        styles.dayNumContainer,
                        day.isToday && { backgroundColor: actionFill(look, accent) },
                        !day.isToday && (isCompleted || isRunCompleted) && {
                          backgroundColor: colors.glass.chip,
                        },
                      ]}
                    >
                      {(isCompleted || isRunCompleted) && !day.isToday ? (
                        <PlatformIcon name="check" size={14} color={colors.textSecondary} strokeWidth={2.5} />
                      ) : (
                        <Text
                          style={[
                            styles.dayNum,
                            {
                              color: day.isToday
                                ? onFill(look, getContrastTextColor(accent))
                                : day.isPast
                                ? colors.textMuted
                                : colors.text,
                            },
                          ]}
                        >
                          {day.num}
                        </Text>
                      )}
                    </View>

                    <View style={styles.dotRow}>
                      {hasMultiplePlans ? (
                        <View style={[styles.plannedDot, { backgroundColor: COMBO_DOT_COLOR }]} />
                      ) : shouldShowRunDot ? (
                        <View style={[styles.plannedDot, { backgroundColor: RUN_DOT_COLOR }]} />
                      ) : null}
                      {!hasMultiplePlans && plannedColor ? (
                        <View style={[styles.plannedDot, { backgroundColor: plannedColor }]} />
                      ) : null}
                      {!hasMultiplePlans && !shouldShowRunDot && !plannedColor ? (
                        <View style={styles.dotPlaceholder} />
                      ) : null}
                    </View>
                  </TouchableOpacity>

                  {idx < days.length - 1 ? (
                    <View
                      style={[
                        styles.dayDivider,
                        { backgroundColor: isDark ? white(0.06) : black(0.06) },
                      ]}
                      pointerEvents="none"
                    />
                  ) : null}
                </View>
              );
            })}
          </ScrollView>

        </View>

        {hideStreak ? null : (
        <TouchableOpacity
          style={[styles.streakCell, { alignSelf: 'stretch' }]}
          onPress={onStreakPress}
          testID="calendar-streak"
          activeOpacity={0.7}
        >
          <View style={[styles.streakSquare, { flex: 1, backgroundColor: isDark ? black(0.3) : black(0.1) }]}>
            <PlatformIcon name="flame" size={19} color={accent} fill={accent} />
            <Text
              style={[styles.streakCount, { color: accent }]}
              adjustsFontSizeToFit
              numberOfLines={1}
              minimumFontScale={0.55}
            >{streak}</Text>
          </View>
        </TouchableOpacity>
        )}
    </View>
  );

  return (
    <Card padded={false} style={[styles.card, cardShadow]}>
      {CardContent}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  datesStripWrap: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: radiusStep.r0,
    paddingVertical: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: CELL_GAP,
    minHeight: 84,
  },
  calendarBtn: {
    borderTopRightRadius: radius.sub,
    borderBottomRightRadius: radius.sub,
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    paddingVertical: 12,
  },
  edgeDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginVertical: 10,
  },
  scrollContent: {
    paddingRight: 4,
    flexGrow: 1,
    height: '100%',
    alignItems: 'center',
  },
  dayWithDivider: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dayCell: {
    width: CELL_WIDTH,
    alignItems: 'center',
    gap: 3,
  },
  dayDivider: {
    width: StyleSheet.hairlineWidth,
    height: 44,
    marginHorizontal: Math.round(CELL_GAP / 2),
    borderRadius: radius.pill,
  },
  dayAbbr: {
    fontSize: TYPE_SIZE.micro,
    ...FONT.medium,
    letterSpacing: 0.4,
  },
  dayNumContainer: {
    width: 38,
    height: 38,
    borderRadius: radiusStep.r11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    fontSize: TYPE_SIZE.heading,
    ...FONT.semibold,
    letterSpacing: -0.3,
  },
  dotRow: {
    height: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plannedDot: {
    width: 5,
    height: 5,
    borderRadius: radiusStep.r2_5,
  },
  dotPlaceholder: {
    width: 5,
    height: 5,
  },
  streakCell: {
    flexShrink: 0,
    alignItems: 'stretch',
  },
  streakSquare: {
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  streakCount: {
    fontSize: TYPE_SIZE.lead,
    ...FONT.bold,
    letterSpacing: -0.3,
  },
});
