import { File, Paths } from 'expo-file-system';

/** Whether the safety notice was accepted on this phone. A new text gets a new number. */
export interface SafetyNotice {
  accepted(): boolean;
  accept(): void;
}
export function createSafetyNotice(): SafetyNotice {
  const file = new File(Paths.document, 'safety-notice-1');
  return {
    accepted: () => file.exists,
    accept: () => {
      if (!file.exists) file.create();
    },
  };
}
