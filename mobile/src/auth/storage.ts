import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Token JWT disimpan di expo-secure-store pada Android/iOS.
 * Untuk web (mode pengembangan) dipakai localStorage karena SecureStore
 * tidak tersedia di browser.
 */
const TOKEN_KEY = "tsw_mechanic_auth_token";

type WebStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function getWebStorage(): WebStorage | null {
  if (Platform.OS !== "web") {
    return null;
  }

  const candidate = (globalThis as { localStorage?: WebStorage }).localStorage;
  return candidate ?? null;
}

export async function getStoredToken(): Promise<string | null> {
  const storage = getWebStorage();

  if (storage) {
    try {
      return storage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setStoredToken(token: string): Promise<void> {
  const storage = getWebStorage();

  if (storage) {
    storage.setItem(TOKEN_KEY, token);
    return;
  }

  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function deleteStoredToken(): Promise<void> {
  const storage = getWebStorage();

  if (storage) {
    storage.removeItem(TOKEN_KEY);
    return;
  }

  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
