import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  Image,
  Platform,
  ActionSheetIOS,
  Alert,
  ScrollView,
  DeviceEventEmitter,
} from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import { CLOSE_DRAWERS_EVENT } from '@/components/drawers/BaseDrawer';
import Drawer from '@/components/ui/Drawer';
import { notice } from '@/services/confirm';
import { drawerNative } from '@/theme/drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import AchievementModal, { Achievement, getAchievementIcon } from '@/components/drawers/AchievementModal';
import { PlatformIcon } from '@/components/PlatformIcon';
import AdventMedal from '@/components/advent/AdventMedal';
import PlanMedalArt from '@/components/medals/PlanMedalArt';
import MedalShareCard from '@/components/medals/MedalShareCard';
import { PLAN_SHARE_GRADIENTS } from '@/components/medals/shareStyles';
import { captureAndShareCard } from '@/services/medalShare';
import { MEDAL_TIERS, useMedalStore, type MedalTier } from '@/services/adventChallenge';
import { tierLabel, usePlanMedalStore, type PlanMedal } from '@/services/planMedals';
import { showProGate, PRO_GOLD } from '@/services/proGate';
import { removeAvatarPhoto, saveAvatarPhoto } from '@/services/avatarPhoto';
import { MILESTONES, computeMilestoneProgress, calcCurrentStreak } from '@/services/milestonesData';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { FONT, IOS_TEXT } from '@/constants/typography';

interface Props {
  visible: boolean;
  onClose: () => void;
  onOpenAboutMe: () => void;
  onOpenInsights: () => void;
  onOpenSettings: () => void;
}

type SharePick =
  | { kind: 'plan'; medal: PlanMedal }
  | { kind: 'advent'; tier: MedalTier; year: number };

