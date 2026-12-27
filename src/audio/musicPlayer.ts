export type MusicTrack = 'none' | 'menu' | 'game';

interface StepNote {
  midi: number;
  dur: number;
  vel: number;
  type: OscillatorType;
  cutoff?: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Lightweight procedural Web Audio background music engine.
 * - Zero external MP3 files (instant offline playback in Android APK, ~0 MB RAM)
 * - Two distinct tracks:
 *     * 'menu': sweet, slow, cozy patisserie music-box waltz (76 BPM, F major)
 *     * 'game': competitive, playful-tense upbeat party loop (124 BPM, D minor)
 * - Smoothly crossfades, respects soundFX mute toggle, and pauses when hidden.
 */
class MusicPlayerEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private currentTrack: MusicTrack = 'none';
  private enabled: boolean = true;
  private unlocked: boolean = false;
  private schedulerId: number | null = null;
  private nextStepTime: number = 0;
  private stepIndex: number = 0;
  private visibilityBound: boolean = false;

  // --- Sweet, slow Menu track (76 BPM, 8th-note steps, 64 steps = 8 bars of 4/4) ---
  // Progression: Fmaj7 | Dm7 | Bbmaj7 | C7 | Am7 | Dm7 | Gm7 | C7
  private readonly menuChords: number[][] = [
    [53, 57, 60, 64], // Fmaj7
    [50, 53, 57, 60], // Dm7
    [46, 50, 53, 57], // Bbmaj7
    [48, 52, 55, 58], // C7
    [57, 60, 64, 67], // Am7 (warm mid lift)
    [50, 53, 57, 60], // Dm7
    [55, 58, 62, 65], // Gm7
    [48, 52, 55, 58], // C7
  ];

  private readonly menuMelody: (number | null)[] = [
    // Bar 1 (Fmaj7)
    72, null, 76, null, 74, null, 72, null,
    // Bar 2 (Dm7)
    69, null, 72, null, 69, null, 65, null,
    // Bar 3 (Bbmaj7)
    70, null, 74, null, 72, null, 69, null,
    // Bar 4 (C7)
    67, null, null, 72, 70, null, 67, null,
    // Bar 5 (Am7)
    72, null, 76, null, 79, null, 76, null,
    // Bar 6 (Dm7)
    74, null, 72, null, 69, null, 72, null,
    // Bar 7 (Gm7)
    70, null, 67, null, 69, null, 70, null,
    // Bar 8 (C7)
    72, null, 67, null, 64, null, null, null,
  ];

  // --- Competitive, upbeat Game track (124 BPM, 8th-note steps, 64 steps = 8 bars) ---
  // Progression: Dm | Dm | Bb | C | Dm | Gm | Bb | A7
  private readonly gameBass: number[] = [
    38, 38, 45, 38, 41, 38, 43, 38, // Dm
    38, 38, 45, 38, 41, 45, 43, 41, // Dm
    34, 34, 41, 34, 38, 34, 41, 34, // Bb
    36, 36, 43, 36, 40, 36, 43, 40, // C
    38, 38, 45, 38, 41, 38, 43, 38, // Dm
    43, 43, 50, 43, 46, 43, 50, 46, // Gm
    34, 34, 41, 34, 38, 41, 43, 41, // Bb
    33, 33, 40, 37, 45, 40, 37, 33, // A7 tension turnaround
  ];

