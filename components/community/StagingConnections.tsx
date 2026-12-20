import React, { useEffect, useRef, useState } from 'react';
import { Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import Button from '@/components/Button';
import Drawer from '@/components/ui/Drawer';
import GlassCard from '@/components/GlassCard';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';
import {
  stagingCommunity,
  stagingInviteUrl,
  type StagingConnection,
  type StagingIdentity,
} from '@/services/communityStaging';
import InviteQR from './InviteQR';

type Props = { userId: string; invite?: string; close: () => void };

export default function StagingConnections({ userId, invite, close }: Props) {
  const { colors } = useZealTheme();
  const [identity, setIdentity] = useState<StagingIdentity | null>();
  const [connections, setConnections] = useState<StagingConnection[]>([]);
  const [host, setHost] = useState<StagingIdentity | null>();
  const [search, setSearch] = useState('');
  const [match, setMatch] = useState<StagingIdentity | null | undefined>();
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [confirmWithdrawal, setConfirmWithdrawal] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const operation = useRef(false);
  const rpc = <Action extends Parameters<typeof stagingCommunity>[1]>(
    action: Action,
    value?: string,
    displayName?: string,
  ) => stagingCommunity(userId, action, value, displayName);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const profile = await stagingCommunity(userId, 'status');
        const [incomingHost, friends] = await Promise.all([
          profile && invite ? stagingCommunity(userId, 'preview', invite) : undefined,
          profile && !invite ? stagingCommunity(userId, 'list') : [],
        ]);
        if (!active) return;
        setIdentity(profile);
        setHost(incomingHost);
        setConnections(friends);
      } catch {
        if (active) setMessage('Community staging is unavailable for this account.');
      } finally {
        if (active) setBusy(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [userId, invite]);

  async function run(
    task: () => Promise<void>,
    failure = 'Couldn’t complete that action. Please try again.',
  ) {
    if (busy || operation.current) return;
    operation.current = true;
    setBusy(true);
    setMessage('');
    try {
      await task();
    } catch {
      setMessage(failure);
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  const refresh = async () => setConnections(await rpc('list'));
  const note = [text.subhead, { color: colors.textSecondary }];
  const title = [text.headline, { color: colors.text }];
  const input = [
    text.body,
    styles.input,
    { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardSecondary },
  ];
  const normalizedHandle = handle.trim().toLowerCase().replace(/^@/, '');
  const nameField = (
    <TextInput
      accessibilityLabel="Display name"
      placeholder="Display name"
      placeholderTextColor={colors.textSecondary}
      style={input}
      selectionColor={colors.text}
      value={name}
      maxLength={50}
      onChangeText={setName}
    />
  );

  return (
    <Drawer
      visible
      expand
      hasTextInput
      title={invite ? 'Friend invitation' : 'Find friends · Staging'}
      onClose={close}
    >
      <View style={styles.content}>
        {busy && identity === undefined && <Text style={note}>Checking pilot access…</Text>}
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={note}>
            {message}
          </Text>
        )}
        {identity === null && (
          <>
            <Text style={title}>Choose your Community profile</Text>
            <Text style={note}>
              Invited pilot members can find you by your exact handle. They can see your display name and
              handle. Your training journal stays private.
            </Text>
            {nameField}
            <TextInput
              accessibilityLabel="Choose a handle"
              placeholder="Choose a handle"
              placeholderTextColor={colors.textSecondary}
              style={input}
              selectionColor={colors.text}
              autoCapitalize="none"
              autoCorrect={false}
              value={handle}
              maxLength={25}
              onChangeText={setHandle}
            />
            <Text style={note}>Use 3–24 letters, numbers or underscores.</Text>
            <Button
              fullWidth
              label="Opt in to staging"
              loading={busy}
              disabled={!name.trim() || !/^[a-z0-9_]{3,24}$/.test(normalizedHandle)}
              onPress={() =>
                void run(async () => {
                  await rpc('opt_in', normalizedHandle, name.trim());
                  setIdentity({ handle: normalizedHandle, name: name.trim() });
                  if (invite) setHost(await rpc('preview', invite));
                  else await refresh();
                }, 'Couldn’t opt in. The handle may already be taken.')
              }
            />
          </>
        )}
        {identity &&
          invite &&
          (sent ? (
            <Text style={title}>Request sent. You’ll connect when the host accepts.</Text>
          ) : host ? (
            <GlassCard style={styles.card}>
              <Text style={title}>{host.name}</Text>
              <Text style={note}>@{host.handle}</Text>
              <Text style={note}>
                The host will see your display name and handle and can accept or decline.
              </Text>
              <Button
                fullWidth
                label="Request to connect"
                loading={busy}
                onPress={() =>
                  void run(async () => {
                    await rpc('redeem', invite);
                    setSent(true);
                  }, 'This invitation can’t be used. Ask the host for a new link.')
                }
              />
            </GlassCard>
          ) : host === null ? (
            <Text style={note}>This invitation is unavailable.</Text>
          ) : null)}
        {identity && !invite && (
          <>
            <Text style={note}>Signed in to staging as @{identity.handle}</Text>
            <TextInput
              accessibilityLabel="Exact staging handle"
              placeholder="Search by exact @handle"
              placeholderTextColor={colors.textSecondary}
              style={input}
              selectionColor={colors.text}
              autoCapitalize="none"
              autoCorrect={false}
              value={search}
              maxLength={25}
              onChangeText={(value) => {
                setSearch(value);
                setMatch(undefined);
              }}
              editable={!busy}
            />
            <Button
              fullWidth
              label="Find by handle"
              variant="secondary"
              disabled={!search.trim() || busy}
              onPress={() => void run(async () => setMatch(await rpc('lookup', search.trim())))}
            />
            {match === null && <Text style={note}>No exact match found.</Text>}
            {match && (
              <GlassCard style={styles.card}>
                <Text style={title}>{match.name}</Text>
                <Text style={note}>@{match.handle}</Text>
                <Button
                  fullWidth
                  label="Send friend request"
                  disabled={busy || connections.some((friend) => friend.handle === match.handle)}
                  onPress={() =>
                    void run(async () => {
                      await rpc('request', match.handle);
                      setMatch(undefined);
                      await refresh();
                    })
                  }
                />
              </GlassCard>
            )}
            <GlassCard style={styles.card}>
              {link ? (
                <>
                  <View style={styles.qr}>
                    <InviteQR link={link} />
                  </View>
                  <Text style={note}>Single use · Expires after 48 hours.</Text>
                  <Button
                    fullWidth
                    label="Share private link"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await Share.share({ message: link });
                      })
                    }
                  />
                </>
              ) : (
                <Button
                  fullWidth
                  label="Create invite QR"
                  disabled={busy}
                  onPress={() => void run(async () => setLink(stagingInviteUrl(await rpc('issue'))))}
                />
              )}
              <Button
                fullWidth
                variant="secondary"
                label="Revoke active link"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await rpc('revoke');
                    setLink('');
                    setMessage('Active link revoked.');
                  })
                }
              />
            </GlassCard>
            <Text style={title}>Connections</Text>
            {!connections.length && (
              <Text style={note}>Your friend requests and accepted friends will appear here.</Text>
            )}
            {connections.map((friend) => (
              <GlassCard key={friend.id} style={styles.card}>
                <Text style={title}>{friend.name}</Text>
                <Text style={note}>
                  @{friend.handle} ·{' '}
                  {friend.state === 'friends'
                    ? 'Friend'
                    : friend.state === 'incoming'
                      ? 'Incoming request'
                      : 'Request sent'}
                </Text>
                {friend.state === 'incoming' ? (
                  <>
                    <Button
                      label="Accept request"
                      disabled={busy}
                      fullWidth
                      onPress={() =>
                        void run(async () => {
                          await rpc('accept', friend.id);
                          await refresh();
                        })
                      }
                    />
                    <Button
                      label="Decline request"
                      disabled={busy}
                      fullWidth
                      variant="secondary"
                      onPress={() =>
                        void run(async () => {
                          await rpc('decline', friend.id);
                          await refresh();
                        })
                      }
                    />
                  </>
                ) : (
                  <Button
                    label={friend.state === 'friends' ? 'Remove friend' : 'Cancel request'}
                    disabled={busy}
                    fullWidth
                    variant="secondary"
                    onPress={() =>
                      void run(async () => {
                        await rpc(friend.state === 'friends' ? 'remove' : 'cancel', friend.id);
                        await refresh();
                      })
                    }
                  />
                )}
              </GlassCard>
            ))}
            <Button
              fullWidth
              variant="tertiary"
              label="Reload connections"
              disabled={busy}
              onPress={() => void run(refresh)}
            />
            {confirmWithdrawal ? (
              <GlassCard style={styles.card}>
                <Text style={note}>
                  Leaving removes your Community profile, connections and active invitation. Your private
                  training journal stays intact.
                </Text>
                <Button
                  fullWidth
                  label="Leave Community"
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      await rpc('withdraw');
                      setLink('');
                      setConnections([]);
                      setMatch(undefined);
                      setHandle('');
                      setName('');
                      setSearch('');
                      setConfirmWithdrawal(false);
                      setIdentity(null);
                    })
                  }
                />
                <Button
                  fullWidth
                  variant="secondary"
                  label="Keep profile"
                  disabled={busy}
                  onPress={() => setConfirmWithdrawal(false)}
                />
              </GlassCard>
            ) : (
              <Button
                fullWidth
                variant="tertiary"
                label="Leave Community…"
                disabled={busy}
                onPress={() => setConfirmWithdrawal(true)}
              />
            )}
          </>
        )}
      </View>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[3] },
  card: { padding: space[4], gap: space[3] },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sub, padding: space[3] },
  qr: { alignItems: 'center' },
});
