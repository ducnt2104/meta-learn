import { useEffect, useMemo, useState } from 'react';
import { Code2, Pause, Play, RotateCcw, SkipBack, SkipForward, Sparkles, Zap } from 'lucide-react';
import { MathText } from '@/components/MathText';
import { useTheme } from '@/contexts/ThemeContext';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp, safeDiv } from './labMath';
import { LabQuickQuizCard, type QuickQuizQuestion } from './LabQuickQuizCard';

type LabTab = 'dp' | 'graph' | 'sort';
type DpProblem = 'knapsack' | 'lis' | 'lcs' | 'grid';

const DEFAULT_SORT_SEED = [42, 18, 75, 29, 91, 14, 63, 35, 58, 22];

const ALGO_QUIZ: QuickQuizQuestion[] = [
  {
    id: 'algo-legacy-q1',
    question: 'Với bài toán Cái túi 0/1 gồm $n$ đồ vật và sức chứa $W$, độ phức tạp thời gian của bảng Quy hoạch động chuẩn là bao nhiêu?',
    options: ['$O(n + W)$', '$O(n \\cdot W)$', '$O(2^n)$', '$O(n \\log n)$'],
    answerIndex: 1,
    explanation: 'Bảng $dp[i][w]$ gồm $(n+1) \\times (W+1)$ trạng thái và mỗi ô tính trong $O(1)$, nên tổng độ phức tạp là $O(n \\cdot W)$.',
  },
  {
    id: 'algo-legacy-q2',
    question: 'Thuật toán Dijkstra yêu cầu điều kiện gì trên trọng số cạnh đồ thị để luôn tìm ra đường đi ngắn nhất chính xác?',
    options: [
      'Đồ thị phải là cây nhị phân',
      'Trọng số các cạnh phải không âm ($w \\ge 0$)',
      'Đồ thị chỉ có tối đa 10 đỉnh',
      'Mọi cạnh phải có trọng số bằng 1',
    ],
    answerIndex: 1,
    explanation: 'Dijkstra tham lam chốt đỉnh có khoảng cách nhỏ nhất hiện tại; nếu có cạnh âm thì đỉnh đã chốt vẫn có thể bị rút ngắn sau đó.',
  },
  {
    id: 'algo-legacy-q3',
    question: 'Thuật toán MergeSort đảm bảo độ phức tạp thời gian trong trường hợp xấu nhất là bao nhiêu?',
    options: ['$O(n)$', '$O(n \\log n)$', '$O(n^2)$', '$O(\\log n)$'],
    answerIndex: 1,
    explanation: 'MergeSort luôn chia đôi mảng thành $\\log_2 n$ tầng và trộn mỗi tầng trong $O(n)$, nên trường hợp xấu nhất vẫn là $O(n \\log n)$.',
  },
];

interface DpStep {
  table: number[][];
  rowLabels: string[];
  colLabels: string[];
  cur: [number, number];
  sources: Array<[number, number]>;
  note: string;
}

interface RawDpResponse {
  steps: Array<{
    table: number[][];
    row_labels: string[];
    col_labels: string[];
    cur: [number, number];
    sources: Array<[number, number]>;
    note: string;
  }>;
  code_cpp: string;
  code_py: string;
}

const CODE_SNIPPETS: Record<DpProblem, { cpp: string; py: string }> = (['knapsack', 'lis', 'lcs', 'grid'] as const).reduce(
  (acc, key) => {
    const res = JSON.parse(getWasmSync().lab_cs_dp_steps_json(key, '{}')) as RawDpResponse;
    acc[key] = { cpp: res.code_cpp, py: res.code_py };
    return acc;
  },
  {} as Record<DpProblem, { cpp: string; py: string }>,
);

function buildDpSteps(problem: DpProblem): DpStep[] {
  const res = JSON.parse(getWasmSync().lab_cs_dp_steps_json(problem, '{}')) as RawDpResponse;
  return (res.steps || []).map((st) => ({
    table: st.table,
    rowLabels: st.row_labels,
    colLabels: st.col_labels,
    cur: st.cur,
    sources: st.sources,
    note: st.note,
  }));
}

function buildGraphTrace(algo: 'bfs' | 'dfs' | 'dijkstra') {
  const res = JSON.parse(getWasmSync().lab_cs_graph_trace_json(algo, 0, 5, '{}')) as {
    steps: Array<{ active: number; visited: number[]; dist: Array<number | null>; note: string }>;
  };
  return (res.steps || []).map((st) => ({
    visited: st.visited,
    active: st.active,
    dist: (st.dist || []).map((d) => (d === null ? Infinity : d)),
    note: st.note,
  }));
}

