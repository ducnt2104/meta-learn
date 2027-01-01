import { describe, expect, it, beforeEach } from 'vitest';
import { buildOnboardingSteps } from '@/components/OnboardingTour';
import {
  INTERACTIVE_CLEARANCE_PX,
  computePopoverCoords,
  rectsOverlap,
  type CutoutRect,
  type RectBox,
} from '@/components/SpotlightEngine';
import {
  FALLBACK_HANDBOOK_CHAPTERS,
  HANDBOOK_CHAPTERS,
  adaptHandbookChapterForDevice,
  adaptTextForDevice,
  fuzzySearchHandbook,
} from '@/handbook/handbookData';
import {
  AUDIO_MIXER_STORAGE_KEY,
  AudioFXEngine,
  audioFXEngine,
  compileSfxRecipe,
  getAudioMixerSettings,
  getEffectiveChannelGain,
  playAlertSfx,
  playSfx,
  setAllAudioMuted,
  setAudioMixerSettings,
  setChannelVolume,
  type SfxEventName,
} from '@/effects/soundEngine';
import {
  CURATED_YOUTUBE_PRESETS,
  YouTubePlayerBridge,
  parseYouTubeUrl,
} from '@/components/audio/YouTubePlayerBridge';
import {
  LOCKDOWN_MAX_AWAY_MS,
  LOCKDOWN_MAX_VIOLATIONS,
  SURRENDER_HOLD_MS,
  applyLockdownViolation,
  evaluateSurrenderHold,
  formatClockParts,
  type LockdownStateSnapshot,
} from '@/components/focus/FocusLockdownOverlay';

describe('v8.0 Track 4 — 2-Device Onboarding & Handbook Adaptation', () => {
  it('mobile onboarding steps contain ZERO desktop keyboard shortcuts (Ctrl+K / Cmd+K / Esc / arrows)', () => {
    for (const role of ['STUDENT', 'TEACHER'] as const) {
      const mobileSteps = buildOnboardingSteps(role, false, 'mobile');
      expect(mobileSteps.length).toBeGreaterThanOrEqual(7);

      const joined = mobileSteps
        .map((s) => `${s.title} ${s.description} ${s.tip ?? ''} ${s.badge ?? ''}`)
        .join(' ');

      expect(joined).not.toMatch(/Ctrl\s*\+\s*K/i);
      expect(joined).not.toMatch(/Cmd\s*\+\s*K/i);
      expect(joined).not.toMatch(/\bEsc\b/);
      expect(joined).not.toMatch(/↑|↓/);
      expect(joined).toContain('kính lúp');
    }
  });

  it('desktop onboarding steps retain Ctrl + K and keyboard shortcut hints', () => {
    const desktopSteps = buildOnboardingSteps('STUDENT', false, 'desktop');
    const searchStep = desktopSteps.find((s) => s.id === 'onboarding-search');
    expect(searchStep).toBeDefined();
    expect(searchStep?.title).toContain('Ctrl + K');
    expect(searchStep?.description).toContain('Ctrl + K');
    expect(searchStep?.tip).toContain('Enter');
  });

  it('adapts Handbook chapters cleanly for mobile touch copy and has a complete 5-chapter TS fallback', () => {
    expect(FALLBACK_HANDBOOK_CHAPTERS).toHaveLength(5);
    expect(HANDBOOK_CHAPTERS).toHaveLength(5);

    const adaptedAll = FALLBACK_HANDBOOK_CHAPTERS.map((ch) =>
      adaptHandbookChapterForDevice(ch, 'mobile'),
    );
    const mobileText = adaptedAll
      .flatMap((ch) => [
        ch.subtitle,
        ...ch.topics.flatMap((t) => [
          t.title,
          t.summary,
          ...t.steps,
          t.tip ?? '',
          t.spotlight?.description ?? '',
          t.spotlight?.tip ?? '',
        ]),
      ])
      .join('\n');

    expect(mobileText).not.toMatch(/Ctrl\s*\+\s*K/i);
    expect(mobileText).not.toMatch(/Cmd\s*\+\s*K/i);
    expect(mobileText).not.toMatch(/\bEsc\b/);
    expect(adaptTextForDevice('Nhấn Ctrl + K để tìm nhanh', 'mobile')).not.toMatch(/Ctrl\s*\+\s*K/i);
    expect(fuzzySearchHandbook('phong thi').length).toBeGreaterThan(0);
  });
});

