// Web Audio API Synthesizer for mechanical camera shutter sound and countdown pips
// Zero external asset dependencies, zero network latency, operates completely offline.

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      try {
        audioCtx = new AudioContextClass();
      } catch {
        audioCtx = null;
      }
    }
  }
  return audioCtx;
}

/**
 * Resumes audio context on user gesture to adhere to browser autoplay policy.
 */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {
      // Ignore autoplay unlock failures
    });
  }
}

/**
 * Plays a subtle mechanical dual-click shutter sound (curtain open + curtain close).
 */
export function playShutterSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const t = ctx.currentTime;

    // --- Transient 1: Shutter Curtain Opening (t + 0.000) ---
    const bufferSize = Math.floor(ctx.sampleRate * 0.015); // 15ms noise
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(3200, t);
    noiseFilter.Q.setValueAtTime(3, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.25, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.015);

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noiseSource.start(t);

    // --- Transient 2: Curtain Closing / Mirror Snap (t + 0.035) ---
    const t2 = t + 0.035;
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t2);
    osc.frequency.exponentialRampToValueAtTime(80, t2 + 0.025);

    oscGain.gain.setValueAtTime(0.35, t2);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t2 + 0.025);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);

    osc.start(t2);
    osc.stop(t2 + 0.03);
  } catch {
    // Graceful fallback if Web Audio fails
  }
}

/**
 * Plays a subtle countdown pip.
 * @param isFinalSecond Whether this is the 1-second mark before capture
 */
export function playCountdownPip(isFinalSecond: boolean): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const freq = isFinalSecond ? 880 : 440;
    const duration = isFinalSecond ? 0.08 : 0.04;
    const vol = isFinalSecond ? 0.25 : 0.12;

    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    osc.stop(t + duration);
  } catch {
    // Graceful fallback
  }
}
