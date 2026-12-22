import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BookCard } from '@/components/BookCard';
import { Icon } from '@/components/icons';
import { Refreshable } from '@/components/Refreshable';
import { colors } from '@/components/theme';
import { Text, TextButton, Title } from '@/components/ui';
import { FORMAT_NAMES, formatDay, formatMinutes, monthName, toDateString } from '@/lib/format';
import { groupByDay, readingNow, summary, toEntries, type Entry } from '@/lib/reading';
import { useLibrary } from '@/state/library';

const BOOKS_SHOWN = 3;
const DAYS_SHOWN = 14;

export default function Home() {
  const { books, sessions } = useLibrary();
  const router = useRouter();
  const [days, setDays] = useState(DAYS_SHOWN);

  const now = new Date();
  const reading = readingNow(books, sessions);
  const entries = toEntries(books, sessions);
  const month = toDateString(now).slice(0, 7);
  const thisMonth = entries.filter((e) => e.date.startsWith(month));
  const groups = groupByDay(entries);

  return (
    <Refreshable>
      <View style={{ paddingHorizontal: 20 }}>
        <Title>Les no</Title>
        <View style={{ gap: 8, marginTop: 14 }}>
          {reading.slice(0, BOOKS_SHOWN).map(({ book }) => <BookCard key={book.id} book={book} />)}
          {!reading.length && (
            <Text size={17} color={colors.muted}>
              Du les ingen bøker akkurat no. Finn ei under «Vil lesa» og trykk «Start».
            </Text>
          )}
        </View>
        {reading.length > BOOKS_SHOWN || !reading.length ? (
          <TextButton
            label={reading.length ? `Vis alle ${reading.length} bøkene du les` : 'Vis «Vil lesa»'}
            onPress={() =>
              router.navigate({ pathname: '/boker', params: { vis: reading.length ? 'reading' : 'want' } })
            }
          />
        ) : (
          <View style={{ height: 16 }} />
        )}
      </View>

      <View style={styles.log}>
        <View style={styles.logHead}>
          <Title size={22}>{monthName(now)}</Title>
          <Text weight="semibold">{summary(thisMonth)}</Text>
        </View>
        {!thisMonth.length && (
          <Text color={colors.muted} style={{ marginTop: 6 }}>Ingen økter denne månaden enno.</Text>
        )}
        {groups.slice(0, days).map((group) => (
          <View key={group.date}>
            <Text accessibilityRole="header" weight="bold" size={14} color={colors.muted} style={styles.day}>
              {formatDay(group.date, now)}
            </Text>
            {group.entries.map((entry) => <EntryRow key={entry.id} entry={entry} />)}
          </View>
        ))}
        {groups.length > days && (
          <TextButton label="Vis fleire" onPress={() => setDays(days + DAYS_SHOWN)} />
        )}
      </View>
    </Refreshable>
  );
}

function EntryRow({ entry }: { entry: Entry }) {
  const { book, range, pages, minutes } = entry;
  const time = minutes ? formatMinutes(minutes) : '';
  return (
    <View
      accessible
      accessibilityLabel={[
        book.name, FORMAT_NAMES[book.format], range, pages ? `${pages} sider` : '', time,
      ].filter(Boolean).join(', ')}
      style={styles.entry}>
      <Icon name={book.format} size={20} color={colors.muted} />
      <View style={{ flex: 1 }}>
        <Text weight="semibold" numberOfLines={1}>{book.name}</Text>
        {range ? <Text size={14} color={colors.muted}>{range}</Text> : null}
      </View>
      {pages ? <Text weight="bold">{pages} s.</Text> : null}
      <Text style={styles.time}>{time}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  log: {
    flexGrow: 1, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.line,
    paddingHorizontal: 20, paddingTop: 14, paddingBottom: 24,
  },
  logHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  day: { paddingTop: 12, paddingBottom: 5 },
  entry: {
    minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10,
    borderTopWidth: 1, borderColor: colors.line, paddingVertical: 6,
  },
  time: { minWidth: 58, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
