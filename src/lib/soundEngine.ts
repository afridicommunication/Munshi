/**
 * Apple-inspired Acoustic & Visual Micro-Feedback Engine (Web Audio API).
 * Zero external audio assets required; synthesizes warm, subtle glass/tactile chimes
 * with low-pass filtering and exponential envelopes.
 */

export type SoundEffectType =
  | 'tap'
  | 'add'
  | 'remove'
  | 'checkout'
  | 'success'
  | 'warning'
  | 'error'
  | 'print';

const SOUND_PREF_KEY = 'munshi_apple_sound_fx_enabled_v1';

let sharedAudioCtx: AudioContext | null = null;
let lastSoundAtMs = 0;

export function isSoundEffectsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(SOUND_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setSoundEffectsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOUND_PREF_KEY, String(enabled));
  } catch {
    // Ignore storage error
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }

  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleNote(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType = 'sine',
  endFreq?: number
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2400, now);

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.01);
}

/**
 * Plays an Apple-like subtle harmonic UI cue.
 * Throttled to prevent audio overlap during rapid barcode scanning.
 */
export function playAppleSound(effect: SoundEffectType): void {
  if (!isSoundEffectsEnabled()) return;
  const nowMs = Date.now();
  if (nowMs - lastSoundAtMs < 35) return;
  lastSoundAtMs = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (effect) {
      case 'tap':
        // Soft iOS keyboard/tactile pop
        scheduleNote(ctx, 520, 0, 0.045, 0.03, 'sine', 380);
        break;

      case 'add':
        // Crisp upward dual-note glass pop when adding product/IMEI to cart
        scheduleNote(ctx, 587.33, 0, 0.075, 0.045, 'sine', 659.25); // D5 -> E5
        scheduleNote(ctx, 880, 0.045, 0.11, 0.05, 'sine', 987.77); // A5 -> B5
        break;

      case 'remove':
        // Gentle downward wood-tap when removing an item
        scheduleNote(ctx, 480, 0, 0.07, 0.035, 'sine', 310);
        break;

      case 'checkout':
        // Apple Pay inspired warm major triad shimmer (C5 -> E5 -> G5 -> C6)
        scheduleNote(ctx, 523.25, 0, 0.14, 0.05, 'sine');
        scheduleNote(ctx, 659.25, 0.055, 0.16, 0.055, 'sine');
        scheduleNote(ctx, 783.99, 0.11, 0.18, 0.06, 'sine');
        scheduleNote(ctx, 1046.5, 0.17, 0.28, 0.065, 'triangle');
        break;

      case 'print':
        // Crisp two-tone confirmation chime before thermal print
        scheduleNote(ctx, 740, 0, 0.08, 0.04, 'sine');
        scheduleNote(ctx, 1108.73, 0.065, 0.16, 0.05, 'sine');
        break;

      case 'success':
        // Smooth two-note ascending chime (F5 -> C6)
        scheduleNote(ctx, 698.46, 0, 0.11, 0.042, 'sine');
        scheduleNote(ctx, 1046.5, 0.07, 0.2, 0.05, 'sine');
        break;

      case 'warning':
        // Gentle double amber pulse (G4 -> E4)
        scheduleNote(ctx, 440, 0, 0.09, 0.04, 'triangle');
        scheduleNote(ctx, 349.23, 0.085, 0.14, 0.04, 'triangle');
        break;

      case 'error':
        // Subtle macOS Funk/Basso low double-thud
        scheduleNote(ctx, 240, 0, 0.09, 0.05, 'triangle', 180);
        scheduleNote(ctx, 195, 0.085, 0.15, 0.055, 'triangle', 145);
        break;
    }
  } catch {
    // Never throw if browser autoplay policy blocks Web Audio before first interaction
  }
}
