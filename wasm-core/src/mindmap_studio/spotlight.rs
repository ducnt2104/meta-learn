//! Spotlight Collision-Aware Popover Placement Solver.
//!
//! Computes viewport-safe `(left, top, width, placement)` coordinates for guided tours
//! on both compact mobile screens (`< 640px`) and desktop/tablet viewports.

use serde::{Deserialize, Serialize};
use serde_json::Value;

const POPOVER_GAP: f64 = 16.0;
const VIEWPORT_MARGIN: f64 = 12.0;

#[derive(Debug, Clone, Deserialize)]
pub struct CutoutRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct PopoverCoords {
    pub left: i32,
    pub top: i32,
    pub width: i32,
    pub placement: &'static str,
}

fn sanitize_pos(v: f64, fallback: f64) -> f64 {
    if v.is_finite() {
        v
    } else {
        fallback
    }
}

pub fn compute_popover_coords(
    cutout: Option<&CutoutRect>,
    raw_vw: f64,
    raw_vh: f64,
    raw_pop_height: f64,
) -> PopoverCoords {
    let vw = sanitize_pos(raw_vw, 1024.0).max(280.0);
    let vh = sanitize_pos(raw_vh, 768.0).max(320.0);
    let pop_height = sanitize_pos(raw_pop_height, 220.0);

    let max_width = if vw < 420.0 {
        (vw - VIEWPORT_MARGIN * 2.0).max(260.0)
    } else {
        (vw - VIEWPORT_MARGIN * 2.0).min(380.0)
    };
    let est_height = pop_height.max(180.0).min((vh - VIEWPORT_MARGIN * 2.0).max(180.0));

    let Some(c) = cutout else {
        return PopoverCoords {
            left: ((vw - max_width) * 0.5).max(VIEWPORT_MARGIN).round() as i32,
            top: ((vh - est_height) * 0.5).max(VIEWPORT_MARGIN).round() as i32,
            width: max_width.round() as i32,
            placement: "center",
        };
    };

    let cx = sanitize_pos(c.x, 0.0);
    let cy = sanitize_pos(c.y, 0.0);
    let cw = sanitize_pos(c.width, 40.0).max(1.0);
    let ch = sanitize_pos(c.height, 40.0).max(1.0);

    let clamp_x = |x: f64| -> i32 {
        let hi = (vw - max_width - VIEWPORT_MARGIN).max(VIEWPORT_MARGIN);
        x.max(VIEWPORT_MARGIN).min(hi).round() as i32
    };
    let clamp_y = |y: f64| -> i32 {
        let hi = (vh - est_height - VIEWPORT_MARGIN).max(VIEWPORT_MARGIN);
        y.max(VIEWPORT_MARGIN).min(hi).round() as i32
    };

    let target_center_x = cx + cw * 0.5;
    let target_center_y = cy + ch * 0.5;

    let space_below = vh - (cy + ch) - VIEWPORT_MARGIN;
    let space_above = cy - VIEWPORT_MARGIN;
    let space_right = vw - (cx + cw) - VIEWPORT_MARGIN;
    let space_left = cx - VIEWPORT_MARGIN;

    // Compact mobile screens: always prefer above/below so popover stays centered and readable
    if vw < 640.0 {
        if space_below >= est_height + POPOVER_GAP
            || (space_below >= space_above && target_center_y < vh * 0.55)
        {
            return PopoverCoords {
                left: clamp_x((vw - max_width) * 0.5),
                top: clamp_y(cy + ch + POPOVER_GAP),
                width: max_width.round() as i32,
                placement: "bottom",
            };
        }
        return PopoverCoords {
            left: clamp_x((vw - max_width) * 0.5),
            top: clamp_y(cy - est_height - POPOVER_GAP),
            width: max_width.round() as i32,
            placement: "top",
        };
    }

    // Desktop / Tablet smart 4-direction collision-aware placement
    if space_below >= est_height + POPOVER_GAP {
        return PopoverCoords {
            left: clamp_x(target_center_x - max_width * 0.5),
            top: clamp_y(cy + ch + POPOVER_GAP),
            width: max_width.round() as i32,
            placement: "bottom",
        };
    }
    if space_above >= est_height + POPOVER_GAP {
        return PopoverCoords {
            left: clamp_x(target_center_x - max_width * 0.5),
            top: clamp_y(cy - est_height - POPOVER_GAP),
            width: max_width.round() as i32,
            placement: "top",
        };
    }
    if space_right >= max_width + POPOVER_GAP {
        return PopoverCoords {
            left: clamp_x(cx + cw + POPOVER_GAP),
            top: clamp_y(target_center_y - est_height * 0.5),
            width: max_width.round() as i32,
            placement: "right",
        };
    }
    if space_left >= max_width + POPOVER_GAP {
        return PopoverCoords {
            left: clamp_x(cx - max_width - POPOVER_GAP),
            top: clamp_y(target_center_y - est_height * 0.5),
            width: max_width.round() as i32,
            placement: "left",
        };
    }

    // Fallback: pick whichever direction has the most space
    let mut best_dir = "bottom";
    let mut best_score = space_below;
    for (dir, score) in [
        ("top", space_above),
        ("right", space_right),
        ("left", space_left),
    ] {
        if score > best_score {
            best_score = score;
            best_dir = dir;
        }
    }

    match best_dir {
        "bottom" => PopoverCoords {
            left: clamp_x(target_center_x - max_width * 0.5),
            top: clamp_y(cy + ch + POPOVER_GAP),
            width: max_width.round() as i32,
            placement: "bottom",
        },
        "top" => PopoverCoords {
            left: clamp_x(target_center_x - max_width * 0.5),
            top: clamp_y(cy - est_height - POPOVER_GAP),
            width: max_width.round() as i32,
            placement: "top",
        },
        "right" => PopoverCoords {
            left: clamp_x(cx + cw + POPOVER_GAP),
            top: clamp_y(target_center_y - est_height * 0.5),
            width: max_width.round() as i32,
            placement: "right",
        },
        _ => PopoverCoords {
            left: clamp_x(cx - max_width - POPOVER_GAP),
            top: clamp_y(target_center_y - est_height * 0.5),
            width: max_width.round() as i32,
            placement: "left",
        },
    }
}

