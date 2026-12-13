import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HardwareCameraControls } from './HardwareCameraControls';

describe('HardwareCameraControls (Capability-Gated)', () => {
  it('renders nothing when stream or track capabilities do not expose EV, zoom, or torch', () => {
    const unsupportedStream = {
      getVideoTracks: () => [
        {
          getCapabilities: () => ({}),
          getSettings: () => ({}),
        } as unknown as MediaStreamTrack,
      ],
    } as unknown as MediaStream;

    const { container } = render(<HardwareCameraControls stream={unsupportedStream} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('hardware-camera-controls')).not.toBeInTheDocument();
  });

  it('renders ONLY browser-supported controls and applies MediaStreamTrack constraints', () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    const streamWithZoomAndEv = {
      getVideoTracks: () => [
        {
          getCapabilities: () => ({
            exposureCompensation: { min: -2, max: 2, step: 0.5 },
            zoom: { min: 1, max: 4, step: 0.2 },
          }),
          getSettings: () => ({
            exposureCompensation: 0,
            zoom: 1,
          }),
          applyConstraints,
        } as unknown as MediaStreamTrack,
      ],
    } as unknown as MediaStream;

    render(<HardwareCameraControls stream={streamWithZoomAndEv} />);

    expect(screen.getByTestId('hardware-camera-controls')).toBeInTheDocument();
    const evSlider = screen.getByTestId('hardware-ev-slider');
    const zoomSlider = screen.getByTestId('hardware-zoom-slider');
    expect(evSlider).toBeInTheDocument();
    expect(zoomSlider).toBeInTheDocument();
    expect(screen.queryByTestId('hardware-torch-btn')).not.toBeInTheDocument();

    fireEvent.change(evSlider, { target: { value: '1.5' } });
    expect(applyConstraints).toHaveBeenCalledWith({
      advanced: [{ exposureCompensation: 1.5 }],
    });

    fireEvent.change(zoomSlider, { target: { value: '2.4' } });
    expect(applyConstraints).toHaveBeenCalledWith({
      advanced: [{ zoom: 2.4 }],
    });
  });
});
