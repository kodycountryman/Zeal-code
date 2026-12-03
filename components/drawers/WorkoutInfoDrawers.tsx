// The two explainer drawers on the Workout tab: what a section means, and how to do a
// warm-up / cool-down / recovery move. The text itself is written in workout.tsx.
import React, { useRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection } from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

export interface SectionInfo {
  title: string;
  body: string;
}

export interface MoveInfo {
  name: string;
  type: 'warmup' | 'cooldown' | 'recovery';
  description: string;
  setup: string;
  steps: string[];
  benefit?: string;
}

const MOVE_TITLES = { warmup: 'Warm-up', cooldown: 'Cool-down', recovery: 'Recovery' } as const;

/** Keeps the last value on screen while the sheet slides away. */
function useLast<T>(value: T | null): T | null {
  const last = useRef(value);
  if (value) last.current = value;
  return last.current;
}

function Paragraph({ children, secondary }: { children: string; secondary?: boolean }) {
  const { colors } = useZealTheme();
  return <Text style={[styles.body, { color: secondary ? colors.textSecondary : colors.text }]}>{children}</Text>;
}

export function SectionInfoDrawer({ info, onClose }: { info: SectionInfo | null; onClose: () => void }) {
  const shown = useLast(info);
  return (
    <Drawer visible={!!info} onClose={onClose} title={shown?.title ?? ''} groupedBackground>
      {shown ? (
        <GroupedSection>
          <Paragraph>{shown.body}</Paragraph>
        </GroupedSection>
      ) : null}
    </Drawer>
  );
}

export function MoveInfoDrawer({ move, onClose }: { move: MoveInfo | null; onClose: () => void }) {
  const { colors } = useZealTheme();
  const shown = useLast(move);
  return (
    <Drawer visible={!!move} onClose={onClose} title={shown ? MOVE_TITLES[shown.type] : ''} groupedBackground>
      {shown ? (
        <>
          <GroupedSection title={shown.name}>
            <Paragraph>{shown.description}</Paragraph>
          </GroupedSection>

          <GroupedSection title="Setup">
            <Paragraph>{shown.setup}</Paragraph>
          </GroupedSection>

          <GroupedSection title={shown.type === 'recovery' ? 'How to do it' : 'How to perform'}>
            <View style={styles.steps}>
              {shown.steps.map((step, i) => (
                <View key={i} style={styles.step}>
                  <Text style={[styles.stepNumber, { color: colors.textSecondary }]}>{i + 1}</Text>
                  <Text style={[styles.stepText, { color: colors.text }]}>{step}</Text>
                </View>
              ))}
            </View>
          </GroupedSection>

          {shown.benefit ? (
            <GroupedSection title="Why it matters">
              <Paragraph secondary>{shown.benefit}</Paragraph>
            </GroupedSection>
          ) : null}
        </>
      ) : null}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  body: { ...text.body, paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[3] },
  steps: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[3], gap: space[3] },
  step: { flexDirection: 'row', gap: space[3] },
  stepNumber: { ...text.body },
  stepText: { ...text.body, flex: 1 },
});
