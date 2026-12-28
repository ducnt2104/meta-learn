import type { Rarity } from '@/catalog/types';
import type { ShopBundleV7 } from '@/lib/apiV7ShopSocial';

export type AcquisitionSourceId =
  | 'shop'
  | 'bundle'
  | 'gacha'
  | 'chest'
  | 'event'
  | 'quest'
  | 'achievement'
  | 'pass'
  | 'limited'
  | 'teacher';

export const ACQUISITION_SOURCE_META: Record<
  AcquisitionSourceId,
  { label: string; shortLabel: string; badgeCls: string; hint: string }
> = {
  shop: {
    label: 'Cửa hàng chính',
    shortLabel: 'Cửa hàng',
    badgeCls: 'bg-accent-500/15 text-accent-700 dark:text-accent-300',
    hint: 'Có thể mua trực tiếp trong Cửa hàng bằng MLC hoặc MLD.',
  },
  bundle: {
    label: 'Bộ Chủ Đề',
    shortLabel: 'Bộ Chủ Đề',
    badgeCls: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300',
    hint: 'Đi kèm trong Bộ Chủ Đề hoàn chỉnh với ưu đãi giảm giá.',
  },
  gacha: {
    label: 'Khu Triệu Hồi',
    shortLabel: 'Triệu hồi',
    badgeCls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    hint: 'Săn từ Khu Triệu Hồi với bảo hiểm Pity minh bạch.',
  },
  chest: {
    label: 'Rương Bí Mật',
    shortLabel: 'Rương',
    badgeCls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    hint: 'Mở từ Rương Tinh Anh, Huyền Thoại hoặc Độc Bản trong Kho đồ.',
  },
  event: {
    label: 'Sự kiện & Trò chơi',
    shortLabel: 'Sự kiện',
    badgeCls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    hint: 'Nhận khi tham gia Đấu Trường Tốc Độ hoặc Săn Boss Kiến Thức.',
  },
  quest: {
    label: 'Nhiệm vụ học tập',
    shortLabel: 'Nhiệm vụ',
    badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    hint: 'Hoàn thành nhiệm vụ ngày & tuần để mở khóa.',
  },
  achievement: {
    label: 'Thành tích 5 nhánh',
    shortLabel: 'Thành tích',
    badgeCls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    hint: 'Đạt cột mốc thành tích học tập, thi cử hoặc xã hội.',
  },
  pass: {
    label: 'Study Pass Tháng',
    shortLabel: 'Study Pass',
    badgeCls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    hint: 'Phần thưởng đặc quyền theo mùa Study Pass mỗi tháng.',
  },
  limited: {
    label: 'Độc Bản Hữu Hạn',
    shortLabel: 'Hữu hạn',
    badgeCls: 'bg-pink-500/15 text-pink-700 dark:text-pink-300',
    hint: 'Mở bán giới hạn số lượng hoặc trao đổi trên Chợ P2P.',
  },
  teacher: {
    label: 'Giáo viên trao tặng',
    shortLabel: 'GV tặng',
    badgeCls: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
    hint: 'Phần thưởng đặc biệt từ giáo viên khi đạt hạng cao trong đề thi.',
  },
};

export interface V7CatalogItemSpec {
  id: string;
  name: string;
  description: string;
  category:
    | 'avatars'
    | 'avatar_frames'
    | 'titles'
    | 'badges'
    | 'backgrounds'
    | 'cursor_trails'
    | 'ui_effects'
    | 'exam_theme';
  rarity: Rarity;
  price_mlc: number;
  price_mld: number;
  acquisition_source: AcquisitionSourceId;
  tradeable: boolean;
  colors: [string, string, string];
  series: string;
}

// =========================================================================
// 1. Cohesive Theme & Exam Room Bundles (Bundle-First Shop)
// =========================================================================

