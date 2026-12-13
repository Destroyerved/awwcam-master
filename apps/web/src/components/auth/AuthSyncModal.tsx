import { useEffect, useState, type FC, type FormEvent } from 'react';
import type { StorageQuotaStats, UserProfile } from '@awwcam/shared-types';
import { sharedApiClient } from '../../services/api/apiClient';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';
import { syncEngine } from '../../services/api/syncEngine';
import { getPlatformKind } from '../../pwa/platform';
import { formatBytes } from '../../storage/persistence';
import { DeviceManagerPanel } from './DeviceManagerPanel';

export interface AuthSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthSyncModal: FC<AuthSyncModalProps> = ({ isOpen, onClose }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [quota, setQuota] = useState<StorageQuotaStats | null>(null);

  const cloudEnabled = isCloudSyncEnabled();
  const isAuthenticated = sharedApiClient.isAuthenticated();

  useEffect(() => {
    if (!isOpen || !isAuthenticated) return;
    let cancelled = false;
    Promise.all([sharedApiClient.getMe(), sharedApiClient.getStorageQuota()]).then(
      ([meRes, quotaRes]) => {
        if (cancelled) return;
        if (meRes.ok && meRes.data) setUser(meRes.data);
        if (quotaRes.ok && quotaRes.data) setQuota(quotaRes.data);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [isOpen, isAuthenticated]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setStatusMessage(null);

    try {
      if (mode === 'login') {
        const res = await sharedApiClient.login({
          email: email.trim(),
          password,
          deviceName: `Awwcam Web (${getPlatformKind()})`,
          platform: getPlatformKind(),
        });
        if (!res.ok || !res.data) {
          setError(res.error?.message || 'Sign in failed.');
        } else {
          setUser(res.data.user);
          setStatusMessage('Signed in. Syncing library…');
          await syncEngine.syncNow();
        }
      } else {
        if (password.length < 10) {
          setError('Password must be at least 10 characters.');
          return;
        }
        const res = await sharedApiClient.register({
          email: email.trim(),
          password,
          displayName: displayName.trim() || undefined,
          deviceName: `Awwcam Web (${getPlatformKind()})`,
          platform: getPlatformKind(),
        });
        if (!res.ok || !res.data) {
          setError(res.error?.message || 'Account creation failed.');
        } else {
          setUser(res.data.user);
          setStatusMessage('Account created. Optional cloud sync ready.');
          await syncEngine.syncNow();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setSubmitting(true);
    await sharedApiClient.logout(false);
    setUser(null);
    setQuota(null);
    setStatusMessage('Signed out. Photos remain safe on this device.');
    setSubmitting(false);
  };

  const handleSyncNow = async () => {
    setSubmitting(true);
    setStatusMessage(null);
    const status = await syncEngine.syncNow();
    setStatusMessage(
      status.failedUploads > 0
        ? `Sync finished with ${status.failedUploads} failed item(s).`
        : 'Sync complete.'
    );
    const quotaRes = await sharedApiClient.getStorageQuota();
    if (quotaRes.ok && quotaRes.data) setQuota(quotaRes.data);
    setSubmitting(false);
  };

  return (
    <div
      data-testid="auth-sync-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Optional Cloud Sync & Account"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#0A0A0A] border border-white/15 text-[#F5F5F0] shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="font-mono text-xs font-black tracking-widest uppercase">
              OPTIONAL CLOUD SYNC
            </h3>
            <p className="font-mono text-[9px] text-gray-400 mt-0.5">
              Awwcam works 100% offline. Sign in only if you want multi-device backup.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-auth-sync-modal-btn"
            aria-label="Close Sync Modal"
            className="w-7 h-7 flex items-center justify-center border border-white/10 font-mono text-xs text-gray-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        {!cloudEnabled && (
          <div className="p-3 border border-amber-500/30 bg-amber-950/20 font-mono text-[9.5px] text-amber-200 leading-relaxed">
            No sync backend URL is configured (`VITE_API_URL` is unset). Awwcam is running in pure
            local-only mode — all photos, albums, and custom profiles stay exclusively in your browser&apos;s IndexedDB.
          </div>
        )}

        {error && (
          <div className="p-2.5 border border-rose-700/60 bg-rose-950/40 font-mono text-[10px] text-rose-200">
            {error}
          </div>
        )}

        {statusMessage && (
          <div className="p-2.5 border border-emerald-700/60 bg-emerald-950/30 font-mono text-[10px] text-emerald-200">
            {statusMessage}
          </div>
        )}

        {sharedApiClient.isAuthenticated() && user ? (
          <div className="space-y-4">
            <div className="p-3 border border-white/10 bg-black/50 flex items-center justify-between">
              <div>
                <p className="font-mono text-xs font-bold text-white">
                  {user.displayName || user.email}
                </p>
                <p className="font-mono text-[9px] text-gray-400">{user.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={submitting || !cloudEnabled}
                  data-testid="auth-sync-now-btn"
                  className="px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider bg-[#E8492A] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  SYNC NOW
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={submitting}
                  data-testid="auth-logout-btn"
                  className="px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider border border-white/15 text-gray-300 hover:text-white cursor-pointer"
                >
                  SIGN OUT
                </button>
              </div>
            </div>

            {quota && (
              <div className="p-3 border border-white/10 bg-black/40 space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[9px] text-gray-300 uppercase">
                  <span>CLOUD STORAGE QUOTA</span>
                  <span>
                    {formatBytes(quota.usedBytes)} / {formatBytes(quota.maxStorageBytes)} ({quota.photoCount} photos)
                  </span>
                </div>
                <div className="w-full h-1.5 bg-neutral-900 overflow-hidden">
                  <div
                    className="h-full bg-[#E8492A]"
                    style={{
                      width: `${Math.min(100, Math.round((quota.usedBytes / Math.max(1, quota.maxStorageBytes)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <DeviceManagerPanel />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-1 p-1 bg-black border border-white/10">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`py-1.5 font-mono text-[10px] uppercase tracking-wider cursor-pointer ${
                  mode === 'login' ? 'bg-white text-black font-bold' : 'text-gray-400 hover:text-white'
                }`}
              >
                SIGN IN
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`py-1.5 font-mono text-[10px] uppercase tracking-wider cursor-pointer ${
                  mode === 'register' ? 'bg-white text-black font-bold' : 'text-gray-400 hover:text-white'
                }`}
              >
                CREATE ACCOUNT
              </button>
            </div>

            {mode === 'register' && (
              <div className="space-y-1">
                <label className="font-mono text-[9px] uppercase tracking-wider text-gray-400">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Darkroom Photographer"
                  className="w-full bg-black border border-white/15 px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#E8492A]"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="font-mono text-[9px] uppercase tracking-wider text-gray-400">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                data-testid="auth-email-input"
                className="w-full bg-black border border-white/15 px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#E8492A]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[9px] uppercase tracking-wider text-gray-400">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 10 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 10 characters' : '••••••••••'}
                data-testid="auth-password-input"
                className="w-full bg-black border border-white/15 px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#E8492A]"
              />
              {mode === 'register' && (
                <p
                  data-testid="auth-password-hint"
                  className="font-mono text-[8.5px] text-gray-400"
                >
                  Minimum 10 characters required for account registration.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !cloudEnabled}
              data-testid="auth-submit-btn"
              className="w-full py-2.5 bg-[#F5F5F0] text-black font-mono text-xs font-bold uppercase tracking-widest hover:bg-white cursor-pointer disabled:opacity-40"
            >
              {submitting ? 'CONNECTING…' : mode === 'login' ? 'SIGN IN FOR SYNC' : 'CREATE SYNC ACCOUNT'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
