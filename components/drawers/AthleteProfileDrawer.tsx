import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  Image,
  Platform,
  ScrollView,
  DeviceEventEmitter,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CLOSE_DRAWERS_EVENT } from '@/components/drawers/BaseDrawer';
import Drawer from '@/components/ui/Drawer';
import { askChoice, notice } from '@/services/confirm';
import { drawerNative } from '@/theme/drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import AchievementModal, { type Achievement } from '@/components/drawers/AchievementModal';
import AwardRow, { AwardRing, toAchievement } from '@/components/insights/AwardRow';
import { PlatformIcon } from '@/components/PlatformIcon';
import AdventMedal from '@/components/advent/AdventMedal';
import PlanMedalArt from '@/components/medals/PlanMedalArt';
import MedalShareCard from '@/components/medals/MedalShareCard';
import { ADVENT_SHARE, PLAN_SHARE_GRADIENTS } from '@/components/medals/shareStyles';
import { captureAndShareCard } from '@/services/medalShare';
import { MEDAL_TIERS, useMedalStore, type MedalTier } from '@/services/adventChallenge';
import { tierLabel, usePlanMedalStore, type PlanMedal } from '@/services/planMedals';
import { showProGate, PRO_GOLD } from '@/services/proGate';
import { removeAvatarPhoto, saveAvatarPhoto } from '@/services/avatarPhoto';
import { computeAwards, type Award } from '@/services/awards';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { withAlpha } from '@/theme/color';
import { circle, iconSize, space, TOUCH_MIN } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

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

export default function AthleteProfileDrawer({ visible, onClose, onOpenAboutMe, onOpenInsights, onOpenSettings }: Props) {
  const { colors, accent } = useZealTheme();
  const { userName, setUserName, userPhotoUri, setUserPhotoUri, saveState, weight } = useAppContext();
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

  // The same list Insights > Awards shows.
  const awards = useMemo(() => computeAwards(workoutHistory, prHistory, weight), [workoutHistory, prHistory, weight]);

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
    askChoice(
      'Profile photo',
      undefined,
      [
        { label: 'Choose new photo', onPress: () => void pickPhoto() },
        { label: 'Remove photo', destructive: true, onPress: removePhoto },
      ],
      () => {},
    );
  };

  const openAchievement = (a: Award) => {
    if (!hasPro) { showProGate('achievements', openPaywall); return; }
    setSelectedAchievement(toAchievement(a));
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
  const crown = <PlatformIcon name="crown" size={iconSize.sm} color={PRO_GOLD} strokeWidth={2} />;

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
          gradient={ADVENT_SHARE.gradient}
          glow={ADVENT_SHARE.glow}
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
                style={({ pressed }) => [styles.achSummary, pressed && { backgroundColor: withAlpha(colors.border, 0.33) }]}
              >
                <View style={styles.achTop}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>{hasPro ? `${awards.earned} of ${awards.total} earned` : 'Achievements and milestones'}</Text>
                  <View style={{ flex: 1 }} />
                  {hasPro ? <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} strokeWidth={2.6} /> : crown}
                </View>
                <View style={[styles.achPreview, !hasPro && { opacity: 0.4 }]}>
                  {awards.closest.slice(0, 5).map((a) => (
                    <AwardRing key={a.id} item={a} size={TOUCH_MIN} />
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
          awards.groups.map((g) => (
            <GroupedSection key={g.key} title={g.label}>
              {g.items.map((a) => (
                <AwardRow key={a.id} item={a} onPress={() => openAchievement(a)} testID={`achievement-${a.id}`} />
              ))}
            </GroupedSection>
          ))
        )}
      </Drawer>

      <AchievementModal visible={achievementModalVisible} achievement={selectedAchievement} onClose={() => setAchievementModalVisible(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -2000, top: 0 },
  identity: { alignItems: 'center', paddingTop: space[1], paddingBottom: space[6] },
  avatar: { ...circle(92), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { ...circle(92) },
  photoAction: { ...text.subhead, ...FONT.medium, marginTop: space[2] },
  name: { ...text.title, marginTop: space[3], textAlign: 'center', maxWidth: 320 },
  nameEdit: { marginTop: space[3], alignItems: 'center', gap: space[2] },
  nameInput: { ...text.title, minWidth: 180, textAlign: 'center', paddingVertical: 2, borderBottomWidth: 1.5 },
  nameDone: { ...text.subhead, ...FONT.semibold },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[2] },
  planText: { ...text.subhead, ...FONT.medium },
  rowLabel: { ...text.body },
  achSummary: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4], gap: space[3] },
  achTop: { flexDirection: 'row', alignItems: 'center' },
  achPreview: { flexDirection: 'row', justifyContent: 'space-between' },
  shelf: { paddingHorizontal: space[3], paddingVertical: space[4], gap: space[1] },
  medal: { width: 92, alignItems: 'center' },
  medalLabel: { ...text.footnote, ...FONT.semibold, marginTop: space[1] },
  medalSub: { ...text.caption, marginTop: 1, maxWidth: 86, textAlign: 'center' },
});
