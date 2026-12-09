export class RocketAudio {
  private ctx: AudioContext | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private gainNode: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private rcsGain: GainNode | null = null;
  private muted = false;
  private musicEnabled = false;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Rocket rumble brown/pink noise
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.04 * white) / 1.04;
        data[i] = lastOut * 3.2;
      }

      this.noiseNode = this.ctx.createBufferSource();
      this.noiseNode.buffer = buffer;
      this.noiseNode.loop = true;

      this.filterNode = this.ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = 180;

      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 0;

      this.noiseNode.connect(this.filterNode);
      this.filterNode.connect(this.gainNode);
      this.gainNode.connect(this.ctx.destination);
      this.noiseNode.start();

      // RCS hiss highpass chain
      const rcsSource = this.ctx.createBufferSource();
      rcsSource.buffer = buffer;
      rcsSource.loop = true;
      const rcsHp = this.ctx.createBiquadFilter();
      rcsHp.type = 'highpass';
      rcsHp.frequency.value = 1800;
      this.rcsGain = this.ctx.createGain();
      this.rcsGain.gain.value = 0;
      rcsSource.connect(rcsHp);
      rcsHp.connect(this.rcsGain);
      this.rcsGain.connect(this.ctx.destination);
      rcsSource.start();

      // Ambient cosmic synth pad drone (off by default, toggleable!)
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const droneFilter = this.ctx.createBiquadFilter();
      this.droneGain = this.ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.value = 65.41; // C2
      osc2.frequency.value = 98.0; // G2
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 260;
      this.droneGain.gain.value = 0;
      osc1.connect(droneFilter);
      osc2.connect(droneFilter);
      droneFilter.connect(this.droneGain);
      this.droneGain.connect(this.ctx.destination);
      osc1.start();
      osc2.start();
    } catch {
      this.ctx = null;
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (mute && this.ctx) {
      this.gainNode?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.rcsGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.droneGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    } else if (!mute && this.musicEnabled && this.ctx && this.droneGain) {
      this.droneGain.gain.setTargetAtTime(0.05, this.ctx.currentTime, 0.4);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMusic(): boolean {
    this.init();
    this.musicEnabled = !this.musicEnabled;
    if (this.ctx && this.droneGain) {
      const target = this.musicEnabled && !this.muted ? 0.055 : 0;
      this.droneGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
    }
    return this.musicEnabled;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public updateThrust(thrustRatio: number, airDensityRatio: number, rcsActive = false): void {
    if (!this.ctx || !this.gainNode || !this.filterNode) return;
    if (this.muted) {
      this.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      this.rcsGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }

    if (thrustRatio <= 0.01) {
      this.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    } else {
      const clamped = Math.min(1.8, Math.max(0, thrustRatio));
      const atmoBoost = 0.45 + 0.55 * Math.min(1, airDensityRatio);
      const targetGain = Math.min(0.28, clamped * 0.2 * atmoBoost);
      const targetFreq = 120 + clamped * 260 * atmoBoost;
      this.gainNode.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.05);
      this.filterNode.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.05);
    }

    if (this.rcsGain) {
      this.rcsGain.gain.setTargetAtTime(rcsActive ? 0.05 : 0, this.ctx.currentTime, 0.04);
    }
  }

  public playBeep(freq = 720, duration = 0.08): void {
    if (!this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {}
  }

  public playMachBoom(): void {
    if (!this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.3);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch {}
  }

  public playDecouple(): void {
    if (!this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } catch {}
  }

  public playStageClick(): void {
    this.playBeep(620, 0.06);
  }

  public playExplosion(): void {
    if (!this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(26, now + 0.48);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.52);
    } catch {}
  }

  public playChute(): void {
    if (!this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.14);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } catch {}
  }
}
