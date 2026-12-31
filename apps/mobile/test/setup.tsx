/** Native modules have no Node build. These stand-ins expose what the screens hand to them. */
jest.mock('@op-engineering/op-sqlite', () => ({
  ANDROID_FILES_PATH: '/files',
  open: () => {
    throw new Error('op-sqlite is native: inject a fake in the test');
  },
}));

jest.mock('@maplibre/maplibre-react-native', () => {
  const { View } = jest.requireActual('react-native');
  const { useImperativeHandle } = jest.requireActual('react');
  const flyTo = jest.fn();
  return {
    __flyTo: flyTo,
    Map: ({ children, mapStyle }: { children: unknown; mapStyle: unknown }) => (
      <View testID="maplibre" accessibilityHint={JSON.stringify(mapStyle)}>
        {children}
      </View>
    ),
    Camera: ({ ref, ...p }: { ref: unknown }) => {
      useImperativeHandle(ref, () => ({ flyTo }));
      return <View testID="camera" {...p} />;
    },
    GeoJSONSource: (p: object) => <View testID="pois" {...p} />,
    Layer: ({ id, ...p }: { id: string }) => <View testID={`layer-${id}`} {...p} />,
    UserLocation: () => <View testID="user-location" />,
    useCurrentPosition: jest.fn(() => ({ coords: { speed: 20 } })),
    LocationManager: {
      requestPermissions: jest.fn(async () => true),
      getCurrentPosition: jest.fn(async () => ({ coords: { latitude: 37.28, longitude: 49.58 } })),
    },
  };
});

// Metro's require.context; the folder has no recordings yet
jest.mock('../src/nav/clipFiles', () => ({ CLIP_FILES: {} }));
jest.mock('expo-speech', () => ({
  getAvailableVoicesAsync: jest.fn(async () => []),
  speak: jest.fn(),
  stop: jest.fn(async () => {}),
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => {}),
  createAudioPlaylist: jest.fn(),
  IOSOutputFormat: {},
  AudioQuality: {},
}));

jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => {}) }));
jest.mock('expo-sms', () => ({
  isAvailableAsync: jest.fn(async () => true),
  sendSMSAsync: jest.fn(async () => ({ result: 'unknown' })),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(async () => '/tmp/card.png') }));
