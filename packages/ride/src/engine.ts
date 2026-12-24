import { GainCounter, haversineM } from '@ride/geo';
import { Motion } from '@ride/nav';

/** One GPS fix, as the phone reports it. null = the phone didn't say. */
export interface TrackPoint {
  /** milliseconds since 1970 */
  t: number;
  lat: number;
  lon: number;
  /** metres */
  alt: number | null;
  acc: number | null;
  /** m/s */
  speed: number | null;
  /** degrees from north */
  heading: number | null;
}

/**
 * stopped: stood for more than 3 minutes. The ride ends where the bike stopped, and goes on by itself
 * if the bike moves again. finished: nothing for an hour, over for good.
 */
export type RidePhase = 'recording' | 'paused' | 'stopped' | 'finished';

/** About 100 m of riding: the unit for heights and fuel. */
export interface RideBlock {
  lengthM: number;
  seconds: number;
  /** speed at both ends, m/s */
  v0: number;
  v1: number;
  /** distance from the start at the end of the block */
  toM: number;
  altM: number | null;
}

export interface RideStats {
  phase: RidePhase;
  startedAt: number | null;
  /** when the bike last stood still for good, or the last fix */
  endedAt: number | null;
  distanceM: number;
  /** without pauses and auto-stops; short stops are included */
  elapsedS: number;
  movingS: number;
  avgKph: number | null;
  maxKph: number | null;
  /** null: the phone gave no heights */
  gainM: number | null;
  minAltM: number | null;
  maxAltM: number | null;
  /** stretches without GPS, counted as straight lines */
  gaps: number;
  gapM: number;
  blocks: readonly RideBlock[];
  /** what was ridden, split where the line is broken */
  segments: readonly (readonly TrackPoint[])[];
}

const MAX_ACC_M = 50;
/** 250 km/h: faster than any bike here, so the fix is wrong */
const MAX_MPS = 70;
/** this many fixes that agree with each other are believed after all */
const BELIEVE_AFTER = 3;
/** Moving starts above the first and ends below the second; between them nothing changes. */
const MOVE_MPS = 2;
const STAND_MPS = 1;
/** a bike that is this far from where it stood has moved, however slowly */
const LEFT_M = 25;
/** shorter steps are mostly GPS noise */
const STEP_M = 5;
const GAP_MS = 15_000;
export const AUTO_STOP_MS = 180_000;
export const GIVE_UP_MS = 3_600_000;
const BLOCK_M = 100;

const known = (p: TrackPoint) =>
  Number.isFinite(p.t) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lon) <= 180 &&
  (p.acc === null || p.acc <= MAX_ACC_M);

/** Turns fixes into the numbers of a ride, one fix at a time. No clock and no I/O of its own. */
export class RideEngine {
  private phase: RidePhase = 'recording';
  private startedAt: number | null = null;
  private last: TrackPoint | null = null;
  /** time of the newest good fix; a pause forgets `last`, but the ride still ended somewhere */
  private lastT: number | null = null;
  private motion = new Motion();
  private clockMs = 0;
  private movingMs = 0;
  private distanceM = 0;

  private moving = false;
  /** last point that was counted */
  private ref: TrackPoint | null = null;
  /** where and when the bike came to a stand, and the clock at that moment */
  private stand: { at: TrackPoint; clockMs: number } | null = null;
  /** fixes in a row at riding speed, and the time they took */
  private fast = 0;
  private fastMs = 0;
  private resumedAt: number | null = null;
  private suspect: { p: TrackPoint; n: number } | null = null;

  private speeds: number[] = [];
  private maxMps = 0;
  private gaps = 0;
  private gapM = 0;
  private readonly gain = new GainCounter();
  private readonly blocks: RideBlock[] = [];
  private block = { lengthM: 0, ms: 0, v0: 0, alt: 0, n: 0 };
  private readonly segments: TrackPoint[][] = [];

