import { musicPlayer } from './musicPlayer';

class SoundEffectsEngine {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;

  constructor() {
    try {
      const saved = localStorage.getItem('pasta_ruleti_sound');
      if (saved !== null) {
        this.enabled = saved === 'true';
      }
    } catch {
      this.enabled = true;
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    musicPlayer.setEnabled(next);
    try {
      localStorage.setItem('pasta_ruleti_sound', String(next));
    } catch {
      // ignore storage errors
    }
    if (next) {
      this.playToggleOn();
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume: number = 0.14,
    delay: number = 0,
  ): void {
    if (!this.enabled) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(
    duration: number,
    filterFreqStart: number,
    filterFreqEnd: number,
    filterType: BiquadFilterType,
    volume: number,
    delay: number = 0,
  ): void {
    if (!this.enabled) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreqEnd), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playClick(): void {
    this.playTone(540, 320, 0.075, 'triangle', 0.16);
  }

  public playToggleOn(): void {
    this.playTone(523.25, 783.99, 0.11, 'sine', 0.13);
  }

  public playSuccess(): void {
    this.playTone(523.25, 523.25, 0.11, 'triangle', 0.13, 0);
    this.playTone(659.25, 659.25, 0.11, 'triangle', 0.13, 0.07);
    this.playTone(783.99, 1046.5, 0.18, 'sine', 0.14, 0.14);
  }

  public playWarning(): void {
    this.playTone(240, 180, 0.11, 'triangle', 0.14, 0);
    this.playTone(195, 145, 0.14, 'triangle', 0.13, 0.09);
  }

  public playModalOpen(): void {
    this.playTone(440, 660, 0.12, 'sine', 0.11);
  }

  public playModalClose(): void {
    this.playTone(580, 390, 0.1, 'sine', 0.1);
  }

  // Soft crisp bite sound
  public playBite(): void {
    this.playNoiseBurst(0.09, 1800, 420, 'bandpass', 0.16, 0);
    this.playTone(320, 190, 0.09, 'triangle', 0.13, 0.01);
    this.playTone(587.33, 880, 0.12, 'sine', 0.11, 0.07);
  }

  // Soft sniff sound
  public playSniff(): void {
    this.playNoiseBurst(0.16, 650, 2200, 'bandpass', 0.12, 0);
    this.playNoiseBurst(0.14, 800, 2500, 'bandpass', 0.1, 0.14);
  }

  // Subtle chat message pop
  public playChatPop(): void {
    this.playTone(680, 920, 0.065, 'sine', 0.09, 0);
  }

  // Bright trade bell chime
  public playTradeBell(): void {
    this.playTone(1046.5, 1046.5, 0.34, 'sine', 0.13, 0);
    this.playTone(1567.98, 1567.98, 0.28, 'sine', 0.09, 0.03);
  }

  // Punchy cake bomb explosion BOOM
  public playExplosion(): void {
    this.playNoiseBurst(0.55, 950, 90, 'lowpass', 0.32, 0);
    this.playTone(135, 32, 0.48, 'sawtooth', 0.24, 0);
    this.playTone(90, 28, 0.56, 'sine', 0.28, 0);
  }

  // Countdown tick-tock (last 3 seconds)
  public playTick(urgent: boolean = false): void {
    this.playTone(urgent ? 980 : 740, urgent ? 760 : 580, 0.065, 'triangle', urgent ? 0.15 : 0.11, 0);
  }

  // End of round chord
  public playRoundEnd(): void {
    this.playTone(392, 392, 0.24, 'triangle', 0.12, 0);
    this.playTone(493.88, 493.88, 0.24, 'triangle', 0.12, 0.08);
    this.playTone(587.33, 587.33, 0.34, 'sine', 0.13, 0.16);
  }

  // Final victory fanfare
  public playVictory(): void {
    this.playTone(523.25, 523.25, 0.16, 'triangle', 0.14, 0);
    this.playTone(659.25, 659.25, 0.16, 'triangle', 0.14, 0.12);
    this.playTone(783.99, 783.99, 0.18, 'triangle', 0.14, 0.24);
    this.playTone(1046.5, 1046.5, 0.52, 'sine', 0.16, 0.36);
    this.playTone(783.99, 783.99, 0.48, 'sine', 0.1, 0.36);
  }
}

export const soundFX = new SoundEffectsEngine();
