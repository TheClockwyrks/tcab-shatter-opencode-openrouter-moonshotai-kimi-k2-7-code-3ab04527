export class AudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private started = false;

  private thrustOsc: OscillatorNode | null = null;
  private thrustGain: GainNode | null = null;
  private saucerOsc: OscillatorNode | null = null;
  private saucerGain: GainNode | null = null;

  resume() {
    if (this.started) return;
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.started = true;
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch {
      // Audio is optional.
    }
  }

  setMute(mute: boolean) {
    this.muted = mute;
  }

  toggleMute() {
    this.muted = !this.muted;
  }

  isMuted() {
    return this.muted;
  }

  private now() {
    return this.ctx?.currentTime || 0;
  }

  private ensure() {
    if (!this.started || !this.ctx) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  fire() {
    if (!this.ensure() || this.muted) return;
    const t = this.now();
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1200, t);
    osc.frequency.exponentialRampToValueAtTime(300, t + 0.08);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  shatter() {
    if (!this.ensure() || this.muted) return;
    const t = this.now();
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.18);
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain);
    gain.connect(this.ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  destroy() {
    if (!this.ensure() || this.muted) return;
    const t = this.now();
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(80, t);
    osc.frequency.exponentialRampToValueAtTime(20, t + 0.45);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(gain);
    gain.connect(this.ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.55);
  }

  thrust(active: boolean) {
    if (!this.ensure() || this.muted) {
      this.stopThrust();
      return;
    }
    if (active) {
      if (!this.thrustOsc) {
        const t = this.now();
        this.thrustOsc = this.ctx!.createOscillator();
        this.thrustGain = this.ctx!.createGain();
        this.thrustOsc.type = 'sawtooth';
        this.thrustOsc.frequency.setValueAtTime(70, t);
        this.thrustGain.gain.setValueAtTime(0.04, t);
        this.thrustOsc.connect(this.thrustGain);
        this.thrustGain.connect(this.ctx!.destination);
        this.thrustOsc.start(t);
      }
    } else {
      this.stopThrust();
    }
  }

  private stopThrust() {
    if (this.thrustOsc && this.ctx) {
      const t = this.now();
      this.thrustGain?.gain.setValueAtTime(this.thrustGain.gain.value, t);
      this.thrustGain?.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      this.thrustOsc.stop(t + 0.06);
      this.thrustOsc = null;
      this.thrustGain = null;
    }
  }

  saucer(active: boolean) {
    if (!this.ensure() || this.muted) {
      this.stopSaucer();
      return;
    }
    if (active) {
      if (!this.saucerOsc) {
        const t = this.now();
        this.saucerOsc = this.ctx!.createOscillator();
        this.saucerGain = this.ctx!.createGain();
        this.saucerOsc.type = 'sine';
        this.saucerOsc.frequency.setValueAtTime(170, t);
        this.saucerGain.gain.setValueAtTime(0.05, t);
        this.saucerOsc.connect(this.saucerGain);
        this.saucerGain.connect(this.ctx!.destination);
        this.saucerOsc.start(t);
      }
    } else {
      this.stopSaucer();
    }
  }

  private stopSaucer() {
    if (this.saucerOsc && this.ctx) {
      const t = this.now();
      this.saucerGain?.gain.setValueAtTime(this.saucerGain.gain.value, t);
      this.saucerGain?.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      this.saucerOsc.stop(t + 0.06);
      this.saucerOsc = null;
      this.saucerGain = null;
    }
  }
}
