import { useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLibrary } from '@/state/library';

import { colors } from './theme';
import { Text } from './ui';

/** A tab screen: pull to refresh, and a notice when the last refresh failed. */
export function Refreshable({ children }: { children: ReactNode }) {
  const { refresh, error } = useLibrary();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 12 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await refresh();
            setRefreshing(false);
          }}
        />
      }>
      {error && (
        <View
          accessibilityRole="alert"
          style={{ marginHorizontal: 20, marginBottom: 12, padding: 12, borderRadius: 10, backgroundColor: colors.fill }}>
          <Text weight="semibold">Viser det som var her sist.</Text>
          <Text size={15}>{error}</Text>
        </View>
      )}
      {children}
    </ScrollView>
  );
}
