import { glass, radius } from '@ride/ui';
import { BlurTargetView, BlurView } from 'expo-blur';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from './theme';

type Target = RefObject<ComponentRef<typeof View> | null>;
const SceneContext = createContext<Target | null>(null);
const InGlass = createContext(false);

/** Android blurs only a view that is wrapped for it: what `background` draws lies behind the glass. */
export function GlassScene({
  background,
  children,
  style,
}: {
  background: ReactNode;
  children?: ReactNode;
  style?: ViewStyle;
}) {
  const target: Target = useRef(null);
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
        {background}
      </BlurTargetView>
      <SceneContext value={target}>{children}</SceneContext>
    </View>
  );
}

/** iOS has a setting for this; the nearest one on Android is high-contrast text. */
function usePlain(): boolean {
  const [plain, setPlain] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    void (
      ios
        ? AccessibilityInfo.isReduceTransparencyEnabled()
        : AccessibilityInfo.isHighTextContrastEnabled()
    ).then(setPlain);
    const sub = AccessibilityInfo.addEventListener(
      ios ? 'reduceTransparencyChanged' : 'highTextContrastChanged',
      setPlain,
    );
    return () => sub.remove();
  }, []);
  return plain;
}

/**
 * For what floats: search, chips, the head of a sheet. Text on it is `ink` only. `over="map"` is for
 * the live map, which Android can't blur in its fast drawing mode, and for riding screens; `over="art"`
 * needs a GlassScene, and over a photo a scrim in it. Glass inside glass comes out solid.
 */
export function Glass({
  over = 'art',
  children,
  style,
  testID,
}: {
  over?: 'art' | 'map';
  children?: ReactNode;
  style?: ViewStyle;
  testID?: string;
}) {
  const { name, t } = useTheme();
  const nested = useContext(InGlass);
  const target = useContext(SceneContext);
  const plain = usePlain();
  const day = name === 'light';
  const g = over === 'map' ? (day ? glass.mapLight : glass.hud) : day ? glass.light : glass.dark;
  const blurs =
    !nested &&
    !plain &&
    (Platform.OS === 'ios' ||
      (over === 'art' && target !== null && Number(Platform.Version) >= 31));
  const fill = nested ? t.surface : blurs || (over === 'map' && !plain) ? g.fill : g.solid;
  return (
    <InGlass value={true}>
      <View
        testID={testID}
        style={[
          { borderRadius: radius.glass, borderWidth: 1, borderColor: g.border, overflow: 'hidden' },
          style,
        ]}
      >
        {blurs && (
          <BlurView
            style={StyleSheet.absoluteFill}
            tint={day ? 'light' : 'dark'}
            // not pixels: chosen by eye to look like the CSS
            intensity={g.blur * 2.5}
            blurReductionFactor={1}
            {...(Platform.OS === 'android' && target
              ? { blurTarget: target, blurMethod: 'dimezisBlurViewSdk31Plus' as const }
              : {})}
          />
        )}
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: fill }]}
          testID={testID && `${testID}-fill`}
        />
        {g.highlight && !nested && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 1,
              backgroundColor: g.highlight,
            }}
          />
        )}
        {children}
      </View>
    </InGlass>
  );
}
