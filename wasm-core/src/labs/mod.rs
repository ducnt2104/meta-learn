//! MetaLearn AI v4 — 9-Subject Interactive 2D/3D Labs Registry (488 labs),
//! Expression Evaluator, Domain Solvers, Unified Consolidation, Periodic Table & Vi Prosody.

pub mod dia_li;
pub mod expr;
pub mod hoa_hoc;
pub mod lich_su;
pub mod ngu_van;
pub mod periodic_table;
pub mod sinh_hoc;
pub mod tieng_anh;
pub mod tin_hoc;
pub mod toan;
pub mod unified;
pub mod vat_li;
pub mod vi_prosody;

use crate::codec::fold_vietnamese;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};

pub use expr::{labs_eval_expr_impl, labs_math_physics_solve_json_impl};
pub use periodic_table::chem_periodic_table_json_impl;
pub use vi_prosody::lit_build_profile_json_impl;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LabManifestEntry {
    pub id: String,
    pub subject: String,
    pub title: String,
    pub grade: u8,
    pub chapter: String,
    pub difficulty: String,
    pub engine_type: String,
    pub scene: String,
    pub summary: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub estimated_minutes: u32,
}

struct IndexedLabRow {
    idx: u32,
    subject: String,
    grade: u8,
    engine_type: String,
    difficulty: String,
    norm_title: String,
    norm_hay: String,
}

pub struct LabsRegistry {
    pub manifest: Vec<LabManifestEntry>,
    pub full_manifest_json: String,
    rows: Vec<IndexedLabRow>,
    id_to_raw_json: HashMap<String, String>,
}

const ALL_SUBJECT_RAW: &[(&str, &str)] = &[
    ("toan", toan::TOAN_LABS_JSON),
    ("vat_li", vat_li::VAT_LI_LABS_JSON),
    ("hoa_hoc", hoa_hoc::HOA_HOC_LABS_JSON),
    ("sinh_hoc", sinh_hoc::SINH_HOC_LABS_JSON),
    ("tin_hoc", tin_hoc::TIN_HOC_LABS_JSON),
    ("lich_su", lich_su::LICH_SU_LABS_JSON),
    ("dia_li", dia_li::DIA_LI_LABS_JSON),
    ("ngu_van", ngu_van::NGU_VAN_LABS_JSON),
    ("tieng_anh", tieng_anh::TIENG_ANH_LABS_JSON),
];

fn fold_words(raw: &str) -> String {
    let f = fold_vietnamese(raw);
    let mut out = String::with_capacity(f.len());
    let mut prev_sp = true;
    for b in f.bytes() {
        if b.is_ascii_alphanumeric() {
            out.push(b as char);
            prev_sp = false;
        } else if !prev_sp {
            out.push(' ');
            prev_sp = true;
        }
    }
    if out.ends_with(' ') {
        out.pop();
    }
    out
}

impl LabsRegistry {
    fn build() -> Self {
        let mut manifest = Vec::with_capacity(512);
        let mut rows = Vec::with_capacity(512);
        let mut id_to_raw_json = HashMap::with_capacity(512);

        for &(_subj, raw_json) in ALL_SUBJECT_RAW {
            let items: Vec<Value> =
                serde_json::from_str(raw_json).expect("valid embedded lab subject JSON");
            for item_val in items {
                let raw_item_str =
                    serde_json::to_string(&item_val).unwrap_or_else(|_| "{}".to_string());
                let entry: LabManifestEntry =
                    serde_json::from_value(item_val).expect("valid LabManifestEntry");
                let idx = manifest.len() as u32;
                let norm_title = fold_words(&entry.title);
                let norm_hay = fold_words(&format!(
                    "{} {} {} {} {} {}",
                    entry.title,
                    entry.id,
                    entry.chapter,
                    entry.summary,
                    entry.tags.join(" "),
                    entry.subject
                ));
                id_to_raw_json.insert(entry.id.clone(), raw_item_str);
                rows.push(IndexedLabRow {
                    idx,
                    subject: entry.subject.clone(),
                    grade: entry.grade,
                    engine_type: entry.engine_type.clone(),
                    difficulty: entry.difficulty.clone(),
                    norm_title,
                    norm_hay,
                });
                manifest.push(entry);
            }
        }

        let full_manifest_json =
            serde_json::to_string(&manifest).unwrap_or_else(|_| "[]".to_string());

        LabsRegistry {
            manifest,
            full_manifest_json,
            rows,
            id_to_raw_json,
        }
    }

