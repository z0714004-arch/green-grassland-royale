import type { AudioEventId, IAudioService, Vec3 } from '@contracts/index';

type SynthPatch = (
  ac: AudioContext,
  dest: AudioNode,
  now: number,
  pitch: number,
  noiseBuf: AudioBuffer | null,
) => void;

export const ALL_AUDIO_EVENT_IDS: readonly AudioEventId[] = [
  'ui_click',
  'footstep_grass',
  'footstep_wood',
  'footstep_stone',
  'footstep_metal',
  'jump',
  'glider_open',
  'weapon_ar',
  'weapon_shotgun',
  'weapon_smg',
  'weapon_sniper',
  'weapon_rpg',
  'weapon_minigun',
  'weapon_freeze',
  'weapon_pan_clang',
  'weapon_reload',
  'hitmarker',
  'headshot',
  'elimination',
  'explosion',
  'build_place',
  'build_edit',
  'build_break',
  'chest_open',
  'shield_drink',
  'launch_pad',
  'storm_warning',
  'victory_fanfare',
] as const;

function playTone(
  ac: AudioContext,
  dest: AudioNode,
  type: OscillatorType,
  freqStart: number,
  freqEnd: number,
  startTime: number,
  duration: number,
  gainPeak: number,
): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
  }
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), startTime + Math.min(0.012, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

function playNoise(
  ac: AudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer | null,
  filterType: BiquadFilterType,
  freq: number,
  q: number,
  startTime: number,
  duration: number,
  gainPeak: number,
  freqEnd?: number,
): void {
  if (!noiseBuf) return;
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ac.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(40, freq), startTime);
  if (freqEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
  }
  filter.Q.setValueAtTime(q, startTime);

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), startTime + Math.min(0.01, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.start(startTime);
  src.stop(startTime + duration + 0.02);
}

