import * as SecureStore from 'expo-secure-store';
import type { TokenStore } from '../api/client';

const KEY = 'ride.refreshToken';

/** Refresh token in the Android Keystore-backed SecureStore. */
export const secureTokenStore: TokenStore = {
  getRefresh: () => SecureStore.getItemAsync(KEY),
  setRefresh: (t) => SecureStore.setItemAsync(KEY, t),
  clear: () => SecureStore.deleteItemAsync(KEY),
};

export class MemoryTokenStore implements TokenStore {
  constructor(public token: string | null = null) {}
  async getRefresh() {
    return this.token;
  }
  async setRefresh(t: string) {
    this.token = t;
  }
  async clear() {
    this.token = null;
  }
}
