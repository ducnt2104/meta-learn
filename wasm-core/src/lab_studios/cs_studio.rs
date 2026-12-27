//! Computer Science Studio Engine (`cs_studio.rs`):
//! - Dynamic Programming step-by-step traces (`knapsack`, `lis`, `lcs`, `coin_change`, `grid`)
//! - Graph traversal & shortest-path traces (`bfs`, `dfs`, `dijkstra`)
//! - Sorting & search traces (`quicksort`, `mergesort`, `heapsort`, `bubblesort`, `binary_search`)
//! - Segment Tree range sum query & point update traces
//! - Combinational/Sequential Logic Circuits & 5-Stage von Neumann CPU Pipeline

use serde::Serialize;
use serde_json::{json, Value};
use std::collections::{BTreeMap, VecDeque};

/* ============================================================================
   1. DYNAMIC PROGRAMMING STEP-BY-STEP SOLVER
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct DpStepFrame {
    pub table: Vec<Vec<i64>>,
    pub row_labels: Vec<String>,
    pub col_labels: Vec<String>,
    pub cur: [usize; 2],
    pub sources: Vec<[usize; 2]>,
    pub note: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DpTraceOutput {
    pub problem: String,
    pub steps: Vec<DpStepFrame>,
    pub optimal_value: i64,
    pub reconstructed: Value,
    pub code_cpp: &'static str,
    pub code_py: &'static str,
}

fn parse_i64_vec(v: Option<&Value>, fallback: &[i64], max_len: usize) -> Vec<i64> {
    if let Some(arr) = v.and_then(Value::as_array) {
        let parsed: Vec<i64> = arr
            .iter()
            .filter_map(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f.round() as i64)))
            .take(max_len)
            .collect();
        if !parsed.is_empty() {
            return parsed;
        }
    }
    fallback.to_vec()
}

pub fn lab_cs_dp_steps_json_impl(problem: &str, params_json: &str) -> String {
    let params: Value = serde_json::from_str(params_json).unwrap_or_else(|_| json!({}));
    let prob = problem.trim().to_ascii_lowercase();
    let mut steps = Vec::new();

    let out = match prob.as_str() {
        "lis" => {
            let a = parse_i64_vec(params.get("array"), &[3, 1, 5, 2, 6, 4, 9], 20);
            let n = a.len();
            let mut dp = vec![vec![1i64; n]];
            let mut parent = vec![None::<usize>; n];
            let row_labels = vec!["dp".to_string()];
            let col_labels: Vec<String> = a
                .iter()
                .enumerate()
                .map(|(i, v)| format!("a[{i}]={v}"))
                .collect();

            for i in 0..n {
                let mut best = 1i64;
                let mut srcs = Vec::new();
                for j in 0..i {
                    if a[j] < a[i] {
                        srcs.push([0, j]);
                        if dp[0][j] + 1 > best {
                            best = dp[0][j] + 1;
                            parent[i] = Some(j);
                        }
                    }
                }
                dp[0][i] = best;
                steps.push(DpStepFrame {
                    table: dp.clone(),
                    row_labels: row_labels.clone(),
                    col_labels: col_labels.clone(),
                    cur: [0, i],
                    sources: srcs,
                    note: format!("i={i} (a[i]={}): Độ dài dãy con tăng kết thúc tại i = {best}", a[i]),
                });
            }

            let (mut end_idx, mut best_len) = (0usize, 0i64);
            for (i, &val) in dp[0].iter().enumerate() {
                if val > best_len {
                    best_len = val;
                    end_idx = i;
                }
            }
            let mut seq = Vec::new();
            if n > 0 {
                let mut cur = Some(end_idx);
                while let Some(idx) = cur {
                    seq.push(a[idx]);
                    cur = parent[idx];
                }
                seq.reverse();
            }

            DpTraceOutput {
                problem: "lis".to_string(),
                steps,
                optimal_value: best_len,
                reconstructed: json!(seq),
                code_cpp: "vector<int> dp(n, 1);\nfor (int i = 0; i < n; i++)\n  for (int j = 0; j < i; j++)\n    if (a[j] < a[i]) dp[i] = max(dp[i], dp[j] + 1);",
                code_py: "dp = [1] * len(a)\nfor i in range(len(a)):\n    for j in range(i):\n        if a[j] < a[i]:\n            dp[i] = max(dp[i], dp[j] + 1)",
            }
        }
        "lcs" => {
            let sa = params
                .get("seq_a")
                .or_else(|| params.get("a"))
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or("ABCBD");
            let sb = params
                .get("seq_b")
                .or_else(|| params.get("b"))
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or("BDCAB");
            let ca: Vec<char> = sa.chars().take(14).collect();
            let cb: Vec<char> = sb.chars().take(14).collect();
            let m = ca.len();
            let n = cb.len();
            let mut dp = vec![vec![0i64; n + 1]; m + 1];
            let mut row_labels = vec!["∅".to_string()];
            row_labels.extend(ca.iter().map(|c| c.to_string()));
            let mut col_labels = vec!["∅".to_string()];
            col_labels.extend(cb.iter().map(|c| c.to_string()));

            for i in 1..=m {
                for j in 1..=n {
                    if ca[i - 1] == cb[j - 1] {
                        dp[i][j] = dp[i - 1][j - 1] + 1;
                        steps.push(DpStepFrame {
                            table: dp.clone(),
                            row_labels: row_labels.clone(),
                            col_labels: col_labels.clone(),
                            cur: [i, j],
                            sources: vec![[i - 1, j - 1]],
                            note: format!(
                                "'{}' == '{}' → dp[{i}][{j}] = dp[{}][{}] + 1 = {}",
                                ca[i - 1],
                                cb[j - 1],
                                i - 1,
                                j - 1,
                                dp[i][j]
                            ),
                        });
                    } else {
                        dp[i][j] = dp[i - 1][j].max(dp[i][j - 1]);
                        steps.push(DpStepFrame {
                            table: dp.clone(),
                            row_labels: row_labels.clone(),
                            col_labels: col_labels.clone(),
                            cur: [i, j],
                            sources: vec![[i - 1, j], [i, j - 1]],
                            note: format!(
                                "'{}' != '{}' → max({}, {}) = {}",
                                ca[i - 1],
                                cb[j - 1],
                                dp[i - 1][j],
                                dp[i][j - 1],
                                dp[i][j]
                            ),
                        });
                    }
                }
            }

            let mut i = m;
            let mut j = n;
            let mut lcs_chars = Vec::new();
            while i > 0 && j > 0 {
                if ca[i - 1] == cb[j - 1] {
                    lcs_chars.push(ca[i - 1]);
                    i -= 1;
                    j -= 1;
                } else if dp[i - 1][j] >= dp[i][j - 1] {
                    i -= 1;
                } else {
                    j -= 1;
                }
            }
            lcs_chars.reverse();
            let lcs_str: String = lcs_chars.into_iter().collect();

            DpTraceOutput {
                problem: "lcs".to_string(),
                steps,
                optimal_value: dp[m][n],
                reconstructed: json!(lcs_str),
                code_cpp: "for (int i = 1; i <= m; i++)\n  for (int j = 1; j <= n; j++)\n    if (A[i-1] == B[j-1]) dp[i][j] = dp[i-1][j-1] + 1;\n    else dp[i][j] = max(dp[i-1][j], dp[i][j-1]);",
                code_py: "for i in range(1, m + 1):\n    for j in range(1, n + 1):\n        if A[i-1] == B[j-1]: dp[i][j] = dp[i-1][j-1] + 1\n        else: dp[i][j] = max(dp[i-1][j], dp[i][j-1])",
            }
        }
        "coin_change" => {
            let coins: Vec<usize> = parse_i64_vec(params.get("coins"), &[1, 3, 4], 10)
                .into_iter()
                .filter(|&c| c > 0)
                .map(|c| (c as usize).min(50))
                .collect();
            let coins = if coins.is_empty() { vec![1, 3, 4] } else { coins };
            let amount = params
                .get("amount")
                .and_then(Value::as_u64)
                .unwrap_or(6)
                .clamp(1, 30) as usize;
            let inf = (amount + 1) as i64;
            let mut dp = vec![vec![inf; amount + 1]];
            dp[0][0] = 0;
            let mut choice = vec![0usize; amount + 1];
            let row_labels = vec!["Số xu ít nhất".to_string()];
            let col_labels: Vec<String> = (0..=amount).map(|x| x.to_string()).collect();

            for s in 1..=amount {
                let mut srcs = Vec::new();
                for &c in &coins {
                    if c <= s && dp[0][s - c] < inf {
                        srcs.push([0, s - c]);
                        if dp[0][s - c] + 1 < dp[0][s] {
                            dp[0][s] = dp[0][s - c] + 1;
                            choice[s] = c;
                        }
                    }
                }
                let display_row: Vec<i64> = dp[0]
                    .iter()
                    .map(|&v| if v >= inf { -1 } else { v })
                    .collect();
                let note = if dp[0][s] < inf {
                    format!(
                        "Tổng {s}: Cần ít nhất {} đồng xu (dùng mệnh giá {})",
                        dp[0][s], choice[s]
                    )
                } else {
                    format!("Tổng {s}: Chưa thể đổi được từ các mệnh giá hiện có")
                };
                steps.push(DpStepFrame {
                    table: vec![display_row],
                    row_labels: row_labels.clone(),
                    col_labels: col_labels.clone(),
                    cur: [0, s],
                    sources: srcs,
                    note,
                });
            }

            let mut used_coins = Vec::new();
            let opt = if dp[0][amount] < inf {
                let mut rem = amount;
                while rem > 0 && choice[rem] > 0 {
                    used_coins.push(choice[rem]);
                    rem -= choice[rem];
                }
                dp[0][amount]
            } else {
                -1
            };

            DpTraceOutput {
                problem: "coin_change".to_string(),
                steps,
                optimal_value: opt,
                reconstructed: json!(used_coins),
                code_cpp: "vector<int> dp(S + 1, INF); dp[0] = 0;\nfor (int s = 1; s <= S; s++)\n  for (int c : coins)\n    if (c <= s) dp[s] = min(dp[s], dp[s - c] + 1);",
                code_py: "dp = [INF] * (S + 1); dp[0] = 0\nfor s in range(1, S + 1):\n    for c in coins:\n        if c <= s:\n            dp[s] = min(dp[s], dp[s - c] + 1)",
            }
        }
        "grid" => {
            let g = vec![
                vec![1i64, 3, 1, 2],
                vec![2, 5, 1, 4],
                vec![4, 2, 1, 1],
            ];
            let r_cnt = g.len();
            let c_cnt = g[0].len();
            let mut dp = vec![vec![0i64; c_cnt]; r_cnt];
            let row_labels: Vec<String> = (0..r_cnt).map(|r| format!("r{r}")).collect();
            let col_labels: Vec<String> = (0..c_cnt).map(|c| format!("c{c}")).collect();

            for i in 0..r_cnt {
                for j in 0..c_cnt {
                    let mut srcs = Vec::new();
                    if i == 0 && j == 0 {
                        dp[i][j] = g[0][0];
                    } else if i == 0 {
                        dp[i][j] = dp[i][j - 1] + g[i][j];
                        srcs.push([i, j - 1]);
                    } else if j == 0 {
                        dp[i][j] = dp[i - 1][j] + g[i][j];
                        srcs.push([i - 1, j]);
                    } else {
                        dp[i][j] = dp[i - 1][j].min(dp[i][j - 1]) + g[i][j];
                        srcs.push([i - 1, j]);
                        srcs.push([i, j - 1]);
                    }
                    steps.push(DpStepFrame {
                        table: dp.clone(),
                        row_labels: row_labels.clone(),
                        col_labels: col_labels.clone(),
                        cur: [i, j],
                        sources: srcs,
                        note: format!(
                            "Ô ({i},{j}) chi phí {} → tổng đường đi nhỏ nhất = {}",
                            g[i][j], dp[i][j]
                        ),
                    });
                }
            }

            DpTraceOutput {
                problem: "grid".to_string(),
                steps,
                optimal_value: dp[r_cnt - 1][c_cnt - 1],
                reconstructed: json!([[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 3]]),
                code_cpp: "for (int i = 0; i < r; i++)\n  for (int j = 0; j < c; j++)\n    dp[i][j] = g[i][j] + (i==0 && j==0 ? 0 : min(up, left));",
                code_py: "for i in range(r):\n    for j in range(c):\n        dp[i][j] = g[i][j] + (0 if i==0 and j==0 else min(up, left))",
            }
        }
        _ => {
            // Default: 0/1 Knapsack
            let wt: Vec<usize> = parse_i64_vec(params.get("weights"), &[1, 2, 3], 12)
                .into_iter()
                .map(|x| x.clamp(1, 20) as usize)
                .collect();
            let mut val = parse_i64_vec(params.get("values"), &[6, 10, 12], 12);
            while val.len() < wt.len() {
                val.push(5);
            }
            let cap = params
                .get("capacity")
                .and_then(Value::as_u64)
                .unwrap_or(5)
                .clamp(1, 24) as usize;
            let n = wt.len();
            let mut dp = vec![vec![0i64; cap + 1]; n + 1];
            let mut row_labels = vec!["0".to_string()];
            for i in 0..n {
                row_labels.push(format!("i{}({},{})", i + 1, wt[i], val[i]));
            }
            let col_labels: Vec<String> = (0..=cap).map(|w| w.to_string()).collect();

            for i in 1..=n {
                for w in 0..=cap {
                    let mut srcs = vec![[i - 1, w]];
                    let mut best = dp[i - 1][w];
                    let mut note = format!("dp[{i}][{w}] = dp[{}][{w}] = {best}", i - 1);
                    if w >= wt[i - 1] {
                        srcs.push([i - 1, w - wt[i - 1]]);
                        let take = dp[i - 1][w - wt[i - 1]] + val[i - 1];
                        if take > best {
                            best = take;
                            note = format!(
                                "Chọn vật {i}: max({}, dp[{}][{}] + {}) = {best}",
                                dp[i - 1][w],
                                i - 1,
                                w - wt[i - 1],
                                val[i - 1]
                            );
                        }
                    }
                    dp[i][w] = best;
                    steps.push(DpStepFrame {
                        table: dp.clone(),
                        row_labels: row_labels.clone(),
                        col_labels: col_labels.clone(),
                        cur: [i, w],
                        sources: srcs,
                        note,
                    });
                }
            }

            let mut chosen = Vec::new();
            let mut rem_w = cap;
            for i in (1..=n).rev() {
                if dp[i][rem_w] != dp[i - 1][rem_w] {
                    chosen.push(i);
                    rem_w = rem_w.saturating_sub(wt[i - 1]);
                }
            }
            chosen.reverse();

            DpTraceOutput {
                problem: "knapsack".to_string(),
                steps,
                optimal_value: dp[n][cap],
                reconstructed: json!(chosen),
                code_cpp: "for (int i = 1; i <= n; i++)\n  for (int w = 0; w <= W; w++) {\n    dp[i][w] = dp[i-1][w];\n    if (w >= wt[i-1])\n      dp[i][w] = max(dp[i][w], dp[i-1][w-wt[i-1]] + val[i-1]);\n  }",
                code_py: "for i in range(1, n + 1):\n    for w in range(W + 1):\n        dp[i][w] = dp[i-1][w]\n        if w >= wt[i-1]:\n            dp[i][w] = max(dp[i][w], dp[i-1][w-wt[i-1]] + val[i-1])",
            }
        }
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}

/* ============================================================================
   2. GRAPH TRAVERSAL & SHORTEST PATH (BFS, DFS, DIJKSTRA)
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct GraphNodePos {
    pub id: usize,
    pub label: String,
    pub x: f32,
    pub y: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct GraphEdgeSpec {
    pub u: usize,
    pub v: usize,
    pub w: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct GraphTraceStep {
    pub active: usize,
    pub visited: Vec<usize>,
    pub frontier: Vec<usize>,
    pub dist: Vec<Option<i64>>,
    pub parent: Vec<Option<usize>>,
    pub note: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct GraphTraceOutput {
    pub algo: String,
    pub node_count: usize,
    pub start_node: usize,
    pub target_node: usize,
    pub nodes: Vec<GraphNodePos>,
    pub edges: Vec<GraphEdgeSpec>,
    pub steps: Vec<GraphTraceStep>,
    pub shortest_path: Vec<usize>,
    pub total_cost: Option<i64>,
}

fn default_graph() -> (Vec<GraphNodePos>, Vec<GraphEdgeSpec>) {
    let nodes = vec![
        GraphNodePos { id: 0, label: "0".into(), x: 90.0, y: 155.0 },
        GraphNodePos { id: 1, label: "1".into(), x: 215.0, y: 65.0 },
        GraphNodePos { id: 2, label: "2".into(), x: 215.0, y: 245.0 },
        GraphNodePos { id: 3, label: "3".into(), x: 370.0, y: 65.0 },
        GraphNodePos { id: 4, label: "4".into(), x: 370.0, y: 245.0 },
        GraphNodePos { id: 5, label: "5".into(), x: 495.0, y: 155.0 },
    ];
    let raw_edges = [
        (0, 1, 4),
        (0, 2, 2),
        (1, 2, 1),
        (1, 3, 5),
        (2, 3, 8),
        (2, 4, 10),
        (3, 4, 2),
        (3, 5, 6),
        (4, 5, 3),
    ];
    let edges = raw_edges
        .into_iter()
        .map(|(u, v, w)| GraphEdgeSpec { u, v, w })
        .collect();
    (nodes, edges)
}

fn parse_graph(graph_json: &str) -> (usize, Vec<GraphNodePos>, Vec<GraphEdgeSpec>) {
    let (def_nodes, def_edges) = default_graph();
    let val: Value = match serde_json::from_str(graph_json) {
        Ok(v) => v,
        Err(_) => return (6, def_nodes, def_edges),
    };
    let Some(obj) = val.as_object() else {
        return (6, def_nodes, def_edges);
    };
    let Some(edge_arr) = obj.get("edges").and_then(Value::as_array) else {
        return (6, def_nodes, def_edges);
    };
    if edge_arr.is_empty() {
        return (6, def_nodes, def_edges);
    }

    let mut max_id = obj
        .get("node_count")
        .and_then(Value::as_u64)
        .unwrap_or(0)
        .saturating_sub(1) as usize;
    let mut edges = Vec::new();

    for e in edge_arr.iter().take(64) {
        if let Some(arr) = e.as_array() {
            if arr.len() >= 2 {
                let u = arr[0].as_u64().unwrap_or(0) as usize;
                let v = arr[1].as_u64().unwrap_or(0) as usize;
                let w = arr.get(2).and_then(Value::as_i64).unwrap_or(1).max(0);
                max_id = max_id.max(u).max(v);
                edges.push(GraphEdgeSpec { u, v, w });
            }
        } else if let Some(eo) = e.as_object() {
            let u = eo.get("u").and_then(Value::as_u64).unwrap_or(0) as usize;
            let v = eo.get("v").and_then(Value::as_u64).unwrap_or(0) as usize;
            let w = eo.get("w").and_then(Value::as_i64).unwrap_or(1).max(0);
            max_id = max_id.max(u).max(v);
            edges.push(GraphEdgeSpec { u, v, w });
        }
    }

    if edges.is_empty() || max_id >= 32 {
        return (6, def_nodes, def_edges);
    }
    let n = max_id + 1;
    let nodes: Vec<GraphNodePos> = (0..n)
        .map(|i| {
            let ang = (std::f32::consts::TAU * i as f32) / (n as f32);
            GraphNodePos {
                id: i,
                label: i.to_string(),
                x: 280.0 + 180.0 * ang.cos(),
                y: 155.0 + 100.0 * ang.sin(),
            }
        })
        .collect();
    (n, nodes, edges)
}

pub fn lab_cs_graph_trace_json_impl(
    algo: &str,
    start_node: usize,
    target_node: usize,
    graph_json: &str,
) -> String {
    let (n, nodes, edges) = parse_graph(graph_json);
    let s = start_node.min(n - 1);
    let t = target_node.min(n - 1);

    let mut adj: Vec<Vec<(usize, i64)>> = vec![Vec::new(); n];
    for e in &edges {
        if e.u < n && e.v < n {
            adj[e.u].push((e.v, e.w));
            adj[e.v].push((e.u, e.w));
        }
    }

    let algo_norm = algo.trim().to_ascii_lowercase();
    let mut steps = Vec::new();
    let mut dist: Vec<Option<i64>> = vec![None; n];
    let mut parent: Vec<Option<usize>> = vec![None; n];
    let mut visited_order = Vec::new();

    match algo_norm.as_str() {
        "bfs" => {
            let mut vis = vec![false; n];
            let mut q = VecDeque::new();
            vis[s] = true;
            dist[s] = Some(0);
            q.push_back(s);

            while let Some(u) = q.pop_front() {
                visited_order.push(u);
                let cur_d = dist[u].unwrap_or(0);
                for &(v, _) in &adj[u] {
                    if !vis[v] {
                        vis[v] = true;
                        dist[v] = Some(cur_d + 1);
                        parent[v] = Some(u);
                        q.push_back(v);
                    }
                }
                steps.push(GraphTraceStep {
                    active: u,
                    visited: visited_order.clone(),
                    frontier: q.iter().copied().collect(),
                    dist: dist.clone(),
                    parent: parent.clone(),
                    note: format!("Duyệt theo chiều rộng (BFS) thăm đỉnh {u} (mức = {cur_d})"),
                });
            }
        }
        "dfs" => {
            let mut vis = vec![false; n];
            let mut st = vec![s];
            dist[s] = Some(0);

            while let Some(u) = st.pop() {
                if vis[u] {
                    continue;
                }
                vis[u] = true;
                visited_order.push(u);
                let cur_d = dist[u].unwrap_or(0);
                for &(v, _) in adj[u].iter().rev() {
                    if !vis[v] {
                        if dist[v].is_none() {
                            dist[v] = Some(cur_d + 1);
                            parent[v] = Some(u);
                        }
                        st.push(v);
                    }
                }
                steps.push(GraphTraceStep {
                    active: u,
                    visited: visited_order.clone(),
                    frontier: st.clone(),
                    dist: dist.clone(),
                    parent: parent.clone(),
                    note: format!("Duyệt theo chiều sâu (DFS) đi sâu vào đỉnh {u}"),
                });
            }
        }
        _ => {
            // Dijkstra
            let mut used = vec![false; n];
            dist[s] = Some(0);

            for _ in 0..n {
                let mut best_u: Option<usize> = None;
                for i in 0..n {
                    if !used[i] {
                        if let Some(di) = dist[i] {
                            if best_u.map_or(true, |bu| di < dist[bu].unwrap_or(i64::MAX)) {
                                best_u = Some(i);
                            }
                        }
                    }
                }
                let Some(u) = best_u else { break };
                used[u] = true;
                visited_order.push(u);
                let du = dist[u].unwrap_or(0);

                for &(v, w) in &adj[u] {
                    if !used[v] {
                        let cand = du + w.max(0);
                        if dist[v].map_or(true, |dv| cand < dv) {
                            dist[v] = Some(cand);
                            parent[v] = Some(u);
                        }
                    }
                }

                let frontier: Vec<usize> = (0..n)
                    .filter(|&i| !used[i] && dist[i].is_some())
                    .collect();
                steps.push(GraphTraceStep {
                    active: u,
                    visited: visited_order.clone(),
                    frontier,
                    dist: dist.clone(),
                    parent: parent.clone(),
                    note: format!("Dijkstra chốt đỉnh {u} với khoảng cách ngắn nhất {du}"),
                });
            }
        }
    }

    let mut shortest_path = Vec::new();
    if dist[t].is_some() {
        let mut cur = Some(t);
        let mut guard = 0usize;
        while let Some(node) = cur {
            shortest_path.push(node);
            if node == s || guard > n {
                break;
            }
            cur = parent[node];
            guard += 1;
        }
        shortest_path.reverse();
        if shortest_path.first().copied() != Some(s) {
            shortest_path.clear();
        }
    }

    let out = GraphTraceOutput {
        algo: if matches!(algo_norm.as_str(), "bfs" | "dfs") {
            algo_norm
        } else {
            "dijkstra".to_string()
        },
        node_count: n,
        start_node: s,
        target_node: t,
        nodes,
        edges,
        steps,
        shortest_path,
        total_cost: dist[t],
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}

/* ============================================================================
   3. SORTING & BINARY SEARCH TRACE ENGINE
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct SortTraceStep {
    pub array: Vec<i64>,
    pub highlight_indices: Vec<usize>,
    pub pivot_index: Option<usize>,
    pub range: [usize; 2],
    pub note: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct SortTraceOutput {
    pub algo: String,
    pub initial: Vec<i64>,
    pub sorted: Vec<i64>,
    pub comparisons: usize,
    pub swaps: usize,
    pub target: Option<i64>,
    pub found_index: Option<usize>,
    pub steps: Vec<SortTraceStep>,
}

fn parse_sort_input(array_json: &str) -> (Vec<i64>, Option<i64>) {
    let default_arr = vec![42, 18, 75, 29, 91, 14, 63, 35, 58, 22];
    let Ok(val) = serde_json::from_str::<Value>(array_json) else {
        return (default_arr, None);
    };
    if let Some(arr) = val.as_array() {
        let parsed: Vec<i64> = arr
            .iter()
            .filter_map(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f.round() as i64)))
            .take(32)
            .collect();
        if !parsed.is_empty() {
            return (parsed, None);
        }
    } else if let Some(obj) = val.as_object() {
        let parsed = parse_i64_vec(obj.get("array"), &default_arr, 32);
        let target = obj
            .get("target")
            .and_then(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f.round() as i64)));
        return (parsed, target);
    }
    (default_arr, None)
}

pub fn lab_cs_sort_trace_json_impl(algo: &str, array_json: &str) -> String {
    let (initial, explicit_target) = parse_sort_input(array_json);
    let mut a = initial.clone();
    let n = a.len();
    let algo_norm = algo.trim().to_ascii_lowercase();
    let mut steps = Vec::new();
    let mut comparisons = 0usize;
    let mut swaps = 0usize;
    let mut found_index = None;
    let mut target = explicit_target;

    steps.push(SortTraceStep {
        array: a.clone(),
        highlight_indices: Vec::new(),
        pivot_index: None,
        range: [0, n.saturating_sub(1)],
        note: format!("Mảng ban đầu ({n} phần tử)"),
    });

    match algo_norm.as_str() {
        "mergesort" | "merge" => {
            fn merge_sort(
                a: &mut [i64],
                l: usize,
                r: usize,
                comps: &mut usize,
                swaps: &mut usize,
                steps: &mut Vec<SortTraceStep>,
            ) {
                if l >= r {
                    return;
                }
                let m = (l + r) / 2;
                merge_sort(a, l, m, comps, swaps, steps);
                merge_sort(a, m + 1, r, comps, swaps, steps);
                let left = a[l..=m].to_vec();
                let right = a[m + 1..=r].to_vec();
                let (mut i, mut j, mut k) = (0usize, 0usize, l);
                while i < left.len() && j < right.len() {
                    *comps += 1;
                    if left[i] <= right[j] {
                        a[k] = left[i];
                        i += 1;
                    } else {
                        a[k] = right[j];
                        j += 1;
                        *swaps += 1;
                    }
                    k += 1;
                }
                while i < left.len() {
                    a[k] = left[i];
                    i += 1;
                    k += 1;
                }
                while j < right.len() {
                    a[k] = right[j];
                    j += 1;
                    k += 1;
                }
                steps.push(SortTraceStep {
                    array: a.to_vec(),
                    highlight_indices: (l..=r).collect(),
                    pivot_index: Some(m),
                    range: [l, r],
                    note: format!("Trộn hai nửa đã sắp xếp trên đoạn [{l}..{r}]"),
                });
            }
            if n > 1 {
                merge_sort(&mut a, 0, n - 1, &mut comparisons, &mut swaps, &mut steps);
            }
        }
        "heapsort" | "heap" => {
            fn sift_down(
                a: &mut [i64],
                mut root: usize,
                end: usize,
                comps: &mut usize,
                swaps: &mut usize,
            ) {
                loop {
                    let child = 2 * root + 1;
                    if child > end {
                        break;
                    }
                    let mut swap_idx = root;
                    *comps += 1;
                    if a[swap_idx] < a[child] {
                        swap_idx = child;
                    }
                    if child + 1 <= end {
                        *comps += 1;
                        if a[swap_idx] < a[child + 1] {
                            swap_idx = child + 1;
                        }
                    }
                    if swap_idx == root {
                        break;
                    }
                    a.swap(root, swap_idx);
                    *swaps += 1;
                    root = swap_idx;
                }
            }

            if n > 1 {
                for start in (0..=(n - 2) / 2).rev() {
                    sift_down(&mut a, start, n - 1, &mut comparisons, &mut swaps);
                }
                steps.push(SortTraceStep {
                    array: a.clone(),
                    highlight_indices: (0..n).collect(),
                    pivot_index: Some(0),
                    range: [0, n - 1],
                    note: format!("Hoàn tất xây dựng Max-Heap (đỉnh lớn nhất = {})", a[0]),
                });
                for end in (1..n).rev() {
                    let max_val = a[0];
                    a.swap(0, end);
                    swaps += 1;
                    sift_down(&mut a, 0, end - 1, &mut comparisons, &mut swaps);
                    steps.push(SortTraceStep {
                        array: a.clone(),
                        highlight_indices: vec![0, end],
                        pivot_index: Some(end),
                        range: [0, end],
                        note: format!("Đưa phần tử lớn nhất {max_val} về vị trí cuối {end} và vun lại đống"),
                    });
                }
            }
        }
        "bubblesort" | "bubble" => {
            for i in 0..n {
                let mut swapped_pass = false;
                for j in 0..n.saturating_sub(i + 1) {
                    comparisons += 1;
                    if a[j] > a[j + 1] {
                        a.swap(j, j + 1);
                        swaps += 1;
                        swapped_pass = true;
                        steps.push(SortTraceStep {
                            array: a.clone(),
                            highlight_indices: vec![j, j + 1],
                            pivot_index: None,
                            range: [0, n - 1 - i],
                            note: format!("Hoán đổi cặp nghịch thế {} ↔ {}", a[j + 1], a[j]),
                        });
                    }
                }
                if !swapped_pass {
                    break;
                }
            }
        }
        "binary_search" | "bsearch" => {
            a.sort_unstable();
            let tgt = target.unwrap_or_else(|| if n > 0 { a[n * 2 / 3] } else { 0 });
            target = Some(tgt);
            steps.push(SortTraceStep {
                array: a.clone(),
                highlight_indices: (0..n).collect(),
                pivot_index: None,
                range: [0, n.saturating_sub(1)],
                note: format!("Mảng đã sắp xếp tăng dần; bắt đầu tìm nhị phân giá trị {tgt}"),
            });
            if n > 0 {
                let (mut lo, mut hi) = (0isize, n as isize - 1);
                while lo <= hi {
                    let mid = ((lo + hi) / 2) as usize;
                    comparisons += 1;
                    if a[mid] == tgt {
                        found_index = Some(mid);
                        steps.push(SortTraceStep {
                            array: a.clone(),
                            highlight_indices: vec![mid],
                            pivot_index: Some(mid),
                            range: [lo as usize, hi as usize],
                            note: format!("Tìm thấy {tgt} tại chỉ số mid = {mid}!"),
                        });
                        break;
                    } else if a[mid] < tgt {
                        steps.push(SortTraceStep {
                            array: a.clone(),
                            highlight_indices: vec![lo as usize, mid, hi as usize],
                            pivot_index: Some(mid),
                            range: [lo as usize, hi as usize],
                            note: format!("a[{mid}] = {} < {tgt} → Dịch biên trái lo = {}", a[mid], mid + 1),
                        });
                        lo = mid as isize + 1;
                    } else {
                        steps.push(SortTraceStep {
                            array: a.clone(),
                            highlight_indices: vec![lo as usize, mid, hi as usize],
                            pivot_index: Some(mid),
                            range: [lo as usize, hi as usize],
                            note: format!(
                                "a[{mid}] = {} > {tgt} → Dịch biên phải hi = {}",
                                a[mid],
                                mid.saturating_sub(1)
                            ),
                        });
                        hi = mid as isize - 1;
                    }
                }
            }
        }
        _ => {
            // QuickSort
            fn quick_sort(
                a: &mut [i64],
                lo: isize,
                hi: isize,
                comps: &mut usize,
                swaps: &mut usize,
                steps: &mut Vec<SortTraceStep>,
            ) {
                if lo >= hi || lo < 0 {
                    return;
                }
                let (l, r) = (lo as usize, hi as usize);
                let pivot = a[r];
                let mut i = l;
                for j in l..r {
                    *comps += 1;
                    if a[j] < pivot {
                        if i != j {
                            a.swap(i, j);
                            *swaps += 1;
                            steps.push(SortTraceStep {
                                array: a.to_vec(),
                                highlight_indices: vec![i, j, r],
                                pivot_index: Some(r),
                                range: [l, r],
                                note: format!("Hoán đổi {} ↔ {} (chốt = {pivot})", a[j], a[i]),
                            });
                        }
                        i += 1;
                    }
                }
                a.swap(i, r);
                if i != r {
                    *swaps += 1;
                }
                steps.push(SortTraceStep {
                    array: a.to_vec(),
                    highlight_indices: vec![i],
                    pivot_index: Some(i),
                    range: [l, r],
                    note: format!("Đặt chốt {pivot} về đúng vị trí {i}"),
                });
                quick_sort(a, lo, i as isize - 1, comps, swaps, steps);
                quick_sort(a, i as isize + 1, hi, comps, swaps, steps);
            }
            if n > 1 {
                quick_sort(
                    &mut a,
                    0,
                    n as isize - 1,
                    &mut comparisons,
                    &mut swaps,
                    &mut steps,
                );
            }
        }
    }

    if !matches!(algo_norm.as_str(), "binary_search" | "bsearch") {
        steps.push(SortTraceStep {
            array: a.clone(),
            highlight_indices: (0..n).collect(),
            pivot_index: None,
            range: [0, n.saturating_sub(1)],
            note: "Hoàn tất sắp xếp tăng dần!".to_string(),
        });
    }

    let canonical_algo = match algo_norm.as_str() {
        "mergesort" | "merge" => "mergesort",
        "heapsort" | "heap" => "heapsort",
        "bubblesort" | "bubble" => "bubblesort",
        "binary_search" | "bsearch" => "binary_search",
        _ => "quicksort",
    };

    let out = SortTraceOutput {
        algo: canonical_algo.to_string(),
        initial,
        sorted: a,
        comparisons,
        swaps,
        target,
        found_index,
        steps,
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}

/* ============================================================================
   4. SEGMENT TREE RANGE SUM & POINT UPDATE TRACE
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct SegTreeFrame {
    pub label: String,
    pub tree_nodes: Vec<i64>,
    pub tree_visited: Vec<usize>,
    pub query_sum: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct SegTreeTraceOutput {
    pub n: usize,
    pub size: usize,
    pub array: Vec<i64>,
    pub tree: Vec<i64>,
    pub ql: usize,
    pub qr: usize,
    pub range_sum: i64,
    pub visited_nodes: Vec<usize>,
    pub update_path: Vec<usize>,
    pub steps: Vec<SegTreeFrame>,
}

pub fn lab_cs_segtree_trace_json_impl(
    array_json: &str,
    ql: usize,
    qr: usize,
    update_idx: i32,
    update_val: i64,
) -> String {
    let (mut arr, _) = parse_sort_input(array_json);
    if array_json.trim().is_empty() || array_json.trim() == "[]" {
        arr = vec![5, 8, 6, 3, 2, 7, 2, 6];
    }
    arr.truncate(16);
    let n = arr.len().max(1);
    let mut size = 1usize;
    while size < n {
        size <<= 1;
    }

    let mut tree = vec![0i64; 2 * size];
    for (i, &v) in arr.iter().enumerate() {
        tree[size + i] = v;
    }
    for i in (1..size).rev() {
        tree[i] = tree[2 * i] + tree[2 * i + 1];
    }

    let mut steps = vec![SegTreeFrame {
        label: format!("Khởi tạo cây phân đoạn cho mảng {:?}", arr),
        tree_nodes: tree.clone(),
        tree_visited: Vec::new(),
        query_sum: 0,
    }];

    let mut update_path = Vec::new();
    if update_idx >= 0 && (update_idx as usize) < n {
        let idx = update_idx as usize;
        arr[idx] = update_val;
        let mut pos = size + idx;
        tree[pos] = update_val;
        update_path.push(pos);
        pos >>= 1;
        while pos >= 1 {
            tree[pos] = tree[2 * pos] + tree[2 * pos + 1];
            update_path.push(pos);
            pos >>= 1;
        }
        steps.push(SegTreeFrame {
            label: format!(
                "Cập nhật điểm a[{idx}] = {update_val}: Lan truyền lên gốc qua các nút {:?}",
                update_path
            ),
            tree_nodes: tree.clone(),
            tree_visited: update_path.clone(),
            query_sum: 0,
        });
    }

    let safe_l = ql.min(n - 1);
    let safe_r = qr.min(n - 1).max(safe_l);
    let mut l = safe_l + size;
    let mut r = safe_r + size;
    let mut visited_nodes = Vec::new();
    let mut running_sum = 0i64;

    while l <= r {
        if l % 2 == 1 {
            running_sum += tree[l];
            visited_nodes.push(l);
            steps.push(SegTreeFrame {
                label: format!(
                    "Truy vấn đoạn [{safe_l}..{safe_r}]: Cộng nút #{l} (giá trị {})",
                    tree[l]
                ),
                tree_nodes: tree.clone(),
                tree_visited: visited_nodes.clone(),
                query_sum: running_sum,
            });
            l += 1;
        }
        if r % 2 == 0 {
            running_sum += tree[r];
            visited_nodes.push(r);
            steps.push(SegTreeFrame {
                label: format!(
                    "Truy vấn đoạn [{safe_l}..{safe_r}]: Cộng nút #{r} (giá trị {})",
                    tree[r]
                ),
                tree_nodes: tree.clone(),
                tree_visited: visited_nodes.clone(),
                query_sum: running_sum,
            });
            r -= 1;
        }
        l >>= 1;
        r >>= 1;
    }

    steps.push(SegTreeFrame {
        label: format!(
            "Hoàn tất truy vấn tổng đoạn [{safe_l}..{safe_r}] = {running_sum} trong O(log n)!"
        ),
        tree_nodes: tree.clone(),
        tree_visited: visited_nodes.clone(),
        query_sum: running_sum,
    });

    let out = SegTreeTraceOutput {
        n,
        size,
        array: arr,
        tree,
        ql: safe_l,
        qr: safe_r,
        range_sum: running_sum,
        visited_nodes,
        update_path,
        steps,
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}

/* ============================================================================
   5. BOOLEAN LOGIC CIRCUITS & 5-STAGE VON NEUMANN CPU PIPELINE
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct LogicGateSpec {
    pub id: &'static str,
    pub kind: &'static str,
    pub inputs: Vec<&'static str>,
    pub x: f32,
    pub y: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct TruthTableRow {
    pub inputs: BTreeMap<String, u8>,
    pub outputs: BTreeMap<String, u8>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CpuStageSlot {
    pub stage_id: &'static str,
    pub stage_title: &'static str,
    pub instruction: Option<&'static str>,
    pub effect: Option<&'static str>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CpuPipelineSnapshot {
    pub cycle: u32,
    pub pc: String,
    pub active_bus: &'static str,
    pub registers: BTreeMap<&'static str, i64>,
    pub memory_0x20: i64,
    pub stages: Vec<CpuStageSlot>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LogicCircuitOutput {
    pub preset_id: String,
    pub label: &'static str,
    pub input_names: Vec<&'static str>,
    pub output_names: Vec<&'static str>,
    pub gates: Vec<LogicGateSpec>,
    pub signals: BTreeMap<String, bool>,
    pub truth_table: Vec<TruthTableRow>,
    pub cpu_pipeline: CpuPipelineSnapshot,
}

fn eval_gate(kind: &str, ins: &[bool]) -> bool {
    match kind {
        "AND" => !ins.is_empty() && ins.iter().all(|&b| b),
        "OR" => ins.iter().any(|&b| b),
        "NOT" => !ins.first().copied().unwrap_or(false),
        "NAND" => !(!ins.is_empty() && ins.iter().all(|&b| b)),
        "NOR" => !ins.iter().any(|&b| b),
        _ => ins.iter().fold(false, |acc, &b| acc ^ b), // XOR
    }
}

fn circuit_preset_spec(
    preset_id: &str,
) -> (
    &'static str,
    &'static str,
    Vec<&'static str>,
    Vec<&'static str>,
    Vec<LogicGateSpec>,
) {
    match preset_id.trim().to_ascii_lowercase().as_str() {
        "half_adder" => (
            "half_adder",
            "Bộ cộng bán phần (Half Adder)",
            vec!["A", "B"],
            vec!["SUM", "CARRY"],
            vec![
                LogicGateSpec { id: "SUM", kind: "XOR", inputs: vec!["A", "B"], x: 295.0, y: 86.0 },
                LogicGateSpec { id: "CARRY", kind: "AND", inputs: vec!["A", "B"], x: 295.0, y: 180.0 },
            ],
        ),
        "mux_2to1" => (
            "mux_2to1",
            "Bộ dồn kênh 2→1 (MUX)",
            vec!["D0", "D1", "S"],
            vec!["Y"],
            vec![
                LogicGateSpec { id: "NS", kind: "NOT", inputs: vec!["S"], x: 180.0, y: 188.0 },
                LogicGateSpec { id: "G0", kind: "AND", inputs: vec!["D0", "NS"], x: 315.0, y: 84.0 },
                LogicGateSpec { id: "G1", kind: "AND", inputs: vec!["D1", "S"], x: 315.0, y: 184.0 },
                LogicGateSpec { id: "Y", kind: "OR", inputs: vec!["G0", "G1"], x: 455.0, y: 134.0 },
            ],
        ),
        "sr_latch" => (
            "sr_latch",
            "Chốt nhớ SR Latch (NOR)",
            vec!["S", "R"],
            vec!["Q", "NQ"],
            vec![
                LogicGateSpec { id: "Q", kind: "NOR", inputs: vec!["R", "NQ"], x: 310.0, y: 88.0 },
                LogicGateSpec { id: "NQ", kind: "NOR", inputs: vec!["S", "Q"], x: 310.0, y: 182.0 },
            ],
        ),
        "alu_2bit" => (
            "alu_2bit",
            "Khối tính toán số học & logic ALU (AND / OR / XOR / ADD)",
            vec!["A", "B", "OP0", "OP1"],
            vec!["OUT", "COUT"],
            vec![
                LogicGateSpec { id: "G_AND", kind: "AND", inputs: vec!["A", "B"], x: 180.0, y: 60.0 },
                LogicGateSpec { id: "G_OR", kind: "OR", inputs: vec!["A", "B"], x: 180.0, y: 120.0 },
                LogicGateSpec { id: "G_XOR", kind: "XOR", inputs: vec!["A", "B"], x: 180.0, y: 180.0 },
                LogicGateSpec { id: "NOP0", kind: "NOT", inputs: vec!["OP0"], x: 180.0, y: 240.0 },
                LogicGateSpec { id: "NOP1", kind: "NOT", inputs: vec!["OP1"], x: 250.0, y: 240.0 },
                LogicGateSpec { id: "S_AND", kind: "AND", inputs: vec!["G_AND", "NOP1", "NOP0"], x: 340.0, y: 60.0 },
                LogicGateSpec { id: "S_OR", kind: "AND", inputs: vec!["G_OR", "NOP1", "OP0"], x: 340.0, y: 120.0 },
                LogicGateSpec { id: "S_XOR", kind: "AND", inputs: vec!["G_XOR", "OP1"], x: 340.0, y: 180.0 },
                LogicGateSpec { id: "OUT", kind: "OR", inputs: vec!["S_AND", "S_OR", "S_XOR"], x: 470.0, y: 120.0 },
                LogicGateSpec { id: "COUT", kind: "AND", inputs: vec!["G_AND", "OP1", "OP0"], x: 470.0, y: 210.0 },
            ],
        ),
        _ => (
            "full_adder",
            "Bộ cộng toàn phần (Full Adder)",
            vec!["A", "B", "Cin"],
            vec!["SUM", "COUT"],
            vec![
                LogicGateSpec { id: "X1", kind: "XOR", inputs: vec!["A", "B"], x: 185.0, y: 72.0 },
                LogicGateSpec { id: "A1", kind: "AND", inputs: vec!["A", "B"], x: 185.0, y: 186.0 },
                LogicGateSpec { id: "SUM", kind: "XOR", inputs: vec!["X1", "Cin"], x: 340.0, y: 84.0 },
                LogicGateSpec { id: "A2", kind: "AND", inputs: vec!["X1", "Cin"], x: 340.0, y: 158.0 },
                LogicGateSpec { id: "COUT", kind: "OR", inputs: vec!["A2", "A1"], x: 465.0, y: 176.0 },
            ],
        ),
    }
}

fn eval_circuit_signals(
    gates: &[LogicGateSpec],
    in_vals: &BTreeMap<String, bool>,
) -> BTreeMap<String, bool> {
    let mut sig = in_vals.clone();
    // Seed feedback latch default Q=false, NQ=true for deterministic SR latch startup
    sig.entry("NQ".to_string()).or_insert(true);
    for _ in 0..=gates.len() + 2 {
        for g in gates {
            let ins: Vec<bool> = g
                .inputs
                .iter()
                .map(|&k| sig.get(k).copied().unwrap_or(false))
                .collect();
            sig.insert(g.id.to_string(), eval_gate(g.kind, &ins));
        }
    }
    sig
}

fn build_cpu_pipeline(cpu_step: u32) -> CpuPipelineSnapshot {
    const PROG: [(&str, &str); 5] = [
        ("LOAD R1, [0x10]", "R1 ← 14"),
        ("LOAD R2, [0x14]", "R2 ← 28"),
        ("ADD  R3, R1, R2", "R3 ← 42"),
        ("SUB  R4, R3, #7", "R4 ← 35"),
        ("STORE R4, [0x20]", "MEM[0x20] ← 35"),
    ];
    const STAGE_META: [(&str, &str); 5] = [
        ("IF", "IF · Nạp lệnh"),
        ("ID", "ID · Giải mã"),
        ("EX", "EX · Thực thi ALU"),
        ("MEM", "MEM · Bộ nhớ"),
        ("WB", "WB · Ghi thanh ghi"),
    ];

    let cycle = cpu_step.clamp(1, 9);
    let mut stages = Vec::with_capacity(5);
    for (s_idx, &(sid, stitle)) in STAGE_META.iter().enumerate() {
        let instr_idx = (cycle as isize) - 1 - (s_idx as isize);
        if (0..PROG.len() as isize).contains(&instr_idx) {
            let (code, eff) = PROG[instr_idx as usize];
            stages.push(CpuStageSlot {
                stage_id: sid,
                stage_title: stitle,
                instruction: Some(code),
                effect: Some(eff),
            });
        } else {
            stages.push(CpuStageSlot {
                stage_id: sid,
                stage_title: stitle,
                instruction: None,
                effect: None,
            });
        }
    }

    // Registers update once each instruction reaches WB (cycle >= instr_idx + 5) or MEM for STORE
    let mut regs = BTreeMap::new();
    regs.insert("R1", if cycle >= 5 { 14 } else { 0 });
    regs.insert("R2", if cycle >= 6 { 28 } else { 0 });
    regs.insert("R3", if cycle >= 7 { 42 } else { 0 });
    regs.insert("R4", if cycle >= 8 { 35 } else { 0 });
    let mem_0x20 = if cycle >= 8 { 35 } else { 0 };
    let pc_addr = ((cycle.min(5) - 1) * 4) as usize;
    let active_bus = match cycle {
        1..=2 => "Instruction Bus (PC → IR)",
        3..=4 => "Data Bus (RAM → Register File)",
        5..=7 => "ALU Forwarding & Writeback Bus",
        _ => "Memory Write Bus (Register File → RAM[0x20])",
    };

    CpuPipelineSnapshot {
        cycle,
        pc: format!("0x{pc_addr:02X}"),
        active_bus,
        registers: regs,
        memory_0x20: mem_0x20,
        stages,
    }
}

pub fn lab_cs_logic_circuit_json_impl(
    preset_id: &str,
    inputs_json: &str,
    cpu_step: u32,
) -> String {
    let (id, label, input_names, output_names, gates) = circuit_preset_spec(preset_id);
    let parsed_in: Value = serde_json::from_str(inputs_json).unwrap_or_else(|_| json!({}));

    let mut cur_inputs = BTreeMap::new();
    for &name in &input_names {
        let default_bit = matches!(name, "A" | "Cin" | "D0");
        let bit = parsed_in
            .get(name)
            .or_else(|| parsed_in.get(&name.to_ascii_lowercase()))
            .and_then(|v| {
                v.as_bool()
                    .or_else(|| v.as_i64().map(|n| n != 0))
                    .or_else(|| v.as_f64().map(|f| f >= 0.5))
            })
            .unwrap_or(default_bit);
        cur_inputs.insert(name.to_string(), bit);
    }

    let signals = eval_circuit_signals(&gates, &cur_inputs);

    let row_count = 1usize << input_names.len();
    let mut truth_table = Vec::with_capacity(row_count);
    for mask in 0..row_count {
        let mut row_in_bool = BTreeMap::new();
        let mut row_in_u8 = BTreeMap::new();
        for (idx, &name) in input_names.iter().enumerate() {
            let bit = ((mask >> (input_names.len() - 1 - idx)) & 1) == 1;
            row_in_bool.insert(name.to_string(), bit);
            row_in_u8.insert(name.to_string(), u8::from(bit));
        }
        let row_sig = eval_circuit_signals(&gates, &row_in_bool);
        let mut row_out_u8 = BTreeMap::new();
        for &out_name in &output_names {
            let bit = row_sig.get(out_name).copied().unwrap_or(false);
            row_out_u8.insert(out_name.to_string(), u8::from(bit));
        }
        truth_table.push(TruthTableRow {
            inputs: row_in_u8,
            outputs: row_out_u8,
        });
    }

    let out = LogicCircuitOutput {
        preset_id: id.to_string(),
        label,
        input_names,
        output_names,
        gates,
        signals,
        truth_table,
        cpu_pipeline: build_cpu_pipeline(cpu_step),
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}
