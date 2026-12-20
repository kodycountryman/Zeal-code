import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, DevSettings } from 'react-native';
import ZealSwitch from '@/components/ZealSwitch';
import { GroupedSection, ListRow, OptionRow } from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useBreakerStore } from '@/services/breakers';
import { devStorage } from '@/services/testAccount/boot';
import { DATA_VARIANT_KEY } from '@/services/testAccount/boot';
import { TEST_ACCOUNT_ENABLED } from '@/constants/testAccount';
import {
  BREAKER_LABELS,
  DATA_VARIANT_DEFAULT,
  GLASS_BREAKERS,
  NATIVE_BREAKERS,
  type BreakerKey,
  type DataVariant as FlagDataVariant,
  type ProOverride,
} from '@/constants/devFlags';
import { FONT, IOS_TEXT } from '@/theme/type';
import DesignGalleryDrawer from '@/components/drawers/DesignGalleryDrawer';

/** 'new' (a first-time user after the short onboarding) is only seeded by the test account. */
type DataVariant = FlagDataVariant | 'new';

/** Dev-only panel: live glass + native-UI breakers, Pro/paywall states, test-data state. */
export default function BreakerPanelSection({ onCloseSettings }: { onCloseSettings?: () => void }) {
  const { colors } = useZealTheme();
  const values = useBreakerStore((s) => s.values);
  const pro = useBreakerStore((s) => s.pro);
  const setBreaker = useBreakerStore((s) => s.set);
  const setPro = useBreakerStore((s) => s.setPro);
  const reset = useBreakerStore((s) => s.reset);
  const { openPaywall } = useSubscription();
  const [galleryOpen, setGalleryOpen] = useState(false);

  const [variant, setVariant] = useState<DataVariant>(DATA_VARIANT_DEFAULT);
  const [savedVariant, setSavedVariant] = useState<DataVariant>(DATA_VARIANT_DEFAULT);
  useEffect(() => {
    devStorage.get(DATA_VARIANT_KEY).then((v) => {
      const next: DataVariant = v === 'empty' || v === 'light' || v === 'new' ? v : 'full';
      setVariant(next);
      setSavedVariant(next);
    }).catch(() => {});
  }, []);

  const row = (key: BreakerKey, isMaster: boolean, masterOn: boolean) => {
    const label = BREAKER_LABELS[key];
    const disabled = !isMaster && !masterOn;
    return (
      <View key={key} style={[styles.row, disabled && { opacity: 0.45 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }, isMaster && FONT.semibold]}>{label.title}</Text>
          <Text style={[styles.sub, { color: colors.textMuted }]}>{label.sub}</Text>
        </View>
        <ZealSwitch value={values[key]} onValueChange={(v) => setBreaker(key, v)} disabled={disabled} />
      </View>
    );
  };

  const PRO_OPTIONS: { key: ProOverride; label: string; detail: string }[] = [
    { key: 'real', label: 'Real status', detail: 'Use RevenueCat (or the test profile)' },
    { key: 'pro', label: 'Force Pro', detail: 'Every Pro feature unlocked' },
    { key: 'free', label: 'Force Free', detail: 'Pro features locked and paywalled' },
  ];
  const VARIANTS: { key: DataVariant; label: string; detail: string }[] = [
    { key: 'full', label: 'Full', detail: '12 weeks of workouts, PRs, runs and plans' },
    { key: 'light', label: 'Light', detail: 'About one week of history, no plans' },
    { key: 'empty', label: 'Empty', detail: 'Full profile, no workouts, runs or plans' },
    { key: 'new', label: 'Brand new', detail: 'First open after the short onboarding: no data, profile card waiting, welcome and tours fresh' },
  ];

  return (
    <View style={styles.wrap}>
      <GroupedSection title="Community" footer="Show the Community tab and your private journal. Turning it off keeps your training history.">
        {row('community', true, true)}
      </GroupedSection>

      <GroupedSection title="Glass" footer="Switch glass surfaces off to compare against solid fills.">
        {row('allGlass', true, true)}
        {GLASS_BREAKERS.map((k) => row(k, false, values.allGlass))}
      </GroupedSection>

      <GroupedSection title="Native UI" footer="iOS 27 only. Off falls back to the custom look. Fonts and header text change on reload.">
        {row('allNative', true, true)}
        {NATIVE_BREAKERS.map((k) => row(k, false, values.allNative))}
      </GroupedSection>

      <GroupedSection title="Pro and paywall" footer="Dev builds only. The override beats the test profile's always-Pro.">
        {PRO_OPTIONS.map((o) => (
          <OptionRow key={o.key} label={o.label} detail={o.detail} selected={pro === o.key} onPress={() => setPro(o.key)} />
        ))}
        <ListRow
          label="Show paywall now"
          icon="crown"
          onPress={() => {
            if (pro !== 'free') setPro('free'); // openPaywall() is a no-op for Pro users
            onCloseSettings?.();
            setTimeout(() => openPaywall(), 600);
          }}
        />
      </GroupedSection>

      {TEST_ACCOUNT_ENABLED ? (
        <GroupedSection
          title="Test profile data"
          footer={variant === savedVariant ? 'Pick a state, then reload to reseed the test profile.' : 'Reload to apply. The test profile reseeds with this state.'}
        >
          {VARIANTS.map((o) => (
            <OptionRow key={o.key} label={o.label} detail={o.detail} selected={variant === o.key} onPress={() => setVariant(o.key)} />
          ))}
          <ListRow
            label="Apply and reload"
            icon="repeat"
            onPress={() => {
              devStorage.set(DATA_VARIANT_KEY, variant).finally(() => DevSettings.reload());
            }}
          />
        </GroupedSection>
      ) : null}

      <GroupedSection title="Design system" footer="Every token and shared component in all themes. See theme/README.md.">
        <ListRow label="Design gallery" icon="layers" chevron onPress={() => setGalleryOpen(true)} />
      </GroupedSection>

      <GroupedSection>
        <ListRow label="Reset all breakers" icon="repeat" onPress={reset} />
      </GroupedSection>
      <DesignGalleryDrawer visible={galleryOpen} onClose={() => setGalleryOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 8 },
  row: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { ...IOS_TEXT.body, ...FONT.regular },
  sub: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 1 },
});
