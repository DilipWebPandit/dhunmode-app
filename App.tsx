import { useEffect, useState } from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, View, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import NewHomeScreen from './src/screens/NewHomeScreen';
import PermissionsScreen from './src/screens/PermissionsScreen';
import RegistrationForm from './src/screens/RegistrationForm';
import MainTabNavigator from './src/navigation/MainTabNavigator';
import BlockedScreen from './src/screens/BlockedScreen';
import FaqScreen from './src/screens/FaqScreen';
import ContactUsScreen from './src/screens/ContactUsScreen';
import DeleteAccountScreen from './src/screens/DeleteAccountScreen';
import type { RootStackParamList } from './src/navigation/types';
import { getMe } from './src/api/authApi';
import { ApiError } from './src/api/http';
import { clearSession, getUser, restoreSession, setSession } from './src/api/session';
import { colors } from './src/theme/colors';

const Stack = createNativeStackNavigator<RootStackParamList>();

function App() {
  const isDarkMode = useColorScheme() === 'dark';
  const [bootstrapped, setBootstrapped] = useState(false);
  const [initialRoute, setInitialRoute] = useState<'home' | 'mainTabs'>('home');

  // Restores a saved session (session.ts, Keychain-backed) and, since a token can be revoked
  // server-side without this device's own copy knowing (password reset, logged out elsewhere),
  // confirms it still works before trusting it enough to skip straight past the Welcome screen.
  useEffect(() => {
    (async () => {
      const restored = await restoreSession();
      if (restored) {
        try {
          const { user } = await getMe();
          await setSession(user, restored.token);
        } catch (err) {
          // Only an explicit rejection (expired/invalid token) signs the device out. A network
          // error just means this check couldn't run right now — forcing a fresh login because
          // the phone happened to be offline at launch would be worse than quietly trusting the
          // restored session and letting the next real request fail if it's actually invalid.
          if (err instanceof ApiError && err.code !== 'network_error') {
            await clearSession();
          }
        }
        if (getUser()) setInitialRoute('mainTabs');
      }
      setBootstrapped(true);
    })();
  }, []);

  if (!bootstrapped) {
    return (
      <SafeAreaProvider>
        <View style={styles.bootstrapping}>
          <ActivityIndicator color={colors.brand600} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName={initialRoute}>
          <Stack.Screen name="home" component={NewHomeScreen} />
          <Stack.Screen name="permissions" component={PermissionsScreen} />
          <Stack.Screen name="registrationForm" component={RegistrationForm} />
          <Stack.Screen name="mainTabs" component={MainTabNavigator} />
          <Stack.Screen name="blocked" component={BlockedScreen} />
          <Stack.Screen name="faq" component={FaqScreen} />
          <Stack.Screen name="contactUs" component={ContactUsScreen} />
          <Stack.Screen name="deleteAccount" component={DeleteAccountScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

export default App;

const styles = StyleSheet.create({
  bootstrapping: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas },
});
