import { useEffect, useRef, useState, type FC } from 'react';
import type { CameraDefinition } from '../common/cameraRegistry';
import sceneUrl from '../../capture/demo/table.webp';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { DEFAULT_FILTER_ID, getFilterById } from '../../filters/registry';
import { useCanvasRevival } from '../../hooks/useCanvasRevival';
import { WebGL2Renderer } from '../../rendering/WebGL2Renderer';

const LONGEST_SIDE = 1080;

export interface CameraPreviewVisualProps {
  camera: CameraDefinition;
  className?: string;
}

/** The demo scene with the chosen effect on it, drawn by the same renderer as the camera. */
export const CameraPreviewVisual: FC<CameraPreviewVisualProps> = ({ camera, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const generation = useCanvasRevival(canvasRef);
  const rendererRef = useRef<WebGL2Renderer | null>(null);
  const [scene, setScene] = useState<HTMLImageElement | null>(null);
  const [isDrawn, setDrawn] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      rendererRef.current = new WebGL2Renderer(canvas, undefined, { preserveDrawingBuffer: true, maxEdge: LONGEST_SIDE });
    } catch {
      return; // No WebGL here: the plain picture stays visible
    }
    let isGone = false;
    const image = new Image();
    image.onload = () => {
      if (!isGone) setScene(image);
    };
    image.src = sceneUrl;
    return () => {
      isGone = true;
      rendererRef.current?.destroy();
      rendererRef.current = null;
    };
  }, [generation]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !scene) return;
    const isFilter = camera.type === 'look';
    renderer.setToneParameters(applyAdjustments(getFilterById(isFilter ? camera.engineId : DEFAULT_FILTER_ID), {}), 0);
    renderer.setPhotoMode(isFilter ? 'none' : camera.engineId);
    const scale = Math.min(1, LONGEST_SIDE / Math.max(scene.naturalWidth, scene.naturalHeight));
    renderer.renderAtResolution(scene, Math.round(scene.naturalWidth * scale), Math.round(scene.naturalHeight * scale));
    setDrawn(true);
  }, [camera, scene]);

  return (
    <div data-testid={`camera-visual-${camera.id}`} className={`relative overflow-hidden ${className}`}>
      <img src={sceneUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <canvas
        key={generation}
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full object-cover ${isDrawn ? '' : 'invisible'}`}
      />
    </div>
  );
};
