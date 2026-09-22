import { type FC, type RefObject } from 'react';
import { ShutterButton } from './ShutterButton';
import type { CameraViewHandle } from '../camera';

export interface ShutterControlProps {
  videoRef: RefObject<CameraViewHandle>;
  className?: string;
}

export const ShutterControl: FC<ShutterControlProps> = ({ videoRef, className = '' }) => {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <ShutterButton videoRef={videoRef} />
    </div>
  );
};
