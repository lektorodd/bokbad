import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BookHeader } from '@/components/BookHeader';
import { DayRow, NoteRow, TimeRow, useOpenRow } from '@/components/fields';
import { PositionInput } from '@/components/PositionInput';
import { SheetScreen } from '@/components/SheetScreen';
import { colors } from '@/components/theme';
import { Button, ErrorText, Text, TextButton } from '@/components/ui';
import * as api from '@/lib/api';
import { toDateString } from '@/lib/format';
import { endPosition, gain, gainText, position, progressText, sessionPayload } from '@/lib/reading';
import type { Book } from '@/lib/types';
import { useLibrary } from '@/state/library';
import { clearTimer, useTimer } from '@/state/timer';

export default function LogScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const book = useLibrary().books.find((b) => b.id === Number(id));
  // Keyed on the position, so the form starts over if the book changes underneath
  return book ? <LogForm key={`${book.id}-${position(book)}`} book={book} /> : null;
}

function LogForm({ book }: { book: Book }) {
  const router = useRouter();
  const { refresh } = useLibrary();
  const timer = useTimer(book.id);
  const row = useOpenRow();
  const [to, setTo] = useState(position(book));
  const [date, setDate] = useState(() => toDateString(new Date()));
  const [typedMinutes, setTypedMinutes] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audiobook = book.format === 'audiobook';
  const minutes = audiobook ? null : (typedMinutes ?? (timer.minutes || null));
  const end = endPosition(book);
  const tooLow = to < position(book);
  const tooHigh = end !== null && to > end;
  const added = gain(book, to);
  const moved = to > position(book);
  const text = gainText(added);
  const nothing = !moved && !minutes && !notes.trim();

  let status = moved ? `${book.format === 'ebook' ? 'Om lag ' : ''}${text} sidan sist` : 'Ikkje noko nytt enno';
  if (tooLow) status = `Du er alt på ${progressText(book).now.toLowerCase()}`;
  if (tooHigh) status = 'Det er lenger enn boka';

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.createSession(sessionPayload(book, { to, date, minutes, notes }));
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
          <Button
            label={moved && !tooHigh ? `Lagre ${text}` : 'Lagre'}
            onPress={save}
            busy={saving}
            disabled={nothing || tooLow || tooHigh}
          />
          <TextButton
            label="Eg er ferdig med boka"
            disabled={saving}
            onPress={() => router.replace({ pathname: '/ferdig/[id]', params: { id: book.id } })}
          />
        </>
      }>
      <BookHeader book={book} onClose={() => router.back()} />
      <PositionInput book={book} value={to} onChange={setTo} />
      <Text
        accessibilityLiveRegion="polite"
        weight="bold"
        size={18}
        color={tooLow || tooHigh ? colors.error : moved ? colors.accent : colors.muted}
        style={{ marginTop: 14 }}>
        {status}
      </Text>
      <View style={{ marginTop: 22, borderTopWidth: 1, borderColor: colors.line }}>
        {!audiobook && (
          <TimeRow value={typedMinutes} onChange={setTypedMinutes} timer={timer} toggle={row('time')} />
        )}
        <DayRow value={date} onChange={setDate} toggle={row('day')} />
        <NoteRow value={notes} onChange={setNotes} toggle={row('note')} />
      </View>
      {audiobook && (
        <Text color={colors.muted} style={{ marginTop: 14 }}>Lytta tid blir rekna ut frå posisjonen.</Text>
      )}
    </SheetScreen>
  );
}
