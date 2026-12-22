import {
  Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold, useFonts,
} from '@expo-google-fonts/figtree';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { LibraryProvider, useLibrary } from '@/state/library';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <LibraryProvider>
      <StatusBar style="dark" />
      <Screens />
    </LibraryProvider>
  );
}

function Screens() {
  const { starting, user } = useLibrary();
  const [fontsLoaded, fontError] = useFonts({
    Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold,
  });
  const ready = !starting && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="logg/[id]" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="ferdig/[id]" options={{ presentation: 'fullScreenModal' }} />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}
