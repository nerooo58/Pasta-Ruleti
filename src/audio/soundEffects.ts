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
}

export const soundFX = new SoundEffectsEngine();
