import type { Announcement, Speaker } from '@ride/nav';
import * as Speech from 'expo-speech';
import { CLIP_FILES } from './clipFiles';

/** clips: recordings · tts: the phone's own Persian voice · text: nothing can be heard */
export type VoiceKind = 'clips' | 'tts' | 'text';

/** One way of saying a line; the first one that can say it is used. */
export interface VoiceProvider extends Speaker {
  readonly kind: VoiceKind;
  can(a: Announcement): boolean;
}

/** Plays sound files one after another. */
export interface ClipPlayer {
  play(files: number[], done: () => void): void;
  stop(): void;
}

export const clipVoice = (
  player: ClipPlayer,
  files: Readonly<Record<string, number>>,
): VoiceProvider => ({
  kind: 'clips',
  can: (a) => a.clips.length > 0 && a.clips.every((c) => files[c] !== undefined),
  speak: (a, done) =>
    player.play(
      a.clips.map((c) => files[c]!),
      done,
    ),
  stop: () => player.stop(),
});

type Tts = Pick<typeof Speech, 'speak' | 'stop' | 'getAvailableVoicesAsync'>;

/**
 * null without a Persian voice. Asked for a language it doesn't have, Android speaks with the voice
 * of the phone's own language, and expo-speech does the same for "fa-IR" (it wants bare language
 * codes), so a voice is always chosen by name.
 */
export async function ttsVoice(tts: Tts = Speech): Promise<VoiceProvider | null> {
  const voices = await tts.getAvailableVoicesAsync().catch(() => []);
  const persian = voices.find((v) => /^(fa|fas|per)\b/i.test(v.language));
  if (!persian) return null;
  return {
    kind: 'tts',
    can: () => true,
    speak: (a, done) =>
      tts.speak(a.text, {
        language: 'fa',
        voice: persian.identifier,
        onDone: done,
        onStopped: done,
        onError: done,
      }),
    stop: () => void tts.stop().catch(() => {}),
  };
}

/** Everything is on the screen anyway; this only keeps the lines moving. */
export const textOnly: VoiceProvider = {
  kind: 'text',
  can: () => true,
  speak: (_a, done) => done(),
  stop: () => {},
};

/** Recordings where a line has all of them, else the phone's voice, else silence. */
export function firstThatCan(providers: VoiceProvider[]): VoiceProvider {
  const pick = (a: Announcement) => providers.find((p) => p.can(a)) ?? textOnly;
  return {
    kind: providers[0]?.kind ?? 'text',
    can: () => true,
    speak: (a, done) => pick(a).speak(a, done),
    stop: () => providers.forEach((p) => p.stop()),
  };
}

/**
 * There is no player for recordings yet: expo-av, the approved one, ends at SDK 54 (D-047).
 * Until its successor is approved, this is null and recordings are not played.
 */
const player: ClipPlayer | null = null;

export async function createVoice(): Promise<VoiceProvider> {
  const tts = await ttsVoice();
  const clips = player && Object.keys(CLIP_FILES).length ? clipVoice(player, CLIP_FILES) : null;
  return firstThatCan([clips, tts].filter((p) => p !== null));
}
