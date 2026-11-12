import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ColorChooserModal } from './ColorChooserModal';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';

describe('ColorChooserModal Component', () => {
  beforeEach(() => {
    useColorTreatmentStore.getState().resetColorTreatment();
  });

  it('does not render when isOpen is false', () => {
    const { container } = render(
      <ColorChooserModal
        isOpen={false}
        initialColor="#829CB8"
        onChange={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders all required controls when isOpen is true', () => {
    render(
      <ColorChooserModal
        isOpen={true}
        initialColor="#829CB8"
        onChange={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-sv-plane')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-hue-slider')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-preview-swatch')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-hex-input')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-rgb-r')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-rgb-g')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-rgb-b')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-hsl-h')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-hsl-s')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-hsl-l')).toBeInTheDocument();
    expect(screen.getByTestId('color-chooser-confirm-btn')).toBeInTheDocument();
  });

  it('allows manual HEX input (e.g. #829CB8) and updates live preview immediately', () => {
    const onChangeMock = vi.fn();
    render(
      <ColorChooserModal
        isOpen={true}
        initialColor="#000000"
        onChange={onChangeMock}
        onClose={vi.fn()}
      />
    );

    const hexInput = screen.getByTestId('color-chooser-hex-input') as HTMLInputElement;
    fireEvent.change(hexInput, { target: { value: '829CB8' } });

    expect(onChangeMock).toHaveBeenCalledWith('#829CB8');
    expect(hexInput.value).toBe('829CB8');
  });

  it('updates color when RGB inputs are modified', () => {
    const onChangeMock = vi.fn();
    render(
      <ColorChooserModal
        isOpen={true}
        initialColor="#000000"
        onChange={onChangeMock}
        onClose={vi.fn()}
      />
    );

    const rInput = screen.getByTestId('color-chooser-rgb-r');
    fireEvent.change(rInput, { target: { value: '255' } });

    expect(onChangeMock).toHaveBeenCalled();
    const lastCallArg = onChangeMock.mock.calls[onChangeMock.mock.calls.length - 1][0];
    expect(lastCallArg.toUpperCase()).toContain('FF');
  });

  it('calls onClose when confirm button is clicked', () => {
    const onCloseMock = vi.fn();
    render(
      <ColorChooserModal
        isOpen={true}
        initialColor="#829CB8"
        onChange={vi.fn()}
        onClose={onCloseMock}
      />
    );

    fireEvent.click(screen.getByTestId('color-chooser-confirm-btn'));
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when Escape key is pressed', () => {
    const onCloseMock = vi.fn();
    render(
      <ColorChooserModal
        isOpen={true}
        initialColor="#829CB8"
        onChange={vi.fn()}
        onClose={onCloseMock}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it('renders saved swatches and updates color on swatch click', () => {
    const onChangeMock = vi.fn();
    render(
      <ColorChooserModal
        isOpen={true}
        initialColor="#000000"
        onChange={onChangeMock}
        onClose={vi.fn()}
      />
    );

    const savedSwatchesContainer = screen.getByTestId('color-chooser-saved-swatches');
    expect(savedSwatchesContainer).toBeInTheDocument();

    const swatches = screen.getAllByTestId('color-chooser-saved-swatch');
    expect(swatches.length).toBeGreaterThan(0);

    fireEvent.click(swatches[0]);
    expect(onChangeMock).toHaveBeenCalled();
  });

  it('allows saving current color as a custom swatch', () => {
    const initialCount = useColorTreatmentStore.getState().savedSwatches.length;
    render(
      <ColorChooserModal
        isOpen={true}
        initialColor="#7844AA"
        onChange={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const saveBtn = screen.getByTestId('color-chooser-save-swatch-btn');
    fireEvent.click(saveBtn);

    expect(useColorTreatmentStore.getState().savedSwatches.length).toBe(initialCount + 1);
  });

  it('adds confirmed color to recent colors queue', () => {
    render(
      <ColorChooserModal
        isOpen={true}
        initialColor="#123456"
        onChange={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('color-chooser-confirm-btn'));
    expect(useColorTreatmentStore.getState().recentColors).toContain('#123456');
  });
});
