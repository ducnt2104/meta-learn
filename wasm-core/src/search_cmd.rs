//! Sub-0.8ms Global `Ctrl+K` Command Palette Query Engine.
//! Searches across:
//! 1. Quick Navigation destinations (strict RBAC filtering by `is_auth` and `role`)
//! 2. Instant Exam Code shortcut detection (`TOAN12`, `EXAM-2026`, etc.)
//! 3. 1,101 Unified Shop Items (via `shop::index_engine`)
//! 4. 488 Interactive 2D/3D Labs (via `labs`)
//! 5. 5 Interactive Handbook Chapters / 25 Topics (via `handbook`)

use crate::codec::fold_vietnamese;
use crate::handbook::with_handbook_index;
use crate::labs::with_labs_registry;
use crate::shop::with_shop_index;
use serde::Serialize;
use std::cell::RefCell;

#[derive(Debug, Clone, Copy)]
struct QuickNavSpec {
    id: &'static str,
    label: &'static str,
    to: &'static str,
    keywords: &'static str,
    auth_only: bool,
    roles: &'static [&'static str],
    icon_key: &'static str,
}

const QUICK_NAV: &[QuickNavSpec] = &[
    QuickNavSpec { id: "nav-dashboard", label: "Bảng điều khiển học tập", to: "/dashboard", keywords: "tong quan dashboard hoc tap tien do", auth_only: true, roles: &[], icon_key: "dashboard" },
    QuickNavSpec { id: "nav-profile", label: "Hồ sơ cá nhân & Thú cưng", to: "/profile", keywords: "ho so profile level exp thu cung pet heatmap", auth_only: true, roles: &[], icon_key: "profile" },
    QuickNavSpec { id: "nav-library", label: "Thư viện Mô phỏng Tương tác 2D/3D", to: "/library", keywords: "thu vien mo phong 2d 3d lab thi nghiem", auth_only: false, roles: &[], icon_key: "library" },
    QuickNavSpec { id: "nav-learn", label: "Học thích ứng AI & Lộ trình", to: "/learn", keywords: "hoc thich ung ai lo trinh chuan doan", auth_only: false, roles: &[], icon_key: "learn" },
    QuickNavSpec { id: "nav-lessons-studio", label: "Studio Bài giảng Tương tác", to: "/lessons/studio", keywords: "studio bai giang soan bai giang tuong tac lesson", auth_only: true, roles: &[], icon_key: "studio" },
    QuickNavSpec { id: "nav-mistakes", label: "Sổ tay Câu sai & Thẻ ghi nhớ", to: "/mistakes", keywords: "so tay cau sai on tap thong minh flashcard", auth_only: true, roles: &[], icon_key: "mistakes" },
    QuickNavSpec { id: "nav-mistakes-community", label: "Bộ câu ôn tập Câu sai Cộng đồng", to: "/mistakes?tab=community", keywords: "bo cau sai cong dong public mistake decks chia se", auth_only: true, roles: &[], icon_key: "mistakes" },
    QuickNavSpec { id: "nav-quests", label: "Nhiệm vụ & Rương Phần thưởng", to: "/quests", keywords: "nhiem vu quests ruong thuong mlc exp hang ngay", auth_only: true, roles: &[], icon_key: "quests" },
    QuickNavSpec { id: "nav-exams-public", label: "Kho Đề thi Công khai", to: "/exams?tab=public", keywords: "phong thi kho de cong khai luyen de", auth_only: false, roles: &[], icon_key: "exams_public" },
    QuickNavSpec { id: "nav-exams-mine", label: "Đề thi tôi đã tạo", to: "/exams?tab=mine", keywords: "de toi da tao quan ly de thi studio", auth_only: true, roles: &[], icon_key: "exams_mine" },
    QuickNavSpec { id: "nav-exams-code", label: "Vào phòng thi bằng mã đề", to: "/exams?tab=code", keywords: "vao phong thi bang ma join exam code", auth_only: false, roles: &[], icon_key: "exams_code" },
    QuickNavSpec { id: "nav-exams-history", label: "Lịch sử làm bài & Ôn câu sai", to: "/exams?tab=history", keywords: "lich su bai thi ket qua on tap ngat quang", auth_only: false, roles: &[], icon_key: "exams_history" },
    QuickNavSpec { id: "nav-exams-upload", label: "Tạo đề từ File (Kéo-thả)", to: "/exams/new?mode=upload", keywords: "tao de tu file keo tha pdf word docx anh ocr import auto builder", auth_only: true, roles: &[], icon_key: "exams_new" },
    QuickNavSpec { id: "nav-exams-new", label: "Tạo đề thi mới", to: "/exams/new", keywords: "tao de thi moi exam creator import", auth_only: true, roles: &[], icon_key: "exams_new" },
    QuickNavSpec { id: "nav-banks", label: "Ngân hàng Câu hỏi & Ma trận Đề", to: "/banks", keywords: "ngan hang cau hoi ma tran de thi question bank", auth_only: true, roles: &[], icon_key: "banks" },
    QuickNavSpec { id: "nav-banks-public", label: "Kho Ngân hàng & Ma trận Công khai", to: "/banks?tab=community&sub=banks", keywords: "ngan hang cong khai ma tran cong khai public banks matrices", auth_only: true, roles: &[], icon_key: "banks" },
    QuickNavSpec { id: "nav-community", label: "Cộng đồng Học tập", to: "/community", keywords: "cong dong community hoc tap", auth_only: false, roles: &[], icon_key: "community" },
    QuickNavSpec { id: "nav-community-discover", label: "Khám phá Lớp & Phòng học Công khai", to: "/community?tab=discover", keywords: "kham pha lop hoc phong hoc cong khai discover", auth_only: false, roles: &[], icon_key: "discover" },
    QuickNavSpec { id: "nav-community-requests", label: "Lời mời & Yêu cầu Tham gia", to: "/community?tab=requests", keywords: "loi moi yeu cau tham gia duyet invites requests", auth_only: true, roles: &[], icon_key: "requests" },
    QuickNavSpec { id: "nav-groups", label: "Nhóm kín (Hội đồng Ra đề & Nhóm Học tập)", to: "/groups", keywords: "nhom kin private group to chuyen mon ra de hoc nhom pomodoro", auth_only: true, roles: &[], icon_key: "community" },
    QuickNavSpec { id: "nav-classes", label: "Lớp học của tôi", to: "/classes", keywords: "lop hoc classroom bai tap diem so", auth_only: true, roles: &[], icon_key: "classes" },
    QuickNavSpec { id: "nav-chat", label: "Phòng Chat & Nhắn tin trực tuyến", to: "/chat", keywords: "chat nhan tin phong hoc nhom dm sticker", auth_only: true, roles: &[], icon_key: "chat" },
    QuickNavSpec { id: "nav-inbox", label: "Hòm thư & Quà tặng hệ thống", to: "/inbox", keywords: "hom thu inbox qua tang thong bao mail", auth_only: true, roles: &[], icon_key: "inbox" },
    QuickNavSpec { id: "nav-shop", label: "Cửa hàng MetaLearn Coin (1.101 vật phẩm)", to: "/shop", keywords: "cua hang shop mlc avatar khung hieu ung thu cung theme", auth_only: false, roles: &[], icon_key: "shop" },
    QuickNavSpec { id: "nav-settings", label: "Cài đặt Giao diện, Âm thanh & Tài khoản", to: "/settings", keywords: "cai dat settings giao dien theme co chu mat khau", auth_only: false, roles: &[], icon_key: "settings" },
    QuickNavSpec { id: "nav-guide", label: "Hướng dẫn sử dụng MetaLearn AI", to: "/guide", keywords: "huong dan su dung guide tro giup", auth_only: false, roles: &[], icon_key: "guide" },
    QuickNavSpec { id: "nav-about", label: "Giới thiệu MetaLearn AI", to: "/about", keywords: "gioi thieu about thong tin", auth_only: false, roles: &[], icon_key: "about" },
    QuickNavSpec { id: "nav-terms", label: "Điều khoản sử dụng", to: "/terms", keywords: "dieu khoan su dung terms", auth_only: false, roles: &[], icon_key: "about" },
    QuickNavSpec { id: "nav-privacy", label: "Chính sách bảo mật", to: "/privacy", keywords: "chinh sach bao mat privacy", auth_only: false, roles: &[], icon_key: "about" },
    QuickNavSpec { id: "nav-teacher", label: "Góc Giảng dạy & Quản lý lớp", to: "/teacher", keywords: "giao vien teacher giang day quan ly lop de thi", auth_only: true, roles: &["TEACHER", "ADMIN"], icon_key: "teacher" },
    QuickNavSpec { id: "nav-admin", label: "Quản trị hệ thống (Admin)", to: "/admin", keywords: "quan tri he thong admin feedback giftcode", auth_only: true, roles: &["ADMIN"], icon_key: "admin" },
];

