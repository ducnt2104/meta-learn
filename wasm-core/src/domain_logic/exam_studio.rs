//! Exam Studio Operations, Spaced Repetition State Machine, Global Command Palette (31 Nav Destinations +
//! 6-Group Search Merger), and Motivation Loop Metrics Builder
//! (1:1 parity with `examStudioHelpers.ts`, `commandPaletteHelpers.ts`, and `motivationHelpers.ts`).

use crate::domain_logic::community::{decode_uri_component, encode_uri_component};
use crate::domain_logic::format_page::{compute_rpg_level, format_exact_number_vi_impl};
use crate::shop::catalog_v3::{compute_pet_buffs, parse_v3_catalog};
use crate::shop::shop_compute_pet_buffs_json_impl;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::HashSet;
use unicode_normalization::UnicodeNormalization;

pub const TOTAL_CATALOG_FALLBACK: i64 = 1080;

#[derive(Debug, Clone, Serialize)]
pub struct PaletteNavDestination {
    pub id: &'static str,
    pub label: &'static str,
    pub to: &'static str,
    pub keywords: &'static str,
    #[serde(rename = "authOnly", skip_serializing_if = "Option::is_none")]
    pub auth_only: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub roles: Option<&'static [&'static str]>,
    #[serde(rename = "iconKey")]
    pub icon_key: &'static str,
}

const ROLES_TEACHER_ADMIN: &[&str] = &["TEACHER", "ADMIN"];
const ROLES_ADMIN_ONLY: &[&str] = &["ADMIN"];

pub const QUICK_NAV_DESTINATIONS: [PaletteNavDestination; 31] = [
    PaletteNavDestination {
        id: "nav-dashboard",
        label: "Bảng điều khiển học tập",
        to: "/dashboard",
        keywords: "tong quan dashboard hoc tap tien do",
        auth_only: Some(true),
        roles: None,
        icon_key: "dashboard",
    },
    PaletteNavDestination {
        id: "nav-profile",
        label: "Hồ sơ cá nhân & Thú cưng",
        to: "/profile",
        keywords: "ho so profile level exp thu cung pet heatmap",
        auth_only: Some(true),
        roles: None,
        icon_key: "profile",
    },
    PaletteNavDestination {
        id: "nav-library",
        label: "Thư viện Mô phỏng Tương tác 2D/3D",
        to: "/library",
        keywords: "thu vien mo phong 2d 3d lab thi nghiem",
        auth_only: None,
        roles: None,
        icon_key: "library",
    },
    PaletteNavDestination {
        id: "nav-learn",
        label: "Học thích ứng AI & Lộ trình",
        to: "/learn",
        keywords: "hoc thich ung ai lo trinh chuan doan",
        auth_only: None,
        roles: None,
        icon_key: "learn",
    },
    PaletteNavDestination {
        id: "nav-lessons-studio",
        label: "Studio Bài giảng Tương tác",
        to: "/lessons/studio",
        keywords: "studio bai giang soan bai giang tuong tac lesson",
        auth_only: Some(true),
        roles: None,
        icon_key: "studio",
    },
    PaletteNavDestination {
        id: "nav-mistakes",
        label: "Sổ tay Câu sai & Thẻ ghi nhớ",
        to: "/mistakes",
        keywords: "so tay cau sai on tap thong minh flashcard",
        auth_only: Some(true),
        roles: None,
        icon_key: "mistakes",
    },
    PaletteNavDestination {
        id: "nav-mistakes-community",
        label: "Bộ câu ôn tập Câu sai Cộng đồng",
        to: "/mistakes?tab=community",
        keywords: "bo cau sai cong dong public mistake decks chia se",
        auth_only: Some(true),
        roles: None,
        icon_key: "mistakes",
    },
    PaletteNavDestination {
        id: "nav-quests",
        label: "Nhiệm vụ & Rương Phần thưởng",
        to: "/quests",
        keywords: "nhiem vu quests ruong thuong mlc exp hang ngay",
        auth_only: Some(true),
        roles: None,
        icon_key: "quests",
    },
    PaletteNavDestination {
        id: "nav-exams-public",
        label: "Kho Đề thi Công khai",
        to: "/exams?tab=public",
        keywords: "phong thi kho de cong khai luyen de",
        auth_only: None,
        roles: None,
        icon_key: "exams_public",
    },
    PaletteNavDestination {
        id: "nav-exams-mine",
        label: "Đề thi tôi đã tạo",
        to: "/exams?tab=mine",
        keywords: "de toi da tao quan ly de thi studio",
        auth_only: Some(true),
        roles: None,
        icon_key: "exams_mine",
    },
    PaletteNavDestination {
        id: "nav-exams-code",
        label: "Vào phòng thi bằng mã đề",
        to: "/exams?tab=code",
        keywords: "vao phong thi bang ma join exam code",
        auth_only: None,
        roles: None,
        icon_key: "exams_code",
    },
    PaletteNavDestination {
        id: "nav-exams-history",
        label: "Lịch sử làm bài & Ôn câu sai",
        to: "/exams?tab=history",
        keywords: "lich su bai thi ket qua on tap ngat quang",
        auth_only: None,
        roles: None,
        icon_key: "exams_history",
    },
    PaletteNavDestination {
        id: "nav-exams-upload",
        label: "Tạo đề từ File (Kéo-thả)",
        to: "/exams/new?mode=upload",
        keywords: "tao de tu file keo tha pdf word docx anh ocr import auto builder",
        auth_only: Some(true),
        roles: None,
        icon_key: "exams_new",
    },
    PaletteNavDestination {
        id: "nav-exams-new",
        label: "Tạo đề thi mới",
        to: "/exams/new",
        keywords: "tao de thi moi exam creator import",
        auth_only: Some(true),
        roles: None,
        icon_key: "exams_new",
    },
    PaletteNavDestination {
        id: "nav-banks",
        label: "Ngân hàng Câu hỏi & Ma trận Đề",
        to: "/banks",
        keywords: "ngan hang cau hoi ma tran de thi question bank",
        auth_only: Some(true),
        roles: None,
        icon_key: "banks",
    },
    PaletteNavDestination {
        id: "nav-banks-public",
        label: "Kho Ngân hàng & Ma trận Công khai",
        to: "/banks?tab=community&sub=banks",
        keywords: "ngan hang cong khai ma tran cong khai public banks matrices",
        auth_only: Some(true),
        roles: None,
        icon_key: "banks",
    },
    PaletteNavDestination {
        id: "nav-community",
        label: "Cộng đồng Học tập",
        to: "/community",
        keywords: "cong dong community hoc tap",
        auth_only: None,
        roles: None,
        icon_key: "community",
    },
    PaletteNavDestination {
        id: "nav-community-discover",
        label: "Khám phá Lớp & Phòng học Công khai",
        to: "/community?tab=discover",
        keywords: "kham pha lop hoc phong hoc cong khai discover",
        auth_only: None,
        roles: None,
        icon_key: "discover",
    },
    PaletteNavDestination {
        id: "nav-community-requests",
        label: "Lời mời & Yêu cầu Tham gia",
        to: "/community?tab=requests",
        keywords: "loi moi yeu cau tham gia duyet invites requests",
        auth_only: Some(true),
        roles: None,
        icon_key: "requests",
    },
    PaletteNavDestination {
        id: "nav-groups",
        label: "Nhóm kín (Hội đồng Ra đề & Nhóm Học tập)",
        to: "/groups",
        keywords: "nhom kin private group to chuyen mon ra de hoc nhom pomodoro",
        auth_only: Some(true),
        roles: None,
        icon_key: "community",
    },
    PaletteNavDestination {
        id: "nav-classes",
        label: "Lớp học của tôi",
        to: "/classes",
        keywords: "lop hoc classroom bai tap diem so",
        auth_only: Some(true),
        roles: None,
        icon_key: "classes",
    },
    PaletteNavDestination {
        id: "nav-chat",
        label: "Phòng Chat & Nhắn tin trực tuyến",
        to: "/chat",
        keywords: "chat nhan tin phong hoc nhom dm sticker",
        auth_only: Some(true),
        roles: None,
        icon_key: "chat",
    },
    PaletteNavDestination {
        id: "nav-inbox",
        label: "Hòm thư & Quà tặng hệ thống",
        to: "/inbox",
        keywords: "hom thu inbox qua tang thong bao mail",
        auth_only: Some(true),
        roles: None,
        icon_key: "inbox",
    },
    PaletteNavDestination {
        id: "nav-shop",
        label: "Cửa hàng MetaLearn Coin (1.080+ vật phẩm)",
        to: "/shop",
        keywords: "cua hang shop mlc avatar khung hieu ung thu cung theme",
        auth_only: None,
        roles: None,
        icon_key: "shop",
    },
    PaletteNavDestination {
        id: "nav-settings",
        label: "Cài đặt Giao diện, Âm thanh & Tài khoản",
        to: "/settings",
        keywords: "cai dat settings giao dien theme co chu mat khau",
        auth_only: None,
        roles: None,
        icon_key: "settings",
    },
    PaletteNavDestination {
        id: "nav-guide",
        label: "Hướng dẫn sử dụng MetaLearn AI",
        to: "/guide",
        keywords: "huong dan su dung guide tro giup",
        auth_only: None,
        roles: None,
        icon_key: "guide",
    },
    PaletteNavDestination {
        id: "nav-about",
        label: "Giới thiệu MetaLearn AI",
        to: "/about",
        keywords: "gioi thieu about thong tin",
        auth_only: None,
        roles: None,
        icon_key: "about",
    },
    PaletteNavDestination {
        id: "nav-terms",
        label: "Điều khoản sử dụng",
        to: "/terms",
        keywords: "dieu khoan su dung terms",
        auth_only: None,
        roles: None,
        icon_key: "about",
    },
    PaletteNavDestination {
        id: "nav-privacy",
        label: "Chính sách bảo mật",
        to: "/privacy",
        keywords: "chinh sach bao mat privacy",
        auth_only: None,
        roles: None,
        icon_key: "about",
    },
    PaletteNavDestination {
        id: "nav-teacher",
        label: "Góc Giảng dạy & Quản lý lớp",
        to: "/teacher",
        keywords: "giao vien teacher giang day quan ly lop de thi",
        auth_only: Some(true),
        roles: Some(ROLES_TEACHER_ADMIN),
        icon_key: "teacher",
    },
    PaletteNavDestination {
        id: "nav-admin",
        label: "Quản trị hệ thống (Admin)",
        to: "/admin",
        keywords: "quan tri he thong admin feedback giftcode",
        auth_only: Some(true),
        roles: Some(ROLES_ADMIN_ONLY),
        icon_key: "admin",
    },
];

