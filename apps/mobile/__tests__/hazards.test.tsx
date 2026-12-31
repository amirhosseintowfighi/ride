import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '../src/api/client';
import { splitBbox } from '../src/hazards/MapHazards';
import { addVoice, flushHazards, memoryHazards, queueHazard } from '../src/hazards/outbox';
import { createPackStore } from '../src/packs/store';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';
import { fakeHazard, HAZARD_ID, standing } from '../test/hazards';
import { fakePack, memoryDisk } from '../test/packs';

const online = { status: 'online' as const, me: ONBOARDED };
const at = { lat: 37.151, lon: 49.15, headingDeg: 90 };
const get = (id: string) => screen.getByTestId(id);
const net = new ApiError(0, 'network');
const answer = jest.fn(async (r: { id: string }) => fakeHazard({ id: r.id, mine: true }));

describe('reports wait on the phone until there is a connection', () => {
  it('sends the report, then its voice note, and forgets both', async () => {
    const disk = memoryHazards();
    const r = queueHazard(disk, 'oil', at);
    addVoice(disk, r, 'file:///v.m4a');
    const down = { reportHazard: jest.fn(async () => Promise.reject(net)), hazardVoice: jest.fn() };
    await flushHazards(disk, down);
    expect(disk.load()).toHaveLength(1);
    const api = { reportHazard: answer, hazardVoice: jest.fn(async () => fakeHazard()) };
    await flushHazards(disk, api);
    expect(answer).toHaveBeenCalledWith({
      id: r.id,
      type: 'oil',
      ...at,
      reportedAt: r.reportedAt,
    });
    expect(api.hazardVoice).toHaveBeenCalledWith(r.id, 'file:///v.m4a');
    expect(disk.load()).toEqual([]);
  });

  it('a voice note that fails is tried again without reporting twice', async () => {
    const disk = memoryHazards();
    addVoice(disk, queueHazard(disk, 'oil', at), 'file:///v.m4a');
    const reportHazard = jest.fn(answer);
    await flushHazards(disk, { reportHazard, hazardVoice: async () => Promise.reject(net) });
    const hazardVoice = jest.fn(async () => fakeHazard());
    await flushHazards(disk, { reportHazard, hazardVoice });
    expect(reportHazard).toHaveBeenCalledTimes(1);
    expect(hazardVoice).toHaveBeenCalledTimes(1);
    expect(disk.load()).toEqual([]);
  });

  it('two flushes at once send one report', async () => {
    const disk = memoryHazards();
    queueHazard(disk, 'oil', at);
    const reportHazard = jest.fn(answer);
    const api = { reportHazard, hazardVoice: jest.fn() };
    await Promise.all([flushHazards(disk, api), flushHazards(disk, api)]);
    expect(reportHazard).toHaveBeenCalledTimes(1);
  });

  it('what the server refuses is dropped; «too many» is kept', async () => {
    const disk = memoryHazards();
    queueHazard(disk, 'oil', at);
    const refuse = (status: number) => ({
      reportHazard: async () => Promise.reject(new ApiError(status, 'x')),
      hazardVoice: jest.fn(),
    });
    await flushHazards(disk, refuse(429));
    expect(disk.load()).toHaveLength(1);
    await flushHazards(disk, refuse(400));
    expect(disk.load()).toEqual([]);
  });
});

