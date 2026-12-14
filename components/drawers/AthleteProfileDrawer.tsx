import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Image, Platform, DeviceEventEmitter } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { CLOSE_DRAWERS_EVENT } from '@/components/drawers/BaseDrawer';
import Drawer from '@/components/ui/Drawer';
import { askChoice, notice } from '@/services/confirm';
import { drawerNative } from '@/theme/drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import BadgesDrawer from '@/components/drawers/BadgesDrawer';
import InsightsLinkRow from '@/components/insights/InsightsLinkRow';
import { useAdvent } from '@/components/AdventChallengeCard';
import AchievementModal, { type Achievement } from '@/components/drawers/AchievementModal';
import AwardRow, { toAchievement } from '@/components/insights/AwardRow';
import { PlatformIcon } from '@/components/PlatformIcon';
import AdventMedal from '@/components/advent/AdventMedal';
import ShareViewer from '@/components/share/ShareViewer';
import { medalShareText, medalSharePages, type ShareMedal } from '@/components/share/medalSharePages';
import PlanMedalArt from '@/components/medals/PlanMedalArt';
import { MEDAL_TIERS, useMedalStore, type MedalTier } from '@/services/adventChallenge';
import { tierLabel, usePlanMedalStore, type PlanMedal } from '@/services/planMedals';
import { showProGate, PRO_GOLD } from '@/services/proGate';
import { removeAvatarPhoto, saveAvatarPhoto } from '@/services/avatarPhoto';
import { computeAwards, type Award } from '@/services/awards';
import { useAwardDates } from '@/services/awardDates';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { withAlpha, WHITE, BLACK } from '@/theme/color';
import { iconSize, radius, space } from '@/theme/shape';
import { FONT, TYPE_SIZE, text } from '@/theme/type';

interface Props {
  visible: boolean;
  onClose: () => void;
  onOpenAboutMe: () => void;
  onOpenInsights: () => void;
  onOpenSettings: () => void;
}

