import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIORITY, type Announcement } from './announcer';
import { SpeechQueue } from './speech';

const line = (text: string, priority: number, topic = text): Announcement => ({
  topic,
  priority,
  clips: [],
  text,
});
const { info, soon, status, now } = PRIORITY;

let log: string[];
let done: (() => void)[];
let q: SpeechQueue;
beforeEach(() => {
  vi.useFakeTimers();
  log = [];
  done = [];
  q = new SpeechQueue({
    speak: (a, d) => {
      log.push(a.text);
      done.push(d);
    },
    stop: () => log.push('■'),
  });
});
afterEach(() => vi.useRealTimers());
const finish = () => done.at(-1)!();

describe('one line at a time', () => {
  it('waits for the end of each', () => {
    q.say([line('a', soon), line('b', soon)]);
    expect(log).toEqual(['a']);
    finish();
    expect(log).toEqual(['a', 'b']);
    finish();
    q.say([line('c', soon)]);
    expect(log).toEqual(['a', 'b', 'c']);
  });
  it('the most urgent goes first, equals keep their order', () => {
    q.say([line('x', now)]);
    q.say([line('info', info), line('s1', status), line('soon', soon), line('s2', status)]);
    for (let i = 0; i < 4; i++) finish();
    expect(log).toEqual(['x', 's1', 's2', 'soon', 'info']);
  });
});

describe('cancelling', () => {
  it('only something more urgent interrupts', () => {
    q.say([line('soon', soon)]);
    q.say([line('soon 2', soon)]);
    expect(log).toEqual(['soon']);
    q.say([line('turn', now)]);
    expect(log).toEqual(['soon', '■', 'turn']);
    finish();
    expect(log.at(-1)).toBe('soon 2');
  });
  it('a line that was cut off does not end the one that replaced it', () => {
    q.say([line('soon', soon), line('later', info)]);
    const cut = done[0]!;
    q.say([line('turn', now)]);
    cut();
    expect(log).toEqual(['soon', '■', 'turn']);
    finish();
    expect(log.at(-1)).toBe('later');
  });
  it('newer words about the same turn replace the waiting ones', () => {
    q.say([line('x', status)]);
    q.say([line('500', soon, 't1'), line('other', soon, 't2')]);
    q.say([line('200', soon, 't1')]);
    for (let i = 0; i < 3; i++) finish();
    expect(log).toEqual(['x', 'other', '200']);
  });
  it('…but a lesser line never replaces an urgent one that is waiting', () => {
    q.say([line('x', now)]);
    q.say([line('turn', now, 't1')]);
    q.say([line('200', soon, 't1')]);
    finish();
    expect(log.at(-1)).toBe('turn');
  });
  it('drop ends what is no longer true, also in mid-sentence', () => {
    q.say([line('a', soon, 't1'), line('b', soon, 't1x'), line('c', soon, 't2')]);
    q.drop((a) => a.topic.startsWith('t1'));
    expect(log).toEqual(['a', '■', 'c']);
  });
  it('drop leaves a line that is still true alone', () => {
    q.say([line('a', soon, 't1'), line('b', soon, 't2')]);
    q.drop((a) => a.topic === 't2');
    expect(log).toEqual(['a']);
    finish();
    expect(log).toEqual(['a']);
  });
});

describe('mute', () => {
  it('stops at once and does not catch up afterwards', () => {
    q.say([line('a', soon), line('b', soon)]);
    q.muted = true;
    q.say([line('c', now)]);
    expect(log).toEqual(['a', '■']);
    q.muted = false;
    expect(log).toEqual(['a', '■']);
    q.say([line('d', soon)]);
    expect(log.at(-1)).toBe('d');
  });
});

it('a voice that never reports back is given up on', () => {
  q.say([line('silent', soon), line('next', soon)]);
  vi.advanceTimersByTime(3000);
  expect(log).toEqual(['silent']);
  vi.advanceTimersByTime(2000);
  expect(log).toEqual(['silent', '■', 'next']);
});
it('a voice that answers at once does not get stuck', () => {
  const said: string[] = [];
  const quick = new SpeechQueue({
    speak: (a, d) => {
      said.push(a.text);
      d();
    },
    stop: () => {},
  });
  quick.say([line('a', soon), line('b', soon), line('c', info)]);
  expect(said).toEqual(['a', 'b', 'c']);
});