  add(p: TrackPoint): void {
    if (this.phase === 'paused' || this.phase === 'finished' || !known(p)) return;
    const last = this.last;
    if (!last) return this.begin(p);
    if (p.t <= last.t) return;
    const dt = p.t - last.t;
    const step = haversineM(last, p);
    if (step / (dt / 1000) > MAX_MPS) return this.doubt(p);
    this.suspect = null;

    const fix = this.motion.add({
      lat: p.lat,
      lon: p.lon,
      t: p.t,
      speedMps: p.speed,
      headingDeg: p.heading,
      accuracyM: p.acc,
    });
    const gap = dt > GAP_MS;
    const v = gap ? step / (dt / 1000) : (fix.speedMps ?? step / (dt / 1000));
    if (this.phase === 'recording') this.clockMs += dt;
    if (gap) this.overGap(last, p, dt, step, v);
    else if (this.moving) this.whileMoving(p, dt, v);
    else this.whileStanding(last, p, dt, v);
    this.last = p;
    this.lastT = p.t;
    this.settle(p.t);
  }

  pause(t: number): void {
    if (this.phase !== 'recording' && this.phase !== 'stopped') return;
    if (this.phase === 'recording' && this.last) this.clockMs += Math.max(0, t - this.last.t);
    this.phase = 'paused';
    this.break();
  }
  resume(t: number): void {
    if (this.phase !== 'paused') return;
    this.phase = 'recording';
    this.resumedAt = t;
  }

  /** Only time has passed. Lost GPS is not a stop: the bike may be in a tunnel. */
  tick(now: number): void {
    if (this.phase === 'recording' || this.phase === 'stopped')
      if (this.last && now - this.last.t > GIVE_UP_MS) this.phase = 'finished';
  }

  /** `now` lets the clock run between two fixes. */
  stats(now?: number): RideStats {
    const { last, stand } = this;
    // the end of an auto-stopped ride is the moment the bike stopped, not three minutes later
    const over = this.phase === 'stopped' || this.phase === 'finished';
    const back = over && !this.moving && stand;
    const running =
      this.phase === 'recording' && now !== undefined
        ? Math.max(0, now - (last?.t ?? this.resumedAt ?? now))
        : 0;
    const movingS = this.movingMs / 1000;
    const alts = this.blocks.flatMap((b) => (b.altM === null ? [] : [b.altM]));
    return {
      phase: this.phase,
      startedAt: this.startedAt,
      endedAt: back ? stand.at.t : this.lastT,
      distanceM: this.distanceM,
      elapsedS: (back ? stand.clockMs : this.clockMs + running) / 1000,
      movingS,
      avgKph: movingS > 0 ? (this.distanceM / movingS) * 3.6 : null,
      maxKph: this.maxMps > 0 ? this.maxMps * 3.6 : null,
      gainM: alts.length ? this.gain.gainM : null,
      minAltM: alts.length ? alts.reduce((a, b) => Math.min(a, b)) : null,
      maxAltM: alts.length ? alts.reduce((a, b) => Math.max(a, b)) : null,
      gaps: this.gaps,
      gapM: this.gapM,
      blocks: this.blocks,
      segments: this.segments,
    };
  }

  /** the first fix of the ride, or the first one after a break */
  private begin(p: TrackPoint) {
    this.startedAt ??= p.t;
    // the clock runs from the button, not from the first fix after it
    if (this.resumedAt !== null) this.clockMs += Math.max(0, p.t - this.resumedAt);
    this.resumedAt = null;
    this.motion = new Motion();
    this.motion.add({ ...p, speedMps: p.speed, headingDeg: p.heading, accuracyM: p.acc });
    this.last = p;
    this.lastT = p.t;
    this.halt(p);
  }

  private break() {
    this.last = null;
    this.stand = null;
    this.suspect = null;
    this.speeds = [];
    this.moving = false;
    this.ref = null;
  }

  private halt(p: TrackPoint) {
    this.moving = false;
    this.fast = 0;
    this.fastMs = 0;
    this.ref = p;
    this.stand = { at: p, clockMs: this.clockMs };
  }

