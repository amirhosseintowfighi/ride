import { bearingDeg, haversineM, headingDelta } from '@ride/geo';
import type { LatLon } from '@ride/shared';
import { announcement, Announcer, PRIORITY, type Announcement, type Upcoming } from './announcer';
import { distanceClips, type ClipId } from './clips';
import { OFF_M, OffRouteDetector } from './offRoute';
import {
  HEADING_MIN_MPS,
  locate,
  navRoute,
  remainingS,
  type Fix,
  type NavRoute,
  type RouteInput,
  type Snap,
} from './route';

export interface NavState {
  phase: 'locating' | 'on_route' | 'off_route' | 'rerouting' | 'arrived';
  /** off the route without a network: no new route can be made */
  offline: boolean;
  gpsLost: boolean;
  /** next thing to do; null while off the route */
  next: (Upcoming & { inM: number }) | null;
  /** and right after it */
  then: Upcoming | null;
  /** the way back in a straight line; null on the route, turnDeg null when standing still */
  back: { distanceM: number; turnDeg: number | null; point: LatLon } | null;
  alongM: number;
  remainingM: number;
  remainingS: number;
  /** where to draw the rider: on the road while on the route */
  shown: LatLon | null;
  headingDeg: number | null;
}
export interface RerouteRequest {
  id: number;
  /** here, the stops still ahead, the destination */
  waypoints: LatLon[];
}
export interface NavOutput {
  state: NavState;
  say: Announcement[];
  /** lines about these are over */
  drop: ((a: Announcement) => boolean) | null;
  /** ask for a new route now; answer with rerouted() or rerouteFailed() */
  reroute: RerouteRequest | null;
}

const GPS_LOST_MS = 10_000;
const USELESS_ACCURACY_M = 100;
const ARRIVE_M = 30;
const ARRIVE_STRAIGHT_M = 50;
/** a stop counts as visited this far before it */
const STOP_REACHED_M = 50;
const GUIDE_EVERY_MS = 30_000;
const RETRY_FIRST_MS = 15_000;
const RETRY_MAX_MS = 120_000;

const status = (topic: string, ...clips: ClipId[]) => announcement(topic, PRIORITY.status, clips);
const everything = () => true;
const isManeuver = (a: Announcement) => a.topic.startsWith('maneuver-');

/** One ride along one plan, from GPS fixes to words, arrows and requests for a new route. No I/O. */
export class NavSession {
  route: NavRoute;
  private announcer: Announcer;
  private detector = new OffRouteDetector();
  private lastM: number | null = null;
  private everOn = false;
  private started = false;
  private lastFixAt: number | null = null;
  private guideAt = 0;
  private offlineSaid = false;
  private pending: number | null = null;
  private requests = 0;
  private retryAt = 0;
  private retryMs = RETRY_FIRST_MS;
  state: NavState;

  constructor(input: RouteInput) {
    this.route = navRoute(input);
    this.announcer = new Announcer(this.route);
    this.state = {
      phase: 'locating',
      offline: false,
      gpsLost: false,
      next: null,
      then: null,
      back: null,
      alongM: 0,
      remainingM: this.route.lengthM,
      remainingS: remainingS(this.route, 0),
      shown: null,
      headingDeg: null,
    };
  }

  /** Call about every second, so that a lost signal is noticed. `t` on the same clock as the fixes. */
  tick(t: number): NavOutput {
    const lost =
      this.lastFixAt !== null && this.state.phase !== 'arrived' && t - this.lastFixAt > GPS_LOST_MS;
    if (!lost || this.state.gpsLost) return this.out([]);
    this.state = { ...this.state, gpsLost: true };
    return this.out([status('gps', 'gps-lost')], isManeuver);
  }

  update(fix: Fix, online: boolean): NavOutput {
    if (this.state.phase === 'arrived') return this.out([]);
    if ((fix.accuracyM ?? 0) > USELESS_ACCURACY_M) return this.out([]);
    const say: Announcement[] = [];
    if (this.state.gpsLost) say.push(status('gps', 'gps-found'));
    this.lastFixAt = fix.t;

    const at = locate(this.route, fix, this.lastM);
    const before = this.detector.status;
    const now = this.detector.update(fix, at);
    if (now === 'on' && at.offM <= OFF_M) this.everOn = true;
    const moving = (fix.speedMps ?? 0) >= HEADING_MIN_MPS;
    const headingDeg = moving && fix.headingDeg !== null ? fix.headingDeg : this.state.headingDeg;
    this.state = { ...this.state, gpsLost: false, headingDeg };

    // away for a moment, or parked beside the road: wait before believing either
    if (now === 'on' && this.everOn && at.offM > OFF_M) return this.out(say);
    if (now === 'on' && this.everOn) return this.onRoute(fix, at, before !== 'on', say);
    return this.offRoute(fix, at, online, before === 'on' && now !== 'on', say);
  }

