import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from './theme';

/** A full-height form: content scrolls, the actions stay at the bottom. */
export function SheetScreen({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 20 }}>
        {children}
      </ScrollView>
      <View
        style={{
          paddingHorizontal: 20, paddingTop: 10, gap: 6,
          paddingBottom: Math.max(insets.bottom, 16),
        }}>
        {actions}
      </View>
    </KeyboardAvoidingView>
  );
}
