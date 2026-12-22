import { View } from 'react-native';

import { FORMAT_NAMES } from '@/lib/format';
import { progressText } from '@/lib/reading';
import type { Book } from '@/lib/types';

import { Cover } from './Cover';
import { Icon } from './icons';
import { colors } from './theme';
import { CloseButton, Text, Title } from './ui';

export function BookHeader({
  book, title = book.name, onClose,
}: { book: Book; title?: string; onClose: () => void }) {
  const { now, of } = progressText(book);
  return (
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
      <Cover book={book} width={52} />
      <View style={{ flex: 1 }}>
        <Title size={26}>{title}</Title>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, marginTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name={book.format} size={18} color={colors.muted} />
            <Text size={15} color={colors.muted}>{FORMAT_NAMES[book.format]}</Text>
          </View>
          <Text size={15} color={colors.muted}>{`${now} ${of}`.trim().toLowerCase()}</Text>
        </View>
      </View>
      <CloseButton onPress={onClose} />
    </View>
  );
}
