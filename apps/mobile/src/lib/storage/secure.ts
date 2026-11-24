import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Secrets (refresh token, device id) live in the iOS Keychain / Android Keystore.
 * The web build is a development preview only: it keeps secrets in memory, so a page
 * reload signs you out. Never fall back to localStorage for tokens.
 */
const memory = new Map<string, string>();
const isWeb = Platform.OS === 'web';

export const secureStore = {
  async get(key: string): Promise<string | null> {
    return isWeb ? (memory.get(key) ?? null) : SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (isWeb) memory.set(key, value);
    else await SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  },
  async remove(key: string): Promise<void> {
    if (isWeb) memory.delete(key);
    else await SecureStore.deleteItemAsync(key);
  },
};
