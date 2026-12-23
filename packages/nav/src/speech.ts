import type { Announcement } from './announcer';

export interface Speaker {
  /** `done` once, when the last sound is over; also after an error */
  speak(a: Announcement, done: () => void): void;
  stop(): void;
}

/** a voice that never reports back must not silence the rest of the ride */
const giveUpMs = (a: Announcement) => 3000 + a.text.length * 120;

/** One voice, one line at a time: urgent lines interrupt, stale ones are never said. */
export class SpeechQueue {
  private waiting: Announcement[] = [];
  private current: Announcement | null = null;
  private turn = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private isMuted = false;

  constructor(private readonly speaker: Speaker) {}

  get muted() {
    return this.isMuted;
  }
  /** Lines that come up while muted are gone, not saved for later. */
  set muted(muted: boolean) {
    this.isMuted = muted;
    if (muted) this.clear();
  }

  say(lines: readonly Announcement[]): void {
    if (this.isMuted) return;
    for (const a of lines) {
      this.waiting = this.waiting.filter((w) => w.topic !== a.topic || w.priority > a.priority);
      // after everything at least as urgent, so equal lines keep their order
      const at = this.waiting.findIndex((w) => w.priority < a.priority);
      this.waiting.splice(at === -1 ? this.waiting.length : at, 0, a);
    }
    if (this.current && this.waiting[0] && this.waiting[0].priority > this.current.priority)
      this.stopCurrent();
    this.pump();
  }

  /** Drop what is no longer true, also in mid-sentence. */
  drop(stale: (a: Announcement) => boolean): void {
    this.waiting = this.waiting.filter((a) => !stale(a));
    if (this.current && stale(this.current)) this.stopCurrent();
    this.pump();
  }
  clear(): void {
    this.drop(() => true);
  }

  private stopCurrent() {
    this.finish();
    this.speaker.stop();
  }
  private finish() {
    this.turn++;
    this.current = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
  private pump() {
    if (this.current) return;
    const a = this.waiting.shift();
    if (!a) return;
    this.current = a;
    const turn = ++this.turn;
    const done = () => {
      if (turn !== this.turn) return; // the end of a line that was already cut off
      this.finish();
      this.pump();
    };
    this.timer = setTimeout(() => {
      if (turn !== this.turn) return;
      this.stopCurrent();
      this.pump();
    }, giveUpMs(a));
    this.speaker.speak(a, done);
  }
}
