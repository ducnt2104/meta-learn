//! Safe Recursive-Descent Math Expression Evaluator & Pure Math/Physics Solvers.
//! Migrated 100% from frontend/src/labs-catalog/expr.ts and
//! frontend/src/components/labs/pureMathPhysicsEngine.ts.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::HashMap;

#[derive(Debug, Clone)]
enum Token {
    Num(f64),
    Id(String),
    Op(char),
    LParen,
    RParen,
    Comma,
}

fn tokenize(src: &str) -> Vec<Token> {
    let bytes = src.as_bytes();
    let n = bytes.len();
    let mut tokens = Vec::with_capacity(n / 2 + 4);
    let mut i = 0usize;

    while i < n {
        let ch = bytes[i];
        if ch <= b' ' {
            i += 1;
            continue;
        }
        if ch.is_ascii_digit() || (ch == b'.' && i + 1 < n && bytes[i + 1].is_ascii_digit()) {
            let mut j = i;
            while j < n && (bytes[j].is_ascii_digit() || bytes[j] == b'.') {
                j += 1;
            }
            if j < n && (bytes[j] == b'e' || bytes[j] == b'E') {
                let mut k = j + 1;
                if k < n && (bytes[k] == b'+' || bytes[k] == b'-') {
                    k += 1;
                }
                if k < n && bytes[k].is_ascii_digit() {
                    while k < n && bytes[k].is_ascii_digit() {
                        k += 1;
                    }
                    j = k;
                }
            }
            let val = src[i..j].parse::<f64>().unwrap_or(f64::NAN);
            tokens.push(Token::Num(val));
            i = j;
            continue;
        }
        if ch.is_ascii_alphabetic() || ch == b'_' {
            let mut j = i + 1;
            while j < n && (bytes[j].is_ascii_alphanumeric() || bytes[j] == b'_') {
                j += 1;
            }
            tokens.push(Token::Id(src[i..j].to_string()));
            i = j;
            continue;
        }
        if ch == b'*' && i + 1 < n && bytes[i + 1] == b'*' {
            tokens.push(Token::Op('^'));
            i += 2;
            continue;
        }
        if matches!(ch, b'+' | b'-' | b'*' | b'/' | b'^' | b'%') {
            tokens.push(Token::Op(ch as char));
            i += 1;
            continue;
        }
        if ch == b'(' {
            tokens.push(Token::LParen);
            i += 1;
            continue;
        }
        if ch == b')' {
            tokens.push(Token::RParen);
            i += 1;
            continue;
        }
        if ch == b',' {
            tokens.push(Token::Comma);
            i += 1;
            continue;
        }
        i += 1;
    }

    tokens
}

fn eval_func(name: &str, args: &[f64]) -> f64 {
    let a0 = args.first().copied().unwrap_or(f64::NAN);
    let a1 = args.get(1).copied().unwrap_or(f64::NAN);
    let a2 = args.get(2).copied().unwrap_or(f64::NAN);

    match name {
        "sin" => a0.sin(),
        "cos" => a0.cos(),
        "tan" => a0.tan(),
        "asin" => a0.clamp(-1.0, 1.0).asin(),
        "acos" => a0.clamp(-1.0, 1.0).acos(),
        "atan" => a0.atan(),
        "atan2" => a0.atan2(a1),
        "sinh" => a0.sinh(),
        "cosh" => a0.cosh(),
        "tanh" => a0.tanh(),
        "sqrt" => {
            if a0 < 0.0 {
                f64::NAN
            } else {
                a0.sqrt()
            }
        }
        "cbrt" => a0.cbrt(),
        "abs" => a0.abs(),
        "exp" => a0.exp(),
        "ln" | "log" => {
            if a0 <= 0.0 {
                f64::NAN
            } else {
                a0.ln()
            }
        }
        "log10" => {
            if a0 <= 0.0 {
                f64::NAN
            } else {
                a0.log10()
            }
        }
        "log2" => {
            if a0 <= 0.0 {
                f64::NAN
            } else {
                a0.log2()
            }
        }
        "floor" => a0.floor(),
        "ceil" => a0.ceil(),
        "round" => a0.round(),
        "sign" => {
            if a0.is_nan() {
                f64::NAN
            } else if a0 > 0.0 {
                1.0
            } else if a0 < 0.0 {
                -1.0
            } else {
                0.0
            }
        }
        "pow" => a0.powf(a1),
        "min" => args.iter().copied().fold(f64::INFINITY, f64::min),
        "max" => args.iter().copied().fold(f64::NEG_INFINITY, f64::max),
        "clamp" => a0.clamp(a1.min(a2), a1.max(a2)),
        "deg" => a0 * 180.0 / std::f64::consts::PI,
        "rad" => a0 * std::f64::consts::PI / 180.0,
        "step" => {
            if a0 >= 0.0 {
                1.0
            } else {
                0.0
            }
        }
        _ => f64::NAN,
    }
}