export const V7_SHOP_BUNDLES: ShopBundleV7[] = [
  {
    id: 'bundle_exam_galaxy',
    name: 'Bộ Phòng Thi Vũ Trụ Galaxy',
    tagline: 'Đắm chìm giữa tinh vân sâu thẳm và pháo hoa ngân hà',
    description:
      'Gói hoàn chỉnh gồm Nền phòng thi Vũ trụ Galaxy, Đồng hồ Vòng sáng Neon, Hiệu ứng chọn Ánh sao và Pháo hoa Ngân hà khi nộp bài.',
    bundle_type: 'exam_room',
    rarity: 'mythic',
    colors: ['#07091A', '#6366F1', '#22D3EE'],
    price_mlc: 2950,
    price_mld: 28,
    original_price_mlc: 4200,
    original_price_mld: 40,
    discount_percent: 30,
    exam_skin_key: 'galaxy',
    featured_badge: 'Bán chạy nhất',
    pieces: [
      { item_id: 'exam_theme_galaxy', name: 'Phòng thi Vũ trụ Galaxy', slot: 'exam_theme', slot_label: 'Nền phòng thi', category: 'exam_theme', individual_mlc: 1500 },
      { item_id: 'ans_fx_starlight', name: 'Chọn đáp án Ánh Sao', slot: 'answer_effect', slot_label: 'Hiệu ứng chọn', category: 'answer_effect', individual_mlc: 700 },
      { item_id: 'timer_neon_ring', name: 'Đồng hồ Vòng Sáng Neon', slot: 'timer_skin', slot_label: 'Đồng hồ thi', category: 'timer_skin', individual_mlc: 800 },
      { item_id: 'celeb_fx_galaxy_fireworks', name: 'Pháo Hoa Ngân Hà', slot: 'celebration_effect', slot_label: 'Chúc mừng nộp bài', category: 'celebration_effect', individual_mlc: 1200 },
    ],
  },
  {
    id: 'bundle_exam_cyberpunk',
    name: 'Bộ Phòng Thi Cyberpunk Neon',
    tagline: 'Tương phản cực sắc nét với viền lam-hồng tương lai',
    description:
      'Trang bị trọn bộ phong cách công nghệ tương lai: Nền Cyberpunk Neon, Chọn đáp án Xung Neon, Chuyển câu Tiêu điểm và Đồng hồ Lật số.',
    bundle_type: 'exam_room',
    rarity: 'legendary',
    colors: ['#090614', '#EC4899', '#06B6D4'],
    price_mlc: 2400,
    price_mld: 20,
    original_price_mlc: 3400,
    original_price_mld: 28,
    discount_percent: 29,
    exam_skin_key: 'cyberpunk-neon',
    featured_badge: 'Yêu thích',
    pieces: [
      { item_id: 'exam_theme_cyberpunk_neon', name: 'Phòng thi Cyberpunk Neon', slot: 'exam_theme', slot_label: 'Nền phòng thi', category: 'exam_theme', individual_mlc: 1200 },
      { item_id: 'ans_fx_neon_pulse', name: 'Chọn đáp án Xung Neon', slot: 'answer_effect', slot_label: 'Hiệu ứng chọn', category: 'answer_effect', individual_mlc: 650 },
      { item_id: 'trans_fx_spotlight', name: 'Chuyển câu Tiêu Điểm', slot: 'transition_effect', slot_label: 'Chuyển câu', category: 'transition_effect', individual_mlc: 650 },
      { item_id: 'celeb_fx_aurora', name: 'Chúc mừng Cực Quang', slot: 'celebration_effect', slot_label: 'Chúc mừng nộp bài', category: 'celebration_effect', individual_mlc: 900 },
    ],
  },
  {
    id: 'bundle_exam_classic_paper',
    name: 'Bộ Phòng Thi Giấy Cổ Điển',
    tagline: 'Thanh lịch, tập trung cao độ, chống mỏi mắt thi dài',
    description:
      'Thiết kế giấy ngà học thuật kết hợp Đồng hồ Tối giản, Hiệu ứng Gợn sóng dịu mắt và Pháo giấy Hoàng kim.',
    bundle_type: 'exam_room',
    rarity: 'epic',
    colors: ['#F7F1E3', '#9A3412', '#D97706'],
    price_mlc: 1650,
    price_mld: 0,
    original_price_mlc: 2350,
    discount_percent: 30,
    exam_skin_key: 'classic-paper',
    pieces: [
      { item_id: 'exam_theme_classic_paper', name: 'Giấy thi Cổ điển', slot: 'exam_theme', slot_label: 'Nền phòng thi', category: 'exam_theme', individual_mlc: 800 },
      { item_id: 'ans_fx_ripple', name: 'Chọn đáp án Gợn Sóng', slot: 'answer_effect', slot_label: 'Hiệu ứng chọn', category: 'answer_effect', individual_mlc: 450 },
      { item_id: 'timer_flip', name: 'Đồng hồ Lật Số', slot: 'timer_skin', slot_label: 'Đồng hồ thi', category: 'timer_skin', individual_mlc: 550 },
      { item_id: 'celeb_fx_gold_confetti', name: 'Pháo Giấy Hoàng Kim', slot: 'celebration_effect', slot_label: 'Chúc mừng nộp bài', category: 'celebration_effect', individual_mlc: 550 },
    ],
  },
  {
    id: 'bundle_exam_minimal_zen',
    name: 'Bộ Phòng Thi Thiền Định Zen',
    tagline: 'Tối giản tinh tế, giữ nhịp thở bình tĩnh trước đề khó',
    description:
      'Giảm tối đa nhiễu thị giác với tông xanh ngọc tĩnh lặng, chuyển câu lướt êm và đồng hồ tối giản.',
    bundle_type: 'exam_room',
    rarity: 'rare',
    colors: ['#F5F5F0', '#0F766E', '#14B8A6'],
    price_mlc: 1150,
    price_mld: 0,
    original_price_mlc: 1650,
    discount_percent: 30,
    exam_skin_key: 'minimal-zen',
    pieces: [
      { item_id: 'exam_theme_minimal_zen', name: 'Minimalist Zen', slot: 'exam_theme', slot_label: 'Nền phòng thi', category: 'exam_theme', individual_mlc: 500 },
      { item_id: 'trans_fx_smooth_slide', name: 'Chuyển câu Lướt Êm', slot: 'transition_effect', slot_label: 'Chuyển câu', category: 'transition_effect', individual_mlc: 500 },
      { item_id: 'timer_minimal', name: 'Đồng hồ Tối Giản', slot: 'timer_skin', slot_label: 'Đồng hồ thi', category: 'timer_skin', individual_mlc: 650 },
    ],
  },
  {
    id: 'bundle_exam_pastel',
    name: 'Bộ Phòng Thi Pastel Dịu Mắt',
    tagline: 'Tông oải hương và bạc hà giải tỏa căng thẳng phòng thi',
    description:
      'Kết hợp phòng thi Pastel oải hương, gợn sóng nhẹ nhàng và chúc mừng cực quang thanh thoát.',
    bundle_type: 'exam_room',
    rarity: 'rare',
    colors: ['#FAF5FF', '#9333EA', '#38BDF8'],
    price_mlc: 1450,
    price_mld: 0,
    original_price_mlc: 2050,
    discount_percent: 29,
    exam_skin_key: 'pastel',
    pieces: [
      { item_id: 'exam_theme_pastel', name: 'Pastel Dịu Mắt', slot: 'exam_theme', slot_label: 'Nền phòng thi', category: 'exam_theme', individual_mlc: 650 },
      { item_id: 'ans_fx_ripple', name: 'Chọn đáp án Gợn Sóng', slot: 'answer_effect', slot_label: 'Hiệu ứng chọn', category: 'answer_effect', individual_mlc: 450 },
      { item_id: 'celeb_fx_aurora', name: 'Chúc mừng Cực Quang', slot: 'celebration_effect', slot_label: 'Chúc mừng nộp bài', category: 'celebration_effect', individual_mlc: 950 },
    ],
  },
  {
    id: 'bundle_collector_aurora_sovereign',
    name: 'Bộ Chủ Đề Cực Quang Đế Vương',
    tagline: 'Đẳng cấp toàn diện từ Hồ sơ, Vệt con trỏ đến Hiệu ứng Giao diện',
    description:
      'Bộ sưu tập đồng bộ ánh sáng Cực Quang Bắc Cực dành cho học giả chinh phục đỉnh cao bảng xếp hạng.',
    bundle_type: 'full_theme',
    rarity: 'supreme',
    colors: ['#06B6D4', '#8B5CF6', '#FACC15'],
    price_mlc: 4800,
    price_mld: 55,
    original_price_mlc: 7200,
    original_price_mld: 80,
    discount_percent: 33,
    featured_badge: 'Cao cấp SSS',
    pieces: [
      { item_id: 'v7_frame_aurora_sovereign', name: 'Khung Cực Quang Đế Vương', slot: 'avatar_frame', slot_label: 'Khung đại diện', category: 'avatar_frames', individual_mlc: 1800, individual_mld: 20 },
      { item_id: 'v7_cursor_aurora_ribbon', name: 'Vệt Con Trỏ Dải Cực Quang', slot: 'cursor_trail', slot_label: 'Vệt con trỏ', category: 'cursor_trails', individual_mlc: 1600, individual_mld: 18 },
      { item_id: 'v7_bg_aurora_palace', name: 'Nền Cung Điện Cực Quang', slot: 'background', slot_label: 'Nền động', category: 'backgrounds', individual_mlc: 2000, individual_mld: 22 },
      { item_id: 'v7_title_aurora_sovereign', name: 'Danh Hiệu Chúa Tể Cực Quang', slot: 'title', slot_label: 'Danh hiệu', category: 'titles', individual_mlc: 1800, individual_mld: 20 },
    ],
  },
];

