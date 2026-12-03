import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

// Single source of truth for every screen name in both navigators. Both the navigators
// (App.tsx, MainTabNavigator.tsx) and each screen's own props type import this, so a
// typo or a renamed screen shows up as a TypeScript error immediately instead of a
// silent runtime bug (exactly what happened with the "naigiation" typo this file
// replaces).
export type MainTabParamList = {
  focusScreen: undefined;
  blocklist: undefined;
  history: undefined;
  settings: undefined;
};

export type RootStackParamList = {
  home: undefined;
  permissions: undefined;
  registrationForm: undefined;
  // NavigatorScreenParams so a screen outside the tab navigator (BlockedScreen) can
  // jump straight to one of its tabs: navigate('mainTabs', { screen: 'focusScreen' }).
  mainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  // The full-screen "blocked during focus" takeover — not reachable yet from real
  // blocking (that's native Phase 3 work), only from the preview hook on FocusScreen.
  blocked: { domain: string; endsAt: number; attemptCount: number };
  // Settings' Help & About section. Privacy policy/Terms open the real website pages
  // (Linking.openURL) instead of a route — legal text lives in one place (focus-mode-web),
  // not forked into the app, so it can't drift out of sync with what's actually published.
  faq: undefined;
  contactUs: undefined;
  // Settings → Delete account (Google Play requires in-app account deletion).
  deleteAccount: undefined;
};

// For a screen that lives inside MainTabNavigator but also needs to reach a root-stack
// -only route (FocusScreen does both: it jumps to the sibling "blocklist" tab AND pushes
// "blocked", which only the root Stack.Navigator knows about).
export type MainTabScreenProps<T extends keyof MainTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;
