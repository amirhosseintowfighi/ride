import { createRecorder, type RideFuelContext } from '../src/rides/recorder';
import { fakeTracker, fixes, memoryRides } from '../test/rides';

const BIKE = '00000000-0000-4000-8000-0000000000b1';
const context: RideFuelContext = {
  bike: {
    massKg: 142,
    massIncludesFuel: true,
    tankL: 8,
    reserveFraction: 0.15,
    cdA: 0.6,
    crrAsphalt: 0.02,
    crrUnpaved: 0.045,
    etaEngine: 0.23,
    etaDrivetrain: 0.88,
    auxPowerW: 150,
    idleLph: 0.5,
  },
  load: { riderKg: 80, luggageKg: 0, passengerKg: 0 },
  calibration: { factor: 1, spread: null, calibrated: false },
};
const T0 = Date.UTC(2026, 11, 20, 10);

function setup() {
  const tracker = fakeTracker();
  const disk = memoryRides(tracker.logs);
  const make = () =>
    createRecorder({ native: () => tracker.native, disk, fuelContext: () => context });
  return { ...tracker, disk, make, store: make() };
}
const id = (s: ReturnType<typeof setup>) => s.store.getState().active!.id;
const write = (s: ReturnType<typeof setup>, lines: string[]) =>
  lines.forEach((l) => s.append(s.disk.logPath(s.disk.active()!.id), l));

beforeEach(() => jest.useFakeTimers({ now: T0 }));
afterEach(() => jest.useRealTimers());

describe('recording a ride', () => {
  it('starts the service, follows its log and saves the ride', async () => {
    const s = setup();
    await s.store.getState().start(BIKE);
    expect(s.native.start).toHaveBeenCalledWith(
      s.disk.logPath(id(s)),
      expect.any(String),
      expect.any(String),
    );
    write(s, fixes(T0, 300));
    jest.setSystemTime(T0 + 299_000);
    await s.store.getState().sync();
    const { stats, liveL } = s.store.getState();
    expect(stats!.distanceM).toBeCloseTo(299 * 20, -2);
    expect(liveL).toBeGreaterThan(0.1);
    const saved = await s.store.getState().finish();
    expect(saved!.fuel!.modelL).toBeCloseTo(liveL!, 5);
    expect(saved!.title).toBe('سفر ۲۹ آذر ۱۴۰۵، ساعت ۱۳:۳۰');
    expect(s.disk.list()).toHaveLength(1);
    expect(s.store.getState().active).toBeNull();
    expect(s.state.running).toBe(false);
  });

  it('a ride without movement is not saved and leaves nothing behind', async () => {
    const s = setup();
    await s.store.getState().start(BIKE);
    expect(await s.store.getState().finish()).toBeNull();
    expect(s.disk.list()).toEqual([]);
    expect(s.logs.size).toBe(0);
  });

  it.each(['during a pause', 'right after going on, before the next fix'])(
    'a ride that is ended %s is saved',
    async (when) => {
      const s = setup();
      await s.store.getState().start(BIKE);
      write(s, fixes(T0, 60));
      jest.setSystemTime(T0 + 60_000);
      await s.store.getState().pause();
      if (when.startsWith('right')) await s.store.getState().resume();
      const saved = await s.store.getState().finish();
      expect(saved!.distanceM).toBeCloseTo(59 * 20, -2);
      expect(s.disk.list()).toHaveLength(1);
      expect(s.logs.size).toBe(1);
    },
  );

  it('pause and resume go to the service; the pause shows at once', async () => {
    const s = setup();
    await s.store.getState().start(BIKE);
    write(s, fixes(T0, 60));
    jest.setSystemTime(T0 + 60_000);
    await s.store.getState().pause();
    expect(s.store.getState().stats!.phase).toBe('paused');
    await s.store.getState().resume();
    expect(s.native.start).toHaveBeenCalledTimes(2);
  });

  it('the app was killed: the ride goes on, and the service is started again if it died too', async () => {
    const s = setup();
    await s.store.getState().start(BIKE);
    write(s, fixes(T0, 100));
    const alive = s.make();
    await alive.getState().restore();
    expect(alive.getState().stats!.distanceM).toBeGreaterThan(1900);
    expect(alive.getState().active!.id).toBe(id(s));
    // also if the recorder runs: one that Android restarted from the background may get no GPS
    expect(s.native.start).toHaveBeenCalledTimes(2);
    write(s, fixes(T0 + 100_000, 100, 20, 2000));
    await alive.getState().sync();
    const { distanceM, movingS } = alive.getState().stats!;
    expect(distanceM).toBeGreaterThan(3900); // the second start is no break in the ride
    expect(movingS).toBeGreaterThan(195);
  });

  it('a paused ride stays paused after a restart', async () => {
    const s = setup();
    await s.store.getState().start(BIKE);
    write(s, fixes(T0, 100));
    await s.store.getState().pause();
    const again = s.make();
    await again.getState().restore();
    expect(again.getState().stats!.phase).toBe('paused');
    expect(s.native.start).toHaveBeenCalledTimes(1);
  });

  it('forgotten: an hour of standing saves the ride by itself, ended where the bike stopped', async () => {
    const s = setup();
    await s.store.getState().start(BIKE);
    write(s, [...fixes(T0, 100), ...fixes(T0 + 100_000, 3700, 0, 2000)]);
    jest.setSystemTime(T0 + 3_800_000);
    await s.store.getState().sync();
    expect(s.store.getState().active).toBeNull();
    const [ride] = s.disk.list();
    expect(ride!.elapsedS).toBeLessThan(105);
    expect(s.store.getState().autoSavedId).toBe(ride!.id);
  });

  it('two syncs at once read the log only once', async () => {
    const s = setup();
    await s.store.getState().start(BIKE);
    write(s, fixes(T0, 50));
    await Promise.all([s.store.getState().sync(), s.store.getState().sync()]);
    expect(s.store.getState().stats!.distanceM).toBeLessThan(1000);
  });

  it('a service that refuses to start leaves no half-started ride', async () => {
    const s = setup();
    (s.native.start as jest.Mock).mockRejectedValueOnce(new Error('no permission'));
    await expect(s.store.getState().start(BIKE)).rejects.toThrow();
    expect(s.disk.active()).toBeNull();
    expect(s.store.getState().active).toBeNull();
  });
});
