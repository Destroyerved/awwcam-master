import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ColorChooser } from './ColorChooser';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';

const storageMock: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => storageMock[key] ?? null,
  setItem: (key: string, value: string) => {
    storageMock[key] = String(value);
  },
  removeItem: (key: string) => {
    delete storageMock[key];
  },
  clear: () => {
    Object.keys(storageMock).forEach((k) => delete storageMock[k]);
  },
};

Object.defineProperty(window, 'localStorage', {
  value: mockLocalStorage,
  writable: true,
});

describe('ColorChooser Component', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    useColorTreatmentStore.getState().resetColorTreatment();
    vi.restoreAllMocks();
  });

  describe('Core Colors Verification', () => {
    it('handles pure black (#000000)', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#000000" onChange={onChange} />);

      const hexInput = screen.getByTestId('color-chooser-hex-input') as HTMLInputElement;
      expect(hexInput.value).toBe('000000');

      const rInput = screen.getByTestId('color-chooser-rgb-r') as HTMLInputElement;
      const gInput = screen.getByTestId('color-chooser-rgb-g') as HTMLInputElement;
      const bInput = screen.getByTestId('color-chooser-rgb-b') as HTMLInputElement;
      expect(rInput.value).toBe('0');
      expect(gInput.value).toBe('0');
      expect(bInput.value).toBe('0');

      const preview = screen.getByTestId('color-chooser-preview-swatch');
      expect(preview).toHaveStyle({ backgroundColor: '#000000' });
    });

    it('handles pure white (#FFFFFF)', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#FFFFFF" onChange={onChange} />);

      const hexInput = screen.getByTestId('color-chooser-hex-input') as HTMLInputElement;
      expect(hexInput.value).toBe('FFFFFF');

      const rInput = screen.getByTestId('color-chooser-rgb-r') as HTMLInputElement;
      const gInput = screen.getByTestId('color-chooser-rgb-g') as HTMLInputElement;
      const bInput = screen.getByTestId('color-chooser-rgb-b') as HTMLInputElement;
      expect(rInput.value).toBe('255');
      expect(gInput.value).toBe('255');
      expect(bInput.value).toBe('255');

      const preview = screen.getByTestId('color-chooser-preview-swatch');
      expect(preview).toHaveStyle({ backgroundColor: '#FFFFFF' });
    });

    it('handles neutral gray (#808080)', () => {
      render(<ColorChooser initialColor="#808080" />);
      const hexInput = screen.getByTestId('color-chooser-hex-input') as HTMLInputElement;
      expect(hexInput.value).toBe('808080');

      const rInput = screen.getByTestId('color-chooser-rgb-r') as HTMLInputElement;
      expect(parseInt(rInput.value, 10)).toBe(128);
    });

    it('handles fully saturated primary red (#FF0000)', () => {
      render(<ColorChooser initialColor="#FF0000" />);
      const rInput = screen.getByTestId('color-chooser-rgb-r') as HTMLInputElement;
      const gInput = screen.getByTestId('color-chooser-rgb-g') as HTMLInputElement;
      const bInput = screen.getByTestId('color-chooser-rgb-b') as HTMLInputElement;
      expect(rInput.value).toBe('255');
      expect(gInput.value).toBe('0');
      expect(bInput.value).toBe('0');
    });

    it('handles blue (#0000FF)', () => {
      render(<ColorChooser initialColor="#0000FF" />);
      const bInput = screen.getByTestId('color-chooser-rgb-b') as HTMLInputElement;
      expect(bInput.value).toBe('255');
      expect(screen.getByTestId('color-chooser-preview-swatch')).toHaveStyle({
        backgroundColor: '#0000FF',
      });
    });

    it('handles green (#00FF00)', () => {
      render(<ColorChooser initialColor="#00FF00" />);
      const gInput = screen.getByTestId('color-chooser-rgb-g') as HTMLInputElement;
      expect(gInput.value).toBe('255');
      expect(screen.getByTestId('color-chooser-preview-swatch')).toHaveStyle({
        backgroundColor: '#00FF00',
      });
    });

    it('handles orange (#FFA500)', () => {
      render(<ColorChooser initialColor="#FFA500" />);
      const hexInput = screen.getByTestId('color-chooser-hex-input') as HTMLInputElement;
      expect(hexInput.value).toBe('FFA500');
    });

    it('handles custom HEX colors (#829CB8 and #E5B77A)', () => {
      const { rerender } = render(<ColorChooser initialColor="#829CB8" />);
      expect((screen.getByTestId('color-chooser-hex-input') as HTMLInputElement).value).toBe(
        '829CB8'
      );

      rerender(<ColorChooser initialColor="#E5B77A" />);
      expect((screen.getByTestId('color-chooser-hex-input') as HTMLInputElement).value).toBe(
        'E5B77A'
      );
    });
  });

  describe('Manual Inputs & Validation', () => {
    it('normalizes accepted HEX input without # and in lowercase', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#000000" onChange={onChange} />);

      const hexInput = screen.getByTestId('color-chooser-hex-input');
      fireEvent.change(hexInput, { target: { value: 'e5b77a' } });

      expect(onChange).toHaveBeenCalledWith('#E5B77A', expect.any(Array));
    });

    it('supports 3-digit shorthand HEX (#FFF -> #FFFFFF)', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#000000" onChange={onChange} />);

      const hexInput = screen.getByTestId('color-chooser-hex-input');
      fireEvent.change(hexInput, { target: { value: 'FFF' } });

      expect(onChange).toHaveBeenCalledWith('#FFFFFF', expect.any(Array));
    });

    it('does not break or crash when invalid HEX is entered', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#829CB8" onChange={onChange} />);

      const hexInput = screen.getByTestId('color-chooser-hex-input') as HTMLInputElement;

      // Incomplete typing: "82"
      fireEvent.change(hexInput, { target: { value: '82' } });
      expect(hexInput.value).toBe('82');
      // Invalid chars: "XYZ"
      fireEvent.change(hexInput, { target: { value: 'XYZ' } });
      expect(hexInput.value).toBe('XYZ');

      // The panel must still be intact and functional
      expect(screen.getByTestId('color-chooser-sv-plane')).toBeInTheDocument();
      expect(screen.getByTestId('color-chooser-confirm-btn')).toBeInTheDocument();
    });

    it('clamps RGB inputs to 0–255', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#000000" onChange={onChange} />);

      const rInput = screen.getByTestId('color-chooser-rgb-r');
      // Over-limit value 300 should clamp to 255
      fireEvent.change(rInput, { target: { value: '300' } });
      expect((rInput as HTMLInputElement).value).toBe('255');
      expect(onChange).toHaveBeenCalled();

      // Negative value should clamp to 0
      fireEvent.change(rInput, { target: { value: '-50' } });
      expect((rInput as HTMLInputElement).value).toBe('0');
    });

    it('handles rapid sequential color changes stably without dropping state', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#000000" onChange={onChange} />);

      const rInput = screen.getByTestId('color-chooser-rgb-r');
      for (let i = 50; i <= 250; i += 50) {
        fireEvent.change(rInput, { target: { value: i.toString() } });
      }

      expect(onChange).toHaveBeenCalledTimes(5);
      expect((rInput as HTMLInputElement).value).toBe('250');
    });
  });

  describe('Interaction & Touch Selection', () => {
    it('supports pointer/touch interaction on the SV plane', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#000000" onChange={onChange} />);

      const svPlane = screen.getByTestId('color-chooser-sv-plane');
      // Mock getBoundingClientRect
      vi.spyOn(svPlane, 'getBoundingClientRect').mockReturnValue({
        x: 0,
        y: 0,
        width: 200,
        height: 200,
        top: 0,
        left: 0,
        bottom: 200,
        right: 200,
        toJSON: () => {},
      });

      // Pointer down at center (x: 100, y: 100) -> Saturation 0.5, Value 0.5
      fireEvent.pointerDown(svPlane, { clientX: 100, clientY: 100, pointerId: 1 });
      expect(onChange).toHaveBeenCalled();

      // Pointer move
      fireEvent.pointerMove(svPlane, { clientX: 150, clientY: 50, pointerId: 1 });
      expect(onChange).toHaveBeenCalled();

      // Pointer up
      fireEvent.pointerUp(svPlane, { pointerId: 1 });
    });

    it('supports pointer/touch interaction on the Hue spectrum slider', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#FF0000" onChange={onChange} />);

      const hueSlider = screen.getByTestId('color-chooser-hue-slider');
      vi.spyOn(hueSlider, 'getBoundingClientRect').mockReturnValue({
        x: 0,
        y: 0,
        width: 360,
        height: 20,
        top: 0,
        left: 0,
        bottom: 20,
        right: 360,
        toJSON: () => {},
      });

      // Pointer down at x=180 -> Hue ~180° (Cyan)
      fireEvent.pointerDown(hueSlider, { clientX: 180, pointerId: 1 });
      expect(onChange).toHaveBeenCalled();
      fireEvent.pointerUp(hueSlider, { pointerId: 1 });
    });

    it('supports keyboard navigation via arrow keys on SV plane and Hue slider', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#808080" onChange={onChange} />);

      const svPlane = screen.getByTestId('color-chooser-sv-plane');
      // Arrow keys on SV plane
      fireEvent.keyDown(svPlane, { key: 'ArrowRight' });
      expect(onChange).toHaveBeenCalled();

      fireEvent.keyDown(svPlane, { key: 'ArrowUp', shiftKey: true });
      expect(onChange).toHaveBeenCalled();

      // Arrow keys on Hue spectrum
      const hueSlider = screen.getByTestId('color-chooser-hue-slider');
      fireEvent.keyDown(hueSlider, { key: 'ArrowRight' });
      expect(onChange).toHaveBeenCalled();

      // Arrow keys on Brightness control slider
      const brightnessSlider = screen.getByTestId('color-chooser-brightness-slider');
      fireEvent.keyDown(brightnessSlider, { key: 'ArrowLeft' });
      expect(onChange).toHaveBeenCalled();
    });

    it('supports pointer/touch interaction on the Brightness control slider', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#FF0000" onChange={onChange} />);

      const brightnessSlider = screen.getByTestId('color-chooser-brightness-slider');
      expect(brightnessSlider).toBeInTheDocument();

      vi.spyOn(brightnessSlider, 'getBoundingClientRect').mockReturnValue({
        x: 0,
        y: 0,
        width: 200,
        height: 20,
        top: 0,
        left: 0,
        bottom: 20,
        right: 200,
        toJSON: () => {},
      });

      // Pointer down at x=100 -> 50% brightness
      fireEvent.pointerDown(brightnessSlider, { clientX: 100, pointerId: 1 });
      expect(onChange).toHaveBeenCalled();

      fireEvent.pointerUp(brightnessSlider, { pointerId: 1 });
    });
  });

  describe('Unlabeled Hue-Derived Tonal Palette', () => {
    it('generates unlabeled swatches derived from the active hue', () => {
      const onChange = vi.fn();
      render(<ColorChooser initialColor="#829CB8" onChange={onChange} />);

      const paletteContainer = screen.getByTestId('color-chooser-hue-palette');
      expect(paletteContainer).toBeInTheDocument();

      const swatches = screen.getAllByTestId('color-chooser-hue-swatch');
      expect(swatches.length).toBeGreaterThanOrEqual(8);

      // Verify no preset names are rendered
      expect(paletteContainer).not.toHaveTextContent('Sepia');
      expect(paletteContainer).not.toHaveTextContent('Teal & Orange');

      // Clicking any swatch selects that color
      fireEvent.click(swatches[0]);
      expect(onChange).toHaveBeenCalled();
    });
  });

  describe('Recent Colors & Local Persistence', () => {
    it('persists selected colors to recent collection without duplicates', () => {
      const onConfirm = vi.fn();
      const { unmount } = render(
        <ColorChooser initialColor="#AABBCC" onConfirm={onConfirm} />
      );

      fireEvent.click(screen.getByTestId('color-chooser-confirm-btn'));

      // Check localStorage
      const stored = JSON.parse(localStorage.getItem('awwcam_recent_colors') || '[]');
      expect(stored).toContain('#AABBCC');

      unmount();

      // Re-mount should load from localStorage
      render(<ColorChooser initialColor="#112233" />);
      const recents = screen.getByTestId('color-chooser-recent-colors');
      expect(recents).toBeInTheDocument();

      const swatch = screen.getByLabelText('Recent color #AABBCC');
      expect(swatch).toBeInTheDocument();

      // Clicking recent color applies it
      fireEvent.click(swatch);
      const hexInput = screen.getByTestId('color-chooser-hex-input') as HTMLInputElement;
      expect(hexInput.value).toBe('AABBCC');

      // Removing recent color
      const removeBtn = screen.getByTestId('color-chooser-remove-recent-AABBCC');
      fireEvent.click(removeBtn);
      expect(screen.queryByLabelText('Recent color #AABBCC')).not.toBeInTheDocument();
    });
  });

  describe('Favorite Colors Management (Requirement 8)', () => {
    it('allows toggling current color as favorite and removing favorites', () => {
      render(<ColorChooser initialColor="#FF0000" />);

      const favBtn = screen.getByTestId('color-chooser-favorite-btn');
      expect(favBtn).toBeInTheDocument();

      // Click to add #FF0000 to favorites
      fireEvent.click(favBtn);
      expect(useColorTreatmentStore.getState().favoriteColors).toContain('#FF0000');

      // Favorites section displays the new favorite swatch
      const favSwatch = screen.getByLabelText('Favorite color #FF0000');
      expect(favSwatch).toBeInTheDocument();

      // Remove from favorites via remove 'x' button
      const removeBtn = screen.getByTestId('color-chooser-remove-favorite-FF0000');
      fireEvent.click(removeBtn);
      expect(useColorTreatmentStore.getState().favoriteColors).not.toContain('#FF0000');
    });
  });

  describe('Browser EyeDropper API Support', () => {
    it('hides the eyedropper button when EyeDropper API is unsupported', () => {
      render(<ColorChooser initialColor="#829CB8" />);
      expect(screen.queryByTestId('color-chooser-eyedropper-btn')).not.toBeInTheDocument();
    });

    it('shows and invokes EyeDropper API when supported by the browser', async () => {
      const mockOpen = vi.fn().mockResolvedValue({ sRGBHex: '#336699' });
      (window as unknown as { EyeDropper: unknown }).EyeDropper = class {
        open = mockOpen;
      };

      const onChange = vi.fn();
      render(<ColorChooser initialColor="#829CB8" onChange={onChange} />);

      const eyeDropperBtn = screen.getByTestId('color-chooser-eyedropper-btn');
      expect(eyeDropperBtn).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(eyeDropperBtn);
      });

      expect(mockOpen).toHaveBeenCalled();
      expect(onChange).toHaveBeenCalledWith('#336699', expect.any(Array));

      // Cleanup window mock
      delete (window as unknown as { EyeDropper?: unknown }).EyeDropper;
    });
  });

  describe('Confirm & Cancel Actions', () => {
    it('reverts color to initialColor on CANCEL', () => {
      const onChange = vi.fn();
      const onCancel = vi.fn();
      render(
        <ColorChooser
          initialColor="#829CB8"
          onChange={onChange}
          onCancel={onCancel}
        />
      );

      // Change color to red
      fireEvent.change(screen.getByTestId('color-chooser-hex-input'), {
        target: { value: 'FF0000' },
      });
      expect(onChange).toHaveBeenCalledWith('#FF0000', expect.any(Array));

      // Click Cancel
      fireEvent.click(screen.getByTestId('color-chooser-cancel-btn'));
      expect(onCancel).toHaveBeenCalledTimes(1);
      // Reverted to initial color
      expect(onChange).toHaveBeenLastCalledWith('#829CB8', expect.any(Array));
    });

    it('commits color on CONFIRM and adds to recent collection', () => {
      const onConfirm = vi.fn();
      render(
        <ColorChooser
          initialColor="#829CB8"
          onConfirm={onConfirm}
        />
      );

      fireEvent.click(screen.getByTestId('color-chooser-confirm-btn'));
      expect(onConfirm).toHaveBeenCalledWith('#829CB8', expect.any(Array));
    });

    it('clicking initial swatch chip reverts color back to initial', () => {
      const onChange = vi.fn();
      render(
        <ColorChooser
          initialColor="#123456"
          onChange={onChange}
        />
      );

      // Modify color
      fireEvent.change(screen.getByTestId('color-chooser-hex-input'), {
        target: { value: 'FFFFFF' },
      });

      // Click the initial color preview chip
      fireEvent.click(screen.getByTestId('color-chooser-initial-swatch'));
      expect(onChange).toHaveBeenLastCalledWith('#123456', expect.any(Array));
    });
  });

  describe('Responsive & Inline Modes', () => {
    it('renders inline without backdrop when inline={true}', () => {
      render(<ColorChooser inline={true} initialColor="#829CB8" />);
      expect(screen.queryByTestId('color-chooser-modal-backdrop')).not.toBeInTheDocument();
      expect(screen.getByTestId('color-chooser')).toBeInTheDocument();
    });

    it('renders mobile-friendly bottom sheet and grab handle when in modal mode', () => {
      render(<ColorChooser inline={false} initialColor="#829CB8" />);
      expect(screen.getByTestId('color-chooser-modal-backdrop')).toBeInTheDocument();
      expect(screen.getByTestId('color-chooser-modal')).toBeInTheDocument();
    });
  });
});
