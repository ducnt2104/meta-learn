import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BGM_PACKS_CATALOG, getBgmPackById } from '@/catalog';
import {
  createDefaultAmbientLayers,
  focusBgmEngine,
  getFocusBgmCatalog,
  type AmbientDspMode,
  type AmbientLayerId,
  type AmbientLayersMap,
} from '@/effects/bgmEngine';
import {
  beatSyncEngine,
  type BeatSyncFrame,
  type BeatSyncSubscriber,
} from '@/effects/beatSyncEngine';
import {
  ensureAudioUnlocked,
  playAlertSfx as triggerAlertSfx,
  playSfx as triggerSoundEngineSfx,
  setAudioMixerSettings,
  setSoundMasterVolume,
  setSoundMuted as setEngineSoundMuted,
  type AlertSfxEventName,
  type SfxEventName,
} from '@/effects/soundEngine';
import {
  youtubePlayerBridge,
  type YouTubePlayerStateSnapshot,
  type YouTubeQueueItem,
} from '@/components/audio/YouTubePlayerBridge';
import { api, getAuthToken } from '@/lib/api';
import {
  clampVoiceRate,
  DEFAULT_NEURAL_VOICE_PACKS,
  fetchNeuralVoices,
  synthesizeNeuralTts,
  type NeuralVoicePack,
} from '@/lib/apiV6Audio';
import { audioValidateUriWasm } from '@/lib/wasm';

export const AUDIO_PREFS_STORAGE_KEY = 'metalearn_audio_prefs_v3';
export const DEFAULT_MAX_PLAYLISTS = 3;

export type AudioSourceMode = 'bgm' | 'custom_uri' | 'youtube';
export type RepeatMode = 'none' | 'one' | 'all';

export interface AudioMixerPreset {
  id: string;
  name: string;
  masterVolume: number;
  bgmVolume: number;
  ambientVolume: number;
  sfxVolume: number;
  pomodoroBellVolume: number;
  ambientLayers: AmbientLayersMap;
  sourceMode: AudioSourceMode;
  activeBgmPackId: string;
  youtubeUrl?: string | null;
  createdAt: string;
}

export interface SpeakVoiceOptions {
  voiceId?: string;
  rate?: number;
  pitch?: number;
  lang?: string;
}

export interface CustomAudioTrack {
  id: string;
  title: string;
  artist?: string;
  url: string;
  resolvedUrl?: string;
  durationSec?: number;
  sourceKind: 'direct' | 'proxy' | 'radio';
  addedAt: string;
}

export interface AudioPlaylist {
  id: string;
  name: string;
  tracks: CustomAudioTrack[];
  createdAt: string;
}

export interface AudioPrefsSnapshot {
  masterVolume: number;
  masterMuted: boolean;
  bgmVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  voiceVolume: number;
  pomodoroBellVolume: number;
  bgmMuted: boolean;
  sfxMuted: boolean;
  ambientMuted: boolean;
  voiceMuted: boolean;
  pomodoroBellMuted: boolean;
  ambientMode: AmbientDspMode;
  ambientLayers: AmbientLayersMap;
  activeBgmPackId: string;
  voicePackId: string;
  voiceRate: number;
  beatSyncEnabled: boolean;
  sourceMode: AudioSourceMode;
  youtubeUrl: string | null;
  youtubeTitle: string | null;
  mixerPresets: AudioMixerPreset[];
  repeatMode: RepeatMode;
  shuffle: boolean;
  maxPlaylists: number;
  playlists: AudioPlaylist[];
  activePlaylistId: string;
  activeTrackId: string | null;
}

export interface ResolvedAudioUriResult {
  ok: boolean;
  streamUrl?: string;
  title?: string;
  artist?: string;
  durationSec?: number;
  sourceKind?: 'direct' | 'proxy' | 'radio';
  error?: string;
}

export interface AudioContextValue {
  // Audio Mixer v2 + v8 4-Channel Core — Âm lượng tổng, Hiệu ứng, Cảnh báo kỷ luật, Nhạc nền + Môi trường & Giọng đọc
  masterVolume: number;
  masterMuted: boolean;
  bgmVolume: number;
  sfxVolume: number;
  alertsVolume: number;
  alertsMuted: boolean;
  ambientVolume: number;
  voiceVolume: number;
  pomodoroBellVolume: number;
  bgmMuted: boolean;
  sfxMuted: boolean;
  ambientMuted: boolean;
  voiceMuted: boolean;
  pomodoroBellMuted: boolean;
  ambientMode: AmbientDspMode;
  ambientLayers: AmbientLayersMap;
  setMasterVolume: (vol: number) => void;
  setMasterMuted: (muted: boolean) => void;
  setBgmVolume: (vol: number) => void;
  setSfxVolume: (vol: number) => void;
  setAlertsVolume: (vol: number) => void;
  setAlertsMuted: (muted: boolean) => void;
  setAmbientVolume: (vol: number) => void;
  setVoiceVolume: (vol: number) => void;
  setPomodoroBellVolume: (vol: number) => void;
  setBgmMuted: (muted: boolean) => void;
  setSfxMuted: (muted: boolean) => void;
  setAmbientMuted: (muted: boolean) => void;
  setVoiceMuted: (muted: boolean) => void;
  setPomodoroBellMuted: (muted: boolean) => void;
  setAmbientMode: (mode: AmbientDspMode) => void;
  setAmbientLayerEnabled: (layer: AmbientLayerId, enabled: boolean) => void;
  setAmbientLayerVolume: (layer: AmbientLayerId, volume: number) => void;
  playPomodoroBell: (kind?: 'start' | 'end') => void;
  playAlertSfx: (event: AlertSfxEventName) => void;

  // Audio Mixer Presets (save / load / delete)
  mixerPresets: AudioMixerPreset[];
  saveAudioPreset: (name: string) => { ok: boolean; preset?: AudioMixerPreset; error?: string };
  applyAudioPreset: (presetId: string) => boolean;
  deleteAudioPreset: (presetId: string) => void;

  // YouTube IFrame Player Controls & Focus Queue
  youtubeState: YouTubePlayerStateSnapshot;
  youtubeQueue: YouTubeQueueItem[];
  youtubeQueueIndex: number;
  playYouTubeUrl: (url: string, titleHint?: string) => Promise<{ ok: boolean; error?: string }>;
  enqueueYouTubeUrl: (url: string, titleHint?: string) => { ok: boolean; item?: YouTubeQueueItem; error?: string };
  removeYouTubeQueueItem: (id: string) => void;
  playYouTubeQueueIndex: (index: number) => Promise<{ ok: boolean; error?: string }>;
  clearYouTubeQueue: () => void;
  stopYouTube: () => void;

  // Global transport & active source
  sourceMode: AudioSourceMode;
  isPlaying: boolean;
  isLoadingStream: boolean;
  activeBgmPackId: string;
  activeTrack: CustomAudioTrack | null;
  currentTimeSec: number;
  durationSec: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  errorMessage: string | null;

  playBgm: (packId?: string) => void;
  pauseAudio: () => void;
  togglePlay: () => void;
  seekTo: (seconds: number) => void;
  setRepeatMode: (mode: RepeatMode) => void;
  toggleShuffle: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  clearError: () => void;
  fallbackToBgm: () => void;

