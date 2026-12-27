import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StudioStageCanvas, type StudioStageCanvasProps } from './StudioStageCanvas';

const props: StudioStageCanvasProps = {
  sourceBlob: null,
  showBeforeAfter: false,
  showZebraClipping: false,
  zoomMode: 'fit',
  crop: { x: 0, y: 0, width: 1, height: 1, rotationDegrees: 0 },
};

describe('StudioStageCanvas', () => {
  it('has its canvas before a photo has loaded, because the renderer is made only once', () => {
    const { rerender } = render(<StudioStageCanvas {...props} />);
    const canvas = screen.getByTestId('studio-preview-canvas');
    expect(screen.getByText('Pick a photo to start')).toBeInTheDocument();

    rerender(<StudioStageCanvas {...props} sourceBlob={new Blob(['photo'], { type: 'image/jpeg' })} />);
    expect(screen.queryByText('Pick a photo to start')).not.toBeInTheDocument();
    expect(screen.getByTestId('studio-preview-canvas')).toBe(canvas);
  });
});
