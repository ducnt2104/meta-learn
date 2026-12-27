//! Procedural Web Audio Synthesis Compiler & Strict Audio URI Validator (`audio_synth`).
//!
//! Compiles semantic SFX events (`click`, `success`, `error`, `unlock`, `complete`, `coin`,
//! `correct`, `wrong`, `quest`, `gift`, `levelup`, `custom_preview`) and Focus BGM soundscape
//! steps into exact Web Audio node graphs, generates deterministic pink/ocean/warm-brown
//! `Float32Array` noise beds, and blocks SSRF/dangerous schemes on external audio tracks.

use crate::shop::catalog_core::parse_core_catalog;
use crate::shop::catalog_phase2::parse_phase2_catalog;
use crate::shop::catalog_v3::parse_v3_catalog;
use crate::shop::index_engine::infer_style_tag;
use crate::svg_gen::fnv1a_abs;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::f32::consts::TAU;
use std::net::{Ipv4Addr, Ipv6Addr};
use std::sync::OnceLock;

#[derive(Debug, Clone)]
struct SoundPackRecipe {
    id: String,
    wave: String,
    sub_wave: String,
    base_freq: f32,
    harmonic_ratio: f32,
    attack_ms: f32,
    decay_ms: f32,
    filter_freq: f32,
    filter_q: f32,
    noise_mix: f32,
    chord_intervals: Vec<f32>,
    click_freq: f32,
    coin_freqs: [f32; 3],
    style: String,
}

impl Default for SoundPackRecipe {
    fn default() -> Self {
        Self {
            id: "sound_phim_co_blue".to_string(),
            wave: "triangle".to_string(),
            sub_wave: "sine".to_string(),
            base_freq: 440.0,
            harmonic_ratio: 1.5,
            attack_ms: 3.0,
            decay_ms: 85.0,
            filter_freq: 3200.0,
            filter_q: 1.8,
            noise_mix: 0.14,
            chord_intervals: vec![1.0, 1.25, 1.5],
            click_freq: 620.0,
            coin_freqs: [660.0, 880.0, 1174.66],
            style: "mechanical".to_string(),
        }
    }
}

#[derive(Debug, Clone)]
struct BgmPackRecipe {
    id: String,
    mode: String,
    bpm: f32,
    root_freq: f32,
    scale_ratios: Vec<f32>,
    noise_type: String,
    filter_freq: f32,
    pad_wave: String,
}

impl Default for BgmPackRecipe {
    fn default() -> Self {
        Self {
            id: "bgm_lofi_hoc_tap".to_string(),
            mode: "lofi".to_string(),
            bpm: 72.0,
            root_freq: 261.63,
            scale_ratios: vec![1.0, 1.25, 1.5, 1.875],
            noise_type: "pink".to_string(),
            filter_freq: 520.0,
            pad_wave: "triangle".to_string(),
        }
    }
}

#[derive(Debug, Clone)]
struct P2AudioMeta {
    style: String,
    wave: Option<String>,
    base_freq: Option<f32>,
}

struct AudioCatalogRegistry {
    sfx: HashMap<String, SoundPackRecipe>,
    bgm: HashMap<String, BgmPackRecipe>,
    p2: HashMap<String, P2AudioMeta>,
    default_sfx: SoundPackRecipe,
    default_bgm: BgmPackRecipe,
}

static AUDIO_CATALOG: OnceLock<AudioCatalogRegistry> = OnceLock::new();

fn audio_catalog() -> &'static AudioCatalogRegistry {
    AUDIO_CATALOG.get_or_init(build_audio_catalog)
}

