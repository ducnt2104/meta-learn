//! RFC 9562 Monotonic UUIDv7 Generator & Validator, Dual-Lane FNV-1a 64-bit Hex Hasher,
//! Lab ASCII Slug Sanitizer, Quick Quiz Deterministic Grader, and Lab Progress Reward Normalizer
//! (1:1 parity with `uuidv7.ts`, `aiLocalCache.ts`, and `LabQuickQuizCard.tsx`).

use crate::domain_logic::exam_studio::strip_vn_diacritics;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::cell::RefCell;

struct UuidV7State {
    last_timestamp_ms: u64,
    monotonic_seq: u16,
    fallback_counter: u64,
}

thread_local! {
    static UUIDV7_STATE: RefCell<UuidV7State> = const {
        RefCell::new(UuidV7State {
            last_timestamp_ms: 0,
            monotonic_seq: 0,
            fallback_counter: 0,
        })
    };
}

/// Resets internal monotonic UUIDv7 generator state (matches `_resetUuidV7StateForTests`).
pub fn uuidv7_reset_state_impl() {
    UUIDV7_STATE.with(|cell| {
        let mut st = cell.borrow_mut();
        st.last_timestamp_ms = 0;
        st.monotonic_seq = 0;
        st.fallback_counter = 0;
    });
}

/// Stateful RFC 9562 monotonic UUIDv7 generator.
/// Preserves strict lexicographical ordering across same-millisecond bursts and backward clock drift.
pub fn uuidv7_generate_impl(ts_ms: f64, entropy_bytes: &[u8]) -> String {
    let requested_ms: u64 = if ts_ms.is_finite() && ts_ms > 0.0 {
        (ts_ms.floor() as u64) & 0x0000_FFFF_FFFF_FFFF
    } else {
        0
    };

    UUIDV7_STATE.with(|cell| {
        let mut st = cell.borrow_mut();
        st.fallback_counter = st.fallback_counter.wrapping_add(1);

        let mut bytes = [0u8; 16];
        if entropy_bytes.len() >= 16 {
            bytes.copy_from_slice(&entropy_bytes[..16]);
        } else {
            let mut hasher = blake3::Hasher::new();
            hasher.update(&requested_ms.to_be_bytes());
            hasher.update(&st.fallback_counter.to_be_bytes());
            hasher.update(entropy_bytes);
            let digest = hasher.finalize();
            bytes.copy_from_slice(&digest.as_bytes()[..16]);
            for (i, &b) in entropy_bytes.iter().enumerate() {
                bytes[i] = b;
            }
        }

        let ts = if requested_ms > st.last_timestamp_ms {
            st.last_timestamp_ms = requested_ms;
            // Seed 12-bit counter in lower half (0..2047) for generous burst headroom
            st.monotonic_seq = (((bytes[6] & 0x07) as u16) << 8) | (bytes[7] as u16);
            requested_ms
        } else {
            st.monotonic_seq = (st.monotonic_seq.wrapping_add(1)) & 0x0FFF;
            if st.monotonic_seq == 0 {
                st.last_timestamp_ms = (st.last_timestamp_ms + 1) & 0x0000_FFFF_FFFF_FFFF;
            }
            st.last_timestamp_ms
        };

        // 48-bit big-endian Unix ms timestamp -> bytes[0..6]
        let ts_be = ts.to_be_bytes();
        bytes[0..6].copy_from_slice(&ts_be[2..8]);

        // 4-bit version 7 (0111) + 12-bit monotonic rand_a
        bytes[6] = 0x70 | (((st.monotonic_seq >> 8) & 0x0F) as u8);
        bytes[7] = (st.monotonic_seq & 0xFF) as u8;

        // 2-bit RFC 9562 variant (10xx) + 62-bit random rand_b
        bytes[8] = (bytes[8] & 0x3F) | 0x80;

        format!(
            "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
            bytes[0],
            bytes[1],
            bytes[2],
            bytes[3],
            bytes[4],
            bytes[5],
            bytes[6],
            bytes[7],
            bytes[8],
            bytes[9],
            bytes[10],
            bytes[11],
            bytes[12],
            bytes[13],
            bytes[14],
            bytes[15]
        )
    })
}