struct Parser<'a> {
    tokens: &'a [Token],
    pos: usize,
    vars: &'a HashMap<String, f64>,
}

impl<'a> Parser<'a> {
    fn peek(&self) -> Option<&'a Token> {
        self.tokens.get(self.pos)
    }

    fn parse_add_sub(&mut self) -> f64 {
        let mut left = self.parse_mul_div();
        loop {
            match self.peek() {
                Some(Token::Op('+')) => {
                    self.pos += 1;
                    left += self.parse_mul_div();
                }
                Some(Token::Op('-')) => {
                    self.pos += 1;
                    left -= self.parse_mul_div();
                }
                _ => break,
            }
        }
        left
    }

    fn parse_mul_div(&mut self) -> f64 {
        let mut left = self.parse_unary();
        loop {
            match self.peek() {
                Some(Token::Op('*')) => {
                    self.pos += 1;
                    left *= self.parse_unary();
                }
                Some(Token::Op('/')) => {
                    self.pos += 1;
                    let right = self.parse_unary();
                    left = if right.abs() < 1e-12 {
                        f64::NAN
                    } else {
                        left / right
                    };
                }
                Some(Token::Op('%')) => {
                    self.pos += 1;
                    let right = self.parse_unary();
                    left = if right.abs() < 1e-12 {
                        f64::NAN
                    } else {
                        left % right
                    };
                }
                _ => break,
            }
        }
        left
    }

    fn parse_unary(&mut self) -> f64 {
        match self.peek() {
            Some(Token::Op('+')) => {
                self.pos += 1;
                self.parse_unary()
            }
            Some(Token::Op('-')) => {
                self.pos += 1;
                -self.parse_unary()
            }
            _ => self.parse_pow(),
        }
    }

    fn parse_pow(&mut self) -> f64 {
        let base = self.parse_primary();
        if matches!(self.peek(), Some(Token::Op('^'))) {
            self.pos += 1;
            let exp = self.parse_unary();
            return base.powf(exp);
        }
        base
    }

    fn parse_primary(&mut self) -> f64 {
        match self.peek() {
            Some(Token::Num(v)) => {
                let val = *v;
                self.pos += 1;
                val
            }
            Some(Token::Id(name)) => {
                let id = name.as_str();
                self.pos += 1;
                if matches!(self.peek(), Some(Token::LParen)) {
                    self.pos += 1;
                    let mut args = Vec::with_capacity(4);
                    if !matches!(self.peek(), Some(Token::RParen) | None) {
                        args.push(self.parse_add_sub());
                        while matches!(self.peek(), Some(Token::Comma)) {
                            self.pos += 1;
                            args.push(self.parse_add_sub());
                        }
                    }
                    if matches!(self.peek(), Some(Token::RParen)) {
                        self.pos += 1;
                    }
                    let lower = id.to_ascii_lowercase();
                    return eval_func(&lower, &args);
                }
                if let Some(&v) = self.vars.get(id) {
                    return v;
                }
                match id {
                    "pi" | "PI" => std::f64::consts::PI,
                    "e" | "E" => std::f64::consts::E,
                    _ => f64::NAN,
                }
            }
            Some(Token::LParen) => {
                self.pos += 1;
                let v = self.parse_add_sub();
                if matches!(self.peek(), Some(Token::RParen)) {
                    self.pos += 1;
                }
                v
            }
            _ => f64::NAN,
        }
    }
}

