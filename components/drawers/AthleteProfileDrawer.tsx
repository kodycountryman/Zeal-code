import AthleteProfile from '@/components/community/AthleteProfile';
import { useCommunityPreview } from '@/services/communityPreview';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, View, Text, StyleSheet, Pressable, TextInput, Platform, DeviceEventEmitter, TouchableOpacity, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CLOSE_DRAWERS_EVENT } from '@/components/drawers/BaseDrawer';
import Drawer from '@/components/ui/Drawer';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { notice } from '@/services/confirm';
import { drawerNative } from '@/theme/drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import BadgesDrawer from '@/components/drawers/BadgesDrawer';
import MountWhenOpened from '@/components/MountWhenOpened';
import InsightsLinkRow from '@/components/insights/InsightsLinkRow';
import AchievementModal, { type Achievement } from '@/components/drawers/AchievementModal';
import AwardRow, { toAchievement } from '@/components/insights/AwardRow';
import { PlatformIcon } from '@/components/PlatformIcon';
import ProfilePass from '@/components/profile/ProfilePass';
import SideSwitch from '@/components/profile/SideSwitch';
import ShareViewer from '@/components/share/ShareViewer';
import { medalShareText, medalSharePages, type ShareMedal } from '@/components/share/medalSharePages';
import ShowcaseRow, { useEarnedMedals } from '@/components/medals/ShowcaseRow';
import { type MedalTier } from '@/services/adventChallenge';
import { type PlanMedal } from '@/services/planMedals';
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
import { dawn, memberCard } from '@/theme/brand';
import { iconSize, radius, space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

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
  const { colors, accent } = useZealTheme();
  const [flipped, setFlipped] = useState(false);
  const { userName, setUserName, userPhotoUri, setUserPhotoUri, saveState, weight } = useAppContext();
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
  const [photoOpen, setPhotoOpen] = useState(false);

  useEffect(() => {
    if (visible) {
      setNameInput(userName);
      setAchOpen(false);
      setBadgesOpen(false);
      setEditingName(false);
      setFlipped(false);
      setPhotoOpen(false);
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

  // No photo yet: add one. Otherwise look at it, with change and remove underneath.
  const handlePhotoPress = () => {
    if (!userPhotoUri) { void pickPhoto(); return; }
    setPhotoOpen(true);
  };

  const openAchievement = (a: Award) => {
    if (!hasPro) { showProGate('achievements', openPaywall); return; }
    setSelectedAchievement(toAchievement(a));
    setAchievementModalVisible(true);
  };

  const hasMedals = useEarnedMedals().length > 0;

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
        ) : null}
        groupedBackground
        hasTextInput
        expand={social}
        resizable={!social}
        openFraction={social ? undefined : 0.85}
      >
        {shareMedal ? <ShareViewer visible onClose={() => setSharePick(null)} pages={medalSharePages(shareMedal)} fallbackText={medalShareText(shareMedal)} /> : null}
        {/* Your own profile only, never the preview of what friends see. */}
        {friendView ? null : <SideSwitch />}
        {social ? (visible && <AthleteProfile
          preview={friendView} setPreview={setFriendView}
          awards={badgeStrip} onAward={openAchievement} onPhoto={handlePhotoPress}
          onMore={() => setAccount(true)} name={nameInput} onName={setNameInput} onSave={handleSaveName}
          onAwards={() => hasPro ? setAchOpen(true) : showProGate('achievements', openPaywall)}
        />) : <>
            {/* ── The card from sign-up: tap to flip, tap the photo to add or see it, tap the name to change it ── */}
            <ProfilePass
              flipped={flipped}
              onFlip={() => { if (!editingName) setFlipped((f) => !f); }}
              onPhoto={handlePhotoPress}
              onName={() => setEditingName(true)}
              nameEditor={editingName ? (
                <TextInput
                  value={nameInput}
                  onChangeText={setNameInput}
                  autoFocus
                  onSubmitEditing={handleSaveName}
                  onBlur={handleSaveName}
                  returnKeyType="done"
                  style={styles.nameInput}
                  selectionColor={accent}
                  testID="profile-name-input"
                />
              ) : undefined}
            />
            <View style={styles.underCard}>
              <Pressable onPress={() => showProGate('subscription', openPaywall)} hitSlop={8} accessibilityRole="button" testID="profile-member-badge" style={styles.plan}>
                <PlatformIcon name={hasPro ? 'sparkles' : 'crown'} size={13} color={hasPro ? accent : PRO_GOLD} />
                <Text style={[styles.heroPlan, { color: colors.textSecondary }]}>
                  {hasPro ? 'Zeal Pro' : 'Zeal Core  ·  Upgrade'}
                </Text>
              </Pressable>
              <Pressable onPress={() => setFlipped((f) => !f)} hitSlop={8} accessibilityRole="button" testID="profile-pass-flip">
                <Text style={[styles.heroPlan, { color: colors.textSecondary }]}>{flipped ? 'Show the front' : 'Flip for totals'}</Text>
              </Pressable>
            </View>

            <View>
            {/* Menu */}
            <GroupedSection>
              <ListRow label="About Me" icon="person-standing" chevron={hasPro} trailing={hasPro ? undefined : crown} onPress={hasPro ? onOpenAboutMe : () => showProGate('aboutMe', openPaywall)} testID="profile-about-me" />
              <ListRow label="My Fitness Insights" icon="bar-chart-3" chevron onPress={onOpenInsights} testID="profile-insights" />
              <ListRow label="Settings" icon="settings" chevron onPress={onOpenSettings} testID="profile-settings-btn" />
            </GroupedSection>

            {/* Showcase: four medals, pinned ones first. Tap for every badge, and to pin. */}
            <GroupedSection title="Showcase">
              <View style={styles.badgesBlock} testID="profile-badges">
                {hasMedals ? <ShowcaseRow onPress={() => setBadgesOpen(true)} hint="Opens Badges" /> : (
                  <Pressable style={styles.badgesEmpty} onPress={() => setBadgesOpen(true)} accessibilityRole="button">
                    <Text style={[styles.badgeCaption, { color: colors.textSecondary }]}>Your first medal will show here.</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => setBadgesOpen(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="All badges">
                  <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} strokeWidth={2.6} />
                </Pressable>
              </View>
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
        </>}
      </Drawer>

      <MountWhenOpened open={photoOpen && visible}>
        <Drawer visible={photoOpen && visible} onClose={() => setPhotoOpen(false)} title="Profile photo" groupedBackground>
          {userPhotoUri ? <Image source={{ uri: userPhotoUri }} style={styles.photo} resizeMode="cover" accessibilityLabel="Your profile photo" /> : null}
          <GroupedSection>
            <ListRow label="Choose new photo" icon="image" onPress={() => void pickPhoto()} testID="profile-photo-change" />
            <ListRow label="Remove photo" icon="trash" destructive onPress={() => { setPhotoOpen(false); removePhoto(); }} testID="profile-photo-remove" />
          </GroupedSection>
        </Drawer>
      </MountWhenOpened>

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
  fallbackBtn: { width: 34, height: 34, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', aspectRatio: 1, borderRadius: radius.card, marginBottom: drawerNative.sectionGap },
  underCard: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space[4], paddingTop: space[5], marginBottom: drawerNative.sectionGap },
  heroPlan: { ...text.subhead, ...FONT.medium },
  nameInput: { ...memberCard.name, color: dawn.ink, padding: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: dawn.sub },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  rowLabel: { ...text.body },
  achSummary: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4], gap: space[3] },
  badgesBlock: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4], gap: space[3] },
  badgesTitle: { ...text.footnote, ...FONT.semibold },
  achTop: { flexDirection: 'row', alignItems: 'center' },
  achPreview: { flexDirection: 'row', justifyContent: 'space-between' },
  badgesEmpty: { flex: 1 },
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
