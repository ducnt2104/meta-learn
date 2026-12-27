//! MetaLearn AI v5.0 Curated 16-Track Focus BGM Soundscapes & 8-Pack Lifecycle SFX Catalog.
//!
//! All 16 BGM tracks feature real harmonic chord progression frequencies (Hz),
//! arpeggio scales (Hz), BPM, ambient noise bed mode, and UI accent palettes.
//! All 8 SFX packs support all 15 semantic lifecycle cues + 12 legacy cues.

use serde::Serialize;

pub const V5_SFX_LIFECYCLE_EVENTS: [&str; 15] = [
    "hover",
    "click",
    "tab_switch",
    "purchase_mlc",
    "purchase_mld",
    "upgrade_t2",
    "upgrade_t3",
    "upgrade_t4",
    "answer_select",
    "exam_5min_warning",
    "exam_submit",
    "high_score_top1",
    "achievement_unlock",
    "pomodoro_start",
    "pomodoro_end",
];

#[derive(Debug, Clone, Serialize)]
pub struct V5BgmTrackSpec {
    pub id: String,
    pub name_vi: String,
    pub description_vi: String,
    pub mood_vi: String,
    pub mode: String,
    pub bpm: f32,
    pub root_freq: f32,
    pub chord_progression: [[f32; 4]; 4],
    pub arpeggio_scale: Vec<f32>,
    pub scale_ratios: Vec<f32>,
    pub noise_bed_mode: String,
    pub pad_wave: String,
    pub melody_wave: String,
    pub filter_freq: f32,
    pub accent_colors: [String; 3],
    pub rarity: String,
    pub price_mlc: u32,
    pub price_mld: u32,
    pub style: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct V5SfxPackSpec {
    pub id: String,
    pub name_vi: String,
    pub description_vi: String,
    pub style: String,
    pub wave: String,
    pub sub_wave: String,
    pub base_freq: f32,
    pub harmonic_ratio: f32,
    pub attack_ms: f32,
    pub decay_ms: f32,
    pub filter_freq: f32,
    pub filter_q: f32,
    pub noise_mix: f32,
    pub chord_intervals: Vec<f32>,
    pub click_freq: f32,
    pub coin_freqs: [f32; 3],
    pub accent_colors: [String; 3],
    pub rarity: String,
    pub price_mlc: u32,
    pub price_mld: u32,
}

/// 16 distinct curated Focus BGM soundscapes with real harmonic chord progressions & scales.
pub fn v5_bgm_tracks() -> Vec<V5BgmTrackSpec> {
    vec![
        V5BgmTrackSpec {
            id: "bgm_lofi_midnight".into(),
            name_vi: "Lo-fi Đêm Khuya".into(),
            description_vi: "Hợp âm jazz lo-fi ấm áp giúp tập trung sâu suốt buổi tự học đêm khuya.".into(),
            mood_vi: "Êm dịu • Tập trung đêm".into(),
            mode: "lofi".into(),
            bpm: 72.0,
            root_freq: 220.0, // A3 minor 7 palette
            chord_progression: [
                [220.00, 261.63, 329.63, 392.00], // Am7
                [174.61, 220.00, 261.63, 329.63], // Fmaj7
                [196.00, 246.94, 293.66, 349.23], // G7
                [164.81, 196.00, 246.94, 293.66], // Em7
            ],
            arpeggio_scale: vec![220.00, 261.63, 293.66, 329.63, 392.00, 440.00],
            scale_ratios: vec![1.0, 1.189, 1.335, 1.498, 1.782],
            noise_bed_mode: "pink".into(),
            pad_wave: "triangle".into(),
            melody_wave: "sine".into(),
            filter_freq: 560.0,
            accent_colors: ["#1E1B4B".into(), "#8B5CF6".into(), "#38BDF8".into()],
            rarity: "common".into(),
            price_mlc: 0,
            price_mld: 0,
            style: "retro".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_piano_rain".into(),
            name_vi: "Piano Mưa Rơi".into(),
            description_vi: "Giai điệu dương cầm mộc hòa tiếng mưa rơi nhẹ ngoài hiên cho giờ đọc và giải bài.".into(),
            mood_vi: "Lắng đọng • Mưa rơi".into(),
            mode: "piano".into(),
            bpm: 64.0,
            root_freq: 261.63, // C4 major
            chord_progression: [
                [261.63, 329.63, 392.00, 493.88], // Cmaj7
                [220.00, 261.63, 329.63, 392.00], // Am7
                [174.61, 220.00, 261.63, 329.63], // Fmaj7
                [196.00, 246.94, 293.66, 392.00], // G6
            ],
            arpeggio_scale: vec![261.63, 293.66, 329.63, 392.00, 440.00, 523.25],
            scale_ratios: vec![1.0, 1.122, 1.26, 1.498, 1.682],
            noise_bed_mode: "rain".into(),
            pad_wave: "triangle".into(),
            melody_wave: "sine".into(),
            filter_freq: 1080.0,
            accent_colors: ["#0C4A6E".into(), "#38BDF8".into(), "#BAE6FD".into()],
            rarity: "common".into(),
            price_mlc: 120,
            price_mld: 0,
            style: "ocean".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_classic_library".into(),
            name_vi: "Thư Viện Cổ Điển".into(),
            description_vi: "Hòa âm thính phòng trang nhã gợi không khí thư viện cổ kính yên tĩnh.".into(),
            mood_vi: "Học thuật • Điềm tĩnh".into(),
            mode: "piano".into(),
            bpm: 66.0,
            root_freq: 293.66, // D4
            chord_progression: [
                [293.66, 369.99, 440.00, 554.37], // Dmaj7
                [246.94, 293.66, 369.99, 440.00], // Bm7
                [196.00, 246.94, 293.66, 369.99], // Gmaj7
                [220.00, 277.18, 329.63, 440.00], // A
            ],
            arpeggio_scale: vec![293.66, 329.63, 369.99, 440.00, 493.88, 587.33],
            scale_ratios: vec![1.0, 1.122, 1.26, 1.498, 1.682],
            noise_bed_mode: "brown".into(),
            pad_wave: "triangle".into(),
            melody_wave: "triangle".into(),
            filter_freq: 920.0,
            accent_colors: ["#291D14".into(), "#B45309".into(), "#FDE68A".into()],
            rarity: "common".into(),
            price_mlc: 160,
            price_mld: 0,
            style: "classic".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_nebula_space".into(),
            name_vi: "Không Gian Tinh Vân".into(),
            description_vi: "Tầng âm vũ trụ sâu lắng cùng vang vọng tinh vân giúp mở rộng tư duy sáng tạo.".into(),
            mood_vi: "Vũ trụ • Sâu lắng".into(),
            mode: "deep_space".into(),
            bpm: 52.0,
            root_freq: 146.83, // D3
            chord_progression: [
                [146.83, 220.00, 293.66, 329.63], // Dsus2
                [130.81, 196.00, 246.94, 293.66], // Cmaj9
                [116.54, 174.61, 220.00, 261.63], // Bbmaj9
                [130.81, 196.00, 261.63, 329.63], // Cadd9
            ],
            arpeggio_scale: vec![293.66, 329.63, 392.00, 440.00, 523.25, 587.33],
            scale_ratios: vec![1.0, 1.122, 1.335, 1.498, 1.782],
            noise_bed_mode: "space_drone".into(),
            pad_wave: "sine".into(),
            melody_wave: "sine".into(),
            filter_freq: 740.0,
            accent_colors: ["#0A0618".into(), "#7C3AED".into(), "#22D3EE".into()],
            rarity: "epic".into(),
            price_mlc: 980,
            price_mld: 0,
            style: "galaxy".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_synthwave_focus".into(),
            name_vi: "Synthwave Tập Trung".into(),
            description_vi: "Nhịp điệu analog mượt mà, giàu động lực cho các phiên giải toán và lập trình.".into(),
            mood_vi: "Năng lượng • Bứt phá".into(),
            mode: "synthwave".into(),
            bpm: 88.0,
            root_freq: 196.0, // G3 minor
            chord_progression: [
                [196.00, 233.08, 293.66, 349.23], // Gm7
                [155.56, 196.00, 233.08, 293.66], // Ebmaj7
                [174.61, 220.00, 261.63, 349.23], // F
                [146.83, 174.61, 220.00, 261.63], // Dm7
            ],
            arpeggio_scale: vec![196.00, 233.08, 261.63, 293.66, 349.23, 392.00],
            scale_ratios: vec![1.0, 1.189, 1.335, 1.498, 1.782],
            noise_bed_mode: "pink".into(),
            pad_wave: "sawtooth".into(),
            melody_wave: "triangle".into(),
            filter_freq: 860.0,
            accent_colors: ["#140B29".into(), "#EC4899".into(), "#06B6D4".into()],
            rarity: "rare".into(),
            price_mlc: 480,
            price_mld: 0,
            style: "cyberpunk".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_tropical_rainforest".into(),
            name_vi: "Rừng Mưa Nhiệt Đới".into(),
            description_vi: "Gió tán rừng đại ngàn hòa tiếng mưa nhiệt đới tạo không gian trong lành, dịu mắt.".into(),
            mood_vi: "Thiên nhiên • Thư thái".into(),
            mode: "forest".into(),
            bpm: 56.0,
            root_freq: 196.0,
            chord_progression: [
                [196.00, 246.94, 293.66, 369.99], // Gmaj7
                [164.81, 196.00, 246.94, 293.66], // Em7
                [130.81, 164.81, 196.00, 246.94], // Cmaj7
                [146.83, 196.00, 220.00, 293.66], // Dsus4
            ],
            arpeggio_scale: vec![261.63, 293.66, 329.63, 392.00, 440.00],
            scale_ratios: vec![1.0, 1.122, 1.26, 1.498, 1.682],
            noise_bed_mode: "forest".into(),
            pad_wave: "sine".into(),
            melody_wave: "sine".into(),
            filter_freq: 480.0,
            accent_colors: ["#052E16".into(), "#10B981".into(), "#A3E635".into()],
            rarity: "common".into(),
            price_mlc: 150,
            price_mld: 0,
            style: "nature".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_warm_cafe".into(),
            name_vi: "Quán Cà Phê Ấm Áp".into(),
            description_vi: "Không khí ấm cúng với âm nền nhẹ nhàng và hợp âm acoustic thư giãn.".into(),
            mood_vi: "Ấm áp • Thoải mái".into(),
            mode: "cafe".into(),
            bpm: 76.0,
            root_freq: 246.94, // B3 / Gmaj7 warmth
            chord_progression: [
                [261.63, 329.63, 392.00, 440.00], // C6
                [220.00, 261.63, 329.63, 392.00], // Am7
                [293.66, 349.23, 440.00, 523.25], // Dm7
                [196.00, 246.94, 329.63, 349.23], // G13
            ],
            arpeggio_scale: vec![246.94, 293.66, 329.63, 392.00, 440.00],
            scale_ratios: vec![1.0, 1.189, 1.335, 1.587, 1.782],
            noise_bed_mode: "cafe".into(),
            pad_wave: "triangle".into(),
            melody_wave: "triangle".into(),
            filter_freq: 680.0,
            accent_colors: ["#451A03".into(), "#D97706".into(), "#FDE68A".into()],
            rarity: "common".into(),
            price_mlc: 180,
            price_mld: 0,
            style: "classic".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_sunrise_ocean".into(),
            name_vi: "Sóng Biển Bình Minh".into(),
            description_vi: "Sóng biển rì rào bình minh hòa hợp âm nhẹ giúp giải tỏa căng thẳng mùa thi.".into(),
            mood_vi: "Biển khơi • Sảng khoái".into(),
            mode: "ocean".into(),
            bpm: 54.0,
            root_freq: 174.61, // F3
            chord_progression: [
                [174.61, 220.00, 261.63, 329.63], // Fmaj7
                [196.00, 246.94, 293.66, 392.00], // G6
                [164.81, 196.00, 246.94, 329.63], // Em7
                [220.00, 261.63, 329.63, 392.00], // Am7
            ],
            arpeggio_scale: vec![174.61, 196.00, 220.00, 261.63, 293.66, 349.23],
            scale_ratios: vec![1.0, 1.122, 1.26, 1.498, 1.682],
            noise_bed_mode: "ocean".into(),
            pad_wave: "sine".into(),
            melody_wave: "sine".into(),
            filter_freq: 620.0,
            accent_colors: ["#0C4A6E".into(), "#0EA5E9".into(), "#FDE68A".into()],
            rarity: "common".into(),
            price_mlc: 200,
            price_mld: 0,
            style: "ocean".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_exam_epic_pulse".into(),
            name_vi: "Nhịp Tim Phòng Thi".into(),
            description_vi: "Nhịp nền đều đặn vững vàng giữ sự tỉnh táo và tốc độ ổn định suốt bài thi bấm giờ.".into(),
            mood_vi: "Quyết tâm • Bấm giờ".into(),
            mode: "synthwave".into(),
            bpm: 92.0,
            root_freq: 220.0,
            chord_progression: [
                [220.00, 261.63, 329.63, 440.00], // Am
                [174.61, 220.00, 261.63, 349.23], // F
                [130.81, 196.00, 261.63, 329.63], // C
                [196.00, 246.94, 293.66, 392.00], // G
            ],
            arpeggio_scale: vec![220.00, 246.94, 261.63, 329.63, 392.00, 440.00],
            scale_ratios: vec![1.0, 1.122, 1.189, 1.498, 1.782],
            noise_bed_mode: "brown".into(),
            pad_wave: "triangle".into(),
            melody_wave: "triangle".into(),
            filter_freq: 980.0,
            accent_colors: ["#1E1B4B".into(), "#F59E0B".into(), "#EF4444".into()],
            rarity: "rare".into(),
            price_mlc: 520,
            price_mld: 0,
            style: "fire".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_alpha_theta_zen".into(),
            name_vi: "Thiền Sóng Alpha & Theta".into(),
            description_vi: "Âm nền sóng thư giãn hài hòa hỗ trợ ghi nhớ sâu và ổn định nhịp thở.".into(),
            mood_vi: "Thiền định • Ghi nhớ sâu".into(),
            mode: "zen_chime".into(),
            bpm: 50.0,
            root_freq: 216.0,
            chord_progression: [
                [216.00, 270.00, 324.00, 432.00],
                [192.00, 240.00, 288.00, 384.00],
                [162.00, 216.00, 270.00, 324.00],
                [180.00, 240.00, 324.00, 432.00],
            ],
            arpeggio_scale: vec![216.0, 243.0, 270.0, 324.0, 364.5, 432.0],
            scale_ratios: vec![1.0, 1.125, 1.25, 1.5, 1.6875],
            noise_bed_mode: "binaural_alpha".into(),
            pad_wave: "sine".into(),
            melody_wave: "sine".into(),
            filter_freq: 720.0,
            accent_colors: ["#042F2E".into(), "#14B8A6".into(), "#67E8F9".into()],
            rarity: "epic".into(),
            price_mlc: 1050,
            price_mld: 0,
            style: "minimal".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_winter_fireplace".into(),
            name_vi: "Lò Sưởi Mùa Đông".into(),
            description_vi: "Tiếng củi tí tách ấm áp bên lò sưởi mùa đông kết hợp giai điệu dịu nhẹ.".into(),
            mood_vi: "Ấm cúng • Tĩnh lặng".into(),
            mode: "cafe".into(),
            bpm: 60.0,
            root_freq: 233.08, // Bb3
            chord_progression: [
                [233.08, 293.66, 349.23, 440.00], // Bbmaj7
                [196.00, 233.08, 293.66, 349.23], // Gm7
                [155.56, 196.00, 233.08, 293.66], // Ebmaj7
                [174.61, 220.00, 261.63, 349.23], // F6
            ],
            arpeggio_scale: vec![233.08, 261.63, 293.66, 349.23, 392.00, 466.16],
            scale_ratios: vec![1.0, 1.122, 1.26, 1.498, 1.682],
            noise_bed_mode: "fireplace".into(),
            pad_wave: "triangle".into(),
            melody_wave: "sine".into(),
            filter_freq: 640.0,
            accent_colors: ["#450A0A".into(), "#EA580C".into(), "#FDE047".into()],
            rarity: "rare".into(),
            price_mlc: 450,
            price_mld: 0,
            style: "fire".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_victory_aura".into(),
            name_vi: "Hào Quang Chiến Thắng".into(),
            description_vi: "Hòa âm tươi sáng đầy cảm hứng chinh phục đỉnh cao điểm số và bảng xếp hạng.".into(),
            mood_vi: "Hào hứng • Chinh phục".into(),
            mode: "cosmic_symphony".into(),
            bpm: 84.0,
            root_freq: 293.66, // D major heroic
            chord_progression: [
                [293.66, 369.99, 440.00, 587.33], // D
                [220.00, 277.18, 329.63, 440.00], // A
                [246.94, 293.66, 369.99, 493.88], // Bm
                [196.00, 246.94, 293.66, 392.00], // G
            ],
            arpeggio_scale: vec![293.66, 329.63, 369.99, 440.00, 554.37, 587.33],
            scale_ratios: vec![1.0, 1.122, 1.26, 1.498, 1.888],
            noise_bed_mode: "pink".into(),
            pad_wave: "triangle".into(),
            melody_wave: "sine".into(),
            filter_freq: 1320.0,
            accent_colors: ["#78350F".into(), "#F59E0B".into(), "#FEF08A".into()],
            rarity: "legendary".into(),
            price_mlc: 1850,
            price_mld: 3,
            style: "classic".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_cyber_pulse".into(),
            name_vi: "Mạch Xung Tương Lai".into(),
            description_vi: "Âm sắc điện tử sắc nét tạo cảm giác bùng nổ tư duy thuật toán và logic.".into(),
            mood_vi: "Công nghệ • Sắc nét".into(),
            mode: "synthwave".into(),
            bpm: 96.0,
            root_freq: 246.94, // B minor
            chord_progression: [
                [246.94, 293.66, 369.99, 440.00], // Bm7
                [196.00, 246.94, 293.66, 369.99], // Gmaj7
                [293.66, 369.99, 440.00, 554.37], // Dmaj7
                [220.00, 277.18, 329.63, 440.00], // A
            ],
            arpeggio_scale: vec![246.94, 293.66, 329.63, 369.99, 440.00, 493.88],
            scale_ratios: vec![1.0, 1.189, 1.335, 1.498, 1.782],
            noise_bed_mode: "space_drone".into(),
            pad_wave: "sawtooth".into(),
            melody_wave: "triangle".into(),
            filter_freq: 1120.0,
            accent_colors: ["#090D1F".into(), "#00F5D4".into(), "#EC4899".into()],
            rarity: "epic".into(),
            price_mlc: 1200,
            price_mld: 1,
            style: "cyberpunk".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_bamboo_flute".into(),
            name_vi: "Sáo Trúc Thanh Tịnh".into(),
            description_vi: "Âm hưởng ngũ cung sáo trúc thanh thoát giúp tâm trí nhẹ nhõm khi ôn văn sử địa.".into(),
            mood_vi: "Thanh tịnh • Phương Đông".into(),
            mode: "dan_tranh".into(),
            bpm: 60.0,
            root_freq: 293.66, // D pentatonic
            chord_progression: [
                [293.66, 329.63, 440.00, 587.33],
                [246.94, 293.66, 392.00, 493.88],
                [220.00, 293.66, 329.63, 440.00],
                [196.00, 246.94, 293.66, 392.00],
            ],
            arpeggio_scale: vec![293.66, 329.63, 392.00, 440.00, 493.88, 587.33],
            scale_ratios: vec![1.0, 1.122, 1.335, 1.498, 1.682],
            noise_bed_mode: "forest".into(),
            pad_wave: "sine".into(),
            melody_wave: "sine".into(),
            filter_freq: 1240.0,
            accent_colors: ["#064E3B".into(), "#34D399".into(), "#FEF08A".into()],
            rarity: "rare".into(),
            price_mlc: 540,
            price_mld: 0,
            style: "nature".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_crystal_chimes".into(),
            name_vi: "Chuông Pha Lê Tinh Khiết".into(),
            description_vi: "Âm chuông pha lê trong vắt kết hợp sóng thư giãn giúp đầu óc sáng rõ tức thì.".into(),
            mood_vi: "Trong trẻo • Sáng suốt".into(),
            mode: "zen_chime".into(),
            bpm: 58.0,
            root_freq: 329.63, // E4
            chord_progression: [
                [329.63, 415.30, 493.88, 622.25], // Emaj7
                [277.18, 329.63, 415.30, 493.88], // C#m7
                [220.00, 277.18, 329.63, 415.30], // Amaj7
                [246.94, 311.13, 369.99, 493.88], // B
            ],
            arpeggio_scale: vec![329.63, 369.99, 415.30, 493.88, 554.37, 659.25],
            scale_ratios: vec![1.0, 1.122, 1.26, 1.498, 1.682],
            noise_bed_mode: "binaural_theta".into(),
            pad_wave: "sine".into(),
            melody_wave: "sine".into(),
            filter_freq: 1480.0,
            accent_colors: ["#164E63".into(), "#67E8F9".into(), "#C084FC".into()],
            rarity: "legendary".into(),
            price_mlc: 2100,
            price_mld: 4,
            style: "crystal".into(),
        },
        V5BgmTrackSpec {
            id: "bgm_stellar_ambient".into(),
            name_vi: "Du Hành Ngân Hà".into(),
            description_vi: "Bản giao hưởng không gian rộng mở dành riêng cho những phiên tự học đột phá đỉnh cao.".into(),
            mood_vi: "Huyền thoại • Đa tầng".into(),
            mode: "cosmic_symphony".into(),
            bpm: 62.0,
            root_freq: 261.63, // C4 lydian
            chord_progression: [
                [261.63, 329.63, 392.00, 493.88], // Cmaj7
                [293.66, 369.99, 440.00, 523.25], // D/C lydian color
                [220.00, 261.63, 329.63, 493.88], // Am9
                [196.00, 246.94, 369.99, 392.00], // Gmaj7
            ],
            arpeggio_scale: vec![261.63, 293.66, 329.63, 369.99, 392.00, 493.88, 523.25],
            scale_ratios: vec![1.0, 1.122, 1.26, 1.414, 1.498, 1.888],
            noise_bed_mode: "space_drone".into(),
            pad_wave: "triangle".into(),
            melody_wave: "sine".into(),
            filter_freq: 1380.0,
            accent_colors: ["#1E1B4B".into(), "#EC4899".into(), "#38BDF8".into()],
            rarity: "mythic".into(),
            price_mlc: 3200,
            price_mld: 6,
            style: "galaxy".into(),
        },
    ]
}

/// 8 curated v5 SFX packs supporting all 15 lifecycle cues + legacy cues.
pub fn v5_sfx_packs() -> Vec<V5SfxPackSpec> {
    vec![
        V5SfxPackSpec {
            id: "sfx_classic_soft".into(),
            name_vi: "Cổ Điển Êm Ái".into(),
            description_vi: "Âm phản hồi gọn nhẹ, êm tai, thân thiện khi luyện tập nhiều giờ liên tục.".into(),
            style: "classic".into(),
            wave: "sine".into(),
            sub_wave: "triangle".into(),
            base_freq: 440.0,
            harmonic_ratio: 1.5,
            attack_ms: 4.0,
            decay_ms: 75.0,
            filter_freq: 2800.0,
            filter_q: 1.2,
            noise_mix: 0.05,
            chord_intervals: vec![1.0, 1.25, 1.5],
            click_freq: 560.0,
            coin_freqs: [659.25, 880.0, 1174.66],
            accent_colors: ["#1E3A8A".into(), "#3B82F6".into(), "#BAE6FD".into()],
            rarity: "common".into(),
            price_mlc: 0,
            price_mld: 0,
        },
        V5SfxPackSpec {
            id: "sfx_crystal_chime".into(),
            name_vi: "Chuông Pha Lê".into(),
            description_vi: "Tiếng pha lê trong vắt ngân vang tinh khiết mỗi lần nhấn chọn và nhận thưởng.".into(),
            style: "crystal".into(),
            wave: "sine".into(),
            sub_wave: "sine".into(),
            base_freq: 587.33,
            harmonic_ratio: 2.0,
            attack_ms: 2.0,
            decay_ms: 145.0,
            filter_freq: 5200.0,
            filter_q: 2.2,
            noise_mix: 0.03,
            chord_intervals: vec![1.0, 1.25, 1.5, 2.0],
            click_freq: 880.0,
            coin_freqs: [880.0, 1174.66, 1567.98],
            accent_colors: ["#164E63".into(), "#67E8F9".into(), "#C084FC".into()],
            rarity: "rare".into(),
            price_mlc: 420,
            price_mld: 0,
        },
        V5SfxPackSpec {
            id: "sfx_cyber_click".into(),
            name_vi: "Nhịp Xung Tương Lai".into(),
            description_vi: "Phản hồi điện quang sắc lẹm phong cách bảng điều khiển tương lai.".into(),
            style: "scifi".into(),
            wave: "triangle".into(),
            sub_wave: "sawtooth".into(),
            base_freq: 493.88,
            harmonic_ratio: 1.5,
            attack_ms: 1.5,
            decay_ms: 68.0,
            filter_freq: 4200.0,
            filter_q: 2.8,
            noise_mix: 0.12,
            chord_intervals: vec![1.0, 1.2, 1.5, 1.8],
            click_freq: 740.0,
            coin_freqs: [740.0, 987.77, 1479.98],
            accent_colors: ["#090D1F".into(), "#EC4899".into(), "#00F5D4".into()],
            rarity: "rare".into(),
            price_mlc: 520,
            price_mld: 0,
        },
        V5SfxPackSpec {
            id: "sfx_piano_touch".into(),
            name_vi: "Phím Dương Cầm".into(),
            description_vi: "Âm sắc phím dương cầm mộc ấm áp, du dương theo từng thao tác chuyển câu.".into(),
            style: "piano".into(),
            wave: "triangle".into(),
            sub_wave: "sine".into(),
            base_freq: 392.0,
            harmonic_ratio: 2.0,
            attack_ms: 3.0,
            decay_ms: 165.0,
            filter_freq: 3100.0,
            filter_q: 1.1,
            noise_mix: 0.04,
            chord_intervals: vec![1.0, 1.25, 1.5, 1.875],
            click_freq: 523.25,
            coin_freqs: [523.25, 659.25, 1046.5],
            accent_colors: ["#291D14".into(), "#D97706".into(), "#FEF3C7".into()],
            rarity: "epic".into(),
            price_mlc: 920,
            price_mld: 0,
        },
        V5SfxPackSpec {
            id: "sfx_wooden_zen".into(),
            name_vi: "Gỗ Thiền Tĩnh Lặng".into(),
            description_vi: "Tiếng gõ gỗ mộc thanh tao giúp giữ tâm thế bình tĩnh tuyệt đối trong phòng thi.".into(),
            style: "percussion".into(),
            wave: "sine".into(),
            sub_wave: "triangle".into(),
            base_freq: 349.23,
            harmonic_ratio: 1.333,
            attack_ms: 1.5,
            decay_ms: 58.0,
            filter_freq: 1950.0,
            filter_q: 2.4,
            noise_mix: 0.16,
            chord_intervals: vec![1.0, 1.125, 1.5],
            click_freq: 466.16,
            coin_freqs: [587.33, 783.99, 1046.5],
            accent_colors: ["#064E3B".into(), "#10B981".into(), "#D97706".into()],
            rarity: "epic".into(),
            price_mlc: 1080,
            price_mld: 0,
        },
        V5SfxPackSpec {
            id: "sfx_cosmic_spark".into(),
            name_vi: "Tia Sáng Vũ Trụ".into(),
            description_vi: "Âm ngân tinh vân lấp lánh hòa quyện hòa âm không gian đầy cảm hứng.".into(),
            style: "cosmic".into(),
            wave: "sine".into(),
            sub_wave: "triangle".into(),
            base_freq: 523.25,
            harmonic_ratio: 1.5,
            attack_ms: 3.5,
            decay_ms: 155.0,
            filter_freq: 4800.0,
            filter_q: 1.9,
            noise_mix: 0.08,
            chord_intervals: vec![1.0, 1.25, 1.5, 2.0],
            click_freq: 698.46,
            coin_freqs: [783.99, 1046.5, 1567.98],
            accent_colors: ["#312E81".into(), "#7C3AED".into(), "#22D3EE".into()],
            rarity: "legendary".into(),
            price_mlc: 1750,
            price_mld: 3,
        },
        V5SfxPackSpec {
            id: "sfx_royal_fanfare".into(),
            name_vi: "Khải Hoàn Hoàng Gia".into(),
            description_vi: "Âm kèn đồng và hòa âm vàng kim vang dội vinh danh mọi cột mốc thành tích.".into(),
            style: "royal".into(),
            wave: "triangle".into(),
            sub_wave: "sawtooth".into(),
            base_freq: 440.0,
            harmonic_ratio: 1.5,
            attack_ms: 4.5,
            decay_ms: 185.0,
            filter_freq: 3800.0,
            filter_q: 1.6,
            noise_mix: 0.06,
            chord_intervals: vec![1.0, 1.25, 1.5, 2.0],
            click_freq: 587.33,
            coin_freqs: [659.25, 880.0, 1318.51],
            accent_colors: ["#78350F".into(), "#F59E0B".into(), "#FEF08A".into()],
            rarity: "legendary".into(),
            price_mlc: 2150,
            price_mld: 4,
        },
        V5SfxPackSpec {
            id: "sfx_vip_diamond".into(),
            name_vi: "Kim Cương VIP Độc Bản".into(),
            description_vi: "Hòa âm pha lê kim cương đa tầng cao cấp nhất dành cho học giả VIP Pro.".into(),
            style: "crystal".into(),
            wave: "sine".into(),
            sub_wave: "triangle".into(),
            base_freq: 659.25,
            harmonic_ratio: 2.0,
            attack_ms: 2.0,
            decay_ms: 195.0,
            filter_freq: 6400.0,
            filter_q: 2.1,
            noise_mix: 0.05,
            chord_intervals: vec![1.0, 1.25, 1.5, 1.875, 2.0],
            click_freq: 987.77,
            coin_freqs: [987.77, 1318.51, 1975.53],
            accent_colors: ["#0F172A".into(), "#38BDF8".into(), "#FDE047".into()],
            rarity: "mythic".into(),
            price_mlc: 3100,
            price_mld: 6,
        },
    ]
}
