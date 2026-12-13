import { useEffect, useRef, useState, type ChangeEvent, type FC, type ReactNode } from 'react';
import { CameraStatus, ErrorStateVariant } from '../../types/camera';
import { ErrorState } from '../common/ErrorState';
import {
  webPermissionManager,
  type PermissionStateRecord,
} from '../../permissions/webPermissionManager';
import { importImageFiles } from '../../utils/photoImporter';
import { useUIStore } from '../../stores/uiStore';

interface PermissionGateProps {
  status: CameraStatus;
  errorMessage: string | null;
  onRetry: () => void;
  onUseDemoSensor?: () => void;
  children: ReactNode;
}

function mapStatusToVariant(status: CameraStatus): ErrorStateVariant {
  switch (status) {
    case 'idle':
    case 'requesting':
      return 'pending';
    case 'denied':
      return 'denied';
    case 'no-camera-found':
      return 'no-camera';
    case 'unavailable':
      return 'unavailable';
    case 'unsupported':
      return 'unsupported';
    case 'switch-failure':
      return 'switch-failure';
    case 'error':
    default:
      return 'error';
  }
}

export const PermissionGate: FC<PermissionGateProps> = ({
  status,
  errorMessage,
  onRetry,
  onUseDemoSensor,
  children,
}) => {
  const [permRecord, setPermRecord] = useState<PermissionStateRecord>(() =>
    webPermissionManager.getRecord()
  );
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return webPermissionManager.subscribe(setPermRecord);
  }, []);

  if (status === 'ready') {
    return <>{children}</>;
  }

  const variant = mapStatusToVariant(status);
  const guidanceText = webPermissionManager.getGuidanceText(permRecord.flowState);

  const handleImportPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const res = await importImageFiles(files);
    if (res.imported.length > 0) {
      setImportNotice(`Imported ${res.imported.length} photo(s) to Gallery.`);
      useUIStore.getState().setActivePanel('gallery');
    } else if (res.rejected.length > 0) {
      setImportNotice(res.rejected[0].reason);
    }
    e.target.value = '';
  };

  return (
    <div className="flex items-center justify-center w-full h-full min-h-screen bg-background text-foreground p-safe">
      <div className="border border-gray-800 bg-gray-900/60 p-6 shadow-scrim max-w-md w-full space-y-4">
        <ErrorState
          variant={variant}
          customMessage={errorMessage}
          onAction={onRetry}
          onSecondaryAction={onUseDemoSensor}
          secondaryActionLabel="USE DEMO SENSOR"
        />

        {/* Contextual Permission & Safari Guidance + Offline Import Fallback */}
        <div
          data-testid="permission-contextual-guidance"
          className="border-t border-gray-800 pt-4 space-y-3 text-center"
        >
          <p className="font-mono text-[10px] text-gray-400 leading-relaxed">
            {guidanceText}
          </p>

          <div className="flex items-center justify-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleImportPhotos}
              data-testid="permission-import-input"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              data-testid="permission-import-photo-btn"
              className="px-4 py-2 border border-gray-700 bg-black/60 text-gray-200 hover:text-white hover:border-gray-500 font-mono text-[10px] tracking-widest uppercase cursor-pointer transition-colors"
            >
              IMPORT PHOTO LIBRARY
            </button>
          </div>

          {importNotice && (
            <p className="font-mono text-[10px] text-amber-300">{importNotice}</p>
          )}
        </div>
      </div>
    </div>
  );
};