pub fn strip_vn_diacritics(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.nfd() {
        let code = ch as u32;
        if (0x0300..=0x036F).contains(&code) {
            continue;
        }
        match ch {
            'đ' | 'Đ' => out.push('d'),
            _ => {
                for lower in ch.to_lowercase() {
                    out.push(lower);
                }
            }
        }
    }
    out
}

fn extract_str_arg(val: &Value, keys: &[&str]) -> String {
    if let Some(s) = val.as_str() {
        return s.to_string();
    }
    if let Some(obj) = val.as_object() {
        for &k in keys {
            if let Some(s) = obj.get(k).and_then(Value::as_str) {
                return s.to_string();
            }
        }
    }
    String::new()
}

fn resolve_duration_bounds(bucket: &str) -> (Option<f64>, Option<f64>) {
    match bucket.trim() {
        "under_15" => (None, Some(15.0)),
        "15_45" => (Some(15.0), Some(45.0)),
        "45_90" => (Some(45.0), Some(90.0)),
        "over_90" => (Some(90.0), None),
        _ => (None, None),
    }
}

pub fn normalize_exam_visibility(raw: &str) -> &'static str {
    match raw.trim().to_ascii_uppercase().as_str() {
        "PUBLIC" | "PUBLIC_COMMUNITY" => "PUBLIC_COMMUNITY",
        "UNLISTED" | "LINK_ONLY" => "LINK_ONLY",
        "CLASSROOM" | "CLASS_ASSIGNED" => "CLASS_ASSIGNED",
        _ => "PRIVATE",
    }
}

pub fn exam_visibility_label(raw: &str) -> &'static str {
    match normalize_exam_visibility(raw) {
        "PUBLIC_COMMUNITY" => "Công khai",
        "LINK_ONLY" => "Chỉ có link",
        "CLASS_ASSIGNED" => "Gán vào lớp",
        _ => "Riêng tư",
    }
}

pub fn exam_difficulty_label(raw: &str) -> String {
    let trimmed = raw.trim();
    match trimmed.to_ascii_lowercase().as_str() {
        "easy" => "Cơ bản".to_string(),
        "medium" => "Trung bình".to_string(),
        "hard" => "Nâng cao".to_string(),
        "mixed" => "Tổng hợp".to_string(),
        _ => {
            if trimmed.is_empty() {
                "Trung bình".to_string()
            } else {
                raw.to_string()
            }
        }
    }
}

fn sanitize_preview_sample_question(raw_q: &Map<String, Value>, fallback_idx: i64) -> Value {
    let index = raw_q
        .get("index")
        .and_then(Value::as_f64)
        .filter(|v| v.is_finite())
        .map(|v| (v.floor() as i64).max(0))
        .unwrap_or_else(|| fallback_idx.max(0));

    let question_type = raw_q
        .get("question_type")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("MCQ_SINGLE")
        .to_string();

    let content = raw_q
        .get("content")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();

    let options: Vec<Value> = raw_q
        .get("options")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|opt| {
                    if let Some(s) = opt.as_str() {
                        if !s.is_empty() {
                            return Some(Value::String(s.to_string()));
                        }
                    } else if let Some(o) = opt.as_object() {
                        if let Some(c) = o.get("content").and_then(Value::as_str) {
                            if !c.is_empty() {
                                return Some(Value::String(c.to_string()));
                            }
                        }
                    }
                    None
                })
                .collect()
        })
        .unwrap_or_default();

    let mut out = Map::new();
    out.insert("index".to_string(), json!(index));
    out.insert("question_type".to_string(), Value::String(question_type));
    out.insert("content".to_string(), Value::String(content));
    if !options.is_empty() {
        out.insert("options".to_string(), Value::Array(options));
    }
    Value::Object(out)
}

