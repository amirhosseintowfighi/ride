import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { PixelRatio, Platform, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export type ViewElement = ComponentRef<typeof View>;

/** Hands files to the phone's own share sheet. */
export interface ShareTarget {
  text(name: string, content: string, mimeType: string): Promise<void>;
  /** a picture of what `view` shows */
  picture(view: RefObject<ViewElement | null>): Promise<void>;
  /** copies made for sharing, and recorded voice notes */
  clear(): void;
}

export const shareTarget: ShareTarget = {
  async text(name, content, mimeType) {
    const file = new File(Paths.cache, name);
    if (!file.exists) file.create();
    file.writeSync(content);
    await Sharing.shareAsync(file.uri, { mimeType });
  },
  async picture(view) {
    const { width, height } = await new Promise<{ width: number; height: number }>((resolve) =>
      view.current!.measure((_x, _y, w, h) => resolve({ width: w, height: h })),
    );
    // both are needed: with the width alone Android keeps the size of the phone's screen
    const unit = Platform.OS === 'ios' ? PixelRatio.get() : 1; // iOS counts in points
    const size = { width: 1080 / unit, height: Math.round((1080 * height) / width) / unit };
    const taken = await captureRef(view, { format: 'png', result: 'tmpfile', ...size });
    // Android may put it on the shared storage; our own cache is where sharing works from
    const picture = new File(taken.startsWith('file://') ? taken : `file://${taken}`);
    const file = new File(Paths.cache, 'rekab-ride.png');
    if (file.exists) file.delete();
    picture.copySync(file); // not a move: it may come from another volume
    picture.delete();
    await Sharing.shareAsync(file.uri, { mimeType: 'image/png' });
  },
  clear() {
    // expo-audio keeps every recording in «Audio» (Android) or «ExpoAudio» (iOS)
    for (const f of Paths.cache.list())
      if (f.name.startsWith('rekab-') || ['Audio', 'ExpoAudio'].includes(f.name)) f.delete();
  },
};
