import type { HazardType } from '@ride/shared';
import type { ReactNode } from 'react';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

const ink = { stroke: colors.text, strokeWidth: 2, fill: 'none', strokeLinejoin: 'round' } as const;
const solid = { fill: colors.text } as const;

const SHAPES: Record<HazardType, ReactNode> = {
  // stones rolling down a slope
  gravel: (
    <>
      <Path d="M2 21h20L4 7z" {...ink} />
      <Circle cx={12} cy={8} r={2.2} {...solid} />
      <Circle cx={17.5} cy={12.5} r={1.8} {...solid} />
      <Circle cx={17} cy={5.5} r={1.3} {...solid} />
    </>
  ),
  oil: (
    <>
      <Path d="M12 2c3.5 5 5.5 7.6 5.5 10.6a5.5 5.5 0 0 1-11 0C6.5 9.6 8.5 7 12 2z" {...solid} />
      <Ellipse cx={12} cy={21} rx={9} ry={1.6} {...solid} />
    </>
  ),
  // a striped barrier
  construction: (
    <>
      <Rect x={2} y={7} width={20} height={6} {...ink} />
      <Path d="M5 13l4-6M10 13l4-6M15 13l4-6M6 13v8M18 13v8" {...ink} />
    </>
  ),
  // a paw
  animals: (
    <>
      <Ellipse cx={5} cy={11} rx={2} ry={2.8} {...solid} />
      <Ellipse cx={9.5} cy={6} rx={2} ry={2.9} {...solid} />
      <Ellipse cx={14.5} cy={6} rx={2} ry={2.9} {...solid} />
      <Ellipse cx={19} cy={11} rx={2} ry={2.8} {...solid} />
      <Path
        d="M12 11c3 0 5.5 3.5 5.5 6 0 4-3.5 2.5-5.5 2.5S6.5 21 6.5 17c0-2.5 2.5-6 5.5-6z"
        {...solid}
      />
    </>
  ),
  closure: (
    <>
      <Circle cx={12} cy={12} r={10} {...solid} />
      <Rect x={5.5} y={10} width={13} height={4} fill={colors.bg} />
    </>
  ),
  checkpoint: <Path d="M12 2l8 3v6c0 5.5-3.5 9-8 11-4.5-2-8-5.5-8-11V5z" {...ink} />,
};

export const HazardIcon = ({ type, size = 56 }: { type: HazardType; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    {SHAPES[type]}
  </Svg>
);