  private readonly gameLead: (number | null)[] = [
    // Bar 1 (Dm)
    62, null, 65, 69, null, 67, 65, 64,
    // Bar 2 (Dm)
    62, null, 69, null, 74, null, 72, 69,
    // Bar 3 (Bb)
    70, null, 65, 70, null, 69, 65, 62,
    // Bar 4 (C)
    67, null, 64, 67, 72, null, 70, 67,
    // Bar 5 (Dm)
    69, null, 72, 74, null, 72, 69, 65,
    // Bar 6 (Gm)
    67, null, 70, 74, null, 70, 67, 65,
    // Bar 7 (Bb)
    69, 70, 74, null, 72, null, 70, 69,
    // Bar 8 (A7)
    69, null, 64, 69, 73, null, 76, null,
  ];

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

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended' && this.unlocked) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (this.enabled && this.currentTrack !== 'none' && !document.hidden) {
      this.fadeMasterTo(this.getTargetGain(this.currentTrack), 0.45);
      this.startScheduler();
    }
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (!next) {
      this.fadeMasterTo(0.0001, 0.2);
      this.stopScheduler();
    } else if (this.unlocked && this.currentTrack !== 'none' && !document.hidden) {
      const ctx = this.ensureContext();
      if (ctx) {
        this.fadeMasterTo(this.getTargetGain(this.currentTrack), 0.35);
        this.startScheduler();
      }
    }
  }

  public setTrack(track: MusicTrack): void {
    if (!this.visibilityBound && typeof document !== 'undefined') {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.stopScheduler();
          if (this.masterGain && this.ctx) {
            this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
          }
        } else if (this.enabled && this.unlocked && this.currentTrack !== 'none') {
          this.ensureContext();
          this.fadeMasterTo(this.getTargetGain(this.currentTrack), 0.3);
          this.startScheduler();
        }
      });
    }

    if (this.currentTrack === track) return;
    this.currentTrack = track;
    this.stepIndex = 0;

    if (track === 'none') {
      this.fadeMasterTo(0.0001, 0.25);
      this.stopScheduler();
      return;
    }

    if (!this.enabled || !this.unlocked || (typeof document !== 'undefined' && document.hidden)) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.nextStepTime = ctx.currentTime + 0.06;
    this.fadeMasterTo(this.getTargetGain(track), 0.45);
    this.startScheduler();
  }

  private getTargetGain(track: MusicTrack): number {
    if (track === 'menu') return 0.24;
    if (track === 'game') return 0.19;
    return 0.0001;
  }

  private fadeMasterTo(target: number, durationSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(Math.max(0.0001, target), now, durationSec * 0.35);
  }

  private startScheduler(): void {
    if (this.schedulerId !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.nextStepTime < ctx.currentTime) {
      this.nextStepTime = ctx.currentTime + 0.05;
    }
    this.schedulerId = window.setInterval(() => this.scheduleAhead(), 110);
    this.scheduleAhead();
  }

  private stopScheduler(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private scheduleAhead(): void {
    if (
      !this.enabled ||
      !this.unlocked ||
      !this.ctx ||
      !this.masterGain ||
      this.currentTrack === 'none' ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }
    if (this.ctx.state !== 'running') return;

    const lookahead = 0.26;
    const stepDur = this.currentTrack === 'menu' ? 60 / 76 / 2 : 60 / 124 / 2;

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      if (this.currentTrack === 'menu') {
        this.playMenuStep(this.stepIndex, this.nextStepTime, stepDur);
      } else {
        this.playGameStep(this.stepIndex, this.nextStepTime, stepDur);
      }
      this.nextStepTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  private playNote(time: number, note: StepNote): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = note.type;
    osc.frequency.setValueAtTime(midiToFreq(note.midi), time);

    let dest: AudioNode = gain;
    if (note.cutoff) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(note.cutoff, time);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(note.vel, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + note.dur);
    dest.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + note.dur + 0.03);
  }

  private playSoftPerc(time: number, kind: 'kick' | 'hat'): void {
    if (!this.ctx || !this.masterGain) return;
    if (kind === 'kick') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.26, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.15);
      return;
    }

    // Short filtered tick / brush hi-hat using tiny oscillator burst (zero buffer alloc!)
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(4200 + (this.stepIndex % 3) * 650, time);
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(3400, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.032, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.045);
  }

  private playMenuStep(step: number, time: number, stepDur: number): void {
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = this.menuChords[bar];

    // Warm sustained Rhodes pad chord on beat 1 of each bar
    if (beatInBar === 0) {
      chord.forEach((m, idx) => {
        this.playNote(time + idx * 0.02, {
          midi: m,
          dur: stepDur * 7.6,
          vel: 0.055,
          type: 'sine',
          cutoff: 950,
        });
      });
    }

    // Gentle arpeggiated music-box harp accompaniment
    if (beatInBar % 2 === 0) {
      const arpNote = chord[(beatInBar / 2) % chord.length] + 12;
      this.playNote(time, {
        midi: arpNote,
        dur: stepDur * 2.2,
        vel: 0.045,
        type: 'triangle',
        cutoff: 1650,
      });
    }

    // Sweet slow melody line
    const mel = this.menuMelody[step];
    if (mel !== null) {
      this.playNote(time, {
        midi: mel,
        dur: stepDur * 2.9,
        vel: 0.14,
        type: 'sine',
      });
      // Delicate celesta overtone
      this.playNote(time, {
        midi: mel + 12,
        dur: stepDur * 1.4,
        vel: 0.028,
        type: 'triangle',
        cutoff: 2600,
      });
    }
  }

  private playGameStep(step: number, time: number, stepDur: number): void {
    const beatInBar = step % 8;

    // Punchy playful bass ostinato
    const bassMidi = this.gameBass[step];
    this.playNote(time, {
      midi: bassMidi,
      dur: stepDur * 0.78,
      vel: beatInBar % 2 === 0 ? 0.19 : 0.11,
      type: 'triangle',
      cutoff: 420,
    });

    // Competitive soft kick & off-beat crisp tick
    if (beatInBar === 0 || beatInBar === 4 || (beatInBar === 6 && Math.floor(step / 8) % 2 === 1)) {
      this.playSoftPerc(time, 'kick');
    }
    if (beatInBar === 2 || beatInBar === 6) {
      this.playSoftPerc(time, 'hat');
    }

    // Sneaky staccato chord stab on upbeat
    if (beatInBar === 2 || beatInBar === 5) {
      const root = bassMidi + 24;
      const third = root + (Math.floor(step / 8) === 2 || Math.floor(step / 8) === 3 || Math.floor(step / 8) === 6 || Math.floor(step / 8) === 7 ? 4 : 3);
      this.playNote(time, {
        midi: root,
        dur: stepDur * 0.55,
        vel: 0.042,
        type: 'square',
        cutoff: 1200,
      });
      this.playNote(time, {
        midi: third,
        dur: stepDur * 0.55,
        vel: 0.036,
        type: 'square',
        cutoff: 1200,
      });
    }

    // Upbeat catchy competitive melody
    const lead = this.gameLead[step];
    if (lead !== null) {
      this.playNote(time, {
        midi: lead,
        dur: stepDur * 0.92,
        vel: 0.12,
        type: 'triangle',
        cutoff: 2200,
      });
    }
  }
}

export const musicPlayer = new MusicPlayerEngine();