// =========================================================================
// 2. Mystery Chests (Stackable Inventory Items)
// =========================================================================

export interface MysteryChestSpecV7 {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  rarity: Rarity;
  price_mlc: number;
  price_mld: number;
  colors: [string, string, string];
  drop_rates: Array<{ rarity: string; label: string; pct: number }>;
  guarantees: string;
}

export const V7_MYSTERY_CHESTS: MysteryChestSpecV7[] = [
  {
    id: 'chest_elite',
    name: 'Rương Tinh Anh',
    subtitle: 'Tích trữ & mở nhiều rương cùng lúc',
    description: 'Chứa các vật phẩm trang trí Hiếm đến Sử Thi cùng lượng MLC thưởng ngẫu nhiên.',
    rarity: 'rare',
    price_mlc: 650,
    price_mld: 0,
    colors: ['#0284C7', '#38BDF8', '#0EA5E9'],
    drop_rates: [
      { rarity: 'common', label: 'Phổ thông (C)', pct: 40 },
      { rarity: 'rare', label: 'Hiếm (R)', pct: 42 },
      { rarity: 'epic', label: 'Sử thi (SR)', pct: 15 },
      { rarity: 'legendary', label: 'Huyền thoại (S)', pct: 3 },
    ],
    guarantees: 'Mở 10 rương chắc chắn có ít nhất 2 vật phẩm Sử Thi trở lên',
  },
  {
    id: 'chest_legendary',
    name: 'Rương Huyền Thoại',
    subtitle: 'Tỷ lệ cao săn Khung & Hiệu ứng S/SS',
    description: 'Mở khóa bộ sưu tập Huyền Thoại, Thần Thoại và cơ hội hoàn lại MLD.',
    rarity: 'legendary',
    price_mlc: 2200,
    price_mld: 18,
    colors: ['#D97706', '#F59E0B', '#FDE047'],
    drop_rates: [
      { rarity: 'rare', label: 'Hiếm (R)', pct: 25 },
      { rarity: 'epic', label: 'Sử thi (SR)', pct: 45 },
      { rarity: 'legendary', label: 'Huyền thoại (S)', pct: 22 },
      { rarity: 'mythic', label: 'Thần thoại (SS)', pct: 7 },
      { rarity: 'supreme', label: 'Siêu Việt (SSS)', pct: 1 },
    ],
    guarantees: 'Chắc chắn từ Sử Thi trở lên · Cơ hội rơi Siêu Việt SSS',
  },
  {
    id: 'chest_exclusive',
    name: 'Rương Độc Bản',
    subtitle: 'Kho báu Kim Cương MLD cấp cao',
    description: 'Chỉ mở bằng MLD, chứa các tuyệt phẩm Độc Bản có thể giao dịch trên Chợ P2P.',
    rarity: 'supreme',
    price_mlc: 0,
    price_mld: 68,
    colors: ['#BE123C', '#EC4899', '#FACC15'],
    drop_rates: [
      { rarity: 'epic', label: 'Sử thi (SR)', pct: 20 },
      { rarity: 'legendary', label: 'Huyền thoại (S)', pct: 42 },
      { rarity: 'mythic', label: 'Thần thoại (SS)', pct: 24 },
      { rarity: 'supreme', label: 'Siêu Việt (SSS)', pct: 10 },
      { rarity: 'limited', label: 'Độc Bản Hữu Hạn', pct: 4 },
    ],
    guarantees: 'Đảm bảo vật phẩm giao dịch được · Tỷ lệ SSS & Hữu Hạn cao nhất',
  },
  {
    id: 'chest_event',
    name: 'Rương Sự Kiện Mùa',
    subtitle: 'Nhận từ Săn Boss, Đấu Trường & Mua giới hạn',
    description: 'Chứa danh hiệu, huy hiệu và hiệu ứng độc quyền theo sự kiện đang diễn ra.',
    rarity: 'mythic',
    price_mlc: 1400,
    price_mld: 10,
    colors: ['#7C3AED', '#A855F7', '#38BDF8'],
    drop_rates: [
      { rarity: 'rare', label: 'Hiếm (R)', pct: 30 },
      { rarity: 'epic', label: 'Sử thi (SR)', pct: 40 },
      { rarity: 'legendary', label: 'Huyền thoại (S)', pct: 20 },
      { rarity: 'mythic', label: 'Thần thoại (SS)', pct: 8 },
      { rarity: 'limited', label: 'Độc Bản Sự Kiện', pct: 2 },
    ],
    guarantees: 'Cơ hội nhận vật phẩm sự kiện hiếm không bán ở Cửa hàng thường',
  },
];

