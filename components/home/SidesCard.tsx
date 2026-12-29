// Asked once on Home, of people who were here before the question: do you lift, run or both? Closing it leaves
// Home as it is, and the switch stays at the top of the profile.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Button, Card } from '@/components/ui';
import { PlatformIcon } from '@/components/PlatformIcon';
import { SIDES, SIDE_LABEL } from '@/constants/sides';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { radius, space, text } from '@/theme';
import { haptic } from '@/theme/motion';

/** While this one shows, the goal question waits its turn. */
export function useSidesCardShown(): boolean {
  const { loaded, onboardingComplete, sides } = useAppContext();
  return loaded && onboardingComplete && sides.pick === null && !sides.asked;
}

export default function SidesCard() {
  const { saveSides } = useAppContext();
  const { colors } = useZealTheme();
  if (!useSidesCardShown()) return null;
  return (
    <Card padded={false} radius={radius.group} testID="sides-card">
      <View style={styles.body}>
        <View style={styles.top}>
          <Text style={[text.headline, styles.words, { color: colors.text }]}>Do you lift, run or both?</Text>
          <TouchableOpacity hitSlop={space[3]} onPress={() => saveSides({ asked: true })} accessibilityRole="button" accessibilityLabel="Close, keep Home as it is" testID="sides-card-close">
            <PlatformIcon name="x" size={14} color={colors.textMuted} strokeWidth={2.4} />
          </TouchableOpacity>
        </View>
        <Text style={[text.subhead, { color: colors.textSecondary }]}>Home follows your pick. Change it in your profile.</Text>
        <View style={styles.actions}>
          {SIDES.map((side) => (
            <View key={side} style={styles.words}>
              <Button variant="secondary" label={SIDE_LABEL[side]} fullWidth onPress={() => { haptic.success(); saveSides({ pick: side, asked: true }); }} testID={`sides-card-${side}`} />
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[2], padding: space[4] },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  words: { flex: 1 },
  actions: { flexDirection: 'row', gap: space[2], marginTop: space[1] },
});
