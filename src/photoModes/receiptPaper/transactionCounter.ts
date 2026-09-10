const STORAGE_KEY = 'awwcam_receipt_txn_counter';

let memoryFallbackCounter = 123;

/**
 * Retrieves and increments the sequential POS transaction counter.
 * Persists the counter in localStorage with in-memory fallback.
 * Formats as "TXN #000123".
 */
export function getNextTransactionNumber(): string {
  let currentNum = memoryFallbackCounter;

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = parseInt(stored, 10);
        if (!isNaN(parsed) && parsed > 0) {
          currentNum = parsed;
        }
      }
      const nextNum = currentNum + 1;
      window.localStorage.setItem(STORAGE_KEY, String(nextNum));
    } else {
      memoryFallbackCounter += 1;
    }
  } catch {
    memoryFallbackCounter += 1;
  }

  return `TXN #${String(currentNum).padStart(6, '0')}`;
}

/**
 * Resets the transaction counter (useful for testing or full data resets).
 */
export function resetTransactionCounter(initialValue = 1): void {
  memoryFallbackCounter = initialValue;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, String(initialValue));
    }
  } catch {
    // Ignore storage exceptions
  }
}
