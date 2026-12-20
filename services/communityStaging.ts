import { create } from 'zustand';
import Constants from 'expo-constants';
import { invitePath, stagingInviteHost } from '@/config/community-links';
import { isCommunityEnabled } from '@/services/breakers';
import { supabase } from '@/services/supabase';
import { useRunDock } from '@/services/runDock';

const stagingRef = process.env.EXPO_PUBLIC_COMMUNITY_STAGING_REF;
const configuredDatabase = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
const inviteOrigin = process.env.EXPO_PUBLIC_COMMUNITY_INVITE_ORIGIN;
// Require the isolated development variant and use the same staging project
// for Supabase login and Community RPCs.
export const communityStagingConfigured =
  __DEV__ &&
  Constants.expoConfig?.extra?.communityStaging === true &&
  !!stagingInviteHost(inviteOrigin, stagingRef, configuredDatabase);

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const linkPrefix = `${inviteOrigin}${invitePath}#friendInvite=`;

export function inviteTokenFromUrl(url: string) {
  if (!communityStagingConfigured || !url.startsWith(linkPrefix)) return null;
  const token = url.slice(linkPrefix.length);
  return uuid.test(token) ? token : null;
}

export function stagingInviteUrl(token: string) {
  if (!communityStagingConfigured || !uuid.test(token)) throw new Error('Invalid invite');
  return linkPrefix + token;
}

type IncomingInvite = { token: string; userId: string };
export const useStagingInvite = create<{ incoming: IncomingInvite | null }>(() => ({ incoming: null }));

export type StagingIdentity = { handle: string; name: string };
export type StagingConnection = StagingIdentity & {
  id: string;
  state: 'incoming' | 'requested' | 'friends';
};
type Results = {
  status: StagingIdentity | null;
  opt_in: true;
  withdraw: true;
  list: StagingConnection[];
  lookup: StagingIdentity | null;
  request: true;
  issue: string;
  preview: StagingIdentity | null;
  redeem: true;
  revoke: true;
  accept: true;
  decline: true;
  cancel: true;
  remove: true;
};

function canUseStaging() {
  return communityStagingConfigured && isCommunityEnabled() && !useRunDock.getState().live;
}

export async function stagingCommunity<Action extends keyof Results>(
  userId: string,
  action: Action,
  value?: string,
  displayName?: string,
): Promise<Results[Action]> {
  if (!canUseStaging()) throw new Error('Community unavailable');
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!canUseStaging() || session?.user.id !== userId || session.user.is_anonymous) {
    throw new Error('Sign-in required');
  }
  const { data, error } = await supabase.rpc('community_connections', {
    expected_member: userId,
    action,
    ...(value !== undefined && { value }),
    ...(displayName !== undefined && { display_name: displayName }),
  });
  if (error) throw new Error('Community request failed');
  return data as Results[Action];
}