  // Custom Audio Streamer & Personal Playlists
  playlists: AudioPlaylist[];
  activePlaylistId: string;
  activeTrackId: string | null;
  maxPlaylists: number;
  setActivePlaylistId: (id: string) => void;
  createPlaylist: (name: string) => { ok: boolean; playlist?: AudioPlaylist; error?: string };
  renamePlaylist: (playlistId: string, name: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (
    playlistId: string,
    track: Omit<CustomAudioTrack, 'id' | 'addedAt'>,
  ) => CustomAudioTrack | null;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  playTrack: (playlistId: string, trackId: string) => Promise<boolean>;
  resolveCustomUri: (rawUrl: string) => Promise<ResolvedAudioUriResult>;
  expandPlaylistSlots: (extraSlots: number) => void;

  // Pro SFX & Neural TTS Voice Studio
  playSfx: (event: SfxEventName, packId?: string) => void;
  speakVoice: (text: string, langOrOpts?: string | SpeakVoiceOptions) => boolean;
  stopVoice: () => void;
  voiceSpeaking: boolean;
  voiceLoading: boolean;
  voicePackId: string;
  setVoicePackId: (voiceId: string) => void;
  voiceRate: number;
  setVoiceRate: (rate: number) => void;
  availableVoices: NeuralVoicePack[];
  previewVoice: (voiceId: string) => Promise<boolean>;

  // Audio-Reactive Beat-Sync & Live Spectrum Visualizer
  beatSyncEnabled: boolean;
  setBeatSyncEnabled: (enabled: boolean) => void;
  toggleBeatSync: () => void;
  subscribeSpectrum: (cb: BeatSyncSubscriber, barCount?: number) => () => void;
  getLatestBeatFrame: () => BeatSyncFrame;
}

type WebkitAudioWindow = Window &
  typeof globalThis & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };

export function validateAudioUriFormat(rawUrl: string): {
  valid: boolean;
  normalized?: string;
  isDirectAudio?: boolean;
  error?: string;
} {
  const res = audioValidateUriWasm(rawUrl || '');
  if (!res.valid) {
    return { valid: false, error: res.reason || 'Đường dẫn âm thanh không hợp lệ.' };
  }
  return {
    valid: true,
    normalized: res.normalized_uri || rawUrl.trim(),
    isDirectAudio: Boolean(res.is_direct_audio),
  };
}

function prefersReducedMotionDefault(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function createDefaultPrefs(): AudioPrefsSnapshot {
  const defaultPlaylist: AudioPlaylist = {
    id: 'pl_focus_default',
    name: 'Nhạc học tập của tôi',
    tracks: [],
    createdAt: new Date().toISOString(),
  };
  return {
    masterVolume: 0.85,
    masterMuted: false,
    bgmVolume: 0.35,
    sfxVolume: 0.45,
    ambientVolume: 0.35,
    voiceVolume: 0.88,
    pomodoroBellVolume: 0.7,
    bgmMuted: false,
    sfxMuted: false,
    ambientMuted: false,
    voiceMuted: false,
    pomodoroBellMuted: false,
    ambientMode: 'off',
    ambientLayers: createDefaultAmbientLayers(),
    activeBgmPackId: BGM_PACKS_CATALOG[2]?.id ?? BGM_PACKS_CATALOG[0]?.id ?? 'bgm_lofi_hoc_tap',
    voicePackId: DEFAULT_NEURAL_VOICE_PACKS[0].id,
    voiceRate: 1.0,
    beatSyncEnabled: !prefersReducedMotionDefault(),
    sourceMode: 'bgm',
    youtubeUrl: null,
    youtubeTitle: null,
    mixerPresets: [],
    repeatMode: 'all',
    shuffle: false,
    maxPlaylists: DEFAULT_MAX_PLAYLISTS,
    playlists: [defaultPlaylist],
    activePlaylistId: defaultPlaylist.id,
    activeTrackId: null,
  };
}

function isKnownBgmId(id?: string): boolean {
  if (!id) return false;
  if (getBgmPackById(id)) return true;
  return getFocusBgmCatalog().some((b) => b.id === id);
}

function isKnownVoiceId(id?: string): boolean {
  if (!id) return false;
  return DEFAULT_NEURAL_VOICE_PACKS.some((v) => v.id === id);
}

function clamp01(val: unknown, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function mergeAmbientLayers(raw: unknown): AmbientLayersMap {
  const def = createDefaultAmbientLayers();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, { enabled?: unknown; volume?: unknown }>;
  for (const key of Object.keys(def) as AmbientLayerId[]) {
    const entry = obj[key];
    if (entry && typeof entry === 'object') {
      def[key] = {
        enabled: Boolean(entry.enabled),
        volume: clamp01(entry.volume, def[key].volume),
      };
    }
  }
  return def;
}

function loadSavedPrefs(): AudioPrefsSnapshot {
  const fallback = createDefaultPrefs();
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AudioPrefsSnapshot>;
    const playlists =
      Array.isArray(parsed.playlists) && parsed.playlists.length > 0
        ? parsed.playlists
        : fallback.playlists;
    const activePlaylistId = playlists.some((p) => p.id === parsed.activePlaylistId)
      ? (parsed.activePlaylistId as string)
      : playlists[0].id;
    const sourceMode: AudioSourceMode =
      parsed.sourceMode === 'custom_uri' || parsed.sourceMode === 'youtube'
        ? parsed.sourceMode
        : 'bgm';
    return {
      masterVolume: clamp01(parsed.masterVolume, fallback.masterVolume),
      masterMuted: Boolean(parsed.masterMuted),
      bgmVolume: clamp01(parsed.bgmVolume, fallback.bgmVolume),
      sfxVolume: clamp01(parsed.sfxVolume, fallback.sfxVolume),
      ambientVolume: clamp01(parsed.ambientVolume, fallback.ambientVolume),
      voiceVolume: clamp01(parsed.voiceVolume, fallback.voiceVolume),
      pomodoroBellVolume: clamp01(parsed.pomodoroBellVolume, fallback.pomodoroBellVolume),
      bgmMuted: Boolean(parsed.bgmMuted),
      sfxMuted: Boolean(parsed.sfxMuted),
      ambientMuted: Boolean(parsed.ambientMuted),
      voiceMuted: Boolean(parsed.voiceMuted),
      pomodoroBellMuted: Boolean(parsed.pomodoroBellMuted),
      ambientMode: (parsed.ambientMode as AmbientDspMode) || 'off',
      ambientLayers: mergeAmbientLayers(parsed.ambientLayers),
      activeBgmPackId:
        parsed.activeBgmPackId && isKnownBgmId(parsed.activeBgmPackId)
          ? parsed.activeBgmPackId
          : fallback.activeBgmPackId,
      voicePackId:
        parsed.voicePackId && isKnownVoiceId(parsed.voicePackId)
          ? parsed.voicePackId
          : fallback.voicePackId,
      voiceRate: clampVoiceRate(parsed.voiceRate),
      beatSyncEnabled:
        typeof parsed.beatSyncEnabled === 'boolean'
          ? parsed.beatSyncEnabled
          : fallback.beatSyncEnabled,
      sourceMode,
      youtubeUrl: typeof parsed.youtubeUrl === 'string' ? parsed.youtubeUrl : null,
      youtubeTitle: typeof parsed.youtubeTitle === 'string' ? parsed.youtubeTitle : null,
      mixerPresets: Array.isArray(parsed.mixerPresets) ? parsed.mixerPresets.slice(0, 12) : [],
      repeatMode:
        parsed.repeatMode === 'none' || parsed.repeatMode === 'one' || parsed.repeatMode === 'all'
          ? parsed.repeatMode
          : 'all',
      shuffle: Boolean(parsed.shuffle),
      maxPlaylists: Math.max(DEFAULT_MAX_PLAYLISTS, Number(parsed.maxPlaylists) || DEFAULT_MAX_PLAYLISTS),
      playlists,
      activePlaylistId,
      activeTrackId: typeof parsed.activeTrackId === 'string' ? parsed.activeTrackId : null,
    };
  } catch {
    return fallback;
  }
}

function inferTitleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const seg = parsed.pathname.split('/').filter(Boolean).pop();
    if (seg) {
      return (
        decodeURIComponent(seg)
          .replace(/\.[a-z0-9]{2,5}$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim() || parsed.hostname
      );
    }
    return parsed.hostname;
  } catch {
    return 'Âm thanh tùy chỉnh';
  }
}

