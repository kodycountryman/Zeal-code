// The one control for how often a move shows up: Never, Normal, More, Favorite. The filled segment takes the
// choice's colour, and the line underneath says what it does.
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { PREF_CHOICES, type ExercisePreference } from '@/services/exercisePrefs';
import { EXERCISE_CHOICE } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { radius, space, TOUCH_MIN } from '@/theme/shape';
import { FONT, IOS_TEXT } from '@/theme/type';

interface Props {
  value: ExercisePreference;
  onChange: (next: ExercisePreference) => void;
}

export default function PreferenceControl({ value, onChange }: Props) {
  const { colors, isDark } = useZealTheme();
  const tones = isDark ? drawerNative.dark : drawerNative.light;
  const tint = EXERCISE_CHOICE[value].text;
  const note = PREF_CHOICES.find((c) => c.key === value)?.note;

  return (
    <View style={styles.wrap}>
      <View style={[styles.track, { backgroundColor: tones.segmentTrack }]}>
        {PREF_CHOICES.map((c) => {
          const on = c.key === value;
          return (
            <Pressable
              key={c.key}
              onPress={() => onChange(c.key)}
              accessibilityRole="button"
              accessibilityLabel={c.label}
              accessibilityState={{ selected: on }}
              testID={`exercise-choice-${c.key}`}
              style={[styles.segment, on && { backgroundColor: EXERCISE_CHOICE[c.key].fill }]}
            >
              <Text style={[styles.label, on ? FONT.semibold : FONT.medium, { color: on ? EXERCISE_CHOICE[c.key].ink : colors.text }]} numberOfLines={1}>
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.note, { color: tint ? tint[isDark ? 'dark' : 'light'] : colors.textSecondary }]}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  track: { flexDirection: 'row', padding: 2, borderRadius: radius.pill },
  segment: { flex: 1, minHeight: TOUCH_MIN - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  label: { ...IOS_TEXT.subheadline },
  note: { ...IOS_TEXT.footnote, ...FONT.regular, paddingHorizontal: space[4] },
});
