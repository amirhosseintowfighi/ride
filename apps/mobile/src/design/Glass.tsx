import { glass, radius, scrim } from '@ride/ui';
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
import {
  AccessibilityInfo,
  PixelRatio,
  Platform,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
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
  const { c } = useTheme();
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
        {/* where nothing is drawn, expo-blur shows the window, which keeps the colour of the theme the app started with */}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} />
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

const INTENSITY = 60;
/** Android's blur radius for a `blur()` of 1 px in CSS, which counts the standard deviation */
const RADIUS_PER_PX = 1.75;

function Blur({ radius, day, target }: { radius: number; day: boolean; target: Target | null }) {
  // expo-blur 58 sets up its target after the strength, which then is the default. Only a changed
  // value reaches it, so the right one comes a frame later.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const look = {
    style: StyleSheet.absoluteFill,
    tint: day ? ('light' as const) : ('dark' as const),
  };
  if (Platform.OS === 'ios') return <BlurView {...look} intensity={INTENSITY} />;
  return (
    <BlurView
      {...look}
      intensity={ready ? INTENSITY : INTENSITY - 1}
      blurReductionFactor={INTENSITY / (radius * RADIUS_PER_PX * PixelRatio.get())}
      blurMethod="dimezisBlurViewSdk31Plus"
      blurTarget={target ?? undefined}
    />
  );
}

/**
 * For what floats: search, chips, the head of a sheet. Text on it is `ink` only. `over="map"` is for
 * the live map, which Android can't blur in its fast drawing mode, and for riding screens; `over="art"`
 * and `over="photo"` need a GlassScene. Over a photo the scrim is part of the glass, or its edge would show. Glass inside glass comes out solid.
 */
export function Glass({
  over = 'art',
  children,
  style,
  testID,
}: {
  over?: 'art' | 'photo' | 'map';
  children?: ReactNode;
  style?: ViewStyle;
  testID?: string;
}) {
  const { name, c } = useTheme();
  const nested = useContext(InGlass);
  const target = useContext(SceneContext);
  const plain = usePlain();
  const day = name === 'light';
  const g = over === 'map' ? (day ? glass.mapLight : glass.hud) : day ? glass.light : glass.dark;
  const blurs =
    !nested &&
    !plain &&
    (Platform.OS === 'ios' ||
      (over !== 'map' && target !== null && Number(Platform.Version) >= 31));
  const fill = nested ? c.surface : blurs || (over === 'map' && !plain) ? g.fill : g.solid;
  return (
    <InGlass value={true}>
      <View
        testID={testID}
        style={[
          { borderRadius: radius.glass, borderWidth: 1, borderColor: g.border, overflow: 'hidden' },
          style,
        ]}
      >
        {blurs && <Blur radius={g.blur} day={day} target={target} />}
        {blurs && over === 'photo' && (
          <View
            style={[StyleSheet.absoluteFill, { backgroundColor: scrim[day ? 'light' : 'dark'] }]}
            testID={testID && `${testID}-scrim`}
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
