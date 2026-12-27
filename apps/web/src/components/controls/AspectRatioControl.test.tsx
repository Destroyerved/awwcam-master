import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AspectRatioControl } from './AspectRatioControl';
import { useCaptureStore } from '../../stores/captureStore';
import { useFilterStore } from '../../stores/filterStore';

describe('AspectRatioControl (Dedicated Format Selector)', () => {
  beforeEach(() => {
    useCaptureStore.setState({
      aspectRatio: '4:3',
      savedUserAspectRatio: '4:3',
      customDimensions: { width: 1920, height: 1080 },
      outputResolution: 'maximum',
      isFormatLocked: false,
    });
    useFilterStore.setState({ activePhotoModeId: 'none' });
  });

  it('renders standard aspect ratios in normal mode with geometric previews', () => {
    render(<AspectRatioControl />);

    expect(screen.getByTestId('aspect-ratio-control')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-4-3')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-16-9')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-1-1')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-3-2')).toBeInTheDocument();
  });

  it('updates aspect ratio, sets isFormatLocked = true, and calls onClose when selecting a ratio', () => {
    const onClose = vi.fn();
    render(<AspectRatioControl onClose={onClose} />);

    fireEvent.click(screen.getByTestId('ratio-16-9'));

    expect(useCaptureStore.getState().aspectRatio).toBe('16:9');
    expect(useCaptureStore.getState().isFormatLocked).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('groups formats into collapsible sections and expands them on click', () => {
    render(<AspectRatioControl />);

    // Click IMAX collapsible header to expand
    const imaxHeader = screen.getByTestId('category-header-imax');
    expect(imaxHeader).toBeInTheDocument();
    fireEvent.click(imaxHeader);

    // IMAX presets should now be visible
    expect(screen.getByTestId('ratio-1-43-1')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-1-90-1')).toBeInTheDocument();
  });

  it('accurately displays IMAX 1.43:1 and 1.90:1 with "Framing preset only" notes', () => {
    render(<AspectRatioControl />);

    // Expand IMAX category
    fireEvent.click(screen.getByTestId('category-header-imax'));

    const imax143 = screen.getByTestId('ratio-1-43-1');
    const imax190 = screen.getByTestId('ratio-1-90-1');

    expect(imax143).toHaveTextContent('1.43:1');
    expect(imax143).toHaveTextContent('IMAX Full Frame');
    expect(imax143).toHaveTextContent('Framing preset only');

    expect(imax190).toHaveTextContent('1.90:1');
    expect(imax190).toHaveTextContent('IMAX Digital');
    expect(imax190).toHaveTextContent('Framing preset only');

    // Selecting IMAX updates format state
    fireEvent.click(imax143);
    expect(useCaptureStore.getState().aspectRatio).toBe('1.43:1');
  });

  it('supports cinema formats: 2.39:1 Anamorphic and 2.76:1 Ultra Panavision', () => {
    render(<AspectRatioControl />);

    // Expand Wide Cinema category
    fireEvent.click(screen.getByTestId('category-header-wide_cinema'));

    expect(screen.getByTestId('ratio-2-39-1')).toHaveTextContent('Anamorphic');
    expect(screen.getByTestId('ratio-2-76-1')).toHaveTextContent('Ultra Panavision');

    fireEvent.click(screen.getByTestId('ratio-2-76-1'));
    expect(useCaptureStore.getState().aspectRatio).toBe('2.76:1');
  });

  it('supports portrait formats: 9:16 Full Vertical', () => {
    render(<AspectRatioControl />);

    // Expand Portrait category
    fireEvent.click(screen.getByTestId('category-header-portrait'));

    expect(screen.getByTestId('ratio-9-16')).toHaveTextContent('Full Vertical');

    fireEvent.click(screen.getByTestId('ratio-9-16'));
    expect(useCaptureStore.getState().aspectRatio).toBe('9:16');
  });

  it('allows custom width and height input, validates values, and shows resulting ratio immediately', () => {
    render(<AspectRatioControl />);

    // Expand OTHER / CUSTOM category
    fireEvent.click(screen.getByTestId('category-header-other'));

    const widthInput = screen.getByTestId('custom-width-input');
    const heightInput = screen.getByTestId('custom-height-input');
    const applyBtn = screen.getByTestId('custom-apply-btn');

    // Enter 1000 x 700
    fireEvent.change(widthInput, { target: { value: '1000' } });
    fireEvent.change(heightInput, { target: { value: '700' } });

    // Resulting ratio shown immediately in button / header
    expect(applyBtn).toHaveTextContent('1.43:1');
    expect(applyBtn).not.toBeDisabled();

    // Click apply
    fireEvent.click(applyBtn);

    expect(useCaptureStore.getState().aspectRatio).toBe('custom');
    expect(useCaptureStore.getState().customDimensions).toEqual({ width: 1000, height: 700 });
  });

  it('prevents zero, negative, or excessively large dimensions in custom ratio input', () => {
    render(<AspectRatioControl />);

    // Expand OTHER / CUSTOM category
    fireEvent.click(screen.getByTestId('category-header-other'));

    const widthInput = screen.getByTestId('custom-width-input');
    const heightInput = screen.getByTestId('custom-height-input');
    const applyBtn = screen.getByTestId('custom-apply-btn');

    // Zero dimension
    fireEvent.change(widthInput, { target: { value: '0' } });
    expect(screen.getByText(/Dimensions must be greater than zero/i)).toBeInTheDocument();
    expect(applyBtn).toBeDisabled();

    // Negative height
    fireEvent.change(heightInput, { target: { value: '-50' } });
    expect(screen.getByText(/Dimensions must be greater than zero/i)).toBeInTheDocument();
    expect(applyBtn).toBeDisabled();

    // Excessively large dimension (> 8000)
    fireEvent.change(heightInput, { target: { value: '1080' } });
    fireEvent.change(widthInput, { target: { value: '99999' } });
    expect(screen.getByText(/Maximum dimension is 8000px/i)).toBeInTheDocument();
    expect(applyBtn).toBeDisabled();
  });

  it('offers output resolution options: Standard, High, Maximum available', () => {
    render(<AspectRatioControl />);

    expect(screen.getByTestId('res-standard')).toBeInTheDocument();
    expect(screen.getByTestId('res-high')).toBeInTheDocument();
    expect(screen.getByTestId('res-maximum')).toBeInTheDocument();

    // Default is maximum
    expect(useCaptureStore.getState().outputResolution).toBe('maximum');

    // Switch to High
    fireEvent.click(screen.getByTestId('res-high'));
    expect(useCaptureStore.getState().outputResolution).toBe('high');

    // Switch to Standard
    fireEvent.click(screen.getByTestId('res-standard'));
    expect(useCaptureStore.getState().outputResolution).toBe('standard');
  });

  it('displays locked 3:7 receipt roll ratio when receipt photo mode is active', () => {
    useFilterStore.setState({ activePhotoModeId: 'receipt' });
    useCaptureStore.setState({ aspectRatio: '3:7' });

    render(<AspectRatioControl />);

    expect(screen.getByText('Set by the effect')).toBeInTheDocument();
    expect(screen.getByTestId('ratio-3-7')).toBeInTheDocument();
    expect(screen.getByText('3:7 (Receipt roll)')).toBeInTheDocument();

    const button = screen.getByTestId('ratio-3-7');
    expect(button).toBeDisabled();
  });
});