fn build_audio_catalog() -> AudioCatalogRegistry {
    let mut sfx = HashMap::with_capacity(80);
    let mut bgm = HashMap::with_capacity(32);
    let mut p2 = HashMap::with_capacity(128);
    let mut default_sfx = SoundPackRecipe::default();
    let mut default_bgm = BgmPackRecipe::default();
    let mut got_sfx = false;
    let mut got_bgm = false;

    for item in parse_core_catalog() {
        if item.category == "sound_packs" {
            let cfg = &item.config;
            let intervals: Vec<f32> = cfg
                .get("chordIntervals")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_f64)
                        .map(|v| v as f32)
                        .collect()
                })
                .filter(|v: &Vec<f32>| !v.is_empty())
                .unwrap_or_else(|| vec![1.0, 1.25, 1.5]);

            let coin_arr = cfg.get("coinFreqs").and_then(Value::as_array);
            let cf0 = coin_arr
                .and_then(|a| a.first())
                .and_then(Value::as_f64)
                .unwrap_or(660.0) as f32;
            let cf1 = coin_arr
                .and_then(|a| a.get(1))
                .and_then(Value::as_f64)
                .unwrap_or(880.0) as f32;
            let cf2 = coin_arr
                .and_then(|a| a.get(2))
                .and_then(Value::as_f64)
                .unwrap_or(1174.66) as f32;

            let rec = SoundPackRecipe {
                id: item.id.clone(),
                wave: cfg
                    .get("wave")
                    .and_then(Value::as_str)
                    .unwrap_or("triangle")
                    .to_string(),
                sub_wave: cfg
                    .get("subWave")
                    .and_then(Value::as_str)
                    .unwrap_or("sine")
                    .to_string(),
                base_freq: cfg.get("baseFreq").and_then(Value::as_f64).unwrap_or(440.0) as f32,
                harmonic_ratio: cfg
                    .get("harmonicRatio")
                    .and_then(Value::as_f64)
                    .unwrap_or(1.5) as f32,
                attack_ms: cfg.get("attackMs").and_then(Value::as_f64).unwrap_or(3.0) as f32,
                decay_ms: cfg.get("decayMs").and_then(Value::as_f64).unwrap_or(85.0) as f32,
                filter_freq: cfg
                    .get("filterFreq")
                    .and_then(Value::as_f64)
                    .unwrap_or(3200.0) as f32,
                filter_q: cfg.get("filterQ").and_then(Value::as_f64).unwrap_or(1.8) as f32,
                noise_mix: cfg.get("noiseMix").and_then(Value::as_f64).unwrap_or(0.1) as f32,
                chord_intervals: intervals,
                click_freq: cfg
                    .get("clickFreq")
                    .and_then(Value::as_f64)
                    .unwrap_or(620.0) as f32,
                coin_freqs: [cf0, cf1, cf2],
                style: cfg
                    .get("style")
                    .and_then(Value::as_str)
                    .unwrap_or("mechanical")
                    .to_string(),
            };
            if !got_sfx {
                default_sfx = rec.clone();
                got_sfx = true;
            }
            sfx.insert(item.id, rec);
        }
    }

    for item in parse_v3_catalog() {
        if item.category == "bgm_packs" {
            let cfg = &item.config;
            let scale_ratios: Vec<f32> = cfg
                .get("scaleRatios")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_f64)
                        .map(|v| v as f32)
                        .collect()
                })
                .filter(|v: &Vec<f32>| !v.is_empty())
                .unwrap_or_else(|| vec![1.0, 1.25, 1.5]);

            let rec = BgmPackRecipe {
                id: item.id.clone(),
                mode: cfg
                    .get("mode")
                    .and_then(Value::as_str)
                    .unwrap_or("lofi")
                    .to_string(),
                bpm: cfg.get("bpm").and_then(Value::as_f64).unwrap_or(68.0) as f32,
                root_freq: cfg
                    .get("rootFreq")
                    .and_then(Value::as_f64)
                    .unwrap_or(261.63) as f32,
                scale_ratios,
                noise_type: cfg
                    .get("noiseType")
                    .and_then(Value::as_str)
                    .unwrap_or("pink")
                    .to_string(),
                filter_freq: cfg
                    .get("filterFreq")
                    .and_then(Value::as_f64)
                    .unwrap_or(620.0) as f32,
                pad_wave: cfg
                    .get("padWave")
                    .and_then(Value::as_str)
                    .unwrap_or("triangle")
                    .to_string(),
            };
            if !got_bgm || rec.id == "bgm_lofi_hoc_tap" {
                default_bgm = rec.clone();
                got_bgm = true;
            }
            bgm.insert(item.id, rec);
        }
    }

    for item in parse_phase2_catalog() {
        if matches!(
            item.category.as_str(),
            "sound_packs" | "bgm_packs" | "audio_studio"
        ) {
            p2.insert(
                item.id,
                P2AudioMeta {
                    style: item.style,
                    wave: item.wave,
                    base_freq: item.base_freq.map(|f| f as f32),
                },
            );
        }
    }

    AudioCatalogRegistry {
        sfx,
        bgm,
        p2,
        default_sfx,
        default_bgm,
    }
}

const P2_WAVES: [&str; 4] = ["sine", "triangle", "sawtooth", "square"];

fn resolve_sfx_recipe(pack_id: &str) -> SoundPackRecipe {
    let trimmed = pack_id.trim();
    let reg = audio_catalog();
    if let Some(rec) = reg.sfx.get(trimmed) {
        return rec.clone();
    }
    if trimmed.contains("_p2_") {
        let h = fnv1a_abs(trimmed);
        let meta = reg.p2.get(trimmed);
        let wave = meta
            .and_then(|m| m.wave.as_deref())
            .unwrap_or(P2_WAVES[h % P2_WAVES.len()])
            .to_string();
        let sub_wave = P2_WAVES[(h + 1) % P2_WAVES.len()].to_string();
        let base_freq = meta
            .and_then(|m| m.base_freq)
            .unwrap_or_else(|| 320.0 + (h % 380) as f32);
        let style = meta
            .map(|m| m.style.as_str())
            .unwrap_or_else(|| infer_style_tag(&trimmed.replace('_', " ")));
        let mapped_style = match style {
            "crystal" => "crystal",
            "ocean" => "water",
            "cyberpunk" => "scifi",
            "retro" => "chiptune",
            "fire" => "firework",
            "galaxy" => "cosmic",
            "nature" => "windchime",
            _ => reg.default_sfx.style.as_str(),
        };

        return SoundPackRecipe {
            id: trimmed.to_string(),
            wave,
            sub_wave,
            base_freq,
            harmonic_ratio: reg.default_sfx.harmonic_ratio,
            attack_ms: reg.default_sfx.attack_ms,
            decay_ms: 110.0 + (h % 140) as f32,
            filter_freq: 2200.0 + (h % 2600) as f32,
            filter_q: 1.4 + (h % 4) as f32 * 0.4,
            noise_mix: reg.default_sfx.noise_mix,
            chord_intervals: vec![1.0, 1.25, 1.5],
            click_freq: base_freq * 1.45,
            coin_freqs: [base_freq * 1.5, base_freq * 1.875, base_freq * 2.25],
            style: mapped_style.to_string(),
        };
    }
    reg.default_sfx.clone()
}

fn resolve_bgm_recipe(pack_id: &str) -> BgmPackRecipe {
    let trimmed = pack_id.trim();
    let reg = audio_catalog();
    if let Some(rec) = reg.bgm.get(trimmed) {
        return rec.clone();
    }
    if trimmed.contains("_p2_") {
        let h = fnv1a_abs(trimmed);
        let meta = reg.p2.get(trimmed);
        let style = meta
            .map(|m| m.style.as_str())
            .unwrap_or_else(|| infer_style_tag(&trimmed.replace('_', " ")));
        let (mode, noise_type, pad_wave, bpm, filter_freq) = match style {
            "galaxy" => ("deep_space", "brown", "sine", 54.0, 740.0),
            "cyberpunk" => ("synthwave", "none", "sawtooth", 84.0, 880.0),
            "nature" => ("forest", "brown", "sine", 58.0, 480.0),
            "ocean" => ("ocean", "ocean", "sine", 52.0, 620.0),
            "crystal" => ("zen_chime", "none", "sine", 56.0, 1380.0),
            "anime" => ("piano", "none", "triangle", 66.0, 1180.0),
            "retro" => ("lofi", "pink", "triangle", 74.0, 560.0),
            "fire" => ("cosmic_symphony", "pink", "triangle", 70.0, 1250.0),
            _ => ("cafe", "brown", "triangle", 72.0, 680.0),
        };
        let root_freq = meta
            .and_then(|m| m.base_freq)
            .map(|f| (f * 0.5).clamp(130.0, 360.0))
            .unwrap_or_else(|| 196.0 + (h % 130) as f32);
        return BgmPackRecipe {
            id: trimmed.to_string(),
            mode: mode.to_string(),
            bpm,
            root_freq,
            scale_ratios: vec![1.0, 1.125, 1.25, 1.5, 1.875],
            noise_type: noise_type.to_string(),
            filter_freq,
            pad_wave: pad_wave.to_string(),
        };
    }
    reg.default_bgm.clone()
}

