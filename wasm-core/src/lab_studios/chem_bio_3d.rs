//! 3D Chemistry VSEPR & Organic Molecules, 3D Cell/DNA/Mitosis/Heart Anatomy,
//! and Exact Tilted-Plane Convex Cross-Section Polygon Solver (`chem_bio_3d.rs`).

use serde::Serialize;
use serde_json::{json, Value};
use std::f32::consts::{PI, TAU};

/* ============================================================================
   1. 3D VSEPR & MULTI-CENTER ORGANIC MOLECULAR GEOMETRY ENGINE
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct VseprAtomSpec {
    pub id: usize,
    pub element: &'static str,
    pub role: &'static str,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub color: &'static str,
    pub radius: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct VseprBondSpec {
    pub from: usize,
    pub to: usize,
    pub order: u8,
    pub length_a: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct VseprMoleculeOutput {
    pub molecule_id: String,
    pub formula: &'static str,
    pub iupac_name: &'static str,
    pub name_vi: &'static str,
    pub steric_number: u8,
    pub bonding_pairs: u8,
    pub lone_pairs: u8,
    pub geometry: &'static str,
    pub geometry_vi: &'static str,
    pub hybridization: &'static str,
    pub ideal_angle_deg: f32,
    pub actual_angle_deg: f32,
    pub is_polar: bool,
    pub dipole_debye: f32,
    pub dipole_vector: [f32; 3],
    pub delocalized_ring: bool,
    pub notes_vi: &'static str,
    pub atoms: Vec<VseprAtomSpec>,
    pub bonds: Vec<VseprBondSpec>,
    pub lone_pair_positions: Vec<[f32; 3]>,
}

fn element_meta(sym: &str) -> (&'static str, f32, f32, &'static str) {
    // (symbol, electronegativity, radius, hex_color)
    match sym {
        "H" => ("H", 2.20, 0.24, "#f8fafc"),
        "Be" => ("Be", 1.57, 0.34, "#84cc16"),
        "B" => ("B", 2.04, 0.35, "#f472b6"),
        "C" => ("C", 2.55, 0.39, "#334155"),
        "N" => ("N", 3.04, 0.37, "#3b82f6"),
        "O" => ("O", 3.44, 0.36, "#ef4444"),
        "F" => ("F", 3.98, 0.32, "#22c55e"),
        "P" => ("P", 2.19, 0.44, "#f97316"),
        "S" => ("S", 2.58, 0.43, "#eab308"),
        "Cl" => ("Cl", 3.16, 0.40, "#10b981"),
        "Xe" => ("Xe", 2.60, 0.47, "#06b6d4"),
        _ => ("C", 2.55, 0.38, "#64748b"),
    }
}

fn mk_atom(id: usize, el: &str, role: &'static str, pos: [f32; 3], scale: f32) -> VseprAtomSpec {
    let (sym, _, r, col) = element_meta(el);
    VseprAtomSpec {
        id,
        element: sym,
        role,
        x: pos[0] * scale,
        y: pos[1] * scale,
        z: pos[2] * scale,
        color: col,
        radius: r,
    }
}

fn dist3(a: &VseprAtomSpec, b: &VseprAtomSpec) -> f32 {
    let dx = a.x - b.x;
    let dy = a.y - b.y;
    let dz = a.z - b.z;
    (dx * dx + dy * dy + dz * dz).sqrt()
}

#[allow(clippy::too_many_arguments)]
fn build_single_center(
    id: &str,
    formula: &'static str,
    iupac: &'static str,
    name_vi: &'static str,
    central: &str,
    ligand: &str,
    bp: u8,
    lp: u8,
    bond_len: f32,
    bond_order: u8,
    geom: &'static str,
    geom_vi: &'static str,
    hyb: &'static str,
    ideal_deg: f32,
    actual_deg: f32,
    polar: bool,
    dipole_d: f32,
    ligand_dirs: &[[f32; 3]],
    lone_dirs: &[[f32; 3]],
    notes_vi: &'static str,
    scale: f32,
    show_lones: bool,
) -> VseprMoleculeOutput {
    let (_, c_en, _, _) = element_meta(central);
    let (_, l_en, _, _) = element_meta(ligand);
    let delta_en = l_en - c_en;

    let mut atoms = Vec::with_capacity(1 + ligand_dirs.len());
    atoms.push(mk_atom(0, central, "central", [0.0, 0.0, 0.0], scale));

    let mut bonds = Vec::with_capacity(ligand_dirs.len());
    let mut dip = [0.0f32; 3];

    for (idx, d) in ligand_dirs.iter().enumerate() {
        let len = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt().max(1e-5);
        let u = [d[0] / len, d[1] / len, d[2] / len];
        let pos = [u[0] * bond_len, u[1] * bond_len, u[2] * bond_len];
        atoms.push(mk_atom(idx + 1, ligand, "ligand", pos, scale));
        bonds.push(VseprBondSpec {
            from: 0,
            to: idx + 1,
            order: bond_order,
            length_a: bond_len * scale,
        });
        dip[0] += delta_en * pos[0];
        dip[1] += delta_en * pos[1];
        dip[2] += delta_en * pos[2];
    }

    let lone_pair_positions = if show_lones {
        lone_dirs
            .iter()
            .map(|d| {
                let len = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt().max(1e-5);
                [
                    (d[0] / len) * 0.95 * scale,
                    (d[1] / len) * 0.95 * scale,
                    (d[2] / len) * 0.95 * scale,
                ]
            })
            .collect()
    } else {
        Vec::new()
    };

    VseprMoleculeOutput {
        molecule_id: id.to_string(),
        formula,
        iupac_name: iupac,
        name_vi,
        steric_number: bp + lp,
        bonding_pairs: bp,
        lone_pairs: lp,
        geometry: geom,
        geometry_vi: geom_vi,
        hybridization: hyb,
        ideal_angle_deg: ideal_deg,
        actual_angle_deg: actual_deg,
        is_polar: polar,
        dipole_debye: dipole_d,
        dipole_vector: dip,
        delocalized_ring: false,
        notes_vi,
        atoms,
        bonds,
        lone_pair_positions,
    }
}

pub fn lab_chem_vsepr_json_impl(
    molecule_id: &str,
    bond_scale: f32,
    show_lone_pairs: bool,
) -> String {
    let sc = if bond_scale.is_finite() && bond_scale > 0.05 {
        bond_scale.clamp(0.25, 3.0)
    } else {
        1.0
    };
    let norm = molecule_id.trim().to_ascii_uppercase();

    let out = match norm.as_str() {
        "CH4" | "METHANE" => build_single_center(
            "CH4",
            "CH₄",
            "Methane",
            "Metan",
            "C",
            "H",
            4,
            0,
            1.09,
            1,
            "tetrahedral",
            "Tứ diện đều",
            "sp3",
            109.5,
            109.5,
            false,
            0.0,
            &[
                [0.5774, 0.5774, 0.5774],
                [0.5774, -0.5774, -0.5774],
                [-0.5774, 0.5774, -0.5774],
                [-0.5774, -0.5774, 0.5774],
            ],
            &[],
            "Nguyên tử C lai hóa sp³ liên kết đối xứng với 4 nguyên tử H tạo tứ diện đều không phân cực.",
            sc,
            show_lone_pairs,
        ),
        "NH3" | "AMMONIA" => build_single_center(
            "NH3",
            "NH₃",
            "Azane (Ammonia)",
            "Amoniac",
            "N",
            "H",
            3,
            1,
            1.01,
            1,
            "trigonal_pyramidal",
            "Chóp tam giác",
            "sp3",
            109.5,
            107.0,
            true,
            1.47,
            &[
                [0.933, -0.360, 0.0],
                [-0.4665, -0.360, 0.808],
                [-0.4665, -0.360, -0.808],
            ],
            &[[0.0, 1.0, 0.0]],
            "Một cặp electron chưa liên kết trên nguyên tử N đẩy mạnh làm góc liên kết H–N–H ép xuống 107°.",
            sc,
            show_lone_pairs,
        ),
        "CO2" => build_single_center(
            "CO2",
            "CO₂",
            "Carbon dioxide",
            "Cacbon đioxit",
            "C",
            "O",
            2,
            0,
            1.16,
            2,
            "linear",
            "Đường thẳng",
            "sp",
            180.0,
            180.0,
            false,
            0.0,
            &[[-1.0, 0.0, 0.0], [1.0, 0.0, 0.0]],
            &[],
            "Hai liên kết đôi C=O ngược chiều triệt tiêu hoàn toàn mômen lưỡng cực (μ = 0 D).",
            sc,
            show_lone_pairs,
        ),
        "BECL2" => build_single_center(
            "BeCl2",
            "BeCl₂",
            "Beryllium dichloride",
            "Beri clorua",
            "Be",
            "Cl",
            2,
            0,
            1.75,
            1,
            "linear",
            "Đường thẳng",
            "sp",
            180.0,
            180.0,
            false,
            0.0,
            &[[-1.0, 0.0, 0.0], [1.0, 0.0, 0.0]],
            &[],
            "Phân tử dạng thẳng điển hình với nguyên tử trung tâm Be lai hóa sp.",
            sc,
            show_lone_pairs,
        ),
        "BF3" => build_single_center(
            "BF3",
            "BF₃",
            "Boron trifluoride",
            "Bo triflorua",
            "B",
            "F",
            3,
            0,
            1.30,
            1,
            "trigonal_planar",
            "Tam giác phẳng",
            "sp2",
            120.0,
            120.0,
            false,
            0.0,
            &[[1.0, 0.0, 0.0], [-0.5, 0.866, 0.0], [-0.5, -0.866, 0.0]],
            &[],
            "Ba liên kết B–F nằm trên cùng mặt phẳng với góc 120° đối xứng, tổng véc-tơ lưỡng cực bằng 0.",
            sc,
            show_lone_pairs,
        ),
        "SO2" => build_single_center(
            "SO2",
            "SO₂",
            "Sulfur dioxide",
            "Lưu huỳnh đioxit",
            "S",
            "O",
            2,
            1,
            1.43,
            2,
            "bent_sp2",
            "Dạng góc (sp²)",
            "sp2",
            120.0,
            119.0,
            true,
            1.63,
            &[[0.862, -0.507, 0.0], [-0.862, -0.507, 0.0]],
            &[[0.0, 1.0, 0.0]],
            "Cặp electron tự do trên nguyên tử S lai hóa sp² tạo cấu trúc gấp khúc phân cực.",
            sc,
            show_lone_pairs,
        ),
        "PCL5" => build_single_center(
            "PCl5",
            "PCl₅",
            "Phosphorus pentachloride",
            "Photpho pentaclorua",
            "P",
            "Cl",
            5,
            0,
            1.55,
            1,
            "trigonal_bipyramidal",
            "Lưỡng tháp tam giác",
            "sp3d",
            90.0,
            90.0,
            false,
            0.0,
            &[
                [0.0, 1.0, 0.0],
                [0.0, -1.0, 0.0],
                [1.0, 0.0, 0.0],
                [-0.5, 0.0, 0.866],
                [-0.5, 0.0, -0.866],
            ],
            &[],
            "Gồm 3 liên kết xích đạo (góc 120°) và 2 liên kết trục vuông góc (góc 90°) lai hóa sp³d.",
            sc,
            show_lone_pairs,
        ),
        "SF6" => build_single_center(
            "SF6",
            "SF₆",
            "Sulfur hexafluoride",
            "Lưu huỳnh hexaflorua",
            "S",
            "F",
            6,
            0,
            1.56,
            1,
            "octahedral",
            "Bát diện đều",
            "sp3d2",
            90.0,
            90.0,
            false,
            0.0,
            &[
                [1.0, 0.0, 0.0],
                [-1.0, 0.0, 0.0],
                [0.0, 1.0, 0.0],
                [0.0, -1.0, 0.0],
                [0.0, 0.0, 1.0],
                [0.0, 0.0, -1.0],
            ],
            &[],
            "Sáu nguyên tử F bao quanh S theo hình bát diện đều lai hóa sp³d² bền vững.",
            sc,
            show_lone_pairs,
        ),
        "XEF4" => build_single_center(
            "XeF4",
            "XeF₄",
            "Xenon tetrafluoride",
            "Xenon tetraflorua",
            "Xe",
            "F",
            4,
            2,
            1.55,
            1,
            "square_planar",
            "Vuông phẳng",
            "sp3d2",
            90.0,
            90.0,
            false,
            0.0,
            &[
                [1.0, 0.0, 0.0],
                [-1.0, 0.0, 0.0],
                [0.0, 0.0, 1.0],
                [0.0, 0.0, -1.0],
            ],
            &[[0.0, 1.0, 0.0], [0.0, -1.0, 0.0]],
            "Hai cặp electron tự do chiếm hai đỉnh trục đối diện, để lại 4 nguyên tử F đồng phẳng vuông góc.",
            sc,
            show_lone_pairs,
        ),
        "C2H4" | "ETHENE" | "ETHYLENE" => {
            let atoms = vec![
                mk_atom(0, "C", "backbone", [-0.67, 0.0, 0.0], sc),
                mk_atom(1, "C", "backbone", [0.67, 0.0, 0.0], sc),
                mk_atom(2, "H", "ligand", [-1.24, 0.93, 0.0], sc),
                mk_atom(3, "H", "ligand", [-1.24, -0.93, 0.0], sc),
                mk_atom(4, "H", "ligand", [1.24, 0.93, 0.0], sc),
                mk_atom(5, "H", "ligand", [1.24, -0.93, 0.0], sc),
            ];
            let bonds = vec![
                VseprBondSpec { from: 0, to: 1, order: 2, length_a: dist3(&atoms[0], &atoms[1]) },
                VseprBondSpec { from: 0, to: 2, order: 1, length_a: dist3(&atoms[0], &atoms[2]) },
                VseprBondSpec { from: 0, to: 3, order: 1, length_a: dist3(&atoms[0], &atoms[3]) },
                VseprBondSpec { from: 1, to: 4, order: 1, length_a: dist3(&atoms[1], &atoms[4]) },
                VseprBondSpec { from: 1, to: 5, order: 1, length_a: dist3(&atoms[1], &atoms[5]) },
            ];
            VseprMoleculeOutput {
                molecule_id: "C2H4".into(),
                formula: "C₂H₄",
                iupac_name: "Ethene",
                name_vi: "Etilen (Eten)",
                steric_number: 3,
                bonding_pairs: 3,
                lone_pairs: 0,
                geometry: "trigonal_planar",
                geometry_vi: "Phẳng (2 tâm C lai hóa sp²)",
                hybridization: "sp2",
                ideal_angle_deg: 120.0,
                actual_angle_deg: 121.3,
                is_polar: false,
                dipole_debye: 0.0,
                dipole_vector: [0.0, 0.0, 0.0],
                delocalized_ring: false,
                notes_vi: "Liên kết đôi C=C gồm 1 liên kết σ và 1 liên kết π giữ toàn bộ 6 nguyên tử đồng phẳng.",
                atoms,
                bonds,
                lone_pair_positions: Vec::new(),
            }
        }
        "C2H2" | "ETHYNE" | "ACETYLENE" => {
            let atoms = vec![
                mk_atom(0, "C", "backbone", [-0.60, 0.0, 0.0], sc),
                mk_atom(1, "C", "backbone", [0.60, 0.0, 0.0], sc),
                mk_atom(2, "H", "ligand", [-1.66, 0.0, 0.0], sc),
                mk_atom(3, "H", "ligand", [1.66, 0.0, 0.0], sc),
            ];
            let bonds = vec![
                VseprBondSpec { from: 0, to: 1, order: 3, length_a: dist3(&atoms[0], &atoms[1]) },
                VseprBondSpec { from: 0, to: 2, order: 1, length_a: dist3(&atoms[0], &atoms[2]) },
                VseprBondSpec { from: 1, to: 3, order: 1, length_a: dist3(&atoms[1], &atoms[3]) },
            ];
            VseprMoleculeOutput {
                molecule_id: "C2H2".into(),
                formula: "C₂H₂",
                iupac_name: "Ethyne",
                name_vi: "Axetilen (Etin)",
                steric_number: 2,
                bonding_pairs: 2,
                lone_pairs: 0,
                geometry: "linear",
                geometry_vi: "Đường thẳng (2 tâm C lai hóa sp)",
                hybridization: "sp",
                ideal_angle_deg: 180.0,
                actual_angle_deg: 180.0,
                is_polar: false,
                dipole_debye: 0.0,
                dipole_vector: [0.0, 0.0, 0.0],
                delocalized_ring: false,
                notes_vi: "Liên kết ba C≡C (1σ + 2π) tạo cấu trúc thẳng hàng tuyệt đối góc 180°.",
                atoms,
                bonds,
                lone_pair_positions: Vec::new(),
            }
        }
        "C6H6" | "BENZENE" => {
            let rc = 1.39f32;
            let rh = 2.47f32;
            let mut atoms = Vec::with_capacity(12);
            let mut bonds = Vec::with_capacity(12);
            for i in 0..6usize {
                let a = (i as f32) * PI / 3.0;
                atoms.push(mk_atom(i, "C", "ring", [rc * a.cos(), 0.0, rc * a.sin()], sc));
            }
            for i in 0..6usize {
                let a = (i as f32) * PI / 3.0;
                atoms.push(mk_atom(
                    6 + i,
                    "H",
                    "ligand",
                    [rh * a.cos(), 0.0, rh * a.sin()],
                    sc,
                ));
                let next_c = (i + 1) % 6;
                bonds.push(VseprBondSpec {
                    from: i,
                    to: next_c,
                    order: if i % 2 == 0 { 2 } else { 1 },
                    length_a: 1.39 * sc,
                });
                bonds.push(VseprBondSpec {
                    from: i,
                    to: 6 + i,
                    order: 1,
                    length_a: 1.08 * sc,
                });
            }
            VseprMoleculeOutput {
                molecule_id: "C6H6".into(),
                formula: "C₆H₆",
                iupac_name: "Benzene",
                name_vi: "Benzen",
                steric_number: 3,
                bonding_pairs: 3,
                lone_pairs: 0,
                geometry: "planar_hexagonal",
                geometry_vi: "Lục giác đều phẳng (hệ π giải tỏa)",
                hybridization: "sp2",
                ideal_angle_deg: 120.0,
                actual_angle_deg: 120.0,
                is_polar: false,
                dipole_debye: 0.0,
                dipole_vector: [0.0, 0.0, 0.0],
                delocalized_ring: true,
                notes_vi: "Sáu nguyên tử C lai hóa sp² tạo vòng thơm lục giác đều phẳng với hệ 6 electron π liên hợp giải tỏa.",
                atoms,
                bonds,
                lone_pair_positions: Vec::new(),
            }
        }
        "C2H5OH" | "ETHANOL" => {
            let atoms = vec![
                mk_atom(0, "C", "backbone", [-1.20, -0.18, 0.0], sc),
                mk_atom(1, "C", "backbone", [0.22, 0.34, 0.0], sc),
                mk_atom(2, "O", "functional", [1.18, -0.72, 0.0], sc),
                mk_atom(3, "H", "hydroxyl_h", [2.06, -0.32, 0.0], sc),
                mk_atom(4, "H", "ligand", [-1.88, 0.67, 0.0], sc),
                mk_atom(5, "H", "ligand", [-1.39, -0.79, 0.89], sc),
                mk_atom(6, "H", "ligand", [-1.39, -0.79, -0.89], sc),
                mk_atom(7, "H", "ligand", [0.40, 0.96, 0.89], sc),
                mk_atom(8, "H", "ligand", [0.40, 0.96, -0.89], sc),
            ];
            let pairs = [(0, 1), (1, 2), (2, 3), (0, 4), (0, 5), (0, 6), (1, 7), (1, 8)];
            let bonds = pairs
                .into_iter()
                .map(|(u, v)| VseprBondSpec {
                    from: u,
                    to: v,
                    order: 1,
                    length_a: dist3(&atoms[u], &atoms[v]),
                })
                .collect();
            let lones = if show_lone_pairs {
                vec![[1.18 * sc, -1.25 * sc, 0.65 * sc], [1.18 * sc, -1.25 * sc, -0.65 * sc]]
            } else {
                Vec::new()
            };
            VseprMoleculeOutput {
                molecule_id: "C2H5OH".into(),
                formula: "C₂H₅OH",
                iupac_name: "Ethanol",
                name_vi: "Ancol etylic (Etanol)",
                steric_number: 4,
                bonding_pairs: 2,
                lone_pairs: 2,
                geometry: "tetrahedral_bent",
                geometry_vi: "Khung C tứ diện (sp³) & nhóm –OH dạng góc",
                hybridization: "sp3",
                ideal_angle_deg: 109.5,
                actual_angle_deg: 108.5,
                is_polar: true,
                dipole_debye: 1.69,
                dipole_vector: [1.12, -0.84, 0.0],
                delocalized_ring: false,
                notes_vi: "Nhóm –OH phân cực mạnh tạo liên kết hiđro liên phân tử giúp etanol tan vô hạn trong nước.",
                atoms,
                bonds,
                lone_pair_positions: lones,
            }
        }
        "CH3COOH" | "ACETIC_ACID" => {
            let atoms = vec![
                mk_atom(0, "C", "methyl_c", [-1.32, -0.15, 0.0], sc),
                mk_atom(1, "C", "carboxyl_c", [0.16, 0.05, 0.0], sc),
                mk_atom(2, "O", "carbonyl_o", [0.74, 1.13, 0.0], sc),
                mk_atom(3, "O", "hydroxyl_o", [0.84, -1.12, 0.0], sc),
                mk_atom(4, "H", "acidic_h", [1.80, -0.96, 0.0], sc),
                mk_atom(5, "H", "ligand", [-1.82, 0.82, 0.0], sc),
                mk_atom(6, "H", "ligand", [-1.64, -0.71, 0.88], sc),
                mk_atom(7, "H", "ligand", [-1.64, -0.71, -0.88], sc),
            ];
            let bonds = vec![
                VseprBondSpec { from: 0, to: 1, order: 1, length_a: dist3(&atoms[0], &atoms[1]) },
                VseprBondSpec { from: 1, to: 2, order: 2, length_a: dist3(&atoms[1], &atoms[2]) },
                VseprBondSpec { from: 1, to: 3, order: 1, length_a: dist3(&atoms[1], &atoms[3]) },
                VseprBondSpec { from: 3, to: 4, order: 1, length_a: dist3(&atoms[3], &atoms[4]) },
                VseprBondSpec { from: 0, to: 5, order: 1, length_a: dist3(&atoms[0], &atoms[5]) },
                VseprBondSpec { from: 0, to: 6, order: 1, length_a: dist3(&atoms[0], &atoms[6]) },
                VseprBondSpec { from: 0, to: 7, order: 1, length_a: dist3(&atoms[0], &atoms[7]) },
            ];
            VseprMoleculeOutput {
                molecule_id: "CH3COOH".into(),
                formula: "CH₃COOH",
                iupac_name: "Ethanoic acid",
                name_vi: "Axit axetic",
                steric_number: 3,
                bonding_pairs: 3,
                lone_pairs: 2,
                geometry: "trigonal_carboxyl",
                geometry_vi: "Nhóm cacboxyl phẳng (sp²) gắn gốc metyl tứ diện (sp³)",
                hybridization: "sp2 / sp3",
                ideal_angle_deg: 120.0,
                actual_angle_deg: 122.0,
                is_polar: true,
                dipole_debye: 1.74,
                dipole_vector: [0.95, 0.72, 0.0],
                delocalized_ring: false,
                notes_vi: "Nhóm –COOH gồm C lai hóa sp² hút electron làm liên kết O–H phân cực mạnh, thể hiện tính axit yếu.",
                atoms,
                bonds,
                lone_pair_positions: Vec::new(),
            }
        }
        _ => {
            // Default: H2O
            build_single_center(
                "H2O",
                "H₂O",
                "Oxidane (Water)",
                "Nước",
                "O",
                "H",
                2,
                2,
                0.96,
                1,
                "bent_sp3",
                "Dạng góc / Chữ V (sp³)",
                "sp3",
                109.5,
                104.5,
                true,
                1.85,
                &[[0.7907, -0.6122, 0.0], [-0.7907, -0.6122, 0.0]],
                &[[0.0, 0.5774, 0.8165], [0.0, 0.5774, -0.8165]],
                "Hai cặp electron tự do của nguyên tử O đẩy mạnh làm góc H–O–H thu hẹp từ 109.5° xuống 104.5°.",
                sc,
                show_lone_pairs,
            )
        }
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}

/* ============================================================================
   2. 3D BIOLOGY CELL / DNA HELIX / MITOSIS / HEART CIRCULATION ENGINE
   ============================================================================ */

