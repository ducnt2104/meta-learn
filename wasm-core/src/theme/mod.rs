//! MetaLearn AI v4 Theme Compiler, 512-Slot Particle Ring-Buffer, and Adaptive Frame Guard.

pub mod compiler;
pub mod fps_guard;
pub mod particles;

pub use compiler::compile_exam_theme_tokens_impl;
pub use fps_guard::evaluate_adaptive_fps_guard_impl;
pub use particles::{particles_clear_impl, particles_spawn_burst_impl, particles_step_f32_impl};