const AUDIO_PATCHES: Record<AudioEventId, SynthPatch> = {
  ui_click: (ac, dest, now, p) => {
    playTone(ac, dest, 'triangle', 920 * p, 1280 * p, now, 0.045, 0.22);
  },

  footstep_grass: (ac, dest, now, p, noise) => {
    playNoise(ac, dest, noise, 'bandpass', 1100 * p, 1.4, now, 0.075, 0.16, 650 * p);
    playTone(ac, dest, 'sine', 115 * p, 68 * p, now, 0.05, 0.08);
  },

  footstep_wood: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'triangle', 190 * p, 95 * p, now, 0.065, 0.2);
    playNoise(ac, dest, noise, 'bandpass', 720 * p, 2.2, now, 0.04, 0.12);
  },

  footstep_stone: (ac, dest, now, p, noise) => {
    playNoise(ac, dest, noise, 'highpass', 1650 * p, 1.2, now, 0.045, 0.16);
    playTone(ac, dest, 'square', 320 * p, 140 * p, now, 0.03, 0.08);
  },

  footstep_metal: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'square', 680 * p, 520 * p, now, 0.07, 0.12);
    playTone(ac, dest, 'sine', 1420 * p, 1180 * p, now, 0.08, 0.1);
    playNoise(ac, dest, noise, 'highpass', 2400 * p, 1.8, now, 0.04, 0.1);
  },

  jump: (ac, dest, now, p) => {
    playTone(ac, dest, 'sine', 180 * p, 460 * p, now, 0.14, 0.2);
    playTone(ac, dest, 'triangle', 260 * p, 580 * p, now + 0.02, 0.11, 0.1);
  },

  glider_open: (ac, dest, now, p, noise) => {
    playNoise(ac, dest, noise, 'bandpass', 420 * p, 0.9, now, 0.42, 0.28, 1600 * p);
    playTone(ac, dest, 'triangle', 220 * p, 390 * p, now, 0.22, 0.14);
  },

  weapon_ar: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'sawtooth', 260 * p, 62 * p, now, 0.09, 0.3);
    playNoise(ac, dest, noise, 'bandpass', 1450 * p, 0.9, now, 0.11, 0.36, 480 * p);
  },

  weapon_shotgun: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'sine', 150 * p, 38 * p, now, 0.22, 0.48);
    playNoise(ac, dest, noise, 'lowpass', 2200 * p, 0.7, now, 0.26, 0.48, 320 * p);
  },

  weapon_smg: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'square', 360 * p, 110 * p, now, 0.055, 0.22);
    playNoise(ac, dest, noise, 'highpass', 1500 * p, 1.1, now, 0.06, 0.25);
  },

  weapon_sniper: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'sawtooth', 210 * p, 34 * p, now, 0.34, 0.46);
    playNoise(ac, dest, noise, 'bandpass', 2600 * p, 0.65, now, 0.36, 0.45, 280 * p);
    playTone(ac, dest, 'sine', 1900 * p, 420 * p, now + 0.015, 0.18, 0.14);
  },

  weapon_rpg: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'sawtooth', 140 * p, 52 * p, now, 0.38, 0.36);
    playNoise(ac, dest, noise, 'bandpass', 620 * p, 0.8, now, 0.45, 0.38, 1900 * p);
  },

  weapon_minigun: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'sawtooth', 290 * p, 85 * p, now, 0.065, 0.26);
    playNoise(ac, dest, noise, 'bandpass', 1750 * p, 1.3, now, 0.075, 0.28);
  },

  weapon_freeze: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'sine', 1480 * p, 620 * p, now, 0.22, 0.24);
    playTone(ac, dest, 'triangle', 2240 * p, 1320 * p, now + 0.02, 0.2, 0.18);
    playNoise(ac, dest, noise, 'highpass', 3200 * p, 1.6, now, 0.22, 0.18);
  },

  weapon_pan_clang: (ac, dest, now, p, noise) => {
    // Iconic resonant frying-pan CLANG! (inharmonic metallic partials)
    const freqs = [587, 932, 1397, 2093, 2794];
    freqs.forEach((f, idx) => {
      playTone(
        ac,
        dest,
        idx % 2 === 0 ? 'triangle' : 'sine',
        f * p,
        f * p * 0.96,
        now,
        0.34 - idx * 0.04,
        0.24 / (idx + 1),
      );
    });
    playNoise(ac, dest, noise, 'bandpass', 2400 * p, 3.0, now, 0.055, 0.26);
  },

  weapon_reload: (ac, dest, now, p) => {
    playTone(ac, dest, 'square', 480 * p, 320 * p, now, 0.05, 0.16);
    playTone(ac, dest, 'triangle', 640 * p, 920 * p, now + 0.13, 0.06, 0.18);
  },

  hitmarker: (ac, dest, now, p) => {
    playTone(ac, dest, 'triangle', 1750 * p, 1200 * p, now, 0.045, 0.26);
  },

  headshot: (ac, dest, now, p) => {
    playTone(ac, dest, 'sine', 1680 * p, 2240 * p, now, 0.09, 0.3);
    playTone(ac, dest, 'triangle', 2520 * p, 3100 * p, now + 0.04, 0.11, 0.26);
  },

  elimination: (ac, dest, now, p) => {
    playTone(ac, dest, 'triangle', 523.25 * p, 523.25 * p, now, 0.12, 0.26);
    playTone(ac, dest, 'triangle', 659.25 * p, 659.25 * p, now + 0.07, 0.14, 0.28);
    playTone(ac, dest, 'sine', 1046.5 * p, 1046.5 * p, now + 0.14, 0.24, 0.3);
  },

  explosion: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'sine', 110 * p, 26 * p, now, 0.55, 0.55);
    playNoise(ac, dest, noise, 'lowpass', 1200 * p, 0.65, now, 0.68, 0.55, 110 * p);
  },

  build_place: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'triangle', 240 * p, 130 * p, now, 0.08, 0.28);
    playTone(ac, dest, 'sine', 540 * p, 720 * p, now + 0.025, 0.06, 0.18);
    playNoise(ac, dest, noise, 'bandpass', 950 * p, 1.5, now, 0.055, 0.18);
  },

  build_edit: (ac, dest, now, p) => {
    playTone(ac, dest, 'sine', 660 * p, 990 * p, now, 0.09, 0.2);
    playTone(ac, dest, 'triangle', 990 * p, 1320 * p, now + 0.05, 0.08, 0.16);
  },

  build_break: (ac, dest, now, p, noise) => {
    playNoise(ac, dest, noise, 'bandpass', 880 * p, 0.9, now, 0.26, 0.38, 220 * p);
    playTone(ac, dest, 'sawtooth', 180 * p, 58 * p, now, 0.2, 0.24);
  },

  chest_open: (ac, dest, now, p) => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      playTone(ac, dest, 'triangle', n * p, n * p * 1.02, now + i * 0.065, 0.22, 0.22);
    });
  },

  shield_drink: (ac, dest, now, p) => {
    playTone(ac, dest, 'sine', 340 * p, 560 * p, now, 0.11, 0.2);
    playTone(ac, dest, 'sine', 420 * p, 740 * p, now + 0.12, 0.13, 0.22);
    playTone(ac, dest, 'triangle', 880 * p, 1320 * p, now + 0.24, 0.18, 0.18);
  },

  launch_pad: (ac, dest, now, p, noise) => {
    playTone(ac, dest, 'sine', 160 * p, 840 * p, now, 0.32, 0.34);
    playNoise(ac, dest, noise, 'bandpass', 600 * p, 1.0, now, 0.28, 0.22, 2200 * p);
  },

  storm_warning: (ac, dest, now, p) => {
    playTone(ac, dest, 'sawtooth', 220 * p, 196 * p, now, 0.24, 0.22);
    playTone(ac, dest, 'sawtooth', 220 * p, 196 * p, now + 0.3, 0.28, 0.22);
  },

  victory_fanfare: (ac, dest, now, p) => {
    const melody = [
      { f: 523.25, t: 0, d: 0.16 },
      { f: 659.25, t: 0.14, d: 0.16 },
      { f: 783.99, t: 0.28, d: 0.16 },
      { f: 1046.5, t: 0.44, d: 0.28 },
      { f: 987.77, t: 0.72, d: 0.14 },
      { f: 1046.5, t: 0.88, d: 0.55 },
    ];
    for (const m of melody) {
      playTone(ac, dest, 'triangle', m.f * p, m.f * p, now + m.t, m.d, 0.28);
      playTone(ac, dest, 'sine', m.f * 0.5 * p, m.f * 0.5 * p, now + m.t, m.d, 0.14);
    }
  },
};

