/**
 * MetaLearn AI v5.0 — Off-Main-Thread AudioWorklet DSP Processor
 * Generates smooth ambient soundscapes & binaural focus pads with zero main-thread overhead:
 *   modes: 'off' | 'rain' | 'ocean' | 'fireplace' | 'forest' | 'pink' | 'brown' | 'binaural_alpha' | 'binaural_theta'
 */
class MetaLearnAmbientDspProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.mode = 'off';
    this.targetGain = 0;
    this.currentGain = 0;

    // Deterministic xorshift32 PRNG (fast, branchless-friendly)
    this.seed = 2463534242 >>> 0;

    // Paul Kellet 7-stage pink noise filter state
    this.b0 = 0;
    this.b1 = 0;
    this.b2 = 0;
    this.b3 = 0;
    this.b4 = 0;
    this.b5 = 0;
    this.b6 = 0;

    // Leaky-integrator brown noise & lowpass states
    this.brownL = 0;
    this.brownR = 0;
    this.lpL = 0;
    this.lpR = 0;

    // Slow modulation phases
    this.lfoPhase = 0;
    this.binauralPhaseL = 0;
    this.binauralPhaseR = 0;
    this.crackleEnv = 0;
    this.dropEnv = 0;

    this.port.onmessage = (event) => {
      const msg = event.data || {};
      if (typeof msg.mode === 'string') {
        this.mode = msg.mode;
      }
      if (typeof msg.gain === 'number' && Number.isFinite(msg.gain)) {
        this.targetGain = Math.max(0, Math.min(0.65, msg.gain));
      }
    };
  }

  nextRand() {
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x >>> 0;
    return (this.seed / 4294967296) * 2 - 1;
  }

  nextPink() {
    const white = this.nextRand();
    this.b0 = 0.99886 * this.b0 + white * 0.0555179;
    this.b1 = 0.99332 * this.b1 + white * 0.0750759;
    this.b2 = 0.96900 * this.b2 + white * 0.1538520;
    this.b3 = 0.86650 * this.b3 + white * 0.3104856;
    this.b4 = 0.55000 * this.b4 + white * 0.5329522;
    this.b5 = -0.7616 * this.b5 - white * 0.0168980;
    const out = this.b0 + this.b1 + this.b2 + this.b3 + this.b4 + this.b5 + this.b6 + white * 0.5362;
    this.b6 = white * 0.115926;
    return out * 0.11;
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const chL = output[0];
    const chR = output[1] || output[0];
    const sr = sampleRate || 48000;
    const twoPi = 6.283185307179586;

    const activeTarget = this.mode === 'off' ? 0 : this.targetGain;
    const smoothCoeff = 1 - Math.exp(-1 / (sr * 0.06));

    for (let i = 0; i < chL.length; i += 1) {
      this.currentGain += (activeTarget - this.currentGain) * smoothCoeff;
      if (this.currentGain < 0.00005 && activeTarget === 0) {
        chL[i] = 0;
        if (chR !== chL) chR[i] = 0;
        continue;
      }

      let sampleL = 0;
      let sampleR = 0;
      const mode = this.mode;

      if (mode === 'pink') {
        const p = this.nextPink();
        this.lpL += (p - this.lpL) * 0.18;
        sampleL = this.lpL * 0.72;
        sampleR = (this.lpL * 0.65 + p * 0.12);
      } else if (mode === 'brown') {
        const wL = this.nextRand();
        const wR = this.nextRand();
        this.brownL = (this.brownL + 0.02 * wL) / 1.02;
        this.brownR = (this.brownR + 0.02 * wR) / 1.02;
        sampleL = this.brownL * 2.1;
        sampleR = this.brownR * 2.1;
      } else if (mode === 'rain') {
        const pink = this.nextPink();
        this.lpL += (pink - this.lpL) * 0.24;
        // Soft stochastic raindrop shimmer
        if (this.nextRand() > 0.9992) {
          this.dropEnv = 0.26;
        }
        this.dropEnv *= 0.994;
        const drop = this.dropEnv * this.nextRand() * 0.45;
        sampleL = this.lpL * 0.75 + drop;
        sampleR = (this.lpL * 0.68 + pink * 0.14) - drop * 0.65;
      } else if (mode === 'ocean') {
        this.lfoPhase += twoPi * (0.11 / sr);
        if (this.lfoPhase > twoPi) this.lfoPhase -= twoPi;
        const swell = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(this.lfoPhase));
        const pink = this.nextPink();
        this.brownL = (this.brownL + 0.018 * this.nextRand()) / 1.018;
        const foam = pink * swell * 0.68;
        const surf = this.brownL * (1.5 + swell * 1.3);
        sampleL = surf * 0.55 + foam * 0.55;
        sampleR = surf * 0.52 + foam * 0.48 * (0.85 + 0.15 * Math.cos(this.lfoPhase));
      } else if (mode === 'fireplace') {
        // Warm low hearth rumble + delicate embers crackle
        this.brownL = (this.brownL + 0.024 * this.nextRand()) / 1.024;
        if (this.nextRand() > 0.99955) {
          this.crackleEnv = 0.42;
        }
        this.crackleEnv *= 0.965;
        const crackle = this.crackleEnv * this.nextRand();
        const warmth = this.brownL * 2.0;
        sampleL = warmth * 0.62 + crackle * 0.55;
        sampleR = warmth * 0.60 + crackle * 0.35;
      } else if (mode === 'forest') {
        // Gentle tree-canopy breeze with slow stereo drift
        this.lfoPhase += twoPi * (0.075 / sr);
        if (this.lfoPhase > twoPi) this.lfoPhase -= twoPi;
        const breeze = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.lfoPhase));
        const p = this.nextPink();
        this.lpL += (p - this.lpL) * 0.12;
        this.lpR += (this.lpL - this.lpR) * 0.08;
        const band = this.lpL - this.lpR;
        sampleL = band * breeze * 1.45;
        sampleR = band * (1.2 - breeze * 0.35) * 1.35;
      } else if (mode === 'binaural_alpha' || mode === 'binaural_theta') {
        // Soft warm binaural carrier + pink cushion
        const baseFreq = mode === 'binaural_alpha' ? 200.0 : 180.0;
        const beatHz = mode === 'binaural_alpha' ? 10.0 : 6.0;
        this.binauralPhaseL += twoPi * (baseFreq / sr);
        this.binauralPhaseR += twoPi * ((baseFreq + beatHz) / sr);
        if (this.binauralPhaseL > twoPi) this.binauralPhaseL -= twoPi;
        if (this.binauralPhaseR > twoPi) this.binauralPhaseR -= twoPi;
        const bed = this.nextPink() * 0.25;
        sampleL = Math.sin(this.binauralPhaseL) * 0.24 + bed;
        sampleR = Math.sin(this.binauralPhaseR) * 0.24 + bed;
      }

      const g = this.currentGain;
      chL[i] = Math.max(-0.95, Math.min(0.95, sampleL * g));
      if (chR !== chL) {
        chR[i] = Math.max(-0.95, Math.min(0.95, sampleR * g));
      }
    }

    return true;
  }
}

registerProcessor('metalearn-ambient-dsp', MetaLearnAmbientDspProcessor);
