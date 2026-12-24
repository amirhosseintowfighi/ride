import {
  AudioModule,
  AudioQuality,
  createAudioPlayer,
  IOSOutputFormat,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type RecordingOptions,
} from 'expo-audio';
import { PLAY_MODE } from '../nav/clipPlayer';

export interface VoiceRecording {
  /** the file, or null when nothing was recorded */
  stop(): Promise<string | null>;
}
export interface VoiceNotes {
  /** null: the rider doesn't allow the microphone */
  record(): Promise<VoiceRecording | null>;
  /** returns «stop» */
  play(url: string, onEnd: () => void): () => void;
}

/** Speech, not music: about 60 kB for 15 seconds, small enough for a weak connection. */
const SPEECH: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 22_050,
  numberOfChannels: 1,
  bitRate: 32_000,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM },
  web: {},
};

export const voiceNotes: VoiceNotes = {
  async record() {
    if (!(await requestRecordingPermissionsAsync()).granted) return null;
    await setAudioModeAsync({ ...PLAY_MODE, allowsRecording: true });
    const recorder = new AudioModule.AudioRecorder(SPEECH);
    await recorder.prepareToRecordAsync();
    recorder.record();
    return {
      async stop() {
        try {
          await recorder.stop();
          return recorder.uri;
        } finally {
          // or iOS keeps playing the guide through the earpiece
          await setAudioModeAsync(PLAY_MODE);
          recorder.release();
        }
      },
    };
  },
  play(url, onEnd) {
    const player = createAudioPlayer(url);
    let over = false;
    const stop = () => {
      if (over) return;
      over = true;
      player.remove();
      onEnd();
    };
    player.addListener('playbackStatusUpdate', (s) => s.didJustFinish && stop());
    player.play();
    return stop;
  },
};