pub fn spotlight_compute_popover_json_impl(
    cutout_json: &str,
    vw: f64,
    vh: f64,
    pop_height: f64,
) -> String {
    let trimmed = cutout_json.trim();
    let cutout = if trimmed.is_empty() || trimmed == "null" {
        None
    } else {
        serde_json::from_str::<Value>(trimmed)
            .ok()
            .and_then(|v| serde_json::from_value::<CutoutRect>(v).ok())
    };
    let coords = compute_popover_coords(cutout.as_ref(), vw, vh, pop_height);
    serde_json::to_string(&coords).unwrap_or_else(|_| {
        r#"{"left":12,"top":12,"width":320,"placement":"center"}"#.to_string()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn centers_when_no_cutout_present() {
        let coords = compute_popover_coords(None, 1280.0, 800.0, 220.0);
        assert_eq!(coords.placement, "center");
        assert_eq!(coords.width, 380);
        assert_eq!(coords.left, 450);
    }

    #[test]
    fn places_below_on_desktop_when_room_exists_and_above_near_bottom() {
        let top_el = CutoutRect {
            x: 200.0,
            y: 40.0,
            width: 120.0,
            height: 44.0,
        };
        let c1 = compute_popover_coords(Some(&top_el), 1280.0, 800.0, 220.0);
        assert_eq!(c1.placement, "bottom");

        let bottom_el = CutoutRect {
            x: 200.0,
            y: 720.0,
            width: 120.0,
            height: 44.0,
        };
        let c2 = compute_popover_coords(Some(&bottom_el), 1280.0, 800.0, 220.0);
        assert_eq!(c2.placement, "top");
    }

    #[test]
    fn clamps_cleanly_on_375px_mobile_screen() {
        let el = CutoutRect {
            x: 16.0,
            y: 660.0,
            width: 340.0,
            height: 48.0,
        };
        let c = compute_popover_coords(Some(&el), 375.0, 740.0, 220.0);
        assert_eq!(c.placement, "top");
        assert!(c.left >= 12);
        assert!(c.left + c.width <= 375 - 12);
    }
}
