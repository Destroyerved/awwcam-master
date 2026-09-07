import { create } from 'zustand';
import { AspectRatio, CaptureFlowState, TimerMode } from '../types/capture';

export interface CaptureState {
  aspectRatio: AspectRatio;
  timerMode: TimerMode;
  flowState: CaptureFlowState;
  countdownRemaining: number;

  // Actions
  setAspectRatio: (aspectRatio: AspectRatio) => void;
  setTimerMode: (timerMode: TimerMode) => void;
  setFlowState: (flowState: CaptureFlowState) => void;
  setCountdownRemaining: (remaining: number) => void;
  resetFlow: () => void;
}

const initialState = {
  aspectRatio: '4:3' as AspectRatio,
  timerMode: 0 as TimerMode,
  flowState: 'idle' as CaptureFlowState,
  countdownRemaining: 0,
};

export const useCaptureStore = create<CaptureState>((set) => ({
  ...initialState,

  setAspectRatio: (aspectRatio) => set({ aspectRatio }),
  setTimerMode: (timerMode) => set({ timerMode }),
  setFlowState: (flowState) => set({ flowState }),
  setCountdownRemaining: (countdownRemaining) => set({ countdownRemaining }),
  resetFlow: () =>
    set({
      flowState: 'idle',
      countdownRemaining: 0,
    }),
}));
