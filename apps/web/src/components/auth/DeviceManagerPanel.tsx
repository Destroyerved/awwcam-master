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
          <h4 className="font-mono text-[10px] font-bold tracking-widest uppercase text-gray-200">
            LINKED DEVICES
          </h4>
          <p className="font-mono text-[8.5px] text-gray-500">
            Manage browsers &amp; phones authorized for optional sync
          </p>
        </div>
        <button
          type="button"
          onClick={handleRegisterCurrent}
          disabled={loading}
          data-testid="register-current-device-btn"
          className="px-2 py-1 font-mono text-[8.5px] uppercase tracking-wider border border-white/15 bg-white/5 hover:bg-white/15 text-gray-200 cursor-pointer disabled:opacity-50"
        >
          + REGISTER THIS DEVICE
        </button>
      </div>

      {error && (
        <div className="p-2 border border-rose-800/60 bg-rose-950/40 font-mono text-[9px] text-rose-300">
          {error}
        </div>
      )}

      {loading && devices.length === 0 ? (
        <div className="py-4 text-center font-mono text-[9px] text-gray-500 uppercase">
          LOADING DEVICES…
        </div>
      ) : devices.length === 0 ? (
        <div className="py-4 text-center font-mono text-[9px] text-gray-500 border border-white/5 bg-black/30">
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
                className="p-2.5 border border-white/10 bg-black/50 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  {editingId === dev.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="bg-black border border-white/20 px-1.5 py-0.5 font-mono text-[10px] text-white w-40 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRename(dev.id)}
                        className="font-mono text-[8px] uppercase px-1.5 py-0.5 bg-[#E8492A] text-white cursor-pointer"
                      >
                        SAVE
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold text-gray-200 truncate">
                        {dev.deviceName}
                      </span>
                      {isCurrent && (
                        <span className="px-1 py-0.2 bg-emerald-500/20 border border-emerald-500/40 font-mono text-[7.5px] text-emerald-300 uppercase">
                          THIS DEVICE
                        </span>
                      )}
                      {dev.revokedAt && (
                        <span className="px-1 py-0.2 bg-rose-500/20 border border-rose-500/40 font-mono text-[7.5px] text-rose-300 uppercase">
                          REVOKED
                        </span>
                      )}
                    </div>
                  )}
                  <p className="font-mono text-[8px] text-gray-500 uppercase mt-0.5">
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
                      className="px-1.5 py-0.5 font-mono text-[8px] uppercase border border-white/10 text-gray-400 hover:text-white cursor-pointer"
                    >
                      RENAME
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevoke(dev.id)}
                      className="px-1.5 py-0.5 font-mono text-[8px] uppercase border border-rose-900/50 text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                    >
                      REVOKE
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
