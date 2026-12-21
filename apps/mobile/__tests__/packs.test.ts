import { randomBytes } from 'node:crypto';
import { Sha256 } from '../src/packs/sha256';
import { formatBytesFa } from '../src/packs/format';
import { activePack, createPackStore } from '../src/packs/store';
import { fakePack, memoryDisk, rangeServer, sha } from '../test/packs';

const store = (disk: ReturnType<typeof memoryDisk>, fetchImpl: typeof fetch) =>
  createPackStore({ disk, baseUrl: 'http://api', fetchImpl, chunkBytes: 1000 });

describe('Sha256', () => {
  it('matches Node crypto for every padding case and any chunking', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 128, 1000, 70_001]) {
      const data = new Uint8Array(randomBytes(n));
      const h = new Sha256();
      for (let i = 0; i < n;) {
        const step = 1 + ((i * 31 + 7) % 200);
        h.update(data.subarray(i, i + step));
        i += step;
      }
      expect(h.hex()).toBe(sha(data));
    }
  });
});

describe('pack downloads', () => {
  it('downloads in ranges, verifies, and only then lists the pack as installed', async () => {
    const p = fakePack();
    const disk = memoryDisk();
    const srv = rangeServer([p]);
    const s = store(disk, srv.fetchImpl);
    await s.getState().download(p.pack);
    expect(srv.ranges).toEqual([
      'tiles.pmtiles bytes=0-999',
      'tiles.pmtiles bytes=1000-1999',
      'tiles.pmtiles bytes=2000-2499',
      'index.sqlite bytes=0-299',
    ]);
    expect(s.getState().jobs).toEqual({});
    expect(s.getState().installed.map((i) => i.pack.version)).toEqual(['v1']);
  });

  it('resumes from the bytes on disk after the app was killed', async () => {
    const p = fakePack();
    const disk = memoryDisk();
    const first = rangeServer([p], (n) => {
      if (n === 3) throw new TypeError('Network request failed');
    });
    const killed = store(disk, first.fetchImpl);
    await killed.getState().download(p.pack);
    expect(killed.getState().jobs['test-area']).toEqual({
      state: 'error',
      error: 'network',
      bytes: 2000,
    });
    expect(killed.getState().installed).toEqual([]); // half a pack is never usable

    const second = rangeServer([p]);
    const restarted = store(memoryDisk({ files: disk.files }), second.fetchImpl);
    expect(restarted.getState().unfinishedBytes(p.pack)).toBe(2000); // the card offers «ادامه»
    await restarted.getState().download(p.pack);
    expect(second.ranges[0]).toBe('tiles.pmtiles bytes=2000-2499');
    expect(restarted.getState().installed).toHaveLength(1);
  });

  it('pauses, and continues when resumed straight away', async () => {
    const p = fakePack();
    const disk = memoryDisk();
    let paused = false;
    const srv = rangeServer([p], (n) => {
      if (n === 2 && !paused) {
        paused = true;
        s.getState().pause('test-area');
      }
    });
    const s = store(disk, srv.fetchImpl);
    const one = s.getState().download(p.pack);
    while (!paused) await new Promise((r) => setTimeout(r, 0));
    expect(s.getState().jobs['test-area']?.state).toBe('paused');
    const two = s.getState().download(p.pack);
    await Promise.all([one, two]);
    expect(s.getState().installed).toHaveLength(1);
    expect(srv.ranges.filter((r) => r === 'tiles.pmtiles bytes=0-999')).toHaveLength(1);
  });

  it('deletes a file that does not match its checksum', async () => {
    const p = fakePack();
    p.content['tiles.pmtiles'][1234]! ^= 1;
    const disk = memoryDisk();
    const s = store(disk, rangeServer([p]).fetchImpl);
    await s.getState().download(p.pack);
    expect(s.getState().jobs['test-area']).toMatchObject({ state: 'error', error: 'corrupt' });
    expect(disk.files.size).toBe(0);
  });

  it.each([
    ['superseded', () => new Response('{}', { status: 410 })],
    ['server', () => new Response('whole file', { status: 200 })], // never append a full body
    ['network', () => new Response('cut', { status: 206 })],
  ] as const)('reports %s and writes nothing', async (error, res) => {
    const p = fakePack();
    const disk = memoryDisk();
    const s = store(disk, rangeServer([p], () => res()).fetchImpl);
    await s.getState().download(p.pack);
    expect(s.getState().jobs['test-area']).toMatchObject({ state: 'error', error });
    expect(disk.files.size).toBe(0);
  });

  it('does not start when the phone is nearly full', async () => {
    const p = fakePack();
    const srv = rangeServer([p]);
    const s = store(memoryDisk({ free: 1000 }), srv.fetchImpl);
    await s.getState().download(p.pack);
    expect(s.getState().jobs['test-area']?.error).toBe('no_space');
    expect(srv.ranges).toEqual([]);
  });

  it('keeps the old version until the update is complete', async () => {
    const [v1, v2] = [fakePack('v1'), fakePack('v2')];
    const disk = memoryDisk();
    await store(disk, rangeServer([v1]).fetchImpl)
      .getState()
      .download(v1.pack);
    const versions = () => disk.installed().map((i) => i.pack.version);
    const flaky = rangeServer([v2], (n) => {
      if (n === 4) throw new TypeError('offline');
    });
    await store(disk, flaky.fetchImpl).getState().download(v2.pack);
    expect(versions()).toEqual(['v1']);
    await store(disk, rangeServer([v2]).fetchImpl)
      .getState()
      .download(v2.pack);
    expect(versions()).toEqual(['v2']);
    expect([...disk.files.keys()].some((k) => k.includes('/v1/'))).toBe(false);
  });

  it('clears the leftovers of a version the server has replaced', async () => {
    const [v1, v2] = [fakePack('v1'), fakePack('v2')];
    const disk = memoryDisk();
    const cut = rangeServer([v1], (n) => {
      if (n === 2) throw new TypeError('offline');
    });
    await store(disk, cut.fetchImpl).getState().download(v1.pack);
    expect([...disk.files.keys()]).toEqual(['test-area/v1/tiles.pmtiles']);
    const offline = rangeServer([v2], () => {
      throw new TypeError('offline');
    });
    await store(disk, offline.fetchImpl).getState().download(v2.pack);
    expect(disk.files.size).toBe(0);
  });

  it('removing during a download leaves nothing behind', async () => {
    const p = fakePack();
    const disk = memoryDisk();
    const srv = rangeServer([p], (n) => {
      if (n === 2) s.getState().remove('test-area');
    });
    const s = store(disk, srv.fetchImpl);
    await s.getState().download(p.pack);
    expect(disk.files.size).toBe(0);
    expect(s.getState().jobs).toEqual({});
  });
});

it('shows the chosen pack, else the one the rider is in', () => {
  const at = (key: string, bbox: [number, number, number, number]) => ({
    path: key,
    pack: { ...fakePack().pack, regionKey: key, bbox },
  });
  const installed = [at('a', [49, 36, 50, 37]), at('b', [51, 35, 52, 36])];
  expect(activePack({ installed, activeRegion: null }, { lon: 51.5, lat: 35.5 })?.path).toBe('b');
  expect(activePack({ installed, activeRegion: 'a' }, { lon: 51.5, lat: 35.5 })?.path).toBe('a');
  expect(activePack({ installed, activeRegion: 'gone' })?.path).toBe('a');
  expect(activePack({ installed: [], activeRegion: null })).toBeNull();
});

it('formats sizes in Persian', () => {
  expect(formatBytesFa(17_020_693)).toBe('۱۷ مگابایت');
  expect(formatBytesFa(1_250_000)).toBe('۱٫۳ مگابایت');
  expect(formatBytesFa(2_800)).toBe('۳ کیلوبایت');
  expect(formatBytesFa(2_400_000_000)).toBe('۲٫۴ گیگابایت');
});
