// Makes the flyover into a video and hands it to the system share sheet.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import Button from '@/components/Button';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, MenuRow, SwitchRow } from '@/components/drawers/GroupedList';
import { flyoverScript } from '@/components/run/flyoverScript';
import { useZealTheme } from '@/context/AppContext';
import { cancelFlyoverExport, exportFlyover } from '@/modules/zeal-flyover/src';
import { notice } from '@/services/confirm';
import { FLYOVER_LENGTHS, type FlyoverLength } from '@/services/flyover';
import { drawerNative } from '@/theme/drawer';
import { haptic } from '@/theme/motion';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';
import type { RunLog } from '@/types/run';

interface Props {
  visible: boolean;
  onClose: () => void;
  log: RunLog;
  record: string | null;
}

export default function FlyoverVideoDrawer({ visible, onClose, log, record }: Props) {
  const { colors, accent } = useZealTheme();
  const [length, setLength] = useState<FlyoverLength>(15);
  const [hide, setHide] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const alive = useRef(true);
  const hidden = useMemo(() => (visible ? flyoverScript(log, record, true) : null), [visible, log, record]);
  const canHide = hidden !== null;
  const busy = progress !== null;

  // Every video starts with the ends hidden again; showing them is a choice made each time.
  useEffect(() => { if (visible) setHide(true); }, [visible]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; cancelFlyoverExport(); };
  }, []);

  const make = async () => {
    const script = hide && canHide ? hidden : flyoverScript(log, record);
    if (busy || !script) return;
    haptic.medium();
    setProgress(0);
    const result = await exportFlyover(script, length, numbers, (p) => { if (alive.current) setProgress(p); });
    if (!alive.current) return;
    setProgress(null);
    if (result.status === 'done') {
      haptic.success();
      try {
        await Sharing.shareAsync(result.uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4', dialogTitle: 'Share' });
      } catch {
        void notice('Share unavailable', 'The video was made, but it could not be shared. Please try again.');
      }
    } else if (result.status === 'failed') {
      void notice('Video not made', 'Keep Zeal+ open while the video is being made, then try again.');
    }
  };
  const close = () => { if (busy) cancelFlyoverExport(); onClose(); };

  return (
    <Drawer
      visible={visible}
      onClose={close}
      title="Flyover Video"
      stackBehavior="push"
      pinnedFooter={
        <View style={styles.footer}>
          {busy ? (
            <>
              <View style={styles.progressRow} accessibilityLiveRegion="polite">
                <Text style={[text.subhead, { color: colors.textSecondary }]}>Making your video</Text>
                <Text style={[text.subhead, styles.percent, { color: colors.textSecondary }]}>{Math.round((progress ?? 0) * 100)}%</Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.border }]}><View style={[styles.fill, { width: `${(progress ?? 0) * 100}%`, backgroundColor: accent }]} /></View>
              <Button label="Cancel" variant="secondary" size="lg" fullWidth onPress={cancelFlyoverExport} testID="flyover-cancel" />
            </>
          ) : (
            <Button label="Make Video" icon="play" size="lg" fullWidth onPress={() => { void make(); }} testID="flyover-make" />
          )}
        </View>
      }
    >
      <View pointerEvents={busy ? 'none' : 'auto'} style={busy && styles.busy}>
        <GroupedSection>
          <MenuRow label="Length" options={FLYOVER_LENGTHS.map((s) => ({ title: `${s} seconds` }))} selectedIndex={FLYOVER_LENGTHS.indexOf(length)} onSelect={(i) => setLength(FLYOVER_LENGTHS[i])} testID="flyover-length" />
          <SwitchRow label="Show numbers" value={numbers} onValueChange={setNumbers} testID="flyover-numbers" />
        </GroupedSection>
        {canHide ? (
          <GroupedSection footer="Leaves out the first and last 1/8 mile, so the video does not show where you live. The totals stay the same.">
            <SwitchRow label="Hide start and finish" value={hide} onValueChange={setHide} testID="flyover-hide" />
          </GroupedSection>
        ) : (
          <Text style={[text.footnote, styles.warning, { color: colors.textSecondary }]}>
            This run stays close to where it started, so its start and finish cannot be hidden. The video will show the whole route.
          </Text>
        )}
      </View>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: drawerNative.gutter, paddingBottom: space[3], gap: space[3] },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between' },
  percent: { fontVariant: ['tabular-nums'] },
  track: { height: space[1], borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%' },
  busy: { opacity: 0.5 },
  warning: { paddingHorizontal: drawerNative.rowPaddingH, paddingTop: space[4] },
});