pub fn extract_exam_code_from_input(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let lower = trimmed.to_ascii_lowercase();
    if let Some(pos) = lower.find("/exam/") {
        let after = &trimmed[pos + 6..];
        let end = after
            .find(|c: char| c == '/' || c == '?' || c == '#' || c.is_whitespace())
            .unwrap_or(after.len());
        let slug = &after[..end];
        if !slug.is_empty() {
            return decode_uri_component(slug).trim().to_string();
        }
    }
    let mut collapsed = String::with_capacity(trimmed.len());
    let mut in_ws = false;
    for ch in trimmed.chars() {
        if ch.is_whitespace() {
            if !in_ws {
                collapsed.push('-');
                in_ws = true;
            }
        } else {
            collapsed.push(ch);
            in_ws = false;
        }
    }
    collapsed
}

fn format_review_answer_val(val: &Value, options: &[String]) -> String {
    match val {
        Value::Null => "(Bỏ trống)".to_string(),
        Value::String(s) => {
            if s.is_empty() {
                "(Bỏ trống)".to_string()
            } else {
                s.clone()
            }
        }
        Value::Bool(b) => {
            if *b {
                "Đúng".to_string()
            } else {
                "Sai".to_string()
            }
        }
        Value::Number(num) => {
            if let Some(i) = num.as_i64() {
                let idx = i.max(0) as usize;
                let letter = (b'A' + (idx.min(25) as u8)) as char;
                if i >= 0 {
                    if let Some(opt_text) = options.get(i as usize).filter(|s| !s.is_empty()) {
                        return format!("{}: {}", letter, opt_text);
                    }
                }
                letter.to_string()
            } else if let Some(f) = num.as_f64() {
                if f.fract() == 0.0 && f >= 0.0 && f <= 25.0 {
                    let idx = f as usize;
                    let letter = (b'A' + (idx as u8)) as char;
                    if let Some(opt_text) = options.get(idx).filter(|s| !s.is_empty()) {
                        return format!("{}: {}", letter, opt_text);
                    }
                    return letter.to_string();
                }
                format!("{}", f)
            } else {
                num.to_string()
            }
        }
        Value::Array(arr) => arr
            .iter()
            .map(|v| format_review_answer_val(v, options))
            .collect::<Vec<_>>()
            .join(" | "),
        Value::Object(obj) => {
            if obj.is_empty() {
                return "(Bỏ trống)".to_string();
            }
            obj.iter()
                .enumerate()
                .map(|(idx, (k, v))| {
                    let label = if k.chars().count() <= 2 {
                        k.to_uppercase()
                    } else {
                        ((b'a' + (idx.min(25) as u8)) as char).to_string()
                    };
                    let val_str = match v {
                        Value::Bool(b) => {
                            if *b {
                                "Đúng".to_string()
                            } else {
                                "Sai".to_string()
                            }
                        }
                        Value::Null => "—".to_string(),
                        Value::String(s) => s.clone(),
                        other => other.to_string(),
                    };
                    format!("{}) {}", label, val_str)
                })
                .collect::<Vec<_>>()
                .join(" · ")
        }
    }
}

/// Multi-operation dispatcher for Exam Studio helpers (`examStudioHelpers.ts`).
pub fn exam_studio_op_json_impl(op: &str, payload_json: &str) -> String {
    let payload: Value = serde_json::from_str(payload_json)
        .unwrap_or_else(|_| Value::String(payload_json.to_string()));

    let res: Value = match op.trim() {
        "resolve_duration_bounds" => {
            let bucket = extract_str_arg(&payload, &["bucket", "id", "value"]);
            let (min_opt, max_opt) = resolve_duration_bounds(&bucket);
            let mut out = Map::new();
            if let Some(min_v) = min_opt {
                out.insert("durationMin".to_string(), json!(min_v as i64));
            }
            if let Some(max_v) = max_opt {
                out.insert("durationMax".to_string(), json!(max_v as i64));
            }
            Value::Object(out)
        }
        "matches_duration_bucket" => {
            let bucket = extract_str_arg(&payload, &["bucket", "id"]);
            let dur = payload
                .as_object()
                .and_then(|o| {
                    o.get("durationMinutes")
                        .or_else(|| o.get("duration_minutes"))
                        .or_else(|| o.get("duration"))
                })
                .and_then(Value::as_f64)
                .filter(|v| v.is_finite())
                .unwrap_or(0.0);
            let (min_opt, max_opt) = resolve_duration_bounds(&bucket);
            let ok = min_opt.map(|m| dur >= m).unwrap_or(true)
                && max_opt.map(|m| dur <= m).unwrap_or(true);
            json!(ok)
        }
        "normalize_visibility" => {
            let raw = extract_str_arg(&payload, &["visibility", "raw", "value"]);
            json!(normalize_exam_visibility(&raw))
        }
        "visibility_label" => {
            let raw = extract_str_arg(&payload, &["visibility", "raw", "value"]);
            json!(exam_visibility_label(&raw))
        }
        "difficulty_label" => {
            let raw = extract_str_arg(&payload, &["difficulty", "raw", "value"]);
            json!(exam_difficulty_label(&raw))
        }
        "sanitize_preview_question" => {
            let fallback_idx = payload
                .as_object()
                .and_then(|o| o.get("fallbackIndex").or_else(|| o.get("fallback_index")))
                .and_then(Value::as_i64)
                .unwrap_or(0);
            let q_map = payload
                .as_object()
                .and_then(|o| {
                    o.get("question")
                        .or_else(|| o.get("raw"))
                        .and_then(Value::as_object)
                        .or(Some(o))
                })
                .cloned()
                .unwrap_or_default();
            sanitize_preview_sample_question(&q_map, fallback_idx)
        }
        "extract_exam_code" => {
            let raw = extract_str_arg(&payload, &["raw", "input", "code", "value"]);
            json!(extract_exam_code_from_input(&raw))
        }
        "spaced_create" => {
            let cards = if let Some(arr) = payload.as_array() {
                arr.clone()
            } else {
                payload
                    .as_object()
                    .and_then(|o| o.get("cards"))
                    .and_then(Value::as_array)
                    .cloned()
                    .unwrap_or_default()
            };
            let completed = cards.is_empty();
            json!({
                "cards": cards,
                "currentIndex": 0,
                "revealed": false,
                "reviewedCount": 0,
                "recalledCount": 0,
                "againCount": 0,
                "completed": completed
            })
        }
        "spaced_reveal" => {
            let mut st = payload
                .as_object()
                .and_then(|o| o.get("state").and_then(Value::as_object).or(Some(o)))
                .cloned()
                .unwrap_or_default();
            let completed = st.get("completed").and_then(Value::as_bool).unwrap_or(false);
            let revealed = st.get("revealed").and_then(Value::as_bool).unwrap_or(false);
            if !completed && !revealed {
                st.insert("revealed".to_string(), json!(true));
            }
            Value::Object(st)
        }
        "spaced_advance" => {
            let quality = payload
                .as_object()
                .and_then(|o| o.get("quality"))
                .and_then(Value::as_f64)
                .filter(|v| v.is_finite())
                .unwrap_or(0.0);
            let mut st = payload
                .as_object()
                .and_then(|o| o.get("state").and_then(Value::as_object).or(Some(o)))
                .cloned()
                .unwrap_or_default();
            st.remove("quality");

            let completed = st.get("completed").and_then(Value::as_bool).unwrap_or(false);
            if !completed {
                let cards_len = st
                    .get("cards")
                    .and_then(Value::as_array)
                    .map(|a| a.len() as i64)
                    .unwrap_or(0);
                let cur_idx = st
                    .get("currentIndex")
                    .and_then(Value::as_i64)
                    .unwrap_or(0);
                let reviewed = st
                    .get("reviewedCount")
                    .and_then(Value::as_i64)
                    .unwrap_or(0);
                let recalled = st
                    .get("recalledCount")
                    .and_then(Value::as_i64)
                    .unwrap_or(0);
                let again = st.get("againCount").and_then(Value::as_i64).unwrap_or(0);

                let clamped_q = (quality.round() as i64).clamp(0, 5);
                let is_recalled = clamped_q >= 3;
                let next_idx = cur_idx + 1;
                let done = next_idx >= cards_len;

                st.insert(
                    "currentIndex".to_string(),
                    json!(if done { cards_len } else { next_idx }),
                );
                st.insert("revealed".to_string(), json!(false));
                st.insert("reviewedCount".to_string(), json!(reviewed + 1));
                st.insert(
                    "recalledCount".to_string(),
                    json!(recalled + if is_recalled { 1 } else { 0 }),
                );
                st.insert(
                    "againCount".to_string(),
                    json!(again + if is_recalled { 0 } else { 1 }),
                );
                st.insert("completed".to_string(), json!(done));
            }
            Value::Object(st)
        }
        "format_review_answer" => {
            let (val, options) = if let Some(obj) = payload.as_object() {
                if obj.contains_key("value") {
                    let opts: Vec<String> = obj
                        .get("options")
                        .and_then(Value::as_array)
                        .map(|arr| {
                            arr.iter()
                                .map(|v| v.as_str().unwrap_or("").to_string())
                                .collect()
                        })
                        .unwrap_or_default();
                    (obj.get("value").cloned().unwrap_or(Value::Null), opts)
                } else {
                    (payload, Vec::new())
                }
            } else {
                (payload, Vec::new())
            };
            json!(format_review_answer_val(&val, &options))
        }
        _ => json!({ "error": format!("Unknown exam_studio op: {}", op) }),
    };

    serde_json::to_string(&res).unwrap_or_else(|_| "null".to_string())
}