/// Validates canonical 36-char RFC 9562 UUIDv7 format (`xxxxxxxx-xxxx-7xxx-[89ab]xxx-xxxxxxxxxxxx`).
pub fn uuidv7_is_valid_impl(id: &str) -> bool {
    let b = id.as_bytes();
    if b.len() != 36 {
        return false;
    }
    for (idx, &ch) in b.iter().enumerate() {
        match idx {
            8 | 13 | 18 | 23 => {
                if ch != b'-' {
                    return false;
                }
            }
            14 => {
                if ch != b'7' {
                    return false;
                }
            }
            19 => {
                if !matches!(ch, b'8' | b'9' | b'a' | b'b' | b'A' | b'B') {
                    return false;
                }
            }
            _ => {
                if !ch.is_ascii_hexdigit() {
                    return false;
                }
            }
        }
    }
    true
}

/// Extracts embedded 48-bit Unix millisecond timestamp from a valid UUIDv7 (`-1.0` if invalid).
pub fn uuidv7_extract_ts_impl(id: &str) -> f64 {
    if !uuidv7_is_valid_impl(id) {
        return -1.0;
    }
    let hex12 = format!("{}{}", &id[0..8], &id[9..13]);
    match u64::from_str_radix(&hex12, 16) {
        Ok(ts) => ts as f64,
        Err(_) => -1.0,
    }
}

/// Exact dual-lane 32-bit UTF-16 FNV-1a 64-bit hash returning 16 lowercase hex chars,
/// matching `frontend/src/lib/aiLocalCache.ts::fnv1a64Hex` bit-for-bit.
pub fn fnv1a64_hex_impl(input: &str) -> String {
    let mut h1: u32 = 0x811c_9dc5;
    let mut h2: u32 = 0x050c_5d1f;

    for (i, code_u16) in input.encode_utf16().enumerate() {
        let code = code_u16 as u32;
        h1 ^= code & 0xff;
        h1 = h1.wrapping_mul(0x0100_0193);
        h2 ^= (code >> 8) ^ (code & 0xff) ^ ((i as u32) & 0xff);
        h2 = h2.wrapping_mul(0x0100_0193);
    }

    format!("{:08x}{:08x}", h1, h2)
}

