import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AMBIENT_MODES_META,
  BGM_GENRE_META,
  FOCUS_BGM_CATALOG_16_FALLBACK,
  FOCUS_BGM_CATALOG_32,
  getFocusBgmCatalog,
  getFocusBgmCatalog16,
  resolveFocusBgmMeta,
} from '@/effects/bgmEngine';
import {
  SFX_PACKS_CATALOG_8,
  playSfx,
  type SfxEventName,
} from '@/effects/soundEngine';
import {
  analyzeFrequencyBins,
  BeatSyncEngine,
  fillSpectrumBars,
  type BeatAnalysisState,
} from '@/effects/beatSyncEngine';
import {
  buildTtsClientCacheKey,
  clampVoicePitch,
  clampVoiceRate,
  clearTtsClientCache,
  DEFAULT_NEURAL_VOICE_PACKS,
  synthesizeNeuralTts,
} from '@/lib/apiV6Audio';

describe('MetaLearn AI v6.0 — Neural TTS, 36+ Focus BGM, Pro SFX & Beat-Sync Engine', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await clearTtsClientCache();
  });

  it('ships 6 curated Neural Voice Packs and caches repeated MP3 responses client-side with zero extra server calls', async () => {
    expect(DEFAULT_NEURAL_VOICE_PACKS).toHaveLength(6);
    const ids = DEFAULT_NEURAL_VOICE_PACKS.map((v) => v.id);
    expect(ids).toEqual([
      'voice_vi_hoaimy',
      'voice_vi_namminh',
      'voice_vi_tutor',
      'voice_vi_calm',
      'voice_en_aria',
      'voice_en_guy',
    ]);

    expect(clampVoiceRate(0.2)).toBe(0.75);
    expect(clampVoiceRate(2.2)).toBe(1.5);
    expect(clampVoicePitch(-40)).toBe(-20);
    expect(clampVoicePitch(40)).toBe(20);

    const k1 = buildTtsClientCacheKey('voice_vi_hoaimy', 1.0, 0, 'Xin chào các bạn');
    const k2 = buildTtsClientCacheKey('voice_vi_hoaimy', 1.0, 0, '  Xin chào   các bạn  ');
    const k3 = buildTtsClientCacheKey('voice_vi_namminh', 1.0, 0, 'Xin chào các bạn');
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);

    const fakeMp3 = new Uint8Array(256).fill(0xaa).buffer;
    const fetchMock = vi.fn(async () =>
      new Response(fakeMp3, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'X-TTS-Cache': 'MISS',
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const first = await synthesizeNeuralTts({
      text: 'Chào mừng trở lại phiên học tập trung!',
      voiceId: 'voice_vi_hoaimy',
      rate: 1.0,
    });
    expect(first.cacheStatus).toBe('MISS');
    expect(first.buffer.byteLength).toBe(256);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const t0 = performance.now();
    const second = await synthesizeNeuralTts({
      text: 'Chào mừng trở lại phiên học tập trung!',
      voiceId: 'voice_vi_hoaimy',
      rate: 1.0,
    });
    const elapsedMs = performance.now() - t0;
    expect(second.cacheStatus).toBe('CLIENT_CACHE');
    expect(second.buffer.byteLength).toBe(256);
    expect(fetchMock).toHaveBeenCalledTimes(1); // Zero extra server call!
    expect(elapsedMs).toBeLessThan(50);
  });

  it('expands Focus BGM library to 36+ distinct tracks while preserving exact 16-track fallback compat', () => {
    expect(FOCUS_BGM_CATALOG_16_FALLBACK).toHaveLength(16);
    expect(FOCUS_BGM_CATALOG_32.length).toBeGreaterThanOrEqual(32);
    expect(new Set(FOCUS_BGM_CATALOG_32.map((t) => t.id)).size).toBe(FOCUS_BGM_CATALOG_32.length);

    const full = getFocusBgmCatalog();
    expect(full.length).toBeGreaterThanOrEqual(36);
    expect(getFocusBgmCatalog16().length).toBe(full.length);
    expect(BGM_GENRE_META.length).toBeGreaterThanOrEqual(10);
    expect(AMBIENT_MODES_META.length).toBeGreaterThanOrEqual(8);

    for (const track of full) {
      expect(track.bpm).toBeGreaterThanOrEqual(45);
      expect(track.moodLabel.length).toBeGreaterThan(0);
      expect(track.accentColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(track.scaleRatios.length).toBeGreaterThanOrEqual(3);
    }

    const resolved = resolveFocusBgmMeta('bgm_cyberpunk_mua_neon');
    expect(resolved.id).toBe('bgm_cyberpunk_mua_neon');
    expect(resolved.genre).toBe('synthwave');
  });

  it('supports all v6 Pro SFX events safely including unlock_s_ss_sss and gift_open', () => {
    expect(SFX_PACKS_CATALOG_8).toHaveLength(8);
    const proEvents: SfxEventName[] = [
      'click',
      'hover',
      'purchase',
      'equip',
      'unlock_epic',
      'unlock_s_ss_sss',
      'answer_correct',
      'answer_wrong',
      'exam_complete',
      'message_received',
      'level_up',
      'gift_open',
    ];
    for (const ev of proEvents) {
      expect(() => playSfx(ev)).not.toThrow();
    }
  });

  it('splits frequency bins into normalized Bass/Mid/Treble bands, detects beat peaks, and maps spectrum bars', () => {
    const state: BeatAnalysisState = {
      bassAvg: 0.1,
      pulse: 0,
      hue: 0.5,
      lastBeatMs: 0,
    };

    // High energy in low bass bins (0..2), quiet mid/treble
    const bassBins = new Uint8Array(128);
    bassBins[0] = 240;
    bassBins[1] = 230;
    bassBins[2] = 210;
    const bassFrame = analyzeFrequencyBins(bassBins, 48000, 256, state, 500, 1);
    expect(bassFrame.bass).toBeGreaterThan(0.8);
    expect(bassFrame.mid).toBe(0);
    expect(bassFrame.treble).toBe(0);
    expect(bassFrame.isBeat).toBe(true);
    expect(bassFrame.pulse).toBeGreaterThan(0.5);

    // High energy in treble bins (15..40)
    const trebleBins = new Uint8Array(128);
    for (let i = 16; i <= 40; i += 1) trebleBins[i] = 200;
    const trebleFrame = analyzeFrequencyBins(trebleBins, 48000, 256, state, 700, 1);
    expect(trebleFrame.treble).toBeGreaterThan(0.5);
    expect(trebleFrame.bass).toBe(0);

    // Spectrum bars mapping stays normalized within [0, 1]
    const bars = new Float32Array(14);
    fillSpectrumBars(bassBins, bars);
    expect(bars[0]).toBeGreaterThan(0.7);
    for (let i = 0; i < bars.length; i += 1) {
      expect(bars[i]).toBeGreaterThanOrEqual(0);
      expect(bars[i]).toBeLessThanOrEqual(1);
    }

    // Engine cleanly disposes without throwing
    const engine = new BeatSyncEngine();
    engine.setState(false, false);
    expect(engine.isRunning()).toBe(false);
    engine.dispose();
  });
});
