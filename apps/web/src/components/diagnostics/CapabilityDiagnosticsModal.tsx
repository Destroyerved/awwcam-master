import { useEffect, useState, type FC } from 'react';
import {
  gatherBrowserCapabilities,
  type BrowserCapabilitySummary,
} from '../../capabilities/browserCapabilities';
import { formatBytes } from '../../storage/persistence';

export interface CapabilityDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  stream?: MediaStream | null;
}

export const CapabilityDiagnosticsModal: FC<CapabilityDiagnosticsModalProps> = ({
  isOpen,
  onClose,
  stream,
}) => {
  const [summary, setSummary] = useState<BrowserCapabilitySummary | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    gatherBrowserCapabilities({ stream }).then((res) => {
      if (!cancelled) setSummary(res);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, stream]);

  if (!isOpen) return null;

  const reportJson = summary ? JSON.stringify(summary.report, null, 2) : '';

  const handleCopy = async () => {
    if (!reportJson) return;
    try {
      await navigator.clipboard.writeText(reportJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const rows: Array<[string, string, boolean?]> = summary
    ? [
        ['Platform', `${summary.report.platform}${summary.isStandalonePwa ? ' (Standalone PWA)' : ''}`, true],
        ['iOS Safari Engine', summary.isIosSafari ? 'Yes (WebKit constraints active)' : 'No', !summary.isIosSafari],
        ['MediaDevices / getUserMedia', summary.hasGetUserMedia ? 'Supported' : 'Unavailable', summary.hasGetUserMedia],
        ['WebGL2 Shader Engine', summary.supportsWebGL2 ? 'Active' : 'Unavailable', summary.supportsWebGL2],
        ['WebGPU Progressive', summary.supportsWebGPU ? `Available (${summary.webGpuAdapterName})` : `Unavailable (${summary.webGpuReason ?? 'Fallback'})`, summary.supportsWebGPU],
        ['ImageCapture API', summary.hasImageCapture ? 'Supported' : 'Unavailable', summary.hasImageCapture],
        ['IndexedDB v3 Storage', summary.supportsIndexedDB ? 'Available' : 'Unavailable', summary.supportsIndexedDB],
        ['Storage Persistence', summary.storagePersisted ? 'Protected' : 'Best-Effort', summary.storagePersisted],
        [
          'Storage Usage',
          summary.storageUsageBytes !== undefined
            ? `${formatBytes(summary.storageUsageBytes)} / ${formatBytes(summary.storageQuotaBytes ?? 0)}`
            : 'Unavailable',
          true,
        ],
        [
          'Exposure Compensation (EV)',
          summary.trackCapabilities.exposureCompensation.supported
            ? `${summary.trackCapabilities.exposureCompensation.min} to ${summary.trackCapabilities.exposureCompensation.max}`
            : 'Not exposed by track',
          summary.trackCapabilities.exposureCompensation.supported,
        ],
        [
          'Hardware Zoom',
          summary.trackCapabilities.zoom.supported
            ? `${summary.trackCapabilities.zoom.min}x – ${summary.trackCapabilities.zoom.max}x`
            : 'Not exposed by track',
          summary.trackCapabilities.zoom.supported,
        ],
        [
          'Torch / Flash LED',
          summary.trackCapabilities.torch.supported ? 'Supported' : 'Not exposed by track',
          summary.trackCapabilities.torch.supported,
        ],
        [
          'Manual Exposure / RAW DNG',
          `Manual: ${summary.report.supportsManualExposure ? 'Yes' : 'No'} | RAW DNG: No (Browser boundary)`,
          false,
        ],
      ]
    : [];

  return (
    <div
      data-testid="capability-diagnostics-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Device Capability Diagnostics"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#0A0A0A] border border-white/15 text-[#F5F5F0] shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="font-mono text-xs font-black tracking-widest uppercase">
              BROWSER CAPABILITY DIAGNOSTICS
            </h3>
            <p className="font-mono text-[9px] text-gray-400 mt-0.5">
              Honest hardware, WebGL2/WebGPU, storage, and MediaStreamTrack inspection.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              data-testid="copy-capability-report-btn"
              className="px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider bg-[#E8492A] text-white font-bold cursor-pointer"
            >
              {copied ? 'COPIED JSON' : 'COPY REPORT JSON'}
            </button>
            <button
              type="button"
              onClick={onClose}
              data-testid="close-diagnostics-modal-btn"
              aria-label="Close Diagnostics"
              className="w-7 h-7 flex items-center justify-center border border-white/10 font-mono text-xs text-gray-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {!summary ? (
          <div className="py-8 text-center font-mono text-xs text-gray-400 uppercase">
            PROBING HARDWARE &amp; GRAPHICS CAPABILITIES…
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {rows.map(([label, value, ok]) => (
                <div
                  key={label}
                  className="p-2.5 border border-white/10 bg-black/50 flex flex-col gap-0.5"
                >
                  <span className="font-mono text-[8.5px] uppercase tracking-wider text-gray-400">
                    {label}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-bold ${
                      ok ? 'text-emerald-300' : 'text-gray-300'
                    }`}
                  >
                    {value}
                  </span>
                </div>
              ))}
            </div>

            {summary.report.notes.length > 0 && (
              <div className="p-3 border border-white/10 bg-black/40 space-y-1">
                <div className="font-mono text-[9px] uppercase tracking-wider text-amber-300 font-bold">
                  ENVIRONMENT NOTES
                </div>
                {summary.report.notes.map((note, idx) => (
                  <p key={idx} className="font-mono text-[9px] text-gray-300 leading-relaxed">
                    • {note}
                  </p>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400">
                STRUCTURED DEVICE CAPABILITY REPORT (JSON)
              </span>
              <pre
                data-testid="capability-report-json"
                className="p-3 bg-black border border-white/10 font-mono text-[9px] text-gray-300 overflow-x-auto max-h-48"
              >
                {reportJson}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
