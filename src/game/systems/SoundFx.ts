type OscillatorType = 'sine' | 'square' | 'sawtooth' | 'triangle';

/**
 * Tiny WebAudio synthesizer. No audio files are used; every sound is an
 * oscillator envelope created on demand.
 */
export class SoundFx {
  private context: AudioContext | null = null;
  private muted = false;

  unlock(): void {
    try {
      if (!this.context) {
        const Ctor = window.AudioContext;
        if (!Ctor) return;
        this.context = new Ctor();
      }
      if (this.context.state === 'suspended') {
        void this.context.resume();
      }
    } catch {
      this.context = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  private tone(
    frequency: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    slideTo?: number,
  ): void {
    const context = this.context;
    if (!context || this.muted) return;
    try {
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      if (slideTo !== undefined) {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.03);
    } catch {
      // Audio is a nice-to-have; ignore failures.
    }
  }

  key(index: number): void {
    const base = 620 + index * 90;
    this.tone(base, 0.1, 'triangle', 0.06);
    this.tone(base * 1.5, 0.16, 'sine', 0.05, 0.07);
  }

  stoneThrow(): void {
    this.tone(420, 0.12, 'triangle', 0.035, 0, 180);
  }

  stoneLand(): void {
    this.tone(120, 0.16, 'square', 0.05, 0, 60);
    this.tone(240, 0.08, 'triangle', 0.03);
  }

  hidden(): void {
    this.tone(300, 0.08, 'sine', 0.035, 0, 220);
  }

  flushed(): void {
    this.tone(190, 0.2, 'sawtooth', 0.05, 0, 90);
  }

  caught(): void {
    this.tone(160, 0.6, 'sawtooth', 0.09, 0, 45);
    this.tone(80, 0.8, 'square', 0.06, 0.1, 30);
  }

  win(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((note, index) => this.tone(note, 0.24, 'triangle', 0.06, index * 0.12));
  }

  heartbeat(intensity: number): void {
    const volume = 0.02 + intensity * 0.04;
    this.tone(52, 0.12, 'sine', volume);
    this.tone(46, 0.16, 'sine', volume * 0.8, 0.16);
  }

  pause(): void {
    this.tone(330, 0.07, 'sine', 0.03);
  }
}
