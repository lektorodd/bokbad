import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { FORMAT_NAMES } from '@/lib/format';
import { progress, progressText } from '@/lib/reading';
import type { Book } from '@/lib/types';

import { Cover } from './Cover';
import { Icon } from './icons';
import { colors } from './theme';
import { Button, Text } from './ui';

/** A book in progress with its log button. */
export function BookCard({ book }: { book: Book }) {
  const router = useRouter();
  const { now, of } = progressText(book);
  return (
    <View style={styles.card}>
      <Cover book={book} />
      <View
        accessible
        accessibilityLabel={`${book.name}, ${FORMAT_NAMES[book.format]}, ${now} ${of}`}
        style={{ flex: 1 }}>
        <View style={styles.name}>
          <Text weight="bold" size={18} numberOfLines={2} style={{ flexShrink: 1 }}>{book.name}</Text>
          <Icon name={book.format} size={18} color={colors.muted} />
        </View>
        <Text size={15} color={colors.muted} style={{ marginTop: 2, marginBottom: 7 }}>
          <Text weight="bold" size={17}>{now}</Text> {of}
        </Text>
        <View style={styles.track}>
          <View style={[styles.bar, { width: `${progress(book) * 100}%` }]} />
        </View>
      </View>
      <Button
        label="Logg"
        size={17}
        accessibilityLabel={`Logg ${book.name}`}
        onPress={() => router.push({ pathname: '/logg/[id]', params: { id: book.id } })}
        style={{ width: 78, minHeight: 50, borderRadius: 10 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 12,
    borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.surface,
  },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  track: { height: 5, borderRadius: 5, backgroundColor: colors.fill, overflow: 'hidden' },
  bar: { height: 5, borderRadius: 5, backgroundColor: colors.accent },
});
