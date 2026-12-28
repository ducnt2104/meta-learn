import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { getWasmSync } from '@/lib/wasmRuntime';
import { useTheme } from '@/contexts/ThemeContext';
import { clamp, safeDiv } from '../labMath';

type AlgoCategory = 'sort' | 'graph' | 'dp' | 'tree';

interface TraceFrame {
  label: string;
  array?: number[];
  highlightIndices?: number[];
  pivotIndex?: number;
  currentNode?: number;
  visitedNodes?: number[];
  pathNodes?: number[];
  distances?: Array<number | null>;
  dpRow?: number;
  dpTable?: number[][];
  treeNodes?: number[];
  treeVisited?: number[];
  querySum?: number;
}

function pickParam(params: Record<string, number>, keys: string[], fallback: number): number {
  for (const k of keys) {
    const v = params[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return fallback;
}

function buildSortFrames(algo: string, initArr: number[]): TraceFrame[] {
  const res = JSON.parse(
    getWasmSync().lab_cs_sort_trace_json(algo, JSON.stringify(initArr)),
  ) as {
    steps?: Array<{
      array: number[];
      highlight_indices?: number[];
      pivot_index?: number | null;
      note: string;
    }>;
  };
  return (res.steps || []).map((st) => ({
    label: st.note,
    array: st.array,
    pivotIndex: typeof st.pivot_index === 'number' ? st.pivot_index : undefined,
    highlightIndices: st.highlight_indices || [],
  }));
}

function buildGraphFrames(algo: string, start: number, goal: number): TraceFrame[] {
  const res = JSON.parse(
    getWasmSync().lab_cs_graph_trace_json(algo, start, goal, '{}'),
  ) as {
    steps?: Array<{ active: number; visited: number[]; dist: Array<number | null>; note: string }>;
    shortest_path?: number[];
    total_cost?: number | null;
  };
  const frames: TraceFrame[] = (res.steps || []).map((st) => ({
    label: st.note,
    currentNode: st.active,
    visitedNodes: st.visited,
    distances: st.dist,
  }));
  const last = res.steps?.[res.steps.length - 1];
  frames.push({
    label:
      res.shortest_path && res.shortest_path.length > 0
        ? `Đường đi: ${res.shortest_path.join(' → ')}${res.total_cost != null ? ` (Tổng = ${res.total_cost})` : ''}`
        : 'Hoàn tất duyệt đồ thị',
    visitedNodes: last?.visited ?? [start],
    pathNodes: res.shortest_path ?? [],
    distances: last?.dist,
  });
  return frames;
}

function buildDpFrames(capacity: number): TraceFrame[] {
  const cap = Math.max(4, Math.min(12, Math.round(capacity)));
  const weights = [2, 3, 4, 5];
  const values = [3, 4, 5, 8];
  const res = JSON.parse(
    getWasmSync().lab_cs_dp_steps_json('knapsack', JSON.stringify({ weights, values, capacity: cap })),
  ) as { steps?: Array<{ table: number[][]; cur: [number, number]; note: string }> };
  const finalTable = res.steps?.[res.steps.length - 1]?.table ?? [[0]];
  return finalTable.map((row, rIdx) => ({
    label:
      rIdx === 0
        ? `Khởi tạo hàng cơ sở DP[0][0..${cap}] = 0`
        : `Xét vật ${rIdx} (w=${weights[rIdx - 1]}, v=${values[rIdx - 1]}) → Max hiện tại = ${row[cap]}`,
    dpRow: rIdx,
    dpTable: finalTable,
  }));
}

function buildSegTreeFrames(arr: number[], ql: number, qr: number): TraceFrame[] {
  const res = JSON.parse(
    getWasmSync().lab_cs_segtree_trace_json(JSON.stringify(arr), ql, qr, -1, 0n),
  ) as {
    steps?: Array<{ label: string; tree_nodes: number[]; tree_visited: number[]; query_sum: number }>;
  };
  return (res.steps || []).map((st) => ({
    label: st.label,
    treeNodes: st.tree_nodes,
    treeVisited: st.tree_visited,
    querySum: st.query_sum,
  }));
}

export const CsAlgorithmVisualizerEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  setParam,
  reduceMotion,
  isDark,
  onEngineEvent,
  playing: shellPlaying,
  timeScale = 1,
  resetVersion,
}) => {
  const { effectiveReducedMotion } = useTheme();
  const effectiveReduce = reduceMotion || effectiveReducedMotion;
  const initialConfig = useMemo<{ cat: AlgoCategory; sub: string }>(() => {
    const s = `${item.scene} ${item.title}`.toLowerCase();
    if (s.includes('sort') || s.includes('sắp xếp')) {
      const sub = s.includes('merge') ? 'mergesort' : s.includes('heap') ? 'heapsort' : 'quicksort';
      return { cat: 'sort', sub };
    }
    if (s.includes('dp') || s.includes('quy hoạch động') || s.includes('ba lô') || s.includes('knapsack') || s.includes('lis') || s.includes('lcs')) {
      return { cat: 'dp', sub: 'dp_knapsack' };
    }
    if (s.includes('segtree') || s.includes('fenwick') || s.includes('bit') || s.includes('cây phân đoạn')) {
      return { cat: 'tree', sub: 'segtree' };
    }
    const sub = s.includes('bfs') ? 'bfs' : s.includes('dfs') ? 'dfs' : s.includes('astar') || s.includes('a*') ? 'astar' : 'dijkstra';
    return { cat: 'graph', sub };
  }, [item.scene, item.title]);

  const [category, setCategory] = useState<AlgoCategory>(initialConfig.cat);
  const [subAlgo, setSubAlgo] = useState<string>(initialConfig.sub);
  const [seed, setSeed] = useState(1);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(750);
  const [startNode, setStartNode] = useState(0);
  const [goalNode, setGoalNode] = useState(5);

  useEffect(() => {
    setCategory(initialConfig.cat);
    setSubAlgo(initialConfig.sub);
    setStepIdx(0);
    setPlaying(false);
  }, [initialConfig]);

  useEffect(() => {
    if (resetVersion !== undefined && resetVersion > 0) {
      setPlaying(false);
      setStepIdx(0);
    }
  }, [resetVersion]);

  const effectivePlaying = shellPlaying !== undefined ? shellPlaying && playing : playing;

  const arraySize = Math.max(6, Math.min(16, Math.round(pickParam(params, ['n', 'n_arr', 'n_el', 'size', 'array_size', 'count'], 10))));
  const dpCap = pickParam(params, ['capacity', 'cap', 'W', 'W_cap', 'max_weight'], 8);
  const queryL = Math.max(0, Math.min(7, Math.round(pickParam(params, ['query_l', 'l', 'left'], 1))));
  const queryR = Math.max(queryL, Math.min(7, Math.round(pickParam(params, ['query_r', 'r', 'right'], 5))));

  const inputArray = useMemo(() => {
    const out: number[] = [];
    let x = seed * 37 + 13;
    for (let i = 0; i < arraySize; i++) {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      out.push(8 + (x % 88));
    }
    return out;
  }, [arraySize, seed]);

  const frames = useMemo<TraceFrame[]>(() => {
    if (category === 'sort') return buildSortFrames(subAlgo, inputArray);
    if (category === 'graph') return buildGraphFrames(subAlgo, startNode, goalNode);
    if (category === 'dp') return buildDpFrames(dpCap);
    return buildSegTreeFrames([3, 1, 4, 1, 5, 9, 2, 6], queryL, queryR);
  }, [category, subAlgo, inputArray, startNode, goalNode, dpCap, queryL, queryR]);

  const safeIdx = Math.min(stepIdx, Math.max(0, frames.length - 1));
  const current = frames[safeIdx] ?? frames[0];

  useEffect(() => {
    if (effectiveReduce && playing) {
      setPlaying(false);
    }
  }, [effectiveReduce, playing]);

  useEffect(() => {
    if (!effectivePlaying || effectiveReduce) return;
    const scaledMs = clamp(Math.round(speedMs / Math.max(0.25, timeScale)), 120, 3200);
    const id = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= frames.length - 1) {
          setPlaying(false);
          onEngineEvent?.('sim_completed', { algo: subAlgo, steps: frames.length });
          return prev;
        }
        return prev + 1;
      });
    }, scaledMs);
    return () => window.clearInterval(id);
  }, [effectivePlaying, effectiveReduce, speedMs, timeScale, frames.length, subAlgo, onEngineEvent]);

  const handleLocalReset = () => {
    setPlaying(false);
    setCategory(initialConfig.cat);
    setSubAlgo(initialConfig.sub);
    setSeed(1);
    setStepIdx(0);
    setSpeedMs(750);
    setStartNode(0);
    setGoalNode(5);
    for (const p of item.preset_params) {
      setParam(p.key, p.default);
    }
  };

  const maxBar = current?.array ? Math.max(10, ...current.array) : 100;
  const speedMultiplier = safeDiv(750, speedMs, 1);

  return (
    <div
      className={`w-full rounded-2xl border overflow-hidden ${
        isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      {/* Top Category & Algorithm Picker */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b text-xs ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['sort', 'Sắp xếp', 'quicksort'],
              ['graph', 'Đồ thị', 'dijkstra'],
              ['dp', 'Quy hoạch động', 'dp_knapsack'],
              ['tree', 'Segment Tree', 'segtree'],
            ] as const
          ).map(([c, label, defSub]) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCategory(c);
                setSubAlgo(defSub);
                setStepIdx(0);
                setPlaying(false);
              }}
              className={`px-2.5 py-1 rounded-lg font-medium ${
                category === c
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : isDark
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {category === 'sort' && (
            <select
              value={subAlgo}
              onChange={(e) => {
                setSubAlgo(e.target.value);
                setStepIdx(0);
              }}
              className={`px-2 py-1 rounded-lg border text-[11px] ${
                isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
              }`}
            >
              <option value="quicksort">QuickSort O(n log n)</option>
              <option value="mergesort">MergeSort O(n log n)</option>
              <option value="heapsort">HeapSort O(n log n)</option>
            </select>
          )}
          {category === 'graph' && (
            <select
              value={subAlgo}
              onChange={(e) => {
                setSubAlgo(e.target.value);
                setStepIdx(0);
              }}
              className={`px-2 py-1 rounded-lg border text-[11px] ${
                isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
              }`}
            >
              <option value="dijkstra">Dijkstra (Ngắn nhất)</option>
              <option value="astar">A* Search (Heuristic)</option>
              <option value="bfs">BFS (Theo chiều rộng)</option>
              <option value="dfs">DFS (Theo chiều sâu)</option>
            </select>
          )}
          {category === 'sort' && (
            <button
              type="button"
              onClick={() => {
                setSeed((s) => s + 1);
                setStepIdx(0);
                setPlaying(false);
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" /> Trộn mảng
            </button>
          )}
        </div>
      </div>

      {/* Main Visualization Stage */}
      <div className="min-h-[310px] p-4 flex flex-col justify-center">
        {category === 'sort' && current?.array && (
          <div className="h-[260px] flex items-end justify-center gap-1.5 sm:gap-2 px-2">
            {current.array.map((val, idx) => {
              const isPivot = current.pivotIndex === idx;
              const isHi = current.highlightIndices?.includes(idx);
              const isDone = safeIdx === frames.length - 1;
              const bg = isDone
                ? 'bg-emerald-500'
                : isPivot
                  ? 'bg-amber-400'
                  : isHi
                    ? 'bg-cyan-400'
                    : isDark
                      ? 'bg-slate-700'
                      : 'bg-slate-300';
              return (
                <div key={idx} className="flex-1 max-w-[44px] flex flex-col items-center gap-1">
                  <span className="text-[10px] font-mono font-bold opacity-80">{val}</span>
                  <div
                    className={`w-full rounded-t-lg ${effectiveReduce ? '' : 'transition-all duration-200'} ${bg}`}
                    style={{ height: `${Math.max(16, safeDiv(val, maxBar, 0.1) * 210)}px` }}
                  />
                  <span className="text-[9px] font-mono opacity-50">{idx}</span>
                </div>
              );
            })}
          </div>
        )}

        {category === 'graph' && (
          <div className="w-full flex flex-col items-center gap-2">
            <div
              className="w-full max-w-[600px] h-[250px]"
              onClick={(e) => {
                const nodeEl = (e.target as Element | null)?.closest('[data-node-id]');
                const raw = nodeEl?.getAttribute('data-node-id');
                if (raw !== null && raw !== undefined) {
                  const id = Number(raw);
                  if (Number.isInteger(id)) {
                    if (id !== startNode) setGoalNode(id);
                    else setStartNode((id + 1) % 6);
                    setStepIdx(0);
                  }
                }
              }}
              dangerouslySetInnerHTML={{
                __html: getWasmSync().lab_cs_graph_svg_wasm(
                  JSON.stringify({
                    current_node: current?.currentNode ?? null,
                    visited_nodes: current?.visitedNodes ?? [],
                    path_nodes: current?.pathNodes ?? [],
                    distances: (current?.distances ?? []).map((d) =>
                      typeof d === 'number' && d >= 0 ? d : null
                    ),
                    start_node: startNode,
                    goal_node: goalNode,
                    is_dark: isDark,
                  })
                ),
              }}
            />
            <div className="text-[11px] opacity-75">
              Nhấp vào bất kỳ đỉnh nào để đặt làm đích (Đỉnh bắt đầu: {startNode}, Đích: {goalNode})
            </div>
          </div>
        )}

        {category === 'dp' && current?.dpTable && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-center font-mono text-xs">
              <thead>
                <tr>
                  <th className="p-1.5 text-left opacity-70">Vật \ Sức chứa</th>
                  {current.dpTable[0].map((_, c) => (
                    <th key={c} className="p-1.5 text-cyan-400">
                      C={c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {current.dpTable.map((row, r) => {
                  const isActiveRow = r === current.dpRow;
                  const isPast = r <= (current.dpRow ?? 0);
                  return (
                    <tr key={r}>
                      <td className="p-1.5 text-left font-semibold whitespace-nowrap">
                        {r === 0 ? 'Cơ sở (0)' : `Vật #${r}`}
                      </td>
                      {row.map((val, c) => (
                        <td
                          key={c}
                          className={`p-1.5 border transition-colors ${
                            isActiveRow
                              ? 'bg-cyan-500/25 border-cyan-400 font-bold text-cyan-300'
                              : isPast
                                ? isDark
                                  ? 'bg-slate-900 border-slate-800'
                                  : 'bg-slate-50 border-slate-200'
                                : 'opacity-25 border-slate-800/40'
                          }`}
                        >
                          {isPast ? val : '·'}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {category === 'tree' && current?.treeNodes && (
          <div className="w-full flex flex-col items-center">
            <div
              className="w-full max-w-[620px] h-[230px]"
              dangerouslySetInnerHTML={{
                __html: getWasmSync().lab_cs_segtree_svg_wasm(
                  JSON.stringify(current.treeNodes || []),
                  JSON.stringify(current.treeVisited || []),
                  isDark
                ),
              }}
            />
            <div className="text-xs font-mono text-emerald-400">
              Tổng đoạn truy vấn [{queryL}..{queryR}] hiện tại = {current.querySum ?? 0}
            </div>
          </div>
        )}
      </div>

      {/* Step Narration & Playback Transport Controls */}
      <div
        className={`px-3 py-2.5 border-t space-y-2 text-xs ${
          isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 text-cyan-500 font-medium">
          <GitBranch className="w-3.5 h-3.5 shrink-0" />
          <span>{current?.label}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safeIdx <= 0}
              onClick={() => {
                setPlaying(false);
                setStepIdx((i) => Math.max(0, i - 1));
              }}
              className={`inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg border disabled:opacity-40 ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
              }`}
              title="Bước trước"
              aria-label="Bước trước"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={effectiveReduce}
              onClick={() => {
                if (safeIdx >= frames.length - 1) setStepIdx(0);
                setPlaying((p) => !p);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-semibold disabled:opacity-40"
              title={effectiveReduce ? 'Đang bật chế độ giảm chuyển động — hãy dùng nút Bước trước/Bước kế' : undefined}
            >
              {playing && !effectiveReduce ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing && !effectiveReduce ? 'Tạm dừng' : 'Chạy'}
            </button>
            <button
              type="button"
              disabled={safeIdx >= frames.length - 1}
              onClick={() => {
                setPlaying(false);
                setStepIdx((i) => Math.min(frames.length - 1, i + 1));
              }}
              className={`inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg border disabled:opacity-40 ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
              }`}
              title="Bước kế"
              aria-label="Bước kế"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleLocalReset}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
              }`}
              title="Đặt lại thuật toán"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-[140px]">
            <input
              type="range"
              min={0}
              max={Math.max(0, frames.length - 1)}
              value={safeIdx}
              onChange={(e) => {
                setPlaying(false);
                setStepIdx(Number(e.target.value));
              }}
              className="flex-1 accent-cyan-500"
              aria-label="Thanh tiến trình bước thuật toán"
            />
            <span className="font-mono text-[11px] whitespace-nowrap">
              {safeIdx + 1}/{frames.length}
            </span>
          </div>

          <label className="flex items-center gap-2 text-[11px] whitespace-nowrap">
            <span className="opacity-75">Tốc độ:</span>
            <input
              type="range"
              min={120}
              max={1400}
              step={40}
              value={1520 - speedMs}
              onChange={(e) => setSpeedMs(clamp(1520 - Number(e.target.value), 120, 1400))}
              className="w-24 accent-cyan-500"
              aria-label="Thanh trượt tốc độ mô phỏng"
            />
            <span className="font-mono font-semibold text-cyan-400 w-9 text-right">
              {speedMultiplier.toFixed(1)}×
            </span>
          </label>
        </div>
      </div>
    </div>
  );
};

export default CsAlgorithmVisualizerEngine;
