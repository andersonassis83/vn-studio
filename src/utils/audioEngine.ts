/**
 * Web Audio API Engine for VN Studio
 * 100% Offline Procedural Sound Effects & Velvet Ambient BGM Synthesizer
 * Fully filtered with zero harsh drones, strict lifecycle cleanup, and guaranteed auto-stop.
 */

export type SfxType =
  | 'click'
  | 'choice'
  | 'dramatic'
  | 'chime'
  | 'warning'
  | 'page_turn'
  | 'typewriter'
  | 'gate_creak'
  | 'door_creak'
  | 'thunder'
  | 'footsteps'
  | 'none';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private bgmGainNode: GainNode | null = null;
  private sfxGainNode: GainNode | null = null;
  private masterGainNode: GainNode | null = null;
  private bgmFilterNode: BiquadFilterNode | null = null;

  // Active oscillators registry to ensure strict cleanup
  private activeBgmOscillators: OscillatorNode[] = [];
  private activeBgmIntervalId: number | null = null;
  private currentBgmTheme: string | null = null;
  private customAudioElement: HTMLAudioElement | null = null;

  private isMuted: boolean = false;
  private bgmVolume: number = 0.35;
  private sfxVolume: number = 0.5;

  private initContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();

        // Master Gain
        this.masterGainNode = this.ctx.createGain();
        this.masterGainNode.gain.setValueAtTime(this.isMuted ? 0 : 1, this.ctx.currentTime);
        this.masterGainNode.connect(this.ctx.destination);

        // BGM Gain & Low-Pass Filter (Softens all waveforms into warm, velvety ambient pads)
        this.bgmGainNode = this.ctx.createGain();
        this.bgmGainNode.gain.setValueAtTime(this.bgmVolume, this.ctx.currentTime);

        this.bgmFilterNode = this.ctx.createBiquadFilter();
        this.bgmFilterNode.type = 'lowpass';
        this.bgmFilterNode.frequency.setValueAtTime(450, this.ctx.currentTime); // Cut off harsh high buzzes
        this.bgmFilterNode.Q.setValueAtTime(1.0, this.ctx.currentTime);

        this.bgmGainNode.connect(this.bgmFilterNode);
        this.bgmFilterNode.connect(this.masterGainNode);

        // SFX Gain
        this.sfxGainNode = this.ctx.createGain();
        this.sfxGainNode.gain.setValueAtTime(this.sfxVolume, this.ctx.currentTime);
        this.sfxGainNode.connect(this.masterGainNode);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      return this.ctx;
    } catch {
      return null;
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGainNode && this.ctx) {
      this.masterGainNode.gain.setValueAtTime(muted ? 0 : 1, this.ctx.currentTime);
    }
    if (this.customAudioElement) {
      this.customAudioElement.muted = muted;
    }
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public setVolumes(bgm: number, sfx: number) {
    this.bgmVolume = Math.max(0, Math.min(1, bgm));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));

    if (this.ctx && this.bgmGainNode) {
      this.bgmGainNode.gain.setValueAtTime(this.bgmVolume, this.ctx.currentTime);
    }
    if (this.ctx && this.sfxGainNode) {
      this.sfxGainNode.gain.setValueAtTime(this.sfxVolume, this.ctx.currentTime);
    }
    if (this.customAudioElement) {
      this.customAudioElement.volume = this.bgmVolume;
    }
  }

  /**
   * Sound Effects with strict envelope decay, guaranteed timeout, and auto-disconnection
   */
  public playSfx(type: SfxType | string, customUrl?: string) {
    if (this.isMuted || type === 'none') return;

    const audioUrl =
      customUrl ||
      (typeof type === 'string' &&
      (type.startsWith('http://') ||
        type.startsWith('https://') ||
        type.startsWith('data:') ||
        type.startsWith('blob:'))
        ? type
        : null);

    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl);
        audio.volume = this.sfxVolume;
        audio.muted = this.isMuted;
        audio.play().catch(() => {});
        return;
      } catch {
        return;
      }
    }

    try {
      const ctx = this.initContext();
      if (!ctx || !this.sfxGainNode) return;
      const t = ctx.currentTime;

      switch (type) {
        case 'click': {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(700, t);
          osc.frequency.exponentialRampToValueAtTime(280, t + 0.04);
          gain.gain.setValueAtTime(0.12, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
          osc.connect(gain);
          gain.connect(this.sfxGainNode);
          osc.start(t);
          osc.stop(t + 0.045);
          osc.onended = () => {
            try { osc.disconnect(); gain.disconnect(); } catch {}
          };
          break;
        }

        case 'choice': {
          const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
          notes.forEach((freq, idx) => {
            const noteStart = t + idx * 0.04;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, noteStart);
            gain.gain.setValueAtTime(0.18, noteStart);
            gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.22);
            osc.connect(gain);
            gain.connect(this.sfxGainNode!);
            osc.start(noteStart);
            osc.stop(noteStart + 0.24);
            osc.onended = () => {
              try { osc.disconnect(); gain.disconnect(); } catch {}
            };
          });
          break;
        }

        // Dedicated Gate / Door Creak sound effect with guaranteed auto-stop after 0.7s
        case 'gate_creak':
        case 'door_creak': {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const filter = ctx.createBiquadFilter();

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(320, t);
          filter.Q.setValueAtTime(4.0, t);

          osc.type = 'sawtooth';
          // Frequency pitch bends slowly like a heavy iron hinge, then immediately dies
          osc.frequency.setValueAtTime(160, t);
          osc.frequency.linearRampToValueAtTime(210, t + 0.25);
          osc.frequency.linearRampToValueAtTime(140, t + 0.55);

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.16, t + 0.08);
          gain.gain.linearRampToValueAtTime(0.12, t + 0.35);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65); // strictly cut off

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.sfxGainNode);

          osc.start(t);
          osc.stop(t + 0.7); // absolute hard stop
          osc.onended = () => {
            try {
              osc.disconnect();
              filter.disconnect();
              gain.disconnect();
            } catch {}
          };
          break;
        }

        case 'dramatic': {
          // Low boom & tension drop with guaranteed cut
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(120, t);
          osc.frequency.exponentialRampToValueAtTime(35, t + 0.6);
          gain.gain.setValueAtTime(0.35, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
          osc.connect(gain);
          gain.connect(this.sfxGainNode);
          osc.start(t);
          osc.stop(t + 0.75);
          osc.onended = () => {
            try { osc.disconnect(); gain.disconnect(); } catch {}
          };
          break;
        }

        case 'chime': {
          const chords = [587.33, 739.99, 880.0, 1174.66]; // D5, F#5, A5, D6
          chords.forEach((freq, i) => {
            const start = t + i * 0.04;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.2, start);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
            osc.connect(gain);
            gain.connect(this.sfxGainNode!);
            osc.start(start);
            osc.stop(start + 0.55);
            osc.onended = () => {
              try { osc.disconnect(); gain.disconnect(); } catch {}
            };
          });
          break;
        }

        case 'warning': {
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();
          osc1.type = 'sine';
          osc2.type = 'triangle';
          osc1.frequency.setValueAtTime(330, t);
          osc2.frequency.setValueAtTime(348, t); // gentle beating
          gain.gain.setValueAtTime(0.18, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(this.sfxGainNode);
          osc1.start(t);
          osc2.start(t);
          osc1.stop(t + 0.3);
          osc2.stop(t + 0.3);
          osc1.onended = () => {
            try { osc1.disconnect(); osc2.disconnect(); gain.disconnect(); } catch {}
          };
          break;
        }

        case 'page_turn': {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(300, t);
          osc.frequency.exponentialRampToValueAtTime(650, t + 0.07);
          gain.gain.setValueAtTime(0.08, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
          osc.connect(gain);
          gain.connect(this.sfxGainNode);
          osc.start(t);
          osc.stop(t + 0.09);
          osc.onended = () => {
            try { osc.disconnect(); gain.disconnect(); } catch {}
          };
          break;
        }

        case 'typewriter': {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const freq = 1100 + Math.random() * 300;
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.02, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
          osc.connect(gain);
          gain.connect(this.sfxGainNode);
          osc.start(t);
          osc.stop(t + 0.02);
          osc.onended = () => {
            try { osc.disconnect(); gain.disconnect(); } catch {}
          };
          break;
        }

        case 'thunder': {
          // Low distant rumble
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(75, t);
          osc.frequency.linearRampToValueAtTime(45, t + 0.9);
          gain.gain.setValueAtTime(0.25, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
          osc.connect(gain);
          gain.connect(this.sfxGainNode);
          osc.start(t);
          osc.stop(t + 1.15);
          osc.onended = () => {
            try { osc.disconnect(); gain.disconnect(); } catch {}
          };
          break;
        }

        case 'footsteps': {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(140, t);
          osc.frequency.exponentialRampToValueAtTime(50, t + 0.06);
          gain.gain.setValueAtTime(0.12, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
          osc.connect(gain);
          gain.connect(this.sfxGainNode);
          osc.start(t);
          osc.stop(t + 0.07);
          osc.onended = () => {
            try { osc.disconnect(); gain.disconnect(); } catch {}
          };
          break;
        }
      }
    } catch {
      // AudioContext fallback
    }
  }

  /**
   * Play BGM with smooth transitions and velvety pads (no harsh grating sounds)
   */
  public playBgm(themeOrUrl: string | undefined) {
    const target = themeOrUrl || 'theme_mystery';
    if (this.currentBgmTheme === target) return;

    this.stopBgm();
    this.currentBgmTheme = target;

    // Check if custom URL or data URI
    if (target.startsWith('http://') || target.startsWith('https://') || target.startsWith('data:audio/')) {
      try {
        const audio = new Audio(target);
        audio.loop = true;
        audio.volume = this.bgmVolume;
        audio.muted = this.isMuted;
        audio.play().catch(() => {
          this.playProceduralBgm('theme_mystery');
        });
        this.customAudioElement = audio;
        return;
      } catch {
        this.playProceduralBgm('theme_mystery');
        return;
      }
    }

    this.playProceduralBgm(target);
  }

  /**
   * Harmonious, filtered procedural BGM generator
   */
  private playProceduralBgm(theme: string) {
    try {
      const ctx = this.initContext();
      if (!ctx || !this.bgmGainNode) return;

      // Carefully tuned musical chords and progressions (Warm, consonant, evocative)
      const themeConfigs: Record<
        string,
        {
          rootFreq: number;
          chordNotes: number[];
          padType: OscillatorType;
          filterFreq: number;
          intervalMs: number;
          melodyGain: number;
        }
      > = {
        theme_mystery: {
          rootFreq: 110, // A2 (soft bass)
          chordNotes: [220, 261.63, 329.63, 392.0, 440], // A minor 7th / warm gothic celesta
          padType: 'sine',
          filterFreq: 380, // Very soft lowpass, eliminates any harsh buzzy or mechanical drone
          intervalMs: 2200,
          melodyGain: 0.06,
        },
        theme_cafe: {
          rootFreq: 130.81, // C3
          chordNotes: [261.63, 329.63, 392.0, 493.88, 523.25], // C major 7th / warm lofi piano
          padType: 'sine',
          filterFreq: 500,
          intervalMs: 1600,
          melodyGain: 0.07,
        },
        theme_dramatic: {
          rootFreq: 73.42, // D2 deep sub
          chordNotes: [146.83, 174.61, 220.0, 261.63], // D minor suspense
          padType: 'sine',
          filterFreq: 320,
          intervalMs: 2400,
          melodyGain: 0.08,
        },
        theme_peaceful: {
          rootFreq: 174.61, // F3
          chordNotes: [261.63, 293.66, 349.23, 392.0, 440.0], // F pentatonic lullaby
          padType: 'sine',
          filterFreq: 600,
          intervalMs: 1900,
          melodyGain: 0.06,
        },
        theme_adventure: {
          rootFreq: 146.83, // D3
          chordNotes: [220.0, 293.66, 369.99, 440.0, 587.33], // D major bright
          padType: 'triangle',
          filterFreq: 550,
          intervalMs: 1500,
          melodyGain: 0.07,
        },
      };

      const config = themeConfigs[theme] || themeConfigs.theme_mystery;

      // Adjust filter for the theme
      if (this.bgmFilterNode) {
        this.bgmFilterNode.frequency.setValueAtTime(config.filterFreq, ctx.currentTime);
      }

      // 1. Soft Warm Pad Drone (Sine waves with soft attack - zero harshness)
      const padOsc = ctx.createOscillator();
      const padGain = ctx.createGain();

      padOsc.type = config.padType;
      padOsc.frequency.setValueAtTime(config.rootFreq, ctx.currentTime);

      // Smooth envelope attack to prevent clicks
      padGain.gain.setValueAtTime(0.001, ctx.currentTime);
      padGain.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 1.2);

      padOsc.connect(padGain);
      padGain.connect(this.bgmGainNode);
      padOsc.start();
      this.activeBgmOscillators.push(padOsc);

      // 2. Procedural melodic notes with soft decaying bell tones
      let noteIndex = 0;
      this.activeBgmIntervalId = window.setInterval(() => {
        if (!this.ctx || !this.bgmGainNode || this.isMuted) return;

        const freq = config.chordNotes[noteIndex % config.chordNotes.length];
        noteIndex++;

        const noteOsc = this.ctx.createOscillator();
        const noteGain = this.ctx.createGain();

        noteOsc.type = 'sine';
        noteOsc.frequency.setValueAtTime(freq, this.ctx.currentTime);

        noteGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
        noteGain.gain.linearRampToValueAtTime(config.melodyGain, this.ctx.currentTime + 0.08);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 1.8);

        noteOsc.connect(noteGain);
        noteGain.connect(this.bgmGainNode);

        noteOsc.start(this.ctx.currentTime);
        noteOsc.stop(this.ctx.currentTime + 1.9);
        noteOsc.onended = () => {
          try {
            noteOsc.disconnect();
            noteGain.disconnect();
          } catch {}
        };
      }, config.intervalMs);
    } catch {
      // Audio context unavailable
    }
  }

  /**
   * Completely stops all playing BGM and active nodes immediately
   */
  public stopBgm() {
    this.currentBgmTheme = null;

    if (this.activeBgmIntervalId !== null) {
      clearInterval(this.activeBgmIntervalId);
      this.activeBgmIntervalId = null;
    }

    this.activeBgmOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // already stopped
      }
    });
    this.activeBgmOscillators = [];

    if (this.customAudioElement) {
      try {
        this.customAudioElement.pause();
        this.customAudioElement.currentTime = 0;
      } catch {
        // ignore
      }
      this.customAudioElement = null;
    }
  }

  /**
   * Master cleanup
   */
  public stopAll() {
    this.stopBgm();
  }
}

export const audioEngine = new AudioEngine();
