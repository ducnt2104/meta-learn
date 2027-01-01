//! Microsoft Edge Neural TTS WebSocket Engine + 2-Tier Cache (L1 Moka RAM + L2 Disk).
//!
//! - Zero external CLI/Python dependencies: pure async Rust over `tokio-tungstenite` + `rustls`.
//! - Strict input sanitization (Markdown/HTML/LaTeX cleanup) & XML escaping to prevent SSML injection.
//! - Deterministic SHA-256 cache key `sha256(voice_id + "|" + rate + "|" + pitch + "|" + clean_text)`.
//! - L1 RAM cache (`moka::future::Cache<String, Vec<u8>>`, max ~128 entries / 15 MB) + L2 disk cache
//!   under `media/tts_cache/{hash}.mp3` serving cache hits in < 10 ms.
//! - Clean 503 fallback error when outbound network is offline — NEVER panics.

use crate::error::{AppError, AppResult};
use chrono::Utc;
use futures_util::{SinkExt, StreamExt};
use moka::future::Cache;
use rand::RngCore;
use regex::Regex;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::{Once, OnceLock};
use std::time::Duration;
use tokio::sync::Semaphore;
use tokio_tungstenite::tungstenite::http::Uri;
use tokio_tungstenite::tungstenite::{ClientRequestBuilder, Error as WsError, Message};
use uuid::Uuid;

const EDGE_TRUSTED_CLIENT_TOKEN: &str = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const EDGE_CHROMIUM_MAJOR: &str = "143";
const EDGE_SEC_MS_GEC_VERSION: &str = "2-143.0.3650.75";
const EDGE_ORIGIN: &str = "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold";
const WIN_EPOCH_OFFSET_SECS: u64 = 11_644_473_600;

static CLOCK_SKEW_SECS: AtomicI64 = AtomicI64::new(0);

pub const MAX_TTS_CLEAN_CHARS: usize = 1200;
const MAX_TTS_RAW_CHARS: usize = 4000;
const MAX_AUDIO_PAYLOAD_BYTES: usize = 4 * 1024 * 1024;
const L1_CACHE_MAX_BYTES: u64 = 15 * 1024 * 1024;
const L1_MIN_ENTRY_WEIGHT: usize = 120_000; // 15 MB / 120 KB ≈ 128 entries cap
const UPSTREAM_TIMEOUT_SECS: u64 = 15;
const MAX_CONCURRENT_UPSTREAM: usize = 8;

#[derive(Debug, Clone, Serialize)]
pub struct NeuralVoicePack {
    pub id: &'static str,
    pub name: &'static str,
    pub short_name: &'static str,
    pub locale: &'static str,
    pub gender: &'static str,
    pub edge_voice: &'static str,
    #[serde(skip_serializing)]
    pub fallback_edge_voice: &'static str,
    pub base_pitch_hz: i32,
    pub base_rate: f32,
    pub free: bool,
    pub shop_item_id: &'static str,
    pub description: &'static str,
    pub sample_text: &'static str,
}

pub const NEURAL_VOICE_PACKS: &[NeuralVoicePack] = &[
    NeuralVoicePack {
        id: "voice_vi_hoaimy",
        name: "Giọng Nữ truyền cảm (Hoài My)",
        short_name: "Hoài My",
        locale: "vi-VN",
        gender: "female",
        edge_voice: "vi-VN-HoaiMyNeural",
        fallback_edge_voice: "en-US-AvaMultilingualNeural",
        base_pitch_hz: 0,
        base_rate: 1.0,
        free: true,
        shop_item_id: "voice_vi_hoaimy",
        description: "Giọng nữ tiếng Việt tự nhiên, ấm áp và rõ chữ cho mọi bài giảng và câu hỏi.",
        sample_text: "Chào bạn! Hôm nay chúng ta cùng chinh phục mục tiêu học tập thật hiệu quả nhé.",
    },
    NeuralVoicePack {
        id: "voice_vi_namminh",
        name: "Giọng Nam ấm áp (Nam Minh)",
        short_name: "Nam Minh",
        locale: "vi-VN",
        gender: "male",
        edge_voice: "vi-VN-NamMinhNeural",
        fallback_edge_voice: "en-US-AndrewMultilingualNeural",
        base_pitch_hz: 0,
        base_rate: 1.0,
        free: true,
        shop_item_id: "voice_vi_namminh",
        description: "Giọng nam tiếng Việt trầm ấm, điềm tĩnh, dễ nghe khi ôn luyện dài giờ.",
        sample_text: "Xin chào! Hãy giữ tinh thần bình tĩnh và tập trung cho từng câu hỏi phía trước.",
    },
    NeuralVoicePack {
        id: "voice_vi_tutor",
        name: "Giọng Trợ giảng năng động",
        short_name: "Trợ giảng",
        locale: "vi-VN",
        gender: "female",
        edge_voice: "vi-VN-HoaiMyNeural",
        fallback_edge_voice: "en-US-EmmaMultilingualNeural",
        base_pitch_hz: 6,
        base_rate: 1.05,
        free: false,
        shop_item_id: "voice_vi_tutor",
        description: "Giọng trợ giảng tươi sáng, nhịp điệu nhanh nhẹn tiếp thêm năng lượng học tập.",
        sample_text: "Tuyệt vời! Bạn đang tiến bộ rất nhanh, cùng nhau giải câu tiếp theo nào!",
    },
    NeuralVoicePack {
        id: "voice_vi_calm",
        name: "Giọng Đọc sâu thư viện",
        short_name: "Thư viện",
        locale: "vi-VN",
        gender: "male",
        edge_voice: "vi-VN-NamMinhNeural",
        fallback_edge_voice: "en-US-AndrewMultilingualNeural",
        base_pitch_hz: -4,
        base_rate: 0.95,
        free: false,
        shop_item_id: "voice_vi_calm",
        description: "Giọng đọc trầm lắng, khoan thai như không gian thư viện đêm yên tĩnh.",
        sample_text: "Hãy hít thở sâu, lắng nghe từng ý chính và ghi nhớ kiến thức thật bền vững.",
    },
    NeuralVoicePack {
        id: "voice_en_aria",
        name: "Giọng Anh-Mỹ chuẩn (Aria)",
        short_name: "Aria (US)",
        locale: "en-US",
        gender: "female",
        edge_voice: "en-US-AriaNeural",
        fallback_edge_voice: "en-US-AvaMultilingualNeural",
        base_pitch_hz: 0,
        base_rate: 1.0,
        free: true,
        shop_item_id: "voice_en_aria",
        description: "Giọng nữ Anh-Mỹ tự nhiên, phát âm chuẩn cho luyện nghe và từ vựng tiếng Anh.",
        sample_text: "Welcome back! Stay focused and enjoy every step of your learning journey.",
    },
    NeuralVoicePack {
        id: "voice_en_guy",
        name: "Giọng Anh-Mỹ học thuật (Guy)",
        short_name: "Guy (US)",
        locale: "en-US",
        gender: "male",
        edge_voice: "en-US-GuyNeural",
        fallback_edge_voice: "en-US-AndrewMultilingualNeural",
        base_pitch_hz: 0,
        base_rate: 1.0,
        free: false,
        shop_item_id: "voice_en_guy",
        description: "Giọng nam Anh-Mỹ rõ ràng, phong thái học thuật chuyên nghiệp cho luyện thi IELTS.",
        sample_text: "Mastering difficult concepts takes patience, curiosity, and consistent daily practice.",
    },
];