/* ============================================================================
   1. SFX EVENT COMPILER
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct CompiledTone {
    pub freq: f32,
    pub end_freq: f32,
    pub wave: String,
    pub offset_sec: f32,
    pub attack_sec: f32,
    pub decay_sec: f32,
    pub gain: f32,
    pub filter_freq: f32,
    pub filter_q: f32,
    pub filter_type: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct CompiledNoise {
    pub offset_sec: f32,
    pub duration_sec: f32,
    pub gain: f32,
    pub center_freq: f32,
    pub q: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct CompiledSfxGraph {
    pub pack_id: String,
    pub style: String,
    pub event: String,
    pub master_volume: f32,
    pub tones: Vec<CompiledTone>,
    pub noises: Vec<CompiledNoise>,
}

#[allow(clippy::too_many_arguments)]
fn push_tone(
    tones: &mut Vec<CompiledTone>,
    freq: f32,
    end_freq: f32,
    wave: &str,
    offset_sec: f32,
    attack_sec: f32,
    decay_sec: f32,
    gain: f32,
    filter_freq: f32,
    filter_q: f32,
) {
    if gain <= 0.0002 {
        return;
    }
    tones.push(CompiledTone {
        freq: freq.clamp(40.0, 16000.0),
        end_freq: end_freq.clamp(40.0, 16000.0),
        wave: wave.to_string(),
        offset_sec: offset_sec.max(0.0),
        attack_sec: attack_sec.max(0.001),
        decay_sec: decay_sec.max(0.015),
        gain: gain.clamp(0.0005, 0.6),
        filter_freq: filter_freq.clamp(120.0, 18000.0),
        filter_q: filter_q.clamp(0.4, 12.0),
        filter_type: "lowpass",
    });
}

fn push_noise(
    noises: &mut Vec<CompiledNoise>,
    offset_sec: f32,
    duration_sec: f32,
    gain: f32,
    center_freq: f32,
    q: f32,
) {
    if gain <= 0.001 {
        return;
    }
    noises.push(CompiledNoise {
        offset_sec: offset_sec.max(0.0),
        duration_sec: duration_sec.max(0.015),
        gain: gain.clamp(0.001, 0.4),
        center_freq: center_freq.clamp(200.0, 14000.0),
        q: q.clamp(0.4, 10.0),
    });
}

pub fn audio_compile_sfx_event_json_impl(
    pack_id: &str,
    event: &str,
    master_volume: f32,
) -> String {
    let vol = if master_volume.is_finite() {
        master_volume.clamp(0.0, 1.0)
    } else {
        0.45
    };
    let cfg = resolve_sfx_recipe(pack_id);
    let ev_norm = event.trim().to_ascii_lowercase();
    let canonical_ev = match ev_norm.as_str() {
        "correct" => "success",
        "wrong" => "error",
        "" => "click",
        other => other,
    };

    let mut tones = Vec::with_capacity(10);
    let mut noises = Vec::with_capacity(2);

    if vol > 0.002 {
        match canonical_ev {
            "click" => {
                let atk = (cfg.attack_ms / 1000.0).max(0.001);
                let dec = (cfg.decay_ms / 1000.0).clamp(0.028, 0.18);
                let end_freq = match cfg.style.as_str() {
                    "water" => cfg.click_freq * 1.55,
                    "laser" | "scifi" => cfg.click_freq * 0.45,
                    "crystal" | "bell" | "windchime" => cfg.click_freq * 1.02,
                    "percussion" => cfg.click_freq * 0.42,
                    "chiptune" | "arcade" => cfg.click_freq * 1.25,
                    _ => cfg.click_freq * 0.78,
                };
                push_tone(
                    &mut tones,
                    cfg.click_freq,
                    end_freq,
                    &cfg.wave,
                    0.0,
                    atk,
                    dec,
                    vol * 0.34,
                    cfg.filter_freq,
                    cfg.filter_q,
                );
                let (sub_f, sub_end) = if cfg.style == "mechanical" {
                    (cfg.base_freq * 0.55, cfg.base_freq * 0.38)
                } else {
                    let h = cfg.click_freq * cfg.harmonic_ratio;
                    (h, h)
                };
                push_tone(
                    &mut tones,
                    sub_f,
                    sub_end,
                    &cfg.sub_wave,
                    0.004,
                    atk,
                    dec * 0.72,
                    vol * 0.16,
                    cfg.filter_freq * 0.9,
                    cfg.filter_q,
                );
                if cfg.noise_mix > 0.04 {
                    push_noise(
                        &mut noises,
                        0.0,
                        if cfg.style == "mechanical" { 0.028 } else { 0.045 },
                        vol * cfg.noise_mix * 0.55,
                        if cfg.style == "percussion" {
                            680.0
                        } else {
                            cfg.filter_freq * 0.85
                        },
                        if cfg.style == "mechanical" { 3.0 } else { 1.6 },
                    );
                }
            }
            "success" => {
                let atk = (cfg.attack_ms / 1000.0).max(0.003);
                let dec = (cfg.decay_ms / 1000.0).clamp(0.11, 0.38);
                let intervals: &[f32] = if cfg.chord_intervals.len() >= 2 {
                    &cfg.chord_intervals[..cfg.chord_intervals.len().min(3)]
                } else {
                    &[1.0, 1.25, 1.5]
                };
                for (idx, &ratio) in intervals.iter().enumerate() {
                    let t = idx as f32 * 0.062;
                    let freq = cfg.base_freq * ratio;
                    push_tone(
                        &mut tones,
                        freq,
                        freq,
                        &cfg.wave,
                        t,
                        atk,
                        dec,
                        vol * 0.28,
                        cfg.filter_freq * 1.15,
                        cfg.filter_q,
                    );
                    push_tone(
                        &mut tones,
                        freq * cfg.harmonic_ratio,
                        freq * cfg.harmonic_ratio,
                        &cfg.sub_wave,
                        t + 0.008,
                        atk,
                        dec * 0.8,
                        vol * 0.11,
                        cfg.filter_freq * 1.25,
                        (cfg.filter_q * 0.8).max(1.0),
                    );
                }
            }
            "error" => {
                let base = (cfg.base_freq * 0.52).clamp(140.0, 340.0);
                let w1 = if cfg.wave == "sine" {
                    "triangle"
                } else {
                    cfg.wave.as_str()
                };
                push_tone(
                    &mut tones,
                    base * 1.06,
                    base * 0.84,
                    w1,
                    0.0,
                    0.005,
                    0.14,
                    vol * 0.28,
                    (cfg.filter_freq * 0.5).min(1400.0),
                    1.5,
                );
                push_tone(
                    &mut tones,
                    base * 0.89,
                    base * 0.72,
                    &cfg.sub_wave,
                    0.09,
                    0.005,
                    0.18,
                    vol * 0.24,
                    (cfg.filter_freq * 0.4).min(1100.0),
                    1.2,
                );
            }
            "unlock" => {
                let atk = (cfg.attack_ms / 1000.0).max(0.003);
                let dec = ((cfg.decay_ms / 1000.0) * 1.3).clamp(0.16, 0.48);
                let mut notes = cfg.chord_intervals.clone();
                notes.push(2.0);
                notes.truncate(4);
                for (idx, ratio) in notes.into_iter().enumerate() {
                    let t = idx as f32 * 0.055;
                    let f = cfg.base_freq * ratio;
                    push_tone(
                        &mut tones,
                        f,
                        f,
                        &cfg.wave,
                        t,
                        atk,
                        dec,
                        vol * 0.26,
                        cfg.filter_freq * 1.35,
                        cfg.filter_q,
                    );
                    push_tone(
                        &mut tones,
                        f * 2.0,
                        f * 2.0,
                        "sine",
                        t + 0.012,
                        0.004,
                        dec * 0.65,
                        vol * 0.1,
                        7200.0,
                        1.5,
                    );
                }
            }
            "complete" => {
                let atk = (cfg.attack_ms / 1000.0).max(0.004);
                let dec = ((cfg.decay_ms / 1000.0) * 1.5).clamp(0.22, 0.6);
                let seq: Vec<f32> = if cfg.chord_intervals.len() >= 3 {
                    cfg.chord_intervals.clone()
                } else {
                    vec![1.0, 1.25, 1.5, 2.0]
                };
                for (idx, &ratio) in seq.iter().enumerate() {
                    let t = idx as f32 * 0.075;
                    let freq = cfg.base_freq * ratio;
                    push_tone(
                        &mut tones,
                        freq,
                        freq,
                        &cfg.wave,
                        t,
                        atk,
                        dec,
                        vol * 0.25,
                        cfg.filter_freq * 1.4,
                        cfg.filter_q,
                    );
                    push_tone(
                        &mut tones,
                        freq * cfg.harmonic_ratio,
                        freq * cfg.harmonic_ratio,
                        &cfg.sub_wave,
                        t + 0.01,
                        atk,
                        dec * 0.78,
                        vol * 0.12,
                        cfg.filter_freq * 1.5,
                        (cfg.filter_q * 0.85).max(1.0),
                    );
                }
                let crest_time = seq.len() as f32 * 0.075 + 0.02;
                push_tone(
                    &mut tones,
                    cfg.base_freq * 2.0,
                    cfg.base_freq * 2.02,
                    "sine",
                    crest_time,
                    0.006,
                    dec * 1.15,
                    vol * 0.22,
                    8000.0,
                    1.2,
                );
                if cfg.style == "firework" || cfg.style == "percussion" || cfg.noise_mix >= 0.25 {
                    push_noise(
                        &mut noises,
                        0.08,
                        0.14,
                        vol * 0.22,
                        cfg.filter_freq * 0.7,
                        1.4,
                    );
                    push_noise(
                        &mut noises,
                        crest_time,
                        0.16,
                        vol * 0.18,
                        cfg.filter_freq * 1.1,
                        2.0,
                    );
                }
            }
            "coin" => {
                for (i, &freq) in cfg.coin_freqs.iter().enumerate() {
                    let t = i as f32 * 0.052;
                    let w = if i == 2 { "sine" } else { cfg.wave.as_str() };
                    push_tone(
                        &mut tones,
                        freq,
                        freq * 1.015,
                        w,
                        t,
                        0.002,
                        if i == 2 { 0.22 } else { 0.095 },
                        vol * if i == 2 { 0.28 } else { 0.24 },
                        (cfg.filter_freq * 1.3).max(3200.0),
                        cfg.filter_q.max(1.5),
                    );
                }
            }
            "quest" => {
                for (idx, ratio) in [1.0f32, 1.25, 1.5, 1.875, 2.0].into_iter().enumerate() {
                    let f = cfg.base_freq * ratio;
                    push_tone(
                        &mut tones,
                        f,
                        f,
                        &cfg.wave,
                        idx as f32 * 0.055,
                        0.004,
                        0.24,
                        vol * 0.24,
                        (cfg.filter_freq * 1.25).max(3600.0),
                        cfg.filter_q,
                    );
                }
            }
            "gift" => {
                for (idx, ratio) in [1.5f32, 1.875, 2.0, 2.5].into_iter().enumerate() {
                    let f = cfg.base_freq * ratio;
                    push_tone(
                        &mut tones,
                        f,
                        f * 1.015,
                        "sine",
                        idx as f32 * 0.068,
                        0.003,
                        0.3,
                        vol * 0.25,
                        7200.0,
                        2.0,
                    );
                }
                push_noise(&mut noises, 0.06, 0.12, vol * 0.12, 4200.0, 2.2);
            }
            "levelup" => {
                let fanfare = [1.0f32, 1.25, 1.5, 2.0, 2.5, 3.0];
                for (idx, &ratio) in fanfare.iter().enumerate() {
                    let is_peak = idx + 1 == fanfare.len();
                    let f = cfg.base_freq * ratio;
                    push_tone(
                        &mut tones,
                        f,
                        f,
                        if is_peak { "sine" } else { cfg.wave.as_str() },
                        idx as f32 * 0.062,
                        0.004,
                        if is_peak { 0.52 } else { 0.22 },
                        vol * if is_peak { 0.3 } else { 0.22 },
                        (cfg.filter_freq * 1.45).max(4800.0),
                        cfg.filter_q,
                    );
                }
            }
            "custom_preview" => {
                for (idx, ratio) in [1.0f32, 1.25, 1.5, 2.0].into_iter().enumerate() {
                    let f = (cfg.base_freq * ratio).clamp(120.0, 1800.0);
                    push_tone(
                        &mut tones,
                        f,
                        f,
                        &cfg.wave,
                        idx as f32 * 0.055,
                        0.008,
                        0.22,
                        vol * (0.28 - idx as f32 * 0.04),
                        3200.0,
                        1.6,
                    );
                }
            }
            _ => {
                push_tone(
                    &mut tones,
                    cfg.click_freq,
                    cfg.click_freq * 0.8,
                    &cfg.wave,
                    0.0,
                    0.002,
                    0.08,
                    vol * 0.3,
                    cfg.filter_freq,
                    cfg.filter_q,
                );
            }
        }
    }

    let out = CompiledSfxGraph {
        pack_id: cfg.id,
        style: cfg.style,
        event: ev_norm,
        master_volume: vol,
        tones,
        noises,
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}

/* ============================================================================
   2. BGM SOUNDSCAPE STEP COMPILER & DETERMINISTIC NOISE BED GENERATOR
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct BgmVoiceNote {
    pub freq: f32,
    pub wave: String,
    pub offset_sec: f32,
    pub attack_sec: f32,
    pub decay_sec: f32,
    pub peak_gain: f32,
    pub sustain_gain: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct CompiledBgmStep {
    pub pack_id: String,
    pub mode: String,
    pub noise_type: String,
    pub filter_type: &'static str,
    pub filter_freq: f32,
    pub filter_q: f32,
    pub bed_gain: f32,
    pub beat_ms: u32,
    pub sample_rate: u32,
    pub pad_notes: Vec<BgmVoiceNote>,
    pub melody_note: Option<BgmVoiceNote>,
}

const CHORD_PROGRESSIONS: [[f32; 4]; 4] = [
    [1.0, 1.25, 1.5, 1.875],
    [0.89, 1.125, 1.333, 1.667],
    [0.75, 1.0, 1.25, 1.5],
    [0.84, 1.059, 1.25, 1.5],
];

pub fn audio_compile_bgm_step_json_impl(pack_id: &str, step: u32, sample_rate: u32) -> String {
    let sr = sample_rate.clamp(8000, 192000);
    let cfg = resolve_bgm_recipe(pack_id);
    let beat_ms = ((60_000.0 / cfg.bpm.max(40.0)) * 4.0).round().max(2200.0) as u32;
    let dur_sec = beat_ms as f32 / 1000.0;

    let filter_type = if cfg.mode == "forest" {
        "bandpass"
    } else {
        "lowpass"
    };
    let filter_q = if cfg.mode == "forest" { 0.75 } else { 0.9 };
    let bed_gain = if cfg.noise_type == "none" {
        0.0
    } else if cfg.mode == "rain" || cfg.mode == "ocean" {
        0.55
    } else {
        0.28
    };

    let mut pad_notes = Vec::new();
    let mut melody_note = None;

    if cfg.mode != "rain" && cfg.mode != "ocean" {
        if cfg.mode == "forest" {
            let ratio = cfg.scale_ratios[(step as usize) % cfg.scale_ratios.len()];
            melody_note = Some(BgmVoiceNote {
                freq: (cfg.root_freq * 8.0 * ratio).clamp(80.0, 8000.0),
                wave: "sine".to_string(),
                offset_sec: 0.0,
                attack_sec: 0.06,
                decay_sec: 0.65,
                peak_gain: 0.035,
                sustain_gain: 0.0001,
            });
        } else {
            let chord = &CHORD_PROGRESSIONS[(step as usize) % CHORD_PROGRESSIONS.len()];
            let octave_mult =
                if matches!(cfg.mode.as_str(), "deep_space" | "lofi" | "cafe") {
                    0.5
                } else {
                    0.75
                };
            let peak = if cfg.mode == "synthwave" { 0.055 } else { 0.085 };
            let atk = (dur_sec * 0.25).min(0.9);
            let dec = (dur_sec * 0.96 - atk).max(0.2);

            for (idx, &ratio) in chord.iter().enumerate() {
                pad_notes.push(BgmVoiceNote {
                    freq: (cfg.root_freq * octave_mult * ratio).clamp(40.0, 8000.0),
                    wave: if idx == 0 {
                        "sine".to_string()
                    } else {
                        cfg.pad_wave.clone()
                    },
                    offset_sec: 0.0,
                    attack_sec: atk,
                    decay_sec: dec,
                    peak_gain: peak,
                    sustain_gain: 0.018,
                });
            }

            if matches!(
                cfg.mode.as_str(),
                "piano" | "zen_chime" | "dan_tranh" | "cosmic_symphony"
            ) {
                let ratio =
                    cfg.scale_ratios[((step as usize) * 2 + 1) % cfg.scale_ratios.len()];
                melody_note = Some(BgmVoiceNote {
                    freq: (cfg.root_freq * 2.0 * ratio).clamp(80.0, 8000.0),
                    wave: if cfg.mode == "dan_tranh" {
                        "triangle".to_string()
                    } else {
                        "sine".to_string()
                    },
                    offset_sec: 0.35,
                    attack_sec: 0.025,
                    decay_sec: 1.4,
                    peak_gain: 0.065,
                    sustain_gain: 0.0001,
                });
            }
        }
    }

    let out = CompiledBgmStep {
        pack_id: cfg.id,
        mode: cfg.mode,
        noise_type: cfg.noise_type,
        filter_type,
        filter_freq: cfg.filter_freq,
        filter_q,
        bed_gain,
        beat_ms,
        sample_rate: sr,
        pad_notes,
        melody_note,
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}

pub fn audio_generate_noise_bed_f32_impl(
    noise_type: &str,
    length: usize,
    sample_rate: u32,
    seed: u64,
) -> Vec<f32> {
    let sr = sample_rate.clamp(8000, 192000) as f32;
    let safe_len = length.min(576_000);
    if safe_len == 0 {
        return Vec::new();
    }
    let kind = noise_type.trim().to_ascii_lowercase();
    if kind == "none" {
        return vec![0.0; safe_len];
    }

    let mut state = if seed == 0 {
        0x9E37_79B9_7F4A_7C15
    } else {
        seed ^ 0xBF58_476D_1CE4_E5B9
    };
    let mut next_white = || -> f32 {
        state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^= z >> 31;
        let unit = ((z >> 40) as u32 as f32) / ((1u32 << 24) as f32);
        unit * 2.0 - 1.0
    };

    let mut out = Vec::with_capacity(safe_len);
    match kind.as_str() {
        "pink" => {
            let mut b0 = 0.0f32;
            let mut b1 = 0.0f32;
            let mut b2 = 0.0f32;
            for _ in 0..safe_len {
                let w = next_white();
                b0 = 0.996 * b0 + w * 0.032;
                b1 = 0.985 * b1 + w * 0.030;
                b2 = 0.940 * b2 + w * 0.045;
                out.push(((b0 + b1 + b2) * 1.1).clamp(-1.0, 1.0));
            }
        }
        "ocean" => {
            let mut last = 0.0f32;
            let inv_len = 1.0 / (safe_len as f32);
            for i in 0..safe_len {
                let w = next_white();
                last = (last + 0.02 * w) / 1.02;
                let wave_env =
                    0.45 + 0.55 * (0.5 + 0.5 * ((i as f32 * inv_len) * TAU).sin()).powf(1.6);
                out.push((last * 3.2 * wave_env).clamp(-1.0, 1.0));
            }
        }
        "rain_soft" => {
            // Soft pink-ish rain noise with subtle droplet modulation
            let mut b0 = 0.0f32;
            let mut b1 = 0.0f32;
            for i in 0..safe_len {
                let w = next_white();
                b0 = 0.992 * b0 + w * 0.052;
                b1 = 0.960 * b1 + w * 0.045;
                let drop_env = 0.84 + 0.16 * ((i as f32 / sr) * 2.1).sin();
                out.push(((b0 + b1) * 0.85 * drop_env).clamp(-1.0, 1.0));
            }
        }
        "forest_breeze" => {
            // Gentle forest canopy breeze with slow breathing modulation
            let mut last = 0.0f32;
            for i in 0..safe_len {
                let w = next_white();
                last = (last + 0.025 * w) / 1.025;
                let breeze = 0.55 + 0.45 * (0.5 + 0.5 * ((i as f32 / sr) * 0.62).sin());
                out.push((last * 2.8 * breeze).clamp(-1.0, 1.0));
            }
        }
        _ => {
            // Warm brown noise (forest / cafe / deep_space / white fallback)
            let mut last = 0.0f32;
            for i in 0..safe_len {
                let w = next_white();
                last = (last + 0.018 * w) / 1.018;
                let sway = 0.78 + 0.22 * ((i as f32 / sr) * 0.45).sin();
                out.push((last * 2.5 * sway).clamp(-1.0, 1.0));
            }
        }
    }
    out
}

/// Deterministically derives a Phase-2 procedural SFX recipe for `soundEngine.ts`.
pub fn audio_phase2_sound_recipe_json_impl(
    pack_id: &str,
    wave_hint: &str,
    freq_hint: f64,
) -> String {
    const WAVES: [&str; 4] = ["sine", "triangle", "sawtooth", "square"];
    let h = fnv1a_abs(pack_id) as usize;
    let wave = if !wave_hint.trim().is_empty() {
        wave_hint.trim()
    } else {
        WAVES[h % WAVES.len()]
    };
    let sub_wave = WAVES[(h + 1) % WAVES.len()];
    let base_freq = if freq_hint.is_finite() && freq_hint > 40.0 {
        freq_hint
    } else {
        (320 + (h % 380)) as f64
    };
    serde_json::json!({
        "wave": wave,
        "subWave": sub_wave,
        "baseFreq": base_freq,
        "harmonicRatio": 1.5,
        "attackMs": 3.0,
        "decayMs": (110 + (h % 140)) as f64,
        "filterFreq": (2200 + (h % 2600)) as f64,
        "filterQ": 1.4 + ((h % 4) as f64) * 0.4,
        "noiseMix": 0.14,
        "chordIntervals": [1.0, 1.25, 1.5],
        "clickFreq": base_freq * 1.45,
        "coinFreqs": [base_freq * 1.5, base_freq * 1.875, base_freq * 2.25],
        "style": "mechanical",
    })
    .to_string()
}

/* ============================================================================
   3. STRICT AUDIO URI VALIDATOR (SSRF + Scheme + Traversal Guard)
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct ValidatedAudioUri {
    pub valid: bool,
    pub normalized_uri: String,
    pub reason: String,
    pub is_direct_audio: bool,
}

fn has_direct_audio_ext(path_and_query: &str) -> bool {
    let path = path_and_query
        .split('?')
        .next()
        .unwrap_or(path_and_query)
        .split('#')
        .next()
        .unwrap_or(path_and_query)
        .to_ascii_lowercase();
    for ext in [
        ".mp3", ".ogg", ".oga", ".m4a", ".wav", ".aac", ".flac", ".opus", ".webm",
    ] {
        if path.ends_with(ext) {
            return true;
        }
    }
    false
}

fn is_blocked_ipv4(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || ip.is_broadcast()
        || ip.is_multicast()
        || ip.is_unspecified()
        || o[0] == 0
        || o[0] == 127
        || o[0] == 10
        || (o[0] == 172 && (16..=31).contains(&o[1]))
        || (o[0] == 192 && o[1] == 168)
        || (o[0] == 169 && o[1] == 254)
        || (o[0] == 100 && (64..=127).contains(&o[1]))
        || o[0] >= 224
}

fn is_blocked_ipv6(ip: Ipv6Addr) -> bool {
    if ip.is_loopback() || ip.is_unspecified() || ip.is_multicast() {
        return true;
    }
    if let Some(v4) = ip.to_ipv4_mapped().or_else(|| ip.to_ipv4()) {
        if is_blocked_ipv4(v4) {
            return true;
        }
    }
    let seg0 = ip.segments()[0];
    // Unique Local (fc00::/7) or Link-Local (fe80::/10)
    (seg0 & 0xfe00) == 0xfc00 || (seg0 & 0xffc0) == 0xfe80
}

fn is_obfuscated_ip_host(host: &str) -> bool {
    // Reject single-integer IPv4 (e.g. 2130706433), hex (0x7f000001), or octal dotted quads (0177.0.0.1)
    if host.chars().all(|c| c.is_ascii_digit()) {
        return true;
    }
    if host.starts_with("0x") || host.contains(".0x") {
        return true;
    }
    let parts: Vec<&str> = host.split('.').collect();
    if parts.len() == 4 && parts.iter().all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_hexdigit())) {
        // Check octal leading zero or non-standard numeric IPv4
        if parts.iter().any(|p| p.len() > 1 && p.starts_with('0')) {
            return true;
        }
        if parts.iter().all(|p| p.chars().all(|c| c.is_ascii_digit())) && host.parse::<Ipv4Addr>().is_err() {
            return true;
        }
    }
    false
}

fn is_blocked_host(raw_host: &str) -> bool {
    let h = raw_host
        .trim()
        .trim_end_matches('.')
        .to_ascii_lowercase();
    if h.is_empty() {
        return true;
    }
    let bare = h
        .strip_prefix('[')
        .and_then(|s| s.strip_suffix(']'))
        .unwrap_or(h.as_str());

    if bare == "localhost"
        || bare.ends_with(".localhost")
        || bare.ends_with(".local")
        || bare.ends_with(".internal")
        || bare == "host.docker.internal"
        || bare == "metadata.google.internal"
        || bare == "instance-data"
    {
        return true;
    }
    if let Ok(v4) = bare.parse::<Ipv4Addr>() {
        return is_blocked_ipv4(v4);
    }
    if let Ok(v6) = bare.parse::<Ipv6Addr>() {
        return is_blocked_ipv6(v6);
    }
    if is_obfuscated_ip_host(bare) {
        return true;
    }
    // Require at least one valid domain dot on public hosts
    !bare.contains('.')
}

pub fn audio_validate_uri_json_impl(uri: &str) -> String {
    let fail = |reason: &str| -> String {
        serde_json::to_string(&ValidatedAudioUri {
            valid: false,
            normalized_uri: String::new(),
            reason: reason.to_string(),
            is_direct_audio: false,
        })
        .unwrap_or_else(|_| r#"{"valid":false,"normalized_uri":"","reason":"Đường dẫn không hợp lệ.","is_direct_audio":false}"#.to_string())
    };

    let trimmed = uri.trim();
    if trimmed.is_empty() {
        return fail("Vui lòng nhập đường dẫn âm thanh hợp lệ.");
    }
    if trimmed.len() > 1024 {
        return fail("Đường dẫn vượt quá giới hạn 1024 ký tự.");
    }
    if trimmed.chars().any(|c| c.is_control() || matches!(c, '<' | '>' | '"' | '\'' | '\\')) {
        return fail("Đường dẫn chứa ký tự không an toàn.");
    }

    let lower = trimmed.to_ascii_lowercase();

    // 1. Explicitly block dangerous schemes
    for bad_scheme in [
        "javascript:",
        "vbscript:",
        "data:",
        "file:",
        "ftp:",
        "about:",
        "chrome:",
        "ws:",
        "wss:",
    ] {
        if lower.starts_with(bad_scheme) {
            return fail("Giao thức đường dẫn không được phép vì lý do an toàn.");
        }
    }

    // 2. Same-origin relative path (/audio/...)
    if trimmed.starts_with('/') {
        if trimmed.starts_with("//") || trimmed.contains("/..") || trimmed.contains("../") {
            return fail("Đường dẫn tương đối không hợp lệ.");
        }
        return serde_json::to_string(&ValidatedAudioUri {
            valid: true,
            normalized_uri: trimmed.to_string(),
            reason: String::new(),
            is_direct_audio: has_direct_audio_ext(trimmed),
        })
        .unwrap_or_default();
    }

    // 3. Browser local Object URL (`blob:https://...` or `blob:http://...` or `blob:null/...`)
    if let Some(after_blob) = lower.strip_prefix("blob:") {
        if (after_blob.starts_with("https://")
            || after_blob.starts_with("http://")
            || after_blob.starts_with("null/"))
            && !after_blob.contains(' ')
        {
            return serde_json::to_string(&ValidatedAudioUri {
                valid: true,
                normalized_uri: trimmed.to_string(),
                reason: String::new(),
                is_direct_audio: true,
            })
            .unwrap_or_default();
        }
        return fail("Định dạng tệp âm thanh tạm thời không hợp lệ.");
    }

    // 4. Block unencrypted http://
    if let Some(rest_http) = trimmed
        .strip_prefix("http://")
        .or_else(|| trimmed.strip_prefix("HTTP://"))
    {
        let authority = rest_http.split(['/', '?', '#']).next().unwrap_or("");
        let host = extract_host_from_authority(authority);
        if is_blocked_host(host) {
            return fail("Không hỗ trợ địa chỉ mạng nội bộ vì lý do bảo mật.");
        }
        return fail("Chỉ hỗ trợ kết nối bảo mật https:// cho nguồn âm thanh bên ngoài.");
    }

    // 5. Public https:// URL validation
    let rest = if lower.starts_with("https://") {
        &trimmed[8..]
    } else {
        return fail("Đường dẫn cần bắt đầu bằng https:// hoặc đường dẫn nội bộ /audio/...");
    };

    if rest.is_empty() || rest.chars().any(char::is_whitespace) {
        return fail("Đường dẫn không đúng định dạng chuẩn.");
    }

    let slash_pos = rest.find(['/', '?', '#']);
    let (authority, path_part) = match slash_pos {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, "/"),
    };

    // Reject embedded credentials user:pass@host
    if authority.contains('@') {
        return fail("Không cho phép nhúng thông tin xác thực trong đường dẫn.");
    }

    let host = extract_host_from_authority(authority);
    if is_blocked_host(host) {
        return fail("Không hỗ trợ địa chỉ mạng nội bộ vì lý do bảo mật.");
    }

    let normalized_path = if path_part.starts_with('/') {
        path_part.to_string()
    } else {
        format!("/{path_part}")
    };
    let normalized_uri = format!("https://{}{}", authority.to_ascii_lowercase(), normalized_path);

    serde_json::to_string(&ValidatedAudioUri {
        valid: true,
        is_direct_audio: has_direct_audio_ext(&normalized_path),
        normalized_uri,
        reason: String::new(),
    })
    .unwrap_or_default()
}

fn extract_host_from_authority(authority: &str) -> &str {
    if authority.starts_with('[') {
        if let Some(end_bracket) = authority.find(']') {
            return &authority[..=end_bracket];
        }
        return authority;
    }
    authority.split(':').next().unwrap_or(authority)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sfx_and_bgm_compile_all_events_and_packs_deterministically() {
        for ev in [
            "click",
            "success",
            "error",
            "unlock",
            "complete",
            "coin",
            "correct",
            "wrong",
            "quest",
            "gift",
            "levelup",
            "custom_preview",
        ] {
            let res: Value = serde_json::from_str(&audio_compile_sfx_event_json_impl(
                "sound_phim_co_blue",
                ev,
                0.6,
            ))
            .unwrap();
            assert!(!res["tones"].as_array().unwrap().is_empty(), "empty tones for {ev}");
        }

        let p2_sfx: Value = serde_json::from_str(&audio_compile_sfx_event_json_impl(
            "sfx_p2_ngan_ha_01",
            "coin",
            0.5,
        ))
        .unwrap();
        assert_eq!(p2_sfx["tones"].as_array().unwrap().len(), 3);

        let bgm_lofi: Value = serde_json::from_str(&audio_compile_bgm_step_json_impl(
            "bgm_lofi_hoc_tap",
            0,
            44100,
        ))
        .unwrap();
        assert_eq!(bgm_lofi["mode"], "lofi");
        assert_eq!(bgm_lofi["pad_notes"].as_array().unwrap().len(), 4);

        let bgm_piano: Value = serde_json::from_str(&audio_compile_bgm_step_json_impl(
            "bgm_piano_mua_thu",
            1,
            48000,
        ))
        .unwrap();
        assert!(bgm_piano["melody_note"].is_object());

        // Deterministic noise bed
        let n1 = audio_generate_noise_bed_f32_impl("pink", 2048, 44100, 42);
        let n2 = audio_generate_noise_bed_f32_impl("pink", 2048, 44100, 42);
        assert_eq!(n1.len(), 2048);
        assert_eq!(n1, n2);
        assert!(n1.iter().all(|v| v.is_finite() && *v >= -1.0 && *v <= 1.0));

        let ocean = audio_generate_noise_bed_f32_impl("ocean", 1024, 44100, 7);
        assert_eq!(ocean.len(), 1024);
        assert!(ocean.iter().all(|v| v.is_finite()));
    }

    #[test]
    fn strict_audio_uri_validator_blocks_ssrf_and_dangerous_schemes() {
        let blocked = [
            "javascript:alert(1)",
            "data:text/html,<script>alert(1)</script>",
            "file:///etc/passwd",
            "http://127.0.0.1:8080/track.mp3",
            "https://127.0.0.1/track.mp3",
            "http://169.254.169.254/latest/meta-data/",
            "https://169.254.169.254/audio.mp3",
            "https://10.0.0.5/a.mp3",
            "https://172.16.12.4/a.mp3",
            "https://192.168.1.1/a.mp3",
            "https://[::1]/a.mp3",
            "https://[::ffff:127.0.0.1]/a.mp3",
            "https://localhost:3000/a.mp3",
            "http://cdn.example.com/a.mp3",
            "//evil.example.com/a.mp3",
            "https://2130706433/a.mp3",
            "https://0x7f000001/a.mp3",
        ];
        for bad in blocked {
            let v: Value = serde_json::from_str(&audio_validate_uri_json_impl(bad)).unwrap();
            assert_eq!(v["valid"], false, "expected {bad} to be blocked");
            assert!(!v["reason"].as_str().unwrap().is_empty());
        }

        let allowed = [
            "/audio/lofi-rain.mp3",
            "blob:https://metalearn.vn/550e8400-e29b-41d4-a716-446655440000",
            "https://cdn.pixabay.com/audio/2024/05/focus.mp3",
        ];
        for ok in allowed {
            let v: Value = serde_json::from_str(&audio_validate_uri_json_impl(ok)).unwrap();
            assert_eq!(v["valid"], true, "expected {ok} to be allowed");
        }
    }
}
