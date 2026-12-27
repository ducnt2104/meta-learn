//! Adaptive Graphics & Frame-Pacing Guard.
//! Evaluates real-time frame delta telemetry alongside hardware cores, memory,
//! reduced-motion preference, and ultra-smooth toggle to recommend an optimal tier (1..=5).

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct AdaptiveFrameGuardResult {
    pub recommended_tier: u8,
    pub hardware_baseline_tier: u8,
    pub mode: &'static str,
    pub should_downgrade: bool,
    pub should_upgrade: bool,
    pub sample_count: usize,
    pub avg_delta_ms: f32,
    pub p95_delta_ms: f32,
    pub estimated_hz: f32,
    pub jank_ratio: f32,
    pub severe_jank_ratio: f32,
    pub particle_budget: u32,
    pub enable_blur: bool,
    pub enable_transitions: bool,
    pub enable_ambient: bool,
    pub reason_vi: String,
}

fn round1(v: f32) -> f32 {
    if v.is_finite() {
        (v * 10.0).round() / 10.0
    } else {
        0.0
    }
}

fn tier_capabilities(tier: u8) -> (&'static str, u32, bool, bool, bool) {
    match tier {
        1 => ("eco", 0, false, false, false),
        2 => ("eco", 0, false, true, false),
        3 => ("balanced", 48, false, true, false),
        4 => ("high", 128, true, true, false),
        _ => ("high", 256, true, true, true),
    }
}

pub fn evaluate_adaptive_fps_guard_impl(
    frame_deltas: &[f32],
    cores: u32,
    memory_gb: f32,
    reduced_motion: bool,
    ultra_smooth: bool,
) -> String {
    let mem = if memory_gb.is_finite() && memory_gb > 0.0 {
        memory_gb
    } else {
        4.0
    };
    let safe_cores = if cores == 0 { 4 } else { cores };

    let hardware_baseline: u8 = if reduced_motion || ultra_smooth {
        1
    } else if safe_cores <= 2 || mem <= 2.0 {
        2
    } else if safe_cores >= 8 && mem >= 8.0 {
        5
    } else if safe_cores >= 6 && mem >= 6.0 {
        4
    } else {
        3
    };

    let mut valid: Vec<f32> = frame_deltas
        .iter()
        .copied()
        .filter(|&d| d.is_finite() && d > 0.5 && d < 1000.0)
        .collect();

    let sample_count = valid.len();
    let (avg_delta_ms, p95_delta_ms, estimated_hz, jank_ratio, severe_jank_ratio) =
        if sample_count == 0 {
            (16.7, 16.7, 60.0, 0.0, 0.0)
        } else {
            let sum: f32 = valid.iter().sum();
            let avg = sum / (sample_count as f32);
            valid.sort_by(|a, b| a.total_cmp(b));
            let p95_idx = (((sample_count as f32) * 0.95).ceil() as usize)
                .saturating_sub(1)
                .min(sample_count - 1);
            let p95 = valid[p95_idx];
            let hz = (1000.0 / avg.max(1.0)).clamp(1.0, 240.0);
            let jank_cnt = valid.iter().filter(|&&d| d > 24.0).count();
            let severe_cnt = valid.iter().filter(|&&d| d > 36.0).count();
            (
                avg,
                p95,
                hz,
                jank_cnt as f32 / sample_count as f32,
                severe_cnt as f32 / sample_count as f32,
            )
        };

    let (recommended_tier, should_downgrade, should_upgrade, reason_vi) = if reduced_motion {
        (
            1,
            false,
            false,
            "Hệ thống đang bật giảm chuyển động — giữ Mức 1 (Siêu nhẹ) êm ái.".to_string(),
        )
    } else if ultra_smooth {
        (
            1,
            false,
            false,
            "Đang bật Chế độ Siêu mượt tập trung — tắt toàn bộ hạt và kính mờ nặng.".to_string(),
        )
    } else if sample_count >= 6 && (severe_jank_ratio >= 0.25 || avg_delta_ms >= 34.0) {
        let down = hardware_baseline.saturating_sub(2).max(1);
        (
            down,
            true,
            false,
            "Phát hiện khung hình chậm rõ rệt — tự động hạ mức đồ họa để giữ thao tác tức thì."
                .to_string(),
        )
    } else if sample_count >= 6 && (jank_ratio >= 0.22 || p95_delta_ms >= 28.0 || avg_delta_ms >= 22.0)
    {
        let down = hardware_baseline.saturating_sub(1).max(2);
        (
            down,
            true,
            false,
            "Nhịp vẽ khung hình dao động — tự động cân bằng lại hiệu ứng để tránh giật lag."
                .to_string(),
        )
    } else if sample_count >= 10 && avg_delta_ms <= 10.5 && p95_delta_ms <= 14.0 && safe_cores >= 6 {
        let up = (hardware_baseline + 1).min(5);
        (
            up,
            false,
            up > hardware_baseline,
            "Thiết bị xử lý rất mượt ở tần số quét cao — sẵn sàng mức đồ họa tối ưu.".to_string(),
        )
    } else {
        (
            hardware_baseline,
            false,
            false,
            format!("Khung hình ổn định — giữ mức đồ họa đề xuất Mức {hardware_baseline}."),
        )
    };

    let (mode, particle_budget, enable_blur, enable_transitions, enable_ambient) =
        tier_capabilities(recommended_tier);

    let res = AdaptiveFrameGuardResult {
        recommended_tier,
        hardware_baseline_tier: hardware_baseline,
        mode,
        should_downgrade,
        should_upgrade,
        sample_count,
        avg_delta_ms: round1(avg_delta_ms),
        p95_delta_ms: round1(p95_delta_ms),
        estimated_hz: round1(estimated_hz),
        jank_ratio: round1(jank_ratio * 100.0) / 100.0,
        severe_jank_ratio: round1(severe_jank_ratio * 100.0) / 100.0,
        particle_budget,
        enable_blur,
        enable_transitions,
        enable_ambient,
        reason_vi,
    };

    serde_json::to_string(&res).unwrap_or_else(|_| "{}".into())
}
