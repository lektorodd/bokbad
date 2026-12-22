import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { dateDaysAgo, formatDay } from '@/lib/format';
import type { useTimer } from '@/state/timer';

import { colors, fonts } from './theme';
import { Chip, Row, Text } from './ui';

const DAYS_BACK = 60;
const QUICK_MINUTES = [10, 15, 20, 30, 45, 60];

/** One row is open at a time. */
export function useOpenRow() {
  const [open, setOpen] = useState<string | null>(null);
  return (name: string) => ({
    open: open === name,
    onPress: () => setOpen(open === name ? null : name),
  });
}

type Toggle = ReturnType<ReturnType<typeof useOpenRow>>;

export function DayRow({
  label = 'Dag', value, onChange, toggle,
}: { label?: string; value: string; onChange: (date: string) => void; toggle: Toggle }) {
  const now = new Date();
  return (
    <Row label={label} value={formatDay(value, now)} {...toggle}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {Array.from({ length: DAYS_BACK }, (_, i) => dateDaysAgo(i, now)).map((date) => (
          <Chip
            key={date}
            label={formatDay(date, now)}
            selected={date === value}
            onPress={() => {
              onChange(date);
              toggle.onPress();
            }}
          />
        ))}
      </ScrollView>
    </Row>
  );
}

export function TimeRow({
  label = 'Tid', value, onChange, timer, toggle,
}: {
  label?: string;
  value: number | null;
  onChange: (minutes: number | null) => void;
  timer: ReturnType<typeof useTimer>;
  toggle: Toggle;
}) {
  // A typed time replaces the timer
  const choose = (minutes: number | null) => {
    timer.reset();
    onChange(minutes);
  };
  const minutes = value ?? (timer.minutes || null);
  const clock = `${Math.floor(timer.seconds / 60)}:${String(timer.seconds % 60).padStart(2, '0')}`;
  const shown = timer.running ? clock : minutes ? `${minutes} min` : 'Legg til';
  return (
    <Row label={label} value={shown} {...toggle}>
      <View style={styles.wrap}>
        {QUICK_MINUTES.map((m) => (
          <Chip key={m} label={`${m} min`} selected={minutes === m && !timer.running} onPress={() => choose(m)} />
        ))}
      </View>
      <View style={[styles.wrap, { alignItems: 'center' }]}>
        <TextInput
          accessibilityLabel="Minutt"
          keyboardType="number-pad"
          maxLength={4}
          placeholder="Anna"
          placeholderTextColor={colors.muted}
          value={timer.running || minutes === null ? '' : String(minutes)}
          onChangeText={(text) => choose(parseInt(text.replace(/\D/g, ''), 10) || null)}
          style={[styles.input, { width: 78, textAlign: 'center' }]}
        />
        <Text color={colors.muted}>min</Text>
        <Chip
          label={timer.running ? 'Stopp tidtakaren' : 'Start tidtakaren'}
          style={{ flex: 1 }}
          onPress={() => {
            if (timer.running) return timer.stop();
            onChange(null);
            timer.start();
          }}
        />
      </View>
    </Row>
  );
}

export function NoteRow({
  value, onChange, toggle,
}: { value: string; onChange: (text: string) => void; toggle: Toggle }) {
  return (
    <Row label="Notat" value={value.trim() || 'Legg til'} {...toggle}>
      <TextInput
        accessibilityLabel="Notat"
        multiline
        autoFocus
        value={value}
        onChangeText={onChange}
        style={[styles.input, { minHeight: 88, paddingVertical: 10, textAlignVertical: 'top' }]}
      />
    </Row>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  input: {
    minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.control,
    borderRadius: 10, fontFamily: fonts.semibold, fontSize: 16, color: colors.text,
    backgroundColor: colors.surface,
  },
});
