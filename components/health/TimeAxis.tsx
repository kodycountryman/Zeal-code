// The elapsed-time labels under a session graph.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

/** Milliseconds as m:ss, or h:mm:ss past an hour. */
export function clockTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export default function TimeAxis({ duration }: { duration: number }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.row}>
      {[0, 0.25, 0.5, 0.75, 1].map((share) => (
        <Text key={share} style={[text.caption, { color: colors.textMuted }]}>{clockTime(duration * share)}</Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[1] },
});
