import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActionSheetIOS, Platform, Modal, Image, SafeAreaView } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Card } from '@/components/ui';
import { useZealTheme } from '@/context/AppContext';
import { onFill } from '@/theme/packs';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import type { ChecklistItem } from '@/services/seventyFiveHardTypes';
import { ON_ACCENT, BLACK, white, withAlpha, radius, circle, TYPE_SIZE, FONT } from '@/theme';
import { askChoice } from '@/services/confirm';


const CHECKLIST_ROWS: {
  key: ChecklistItem;
  icon: string;
  label: string;
}[] = [
  { key: 'waterComplete',   icon: 'droplets',  label: 'Drink 1 gallon of water' },
  { key: 'readingComplete', icon: 'book-open', label: 'Read 10 pages' },
  { key: 'dietComplete',    icon: 'utensils',  label: 'No cheats, no alcohol' },
  { key: 'photoComplete',   icon: 'camera',    label: 'Progress photo' },
];

export default function SeventyFiveHardChecklist() {
  const { colors, look } = useZealTheme();
  const GREEN = colors.status.success;
  const { todayChecklist, toggleItem, savePhoto } = useSeventyFiveHard();
  const [collapsed, setCollapsed] = useState(false);
  const [viewingPhoto, setViewingPhoto] = useState(false);

  const completedCount = CHECKLIST_ROWS.filter((r) => todayChecklist[r.key]).length;
  const allDone = completedCount === CHECKLIST_ROWS.length;
  const prevAllDone = useRef(allDone);

  // Auto-collapse when all items become complete
  useEffect(() => {
    if (allDone && !prevAllDone.current) {
      setTimeout(() => setCollapsed(true), 600);
    }
    prevAllDone.current = allDone;
  }, [allDone]);

  const handleToggle = (key: ChecklistItem) => {
    if (key === 'photoComplete') {
      if (todayChecklist.photoComplete) {
        handlePhotoOptions();
      } else {
        handleTakePhoto();
      }
      return;
    }
    toggleItem(key);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const handlePhotoOptions = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Retake Photo', 'View Photo', 'Remove Photo'],
          destructiveButtonIndex: 3,
          cancelButtonIndex: 0,
        },
        (idx) => {
          if (idx === 1) handleTakePhoto();
          else if (idx === 2) setViewingPhoto(true);
          else if (idx === 3) {
            toggleItem('photoComplete');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          }
        },
      );
    } else {
      askChoice('Progress Photo', undefined, [
        { label: 'Retake Photo', onPress: handleTakePhoto },
        { label: 'View Photo', onPress: () => setViewingPhoto(true) },
        { label: 'Remove Photo', destructive: true, onPress: () => { toggleItem('photoComplete'); } },
      ]);
    }
  };

  const handleTakePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      toggleItem('photoComplete');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets[0]) {
      savePhoto(result.assets[0].uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  };

  const handleHeaderPress = () => {
    if (allDone) {
      setCollapsed((c) => !c);
      Haptics.selectionAsync().catch(() => {});
    }
  };

  return (
    <Card padded={false} style={styles.card}>
      {/* Header */}
      <TouchableOpacity
        style={styles.headerRow}
        onPress={handleHeaderPress}
        activeOpacity={allDone ? 0.7 : 1}
      >
        <View style={styles.headerLeft}>
          {allDone && collapsed && (
            <View style={[styles.allDoneCircle, { backgroundColor: withAlpha(GREEN, 0.12) }]}>
              <PlatformIcon name="check" size={13} color={GREEN} strokeWidth={3} />
            </View>
          )}
          <Text style={[styles.title, { color: allDone && collapsed ? GREEN : colors.text }]}>
            Daily Checklist
          </Text>
        </View>
        <View style={styles.headerRight}>
          <Text style={[styles.counter, { color: allDone ? GREEN : colors.textSecondary }]}>
            {completedCount}/{CHECKLIST_ROWS.length}
          </Text>
          {allDone && (
            <PlatformIcon
              name={collapsed ? 'chevron-down' : 'chevron-up'}
              size={14}
              color={GREEN}
            />
          )}
        </View>
      </TouchableOpacity>

      {/* Rows — hidden when all done and collapsed */}
      {(!allDone || !collapsed) && CHECKLIST_ROWS.map((row, i) => {
        const isChecked = todayChecklist[row.key];
        const isPhoto = row.key === 'photoComplete';

        return (
          <TouchableOpacity
            key={row.key}
            style={[
              styles.row,
              i > 0 && { borderTopWidth: 0.5, borderTopColor: colors.border },
              isChecked && { backgroundColor: withAlpha(GREEN, 0.03) },
            ]}
            onPress={() => handleToggle(row.key)}
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <View
                style={[
                  styles.checkCircle,
                  isChecked
                    ? { backgroundColor: GREEN, borderColor: GREEN }
                    : { borderColor: colors.border, backgroundColor: 'transparent' },
                ]}
              >
                {isChecked && (
                  <PlatformIcon name="check" size={10} color={onFill(look, ON_ACCENT)} strokeWidth={3} />
                )}
              </View>
              <PlatformIcon
                name={row.icon as any}
                size={15}
                color={isChecked ? GREEN : colors.textSecondary}
              />
              <Text
                style={[
                  styles.rowLabel,
                  { color: isChecked ? GREEN : colors.text },
                  isChecked && styles.rowLabelDone,
                ]}
              >
                {row.label}
              </Text>
            </View>

            {isPhoto && !isChecked && (
              <TouchableOpacity
                style={[styles.cameraBadge, { backgroundColor: `${colors.border}60` }]}
                onPress={handleTakePhoto}
                activeOpacity={0.7}
              >
                <PlatformIcon name="camera" size={12} color={colors.textSecondary} />
              </TouchableOpacity>
            )}

            {isPhoto && isChecked && todayChecklist.photoUri && (
              <View style={[styles.thumbWrap, { borderColor: withAlpha(GREEN, 0.18) }]}>
                <PlatformIcon name="image" size={12} color={GREEN} />
              </View>
            )}
          </TouchableOpacity>
        );
      })}
      {/* Photo viewer modal */}
      <Modal visible={viewingPhoto} animationType="fade" statusBarTranslucent>
        <SafeAreaView style={styles.photoModal}>
          <TouchableOpacity
            style={styles.photoCloseBtn}
            onPress={() => setViewingPhoto(false)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <PlatformIcon name="x" size={20} color={ON_ACCENT} />
          </TouchableOpacity>
          {todayChecklist.photoUri ? (
            <Image
              source={{ uri: todayChecklist.photoUri }}
              style={styles.photoFull}
              resizeMode="contain"
            />
          ) : null}
        </SafeAreaView>
      </Modal>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  allDoneCircle: {
    ...circle(22),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: TYPE_SIZE.subhead,
    ...FONT.bold,
  },
  counter: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.medium,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkCircle: {
    ...circle(20),
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    fontSize: TYPE_SIZE.small,
    ...FONT.medium,
  },
  rowLabelDone: {
    textDecorationLine: 'line-through',
    opacity: 0.7,
  },
  cameraBadge: {
    width: 28,
    height: 28,
    borderRadius: radius.meta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbWrap: {
    width: 28,
    height: 28,
    borderRadius: radius.meta,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoModal: {
    flex: 1,
    backgroundColor: BLACK,
    justifyContent: 'center',
  },
  photoCloseBtn: {
    position: 'absolute',
    top: 56,
    right: 20,
    zIndex: 10,
    ...circle(36),
    backgroundColor: white(0.15),
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoFull: {
    width: '100%',
    height: '100%',
  },
});