#[derive(Debug, Clone, Deserialize)]
pub struct TtsRequest {
    pub text: String,
    #[serde(default)]
    pub voice_id: Option<String>,
    #[serde(default)]
    pub rate: Option<f32>,
    #[serde(default)]
    pub pitch: Option<i32>,
    #[serde(default)]
    pub lang: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TtsCacheHitKind {
    Ram,
    Disk,
    Miss,
}

impl TtsCacheHitKind {
    pub fn header_value(self) -> &'static str {
        match self {
            Self::Ram | Self::Disk => "HIT",
            Self::Miss => "MISS",
        }
    }

    pub fn tier_value(self) -> &'static str {
        match self {
            Self::Ram => "ram",
            Self::Disk => "disk",
            Self::Miss => "origin",
        }
    }
}

pub struct TtsSynthesisOutput {
    pub audio_mp3: Vec<u8>,
    pub cache_kind: TtsCacheHitKind,
    pub cache_key: String,
    pub voice_id: &'static str,
}

fn l1_cache() -> &'static Cache<String, Vec<u8>> {
    static CACHE: OnceLock<Cache<String, Vec<u8>>> = OnceLock::new();
    CACHE.get_or_init(|| {
        Cache::builder()
            .weigher(|_k: &String, v: &Vec<u8>| {
                v.len().max(L1_MIN_ENTRY_WEIGHT).min(u32::MAX as usize) as u32
            })
            .max_capacity(L1_CACHE_MAX_BYTES)
            .time_to_idle(Duration::from_secs(60 * 60))
            .build()
    })
}

fn upstream_semaphore() -> &'static Semaphore {
    static SEM: OnceLock<Semaphore> = OnceLock::new();
    SEM.get_or_init(|| Semaphore::new(MAX_CONCURRENT_UPSTREAM))
}

fn ensure_rustls_crypto_provider() {
    static INIT: Once = Once::new();
    INIT.call_once(|| {
        // Both `ring` and `aws-lc-rs` exist in Cargo.lock; install `ring` explicitly
        // so `tokio-tungstenite`'s `ClientConfig::builder()` never panics.
        #[allow(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
    });
}

pub fn list_voice_packs() -> &'static [NeuralVoicePack] {
    NEURAL_VOICE_PACKS
}

pub fn resolve_voice_pack(
    voice_id: Option<&str>,
    lang_hint: Option<&str>,
) -> AppResult<&'static NeuralVoicePack> {
    if let Some(raw_id) = voice_id.map(str::trim).filter(|s| !s.is_empty()) {
        if let Some(found) = NEURAL_VOICE_PACKS
            .iter()
            .find(|v| v.id.eq_ignore_ascii_case(raw_id) || v.edge_voice.eq_ignore_ascii_case(raw_id))
        {
            return Ok(found);
        }
        return Err(AppError::field_validation(
            "voice_id",
            "INVALID_VOICE_ID",
            "Gói giọng đọc không hợp lệ. Vui lòng chọn một trong các giọng đọc hỗ trợ.",
        ));
    }

    if let Some(lang) = lang_hint.map(str::trim).filter(|s| !s.is_empty()) {
        if lang.to_ascii_lowercase().starts_with("en") {
            return Ok(&NEURAL_VOICE_PACKS[4]); // voice_en_aria
        }
    }
    Ok(&NEURAL_VOICE_PACKS[0]) // voice_vi_hoaimy
}

struct SanitizeRegexes {
    code_fence: Regex,
    inline_code: Regex,
    md_link: Regex,
    html_tag: Regex,
    latex_frac: Regex,
    latex_sqrt: Regex,
    latex_cmd: Regex,
    url: Regex,
    md_markers: Regex,
    multi_ws: Regex,
}

fn sanitize_regexes() -> &'static SanitizeRegexes {
    static RE: OnceLock<SanitizeRegexes> = OnceLock::new();
    RE.get_or_init(|| SanitizeRegexes {
        code_fence: Regex::new(r"(?s)```.*?```").expect("valid code_fence regex"),
        inline_code: Regex::new(r"`([^`]+)`").expect("valid inline_code regex"),
        md_link: Regex::new(r"!?\[([^\]]+)\]\([^\)]+\)").expect("valid md_link regex"),
        html_tag: Regex::new(r"<[^>]+>").expect("valid html_tag regex"),
        latex_frac: Regex::new(r"\\d?frac\{([^{}]+)\}\{([^{}]+)\}").expect("valid latex_frac regex"),
        latex_sqrt: Regex::new(r"\\sqrt\{([^{}]+)\}").expect("valid latex_sqrt regex"),
        latex_cmd: Regex::new(r"\\[a-zA-Z]+").expect("valid latex_cmd regex"),
        url: Regex::new(r"https?://\S+").expect("valid url regex"),
        md_markers: Regex::new(r"[*_~#>|]+").expect("valid md_markers regex"),
        multi_ws: Regex::new(r"\s+").expect("valid multi_ws regex"),
    })
}