describe('reporting', () => {
  it('one tap on a big picture sends it with the position', async () => {
    const reportHazard = jest.fn(answer);
    await renderApp(fakeApi({ reportHazard }), {
      ...online,
      url: '/hazard',
      deps: { positions: standing() },
    });
    expect(await screen.findByTestId('hazard-gravel')).toBeTruthy();
    expect(screen.queryByTestId('hazard-checkpoint')).toBeNull();
    await fireEvent.press(get('hazard-gravel'));
    expect(await screen.findByTestId('hazard-done')).toHaveTextContent(/روی نقشه/);
    expect(reportHazard).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'gravel', lat: 37.151, lon: 49.15, headingDeg: 90 }),
    );
  });

  it('offline it is kept, and says so', async () => {
    const disk = memoryHazards();
    await renderApp(fakeApi(), {
      status: 'offline',
      url: '/hazard',
      deps: { positions: standing(), hazards: disk },
    });
    await fireEvent.press(await screen.findByTestId('hazard-oil'));
    expect(await screen.findByTestId('hazard-done')).toHaveTextContent(/اینترنت که وصل شد/);
    expect(disk.load()).toHaveLength(1);
    await fireEvent.press(get('hazard-undo'));
    expect(disk.load()).toEqual([]);
  });

  it('waits for a usable position instead of guessing one', async () => {
    const reportHazard = jest.fn(answer);
    await renderApp(fakeApi({ reportHazard }), {
      ...online,
      url: '/hazard',
      deps: { positions: standing({ accuracyM: 900 }) },
    });
    await fireEvent.press(await screen.findByTestId('hazard-oil'));
    expect(await screen.findByTestId('hazard-locating')).toBeTruthy();
    expect(reportHazard).not.toHaveBeenCalled();
  });

  it('someone reported it before: it says that this was a confirmation', async () => {
    const reportHazard = jest.fn(async () => fakeHazard({ myVote: 1 }));
    await renderApp(fakeApi({ reportHazard }), {
      ...online,
      url: '/hazard',
      deps: { positions: standing() },
    });
    await fireEvent.press(await screen.findByTestId('hazard-oil'));
    expect(await screen.findByText(/قبلاً گزارش شده بود/)).toBeTruthy();
    expect(screen.queryByTestId('voice-start')).toBeNull();
  });

  it('a voice note is recorded and sent', async () => {
    const hazardVoice = jest.fn(async () => fakeHazard());
    const stop = jest.fn(async () => 'file:///v.m4a');
    await renderApp(fakeApi({ reportHazard: answer, hazardVoice }), {
      ...online,
      url: '/hazard',
      deps: {
        positions: standing(),
        voiceNotes: { record: async () => ({ stop }), play: () => () => {} },
      },
    });
    await fireEvent.press(await screen.findByTestId('hazard-oil'));
    await fireEvent.press(await screen.findByTestId('voice-start'));
    await fireEvent.press(await screen.findByTestId('voice-stop'));
    await waitFor(() =>
      expect(hazardVoice).toHaveBeenCalledWith(expect.any(String), 'file:///v.m4a'),
    );
    expect(await screen.findByTestId('voice-sent')).toHaveTextContent(/بعد از بررسی/);
  });
});

describe('hazards on the map', () => {
  const show = async (over: object = {}, hazard = fakeHazard()) => {
    const p = fakePack();
    const disk = memoryDisk();
    for (const f of p.pack.files) disk.partial(p.pack, f.name).append(p.content[f.name]);
    disk.commit(p.pack);
    const api = fakeApi({
      hazards: jest.fn(async () => [hazard]),
      voteHazard: jest.fn(async () => fakeHazard({ confirms: 3, myVote: 1 })),
      deleteHazard: jest.fn(async () => {}),
      ...over,
    });
    await renderApp(api, {
      ...online,
      url: '/map',
      deps: { packs: createPackStore({ disk, baseUrl: 'http://api' }), positions: standing() },
    });
    await waitFor(() => expect(get('hazards').props.data.features).toHaveLength(1));
    expect(get('hazards').props.data.features[0].properties.symbol).toMatch(/^hazard-[a-z]+$/);
    await act(async () =>
      get('hazards').props.onPress({
        nativeEvent: { features: [{ properties: { id: hazard.id } }] },
      }),
    );
    return api;
  };

  it('shows what it is, how old, and lets someone nearby confirm it', async () => {
    const api = await show();
    expect(get('hazard-card')).toHaveTextContent(/روغن یا لغزنده.*۲۰ دقیقه پیش/);
    await fireEvent.press(get('hazard-still'));
    await waitFor(() =>
      expect(api.voteHazard).toHaveBeenCalledWith(HAZARD_ID, 1, { lat: 37.151, lon: 49.15 }),
    );
    await waitFor(() => expect(get('hazard-card')).toHaveTextContent(/۳ نفر/));
  });

  it('far away it says why the vote does not count', async () => {
    await show({ voteHazard: async () => Promise.reject(new ApiError(403, 'too_far')) });
    await fireEvent.press(get('hazard-gone'));
    expect(await screen.findByText(/نزدیک/)).toBeTruthy();
  });

  it('my own can be taken back, not voted on', async () => {
    const api = await show({}, fakeHazard({ mine: true }));
    expect(screen.queryByTestId('hazard-still')).toBeNull();
    await fireEvent.press(get('hazard-remove'));
    await waitFor(() => expect(api.deleteHazard).toHaveBeenCalledWith(HAZARD_ID));
    await waitFor(() => expect(screen.queryByTestId('hazard-card')).toBeNull());
  });
});

it('a wide province is asked for in pieces the API accepts', () => {
  expect(splitBbox([49, 36, 51, 38])).toEqual([[49, 36, 51, 38]]);
  const parts = splitBbox([54, 26, 60, 32]);
  expect(parts).toHaveLength(4);
  expect(parts[3]).toEqual([57, 29, 60, 32]);
});
