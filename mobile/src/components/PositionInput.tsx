import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { formatMinutes } from '@/lib/format';
import { endPosition, position } from '@/lib/reading';
import type { Book } from '@/lib/types';

import { Icon } from './icons';
import { colors, fonts } from './theme';
import { Chip, Text } from './ui';

const SETUP = {
  paper: { question: 'Kva side er du på no?', step: 1, quick: [[5, '+5'], [10, '+10'], [25, '+25']] },
  ebook: {
    question: 'Kor mange prosent er du på?', step: 1, quick: [[2, '+2 %'], [5, '+5 %'], [10, '+10 %']],
  },
  audiobook: {
    question: 'Kor langt har du lytta?', step: 5,
    quick: [[15, '+15 min'], [30, '+30 min'], [60, '+1 time']],
  },
} as const;

/** Page, percent or time. Step with the buttons, or tap the number and type. */
export function PositionInput({
  book, value, onChange,
}: { book: Book; value: number; onChange: (value: number) => void }) {
  const { question, step, quick } = SETUP[book.format];
  const [typing, setTyping] = useState(false);
  const min = position(book);
  const max = endPosition(book) ?? Infinity;
  // Buttons stay within the book. Typed numbers are checked by the screen.
  const set = (n: number) => {
    setTyping(false);
    onChange(Math.max(min, Math.min(max, n)));
  };

  return (
    <View style={{ marginTop: 30 }}>
      <Text weight="bold" size={18}>{question}</Text>
      <View style={[styles.line, { marginTop: 12, gap: 10 }]}>
        <Step icon="minus" label="Mindre" onPress={() => set(value - step)} />
        {typing ? (
          <Typed
            audiobook={book.format === 'audiobook'}
            value={value}
            onChange={onChange}
            onDone={() => setTyping(false)}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Trykk for å skriva inn"
            onPress={() => setTyping(true)}
            style={styles.box}>
            <Text weight="heavy" size={book.format === 'audiobook' ? 32 : 44} maxFontSizeMultiplier={1.2} adjustsFontSizeToFit numberOfLines={1}>
              {book.format === 'audiobook' ? formatMinutes(value) : book.format === 'ebook' ? `${value} %` : value}
            </Text>
          </Pressable>
        )}
        <Step icon="plus" label="Meir" onPress={() => set(value + step)} />
      </View>
      <View style={[styles.line, { marginTop: 10, gap: 8 }]}>
        {quick.map(([amount, label]) => (
          <Chip
            key={amount}
            label={label}
            style={{ flex: 1, paddingHorizontal: 4 }}
            onPress={() => set(value + amount)}
          />
        ))}
      </View>
    </View>
  );
}

function Step({ icon, label, onPress }: { icon: 'plus' | 'minus'; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={26} />
    </Pressable>
  );
}

/** Every keystroke counts, so saving never uses an old number. */
function Typed({
  audiobook, value, onChange, onDone,
}: { audiobook: boolean; value: number; onChange: (value: number) => void; onDone: () => void }) {
  // Audiobooks are typed as hours and minutes, the rest as one number
  const [hours, setHours] = useState(String(Math.floor(value / 60)));
  const [rest, setRest] = useState(String(audiobook ? value % 60 : value));
  const number = (text: string) => parseInt(text, 10) || 0;
  const change = (h: string, r: string) => {
    setHours(h);
    setRest(r);
    onChange(audiobook ? number(h) * 60 + number(r) : number(r));
  };
  const common = {
    selectTextOnFocus: true,
    keyboardType: 'number-pad',
    maxLength: 5,
    // With two fields, leaving one of them is not finishing
    onBlur: audiobook ? undefined : onDone,
    onSubmitEditing: onDone,
    style: [styles.typed, { fontSize: audiobook ? 28 : 40 }],
  } as const;
  const digits = (text: string) => text.replace(/\D/g, '');
  return (
    <View style={[styles.box, { flexDirection: 'row', gap: 4 }]}>
      {audiobook && (
        <>
          <TextInput
            {...common}
            autoFocus
            accessibilityLabel="Timar"
            value={hours}
            onChangeText={(t) => change(digits(t), rest)}
          />
          <Text weight="bold" size={18}>t</Text>
        </>
      )}
      <TextInput
        {...common}
        autoFocus={!audiobook}
        accessibilityLabel={audiobook ? 'Minutt' : 'Tal'}
        value={rest}
        onChangeText={(t) => change(hours, digits(t))}
      />
      {audiobook && <Text weight="bold" size={18}>min</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  step: {
    width: 60, height: 76, borderRadius: 14, backgroundColor: colors.fill,
    alignItems: 'center', justifyContent: 'center',
  },
  box: {
    flex: 1, height: 76, borderWidth: 2, borderColor: colors.accent, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6,
  },
  typed: {
    flex: 1, minWidth: 0, height: 60, padding: 0, textAlign: 'center',
    fontFamily: fonts.heavy, color: colors.text,
  },
});
