//! MetaLearn AI v4 Interactive Handbook (5 Chapters, 25 Topics) + Typo-Tolerant Vietnamese Fuzzy Search.
//! Migrated 100% from frontend/src/handbook/handbookData.ts.

pub mod data;

use serde::{Deserialize, Serialize};
use std::cell::RefCell;
use std::collections::HashSet;
use unicode_normalization::UnicodeNormalization;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HandbookSpotlightLink {
    pub route: String,
    pub tour_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    pub description: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tip: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub interactive: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HandbookTopic {
    pub id: String,
    pub title: String,
    pub summary: String,
    pub steps: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tip: Option<String>,
    pub keywords: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub spotlight: Option<HandbookSpotlightLink>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HandbookChapter {
    pub id: String,
    pub order: u32,
    pub title: String,
    pub short_title: String,
    pub subtitle: String,
    pub icon: String,
    pub estimated_minutes: u32,
    pub topics: Vec<HandbookTopic>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HandbookSearchMatch {
    pub chapter_id: String,
    pub chapter_title: String,
    pub chapter_short_title: String,
    pub chapter_order: u32,
    pub topic: HandbookTopic,
    pub score: i32,
    pub matched_fields: Vec<&'static str>,
}

/// Exact parity with `frontend/src/lib/aiLocalCache.ts::normalizeVietnameseQuery`.
pub fn normalize_vn_query(input: &str) -> String {
    if input.is_empty() {
        return String::new();
    }
    let mut out = String::with_capacity(input.len());
    let mut prev_space = true;

    for ch in input.nfd() {
        let code = ch as u32;
        if (0x0300..=0x036f).contains(&code) {
            continue;
        }
        let mapped = match ch {
            'đ' | 'Đ' => 'd',
            other => other,
        };
        for lc in mapped.to_lowercase() {
            let keep = lc.is_ascii_lowercase()
                || lc.is_ascii_digit()
                || matches!(
                    lc,
                    '+' | '-'
                        | '*'
                        | '/'
                        | '='
                        | '^'
                        | '_'
                        | '\\'
                        | '{'
                        | '}'
                        | '('
                        | ')'
                        | '['
                        | ']'
                        | '.'
                        | ','
                        | '<'
                        | '>'
                        | '%'
                        | '!'
                );
            if keep {
                out.push(lc);
                prev_space = false;
            } else if !prev_space {
                out.push(' ');
                prev_space = true;
            }
        }
    }

    if out.ends_with(' ') {
        out.pop();
    }
    out
}

/// Exact 1-edit-distance tolerance for tokens >= 4 chars (handles typos like "pomodro" -> "pomodoro").
fn is_within_one_edit(a: &str, b: &str) -> bool {
    let ac: Vec<char> = a.chars().collect();
    let bc: Vec<char> = b.chars().collect();
    if ac.len().abs_diff(bc.len()) > 1 {
        return false;
    }
    let mut i = 0usize;
    let mut j = 0usize;
    let mut edits = 0usize;
    while i < ac.len() && j < bc.len() {
        if ac[i] == bc[j] {
            i += 1;
            j += 1;
        } else {
            edits += 1;
            if edits > 1 {
                return false;
            }
            if ac.len() > bc.len() {
                i += 1;
            } else if bc.len() > ac.len() {
                j += 1;
            } else {
                i += 1;
                j += 1;
            }
        }
    }
    if i < ac.len() || j < bc.len() {
        edits += 1;
    }
    edits <= 1
}

struct IndexedTopic {
    chapter_id: String,
    chapter_title: String,
    chapter_short_title: String,
    chapter_order: u32,
    topic: HandbookTopic,
    norm_title: String,
    norm_summary: String,
    norm_steps: String,
    norm_keywords: Vec<String>,
    norm_chapter: String,
    title_words: Vec<String>,
    keyword_words: Vec<String>,
}

pub struct HandbookIndex {
    pub chapters: Vec<HandbookChapter>,
    topics: Vec<IndexedTopic>,
}

impl HandbookIndex {
    fn build() -> Self {
        let chapters: Vec<HandbookChapter> =
            serde_json::from_str(data::HANDBOOK_CHAPTERS_JSON).expect("valid handbook JSON");
        let mut topics = Vec::with_capacity(32);

        for ch in &chapters {
            let norm_chapter =
                normalize_vn_query(&format!("{} {} {}", ch.title, ch.short_title, ch.subtitle));
            for topic in &ch.topics {
                let norm_title = normalize_vn_query(&topic.title);
                let norm_summary = normalize_vn_query(&topic.summary);
                let norm_steps = normalize_vn_query(&format!(
                    "{} {}",
                    topic.steps.join(" "),
                    topic.tip.as_deref().unwrap_or("")
                ));
                let norm_keywords: Vec<String> = topic
                    .keywords
                    .iter()
                    .map(|kw| normalize_vn_query(kw))
                    .filter(|s| !s.is_empty())
                    .collect();
                let title_words: Vec<String> = norm_title
                    .split(' ')
                    .filter(|w| !w.is_empty())
                    .map(String::from)
                    .collect();
                let keyword_words: Vec<String> = norm_keywords
                    .iter()
                    .flat_map(|k| k.split(' '))
                    .filter(|w| !w.is_empty())
                    .map(String::from)
                    .collect();

                topics.push(IndexedTopic {
                    chapter_id: ch.id.clone(),
                    chapter_title: ch.title.clone(),
                    chapter_short_title: ch.short_title.clone(),
                    chapter_order: ch.order,
                    topic: topic.clone(),
                    norm_title,
                    norm_summary,
                    norm_steps,
                    norm_keywords,
                    norm_chapter: norm_chapter.clone(),
                    title_words,
                    keyword_words,
                });
            }
        }

        HandbookIndex { chapters, topics }
    }

    pub fn search(&self, query: &str) -> Vec<HandbookSearchMatch> {
        let normalized = normalize_vn_query(query);
        if normalized.is_empty() {
            return Vec::new();
        }
        let tokens: Vec<&str> = normalized.split(' ').filter(|t| !t.is_empty()).collect();
        if tokens.is_empty() {
            return Vec::new();
        }

        let mut results: Vec<HandbookSearchMatch> = Vec::new();

        for item in &self.topics {
            let mut score = 0i32;
            let mut matched: HashSet<&'static str> = HashSet::with_capacity(4);
            let mut matched_token_count = 0usize;

            if item.norm_title.contains(&normalized) {
                score += 110;
                matched.insert("title");
            }
            if item
                .norm_keywords
                .iter()
                .any(|kw| kw == &normalized || kw.contains(&normalized))
            {
                score += 85;
                matched.insert("keywords");
            }
            if item.norm_summary.contains(&normalized) {
                score += 45;
                matched.insert("summary");
            }
            if item.norm_steps.contains(&normalized) {
                score += 28;
                matched.insert("steps");
            }
            if item.norm_chapter.contains(&normalized) {
                score += 20;
            }

            for &token in &tokens {
                let mut token_hit = false;
                let tok_chars = token.chars().count();

                if item.norm_title.contains(token) {
                    score += if item.title_words.iter().any(|w| w == token) {
                        34
                    } else {
                        24
                    };
                    matched.insert("title");
                    token_hit = true;
                } else if tok_chars >= 4
                    && item
                        .title_words
                        .iter()
                        .any(|w| is_within_one_edit(token, w))
                {
                    score += 14;
                    matched.insert("title");
                    token_hit = true;
                }

                if item.norm_keywords.iter().any(|kw| kw.contains(token)) {
                    score += if item.keyword_words.iter().any(|w| w == token) {
                        30
                    } else {
                        20
                    };
                    matched.insert("keywords");
                    token_hit = true;
                } else if tok_chars >= 4
                    && item
                        .keyword_words
                        .iter()
                        .any(|w| is_within_one_edit(token, w))
                {
                    score += 12;
                    matched.insert("keywords");
                    token_hit = true;
                }

                if item.norm_summary.contains(token) {
                    score += 15;
                    matched.insert("summary");
                    token_hit = true;
                }
                if item.norm_steps.contains(token) {
                    score += 9;
                    matched.insert("steps");
                    token_hit = true;
                }
                if item.norm_chapter.contains(token) {
                    score += 7;
                    token_hit = true;
                }

                if token_hit {
                    matched_token_count += 1;
                }
            }

            let min_required = if tokens.len() <= 2 {
                tokens.len()
            } else {
                ((tokens.len() as f64) * 0.7).ceil() as usize
            };

            if score > 0 && matched_token_count >= min_required {
                if matched_token_count == tokens.len() && tokens.len() > 1 {
                    score += 25;
                }
                let mut matched_fields = Vec::with_capacity(matched.len());
                for f in ["title", "keywords", "summary", "steps"] {
                    if matched.contains(f) {
                        matched_fields.push(f);
                    }
                }
                results.push(HandbookSearchMatch {
                    chapter_id: item.chapter_id.clone(),
                    chapter_title: item.chapter_title.clone(),
                    chapter_short_title: item.chapter_short_title.clone(),
                    chapter_order: item.chapter_order,
                    topic: item.topic.clone(),
                    score,
                    matched_fields,
                });
            }
        }

        results.sort_by(|a, b| {
            b.score
                .cmp(&a.score)
                .then_with(|| a.chapter_order.cmp(&b.chapter_order))
        });
        results
    }
}

thread_local! {
    static HANDBOOK_INDEX: RefCell<Option<HandbookIndex>> = const { RefCell::new(None) };
}

pub fn with_handbook_index<R>(f: impl FnOnce(&HandbookIndex) -> R) -> R {
    HANDBOOK_INDEX.with(|cell| {
        let mut guard = cell.borrow_mut();
        if guard.is_none() {
            *guard = Some(HandbookIndex::build());
        }
        f(guard.as_ref().expect("initialized handbook index"))
    })
}

pub fn handbook_chapters_json_impl() -> String {
    data::HANDBOOK_CHAPTERS_JSON.to_string()
}

pub fn handbook_search_json_impl(query: &str) -> String {
    let matches = with_handbook_index(|idx| idx.search(query));
    serde_json::to_string(&matches).unwrap_or_else(|_| "[]".to_string())
}