/// Strips Markdown, HTML, and LaTeX markup into clean, natural-sounding speech text.
pub fn sanitize_tts_text(raw: &str) -> String {
    let re = sanitize_regexes();
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }

    // Clamp overly huge raw payloads before regex work to guard CPU.
    let bounded: String = trimmed.chars().take(MAX_TTS_RAW_CHARS).collect();

    // 1. Strip code blocks, inline code, markdown links, HTML tags, raw URLs
    let s = re.code_fence.replace_all(&bounded, " ");
    let s = re.md_link.replace_all(&s, "$1");
    let s = re.inline_code.replace_all(&s, "$1");
    let s = re.html_tag.replace_all(&s, " ");
    let s = re.url.replace_all(&s, " ");

    // 2. Replace common LaTeX math constructs with spoken text before removing remaining commands
    let s = re.latex_frac.replace_all(&s, " $1 trên $2 ");
    let s = re.latex_sqrt.replace_all(&s, " căn bậc hai của $1 ");
    let s = s
        .replace("\\times", " nhân ")
        .replace("\\cdot", " nhân ")
        .replace("\\div", " chia ")
        .replace("\\pm", " cộng trừ ")
        .replace("\\leq", " nhỏ hơn hoặc bằng ")
        .replace("\\le", " nhỏ hơn hoặc bằng ")
        .replace("\\geq", " lớn hơn hoặc bằng ")
        .replace("\\ge", " lớn hơn hoặc bằng ")
        .replace("\\neq", " khác ")
        .replace("\\approx", " xấp xỉ ")
        .replace("\\infty", " vô cực ")
        .replace("\\pi", " pi ")
        .replace("\\alpha", " an-pha ")
        .replace("\\beta", " bê-ta ")
        .replace("\\theta", " thê-ta ")
        .replace("\\Delta", " đen-ta ")
        .replace("\\rightarrow", " suy ra ")
        .replace("\\Rightarrow", " suy ra ")
        .replace("\\Leftrightarrow", " tương đương ");

    let s = re.latex_cmd.replace_all(&s, " ");

    // 3. Remove remaining LaTeX delimiters / braces and Markdown punctuation
    let s = s
        .replace("$$", " ")
        .replace('$', " ")
        .replace(['{', '}', '^', '\\'], " ");
    let s = re.md_markers.replace_all(&s, " ");

    // 4. Convert line breaks to gentle pauses and normalize whitespace
    let mut normalized = String::with_capacity(s.len());
    for ch in s.chars() {
        if ch == '\n' || ch == '\r' {
            normalized.push_str(". ");
        } else if ch.is_control() {
            normalized.push(' ');
        } else {
            normalized.push(ch);
        }
    }

    let collapsed = re.multi_ws.replace_all(&normalized, " ");
    let cleaned = collapsed
        .replace(". .", ".")
        .replace(" .", ".")
        .replace(" ,", ",");
    cleaned.trim().to_string()
}

/// Strictly escapes XML special characters and drops forbidden XML 1.0 control chars
/// to guarantee zero SSML injection.
pub fn escape_ssml_xml(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 16);
    for ch in text.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            c if (c as u32) < 0x20 && c != '\t' && c != '\n' && c != '\r' => {}
            c => out.push(c),
        }
    }
    out
}

const SHA256_INITIAL: [u32; 8] = [
    0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19,
];
const SHA256_STATE_V2: [u32; 8] = [
    0xFD9FBEA2, 0x91243CE7, 0xBE499094, 0xCD2E1E0A, 0x6C006F49, 0x04BD35AB, 0xFEB0A7E4, 0x03EFFBD2,
];
const SHA256_SCHEDULE_V2: [u32; 14] = [
    0xEB24BF9E, 0x1558691F, 0xA0C09EE2, 0x0CFA32BA, 0xA622EE8C, 0xD1DD9491, 0xC0DD25A0, 0xF9E70AB6,
    0xF0C31573, 0x7058CE4E, 0x7188E606, 0x00E5AB33, 0xD258B060, 0x72766564,
];
const SHA256_ROUND_CONSTANTS: [u32; 64] = [
    0x428A2F98, 0x71374491, 0xB5C0FBCF, 0xE9B5DBA5, 0x3956C25B, 0x59F111F1, 0x923F82A4, 0xAB1C5ED5,
    0xD807AA98, 0x12835B01, 0x243185BE, 0x550C7DC3, 0x72BE5D74, 0x80DEB1FE, 0x9BDC06A7, 0xC19BF174,
    0xE49B69C1, 0xEFBE4786, 0x0FC19DC6, 0x240CA1CC, 0x2DE92C6F, 0x4A7484AA, 0x5CB0A9DC, 0x76F988DA,
    0x983E5152, 0xA831C66D, 0xB00327C8, 0xBF597FC7, 0xC6E00BF3, 0xD5A79147, 0x06CA6351, 0x14292967,
    0x27B70A85, 0x2E1B2138, 0x4D2C6DFC, 0x53380D13, 0x650A7354, 0x766A0ABB, 0x81C2C92E, 0x92722C85,
    0xA2BFE8A1, 0xA81A664B, 0xC24B8B70, 0xC76C51A3, 0xD192E819, 0xD6990624, 0xF40E3585, 0x106AA070,
    0x19A4C116, 0x1E376C08, 0x2748774C, 0x34B0BCB5, 0x391C0CB3, 0x4ED8AA4A, 0x5B9CCA4F, 0x682E6FF3,
    0x748F82EE, 0x78A5636F, 0x84C87814, 0x8CC70208, 0x90BEFFFA, 0xA4506CEB, 0xBEF9A3F7, 0xC67178F2,
];
const SHA256_ADJUSTMENT: u32 = 0xC9DC06A7;
const SHA256_SIGMA0_ADJUSTMENT: u32 = 0x059C0B80;
const SHA256_SIGMA1_ADJUSTMENT: u32 = 0x000B92C0;

const CS64_COEFFICIENTS: [(u32, u32); 14] = [
    (0xE82E91B1, 0xB32700D0),
    (0x44DE24C6, 0x88DFF51D),
    (0x3BEB65BC, 0x29514038),
    (0xC89C5933, 0xB328CBDF),
    (0x8D1EC211, 0xD405B4D5),
    (0x314EF5D5, 0x26E55F3C),
    (0xE92491B1, 0x607801C6),
    (0xF0A5B9D5, 0x82B2C1FB),
    (0x06064CF3, 0xFA51A3DA),
    (0xDA79FA60, 0x207CC464),
    (0xBED20560, 0x3C3C74F3),
    (0x89F9C9F8, 0xD2D14B61),
    (0x35FA38C6, 0xBB04A2C1),
    (0xCB49E3C6, 0xC5626167),
];
const CS64_FACTOR: u32 = 0x82893933;
const CS64_ADJUSTMENT0: u32 = 0xF2F90B1A;
const CS64_ADJUSTMENT1: u32 = 0x0B1A0000;

#[inline]
fn sigma0(v: u32) -> u32 {
    v.rotate_right(7) ^ v.rotate_right(18) ^ (v >> 3)
}

#[inline]
fn sigma1(v: u32) -> u32 {
    v.rotate_right(17) ^ v.rotate_right(19) ^ (v >> 10)
}

fn expand_sha256_schedule(words: &mut [u32; 64], first_word: usize) {
    for i in first_word..64 {
        words[i] = sigma1(words[i - 2])
            .wrapping_add(words[i - 7])
            .wrapping_add(sigma0(words[i - 15]))
            .wrapping_add(words[i - 16]);
    }
}

fn sha256_rounds_v2(state: [u32; 8], words: &[u32; 64], first_round: usize) -> [u32; 8] {
    let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = state;
    for i in first_round..64 {
        let k = if first_round == 14 && i == 14 {
            SHA256_ADJUSTMENT
        } else {
            SHA256_ROUND_CONSTANTS[i]
        };
        let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
        let ch = g ^ (e & (f ^ g));
        let t1 = h
            .wrapping_add(s1)
            .wrapping_add(ch)
            .wrapping_add(k)
            .wrapping_add(words[i]);
        let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
        let maj = (a & b) | (c & (a | b));
        let t2 = s0.wrapping_add(maj);

        h = g;
        g = f;
        f = e;
        e = d.wrapping_add(t1);
        d = c;
        c = b;
        b = a;
        a = t1.wrapping_add(t2);
    }
    [a, b, c, d, e, f, g, h]
}