thread_local! {
    static TOKEN_CACHE: RefCell<HashMap<String, Vec<Token>>> = RefCell::new(HashMap::with_capacity(256));
}

/// Evaluates an expression and returns `Option<f64>` (`None` if invalid/NaN/infinite).
pub fn eval_expr_opt(expr: &str, vars: &HashMap<String, f64>) -> Option<f64> {
    let trimmed = expr.trim();
    if trimmed.is_empty() {
        return None;
    }
    let out = TOKEN_CACHE.with(|cache_cell| {
        let mut cache = cache_cell.borrow_mut();
        if !cache.contains_key(trimmed) {
            if cache.len() > 1500 {
                cache.clear();
            }
            cache.insert(trimmed.to_string(), tokenize(trimmed));
        }
        let tokens = cache.get(trimmed).expect("cached tokens");
        if tokens.is_empty() {
            return f64::NAN;
        }
        let mut parser = Parser {
            tokens,
            pos: 0,
            vars,
        };
        parser.parse_add_sub()
    });
    if out.is_finite() {
        Some(out)
    } else {
        None
    }
}

/// Always returns a finite `f64` (never NaN or Infinity) for safe WASM consumption.
pub fn labs_eval_expr_impl(expr: &str, vars_json: &str) -> f64 {
    let vars: HashMap<String, f64> = if vars_json.trim().is_empty() {
        HashMap::new()
    } else {
        match serde_json::from_str::<Value>(vars_json) {
            Ok(Value::Object(map)) => map
                .into_iter()
                .filter_map(|(k, v)| v.as_f64().filter(|n| n.is_finite()).map(|n| (k, n)))
                .collect(),
            _ => HashMap::new(),
        }
    };
    let val = eval_expr_opt(expr, &vars).unwrap_or(0.0);
    if val.is_finite() {
        if val == 0.0 {
            0.0 // normalize -0.0 to 0.0
        } else {
            val
        }
    } else {
        0.0
    }
}

// ============================================================================
// Pure Math & Physics Solvers (1:1 parity with pureMathPhysicsEngine.ts)
// ============================================================================

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuadraticAnalysis {
    pub valid: bool,
    pub a: f64,
    pub b: f64,
    pub c: f64,
    pub discriminant: f64,
    pub vertex_x: f64,
    pub vertex_y: f64,
    pub axis_of_symmetry: f64,
    pub opens_up: bool,
    pub roots: Vec<f64>,
    pub sign_summary: String,
}

