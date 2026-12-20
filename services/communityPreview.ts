import { create } from 'zustand';
import { useCommunityEnabled } from '@/services/breakers';

export type HomePage = 'today' | 'feed' | 'friends' | 'journal';
export type PreviewSheet =
  | 'friend'
  | 'create'
  | 'share'
  | 'invite'
  | 'crew'
  | 'partner'
  | 'workout'
  | 'activity'
  | 'miles'
  | null;
// In-memory only. Demo interactions survive switching views but never cross sessions.
type Reaction = { rep: boolean; comments: string[] };
export type Friendship = 'incoming' | 'friends' | 'removed' | 'requested' | 'blocked';
export type ProfileDraft = { bio: string; styles: string; goal: string; visible: Record<string, boolean> };
export const usePreview = create<{
  inviteUntil: number;
  inviteReview: boolean;
  inviteMessage: string;
  friend: number;
  connections: Record<number, Friendship>;
  muted: Record<number, boolean>;
  profile: ProfileDraft;
  page: HomePage;
  sheet: PreviewSheet;
  reactions: Record<number, Reaction>;
}>(() => ({
  reactions: {},
  inviteUntil: 0,
  inviteReview: false,
  inviteMessage: '',
  friend: 0,
  connections: { 0: 'friends', 1: 'friends', 2: 'friends', 3: 'incoming', 4: 'removed' },
  muted: {},
  profile: { bio: '', styles: '', goal: '', visible: {} },
  page: 'today',
  sheet: null,
}));
export function showPage(page: HomePage) {
  usePreview.setState({ page, sheet: null });
}
export function showSheet(sheet: PreviewSheet) {
  usePreview.setState({ sheet });
}
export function useCommunityPreview() {
  const enabled = useCommunityEnabled();
  return __DEV__ && enabled;
}

export function updateReaction(index: number, reaction: Reaction) {
  usePreview.setState((s) => ({ reactions: { ...s.reactions, [index]: reaction } }));
}

export function openFriend(friend: number) {
  usePreview.setState({ friend, sheet: 'friend' });
}

export function setFriendship(id: number, value: Friendship) {
  usePreview.setState((s) => ({
    connections: { ...s.connections, [id]: value },
    muted: { ...s.muted, [id]: false },
  }));
}

// Local rehearsal only. The timestamp cannot redeem a server invitation.
export function previewInviteLink(until: number) {
  return 'zeal-plus://community?demoInvite=demo-' + until;
}
export function openPreviewInvite(code: string) {
  const { inviteUntil } = usePreview.getState();
  const valid =
    inviteUntil > Date.now() && previewInviteLink(inviteUntil) === 'zeal-plus://community?demoInvite=' + code;
  usePreview.setState({
    page: 'friends',
    sheet: 'invite',
    inviteReview: valid,
    inviteMessage: valid ? '' : 'This demo link is unavailable. Create a new invite QR to try again.',
  });
}

export function redeemPreviewLink(link: string, id: number) {
  const { inviteUntil, connections } = usePreview.getState();
  if (Date.now() >= inviteUntil || link !== previewInviteLink(inviteUntil) || connections[id] !== 'removed')
    return false;
  usePreview.setState({
    inviteUntil: 0,
    inviteReview: false,
    connections: { ...connections, [id]: 'incoming' },
  });
  return true;
}
