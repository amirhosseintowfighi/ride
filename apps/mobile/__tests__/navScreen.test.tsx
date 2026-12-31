import type { Announcement, Reading } from '@ride/nav';
import { mapColours } from '@ride/ui';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { StyleSheet } from 'react-native';
import fixture from '../../../packages/nav/fixtures/replay.json';
import { ApiError } from '../src/api/client';
import { clipVoice, firstThatCan, textOnly, ttsVoice, type VoiceProvider } from '../src/nav/voice';
import { useSession } from '../src/session/session';
import { touch } from '../src/theme';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';
import { fakePlan, fakeTrip, memoryTrips, TRIP_ID } from '../test/trip';

const wp = fixture.waypoints.map(([lat, lon]) => ({ lat: lat!, lon: lon! }));
/** 900 m north, right turn, 900 m, left turn, 800 m */
const plan = fakePlan({
  waypoints: wp,
  geometry: wp.map((p): [number, number] => [p.lon, p.lat]),
  distanceM: 2600,
  maneuvers: [
    { type: 'depart', location: wp[0]!, distanceFromStartM: 0 },
    { type: 'turn', turnDeg: 90, location: wp[1]!, distanceFromStartM: 900 },
    { type: 'turn', turnDeg: -90, location: wp[2]!, distanceFromStartM: 1800 },
    { type: 'arrive', location: wp[3]!, distanceFromStartM: 2600 },
  ],
  profile: { distM: [0, 2600], etaS: [0, 260], elevationM: null },
});
const { warnings, distanceM, durationS, geometry, maneuvers, profile } = plan;
const answer = {
  provider: 'mock',
  warnings,
  waypoints: wp,
  distanceM,
  durationS,
  geometry: [[49.4, 37.3] as [number, number], ...geometry],
  maneuvers,
  profile,
};

let gps: (r: Reading) => void;
let unwatched: jest.Mock;
let spoken: string[];
let hush: jest.Mock;

const voice = (): VoiceProvider => ({
  kind: 'tts',
  can: () => true,
  speak: (a, done) => {
    spoken.push(a.text);
    done();
  },
  stop: hush,
});

async function open(
  over: {
    reroute?: jest.Mock;
    online?: boolean;
    allow?: jest.Mock;
    voice?: () => Promise<VoiceProvider>;
    trip?: boolean;
  } = {},
) {
  spoken = [];
  hush = jest.fn();
  unwatched = jest.fn();
  const api = fakeApi({
    me: async () => ONBOARDED,
    reroute: over.reroute ?? jest.fn(),
    refresh: async () => (over.online === false ? 'unreachable' : 'ok'),
  });
  await renderApp(api, {
    url: `/navigate/${TRIP_ID}`,
    status: over.online === false ? 'offline' : 'online',
    me: ONBOARDED,
    deps: {
      trips: memoryTrips(over.trip === false ? [] : [fakeTrip({ plan })]),
      positions: {
        allow: over.allow ?? jest.fn(async () => true),
        watch: (cb) => {
          gps = cb;
          return unwatched;
        },
      },
      voice: over.voice ?? (async () => voice()),
    },
  });
  await act(async () => {});
}
/** the first `n` fixes of a fixture track, one a second */
async function ride(track: number[][], from: number, to: number) {
  for (const p of track.slice(from, to))
    await act(async () => {
      jest.advanceTimersByTime(1000);
      gps({
        lat: p[0]!,
        lon: p[1]!,
        t: Date.now(),
        speedMps: null,
        headingDeg: null,
        accuracyM: 5,
      });
    });
}
const { track } = fixture.online;

beforeEach(() => void jest.spyOn(console, 'info').mockImplementation(() => {}));