pub fn cmd_quick_nav_destinations_json_impl() -> String {
    serde_json::to_string(&QUICK_NAV_DESTINATIONS).unwrap_or_else(|_| "[]".to_string())
}

pub fn cmd_filter_quick_nav_json_impl(query: &str, is_authenticated: bool, role: &str) -> String {
    let norm_q = strip_vn_diacritics(query.trim());
    let clean_role = role.trim();

    let filtered: Vec<&PaletteNavDestination> = QUICK_NAV_DESTINATIONS
        .iter()
        .filter(|dest| {
            if dest.auth_only == Some(true) && !is_authenticated {
                return false;
            }
            if let Some(allowed_roles) = dest.roles {
                if clean_role.is_empty() || !allowed_roles.contains(&clean_role) {
                    return false;
                }
            }
            if norm_q.is_empty() {
                return true;
            }
            let hay = strip_vn_diacritics(&format!("{} {} {}", dest.label, dest.keywords, dest.to));
            hay.contains(&norm_q)
        })
        .collect();

    serde_json::to_string(&filtered).unwrap_or_else(|_| "[]".to_string())
}

pub fn detect_exam_code_shortcut(raw_query: &str) -> Option<(String, String)> {
    let trimmed = raw_query.trim();
    if trimmed.len() < 3 || trimmed.len() > 24 {
        return None;
    }
    if trimmed.contains(' ') {
        return None;
    }
    if !trimmed
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return None;
    }
    let code = trimmed.to_ascii_uppercase();
    let url = format!("/exam/{}", encode_uri_component(trimmed));
    Some((code, url))
}

pub fn cmd_detect_exam_code_json_impl(raw_query: &str) -> String {
    match detect_exam_code_shortcut(raw_query) {
        Some((code, url)) => json!({ "code": code, "url": url }).to_string(),
        None => "null".to_string(),
    }
}

pub fn cmd_normalize_lab_url_impl(raw_url: &str) -> String {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return "/library".to_string();
    }
    if trimmed.starts_with("/library?") && trimmed.contains("open=") {
        let mut parts = trimmed.splitn(2, '?');
        let path = parts.next().unwrap_or("/library");
        let qs = parts.next().unwrap_or("");
        let mut entries: Vec<(String, String)> = Vec::new();
        let mut open_val: Option<String> = None;
        let mut has_lab = false;

        for pair in qs.split('&') {
            if pair.is_empty() {
                continue;
            }
            let (k, v) = match pair.find('=') {
                Some(eq) => (&pair[..eq], &pair[eq + 1..]),
                None => (pair, ""),
            };
            let dk = decode_uri_component(k);
            let dv = decode_uri_component(v);
            if dk == "open" {
                if open_val.is_none() && !dv.is_empty() {
                    open_val = Some(dv);
                }
            } else {
                if dk == "lab" && !dv.is_empty() {
                    has_lab = true;
                }
                entries.push((dk, dv));
            }
        }

        if let Some(ov) = open_val {
            if !has_lab {
                entries.push(("lab".to_string(), ov));
                let encoded_qs = entries
                    .into_iter()
                    .map(|(k, v)| {
                        format!(
                            "{}={}",
                            encode_uri_component(&k).replace("%20", "+"),
                            encode_uri_component(&v).replace("%20", "+")
                        )
                    })
                    .collect::<Vec<_>>()
                    .join("&");
                return format!("{}?{}", path, encoded_qs);
            }
        }
    }
    trimmed.to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaletteGroupItem {
    pub id: String,
    #[serde(rename = "groupId")]
    pub group_id: &'static str,
    #[serde(rename = "groupLabel")]
    pub group_label: &'static str,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meta: Option<String>,
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub badge: Option<String>,
}

fn join_non_empty(parts: impl IntoIterator<Item = Option<String>>) -> Option<String> {
    let valid: Vec<String> = parts
        .into_iter()
        .flatten()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if valid.is_empty() {
        Some(String::new())
    } else {
        Some(valid.join(" · "))
    }
}

