/**
 * The server for trying the app on a phone (D-070): `pnpm preview:serve`. Needs Docker Desktop.
 * Its own database, Redis number and folder, so the data of `pnpm dev` stays as it is.
 *   --data <file>   the Gilan data from a file; default: download it once from the GitHub release
 * To start over: `pnpm preview:reset`.
 */
import { spawn, spawnSync, type ChildProcess, type StdioOptions } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { createGunzip } from 'node:zlib';
import { parseArgs } from 'node:util';
import { lanAddresses } from '../src/preview/lan';
import { DEMO_PHONE } from '../src/preview/demo';

const DATA_URL =
  'https://github.com/amirhosseintowfighi/ride/releases/download/v0.1.0-preview.1/gilan-data.tar.gz';
const DB = 'ride_preview';
const [API_PORT, WEB_PORT] = [4000, 3001];

const api = resolve(import.meta.dirname, '..');
const root = resolve(api, '../..');
const home = join(api, 'storage-preview');
const DOWNLOAD = join(home, 'gilan-data.tar.gz');
const { values: args } = parseArgs({
  options: { data: { type: 'string' }, reset: { type: 'boolean', default: false } },
});

const say = (text: string) => console.warn(`\n▸ ${text}`);
class Stop extends Error {}
/** one line for pnpm and docker, which are .cmd files on Windows; nothing typed by anybody in it */
function run(command: string, what: string, env: NodeJS.ProcessEnv = {}) {
  const r = spawnSync(command, {
    cwd: root,
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (r.status !== 0) throw new Stop(`${what} failed, see above`);
}
const COMPOSE = 'docker compose -f infra/docker-compose.yml';
const psql = (db: string, options = '') =>
  `${COMPOSE} exec -T postgres psql -U ride -d ${db} -v ON_ERROR_STOP=1 ${options}`;
/** one value out of the database */
function ask(db: string, sql: string): string {
  const stdio: StdioOptions = ['pipe', 'pipe', 'inherit'];
  const r = spawnSync(psql(db, '-At'), { cwd: root, shell: true, input: sql, stdio });
  if (r.status !== 0) throw new Stop(`the database refused: ${sql}`);
  return r.stdout.toString().trim();
}

const free = (port: number) =>
  new Promise<boolean>((done) => {
    const s = createServer()
      .once('error', () => done(false))
      .once('listening', () => s.close(() => done(true)))
      .listen(port, '0.0.0.0');
  });

async function dataFile(): Promise<string> {
  if (args.data) {
    const file = resolve(process.env.INIT_CWD ?? '.', args.data);
    if (!existsSync(file)) throw new Stop(`no such file: ${file}`);
    return file;
  }
  const file = DOWNLOAD;
  if (existsSync(file)) return file;
  say('Downloading the maps of Gilan (about 20 MB, once)');
  const r = await fetch(DATA_URL).catch((e: unknown) => {
    throw new Stop(`could not reach GitHub (${String(e)}). Download it yourself and pass --data:
  ${DATA_URL}`);
  });
  if (!r.ok) throw new Stop(`GitHub answered ${r.status} for ${DATA_URL}`);
  writeFileSync(`${file}.part`, new Uint8Array(await r.arrayBuffer()));
  renameSync(`${file}.part`, file);
  return file;
}

/** All or nothing, in one transaction: a run that was interrupted starts over cleanly. */
async function fill() {
  const file = await dataFile();
  say('Putting the data into the database');
  // tar has no drive letters in its paths everywhere, so the archive comes in as a stream
  const tar = spawn('tar', ['-xf', '-'], { cwd: home, stdio: ['pipe', 'inherit', 'inherit'] });
  await finished(tar, 'unpacking', () => createReadStream(file).pipe(createGunzip()));
  const load = spawn(psql(DB, '-q -1 -o /dev/null'), {
    cwd: root,
    shell: true,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  await finished(load, 'loading the database', () => createReadStream(join(home, 'db.sql')));
}
function finished(child: ChildProcess, what: string, input: () => NodeJS.ReadableStream) {
  return new Promise<void>((done, fail) => {
    const broken = (e: unknown) => {
      child.kill(); // it would wait for the rest of its input
      fail(new Stop(`${what} failed: ${String(e)}`));
    };
    child.once('error', broken);
    child.stdin!.on('error', () => {}); // the exit code says more
    child.once('exit', (code) => (code === 0 ? done() : broken(`code ${code}`)));
    input().on('error', broken).pipe(child.stdin!);
  });
}

/** Made up once on this computer: the ones in .env.example are public, and this is on a network. */
function secrets(): Record<string, string> {
  const file = join(home, 'secrets.json');
  if (!existsSync(file)) {
    const text = () => randomBytes(32).toString('hex');
    writeFileSync(file, JSON.stringify({ JWT_SECRET: text(), OTP_PEPPER: text() }));
  }
  return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
}

async function main() {
  if (args.reset) {
    run(`${COMPOSE} up -d --wait postgres`, 'Docker');
    run(psql('postgres', `-c "DROP DATABASE IF EXISTS ${DB} WITH (FORCE)"`), 'removing the data');
    rmSync(home, { recursive: true, force: true });
    return say('Preview data removed. `pnpm preview:serve` starts over.');
  }
  for (const port of [API_PORT, WEB_PORT])
    if (!(await free(port)))
      throw new Stop(`port ${port} is taken. Is \`pnpm dev\` or another preview still running?`);
  if (spawnSync('docker info', { shell: true, stdio: 'ignore' }).status !== 0)
    throw new Stop('Docker does not answer. Start Docker Desktop and wait until it is running.');
  mkdirSync(home, { recursive: true });

  say('Starting PostgreSQL and Redis');
  run(`${COMPOSE} up -d --wait postgres redis`, 'Docker');

  const ips = lanAddresses(networkInterfaces());
  const ip = ips[0] ?? 'localhost';
  const at = (port: number, host = ip) => `http://${host}:${port}`;
  // everything is said here, so that nothing from a .env file (a real key, another database) counts
  const env = {
    NODE_ENV: 'development',
    API_HOST: '0.0.0.0',
    API_PORT: String(API_PORT),
    LOG_LEVEL: 'warn',
    CORS_ORIGINS: at(WEB_PORT),
    WEB_URL: at(WEB_PORT),
    WEB_API_KEY: '',
    DATABASE_URL: `postgresql://ride:ride_dev_only@127.0.0.1:${process.env.POSTGRES_PORT ?? 5432}/${DB}`,
    REDIS_URL: `redis://127.0.0.1:${process.env.REDIS_PORT ?? 6379}/1`,
    TILE_PROVIDER: 'pmtiles',
    STORAGE_PROVIDER: 'local',
    LOCAL_STORAGE_DIR: join(home, 'storage'),
    ROAD_ATTRIBUTES_PROVIDER: 'postgis-osm',
    ...Object.fromEntries(
      ['GEOCODING', 'ROUTING', 'ELEVATION', 'WEATHER', 'NOTIFICATION', 'ADS', 'PAYMENT'].map(
        (p) => [`${p}_PROVIDER`, 'mock'],
      ),
    ),
    NESHAN_API_KEY: '',
    ...secrets(),
  };

  if (ask('postgres', `SELECT 1 FROM pg_database WHERE datname = '${DB}'`) !== '1')
    run(psql('postgres', `-c "CREATE DATABASE ${DB}"`), 'making the database');
  if (ask(DB, `SELECT to_regclass('"Place"') IS NULL`) === 't')
    await fill().catch((e: unknown) => {
      rmSync(DOWNLOAD, { force: true }); // it may be what is broken; the next start gets a new one
      throw e;
    });
  say('Migrations and sample data');
  run('pnpm --filter @ride/api generate', 'generate', env);
  run('pnpm db:migrate', 'migrations', env);
  run('pnpm db:seed', 'the seed', env);
  run('pnpm --filter @ride/api seed:preview', 'the sample data', env);

  say('Starting the API and the web');
  const children: ChildProcess[] = [];
  let stopping = false;
  const stop = (code: number) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    for (const c of children) c.kill();
  };
  const start = (cwd: string, bin: string, params: string[], extra: NodeJS.ProcessEnv) => {
    const file = createRequire(join(cwd, 'package.json')).resolve(bin);
    const c = spawn(process.execPath, [file, ...params], {
      cwd,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, ...extra },
    });
    c.once('exit', (code) => stop(code ?? 1));
    children.push(c);
  };
  process.once('SIGINT', () => stop(0));
  process.once('SIGTERM', () => stop(0));
  start(api, 'tsx/cli', ['src/server.ts'], env);
  start(
    join(root, 'apps/web'),
    'next/dist/bin/next',
    ['dev', '-H', '0.0.0.0', '-p', `${WEB_PORT}`],
    {
      NODE_ENV: 'development',
      APP_ENV: 'preview',
      API_URL: at(API_PORT, '127.0.0.1'),
      API_PUBLIC_URL: at(API_PORT),
      SITE_URL: at(WEB_PORT),
      WEB_API_KEY: '',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  );
  const answers = async (url: string) => {
    for (let i = 0; i < 120 && !stopping; i++) {
      if (
        await fetch(url).then(
          (r) => r.ok,
          () => false,
        )
      )
        return;
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (!stopping) throw new Stop(`${url} does not answer`);
  };
  try {
    await Promise.all([
      answers(`${at(API_PORT, '127.0.0.1')}/health`),
      answers(at(WEB_PORT, '127.0.0.1')),
    ]);
  } catch (e) {
    stop(1);
    throw e;
  }
  if (stopping) return;
  console.warn(`
────────────────────────────────────────────────────────────
  READY. Stop with Ctrl+C.

  «آدرس سرور» in the app:  ${ip}
${ips.length ? '' : '  (this computer is in no network; connect it to the Wi-Fi of the phone)\n'}${
    ips.length > 1 ? `  if that does not answer, try:  ${ips.slice(1).join('  ')}\n` : ''
  }  test in the browser of the phone:  ${at(API_PORT)}/health
  web pages:  ${at(WEB_PORT)}
  demo account:  ${DEMO_PHONE.replace('+98', '0')}  (the code is shown in the app)

  Only in your home network: anybody in it can sign in as anybody.
────────────────────────────────────────────────────────────`);
}

await main().catch((e: unknown) => {
  console.error(e instanceof Stop ? `\n✖ ${e.message}` : e);
  process.exitCode = 1;
});