// =========================================================================
// 3. Chat Room Animated Skins (Class & Community Fund)
// =========================================================================

export interface ChatRoomSkinSpecV7 {
  id: string;
  name: string;
  description: string;
  cost_mlc: number;
  cost_mld: number;
  cssClass: string;
  previewGradient: string;
  badgeText: string;
}

export const V7_CHAT_ROOM_SKINS: ChatRoomSkinSpecV7[] = [
  {
    id: 'default',
    name: 'Phòng Học Tiêu Chuẩn',
    description: 'Gọn gàng, tối ưu tốc độ đọc bài và thảo luận nhanh.',
    cost_mlc: 0,
    cost_mld: 0,
    cssClass: '',
    previewGradient: 'linear-gradient(135deg, #f8fafc, #e2e8f0)',
    badgeText: 'Mặc định',
  },
  {
    id: 'aurora_zen',
    name: 'Cực Quang Tĩnh Tâm',
    description: 'Sắc xanh ngọc và tím lam dịu nhẹ truyền cảm hứng học nhóm.',
    cost_mlc: 1200,
    cost_mld: 0,
    cssClass: 'ml-chat-skin-aurora_zen',
    previewGradient: 'linear-gradient(135deg, #10b981, #38bdf8, #8b5cf6)',
    badgeText: 'Phổ biến',
  },
  {
    id: 'sakura_breeze',
    name: 'Gió Hoa Anh Đào',
    description: 'Tông hồng phấn ấm áp cho những buổi ôn thi cuối học kỳ.',
    cost_mlc: 1800,
    cost_mld: 10,
    cssClass: 'ml-chat-skin-sakura_breeze',
    previewGradient: 'linear-gradient(135deg, #f472b6, #fbcfe8, #fb7185)',
    badgeText: 'Lãng mạn',
  },
  {
    id: 'cyber_neon',
    name: 'Trạm Học Cyberpunk Neon',
    description: 'Ánh sáng lam-hồng tương lai sôi động cho đội nhóm công nghệ.',
    cost_mlc: 2600,
    cost_mld: 18,
    cssClass: 'ml-chat-skin-cyber_neon',
    previewGradient: 'linear-gradient(135deg, #06b6d4, #6366f1, #ec4899)',
    badgeText: 'Năng lượng',
  },
  {
    id: 'starlight_nebula',
    name: 'Tinh Vân Ngàn Sao',
    description: 'Không gian vũ trụ sâu thẳm nâng tầm câu lạc bộ học thuật.',
    cost_mlc: 3400,
    cost_mld: 28,
    cssClass: 'ml-chat-skin-starlight_nebula',
    previewGradient: 'linear-gradient(135deg, #1e1b4b, #6366f1, #38bdf8)',
    badgeText: 'Sử Thi',
  },
  {
    id: 'royal_gold',
    name: 'Đại Sảnh Hoàng Kim',
    description: 'Hào quang vàng rực rỡ dành cho lớp học xuất sắc dẫn đầu bảng.',
    cost_mlc: 5000,
    cost_mld: 45,
    cssClass: 'ml-chat-skin-royal_gold',
    previewGradient: 'linear-gradient(135deg, #b45309, #f59e0b, #fde047)',
    badgeText: 'Đỉnh Cao',
  },
];

// =========================================================================
// 4. 12 Rotating Monthly Study Pass Themes (YYYY-MM Auto-Switch)
// =========================================================================

export interface MonthlyPassThemeSpec {
  month: number;
  name: string;
  subtitle: string;
  colors: [string, string, string];
  exclusiveItemName: string;
}