/// Normalizes any lab ID or Vietnamese title into a safe backend-accepted ASCII slug (`<= 120` chars).
pub fn sanitize_lab_slug_impl(raw: &str, fallback: &str) -> String {
    let effective_fb = if fallback.trim().is_empty() {
        "interactive-lab"
    } else {
        fallback
    };
    let folded = strip_vn_diacritics(raw);
    let trimmed = folded.trim();

    let mut slug = String::with_capacity(trimmed.len().min(128));
    let mut prev_dash = false;

    for b in trimmed.bytes() {
        let allowed = b.is_ascii_lowercase()
            || b.is_ascii_digit()
            || matches!(b, b'-' | b'_' | b'.' | b':' | b'/');
        if allowed {
            if b == b'-' {
                if !prev_dash {
                    slug.push('-');
                    prev_dash = true;
                }
            } else {
                slug.push(b as char);
                prev_dash = false;
            }
        } else if !prev_dash {
            slug.push('-');
            prev_dash = true;
        }
    }

    let cleaned = slug.trim_matches('-');
    let truncated: String = cleaned.chars().take(120).collect();
    if truncated.is_empty() {
        effective_fb.to_string()
    } else {
        truncated
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct QuickQuizGradeResult {
    #[serde(rename = "answeredCount")]
    pub answered_count: usize,
    #[serde(rename = "totalCount")]
    pub total_count: usize,
    #[serde(rename = "correctCount")]
    pub correct_count: usize,
    #[serde(rename = "scorePct")]
    pub score_pct: i64,
    pub passed: bool,
    #[serde(rename = "allAnswered")]
    pub all_answered: bool,
}

/// Pure deterministic scorer for `LabQuickQuizCard`.
pub fn grade_quick_quiz_json_impl(
    questions_json: &str,
    answers_json: &str,
    pass_threshold_pct: f64,
) -> String {
    let questions: Vec<Value> = serde_json::from_str(questions_json).unwrap_or_default();
    let answers_val: Value = serde_json::from_str(answers_json).unwrap_or_else(|_| json!({}));
    let answers_map = answers_val.as_object();

    let total_count = questions.len();
    if total_count == 0 {
        return serde_json::to_string(&QuickQuizGradeResult {
            answered_count: 0,
            total_count: 0,
            correct_count: 0,
            score_pct: 0,
            passed: false,
            all_answered: false,
        })
        .unwrap_or_else(|_| "{}".to_string());
    }

    let mut answered_count = 0usize;
    let mut correct_count = 0usize;

    for q in &questions {
        let Some(qo) = q.as_object() else { continue };
        let q_id = qo.get("id").and_then(Value::as_str).unwrap_or("");
        let opts_len = qo
            .get("options")
            .and_then(Value::as_array)
            .map(|a| a.len() as i64)
            .unwrap_or(0);
        let ans_idx = qo
            .get("answerIndex")
            .or_else(|| qo.get("answer_index"))
            .and_then(Value::as_i64)
            .unwrap_or(-1);

        let picked_opt = answers_map
            .and_then(|m| m.get(q_id))
            .and_then(|v| {
                v.as_i64().or_else(|| {
                    v.as_f64()
                        .filter(|f| f.is_finite() && f.fract() == 0.0)
                        .map(|f| f as i64)
                })
            });

        if let Some(picked) = picked_opt {
            if picked >= 0 && picked < opts_len {
                answered_count += 1;
                if picked == ans_idx {
                    correct_count += 1;
                }
            }
        }
    }

    let all_answered = answered_count == total_count;
    let score_pct = (((correct_count as f64) / (total_count as f64)) * 100.0 + 0.5).floor() as i64;
    let clamped_threshold = if pass_threshold_pct.is_finite() {
        pass_threshold_pct.clamp(1.0, 100.0)
    } else {
        100.0
    };
    let passed = all_answered && (score_pct as f64) >= clamped_threshold;

    let res = QuickQuizGradeResult {
        answered_count,
        total_count,
        correct_count,
        score_pct,
        passed,
        all_answered,
    };
    serde_json::to_string(&res).unwrap_or_else(|_| "{}".to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct NormalizedLabReward {
    pub completed: bool,
    pub rewarded: bool,
    #[serde(rename = "alreadyRewarded")]
    pub already_rewarded: bool,
    #[serde(rename = "mlcAwarded")]
    pub mlc_awarded: i64,
    #[serde(rename = "expAwarded")]
    pub exp_awarded: i64,
}

/// Extracts consistent reward telemetry from `POST /api/library/progress` response.
pub fn normalize_lab_reward_json_impl(res_json: &str) -> String {
    let parsed: Value = serde_json::from_str(res_json).unwrap_or(Value::Null);
    let Some(obj) = parsed.as_object() else {
        return serde_json::to_string(&NormalizedLabReward {
            completed: false,
            rewarded: false,
            already_rewarded: false,
            mlc_awarded: 0,
            exp_awarded: 0,
        })
        .unwrap_or_else(|_| "{}".to_string());
    };

    let mlc_raw = obj
        .get("mlc_awarded")
        .or_else(|| obj.get("awarded_mlc"))
        .or_else(|| obj.get("coins_awarded"))
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    let mlc_awarded = if mlc_raw.is_finite() && mlc_raw > 0.0 {
        mlc_raw.round() as i64
    } else {
        0
    };

    let exp_raw = obj
        .get("exp_awarded")
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    let exp_awarded = if exp_raw.is_finite() && exp_raw > 0.0 {
        exp_raw.round() as i64
    } else {
        0
    };

    let rewarded_flag = obj.get("rewarded").and_then(Value::as_bool).unwrap_or(false);
    let rewarded = rewarded_flag || mlc_awarded > 0 || exp_awarded > 0;
    let already_flag = obj
        .get("already_rewarded")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let already_rewarded = already_flag && !rewarded;

    let completed = obj
        .get("completed")
        .and_then(Value::as_bool)
        .or_else(|| obj.get("quiz_passed").and_then(Value::as_bool))
        .or_else(|| obj.get("ok").and_then(Value::as_bool))
        .unwrap_or(false);

    serde_json::to_string(&NormalizedLabReward {
        completed,
        rewarded,
        already_rewarded,
        mlc_awarded,
        exp_awarded,
    })
    .unwrap_or_else(|_| "{}".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn verify_uuidv7_all_four_economy_localfirst_tests() {
        uuidv7_reset_state_impl();

        // 1. Format & validation
        let id = uuidv7_generate_impl(1_766_563_000_000.0, &[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
        assert!(uuidv7_is_valid_impl(&id));
        assert_eq!(id.as_bytes()[14], b'7');
        assert!(matches!(id.as_bytes()[19], b'8' | b'9' | b'a' | b'b'));
        assert!(!uuidv7_is_valid_impl(""));
        assert!(!uuidv7_is_valid_impl("not-a-uuid"));
        assert!(!uuidv7_is_valid_impl("550e8400-e29b-41d4-a716-446655440000"));
        assert!(!uuidv7_is_valid_impl("01941234-5678-7abc-0123-456789abcdef"));

        // 2 & 3. Strict lexicographical monotonicity over 200 same-ms calls + backward clock drift
        uuidv7_reset_state_impl();
        let fixed_ts = 1_766_563_000_000.0;
        let mut ids = Vec::with_capacity(200);
        for i in 0..200u8 {
            let ent = [i; 16];
            ids.push(uuidv7_generate_impl(fixed_ts, &ent));
        }
        let unique: HashSet<&String> = ids.iter().collect();
        assert_eq!(unique.len(), 200);
        for i in 1..ids.len() {
            assert!(ids[i] > ids[i - 1], "Expected {} > {}", ids[i], ids[i - 1]);
        }

        let after_drift = uuidv7_generate_impl(fixed_ts - 50.0, &[99u8; 16]);
        assert!(after_drift > *ids.last().unwrap());

        // 4. Timestamp extraction
        uuidv7_reset_state_impl();
        let target_ms = 1_766_563_210_987.0;
        let ts_id = uuidv7_generate_impl(target_ms, &[42u8; 16]);
        assert_eq!(uuidv7_extract_ts_impl(&ts_id), target_ms);
        assert_eq!(uuidv7_extract_ts_impl("invalid-id"), -1.0);
    }

    #[test]
    fn verify_fnv1a64_slug_quiz_and_lab_reward() {
        let h_empty = fnv1a64_hex_impl("");
        assert_eq!(h_empty.len(), 16);
        assert_eq!(h_empty, "811c9dc5050c5d1f");

        let h_vn1 = fnv1a64_hex_impl("Giải phương trình bậc 2: x^2 - 5x + 6 = 0");
        let h_vn2 = fnv1a64_hex_impl("Giải phương trình bậc 2: x^2 - 5x + 7 = 0");
        assert_eq!(h_vn1.len(), 16);
        assert_ne!(h_vn1, h_vn2);

        assert_eq!(
            sanitize_lab_slug_impl("  Vật Lí 12 — Giao Thoa Ánh Sáng! ", "interactive-lab"),
            "vat-li-12-giao-thoa-anh-sang"
        );
        assert_eq!(sanitize_lab_slug_impl("???", "fallback-slug"), "fallback-slug");

        let qs = r#"[{"id":"q1","question":"1+1","options":["1","2"],"answerIndex":1,"explanation":""},{"id":"q2","question":"2+2","options":["4","5"],"answerIndex":0,"explanation":""}]"#;
        let grade_ok: Value =
            serde_json::from_str(&grade_quick_quiz_json_impl(qs, r#"{"q1":1,"q2":0}"#, 100.0))
                .unwrap();
        assert_eq!(grade_ok["passed"], true);
        assert_eq!(grade_ok["scorePct"], 100);

        let grade_partial: Value =
            serde_json::from_str(&grade_quick_quiz_json_impl(qs, r#"{"q1":1}"#, 50.0)).unwrap();
        assert_eq!(grade_partial["allAnswered"], false);
        assert_eq!(grade_partial["passed"], false);

        let rew: Value = serde_json::from_str(&normalize_lab_reward_json_impl(
            r#"{"ok":true,"mlc_awarded":30,"exp_awarded":40,"already_rewarded":true}"#,
        ))
        .unwrap();
        assert_eq!(rew["completed"], true);
        assert_eq!(rew["rewarded"], true);
        assert_eq!(rew["alreadyRewarded"], false);
        assert_eq!(rew["mlcAwarded"], 30);
        assert_eq!(rew["expAwarded"], 40);
    }
}
