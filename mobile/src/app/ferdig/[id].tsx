import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BookHeader } from '@/components/BookHeader';
import { DayRow, NoteRow, TimeRow, useOpenRow } from '@/components/fields';
import { SheetScreen } from '@/components/SheetScreen';
import { colors } from '@/components/theme';
import { Button, ErrorText, Text } from '@/components/ui';
import * as api from '@/lib/api';
import { toDateString } from '@/lib/format';
import { endPosition, gain, gainText, position, sessionPayload } from '@/lib/reading';
import type { Book } from '@/lib/types';
import { useLibrary } from '@/state/library';
import { clearTimer, useTimer } from '@/state/timer';

export default function FinishScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const book = useLibrary().books.find((b) => b.id === Number(id));
  return book ? <FinishForm book={book} /> : null;
}

function FinishForm({ book }: { book: Book }) {
  const router = useRouter();
  const { books, refresh } = useLibrary();
  const timer = useTimer(book.id);
  const row = useOpenRow();
  const [date, setDate] = useState(() => toDateString(new Date()));
  const [typedMinutes, setTypedMinutes] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [sessionSaved, setSessionSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audiobook = book.format === 'audiobook';
  const minutes = audiobook ? null : (typedMinutes ?? (timer.minutes || null));
  const end = endPosition(book);
  const left = end !== null && end > position(book) ? gain(book, end) : null;
  const year = date.slice(0, 4);
  const number =
    books.filter((b) => b.id !== book.id && b.status === 'read' && b.finish_date?.startsWith(year)).length + 1;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      // If the second request fails, trying again must not log the last pages twice
      if (!sessionSaved && (left || minutes || notes.trim())) {
        const to = end ?? position(book);
        await api.createSession(sessionPayload(book, { to, date, minutes, notes }));
        setSessionSaved(true);
      }
      await api.updateBook(book.id, { status: 'read', finishDate: date });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
      return;
    }
    await clearTimer(book.id).catch(() => {});
    router.back();
    refresh();
  };

  return (
    <SheetScreen
      actions={
        <>
          {error && <ErrorText>{error}</ErrorText>}
          <Button label="Lagre som lest" onPress={save} busy={saving} />
        </>
      }>
      <BookHeader book={book} title={`Ferdig med ${book.name}`} onClose={() => router.back()} />
      <Text weight="semibold" size={17} style={{ marginTop: 22 }}>
        Bok nummer {number} i {year}
      </Text>
      <View style={{ marginTop: 22, borderTopWidth: 1, borderColor: colors.line }}>
        <DayRow label="Ferdig" value={date} onChange={setDate} toggle={row('day')} />
        {!audiobook && (
          <TimeRow
            label="Tid på siste økt"
            value={typedMinutes}
            onChange={setTypedMinutes}
            timer={timer}
            toggle={row('time')}
          />
        )}
        <NoteRow value={notes} onChange={setNotes} toggle={row('note')} />
      </View>
      {left && (
        <Text color={colors.muted} style={{ marginTop: 14 }}>
          {left.unit === 'pages'
            ? left.amount === 1
              ? 'Den siste sida blir logga på same dag.'
              : `Dei siste ${left.amount} sidene blir logga på same dag.`
            : `Dei siste ${gainText(left)} blir logga på same dag.`}
        </Text>
      )}
    </SheetScreen>
  );
}
