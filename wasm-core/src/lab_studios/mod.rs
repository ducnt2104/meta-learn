//! Interactive Subject Studio Computation Engines (`lab_studios`):
//! - `cs_studio`: Step-by-step DP tables, BFS/DFS/Dijkstra graph traces, Sorting/Binary-Search,
//!   Segment Tree range queries & point updates, Boolean Logic Circuits & 5-Stage CPU Pipeline.
//! - `history_lang`: Vietnamese & World History Timeline Decks, Tactical Campaign Maps,
//!   12-Tense & IPA Vowel Trapezoid Catalog, and 6-Tone Vietnamese $F_0$ Pitch Contours.
//! - `chem_bio_3d`: 3D VSEPR & Organic Molecular Geometries, Cell/DNA/Mitosis/Heart 3D Anatomy,
//!   and Exact Convex Cross-Section Polygon Solver for 7 Canonical 3D Solids.

pub mod chem_bio_3d;
pub mod cs_studio;
pub mod history_lang;

pub use chem_bio_3d::{
    lab_3d_cross_section_json_impl, lab_bio_anatomy_json_impl, lab_chem_vsepr_json_impl,
};
pub use cs_studio::{
    lab_cs_dp_steps_json_impl, lab_cs_graph_trace_json_impl, lab_cs_logic_circuit_json_impl,
    lab_cs_segtree_trace_json_impl, lab_cs_sort_trace_json_impl,
};
pub use history_lang::{
    lab_history_campaign_json_impl, lab_history_decks_json_impl, lab_lang_ipa_catalog_json_impl,
    lab_lang_vn_tone_f0_f32_impl,
};

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    #[test]
    fn cs_studio_algorithms_produce_accurate_traces() {
        for prob in ["knapsack", "lis", "lcs", "coin_change", "grid"] {
            let dp: Value = serde_json::from_str(&lab_cs_dp_steps_json_impl(prob, "{}")).unwrap();
            assert!(!dp["steps"].as_array().unwrap().is_empty(), "empty dp steps for {prob}");
        }

        let dij: Value =
            serde_json::from_str(&lab_cs_graph_trace_json_impl("dijkstra", 0, 5, "{}")).unwrap();
        assert_eq!(dij["total_cost"], 13);
        assert_eq!(dij["shortest_path"], serde_json::json!([0, 2, 1, 3, 4, 5]));

        for algo in ["quicksort", "mergesort", "heapsort", "bubblesort", "binary_search"] {
            let st: Value =
                serde_json::from_str(&lab_cs_sort_trace_json_impl(algo, "[38, 12, 55, 7, 29]"))
                    .unwrap();
            assert_eq!(st["sorted"], serde_json::json!([7, 12, 29, 38, 55]));
            assert!(!st["steps"].as_array().unwrap().is_empty());
        }

        let seg: Value =
            serde_json::from_str(&lab_cs_segtree_trace_json_impl("[5, 8, 6, 3, 2, 7, 2, 6]", 1, 5, 2, 10))
                .unwrap();
        // Updated index 2 from 6 -> 10: sum [1..=5] = 8 + 10 + 3 + 2 + 7 = 30
        assert_eq!(seg["range_sum"], 30);

        for preset in ["half_adder", "full_adder", "sr_latch", "mux_2to1", "alu_2bit"] {
            let lc: Value = serde_json::from_str(&lab_cs_logic_circuit_json_impl(
                preset,
                r#"{"A":true,"B":true,"Cin":false}"#,
                3,
            ))
            .unwrap();
            assert!(!lc["truth_table"].as_array().unwrap().is_empty());
            assert_eq!(lc["cpu_pipeline"]["cycle"], 3);
        }
    }

    #[test]
    fn history_and_lang_studios_return_complete_datasets_and_smooth_f0() {
        let decks: Value = serde_json::from_str(&lab_history_decks_json_impl()).unwrap();
        assert!(decks["decks"].as_array().unwrap().len() >= 3);

        for camp in [
            "bach_dang",
            "chi_lang",
            "dong_da",
            "dien_bien_phu",
            "ho_chi_minh_1975",
            "world_ww2",
        ] {
            let sc: Value =
                serde_json::from_str(&lab_history_campaign_json_impl(camp, "")).unwrap();
            assert_eq!(sc["phases"].as_array().unwrap().len(), 4);
            assert!(!sc["routes"].as_array().unwrap().is_empty());
            assert!(!sc["quiz"].as_array().unwrap().is_empty());
        }

        let ipa: Value = serde_json::from_str(&lab_lang_ipa_catalog_json_impl()).unwrap();
        assert_eq!(ipa["tenses"].as_array().unwrap().len(), 12);
        assert!(ipa["vowels"].as_array().unwrap().len() >= 9);

        for tone in ["ngang", "huyen", "sac", "hoi", "nga", "nang"] {
            let f0 = lab_lang_vn_tone_f0_f32_impl(tone, 150.0, 32);
            assert_eq!(f0.len(), 32);
            assert!(f0.iter().all(|v| v.is_finite() && *v > 50.0 && *v < 350.0));
        }
    }

    #[test]
    fn chem_bio_and_3d_cross_sections_compute_accurate_geometries() {
        for mol in [
            "H2O", "CH4", "NH3", "CO2", "BF3", "PCl5", "SF6", "C2H4", "C2H2", "C6H6", "C2H5OH",
            "CH3COOH", "SO2", "XeF4",
        ] {
            let m: Value =
                serde_json::from_str(&lab_chem_vsepr_json_impl(mol, 1.0, true)).unwrap();
            assert!(
                m["atoms"].as_array().unwrap().len() >= 3,
                "molecule {mol} has too few atoms"
            );
            assert!(!m["bonds"].as_array().unwrap().is_empty());
        }

        for bio_mode in [
            "animal_cell",
            "plant_cell",
            "prokaryote",
            "dna_helix",
            "mitosis",
            "heart_circulation",
        ] {
            let b: Value =
                serde_json::from_str(&lab_bio_anatomy_json_impl(bio_mode, 0.5)).unwrap();
            assert_eq!(b["mode"], bio_mode);
        }

        for solid in [
            "pyramid_tri",
            "pyramid_quad",
            "prism_tri",
            "cube",
            "cylinder",
            "cone",
            "octahedron",
        ] {
            let cs: Value = serde_json::from_str(&lab_3d_cross_section_json_impl(
                solid, 0.5, 12.0, 2.0, 3.0,
            ))
            .unwrap();
            let poly = cs["intersection_polygon"].as_array().unwrap();
            assert!(poly.len() >= 3, "solid {solid} cross-section has {} pts", poly.len());
            assert!(cs["area"].as_f64().unwrap() > 0.01);
            assert!(cs["perimeter"].as_f64().unwrap() > 0.1);
        }
    }
}
