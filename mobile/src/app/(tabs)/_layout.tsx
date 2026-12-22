import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icons';
import { colors, fonts } from '@/components/theme';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 13 },
        tabBarStyle: {
          height: 60 + insets.bottom, paddingTop: 4,
          backgroundColor: colors.surface, borderTopColor: colors.line,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Les no', tabBarIcon: ({ color }) => <Icon name="paper" color={String(color)} /> }}
      />
      <Tabs.Screen
        name="boker"
        options={{ title: 'Bøker', tabBarIcon: ({ color }) => <Icon name="list" color={String(color)} /> }}
      />
    </Tabs>
  );
}
