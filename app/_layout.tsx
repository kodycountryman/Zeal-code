import "@/lib/errorHandlerInit"; // must be first — patches ErrorUtils before lazy imports
import { useRecapOpen } from '@/hooks/useWeekRecap';
import "@/services/testAccount/boot"; // test account (dev only, off by default): isolates storage before anything reads it
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useRef } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import ErrorBoundary from "@/components/ErrorBoundary";
import { AppProvider, useAppContext } from "@/context/AppContext";
import { SubscriptionProvider, useSubscription } from "@/context/SubscriptionContext";
import { WorkoutTrackingProvider, useWorkoutTracking } from "@/context/WorkoutTrackingContext";
import { SeventyFiveHardProvider } from "@/context/SeventyFiveHardContext";
import HealthAutoSync from "@/components/HealthAutoSync";
import { RunProvider } from "@/context/RunContext";
import LiveActivitySync from "@/components/LiveActivitySync";
import WatchSync from "@/components/WatchSync";
// Register the background run-tracking task at module-scope before any call
// to Location.startLocationUpdatesAsync. This side-effect import is REQUIRED —
// TaskManager.defineTask must run before the OS tries to wake the JS runtime.
import "@/services/runBackgroundTask";
import {
  initNotificationService,
  ACTION_SKIP,
  ACTION_MINUS_15,
  ACTION_PLUS_15,
} from "@/services/notificationService";
import {
  useFonts,
  Outfit_300Light,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
} from "@expo-google-fonts/outfit";
import {
  PlayfairDisplay_500Medium,
  PlayfairDisplay_600SemiBold,
  PlayfairDisplay_700Bold,
} from "@expo-google-fonts/playfair-display";
import { askChoice, notice } from '@/services/confirm';

void SplashScreen.preventAutoHideAsync();

// Suppress specific React 19 / Reanimated warnings
const _originalConsoleError = console.error;
console.error = (...args: Parameters<typeof console.error>) => {
  if (
    typeof args[0] === 'string' &&
    args[0].includes('Accessing element.ref was removed')
  ) {
    return;
  }
  _originalConsoleError(...args);
};

const queryClient = new QueryClient();
const isExpoGo = Constants.executionEnvironment === 'storeClient';

function NotificationHandler() {
  const { adjustRestTimer, cancelRestTimer } = useWorkoutTracking();
  const router = useRouter();
  const hasInitialized = useRef(false);

  useEffect(() => {
    // Community staging uses isolated simulator bundles without push registration.
    if (Constants.expoConfig?.extra?.communityStaging === true) return;
    if (Platform.OS === 'web' || (Platform.OS === 'android' && isExpoGo)) return;
    if (hasInitialized.current) return;
    
    hasInitialized.current = true;
    void initNotificationService().catch(e => {
      __DEV__ && console.log('[NotifHandler] initNotificationService failed:', e);
    });

    let responseSub: { remove: () => void } | null = null;

    const openRecap = () => { useRecapOpen.getState().set(true); router.navigate('/(tabs)'); };

    (async () => {
      try {
        const Notifications = await import('expo-notifications');
        responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
          const actionId = response.actionIdentifier;
          if (actionId === ACTION_SKIP) {
            cancelRestTimer();
          } else if (actionId === ACTION_MINUS_15) {
            adjustRestTimer(-15);
          } else if (actionId === ACTION_PLUS_15) {
            adjustRestTimer(15);
          } else if (response.notification.request.content.data?.type === 'weekly_summary') {
            openRecap();
          }
        });
        // The tap that started the app can arrive before the listener does.
        if (Notifications.getLastNotificationResponse()?.notification.request.content.data?.type === 'weekly_summary') {
          Notifications.clearLastNotificationResponse();
          openRecap();
        }
      } catch (e) {
        __DEV__ && console.log('[NotifHandler] Notification error:', e);
      }
    })();

    return () => {
      responseSub?.remove();
    };
  }, [adjustRestTimer, cancelRestTimer, router]);

  return null;
}

