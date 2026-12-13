import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * Small line icons drawn with react-native-svg (already a dependency), so no icon font
 * or extra package is needed. 24x24 grid, stroke style.
 */
export type IconName =
  | 'receipt'
  | 'scan'
  | 'chart'
  | 'settings'
  | 'book'
  | 'plus'
  | 'camera'
  | 'image'
  | 'trash'
  | 'sparkles'
  | 'download'
  | 'external'
  | 'chevron'
  | 'sun'
  | 'moon'
  | 'phone'
  | 'tag'
  | 'calendar'
  | 'bag'
  | 'check'
  | 'x'
  | 'edit'
  | 'key'
  | 'qr'
  | 'info'
  | 'flash'
  | 'filter';

const P = (d: string, k?: string) => <Path key={k ?? d} d={d} />;

const ICONS: Record<IconName, React.ReactNode[]> = {
  receipt: [P('M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2z'), P('M9 7h6'), P('M9 11h6'), P('M9 15h4')],
  scan: [
    P('M3 7V5a2 2 0 0 1 2-2h2'),
    P('M17 3h2a2 2 0 0 1 2 2v2'),
    P('M21 17v2a2 2 0 0 1-2 2h-2'),
    P('M7 21H5a2 2 0 0 1-2-2v-2'),
    P('M7 12h10'),
  ],
  qr: [
    <Rect key="a" x={3} y={3} width={7} height={7} rx={1} />,
    <Rect key="b" x={14} y={3} width={7} height={7} rx={1} />,
    <Rect key="c" x={3} y={14} width={7} height={7} rx={1} />,
    P('M14 14h3v3h-3z'),
    P('M21 14v.01'),
    P('M21 21h-4v-4'),
    P('M14 21v.01'),
  ],
  chart: [P('M21.21 15.89A10 10 0 1 1 8 2.83'), P('M22 12A10 10 0 0 0 12 2v10z')],
  settings: [
    <Circle key="c" cx={12} cy={12} r={3} />,
    P(
      'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z',
    ),
  ],
  book: [P('M4 19.5A2.5 2.5 0 0 1 6.5 17H20'), P('M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z')],
  plus: [P('M12 5v14'), P('M5 12h14')],
  camera: [
    P('M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z'),
    <Circle key="c" cx={12} cy={13} r={4} />,
  ],
  image: [
    <Rect key="r" x={3} y={3} width={18} height={18} rx={2} />,
    <Circle key="c" cx={8.5} cy={8.5} r={1.5} />,
    P('M21 15l-5-5L5 21'),
  ],
  trash: [P('M3 6h18'), P('M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2')],
  sparkles: [P('M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z'), P('M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z')],
  download: [P('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'), P('M7 10l5 5 5-5'), P('M12 15V3')],
  external: [P('M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'), P('M15 3h6v6'), P('M10 14L21 3')],
  chevron: [P('M9 18l6-6-6-6')],
  sun: [
    <Circle key="c" cx={12} cy={12} r={5} />,
    P('M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42'),
  ],
  moon: [P('M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z')],
  phone: [<Rect key="r" x={5} y={2} width={14} height={20} rx={2} />, P('M12 18h.01')],
  tag: [P('M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z'), P('M7 7h.01')],
  calendar: [<Rect key="r" x={3} y={4} width={18} height={18} rx={2} />, P('M16 2v4M8 2v4M3 10h18')],
  bag: [P('M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z'), P('M3 6h18'), P('M16 10a4 4 0 0 1-8 0')],
  check: [P('M20 6L9 17l-5-5')],
  x: [P('M18 6L6 18M6 6l12 12')],
  edit: [P('M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z')],
  key: [
    <Circle key="c" cx={7.5} cy={15.5} r={5.5} />,
    P('M11.4 11.6L21 2'),
    P('M16 7l3 3'),
    P('M19 4l2 2'),
  ],
  info: [<Circle key="c" cx={12} cy={12} r={10} />, P('M12 16v-4'), P('M12 8h.01')],
  flash: [P('M13 2L3 14h9l-1 8 10-12h-9l1-8z')],
  filter: [P('M22 3H2l8 9.46V19l4 2v-8.54L22 3z')],
};

export function Icon({ name, size = 20, color, strokeWidth = 2 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name]}
    </Svg>
  );
}