fn sha256_v2_init(prefix7: &[u8]) -> [u32; 8] {
    let mut words = [0u32; 64];
    words[14] = u32::from_be_bytes([0, prefix7[0], prefix7[1], prefix7[2]]);
    words[15] = u32::from_be_bytes([prefix7[3], prefix7[4], prefix7[5], prefix7[6]]);

    for index in 16..30 {
        let mut value = SHA256_SCHEDULE_V2[index - 16];
        if index - 2 >= 14 {
            let s1 = if index == 16 {
                sigma1(words[index - 2]) ^ SHA256_SIGMA1_ADJUSTMENT
            } else {
                sigma1(words[index - 2])
            };
            value = value.wrapping_add(s1);
        }
        if index - 7 >= 14 {
            value = value.wrapping_add(words[index - 7]);
        }
        if index - 15 >= 14 {
            let s0 = if index == 29 {
                sigma0(words[index - 15]) ^ SHA256_SIGMA0_ADJUSTMENT
            } else {
                sigma0(words[index - 15])
            };
            value = value.wrapping_add(s0);
        }
        words[index] = value;
    }

    words[30] = sigma1(words[28])
        .wrapping_add(words[23])
        .wrapping_add(sigma0(words[15]))
        .wrapping_add(words[14])
        .wrapping_add(SHA256_ADJUSTMENT)
        .wrapping_sub(SHA256_ROUND_CONSTANTS[14]);

    expand_sha256_schedule(&mut words, 31);
    let working = sha256_rounds_v2(SHA256_STATE_V2, &words, 14);
    let mut out = [0u32; 8];
    for i in 0..8 {
        out[i] = SHA256_INITIAL[i].wrapping_add(working[i]);
    }
    out
}

fn sha256_v2_digest(data: &[u8]) -> [u8; 32] {
    debug_assert!(data.len() >= 7);
    let total_len = 57usize + data.len();
    let pad_zeros = (55isize - total_len as isize).rem_euclid(64) as usize;
    let mut padded = Vec::with_capacity(data.len() - 7 + 1 + pad_zeros + 8);
    padded.extend_from_slice(&data[7..]);
    padded.push(0x80);
    padded.resize(padded.len() + pad_zeros, 0u8);
    padded.extend_from_slice(&((total_len as u64) * 8).to_be_bytes());

    let mut state = sha256_v2_init(&data[..7]);
    for chunk in padded.as_chunks::<64>().0 {
        let mut words = [0u32; 64];
        for (i, w) in chunk.as_chunks::<4>().0.iter().enumerate() {
            words[i] = u32::from_be_bytes([w[0], w[1], w[2], w[3]]);
        }
        expand_sha256_schedule(&mut words, 16);
        let working = sha256_rounds_v2(state, &words, 0);
        for i in 0..8 {
            state[i] = state[i].wrapping_add(working[i]);
        }
    }

    let mut out = [0u8; 32];
    for (i, word) in state.iter().enumerate() {
        out[i * 4..(i + 1) * 4].copy_from_slice(&word.to_be_bytes());
    }
    out
}

