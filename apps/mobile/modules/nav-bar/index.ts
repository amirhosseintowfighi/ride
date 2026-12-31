import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{ set(dark: boolean): Promise<void> }>('NavBar');

/** Android's three buttons on a dark or a light ground. Only Android has them. */
export const setNavBar = (dark: boolean) => void native?.set(dark);