describe('v8.0 Track 4 — Spotlight Collision Clamping Math (360x800 & Desktop)', () => {
  it('never overlaps the cutout or interactive clearance zone at 360x800 mobile viewport', () => {
    const vw = 360;
    const vh = 800;
    const popHeight = 250;

    const testCutouts: CutoutRect[] = [
      // Top-right search icon
      { x: 264, y: 8, width: 44, height: 44 },
      // Bottom nav tab
      { x: 144, y: 728, width: 72, height: 60 },
      // Mid-upper header CTA
      { x: 20, y: 120, width: 160, height: 48 },
      // Lower floating handbook button
      { x: 292, y: 660, width: 52, height: 52 },
    ];

    for (const cutout of testCutouts) {
      const coords = computePopoverCoords(cutout, vw, vh, popHeight, { interactive: true });
      const popBox: RectBox = {
        left: coords.left,
        top: coords.top,
        width: coords.width,
        height: popHeight,
      };
      const cutBox: RectBox = {
        left: cutout.x,
        top: cutout.y,
        width: cutout.width,
        height: cutout.height,
      };

      // Stays strictly inside mobile viewport bounds
      expect(coords.left).toBeGreaterThanOrEqual(12);
      expect(coords.left + coords.width).toBeLessThanOrEqual(vw - 12);
      expect(coords.top).toBeGreaterThanOrEqual(12);
      expect(coords.top + popHeight).toBeLessThanOrEqual(vh - 12);

      // Zero overlap with cutout
      expect(rectsOverlap(popBox, cutBox, 8)).toBe(false);

      // Enforces >= 46px vertical clearance for interactive steps
      if (coords.placement === 'bottom') {
        expect(coords.top - (cutout.y + cutout.height)).toBeGreaterThanOrEqual(
          INTERACTIVE_CLEARANCE_PX,
        );
      } else if (coords.placement === 'top') {
        expect(cutout.y - (coords.top + popHeight)).toBeGreaterThanOrEqual(
          INTERACTIVE_CLEARANCE_PX,
        );
      }
    }
  });

  it('centers safely when target cutout is null', () => {
    const coords = computePopoverCoords(null, 360, 800, 260, { interactive: false });
    expect(coords.placement).toBe('center');
    expect(coords.left).toBeGreaterThanOrEqual(12);
    expect(coords.left + coords.width).toBeLessThanOrEqual(348);
  });
});

