import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FramingGuide } from './FramingGuide';
import { useCaptureStore } from '../../stores/captureStore';
import { useCameraStore } from '../../stores/cameraStore';

describe('FramingGuide Component', () => {
  beforeEach(() => {
    useCaptureStore.setState({
      aspectRatio: '4:3',
      customDimensions: { width: 1920, height: 1080 },
    });
    useCameraStore.setState({
      trackResolution: { width: 1920, height: 1080 },
    });
  });

  it('renders live framing guide overlay for 4:3 format', () => {
    render(<FramingGuide />);

    const guide = screen.getByTestId('live-framing-guide');
    expect(guide).toBeInTheDocument();
    expect(screen.getByText('4:3 CLASSIC DIGICAM')).toBeInTheDocument();
  });

  it('updates live framing guide when format changes to 1:1 Square', () => {
    useCaptureStore.setState({ aspectRatio: '1:1' });
    render(<FramingGuide />);

    expect(screen.getByTestId('live-framing-guide')).toBeInTheDocument();
    expect(screen.getByText('1:1 SQUARE')).toBeInTheDocument();
  });

  it('updates live framing guide when format changes to 1.43:1 IMAX Full Frame', () => {
    useCaptureStore.setState({ aspectRatio: '1.43:1' });
    render(<FramingGuide />);

    expect(screen.getByTestId('live-framing-guide')).toBeInTheDocument();
    expect(screen.getByText('1.43:1 IMAX FULL FRAME')).toBeInTheDocument();
  });

  it('updates live framing guide when format changes to 2.39:1 Anamorphic', () => {
    useCaptureStore.setState({ aspectRatio: '2.39:1' });
    render(<FramingGuide />);

    expect(screen.getByTestId('live-framing-guide')).toBeInTheDocument();
    expect(screen.getByText('2.39:1 ANAMORPHIC')).toBeInTheDocument();
  });

  it('updates live framing guide when format changes to Custom', () => {
    useCaptureStore.setState({
      aspectRatio: 'custom',
      customDimensions: { width: 1000, height: 700 },
    });
    render(<FramingGuide />);

    expect(screen.getByTestId('live-framing-guide')).toBeInTheDocument();
    expect(screen.getByText('CUSTOM 1.43:1')).toBeInTheDocument();
  });

  it('does not render matte masks when "original" is selected', () => {
    useCaptureStore.setState({ aspectRatio: 'original' });
    render(<FramingGuide />);

    expect(screen.queryByTestId('live-framing-guide')).not.toBeInTheDocument();
  });
});
