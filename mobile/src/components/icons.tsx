import Svg, { Path, Rect } from 'react-native-svg';

import { colors } from './theme';

const SHAPES = {
  paper: <Path d="M4 19V5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2zM4 19a2 2 0 0 1 2-2h13" />,
  ebook: (
    <>
      <Rect x="6" y="3" width="12" height="18" rx="2" />
      <Path d="M11 18h2" />
    </>
  ),
  audiobook: (
    <>
      <Path d="M5 14v-2a7 7 0 0 1 14 0v2" />
      <Rect x="3" y="14" width="4" height="6" rx="1.5" />
      <Rect x="17" y="14" width="4" height="6" rx="1.5" />
    </>
  ),
  list: <Path d="M4 6h16M4 12h16M4 18h16" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  minus: <Path d="M5 12h14" />,
  close: <Path d="M6 6l12 12M18 6L6 18" />,
};

export type IconName = keyof typeof SHAPES;

export function Icon({
  name, size = 24, color = colors.text,
}: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      style={{ flexShrink: 0 }}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