pub fn analyze_quadratic(a: f64, b: f64, c: f64) -> QuadraticAnalysis {
    if !a.is_finite() || !b.is_finite() || !c.is_finite() || a.abs() < 1e-9 {
        let roots = if b.is_finite() && c.is_finite() && b.abs() > 1e-9 {
            vec![-c / b]
        } else {
            Vec::new()
        };
        return QuadraticAnalysis {
            valid: false,
            a: if a.is_finite() { a } else { 0.0 },
            b: if b.is_finite() { b } else { 0.0 },
            c: if c.is_finite() { c } else { 0.0 },
            discriminant: 0.0,
            vertex_x: 0.0,
            vertex_y: if c.is_finite() { c } else { 0.0 },
            axis_of_symmetry: 0.0,
            opens_up: true,
            roots,
            sign_summary: "Hàm bậc nhất (a = 0)".into(),
        };
    }

    let discriminant = b * b - 4.0 * a * c;
    let vertex_x = -b / (2.0 * a);
    let vertex_y = -discriminant / (4.0 * a);
    let opens_up = a > 0.0;

    let mut roots = Vec::with_capacity(2);
    if discriminant.abs() < 1e-9 {
        roots.push(vertex_x);
    } else if discriminant > 0.0 {
        let sqrt_d = discriminant.sqrt();
        let r1 = (-b - sqrt_d) / (2.0 * a);
        let r2 = (-b + sqrt_d) / (2.0 * a);
        roots.push(r1.min(r2));
        roots.push(r1.max(r2));
    }

    let sign_summary = if discriminant < -1e-9 {
        if opens_up {
            "Δ < 0, a > 0 ⇒ f(x) > 0 với mọi x ∈ ℝ"
        } else {
            "Δ < 0, a < 0 ⇒ f(x) < 0 với mọi x ∈ ℝ"
        }
    } else if discriminant.abs() <= 1e-9 {
        if opens_up {
            "Δ = 0, a > 0 ⇒ f(x) ≥ 0 với mọi x ∈ ℝ (bằng 0 tại đỉnh)"
        } else {
            "Δ = 0, a < 0 ⇒ f(x) ≤ 0 với mọi x ∈ ℝ (bằng 0 tại đỉnh)"
        }
    } else {
        "Δ > 0 ⇒ Trong khoảng 2 nghiệm trái dấu a, ngoài khoảng cùng dấu a"
    };

    QuadraticAnalysis {
        valid: true,
        a,
        b,
        c,
        discriminant,
        vertex_x,
        vertex_y,
        axis_of_symmetry: vertex_x,
        opens_up,
        roots,
        sign_summary: sign_summary.to_string(),
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct CubicExtremum {
    pub kind: &'static str,
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CubicAnalysis {
    pub valid: bool,
    pub inflection_x: f64,
    pub inflection_y: f64,
    pub extrema: Vec<CubicExtremum>,
}

pub fn analyze_cubic(a: f64, b: f64, c: f64, d: f64) -> CubicAnalysis {
    if !a.is_finite() || a.abs() < 1e-9 {
        return CubicAnalysis {
            valid: false,
            inflection_x: 0.0,
            inflection_y: if d.is_finite() { d } else { 0.0 },
            extrema: Vec::new(),
        };
    }
    let eval_fn = |x: f64| ((a * x + b) * x + c) * x + d;
    let inflection_x = -b / (3.0 * a);
    let inflection_y = eval_fn(inflection_x);

    let delta_prime = b * b - 3.0 * a * c;
    let mut extrema = Vec::with_capacity(2);
    if delta_prime > 1e-9 {
        let s = delta_prime.sqrt();
        let mut xs = [(-b - s) / (3.0 * a), (-b + s) / (3.0 * a)];
        xs.sort_by(|u, v| u.total_cmp(v));
        for x in xs {
            let f2 = 6.0 * a * x + 2.0 * b;
            extrema.push(CubicExtremum {
                kind: if f2 < 0.0 { "max" } else { "min" },
                x,
                y: eval_fn(x),
            });
        }
    }

    CubicAnalysis {
        valid: true,
        inflection_x,
        inflection_y,
        extrema,
    }
}

fn get_f64(v: &Value, keys: &[&str], default: f64) -> f64 {
    for k in keys {
        if let Some(n) = v.get(*k).and_then(Value::as_f64) {
            if n.is_finite() {
                return n;
            }
        }
    }
    default
}

#[derive(Debug, Clone, Deserialize)]
struct SolveSolidInput {
    #[serde(default)]
    kind: String,
    #[serde(alias = "radiusOrSide", alias = "r", alias = "side", default)]
    radius_or_side: f64,
    #[serde(alias = "h", default)]
    height: Option<f64>,
}

pub fn labs_math_physics_solve_json_impl(op: &str, params_json: &str) -> String {
    let p: Value = serde_json::from_str(params_json).unwrap_or_else(|_| json!({}));
    let op_norm = op.trim().to_ascii_lowercase();

    let out = match op_norm.as_str() {
        "analyze_quadratic" | "quadratic" => {
            let a = get_f64(&p, &["a"], 1.0);
            let b = get_f64(&p, &["b"], 0.0);
            let c = get_f64(&p, &["c"], 0.0);
            serde_json::to_value(analyze_quadratic(a, b, c)).unwrap_or_else(|_| json!({}))
        }
        "quadratic_from_vertex" | "vertex_to_coeffs" => {
            let a = get_f64(&p, &["a"], 1.0);
            let safe_a = if a.abs() < 1e-6 { 1.0 } else { a };
            let vx = get_f64(&p, &["vertexX", "vertex_x", "vx"], 0.0);
            let vy = get_f64(&p, &["vertexY", "vertex_y", "vy"], 0.0);
            let b = -2.0 * safe_a * vx;
            let c = safe_a * vx * vx + vy;
            json!({ "a": safe_a, "b": b, "c": c })
        }
        "numerical_derivative" | "derivative" => {
            let expr = p.get("expr").and_then(Value::as_str).unwrap_or("x^2");
            let x = get_f64(&p, &["x"], 0.0);
            let h = get_f64(&p, &["h"], 1e-4).abs().max(1e-6);
            let mut vars: HashMap<String, f64> = p
                .get("vars")
                .and_then(Value::as_object)
                .map(|m| {
                    m.iter()
                        .filter_map(|(k, v)| v.as_f64().filter(|n| n.is_finite()).map(|n| (k.clone(), n)))
                        .collect()
                })
                .unwrap_or_default();
            vars.insert("x".into(), x);
            let fx = eval_expr_opt(expr, &vars).unwrap_or(0.0);
            vars.insert("x".into(), x + h);
            let f_plus = eval_expr_opt(expr, &vars);
            vars.insert("x".into(), x - h);
            let f_minus = eval_expr_opt(expr, &vars);
            let deriv = match (f_plus, f_minus) {
                (Some(fp), Some(fm)) => {
                    let d = (fp - fm) / (2.0 * h);
                    if d.is_finite() { d } else { 0.0 }
                }
                _ => 0.0,
            };
            json!({ "x": x, "h": h, "fx": fx, "derivative": deriv })
        }
        "analyze_cubic" | "cubic" => {
            let a = get_f64(&p, &["a"], 1.0);
            let b = get_f64(&p, &["b"], 0.0);
            let c = get_f64(&p, &["c"], 0.0);
            let d = get_f64(&p, &["d"], 0.0);
            serde_json::to_value(analyze_cubic(a, b, c, d)).unwrap_or_else(|_| json!({}))
        }
        "projectile" | "projectile_motion" => {
            let v0 = get_f64(&p, &["v0"], 20.0).max(0.0);
            let angle_deg = get_f64(&p, &["angleDeg", "angle_deg", "angle"], 45.0);
            let g = get_f64(&p, &["g"], 9.81).max(0.1);
            let h0 = get_f64(&p, &["h0"], 0.0).max(0.0);
            let rad = angle_deg * std::f64::consts::PI / 180.0;
            let vx = v0 * rad.cos();
            let vy = v0 * rad.sin();
            let flight_time = (vy + (vy * vy + 2.0 * g * h0).max(0.0).sqrt()) / g;
            let t_peak = (vy / g).max(0.0);
            let max_height = h0 + vy * t_peak - 0.5 * g * t_peak * t_peak;
            let range = vx * flight_time;
            let t_query = get_f64(&p, &["t"], 0.0).clamp(0.0, flight_time);
            let px = vx * t_query;
            let py = (h0 + vy * t_query - 0.5 * g * t_query * t_query).max(0.0);
            let pvy = vy - g * t_query;
            json!({
                "vx": vx,
                "vy": vy,
                "flightTime": flight_time,
                "maxHeight": max_height,
                "range": range,
                "point": { "t": t_query, "x": px, "y": py, "vx": vx, "vy": pvy }
            })
        }
        "spring_harmonic" | "harmonic" => {
            let m = get_f64(&p, &["massKg", "mass_kg", "m"], 1.0).max(1e-4);
            let k = get_f64(&p, &["stiffnessK", "stiffness_k", "k"], 10.0).max(1e-4);
            let amp = get_f64(&p, &["amplitudeM", "amplitude_m", "A", "amplitude"], 0.1).abs();
            let phase = get_f64(&p, &["phaseRad", "phase_rad", "phi", "phase"], 0.0);
            let t = get_f64(&p, &["tSec", "t_sec", "t"], 0.0);
            let omega = (k / m).sqrt();
            let period = 2.0 * std::f64::consts::PI / omega;
            let frequency = 1.0 / period;
            let arg = omega * t + phase;
            let x = amp * arg.cos();
            let v = -amp * omega * arg.sin();
            let a = -omega * omega * x;
            let ke = 0.5 * m * v * v;
            let pe = 0.5 * k * x * x;
            let te = 0.5 * k * amp * amp;
            json!({
                "omega": omega,
                "period": period,
                "frequency": frequency,
                "x": x,
                "v": v,
                "a": a,
                "kineticEnergy": ke,
                "potentialEnergy": pe,
                "totalEnergy": te
            })
        }
        "ohms_circuit" | "ohm" => {
            let u = get_f64(&p, &["voltageV", "voltage_v", "u", "v"], 12.0).max(0.0);
            let r1 = get_f64(&p, &["r1Ohm", "r1_ohm", "r1"], 4.0).max(1e-3);
            let r2 = get_f64(&p, &["r2Ohm", "r2_ohm", "r2"], 6.0).max(1e-3);
            let mode = p.get("mode").and_then(Value::as_str).unwrap_or("series");
            if mode.eq_ignore_ascii_case("parallel") {
                let r_total = (r1 * r2) / (r1 + r2);
                let i1 = u / r1;
                let i2 = u / r2;
                let i_total = i1 + i2;
                json!({
                    "rTotal": r_total,
                    "currentTotal": i_total,
                    "powerTotal": u * i_total,
                    "v1": u,
                    "v2": u,
                    "i1": i1,
                    "i2": i2
                })
            } else {
                let r_total = r1 + r2;
                let i_total = u / r_total;
                json!({
                    "rTotal": r_total,
                    "currentTotal": i_total,
                    "powerTotal": u * i_total,
                    "v1": i_total * r1,
                    "v2": i_total * r2,
                    "i1": i_total,
                    "i2": i_total
                })
            }
        }
        "thin_lens" | "lens" => {
            let f = get_f64(&p, &["focalLengthCm", "focal_length_cm", "f"], 15.0);
            let d = get_f64(&p, &["objectDistCm", "object_dist_cm", "d"], 30.0).max(1e-4);
            if (d - f).abs() < 1e-6 {
                json!({
                    "dPrimeCm": null,
                    "magnification": null,
                    "isReal": false,
                    "isInverted": false,
                    "atFocus": true
                })
            } else {
                let d_prime = (d * f) / (d - f);
                let mag = -d_prime / d;
                json!({
                    "dPrimeCm": d_prime,
                    "magnification": mag,
                    "isReal": d_prime > 0.0,
                    "isInverted": mag < 0.0,
                    "atFocus": false
                })
            }
        }
        "solid_geometry" | "solid" => {
            let inp: SolveSolidInput = serde_json::from_value(p).unwrap_or(SolveSolidInput {
                kind: "cube".into(),
                radius_or_side: 1.0,
                height: None,
            });
            let r = inp.radius_or_side.max(0.0);
            let h = inp.height.unwrap_or(r).max(0.0);
            let pi = std::f64::consts::PI;
            let (volume, surface_area) = match inp.kind.trim().to_ascii_lowercase().as_str() {
                "cube" => (r * r * r, 6.0 * r * r),
                "pyramid" => {
                    let slant = (r / 2.0).hypot(h);
                    ((r * r * h) / 3.0, r * r + 2.0 * r * slant)
                }
                "prism" => {
                    let base = (3.0_f64.sqrt() / 4.0) * r * r;
                    (base * h, 2.0 * base + 3.0 * r * h)
                }
                "cylinder" => (pi * r * r * h, 2.0 * pi * r * (r + h)),
                "cone" => {
                    let slant = r.hypot(h);
                    ((pi * r * r * h) / 3.0, pi * r * (r + slant))
                }
                "sphere" => ((4.0 / 3.0) * pi * r * r * r, 4.0 * pi * r * r),
                _ => (r * r * r, 6.0 * r * r),
            };
            json!({
                "kind": inp.kind,
                "volume": volume,
                "surfaceArea": surface_area,
                "surface_area": surface_area
            })
        }
        _ => json!({ "error": format!("Unsupported math/physics op: {op}") }),
    };

    serde_json::to_string(&out).unwrap_or_else(|e| json!({ "error": e.to_string() }).to_string())
}
