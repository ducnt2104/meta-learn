//! MetaLearn AI v4 Unified 1,101-Item Shop Catalog & Sub-0.5ms Filter Engine.

pub mod catalog_core;
pub mod catalog_exam;
pub mod catalog_phase2;
pub mod catalog_v3;
pub mod index_engine;
pub mod schema;

pub use index_engine::{
    shop_compute_pet_buffs_json_impl, shop_export_full_bundles_json_impl,
    shop_filter_indices_u32_impl, shop_get_catalog_summary_json_impl,
    shop_validate_action_json_impl, shop_weekly_rotation_json_impl, with_shop_index,
};