export const V7_MONTHLY_PASS_THEMES: readonly MonthlyPassThemeSpec[] = [
  { month: 1, name: 'Khởi Nguyên Tân Niên', subtitle: 'Đặt mục tiêu mới, bứt phá điểm số đầu năm', colors: ['#b91c1c', '#f59e0b', '#fde047'], exclusiveItemName: 'Khung Kim Long Khởi Nguyên' },
  { month: 2, name: 'Xuân Hoa Anh Đào', subtitle: 'Nhẹ nhàng bền bỉ trên hành trình tri thức', colors: ['#ec4899', '#f472b6', '#fda4af'], exclusiveItemName: 'Vệt Con Trỏ Cánh Đào Xuân' },
  { month: 3, name: 'Bão Tố Thanh Xuân', subtitle: 'Tăng tốc luyện đề giữa kỳ không khoan nhượng', colors: ['#0284c7', '#38bdf8', '#22d3ee'], exclusiveItemName: 'Hào Quang Sấm Xanh Thanh Xuân' },
  { month: 4, name: 'Bầu Trời Pha Lê', subtitle: 'Tư duy trong suốt, giải gọn mọi câu vận dụng cao', colors: ['#6366f1', '#38bdf8', '#a5b4fc'], exclusiveItemName: 'Danh Hiệu Kiến Trúc Sư Pha Lê' },
  { month: 5, name: 'Rực Lửa Phượng Hồng', subtitle: 'Bứt tốc về đích học kỳ và chinh phục điểm 10', colors: ['#ea580c', '#f97316', '#facc15'], exclusiveItemName: 'Khung Phượng Hoàng Mùa Hạ' },
  { month: 6, name: 'Vượt Vũ Môn Thi Cử', subtitle: 'Bản lĩnh thép trước mọi kỳ thi tuyển sinh', colors: ['#4f46e5', '#7c3aed', '#f59e0b'], exclusiveItemName: 'Huy Hiệu Thủ Khoa Vượt Vũ Môn' },
  { month: 7, name: 'Đại Dương Lam Ngọc', subtitle: 'Học hè thông minh, tích lũy nền tảng vượt trội', colors: ['#0f766e', '#14b8a6', '#38bdf8'], exclusiveItemName: 'Nền Đại Dương Ánh San Hô' },
  { month: 8, name: 'Tinh Tú Ngân Hà', subtitle: 'Khám phá giới hạn mới trước thềm năm học', colors: ['#312e81', '#6366f1', '#c084fc'], exclusiveItemName: 'Vệt Con Trỏ Sao Băng Tháng 8' },
  { month: 9, name: 'Khai Trường Rạng Rỡ', subtitle: 'Khởi đầu năm học mới đầy nhiệt huyết', colors: ['#059669', '#10b981', '#fbbf24'], exclusiveItemName: 'Khung Tựu Trường Tinh Hoa' },
  { month: 10, name: 'Rừng Thu Hoàng Hôn', subtitle: 'Tập trung sâu cùng chuỗi ngày học bất bại', colors: ['#c2410c', '#f59e0b', '#fb7185'], exclusiveItemName: 'Phòng Thi Lá Thu Vàng' },
  { month: 11, name: 'Tri Ân Học Thuật', subtitle: 'Lan tỏa tri thức và gặt hái thành tích lớp học', colors: ['#7c2d12', '#d97706', '#38bdf8'], exclusiveItemName: 'Danh Hiệu Sứ Giả Tri Thức' },
  { month: 12, name: 'Cực Quang Mùa Đông', subtitle: 'Khép lại năm rực rỡ với kho báu băng tinh', colors: ['#1d4ed8', '#38bdf8', '#e879f9'], exclusiveItemName: 'Khung Cực Quang Băng Tinh SSS' },
];

export function resolveMonthlyPassTheme(monthKey?: string | null): MonthlyPassThemeSpec {
  const match = (monthKey || '').match(/(\d{4})-(\d{1,2})/);
  const monthNum = match ? Number(match[2]) : new Date().getMonth() + 1;
  return V7_MONTHLY_PASS_THEMES[(Math.max(1, Math.min(12, monthNum)) - 1)] ?? V7_MONTHLY_PASS_THEMES[0];
}

// =========================================================================
// 5. Expanded v7 Catalog Generator (+50 unique items per major group = 400 items)
//    Synchronized with backend catalog_v7_data.rs — lean Shop vs complete Compendium!
// =========================================================================

interface SeriesThemeDef {
  slug: string;
  viName: string;
  colors: [string, string, string];
  rarity: Rarity;
  source: AcquisitionSourceId;
  tradeable: boolean;
  priceMlc: number;
  priceMld: number;
}

