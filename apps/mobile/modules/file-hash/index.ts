import { requireNativeModule } from 'expo';

/** SHA-256 of a file as lowercase hex, streamed natively off the JS thread. `path` has no file://. */
export const sha256File = (path: string): Promise<string> =>
  requireNativeModule<{ sha256(path: string): Promise<string> }>('FileHash').sha256(path);