describe('navigation screen', () => {
  it('shows the next turn big, says it, and keeps the screen on', async () => {
    await open();
    expect(screen.getByTestId('nav-locating')).toBeTruthy();
    expect(useKeepAwake).toHaveBeenCalled();
    await ride(track, 0, 45);
    expect(screen.getByTestId('nav-distance')).toHaveTextContent('۴۸۰ متر');
    expect(screen.getByTestId('nav-action')).toHaveTextContent('به راست بپیچید');
    expect(screen.getByTestId('arrow-right')).toBeTruthy();
    expect(screen.getByTestId('nav-remaining')).toHaveTextContent('۲٫۲ کیلومتر');
    expect(spoken).toEqual(['مسیریابی شروع شد', 'پانصد متر دیگر، به راست بپیچید']);
  });

  it('keeps the top of the screen black: no strip behind the status bar', async () => {
    await open();
    expect(screen.queryByTestId('status-bar-strip')).toBeNull();
  });

  it('the map follows only once there is a position', async () => {
    await open();
    expect(screen.queryByTestId('user-location')).toBeNull();
    await ride(track, 0, 1);
    expect(screen.getByTestId('user-location')).toBeTruthy();
  });

  it('says that a demo route is not a real road', async () => {
    await open();
    expect(screen.getByTestId('nav-mock')).toHaveTextContent(/نمایشی/);
  });

  it('every button is at least 64 dp', async () => {
    await open();
    for (const id of ['nav-mute', 'nav-end'])
      expect(
        StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight,
      ).toBeGreaterThanOrEqual(touch.min);
  });

  it('mute stops the voice at once; the screen goes on', async () => {
    await open();
    await ride(track, 0, 10);
    await fireEvent.press(screen.getByTestId('nav-mute'));
    expect(screen.getByTestId('nav-mute')).toHaveTextContent('صدا قطع است');
    const before = spoken.length;
    await ride(track, 10, 75);
    expect(spoken).toHaveLength(before);
    expect(screen.getByTestId('nav-distance')).toHaveTextContent('۱۸۰ متر');
    await fireEvent.press(screen.getByTestId('nav-mute'));
    await ride(track, 75, 95);
    expect(spoken.slice(before)).toEqual(['به راست بپیچید']);
  });

  it('without a voice the button says so instead of pretending', async () => {
    await open({ voice: async () => textOnly });
    expect(screen.getByTestId('nav-mute')).toHaveTextContent('فقط نوشته');
    expect(screen.getByTestId('nav-mute')).toBeDisabled();
  });

  it('one brush does not end the ride, two taps do', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('nav-end'));
    expect(screen.getByTestId('nav-screen')).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(5000));
    await fireEvent.press(screen.getByTestId('nav-end'));
    expect(screen.getByTestId('nav-screen')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('nav-end'));
    expect(screen.queryByTestId('nav-screen')).toBeNull();
    expect(unwatched).toHaveBeenCalledTimes(1);
  });
});

describe('leaving the route', () => {
  it('has the dark map, whatever the phone says', async () => {
    await open({});
    const m = mapColours.dark;
    // no map on this phone: the empty one, in the colours of the night
    expect(String(screen.getByTestId('maplibre').props.accessibilityHint)).toContain(m.bg);
    expect(screen.getByTestId('layer-route-line').props.paint['line-color']).toBe(m.route);
  });

  it('online: asks once with the trip’s options, then follows and draws the new route', async () => {
    let give: (v: unknown) => void = () => {};
    const reroute = jest.fn(() => new Promise((r) => (give = r)));
    await open({ reroute });
    await ride(track, 0, 106);
    expect(screen.getByTestId('nav-rerouting')).toBeTruthy();
    expect(reroute).toHaveBeenCalledTimes(1);
    const [body] = reroute.mock.calls[0] as unknown as [{ waypoints: object[]; options: object }];
    expect(body.options).toEqual(plan.options);
    expect(body.waypoints.slice(1)).toEqual(wp.slice(2));
    await act(async () => give(answer));
    expect(screen.queryByTestId('nav-rerouting')).toBeNull();
    expect(screen.getByTestId('nav-line').props.data.geometry.coordinates[0]).toEqual([49.4, 37.3]);
    expect(spoken).toContain('مسیر جدید آماده است');
  });

  it('offline: the exact message, the way back, and that the route is queued', async () => {
    const reroute = jest.fn();
    await open({ online: false, reroute });
    await ride(fixture.offline.track, 0, 45);
    expect(screen.getByTestId('nav-offline')).toHaveTextContent(
      'مسیریابی جدید آفلاین در دسترس نیست',
    );
    expect(screen.getByTestId('nav-queued')).toBeTruthy();
    expect(screen.getByTestId('nav-distance')).toHaveTextContent(/^۱[۰-۹]۰ متر$/);
    expect(reroute).not.toHaveBeenCalled();
    // the network is back
    reroute.mockResolvedValue(answer);
    await act(async () => useSession.setState({ status: 'online' }));
    await ride(fixture.offline.track, 45, 47);
    expect(reroute).toHaveBeenCalledTimes(1);
  });

  it('the network turns out to be gone: offline message, not «not found»', async () => {
    const reroute = jest.fn(async () => {
      useSession.setState({ status: 'offline' });
      throw new ApiError(0, 'network');
    });
    await open({ reroute });
    await ride(track, 0, 108);
    expect(screen.getByTestId('nav-offline')).toBeTruthy();
    expect(spoken).not.toContain('مسیر جدید پیدا نشد');
  });

  it('the service has no answer: says so and keeps showing the way back', async () => {
    const reroute = jest.fn(async () => Promise.reject(new ApiError(502, 'routing_unavailable')));
    await open({ reroute });
    await ride(track, 0, 108);
    expect(spoken).toContain('مسیر جدید پیدا نشد');
    expect(screen.queryByTestId('nav-offline')).toBeNull();
    expect(screen.getByTestId('nav-distance')).toBeTruthy();
  });
});