const V7_SERIES_THEMES: readonly SeriesThemeDef[] = [
  { slug: 'aurora_sovereign', viName: 'Cực Quang Đế Vương', colors: ['#06B6D4', '#8B5CF6', '#FACC15'], rarity: 'supreme', source: 'bundle', tradeable: true, priceMlc: 3600, priceMld: 42 },
  { slug: 'solar_phoenix', viName: 'Phượng Hoàng Thái Dương', colors: ['#F97316', '#EF4444', '#FDE047'], rarity: 'mythic', source: 'gacha', tradeable: true, priceMlc: 0, priceMld: 55 },
  { slug: 'lunar_lotus', viName: 'Liên Hoa Nguyệt Ảnh', colors: ['#EC4899', '#A855F7', '#FBCFE8'], rarity: 'legendary', source: 'shop', tradeable: true, priceMlc: 2400, priceMld: 24 },
  { slug: 'obsidian_prism', viName: 'Lăng Kính Hắc Diện', colors: ['#1E293B', '#6366F1', '#38BDF8'], rarity: 'epic', source: 'shop', tradeable: false, priceMlc: 1450, priceMld: 0 },
  { slug: 'emerald_sage', viName: 'Hiền Giả Lục Bảo', colors: ['#059669', '#10B981', '#A7F3D0'], rarity: 'rare', source: 'shop', tradeable: false, priceMlc: 880, priceMld: 0 },
  { slug: 'cyber_pulse', viName: 'Xung Nhịp Tương Lai', colors: ['#06B6D4', '#EC4899', '#3B82F6'], rarity: 'legendary', source: 'shop', tradeable: true, priceMlc: 2600, priceMld: 26 },
  { slug: 'starlight_oracle', viName: 'Tiên Tri Tinh Tú', colors: ['#312E81', '#818CF8', '#22D3EE'], rarity: 'mythic', source: 'chest', tradeable: true, priceMlc: 0, priceMld: 48 },
  { slug: 'frost_monarch', viName: 'Băng Hoàng Tuyết Sương', colors: ['#0EA5E9', '#BAE6FD', '#6366F1'], rarity: 'legendary', source: 'pass', tradeable: true, priceMlc: 0, priceMld: 0 },
  { slug: 'amber_scholar', viName: 'Học Giả Hổ Phách', colors: ['#D97706', '#F59E0B', '#FEF3C7'], rarity: 'rare', source: 'quest', tradeable: false, priceMlc: 0, priceMld: 0 },
  { slug: 'crimson_thunder', viName: 'Lôi Đình Chu Tước', colors: ['#DC2626', '#F97316', '#FACC15'], rarity: 'mythic', source: 'event', tradeable: true, priceMlc: 0, priceMld: 0 },
  { slug: 'jade_dragon', viName: 'Thanh Long Ngọc Bích', colors: ['#0D9488', '#2DD4BF', '#FACC15'], rarity: 'supreme', source: 'limited', tradeable: true, priceMlc: 0, priceMld: 95 },
  { slug: 'sakura_mist', viName: 'Sương Mai Anh Đào', colors: ['#F472B6', '#FDA4AF', '#FFF1F2'], rarity: 'epic', source: 'shop', tradeable: false, priceMlc: 1350, priceMld: 0 },
  { slug: 'velvet_cosmos', viName: 'Nhung Huyền Vũ Trụ', colors: ['#4C1D95', '#7C3AED', '#38BDF8'], rarity: 'legendary', source: 'gacha', tradeable: true, priceMlc: 0, priceMld: 36 },
  { slug: 'golden_laurel', viName: 'Nguyệt Quế Hoàng Kim', colors: ['#B45309', '#F59E0B', '#FDE047'], rarity: 'legendary', source: 'achievement', tradeable: false, priceMlc: 0, priceMld: 0 },
  { slug: 'neon_arcade', viName: 'Ký Ức Phố Neon', colors: ['#A21CAF', '#E879F9', '#22D3EE'], rarity: 'epic', source: 'shop', tradeable: false, priceMlc: 1500, priceMld: 0 },
  { slug: 'bamboo_zen', viName: 'Trúc Xanh Thiền Định', colors: ['#15803D', '#4ADE80', '#D9F99D'], rarity: 'common', source: 'shop', tradeable: false, priceMlc: 480, priceMld: 0 },
  { slug: 'coral_lagoon', viName: 'Vịnh San Hô Ánh Biển', colors: ['#0891B2', '#FB7185', '#38BDF8'], rarity: 'rare', source: 'shop', tradeable: false, priceMlc: 920, priceMld: 0 },
  { slug: 'cobalt_sentinel', viName: 'Vệ Binh Lam Ngọc', colors: ['#1D4ED8', '#60A5FA', '#E0F2FE'], rarity: 'epic', source: 'chest', tradeable: true, priceMlc: 0, priceMld: 18 },
  { slug: 'celestial_harp', viName: 'Thiên Cầm Ngân Hà', colors: ['#7E22CE', '#C084FC', '#FDE047'], rarity: 'mythic', source: 'gacha', tradeable: true, priceMlc: 0, priceMld: 52 },
  { slug: 'ivory_library', viName: 'Thư Viện Ngà Cổ', colors: ['#78350F', '#D97706', '#FEF3C7'], rarity: 'rare', source: 'shop', tradeable: false, priceMlc: 820, priceMld: 0 },
  { slug: 'nova_catalyst', viName: 'Siêu Tân Tinh Bùng Nổ', colors: ['#EA580C', '#EC4899', '#38BDF8'], rarity: 'supreme', source: 'limited', tradeable: true, priceMlc: 0, priceMld: 110 },
  { slug: 'misty_pine', viName: 'Thông Reo Đỉnh Sương', colors: ['#065F46', '#34D399', '#CBD5E1'], rarity: 'common', source: 'shop', tradeable: false, priceMlc: 520, priceMld: 0 },
  { slug: 'violet_eclipse', viName: 'Nhật Thực Tử Đằng', colors: ['#581C87', '#A855F7', '#F43F5E'], rarity: 'legendary', source: 'event', tradeable: true, priceMlc: 0, priceMld: 0 },
  { slug: 'sunlit_orchard', viName: 'Vườn Nắng Ban Mai', colors: ['#CA8A04', '#FACC15', '#86EFAC'], rarity: 'common', source: 'quest', tradeable: false, priceMlc: 0, priceMld: 0 },
  { slug: 'platinum_crown', viName: 'Vương Miện Bạch Kim', colors: ['#475569', '#E2E8F0', '#38BDF8'], rarity: 'mythic', source: 'teacher', tradeable: false, priceMlc: 0, priceMld: 0 },
  { slug: 'abyssal_comet', viName: 'Sao Chổi Thâm Hải', colors: ['#0F172A', '#0284C7', '#22D3EE'], rarity: 'epic', source: 'chest', tradeable: true, priceMlc: 0, priceMld: 20 },
  { slug: 'ruby_vanguard', viName: 'Tiên Phong Hồng Ngọc', colors: ['#9F1239', '#F43F5E', '#FDA4AF'], rarity: 'legendary', source: 'shop', tradeable: true, priceMlc: 2500, priceMld: 25 },
  { slug: 'cloud_artisan', viName: 'Nghệ Nhân Tầng Mây', colors: ['#38BDF8', '#E0F2FE', '#818CF8'], rarity: 'rare', source: 'pass', tradeable: false, priceMlc: 0, priceMld: 0 },
  { slug: 'bronze_compass', viName: 'La Bàn Đồng Cổ', colors: ['#92400E', '#D97706', '#FDE68A'], rarity: 'common', source: 'shop', tradeable: false, priceMlc: 560, priceMld: 0 },
  { slug: 'prism_seraph', viName: 'Thiên Sứ Quang Phổ', colors: ['#FACC15', '#38BDF8', '#EC4899'], rarity: 'supreme', source: 'gacha', tradeable: true, priceMlc: 0, priceMld: 88 },
  { slug: 'indigo_origami', viName: 'Hạc Giấy Chàm Biếc', colors: ['#3730A3', '#6366F1', '#C7D2FE'], rarity: 'rare', source: 'shop', tradeable: false, priceMlc: 790, priceMld: 0 },
  { slug: 'wildfire_spark', viName: 'Đốm Lửa Đồng Thảo', colors: ['#EA580C', '#FB923C', '#FDE047'], rarity: 'epic', source: 'event', tradeable: true, priceMlc: 0, priceMld: 0 },
  { slug: 'mint_breeze', viName: 'Làn Gió Bạc Hà', colors: ['#0D9488', '#5EEAD4', '#CCFBF1'], rarity: 'common', source: 'shop', tradeable: false, priceMlc: 450, priceMld: 0 },
  { slug: 'amethyst_quill', viName: 'Bút Lông Thạch Anh Tím', colors: ['#6B21A8', '#C084FC', '#F3E8FF'], rarity: 'epic', source: 'achievement', tradeable: false, priceMlc: 0, priceMld: 0 },
  { slug: 'glacier_echo', viName: 'Vọng Âm Sông Băng', colors: ['#0369A1', '#7DD3FC', '#F0F9FF'], rarity: 'legendary', source: 'chest', tradeable: true, priceMlc: 0, priceMld: 30 },
  { slug: 'terracotta_dawn', viName: 'Bình Minh Đất Nung', colors: ['#9A3412', '#FB923C', '#FFEDD5'], rarity: 'rare', source: 'shop', tradeable: false, priceMlc: 840, priceMld: 0 },
  { slug: 'quantum_orbit', viName: 'Quỹ Đạo Lượng Tử', colors: ['#0EA5E9', '#6366F1', '#EC4899'], rarity: 'mythic', source: 'shop', tradeable: true, priceMlc: 4200, priceMld: 58 },
  { slug: 'petal_lantern', viName: 'Đèn Lồng Hoa Đăng', colors: ['#E11D48', '#FB7185', '#FDE047'], rarity: 'epic', source: 'pass', tradeable: true, priceMlc: 0, priceMld: 0 },
  { slug: 'silver_astrolabe', viName: 'Thiên Cầu Bạc Cổ', colors: ['#334155', '#94A3B8', '#38BDF8'], rarity: 'legendary', source: 'achievement', tradeable: false, priceMlc: 0, priceMld: 0 },
  { slug: 'opal_horizon', viName: 'Chân Trời Ngọc Mắt Mèo', colors: ['#0891B2', '#A855F7', '#F472B6'], rarity: 'mythic', source: 'limited', tradeable: true, priceMlc: 0, priceMld: 78 },
  { slug: 'citrus_pulse', viName: 'Nhịp Đập Cam Tươi', colors: ['#EA580C', '#FACC15', '#4ADE80'], rarity: 'common', source: 'shop', tradeable: false, priceMlc: 490, priceMld: 0 },
  { slug: 'midnight_velvet', viName: 'Dạ Khúc Nửa Đêm', colors: ['#1E1B4B', '#4338CA', '#818CF8'], rarity: 'rare', source: 'shop', tradeable: false, priceMlc: 960, priceMld: 0 },
  { slug: 'saffron_temple', viName: 'Cổ Tự Nghệ Vàng', colors: ['#B45309', '#F59E0B', '#FCD34D'], rarity: 'epic', source: 'chest', tradeable: true, priceMlc: 0, priceMld: 16 },
  { slug: 'azure_griffin', viName: 'Điểu Sư Thanh Thiên', colors: ['#0284C7', '#2563EB', '#FACC15'], rarity: 'legendary', source: 'gacha', tradeable: true, priceMlc: 0, priceMld: 34 },
  { slug: 'rosewood_sonata', viName: 'Khúc Nhạc Gỗ Hồng', colors: ['#881337', '#E11D48', '#FBCFE8'], rarity: 'epic', source: 'shop', tradeable: false, priceMlc: 1420, priceMld: 0 },
  { slug: 'zenith_halo', viName: 'Vầng Hào Quang Thiên Đỉnh', colors: ['#F59E0B', '#38BDF8', '#C084FC'], rarity: 'supreme', source: 'event', tradeable: true, priceMlc: 0, priceMld: 0 },
  { slug: 'olive_harbor', viName: 'Bến Cảng Ô Liu', colors: ['#3F6212', '#84CC16', '#38BDF8'], rarity: 'common', source: 'quest', tradeable: false, priceMlc: 0, priceMld: 0 },
  { slug: 'topaz_mentor', viName: 'Dẫn Lối Hoàng Ngọc', colors: ['#CA8A04', '#F59E0B', '#E0F2FE'], rarity: 'legendary', source: 'teacher', tradeable: false, priceMlc: 0, priceMld: 0 },
  { slug: 'nebula_voyager', viName: 'Lữ Khách Tinh Vân', colors: ['#4F46E5', '#22D3EE', '#F472B6'], rarity: 'mythic', source: 'pass', tradeable: true, priceMlc: 0, priceMld: 0 },
  { slug: 'crystal_citadel', viName: 'Thành Quách Pha Lê', colors: ['#0EA5E9', '#A855F7', '#F8FAFC'], rarity: 'supreme', source: 'limited', tradeable: true, priceMlc: 0, priceMld: 120 },
];

