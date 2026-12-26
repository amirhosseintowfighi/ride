import type { RefObject } from 'react';
import { Dimensions, type HostInstance } from 'react-native';

/** Is at least half of it on the screen now? */
export const inView = (ref: RefObject<HostInstance | null>) =>
  new Promise<boolean>((resolve) => {
    if (!ref.current) return resolve(false);
    ref.current.measureInWindow((_x, y, _w, height) => {
      const middle = y + height / 2;
      resolve(height > 0 && middle > 0 && middle < Dimensions.get('window').height);
    });
  });