describe('position', () => {
  it('refused: explains, and trying again works', async () => {
    const allow = jest.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    await open({ allow });
    expect(screen.getByTestId('nav-denied')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('nav-retry'));
    await act(async () => {});
    expect(screen.getByTestId('nav-locating')).toBeTruthy();
  });
  it('lost on the way: says that the distances are old', async () => {
    await open();
    await ride(track, 0, 10);
    await act(async () => jest.advanceTimersByTime(12_000));
    expect(screen.getByTestId('nav-gps-lost')).toBeTruthy();
    expect(spoken.at(-1)).toBe('موقعیت شما پیدا نیست');
  });
  it('a trip that is not on the phone cannot be navigated', async () => {
    await open({ trip: false });
    expect(screen.getByTestId('nav-missing')).toBeTruthy();
  });
});

describe('voice', () => {
  const line = (...clips: string[]) =>
    ({ topic: 't', priority: 1, clips, text: clips.join(' ') }) as unknown as Announcement;
  const tts = (languages: string[]) => ({
    getAvailableVoicesAsync: jest.fn(
      async () => languages.map((language) => ({ language, identifier: `v-${language}` })) as never,
    ),
    speak: jest.fn(),
    stop: jest.fn(async () => {}),
  });

  it('uses the phone’s Persian voice by name', async () => {
    const t = tts(['en-US', 'fa-IR']);
    const v = await ttsVoice(t);
    const done = jest.fn();
    v!.speak(line('start'), done);
    expect(t.speak).toHaveBeenCalledWith(
      'start',
      expect.objectContaining({ language: 'fa', voice: 'v-fa-IR' }),
    );
    t.speak.mock.calls[0]![1].onError();
    expect(done).toHaveBeenCalled(); // an error must not silence the rest
  });
  it('never reads Persian with another language’s voice', async () => {
    expect(await ttsVoice(tts(['en-US', 'fat-GH', 'ar-SA']))).toBeNull();
    expect(await ttsVoice(tts([]))).toBeNull();
    const broken = { ...tts([]), getAvailableVoicesAsync: () => Promise.reject(new Error('x')) };
    expect(await ttsVoice(broken)).toBeNull();
  });
  it('plays recordings only for lines that have all of them', async () => {
    const player = { play: jest.fn(), stop: jest.fn() };
    const t = tts(['fa-IR']);
    const v = firstThatCan([
      clipVoice(player, { 'in-500m': 1, 'turn-right': 2 }),
      (await ttsVoice(t))!,
    ]);
    const done = jest.fn();
    v.speak(line('in-500m', 'turn-right'), done);
    expect(player.play).toHaveBeenCalledWith([1, 2], done);
    v.speak(line('in-500m', 'turn-left'), done);
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(t.speak).toHaveBeenCalledTimes(1);
  });
  it('with nothing at all the lines still move on', () => {
    const done = jest.fn();
    const v = firstThatCan([]);
    v.speak(line('start'), done);
    expect(done).toHaveBeenCalled();
    expect(v.kind).toBe('text');
  });
});
