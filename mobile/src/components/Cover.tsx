import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { coverUrl } from '@/lib/api';
import type { Book } from '@/lib/types';

import { Text } from './ui';

const COLORS = ['#8E1B33', '#1D4F91', '#1F5F46', '#8A4B2A', '#8A5A00', '#0F5D63', '#2C3742'];

/** The book's cover, or a coloured one with the title when there is none. */
export function Cover({ book, width = 48 }: { book: Book; width?: number }) {
  const [failed, setFailed] = useState(false);
  const url = coverUrl(book.cover_image);
  const size = { width, height: Math.round(width * 1.48), borderRadius: 4 };
  if (url && !failed) {
    return (
      <Image
        source={url}
        style={size}
        contentFit="cover"
        accessible={false}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <View
      accessible={false}
      style={[size, { backgroundColor: COLORS[book.id % COLORS.length], padding: 5, overflow: 'hidden' }]}>
      <Text weight="bold" size={Math.max(9, width / 5)} color="#fff" allowFontScaling={false}>
        {book.name}
      </Text>
    </View>
  );
}
