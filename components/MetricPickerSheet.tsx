import React, { useRef, useCallback } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import {
  METRIC_REGISTRY,
  type MetricSlotKey,
  type MetricGroup,
} from '@/constants/metricSlots';
import { text } from '@/theme/type';

interface Props {
  visible: boolean;
  /** Which slot (0–3) is being configured */
  slotIndex: number | null;
  /** The key currently assigned to this slot, if any */
  currentKey: MetricSlotKey | null;
  onSelect: (slotIndex: number, key: MetricSlotKey | null) => void;
  onClose: () => void;
}

const GROUP_LABELS: Record<MetricGroup, string> = {
  workout: 'Workout data',
  run: 'Run data',
  health: 'Health data',
};

const GROUPS: MetricGroup[] = ['workout', 'run', 'health'];

export default function MetricPickerSheet({
  visible,
  slotIndex,
  currentKey,
  onSelect,
  onClose,
}: Props) {
  const { colors, accent } = useZealTheme();
  const { healthConnected } = useAppContext();

  // Keeps the title steady while the sheet slides away.
  const lastSlot = useRef(slotIndex);
  if (slotIndex !== null) lastSlot.current = slotIndex;

  const handleSelect = useCallback(
    (key: MetricSlotKey) => {
      if (slotIndex === null) return;
      // Tapping the active metric clears the slot
      if (key === currentKey) {
        onSelect(slotIndex, null);
      } else {
        onSelect(slotIndex, key);
      }
      onClose();
    },
    [slotIndex, currentKey, onSelect, onClose],
  );

  return (
    <Drawer
      visible={visible && slotIndex !== null}
      onClose={onClose}
      title={lastSlot.current !== null ? `Slot ${lastSlot.current + 1}` : 'Metrics'}
      stackBehavior="push"
      resizable
      snapPoints={['72%']}
    >
      {GROUPS.map((group) => {
        const metrics = METRIC_REGISTRY.filter((m) => m.group === group);
        return (
          <GroupedSection
            key={group}
            title={GROUP_LABELS[group]}
            footer={group === 'health' && !healthConnected ? 'Connect Apple Health or Health Connect in Settings to unlock health metrics.' : undefined}
          >
            {metrics.map((metric) => {
              const isActive = metric.key === currentKey;
              const needsHealth = metric.requiresHealth && !healthConnected;
              return (
                <ListRow
                  key={metric.key}
                  label={metric.label}
                  subtitle={metric.description}
                  icon={metric.icon as AppIconName}
                  iconColor={isActive ? accent : colors.textSecondary}
                  onPress={() => handleSelect(metric.key)}
                  trailing={
                    <View style={styles.trailing}>
                      {needsHealth ? <Text style={[styles.needsHealth, { color: colors.textSecondary }]}>Needs Health</Text> : null}
                      {isActive ? <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} /> : null}
                    </View>
                  }
                />
              );
            })}
          </GroupedSection>
        );
      })}

      {/* Clear slot option — only shown when a metric is selected */}
      {currentKey && slotIndex !== null && (
        <GroupedSection>
          <ListRow
            label="Remove from slot"
            destructive
            onPress={() => {
              onSelect(slotIndex, null);
              onClose();
            }}
          />
        </GroupedSection>
      )}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  needsHealth: { ...text.caption },
});
