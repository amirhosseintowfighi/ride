import { radius, space } from '@ride/ui';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Txt } from '../ui';
import { Contour, Illustration } from './art';
import { Glass, GlassScene } from './Glass';

/** Sign-in and code: a glass card with one field, over the drawing. */
export function AuthHero({ title, children }: { title: string; children: ReactNode }) {
  return (
    <GlassScene
      style={{ paddingTop: 224, marginHorizontal: -space[4], marginTop: -56 }}
      background={
        <View style={{ flex: 1, paddingTop: 48 }}>
          <Contour opacity={0.06} />
          <Illustration name="plan" style={{ height: 210, alignSelf: 'center' }} />
        </View>
      }
    >
      <Glass
        style={{
          marginHorizontal: space[3],
          padding: space[3],
          gap: space[2],
          borderRadius: radius.glass,
        }}
      >
        <Txt as="h1" accessibilityRole="header">
          {title}
        </Txt>
        {children}
      </Glass>
    </GlassScene>
  );
}
