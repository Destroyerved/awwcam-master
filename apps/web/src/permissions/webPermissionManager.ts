import { isIosSafari } from '../pwa/platform';

export type PermissionFlowState =
  | 'not-requested'
  | 'explained'
  | 'granted'
  | 'denied'
  | 'revoked';

export interface PermissionStateRecord {
  flowState: PermissionFlowState;
  updatedAt: number;
  denialCount: number;
  isSafariManaged: boolean;
}

const STORAGE_KEY = 'awwcam_camera_permission_state_v1';

const DEFAULT_RECORD: PermissionStateRecord = {
  flowState: 'not-requested',
  updatedAt: 0,
  denialCount: 0,
  isSafariManaged: false,
};

function readFromStorage(): PermissionStateRecord {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_RECORD, isSafariManaged: isIosSafari() };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RECORD, isSafariManaged: isIosSafari() };
    const parsed = JSON.parse(raw) as Partial<PermissionStateRecord>;
    const validStates: PermissionFlowState[] = [
      'not-requested',
      'explained',
      'granted',
      'denied',
      'revoked',
    ];
    if (parsed.flowState && validStates.includes(parsed.flowState)) {
      return {
        flowState: parsed.flowState,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        denialCount: typeof parsed.denialCount === 'number' ? parsed.denialCount : 0,
        isSafariManaged: isIosSafari(),
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_RECORD, isSafariManaged: isIosSafari() };
}

function writeToStorage(record: PermissionStateRecord): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export class WebPermissionManager {
  private memoryRecord: PermissionStateRecord | null = null;
  private listeners = new Set<(record: PermissionStateRecord) => void>();

  public subscribe(listener: (record: PermissionStateRecord) => void): () => void {
    this.listeners.add(listener);
    listener(this.getRecord());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(record: PermissionStateRecord): void {
    for (const listener of this.listeners) {
      listener(record);
    }
  }

  public getRecord(): PermissionStateRecord {
    if (!this.memoryRecord) {
      this.memoryRecord = readFromStorage();
    }
    return { ...this.memoryRecord, isSafariManaged: isIosSafari() };
  }

  public getFlowState(): PermissionFlowState {
    return this.getRecord().flowState;
  }

  public setFlowState(flowState: PermissionFlowState): PermissionStateRecord {
    const prev = this.getRecord();
    const denialCount =
      flowState === 'denied' || flowState === 'revoked'
        ? prev.denialCount + 1
        : flowState === 'granted'
        ? 0
        : prev.denialCount;

    const next: PermissionStateRecord = {
      flowState,
      updatedAt: Date.now(),
      denialCount,
      isSafariManaged: isIosSafari(),
    };
    this.memoryRecord = next;
    writeToStorage(next);
    this.emit(next);
    return next;
  }

  public markExplained(): PermissionStateRecord {
    const current = this.getRecord();
    if (current.flowState === 'not-requested') {
      return this.setFlowState('explained');
    }
    return current;
  }

  public recordOutcome(outcome: 'granted' | 'denied'): PermissionStateRecord {
    const prev = this.getRecord();
    if (outcome === 'denied' && prev.flowState === 'granted') {
      return this.setFlowState('revoked');
    }
    return this.setFlowState(outcome);
  }

  public reset(): void {
    this.memoryRecord = { ...DEFAULT_RECORD, isSafariManaged: isIosSafari() };
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
    this.emit(this.memoryRecord);
  }

  /**
   * Probes navigator.permissions.query({ name: 'camera' }) when supported.
   * Safari/Firefox may not support camera in Permissions API; returns null cleanly.
   */
  public async queryBrowserCameraPermission(): Promise<'granted' | 'denied' | 'prompt' | null> {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return null;
    }
    try {
      const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        return status.state;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Determines whether camera startup may automatically call getUserMedia()
   * without triggering an unwanted re-prompt loop after a previous denial/revocation.
   */
  public async shouldAutoRequestCamera(): Promise<{
    allowAutoRequest: boolean;
    flowState: PermissionFlowState;
    reason?: string;
  }> {
    const record = this.getRecord();
    const browserState = await this.queryBrowserCameraPermission();

    if (browserState === 'denied') {
      const nextState: PermissionFlowState =
        record.flowState === 'granted' || record.flowState === 'revoked' ? 'revoked' : 'denied';
      if (record.flowState !== nextState) {
        this.setFlowState(nextState);
      }
      return {
        allowAutoRequest: false,
        flowState: nextState,
        reason: 'Browser permission is denied. User action required to retry.',
      };
    }

    if (browserState === 'granted') {
      if (record.flowState !== 'granted') {
        this.setFlowState('granted');
      }
      return {
        allowAutoRequest: true,
        flowState: 'granted',
      };
    }

    // If browser reports 'prompt' after previously being granted, it was revoked in browser settings
    if (browserState === 'prompt' && record.flowState === 'granted') {
      this.setFlowState('revoked');
      return {
        allowAutoRequest: false,
        flowState: 'revoked',
        reason: 'Camera permission was previously granted and later revoked.',
      };
    }

    // Respect stored denial/revocation so page reloads never spam getUserMedia() in a loop
    if (record.flowState === 'denied' || record.flowState === 'revoked') {
      return {
        allowAutoRequest: false,
        flowState: record.flowState,
        reason: 'Camera permission was previously declined; waiting for manual retry.',
      };
    }

    return {
      allowAutoRequest: true,
      flowState: record.flowState,
    };
  }

  /**
   * Returns user-facing guidance tailored to Safari vs Chromium/Firefox permission behavior.
   */
  public getGuidanceText(flowState: PermissionFlowState = this.getFlowState()): string {
    const safari = isIosSafari();
    if (flowState === 'revoked') {
      return safari
        ? 'Camera access was reset or turned off. Safari manages permissions per session or site — tap Try Again or check Settings → Safari → Camera.'
        : 'Camera access was revoked in your browser settings. Re-enable camera access in the address bar lock icon, then click Try Again.';
    }
    if (flowState === 'denied') {
      return safari
        ? 'Camera access was declined. Safari controls camera permission persistence; tap Try Again to re-prompt, or allow Camera in Settings → Safari, or use Import Photo / Demo Sensor.'
        : 'Camera access was denied. Click the camera or lock icon in your address bar to allow access, then tap Try Again, or use Demo Sensor / Import Photo.';
    }
    if (safari) {
      return 'Safari controls browser camera permissions per session or website. Awwcam processes photos locally on your device.';
    }
    return 'Awwcam processes camera frames locally in your browser with WebGL — nothing is uploaded unless you enable optional sync.';
  }
}

export const webPermissionManager = new WebPermissionManager();
