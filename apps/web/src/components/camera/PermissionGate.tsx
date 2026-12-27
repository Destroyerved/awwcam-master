import { useEffect, useRef, useState, type ChangeEvent, type FC, type ReactNode } from 'react';
import { CameraStatus, ErrorStateVariant } from '../../types/camera';
import { isDemoRequested } from '../../capture/demoCamera';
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

  // The demo asks for nothing, so its short loading time needs no question on screen
  if (isDemoRequested() && (status === 'idle' || status === 'requesting')) {
    return <div className="h-full w-full bg-background" />;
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
    <div className="flex h-full w-full flex-col items-center justify-center overflow-y-auto bg-background p-6 text-foreground">
      <ErrorState
        variant={variant}
        customMessage={variant === 'denied' ? guidanceText : errorMessage}
        onAction={onRetry}
        onSecondaryAction={onUseDemoSensor}
        secondaryActionLabel="Try the demo"
      />

      {/* Without a camera the looks still work on photos you already have */}
      <div data-testid="permission-contextual-guidance" className="mt-3 text-center">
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
          className="h-12 cursor-pointer rounded-full px-5 text-sm font-semibold text-gray-300 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-accent"
        >
          Choose a photo instead
        </button>
        {importNotice && (
          <p role="status" className="text-sm text-amber-300">
            {importNotice}
          </p>
        )}
      </div>
    </div>
  );
};