/// Maps backend `GlobalSearchResponse` + locally loaded interactive labs into the 6 icon-tagged groups.
pub fn cmd_build_global_search_groups_json_impl(
    response_json: &str,
    local_labs_json: &str,
    query: &str,
) -> String {
    let resp_val: Value = serde_json::from_str(response_json).unwrap_or(Value::Null);
    let resp_obj = resp_val.as_object();
    let local_labs: Vec<Value> = serde_json::from_str(local_labs_json).unwrap_or_default();
    let norm_q = strip_vn_diacritics(query.trim());

    let mut out: Vec<PaletteGroupItem> = Vec::new();

    // 1. Lessons & Interactive Simulations (deduplicating server id/slug against localLabs)
    let mut seen_lesson_urls: HashSet<String> = HashSet::new();
    let mut seen_lesson_ids: HashSet<String> = HashSet::new();

    if let Some(lessons) = resp_obj
        .and_then(|r| r.get("lessons"))
        .and_then(Value::as_array)
    {
        for item in lessons {
            let Some(o) = item.as_object() else { continue };
            let id = o.get("id").and_then(Value::as_str).unwrap_or("");
            let slug = o.get("slug").and_then(Value::as_str).unwrap_or("");
            let kind = o.get("kind").and_then(Value::as_str).unwrap_or("");
            let title = o.get("title").and_then(Value::as_str).unwrap_or(id);
            let subject = o
                .get("subject")
                .and_then(Value::as_str)
                .map(|s| s.to_string());

            let raw_url = match o.get("url").and_then(Value::as_str).filter(|s| !s.is_empty()) {
                Some(u) => u.to_string(),
                None => {
                    if kind == "lesson" {
                        format!("/lessons/studio?id={}", encode_uri_component(id))
                    } else {
                        let target = if !slug.is_empty() { slug } else { id };
                        format!("/library?lab={}", encode_uri_component(target))
                    }
                }
            };
            let url = cmd_normalize_lab_url_impl(&raw_url);
            if !seen_lesson_urls.insert(url.clone()) {
                continue;
            }
            if !id.is_empty() {
                seen_lesson_ids.insert(id.to_string());
            }
            if !slug.is_empty() {
                seen_lesson_ids.insert(slug.to_string());
            }

            let kind_label = if kind == "lesson" {
                "Bài giảng"
            } else {
                "Mô phỏng"
            };
            out.push(PaletteGroupItem {
                id: format!("gs-lesson-{}", id),
                group_id: "lessons",
                group_label: "Bài học & Mô phỏng",
                label: title.to_string(),
                meta: join_non_empty([Some(kind_label.to_string()), subject]),
                url,
                badge: None,
            });
        }
    }

    if !norm_q.is_empty() && !local_labs.is_empty() {
        let mut added_local = 0usize;
        for lab_val in &local_labs {
            if added_local >= 4 {
                break;
            }
            let Some(lo) = lab_val.as_object() else {
                continue;
            };
            let lab_id = lo.get("id").and_then(Value::as_str).unwrap_or("");
            if lab_id.is_empty() || seen_lesson_ids.contains(lab_id) {
                continue;
            }
            let title = lo.get("title").and_then(Value::as_str).unwrap_or("");
            let subject = lo.get("subject").and_then(Value::as_str).unwrap_or("");
            let chapter = lo.get("chapter").and_then(Value::as_str).unwrap_or("");
            let grade = lo
                .get("grade")
                .and_then(Value::as_i64)
                .map(|g| g.to_string())
                .or_else(|| {
                    lo.get("grade")
                        .and_then(Value::as_str)
                        .map(|s| s.to_string())
                })
                .unwrap_or_default();
            let tags_joined = lo
                .get("tags")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_str)
                        .collect::<Vec<_>>()
                        .join(" ")
                })
                .unwrap_or_default();

            let hay = strip_vn_diacritics(&format!(
                "{} {} {} {}",
                title, subject, chapter, tags_joined
            ));
            if !hay.contains(&norm_q) {
                continue;
            }
            let url = format!(
                "/library?lab={}&subject={}",
                encode_uri_component(lab_id),
                encode_uri_component(subject)
            );
            if !seen_lesson_urls.insert(url.clone()) {
                continue;
            }
            seen_lesson_ids.insert(lab_id.to_string());
            added_local += 1;

            let meta_str = if chapter.is_empty() {
                format!("Mô phỏng 2D/3D · Lớp {}", grade)
            } else {
                format!("Mô phỏng 2D/3D · Lớp {} · {}", grade, chapter)
            };
            out.push(PaletteGroupItem {
                id: format!("local-lab-{}", lab_id),
                group_id: "lessons",
                group_label: "Bài học & Mô phỏng",
                label: title.to_string(),
                meta: Some(meta_str),
                url,
                badge: None,
            });
        }
    }

    // 2. Public Exams & Instant Exam Code Jump
    if let Some((code, url)) = detect_exam_code_shortcut(query) {
        out.push(PaletteGroupItem {
            id: format!("shortcut-exam-{}", code),
            group_id: "public_exams",
            group_label: "Đề thi Công khai & Mã đề",
            label: format!("Vào thi bằng mã {}", code),
            meta: Some("Nhấn Enter để mở phòng thi ngay".to_string()),
            url,
            badge: Some("Vào nhanh".to_string()),
        });
    }

    if let Some(pub_exams) = resp_obj
        .and_then(|r| r.get("public_exams"))
        .and_then(Value::as_array)
    {
        for ex in pub_exams {
            let Some(o) = ex.as_object() else { continue };
            let id = o.get("id").and_then(Value::as_str).unwrap_or("");
            let code = o.get("code").and_then(Value::as_str).unwrap_or("");
            let title = o.get("title").and_then(Value::as_str).unwrap_or(code);
            let url = o
                .get("url")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("/exam/{}", encode_uri_component(code)));
            let subject = o
                .get("subject")
                .and_then(Value::as_str)
                .map(|s| s.to_string());
            let grade = o
                .get("grade")
                .and_then(|v| {
                    v.as_str()
                        .map(|s| s.to_string())
                        .or_else(|| v.as_i64().map(|n| n.to_string()))
                });
            let dur = o
                .get("duration_minutes")
                .and_then(Value::as_i64)
                .filter(|&d| d > 0)
                .map(|d| format!("{} phút", d));

            out.push(PaletteGroupItem {
                id: format!("gs-pub-exam-{}", id),
                group_id: "public_exams",
                group_label: "Đề thi Công khai & Mã đề",
                label: title.to_string(),
                meta: join_non_empty([Some(format!("Mã: {}", code)), subject, grade, dur]),
                url,
                badge: None,
            });
        }
    }

    // 3. My Created Exams
    if let Some(my_exams) = resp_obj
        .and_then(|r| r.get("my_exams"))
        .and_then(Value::as_array)
    {
        for ex in my_exams {
            let Some(o) = ex.as_object() else { continue };
            let id = o.get("id").and_then(Value::as_str).unwrap_or("");
            let code = o.get("code").and_then(Value::as_str).unwrap_or("");
            let title = o.get("title").and_then(Value::as_str).unwrap_or(code);
            let q_param = if !code.is_empty() { code } else { title };
            let url = o
                .get("url")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string())
                .unwrap_or_else(|| {
                    format!("/exams?tab=mine&q={}", encode_uri_component(q_param))
                });
            let subject = o
                .get("subject")
                .and_then(Value::as_str)
                .map(|s| s.to_string());
            let badge = if o.get("visibility").and_then(Value::as_str) == Some("PUBLIC_COMMUNITY")
            {
                Some("Công khai".to_string())
            } else {
                None
            };

            out.push(PaletteGroupItem {
                id: format!("gs-my-exam-{}", id),
                group_id: "my_exams",
                group_label: "Đề tôi đã tạo",
                label: title.to_string(),
                meta: join_non_empty([Some(format!("Mã: {}", code)), subject]),
                url,
                badge,
            });
        }
    }

    // 4. Classes
    if let Some(classes) = resp_obj
        .and_then(|r| r.get("classes"))
        .and_then(Value::as_array)
    {
        for cls in classes {
            let Some(o) = cls.as_object() else { continue };
            let id = o.get("id").and_then(Value::as_str).unwrap_or("");
            let name = o.get("name").and_then(Value::as_str).unwrap_or(id);
            let url = o
                .get("url")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("/classes/{}", encode_uri_component(id)));
            let subject = o
                .get("subject")
                .and_then(Value::as_str)
                .map(|s| s.to_string());
            let grade = o.get("grade").and_then(|v| {
                v.as_str()
                    .map(|s| s.to_string())
                    .or_else(|| v.as_i64().map(|n| n.to_string()))
            });
            let members = o
                .get("member_count")
                .and_then(Value::as_i64)
                .map(|n| format!("{} thành viên", n));
            let badge = if o.get("is_member").and_then(Value::as_bool) == Some(true) {
                Some("Đã tham gia".to_string())
            } else {
                None
            };

            out.push(PaletteGroupItem {
                id: format!("gs-class-{}", id),
                group_id: "classes",
                group_label: "Lớp học",
                label: name.to_string(),
                meta: join_non_empty([subject, grade, members]),
                url,
                badge,
            });
        }
    }

    // 5. Shop Items
    if let Some(shop_items) = resp_obj
        .and_then(|r| r.get("shop_items"))
        .and_then(Value::as_array)
    {
        for item in shop_items {
            let Some(o) = item.as_object() else { continue };
            let id = o.get("id").and_then(Value::as_str).unwrap_or("");
            let name = o.get("name").and_then(Value::as_str).unwrap_or(id);
            let mega = o.get("mega_group").and_then(Value::as_str).unwrap_or("");
            let url = match o.get("url").and_then(Value::as_str).filter(|s| !s.is_empty()) {
                Some(u) => u.to_string(),
                None => {
                    let q_target = if !name.is_empty() { name } else { id };
                    let enc_q = encode_uri_component(q_target).replace("%20", "+");
                    if !mega.is_empty() {
                        format!(
                            "/shop?mega={}&q={}",
                            encode_uri_component(mega).replace("%20", "+"),
                            enc_q
                        )
                    } else {
                        format!("/shop?q={}", enc_q)
                    }
                }
            };
            let category = o
                .get("category")
                .and_then(Value::as_str)
                .map(|s| s.to_string());
            let price_str = o
                .get("price")
                .and_then(Value::as_f64)
                .filter(|v| v.is_finite())
                .map(|p| format!("{} MLC", format_exact_number_vi_impl(p)));
            let rarity = o
                .get("rarity")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string());

            out.push(PaletteGroupItem {
                id: format!("gs-shop-{}", id),
                group_id: "shop_items",
                group_label: "Vật phẩm Cửa hàng",
                label: name.to_string(),
                meta: join_non_empty([category, price_str]),
                url,
                badge: rarity,
            });
        }
    }

    // 6. Chat Rooms
    if let Some(chat_rooms) = resp_obj
        .and_then(|r| r.get("chat_rooms"))
        .and_then(Value::as_array)
    {
        for room in chat_rooms {
            let Some(o) = room.as_object() else { continue };
            let id = o.get("id").and_then(Value::as_str).unwrap_or("");
            let name = o.get("name").and_then(Value::as_str).unwrap_or(id);
            let url = o
                .get("url")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("/chat?channel={}", encode_uri_component(id)));
            let subject = o
                .get("subject")
                .and_then(Value::as_str)
                .map(|s| s.to_string());
            let members = o
                .get("member_count")
                .and_then(Value::as_i64)
                .map(|n| format!("{} thành viên", n));

            out.push(PaletteGroupItem {
                id: format!("gs-chat-{}", id),
                group_id: "chat_rooms",
                group_label: "Phòng Chat",
                label: name.to_string(),
                meta: join_non_empty([subject, members]),
                url,
                badge: None,
            });
        }
    }

    serde_json::to_string(&out).unwrap_or_else(|_| "[]".to_string())
}

