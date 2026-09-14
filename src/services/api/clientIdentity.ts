/**
 * Anonymous Client Identity Manager
 * Generates and securely persists a client UUIDv4 for photo ownership attribution.
 * Never collects personal data or relies on browser fingerprinting.
 */

const CLIENT_ID_STORAGE_KEY = 'awwcam_client_id';

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback UUID v4 generator
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

let cachedClientId: string | null = null;

export function getClientId(): string {
  if (cachedClientId) return cachedClientId;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      let stored = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
      if (!stored || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(stored)) {
        stored = generateUUID();
        window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, stored);
      }
      cachedClientId = stored;
      return stored;
    } catch {
      // If localStorage is blocked/sandboxed, generate session ID
      cachedClientId = generateUUID();
      return cachedClientId;
    }
  }

  cachedClientId = generateUUID();
  return cachedClientId;
}

export function resetClientId(): string {
  const newId = generateUUID();
  cachedClientId = newId;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, newId);
    } catch {
      // Ignore storage error
    }
  }
  return newId;
}
