//! Real-Time FFT Frequency Band & Beat Energy Analyzer (`audio_synth/fft_bands.rs`).
//!
//! Splits raw `AnalyserNode` byte frequency bins (`&[u8]`) into 5 normalized floats `[0.0, 1.0]`:
//! `[bass, mid, treble, beat_energy, pulse]`
//! for zero-GC Beat-Reactive backgrounds, avatar halos, and spectrum visualizers.

use std::cell::RefCell;

#[derive(Debug, Clone, Copy)]
struct BeatTrackerState {
    bass_ema: f32,
    pulse: f32,
    cooldown_frames: u8,
}

impl Default for BeatTrackerState {
    fn default() -> Self {
        Self {
            bass_ema: 0.0,
            pulse: 0.0,
            cooldown_frames: 0,
        }
    }
}

thread_local! {
    static BEAT_TRACKER: RefCell<BeatTrackerState> = RefCell::new(BeatTrackerState::default());
}

fn avg_band(bins: &[u8], start: usize, end_inclusive: usize) -> f32 {
    if bins.is_empty() || start > end_inclusive || start >= bins.len() {
        return 0.0;
    }
    let end = end_inclusive.min(bins.len() - 1);
    let mut sum: u32 = 0;
    for &b in &bins[start..=end] {
        sum += b as u32;
    }
    let count = (end - start + 1) as f32;
    (sum as f32) / (count * 255.0)
}

/// Analyzes raw FFT magnitude bins (`0..=255`) into `[bass, mid, treble, beat_energy, pulse]`.
pub fn audio_fft_bands_impl(freq_bins: &[u8]) -> Vec<f32> {
    let n = freq_bins.len();
    if n == 0 {
        return vec![0.0, 0.0, 0.0, 0.0, 0.0];
    }

    // Standard 128-bin (fftSize=256 @ 48kHz) band layout, proportional for other sizes:
    // Bass: ~0..=max(2, n*3/128), Mid: next..=n*18/128, Treble: next..=n*72/128
    let bass_end = ((n * 3) / 128).max(2).min(n - 1);
    let mid_start = (bass_end + 1).min(n - 1);
    let mid_end = ((n * 18) / 128).max(mid_start + 1).min(n - 1);
    let treble_start = (mid_end + 1).min(n - 1);
    let treble_end = ((n * 72) / 128).max(treble_start + 1).min(n - 1);

    let bass = (avg_band(freq_bins, 0, bass_end) * 1.15).clamp(0.0, 1.0);
    let mid = (avg_band(freq_bins, mid_start, mid_end) * 1.25).clamp(0.0, 1.0);
    let treble = (avg_band(freq_bins, treble_start, treble_end) * 1.45).clamp(0.0, 1.0);
    let beat_energy = (bass * 0.62 + mid * 0.28 + treble * 0.10).clamp(0.0, 1.0);

    let pulse = BEAT_TRACKER.with(|cell| {
        let mut st = cell.borrow_mut();
        if st.bass_ema <= 0.0001 {
            st.bass_ema = bass;
        } else {
            st.bass_ema = st.bass_ema * 0.88 + bass * 0.12;
        }

        if st.cooldown_frames > 0 {
            st.cooldown_frames -= 1;
        }

        let is_transient = st.cooldown_frames == 0
            && bass > 0.15
            && bass > (st.bass_ema * 1.18).max(0.18);

        if is_transient {
            st.cooldown_frames = 6;
            st.pulse = st.pulse.max((0.55 + bass * 0.45).clamp(0.0, 1.0));
        } else {
            st.pulse = (st.pulse * 0.86).max(bass * 0.42).clamp(0.0, 1.0);
        }
        st.pulse
    });

    vec![bass, mid, treble, beat_energy, pulse]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fft_bands_splits_bass_mid_treble_and_computes_pulse() {
        let mut bins = vec![0u8; 128];
        bins[0] = 240;
        bins[1] = 230;
        bins[2] = 220;
        bins[3] = 210;
        let out = audio_fft_bands_impl(&bins);
        assert_eq!(out.len(), 5);
        assert!(out[0] > 0.8, "Expected strong bass, got {}", out[0]);
        assert!(out[3] > 0.4, "Expected strong beat_energy, got {}", out[3]);
        assert!(out[4] > 0.35, "Expected positive pulse, got {}", out[4]);
        assert!(out.iter().all(|v| v.is_finite() && *v >= 0.0 && *v <= 1.0));

        let empty = audio_fft_bands_impl(&[]);
        assert_eq!(empty, vec![0.0, 0.0, 0.0, 0.0, 0.0]);
    }
}