fn cs64_v2_digest(data: &[u8], digest: &[u8; 32]) -> (u32, u32) {
    let key_a = u32::from_le_bytes([digest[0], digest[1], digest[2], digest[3]]) | 1;
    let key_b = u32::from_le_bytes([digest[4], digest[5], digest[6], digest[7]]) | 1;
    let factors = [
        key_a.wrapping_mul(CS64_FACTOR),
        key_b.wrapping_mul(CS64_FACTOR),
    ];

    let mut terms = Vec::with_capacity(CS64_COEFFICIENTS.len() + (data.len() / 4) + 4);
    let mut offsets = Vec::with_capacity(CS64_COEFFICIENTS.len() + (data.len() / 4) + 4);
    for (idx, &(coeff, offset)) in CS64_COEFFICIENTS.iter().enumerate() {
        terms.push(coeff.wrapping_mul(factors[idx % 2]));
        offsets.push(offset);
    }

    // Little-endian u32 words of `b"\x00" + data`, zero-padded to an even word count
    let mut raw = Vec::with_capacity(data.len() + 8);
    raw.push(0u8);
    raw.extend_from_slice(data);
    while raw.len() % 4 != 0 {
        raw.push(0u8);
    }
    let mut words = Vec::with_capacity((raw.len() / 4) + 1);
    for chunk in raw.as_chunks::<4>().0 {
        words.push(u32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
    }
    if words.len() % 2 == 1 {
        words.push(0u32);
    }

    for (idx, word) in words.into_iter().enumerate() {
        let mut term = word.wrapping_mul(if idx % 2 == 0 { key_a } else { key_b });
        let mut offset = word
            .rotate_left(16)
            .wrapping_mul(if idx % 2 == 0 { 0xEF0569FB } else { 0xC31713DB });
        if idx == 0 {
            term = term.wrapping_add(CS64_ADJUSTMENT0.wrapping_mul(factors[0]));
            offset = offset.wrapping_add(CS64_ADJUSTMENT1);
        }
        terms.push(term);
        offsets.push(offset);
    }

    let mut swap_acc: u32 = 0;
    let mut swap_last: u32 = 0;
    let mut state: u32 = 0;
    let mut acc: u32 = 0;

    for idx in (0..terms.len()).step_by(2) {
        let x = terms[idx];
        let y = terms[idx + 1];

        let t = offsets[idx].wrapping_add(x).rotate_left(16);
        let q = t.wrapping_mul(0x76F50F34);
        swap_acc = swap_acc.wrapping_add(q.rotate_left(16).wrapping_mul(0xC3EFEA97).wrapping_add(q));

        let t = offsets[idx + 1].wrapping_add(y).rotate_left(16);
        let q = t.wrapping_mul(0x1881CE3C);
        swap_last = q.rotate_left(16).wrapping_mul(0x35BD1EC9).wrapping_add(q);
        swap_acc = swap_acc.wrapping_add(swap_last);

        state = state.wrapping_mul(key_a).wrapping_add(x);
        state = state.rotate_left(16).wrapping_mul(0xCF98B111);
        state = state.rotate_left(16).wrapping_mul(0x87085B9F);
        state = state.rotate_left(16).wrapping_mul(0x12CEB96D);
        state = state.rotate_left(16).wrapping_mul(0x257E1D83);
        acc = acc.wrapping_add(state);

        let t = state.wrapping_mul(key_b).wrapping_add(y);
        let t = t.rotate_left(16).wrapping_mul(0xA27416F5);
        let t = t.rotate_left(16).wrapping_mul(0xD38396FF);
        state = t
            .rotate_left(16)
            .wrapping_mul(0x7C932B89)
            .rotate_left(16)
            .wrapping_mul(0xBFA49F69);
        acc = acc.wrapping_add(state);
    }

    (swap_last ^ state, swap_acc ^ acc)
}

/// Computes Microsoft Edge TTS v2 `Sec-MS-GEC` token (`<16-hex CS64>-<64-hex SHA256>`)
/// for the given UTC Unix timestamp (seconds), matching `Sec-MS-GEC-Version: 2-143.0.3650.75`.
pub fn compute_sec_ms_gec(unix_secs: u64) -> String {
    let mut ticks = unix_secs.saturating_add(WIN_EPOCH_OFFSET_SECS);
    ticks -= ticks % 300;
    let ticks_100ns: u128 = (ticks as u128) * 10_000_000u128;
    let payload = format!("{ticks_100ns}{EDGE_TRUSTED_CLIENT_TOKEN}");
    let digest = sha256_v2_digest(payload.as_bytes());
    let (w0, w1) = cs64_v2_digest(payload.as_bytes(), &digest);
    let mut cs64_bytes = [0u8; 8];
    cs64_bytes[0..4].copy_from_slice(&w0.to_le_bytes());
    cs64_bytes[4..8].copy_from_slice(&w1.to_le_bytes());
    format!(
        "{}-{}",
        hex::encode_upper(cs64_bytes),
        hex::encode_upper(digest)
    )
}

/// Computes deterministic SHA-256 cache key `sha256(voice_id + "|" + rate + "|" + pitch + "|" + clean_text)`.
pub fn compute_cache_key(voice_id: &str, rate: f32, pitch: i32, clean_text: &str) -> String {
    let key_input = format!("{voice_id}|{rate:.2}|{pitch}|{clean_text}");
    hex::encode(Sha256::digest(key_input.as_bytes()))
}

pub fn format_prosody_rate(voice: &NeuralVoicePack, req_rate: f32) -> String {
    let eff = (voice.base_rate * req_rate).clamp(0.5, 2.0);
    let pct = ((eff - 1.0) * 100.0).round() as i32;
    if pct >= 0 {
        format!("+{pct}%")
    } else {
        format!("{pct}%")
    }
}

pub fn format_prosody_pitch(voice: &NeuralVoicePack, req_pitch: i32) -> String {
    let eff = (voice.base_pitch_hz + req_pitch).clamp(-40, 40);
    if eff >= 0 {
        format!("+{eff}Hz")
    } else {
        format!("{eff}Hz")
    }
}

fn format_edge_voice_full_name(edge_voice: &str) -> String {
    if edge_voice.starts_with("Microsoft Server Speech Text to Speech Voice") {
        return edge_voice.to_string();
    }
    let parts: Vec<&str> = edge_voice.split('-').collect();
    if parts.len() >= 3 {
        let locale = format!("{}-{}", parts[0], parts[1]);
        let name = parts[2..].join("-");
        return format!("Microsoft Server Speech Text to Speech Voice ({locale}, {name})");
    }
    edge_voice.to_string()
}

fn build_ssml_for_edge_voice(
    voice: &NeuralVoicePack,
    edge_voice_override: &str,
    req_rate: f32,
    req_pitch: i32,
    clean_text: &str,
) -> String {
    let rate_str = format_prosody_rate(voice, req_rate);
    let pitch_str = format_prosody_pitch(voice, req_pitch);
    let escaped = escape_ssml_xml(clean_text);
    let full_voice_name = format_edge_voice_full_name(edge_voice_override);
    format!(
        "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='{}'><prosody pitch='{}' rate='{}' volume='+0%'>{}</prosody></voice></speak>",
        full_voice_name, pitch_str, rate_str, escaped
    )
}

#[cfg(test)]
fn build_ssml_document(
    voice: &NeuralVoicePack,
    req_rate: f32,
    req_pitch: i32,
    clean_text: &str,
) -> String {
    build_ssml_for_edge_voice(voice, voice.edge_voice, req_rate, req_pitch, clean_text)
}

fn format_edge_timestamp() -> String {
    Utc::now()
        .format("%a %b %d %Y %H:%M:%S GMT+0000 (Coordinated Universal Time)")
        .to_string()
}

fn generate_muid() -> String {
    let mut bytes = [0u8; 16];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    hex::encode_upper(bytes)
}

pub fn resolve_tts_cache_dir(media_storage_dir: Option<&Path>) -> PathBuf {
    match media_storage_dir {
        Some(base) => base.join("tts_cache"),
        None => PathBuf::from("media").join("tts_cache"),
    }
}

/// Validates request parameters, checks L1 RAM + L2 disk caches, and synthesizes via Edge Neural TTS on miss.
pub async fn synthesize_speech_cached(
    req: &TtsRequest,
    cache_dir: &Path,
) -> AppResult<TtsSynthesisOutput> {
    let voice = resolve_voice_pack(req.voice_id.as_deref(), req.lang.as_deref())?;

    let rate = req.rate.unwrap_or(1.0);
    if !rate.is_finite() || !(0.75..=1.5).contains(&rate) {
        return Err(AppError::field_validation(
            "rate",
            "INVALID_TTS_RATE",
            "Tốc độ đọc phải nằm trong khoảng 0.75x đến 1.5x.",
        ));
    }

    let pitch = req.pitch.unwrap_or(0);
    if !(-20..=20).contains(&pitch) {
        return Err(AppError::field_validation(
            "pitch",
            "INVALID_TTS_PITCH",
            "Cao độ giọng đọc phải nằm trong khoảng -20Hz đến +20Hz.",
        ));
    }

    let clean_text = sanitize_tts_text(&req.text);
    let clean_len = clean_text.chars().count();
    if clean_len == 0 || clean_len > MAX_TTS_CLEAN_CHARS {
        return Err(AppError::field_validation(
            "text",
            "INVALID_TTS_TEXT",
            format!("Nội dung cần đọc phải từ 1 đến {MAX_TTS_CLEAN_CHARS} ký tự hợp lệ."),
        ));
    }

    let cache_key = compute_cache_key(voice.id, rate, pitch, &clean_text);

    // 1. L1 Moka RAM cache (< 1 ms)
    if let Some(cached) = l1_cache().get(&cache_key).await {
        return Ok(TtsSynthesisOutput {
            audio_mp3: cached,
            cache_kind: TtsCacheHitKind::Ram,
            cache_key,
            voice_id: voice.id,
        });
    }

    // 2. L2 Disk cache (`media/tts_cache/{hash}.mp3`, < 10 ms)
    let disk_path = cache_dir.join(format!("{cache_key}.mp3"));
    if let Ok(bytes) = tokio::fs::read(&disk_path).await {
        if bytes.len() > 64 {
            l1_cache().insert(cache_key.clone(), bytes.clone()).await;
            return Ok(TtsSynthesisOutput {
                audio_mp3: bytes,
                cache_kind: TtsCacheHitKind::Disk,
                cache_key,
                voice_id: voice.id,
            });
        }
    }

    // 3. Cache miss -> synthesize via Microsoft Edge Neural TTS WebSocket
    let audio_mp3 = synthesize_edge_neural_mp3(voice, rate, pitch, &clean_text).await?;

    // Populate L1 RAM cache + persist atomically to L2 disk cache
    l1_cache().insert(cache_key.clone(), audio_mp3.clone()).await;
    persist_disk_cache_atomic(cache_dir, &disk_path, &audio_mp3).await;

    Ok(TtsSynthesisOutput {
        audio_mp3,
        cache_kind: TtsCacheHitKind::Miss,
        cache_key,
        voice_id: voice.id,
    })
}

async fn persist_disk_cache_atomic(cache_dir: &Path, target: &Path, data: &[u8]) {
    if let Err(err) = tokio::fs::create_dir_all(cache_dir).await {
        tracing::warn!(error = %err, dir = %cache_dir.display(), "Could not create TTS cache directory");
        return;
    }
    let tmp_name = format!(
        ".tmp_{}_{}.mp3",
        Uuid::new_v4().simple(),
        Utc::now().timestamp_millis()
    );
    let tmp_path = cache_dir.join(tmp_name);
    if let Err(err) = tokio::fs::write(&tmp_path, data).await {
        tracing::warn!(error = %err, "Failed writing temporary TTS cache file");
        return;
    }
    if let Err(err) = tokio::fs::rename(&tmp_path, target).await {
        // Fallback: remove stray temp file; another worker may have already written target
        let _ = tokio::fs::remove_file(&tmp_path).await;
        if !target.exists() {
            tracing::warn!(error = %err, "Failed renaming TTS cache file");
        }
    }
}

async fn synthesize_edge_neural_mp3(
    voice: &NeuralVoicePack,
    req_rate: f32,
    req_pitch: i32,
    clean_text: &str,
) -> AppResult<Vec<u8>> {
    ensure_rustls_crypto_provider();

    let _permit = tokio::time::timeout(
        Duration::from_secs(6),
        upstream_semaphore().acquire(),
    )
    .await
    .map_err(|_| {
        AppError::ServiceUnavailable {
            code: "TTS_BUSY",
            message: "Hệ thống giọng đọc đang bận xử lý. Vui lòng thử lại sau giây lát.".to_string(),
        }
    })?
    .map_err(|_| AppError::ServiceUnavailable {
        code: "TTS_UPSTREAM_UNAVAILABLE",
        message: "Dịch vụ giọng đọc tạm thời không khả dụng.".to_string(),
    })?;

    let mut candidates: Vec<&str> = vec![voice.edge_voice];
    if !candidates.contains(&voice.fallback_edge_voice) {
        candidates.push(voice.fallback_edge_voice);
    }
    let secondary_fallback = if voice.gender == "male" {
        "en-US-BrianMultilingualNeural"
    } else {
        "en-US-EmmaMultilingualNeural"
    };
    if !candidates.contains(&secondary_fallback) {
        candidates.push(secondary_fallback);
    }
    if !candidates.contains(&"en-US-AvaMultilingualNeural") {
        candidates.push("en-US-AvaMultilingualNeural");
    }

    let mut last_err: Option<String> = None;

    for (idx, candidate_voice) in candidates.iter().enumerate() {
        if idx > 0 {
            tokio::time::sleep(Duration::from_millis(200)).await;
        }
        let ssml = build_ssml_for_edge_voice(voice, candidate_voice, req_rate, req_pitch, clean_text);
        let res = tokio::time::timeout(
            Duration::from_secs(UPSTREAM_TIMEOUT_SECS),
            edge_ws_synthesize_once(&ssml),
        )
        .await;

        match res {
            Ok(Ok(bytes)) if bytes.len() > 64 => {
                if idx > 0 {
                    tracing::info!(
                        voice = voice.id,
                        fallback_voice = *candidate_voice,
                        bytes = bytes.len(),
                        "Synthesized Neural TTS via resilient fallback voice"
                    );
                }
                return Ok(bytes);
            }
            Ok(Ok(_)) => {
                tracing::warn!(
                    voice = voice.id,
                    candidate = *candidate_voice,
                    "Edge Neural TTS returned empty audio stream; trying next candidate"
                );
                last_err = Some("empty audio stream".to_string());
            }
            Ok(Err(err)) => {
                tracing::warn!(
                    voice = voice.id,
                    candidate = *candidate_voice,
                    error = %err,
                    "Edge Neural TTS upstream error; trying next candidate"
                );
                last_err = Some(err);
            }
            Err(_) => {
                tracing::warn!(
                    voice = voice.id,
                    candidate = *candidate_voice,
                    "Edge Neural TTS upstream timed out"
                );
                last_err = Some("timeout".to_string());
            }
        }
    }

    tracing::warn!(voice = voice.id, last_error = ?last_err, "All Edge Neural TTS voice candidates failed");
    Err(AppError::ServiceUnavailable {
        code: "TTS_UPSTREAM_UNAVAILABLE",
        message: "Dịch vụ giọng đọc trực tuyến tạm thời không khả dụng. Hệ thống sẽ dùng chế độ dự phòng.".to_string(),
    })
}

fn adjust_clock_skew_from_date_header(date_header: &str) -> bool {
    let Ok(parsed) = chrono::DateTime::parse_from_rfc2822(date_header.trim()) else {
        return false;
    };
    let server_ts = parsed.timestamp();
    let local_ts = Utc::now().timestamp();
    let skew = server_ts.saturating_sub(local_ts);
    CLOCK_SKEW_SECS.store(skew, Ordering::Relaxed);
    tracing::info!(skew_secs = skew, server_date = %date_header, "Adjusted Edge TTS clock skew from server Date header");
    true
}

async fn edge_ws_synthesize_once(ssml: &str) -> Result<Vec<u8>, String> {
    match edge_ws_synthesize_attempt(ssml).await {
        Ok(bytes) => Ok(bytes),
        Err(EdgeWsAttemptError::Http403WithDate(date_header)) => {
            if adjust_clock_skew_from_date_header(&date_header) {
                edge_ws_synthesize_attempt(ssml)
                    .await
                    .map_err(|e| e.into_message())
            } else {
                Err(format!("WebSocket connect failed: HTTP 403 (Date: {date_header})"))
            }
        }
        Err(other) => Err(other.into_message()),
    }
}

enum EdgeWsAttemptError {
    Http403WithDate(String),
    Other(String),
}

impl EdgeWsAttemptError {
    fn into_message(self) -> String {
        match self {
            Self::Http403WithDate(d) => format!("WebSocket connect failed: HTTP 403 (Date: {d})"),
            Self::Other(m) => m,
        }
    }
}

async fn edge_ws_synthesize_attempt(ssml: &str) -> Result<Vec<u8>, EdgeWsAttemptError> {
    let skew = CLOCK_SKEW_SECS.load(Ordering::Relaxed);
    let now_secs = Utc::now().timestamp().saturating_add(skew).max(0) as u64;
    let sec_ms_gec = compute_sec_ms_gec(now_secs);
    let conn_id = Uuid::new_v4().simple().to_string();
    let req_id = Uuid::new_v4().simple().to_string();
    let muid = generate_muid();

    let url = format!(
        "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken={EDGE_TRUSTED_CLIENT_TOKEN}&ConnectionId={conn_id}&Sec-MS-GEC={sec_ms_gec}&Sec-MS-GEC-Version={EDGE_SEC_MS_GEC_VERSION}"
    );
    let uri: Uri = url
        .parse()
        .map_err(|e| EdgeWsAttemptError::Other(format!("Invalid Edge TTS URI: {e}")))?;

    let user_agent = format!(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/{EDGE_CHROMIUM_MAJOR}.0.0.0 Safari/537.36 Edg/{EDGE_CHROMIUM_MAJOR}.0.0.0"
    );

    let request = ClientRequestBuilder::new(uri)
        .with_header("Pragma", "no-cache")
        .with_header("Cache-Control", "no-cache")
        .with_header("Origin", EDGE_ORIGIN)
        .with_header("User-Agent", user_agent)
        .with_header("Accept-Encoding", "gzip, deflate, br, zstd")
        .with_header("Accept-Language", "en-US,en;q=0.9")
        .with_header("Cookie", format!("muid={muid};"));

    let (mut ws_stream, _resp) = match tokio_tungstenite::connect_async(request).await {
        Ok(pair) => pair,
        Err(WsError::Http(resp)) => {
            let status = resp.status().as_u16();
            if status == 403 {
                if let Some(date_val) = resp.headers().get("date").and_then(|v| v.to_str().ok()) {
                    return Err(EdgeWsAttemptError::Http403WithDate(date_val.to_string()));
                }
            }
            return Err(EdgeWsAttemptError::Other(format!(
                "WebSocket connect failed: HTTP error: {status}"
            )));
        }
        Err(e) => {
            return Err(EdgeWsAttemptError::Other(format!(
                "WebSocket connect failed: {e}"
            )));
        }
    };

    let ts = format_edge_timestamp();

    // 1. Send speech.config message selecting crisp 24kHz 48kbps mono MP3
    let config_msg = format!(
        "X-Timestamp:{ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{{\"context\":{{\"synthesis\":{{\"audio\":{{\"metadataoptions\":{{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"false\"}},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}}}}}\r\n"
    );
    ws_stream
        .send(Message::Text(config_msg.into()))
        .await
        .map_err(|e| EdgeWsAttemptError::Other(format!("Failed sending speech.config: {e}")))?;

    // 2. Send SSML payload message
    let ssml_msg = format!(
        "X-RequestId:{req_id}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:{ts}Z\r\nPath:ssml\r\n\r\n{ssml}"
    );
    ws_stream
        .send(Message::Text(ssml_msg.into()))
        .await
        .map_err(|e| EdgeWsAttemptError::Other(format!("Failed sending SSML: {e}")))?;

    // 3. Collect binary MP3 audio chunks until Path:turn.end
    let mut audio_out = Vec::with_capacity(24 * 1024);
    while let Some(frame) = ws_stream.next().await {
        match frame {
            Ok(Message::Binary(bin)) => {
                let slice: &[u8] = bin.as_ref();
                if slice.len() < 2 {
                    continue;
                }
                let header_len = u16::from_be_bytes([slice[0], slice[1]]) as usize;
                let data_start = 2 + header_len;
                if data_start >= slice.len() {
                    continue;
                }
                let header_str = std::str::from_utf8(&slice[2..data_start]).unwrap_or("");
                if header_str.contains("Path:audio") {
                    let chunk = &slice[data_start..];
                    if audio_out.len() + chunk.len() > MAX_AUDIO_PAYLOAD_BYTES {
                        return Err(EdgeWsAttemptError::Other(
                            "TTS audio stream exceeded safety size limit".to_string(),
                        ));
                    }
                    audio_out.extend_from_slice(chunk);
                }
            }
            Ok(Message::Text(txt)) => {
                if txt.contains("Path:turn.end") {
                    break;
                }
            }
            Ok(Message::Ping(payload)) => {
                let _ = ws_stream.send(Message::Pong(payload)).await;
            }
            Ok(Message::Close(_)) => break,
            Ok(_) => {}
            Err(e) => {
                if !audio_out.is_empty() {
                    break;
                }
                return Err(EdgeWsAttemptError::Other(format!("WebSocket read error: {e}")));
            }
        }
    }

    let _ = ws_stream.close(None).await;
    Ok(audio_out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    #[test]
    fn sanitizes_markdown_html_and_latex_cleanly() {
        let raw = "**Xin chào** <b>bạn</b>! Công thức $\\frac{a}{b} + \\sqrt{x} \\leq 10$ và [xem thêm](https://example.com) `code`";
        let clean = sanitize_tts_text(raw);
        assert!(clean.contains("Xin chào"));
        assert!(clean.contains("bạn"));
        assert!(clean.contains("a trên b"));
        assert!(clean.contains("căn bậc hai của x"));
        assert!(clean.contains("nhỏ hơn hoặc bằng 10"));
        assert!(clean.contains("xem thêm"));
        assert!(!clean.contains("**"));
        assert!(!clean.contains("<b>"));
        assert!(!clean.contains("https://"));
        assert!(!clean.contains('$'));
    }

    #[test]
    fn escapes_ssml_xml_to_block_injection() {
        let malicious = r#"Hello </prosody><break time="10s"/><prosody> 'test' & "quote""#;
        let escaped = escape_ssml_xml(malicious);
        assert!(!escaped.contains('<'));
        assert!(!escaped.contains('>'));
        assert!(escaped.contains("&lt;/prosody&gt;"));
        assert!(escaped.contains("&amp;"));
        assert!(escaped.contains("&apos;test&apos;"));
        assert!(escaped.contains("&quot;quote&quot;"));

        let ssml = build_ssml_document(&NEURAL_VOICE_PACKS[0], 1.0, 0, malicious);
        assert_eq!(ssml.matches("<prosody ").count(), 1);
        assert_eq!(ssml.matches("</prosody>").count(), 1);
    }

    #[test]
    fn computes_deterministic_sec_ms_gec_with_5_min_bucket() {
        let t1 = compute_sec_ms_gec(1_735_000_200);
        let t2 = compute_sec_ms_gec(1_735_000_259);
        let t3 = compute_sec_ms_gec(1_735_000_500);
        assert_eq!(
            t1,
            "818E7A409AED6BAA-A78CC8E72F2F83E40C6C00D1CBEE459C53A91253D9487977BF7198DE8304EF94"
        );
        assert_eq!(
            t3,
            "571A45DFA7BA24EF-C31C25ED5FD3DF0F6E4FE4C928F321C65EA3D888F2C46355EA7FA7AEE1B75096"
        );
        assert_eq!(t1.len(), 81);
        assert_eq!(t1, t2, "Same 5-minute window must yield identical Sec-MS-GEC");
        assert_ne!(t1, t3, "Next 5-minute window must rotate Sec-MS-GEC");
    }

    #[tokio::test]
    #[ignore = "Live network test against Microsoft Edge Neural TTS"]
    async fn live_edge_tts_synthesizes_real_vietnamese_mp3() {
        let temp_dir = std::env::temp_dir().join(format!("ml_tts_live_{}", Uuid::new_v4().simple()));
        for (voice_id, text, lang) in [
            ("voice_vi_hoaimy", "Xin chào MetaLearn AI", "vi-VN"),
            ("voice_vi_namminh", "Chào mừng bạn đến với phòng thi thử", "vi-VN"),
            ("voice_en_aria", "Welcome back to MetaLearn AI!", "en-US"),
        ] {
            let req = TtsRequest {
                text: text.to_string(),
                voice_id: Some(voice_id.to_string()),
                rate: Some(1.0),
                pitch: Some(0),
                lang: Some(lang.to_string()),
            };
            let miss = synthesize_speech_cached(&req, &temp_dir).await.unwrap();
            assert_eq!(miss.cache_kind, TtsCacheHitKind::Miss);
            assert!(
                miss.audio_mp3.len() > 2000,
                "Expected real MP3 bytes for {voice_id}, got {}",
                miss.audio_mp3.len()
            );
            assert!(
                (miss.audio_mp3[0] == 0xFF && (miss.audio_mp3[1] & 0xE0) == 0xE0)
                    || &miss.audio_mp3[0..3] == b"ID3",
                "Expected valid MP3 header bytes for {voice_id}, got {:02X?}",
                &miss.audio_mp3[0..4]
            );
            println!("LIVE TTS OK [{voice_id}] => {} bytes (MISS)", miss.audio_mp3.len());

            let t0 = Instant::now();
            let hit = synthesize_speech_cached(&req, &temp_dir).await.unwrap();
            let hit_ms = t0.elapsed().as_millis();
            assert_eq!(hit.cache_kind, TtsCacheHitKind::Ram);
            assert_eq!(hit.audio_mp3.len(), miss.audio_mp3.len());
            assert!(hit_ms < 10, "RAM cache hit took {hit_ms}ms");
            println!("LIVE TTS HIT [{voice_id}] => {} bytes in {}ms", hit.audio_mp3.len(), hit_ms);
        }
        let _ = tokio::fs::remove_dir_all(&temp_dir).await;
    }

    #[test]
    fn validates_voice_packs_and_prosody_formatting() {
        assert_eq!(list_voice_packs().len(), 6);
        let tutor = resolve_voice_pack(Some("voice_vi_tutor"), None).unwrap();
        assert_eq!(tutor.edge_voice, "vi-VN-HoaiMyNeural");
        assert_eq!(format_prosody_pitch(tutor, 0), "+6Hz");
        assert_eq!(format_prosody_rate(tutor, 1.0), "+5%");

        let calm = resolve_voice_pack(Some("voice_vi_calm"), None).unwrap();
        assert_eq!(format_prosody_pitch(calm, 0), "-4Hz");
        assert_eq!(format_prosody_rate(calm, 1.0), "-5%");

        assert!(resolve_voice_pack(Some("nonexistent_voice"), None).is_err());
        assert_eq!(
            resolve_voice_pack(None, Some("en-US")).unwrap().id,
            "voice_en_aria"
        );
    }

    #[tokio::test]
    async fn cache_hit_serves_from_disk_and_ram_under_10ms() {
        let temp_dir = std::env::temp_dir().join(format!("ml_tts_test_{}", Uuid::new_v4().simple()));
        let req = TtsRequest {
            text: "Kiểm thử bộ nhớ đệm giọng đọc".to_string(),
            voice_id: Some("voice_vi_hoaimy".to_string()),
            rate: Some(1.0),
            pitch: Some(0),
            lang: None,
        };
        let clean = sanitize_tts_text(&req.text);
        let key = compute_cache_key("voice_vi_hoaimy", 1.0, 0, &clean);
        let fake_mp3 = vec![0xFFu8, 0xFB, 0x90, 0x64, 0x00, 0x00, 0xAA, 0xBB]
            .into_iter()
            .cycle()
            .take(512)
            .collect::<Vec<u8>>();

        persist_disk_cache_atomic(&temp_dir, &temp_dir.join(format!("{key}.mp3")), &fake_mp3).await;

        // Disk hit promotes into L1 RAM cache
        let t0 = Instant::now();
        let disk_hit = synthesize_speech_cached(&req, &temp_dir).await.unwrap();
        let disk_ms = t0.elapsed().as_millis();
        assert_eq!(disk_hit.cache_kind, TtsCacheHitKind::Disk);
        assert_eq!(disk_hit.audio_mp3, fake_mp3);
        assert!(disk_ms < 100, "Disk cache hit took {disk_ms}ms");

        // Second call must hit L1 RAM cache in < 10ms
        let t1 = Instant::now();
        let ram_hit = synthesize_speech_cached(&req, &temp_dir).await.unwrap();
        let ram_ms = t1.elapsed().as_millis();
        assert_eq!(ram_hit.cache_kind, TtsCacheHitKind::Ram);
        assert_eq!(ram_hit.audio_mp3, fake_mp3);
        assert!(ram_ms < 10, "RAM cache hit took {ram_ms}ms");

        let _ = tokio::fs::remove_dir_all(&temp_dir).await;
    }

    #[tokio::test]
    async fn rejects_out_of_bounds_tts_parameters() {
        let temp_dir = std::env::temp_dir();
        let bad_rate = TtsRequest {
            text: "Xin chào".into(),
            voice_id: Some("voice_vi_hoaimy".into()),
            rate: Some(2.5),
            pitch: Some(0),
            lang: None,
        };
        assert!(synthesize_speech_cached(&bad_rate, &temp_dir).await.is_err());

        let bad_pitch = TtsRequest {
            text: "Xin chào".into(),
            voice_id: Some("voice_vi_hoaimy".into()),
            rate: Some(1.0),
            pitch: Some(40),
            lang: None,
        };
        assert!(synthesize_speech_cached(&bad_pitch, &temp_dir).await.is_err());

        let empty_text = TtsRequest {
            text: "   $$   ".into(),
            voice_id: Some("voice_vi_hoaimy".into()),
            rate: Some(1.0),
            pitch: Some(0),
            lang: None,
        };
        assert!(synthesize_speech_cached(&empty_text, &temp_dir).await.is_err());

        let too_long = TtsRequest {
            text: "a".repeat(1205),
            voice_id: Some("voice_vi_hoaimy".into()),
            rate: Some(1.0),
            pitch: Some(0),
            lang: None,
        };
        assert!(synthesize_speech_cached(&too_long, &temp_dir).await.is_err());
    }
}
