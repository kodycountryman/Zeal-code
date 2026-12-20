import AthleteProfile from '@/components/community/AthleteProfile';
import { useCommunityPreview } from '@/services/communityPreview';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Image, Platform, DeviceEventEmitter, TouchableOpacity, useWindowDimensions, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { CLOSE_DRAWERS_EVENT } from '@/components/drawers/BaseDrawer';
import Drawer from '@/components/ui/Drawer';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import Blur from '@/components/ui/Blur';
import { askChoice, notice } from '@/services/confirm';
import { drawerNative } from '@/theme/drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import BadgesDrawer from '@/components/drawers/BadgesDrawer';
import MountWhenOpened from '@/components/MountWhenOpened';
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
import { useSyncHealthNow } from '@/components/HealthAutoSync';
import { useHealthSyncStatus } from '@/services/healthSync';
import { withAlpha, WHITE } from '@/theme/color';
import { iconSize, radius, space } from '@/theme/shape';
import { FONT, TYPE_SIZE, text } from '@/theme/type';

interface Props {
  visible: boolean;
  onClose: () => void;
  onOpenAboutMe: () => void;
  onOpenInsights: () => void;
  onOpenSettings: () => void;
}

/** The page overlaps the photo's bottom by this much; LIP_BAND of it shows as the glass band (same as the exercise drawer). */
const LIP_OVERLAP = 44;
const LIP_BAND = 7;

const ACH_FILTERS: { key: 'all' | 'earned' | 'progress'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'earned', label: 'Earned' },
  { key: 'progress', label: 'In progress' },
];

type SharePick =
  | { kind: 'plan'; medal: PlanMedal }
  | { kind: 'advent'; tier: MedalTier; year: number };

