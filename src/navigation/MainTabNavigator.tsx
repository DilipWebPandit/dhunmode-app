import React from 'react';

import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

// Screens
import BlockList from '../screens/BlockList';
import SettingsScreen from '../screens/SettingsScreen';
import FocusScreen from '../screens/FocusScreen';
import History from '../screens/History';

// icons import
import { Ban, Sun, Timer, CircleLetterO } from 'lucide-react-native';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

const MainTabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#16A34A',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: {
          height: 65,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
      }}
    >
      <Tab.Screen
        name="focusScreen"
        component={FocusScreen}
        options={{
          title: 'Focus',
          tabBarIcon: ({ color, size }) => <CircleLetterO color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="blocklist"
        component={BlockList}
        options={{
          title: 'Blocklist',
          tabBarIcon: ({ color, size }) => <Ban color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="history"
        component={History}
        options={{
          title: 'History',
          tabBarIcon: ({ color, size }) => <Timer color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="settings"
        component={SettingsScreen}
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Sun color={color} size={size} />,
        }}
      />
    </Tab.Navigator>
  );
};

export default MainTabNavigator;