pub fn lab_bio_anatomy_json_impl(mode: &str, mitosis_progress: f32) -> String {
    let prog = if mitosis_progress.is_finite() {
        mitosis_progress.clamp(0.0, 1.0)
    } else {
        0.45
    };
    let m = mode.trim().to_ascii_lowercase();

    let payload: Value = match m.as_str() {
        "plant_cell" => json!({
            "mode": "plant_cell",
            "title_vi": "Cấu trúc Tế bào Thực vật (Nhân thực)",
            "membrane_scale": [1.15, 1.05, 1.0],
            "has_cell_wall": true,
            "organelles": [
                { "id": "nucleus", "name": "Nhân tế bào", "function_vi": "Chứa vật chất di truyền ADN nhiễm sắc thể, điều khiển mọi hoạt động sống.", "pos": [-0.45, 0.35, 0.0], "color": "#8b5cf6", "radius": 0.62 },
                { "id": "vacuole", "name": "Không bào trung tâm", "function_vi": "Dự trữ nước, muối khoáng và điều hòa áp suất thẩm thấu trương nước.", "pos": [0.42, -0.1, 0.05], "color": "#38bdf8", "radius": 0.78 },
                { "id": "chloroplast1", "name": "Lục lạp 1", "function_vi": "Chứa diệp lục hấp thụ ánh sáng thực hiện pha sáng và chu trình Calvin.", "pos": [-1.15, -0.42, 0.52], "color": "#22c55e", "radius": 0.38 },
                { "id": "chloroplast2", "name": "Lục lạp 2", "function_vi": "Chuyển hóa quang năng thành hóa năng trong hợp chất hữu cơ.", "pos": [1.12, 0.65, -0.42], "color": "#16a34a", "radius": 0.36 },
                { "id": "mito", "name": "Ti thể", "function_vi": "Hô hấp tế bào chuyển hóa đường thành năng lượng ATP.", "pos": [-0.95, 0.78, -0.35], "color": "#f97316", "radius": 0.32 },
                { "id": "golgi", "name": "Bộ máy Golgi", "function_vi": "Tổng hợp polisaccarit cấu tạo thành tế bào xenlulôzơ.", "pos": [0.15, 0.92, 0.45], "color": "#10b981", "radius": 0.31 },
                { "id": "cell_wall", "name": "Thành xenlulôzơ", "function_vi": "Bảo vệ và quy định hình dạng cố định bền vững cho tế bào thực vật.", "pos": [0.0, -1.45, 0.0], "color": "#84cc16", "radius": 0.25 }
            ]
        }),
        "prokaryote" => json!({
            "mode": "prokaryote",
            "title_vi": "Cấu trúc Tế bào Nhân sơ (Vi khuẩn)",
            "membrane_scale": [1.45, 0.85, 0.85],
            "has_cell_wall": true,
            "organelles": [
                { "id": "nucleoid", "name": "Vùng nhân (ADN vòng)", "function_vi": "Phân tử ADN xoắn kép dạng vòng trần chưa có màng nhân bao bọc.", "pos": [0.0, 0.0, 0.0], "color": "#a855f7", "radius": 0.62 },
                { "id": "plasmid", "name": "Plasmid", "function_vi": "ADN vòng nhỏ ngoài vùng nhân mang các gen thích nghi đặc biệt.", "pos": [0.95, 0.42, 0.30], "color": "#38bdf8", "radius": 0.25 },
                { "id": "ribosome_70s", "name": "Ribosome 70S", "function_vi": "Bào quan không màng duy nhất thực hiện dịch mã tổng hợp protein.", "pos": [-0.88, -0.35, 0.40], "color": "#f59e0b", "radius": 0.22 },
                { "id": "pili", "name": "Lông nhung & Roi", "function_vi": "Giúp vi khuẩn bám dính bề mặt tế bào chủ và vận động trong môi trường lỏng.", "pos": [1.55, -0.10, 0.0], "color": "#10b981", "radius": 0.24 }
            ]
        }),
        "dna_helix" | "dna" => {
            let seq = "ATGCGATACGTCAGTA";
            let n = seq.len();
            let fork_idx = ((prog * n as f32).round() as usize).min(n);
            let mut rungs = Vec::with_capacity(n);
            let mut h_bonds = 0u32;

            for (i, b) in seq.chars().enumerate() {
                let (comp, hb, c1, c2, mrna_base) = match b {
                    'A' => ('T', 2, "#22c55e", "#ef4444", 'U'),
                    'T' => ('A', 2, "#ef4444", "#22c55e", 'A'),
                    'G' => ('C', 3, "#3b82f6", "#f59e0b", 'C'),
                    _ => ('G', 3, "#f59e0b", "#3b82f6", 'G'),
                };
                h_bonds += hb;
                let y = (i as f32 - n as f32 * 0.5) * 0.34;
                let theta = i as f32 * 0.52;
                let spread = if i < fork_idx {
                    (fork_idx - i) as f32 * 0.12
                } else {
                    0.0
                };
                let r = 1.05 + spread;
                let x1 = theta.cos() * r;
                let z1 = theta.sin() * r;
                rungs.push(json!({
                    "index": i,
                    "base_5_3": b.to_string(),
                    "base_3_5": comp.to_string(),
                    "mrna_base": mrna_base.to_string(),
                    "hydrogen_bonds": hb,
                    "unzipped": i < fork_idx,
                    "strand_a": [x1, y, z1],
                    "strand_b": [-x1, y, -z1],
                    "color_a": c1,
                    "color_b": c2
                }));
            }
            json!({
                "mode": "dna_helix",
                "title_vi": "Chuỗi xoắn kép ADN & Chạc chữ Y nhân đôi / phiên mã",
                "progress": prog,
                "fork_index": fork_idx,
                "total_hydrogen_bonds": h_bonds,
                "pitch_nm": 3.4,
                "diameter_nm": 2.0,
                "rungs": rungs
            })
        }
        "mitosis" => {
            let (phase_key, phase_name, phase_desc) = if prog < 0.18 {
                ("interphase", "Kì trung gian (G1–S–G2)", "ADN nhân đôi tạo nhiễm sắc thể kép; trung tử nhân đôi chuẩn bị phân bào.")
            } else if prog < 0.38 {
                ("prophase", "Kì đầu (Prophase)", "Nhiễm sắc thể kép đóng xoắn co ngắn; màng nhân tiêu biến; thoi phân bào hình thành.")
            } else if prog < 0.56 {
                ("metaphase", "Kì giữa (Metaphase)", "Nhiễm sắc thể kép đóng xoắn cực đại và xếp thành một hàng trên mặt phẳng xích đạo.")
            } else if prog < 0.80 {
                ("anaphase", "Kì sau (Anaphase)", "Mỗi nhiễm sắc thể kép tách tâm động thành 2 nhiễm sắc thể đơn phân li đồng đều về 2 cực.")
            } else {
                ("telophase", "Kì cuối & Phân chia tế bào chất", "Màng nhân tái lập, nhiễm sắc thể giãn xoắn; hình thành 2 tế bào con giống hệt nhau (2n).")
            };

            let stretch = if prog > 0.6 { (prog - 0.6) * 2.5 } else { 0.0 };
            let pinch = if prog > 0.72 { ((prog - 0.72) / 0.28).clamp(0.0, 1.0) } else { 0.0 };
            let pole_x = 1.6 + stretch * 0.9;
            let colors = ["#f43f5e", "#38bdf8", "#a855f7", "#f59e0b"];
            let mut chromosomes = Vec::with_capacity(8);

            for (i, col) in colors.iter().enumerate() {
                let y = (i as f32 - 1.5) * 0.55;
                if prog < 0.56 {
                    let align = ((prog - 0.15) / 0.30).clamp(0.0, 1.0);
                    let x = ((i as f32 * 2.1).sin() * 0.7) * (1.0 - align);
                    chromosomes.push(json!({
                        "pair_id": i,
                        "duplicated": true,
                        "left_pos": [x, y, 0.0],
                        "right_pos": [x, y, 0.0],
                        "color": col
                    }));
                } else {
                    let pull = ((prog - 0.56) / 0.30).clamp(0.0, 1.0);
                    let dx = 0.2 + pull * (pole_x - 0.38);
                    chromosomes.push(json!({
                        "pair_id": i,
                        "duplicated": false,
                        "left_pos": [-dx, y, 0.0],
                        "right_pos": [dx, y, 0.0],
                        "color": col
                    }));
                }
            }

            json!({
                "mode": "mitosis",
                "progress": prog,
                "phase_key": phase_key,
                "phase_name": phase_name,
                "phase_desc": phase_desc,
                "cell_stretch": stretch,
                "cleavage_pinch": pinch,
                "left_pole": [-pole_x, 0.0, 0.0],
                "right_pole": [pole_x, 0.0, 0.0],
                "chromosomes": chromosomes
            })
        }
        "heart_circulation" | "circulation" => {
            let mut ecg = Vec::with_capacity(64);
            for i in 0..64usize {
                let t = i as f32 / 63.0;
                let p_wave = 0.14 * (-((t - 0.18) / 0.045).powi(2)).exp();
                let q_dip = -0.16 * (-((t - 0.36) / 0.018).powi(2)).exp();
                let r_peak = 1.00 * (-((t - 0.40) / 0.020).powi(2)).exp();
                let s_dip = -0.24 * (-((t - 0.44) / 0.018).powi(2)).exp();
                let t_wave = 0.28 * (-((t - 0.68) / 0.065).powi(2)).exp();
                ecg.push(p_wave + q_dip + r_peak + s_dip + t_wave);
            }
            json!({
                "mode": "heart_circulation",
                "title_vi": "Hệ tuần hoàn kép & Chu kì hoạt động của Tim",
                "chambers": [
                    { "id": "RA", "code_vi": "NP", "name": "Tâm nhĩ phải", "oxygenated": false, "pos": [-0.65, 0.55, 0.0], "role_vi": "Nhận máu giàu CO₂ từ tĩnh mạch chủ trên và dưới." },
                    { "id": "RV", "code_vi": "TP", "name": "Tâm thất phải", "oxygenated": false, "pos": [-0.65, -0.45, 0.0], "role_vi": "Bơm máu giàu CO₂ lên động mạch phổi để trao đổi khí." },
                    { "id": "LA", "code_vi": "NT", "name": "Tâm nhĩ trái", "oxygenated": true, "pos": [0.65, 0.55, 0.0], "role_vi": "Nhận máu đỏ tươi giàu O₂ từ 4 tĩnh mạch phổi." },
                    { "id": "LV", "code_vi": "TT", "name": "Tâm thất trái", "oxygenated": true, "pos": [0.65, -0.50, 0.0], "role_vi": "Thành cơ dày nhất, bơm máu giàu O₂ vào động mạch chủ đi nuôi cơ thể." }
                ],
                "flow_nodes": [
                    { "id": "lungs", "name": "Mao mạch Phổi (Vòng tuần hoàn nhỏ)", "oxygenated": true, "pos": [0.0, 1.55, 0.0] },
                    { "id": "pulmonary_artery", "name": "Động mạch phổi", "oxygenated": false, "pos": [-1.15, 1.10, 0.0] },
                    { "id": "pulmonary_vein", "name": "Tĩnh mạch phổi", "oxygenated": true, "pos": [1.15, 1.10, 0.0] },
                    { "id": "aorta", "name": "Cung động mạch chủ", "oxygenated": true, "pos": [1.25, -1.05, 0.0] },
                    { "id": "systemic", "name": "Mao mạch Cơ quan (Vòng tuần hoàn lớn)", "oxygenated": false, "pos": [0.0, -1.65, 0.0] },
                    { "id": "vena_cava", "name": "Tĩnh mạch chủ", "oxygenated": false, "pos": [-1.25, -1.05, 0.0] }
                ],
                "cycle_sec": { "atrial_systole": 0.1, "ventricular_systole": 0.3, "diastole": 0.4, "total": 0.8 },
                "ecg_waveform": ecg
            })
        }
        _ => json!({
            "mode": "animal_cell",
            "title_vi": "Cấu trúc Tế bào Động vật (Nhân thực)",
            "membrane_scale": [1.0, 1.0, 1.0],
            "has_cell_wall": false,
            "organelles": [
                { "id": "nucleus", "name": "Nhân tế bào", "function_vi": "Chứa nhiễm sắc thể ADN, trung tâm điều hòa phiên mã và phân bào.", "pos": [0.0, 0.15, 0.0], "color": "#8b5cf6", "radius": 0.72 },
                { "id": "mito1", "name": "Ti thể 1 (ATP)", "function_vi": "Nhà máy năng lượng hô hấp hiếu khí qua chu trình Krebs và chuỗi chuyền electron.", "pos": [1.15, -0.35, 0.45], "color": "#f97316", "radius": 0.36 },
                { "id": "mito2", "name": "Ti thể 2", "function_vi": "Màng trong gấp nếp tạo mào làm tăng diện tích tổng hợp ATP.", "pos": [-1.05, 0.52, -0.40], "color": "#f97316", "radius": 0.32 },
                { "id": "golgi", "name": "Bộ máy Golgi", "function_vi": "Đóng gói, gắn nhãn và phân phối protein, lipid qua các túi tiết.", "pos": [0.85, 0.72, -0.52], "color": "#10b981", "radius": 0.34 },
                { "id": "rough_er", "name": "Lưới nội chất hạt", "function_vi": "Đính các hạt ribosome tổng hợp protein màng và protein xuất bào.", "pos": [-0.82, -0.62, 0.55], "color": "#06b6d4", "radius": 0.35 },
                { "id": "lysosome", "name": "Lizôxôm", "function_vi": "Chứa hệ enzyme thủy phân tiêu hóa nội bào và tái chế bào quan già.", "pos": [0.35, -1.05, -0.45], "color": "#ec4899", "radius": 0.26 },
                { "id": "centrosome", "name": "Trung thể", "function_vi": "Tổ chức hình thành thoi vô sắc giúp phân li nhiễm sắc thể khi nguyên phân.", "pos": [-0.30, 0.98, 0.42], "color": "#eab308", "radius": 0.24 }
            ]
        }),
    };

    serde_json::to_string(&payload).unwrap_or_else(|_| "{}".to_string())
}

