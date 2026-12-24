import {
  Motion,
  NavSession,
  SpeechQueue,
  type NavOutput,
  type NavState,
  type RouteInput,
} from '@ride/nav';
import type { LatLon, PlanWarning } from '@ride/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { ApiError } from '../api/client';
import type { Positions } from './positions';
import type { VoiceKind, VoiceProvider } from './voice';

export interface NavigatorState {
  /** null until the first position is asked for */
  allowed: boolean | null;
  nav: NavState;
  /** the line being followed; changes with a new route */
  geometry: RouteInput['geometry'];
  /** what can't be promised about it */
  warnings: readonly PlanWarning[];
  muted: boolean;
  /** null while it is being found out */
  voice: VoiceKind | null;
}

export interface NavigatorDeps {
  route: RouteInput & { warnings: readonly PlanWarning[] };
  positions: Positions;
  voice: () => Promise<VoiceProvider>;
  reroute: (waypoints: LatLon[]) => Promise<RouteInput & { warnings: readonly PlanWarning[] }>;
  online: () => boolean;
  /** only for the emulator run: what happened, without any position */
  log?: (line: string) => void;
}

export interface Navigator {
  store: StoreApi<NavigatorState>;
  start(): Promise<void>;
  stop(): void;
  mute(muted: boolean): void;
}

/** Joins the pure navigation session with GPS, voice and the network. */
export function createNavigator(d: NavigatorDeps): Navigator {
  const session = new NavSession(d.route);
  const store = createStore<NavigatorState>(() => ({
    allowed: null,
    nav: session.state,
    geometry: d.route.geometry,
    warnings: d.route.warnings,
    muted: false,
    voice: null,
  }));
  let queue: SpeechQueue | null = null;
  let stopWatching: (() => void) | null = null;
  let ticker: ReturnType<typeof setInterval> | null = null;
  let over = false;

  const handle = (o: NavOutput) => {
    if (over) return;
    const before = store.getState().nav;
    if (o.state !== before) store.setState({ nav: o.state });
    if (o.state.phase !== before.phase) d.log?.(`phase ${o.state.phase}`);
    for (const a of o.say) d.log?.(`say ${a.clips.join(' ')}`);
    if (o.drop) queue?.drop(o.drop);
    queue?.say(o.say);
    if (o.reroute) void ask(o.reroute.id, o.reroute.waypoints);
  };
  const ask = async (id: number, waypoints: LatLon[]) => {
    try {
      const route = await d.reroute(waypoints);
      const o = session.rerouted(id, route);
      if (o.say.length) store.setState({ geometry: route.geometry, warnings: route.warnings });
      handle(o);
    } catch (e) {
      const offline = e instanceof ApiError && e.code === 'network';
      handle(session.rerouteFailed(id, Date.now(), offline));
    }
  };

  return {
    store,
    async start() {
      const allowed = await d.positions.allow().catch(() => false);
      if (over || stopWatching) return;
      store.setState({ allowed });
      if (!allowed) return;
      const voice = await d.voice();
      if (over || stopWatching) return;
      d.log?.(`voice ${voice.kind}`);
      store.setState({ voice: voice.kind });
      queue = new SpeechQueue(voice);
      queue.muted = store.getState().muted;
      const motion = new Motion();
      stopWatching = d.positions.watch((r) => handle(session.update(motion.add(r), d.online())));
      ticker = setInterval(() => handle(session.tick(Date.now())), 1000);
    },
    stop() {
      over = true;
      stopWatching?.();
      if (ticker) clearInterval(ticker);
      queue?.clear();
    },
    mute(muted) {
      store.setState({ muted });
      if (queue) queue.muted = muted;
    },
  };
}