    pub fn filter_indices(
        &self,
        subject: &str,
        grade: u8,
        engine_type: &str,
        difficulty: &str,
        query: &str,
    ) -> Vec<u32> {
        let subj_norm = subject.trim().to_ascii_lowercase();
        let subj_active = !subj_norm.is_empty() && subj_norm != "all";

        let eng_norm = engine_type.trim().to_ascii_lowercase();
        let eng_active = !eng_norm.is_empty() && eng_norm != "all";

        let diff_norm = difficulty.trim().to_ascii_lowercase();
        let diff_active = !diff_norm.is_empty() && diff_norm != "all";

        let norm_q = fold_words(query);
        let tokens: Vec<&str> = if norm_q.is_empty() {
            Vec::new()
        } else {
            norm_q.split_ascii_whitespace().collect()
        };

        if tokens.is_empty() {
            let mut out = Vec::with_capacity(self.rows.len());
            for row in &self.rows {
                if subj_active && row.subject != subj_norm {
                    continue;
                }
                if grade > 0 && row.grade != grade {
                    continue;
                }
                if eng_active && row.engine_type != eng_norm {
                    continue;
                }
                if diff_active && row.difficulty != diff_norm {
                    continue;
                }
                out.push(row.idx);
            }
            return out;
        }

        let mut scored: Vec<(i32, u32)> = Vec::with_capacity(64);
        for row in &self.rows {
            if subj_active && row.subject != subj_norm {
                continue;
            }
            if grade > 0 && row.grade != grade {
                continue;
            }
            if eng_active && row.engine_type != eng_norm {
                continue;
            }
            if diff_active && row.difficulty != diff_norm {
                continue;
            }

            let mut score = 0i32;
            if row.norm_title.contains(&norm_q) {
                score += 120;
            } else if row.norm_hay.contains(&norm_q) {
                score += 60;
            }

            let mut matched = 0usize;
            for &tok in &tokens {
                if row.norm_title.contains(tok) {
                    score += 36;
                    matched += 1;
                } else if row.norm_hay.contains(tok) {
                    score += 16;
                    matched += 1;
                }
            }
            if matched == tokens.len() {
                score += 30;
            } else if tokens.len() > 1 && matched * 2 < tokens.len() {
                continue;
            }
            if score > 0 {
                scored.push((score, row.idx));
            }
        }

        scored.sort_unstable_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
        scored.into_iter().map(|(_, idx)| idx).collect()
    }
}

thread_local! {
    static LABS_REGISTRY: RefCell<Option<LabsRegistry>> = const { RefCell::new(None) };
}

pub fn with_labs_registry<R>(f: impl FnOnce(&LabsRegistry) -> R) -> R {
    LABS_REGISTRY.with(|cell| {
        let mut guard = cell.borrow_mut();
        if guard.is_none() {
            *guard = Some(LabsRegistry::build());
        }
        f(guard.as_ref().expect("initialized labs registry"))
    })
}

pub fn labs_get_subject_json_impl(subject: &str) -> String {
    match subject.trim().to_ascii_lowercase().as_str() {
        "toan" => toan::TOAN_LABS_JSON.to_string(),
        "vat_li" | "vat-li" | "vatli" => vat_li::VAT_LI_LABS_JSON.to_string(),
        "hoa_hoc" | "hoa-hoc" | "hoahoc" => hoa_hoc::HOA_HOC_LABS_JSON.to_string(),
        "sinh_hoc" | "sinh-hoc" | "sinhhoc" => sinh_hoc::SINH_HOC_LABS_JSON.to_string(),
        "tin_hoc" | "tin-hoc" | "tinhoc" => tin_hoc::TIN_HOC_LABS_JSON.to_string(),
        "lich_su" | "lich-su" | "lichsu" => lich_su::LICH_SU_LABS_JSON.to_string(),
        "dia_li" | "dia-li" | "diali" => dia_li::DIA_LI_LABS_JSON.to_string(),
        "ngu_van" | "ngu-van" | "nguvan" => ngu_van::NGU_VAN_LABS_JSON.to_string(),
        "tieng_anh" | "tieng-anh" | "tienganh" => tieng_anh::TIENG_ANH_LABS_JSON.to_string(),
        "all" => {
            let mut out = String::with_capacity(1_500_000);
            out.push('[');
            for (i, &(_, raw)) in ALL_SUBJECT_RAW.iter().enumerate() {
                let inner = raw.trim().trim_start_matches('[').trim_end_matches(']');
                if i > 0 && !inner.is_empty() {
                    out.push(',');
                }
                out.push_str(inner);
            }
            out.push(']');
            out
        }
        _ => "[]".to_string(),
    }
}

pub fn labs_get_manifest_json_impl(subjects_csv: &str) -> String {
    let trimmed = subjects_csv.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("all") {
        return with_labs_registry(|reg| reg.full_manifest_json.clone());
    }
    let filter_set: HashSet<String> = trimmed
        .split(',')
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .collect();

    with_labs_registry(|reg| {
        let filtered: Vec<&LabManifestEntry> = reg
            .manifest
            .iter()
            .filter(|e| filter_set.contains(&e.subject))
            .collect();
        serde_json::to_string(&filtered).unwrap_or_else(|_| "[]".to_string())
    })
}

pub fn labs_get_item_json_impl(lab_id: &str) -> String {
    let trimmed = lab_id.trim();
    if trimmed.is_empty() {
        return "null".to_string();
    }
    with_labs_registry(|reg| {
        reg.id_to_raw_json
            .get(trimmed)
            .cloned()
            .unwrap_or_else(|| "null".to_string())
    })
}

pub fn labs_filter_indices_u32_impl(
    subject: &str,
    grade: u8,
    engine_type: &str,
    difficulty: &str,
    query: &str,
) -> Vec<u32> {
    with_labs_registry(|reg| reg.filter_indices(subject, grade, engine_type, difficulty, query))
}

pub fn labs_build_unified_groups_json_impl(entries_json: &str) -> String {
    let trimmed = entries_json.trim();
    if trimmed.is_empty() {
        return with_labs_registry(|reg| {
            let groups = unified::build_unified_lab_groups(&reg.manifest);
            serde_json::to_string(&groups).unwrap_or_else(|_| "[]".to_string())
        });
    }
    match serde_json::from_str::<Vec<LabManifestEntry>>(trimmed) {
        Ok(entries) => {
            let groups = unified::build_unified_lab_groups(&entries);
            serde_json::to_string(&groups).unwrap_or_else(|_| "[]".to_string())
        }
        Err(_) => "[]".to_string(),
    }
}
