import { create } from 'zustand';
import { AspectRatio, CaptureFlowState, TimerMode } from '../types/capture';
import type { CaptureResult } from '../capture/capturePipeline';

export interface CaptureState {
  aspectRatio: AspectRatio;
  timerMode: TimerMode;
  flowState: CaptureFlowState;
  countdownRemaining: number;
  lastCapturedResult: CaptureResult | null;

  // Actions
  setAspectRatio: (aspectRatio: AspectRatio) => void;
  setTimerMode: (timerMode: TimerMode) => void;
  setFlowState: (flowState: CaptureFlowState) => void;
  setCountdownRemaining: (remaining: number) => void;
  setLastCapturedResult: (result: CaptureResult | null) => void;
  resetFlow: () => void;
}

const initialState = {
  aspectRatio: '4:3' as AspectRatio,
  timerMode: 0 as TimerMode,
  flowState: 'idle' as CaptureFlowState,
  countdownRemaining: 0,
  lastCapturedResult: null as CaptureResult | null,
};

export const useCaptureStore = create<CaptureState>((set) => ({
  ...initialState,

  setAspectRatio: (aspectRatio) => set({ aspectRatio }),
  setTimerMode: (timerMode) => set({ timerMode }),
  setFlowState: (flowState) => set({ flowState }),
  setCountdownRemaining: (countdownRemaining) => set({ countdownRemaining }),
  setLastCapturedResult: (lastCapturedResult) => set({ lastCapturedResult }),
  resetFlow: () =>
    set({
      flowState: 'idle',
      countdownRemaining: 0,
    }),
}));
