import type { RangeResponse, Source } from 'pmtiles';
import { expect, it } from 'vitest';
import { shared } from './tiles';

/** Answers when told to. */
function slow() {
  const asked: { at: number; answer: (r: RangeResponse) => void; fail: (e: Error) => void }[] = [];
  const source: Source = {
    getKey: () => '/basemap/overview/1.pmtiles',
    getBytes: (at) =>
      new Promise((answer, fail) => {
        asked.push({ at, answer, fail });
      }),
  };
  return { asked, source: shared(source) };
}
const bytes = (...b: number[]) => ({ data: new Uint8Array(b).buffer });

it('asks once for a piece that two want at the same time, and gives each its own copy', async () => {
  const { asked, source } = slow();
  const both = Promise.all([source.getBytes(10, 3), source.getBytes(10, 3)]);
  expect(asked).toHaveLength(1);
  asked[0]!.answer(bytes(1, 2, 3));
  const [a, b] = await both;
  // the map hands the bytes to its worker, after which the sender's copy is empty
  structuredClone(a.data, { transfer: [a.data] });
  expect([...new Uint8Array(b.data)]).toEqual([1, 2, 3]);
});

it('asks separately for other pieces, and again for one that is done or failed', async () => {
  const { asked, source } = slow();
  const one = source.getBytes(10, 3);
  void source.getBytes(10, 4);
  void source.getBytes(11, 3);
  expect(asked).toHaveLength(3);
  asked[0]!.fail(new Error('offline'));
  await expect(one).rejects.toThrow('offline');
  const again = source.getBytes(10, 3);
  asked[3]!.answer(bytes(1, 2, 3));
  await again;
  void source.getBytes(10, 3);
  expect(asked).toHaveLength(5);
});

it('lets one give up without taking the piece from the other', async () => {
  const { asked, source } = slow();
  const stop = new AbortController();
  const gone = source.getBytes(10, 3, stop.signal);
  const stays = source.getBytes(10, 3);
  stop.abort();
  await expect(gone).rejects.toMatchObject({ name: 'AbortError' });
  asked[0]!.answer(bytes(7));
  expect(new Uint8Array((await stays).data)[0]).toBe(7);
});