describe('v8.0 Track 4 — 4-Channel AudioFXEngine Mixer & Procedural SFX Synthesis', () => {
  beforeEach(() => {
    setAudioMixerSettings({
      masterVolume: 0.8,
      sfxVolume: 0.5,
      alertsVolume: 0.9,
      musicVolume: 0.6,
      mutedAll: false,
    });
  });

  it('computes independent 4-channel gains and respects 1-tap mutedAll', () => {
    const engine = new AudioFXEngine();
    expect(engine.getEffectiveGain('sfx')).toBeCloseTo(0.4, 5);
    expect(engine.getEffectiveGain('alerts')).toBeCloseTo(0.72, 5);
    expect(engine.getEffectiveGain('music')).toBeCloseTo(0.48, 5);

    setChannelVolume('alerts', 0.5);
    expect(getEffectiveChannelGain('alerts')).toBeCloseTo(0.4, 5);
    expect(getEffectiveChannelGain('sfx')).toBeCloseTo(0.4, 5);

    setAllAudioMuted(true);
    expect(getAudioMixerSettings().mutedAll).toBe(true);
    expect(getEffectiveChannelGain('sfx')).toBe(0);
    expect(getEffectiveChannelGain('alerts')).toBe(0);
    expect(getEffectiveChannelGain('music')).toBe(0);
    expect(AUDIO_MIXER_STORAGE_KEY).toBe('metalearn_audio_mixer_v8');
  });

  it('synthesizes all v8 Alert, Learning, Shop, Tier 1..7 ascending chimes & Chest Rarity recipes without throwing', () => {
    const allEvents: SfxEventName[] = [
      'lockdown_violation',
      'focus_start',
      'focus_end',
      'exam_warn_5m',
      'exam_warn_1m',
      'card_pickup',
      'magnet_snap',
      'correct',
      'wrong',
      'milestone_fanfare',
      'purchase_mlc',
      'purchase_mld',
      'equip_whoosh',
      'upgrade_tier_1',
      'upgrade_tier_2',
      'upgrade_tier_3',
      'upgrade_tier_4',
      'upgrade_tier_5',
      'upgrade_tier_6',
      'upgrade_tier_7',
      'chest_drumroll',
      'chest_rare',
      'chest_epic',
      'chest_legendary',
      'chest_mythic',
      'chest_supreme',
    ];

    for (const ev of allEvents) {
      const recipe = compileSfxRecipe(ev, 'sound_phim_co_blue', 0.8);
      expect(recipe.tones.length, `Recipe "${ev}" must produce oscillator tones`).toBeGreaterThan(0);
      expect(() => playSfx(ev)).not.toThrow();
    }

    expect(() => playAlertSfx('lockdown_violation')).not.toThrow();
    expect(() => audioFXEngine.playAlert('focus_start')).not.toThrow();

    // Verify Tier 1 -> Tier 7 forge chimes scale smoothly upward in peak pitch & chord richness
    const tierPeaks = ([1, 2, 3, 4, 5, 6, 7] as const).map((tier) => {
      const r = compileSfxRecipe(`upgrade_tier_${tier}` as SfxEventName);
      return Math.max(...r.tones.map((t) => t.freq));
    });
    for (let i = 1; i < tierPeaks.length; i += 1) {
      expect(tierPeaks[i]).toBeGreaterThan(tierPeaks[i - 1]);
    }
  });
});

describe('v8.0 Track 4 — YouTubePlayerBridge URL/Playlist Parser & Focus Queue', () => {
  it('parses standard videos, youtu.be short links, shorts, music.youtube, playlists, and raw IDs', () => {
    const standard = parseYouTubeUrl('https://www.youtube.com/watch?v=jfKfPfyJRdk');
    expect(standard.valid).toBe(true);
    expect(standard.videoId).toBe('jfKfPfyJRdk');
    expect(standard.kind).toBe('video');

    const shortLink = parseYouTubeUrl('https://youtu.be/5qap5aO4i9A?t=42');
    expect(shortLink.valid).toBe(true);
    expect(shortLink.videoId).toBe('5qap5aO4i9A');

    const playlist = parseYouTubeUrl(
      'https://music.youtube.com/watch?v=jfKfPfyJRdk&list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI',
    );
    expect(playlist.valid).toBe(true);
    expect(playlist.kind).toBe('playlist');
    expect(playlist.videoId).toBe('jfKfPfyJRdk');
    expect(playlist.playlistId).toBe('PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI');

    const playlistOnly = parseYouTubeUrl(
      'https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI',
    );
    expect(playlistOnly.valid).toBe(true);
    expect(playlistOnly.kind).toBe('playlist');

    const rawId = parseYouTubeUrl('7NOSDKb0HlU');
    expect(rawId.valid).toBe(true);
    expect(rawId.videoId).toBe('7NOSDKb0HlU');

    const invalidHost = parseYouTubeUrl('https://example.com/watch?v=jfKfPfyJRdk');
    expect(invalidHost.valid).toBe(false);
    expect(CURATED_YOUTUBE_PRESETS.length).toBeGreaterThanOrEqual(4);
  });

  it('enqueues, deduplicates, and removes tracks cleanly in YouTubePlayerBridge', () => {
    const bridge = new YouTubePlayerBridge();
    bridge.clearQueue();

    const first = bridge.enqueueUrl('https://youtu.be/jfKfPfyJRdk', 'Lo-fi Học Bài');
    expect(first.ok).toBe(true);
    expect(bridge.getState().queue).toHaveLength(1);

    // Duplicate video URL should not create duplicate queue rows
    const dup = bridge.enqueueUrl('https://www.youtube.com/watch?v=jfKfPfyJRdk', 'Lo-fi Học Bài');
    expect(dup.ok).toBe(true);
    expect(bridge.getState().queue).toHaveLength(1);

    const second = bridge.enqueueUrl('https://www.youtube.com/watch?v=5qap5aO4i9A', 'Piano');
    expect(second.ok).toBe(true);
    expect(bridge.getState().queue).toHaveLength(2);

    bridge.removeFromQueue(first.item!.id);
    expect(bridge.getState().queue).toHaveLength(1);
    bridge.dispose();
  });
});