/* ============================================================================
   3. EXACT 3D SOLID TILTED-PLANE CROSS-SECTION SOLVER
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct SolidVertex {
    pub id: usize,
    pub label: String,
    pub pos: [f32; 3],
}

#[derive(Debug, Clone, Serialize)]
pub struct CrossSectionOutput {
    pub solid_id: String,
    pub title_vi: &'static str,
    pub vertices: Vec<SolidVertex>,
    pub edges: Vec<[usize; 2]>,
    pub faces: Vec<Vec<usize>>,
    pub plane_y: f32,
    pub plane_slope_x: f32,
    pub plane_normal: [f32; 3],
    pub intersection_polygon: Vec<[f32; 3]>,
    pub vertex_count: usize,
    pub cross_section_shape_vi: &'static str,
    pub area: f32,
    pub perimeter: f32,
    pub solid_volume: f32,
}

fn sub3(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

fn cross3(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

fn dot3(a: [f32; 3], b: [f32; 3]) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn norm3(a: [f32; 3]) -> f32 {
    dot3(a, a).sqrt()
}

fn normalize3(a: [f32; 3]) -> [f32; 3] {
    let l = norm3(a);
    if l < 1e-6 {
        [0.0, 1.0, 0.0]
    } else {
        [a[0] / l, a[1] / l, a[2] / l]
    }
}

pub fn lab_3d_cross_section_json_impl(
    solid_id: &str,
    plane_height: f32,
    tilt_deg: f32,
    param_a: f32,
    param_h: f32,
) -> String {
    let a = if param_a.is_finite() && param_a > 0.1 {
        param_a.clamp(0.2, 20.0)
    } else {
        2.0
    };
    let h = if param_h.is_finite() && param_h > 0.1 {
        param_h.clamp(0.2, 20.0)
    } else {
        2.6
    };
    let cut_frac = if plane_height.is_finite() {
        plane_height.clamp(0.04, 0.96)
    } else {
        0.5
    };
    let tilt = if tilt_deg.is_finite() {
        tilt_deg.clamp(-60.0, 60.0)
    } else {
        0.0
    };
    let slope_x = (tilt * PI / 180.0).tan().clamp(-4.0, 4.0);

    let y_min = -h * 0.5;
    let y_max = h * 0.5;
    let norm_id = solid_id.trim().to_ascii_lowercase();

    #[allow(clippy::type_complexity)]
    let (canonical_id, title_vi, vertices, edges, faces, solid_volume): (
        &str,
        &'static str,
        Vec<SolidVertex>,
        Vec<[usize; 2]>,
        Vec<Vec<usize>>,
        f32,
    ) = match norm_id.as_str() {
        "pyramid_tri" | "tetrahedron" => {
            let r = a / 3.0f32.sqrt();
            let s3_2 = 0.866_025_4f32;
            let verts = vec![
                SolidVertex { id: 0, label: "S".into(), pos: [0.0, y_max, 0.0] },
                SolidVertex { id: 1, label: "A".into(), pos: [0.0, y_min, r] },
                SolidVertex { id: 2, label: "B".into(), pos: [-r * s3_2, y_min, -r * 0.5] },
                SolidVertex { id: 3, label: "C".into(), pos: [r * s3_2, y_min, -r * 0.5] },
            ];
            let eds = vec![[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1]];
            let fcs = vec![vec![1, 2, 3], vec![0, 1, 2], vec![0, 2, 3], vec![0, 3, 1]];
            let base_area = (3.0f32.sqrt() / 4.0) * a * a;
            ("pyramid_tri", "Hình chóp tam giác đều S.ABC", verts, eds, fcs, base_area * h / 3.0)
        }
        "prism_tri" | "prism" => {
            let r = a / 3.0f32.sqrt();
            let s3_2 = 0.866_025_4f32;
            let verts = vec![
                SolidVertex { id: 0, label: "A".into(), pos: [0.0, y_min, r] },
                SolidVertex { id: 1, label: "B".into(), pos: [-r * s3_2, y_min, -r * 0.5] },
                SolidVertex { id: 2, label: "C".into(), pos: [r * s3_2, y_min, -r * 0.5] },
                SolidVertex { id: 3, label: "A'".into(), pos: [0.0, y_max, r] },
                SolidVertex { id: 4, label: "B'".into(), pos: [-r * s3_2, y_max, -r * 0.5] },
                SolidVertex { id: 5, label: "C'".into(), pos: [r * s3_2, y_max, -r * 0.5] },
            ];
            let eds = vec![
                [0, 1], [1, 2], [2, 0],
                [3, 4], [4, 5], [5, 3],
                [0, 3], [1, 4], [2, 5],
            ];
            let fcs = vec![
                vec![0, 1, 2],
                vec![3, 4, 5],
                vec![0, 1, 4, 3],
                vec![1, 2, 5, 4],
                vec![2, 0, 3, 5],
            ];
            let base_area = (3.0f32.sqrt() / 4.0) * a * a;
            ("prism_tri", "Hình lăng trụ tam giác đều ABC.A'B'C'", verts, eds, fcs, base_area * h)
        }
        "cube" | "box" => {
            let half = a * 0.5;
            let verts = vec![
                SolidVertex { id: 0, label: "A".into(), pos: [-half, y_min, -half] },
                SolidVertex { id: 1, label: "B".into(), pos: [half, y_min, -half] },
                SolidVertex { id: 2, label: "C".into(), pos: [half, y_min, half] },
                SolidVertex { id: 3, label: "D".into(), pos: [-half, y_min, half] },
                SolidVertex { id: 4, label: "A'".into(), pos: [-half, y_max, -half] },
                SolidVertex { id: 5, label: "B'".into(), pos: [half, y_max, -half] },
                SolidVertex { id: 6, label: "C'".into(), pos: [half, y_max, half] },
                SolidVertex { id: 7, label: "D'".into(), pos: [-half, y_max, half] },
            ];
            let eds = vec![
                [0, 1], [1, 2], [2, 3], [3, 0],
                [4, 5], [5, 6], [6, 7], [7, 4],
                [0, 4], [1, 5], [2, 6], [3, 7],
            ];
            let fcs = vec![
                vec![0, 1, 2, 3],
                vec![4, 5, 6, 7],
                vec![0, 1, 5, 4],
                vec![1, 2, 6, 5],
                vec![2, 3, 7, 6],
                vec![3, 0, 4, 7],
            ];
            ("cube", "Hình hộp chữ nhật / Hình lập phương ABCD.A'B'C'D'", verts, eds, fcs, a * a * h)
        }
        "octahedron" => {
            let r = a * std::f32::consts::FRAC_1_SQRT_2;
            let verts = vec![
                SolidVertex { id: 0, label: "S".into(), pos: [0.0, y_max, 0.0] },
                SolidVertex { id: 1, label: "A".into(), pos: [r, 0.0, 0.0] },
                SolidVertex { id: 2, label: "B".into(), pos: [0.0, 0.0, r] },
                SolidVertex { id: 3, label: "C".into(), pos: [-r, 0.0, 0.0] },
                SolidVertex { id: 4, label: "D".into(), pos: [0.0, 0.0, -r] },
                SolidVertex { id: 5, label: "S'".into(), pos: [0.0, y_min, 0.0] },
            ];
            let eds = vec![
                [0, 1], [0, 2], [0, 3], [0, 4],
                [5, 1], [5, 2], [5, 3], [5, 4],
                [1, 2], [2, 3], [3, 4], [4, 1],
            ];
            let fcs = vec![
                vec![0, 1, 2], vec![0, 2, 3], vec![0, 3, 4], vec![0, 4, 1],
                vec![5, 2, 1], vec![5, 3, 2], vec![5, 4, 3], vec![5, 1, 4],
            ];
            let vol = (2.0 * r * r) * h / 3.0;
            ("octahedron", "Hình bát diện đều", verts, eds, fcs, vol)
        }
        "cylinder" => {
            let segs = 32usize;
            let r = a * 0.5;
            let mut verts = Vec::with_capacity(segs * 2);
            let mut eds = Vec::with_capacity(segs * 3);
            let mut bot_face = Vec::with_capacity(segs);
            let mut top_face = Vec::with_capacity(segs);
            let mut fcs = Vec::with_capacity(segs + 2);

            for i in 0..segs {
                let ang = (i as f32 / segs as f32) * TAU;
                let (x, z) = (r * ang.cos(), r * ang.sin());
                verts.push(SolidVertex { id: i, label: format!("B{i}"), pos: [x, y_min, z] });
                bot_face.push(i);
            }
            for i in 0..segs {
                let ang = (i as f32 / segs as f32) * TAU;
                let (x, z) = (r * ang.cos(), r * ang.sin());
                verts.push(SolidVertex { id: segs + i, label: format!("T{i}"), pos: [x, y_max, z] });
                top_face.push(segs + i);
            }
            fcs.push(bot_face);
            fcs.push(top_face);
            for i in 0..segs {
                let nxt = (i + 1) % segs;
                eds.push([i, nxt]);
                eds.push([segs + i, segs + nxt]);
                eds.push([i, segs + i]);
                fcs.push(vec![i, nxt, segs + nxt, segs + i]);
            }
            ("cylinder", "Hình trụ tròn xoay", verts, eds, fcs, PI * r * r * h)
        }
        "cone" => {
            let segs = 32usize;
            let r = a * 0.5;
            let mut verts = Vec::with_capacity(1 + segs);
            verts.push(SolidVertex { id: 0, label: "S".into(), pos: [0.0, y_max, 0.0] });
            let mut eds = Vec::with_capacity(segs * 2);
            let mut base_face = Vec::with_capacity(segs);
            let mut fcs = Vec::with_capacity(1 + segs);

            for i in 0..segs {
                let ang = (i as f32 / segs as f32) * TAU;
                verts.push(SolidVertex {
                    id: 1 + i,
                    label: format!("B{i}"),
                    pos: [r * ang.cos(), y_min, r * ang.sin()],
                });
                base_face.push(1 + i);
            }
            fcs.push(base_face);
            for i in 0..segs {
                let cur = 1 + i;
                let nxt = 1 + ((i + 1) % segs);
                eds.push([0, cur]);
                eds.push([cur, nxt]);
                fcs.push(vec![0, cur, nxt]);
            }
            ("cone", "Hình nón tròn xoay", verts, eds, fcs, PI * r * r * h / 3.0)
        }
        _ => {
            // Default: Square pyramid (`pyramid_quad` / `pyramid`)
            let half = a * 0.5;
            let verts = vec![
                SolidVertex { id: 0, label: "S".into(), pos: [0.0, y_max, 0.0] },
                SolidVertex { id: 1, label: "A".into(), pos: [-half, y_min, -half] },
                SolidVertex { id: 2, label: "B".into(), pos: [half, y_min, -half] },
                SolidVertex { id: 3, label: "C".into(), pos: [half, y_min, half] },
                SolidVertex { id: 4, label: "D".into(), pos: [-half, y_min, half] },
            ];
            let eds = vec![
                [1, 2], [2, 3], [3, 4], [4, 1],
                [0, 1], [0, 2], [0, 3], [0, 4],
            ];
            let fcs = vec![
                vec![1, 2, 3, 4],
                vec![0, 1, 2],
                vec![0, 2, 3],
                vec![0, 3, 4],
                vec![0, 4, 1],
            ];
            ("pyramid_quad", "Hình chóp tứ giác đều S.ABCD", verts, eds, fcs, a * a * h / 3.0)
        }
    };

    let y_plane = y_min + cut_frac * (y_max - y_min);
    // Plane equation: f(x, y, z) = y - (y_plane + slope_x * x) = -slope_x * x + y - y_plane = 0
    let plane_fn = |p: [f32; 3]| -> f32 { p[1] - (y_plane + slope_x * p[0]) };
    let plane_normal = normalize3([-slope_x, 1.0, 0.0]);

    let mut raw_hits: Vec<[f32; 3]> = Vec::new();
    for &[i0, i1] in &edges {
        let p0 = vertices[i0].pos;
        let p1 = vertices[i1].pos;
        let f0 = plane_fn(p0);
        let f1 = plane_fn(p1);

        if f0.abs() < 1e-5 && f1.abs() < 1e-5 {
            raw_hits.push(p0);
            raw_hits.push(p1);
        } else if (f0 <= 0.0 && f1 >= 0.0) || (f0 >= 0.0 && f1 <= 0.0) {
            let denom = f0 - f1;
            let t = if denom.abs() < 1e-6 {
                0.5
            } else {
                (f0 / denom).clamp(0.0, 1.0)
            };
            raw_hits.push([
                p0[0] + (p1[0] - p0[0]) * t,
                p0[1] + (p1[1] - p0[1]) * t,
                p0[2] + (p1[2] - p0[2]) * t,
            ]);
        }
    }

    // Deduplicate near-coincident intersection points
    let mut pts: Vec<[f32; 3]> = Vec::with_capacity(raw_hits.len());
    for cand in raw_hits {
        let dup = pts.iter().any(|q| norm3(sub3(*q, cand)) < 1e-4);
        if !dup {
            pts.push(cand);
        }
    }

    // Angular sort around centroid on the cutting plane basis (u_axis, v_axis)
    if pts.len() >= 3 {
        let inv_n = 1.0 / (pts.len() as f32);
        let mut center = [0.0f32; 3];
        for p in &pts {
            center[0] += p[0] * inv_n;
            center[1] += p[1] * inv_n;
            center[2] += p[2] * inv_n;
        }
        // Tangent vectors on plane: u = normalize([1, slope_x, 0]), v = normalize(cross(normal, u))
        let u_axis = normalize3([1.0, slope_x, 0.0]);
        let v_axis = normalize3(cross3(plane_normal, u_axis));

        pts.sort_by(|a, b| {
            let da = sub3(*a, center);
            let db = sub3(*b, center);
            let ang_a = dot3(da, v_axis).atan2(dot3(da, u_axis));
            let ang_b = dot3(db, v_axis).atan2(dot3(db, u_axis));
            ang_a
                .partial_cmp(&ang_b)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
    }

    // Compute exact 3D perimeter & convex polygon area via triangle fan
    let mut perimeter = 0.0f32;
    let mut area = 0.0f32;
    if pts.len() >= 3 {
        for i in 0..pts.len() {
            let nxt = (i + 1) % pts.len();
            perimeter += norm3(sub3(pts[nxt], pts[i]));
        }
        let p0 = pts[0];
        for i in 1..(pts.len() - 1) {
            let e1 = sub3(pts[i], p0);
            let e2 = sub3(pts[i + 1], p0);
            area += 0.5 * norm3(cross3(e1, e2));
        }
    }

    let is_curved = matches!(canonical_id, "cylinder" | "cone");
    let shape_vi = if pts.len() < 3 {
        "Không cắt khối"
    } else if is_curved && pts.len() >= 12 {
        if tilt.abs() < 0.5 {
            "Hình tròn"
        } else {
            "Hình elip / Thiết diện nón"
        }
    } else {
        match pts.len() {
            3 => "Tam giác",
            4 => "Tứ giác",
            5 => "Ngũ giác",
            6 => "Lục giác",
            _ => "Đa giác lồi",
        }
    };

    let out = CrossSectionOutput {
        solid_id: canonical_id.to_string(),
        title_vi,
        vertices,
        edges,
        faces,
        plane_y: y_plane,
        plane_slope_x: slope_x,
        plane_normal,
        vertex_count: pts.len(),
        intersection_polygon: pts,
        cross_section_shape_vi: shape_vi,
        area,
        perimeter,
        solid_volume,
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}
