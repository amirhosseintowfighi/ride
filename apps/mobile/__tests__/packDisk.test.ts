/** The real disk layer on real files. The stand-in keeps expo-file-system's sync/async split. */
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import type * as nodePath from 'node:path';
import { join } from 'node:path';
import { createPackDisk } from '../src/packs/disk';
import { createRideDisk } from '../src/rides/disk';
import { createFillDisk } from '../src/rides/fills';
import { createSafetyNotice } from '../src/safety/notice';
import { createTripDisk } from '../src/trips/disk';
import { fakePack } from '../test/packs';
import { fakeTrip, TRIP_ID } from '../test/trip';

const mockRoot = fs.mkdtempSync(join(tmpdir(), 'pack-disk-'));

jest.mock('expo-file-system', () => {
  const nfs = jest.requireActual<typeof fs>('node:fs');
  const path = jest.requireActual<typeof nodePath>('node:path');
  class Entry {
    path: string;
    constructor(...parts: (string | Entry)[]) {
      this.path = path.join(...parts.map((p) => (typeof p === 'string' ? p : p.path)));
    }
    get uri() {
      return `file://${this.path}`;
    }
    get name() {
      return path.basename(this.path);
    }
    get exists() {
      return nfs.existsSync(this.path);
    }
    delete() {
      nfs.rmSync(this.path, { recursive: true });
    }
  }
  class File extends Entry {
    get size() {
      return nfs.statSync(this.path).size;
    }
    create() {
      nfs.writeFileSync(this.path, '');
    }
    textSync() {
      return nfs.readFileSync(this.path, 'utf8');
    }
    writeSync(text: string) {
      nfs.writeFileSync(this.path, text);
    }
    async write(text: string) {
      await new Promise((r) => setTimeout(r, 5));
      nfs.writeFileSync(this.path, text);
    }
    open() {
      const target = this.path;
      return {
        writeBytesSync: (b: Uint8Array) => nfs.appendFileSync(target, b),
        close: () => {},
      };
    }
  }
  class Directory extends Entry {
    create() {
      nfs.mkdirSync(this.path, { recursive: true });
    }
    list() {
      return nfs
        .readdirSync(this.path, { withFileTypes: true })
        .map((d) => (d.isDirectory() ? new Directory(this, d.name) : new File(this, d.name)));
    }
  }
  return {
    File,
    Directory,
    FileMode: { Append: 'wa', ReadOnly: 'r' },
    Paths: {
      get document() {
        return new Directory(mockRoot);
      },
      availableDiskSpace: 1e9,
    },
  };
});

afterAll(() => fs.rmSync(mockRoot, { recursive: true, force: true }));

it('a committed pack is on disk as soon as commit returns', () => {
  const disk = createPackDisk();
  const { pack } = fakePack('v1');
  disk.partial(pack, 'tiles.pmtiles').append(new Uint8Array([1, 2, 3]));
  expect(disk.installed()).toEqual([]);
  disk.commit(pack);
  expect(disk.installed().map((i) => i.pack.version)).toEqual(['v1']);
});

it('keeps only the named versions', () => {
  const disk = createPackDisk();
  const { pack } = fakePack('v2');
  disk.partial(pack, 'tiles.pmtiles').append(new Uint8Array([1]));
  disk.commit(pack);
  disk.remove(pack.regionKey, ['v2']);
  expect(disk.installed().map((i) => i.pack.version)).toEqual(['v2']);
  disk.remove(pack.regionKey);
  expect(disk.installed()).toEqual([]);
});

describe('saved trips', () => {
  const other = '00000000-0000-4000-8000-0000000000c2';
  it('are on disk as soon as save returns, and survive a new start of the app', () => {
    const disk = createTripDisk();
    expect(disk.list()).toEqual([]);
    disk.save(fakeTrip());
    disk.save(fakeTrip({ id: other, createdAt: '2026-12-24T06:00:00.000Z' }));
    const again = createTripDisk();
    expect(again.list().map((t) => t.id)).toEqual([other, TRIP_ID]); // newest first
    expect(again.get(TRIP_ID)).toEqual(fakeTrip());
  });
  it('saving again replaces, also when the new content is shorter', () => {
    const disk = createTripDisk();
    disk.save(fakeTrip({ title: 'x'.repeat(80) }));
    disk.save(fakeTrip({ title: 'کوتاه' }));
    expect(disk.get(TRIP_ID)!.title).toBe('کوتاه');
  });
  it('a damaged file is skipped, not a crash', () => {
    const disk = createTripDisk();
    fs.writeFileSync(join(mockRoot, 'trips', `${other}.json`), '{"id":');
    expect(disk.get(other)).toBeNull();
    expect(disk.list().map((t) => t.id)).toEqual([TRIP_ID]);
  });
  it('remove and clear', () => {
    const disk = createTripDisk();
    disk.remove(TRIP_ID);
    disk.remove(TRIP_ID);
    expect(disk.get(TRIP_ID)).toBeNull();
    disk.clear();
    expect(disk.list()).toEqual([]);
  });
});

describe('recorded rides, waiting fill-ups and the safety notice', () => {
  const ride = {
    id: '00000000-0000-4000-8000-0000000000e1',
    bikeId: null,
    title: 'سفر',
    startedAt: 1000,
    endedAt: 2000,
    distanceM: 100,
    elapsedS: 1,
    movingS: 1,
    avgKph: 1,
    maxKph: 1,
    gainM: null,
    minAltM: null,
    maxAltM: null,
    gaps: 0,
    gapM: 0,
    lines: [[[51, 36] as [number, number], [51.1, 36] as [number, number]]],
    profile: null,
    fuel: null,
  };
  it('a ride being recorded survives a restart and is not listed as a saved one', () => {
    const active = { id: ride.id, bikeId: null, startedAt: 5 };
    createRideDisk().setActive(active);
    const disk = createRideDisk();
    expect(disk.active()).toEqual(active);
    expect(disk.list()).toEqual([]);
    expect(disk.logPath(ride.id)).toBe(join(mockRoot, 'rides', `${ride.id}.log`));
    disk.setActive(null);
    expect(createRideDisk().active()).toBeNull();
  });
  it('removing a ride removes its track too', () => {
    const disk = createRideDisk();
    disk.save(ride);
    fs.writeFileSync(disk.logPath(ride.id), 'F 1\n');
    expect(createRideDisk().get(ride.id)).toEqual(ride);
    expect(disk.log(ride.id)).toBe('F 1\n');
    disk.remove(ride.id);
    expect(disk.list()).toEqual([]);
    expect(fs.existsSync(disk.logPath(ride.id))).toBe(false);
  });
  it('fill-ups and the accepted notice survive a restart', () => {
    expect(createFillDisk().load().pending).toEqual([]);
    const state = { pending: [], last: { bike: '2026-05-01T00:00:00.000Z' }, counted: {} };
    createFillDisk().save(state);
    expect(createFillDisk().load()).toEqual(state);
    expect(createSafetyNotice().accepted()).toBe(false);
    createSafetyNotice().accept();
    expect(createSafetyNotice().accepted()).toBe(true);
  });
});
