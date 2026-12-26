// Change a workout that is already going: short on time, something hurts, equipment is taken (Phase 46).
// Shows what would change before anything does. The rules are in services/midway.ts.
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Button from '@/components/Button';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import Drawer from '@/components/ui/Drawer';
import { useZealTheme } from '@/context/AppContext';
import {
  areaLabel, equipmentLeft, isTimed, minutesLeft, planMidway, SHORT_CHOICES,
  type MidwayPlan, type MidwayRequest, type MidwayState,
} from '@/services/midway';
import { BODY_AREAS } from '@/services/safety';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

type Page = { kind: 'home' } | { kind: 'hurts' } | { kind: 'taken' } | { kind: 'preview'; request: MidwayRequest; label: string; from: 'home' | 'hurts' | 'taken' };

interface Props {
  visible: boolean;
  /** Null while it is closed, so nothing is worked out in the background. */
  state: MidwayState | null;
  onClose: () => void;
  onApply: (plan: MidwayPlan) => void;
  /** Set when the last change can still be taken back. */
  onUndo?: () => void;
}

export default function AdjustWorkoutDrawer({ visible, state, onClose, onApply, onUndo }: Props) {
  const { colors } = useZealTheme();
  const [page, setPage] = useState<Page>({ kind: 'home' });
  useEffect(() => { if (visible) setPage({ kind: 'home' }); }, [visible]);

  const left = useMemo(() => (state ? { minutes: minutesLeft(state), timed: isTimed(state.workout), gear: equipmentLeft(state) } : null), [state]);
  const result = useMemo(() => (state && page.kind === 'preview' ? planMidway(state, page.request) : null), [state, page]);
  const open = (request: MidwayRequest, label: string, from: 'home' | 'hurts' | 'taken') => setPage({ kind: 'preview', request, label, from });

  let title = 'Adjust Workout';
  let body: React.ReactNode = null;
  if (page.kind === 'home') {
    body = (
      <>
        {onUndo ? (
          <GroupedSection footer="Sets you logged since then stay.">
            <ListRow label="Undo last change" icon="rotate-ccw" onPress={onUndo} testID="adjust-undo" />
          </GroupedSection>
        ) : null}
        <GroupedSection title="Short on time" footer={left && !left.timed ? `About ${left.minutes} min of this workout is left.` : undefined}>
          {SHORT_CHOICES.map((minutes) => (
            <ListRow key={minutes} label={`${minutes} minutes left`} icon="clock" chevron testID={`adjust-time-${minutes}`}
              onPress={() => open({ kind: 'time', minutes }, `${minutes} Minutes Left`, 'home')} />
          ))}
        </GroupedSection>
        <GroupedSection title="Something else" footer="Changes today’s workout only. Sets you logged always stay.">
          <ListRow label="Something hurts" icon="heart-pulse" chevron onPress={() => setPage({ kind: 'hurts' })} testID="adjust-hurts" />
          <ListRow label="Equipment is taken" icon="dumbbell" chevron onPress={() => setPage({ kind: 'taken' })} testID="adjust-taken" />
        </GroupedSection>
      </>
    );
  } else if (page.kind === 'hurts') {
    title = 'What Hurts?';
    body = (
      <GroupedSection footer="Moves that load it are swapped or left out for today. For something that lasts, set it in About Me under Health.">
        {BODY_AREAS.map((a) => (
          <ListRow key={a.id} label={a.label} chevron testID={`adjust-area-${a.id}`}
            onPress={() => open({ kind: 'hurts', area: a.id }, `Sore ${a.label}`, 'hurts')} />
        ))}
      </GroupedSection>
    );
  } else if (page.kind === 'taken') {
    title = 'What’s Taken?';
    body = left && left.gear.length > 0 ? (
      <GroupedSection footer="Only the next exercise that needs it changes. It may be free again later.">
        {left.gear.map((g) => (
          <ListRow key={g.id} label={g.label} chevron testID={`adjust-gear-${g.id}`}
            onPress={() => open({ kind: 'taken', equipment: g.id }, `${g.label.replace(/\b[a-z]/g, (c) => c.toUpperCase())} Taken`, 'taken')} />
        ))}
      </GroupedSection>
    ) : <Text style={[styles.note, { color: colors.textSecondary }]}>Nothing left in this workout needs equipment.</Text>;
  } else {
    title = page.label;
    const sore = page.request.kind === 'hurts' ? areaLabel(page.request.area) : null;
    body = result?.ok ? (
      <>
        <GroupedSection>
          <ListRow label="Time left" value={result.plan.minutesBefore === result.plan.minutesAfter ? `About ${result.plan.minutesAfter} min` : `${result.plan.minutesBefore} min, now about ${result.plan.minutesAfter}`} />
        </GroupedSection>
        <GroupedSection
          title="What changes"
          footer={sore
            ? `Everything you logged stays. Stop any move that bothers your ${sore}. If the pain is sharp or doesn’t ease, end the workout and get it checked.`
            : 'Everything else, and every set you logged, stays as it is.'}
        >
          {result.plan.changes.map((c, i) => <ListRow key={`${c.name}-${i}`} label={c.name} subtitle={c.detail} />)}
        </GroupedSection>
      </>
    ) : <Text style={[styles.note, { color: colors.textSecondary }]} testID="adjust-reason">{result && !result.ok ? result.reason : ''}</Text>;
  }

  return (
    <Drawer
      visible={visible && !!state}
      onClose={onClose}
      title={title}
      onBack={page.kind === 'home' ? undefined : () => setPage(page.kind === 'preview' ? { kind: page.from } : { kind: 'home' })}
      groupedBackground
      scrollResetKey={page.kind}
      pinnedFooter={result?.ok ? (
        <View style={styles.footer}>
          <Button fullWidth size="lg" label="Use This Workout" onPress={() => onApply(result.plan)} testID="adjust-apply" />
        </View>
      ) : undefined}
    >
      {body}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  note: { ...text.body, paddingHorizontal: space[4], paddingVertical: space[5] },
  footer: { paddingHorizontal: space[4], paddingBottom: space[2] },
});