function RootLayoutNav() {
  const { loaded, isLoggedIn, isGuest } = useAppContext();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (!loaded) return;

    // Check if we are currently in the auth/onboarding screens
    const inAuthGroup = segments[0] === "login" || segments[0] === "onboarding" || segments[0] === "auth";

    if (!isLoggedIn && !inAuthGroup) {
      // Redirect to login if NOT logged in and NOT already in auth
      router.replace("/login");
    } else if (isLoggedIn && inAuthGroup && !(isGuest && segments[0] === "login")) {
      // Redirect to home if logged in and trying to go to auth. A guest may open
      // the login screen on purpose, to link an account.
      router.replace("/(tabs)");
    }
  }, [loaded, isLoggedIn, isGuest, segments, router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="login" options={{ animation: "none" }} />
      <Stack.Screen name="auth/callback" options={{ animation: "none" }} />
      <Stack.Screen name="onboarding" options={{ animation: "fade" }} />
      <Stack.Screen
        name="walkthrough"
        options={{ presentation: 'modal', animation: 'slide_from_bottom', gestureEnabled: false }}
      />
      <Stack.Screen
        name="live-track"
        options={{ presentation: 'modal', animation: 'slide_from_bottom', gestureEnabled: false }}
      />
    </Stack>
  );
}

/**
 * After the user lands inside the app (post-login, post-onboarding), check
 * if the walkthrough prompt should fire. Shows a 3-option alert:
 *   - Take the tour    → opens /walkthrough, marks 'completed' on finish
 *   - Skip for now     → leaves state as 'pending', will re-prompt next login
 *   - Don't show again → marks 'never', won't auto-prompt again
 *
 * Manual replay from Settings always works regardless of state.
 */
function WalkthroughPromptHandler() {
  const { loaded, isLoggedIn, onboardingComplete } = useAppContext();
  const router = useRouter();
  const segments = useSegments();
  const promptedRef = useRef(false);

  useEffect(() => {
    if (!loaded || !isLoggedIn || !onboardingComplete) return;
    if (promptedRef.current) return;
    // Only prompt when we're actually inside the tabs (not still in auth/onboarding flow)
    const inAuthGroup = segments[0] === 'login' || segments[0] === 'onboarding';
    if (inAuthGroup) return;

    promptedRef.current = true;

    // Defer slightly so we don't fight the route transition animation
    const timer = setTimeout(async () => {
      const { shouldPromptWalkthrough, setWalkthroughPromptState } = await import(
        '@/services/walkthroughPrompt'
      );
      const should = await shouldPromptWalkthrough();
      if (!should) return;

      askChoice('Want a quick tour?', 'Take a 60-second walkthrough so you know exactly what Zeal+ can do.', [
        { label: 'Don\'t show again', destructive: true, onPress: () => { void setWalkthroughPromptState('never'); } },
        { label: 'Take the tour', onPress: () => router.push('/walkthrough') },
        // Skipping leaves the state as 'pending', so it asks again on the next login.
      ], undefined, 'Skip for now');
    }, 800);

    return () => clearTimeout(timer);
  }, [loaded, isLoggedIn, onboardingComplete, segments, router]);

  return null;
}

function AutoGenerateTodayWorkout() {
  const { loaded, isLoggedIn } = useAppContext();
  const segments = useSegments();
  const tracking = useWorkoutTracking();
  const { proStatusReady } = useSubscription();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    if (!loaded) return;
    if (!isLoggedIn) return;
    if (!proStatusReady) return;

    const inAuthGroup = segments[0] === 'login' || segments[0] === 'onboarding';
    if (inAuthGroup) return;

    startedRef.current = true;
    void tracking.ensureTodayWorkoutGenerated();
  }, [loaded, isLoggedIn, proStatusReady, segments, tracking]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Outfit_300Light,
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
    PlayfairDisplay_500Medium,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  // Diagnostic: surface any fatal JS error caught before React mounted
  useEffect(() => {
    const zealError = (global as any).__zealFatalError;
    if (zealError) {
      (global as any).__zealFatalError = null;
      void notice('Startup Error (Diagnostic)', zealError.message + '\n\n' + String(zealError.stack).substring(0, 500));
    }
  }, []);

  if (!fontsLoaded) return null;

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <QueryClientProvider client={queryClient}>
          <AppProvider>
            <SubscriptionProvider>
              <WorkoutTrackingProvider>
                <SeventyFiveHardProvider>
                  <RunProvider>
                    <BottomSheetModalProvider>
                      <NotificationHandler />
                      <AutoGenerateTodayWorkout />
                      <HealthAutoSync />
                      <WalkthroughPromptHandler />
                      <LiveActivitySync />
                      <WatchSync />
                      <RootLayoutNav />
                    </BottomSheetModalProvider>
                  </RunProvider>
                </SeventyFiveHardProvider>
              </WorkoutTrackingProvider>
            </SubscriptionProvider>
          </AppProvider>
        </QueryClientProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
