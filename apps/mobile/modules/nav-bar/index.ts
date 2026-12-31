import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{ set(dark: boolean): Promise<void> }>('NavBar');

export const setNavBar = (dark: boolean) => {
  console.log('NAVBAR', native !== null, dark);
  native?.set(dark).then(
    () => console.log('NAVBAR done', dark),
    (e: unknown) => console.log('NAVBAR failed', String(e)),
  );
};