const GRASSLAND_BGM_NOTES = [
  523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33,
  523.25, 587.33, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25,
];

const GRASSLAND_BASS_NOTES = [261.63, 196.0, 220.0, 174.61];

export class ProceduralAudioEngine implements IAudioService {
  private ac: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private masterVolume = 0.75;
  private bgmEnabled = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private combatIntensity = 0;

  private unlocked = false;
  private playedCount = 0;
  private lastEventId: AudioEventId | null = null;

  private readonly unlockHandler = (): void => {
    this.unlock();
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this.unlockHandler, { passive: true });
      window.addEventListener('keydown', this.unlockHandler, { passive: true });
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ac) return this.ac;
    const globalObj = globalThis as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = globalObj.AudioContext ?? globalObj.webkitAudioContext;
    if (!Ctor) return null;

    try {
      const ac = new Ctor();
      const master = ac.createGain();
      master.gain.value = this.muted ? 0 : this.masterVolume;
      master.connect(ac.destination);

      // Pre-generate shared white noise buffer (1.5s)
      const len = Math.max(1, Math.floor(ac.sampleRate * 1.5));
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const channel = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        channel[i] = Math.random() * 2 - 1;
      }

      this.ac = ac;
      this.masterGain = master;
      this.noiseBuffer = buf;
      return ac;
    } catch {
      return null;
    }
  }

  unlock(): void {
    this.unlocked = true;
    const ac = this.ensureContext();
    if (ac && ac.state === 'suspended') {
      ac.resume().catch(() => {
        // Ignore resume failure when not inside a user gesture
      });
    }
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.applyMasterGain();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.75));
    this.applyMasterGain();
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  getPlayedCount(): number {
    return this.playedCount;
  }

  getLastEventId(): AudioEventId | null {
    return this.lastEventId;
  }

  setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = Boolean(enabled);
    if (this.bgmEnabled) {
      this.startBgmLoop();
    } else {
      this.stopBgmLoop();
    }
  }

  isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  play(
    id: AudioEventId,
    options?: {
      volume?: number;
      pitch?: number;
      position?: Vec3;
      listenerPosition?: Vec3;
    },
  ): void {
    if (this.muted || this.masterVolume <= 0) return;

    this.playedCount++;
    this.lastEventId = id;

    if (id.startsWith('weapon_') || id === 'explosion') {
      this.combatIntensity = 1.0;
    }

    const ac = this.ensureContext();
    if (!ac || !this.masterGain) return;
    if (ac.state === 'suspended') {
      ac.resume().catch(() => {});
    }

    let gainScale = options?.volume ?? 1.0;
    if (options?.position && options?.listenerPosition) {
      const dist = Math.hypot(
        options.position.x - options.listenerPosition.x,
        options.position.y - options.listenerPosition.y,
        options.position.z - options.listenerPosition.z,
      );
      const attenuation = 1 / (1 + Math.max(0, dist - 6) * 0.045);
      gainScale *= Math.max(0.05, Math.min(1, attenuation));
    }

    const pitch = Math.max(0.4, Math.min(2.2, options?.pitch ?? 1.0));
    const eventGain = ac.createGain();
    eventGain.gain.value = Math.max(0.001, Math.min(1.5, gainScale));
    eventGain.connect(this.masterGain);

    const patch = AUDIO_PATCHES[id];
    try {
      patch(ac, eventGain, ac.currentTime, pitch, this.noiseBuffer);
    } catch {
      // Guard against browser audio scheduling edge cases
    }
  }

  update(dt: number): void {
    if (this.combatIntensity > 0) {
      this.combatIntensity = Math.max(0, this.combatIntensity - dt * 0.12);
    }
  }

  private applyMasterGain(): void {
    if (!this.masterGain) return;
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
  }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null || typeof window === 'undefined') return;
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || this.muted || this.masterVolume <= 0) return;
      const ac = this.ensureContext();
      if (!ac || !this.masterGain || ac.state !== 'running') return;

      const now = ac.currentTime;
      const leadFreq = GRASSLAND_BGM_NOTES[this.bgmStep % GRASSLAND_BGM_NOTES.length] ?? 523.25;
      playTone(ac, this.masterGain, 'triangle', leadFreq, leadFreq, now, 0.16, 0.045);

      if (this.bgmStep % 4 === 0) {
        const bassIdx = Math.floor(this.bgmStep / 4) % GRASSLAND_BASS_NOTES.length;
        const bassFreq = GRASSLAND_BASS_NOTES[bassIdx] ?? 261.63;
        playTone(ac, this.masterGain, 'sine', bassFreq, bassFreq, now, 0.42, 0.05);
      }

      if (this.combatIntensity > 0.25 && this.bgmStep % 2 === 1) {
        playNoise(ac, this.masterGain, this.noiseBuffer, 'highpass', 3600, 1.5, now, 0.035, 0.025);
      }

      this.bgmStep = (this.bgmStep + 1) % 64;
    }, 240);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  dispose(): void {
    this.stopBgmLoop();
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.unlockHandler);
      window.removeEventListener('keydown', this.unlockHandler);
    }
    if (this.ac) {
      this.ac.close().catch(() => {});
      this.ac = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
  }
}