  private onRoute(fix: Fix, at: Snap, returned: boolean, say: Announcement[]): NavOutput {
    const { route } = this;
    this.lastM = at.alongM;
    this.pending = null; // back before the new route came
    this.offlineSaid = false;
    this.retryAt = 0;
    this.retryMs = RETRY_FIRST_MS;
    const destination = route.line.at(-1)!;
    const leftM = route.lengthM - at.alongM;
    const arrived =
      leftM <= ARRIVE_M || (leftM < 200 && haversineM(fix, destination) <= ARRIVE_STRAIGHT_M);
    if (returned) say.push(status('route', 'back-on-route'));
    else if (!this.started) say.push(status('route', 'start'));
    this.started = true;
    let drop: NavOutput['drop'] = returned ? everything : null;

    if (arrived) {
      say.push(announcement('arrived', PRIORITY.now, ['arrived']));
      drop = everything;
    } else {
      const was = this.announcer.next();
      say.push(...this.announcer.update(at.alongM, fix.speedMps ?? 0));
      const gone = was && was !== this.announcer.next() ? this.announcer.topicOf(was) : null;
      // the last words may still be heard while turning; everything else about it is too late
      if (gone) drop ??= (a) => a.topic === gone && a.priority < PRIORITY.now;
    }
    const next = arrived ? null : this.announcer.next();
    this.state = {
      ...this.state,
      phase: arrived ? 'arrived' : 'on_route',
      offline: false,
      next: next && { ...next, inM: Math.max(0, next.atM - at.alongM) },
      then: arrived ? null : this.announcer.afterNext(),
      back: null,
      alongM: at.alongM,
      remainingM: arrived ? 0 : leftM,
      remainingS: arrived ? 0 : remainingS(route, at.alongM),
      shown: at.point,
    };
    return this.out(say, drop);
  }

  private offRoute(
    fix: Fix,
    at: Snap,
    online: boolean,
    left: boolean,
    say: Announcement[],
  ): NavOutput {
    const confirmed = this.detector.status !== 'on';
    const { headingDeg } = this.state;
    const turnDeg =
      headingDeg === null ? null : Math.round(headingDelta(headingDeg, bearingDeg(fix, at.point)));
    const back = { distanceM: at.offM, turnDeg, point: at.point };
    const { lat, lon } = fix;
    const progress = this.lastM ?? 0;
    this.state = {
      ...this.state,
      phase: 'off_route',
      offline: false,
      next: null,
      then: null,
      back,
      alongM: progress,
      remainingM: this.route.lengthM - progress,
      remainingS: remainingS(this.route, progress),
      shown: { lat, lon },
    };
    if (!confirmed) return this.out(say); // not at the route yet, and not riding away from it

    let drop: NavOutput['drop'] = null;
    if (left) {
      drop = isManeuver;
      const why = !this.everOn
        ? 'go-to-route'
        : this.detector.status === 'wrong_way'
          ? 'wrong-way'
          : 'off-route';
      say.push(status('route', why));
    }
    if (!online) {
      this.pending = null; // the answer can't come any more; ask again once there is a network
      this.retryAt = 0;
      this.state = { ...this.state, offline: true };
      if (!this.offlineSaid) {
        this.offlineSaid = true;
        say.push(status('reroute', 'reroute-offline'));
        this.guideAt = 0;
      }
      this.guide(fix, back, say);
      return this.out(say, drop);
    }
    this.offlineSaid = false;
    if (this.pending !== null) {
      this.state = { ...this.state, phase: 'rerouting' };
      return this.out(say, drop);
    }
    if (fix.t < this.retryAt) {
      this.guide(fix, back, say);
      return this.out(say, drop);
    }
    this.pending = ++this.requests;
    this.state = { ...this.state, phase: 'rerouting' };
    // said once; a retry after a failure is silent
    if (this.retryAt === 0) say.push(status('reroute', 'rerouting'));
    const ahead = this.route.stops.slice(1, -1).filter((s) => s.atM > progress + STOP_REACHED_M);
    const waypoints = [
      { lat, lon },
      ...ahead.map((s) => s.location),
      this.route.stops.at(-1)!.location,
    ];
    return { ...this.out(say, drop), reroute: { id: this.pending, waypoints } };
  }

  /** «مسیر سمت راست شماست، سیصد متر», every half minute */
  private guide(fix: Fix, back: NonNullable<NavState['back']>, say: Announcement[]) {
    if (fix.t < this.guideAt) return;
    this.guideAt = fix.t + GUIDE_EVERY_MS;
    const where = back.turnDeg === null ? 'return-to-route' : sideClip(back.turnDeg);
    say.push(status('guide', where, ...distanceClips(back.distanceM)));
  }

  /** The answer to a request; ignored when the rider is back on the route or asked again since. */
  rerouted(id: number, input: RouteInput): NavOutput {
    if (id !== this.pending) return this.out([]);
    this.route = navRoute(input);
    this.announcer = new Announcer(this.route);
    this.detector = new OffRouteDetector();
    this.lastM = null;
    this.everOn = true;
    this.started = true;
    this.pending = null;
    this.retryAt = 0;
    this.retryMs = RETRY_FIRST_MS;
    this.state = {
      ...this.state,
      phase: 'on_route',
      back: null,
      alongM: 0,
      remainingM: this.route.lengthM,
      remainingS: remainingS(this.route, 0),
    };
    return this.out([status('reroute', 'rerouted')], everything);
  }

  /** `offline`: it never reached the service; the next fix then explains that there is no network */
  rerouteFailed(id: number, t: number, offline = false): NavOutput {
    if (id !== this.pending) return this.out([]);
    if (offline) {
      this.pending = null;
      return this.out([]);
    }
    const first = this.retryAt === 0;
    this.pending = null;
    this.retryAt = t + this.retryMs;
    this.retryMs = Math.min(RETRY_MAX_MS, this.retryMs * 2);
    this.guideAt = 0;
    this.state = { ...this.state, phase: 'off_route' };
    return this.out(first ? [status('reroute', 'reroute-failed')] : []);
  }

  private out(say: Announcement[], drop: NavOutput['drop'] = null): NavOutput {
    return { state: this.state, say, drop, reroute: null };
  }
}

function sideClip(turnDeg: number): ClipId {
  const size = Math.abs(turnDeg);
  if (size <= 45) return 'route-ahead';
  if (size >= 135) return 'route-behind';
  return turnDeg > 0 ? 'route-right' : 'route-left';
}