#[derive(Debug, Clone, Serialize)]
pub struct CmdPaletteItem {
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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon_key: Option<&'static str>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExamCodeShortcut {
    pub code: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct CmdPaletteGroups {
    pub navigation: Vec<CmdPaletteItem>,
    pub public_exams: Vec<CmdPaletteItem>,
    pub lessons: Vec<CmdPaletteItem>,
    pub shop_items: Vec<CmdPaletteItem>,
    pub handbook: Vec<CmdPaletteItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CmdPaletteResponse {
    pub query: String,
    pub total: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exam_code_shortcut: Option<ExamCodeShortcut>,
    pub groups: CmdPaletteGroups,
    pub items: Vec<CmdPaletteItem>,
}

fn detect_exam_code_shortcut(raw_query: &str) -> Option<ExamCodeShortcut> {
    let trimmed = raw_query.trim();
    if trimmed.len() < 3 || trimmed.len() > 24 || trimmed.contains(' ') {
        return None;
    }
    if !trimmed
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return None;
    }
    let code = trimmed.to_ascii_uppercase();
    let url = format!("/exam/{trimmed}");
    Some(ExamCodeShortcut { code, url })
}

struct FoldedQuickNav {
    spec: &'static QuickNavSpec,
    hay: String,
}

thread_local! {
    static FOLDED_NAV: RefCell<Option<Vec<FoldedQuickNav>>> = const { RefCell::new(None) };
}

fn with_folded_nav<R>(f: impl FnOnce(&[FoldedQuickNav]) -> R) -> R {
    FOLDED_NAV.with(|cell| {
        let mut guard = cell.borrow_mut();
        if guard.is_none() {
            let list = QUICK_NAV
                .iter()
                .map(|spec| FoldedQuickNav {
                    spec,
                    hay: fold_vietnamese(&format!("{} {} {}", spec.label, spec.keywords, spec.to)),
                })
                .collect();
            *guard = Some(list);
        }
        f(guard.as_deref().expect("initialized folded nav"))
    })
}

pub fn cmd_palette_query_json_impl(
    query: &str,
    is_auth: bool,
    role: &str,
    limit: usize,
) -> String {
    let per_group_limit = if limit == 0 { 6 } else { limit.min(25) };
    let role_upper = role.trim().to_ascii_uppercase();
    let norm_q = fold_vietnamese(query.trim());

    // 1. Quick Navigation (RBAC-filtered, pre-folded)
    let mut navigation: Vec<CmdPaletteItem> = Vec::with_capacity(per_group_limit);
    with_folded_nav(|navs| {
        for item in navs {
            let dest = item.spec;
            if dest.auth_only && !is_auth {
                continue;
            }
            if !dest.roles.is_empty() && !dest.roles.iter().any(|&r| r == role_upper) {
                continue;
            }
            if !norm_q.is_empty() && !item.hay.contains(&norm_q) {
                continue;
            }
            navigation.push(CmdPaletteItem {
                id: dest.id.to_string(),
                group_id: "navigation",
                group_label: "Điều hướng nhanh",
                label: dest.label.to_string(),
                meta: Some(dest.to.to_string()),
                url: dest.to.to_string(),
                badge: None,
                icon_key: Some(dest.icon_key),
            });
            if navigation.len() >= per_group_limit {
                break;
            }
        }
    });

    // 2. Exam Code Shortcut
    let exam_code_shortcut = detect_exam_code_shortcut(query);
    let mut public_exams: Vec<CmdPaletteItem> = Vec::new();
    if let Some(ref sc) = exam_code_shortcut {
        public_exams.push(CmdPaletteItem {
            id: format!("shortcut-exam-{}", sc.code),
            group_id: "public_exams",
            group_label: "Đề thi Công khai & Mã đề",
            label: format!("Vào thi bằng mã {}", sc.code),
            meta: Some("Nhấn Enter để mở phòng thi ngay".into()),
            url: sc.url.clone(),
            badge: Some("Vào nhanh".into()),
            icon_key: Some("exams_code"),
        });
    }

    let mut lessons: Vec<CmdPaletteItem> = Vec::new();
    let mut shop_items: Vec<CmdPaletteItem> = Vec::new();
    let mut handbook: Vec<CmdPaletteItem> = Vec::new();

    if !norm_q.is_empty() {
        // 3. 488 Interactive 2D/3D Labs
        with_labs_registry(|reg| {
            let hits = reg.filter_indices("", 0, "", "", query);
            for idx in hits.into_iter().take(per_group_limit) {
                if let Some(lab) = reg.manifest.get(idx as usize) {
                    lessons.push(CmdPaletteItem {
                        id: format!("local-lab-{}", lab.id),
                        group_id: "lessons",
                        group_label: "Bài học & Mô phỏng",
                        label: lab.title.clone(),
                        meta: Some(format!("Mô phỏng 2D/3D · Lớp {} · {}", lab.grade, lab.chapter)),
                        url: format!("/library?lab={}&subject={}", lab.id, lab.subject),
                        badge: Some(lab.subject.clone()),
                        icon_key: Some("library"),
                    });
                }
            }
        });

        // 4. 1,101 Unified Shop Items
        with_shop_index(|idx| {
            let hits = idx.filter_indices("all", "all", "all", "all", "all", "popular", query, "", "");
            for i in hits.into_iter().take(per_group_limit) {
                if let Some(it) = idx.summaries.get(i as usize) {
                    shop_items.push(CmdPaletteItem {
                        id: format!("gs-shop-{}", it.id),
                        group_id: "shop_items",
                        group_label: "Vật phẩm Cửa hàng",
                        label: it.name.clone(),
                        meta: Some(format!("{} · {} MLC", it.category, it.price)),
                        url: format!("/shop?tab={}&q={}", it.category, it.id),
                        badge: Some(it.rarity.clone()),
                        icon_key: Some("shop"),
                    });
                }
            }
        });

        // 5. 5 Handbook Chapters / 25 Topics (typo-tolerant)
        with_handbook_index(|hb| {
            let hits = hb.search(query);
            for m in hits.into_iter().take(per_group_limit.min(4)) {
                let url = m
                    .topic
                    .spotlight
                    .as_ref()
                    .map(|sp| sp.route.clone())
                    .unwrap_or_else(|| format!("/guide#{}", m.topic.id));
                handbook.push(CmdPaletteItem {
                    id: format!("hb-{}", m.topic.id),
                    group_id: "utilities",
                    group_label: "Cẩm nang hướng dẫn",
                    label: m.topic.title.clone(),
                    meta: Some(format!("Chương {} · {}", m.chapter_order, m.chapter_short_title)),
                    url,
                    badge: Some("Cẩm nang".into()),
                    icon_key: Some("guide"),
                });
            }
        });
    }

    let mut items = Vec::with_capacity(
        public_exams.len() + navigation.len() + lessons.len() + shop_items.len() + handbook.len(),
    );
    items.extend(public_exams.iter().cloned());
    items.extend(navigation.iter().cloned());
    items.extend(lessons.iter().cloned());
    items.extend(shop_items.iter().cloned());
    items.extend(handbook.iter().cloned());
    let total = items.len();

    let resp = CmdPaletteResponse {
        query: query.to_string(),
        total,
        exam_code_shortcut,
        groups: CmdPaletteGroups {
            navigation,
            public_exams,
            lessons,
            shop_items,
            handbook,
        },
        items,
    };

    serde_json::to_string(&resp).unwrap_or_else(|_| "{}".into())
}
