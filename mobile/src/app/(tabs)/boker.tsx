import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BookCard } from '@/components/BookCard';
import { Cover } from '@/components/Cover';
import { Icon } from '@/components/icons';
import { Refreshable } from '@/components/Refreshable';
import { colors } from '@/components/theme';
import { Button, ErrorText, Text, TextButton, Title } from '@/components/ui';
import * as api from '@/lib/api';
import { FORMAT_NAMES, formatMinutes, formatShortDate, toDateString } from '@/lib/format';
import { groupByFinishYear, groupByLastRead, readingNow } from '@/lib/reading';
import type { Book } from '@/lib/types';
import { useLibrary } from '@/state/library';

type Shelf = 'read' | 'reading' | 'want';

export default function Books() {
  const { books, sessions, user, logout } = useLibrary();
  const router = useRouter();
  // In the address, so "Vis alle" on the front page can choose the shelf
  const { vis } = useLocalSearchParams<{ vis?: Shelf }>();
  const shelf = vis ?? 'reading';
  const [error, setError] = useState<string | null>(null);

  const reading = readingNow(books, sessions);
  const want = [
    ...books.filter((b) => b.status === 'up-next'),
    ...books.filter((b) => b.status === 'want-to-read'),
  ];
  const years = groupByFinishYear(books);
  const shelves: { id: Shelf; label: string; count: number }[] = [
    { id: 'read', label: 'Lesne', count: years.reduce((sum, y) => sum + y.books.length, 0) },
    { id: 'reading', label: 'Les no', count: reading.length },
    { id: 'want', label: 'Vil lesa', count: want.length },
  ];
  const empty = !shelves.find((s) => s.id === shelf)?.count;

  return (
    <Refreshable>
      <View style={{ paddingHorizontal: 20, paddingBottom: 24 }}>
        <Title>Bøker</Title>
        <View accessibilityRole="tablist" style={styles.segments}>
          {shelves.map((s) => (
            <Pressable
              key={s.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: s.id === shelf }}
              onPress={() => router.setParams({ vis: s.id })}
              style={[styles.segment, s.id === shelf && { backgroundColor: colors.accent }]}>
              <Text
                weight="semibold"
                size={15}
                color={s.id === shelf ? colors.surface : colors.text}
                maxFontSizeMultiplier={1.3}>
                {s.label} {s.count}
              </Text>
            </Pressable>
          ))}
        </View>

        {error && <View style={{ marginTop: 14 }}><ErrorText>{error}</ErrorText></View>}
        {empty && (
          <Text size={17} color={colors.muted} style={{ marginTop: 20 }}>Ingen bøker her enno.</Text>
        )}

        {shelf === 'reading' &&
          groupByLastRead(reading, new Date()).map((group) => (
            <View key={group.title}>
              <Text accessibilityRole="header" weight="bold" size={15} color={colors.muted} style={styles.heading}>
                {group.title}
              </Text>
              <View style={{ gap: 8 }}>
                {group.books.map(({ book }) => <BookCard key={book.id} book={book} />)}
              </View>
            </View>
          ))}

        {shelf === 'read' &&
          years.map(({ year, books: list }) => (
            <View key={year}>
              <View style={styles.year}>
                <Text accessibilityRole="header" weight="bold" size={18}>{year}</Text>
                <Text color={colors.muted}>{countFormats(list)}</Text>
              </View>
              {list.map((book) => (
                <BookRow key={book.id} book={book}>
                  <Text size={15} color={colors.muted}>
                    {book.finish_date ? formatShortDate(book.finish_date, book.finish_date_precision) : ''}
                  </Text>
                </BookRow>
              ))}
            </View>
          ))}

        {shelf === 'want' && (
          <View style={{ marginTop: 14 }}>
            {want.map((book) => (
              <BookRow key={book.id} book={book}>
                <StartButton book={book} onError={setError} />
              </BookRow>
            ))}
          </View>
        )}

        <View style={{ marginTop: 32, alignItems: 'center' }}>
          <Text size={15} color={colors.muted}>Innlogga som {user?.username}</Text>
          <TextButton
            label="Logg ut"
            onPress={() => logout().catch((e) => setError(e.message))}
          />
        </View>
      </View>
    </Refreshable>
  );
}

function StartButton({ book, onError }: { book: Book; onError: (message: string | null) => void }) {
  const { refresh } = useLibrary();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    onError(null);
    try {
      await api.updateBook(book.id, { status: 'reading', startDate: toDateString(new Date()) });
      await refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  return (
    <Button
      label="Start"
      size={16}
      busy={busy}
      accessibilityLabel={`Start på ${book.name}`}
      onPress={start}
      style={{ width: 72, minHeight: 44, borderRadius: 10 }}
    />
  );
}

function BookRow({ book, children }: { book: Book; children: React.ReactNode }) {
  const length =
    book.format === 'audiobook'
      ? book.total_duration_min && formatMinutes(book.total_duration_min)
      : book.total_pages && `${book.total_pages} sider`;
  return (
    <View style={styles.book}>
      <Cover book={book} width={42} />
      <View style={{ flex: 1 }}>
        <Text weight="bold" size={17} numberOfLines={2}>{book.name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <Icon name={book.format} size={18} color={colors.muted} />
          <Text size={15} color={colors.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
            {FORMAT_NAMES[book.format]}{length ? `, ${length}` : ''}
          </Text>
        </View>
      </View>
      {children}
    </View>
  );
}

function countFormats(books: Book[]): string {
  const count = (format: Book['format']) => books.filter((b) => b.format === format).length;
  return (
    [[count('paper'), 'papir'], [count('ebook'), 'e-bok'], [count('audiobook'), 'lyd']] as const
  )
    .filter(([n]) => n)
    .map(([n, name]) => `${n} ${name}`)
    .join(', ');
}

const styles = StyleSheet.create({
  segments: {
    flexDirection: 'row', marginTop: 14, borderWidth: 1, borderColor: colors.control,
    borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface,
  },
  segment: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  heading: { paddingTop: 18, paddingBottom: 8 },
  year: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
    paddingTop: 20, paddingBottom: 10,
  },
  book: {
    flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10,
    borderTopWidth: 1, borderColor: colors.line,
  },
});
