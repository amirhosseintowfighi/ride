/** The real disk layer on real files. The stand-in keeps expo-file-system's sync/async split. */
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import type * as nodePath from 'node:path';
import { join } from 'node:path';
import { createPackDisk } from '../src/packs/disk';
import { fakePack } from '../test/packs';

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