function AchievementBadge({ icon, done, progress, size = 44 }: { icon: string; done: boolean; progress: number; size?: number }) {
  const { colors, accent } = useZealTheme();
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <SvgCircle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.border} strokeWidth={2.5} />
        <SvgCircle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={done ? accent : `${accent}66`} strokeWidth={2.5} strokeLinecap="round"
          strokeDasharray={`${c * Math.min(1, Math.max(0, progress))} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {getAchievementIcon(icon, done ? accent : colors.textMuted, size * 0.36)}
        </View>
      </View>
    </View>
  );
}

export default function AthleteProfileDrawer({ visible, onClose, onOpenAboutMe, onOpenInsights, onOpenSettings }: Props) {
  const { colors, accent } = useZealTheme();
  const { userName, setUserName, userPhotoUri, setUserPhotoUri, saveState } = useAppContext();
  const christmasMedals = useMedalStore((st) => st.medals);
  const planMedals = usePlanMedalStore((st) => st.medals);
  const { hasPro, openPaywall } = useSubscription();
  const { workoutHistory, prHistory } = useWorkoutTracking();

  // Leaving the app's main screens (sign in / sign out from Settings) closes this sheet too.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(CLOSE_DRAWERS_EVENT, onClose);
    return () => sub.remove();
  }, [onClose]);

  const [view, setView] = useState<'main' | 'achievements'>('main');
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(userName);
  const [selectedAchievement, setSelectedAchievement] = useState<Achievement | null>(null);
  const [achievementModalVisible, setAchievementModalVisible] = useState(false);
  const [sharePick, setSharePick] = useState<SharePick | null>(null);
  const cardRef = useRef<View>(null);

  useEffect(() => {
    if (visible) {
      setNameInput(userName);
      setView('main');
      setEditingName(false);
    }
  }, [visible, userName]);

  const milestones = useMemo(() => {
    const streak = calcCurrentStreak(workoutHistory.map((l) => l.date));
    const all = computeMilestoneProgress(workoutHistory.length, prHistory.length, streak);
    return [...all].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? -1 : 1;
      return b.current / b.target - a.current / a.target;
    });
  }, [workoutHistory, prHistory]);
  const doneCount = milestones.filter((m) => m.completed).length;

  // saveState() writes the values of the render it was made in, so save after the
  // new name or photo has rendered rather than right after setting it.
  const savePending = useRef(false);
  useEffect(() => {
    if (!savePending.current) return;
    savePending.current = false;
    saveState();
  }, [userName, userPhotoUri, saveState]);

  const handleSaveName = () => {
    if (nameInput.trim()) {
      savePending.current = true;
      setUserName(nameInput.trim());
    }
    setEditingName(false);
  };

  const pickPhoto = async () => {
    if (Platform.OS === 'web') {
      void notice('Photo Upload', 'Photo upload is not supported on web preview.');
      return;
    }
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      void notice('Permission required', 'Please allow photo access to set a profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!result.canceled && result.assets[0]) {
      const uri = await saveAvatarPhoto(result.assets[0].uri);
      savePending.current = true;
      setUserPhotoUri(uri);
    }
  };

  const removePhoto = () => {
    savePending.current = true;
    setUserPhotoUri(null);
    removeAvatarPhoto();
  };

  // With a photo already set, ask whether to change it or take it off.
  const handlePhotoPress = () => {
    if (!userPhotoUri) { void pickPhoto(); return; }
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Choose new photo', 'Remove photo', 'Cancel'], destructiveButtonIndex: 1, cancelButtonIndex: 2 },
        (i) => {
          if (i === 0) void pickPhoto();
          else if (i === 1) removePhoto();
        },
      );
    } else {
      Alert.alert('Profile photo', undefined, [
        { text: 'Choose new photo', onPress: () => void pickPhoto() },
        { text: 'Remove photo', style: 'destructive', onPress: removePhoto },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  };

  const openAchievement = (m: (typeof milestones)[number]) => {
    if (!hasPro) { showProGate('achievements', openPaywall); return; }
    setSelectedAchievement({ id: m.id, iconName: m.icon, label: m.name, description: m.description, unlocked: m.completed, current: m.current, target: m.target });
    setAchievementModalVisible(true);
  };

  // Tapping a medal shares its poster: render the card off-screen, then capture it.
  useEffect(() => {
    if (!sharePick) return;
    const t = setTimeout(() => {
      captureAndShareCard(cardRef, `zeal-medal-${Date.now()}.png`, 'Share your medal').finally(() => setSharePick(null));
    }, 350);
    return () => clearTimeout(t);
  }, [sharePick]);

  const medals = useMemo(() => {
    const plan = [...planMedals]
      .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
      .map((m) => ({ key: `plan-${m.planId}`, pick: { kind: 'plan', medal: m } as SharePick, label: tierLabel(m.tier), sub: m.planName }));
    const xmas = [...christmasMedals]
      .sort((a, b) => b.year - a.year || MEDAL_TIERS.findIndex((m) => m.tier === b.tier) - MEDAL_TIERS.findIndex((m) => m.tier === a.tier))
      .map((m) => ({ key: `adv-${m.year}-${m.tier}`, pick: { kind: 'advent', tier: m.tier, year: m.year } as SharePick, label: MEDAL_TIERS.find((t) => t.tier === m.tier)?.label ?? '', sub: `Advent ${m.year}` }));
    return [...plan, ...xmas];
  }, [planMedals, christmasMedals]);

  const lockedRow = (gate: 'aboutMe' | 'insights') => (hasPro ? undefined : () => showProGate(gate, openPaywall));
  const crown = <PlatformIcon name="crown" size={14} color={PRO_GOLD} strokeWidth={2} />;

  // The off-screen poster for the medal being shared.
  const poster = sharePick ? (
    <View style={styles.offscreen} pointerEvents="none">
      {sharePick.kind === 'plan' ? (
        <MedalShareCard
          ref={cardRef}
          art={<PlanMedalArt tier={sharePick.medal.tier} mode={sharePick.medal.mode} size={170} />}
          gradient={PLAN_SHARE_GRADIENTS[sharePick.medal.tier].gradient}
          glow={PLAN_SHARE_GRADIENTS[sharePick.medal.tier].glow}
          eyebrow="PLAN FINISHED"
          title={`${tierLabel(sharePick.medal.tier)} Medal`}
          name={sharePick.medal.planName}
          stat={`${sharePick.medal.daysDone} of ${sharePick.medal.daysTotal} days · ${sharePick.medal.pct}%`}
        />
      ) : (
        <MedalShareCard
          ref={cardRef}
          art={<AdventMedal tier={sharePick.tier} size={170} />}
          gradient={['#5a0f16', '#1d3a2a', '#0a1a12']}
          glow="#ffd54a"
          eyebrow={`ADVENT RUN ${sharePick.year}`}
          title={`${MEDAL_TIERS.find((t) => t.tier === sharePick.tier)?.label ?? ''} Medal`}
          name="Christmas run challenge"
          stat={`Advent ${sharePick.year}`}
        />
      )}
    </View>
  ) : null;

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        title={view === 'main' ? 'Athlete Profile' : 'Achievements'}
        onBack={view === 'main' ? undefined : () => setView('main')}
        scrollResetKey={view}
        groupedBackground
        hasTextInput
      >
        {poster}
        {view === 'main' ? (
          <>
            {/* Identity: photo, name, plan */}
            <View style={styles.identity}>
              <Pressable onPress={handlePhotoPress} accessibilityRole="button" accessibilityLabel="Change profile photo" testID="profile-avatar-picker" style={[styles.avatar, { backgroundColor: colors.card }]}>
                {userPhotoUri ? (
                  <Image source={{ uri: userPhotoUri }} style={styles.avatarImage} />
                ) : (
                  <PlatformIcon name="camera" size={30} color={colors.textSecondary} />
                )}
              </Pressable>
              <Pressable onPress={handlePhotoPress} hitSlop={8} accessibilityRole="button" testID="profile-photo-edit">
                <Text style={[styles.photoAction, { color: accent }]}>{userPhotoUri ? 'Edit photo' : 'Add photo'}</Text>
              </Pressable>

              {editingName ? (
                <View style={styles.nameEdit}>
                  <TextInput
                    value={nameInput}
                    onChangeText={setNameInput}
                    autoFocus
                    onSubmitEditing={handleSaveName}
                    returnKeyType="done"
                    style={[styles.nameInput, { color: colors.text, borderBottomColor: accent }]}
                    selectionColor={accent}
                    testID="profile-name-input"
                  />
                  <Pressable onPress={handleSaveName} hitSlop={10} accessibilityRole="button">
                    <Text style={[styles.nameDone, { color: accent }]}>Done</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setEditingName(true)} accessibilityRole="button" accessibilityLabel="Edit name" testID="profile-name-edit">
                  <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{userName}</Text>
                </Pressable>
              )}

              <Pressable onPress={() => showProGate('subscription', openPaywall)} hitSlop={8} accessibilityRole="button" testID="profile-member-badge" style={styles.plan}>
                <PlatformIcon name={hasPro ? 'sparkles' : 'crown'} size={13} color={accent} />
                <Text style={[styles.planText, { color: hasPro ? accent : colors.textSecondary }]}>
                  {hasPro ? 'Zeal Pro' : 'Zeal Core'}
                  {!hasPro ? <Text style={{ color: accent }}>  ·  Upgrade</Text> : null}
                </Text>
              </Pressable>
            </View>

            {/* Menu */}
            <GroupedSection>
              <ListRow label="About Me" icon="person-standing" chevron={hasPro} trailing={hasPro ? undefined : crown} onPress={hasPro ? onOpenAboutMe : lockedRow('aboutMe')} testID="profile-about-me" />
              <ListRow label="My Fitness Insights" icon="bar-chart-3" chevron={hasPro} trailing={hasPro ? undefined : crown} onPress={hasPro ? onOpenInsights : lockedRow('insights')} testID="profile-insights" />
              <ListRow label="Settings" icon="settings" chevron onPress={onOpenSettings} testID="profile-settings-btn" />
            </GroupedSection>

            {/* Achievements: a summary with a preview; tap for the full list */}
            <GroupedSection title="Achievements">
              <Pressable
                onPress={() => (hasPro ? setView('achievements') : showProGate('achievements', openPaywall))}
                accessibilityRole="button"
                testID="profile-achievements"
                style={({ pressed }) => [styles.achSummary, pressed && { backgroundColor: `${colors.border}55` }]}
              >
                <View style={styles.achTop}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>{hasPro ? `${doneCount} of ${milestones.length} earned` : 'Achievements and milestones'}</Text>
                  <View style={{ flex: 1 }} />
                  {hasPro ? <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} strokeWidth={2.6} /> : crown}
                </View>
                <View style={[styles.achPreview, !hasPro && { opacity: 0.4 }]}>
                  {milestones.slice(0, 5).map((m) => (
                    <AchievementBadge key={m.id} icon={m.icon} done={m.completed} progress={m.target > 0 ? m.current / m.target : 0} size={44} />
                  ))}
                </View>
              </Pressable>
            </GroupedSection>

            {/* Medals: plan and Christmas together, one swipeable shelf; tap to share */}
            {medals.length > 0 ? (
              <GroupedSection title="Medals" footer="Tap a medal to share it.">
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf} testID="plan-medal-shelf">
                  {medals.map((m) => (
                    <Pressable key={m.key} onPress={() => setSharePick(m.pick)} accessibilityRole="button" accessibilityLabel={`Share ${m.label} medal, ${m.sub}`} style={styles.medal}>
                      {m.pick.kind === 'plan'
                        ? <PlanMedalArt tier={m.pick.medal.tier} mode={m.pick.medal.mode} size={56} />
                        : <AdventMedal tier={m.pick.tier} size={56} />}
                      <Text style={[styles.medalLabel, { color: colors.text }]} numberOfLines={1}>{m.label}</Text>
                      <Text style={[styles.medalSub, { color: colors.textSecondary }]} numberOfLines={1}>{m.sub}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </GroupedSection>
            ) : null}
          </>
        ) : (
            <GroupedSection footer="Tap one to see what it takes.">
              {milestones.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => openAchievement(m)}
                  accessibilityRole="button"
                  testID={`achievement-${m.id}`}
                  style={({ pressed }) => [styles.achRow, pressed && { backgroundColor: `${colors.border}55` }]}
                >
                  <AchievementBadge icon={m.icon} done={m.completed} progress={m.target > 0 ? m.current / m.target : 0} size={40} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.rowLabel, { color: colors.text }]} numberOfLines={1}>{m.name}</Text>
                    <Text style={[styles.rowSub, { color: colors.textSecondary }]} numberOfLines={1}>{m.description}</Text>
                  </View>
                  {m.completed
                    ? <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} />
                    : <Text style={[styles.rowSub, { color: colors.textSecondary }]}>{m.current}/{m.target}</Text>}
                </Pressable>
              ))}
            </GroupedSection>
        )}
      </Drawer>

      <AchievementModal visible={achievementModalVisible} achievement={selectedAchievement} onClose={() => setAchievementModalVisible(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -2000, top: 0 },
  identity: { alignItems: 'center', paddingTop: 4, paddingBottom: 24 },
  avatar: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 92, height: 92 },
  photoAction: { ...IOS_TEXT.subheadline, ...FONT.medium, marginTop: 8 },
  name: { ...IOS_TEXT.title2, ...FONT.bold, marginTop: 12, textAlign: 'center', maxWidth: 320 },
  nameEdit: { marginTop: 12, alignItems: 'center', gap: 6 },
  nameInput: { ...IOS_TEXT.title2, ...FONT.bold, minWidth: 180, textAlign: 'center', paddingVertical: 2, borderBottomWidth: 1.5 },
  nameDone: { ...IOS_TEXT.subheadline, ...FONT.semibold },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  planText: { ...IOS_TEXT.subheadline, ...FONT.medium },
  rowLabel: { ...IOS_TEXT.body, ...FONT.regular },
  rowSub: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 1 },
  achSummary: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: 14, gap: 12 },
  achTop: { flexDirection: 'row', alignItems: 'center' },
  achPreview: { flexDirection: 'row', justifyContent: 'space-between' },
  achRow: { minHeight: 58, paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: 9, flexDirection: 'row', alignItems: 'center' },
  shelf: { paddingHorizontal: 12, paddingVertical: 14, gap: 4 },
  medal: { width: 92, alignItems: 'center' },
  medalLabel: { ...IOS_TEXT.footnote, ...FONT.semibold, marginTop: 4 },
  medalSub: { ...IOS_TEXT.caption1, ...FONT.regular, marginTop: 1, maxWidth: 86, textAlign: 'center' },
});
