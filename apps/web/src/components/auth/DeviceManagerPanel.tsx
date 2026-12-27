import { useEffect, useState, type FC } from 'react';
import type { DeviceRecord } from '@awwcam/shared-types';
import { sharedApiClient } from '../../services/api/apiClient';
import { getClientId } from '../../services/api/clientIdentity';
import { gatherBrowserCapabilities } from '../../capabilities/browserCapabilities';
import { getPlatformKind } from '../../pwa/platform';

export interface DeviceManagerPanelProps {
  onDevicesChanged?: (devices: DeviceRecord[]) => void;
}

export const DeviceManagerPanel: FC<DeviceManagerPanelProps> = ({ onDevicesChanged }) => {
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const currentClientId = getClientId();

  const loadDevices = async () => {
    if (!sharedApiClient.isAuthenticated()) return;
    setLoading(true);
    setError(null);
    const res = await sharedApiClient.listDevices();
    if (res.ok && res.data) {
      setDevices(res.data);
      onDevicesChanged?.(res.data);
    } else {
      setError(res.error?.message || 'Unable to load linked devices.');
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadDevices();
  }, []);

  const handleRegisterCurrent = async () => {
    setLoading(true);
    setError(null);
    const caps = await gatherBrowserCapabilities();
    const res = await sharedApiClient.registerDevice({
      deviceName:
        typeof navigator !== 'undefined'
          ? `Awwcam Web (${getPlatformKind()})`
          : 'Awwcam Web Studio',
      platform: getPlatformKind(),
      model: caps.report.isIosSafari ? 'iOS Safari' : 'Web Browser',
      osVersion: caps.report.osVersion,
      capabilitiesJson: caps.report as unknown as Record<string, unknown>,
    });
    if (res.ok) {
      await loadDevices();
    } else {
      setError(res.error?.message || 'Failed to register current device.');
      setLoading(false);
    }
  };

  const handleRename = async (deviceId: string) => {
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    const res = await sharedApiClient.updateDevice(deviceId, { deviceName: trimmed });
    if (res.ok) {
      setEditingId(null);
      setRenameValue('');
      await loadDevices();
    } else {
      setError(res.error?.message || 'Rename failed.');
    }
  };

  const handleRevoke = async (deviceId: string) => {
    const res = await sharedApiClient.revokeDevice(deviceId);
    if (res.ok) {
      await loadDevices();
    } else {
      setError(res.error?.message || 'Revoke failed.');
    }
  };

  return (
    <div data-testid="device-manager-panel" className="space-y-3">
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <div>
          <h4 className="text-[13px] font-bold text-gray-200">
            Linked devices
          </h4>
          <p className="text-[13px] text-gray-500">
            Manage browsers &amp; phones authorized for optional sync
          </p>
        </div>
        <button
          type="button"
          onClick={handleRegisterCurrent}
          disabled={loading}
          data-testid="register-current-device-btn"
          className="px-2 py-1 text-[13px] border border-white/15 bg-white/5 hover:bg-white/15 text-gray-200 cursor-pointer disabled:opacity-50 rounded-xl"
        >
          + Register this device
        </button>
      </div>

      {error && (
        <div className="p-2 border border-rose-800/60 bg-rose-950/40 text-[13px] text-rose-300 rounded-xl">
          {error}
        </div>
      )}

      {loading && devices.length === 0 ? (
        <div className="py-4 text-center text-[13px] text-gray-500">
          Loading devices…
        </div>
      ) : devices.length === 0 ? (
        <div className="py-4 text-center text-[13px] text-gray-500 border border-white/5 bg-black/30 rounded-xl">
          No devices registered yet. Register this browser to track sync cursor &amp; capabilities.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-48 overflow-y-auto">
          {devices.map((dev) => {
            const isCurrent = dev.id === currentClientId;
            return (
              <div
                key={dev.id}
                data-testid={`device-row-${dev.id}`}
                className="p-2.5 border border-white/10 bg-black/50 flex items-center justify-between gap-2 rounded-xl"
              >
                <div className="min-w-0 flex-1">
                  {editingId === dev.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="bg-black border border-white/20 px-1.5 py-0.5 text-[13px] text-white w-40 outline-none rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => handleRename(dev.id)}
                        className="text-xs px-1.5 py-0.5 bg-accent-deep text-white cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-bold text-gray-200 truncate">
                        {dev.deviceName}
                      </span>
                      {isCurrent && (
                        <span className="px-1 py-0.2 bg-emerald-500/20 border border-emerald-500/40 text-xs text-emerald-300 rounded-xl">
                          This device
                        </span>
                      )}
                      {dev.revokedAt && (
                        <span className="px-1 py-0.2 bg-rose-500/20 border border-rose-500/40 text-xs text-rose-300 rounded-xl">
                          Revoked
                        </span>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-gray-500 mt-0.5">
                    {dev.platform} • Last seen{' '}
                    {dev.lastSeenAt ? new Date(dev.lastSeenAt).toLocaleDateString() : 'recently'}
                  </p>
                </div>

                {!dev.revokedAt && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(dev.id);
                        setRenameValue(dev.deviceName);
                      }}
                      className="px-1.5 py-0.5 text-xs border border-white/10 text-gray-400 hover:text-white cursor-pointer rounded-xl"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevoke(dev.id)}
                      className="px-1.5 py-0.5 text-xs border border-rose-900/50 text-rose-400 hover:bg-rose-950/40 cursor-pointer rounded-xl"
                    >
                      Revoke
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
