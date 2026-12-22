import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/components/theme';
import { Button, ErrorText, Text, Title } from '@/components/ui';
import { useLibrary } from '@/state/library';

export default function Login() {
  const { login, error: startError } = useLibrary();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const ready = !!username.trim() && !!password;

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const shownError = error ?? startError;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + 72, paddingHorizontal: 20, paddingBottom: 24 }}>
        <Title size={40}>Bokbad</Title>
        <Text size={17} color={colors.muted} style={{ marginTop: 6, marginBottom: 32 }}>
          Logg inn med same brukar som på nettsida.
        </Text>
        <Text weight="bold" style={styles.label}>Brukarnamn</Text>
        <TextInput
          accessibilityLabel="Brukarnamn"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          value={username}
          onChangeText={setUsername}
          onSubmitEditing={() => passwordRef.current?.focus()}
          style={styles.input}
        />
        <Text weight="bold" style={styles.label}>Passord</Text>
        <TextInput
          ref={passwordRef}
          accessibilityLabel="Passord"
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={submit}
          style={styles.input}
        />
        <View style={{ marginTop: 8, gap: 14 }}>
          {shownError ? <ErrorText>{shownError}</ErrorText> : null}
          <Button label="Logg inn" onPress={submit} busy={busy} disabled={!ready} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 6 },
  input: {
    minHeight: 52, marginBottom: 18, paddingHorizontal: 14, borderWidth: 1,
    borderColor: colors.control, borderRadius: 10, fontFamily: fonts.regular, fontSize: 17,
    color: colors.text,
  },
});
