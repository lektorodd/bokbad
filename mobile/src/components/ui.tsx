import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text as RNText, View,
  type StyleProp, type TextProps, type ViewStyle,
} from 'react-native';

import { colors, fonts } from './theme';
import { Icon } from './icons';

export function Text({
  weight = 'regular', size = 16, color = colors.text, style, ...props
}: TextProps & { weight?: keyof typeof fonts; size?: number; color?: string }) {
  return <RNText {...props} style={[{ fontFamily: fonts[weight], fontSize: size, color }, style]} />;
}

export function Title({ children, size = 32 }: { children: ReactNode; size?: number }) {
  return (
    <Text
      accessibilityRole="header"
      weight="heavy"
      size={size}
      style={{ letterSpacing: -0.02 * size, lineHeight: size * 1.15, flexShrink: 1 }}>
      {children}
    </Text>
  );
}

export function Button({
  label, onPress, disabled, busy, style, size = 18, accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: number;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, style, pressed && styles.pressed, disabled && styles.disabled,
      ]}>
      {busy ? (
        <ActivityIndicator color={colors.surface} />
      ) : (
        <Text weight="bold" size={size} color={colors.surface}>{label}</Text>
      )}
    </Pressable>
  );
}

export function TextButton({
  label, onPress, disabled,
}: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
      <Text weight="bold" size={17} color={colors.accent}>{label}</Text>
    </Pressable>
  );
}

/** An outlined choice, filled when selected. */
export function Chip({
  label, selected, onPress, style,
}: { label: string; selected?: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip, selected && styles.chipSelected, style, pressed && styles.pressed,
      ]}>
      <Text weight="semibold" color={selected ? colors.surface : colors.text}>{label}</Text>
    </Pressable>
  );
}

export function CloseButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Lukk"
      onPress={onPress}
      style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
      <Icon name="close" />
    </Pressable>
  );
}

/** A form row. Tapping it opens its editor below. */
export function Row({
  label, value, open, onPress, children,
}: { label: string; value: string; open: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityState={{ expanded: open }}
        onPress={onPress}
        style={styles.rowHead}>
        <Text size={17} color={colors.muted}>{label}</Text>
        <Text weight="semibold" size={17} numberOfLines={1} style={{ flexShrink: 1 }}>{value}</Text>
      </Pressable>
      {open && <View style={{ paddingBottom: 14 }}>{children}</View>}
    </View>
  );
}

export function ErrorText({ children }: { children: string }) {
  return (
    <Text accessibilityRole="alert" weight="semibold" color={colors.error}>{children}</Text>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56, borderRadius: 12, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
  },
  textButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  chip: {
    minHeight: 46, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1,
    borderColor: colors.control, backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  close: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  row: { borderBottomWidth: 1, borderColor: colors.line },
  rowHead: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 16,
  },
});
