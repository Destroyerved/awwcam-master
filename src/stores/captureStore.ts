import { create } from 'zustand';
import { AspectRatio, CaptureFlowState, TimerMode } from '../types/capture';
import type { CaptureResult } from '../capture/capturePipeline';

export type FlashMode = 'off' | 'auto' | 'on';

export interface CaptureState {
  aspectRatio: AspectRatio;
  savedUserAspectRatio: AspectRatio;
  timerMode: TimerMode;
  flashMode: FlashMode;
  flowState: CaptureFlowState;
  countdownRemaining: number;
  lastCapturedResult: CaptureResult | null;

  // Actions
  setAspectRatio: (aspectRatio: AspectRatio) => void;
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
  timerMode: 0 as TimerMode,
  flashMode: 'auto' as FlashMode,
  flowState: 'idle' as CaptureFlowState,
  countdownRemaining: 0,
  lastCapturedResult: null as CaptureResult | null,
};

export const useCaptureStore = create<CaptureState>((set) => ({
  ...initialState,

  setAspectRatio: (aspectRatio) =>
    set({
      aspectRatio,
      savedUserAspectRatio: aspectRatio === '3:7' || aspectRatio === '9:21' ? undefined : aspectRatio,
    }),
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
