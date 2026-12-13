import { useEffect, type FC } from 'react';
import { useRecordingStore } from '../../stores/recordingStore';

const NOTICE_MS = 2800;

/** Short status toast ("Video saved to Movies › Awwcam") above the shooting controls. */
export const CameraNotice: FC = () => {
  const notice = useRecordingStore((state) => state.notice);
  const showNotice = useRecordingStore((state) => state.showNotice);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => showNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice, showNotice]);

  if (!notice) return null;
  return (
    <div
      role="status"
      data-testid="camera-notice"
      className="pointer-events-none fixed left-1/2 top-[calc(env(safe-area-inset-top)+3.5rem)] z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/75 px-4 py-2 font-mono text-[11px] font-bold tracking-wider text-white shadow-xl backdrop-blur-md"
    >
      {notice}
    </div>
  );
};
