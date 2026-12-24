import { createAudioPlaylist, setAudioModeAsync, type AudioPlaylist } from 'expo-audio';
import type { ClipPlayer } from './voice';

export const PLAY_MODE = {
  interruptionMode: 'duckOthers',
  // the rider asked for guidance; the screen has its own mute button
  playsInSilentMode: true,
  shouldPlayInBackground: false,
  allowsRecording: false,
} as const;

/** Plays the recordings of one line back to back. Music gets quieter meanwhile. */
export function expoClipPlayer(): ClipPlayer {
  void setAudioModeAsync(PLAY_MODE).catch((e: unknown) => console.warn('audio mode', e));

  let list: AudioPlaylist | null = null;
  const stop = () => {
    const old = list;
    list = null;
    old?.destroy();
  };
  return {
    stop,
    play(files, done) {
      stop();
      try {
        const mine = createAudioPlaylist({ sources: files });
        list = mine;
        mine.addListener('playlistStatusUpdate', (s) => {
          if (list !== mine) return;
          // `error` is sent on Android but missing from the types
          if (!s.didJustFinish && !('error' in s && s.error)) return;
          stop();
          done();
        });
        mine.play();
      } catch (e) {
        console.warn('voice clip', e);
        stop();
        done();
      }
    },
  };
}
