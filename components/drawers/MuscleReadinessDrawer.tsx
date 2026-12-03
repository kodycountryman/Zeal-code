import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { GroupedSection } from '@/components/drawers/GroupedList';
import CustomSlider from '@/components/CustomSlider';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';
import { rgbOf } from '@/theme/color';

// ── colour helper (red → yellow → green) ──────────────────────────────────
function readinessColor(value: number): string {
  const t = Math.max(0, Math.min(100, value)) / 100;
  let r: number, g: number, b: number;
  if (t <= 0.5) {
    const s = t / 0.5;
    r = Math.round(239 + (234 - 239) * s);
    g = Math.round(68  + (179 - 68)  * s);
    b = Math.round(68  + (8   - 68)  * s);
  } else {
    const s = (t - 0.5) / 0.5;
    r = Math.round(234 + (34  - 234) * s);
    g = Math.round(179 + (197 - 179) * s);
    b = Math.round(8   + (94  - 8)   * s);
  }
  return rgbOf(`${r},${g},${b}`);
}

// ── drawer ─────────────────────────────────────────────────────────────────
interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function MuscleReadinessDrawer({ visible, onClose }: Props) {
  const ctx = useAppContext();
  const { colors } = useZealTheme();

  const [editing, setEditing] = useState(false);
  const [localValues, setLocalValues] = useState<Record<string, number>>({});

  const muscles = ctx.muscleReadiness;

  const liveValues = (name: string) =>
    editing ? (localValues[name] ?? 100) : (muscles.find(m => m.name === name)?.value ?? 100);

  const liveOverall = editing
    ? Math.round(Object.values(localValues).reduce((a, b) => a + b, 0) / Math.max(1, Object.values(localValues).length))
    : Math.round(muscles.reduce((s, m) => s + m.value, 0) / Math.max(1, muscles.length));

  const overallColor = readinessColor(liveOverall);

  const startEdit = useCallback(() => {
    const map: Record<string, number> = {};
    ctx.muscleReadiness.forEach(m => { map[m.name] = m.value; });
    setLocalValues(map);
    setEditing(true);
  }, [ctx.muscleReadiness]);

  const saveEdit = useCallback(() => {
    const updated = ctx.muscleReadiness.map(m => {
      const v = Math.round(localValues[m.name] ?? m.value);
      const status: 'ready' | 'building' | 'recovering' =
        v >= 70 ? 'ready' : v >= 40 ? 'building' : 'recovering';
      return { ...m, value: v, status };
    });
    ctx.setMuscleReadiness(updated);
    setEditing(false);
  }, [ctx, localValues]);

  const handleChange = useCallback((name: string, v: number) => {
    setLocalValues(prev => ({ ...prev, [name]: Math.round(v) }));
  }, []);

  const close = () => { setEditing(false); onClose(); };

  const bar = (value: number, color: string) => (
    <View style={[styles.track, { backgroundColor: colors.border }]}>
      <View style={[styles.fill, { width: `${value}%`, backgroundColor: color }]} />
    </View>
  );

  return (
    <Drawer
      visible={visible}
      onClose={close}
      title="Muscle Readiness"
      onDone={editing ? saveEdit : undefined}
      rightContent={editing ? undefined : (
        <DrawerHeaderButton title="Edit" kind="secondary" onPress={startEdit}>
          <TouchableOpacity onPress={startEdit} activeOpacity={0.7}>
            <Text style={[text.body, { color: colors.textSecondary }]}>Edit</Text>
          </TouchableOpacity>
        </DrawerHeaderButton>
      )}
      expand
      groupedBackground
    >
      <GroupedSection>
        <View style={styles.row}>
          <View style={styles.rowHead}>
            <Text style={[text.body, { color: colors.text }]}>Overall</Text>
            <Text style={[text.headline, { color: overallColor }]}>{liveOverall}%</Text>
          </View>
          {bar(liveOverall, overallColor)}
        </View>
      </GroupedSection>

      <GroupedSection title="Muscles" footer={editing ? 'Drag each bar to adjust readiness.' : undefined}>
        {muscles.map(m => {
          const val = liveValues(m.name);
          const color = readinessColor(val);
          return (
            <View key={m.name} style={styles.row}>
              <View style={styles.rowHead}>
                <Text style={[text.body, { color: colors.text }]}>{m.name}</Text>
                <Text style={[text.headline, { color }]}>{val}%</Text>
              </View>
              {editing ? (
                <CustomSlider
                  value={val}
                  minimumValue={0}
                  maximumValue={100}
                  step={1}
                  minimumTrackColor={color}
                  maximumTrackColor={colors.border}
                  thumbColor={color}
                  onValueChange={v => handleChange(m.name, v)}
                />
              ) : bar(val, color)}
              <Text style={[text.footnote, { color: colors.textSecondary }]}>{m.lastWorked}</Text>
            </View>
          );
        })}
      </GroupedSection>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[3], gap: space[2] },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: space[1] + 2, borderRadius: radius.meta, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.meta },
});
