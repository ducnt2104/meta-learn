//! MetaLearn AI v5.0 Unified 4-Section Shop Catalog, Evolution Engine & Sub-0.5ms Filter Engine.

pub mod catalog_core;
pub mod catalog_exam;
pub mod catalog_phase2;
pub mod catalog_v3;
pub mod index_engine;
pub mod schema;
pub mod upgrade;
pub mod v7_calc;

pub use index_engine::{
    resolve_shop_section, shop_compute_pet_buffs_json_impl, shop_export_full_bundles_json_impl,
    shop_filter_indices_u32_impl, shop_get_catalog_summary_json_impl, shop_v5_sections_json_impl,
    shop_validate_action_json_impl, shop_weekly_rotation_json_impl, with_shop_index,
};
pub use upgrade::{
    compute_upgrade_cost, default_mld_vault_items, shop_compute_upgrade_cost_json_impl,
};
pub use v7_calc::{shop_batch_cost_impl, shop_filter_sort_impl};
