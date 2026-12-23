import type { Arrow } from '@ride/nav';
import Svg, { Circle, Path } from 'react-native-svg';

/** A 100 × 100 picture; right is right in every language, so nothing here is mirrored. */
const STEM = 'M50 92 L50 60';
const PATHS: Record<
  Exclude<Arrow, 'arrive' | 'stop' | 'unknown'>,
  { line: string; head: string }
> = {
  straight: { line: 'M50 92 L50 22', head: 'M28 42 L50 18 L72 42' },
  'slight-right': { line: `${STEM} L70 28`, head: 'M46 27 L73 22 L80 49' },
  'slight-left': { line: `${STEM} L30 28`, head: 'M54 27 L27 22 L20 49' },
  right: { line: 'M36 92 L36 46 Q36 36 46 36 L80 36', head: 'M62 14 L84 36 L62 58' },
  left: { line: 'M64 92 L64 46 Q64 36 54 36 L20 36', head: 'M38 14 L16 36 L38 58' },
  'sharp-right': { line: 'M34 92 L34 24 L72 66', head: 'M74 38 L74 68 L44 68' },
  'sharp-left': { line: 'M66 92 L66 24 L28 66', head: 'M26 38 L26 68 L56 68' },
  uturn: { line: 'M72 92 L72 40 A22 22 0 0 0 28 40 L28 70', head: 'M10 54 L28 74 L46 54' },
  roundabout: { line: 'M50 92 L50 72 M66 34 L84 16', head: 'M64 14 L86 14 L86 36' },
  merge: { line: 'M26 92 Q50 66 50 24 M74 92 Q58 74 54 60', head: 'M30 42 L50 18 L70 42' },
};

/** `rotate`: degrees clockwise, for the way back to the route */
export function TurnArrow({
  arrow,
  size,
  color,
  rotate = 0,
}: {
  arrow: Arrow;
  size: number;
  color: string;
  rotate?: number;
}) {
  const stroke = {
    stroke: color,
    strokeWidth: 12,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    fill: 'none',
  } as const;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{ transform: [{ rotate: `${rotate}deg` }] }}
      testID={`arrow-${arrow}`}
    >
      {arrow === 'arrive' || arrow === 'stop' ? (
        <>
          <Path d="M28 92 L28 12" {...stroke} />
          <Path d="M28 14 L80 14 L66 33 L80 52 L28 52 Z" fill={color} />
        </>
      ) : arrow === 'unknown' ? (
        <>
          <Path d="M34 36 Q34 16 52 16 Q70 16 70 34 Q70 46 52 54 L52 64" {...stroke} />
          <Circle cx={52} cy={84} r={8} fill={color} />
        </>
      ) : (
        <>
          {arrow === 'roundabout' && <Circle cx={50} cy={50} r={22} {...stroke} />}
          <Path d={PATHS[arrow].line} {...stroke} />
          <Path d={PATHS[arrow].head} {...stroke} />
        </>
      )}
    </Svg>
  );
}