fn safe_nonneg_int(val: Option<&Value>, fallback: i64) -> i64 {
    match val.and_then(Value::as_f64) {
        Some(n) if n.is_finite() => (n.floor() as i64).max(0),
        _ => fallback.max(0),
    }
}

fn safe_pct(num: i64, den: i64) -> i64 {
    if den <= 0 {
        return 0;
    }
    let ratio = ((num as f64) / (den as f64)) * 100.0;
    (ratio.round() as i64).clamp(0, 100)
}

fn stage_to_xp(stage: i64) -> u64 {
    match stage.clamp(1, 4) {
        1 => 0,
        2 => 200,
        3 => 600,
        _ => 1500,
    }
}

/// Pure, NaN-proof Motivation Loop metrics builder (`motivationHelpers.ts::buildMotivationMetrics`).
pub fn build_motivation_metrics_json_impl(summary_json: &str, wallet_json: &str) -> String {
    let summary_val: Value = serde_json::from_str(summary_json).unwrap_or(Value::Null);
    let summary_obj = summary_val.as_object();
    let has_summary = summary_obj.is_some();

    let wallet_val: Value = serde_json::from_str(wallet_json).unwrap_or_else(|_| json!({}));
    let wallet_obj = wallet_val.as_object();

    let local_owned_count = wallet_obj
        .and_then(|w| w.get("owned_items"))
        .and_then(Value::as_array)
        .map(|a| a.len() as i64)
        .unwrap_or(0);

    let wallet_exp = safe_nonneg_int(wallet_obj.and_then(|w| w.get("exp")), 0);
    let exp = safe_nonneg_int(summary_obj.and_then(|s| s.get("exp")), wallet_exp);
    let computed_level = compute_rpg_level(exp as f64);

    let level_info = if let Some(li) = summary_obj
        .and_then(|s| s.get("level_info"))
        .and_then(Value::as_object)
    {
        let lv = safe_nonneg_int(li.get("level"), computed_level.level).max(1);
        let lv_start = safe_nonneg_int(li.get("level_exp_start"), computed_level.level_exp_start);
        let next_lv =
            safe_nonneg_int(li.get("next_level_exp"), computed_level.next_level_exp).max(1);
        let in_lv = safe_nonneg_int(li.get("exp_in_level"), computed_level.exp_in_level);
        let needed_lv = safe_nonneg_int(
            li.get("exp_needed_in_level"),
            computed_level.exp_needed_in_level,
        )
        .max(1);
        let pct = li
            .get("progress_pct")
            .and_then(Value::as_f64)
            .filter(|v| v.is_finite())
            .map(|v| v.clamp(0.0, 100.0))
            .unwrap_or(computed_level.progress_pct);

        json!({
            "level": lv,
            "exp": exp,
            "levelExpStart": lv_start,
            "nextLevelExp": next_lv,
            "expInLevel": in_lv,
            "expNeededInLevel": needed_lv,
            "progressPct": pct
        })
    } else {
        serde_json::to_value(&computed_level).unwrap_or_else(|_| json!({}))
    };

    let v3_items = parse_v3_catalog();
    let pets: Vec<_> = v3_items
        .into_iter()
        .filter(|i| i.category == "pets")
        .collect();
    let default_pet_id = pets
        .first()
        .map(|p| p.id.as_str())
        .unwrap_or("pet_cu_tri_thuc");
    let default_pet_name = pets
        .first()
        .map(|p| p.name.as_str())
        .unwrap_or("Cú Tri Thức");

    let raw_pet_id = summary_obj
        .and_then(|s| s.get("pet_id"))
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .or_else(|| {
            wallet_obj
                .and_then(|w| w.get("equipped"))
                .and_then(Value::as_object)
                .and_then(|e| e.get("pet_id"))
                .and_then(Value::as_str)
                .filter(|s| !s.trim().is_empty())
        })
        .unwrap_or(default_pet_id)
        .trim()
        .to_string();

    let pet_meta = pets.iter().find(|p| p.id == raw_pet_id);
    let pet_name = pet_meta
        .map(|p| p.name.clone())
        .unwrap_or_else(|| default_pet_name.to_string());

    // Resolve local pet evolution stage from wallet.exp
    let local_stage: i64 = if wallet_exp >= 1200 {
        4
    } else if wallet_exp >= 500 {
        3
    } else if wallet_exp >= 150 {
        2
    } else {
        1
    };
    let pet_stage = safe_nonneg_int(summary_obj.and_then(|s| s.get("pet_stage")), local_stage)
        .clamp(1, 4);

    // Compute pet buffs via unified shop index (handles both v3 and Phase 2 `pet_p2_*` rarities!)
    let effective_xp = stage_to_xp(pet_stage);
    let buffs_val: Value = serde_json::from_str(&shop_compute_pet_buffs_json_impl(
        &raw_pet_id,
        effective_xp.max(0) as u64,
    ))
    .unwrap_or_else(|_| {
        let fallback_rarity = pet_meta.map(|p| p.rarity.as_str()).unwrap_or("common");
        serde_json::to_value(compute_pet_buffs(&raw_pet_id, effective_xp, fallback_rarity))
            .unwrap_or_else(|_| json!({}))
    });

    let local_mlc_bonus = safe_nonneg_int(buffs_val.get("mlc_bonus_pct"), 2);
    let local_exp_bonus = safe_nonneg_int(buffs_val.get("exp_bonus_pct"), 3);
    let local_shield = buffs_val
        .get("streak_shield")
        .and_then(Value::as_bool)
        .unwrap_or(false);

    let srv_buffs = summary_obj
        .and_then(|s| s.get("pet_buffs"))
        .and_then(Value::as_object);
    let pet_mlc_bonus_pct = safe_nonneg_int(
        srv_buffs.and_then(|b| b.get("mlc_bonus_pct")),
        local_mlc_bonus,
    );
    let pet_exp_bonus_pct = safe_nonneg_int(
        srv_buffs.and_then(|b| b.get("exp_bonus_pct")),
        local_exp_bonus,
    );
    let pet_streak_shield = srv_buffs
        .and_then(|b| b.get("streak_shield"))
        .and_then(Value::as_bool)
        .unwrap_or(local_shield);

    let owned_items_count = safe_nonneg_int(
        summary_obj.and_then(|s| s.get("owned_items_count")),
        local_owned_count,
    );
    let total_catalog_count = safe_nonneg_int(
        summary_obj.and_then(|s| s.get("total_catalog_count")),
        TOTAL_CATALOG_FALLBACK,
    )
    .max(1);

    let labs_completed_count =
        safe_nonneg_int(summary_obj.and_then(|s| s.get("labs_completed_count")), 0);
    let exams_completed_count =
        safe_nonneg_int(summary_obj.and_then(|s| s.get("exams_completed_count")), 0);
    let mistakes_due_count =
        safe_nonneg_int(summary_obj.and_then(|s| s.get("mistakes_due_count")), 0);
    let quests_claimable_count =
        safe_nonneg_int(summary_obj.and_then(|s| s.get("quests_claimable_count")), 0);
    let quests_completed_today =
        safe_nonneg_int(summary_obj.and_then(|s| s.get("quests_completed_today")), 0);
    let quests_total_today =
        safe_nonneg_int(summary_obj.and_then(|s| s.get("quests_total_today")), 0);
    let joined_classes_count =
        safe_nonneg_int(summary_obj.and_then(|s| s.get("joined_classes_count")), 0);

    let next_actions: Vec<Value> = match summary_obj
        .and_then(|s| s.get("next_actions"))
        .and_then(Value::as_array)
        .filter(|a| !a.is_empty())
    {
        Some(arr) => arr.iter().take(4).cloned().collect(),
        None => {
            let mut fb = Vec::with_capacity(3);
            if quests_claimable_count > 0 {
                fb.push(json!({
                    "id": "claim-quests",
                    "label": format!("Nhận {} thưởng nhiệm vụ đang chờ", quests_claimable_count),
                    "reward_hint": format!("+{}% Pet Buff", pet_mlc_bonus_pct),
                    "href": "/quests",
                    "category": "quests"
                }));
            }
            if mistakes_due_count > 0 {
                fb.push(json!({
                    "id": "review-mistakes",
                    "label": format!("Ôn {} câu sai đến hạn", mistakes_due_count),
                    "reward_hint": "+EXP & MLC",
                    "href": "/exams?tab=history&spaced=1",
                    "category": "review"
                }));
            }
            if fb.len() < 3 {
                fb.push(json!({
                    "id": "explore-labs",
                    "label": "Thực hành 1 mô phỏng 2D/3D mới",
                    "reward_hint": "+30 MLC · +40 EXP",
                    "href": "/library",
                    "category": "lab"
                }));
            }
            fb.into_iter().take(4).collect()
        }
    };

    let streak_days = safe_nonneg_int(
        summary_obj.and_then(|s| s.get("streak_days")),
        safe_nonneg_int(wallet_obj.and_then(|w| w.get("daily_streak")), 0),
    );
    let mlc_balance = safe_nonneg_int(
        summary_obj.and_then(|s| s.get("mlc_balance")),
        safe_nonneg_int(wallet_obj.and_then(|w| w.get("balance")), 0),
    );

    json!({
        "streakDays": streak_days,
        "levelInfo": level_info,
        "mlcBalance": mlc_balance,
        "ownedItemsCount": owned_items_count,
        "totalCatalogCount": total_catalog_count,
        "ownedCatalogPct": safe_pct(owned_items_count, total_catalog_count),
        "petId": raw_pet_id,
        "petName": pet_name,
        "petStage": pet_stage,
        "petMlcBonusPct": pet_mlc_bonus_pct,
        "petExpBonusPct": pet_exp_bonus_pct,
        "petStreakShield": pet_streak_shield,
        "questsClaimableCount": quests_claimable_count,
        "questsCompletedToday": quests_completed_today,
        "questsTotalToday": quests_total_today,
        "labsCompletedCount": labs_completed_count,
        "examsCompletedCount": exams_completed_count,
        "mistakesDueCount": mistakes_due_count,
        "joinedClassesCount": joined_classes_count,
        "nextActions": next_actions,
        "source": if has_summary { "server" } else { "local" }
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verify_exam_studio_ops() {
        let bounds: Value =
            serde_json::from_str(&exam_studio_op_json_impl("resolve_duration_bounds", "\"15_45\""))
                .unwrap();
        assert_eq!(bounds, json!({ "durationMin": 15, "durationMax": 45 }));

        assert_eq!(
            exam_studio_op_json_impl(
                "matches_duration_bucket",
                r#"{"durationMinutes":30,"bucket":"15_45"}"#
            ),
            "true"
        );
        assert_eq!(
            exam_studio_op_json_impl("normalize_visibility", "\"UNLISTED\""),
            "\"LINK_ONLY\""
        );
        assert_eq!(
            exam_studio_op_json_impl("visibility_label", "\"CLASSROOM\""),
            "\"Gán vào lớp\""
        );
        assert_eq!(
            exam_studio_op_json_impl("difficulty_label", "\"hard\""),
            "\"Nâng cao\""
        );
        assert_eq!(
            exam_studio_op_json_impl("extract_exam_code", "\"https://example.com/exam/TOAN-2026?x=1\""),
            "\"TOAN-2026\""
        );

        let san: Value = serde_json::from_str(&exam_studio_op_json_impl(
            "sanitize_preview_question",
            r#"{"index":2,"question_type":"MCQ_SINGLE","content":"2+2=?","options":["3","4"],"correct_index":1,"explanation":"secret"}"#,
        ))
        .unwrap();
        assert_eq!(san["index"], 2);
        assert!(san.get("correct_index").is_none());
        assert!(san.get("explanation").is_none());

        let s0 = exam_studio_op_json_impl("spaced_create", r#"[{"id":"c1"},{"id":"c2"}]"#);
        let s1 = exam_studio_op_json_impl("spaced_reveal", &s0);
        let s1_v: Value = serde_json::from_str(&s1).unwrap();
        assert_eq!(s1_v["revealed"], true);
        let s2 = exam_studio_op_json_impl(
            "spaced_advance",
            &json!({ "state": s1_v, "quality": 4 }).to_string(),
        );
        let s2_v: Value = serde_json::from_str(&s2).unwrap();
        assert_eq!(s2_v["currentIndex"], 1);
        assert_eq!(s2_v["recalledCount"], 1);
        assert_eq!(s2_v["completed"], false);

        let ans: String = serde_json::from_str(&exam_studio_op_json_impl(
            "format_review_answer",
            r#"{"value":1,"options":["Sai","Đúng"]}"#,
        ))
        .unwrap();
        assert_eq!(ans, "B: Đúng");
    }

    #[test]
    fn verify_cmd_palette_and_motivation_metrics() {
        let all_dests: Vec<Value> =
            serde_json::from_str(&cmd_quick_nav_destinations_json_impl()).unwrap();
        assert_eq!(all_dests.len(), 31);

        let guest_nav: Vec<Value> =
            serde_json::from_str(&cmd_filter_quick_nav_json_impl("admin", false, "")).unwrap();
        assert!(guest_nav.is_empty());

        let admin_nav: Vec<Value> =
            serde_json::from_str(&cmd_filter_quick_nav_json_impl("admin", true, "ADMIN")).unwrap();
        assert_eq!(admin_nav.len(), 1);
        assert_eq!(admin_nav[0]["id"], "nav-admin");

        assert_eq!(
            cmd_normalize_lab_url_impl("/library?open=song-co-12"),
            "/library?lab=song-co-12"
        );

        // Global search groups with slug/id deduplication
        let resp = json!({
            "lessons": [{ "id": "srv-1", "slug": "vat-li-12-giao-thoa", "kind": "lab", "title": "Giao thoa sóng", "subject": "Vật lí" }],
            "shop_items": [{ "id": "ava_1", "name": "Học giả", "mega_group": "profile_identity", "category": "avatars", "price": 1250, "rarity": "epic" }]
        });
        let local_labs = json!([
            { "id": "vat-li-12-giao-thoa", "title": "Giao thoa sóng (Duplicate)", "subject": "vat_li", "grade": 12, "chapter": "Sóng", "tags": ["sóng"] },
            { "id": "vat-li-12-con-lac", "title": "Giao thoa & Con lắc", "subject": "vat_li", "grade": 12, "chapter": "Dao động", "tags": ["giao thoa"] }
        ]);
        let groups: Vec<Value> = serde_json::from_str(&cmd_build_global_search_groups_json_impl(
            &resp.to_string(),
            &local_labs.to_string(),
            "giao thoa",
        ))
        .unwrap();
        // srv-1 + vat-li-12-con-lac +ava_1 (duplicate vat-li-12-giao-thoa excluded!)
        assert_eq!(groups.len(), 3);
        assert!(groups.iter().any(|g| g["id"] == "local-lab-vat-li-12-con-lac"));
        assert!(!groups
            .iter()
            .any(|g| g["id"] == "local-lab-vat-li-12-giao-thoa"));
        assert_eq!(groups[2]["meta"], "avatars · 1.250 MLC");

        // Motivation metrics local fallback
        let wallet = json!({
            "balance": 450,
            "exp": 1500,
            "daily_streak": 7,
            "owned_items": ["a", "b", "c"],
            "equipped": { "pet_id": "pet_linh_thu_thien_ha" }
        });
        let mot: Value =
            serde_json::from_str(&build_motivation_metrics_json_impl("null", &wallet.to_string()))
                .unwrap();
        assert_eq!(mot["source"], "local");
        assert_eq!(mot["streakDays"], 7);
        assert_eq!(mot["mlcBalance"], 450);
        assert_eq!(mot["petStage"], 4);
        assert_eq!(mot["petMlcBonusPct"], 34);
        assert_eq!(mot["petExpBonusPct"], 47);
        assert_eq!(mot["petStreakShield"], true);
    }
}
