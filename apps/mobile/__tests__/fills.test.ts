import { ApiError } from '../src/api/client';
import { addFill, flushFills, memoryFills } from '../src/rides/fills';

const BIKE = '00000000-0000-4000-8000-0000000000b1';
const ride = (id: string, startedAt: string, km: number, litres: number, bikeId = BIKE) => ({
  id,
  bikeId,
  startedAt: Date.parse(startedAt),
  km,
  litres,
});
const rides = [
  ride('a', '2026-05-01T06:00:00Z', 100, 4),
  ride('b', '2026-05-03T06:00:00Z', 50, 2.5),
  ride('c', '2026-05-04T08:00:00Z', 70, 3, 'another bike'),
];
const input = { liters: 7.5, odometerKm: 12_000, fullTank: true };

describe('fill-ups on the phone', () => {
  const recorded = (f: ReturnType<typeof memoryFills>) =>
    f.load().pending.map((p) => [p.body.recordedKm, p.body.recordedL]);

  it('takes along the rides of this bike since the fill-up before', () => {
    const fills = memoryFills();
    addFill(fills, rides.slice(0, 1), BIKE, input, null, new Date('2026-05-02T00:00:00Z'));
    addFill(fills, rides, BIKE, input, null, new Date('2026-05-05T00:00:00Z'));
    expect(recorded(fills)).toEqual([
      [100, 4],
      [50, 2.5],
    ]);
  });

  it('petrol in the middle of a ride: each part goes to its own fill-up', () => {
    const fills = memoryFills();
    const day = '2026-05-01T06:00:00Z';
    addFill(fills, [ride('a', day, 80, 3)], BIKE, input, null, new Date('2026-05-01T08:00:00Z'));
    addFill(fills, [ride('a', day, 200, 8)], BIKE, input, null, new Date('2026-05-01T12:00:00Z'));
    expect(recorded(fills)).toEqual([
      [80, 3],
      [120, 5],
    ]);
  });

  it('rides from before a fill-up logged on another phone do not count', () => {
    const fills = memoryFills();
    addFill(
      fills,
      rides,
      BIKE,
      input,
      '2026-05-02T00:00:00.000Z',
      new Date('2026-05-05T00:00:00Z'),
    );
    expect(recorded(fills)).toEqual([[50, 2.5]]);
  });

  it('works without a network and is sent once there is one, with the same id', async () => {
    const fills = memoryFills();
    addFill(fills, rides, BIKE, input, null, new Date('2026-05-05T10:00:00Z'));
    const putFuelLog = jest.fn().mockRejectedValueOnce(new ApiError(0, 'network'));
    await flushFills(fills, { putFuelLog });
    expect(fills.load().pending).toHaveLength(1);
    putFuelLog.mockResolvedValue({ bike: {}, logs: [] });
    await flushFills(fills, { putFuelLog });
    expect(fills.load().pending).toEqual([]);
    expect(putFuelLog.mock.calls[0]).toEqual(putFuelLog.mock.calls[1]);
    expect(putFuelLog.mock.calls[0]![2]).toMatchObject({
      ...input,
      recordedKm: 150,
      recordedL: 6.5,
    });
  });

  it('a refused fill-up is kept and marked, and does not block the others', async () => {
    const fills = memoryFills();
    addFill(fills, [], BIKE, input, null);
    addFill(fills, [], BIKE, input, null);
    const putFuelLog = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(404, 'bike_not_found'))
      .mockResolvedValue({ bike: {}, logs: [] });
    await flushFills(fills, { putFuelLog });
    expect(fills.load().pending).toMatchObject([{ refused: true }]);
  });
});
