import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthSyncModal } from './AuthSyncModal';
import { sharedApiClient } from '../../services/api/apiClient';
import { syncEngine } from '../../services/api/syncEngine';
import { getDB, closeDB } from '../../storage/db';

describe('AuthSyncModal & Authenticated Sync Integration', () => {
  beforeEach(async () => {
    vi.stubEnv('VITE_API_URL', 'https://sync.example.com');
    sharedApiClient.getTokenStorage().clearTokens();
    const db = await getDB();
    await db.clear('preferences');
  });

  afterEach(async () => {
    sharedApiClient.getTokenStorage().clearTokens();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await closeDB();
  });

  it('renders optional sign-in modal when open and signs in via sharedApiClient', async () => {
    const loginSpy = vi.spyOn(sharedApiClient, 'login').mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        user: {
          id: 'user-1',
          email: 'darkroom@awwcam.app',
          displayName: 'Film Shooters',
          storageQuotaBytes: 100_000_000,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        tokens: {
          accessToken: 'jwt-access',
          refreshToken: 'jwt-refresh',
          expiresIn: 900,
        },
      },
    } as any);

    vi.spyOn(sharedApiClient, 'getMe').mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 'user-1',
        email: 'darkroom@awwcam.app',
        displayName: 'Film Shooters',
        storageQuotaBytes: 100_000_000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    });
    vi.spyOn(sharedApiClient, 'getStorageQuota').mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        photoCount: 4,
        maxPhotos: 500,
        usedBytes: 4096,
        maxStorageBytes: 100_000_000,
        remainingBytes: 99_995_904,
      },
    });
    vi.spyOn(sharedApiClient, 'listDevices').mockResolvedValue({
      ok: true,
      status: 200,
      data: [],
    });
    vi.spyOn(syncEngine, 'syncNow').mockResolvedValue({
      isOnline: true,
      isSyncing: false,
      pendingUploads: 0,
      pendingDeletes: 0,
      failedUploads: 0,
    });

    render(<AuthSyncModal isOpen={true} onClose={() => {}} />);

    fireEvent.change(screen.getByTestId('auth-email-input'), {
      target: { value: 'darkroom@awwcam.app' },
    });
    fireEvent.change(screen.getByTestId('auth-password-input'), {
      target: { value: 'supersecret123' },
    });
    fireEvent.click(screen.getByTestId('auth-submit-btn'));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('enforces 10-character minimum password on registration matching RegisterRequestSchema', async () => {
    const registerSpy = vi.spyOn(sharedApiClient, 'register').mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: {
        user: {
          id: 'user-2',
          email: 'new@awwcam.app',
          displayName: 'New User',
          storageQuotaBytes: 100_000_000,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        tokens: {
          accessToken: 'jwt-access',
          refreshToken: 'jwt-refresh',
          expiresIn: 900,
        },
      },
    } as any);
    vi.spyOn(syncEngine, 'syncNow').mockResolvedValue({
      isOnline: true,
      isSyncing: false,
      pendingUploads: 0,
      pendingDeletes: 0,
      failedUploads: 0,
    });

    render(<AuthSyncModal isOpen={true} onClose={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    const pwInput = screen.getByTestId('auth-password-input');
    expect(pwInput).toHaveAttribute('minlength', '10');
    expect(screen.getByTestId('auth-password-hint')).toHaveTextContent('At least 10 characters');

    fireEvent.change(screen.getByTestId('auth-email-input'), {
      target: { value: 'new@awwcam.app' },
    });
    // 9 characters should be blocked client-side before calling register()
    fireEvent.change(pwInput, { target: { value: '123456789' } });
    fireEvent.submit(pwInput.closest('form')!);

    expect(registerSpy).not.toHaveBeenCalled();
    // The hint below the field, and the error message
    expect(screen.getAllByText(/at least 10 characters/i)).toHaveLength(2);

    // 10 characters succeeds
    fireEvent.change(pwInput, { target: { value: '1234567890' } });
    fireEvent.submit(pwInput.closest('form')!);

    await waitFor(() => {
      expect(registerSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('uses sharedApiClient.syncDelta in pullDeltaSync when authenticated', async () => {
    sharedApiClient.getTokenStorage().setTokens({
      accessToken: 'jwt-access',
      refreshToken: 'jwt-refresh',
    });

    const deltaSpy = vi.spyOn(sharedApiClient, 'syncDelta').mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        nextCursor: 42,
        photos: [],
        deletedPhotoIds: [],
        albums: [],
        deletedAlbumIds: [],
        appliedMutations: [],
        conflicts: [],
      },
    });

    const res = await syncEngine.pullDeltaSync();
    expect(deltaSpy).toHaveBeenCalledTimes(1);
    expect(res?.nextCursor).toBe(42);
  });
});