const ACH_FILTERS: { key: 'all' | 'earned' | 'progress'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'earned', label: 'Earned' },
  { key: 'progress', label: 'In progress' },
];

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

  const [achOpen, setAchOpen] = useState(false);
  const [badgesOpen, setBadgesOpen] = useState(false);
  const [achFilter, setAchFilter] = useState<'all' | 'earned' | 'progress'>('all');
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(userName);
  const [selectedAchievement, setSelectedAchievement] = useState<Achievement | null>(null);
  const [achievementModalVisible, setAchievementModalVisible] = useState(false);
  const [sharePick, setSharePick] = useState<SharePick | null>(null);

  useEffect(() => {
    if (visible) {
      setNameInput(userName);
      setAchOpen(false);
      setBadgesOpen(false);
      setEditingName(false);
    }
  }, [visible, userName]);

  // The same list Insights > Awards shows.
  const awards = useMemo(() => computeAwards(workoutHistory, prHistory, weight), [workoutHistory, prHistory, weight]);

  // Most recent earned first (by the date each was first seen), then the closest to unlocking.
  const awardDates = useAwardDates((st) => st.dates);
  const noteAwards = useAwardDates((st) => st.note);
  const awardsLoaded = useAwardDates((st) => st.loaded);
  useEffect(() => {
    if (awardsLoaded) noteAwards(awards.all.filter((a) => a.earned).map((a) => a.id));
  }, [awards, awardsLoaded, noteAwards]);
  const badgeStrip = useMemo(() => {
    const earned = awards.all.filter((a) => a.earned)
      .sort((a, b) => (awardDates[b.id] ?? '').localeCompare(awardDates[a.id] ?? ''));
    const strip = earned.length > 0 ? earned : awards.closest;
    return strip.slice(0, 5);
  }, [awards, awardDates]);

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

  const medals = useMemo(() => {
    const plan = [...planMedals]
      .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
      .map((m) => ({ key: `plan-${m.planId}`, pick: { kind: 'plan', medal: m } as SharePick, label: tierLabel(m.tier), sub: m.planName }));
    const xmas = [...christmasMedals]
      .sort((a, b) => b.year - a.year || MEDAL_TIERS.findIndex((m) => m.tier === b.tier) - MEDAL_TIERS.findIndex((m) => m.tier === a.tier))
      .map((m) => ({ key: `adv-${m.year}-${m.tier}`, pick: { kind: 'advent', tier: m.tier, year: m.year } as SharePick, label: MEDAL_TIERS.find((t) => t.tier === m.tier)?.label ?? '', sub: `Advent ${m.year}` }));
    return [...plan, ...xmas];
  }, [planMedals, christmasMedals]);

  const adventNow = useAdvent();
  const stripMedals = medals.slice(0, 4);
  const nextTier: MedalTier = adventNow.totalMiles >= 75 ? 'gold' : adventNow.totalMiles >= 50 ? 'silver' : 'bronze';
  const challengeLabel = adventNow.phase === 'hidden' ? 'Earn medals from challenges and plans' : 'Christmas challenge';
  const challengeCaption = adventNow.phase === 'active' || adventNow.phase === 'finale'
    ? `${Math.round(adventNow.totalMiles)}/${nextTier === 'bronze' ? 50 : nextTier === 'silver' ? 75 : 100} mi`
    : 'Advent Run';

  const lockedRow = (gate: 'aboutMe' | 'insights') => (hasPro ? undefined : () => showProGate(gate, openPaywall));
  const crown = <PlatformIcon name="crown" size={iconSize.sm} color={PRO_GOLD} strokeWidth={2} />;

  // Tapping a medal opens its share viewer.
  const shareMedal: ShareMedal | null = !sharePick ? null : sharePick.kind === 'plan'
    ? { ...sharePick.medal, kind: 'plan' }
    : { kind: 'advent', tier: sharePick.tier, year: sharePick.year };

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        title="Athlete Profile"
        groupedBackground
        hasTextInput
        bleed
        resizable
        openFraction={0.85}
      >
        {shareMedal ? <ShareViewer visible onClose={() => setSharePick(null)} pages={medalSharePages(shareMedal)} fallbackText={medalShareText(shareMedal)} /> : null}
        <>
            {/* Identity: the photo fills the top square; name and plan sit on a fade at its foot. */}
            <View style={[styles.hero, { backgroundColor: colors.card }]}>
            <Pressable onPress={handlePhotoPress} accessibilityRole="button" accessibilityLabel="Change profile photo" testID="profile-avatar-picker" style={StyleSheet.absoluteFill}>
              {userPhotoUri ? (
                <Image source={{ uri: userPhotoUri }} style={styles.heroImage} />
              ) : (
                <LinearGradient colors={[withAlpha(accent, 0.55), withAlpha(accent, 0.12)]} style={styles.heroImage}>
                  <Text style={styles.heroInitial}>{(userName || '?').trim().charAt(0).toUpperCase()}</Text>
                </LinearGradient>
              )}
              <LinearGradient
                colors={[withAlpha(BLACK, 0), withAlpha(BLACK, 0.72)]}
                style={styles.heroFade}
                pointerEvents="none"
              />
              <View style={styles.heroBadge} pointerEvents="none">
                <PlatformIcon name="camera" size={14} color={WHITE} />
                <Text style={styles.heroBadgeText}>{userPhotoUri ? 'Edit' : 'Add photo'}</Text>
              </View>
            </Pressable>
            <View style={styles.heroText} pointerEvents="box-none">
              {editingName ? (
                <View style={styles.nameEdit}>
                  <TextInput
                    value={nameInput}
                    onChangeText={setNameInput}
                    autoFocus
                    onSubmitEditing={handleSaveName}
                    returnKeyType="done"
                    style={[styles.nameInput, { color: WHITE, borderBottomColor: WHITE }]}
                    selectionColor={WHITE}
                    testID="profile-name-input"
                  />
                  <Pressable onPress={handleSaveName} hitSlop={10} accessibilityRole="button">
                    <Text style={[styles.nameDone, { color: WHITE }]}>Done</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setEditingName(true)} accessibilityRole="button" accessibilityLabel="Edit name" testID="profile-name-edit">
                  <Text style={[styles.heroName]} numberOfLines={1}>{userName}</Text>
                </Pressable>
              )}
              <Pressable onPress={() => showProGate('subscription', openPaywall)} hitSlop={8} accessibilityRole="button" testID="profile-member-badge" style={styles.plan}>
                <PlatformIcon name={hasPro ? 'sparkles' : 'crown'} size={13} color={WHITE} />
                <Text style={styles.heroPlan}>
                  {hasPro ? 'Zeal Pro' : 'Zeal Core'}
                  {!hasPro ? '  ·  Upgrade' : ''}
                </Text>
              </Pressable>
            </View>
            </View>

            <View style={styles.body}>
            {/* Menu */}
            <GroupedSection>
              <ListRow label="About Me" icon="person-standing" chevron={hasPro} trailing={hasPro ? undefined : crown} onPress={hasPro ? onOpenAboutMe : lockedRow('aboutMe')} testID="profile-about-me" />
              <ListRow label="My Fitness Insights" icon="bar-chart-3" chevron={hasPro} trailing={hasPro ? undefined : crown} onPress={hasPro ? onOpenInsights : lockedRow('insights')} testID="profile-insights" />
              <ListRow label="Settings" icon="settings" chevron onPress={onOpenSettings} testID="profile-settings-btn" />
            </GroupedSection>

            {/* Badges: a card like every other section; tap for the full Badges drawer */}
            <GroupedSection title="Badges">
              <Pressable
                onPress={() => setBadgesOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Badges"
                testID="profile-badges"
                style={styles.badgesBlock}
              >
                <View style={styles.badgeStrip}>
                  {stripMedals.map((m) => (
                    <View key={m.key} style={styles.badgeItem}>
                      {m.pick.kind === 'plan'
                        ? <PlanMedalArt tier={m.pick.medal.tier} mode={m.pick.medal.mode} size={48} />
                        : <AdventMedal tier={m.pick.tier} size={48} />}
                    </View>
                  ))}
                  {stripMedals.length < 4 && adventNow.phase !== 'hidden' ? (
                    <View style={styles.badgeItem}>
                      <AdventMedal tier={nextTier} size={48} locked />
                      <Text style={[styles.badgeCaption, { color: colors.text }]} numberOfLines={1}>Advent Run</Text>
                      {challengeCaption !== 'Advent Run' ? (
                        <Text style={[styles.badgeCaption, { color: colors.textSecondary }]} numberOfLines={1}>{challengeCaption}</Text>
                      ) : null}
                    </View>
                  ) : null}
                  {stripMedals.length === 0 && adventNow.phase === 'hidden' ? (
                    <>
                      <View style={styles.badgeItem}><AdventMedal tier="bronze" size={48} locked /></View>
                      <View style={styles.badgeItem}><PlanMedalArt tier="bronze" mode="strength" size={48} locked /></View>
                    </>
                  ) : null}
                </View>
                <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} strokeWidth={2.6} />
              </Pressable>
            </GroupedSection>

            <GroupedSection>
              <ListRow
                label="Milestones and Achievements"
                icon="trophy"
                chevron
                testID="profile-milestones"
                onPress={() => (hasPro ? setAchOpen(true) : showProGate('achievements', openPaywall))}
              />
              <InsightsLinkRow tab="awards" label="See awards in Insights" />
            </GroupedSection>

            </View>
        </>
      </Drawer>

      <BadgesDrawer
        visible={badgesOpen && visible}
        onClose={() => setBadgesOpen(false)}
        onSharePlan={(medal) => setSharePick({ kind: 'plan', medal })}
        onShareAdvent={(tier, year) => setSharePick({ kind: 'advent', tier, year })}
        onOpenMilestones={() => (hasPro ? setAchOpen(true) : showProGate('achievements', openPaywall))}
      />

      <Drawer
        visible={achOpen && visible}
        onClose={() => setAchOpen(false)}
        title="Achievements"
        headerExtra={<InsightsSegments items={ACH_FILTERS} value={achFilter} onChange={setAchFilter} testIDPrefix="ach-filter" />}
        scrollResetKey={achFilter}
        groupedBackground
        resizable
        openFraction={0.85}
      >
        {awards.groups.map((g) => {
          const items = g.items.filter((a) => achFilter === 'all' || (achFilter === 'earned' ? a.earned : !a.earned));
          if (items.length === 0) return null;
          return (
            <GroupedSection key={g.key} title={g.label}>
              {items.map((a) => (
                <AwardRow key={a.id} item={a} onPress={() => openAchievement(a)} testID={`achievement-${a.id}`} />
              ))}
            </GroupedSection>
          );
        })}
      </Drawer>

      <AchievementModal visible={achievementModalVisible} achievement={selectedAchievement} onClose={() => setAchievementModalVisible(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', aspectRatio: 1.25, overflow: 'hidden', marginBottom: space[5] },
  heroImage: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  heroInitial: { fontSize: TYPE_SIZE.display, ...FONT.bold, color: WHITE, opacity: 0.85 },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%' },
  heroBadge: { position: 'absolute', top: space[3], right: space[3], flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[3], height: 30, borderRadius: radius.pill, backgroundColor: withAlpha(BLACK, 0.35) },
  heroBadgeText: { ...text.footnote, ...FONT.semibold, color: WHITE },
  heroText: { position: 'absolute', left: drawerNative.gutter, right: drawerNative.gutter, bottom: space[4], gap: space[1] },
  heroName: { ...text.title, color: WHITE, maxWidth: 320 },
  heroPlan: { ...text.subhead, ...FONT.medium, color: WHITE },
  body: { paddingHorizontal: drawerNative.gutter, paddingBottom: drawerNative.contentBottom },
  photoAction: { ...text.subhead, ...FONT.medium, marginTop: space[2] },
  name: { ...text.title, marginTop: space[3], textAlign: 'center', maxWidth: 320 },
  nameEdit: { marginTop: space[3], alignItems: 'center', gap: space[2] },
  nameInput: { ...text.title, minWidth: 180, textAlign: 'center', paddingVertical: 2, borderBottomWidth: 1.5 },
  nameDone: { ...text.subhead, ...FONT.semibold },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  planText: { ...text.subhead, ...FONT.medium },
  rowLabel: { ...text.body },
  achSummary: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4], gap: space[3] },
  badgesBlock: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4], gap: space[3] },
  badgesTitle: { ...text.footnote, ...FONT.semibold },
  achTop: { flexDirection: 'row', alignItems: 'center' },
  achPreview: { flexDirection: 'row', justifyContent: 'space-between' },
  badgeStrip: { flex: 1, flexDirection: 'row', gap: space[3], alignItems: 'flex-start' },
  badgeItem: { alignItems: 'center', width: 76 },
  badgeCaption: { ...text.caption, marginTop: 2 },
  shelf: { paddingHorizontal: space[3], paddingVertical: space[4], gap: space[1] },
  medal: { width: 92, alignItems: 'center' },
  medalLabel: { ...text.footnote, ...FONT.semibold, marginTop: space[1] },
  medalSub: { ...text.caption, marginTop: 1, maxWidth: 86, textAlign: 'center' },
});
