import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AspectRatioControl } from './AspectRatioControl';
import { useCaptureStore } from '../../stores/captureStore';
import { useFilterStore } from '../../stores/filterStore';

describe('AspectRatioControl', () => {
  beforeEach(() => {
    useCaptureStore.setState({ aspectRatio: '4:3', savedUserAspectRatio: '4:3' });
    useFilterStore.setState({ activePhotoModeId: 'none' });
  });

  it('renders standard aspect ratios in normal mode', () => {
    render(<AspectRatioControl />);

    expect(screen.getByTestId('aspect-ratio-control')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-4-3')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-16-9')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-1-1')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-3-2')).toBeInTheDocument();
  });

  it('updates aspect ratio and calls onClose when selecting a ratio', () => {
    const onClose = vi.fn();
    render(<AspectRatioControl onClose={onClose} />);

    fireEvent.click(screen.getByTestId('ratio-16-9'));

    expect(useCaptureStore.getState().aspectRatio).toBe('16:9');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('displays locked 3:7 receipt roll ratio when receipt photo mode is active', () => {
    useFilterStore.setState({ activePhotoModeId: 'receipt' });
    useCaptureStore.setState({ aspectRatio: '3:7' });

    render(<AspectRatioControl />);

    expect(screen.getByText('[MODE LOCKED]')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-3-7')).toBeInTheDocument();
    expect(screen.getByText('3:7 (RECEIPT ROLL)')).toBeInTheDocument();

    const button = screen.getByTestId('ratio-3-7');
    expect(button).toBeDisabled();
  });
});
