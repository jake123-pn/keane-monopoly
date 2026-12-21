let audioCtx: AudioContext | null = null;
let muted = false;

function getContext(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setMuted(value: boolean): void {
  muted = value;
}

export function isMuted(): boolean {
  return muted;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.08,
  delay = 0
): void {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playDiceRoll(): void {
  // Subtle cup-shake rattle before the first physics bounce hits
  for (let i = 0; i < 3; i++) {
    playTone(380 + Math.random() * 180, 0.032, 'triangle', 0.022, i * 0.04);
  }
}

export function playDieBounce(intensity = 0.7, isDieHit = false): void {
  const ctx = getContext();
  if (!ctx) return;
  const clamped = Math.max(0.12, Math.min(1, intensity));
  const now = ctx.currentTime;

  // Short filtered noise burst for physical ivory impact
  const sampleCount = Math.floor(ctx.sampleRate * 0.035);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    const env = Math.pow(1 - i / sampleCount, 2.4);
    data[i] = (Math.random() * 2 - 1) * env;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(
    isDieHit ? 2100 + Math.random() * 600 : 720 + Math.random() * 280,
    now
  );
  filter.Q.setValueAtTime(isDieHit ? 4.2 : 2.1, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(
    (isDieHit ? 0.14 : 0.11) * clamped,
    now + 0.003
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);

  // Subtle resonant body click
  playTone(
    isDieHit ? 1480 + Math.random() * 260 : 280 + Math.random() * 110,
    isDieHit ? 0.025 : 0.038,
    'triangle',
    (isDieHit ? 0.032 : 0.04) * clamped
  );
}

export function playStepHop(): void {
  playTone(320 + Math.random() * 50, 0.055, 'sine', 0.045);
}

export function playCashIn(): void {
  playTone(587.33, 0.14, 'triangle', 0.08, 0);
  playTone(880, 0.22, 'triangle', 0.08, 0.08);
}

export function playCashOut(): void {
  playTone(330, 0.12, 'triangle', 0.06, 0);
  playTone(246.94, 0.18, 'triangle', 0.055, 0.07);
}

export function playPropertyBuy(): void {
  playTone(440, 0.1, 'triangle', 0.07, 0);
  playTone(554.37, 0.1, 'triangle', 0.07, 0.06);
  playTone(659.25, 0.18, 'triangle', 0.07, 0.12);
}

export function playCardFlip(): void {
  playTone(480, 0.06, 'sine', 0.05, 0);
  playTone(640, 0.08, 'sine', 0.04, 0.045);
}

export function playJailClang(): void {
  playTone(196, 0.22, 'sawtooth', 0.045, 0);
  playTone(146.83, 0.28, 'sawtooth', 0.04, 0.1);
}

export function playVictoryFanfare(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => {
    playTone(n, 0.28, 'triangle', 0.09, i * 0.11);
  });
}
