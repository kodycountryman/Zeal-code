import React from 'react';
import Svg, { Circle, Ellipse, G, Path, Polygon, Rect } from 'react-native-svg';
import { adventColor as c } from '@/theme/advent';

const line = (d: string, color: string, width = 5) => (
  <Path d={d} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none" />
);

const star = (cx: number, cy: number, r: number, color: string) => (
  <Polygon
    points={Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 ? r * 0.45 : r;
      return `${cx + Math.cos(a) * d},${cy + Math.sin(a) * d}`;
    }).join(' ')}
    fill={color}
  />
);

/** The trinket behind each door, day 1 first. Flat vector art on a 100 x 100 canvas. */
export const TRINKETS: { name: string; art: React.ReactNode }[] = [
  { name: 'Jingle Bell', art: <G>
    <Circle cx={50} cy={16} r={7} fill="none" stroke={c.goldDark} strokeWidth={4} />
    <Path d="M50 22 C28 22 28 48 26 62 L18 74 H82 L74 62 C72 48 72 22 50 22 Z" fill={c.gold} />
    <Circle cx={50} cy={80} r={8} fill={c.goldDark} />
    <Path d="M50 24 L32 14 L34 32 Z M50 24 L68 14 L66 32 Z" fill={c.red} />
  </G> },
  { name: 'Candy Cane', art: <G>
    {line('M36 88 V32 C36 8 70 8 70 34', c.white, 15)}
    <Path d="M36 88 V32 C36 8 70 8 70 34" stroke={c.red} strokeWidth={15} strokeDasharray="9 11" fill="none" />
  </G> },
  { name: 'Bauble', art: <G>
    <Rect x={41} y={14} width={18} height={13} rx={3} fill={c.gold} />
    <Circle cx={50} cy={58} r={32} fill={c.red} />
    {line('M20 52 Q35 64 50 52 T80 52', c.gold, 6)}
    <Circle cx={39} cy={43} r={5} fill={c.white} opacity={0.7} />
  </G> },
  { name: 'Snowflake', art: <G>
    {[0, 60, 120].map((a) => (
      <G key={a} rotation={a} origin="50, 50">{line('M50 12 V88 M40 20 L50 30 L60 20 M40 80 L50 70 L60 80', c.ice, 5)}</G>
    ))}
    <Circle cx={50} cy={50} r={7} fill={c.white} />
  </G> },
  { name: 'Holly', art: <G>
    <Path d="M48 56 Q36 22 10 26 Q22 38 12 46 Q26 50 20 62 Q36 60 48 56 Z" fill={c.green} />
    <Path d="M52 56 Q64 22 90 26 Q78 38 88 46 Q74 50 80 62 Q64 60 52 56 Z" fill={c.greenDark} />
    <Circle cx={42} cy={64} r={10} fill={c.red} />
    <Circle cx={59} cy={64} r={10} fill={c.red} />
    <Circle cx={50} cy={78} r={10} fill={c.redDark} />
  </G> },
  { name: 'Stocking', art: <G>
    <Path d="M34 18 H64 V56 C64 62 78 66 80 76 C82 88 66 92 56 88 L38 76 C32 72 34 66 34 58 Z" fill={c.red} />
    <Rect x={30} y={12} width={38} height={16} rx={5} fill={c.white} />
    <Path d="M64 88 C80 90 84 80 79 72 Q66 72 64 88 Z" fill={c.green} />
  </G> },
  { name: 'Gingerbread Runner', art: <G>
    {line('M48 46 L24 36 M52 46 L76 56 M46 66 L28 84 M54 66 L72 70 L72 86', c.brown, 15)}
    <Rect x={38} y={36} width={24} height={34} rx={10} fill={c.brown} />
    <Circle cx={52} cy={24} r={16} fill={c.brown} />
    <Circle cx={47} cy={21} r={2.5} fill={c.white} />
    <Circle cx={58} cy={21} r={2.5} fill={c.white} />
    {line('M46 29 Q53 34 59 28', c.white, 2.5)}
    <Circle cx={50} cy={48} r={3.5} fill={c.red} />
    <Circle cx={50} cy={60} r={3.5} fill={c.green} />
  </G> },
  { name: 'Christmas Tree', art: <G>
    <Rect x={43} y={74} width={14} height={16} rx={2} fill={c.brownDark} />
    <Path d="M50 18 L70 44 H61 L77 62 H67 L84 80 H16 L33 62 H23 L39 44 H30 Z" fill={c.green} />
    <Circle cx={42} cy={52} r={4} fill={c.red} />
    <Circle cx={60} cy={66} r={4} fill={c.gold} />
    <Circle cx={36} cy={72} r={4} fill={c.ice} />
    {star(50, 17, 11, c.gold)}
  </G> },
  { name: 'Wrapped Gift', art: <G>
    <Rect x={20} y={42} width={60} height={46} rx={4} fill={c.green} />
    <Rect x={15} y={32} width={70} height={15} rx={4} fill={c.greenDark} />
    <Rect x={44} y={32} width={12} height={56} fill={c.gold} />
    <Path d="M50 32 C30 28 28 10 40 14 C47 16 50 26 50 32 C50 26 53 16 60 14 C72 10 70 28 50 32 Z" fill={c.gold} />
  </G> },
  { name: 'Santa Hat', art: <G>
    <Path d="M18 72 C26 30 52 14 70 24 C80 30 84 44 84 56 L68 42 L76 72 Z" fill={c.red} />
    <Rect x={12} y={68} width={70} height={18} rx={9} fill={c.white} />
    <Circle cx={83} cy={60} r={10} fill={c.white} />
  </G> },
  { name: 'Snowman', art: <G>
    <Circle cx={50} cy={70} r={24} fill={c.white} />
    <Circle cx={50} cy={38} r={17} fill={c.snow} />
    <Rect x={38} y={6} width={24} height={18} rx={2} fill={c.coal} />
    <Rect x={30} y={21} width={40} height={5} rx={2} fill={c.coal} />
    <Rect x={31} y={51} width={38} height={8} rx={4} fill={c.red} />
    <Circle cx={44} cy={35} r={2.5} fill={c.coal} />
    <Circle cx={56} cy={35} r={2.5} fill={c.coal} />
    <Polygon points="50,39 66,43 50,45" fill={c.orange} />
    <Circle cx={50} cy={68} r={3} fill={c.coal} />
    <Circle cx={50} cy={79} r={3} fill={c.coal} />
  </G> },
  { name: 'Star', art: <G>
    {star(50, 52, 42, c.gold)}
    {star(50, 52, 22, c.white)}
  </G> },
  { name: 'Mitten', art: <G>
    <Path d="M32 70 V36 C32 8 68 8 68 36 V48 C74 36 88 40 82 54 L68 70 Z" fill={c.red} />
    <Rect x={29} y={68} width={42} height={18} rx={5} fill={c.white} />
    {star(50, 42, 12, c.white)}
  </G> },
  { name: 'Cocoa Mug', art: <G>
    {line('M70 48 C90 46 90 74 70 72', c.red, 8)}
    <Path d="M24 40 H72 V76 C72 84 66 88 58 88 H38 C30 88 24 84 24 76 Z" fill={c.red} />
    <Ellipse cx={48} cy={40} rx={24} ry={7} fill={c.brownDark} />
    <Rect x={36} y={32} width={10} height={10} rx={3} fill={c.white} />
    <Rect x={49} y={35} width={9} height={9} rx={3} fill={c.snow} />
    {line('M40 24 Q34 18 40 10 M56 24 Q50 18 56 10', c.snow, 4)}
  </G> },
  { name: 'Candle', art: <G>
    <Path d="M50 8 C64 24 60 38 50 38 C40 38 36 24 50 8 Z" fill={c.orange} />
    <Path d="M50 20 C56 28 54 36 50 36 C46 36 44 28 50 20 Z" fill={c.gold} />
    <Rect x={39} y={38} width={22} height={42} rx={4} fill={c.white} />
    <Ellipse cx={50} cy={84} rx={30} ry={8} fill={c.gold} />
    <Path d="M38 78 Q20 62 16 76 Q26 84 38 78 Z M62 78 Q80 62 84 76 Q74 84 62 78 Z" fill={c.green} />
  </G> },
  { name: 'Wreath', art: <G>
    <Circle cx={50} cy={52} r={30} fill="none" stroke={c.green} strokeWidth={17} />
    <Circle cx={50} cy={52} r={30} fill="none" stroke={c.greenDark} strokeWidth={7} strokeDasharray="5 9" />
    <Circle cx={26} cy={42} r={5} fill={c.red} />
    <Circle cx={74} cy={46} r={5} fill={c.red} />
    <Circle cx={60} cy={25} r={5} fill={c.gold} />
    <Path d="M50 80 L30 70 L33 90 Z M50 80 L70 70 L67 90 Z" fill={c.red} />
    <Circle cx={50} cy={80} r={7} fill={c.redDark} />
  </G> },
  { name: 'Reindeer', art: <G>
    {line('M36 36 L22 14 M28 24 L12 24 M64 36 L78 14 M72 24 L88 24', c.brownDark, 6)}
    <Ellipse cx={20} cy={46} rx={12} ry={7} fill={c.brownDark} />
    <Ellipse cx={80} cy={46} rx={12} ry={7} fill={c.brownDark} />
    <Ellipse cx={50} cy={58} rx={26} ry={31} fill={c.brown} />
    <Circle cx={40} cy={50} r={4} fill={c.coal} />
    <Circle cx={60} cy={50} r={4} fill={c.coal} />
    <Circle cx={50} cy={74} r={10} fill={c.red} />
  </G> },
  { name: 'Sleigh', art: <G>
    <Path d="M16 40 H30 C34 54 52 56 66 46 C72 40 76 32 84 32 C84 56 74 70 56 70 H32 C20 70 16 56 16 40 Z" fill={c.red} />
    {line('M30 70 V80 M62 70 V80', c.goldDark, 5)}
    {line('M14 82 H72 C86 82 90 72 84 66', c.gold, 6)}
    <Rect x={30} y={30} width={18} height={18} rx={2} fill={c.green} />
    <Rect x={37} y={30} width={4} height={18} fill={c.gold} />
  </G> },
  { name: 'Peppermint', art: <G>
    <Circle cx={50} cy={50} r={36} fill={c.white} />
    {[0, 60, 120, 180, 240, 300].map((a) => (
      <G key={a} rotation={a} origin="50, 50"><Path d="M50 50 C52 34 62 22 68 19 A36 36 0 0 0 50 14 C44 26 44 38 50 50 Z" fill={c.red} /></G>
    ))}
    <Circle cx={50} cy={50} r={6} fill={c.white} />
  </G> },
  { name: 'Ice Skate', art: <G>
    <Path d="M30 14 H54 V46 L80 56 C88 60 86 70 78 70 H30 Z" fill={c.white} />
    <Rect x={28} y={66} width={56} height={8} rx={3} fill={c.brownDark} />
    {line('M38 74 V84 M72 74 V84', c.iceDark, 5)}
    {line('M24 86 H80 C90 86 90 76 84 76', c.ice, 5)}
    {line('M42 24 L54 30 M42 34 L54 40 M52 44 L62 54', c.red, 4)}
  </G> },
  { name: 'Snow Globe', art: <G>
    <Circle cx={50} cy={44} r={34} fill={c.ice} />
    <Path d="M50 22 L66 52 H34 Z M50 38 L70 68 H30 Z" fill={c.green} />
    <Ellipse cx={50} cy={68} rx={26} ry={8} fill={c.white} />
    {[[30, 30], [68, 26], [74, 50], [26, 52], [42, 18]].map(([x, y]) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={3} fill={c.white} />)}
    <Path d="M26 74 H74 L82 90 H18 Z" fill={c.brown} />
  </G> },
  { name: 'Lantern', art: <G>
    <Circle cx={50} cy={13} r={8} fill="none" stroke={c.goldDark} strokeWidth={4} />
    <Path d="M28 32 L50 20 L72 32 Z" fill={c.redDark} />
    <Rect x={30} y={32} width={40} height={48} rx={4} fill={c.gold} />
    <Path d="M50 44 C60 56 58 68 50 68 C42 68 40 56 50 44 Z" fill={c.orange} />
    {line('M31 34 V78 M69 34 V78', c.redDark, 6)}
    <Rect x={24} y={78} width={52} height={11} rx={4} fill={c.redDark} />
  </G> },
  { name: 'Angel', art: <G>
    <Path d="M44 48 C20 26 8 40 18 54 C8 60 24 72 44 62 Z M56 48 C80 26 92 40 82 54 C92 60 76 72 56 62 Z" fill={c.snow} />
    <Ellipse cx={50} cy={13} rx={15} ry={5} fill="none" stroke={c.gold} strokeWidth={4} />
    <Path d="M50 40 L74 90 H26 Z" fill={c.white} />
    <Circle cx={50} cy={32} r={13} fill={c.skin} />
    {star(50, 64, 8, c.gold)}
  </G> },
  { name: 'Golden Running Shoe', art: <G>
    <Path d="M12 66 V40 C12 34 20 32 24 38 C28 46 40 46 46 36 L58 46 C66 54 90 54 90 68 V72 H12 Z" fill={c.gold} />
    <Rect x={10} y={70} width={82} height={11} rx={5} fill={c.white} />
    {line('M46 46 L40 55 M56 51 L50 60 M66 55 L61 63', c.goldDark, 4)}
    {line('M18 58 Q40 68 60 66', c.goldDark, 5)}
    {star(76, 24, 13, c.gold)}
    {star(58, 15, 7, c.white)}
  </G> },
];

export default function Trinket({ day, size }: { day: number; size: number }) {
  const trinket = TRINKETS[day - 1];
  if (!trinket) return null;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel={trinket.name}>
      {trinket.art}
    </Svg>
  );
}
