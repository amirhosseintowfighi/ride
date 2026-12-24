import { describe, expect, it } from 'vitest';
import { LogReader } from './log';

const text = [
  'F 1000000 36.1 51.2 1200.5 4.2 12.5 90',
  'F 1001000 36.10011 51.2 - 4 - -',
  'P 1002000',
  'R 1060000',
  'F 1061000 36.1002 51.2 1201 4 12 0',
  'E 1062000',
  '',
].join('\n');

describe('the log the native recorder writes', () => {
  it('reads fixes, pauses and the end', () => {
    const r = new LogReader();
    r.push(text);
    expect(r.ended).toBe(true);
    expect(r.last).toMatchObject({ lat: 36.1002, lon: 51.2, alt: 1201, speed: 12, heading: 0 });
    expect(r.engine.stats()).toMatchObject({
      phase: 'recording',
      elapsedS: 3,
      startedAt: 1_000_000,
    });
  });
  it('gives the same ride whatever the size of the pieces', () => {
    const whole = new LogReader();
    whole.push(text);
    for (const size of [1, 7, 40]) {
      const r = new LogReader();
      for (let i = 0; i < text.length; i += size) r.push(text.slice(i, i + size));
      expect(r.engine.stats()).toEqual(whole.engine.stats());
    }
  });
  it('a line cut short by a crash is skipped, the rest still counts', () => {
    const r = new LogReader();
    r.push(
      'F 1000000 36.1 51.2 1200 4 0 -\nF 10010F 1002000 36.1 51.2 1200 4 0 -\nX what\nF 1003000 36.1 51.2 1200 4 0 -\n',
    );
    expect(r.engine.stats().elapsedS).toBe(3);
  });
  it('a pause is known at once', () => {
    const r = new LogReader();
    r.push('F 1000000 36.1 51.2 1200 4 0 -\nP 1001000\n');
    expect(r.engine.stats().phase).toBe('paused');
  });
});
