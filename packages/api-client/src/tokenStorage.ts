export interface StoredAuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface TokenStorage {
  getTokens(): StoredAuthTokens | null;
  setTokens(tokens: StoredAuthTokens): void;
  clearTokens(): void;
}

export class MemoryTokenStorage implements TokenStorage {
  private tokens: StoredAuthTokens | null = null;

  public getTokens(): StoredAuthTokens | null {
    return this.tokens;
  }

  public setTokens(tokens: StoredAuthTokens): void {
    this.tokens = tokens;
  }

  public clearTokens(): void {
    this.tokens = null;
  }
}

export class BrowserTokenStorage implements TokenStorage {
  private readonly key: string;
  private memoryFallback: StoredAuthTokens | null = null;

  constructor(storageKey = 'awwcam_auth_tokens_v2') {
    this.key = storageKey;
  }

  public getTokens(): StoredAuthTokens | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(this.key);
        if (!raw) return this.memoryFallback;
        const parsed = JSON.parse(raw) as Partial<StoredAuthTokens>;
        if (parsed.accessToken && parsed.refreshToken) {
          return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
        }
      } catch {
        // Fall through to memory fallback
      }
    }
    return this.memoryFallback;
  }

  public setTokens(tokens: StoredAuthTokens): void {
    this.memoryFallback = tokens;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(this.key, JSON.stringify(tokens));
      } catch {
        // Ignore quota/private-mode storage failure
      }
    }
  }

  public clearTokens(): void {
    this.memoryFallback = null;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(this.key);
      } catch {
        // Ignore
      }
    }
  }
}