export default function AthleteProfileDrawer({ visible, onClose, onOpenAboutMe, onOpenInsights, onOpenSettings }: Props) {
  const preview = useCommunityPreview();
  const [friendView, setFriendView] = useState(false);
  const [account, setAccount] = useState(false);
  const social = preview && !account;
  useEffect(() => {
    if (!visible || !preview) {
      setAccount(false);
      setFriendView(false);
    }
  }, [visible, preview]);
  const { colors, accent, isDark } = useZealTheme();
  const { width } = useWindowDimensions();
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

  // Quick Apple Health / Health Connect sync. Connecting and disconnecting stay in Settings.
  const healthName = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';
  const { healthConnected } = useAppContext();
  const syncHealthNow = useSyncHealthNow();
  const healthSyncing = useHealthSyncStatus((s) => s.syncing);
  const healthLastSyncAt = useHealthSyncStatus((s) => s.lastSyncAt);
  const [syncingHere, setSyncingHere] = useState(false);
  const syncBusy = syncingHere || healthSyncing;
  const healthSubtitle = !healthConnected
    ? 'Not connected. Set it up in Settings.'
    : healthLastSyncAt ? `Last synced ${syncAgo(healthLastSyncAt)}` : 'Not synced yet';
  const onSyncHealth = useCallback(async () => {
    if (!hasPro) { showProGate('healthSync', openPaywall); return; }
    if (!healthConnected) { onOpenSettings(); return; }
    if (syncBusy) return;
    setSyncingHere(true);
    try {
      const added = await syncHealthNow();
      void notice(
        added > 0 ? 'Synced' : 'Up to date',
        added > 0
          ? `Added ${added} new ${added === 1 ? 'workout' : 'workouts'} from ${healthName}.`
          : 'No new workouts found. Anything Zeal already has is skipped.',
      );
    } catch {
      void notice('Could not sync', `${healthName} didn't respond. Try again in a moment.`);
    } finally {
      setSyncingHere(false);
    }
  }, [hasPro, openPaywall, healthConnected, onOpenSettings, syncBusy, syncHealthNow, healthName]);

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
        title={social ? (friendView ? 'Friend preview' : 'Athlete profile') : ''}
        onBack={preview && account ? () => setAccount(false) : undefined}
        scrollResetKey={social ? 'profile' : 'account'}
        rightContent={social && friendView ? null : social ? (
          <DrawerHeaderButton symbol="gearshape" onPress={onOpenSettings} testID="athlete-settings">
            <TouchableOpacity onPress={onOpenSettings} hitSlop={8} style={styles.fallbackBtn} accessibilityLabel="Settings">
              <PlatformIcon name="settings" size={18} color={colors.text} />
            </TouchableOpacity>
          </DrawerHeaderButton>
        ) :
          <DrawerHeaderButton symbol="camera" onPress={handlePhotoPress} testID="profile-photo-button">
            <TouchableOpacity onPress={handlePhotoPress} hitSlop={8} style={styles.fallbackBtn} accessibilityLabel={userPhotoUri ? 'Change profile photo' : 'Add profile photo'}>
              <PlatformIcon name="camera" size={16} color={colors.textSecondary} />
            </TouchableOpacity>
          </DrawerHeaderButton>
        }
        groupedBackground
        hasTextInput
        bleed={!social}
        overlayHeader={!social}
        overlayFadeAfter={width - LIP_OVERLAP}
        expand={social}
        resizable={!social}
        openFraction={social ? undefined : 0.85}
      >
        {shareMedal ? <ShareViewer visible onClose={() => setSharePick(null)} pages={medalSharePages(shareMedal)} fallbackText={medalShareText(shareMedal)} /> : null}
        {social ? (visible && <AthleteProfile
          preview={friendView} setPreview={setFriendView}
          awards={badgeStrip} onAward={openAchievement} onPhoto={handlePhotoPress}
          onMore={() => setAccount(true)} name={nameInput} onName={setNameInput} onSave={handleSaveName}
          onAwards={() => hasPro ? setAchOpen(true) : showProGate('achievements', openPaywall)}
        />) : <>
            {/* ── Photo: edge to edge from the sheet's top, square; the initial on an accent wash until one is set ── */}
            <Pressable
              onPress={handlePhotoPress}
              accessibilityRole="button"
              accessibilityLabel={userPhotoUri ? 'Change profile photo' : 'Add profile photo'}
              testID="profile-avatar-picker"
              style={{ width, height: width, backgroundColor: colors.card }}
            >
              {userPhotoUri ? (
                <Image source={{ uri: userPhotoUri }} style={styles.heroImage} />
              ) : (
                <LinearGradient colors={[withAlpha(accent, 0.55), withAlpha(accent, 0.12)]} style={styles.heroImage}>
                  <Text style={styles.heroInitial}>{(userName || '?').trim().charAt(0).toUpperCase()}</Text>
                </LinearGradient>
              )}
            </Pressable>

            {/* ── The page slides up over the photo's bottom, its rounded top finished by a thin glass band ── */}
            <View style={styles.lipWrap}>
            <Blur intensity={40} tint={isDark ? 'dark' : 'light'} style={[styles.lip, { backgroundColor: withAlpha(WHITE, 0.16), borderTopColor: withAlpha(WHITE, 0.7) }]} />
            <View style={[styles.panel, { backgroundColor: colors.background }]}>

            {/* ── Name (tap to edit) and plan ── */}
            <View style={styles.titleBlock}>
              {editingName ? (
                <View style={styles.nameEdit}>
                  <TextInput
                    value={nameInput}
                    onChangeText={setNameInput}
                    autoFocus
                    onSubmitEditing={handleSaveName}
                    returnKeyType="done"
                    style={[styles.nameInput, { color: colors.text, borderBottomColor: colors.textMuted }]}
                    selectionColor={accent}
                    testID="profile-name-input"
                  />
                  <Pressable onPress={handleSaveName} hitSlop={10} accessibilityRole="button">
                    <Text style={[styles.nameDone, { color: accent }]}>Done</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setEditingName(true)} accessibilityRole="button" accessibilityLabel="Edit name" testID="profile-name-edit">
                  <Text style={[styles.heroName, { color: colors.text }]} numberOfLines={2}>{userName}</Text>
                </Pressable>
              )}
              <Pressable onPress={() => showProGate('subscription', openPaywall)} hitSlop={8} accessibilityRole="button" testID="profile-member-badge" style={styles.plan}>
                <PlatformIcon name={hasPro ? 'sparkles' : 'crown'} size={13} color={hasPro ? accent : PRO_GOLD} />
                <Text style={[styles.heroPlan, { color: colors.textSecondary }]}>
                  {hasPro ? 'Zeal Pro' : 'Zeal Core'}
                  {!hasPro ? '  ·  Upgrade' : ''}
                </Text>
              </Pressable>
            </View>

            <View>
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

            <GroupedSection>
              <ListRow
                label={`Sync ${healthName}`}
                icon="heart-pulse"
                subtitle={healthSubtitle}
                trailing={syncBusy ? <ActivityIndicator /> : !hasPro ? crown : undefined}
                chevron={!syncBusy && hasPro && !healthConnected}
                onPress={() => void onSyncHealth()}
                testID="profile-health-sync"
              />
            </GroupedSection>

            </View>
            </View>
            </View>
        </>}
      </Drawer>

      <MountWhenOpened open={badgesOpen && visible}>
        <BadgesDrawer
          visible={badgesOpen && visible}
          onClose={() => setBadgesOpen(false)}
          onSharePlan={(medal) => setSharePick({ kind: 'plan', medal })}
          onShareAdvent={(tier, year) => setSharePick({ kind: 'advent', tier, year })}
          onOpenMilestones={() => (hasPro ? setAchOpen(true) : showProGate('achievements', openPaywall))}
        />
      </MountWhenOpened>

      <MountWhenOpened open={achOpen && visible}>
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
      </MountWhenOpened>

      <AchievementModal visible={achievementModalVisible} achievement={selectedAchievement} onClose={() => setAchievementModalVisible(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  heroImage: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  heroInitial: { fontSize: TYPE_SIZE.display, ...FONT.bold, color: WHITE, opacity: 0.85 },
  fallbackBtn: { width: 34, height: 34, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  // How far the page rises over the photo, and the glass band showing above it.
  lipWrap: { marginTop: -LIP_OVERLAP },
  lip: {
    position: 'absolute', top: 0, left: 0, right: 0, height: LIP_OVERLAP,
    borderTopLeftRadius: radius.card + LIP_BAND, borderTopRightRadius: radius.card + LIP_BAND,
    borderTopWidth: StyleSheet.hairlineWidth, overflow: 'hidden',
  },
  panel: {
    marginTop: LIP_BAND,
    borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card,
    paddingHorizontal: drawerNative.gutter, paddingTop: space[5], paddingBottom: drawerNative.contentBottom,
  },
  titleBlock: { marginBottom: drawerNative.sectionGap, paddingHorizontal: space[1], gap: space[1] },
  heroName: { ...text.largeTitle },
  heroPlan: { ...text.subhead, ...FONT.medium },
  photoAction: { ...text.subhead, ...FONT.medium, marginTop: space[2] },
  name: { ...text.title, marginTop: space[3], textAlign: 'center', maxWidth: 320 },
  nameEdit: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  nameInput: { ...text.largeTitle, flex: 1, paddingVertical: 2, borderBottomWidth: StyleSheet.hairlineWidth },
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

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
function syncAgo(at: number): string {
  const min = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? 'day' : 'days'} ago`;
}
