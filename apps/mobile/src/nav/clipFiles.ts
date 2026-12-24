/**
 * The recordings in assets/voice, by clip name. Metro collects them at build time, so a new file
 * needs no code change. Empty until the first one is recorded (docs/voice-script.md).
 */
const files = require.context('../../assets/voice', false, /\.m4a$/);

export const CLIP_FILES: Readonly<Record<string, number>> = Object.fromEntries(
  files.keys().map((k) => [k.replace(/^\.\/|\.m4a$/g, ''), files(k) as number]),
);
