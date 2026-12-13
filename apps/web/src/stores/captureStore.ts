import { create } from 'zustand';
import { AspectRatio, CaptureFlowState, TimerMode, OutputResolution, CustomDimensions } from '../types/capture';
import type { CaptureResult } from '../capture/capturePipeline';

export type FlashMode = 'off' | 'auto' | 'on';

export interface CropPosition {
  x: number;
  y: number;
}

export interface CaptureState {
  aspectRatio: AspectRatio;
  savedUserAspectRatio: AspectRatio;
  customDimensions: CustomDimensions;
  cropPosition: CropPosition;
  outputResolution: OutputResolution;
  isFormatLocked: boolean;
  timerMode: TimerMode;
  flashMode: FlashMode;
  flowState: CaptureFlowState;
  countdownRemaining: number;
  lastCapturedResult: CaptureResult | null;

  // Actions
  setAspectRatio: (aspectRatio: AspectRatio, manualLock?: boolean) => void;
  setCustomDimensions: (dimensions: CustomDimensions) => void;
  setCropPosition: (cropPosition: CropPosition) => void;
  resetCropPosition: () => void;
  setOutputResolution: (outputResolution: OutputResolution) => void;
  setFormatLocked: (isFormatLocked: boolean) => void;
  unlockFormat: () => void;
  lockAspectRatio: (aspectRatio: AspectRatio) => void;
  restoreAspectRatio: () => void;
  setTimerMode: (timerMode: TimerMode) => void;
  setFlashMode: (flashMode: FlashMode) => void;
  cycleFlashMode: () => void;
  setFlowState: (flowState: CaptureFlowState) => void;
  setCountdownRemaining: (remaining: number) => void;
  setLastCapturedResult: (result: CaptureResult | null) => void;
  resetFlow: () => void;
}

const initialState = {
  aspectRatio: '4:3' as AspectRatio,
  savedUserAspectRatio: '4:3' as AspectRatio,
  customDimensions: { width: 1920, height: 1080 } as CustomDimensions,
  cropPosition: { x: 0.5, y: 0.5 } as CropPosition,
  outputResolution: 'maximum' as OutputResolution,
  isFormatLocked: false,
  timerMode: 0 as TimerMode,
  flashMode: 'auto' as FlashMode,
  flowState: 'idle' as CaptureFlowState,
  countdownRemaining: 0,
  lastCapturedResult: null as CaptureResult | null,
};

export const useCaptureStore = create<CaptureState>((set) => ({
  ...initialState,

  setAspectRatio: (aspectRatio, manualLock = true) =>
    set({
      aspectRatio,
      savedUserAspectRatio: aspectRatio === '3:7' || aspectRatio === '9:21' ? undefined : aspectRatio,
      isFormatLocked: manualLock ? true : false,
    }),

  setCustomDimensions: (customDimensions) =>
    set({
      customDimensions,
      aspectRatio: 'custom',
      isFormatLocked: true,
    }),

  setCropPosition: (cropPosition) => set({ cropPosition }),
  resetCropPosition: () => set({ cropPosition: { x: 0.5, y: 0.5 } }),

  setOutputResolution: (outputResolution) => set({ outputResolution }),

  setFormatLocked: (isFormatLocked) => set({ isFormatLocked }),

  unlockFormat: () => set({ isFormatLocked: false }),

  lockAspectRatio: (aspectRatio) =>
    set((state) => ({
      savedUserAspectRatio:
        state.aspectRatio === '3:7' || state.aspectRatio === '9:21'
          ? state.savedUserAspectRatio
          : state.aspectRatio,
      aspectRatio,
    })),

  restoreAspectRatio: () =>
    set((state) => ({
      aspectRatio: state.savedUserAspectRatio || '4:3',
    })),

  setTimerMode: (timerMode) => set({ timerMode }),
  setFlashMode: (flashMode) => set({ flashMode }),
  cycleFlashMode: () =>
    set((state) => ({
      flashMode: state.flashMode === 'auto' ? 'on' : state.flashMode === 'on' ? 'off' : 'auto',
    })),
  setFlowState: (flowState) => set({ flowState }),
  setCountdownRemaining: (countdownRemaining) => set({ countdownRemaining }),
  setLastCapturedResult: (lastCapturedResult) => set({ lastCapturedResult }),
  resetFlow: () =>
    set({
      flowState: 'idle',
      countdownRemaining: 0,
    }),
}));