const AudioContextReact = createContext<AudioContextValue | null>(null);

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<AudioPrefsSnapshot>(loadSavedPrefs);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingStream, setIsLoadingStream] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [voiceSpeaking, setVoiceSpeaking] = useState(false);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [youtubeState, setYoutubeState] = useState<YouTubePlayerStateSnapshot>(() =>
    youtubePlayerBridge.getState(),
  );
  const [availableVoices, setAvailableVoices] = useState<NeuralVoicePack[]>(() => [
    ...DEFAULT_NEURAL_VOICE_PACKS,
  ]);

  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const voicesRef = useRef(availableVoices);
  voicesRef.current = availableVoices;

  // Dedicated Neural TTS playback refs (Web Audio GainNode + HTMLAudioElement fallback)
  const voiceCtxRef = useRef<AudioContext | null>(null);
  const voiceGainRef = useRef<GainNode | null>(null);
  const voiceSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const voiceElRef = useRef<HTMLAudioElement | null>(null);
  const voiceBlobUrlRef = useRef<string | null>(null);
  const voiceAbortRef = useRef<AbortController | null>(null);
  const voiceReqIdRef = useRef(0);

  // Ensure Web Audio unlocks on first user gesture & fetch live voice catalog
  useEffect(() => {
    ensureAudioUnlocked();
    const ac = new AbortController();
    void fetchNeuralVoices(ac.signal).then((voices) => {
      if (!ac.signal.aborted && voices.length > 0) {
        setAvailableVoices(voices);
      }
    });
    return () => ac.abort();
  }, []);

  // Subscribe to YouTube IFrame Player Bridge live state
  useEffect(() => {
    return youtubePlayerBridge.subscribe((snap) => {
      setYoutubeState(snap);
      if (prefsRef.current.sourceMode === 'youtube') {
        setIsPlaying(snap.isPlaying);
        setIsLoadingStream(snap.isBuffering);
        setCurrentTimeSec(snap.currentTimeSec);
        setDurationSec(snap.durationSec);
        if (snap.errorMessage) {
          setErrorMessage(snap.errorMessage);
        }
        if (snap.title && snap.title !== prefsRef.current.youtubeTitle) {
          setPrefs((p) => (p.youtubeTitle === snap.title ? p : { ...p, youtubeTitle: snap.title }));
        }
      }
    });
  }, []);

  // Sync 4-channel AudioFXEngine settings (master, sfx, alerts, music, mutedAll)
  useEffect(() => {
    const masterGain = prefs.masterMuted ? 0 : prefs.masterVolume;
    setSoundMasterVolume(prefs.sfxVolume * masterGain);
    setEngineSoundMuted(prefs.masterMuted || prefs.sfxMuted);
    setAudioMixerSettings({
      masterVolume: prefs.masterVolume,
      sfxVolume: prefs.sfxMuted ? 0 : prefs.sfxVolume,
      alertsVolume: prefs.pomodoroBellMuted ? 0 : prefs.pomodoroBellVolume,
      musicVolume: prefs.bgmMuted ? 0 : prefs.bgmVolume,
      mutedAll: prefs.masterMuted,
    });
  }, [
    prefs.masterVolume,
    prefs.masterMuted,
    prefs.sfxVolume,
    prefs.sfxMuted,
    prefs.pomodoroBellVolume,
    prefs.pomodoroBellMuted,
    prefs.bgmVolume,
    prefs.bgmMuted,
  ]);

  // Sync BGM, HTMLAudio & YouTube volume + mute (scaled by Master Volume)
  useEffect(() => {
    const masterGain = prefs.masterMuted ? 0 : prefs.masterVolume;
    const effBgmVol = prefs.bgmVolume * masterGain;
    const effBgmMuted = prefs.masterMuted || prefs.bgmMuted;
    focusBgmEngine.setVolume(effBgmVol);
    focusBgmEngine.setMuted(effBgmMuted);
    youtubePlayerBridge.setVolume01(effBgmVol, effBgmMuted);
    if (htmlAudioRef.current) {
      htmlAudioRef.current.volume = effBgmMuted ? 0 : effBgmVol;
      htmlAudioRef.current.muted = effBgmMuted;
    }
  }, [prefs.masterVolume, prefs.masterMuted, prefs.bgmVolume, prefs.bgmMuted]);

  // Sync Ambient single-mode & multi-layer mixer (scaled by Master Volume)
  useEffect(() => {
    const masterGain = prefs.masterMuted ? 0 : prefs.masterVolume;
    focusBgmEngine.setAmbientVolume(prefs.ambientVolume * masterGain);
    focusBgmEngine.setAmbientMuted(prefs.masterMuted || prefs.ambientMuted);
    focusBgmEngine.syncAmbientLayers(prefs.ambientLayers);
  }, [
    prefs.masterVolume,
    prefs.masterMuted,
    prefs.ambientVolume,
    prefs.ambientMuted,
    prefs.ambientLayers,
  ]);

  // Sync repeat mode into YouTube bridge
  useEffect(() => {
    youtubePlayerBridge.setRepeatMode(prefs.repeatMode);
  }, [prefs.repeatMode]);

  // Sync Voice channel gain live
  useEffect(() => {
    const masterGain = prefs.masterMuted ? 0 : prefs.masterVolume;
    const vol = prefs.masterMuted || prefs.voiceMuted ? 0 : clamp01(prefs.voiceVolume * masterGain, 0.88);
    if (voiceGainRef.current && voiceCtxRef.current && voiceCtxRef.current.state !== 'closed') {
      try {
        voiceGainRef.current.gain.setTargetAtTime(vol, voiceCtxRef.current.currentTime, 0.03);
      } catch {
        voiceGainRef.current.gain.value = vol;
      }
    }
    if (voiceElRef.current) {
      voiceElRef.current.volume = vol;
      voiceElRef.current.muted = prefs.voiceMuted;
    }
  }, [prefs.voiceVolume, prefs.voiceMuted]);

  // Sync Audio-Reactive Beat-Sync loop with play state & toggle
  useEffect(() => {
    beatSyncEngine.setState(isPlaying, prefs.beatSyncEnabled);
  }, [isPlaying, prefs.beatSyncEnabled]);

  // Persist locally + debounced sync to backend when authenticated
  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
      }
    } catch {
      // ignore storage quota errors
    }

    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    if (typeof window !== 'undefined' && getAuthToken()) {
      syncTimerRef.current = window.setTimeout(() => {
        api
          .put('/api/economy/audio-prefs', {
            master_volume: prefs.masterVolume,
            bgm_volume: prefs.bgmVolume,
            ambient_volume: prefs.ambientVolume,
            sfx_volume: prefs.sfxVolume,
            voice_volume: prefs.voiceVolume,
            pomodoro_bell_volume: prefs.pomodoroBellVolume,
            bgm_muted: prefs.bgmMuted,
            sfx_muted: prefs.sfxMuted,
            voice_muted: prefs.voiceMuted,
            ambient_layers: prefs.ambientLayers,
            mixer_presets: prefs.mixerPresets,
            youtube_url: prefs.youtubeUrl,
            active_bgm_pack: prefs.activeBgmPackId,
            max_playlists: prefs.maxPlaylists,
            playlists: prefs.playlists.map((pl) => ({
              id: pl.id,
              name: pl.name,
              tracks: pl.tracks.map((tr) => ({
                id: tr.id,
                title: tr.title,
                artist: tr.artist ?? '',
                url: tr.url,
                source_kind: tr.sourceKind,
              })),
            })),
          })
          .catch(() => {
            // Keep local persistence intact if backend unavailable or offline
          });
      }, 1200);
    }
    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [prefs]);

  const activePlaylist = useMemo(
    () => prefs.playlists.find((p) => p.id === prefs.activePlaylistId) ?? prefs.playlists[0],
    [prefs.playlists, prefs.activePlaylistId],
  );

  const activeTrack = useMemo(() => {
    if (!activePlaylist || !prefs.activeTrackId) return null;
    return activePlaylist.tracks.find((t) => t.id === prefs.activeTrackId) ?? null;
  }, [activePlaylist, prefs.activeTrackId]);

  const stopHtmlAudio = useCallback(() => {
    const el = htmlAudioRef.current;
    if (!el) return;
    try {
      el.pause();
    } catch {
      // ignore
    }
  }, []);

  const playBgm = useCallback(
    (packId?: string) => {
      const targetId = packId && isKnownBgmId(packId) ? packId : prefsRef.current.activeBgmPackId;
      stopHtmlAudio();
      youtubePlayerBridge.pause();
      setErrorMessage(null);
      setIsLoadingStream(false);
      setPrefs((prev) => ({
        ...prev,
        activeBgmPackId: targetId,
        sourceMode: 'bgm',
      }));
      const started = focusBgmEngine.start(targetId, 1.5);
      if (started) {
        beatSyncEngine.attachAnalyser(focusBgmEngine.getAnalyserNode());
      }
      setIsPlaying(started);
    },
    [stopHtmlAudio],
  );

  const playYouTubeUrl = useCallback(
    async (rawUrl: string, titleHint?: string): Promise<{ ok: boolean; error?: string }> => {
      focusBgmEngine.stop(0.2);
      stopHtmlAudio();
      setErrorMessage(null);
      setIsLoadingStream(true);
      setPrefs((prev) => ({
        ...prev,
        sourceMode: 'youtube',
        youtubeUrl: rawUrl.trim(),
        youtubeTitle: titleHint?.trim() || prev.youtubeTitle || 'YouTube Học Tập',
      }));
      const masterGain = prefsRef.current.masterMuted ? 0 : prefsRef.current.masterVolume;
      youtubePlayerBridge.setVolume01(
        prefsRef.current.bgmVolume * masterGain,
        prefsRef.current.masterMuted || prefsRef.current.bgmMuted,
      );
      const res = await youtubePlayerBridge.playUrl(rawUrl, titleHint);
      if (!res.ok) {
        setIsLoadingStream(false);
        setIsPlaying(false);
        setErrorMessage(res.error || 'Không thể phát đường dẫn YouTube này.');
      }
      return res;
    },
    [stopHtmlAudio],
  );

  const enqueueYouTubeUrl = useCallback((rawUrl: string, titleHint?: string) => {
    return youtubePlayerBridge.enqueueUrl(rawUrl, titleHint);
  }, []);

  const removeYouTubeQueueItem = useCallback((id: string) => {
    youtubePlayerBridge.removeFromQueue(id);
  }, []);

  const playYouTubeQueueIndex = useCallback(
    async (index: number): Promise<{ ok: boolean; error?: string }> => {
      focusBgmEngine.stop(0.2);
      stopHtmlAudio();
      setErrorMessage(null);
      setIsLoadingStream(true);
      setPrefs((prev) => ({ ...prev, sourceMode: 'youtube' }));
      const masterGain = prefsRef.current.masterMuted ? 0 : prefsRef.current.masterVolume;
      youtubePlayerBridge.setVolume01(
        prefsRef.current.bgmVolume * masterGain,
        prefsRef.current.masterMuted || prefsRef.current.bgmMuted,
      );
      const res = await youtubePlayerBridge.playQueueIndex(index);
      if (!res.ok) {
        setIsLoadingStream(false);
        setIsPlaying(false);
        setErrorMessage(res.error || 'Không thể phát video YouTube này.');
      }
      return res;
    },
    [stopHtmlAudio],
  );

  const clearYouTubeQueue = useCallback(() => {
    youtubePlayerBridge.clearQueue();
  }, []);

  const stopYouTube = useCallback(() => {
    youtubePlayerBridge.pause();
    if (prefsRef.current.sourceMode === 'youtube') {
      setIsPlaying(false);
      setIsLoadingStream(false);
    }
  }, []);

  const setAmbientMode = useCallback((mode: AmbientDspMode) => {
    setPrefs((prev) => ({ ...prev, ambientMode: mode }));
    focusBgmEngine.setAmbientMode(mode);
  }, []);

  const setAmbientLayerEnabled = useCallback((layer: AmbientLayerId, enabled: boolean) => {
    setPrefs((prev) => ({
      ...prev,
      ambientMuted: enabled ? false : prev.ambientMuted,
      ambientLayers: {
        ...prev.ambientLayers,
        [layer]: { ...prev.ambientLayers[layer], enabled: Boolean(enabled) },
      },
    }));
  }, []);

  const setAmbientLayerVolume = useCallback((layer: AmbientLayerId, volume: number) => {
    const v = clamp01(volume, 0.4);
    setPrefs((prev) => ({
      ...prev,
      ambientMuted: v > 0 ? false : prev.ambientMuted,
      ambientLayers: {
        ...prev.ambientLayers,
        [layer]: {
          enabled: v > 0 ? true : prev.ambientLayers[layer].enabled,
          volume: v,
        },
      },
    }));
  }, []);

  const playPomodoroBell = useCallback((kind: 'start' | 'end' = 'end') => {
    if (prefsRef.current.masterMuted || prefsRef.current.pomodoroBellMuted) return;
    triggerAlertSfx(kind === 'start' ? 'focus_start' : 'focus_end', {
      volume: prefsRef.current.pomodoroBellVolume,
    });
  }, []);

  const playAlertSfx = useCallback((event: AlertSfxEventName) => {
    if (prefsRef.current.masterMuted || prefsRef.current.pomodoroBellMuted) return;
    triggerAlertSfx(event, { volume: prefsRef.current.pomodoroBellVolume });
  }, []);

  const saveAudioPreset = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) {
      return { ok: false, error: 'Tên cấu hình âm thanh không được để trống.' };
    }
    const p = prefsRef.current;
    const created: AudioMixerPreset = {
      id: `preset_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: clean.slice(0, 48),
      masterVolume: p.masterVolume,
      bgmVolume: p.bgmVolume,
      ambientVolume: p.ambientVolume,
      sfxVolume: p.sfxVolume,
      pomodoroBellVolume: p.pomodoroBellVolume,
      ambientLayers: {
        rain: { ...p.ambientLayers.rain },
        cafe: { ...p.ambientLayers.cafe },
        waves: { ...p.ambientLayers.waves },
        whitenoise: { ...p.ambientLayers.whitenoise },
        campfire: { ...p.ambientLayers.campfire },
      },
      sourceMode: p.sourceMode,
      activeBgmPackId: p.activeBgmPackId,
      youtubeUrl: p.youtubeUrl,
      createdAt: new Date().toISOString(),
    };
    setPrefs((prev) => ({
      ...prev,
      mixerPresets: [created, ...prev.mixerPresets].slice(0, 12),
    }));
    return { ok: true, preset: created };
  }, []);

  const applyAudioPreset = useCallback(
    (presetId: string): boolean => {
      const target = prefsRef.current.mixerPresets.find((x) => x.id === presetId);
      if (!target) return false;
      setPrefs((prev) => ({
        ...prev,
        masterVolume: clamp01(target.masterVolume, prev.masterVolume),
        bgmVolume: clamp01(target.bgmVolume, prev.bgmVolume),
        ambientVolume: clamp01(target.ambientVolume, prev.ambientVolume),
        sfxVolume: clamp01(target.sfxVolume, prev.sfxVolume),
        pomodoroBellVolume: clamp01(target.pomodoroBellVolume, prev.pomodoroBellVolume),
        ambientLayers: mergeAmbientLayers(target.ambientLayers),
        activeBgmPackId: isKnownBgmId(target.activeBgmPackId)
          ? target.activeBgmPackId
          : prev.activeBgmPackId,
        sourceMode: target.sourceMode,
        youtubeUrl: target.youtubeUrl ?? prev.youtubeUrl,
      }));
      if (target.sourceMode === 'youtube' && target.youtubeUrl) {
        void playYouTubeUrl(target.youtubeUrl);
      } else if (target.sourceMode === 'bgm') {
        playBgm(target.activeBgmPackId);
      }
      return true;
    },
    [playBgm, playYouTubeUrl],
  );

  const deleteAudioPreset = useCallback((presetId: string) => {
    setPrefs((prev) => ({
      ...prev,
      mixerPresets: prev.mixerPresets.filter((x) => x.id !== presetId),
    }));
  }, []);

  const pauseAudio = useCallback(() => {
    focusBgmEngine.stop(0.25);
    stopHtmlAudio();
    youtubePlayerBridge.pause();
    setIsPlaying(false);
    setIsLoadingStream(false);
  }, [stopHtmlAudio]);

  const resolveCustomUri = useCallback(async (rawUrl: string): Promise<ResolvedAudioUriResult> => {
    const check = validateAudioUriFormat(rawUrl);
    if (!check.valid || !check.normalized) {
      return { ok: false, error: check.error || 'Đường dẫn âm thanh không hợp lệ.' };
    }

    try {
      const res = await api.post<{
        stream_url?: string;
        proxy_url?: string;
        token?: string;
        title?: string;
        artist?: string;
        duration_sec?: number;
        source_kind?: 'direct' | 'proxy' | 'radio';
      }>('/api/audio/resolve', { url: check.normalized });

      const resolvedStream =
        res.proxy_url ||
        (res.token ? `/api/audio/proxy?token=${encodeURIComponent(res.token)}` : undefined) ||
        res.stream_url;

      if (resolvedStream) {
        return {
          ok: true,
          streamUrl: resolvedStream,
          title: res.title || inferTitleFromUrl(check.normalized),
          artist: res.artist,
          durationSec: res.duration_sec,
          sourceKind: res.source_kind || (res.token ? 'proxy' : 'direct'),
        };
      }
    } catch (err) {
      if (!check.isDirectAudio) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Không thể giải mã liên kết này. Hãy dùng link âm thanh trực tiếp (.mp3, .ogg, .m4a, .wav) hoặc chuyển sang nhạc nền tích hợp.';
        return { ok: false, error: msg };
      }
    }

    if (check.isDirectAudio) {
      return {
        ok: true,
        streamUrl: check.normalized,
        title: inferTitleFromUrl(check.normalized),
        sourceKind: 'direct',
      };
    }

    return {
      ok: false,
      error: 'Liên kết không chứa luồng âm thanh trực tiếp. Bạn có thể chuyển sang Nhạc nền Tập trung tích hợp.',
    };
  }, []);

  const ensureHtmlAudio = useCallback((): HTMLAudioElement | null => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!htmlAudioRef.current) {
      const el = new Audio();
      el.preload = 'metadata';
      el.crossOrigin = 'anonymous';
      el.volume = prefsRef.current.bgmMuted ? 0 : prefsRef.current.bgmVolume;
      el.muted = prefsRef.current.bgmMuted;
      htmlAudioRef.current = el;
    }
    return htmlAudioRef.current;
  }, []);

  const playTrack = useCallback(
    async (playlistId: string, trackId: string): Promise<boolean> => {
      const pl = prefsRef.current.playlists.find((p) => p.id === playlistId);
      const track = pl?.tracks.find((t) => t.id === trackId);
      if (!pl || !track) return false;

      focusBgmEngine.stop(0.2);
      youtubePlayerBridge.pause();
      setErrorMessage(null);
      setIsLoadingStream(true);
      setCurrentTimeSec(0);
      setDurationSec(track.durationSec ?? 0);
      setPrefs((prev) => ({
        ...prev,
        sourceMode: 'custom_uri',
        activePlaylistId: playlistId,
        activeTrackId: trackId,
      }));

      let streamUrl = track.resolvedUrl || track.url;
      if (!track.resolvedUrl) {
        const resolved = await resolveCustomUri(track.url);
        if (!resolved.ok || !resolved.streamUrl) {
          setIsLoadingStream(false);
          setIsPlaying(false);
          setErrorMessage(
            resolved.error || 'Không thể phát liên kết âm thanh này. Hãy thử nhạc nền tích hợp.',
          );
          return false;
        }
        streamUrl = resolved.streamUrl;
        setPrefs((prev) => ({
          ...prev,
          playlists: prev.playlists.map((item) =>
            item.id === playlistId
              ? {
                  ...item,
                  tracks: item.tracks.map((tr) =>
                    tr.id === trackId
                      ? {
                          ...tr,
                          resolvedUrl: streamUrl,
                          sourceKind: resolved.sourceKind ?? tr.sourceKind,
                          durationSec: resolved.durationSec ?? tr.durationSec,
                        }
                      : tr,
                  ),
                }
              : item,
          ),
        }));
      }

      const audioEl = ensureHtmlAudio();
      if (!audioEl) {
        setIsLoadingStream(false);
        setErrorMessage('Trình duyệt hiện tại không hỗ trợ phát luồng âm thanh này.');
        return false;
      }

      try {
        audioEl.src = streamUrl;
        audioEl.volume = prefsRef.current.bgmMuted ? 0 : prefsRef.current.bgmVolume;
        audioEl.muted = prefsRef.current.bgmMuted;

        // Attach HTMLAudioElement to shared AnalyserNode so Beat-Sync reacts to custom streams too!
        const analyser = focusBgmEngine.attachHtmlAudioElement(audioEl);
        if (analyser) {
          beatSyncEngine.attachAnalyser(analyser);
        }

        await audioEl.play();
        setIsPlaying(true);
        setIsLoadingStream(false);

        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          try {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: track.title,
              artist: track.artist || 'MetaLearn AI',
              album: pl.name,
            });
          } catch {
            // MediaMetadata optional
          }
        }
        return true;
      } catch {
        setIsLoadingStream(false);
        setIsPlaying(false);
        setErrorMessage(
          'Nguồn âm thanh hiện không khả dụng hoặc đã hết hạn. Chuyển nhanh sang Nhạc nền Tập trung?',
        );
        return false;
      }
    },
    [ensureHtmlAudio, resolveCustomUri],
  );

  const nextTrack = useCallback(() => {
    if (prefsRef.current.sourceMode === 'youtube') {
      youtubePlayerBridge.next();
      return;
    }
    const pl = prefsRef.current.playlists.find((p) => p.id === prefsRef.current.activePlaylistId);
    if (!pl || pl.tracks.length === 0) return;
    const curIdx = pl.tracks.findIndex((t) => t.id === prefsRef.current.activeTrackId);
    let nextIdx = 0;
    if (prefsRef.current.shuffle && pl.tracks.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * pl.tracks.length);
      } while (nextIdx === curIdx);
    } else if (curIdx >= 0) {
      nextIdx = (curIdx + 1) % pl.tracks.length;
    }
    void playTrack(pl.id, pl.tracks[nextIdx].id);
  }, [playTrack]);

  const prevTrack = useCallback(() => {
    if (prefsRef.current.sourceMode === 'youtube') {
      youtubePlayerBridge.prev();
      return;
    }
    const pl = prefsRef.current.playlists.find((p) => p.id === prefsRef.current.activePlaylistId);
    if (!pl || pl.tracks.length === 0) return;
    const curIdx = pl.tracks.findIndex((t) => t.id === prefsRef.current.activeTrackId);
    const prevIdx = curIdx > 0 ? curIdx - 1 : pl.tracks.length - 1;
    void playTrack(pl.id, pl.tracks[prevIdx].id);
  }, [playTrack]);

  // Attach HTMLAudio playback events
  useEffect(() => {
    const audioEl = ensureHtmlAudio();
    if (!audioEl) return;

    const onTimeUpdate = () => setCurrentTimeSec(audioEl.currentTime || 0);
    const onDuration = () => {
      if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
        setDurationSec(audioEl.duration);
      }
    };
    const onEnded = () => {
      if (prefsRef.current.repeatMode === 'one') {
        audioEl.currentTime = 0;
        void audioEl.play().catch(() => {});
        return;
      }
      if (prefsRef.current.repeatMode === 'all') {
        nextTrack();
      } else {
        setIsPlaying(false);
      }
    };
    const onError = () => {
      setIsLoadingStream(false);
      setIsPlaying(false);
      setErrorMessage(
        'Không thể tải luồng âm thanh này (lỗi mạng hoặc định dạng). Bạn có thể chuyển sang Nhạc nền Tập trung.',
      );
    };

    audioEl.addEventListener('timeupdate', onTimeUpdate);
    audioEl.addEventListener('loadedmetadata', onDuration);
    audioEl.addEventListener('durationchange', onDuration);
    audioEl.addEventListener('ended', onEnded);
    audioEl.addEventListener('error', onError);

    return () => {
      audioEl.removeEventListener('timeupdate', onTimeUpdate);
      audioEl.removeEventListener('loadedmetadata', onDuration);
      audioEl.removeEventListener('durationchange', onDuration);
      audioEl.removeEventListener('ended', onEnded);
      audioEl.removeEventListener('error', onError);
    };
  }, [ensureHtmlAudio, nextTrack]);

  // ---- Neural TTS Voice Engine (Primary: /api/audio/tts + Client Cache; Offline-only silent fallback) ----
  const revokeVoiceBlobUrl = useCallback(() => {
    if (voiceBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(voiceBlobUrlRef.current);
      } catch {
        // ignore
      }
      voiceBlobUrlRef.current = null;
    }
  }, []);

  const stopVoice = useCallback(() => {
    voiceReqIdRef.current += 1;
    if (voiceAbortRef.current) {
      voiceAbortRef.current.abort();
      voiceAbortRef.current = null;
    }
    if (voiceSourceRef.current) {
      try {
        voiceSourceRef.current.onended = null;
        voiceSourceRef.current.stop();
        voiceSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      voiceSourceRef.current = null;
    }
    if (voiceElRef.current) {
      try {
        voiceElRef.current.pause();
        voiceElRef.current.src = '';
      } catch {
        // ignore
      }
    }
    revokeVoiceBlobUrl();
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    setVoiceLoading(false);
    setVoiceSpeaking(false);
  }, [revokeVoiceBlobUrl]);

  const ensureVoiceAudioGraph = useCallback((): {
    ctx: AudioContext;
    gain: GainNode;
  } | null => {
    if (typeof window === 'undefined') return null;
    const w = window as WebkitAudioWindow;
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    try {
      if (!voiceCtxRef.current || voiceCtxRef.current.state === 'closed') {
        const ctx = new Ctor();
        const gain = ctx.createGain();
        gain.gain.value = prefsRef.current.voiceMuted
          ? 0
          : clamp01(prefsRef.current.voiceVolume, 0.88);
        gain.connect(ctx.destination);
        voiceCtxRef.current = ctx;
        voiceGainRef.current = gain;
      }
      if (voiceCtxRef.current.state === 'suspended') {
        void voiceCtxRef.current.resume().catch(() => {});
      }
      return voiceGainRef.current
        ? { ctx: voiceCtxRef.current, gain: voiceGainRef.current }
        : null;
    } catch {
      return null;
    }
  }, []);

  const playVoiceMp3Buffer = useCallback(
    async (buffer: ArrayBuffer, reqId: number): Promise<boolean> => {
      if (reqId !== voiceReqIdRef.current) return false;
      const vol = prefsRef.current.voiceMuted ? 0 : clamp01(prefsRef.current.voiceVolume, 0.88);

      // 1. Primary playback via Web Audio GainNode (precise volume control + instant start)
      const graph = ensureVoiceAudioGraph();
      if (graph) {
        try {
          if (graph.ctx.state === 'suspended') {
            await graph.ctx.resume().catch(() => {});
          }
          const decoded = await graph.ctx.decodeAudioData(buffer.slice(0));
          if (reqId !== voiceReqIdRef.current) return false;
          graph.gain.gain.value = vol;
          const src = graph.ctx.createBufferSource();
          src.buffer = decoded;
          src.connect(graph.gain);
          voiceSourceRef.current = src;
          setVoiceLoading(false);
          setVoiceSpeaking(true);
          src.onended = () => {
            try {
              src.disconnect();
            } catch {
              // ignore
            }
            if (voiceSourceRef.current === src) {
              voiceSourceRef.current = null;
            }
            if (reqId === voiceReqIdRef.current) {
              setVoiceSpeaking(false);
            }
          };
          src.start(0);
          return true;
        } catch {
          // Fall through cleanly to HTMLAudioElement playback
        }
      }

      // 2. Fallback via HTMLAudioElement Blob URL (revoked cleanly on finish/stop)
      if (typeof Audio === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
        return false;
      }
      try {
        if (reqId !== voiceReqIdRef.current) return false;
        revokeVoiceBlobUrl();
        const blob = new Blob([buffer], { type: 'audio/mpeg' });
        const objectUrl = URL.createObjectURL(blob);
        voiceBlobUrlRef.current = objectUrl;
        const el = voiceElRef.current ?? new Audio();
        voiceElRef.current = el;
        el.src = objectUrl;
        el.volume = vol;
        el.muted = prefsRef.current.voiceMuted;
        el.onended = () => {
          revokeVoiceBlobUrl();
          if (reqId === voiceReqIdRef.current) setVoiceSpeaking(false);
        };
        el.onerror = () => {
          revokeVoiceBlobUrl();
          if (reqId === voiceReqIdRef.current) {
            setVoiceLoading(false);
            setVoiceSpeaking(false);
          }
        };
        await el.play();
        if (reqId !== voiceReqIdRef.current) {
          el.pause();
          revokeVoiceBlobUrl();
          return false;
        }
        setVoiceLoading(false);
        setVoiceSpeaking(true);
        return true;
      } catch {
        revokeVoiceBlobUrl();
        return false;
      }
    },
    [ensureVoiceAudioGraph, revokeVoiceBlobUrl],
  );

  const speakOfflineFallbackSilent = useCallback((text: string, lang: string, rate: number): boolean => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      return false;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.volume = clamp01(prefsRef.current.voiceVolume, 0.88);
      utter.rate = clampVoiceRate(rate);
      utter.onstart = () => setVoiceSpeaking(true);
      utter.onend = () => setVoiceSpeaking(false);
      utter.onerror = () => setVoiceSpeaking(false);
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      setVoiceSpeaking(false);
      return false;
    }
  }, []);

  const triggerNeuralSpeech = useCallback(
    async (text: string, opts: SpeakVoiceOptions = {}): Promise<boolean> => {
      const clean = text.trim();
      if (!clean || prefsRef.current.voiceMuted || prefsRef.current.voiceVolume <= 0.01) {
        return false;
      }

      stopVoice();
      const reqId = voiceReqIdRef.current;
      const ac = new AbortController();
      voiceAbortRef.current = ac;

      const selectedVoiceId = (() => {
        if (opts.voiceId) return opts.voiceId;
        const currentPack =
          voicesRef.current.find((v) => v.id === prefsRef.current.voicePackId) ??
          DEFAULT_NEURAL_VOICE_PACKS[0];
        if (
          opts.lang &&
          opts.lang.toLowerCase().startsWith('en') &&
          !currentPack.locale.toLowerCase().startsWith('en')
        ) {
          return 'voice_en_aria';
        }
        if (
          opts.lang &&
          opts.lang.toLowerCase().startsWith('vi') &&
          !currentPack.locale.toLowerCase().startsWith('vi')
        ) {
          return 'voice_vi_hoaimy';
        }
        return currentPack.id;
      })();

      const rate = clampVoiceRate(opts.rate ?? prefsRef.current.voiceRate);
      const pitch = typeof opts.pitch === 'number' ? opts.pitch : 0;
      const voiceMeta =
        voicesRef.current.find((v) => v.id === selectedVoiceId) ?? DEFAULT_NEURAL_VOICE_PACKS[0];
      const effectiveLang = opts.lang || voiceMeta.locale || 'vi-VN';

      setVoiceLoading(true);

      try {
        const result = await synthesizeNeuralTts({
          text: clean,
          voiceId: selectedVoiceId,
          rate,
          pitch,
          lang: effectiveLang,
          signal: ac.signal,
        });
        if (reqId !== voiceReqIdRef.current || ac.signal.aborted) {
          return false;
        }
        const played = await playVoiceMp3Buffer(result.buffer, reqId);
        if (!played && reqId === voiceReqIdRef.current) {
          setVoiceLoading(false);
          setVoiceSpeaking(false);
        }
        return played;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return false;
        }
        if (reqId !== voiceReqIdRef.current) {
          return false;
        }
        setVoiceLoading(false);
        // Silent graceful fallback ONLY when completely offline / uncached
        return speakOfflineFallbackSilent(clean, effectiveLang, rate);
      }
    },
    [playVoiceMp3Buffer, speakOfflineFallbackSilent, stopVoice],
  );

  const speakVoice = useCallback(
    (text: string, langOrOpts?: string | SpeakVoiceOptions): boolean => {
      const clean = text.trim();
      if (!clean || prefsRef.current.voiceMuted || prefsRef.current.voiceVolume <= 0.01) {
        return false;
      }
      const opts: SpeakVoiceOptions =
        typeof langOrOpts === 'string' ? { lang: langOrOpts } : langOrOpts ?? {};
      void triggerNeuralSpeech(clean, opts);
      return true;
    },
    [triggerNeuralSpeech],
  );

  const previewVoice = useCallback(
    async (voiceId: string): Promise<boolean> => {
      const voice =
        voicesRef.current.find((v) => v.id === voiceId) ??
        DEFAULT_NEURAL_VOICE_PACKS.find((v) => v.id === voiceId) ??
        DEFAULT_NEURAL_VOICE_PACKS[0];
      if (prefsRef.current.voiceMuted) {
        setPrefs((p) => ({ ...p, voiceMuted: false }));
      }
      return triggerNeuralSpeech(voice.sample_text, {
        voiceId: voice.id,
        rate: prefsRef.current.voiceRate,
        lang: voice.locale,
      });
    },
    [triggerNeuralSpeech],
  );

  useEffect(() => {
    return () => {
      stopVoice();
      beatSyncEngine.dispose();
      focusBgmEngine.dispose();
      youtubePlayerBridge.dispose();
      if (voiceCtxRef.current && voiceCtxRef.current.state !== 'closed') {
        void voiceCtxRef.current.close().catch(() => {});
      }
      if (htmlAudioRef.current) {
        htmlAudioRef.current.pause();
        htmlAudioRef.current.src = '';
      }
    };
  }, [stopVoice]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pauseAudio();
      return;
    }
    if (prefsRef.current.sourceMode === 'youtube' && prefsRef.current.youtubeUrl) {
      if (youtubePlayerBridge.getState().ready) {
        youtubePlayerBridge.play();
      } else {
        void playYouTubeUrl(prefsRef.current.youtubeUrl, prefsRef.current.youtubeTitle || undefined);
      }
      return;
    }
    if (
      prefsRef.current.sourceMode === 'custom_uri' &&
      activePlaylist &&
      prefsRef.current.activeTrackId
    ) {
      const audioEl = htmlAudioRef.current;
      if (audioEl && audioEl.src) {
        const analyser = focusBgmEngine.attachHtmlAudioElement(audioEl);
        if (analyser) beatSyncEngine.attachAnalyser(analyser);
        audioEl
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            void playTrack(activePlaylist.id, prefsRef.current.activeTrackId as string);
          });
      } else {
        void playTrack(activePlaylist.id, prefsRef.current.activeTrackId);
      }
      return;
    }
    playBgm(prefsRef.current.activeBgmPackId);
  }, [isPlaying, pauseAudio, activePlaylist, playTrack, playBgm, playYouTubeUrl]);

  const seekTo = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds)) return;
    if (prefsRef.current.sourceMode === 'youtube') {
      youtubePlayerBridge.seekTo(seconds);
      setCurrentTimeSec(Math.max(0, seconds));
      return;
    }
    const audioEl = htmlAudioRef.current;
    if (!audioEl) return;
    const clamped = Math.max(0, Math.min(audioEl.duration || seconds, seconds));
    audioEl.currentTime = clamped;
    setCurrentTimeSec(clamped);
  }, []);

  const fallbackToBgm = useCallback(() => {
    setErrorMessage(null);
    playBgm(prefsRef.current.activeBgmPackId);
  }, [playBgm]);

  const createPlaylist = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) return { ok: false, error: 'Tên danh sách phát không được để trống.' };
    if (prefsRef.current.playlists.length >= prefsRef.current.maxPlaylists) {
      return {
        ok: false,
        error: `Đã đạt giới hạn ${prefsRef.current.maxPlaylists} danh sách phát. Bạn có thể mở rộng thêm tại mục Tiện ích Cửa hàng.`,
      };
    }
    const created: AudioPlaylist = {
      id: `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: clean.slice(0, 60),
      tracks: [],
      createdAt: new Date().toISOString(),
    };
    setPrefs((prev) => ({
      ...prev,
      playlists: [...prev.playlists, created],
      activePlaylistId: created.id,
    }));
    return { ok: true, playlist: created };
  }, []);

  const renamePlaylist = useCallback((playlistId: string, name: string) => {
    const clean = name.trim().slice(0, 60);
    if (!clean) return;
    setPrefs((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) => (p.id === playlistId ? { ...p, name: clean } : p)),
    }));
  }, []);

  const deletePlaylist = useCallback((playlistId: string) => {
    setPrefs((prev) => {
      if (prev.playlists.length <= 1) return prev;
      const nextList = prev.playlists.filter((p) => p.id !== playlistId);
      const nextActiveId =
        prev.activePlaylistId === playlistId ? nextList[0].id : prev.activePlaylistId;
      return {
        ...prev,
        playlists: nextList,
        activePlaylistId: nextActiveId,
        activeTrackId: prev.activePlaylistId === playlistId ? null : prev.activeTrackId,
      };
    });
  }, []);

  const addTrackToPlaylist = useCallback(
    (
      playlistId: string,
      track: Omit<CustomAudioTrack, 'id' | 'addedAt'>,
    ): CustomAudioTrack | null => {
      const check = validateAudioUriFormat(track.url);
      if (!check.valid || !check.normalized) return null;
      const created: CustomAudioTrack = {
        ...track,
        id: `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        url: check.normalized,
        title: track.title.trim() || inferTitleFromUrl(check.normalized),
        addedAt: new Date().toISOString(),
      };
      setPrefs((prev) => ({
        ...prev,
        playlists: prev.playlists.map((p) =>
          p.id === playlistId ? { ...p, tracks: [...p.tracks, created] } : p,
        ),
      }));
      return created;
    },
    [],
  );

  const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPrefs((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) =>
        p.id === playlistId ? { ...p, tracks: p.tracks.filter((t) => t.id !== trackId) } : p,
      ),
      activeTrackId: prev.activeTrackId === trackId ? null : prev.activeTrackId,
    }));
  }, []);

  const expandPlaylistSlots = useCallback((extraSlots: number) => {
    if (!Number.isFinite(extraSlots) || extraSlots <= 0) return;
    setPrefs((prev) => ({
      ...prev,
      maxPlaylists: prev.maxPlaylists + Math.floor(extraSlots),
    }));
  }, []);

  const playSfx = useCallback((event: SfxEventName, packId?: string) => {
    if (prefsRef.current.masterMuted || prefsRef.current.sfxMuted) return;
    triggerSoundEngineSfx(event, {
      packId,
      volume: prefsRef.current.sfxVolume * prefsRef.current.masterVolume,
    });
  }, []);

  const setVoicePackId = useCallback((voiceId: string) => {
    if (!voiceId) return;
    setPrefs((p) => ({ ...p, voicePackId: voiceId }));
  }, []);

  const setVoiceRate = useCallback((rate: number) => {
    setPrefs((p) => ({ ...p, voiceRate: clampVoiceRate(rate) }));
  }, []);

  const setBeatSyncEnabled = useCallback((enabled: boolean) => {
    setPrefs((p) => ({ ...p, beatSyncEnabled: Boolean(enabled) }));
  }, []);

  const toggleBeatSync = useCallback(() => {
    setPrefs((p) => ({ ...p, beatSyncEnabled: !p.beatSyncEnabled }));
  }, []);

  const subscribeSpectrum = useCallback((cb: BeatSyncSubscriber, barCount = 16) => {
    return beatSyncEngine.subscribe(cb, barCount);
  }, []);

  const getLatestBeatFrame = useCallback(() => beatSyncEngine.getLatestFrame(), []);

  const value = useMemo<AudioContextValue>(
    () => ({
      masterVolume: prefs.masterVolume,
      masterMuted: prefs.masterMuted,
      bgmVolume: prefs.bgmVolume,
      sfxVolume: prefs.sfxVolume,
      alertsVolume: prefs.pomodoroBellVolume,
      alertsMuted: prefs.pomodoroBellMuted,
      ambientVolume: prefs.ambientVolume,
      voiceVolume: prefs.voiceVolume,
      pomodoroBellVolume: prefs.pomodoroBellVolume,
      bgmMuted: prefs.bgmMuted,
      sfxMuted: prefs.sfxMuted,
      ambientMuted: prefs.ambientMuted,
      voiceMuted: prefs.voiceMuted,
      pomodoroBellMuted: prefs.pomodoroBellMuted,
      ambientMode: prefs.ambientMode,
      ambientLayers: prefs.ambientLayers,
      setMasterVolume: (vol) =>
        setPrefs((p) => ({ ...p, masterVolume: clamp01(vol, p.masterVolume) })),
      setMasterMuted: (muted) => setPrefs((p) => ({ ...p, masterMuted: Boolean(muted) })),
      setBgmVolume: (vol) => setPrefs((p) => ({ ...p, bgmVolume: clamp01(vol, p.bgmVolume) })),
      setSfxVolume: (vol) => setPrefs((p) => ({ ...p, sfxVolume: clamp01(vol, p.sfxVolume) })),
      setAlertsVolume: (vol) =>
        setPrefs((p) => ({ ...p, pomodoroBellVolume: clamp01(vol, p.pomodoroBellVolume) })),
      setAlertsMuted: (muted) =>
        setPrefs((p) => ({ ...p, pomodoroBellMuted: Boolean(muted) })),
      setAmbientVolume: (vol) =>
        setPrefs((p) => ({ ...p, ambientVolume: clamp01(vol, p.ambientVolume) })),
      setVoiceVolume: (vol) => setPrefs((p) => ({ ...p, voiceVolume: clamp01(vol, p.voiceVolume) })),
      setPomodoroBellVolume: (vol) =>
        setPrefs((p) => ({ ...p, pomodoroBellVolume: clamp01(vol, p.pomodoroBellVolume) })),
      setBgmMuted: (muted) => setPrefs((p) => ({ ...p, bgmMuted: Boolean(muted) })),
      setSfxMuted: (muted) => setPrefs((p) => ({ ...p, sfxMuted: Boolean(muted) })),
      setAmbientMuted: (muted) => setPrefs((p) => ({ ...p, ambientMuted: Boolean(muted) })),
      setVoiceMuted: (muted) => {
        if (muted) stopVoice();
        setPrefs((p) => ({ ...p, voiceMuted: Boolean(muted) }));
      },
      setPomodoroBellMuted: (muted) =>
        setPrefs((p) => ({ ...p, pomodoroBellMuted: Boolean(muted) })),
      setAmbientMode,
      setAmbientLayerEnabled,
      setAmbientLayerVolume,
      playPomodoroBell,
      playAlertSfx,
      mixerPresets: prefs.mixerPresets,
      saveAudioPreset,
      applyAudioPreset,
      deleteAudioPreset,
      youtubeState,
      youtubeQueue: youtubeState.queue,
      youtubeQueueIndex: youtubeState.queueIndex,
      playYouTubeUrl,
      enqueueYouTubeUrl,
      removeYouTubeQueueItem,
      playYouTubeQueueIndex,
      clearYouTubeQueue,
      stopYouTube,
      sourceMode: prefs.sourceMode,
      isPlaying,
      isLoadingStream,
      activeBgmPackId: prefs.activeBgmPackId,
      activeTrack,
      currentTimeSec,
      durationSec,
      repeatMode: prefs.repeatMode,
      shuffle: prefs.shuffle,
      errorMessage,
      playBgm,
      pauseAudio,
      togglePlay,
      seekTo,
      setRepeatMode: (repeatMode) => setPrefs((p) => ({ ...p, repeatMode })),
      toggleShuffle: () => setPrefs((p) => ({ ...p, shuffle: !p.shuffle })),
      nextTrack,
      prevTrack,
      clearError: () => setErrorMessage(null),
      fallbackToBgm,
      playlists: prefs.playlists,
      activePlaylistId: prefs.activePlaylistId,
      activeTrackId: prefs.activeTrackId,
      maxPlaylists: prefs.maxPlaylists,
      setActivePlaylistId: (id) => setPrefs((p) => ({ ...p, activePlaylistId: id })),
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      playTrack,
      resolveCustomUri,
      expandPlaylistSlots,
      playSfx,
      speakVoice,
      stopVoice,
      voiceSpeaking,
      voiceLoading,
      voicePackId: prefs.voicePackId,
      setVoicePackId,
      voiceRate: prefs.voiceRate,
      setVoiceRate,
      availableVoices,
      previewVoice,
      beatSyncEnabled: prefs.beatSyncEnabled,
      setBeatSyncEnabled,
      toggleBeatSync,
      subscribeSpectrum,
      getLatestBeatFrame,
    }),
    [
      prefs,
      isPlaying,
      isLoadingStream,
      activeTrack,
      currentTimeSec,
      durationSec,
      errorMessage,
      setAmbientMode,
      setAmbientLayerEnabled,
      setAmbientLayerVolume,
      playPomodoroBell,
      playAlertSfx,
      saveAudioPreset,
      applyAudioPreset,
      deleteAudioPreset,
      youtubeState,
      playYouTubeUrl,
      enqueueYouTubeUrl,
      removeYouTubeQueueItem,
      playYouTubeQueueIndex,
      clearYouTubeQueue,
      stopYouTube,
      playBgm,
      pauseAudio,
      togglePlay,
      seekTo,
      nextTrack,
      prevTrack,
      fallbackToBgm,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      playTrack,
      resolveCustomUri,
      expandPlaylistSlots,
      playSfx,
      speakVoice,
      stopVoice,
      voiceSpeaking,
      voiceLoading,
      setVoicePackId,
      setVoiceRate,
      availableVoices,
      previewVoice,
      setBeatSyncEnabled,
      toggleBeatSync,
      subscribeSpectrum,
      getLatestBeatFrame,
    ],
  );

  return <AudioContextReact.Provider value={value}>{children}</AudioContextReact.Provider>;
};

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioContextReact);
  if (!ctx) throw new Error('useAudio must be used within AudioProvider');
  return ctx;
}

export function useAudioOptional(): AudioContextValue | null {
  return useContext(AudioContextReact);
}
