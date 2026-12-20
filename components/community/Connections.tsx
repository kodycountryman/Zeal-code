import InviteCode from './InviteCode';
import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { showSheet, usePreview, openFriend, setFriendship } from '@/services/communityPreview';
import Button from '@/components/Button';
import GlassCard from '@/components/GlassCard';
import Drawer from '@/components/ui/Drawer';
import { text } from '@/theme/type';
import { Photo } from './Photo';
import { people } from './FriendProfile';

export default function Connections() {
  const { colors, accent } = useZealTheme();
  const [query, setQuery] = useState('');
  const connections = usePreview((s) => s.connections);
  const key = query.trim().toLowerCase().replace(/^@/, '');
  const found = people.findIndex((p, i) => p.handle === key && connections[i] !== 'blocked');
  const note = [text.subhead, { color: colors.textSecondary }];
  const heading = [text.headline, { color: colors.text }];
  function row(id: number) {
    const p = people[id],
      state = connections[id];
    const change = (next: Parameters<typeof setFriendship>[1]) => {
      setFriendship(id, next);
      setQuery('');
    };
    return (
      <GlassCard key={id} style={s.card}>
        <View style={s.row}>
          <Photo id={p.image} size={44} />
          <View style={s.fill}>
            <Text style={heading}>{p.name}</Text>
            <Text style={note}>@{p.handle}</Text>
          </View>
          {state === 'friends' ? (
            <Button size="sm" variant="secondary" label="Profile" onPress={() => openFriend(id)} />
          ) : state === 'removed' ? (
            <Button size="sm" label="Add friend" onPress={() => change('requested')} />
          ) : state === 'requested' ? (
            <Button size="sm" variant="secondary" label="Cancel request" onPress={() => change('removed')} />
          ) : state === 'blocked' ? (
            <Button size="sm" variant="secondary" label="Unblock" onPress={() => change('removed')} />
          ) : null}
        </View>
        {state === 'incoming' && (
          <View style={s.row}>
            <Button style={s.fill} label="Accept" onPress={() => change('friends')} />
            <Button style={s.fill} variant="secondary" label="Decline" onPress={() => change('removed')} />
          </View>
        )}
      </GlassCard>
    );
  }
  return (
    <Drawer visible expand title="Find friends" hasTextInput onClose={() => showSheet(null)}>
      <View style={s.body}>
        <GlassCard style={s.card}>
          <TextInput
            accessibilityLabel="Exact handle"
            placeholder="Search by exact @handle"
            autoCorrect={false}
            autoCapitalize="none"
            placeholderTextColor={colors.textSecondary}
            selectionColor={accent}
            style={[text.body, { color: colors.text, minHeight: 36 }]}
            value={query}
            onChangeText={setQuery}
          />
        </GlassCard>
        <Text style={note}>Demo · Try @samruns. No requests leave this device.</Text>
        {!key && <InviteCode />}
        {key ? (
          found < 0 ? (
            <Text style={note}>No exact match found.</Text>
          ) : (
            row(found)
          )
        ) : (
          (['incoming', 'requested', 'friends', 'blocked'] as const).map((state) => {
            const ids = people.map((_, i) => i).filter((i) => connections[i] === state);
            if (!ids.length && state !== 'incoming') return null;
            return (
              <View key={state} style={s.section}>
                <Text style={heading}>
                  {
                    {
                      incoming: 'Friend requests',
                      requested: 'Sent requests',
                      friends: 'Friends',
                      blocked: 'Blocked',
                    }[state]
                  }{' '}
                  · {ids.length}
                </Text>
                {ids.length ? ids.map(row) : <Text style={note}>You’re caught up.</Text>}
              </View>
            );
          })
        )}
      </View>
    </Drawer>
  );
}
const s = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  section: { gap: 8, marginTop: 10 },
  card: { padding: 14, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fill: { flex: 1 },
});
