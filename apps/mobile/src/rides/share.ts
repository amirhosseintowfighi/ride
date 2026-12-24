import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export type ViewElement = ComponentRef<typeof View>;

/** Hands files to the phone's own share sheet. */
export interface ShareTarget {
  text(name: string, content: string, mimeType: string): Promise<void>;
  /** a picture of what `view` shows */
  picture(view: RefObject<ViewElement | null>): Promise<void>;
}

export const shareTarget: ShareTarget = {
  async text(name, content, mimeType) {
    const file = new File(Paths.cache, name);
    if (!file.exists) file.create();
    file.writeSync(content);
    await Sharing.shareAsync(file.uri, { mimeType });
  },
  async picture(view) {
    const taken = await captureRef(view, { format: 'png', result: 'tmpfile', width: 1080 });
    // Android may put it on the shared storage; our own cache is where sharing works from
    const picture = new File(taken.startsWith('file://') ? taken : `file://${taken}`);
    const file = new File(Paths.cache, 'rekab-ride.png');
    if (file.exists) file.delete();
    picture.copySync(file); // not a move: it may come from another volume
    picture.delete();
    await Sharing.shareAsync(file.uri, { mimeType: 'image/png' });
  },
};