describe('v8.0 Track 4 — Strict Pomodoro Lockdown & Surrender Hold Rules', () => {
  const initialActive = (): LockdownStateSnapshot => ({
    status: 'active',
    violationCount: 0,
    maxViolations: LOCKDOWN_MAX_VIOLATIONS,
    totalAwayMs: 0,
    integrityScore: 100,
    violations: [],
  });

  it('fails the session immediately upon reaching >= 3 violations', () => {
    let st = initialActive();
    st = applyLockdownViolation(st, 'tab_switch', 2000, 1000);
    expect(st.status).toBe('active');
    expect(st.violationCount).toBe(1);
    expect(st.integrityScore).toBe(70);

    st = applyLockdownViolation(st, 'fullscreen_exit', 2000, 5000);
    expect(st.status).toBe('active');
    expect(st.violationCount).toBe(2);
    expect(st.integrityScore).toBe(40);

    st = applyLockdownViolation(st, 'window_blur', 1500, 9000);
    expect(st.status).toBe('failed_violation');
    expect(st.violationCount).toBe(3);
    expect(st.integrityScore).toBe(10);
  });

  it('fails the session when cumulative away time exceeds 15 seconds even with < 3 violations', () => {
    let st = initialActive();
    st = applyLockdownViolation(st, 'tab_switch', 9000, 1000);
    expect(st.status).toBe('active');
    expect(st.totalAwayMs).toBe(9000);

    st = applyLockdownViolation(st, 'window_blur', LOCKDOWN_MAX_AWAY_MS - 8000, 12000);
    expect(st.totalAwayMs).toBe(16000);
    expect(st.status).toBe('failed_violation');
  });

  it('rejects early surrender release (< 5 seconds) and unlocks only at >= 5000ms', () => {
    expect(evaluateSurrenderHold(0)).toEqual({ unlocked: false, progressPct: 0 });
    expect(evaluateSurrenderHold(2500)).toEqual({ unlocked: false, progressPct: 50 });
    expect(evaluateSurrenderHold(4999)).toEqual({ unlocked: false, progressPct: 100 });
    expect(evaluateSurrenderHold(SURRENDER_HOLD_MS)).toEqual({ unlocked: true, progressPct: 100 });
    expect(evaluateSurrenderHold(6200)).toEqual({ unlocked: true, progressPct: 100 });
  });

  it('formats Direct Study Clock parts cleanly for both mm:ss and hh:mm:ss', () => {
    expect(formatClockParts(25 * 60)).toEqual({
      hours: '00',
      minutes: '25',
      seconds: '00',
      showHours: false,
    });
    expect(formatClockParts(3665)).toEqual({
      hours: '01',
      minutes: '01',
      seconds: '05',
      showHours: true,
    });
  });
});