const V7_GROUP_SPECS: ReadonlyArray<{
  category: V7CatalogItemSpec['category'];
  idPrefix: string;
  viPrefix: string;
  descTemplate: (seriesName: string) => string;
  mlcMultiplier: number;
  mldMultiplier: number;
}> = [
  {
    category: 'avatars',
    idPrefix: 'v7_avatar',
    viPrefix: 'Ảnh Đại Diện',
    descTemplate: (s) => `Chân dung học giả chủ đề ${s} sắc nét, hỗ trợ nâng cấp hào quang 7 bậc.`,
    mlcMultiplier: 1.0,
    mldMultiplier: 1.0,
  },
  {
    category: 'avatar_frames',
    idPrefix: 'v7_frame',
    viPrefix: 'Khung Đại Diện',
    descTemplate: (s) => `Khung viền chuyển động ${s} tỏa sáng trên hồ sơ, phòng chat và bảng xếp hạng.`,
    mlcMultiplier: 1.15,
    mldMultiplier: 1.1,
  },
  {
    category: 'titles',
    idPrefix: 'v7_title',
    viPrefix: 'Danh Hiệu',
    descTemplate: (s) => `Danh xưng ${s} phát sáng bên cạnh tên hiển thị tại mọi khu vực cộng đồng.`,
    mlcMultiplier: 0.95,
    mldMultiplier: 0.9,
  },
  {
    category: 'badges',
    idPrefix: 'v7_badge',
    viPrefix: 'Huy Hiệu',
    descTemplate: (s) => `Huy hiệu danh giá bộ ${s} có thể trưng bày trong tủ thành tích hồ sơ.`,
    mlcMultiplier: 0.85,
    mldMultiplier: 0.8,
  },
  {
    category: 'backgrounds',
    idPrefix: 'v7_bg',
    viPrefix: 'Nền Động',
    descTemplate: (s) => `Không gian nền chuyển động mượt mà lấy cảm hứng từ ${s}.`,
    mlcMultiplier: 1.25,
    mldMultiplier: 1.15,
  },
  {
    category: 'cursor_trails',
    idPrefix: 'v7_cursor',
    viPrefix: 'Vệt Con Trỏ',
    descTemplate: (s) => `Dải hạt mượt 60 khung hình/giây mang sắc màu ${s} theo từng chuyển động chuột.`,
    mlcMultiplier: 1.1,
    mldMultiplier: 1.0,
  },
  {
    category: 'ui_effects',
    idPrefix: 'v7_uifx',
    viPrefix: 'Hiệu Ứng Viền',
    descTemplate: (s) => `Lớp ánh sáng viền thẻ học tập phong cách ${s} nâng tầm trải nghiệm thị giác.`,
    mlcMultiplier: 1.05,
    mldMultiplier: 1.0,
  },
  {
    category: 'exam_theme',
    idPrefix: 'v7_exam',
    viPrefix: 'Phòng Thi',
    descTemplate: (s) => `Giao diện phòng thi chủ đề ${s} giúp giữ nhịp tập trung và cảm hứng làm bài.`,
    mlcMultiplier: 1.2,
    mldMultiplier: 1.05,
  },
];

