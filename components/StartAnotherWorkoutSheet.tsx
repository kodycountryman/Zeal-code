import React, { useState, useMemo, useCallback } from 'react';
import { Text, StyleSheet, TouchableOpacity } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { GroupedSection, OptionRow } from '@/components/drawers/GroupedList';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { actionFill, onFill } from '@/theme/packs';
import { TRAINING_SPLITS, WHITE } from '@/theme/color';
import { WORKOUT_STYLE_KEYS as STYLE_OPTIONS } from '@/constants/workoutStyles';
import { SESSION_DURATION_OPTIONS as DURATION_CHIPS } from '@/services/planConstants';
import { FONT, IOS_TEXT } from '@/theme/type';
import { radiusStep } from '@/theme/shape';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Called after the override is applied — use to navigate or trigger regen */
  onComplete?: () => void;
}

const TITLES = ['', 'How long?', 'What type?', 'Focus?'];

/** Start another workout today: duration → type → focus, as three grouped lists. */
export default function StartAnotherWorkoutSheet({ visible, onClose, onComplete }: Props) {
  const { accent, look } = useZealTheme();
  const ctx = useAppContext();

  const [step, setStep] = useState(1);
  const [duration, setDuration] = useState(60);
  const [style, setStyle] = useState('Strength');
  const [split, setSplit] = useState('');

  const splitOptions = useMemo(() => TRAINING_SPLITS[style] ?? ['Full Body'], [style]);

  const reset = useCallback(() => {
    setStep(1);
    setDuration(60);
    setStyle('Strength');
    setSplit('');
  }, []);

  const close = useCallback(() => {
    onClose();
    setTimeout(reset, 250);
  }, [onClose, reset]);

  const handleLetsGo = useCallback(() => {
    const finalSplit = split || splitOptions[0] || 'Full Body';
    ctx.applyWorkoutOverride({
      style,
      split: finalSplit,
      duration,
      rest: ctx.restBetweenSets,
      muscles: [],
      setDate: new Date().toISOString().slice(0, 10),
    });
    close();
    onComplete?.();
  }, [style, split, duration, splitOptions, ctx, close, onComplete]);

  const isLast = step === 3;
  const advance = isLast ? handleLetsGo : () => setStep((s) => s + 1);
  const actionLabel = isLast ? "Let's go" : 'Next';

  const action = (
    <DrawerHeaderButton title={actionLabel} kind="primary" tint={actionFill(look, accent)} onPress={advance}>
      <TouchableOpacity onPress={advance} activeOpacity={0.8} style={[styles.fallbackAction, { backgroundColor: actionFill(look, accent) }]}>
        <Text style={[styles.fallbackActionText, { color: onFill(look) }]}>{actionLabel}</Text>
      </TouchableOpacity>
    </DrawerHeaderButton>
  );

  return (
    <Drawer
      visible={visible}
      onClose={close}
      title={TITLES[step]}
      onBack={step > 1 ? () => setStep((s) => s - 1) : undefined}
      rightContent={action}
      groupedBackground
    >
        {step === 1 && (
          <GroupedSection>
            {DURATION_CHIPS.map((d) => (
              <OptionRow key={d} label={`${d} min`} selected={duration === d} onPress={() => setDuration(d)} />
            ))}
          </GroupedSection>
        )}

        {step === 2 && (
          <GroupedSection>
            {STYLE_OPTIONS.map((s) => (
              <OptionRow key={s} label={s} selected={style === s} onPress={() => { setStyle(s); setSplit(''); }} />
            ))}
          </GroupedSection>
        )}

        {step === 3 && (
          <GroupedSection footer="Sets what the workout focuses on.">
            {splitOptions.map((sp) => (
              <OptionRow
                key={sp}
                label={sp}
                selected={split === sp || (!split && sp === splitOptions[0])}
                onPress={() => setSplit(sp)}
              />
            ))}
          </GroupedSection>
        )}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  fallbackAction: { height: 32, paddingHorizontal: 14, borderRadius: radiusStep.r16, alignItems: 'center', justifyContent: 'center' },
  fallbackActionText: { color: WHITE, ...IOS_TEXT.subheadline, ...FONT.semibold },
});
