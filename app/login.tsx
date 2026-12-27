import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Linking,
  ActivityIndicator,
  Platform,
  ScrollView,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useAppContext } from '@/context/AppContext';
// expo-apple-authentication is a native module — dynamic-imported inside
// handleAppleSignIn so the app still loads in Expo Go (which doesn't ship
// the native binary). expo-web-browser is fine to import statically.
import * as WebBrowser from 'expo-web-browser';
import { supabase, getOrCreateProfile, completeOAuthSignIn } from '@/services/supabase';
import StagingSignIn from '@/components/community/StagingSignIn';
import { communityStagingConfigured } from '@/services/communityStaging';
import BrandButton from '@/components/ui/BrandButton';
import { confirm, notice } from '@/services/confirm';
import { BRAND_ORANGE, ON_ACCENT, withAlpha } from '@/theme/color';
import { BlankCard, SHORT_SCREEN } from '@/components/onboarding/MemberCard';
import { LOGO } from '@/components/onboarding/lineShapes';
import { brandType, dawn, onDark } from '@/theme/brand';
import { radius, space } from '@/theme/shape';
import { FONT, IOS_TEXT, text } from '@/theme/type';

WebBrowser.maybeCompleteAuthSession();

const OAUTH_REDIRECT_TO = 'zeal-plus://auth/callback';

export default function LoginScreen() {
  return communityStagingConfigured ? <StagingSignIn /> : <StandardLoginScreen />;
}

