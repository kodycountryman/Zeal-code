import React, { forwardRef, useImperativeHandle, useMemo, useState } from 'react';
import { Dimensions, Modal, ScrollView, StyleSheet, View, type ViewProps } from 'react-native';
import { BottomSheetModal, BottomSheetScrollView, BottomSheetView } from '@gorhom/bottom-sheet';
import { IS_IOS_27 } from '@/constants/platform';
import { SheetConfigurator, type SheetDetent } from '@/modules/zeal-native-sheet/src';

// ─────────────────────────────────────────────────────────────────
// Drop-in replacements for gorhom's BottomSheetModal / BottomSheetView /
// BottomSheetScrollView, for sheets that drive themselves with a ref
// (`ref.current.present()` / `.dismiss()`).
//
// iOS 27+: a native page sheet. Below that, and on Android: the real gorhom
// components, so those platforms are untouched.
// ─────────────────────────────────────────────────────────────────

const SCREEN_HEIGHT = Dimensions.get('window').height;
// Space between the system grabber and the sheet content (same as BaseDrawer).
const SHEET_TOP_PADDING = 18;

interface NativeSheetModalProps {
  /** Heights the sheet can rest at: points, or "50%" strings of screen height. */
  snapPoints?: (string | number)[];
  /** Called after the sheet is dismissed, by the user or via `dismiss()`. */
  onDismiss?: () => void;
  /** Only the background color is used; the system draws sheet chrome. */
  backgroundStyle?: unknown;
  children?: React.ReactNode;
}

interface NativeSheetModalHandle {
  present: () => void;
  dismiss: () => void;
}

function toDetent(point: string | number): SheetDetent | null {
  if (typeof point === 'number') return point;
  const match = /^(\d+(?:\.\d+)?)%$/.exec(point.trim());
  return match ? (parseFloat(match[1]) / 100) * SCREEN_HEIGHT : null;
}

const NativeSheetModal = forwardRef<NativeSheetModalHandle, NativeSheetModalProps>(
  function NativeSheetModal({ snapPoints, onDismiss, backgroundStyle, children }, ref) {
    const [open, setOpen] = useState(false);

    useImperativeHandle(
      ref,
      () => ({
        present: () => setOpen(true),
        dismiss: () => {
          setOpen((wasOpen) => {
            if (wasOpen) onDismiss?.();
            return false;
          });
        },
      }),
      [onDismiss],
    );

    const detents = useMemo<SheetDetent[]>(() => {
      const resolved = (snapPoints ?? [])
        .map(toDetent)
        .filter((d): d is SheetDetent => d !== null)
        .sort((a, b) => (a as number) - (b as number));
      return resolved.length ? resolved : ['large'];
    }, [snapPoints]);

    const backgroundColor = StyleSheet.flatten(backgroundStyle as any)?.backgroundColor;

    return (
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        allowSwipeDismissal
        onRequestClose={() => {
          setOpen(false);
          onDismiss?.();
        }}
      >
        <SheetConfigurator detents={detents} grabberVisible />
        <View style={[styles.flex, { paddingTop: SHEET_TOP_PADDING }, backgroundColor ? { backgroundColor } : null]}>
          {children}
        </View>
      </Modal>
    );
  },
);

function NativeSheetView(props: ViewProps) {
  return <View {...props} />;
}

export const SheetModal: typeof BottomSheetModal = IS_IOS_27
  ? (NativeSheetModal as unknown as typeof BottomSheetModal)
  : BottomSheetModal;

export const SheetView: typeof BottomSheetView = IS_IOS_27
  ? (NativeSheetView as unknown as typeof BottomSheetView)
  : BottomSheetView;

export const SheetScrollView: typeof BottomSheetScrollView = IS_IOS_27
  ? (ScrollView as unknown as typeof BottomSheetScrollView)
  : BottomSheetScrollView;

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
