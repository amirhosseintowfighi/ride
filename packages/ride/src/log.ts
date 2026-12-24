import { RideEngine, type TrackPoint } from './engine';

/**
 * The recorder in the native module only appends lines to a file, so a ride survives the app being
 * killed. One line per event, times in ms, «-» for unknown:
 *   F t lat lon alt acc speed heading     a GPS fix
 *   P t / R t / E t                       paused, resumed, ended
 */
const NUMBER = /^-?\d+(\.\d+)?$/;

/** Reads the log in any pieces and keeps the numbers of the ride up to date. */
export class LogReader {
  readonly engine = new RideEngine();
  last: TrackPoint | null = null;
  ended = false;
  private rest = '';

  push(text: string): void {
    const lines = (this.rest + text).split('\n');
    this.rest = lines.pop()!;
    lines.forEach((l) => this.line(l));
  }

  private line(line: string) {
    const [kind, ...values] = line.split(' ');
    if (!values.every((v) => v === '-' || NUMBER.test(v))) return;
    const [t, lat, lon, alt, acc, speed, heading] = values.map((v) =>
      v === '-' ? null : Number(v),
    );
    if (t == null) return;
    if (kind === 'F' && values.length === 7 && lat != null && lon != null) {
      this.last = {
        t,
        lat,
        lon,
        alt: alt ?? null,
        acc: acc ?? null,
        speed: speed ?? null,
        heading: heading ?? null,
      };
      this.engine.add(this.last);
    } else if (values.length !== 1) return;
    else if (kind === 'P') this.engine.pause(t);
    else if (kind === 'R') this.engine.resume(t);
    else if (kind === 'E') this.ended = true;
  }
}
