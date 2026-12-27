import { BGM_PACKS_CATALOG, getBgmPackById } from '@/catalog';
import { getWasmSync } from '@/lib/wasmRuntime';

type WebkitAudioWindow = Window &
  typeof globalThis & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };

interface ActiveLayer {
  packId: string;
  gainNode: GainNode;
  cleanup: () => void;
}

interface BgmCompiledNote {
  freq: number;
  wave: OscillatorType;
  offset_sec: number;
  attack_sec: number;
  decay_sec: number;
  peak_gain: number;
  sustain_gain: number;
}

interface BgmCompiledStep {
  pack_id: string;
  mode: string;
  noise_type: 'none' | 'pink' | 'brown' | 'ocean';
  filter_type: BiquadFilterType;
  filter_freq: number;
  filter_q: number;
  bed_gain: number;
  beat_ms: number;
  pad_notes: BgmCompiledNote[];
  melody_note: BgmCompiledNote | null;
}

export class FocusBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private currentLayer: ActiveLayer | null = null;
  private volume = 0.35;
  private muted = false;

  private getOrCreateContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const w = window as WebkitAudioWindow;
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new Ctor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0.0001 : this.effectiveGain();
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch {
      return null;
    }
  }

  private effectiveGain(): number {
    return Math.max(0.0001, Math.min(0.42, this.volume * 0.32));
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.35));
    this.applyMasterGain();
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (!this.masterGain || !this.ctx || this.ctx.state === 'closed') return;
    this.masterGain.gain.setTargetAtTime(
      this.muted ? 0.0001 : this.effectiveGain(),
      this.ctx.currentTime,
      0.08,
    );
  }

  public isRunning(): boolean {
    return this.currentLayer !== null;
  }

  public getActivePackId(): string | null {
    return this.currentLayer?.packId ?? null;
  }

  public start(packId: string, crossfadeSec = 0.75): boolean {
    const ctx = this.getOrCreateContext();
    if (!ctx || !this.masterGain) return false;
    const resolvedId = getBgmPackById(packId)?.id ?? packId ?? BGM_PACKS_CATALOG[0]?.id;
    if (!resolvedId) return false;

    if (this.currentLayer) {
      const prev = this.currentLayer;
      this.currentLayer = null;
      const now = ctx.currentTime;
      try {
        prev.gainNode.gain.cancelScheduledValues(now);
        prev.gainNode.gain.setValueAtTime(Math.max(0.0001, prev.gainNode.gain.value), now);
        prev.gainNode.gain.linearRampToValueAtTime(0.0001, now + crossfadeSec);
      } catch {
        // ignore disconnected node
      }
      window.setTimeout(() => {
        try {
          prev.cleanup();
          prev.gainNode.disconnect();
        } catch {
          // ignore
        }
      }, Math.ceil(crossfadeSec * 1000) + 80);
    }

    const layerGain = ctx.createGain();
    const now = ctx.currentTime;
    layerGain.gain.setValueAtTime(0.0001, now);
    layerGain.gain.linearRampToValueAtTime(1.0, now + Math.max(0.15, crossfadeSec));
    layerGain.connect(this.masterGain);

    const cleanup = this.buildSoundscape(ctx, layerGain, resolvedId);
    this.currentLayer = { packId: resolvedId, gainNode: layerGain, cleanup };
    this.applyMasterGain();
    return true;
  }

  public stop(fadeSec = 0.35): void {
    const prev = this.currentLayer;
    this.currentLayer = null;
    if (!prev) return;
    if (this.ctx && this.ctx.state !== 'closed') {
      const now = this.ctx.currentTime;
      try {
        prev.gainNode.gain.cancelScheduledValues(now);
        prev.gainNode.gain.setValueAtTime(Math.max(0.0001, prev.gainNode.gain.value), now);
        prev.gainNode.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      } catch {
        // ignore
      }
    }
    window.setTimeout(() => {
      try {
        prev.cleanup();
        prev.gainNode.disconnect();
      } catch {
        // ignore
      }
    }, Math.ceil(fadeSec * 1000) + 60);
  }

  public dispose(): void {
    this.stop(0.05);
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => {});
    this.ctx = null;
    this.masterGain = null;
  }

  private buildSoundscape(ctx: AudioContext, dest: GainNode, packId: string): () => void {
    const disposers: Array<() => void> = [];
    const initStep = JSON.parse(
      getWasmSync().audio_compile_bgm_step_json(packId, 0, ctx.sampleRate),
    ) as BgmCompiledStep;

    if (initStep.noise_type !== 'none') {
      const dur = initStep.noise_type === 'ocean' ? 6 : 4;
      const len = ctx.sampleRate * dur;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      buf.getChannelData(0).set(
        getWasmSync().audio_generate_noise_bed_f32(initStep.noise_type, len, ctx.sampleRate, 42n),
      );
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = initStep.filter_type || 'lowpass';
      filter.frequency.value = initStep.filter_freq;
      filter.Q.value = initStep.filter_q;
      const bedGain = ctx.createGain();
      bedGain.gain.value = initStep.bed_gain;
      src.connect(filter);
      filter.connect(bedGain);
      bedGain.connect(dest);
      src.start();
      disposers.push(() => {
        src.stop();
        src.disconnect();
        filter.disconnect();
        bedGain.disconnect();
      });
    }

    if (initStep.pad_notes.length > 0 || initStep.melody_note) {
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = initStep.filter_freq;
      padFilter.Q.value = 1.1;
      padFilter.connect(dest);

      let step = 0;
      let activeOscs: Array<{ osc: OscillatorNode; g: GainNode }> = [];
      const triggerChord = () => {
        if (ctx.state !== 'running') return;
        const now = ctx.currentTime;
        activeOscs.forEach(({ osc, g }) => {
          try {
            g.gain.setTargetAtTime(0.0001, now, 0.12);
            osc.stop(now + 0.45);
          } catch {
            // ignore
          }
        });
        activeOscs = [];

        const compiled = JSON.parse(
          getWasmSync().audio_compile_bgm_step_json(packId, step, ctx.sampleRate),
        ) as BgmCompiledStep;
        const allNotes = compiled.melody_note
          ? [...compiled.pad_notes, compiled.melody_note]
          : compiled.pad_notes;

        for (const note of allNotes) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = note.wave || 'sine';
          osc.frequency.value = Math.max(40, note.freq);
          const start = now + Math.max(0, note.offset_sec);
          g.gain.setValueAtTime(0.0001, start);
          g.gain.linearRampToValueAtTime(Math.max(0.0005, note.peak_gain), start + Math.max(0.01, note.attack_sec));
          g.gain.exponentialRampToValueAtTime(
            Math.max(0.0001, note.sustain_gain),
            start + Math.max(0.05, note.attack_sec + note.decay_sec),
          );
          osc.connect(g);
          g.connect(padFilter);
          osc.start(start);
          if (note === compiled.melody_note) {
            osc.stop(start + note.attack_sec + note.decay_sec + 0.1);
          } else {
            activeOscs.push({ osc, g });
          }
        }
        step += 1;
      };

      triggerChord();
      const timer = window.setInterval(triggerChord, Math.max(1500, initStep.beat_ms));
      disposers.push(() => {
        window.clearInterval(timer);
        activeOscs.forEach(({ osc, g }) => {
          try {
            osc.stop();
            osc.disconnect();
            g.disconnect();
          } catch {
            // ignore
          }
        });
        padFilter.disconnect();
      });
    }

    return () => {
      for (const fn of disposers) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
    };
  }
}

export const focusBgmEngine = new FocusBgmEngine();
