import { createAudioPlaylist, setAudioModeAsync } from 'expo-audio';
import { expoClipPlayer } from '../src/nav/clipPlayer';

type Status = { didJustFinish?: boolean; error?: { message: string } };
interface Fake {
  sources: number[];
  emit: (s: Status) => void;
  play: jest.Mock;
  destroy: jest.Mock;
}
const mockLists: Fake[] = [];
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => {}),
  createAudioPlaylist: jest.fn(({ sources }: { sources: number[] }) => {
    const listeners: ((s: Status) => void)[] = [];
    const list = {
      sources,
      emit: (s: Status) => listeners.forEach((l) => l(s)),
      addListener: jest.fn((_: string, l: (s: Status) => void) => listeners.push(l)),
      play: jest.fn(),
      destroy: jest.fn(),
    };
    mockLists.push(list);
    return list;
  }),
}));

beforeEach(() => {
  mockLists.length = 0;
  jest.clearAllMocks();
});

it('plays the files of one line as one list and reports the end once', () => {
  const done = jest.fn();
  expoClipPlayer().play([1, 2], done);
  const [list] = mockLists;
  expect(list!.sources).toEqual([1, 2]);
  expect(list!.play).toHaveBeenCalled();
  list!.emit({ didJustFinish: false });
  expect(done).not.toHaveBeenCalled();
  list!.emit({ didJustFinish: true });
  list!.emit({ didJustFinish: true });
  expect(done).toHaveBeenCalledTimes(1);
  expect(list!.destroy).toHaveBeenCalledTimes(1);
});

it('a broken file does not hold up the next line', () => {
  const done = jest.fn();
  expoClipPlayer().play([1], done);
  mockLists[0]!.emit({ error: { message: 'x' } });
  expect(done).toHaveBeenCalledTimes(1);
});

it('a player that cannot start does not hold up the next line', () => {
  jest.mocked(createAudioPlaylist).mockImplementationOnce(() => {
    throw new Error('x');
  });
  const done = jest.fn();
  expoClipPlayer().play([1], done);
  expect(done).toHaveBeenCalledTimes(1);
});

it('stop silences at once; a new line ends the old one', () => {
  const player = expoClipPlayer();
  const first = jest.fn();
  player.play([1], first);
  player.play([2], jest.fn());
  expect(mockLists[0]!.destroy).toHaveBeenCalled();
  mockLists[0]!.emit({ didJustFinish: true });
  expect(first).not.toHaveBeenCalled();
  player.stop();
  player.stop();
  expect(mockLists[1]!.destroy).toHaveBeenCalledTimes(1);
});

it('music gets quieter, and a phone on silent still guides', () => {
  expoClipPlayer();
  expect(setAudioModeAsync).toHaveBeenCalledWith(
    expect.objectContaining({ interruptionMode: 'duckOthers', playsInSilentMode: true }),
  );
});
