import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import { text } from '@/theme/type';
import { useZealTheme } from '@/context/AppContext';
import { previewInviteLink, redeemPreviewLink, usePreview } from '@/services/communityPreview';
import Button from '@/components/Button';
import GlassCard from '@/components/GlassCard';
import InviteQR from './InviteQR';
import { people } from './FriendProfile';

export default function InviteCode() {
  const { colors } = useZealTheme();
  const until = usePreview((s) => s.inviteUntil);
  const id = people.findIndex((p) => p.handle === 'samruns');
  const available = usePreview((s) => s.connections[id] === 'removed');
  const review = usePreview((s) => s.inviteReview);
  const message = usePreview((s) => s.inviteMessage);
  const setReview = (inviteReview: boolean) => usePreview.setState({ inviteReview });
  const setMessage = (inviteMessage: string) => usePreview.setState({ inviteMessage });
  const note = [text.subhead, { color: colors.textSecondary, textAlign: 'center' as const }];
  const link = previewInviteLink(until);
  function close(reason: string) {
    usePreview.setState({ inviteUntil: 0, inviteReview: false, inviteMessage: reason });
  }
  useEffect(() => {
    if (!until) return;
    const timer = setTimeout(() => close('Link expired.'), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [until]);
  const notice = message ? (
    <Text accessibilityLiveRegion="polite" style={note}>
      {message}
    </Text>
  ) : null;
  if (!until)
    return (
      <>
        <Button
          variant="secondary"
          fullWidth
          label="Create invite QR"
          onPress={() => {
            setMessage('');
            usePreview.setState({ inviteUntil: Date.now() + 48 * 60 * 60 * 1000 });
          }}
        />
        {notice}
      </>
    );
  return (
    <GlassCard style={{ padding: 16, gap: 12 }}>
      <Text style={[text.headline, { color: colors.text, textAlign: 'center' }]}>
        {review ? 'Request to connect as Sam?' : 'Your invite QR'}
      </Text>
      {notice}
      {review ? (
        <>
          <Text style={note}>
            {available
              ? 'Sam’s demo request needs your approval.'
              : 'Sam is already connected, has a pending request, or is blocked.'}
          </Text>
          <Button
            fullWidth
            disabled={!available}
            label="Send demo request"
            onPress={() => {
              if (redeemPreviewLink(link, id)) {
                setMessage('Sam requested to connect. This link is now used.');
              } else close('This demo link is unavailable.');
            }}
          />
          <Button fullWidth variant="secondary" label="Back to QR" onPress={() => setReview(false)} />
        </>
      ) : (
        <>
          <View style={{ alignItems: 'center' }}>
            <InviteQR link={link} />
          </View>
          <Text style={note}>Single use · Expires {new Date(until).toLocaleString()}</Text>
          <Text style={note}>This demo link works in the simulator session that created it.</Text>
          <Text selectable style={note}>
            {link}
          </Text>
          {available ? (
            <Button fullWidth label="Preview as Sam" onPress={() => setReview(true)} />
          ) : (
            <Text style={note}>Sam already has a connection or pending request, or is blocked.</Text>
          )}
          <Button fullWidth variant="secondary" label="Revoke link" onPress={() => close('Link revoked.')} />
        </>
      )}
    </GlassCard>
  );
}
