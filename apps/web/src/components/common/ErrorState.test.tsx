import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorState } from './ErrorState';
import { ErrorStateVariant } from '../../types/camera';

describe('ErrorState Component', () => {
  const onActionMock = vi.fn();

  const testCases: { variant: ErrorStateVariant; expectedTitle: string; expectedButton?: string }[] = [
    { variant: 'denied', expectedTitle: 'Let Awwcam use your camera', expectedButton: 'Try again' },
    { variant: 'pending', expectedTitle: 'Let Awwcam use your camera', expectedButton: 'Turn on the camera' },
    { variant: 'no-camera', expectedTitle: 'No camera found', expectedButton: 'Look again' },
    { variant: 'unavailable', expectedTitle: 'Another app is using the camera', expectedButton: 'Reconnect camera' },
    { variant: 'unsupported', expectedTitle: 'This browser can’t use the camera', expectedButton: 'Try again' },
    { variant: 'switch-failure', expectedTitle: 'Couldn’t switch camera', expectedButton: 'Use the main camera' },
    { variant: 'error', expectedTitle: 'The camera stopped working', expectedButton: 'Try again' },
  ];

  testCases.forEach(({ variant, expectedTitle, expectedButton }) => {
    it(`renders human-worded message for variant: ${variant}`, () => {
      render(<ErrorState variant={variant} onAction={onActionMock} />);

      expect(screen.getByText(expectedTitle)).toBeInTheDocument();

      if (expectedButton) {
        const actionBtn = screen.getByRole('button', { name: new RegExp(expectedButton, 'i') });
        expect(actionBtn).toBeInTheDocument();
        fireEvent.click(actionBtn);
        expect(onActionMock).toHaveBeenCalled();
      }
    });
  });

  it('renders custom message override when provided', () => {
    render(
      <ErrorState
        variant="error"
        customMessage="Hardware connection timed out."
        onAction={onActionMock}
      />
    );

    expect(screen.getByText('Hardware connection timed out.')).toBeInTheDocument();
  });
});