export const V7_EXPANDED_CATALOG: V7CatalogItemSpec[] = (() => {
  const out: V7CatalogItemSpec[] = [];
  for (const group of V7_GROUP_SPECS) {
    for (const series of V7_SERIES_THEMES) {
      const id = `${group.idPrefix}_${series.slug}`;
      const priceMlc = series.priceMlc > 0 ? Math.round((series.priceMlc * group.mlcMultiplier) / 10) * 10 : 0;
      const priceMld = series.priceMld > 0 ? Math.max(1, Math.round(series.priceMld * group.mldMultiplier)) : 0;
      out.push({
        id,
        name: `${group.viPrefix} ${series.viName}`,
        description: group.descTemplate(series.viName),
        category: group.category,
        rarity: series.rarity,
        price_mlc: priceMlc,
        price_mld: priceMld,
        acquisition_source: series.source,
        tradeable: series.tradeable,
        colors: series.colors,
        series: series.viName,
      });
    }
  }
  return out;
})();

export const V7_EXPANDED_CATALOG_MAP: ReadonlyMap<string, V7CatalogItemSpec> = new Map(
  V7_EXPANDED_CATALOG.map((item) => [item.id, item])
);

/**
 * Only items marked `acquisition_source === 'shop'` are surfaced in the main Shop grid,
 * keeping the Shop lean while all 400+ items remain discoverable in the Item Compendium.
 */
export const V7_LEAN_SHOP_ITEMS: V7CatalogItemSpec[] = V7_EXPANDED_CATALOG.filter(
  (item) => item.acquisition_source === 'shop'
);
