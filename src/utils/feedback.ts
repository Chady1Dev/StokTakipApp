type BeepKind = 'success' | 'warning' | 'error';
type VibrateKind = 'short' | 'double' | 'error';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as Window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = window.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'sine'
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.01);
}

/**
 * Barkod okutma veya işlem durumuna göre kısa Web Audio API ses geri bildirimi üretir.
 */
export function playScanBeep(kind: BeepKind): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) {
      return;
    }

    if (kind === 'success') {
      scheduleTone(ctx, 880, 0, 0.08, 0.14, 'sine');
      scheduleTone(ctx, 1174.66, 0.085, 0.11, 0.16, 'sine');
      return;
    }

    if (kind === 'warning') {
      scheduleTone(ctx, 540, 0, 0.09, 0.14, 'triangle');
      scheduleTone(ctx, 540, 0.12, 0.09, 0.14, 'triangle');
      return;
    }

    scheduleTone(ctx, 220, 0, 0.18, 0.16, 'sawtooth');
  } catch {
    // Ses bağlamı engellenmiş veya desteklenmiyor olabilir.
  }
}

/**
 * Mobil cihazlarda dokunsal titreşim geri bildirimi tetikler.
 */
export function vibrateFeedback(kind: VibrateKind): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }

    if (kind === 'short') {
      navigator.vibrate(40);
      return;
    }

    if (kind === 'double') {
      navigator.vibrate([45, 50, 45]);
      return;
    }

    navigator.vibrate([90, 50, 90, 50, 120]);
  } catch {
    // Titreşim API'si kullanılamıyor olabilir.
  }
}
