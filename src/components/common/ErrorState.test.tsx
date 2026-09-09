import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorState } from './ErrorState';
import { ErrorStateVariant } from '../../types/camera';

describe('ErrorState Component', () => {
  const onActionMock = vi.fn();

  const testCases: { variant: ErrorStateVariant; expectedTitle: string; expectedButton?: string }[] = [
    { variant: 'denied', expectedTitle: 'CAMERA PERMISSION NEEDED', expectedButton: 'TRY AGAIN' },
    { variant: 'pending', expectedTitle: 'CAMERA ACCESS NEEDED', expectedButton: 'ENABLE CAMERA' },
    { variant: 'no-camera', expectedTitle: 'NO CAMERA DETECTED', expectedButton: 'RESCAN SENSORS' },
    { variant: 'unavailable', expectedTitle: 'CAMERA CURRENTLY IN USE', expectedButton: 'RECONNECT CAMERA' },
    { variant: 'unsupported', expectedTitle: 'CAMERA NOT SUPPORTED', expectedButton: 'RETRY CONNECTION' },
    { variant: 'switch-failure', expectedTitle: 'UNABLE TO SWITCH CAMERA', expectedButton: 'REVERT TO DEFAULT CAMERA' },
    { variant: 'error', expectedTitle: 'CAMERA ENCOUNTERED AN ISSUE', expectedButton: 'TRY AGAIN' },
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
