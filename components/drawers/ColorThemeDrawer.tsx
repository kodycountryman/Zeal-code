import React, { useEffect, useState } from 'react';
import { useAppContext, AppTheme } from '@/context/AppContext';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, OptionRow, SwitchRow } from '@/components/drawers/GroupedList';
import { useSnowSetting } from '@/services/seasonalSnow';
import { useGlassDrawers } from '@/services/glassDrawers';
import { useTabTitles } from '@/services/tabTitles';
import { View } from 'react-native';
import { availablePacks, findPack, resolveColors, type ThemePack } from '@/theme/packs';
import { radius, space } from '@/theme/shape';

function PalettePreview({ pack }: { pack: ThemePack }) {
  const colors = resolveColors(pack.mode === 'dark', pack);
  const tones = [colors.background, pack.signature?.shade ?? colors.border, pack.signature?.action ?? colors.brand.primary, colors.text];
  return (
    <View accessible={false} style={{ flexDirection: 'row', overflow: 'hidden', borderRadius: radius.pill, marginRight: space[3] }}>
      {tones.map((tone, i) => <View key={i} style={{ width: space[3], height: space[5], backgroundColor: tone }} />)}
    </View>
  );
}

interface Props {
  visible: boolean;
  onClose: () => void;
}

const BASE_THEMES: { id: AppTheme; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

export default function ColorThemeDrawer({ visible, onClose }: Props) {
  const { appTheme, setAppTheme, reflectWorkoutColor, setReflectWorkoutColor, saveState } = useAppContext();

  const packs = availablePacks();
  const snowOn = useSnowSetting((st) => st.enabled);
  const setSnowOn = useSnowSetting((st) => st.setEnabled);
  const glassOn = useGlassDrawers((st) => st.on);
  const setGlassOn = useGlassDrawers((st) => st.setOn);
  const titlesOn = useTabTitles((st) => st.on);
  const setTitlesOn = useTabTitles((st) => st.setOn);
  const [localTheme, setLocalTheme] = useState<AppTheme>(appTheme);
  const [localReflect, setLocalReflect] = useState(reflectWorkoutColor);

  useEffect(() => {
    if (visible) {
      setLocalTheme(appTheme);
      setLocalReflect(reflectWorkoutColor);
    }
  }, [visible, appTheme, reflectWorkoutColor]);

  const handleThemeSelect = (t: AppTheme) => {
    setLocalTheme(t);
    setAppTheme(t);
  };

  const handleReflectToggle = (v: boolean) => {
    setLocalReflect(v);
    setReflectWorkoutColor(v);
  };

  const handleApply = () => {
    setAppTheme(localTheme);
    setReflectWorkoutColor(localReflect);
    saveState();
    onClose();
  };

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Color Theme"
      onDone={handleApply}
      doneTestID="theme-apply"
      stackBehavior="push"
      groupedBackground
      expand
    >
      <GroupedSection title="App theme">
        {BASE_THEMES.map((t) => (
          <OptionRow key={t.id} label={t.label} selected={localTheme === t.id} onPress={() => handleThemeSelect(t.id)} testID={`theme-${t.id}`} />
        ))}
      </GroupedSection>

      <GroupedSection footer="Names under the icons in the bottom bar.">
        <SwitchRow label="Tab titles" value={titlesOn} onValueChange={setTitlesOn} testID="theme-tab-titles" />
      </GroupedSection>

      <GroupedSection footer="Every drawer in the app is see-through, like in Fun Mode.">
        <SwitchRow label="Glass drawers" value={glassOn} onValueChange={setGlassOn} />
      </GroupedSection>

      {packs.length > 0 ? (
        <GroupedSection title="Themes">
          {packs.map((p) => (
            <OptionRow
              key={p.id}
              leading={<PalettePreview pack={p} />}
              label={p.label}
              selected={localTheme === p.id}
              onPress={() => handleThemeSelect(p.id)}
              testID={`theme-${p.id}`}
            />
          ))}
        </GroupedSection>
      ) : null}

      {!findPack(localTheme)?.signature && (
        <GroupedSection footer="Matches the accent color to your current workout style.">
          <SwitchRow label="Reflect workout color" value={localReflect} onValueChange={handleReflectToggle} />
        </GroupedSection>
      )}

      <GroupedSection footer="Gentle snow on Home through December and January.">
        <SwitchRow label="Winter snow" value={snowOn} onValueChange={setSnowOn} />
      </GroupedSection>
    </Drawer>
  );
}