function StandardLoginScreen() {
  const router = useRouter();
  const { onboardingComplete, userName, login, setGooglePrefill, isGuest, continueAsGuest, finishGuestLink } = useAppContext();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const { width, height } = useWindowDimensions();
  // iPhone SE and the like: less room, so the buttons sit closer.
  const short = height < SHORT_SCREEN;
  const [room, setRoom] = useState(0);
  const btnScale = useRef(new Animated.Value(1)).current;
  const returnBtnScale = useRef(new Animated.Value(1)).current;
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);

  const hasExistingAccount = onboardingComplete;
  const displayName = userName && userName.trim().length > 0 ? userName.trim() : null;

  // ── Apple Sign In ────────────────────────────────────────────────
  const handleAppleSignIn = async () => {
    if (Platform.OS !== 'ios') return;
    setAppleLoading(true);
    try {
      // Dynamic import — expo-apple-authentication is a native module that
      // isn't bundled with Expo Go. Importing at module top would crash the
      // app on load in Expo Go even though no one tapped the button.
      const AppleAuthentication = await import('expo-apple-authentication');
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) {
        throw new Error('Apple did not return an identity token');
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });

      if (error) throw error;

      const profile = await getOrCreateProfile(data.user!.id);
      const name = credential.fullName?.givenName
        ? `${credential.fullName.givenName} ${credential.fullName.familyName ?? ''}`.trim()
        : profile?.name ?? '';

      if (name) setGooglePrefill({ name, photoUri: null });

      if (isGuest) {
        finishGuestLink();
        router.replace('/(tabs)');
      } else if (profile?.onboarding_complete) {
        login();
      } else {
        router.push('/onboarding');
      }
    } catch (err: any) {
      if (err?.code !== 'ERR_REQUEST_CANCELED') {
        void notice('Sign In Failed', 'Could not sign in with Apple. Please try again.');
        __DEV__ && console.error('[Login] Apple sign in error:', err);
      }
    } finally {
      setAppleLoading(false);
    }
  };

  // ── Google Sign In ───────────────────────────────────────────────
  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: OAUTH_REDIRECT_TO,
          queryParams: { access_type: 'offline', prompt: 'consent' },
        },
      });

      if (error) throw error;
      if (!data?.url) throw new Error('No OAuth URL returned');

      const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT_TO);

      if (result.type === 'success') {
        const session = await completeOAuthSignIn(result.url);
        const profile = await getOrCreateProfile(session.user.id);
        const name = session.user.user_metadata?.full_name ?? profile?.name ?? '';
        const photoUri = session.user.user_metadata?.avatar_url ?? profile?.photo_uri ?? null;
        if (name) setGooglePrefill({ name, photoUri });

        if (isGuest) {
          finishGuestLink();
          router.replace('/(tabs)');
        } else if (profile?.onboarding_complete) {
          login();
        } else {
          router.push('/onboarding');
        }
      } else if (result.type === 'cancel' || result.type === 'dismiss') {
        return;
      }
    } catch (err: any) {
      void notice('Sign In Failed', 'Could not sign in with Google. Please try again.');
      __DEV__ && console.error('[Login] Google sign in error:', err);
    } finally {
      setGoogleLoading(false);
    }
  };

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        damping: 18,
        stiffness: 120,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const proceedToOnboarding = () => {
    Animated.sequence([
      Animated.timing(btnScale, { toValue: 0.96, duration: 80, useNativeDriver: true }),
      Animated.timing(btnScale, { toValue: 1, duration: 80, useNativeDriver: true }),
    ]).start(() => {
      router.push('/onboarding');
    });
  };

  const handleGetStarted = async () => {
    if (hasExistingAccount) {
      const ok = await confirm({
        title: 'Start Over?',
        message: `You already have a profile${displayName ? ` as ${displayName}` : ''}. Going through setup again will overwrite your current settings and preferences.`,
        confirmLabel: 'Continue Anyway',
        destructive: true,
      });
      if (!ok) return;
    }
    proceedToOnboarding();
  };

  const handleContinue = () => {
    Animated.sequence([
      Animated.timing(returnBtnScale, { toValue: 0.96, duration: 80, useNativeDriver: true }),
      Animated.timing(returnBtnScale, { toValue: 1, duration: 80, useNativeDriver: true }),
    ]).start(() => {
      login();
    });
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={styles.safe}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
          keyboardShouldPersistTaps="handled"
        >
        <Animated.View
          style={[
            styles.container,
            { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
          ]}
        >
          {/* The card takes whatever room the words and buttons leave. */}
          <View style={styles.card} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
            {room > 0 && <BlankCard width={Math.min(width - space[6] * 2, 340)} height={Math.min(room, 440)} shape={LOGO} />}
          </View>

          <View style={styles.words}>
            <Text style={styles.headline} accessibilityRole="header">Training that has your name on it.</Text>
            {!hasExistingAccount && !isGuest && !short && <Text style={styles.note}>Answer five questions and it's yours.</Text>}
          </View>

          <View style={[styles.bottomBlock, short && styles.bottomShort]}>
            {/* A guest opening this screen is here to link an account: starting a new
                profile ("Get Started" → onboarding resets local data) or re-entering
                without linking would lose or skip that, so only Apple/Google show. */}
            {!isGuest && (<>
            <Animated.View style={{ transform: [{ scale: btnScale }] }}>
              <BrandButton label="Get Started" onPress={handleGetStarted} testID="get-started-btn" />
            </Animated.View>

            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>OR</Text>
              <View style={styles.orLine} />
            </View>
            </>)}

            {/* Apple Sign In — iOS only */}
            {Platform.OS === 'ios' && (
              <TouchableOpacity
                style={[styles.socialBtn, appleLoading && styles.socialBtnDisabled]}
                onPress={handleAppleSignIn}
                activeOpacity={0.8}
                disabled={appleLoading}
                testID="apple-signin-btn"
              >
                {appleLoading ? (
                  <ActivityIndicator size="small" color={onDark(0.7)} />
                ) : (
                  <>
                    <PlatformIcon name="apple" size={18} color={ON_ACCENT} />
                    <Text style={styles.socialBtnText}>Continue with Apple</Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            {/* Google Sign In */}
            <TouchableOpacity
              style={[styles.socialBtn, googleLoading && styles.socialBtnDisabled]}
              onPress={handleGoogleSignIn}
              activeOpacity={0.8}
              disabled={googleLoading}
              testID="google-signin-btn"
            >
              {googleLoading ? (
                <ActivityIndicator size="small" color={onDark(0.7)} />
              ) : (
                <>
                  <Text style={styles.googleIconText}>G</Text>
                  <Text style={styles.socialBtnText}>Continue with Google</Text>
                </>
              )}
            </TouchableOpacity>

            {hasExistingAccount && !isGuest && (
              <Animated.View style={{ transform: [{ scale: returnBtnScale }] }}>
                <TouchableOpacity
                  style={styles.returnBtn}
                  onPress={handleContinue}
                  activeOpacity={0.82}
                  testID="continue-btn"
                >
                  <Text style={styles.returnBtnText}>
                    {displayName ? `Continue as ${displayName}` : 'Log In'}
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            )}

            {/* Guest: skip sign-in (everything stays on this device). A guest who
                opened this screen to link an account gets "Not now" instead. */}
            <TouchableOpacity
              style={styles.skipBtn}
              onPress={() => {
                if (isGuest) {
                  router.back();
                } else {
                  continueAsGuest();
                  router.replace('/(tabs)');
                }
              }}
              activeOpacity={0.7}
              testID="skip-signin-btn"
            >
              <Text style={styles.skipBtnText}>{isGuest ? 'Not now' : 'Skip Sign In'}</Text>
            </TouchableOpacity>

            <View style={styles.legalRow}>
              <TouchableOpacity
                onPress={() => Linking.openURL('https://zealplus.app/privacy-policy.html')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.legalText}>Privacy Policy</Text>
              </TouchableOpacity>
              <Text style={styles.legalDot}>·</Text>
              <TouchableOpacity
                onPress={() => Linking.openURL('https://zealplus.app/terms-of-service.html')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.legalText}>Terms of Service</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: dawn.ground,
  },
  safe: {
    flex: 1,
  },
  // The card's glow reaches past the top of the list.
  scroll: { overflow: 'visible' },
  scrollContent: {
    flexGrow: 1,
  },
  // flexGrow (not flex) so a short screen scrolls instead of squeezing the blocks together.
  container: {
    flexGrow: 1,
    paddingHorizontal: space[6],
    justifyContent: 'space-between',
    paddingTop: space[4],
    paddingBottom: space[4],
    gap: space[4],
  },
  card: { flex: 1, minHeight: 190, alignItems: 'center', justifyContent: 'center' },
  words: { gap: space[1] },
  headline: { ...brandType.cardHeadline, color: dawn.ink },
  note: { ...IOS_TEXT.callout, ...FONT.regular, color: dawn.sub },
  bottomBlock: {
    gap: space[3],
  },
  bottomShort: { gap: space[2] },
  returnBtn: {
    borderRadius: radius.button,
    borderWidth: 1.5,
    borderColor: withAlpha(BRAND_ORANGE, 0.4),
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(BRAND_ORANGE, 0.07),
  },
  returnBtnText: {
    ...IOS_TEXT.callout,
    ...FONT.semibold,
    color: withAlpha(BRAND_ORANGE, 0.9),
    letterSpacing: 0.2,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: onDark(0.1),
  },
  orText: {
    ...text.caption,
    color: dawn.sub,
    letterSpacing: 1,
  },
  socialBtn: {
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: onDark(0.15),
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: onDark(0.06),
  },
  socialBtnDisabled: {
    opacity: 0.6,
  },
  googleIconText: {
    ...IOS_TEXT.headline,
    ...FONT.bold,
    color: ON_ACCENT,
  },
  socialBtnText: {
    ...text.subhead,
    ...FONT.semibold,
    color: onDark(0.85),
    letterSpacing: 0.2,
  },
  skipBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  skipBtnText: {
    ...text.subhead,
    ...FONT.semibold,
    color: dawn.sub,
  },
  legalRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: space[2],
    paddingTop: 2,
  },
  legalText: {
    ...text.caption,
    color: dawn.sub,
  },
  legalDot: {
    ...text.caption,
    color: dawn.sub,
  },
});