  private whileStanding(last: TrackPoint, p: TrackPoint, dt: number, v: number) {
    const { at } = this.stand!;
    this.fast = v >= MOVE_MPS ? this.fast + 1 : 0;
    this.fastMs = this.fast ? this.fastMs + dt : 0;
    const away = haversineM(at, p);
    const left = away > Math.max(LEFT_M, 2 * (p.acc ?? 0));
    if (!left && this.fast < 2) return;
    // a push took as long as walking takes, riding off as long as its speed needs
    const ms = this.fast < 2 ? Math.min(p.t - at.t, (away * 1000) / Math.max(1, v)) : this.fastMs;
    if (this.phase === 'stopped') {
      this.phase = 'recording';
      this.clockMs = this.stand!.clockMs + ms;
    }
    this.moving = true;
    this.segments.push([left ? at : last]);
    this.count(p, away, ms, v);
  }

  private whileMoving(p: TrackPoint, dt: number, v: number) {
    const d = haversineM(this.ref!, p);
    this.speeds = [...this.speeds.slice(-2), v];
    // the middle of three: one bad speed is not a record
    if (this.speeds.length === 3)
      this.maxMps = Math.max(this.maxMps, [...this.speeds].sort((a, b) => a - b)[1]!);
    if (v < STAND_MPS) {
      this.count(p, d, dt, v);
      this.halt(p);
    } else if (d >= STEP_M) this.count(p, d, dt, v);
    else {
      this.movingMs += dt;
      this.block.ms += dt;
    }
  }

  private overGap(last: TrackPoint, p: TrackPoint, dt: number, step: number, v: number) {
    this.speeds = [];
    if (v < STAND_MPS) {
      if (this.moving) {
        this.halt(last);
        this.stand!.clockMs -= dt;
      }
      return;
    }
    // it stood when the fixes stopped, so part of the gap may be standing too
    const ms = this.moving ? dt : Math.min(dt, (step * 1000) / Math.max(v, p.speed ?? 0));
    if (this.phase === 'stopped') {
      this.phase = 'recording';
      this.clockMs = this.stand!.clockMs + ms;
    }
    this.gaps++;
    this.gapM += step;
    this.moving = true;
    this.segments.push([]);
    this.count(p, haversineM(this.ref!, p), ms, v);
  }

  private count(p: TrackPoint, d: number, ms: number, v: number) {
    this.distanceM += d;
    this.movingMs += ms;
    this.ref = p;
    this.segments.at(-1)!.push(p);
    const b = this.block;
    b.lengthM += d;
    b.ms += ms;
    if (p.alt !== null) {
      b.alt += p.alt;
      b.n++;
    }
    if (b.lengthM < BLOCK_M) return;
    const altM = b.n ? b.alt / b.n : null;
    if (altM !== null) this.gain.add(altM);
    this.blocks.push({
      lengthM: b.lengthM,
      seconds: b.ms / 1000,
      v0: b.v0,
      v1: v,
      toM: this.distanceM,
      altM,
    });
    this.block = { lengthM: 0, ms: 0, v0: v, alt: 0, n: 0 };
  }

  /** far away in no time: a wild fix, unless the next ones say the same */
  private doubt(p: TrackPoint) {
    const s = this.suspect;
    const agrees = s && p.t > s.p.t && (haversineM(s.p, p) / (p.t - s.p.t)) * 1000 <= MAX_MPS;
    this.suspect = { p, n: agrees ? s.n + 1 : 1 };
    if (this.suspect.n < BELIEVE_AFTER) return;
    // the way between is unknown, so it doesn't count
    if (this.phase === 'recording') this.clockMs += p.t - this.last!.t;
    const wasMoving = this.moving;
    this.break();
    this.begin(p);
    this.moving = wasMoving;
    this.segments.push([p]);
  }

  private settle(t: number) {
    if (this.moving || !this.stand) return;
    const ms = t - this.stand.at.t;
    if (ms > GIVE_UP_MS) this.phase = 'finished';
    else if (ms > AUTO_STOP_MS) this.phase = 'stopped';
  }
}
