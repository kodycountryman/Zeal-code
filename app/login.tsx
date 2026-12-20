import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Linking,
  Dimensions,
  Image,
  ActivityIndicator,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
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
import { brandScreen, brandType, onDark } from '@/theme/brand';
import { radius, space } from '@/theme/shape';
import { FONT, IOS_TEXT, text } from '@/theme/type';

WebBrowser.maybeCompleteAuthSession();

const { width, height } = Dimensions.get('window');
const COMPACT = height < 700;
const OAUTH_REDIRECT_TO = 'zeal-plus://auth/callback';

const BULLETS: { icon: AppIconName; text: string }[] = [
  { icon: 'zap', text: 'Sessions built from elite coaching science' },
  { icon: 'calendar', text: 'Streak tracking & style-colored calendar' },
  { icon: 'trending-up', text: 'Adapts to your feedback over time' },
];

export default function LoginScreen() {
  return communityStagingConfigured ? <StagingSignIn /> : <StandardLoginScreen />;
}

function StandardLoginScreen() {
  const router = useRouter();
  const { onboardingComplete, userName, login, setGooglePrefill, isGuest, continueAsGuest, finishGuestLink } = useAppContext();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const logoScale = useRef(new Animated.Value(0.85)).current;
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
      Animated.spring(logoScale, {
        toValue: 1,
        damping: 14,
        stiffness: 100,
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
      <LinearGradient
        colors={brandScreen.wash}
        locations={brandScreen.washStops}
        style={StyleSheet.absoluteFill}
      />

      <SafeAreaView style={styles.safe}>
        <ScrollView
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
          <View style={styles.logoBlock}>
            <Animated.View style={[styles.logoWrap, { transform: [{ scale: logoScale }] }]}>
              <Image
                source={require('@/assets/images/logo-blue.png')}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </Animated.View>

            <Text
              style={styles.headline}
              numberOfLines={3}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              What if every workout pushed you closer to your goal?
            </Text>
          </View>

          {!COMPACT && (
            <View style={styles.bullets}>
              {BULLETS.map(({ icon, text }, i) => (
                <View key={i} style={styles.bulletRow}>
                  <View style={styles.bulletIconWrap}>
                    <PlatformIcon name={icon} size={16} color={BRAND_ORANGE} strokeWidth={2.5} />
                  </View>
                  <Text style={styles.bulletText} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>{text}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.taglineBlock}>
            <Text style={styles.taglineWord}>zeal</Text>
            <Text style={styles.tagline}>
              great energy or enthusiasm in pursuit of{'\n'}a cause or an objective.
            </Text>
          </View>

          <View style={styles.bottomBlock}>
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
    backgroundColor: brandScreen.bg,
  },
  safe: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  // flexGrow (not flex) so a short screen scrolls instead of squeezing the blocks together.
  container: {
    flexGrow: 1,
    paddingHorizontal: 28,
    justifyContent: 'space-between',
    paddingTop: space[2],
    paddingBottom: space[4],
    gap: space[4],
  },
  logoBlock: {
    alignItems: 'center',
    gap: space[3],
  },
  logoWrap: {
    width: 140,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 140,
    height: 80,
  },
  headline: {
    ...brandType.headline,
    color: ON_ACCENT,
    textAlign: 'center',
  },
  bullets: {
    gap: 14,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  bulletIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.sub,
    backgroundColor: withAlpha(BRAND_ORANGE, 0.12),
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bulletText: {
    flex: 1,
    ...text.subhead,
    color: onDark(0.75),
    lineHeight: 22,
  },
  taglineBlock: {
    alignItems: 'center',
    gap: space[1],
  },
  taglineWord: {
    ...IOS_TEXT.footnote,
    fontFamily: 'Outfit_800ExtraBold',
    color: BRAND_ORANGE,
    textTransform: 'lowercase',
    letterSpacing: -1.2,
  },
  tagline: {
    ...text.footnote,
    color: onDark(0.35),
    textAlign: 'center',
    fontStyle: 'italic',
    lineHeight: 20,
  },
  bottomBlock: {
    gap: space[3],
  },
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
    color: onDark(0.3),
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
    color: onDark(0.6),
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
    color: onDark(0.3),
  },
  legalDot: {
    ...text.caption,
    color: onDark(0.2),
  },
});