function buildSortSteps(algo: 'quick' | 'merge', input: number[]) {
  const res = JSON.parse(
    getWasmSync().lab_cs_sort_trace_json(algo === 'quick' ? 'quicksort' : 'mergesort', JSON.stringify(input)),
  ) as {
    steps: Array<{ array: number[]; highlight_indices: number[]; note: string }>;
  };
  return (res.steps || []).map((st) => ({
    arr: st.array,
    hi: st.highlight_indices || [],
    note: st.note,
  }));
}

export default function AlgorithmStudioLab() {
  const { effectiveReducedMotion, isDark } = useTheme();
  const [tab, setTab] = useState<LabTab>('dp');
  const [dpProb, setDpProb] = useState<DpProblem>('knapsack');
  const [lang, setLang] = useState<'cpp' | 'py'>('cpp');
  const [graphAlgo, setGraphAlgo] = useState<'bfs' | 'dfs' | 'dijkstra'>('dijkstra');
  const [sortAlgo, setSortAlgo] = useState<'quick' | 'merge'>('quick');
  const [speedMs, setSpeedMs] = useState(500);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  const dpSteps = useMemo(() => buildDpSteps(dpProb), [dpProb]);
  const graphTrace = useMemo(() => buildGraphTrace(graphAlgo), [graphAlgo]);
  const [sortSeed, setSortSeed] = useState<number[]>([...DEFAULT_SORT_SEED]);
  const sortSteps = useMemo(() => buildSortSteps(sortAlgo, sortSeed), [sortAlgo, sortSeed]);

  const maxStep = Math.max(0, tab === 'dp' ? dpSteps.length - 1 : tab === 'graph' ? graphTrace.length - 1 : sortSteps.length - 1);

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [tab, dpProb, graphAlgo, sortAlgo, sortSeed]);

  useEffect(() => {
    if (effectiveReducedMotion && playing) {
      setPlaying(false);
    }
  }, [effectiveReducedMotion, playing]);

  useEffect(() => {
    if (!playing || effectiveReducedMotion) return;
    if (stepIdx >= maxStep) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStepIdx((s) => Math.min(maxStep, s + 1)), clamp(speedMs, 150, 1000));
    return () => window.clearTimeout(t);
  }, [playing, effectiveReducedMotion, stepIdx, maxStep, speedMs]);

  const handleReset = () => {
    setPlaying(false);
    setStepIdx(0);
    setSpeedMs(500);
    if (tab === 'sort') {
      setSortSeed([...DEFAULT_SORT_SEED]);
    }
  };

  const curDp = dpSteps[Math.min(stepIdx, dpSteps.length - 1)];
  const curGraph = graphTrace[Math.min(stepIdx, graphTrace.length - 1)];
  const curSort = sortSteps[Math.min(stepIdx, sortSteps.length - 1)];
  const progressPct = Math.round(safeDiv(stepIdx, Math.max(1, maxStep), 1) * 100);
  const speedRatio = safeDiv(500, speedMs, 1);

  const activeComplexityLatex =
    tab === 'dp'
      ? dpProb === 'knapsack'
        ? '$$dp[i][w] = \\max(dp[i-1][w],\\; dp[i-1][w-w_i]+v_i), \\quad \\mathcal{O}(n \\cdot W)$$'
        : dpProb === 'lis'
          ? '$$dp[i] = 1 + \\max_{j < i,\\; a_j < a_i} dp[j], \\quad \\mathcal{O}(n^2)$$'
          : dpProb === 'lcs'
            ? '$$dp[i][j] = \\begin{cases} dp[i-1][j-1]+1 & A_i=B_j \\\\ \\max(dp[i-1][j],dp[i][j-1]) & A_i \\neq B_j \\end{cases}, \\quad \\mathcal{O}(mn)$$'
            : '$$dp[i][j] = g[i][j] + \\min(dp[i-1][j], dp[i][j-1]), \\quad \\mathcal{O}(r \\cdot c)$$'
      : tab === 'graph'
        ? graphAlgo === 'dijkstra'
          ? '$$d[v] = \\min(d[v],\\; d[u] + w(u,v)), \\quad \\mathcal{O}((V+E)\\log V)$$'
          : '$$\\text{Duyệt đồ thị } \\text{BFS / DFS}: \\quad \\mathcal{O}(V + E)$$'
        : sortAlgo === 'quick'
          ? '$$T_{\\text{avg}}(n) = \\mathcal{O}(n \\log n), \\quad T_{\\text{worst}}(n) = \\mathcal{O}(n^2)$$'
          : '$$T(n) = 2T(n/2) + \\mathcal{O}(n) = \\mathcal{O}(n \\log n)$$';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-xl bg-zinc-100 p-1 text-xs font-medium dark:bg-zinc-800">
          {[
            { id: 'dp' as LabTab, label: 'Quy hoạch động (DP)' },
            { id: 'graph' as LabTab, label: 'Đồ thị (BFS/DFS/Dijkstra)' },
            { id: 'sort' as LabTab, label: 'Sắp xếp (Quick/Merge)' },
          ].map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`rounded-lg px-3 py-1.5 ${tab === t.id ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100' : 'text-zinc-500'}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={stepIdx <= 0}
            onClick={() => {
              setPlaying(false);
              setStepIdx((s) => Math.max(0, s - 1));
            }}
            className="btn-secondary px-2 py-1.5 text-xs disabled:opacity-40"
            title="Bước trước"
            aria-label="Bước trước"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={effectiveReducedMotion}
            onClick={() => {
              if (stepIdx >= maxStep) setStepIdx(0);
              setPlaying((p) => !p);
            }}
            className="btn-accent px-3 py-1.5 text-xs disabled:opacity-45"
          >
            {playing && !effectiveReducedMotion ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing && !effectiveReducedMotion ? 'Tạm dừng' : 'Chạy mô phỏng'}
          </button>
          <button
            type="button"
            disabled={stepIdx >= maxStep}
            onClick={() => {
              setPlaying(false);
              setStepIdx((s) => Math.min(maxStep, s + 1));
            }}
            className="btn-secondary px-2 py-1.5 text-xs disabled:opacity-40"
            title="Bước kế tiếp"
            aria-label="Bước kế tiếp"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={handleReset} className="btn-secondary px-2.5 py-1.5 text-xs" title="Đặt lại từ đầu">
            <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
          </button>
          <label className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
            <span>Tốc độ</span>
            <input
              type="range"
              min={150}
              max={1000}
              step={50}
              value={1150 - speedMs}
              onChange={(e) => setSpeedMs(clamp(1150 - Number(e.target.value), 150, 1000))}
              className="w-20 accent-accent-600"
              aria-label="Tốc độ mô phỏng thuật toán"
            />
            <span className="font-mono font-semibold">{speedRatio.toFixed(1)}×</span>
          </label>
        </div>
      </div>

      {tab === 'dp' && curDp && (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex flex-wrap gap-1.5">
              {([['knapsack', 'Cái túi 0/1'], ['lis', 'LIS'], ['lcs', 'LCS'], ['grid', 'Lưới 2D']] as const).map(([id, label]) => (
                <button key={id} type="button" onClick={() => setDpProb(id)} className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${dpProb === id ? 'border-accent-500 bg-accent-50 text-accent-700 dark:border-accent-600 dark:bg-accent-950/50 dark:text-accent-300' : 'border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300'}`}>
                  {label}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="border-collapse font-mono text-xs">
                <thead>
                  <tr>
                    <th className="border border-zinc-200 bg-zinc-100 px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">DP</th>
                    {curDp.colLabels.map((c, j) => (
                      <th key={j} className="border border-zinc-200 bg-zinc-100 px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {curDp.table.map((row, i) => (
                    <tr key={i}>
                      <th className="border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-left dark:border-zinc-800 dark:bg-zinc-900">{curDp.rowLabels[i]}</th>
                      {row.map((val, j) => {
                        const isCur = curDp.cur[0] === i && curDp.cur[1] === j;
                        const isSrc = curDp.sources.some(([si, sj]) => si === i && sj === j);
                        return (
                          <td key={j} className={`border border-zinc-200 px-3 py-2 text-center font-bold transition-colors dark:border-zinc-800 ${isCur ? 'bg-accent-600 text-white' : isSrc ? 'bg-amber-200/80 text-amber-950 dark:bg-amber-900/60 dark:text-amber-200' : ''}`}>
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
              <Zap className="mr-1.5 inline h-3.5 w-3.5 text-accent-600" />
              <strong>Bước {stepIdx + 1}/{dpSteps.length}:</strong> {curDp.note}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-950 p-3.5 text-zinc-100 dark:border-zinc-800">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold"><Code2 className="h-3.5 w-3.5 text-accent-400" /> Công thức chuyển trạng thái</span>
              <div className="flex gap-1">
                <button type="button" onClick={() => setLang('cpp')} className={`rounded px-2 py-0.5 text-[10px] ${lang === 'cpp' ? 'bg-accent-600 text-white' : 'bg-zinc-800 text-zinc-400'}`}>C++</button>
                <button type="button" onClick={() => setLang('py')} className={`rounded px-2 py-0.5 text-[10px] ${lang === 'py' ? 'bg-accent-600 text-white' : 'bg-zinc-800 text-zinc-400'}`}>Python</button>
              </div>
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-emerald-300">{CODE_SNIPPETS[dpProb][lang]}</pre>
          </div>
        </div>
      )}

      {tab === 'graph' && curGraph && (
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex gap-1.5">
            {([['dijkstra', 'Dijkstra (có trọng số)'], ['bfs', 'BFS'], ['dfs', 'DFS']] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setGraphAlgo(id)} className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${graphAlgo === id ? 'border-accent-500 bg-accent-50 text-accent-700 dark:bg-accent-950/50 dark:text-accent-300' : 'border-zinc-200 dark:border-zinc-700'}`}>{label}</button>
            ))}
          </div>
          <div
            className="h-60 w-full overflow-hidden rounded-xl bg-zinc-50 dark:bg-zinc-900"
            dangerouslySetInnerHTML={{
              __html: getWasmSync().lab_cs_graph_svg_wasm(
                JSON.stringify({
                  current_node: curGraph.active,
                  visited_nodes: curGraph.visited,
                  path_nodes: [],
                  distances:
                    graphAlgo === 'dfs'
                      ? []
                      : curGraph.dist.map((d) => (Number.isFinite(d) ? d : null)),
                  is_dark: isDark,
                })
              ),
            }}
          />
          <p className="rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">{curGraph.note}</p>
        </div>
      )}

      {tab === 'sort' && curSort && (
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setSortAlgo('quick')} className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${sortAlgo === 'quick' ? 'border-accent-500 bg-accent-50 text-accent-700 dark:bg-accent-950/50 dark:text-accent-300' : 'border-zinc-200 dark:border-zinc-700'}`}>QuickSort</button>
              <button type="button" onClick={() => setSortAlgo('merge')} className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${sortAlgo === 'merge' ? 'border-accent-500 bg-accent-50 text-accent-700 dark:bg-accent-950/50 dark:text-accent-300' : 'border-zinc-200 dark:border-zinc-700'}`}>MergeSort</button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSortSeed([15, 22, 28, 35, 42, 48, 55, 70, 64, 88])}
                className="btn-secondary px-2.5 py-1 text-xs"
              >
                <Sparkles className="h-3 w-3" /> Gần tăng dần
              </button>
              <button
                type="button"
                onClick={() => setSortSeed([95, 84, 76, 68, 59, 47, 38, 29, 21, 12])}
                className="btn-secondary px-2.5 py-1 text-xs"
              >
                Đảo ngược (Worst)
              </button>
              <button type="button" onClick={() => setSortSeed(Array.from({ length: 10 }, () => Math.floor(Math.random() * 88) + 12))} className="btn-secondary px-2.5 py-1 text-xs">
                Trộn mảng mới
              </button>
            </div>
          </div>
          <div className="flex h-48 items-end justify-center gap-2 rounded-xl bg-zinc-50 px-4 pb-4 pt-6 dark:bg-zinc-900">
            {curSort.arr.map((val, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <div className={`w-full rounded-t-md ${effectiveReducedMotion ? '' : 'transition-all'} ${curSort.hi.includes(i) ? 'bg-accent-600' : 'bg-emerald-500/80'}`} style={{ height: `${Math.max(12, val * 1.4)}px` }} />
                <span className="font-mono text-[10px] text-zinc-600 dark:text-zinc-300">{val}</span>
              </div>
            ))}
          </div>
          <p className="rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">{curSort.note}</p>
        </div>
      )}

      {/* Formula / Complexity & Live Metrics Strip */}
      <div className="rounded-xl border border-line bg-surface p-3.5 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-ink-muted">Công thức truy hồi & Độ phức tạp thuật toán</span>
          <span className="font-mono text-[11px] text-accent-600">
            Bước {stepIdx + 1}/{maxStep + 1} · Tiến độ {progressPct}%
          </span>
        </div>
        <div className="overflow-x-auto text-sm text-ink">
          <MathText text={activeComplexityLatex} />
        </div>
      </div>

      <LabQuickQuizCard
        labId="legacy-algorithm-studio"
        subject="tin_hoc"
        title="Kiểm tra nhanh Phòng mô phỏng Thuật toán (+30 MLC · +40 EXP)"
        questions={ALGO_QUIZ}
      />
    </div>
  );
}
