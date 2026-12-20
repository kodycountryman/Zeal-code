import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Button from '@/components/Button';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { supabase } from '@/services/supabase';
import { communityStagingConfigured } from '@/services/communityStaging';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

export default function StagingSignIn() {
  const { colors } = useZealTheme();
  const { login, isGuest, finishGuestLink } = useAppContext();
  const router = useRouter();
  const signingIn = useRef(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function signIn() {
    if (!communityStagingConfigured || signingIn.current || !email.trim() || !password) return;
    signingIn.current = true;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.session) throw new Error('Sign-in failed');
      if (isGuest) finishGuestLink();
      else login();
      router.replace('/(tabs)');
    } catch {
      setMessage('Sign-in failed. Check your staging credentials and try again.');
    } finally {
      setPassword('');
      setBusy(false);
      signingIn.current = false;
    }
  }

  const field = [
    text.body,
    styles.field,
    {
      color: colors.text,
      backgroundColor: colors.cardSecondary,
      borderColor: colors.border,
    },
  ];
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[text.title, { color: colors.text }]}>Zeal+ Community Staging</Text>
        <Text style={[text.subhead, { color: colors.textSecondary }]}>
          Sign in with the test account provided for Community staging.
        </Text>
        <TextInput
          accessibilityLabel="Staging email"
          placeholder="Email"
          placeholderTextColor={colors.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="off"
          style={field}
          value={email}
          onChangeText={setEmail}
          editable={!busy}
        />
        <TextInput
          accessibilityLabel="Staging password"
          placeholder="Password"
          placeholderTextColor={colors.textSecondary}
          secureTextEntry
          autoComplete="off"
          style={field}
          value={password}
          onChangeText={setPassword}
          editable={!busy}
          onSubmitEditing={() => void signIn()}
        />
        <Button
          fullWidth
          label="Sign in to staging"
          disabled={!email.trim() || !password}
          loading={busy}
          onPress={() => void signIn()}
        />
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={[text.subhead, { color: colors.text }]}>
            {message}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', gap: space[3], padding: space[6] },
  field: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sub, padding: space[3] },
});
