import React, { Suspense, useMemo, useState } from 'react';
import { Plus, RotateCcw, Search, Sparkles, Trash2 } from 'lucide-react';
import { InteractiveMindmap } from '@/components/InteractiveMindmap';
import { MathText } from '@/components/MathText';
import { getWasmSync } from '@/lib/wasmRuntime';
import type { MindmapNode } from '@/types';
import { LabQuickQuizCard, type QuickQuizQuestion } from './LabQuickQuizCard';

const LazyScratchpad = React.lazy(() => import('@/components/ScratchpadCanvas'));

const CHEM_PERIODIC_QUIZ: QuickQuizQuestion[] = [
  {
    id: 'chem-periodic-q1',
    question: 'Trong một nguyên tử trung hòa điện, số hiệu nguyên tử $Z$ luôn bằng đại lượng nào?',
    options: [
      'Số nơtron trong hạt nhân',
      'Số proton và bằng số electron',
      'Nguyên tử khối trung bình',
      'Số lớp electron ngoài cùng',
    ],
    answerIndex: 1,
    explanation: 'Số hiệu nguyên tử $Z$ xác định số proton trong hạt nhân, và ở nguyên tử trung hòa điện thì $Z = p = e$.',
  },
  {
    id: 'chem-periodic-q2',
    question: 'Hiệu độ âm điện $\\Delta\\chi$ giữa hai nguyên tử thỏa mãn điều kiện nào thường hình thành liên kết ion?',
    options: ['$\\Delta\\chi = 0$', '$0 < \\Delta\\chi < 0.4$', '$0.4 \\le \\Delta\\chi < 1.7$', '$\\Delta\\chi \\ge 1.7$'],
    answerIndex: 3,
    explanation: 'Theo thang Pauling, khi $\\Delta\\chi \\ge 1.7$ (ví dụ giữa kim loại kiềm và halogen như $\\text{NaCl}$), liên kết có bản chất ion.',
  },
  {
    id: 'chem-periodic-q3',
    question: 'Các nguyên tố nhóm VIIIA (He, Ne, Ar, Kr, Xe...) có đặc điểm cấu hình electron lớp ngoài cùng nào?',
    options: [
      'Có 1 electron hóa trị rất hoạt động',
      'Có 7 electron lớp ngoài cùng',
      'Đạt cấu hình bền vững (bão hòa $ns^2np^6$, riêng He là $1s^2$)',
      'Đều là kim loại chuyển tiếp',
    ],
    answerIndex: 2,
    explanation: 'Khí hiếm nhóm VIIIA có lớp vỏ electron ngoài cùng bão hòa nên trơ về mặt hóa học ở điều kiện thường.',
  },
];

type ElementCategory =
  | 'alkali'
  | 'alkaline'
  | 'transition'
  | 'post_transition'
  | 'metalloid'
  | 'nonmetal'
  | 'halogen'
  | 'noble'
  | 'lanthanide'
  | 'actinide';

interface ElementInfo {
  z: number;
  sym: string;
  name: string;
  mass: string;
  period: number;
  group: number;
  category: ElementCategory;
  config: string;
  en: string;
  ox: string;
}

const ELEMENTS: ElementInfo[] = JSON.parse(
  getWasmSync().chem_periodic_table_json()
) as ElementInfo[];

const CATEGORY_META: Record<ElementCategory, { label: string; cls: string }> = {
  alkali: {
    label: 'Kim loại kiềm',
    cls: 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/45 dark:text-rose-200',
  },
  alkaline: {
    label: 'Kiềm thổ',
    cls: 'border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-800 dark:bg-orange-950/45 dark:text-orange-200',
  },
  transition: {
    label: 'Kim loại chuyển tiếp',
    cls: 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/45 dark:text-sky-200',
  },
  post_transition: {
    label: 'Kim loại sau CT',
    cls: 'border-cyan-300 bg-cyan-50 text-cyan-900 dark:border-cyan-800 dark:bg-cyan-950/45 dark:text-cyan-200',
  },
  metalloid: {
    label: 'Á kim',
    cls: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/45 dark:text-amber-200',
  },
  nonmetal: {
    label: 'Phi kim',
    cls: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/45 dark:text-emerald-200',
  },
  halogen: {
    label: 'Halogen',
    cls: 'border-teal-300 bg-teal-50 text-teal-900 dark:border-teal-800 dark:bg-teal-950/45 dark:text-teal-200',
  },
  noble: {
    label: 'Khí hiếm',
    cls: 'border-violet-300 bg-violet-50 text-violet-900 dark:border-violet-800 dark:bg-violet-950/45 dark:text-violet-200',
  },
  lanthanide: {
    label: 'Họ Lantan',
    cls: 'border-pink-300 bg-pink-50 text-pink-900 dark:border-pink-800 dark:bg-pink-950/45 dark:text-pink-200',
  },
  actinide: {
    label: 'Họ Actini',
    cls: 'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-900 dark:border-fuchsia-800 dark:bg-fuchsia-950/45 dark:text-fuchsia-200',
  },
};

const DEFAULT_MINDMAP: MindmapNode = {
  id: 'chem_root',
  label: 'Phản ứng Hóa học & Liên kết',
  summary: 'Hệ thống hóa các loại liên kết hóa học và phân loại phản ứng trọng tâm.',
  color_group: 'root',
  children: [
    {
      id: 'b1',
      label: 'Liên kết hóa học',
      color_group: 'emerald',
      summary: 'Các nguyên tử liên kết để đạt cấu hình electron bền vững của khí hiếm.',
      children: [
        { id: 'b1_1', label: 'Liên kết Ion', summary: 'Hình thành do lực hút tĩnh điện giữa cation và anion (Δχ ≥ 1,7).', children: [] },
        { id: 'b1_2', label: 'Liên kết Cộng hóa trị', summary: 'Dùng chung cặp electron giữa hai nguyên tử phi kim.', children: [] },
        { id: 'b1_3', label: 'Liên kết Hiđro', summary: 'Tương tác yếu giữa nguyên tử H linh động với F, O, N.', children: [] },
      ],
    },
    {
      id: 'b2',
      label: 'Tốc độ & Cân bằng',
      color_group: 'sky',
      summary: 'Các yếu tố ảnh hưởng đến tốc độ phản ứng và nguyên lý chuyển dịch cân bằng Le Chatelier.',
      children: [
        { id: 'b2_1', label: 'Nồng độ & Áp suất', summary: 'Tăng nồng độ hoặc áp suất chất khí làm tăng tần suất va chạm hiệu quả.', children: [] },
        { id: 'b2_2', label: 'Nhiệt độ & Xúc tác', summary: 'Xúc tác làm giảm năng lượng hoạt hóa mà không bị tiêu hao.', children: [] },
      ],
    },
    {
      id: 'b3',
      label: 'Oxi hóa – Khử',
      color_group: 'amber',
      summary: 'Chất khử cho electron (số oxi hóa tăng), chất oxi hóa nhận electron (số oxi hóa giảm).',
      children: [
        { id: 'b3_1', label: 'Cân bằng thăng bằng e', summary: 'Tổng số electron nhường luôn bằng tổng số electron nhận.', children: [] },
      ],
    },
  ],
};

function normalizeVi(s: string): string {
  return getWasmSync().normalize_vn_keywords(s || '');
}

export default function ChemistryPeriodicLab() {
  const [tab, setTab] = useState<'table' | 'mindmap' | 'scratch'>('table');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ElementCategory>('all');
  const [periodFilter, setPeriodFilter] = useState<number>(0);
  const [selected, setSelected] = useState<ElementInfo>(ELEMENTS[5]); // Carbon

  const [mindmap, setMindmap] = useState<MindmapNode>(DEFAULT_MINDMAP);
  const [newBranchLabel, setNewBranchLabel] = useState('');
  const [newBranchSummary, setNewBranchSummary] = useState('');
  const [targetParentId, setTargetParentId] = useState<string>('chem_root');

  const filtered = useMemo(() => {
    const q = normalizeVi(search.trim());
    return ELEMENTS.filter((el) => {
      if (catFilter !== 'all' && el.category !== catFilter) return false;
      if (periodFilter > 0 && el.period !== periodFilter) return false;
      if (!q) return true;
      return (
        String(el.z) === q ||
        el.sym.toLowerCase().includes(q) ||
        normalizeVi(el.name).includes(q) ||
        normalizeVi(CATEGORY_META[el.category].label).includes(q)
      );
    });
  }, [search, catFilter, periodFilter]);

  const flatNodes = useMemo(() => {
    const acc: Array<{ id: string; label: string }> = [];
    const walk = (n: MindmapNode, prefix = '') => {
      acc.push({ id: n.id, label: `${prefix}${n.label}` });
      for (const c of n.children || []) walk(c, `${prefix}— `);
    };
    walk(mindmap);
    return acc;
  }, [mindmap]);

  const addMindmapChild = () => {
    if (!newBranchLabel.trim()) return;
    const child: MindmapNode = {
      id: `n_${Date.now()}`,
      label: newBranchLabel.trim(),
      summary: newBranchSummary.trim() || undefined,
      children: [],
    };
    const insert = (node: MindmapNode): MindmapNode => {
      if (node.id === targetParentId) {
        return { ...node, children: [...node.children, child] };
      }
      return { ...node, children: node.children.map(insert) };
    };
    setMindmap((prev) => insert(prev));
    setNewBranchLabel('');
    setNewBranchSummary('');
  };

  const removeMindmapNode = (id: string) => {
    if (id === mindmap.id) return;
    const strip = (node: MindmapNode): MindmapNode => ({
      ...node,
      children: node.children.filter((c) => c.id !== id).map(strip),
    });
    setMindmap((prev) => strip(prev));
    if (targetParentId === id) setTargetParentId(mindmap.id);
  };

  const handleReset = () => {
    if (tab === 'table') {
      setSearch('');
      setCatFilter('all');
      setPeriodFilter(0);
      setSelected(ELEMENTS[5]); // Carbon
    } else if (tab === 'mindmap') {
      setMindmap(DEFAULT_MINDMAP);
      setNewBranchLabel('');
      setNewBranchSummary('');
      setTargetParentId('chem_root');
    }
  };

  const parsedMass = Number.parseFloat(selected.mass.replace(/[()]/g, ''));
  const approxNeutrons = Number.isFinite(parsedMass) ? Math.max(0, Math.round(parsedMass) - selected.z) : null;
  const bohrDetail = useMemo(() => {
    return JSON.parse(getWasmSync().chem_periodic_element_detail_json(selected.z)) as {
      shells: number[];
      valenceElectrons: number;
      orbitals: Array<{ subshell: string; electrons: number; capacity: number }>;
      bohrSvg: string;
    };
  }, [selected.z]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-fit flex-wrap gap-1.5 rounded-xl bg-surface-muted p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setTab('table')}
            className={`rounded-lg px-3 py-1.5 transition-colors ${
              tab === 'table' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Bảng tuần hoàn 118 nguyên tố
          </button>
          <button
            type="button"
            onClick={() => setTab('mindmap')}
            className={`rounded-lg px-3 py-1.5 transition-colors ${
              tab === 'mindmap' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Sơ đồ tư duy tương tác
          </button>
          <button
            type="button"
            onClick={() => setTab('scratch')}
            className={`rounded-lg px-3 py-1.5 transition-colors ${
              tab === 'scratch' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Bảng nháp vẽ tay
          </button>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="btn-secondary min-h-[32px] px-2.5 py-1 text-xs"
          title="Đặt lại bộ lọc & sơ đồ mặc định"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
        </button>
      </div>

      {tab === 'table' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-ink-muted">
              <Sparkles className="h-3.5 w-3.5 text-accent-500" /> Tra cứu nhanh:
            </span>
            {(
              [
                ['Kim loại kiềm (IA)', () => { setCatFilter('alkali'); setPeriodFilter(0); setSearch(''); setSelected(ELEMENTS[10]); }],
                ['Halogen (VIIA)', () => { setCatFilter('halogen'); setPeriodFilter(0); setSearch(''); setSelected(ELEMENTS[16]); }],
                ['Khí hiếm (VIIIA)', () => { setCatFilter('noble'); setPeriodFilter(0); setSearch(''); setSelected(ELEMENTS[9]); }],
                ['Chu kỳ 3', () => { setCatFilter('all'); setPeriodFilter(3); setSearch(''); setSelected(ELEMENTS[10]); }],
                ['Sắt (Fe, Z=26)', () => { setCatFilter('all'); setPeriodFilter(0); setSearch(''); setSelected(ELEMENTS[25]); }],
              ] as const
            ).map(([lbl, fn]) => (
              <button
                key={lbl}
                type="button"
                onClick={fn}
                className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary hover:border-accent-500 hover:bg-surface-muted hover:text-ink"
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
                <input
                  className="input py-1.5 pl-8 text-xs"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo Z, ký hiệu (Fe, Au), tên nguyên tố..."
                />
              </div>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as 'all' | ElementCategory)}
                className="input w-auto py-1.5 text-xs"
              >
                <option value="all">Tất cả nhóm chất (118)</option>
                {(Object.keys(CATEGORY_META) as ElementCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_META[k].label}
                  </option>
                ))}
              </select>
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(Number(e.target.value))}
                className="input w-auto py-1.5 text-xs"
              >
                <option value={0}>Mọi chu kỳ</option>
                {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                  <option key={p} value={p}>
                    Chu kỳ {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="text-ink-muted">Đang hiển thị {filtered.length}/118 nguyên tố</span>
            </div>

            <div className="grid max-h-[420px] grid-cols-4 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-6 md:grid-cols-9">
              {filtered.map((el) => (
                <button
                  key={el.z}
                  type="button"
                  onClick={() => setSelected(el)}
                  className={`rounded-xl border p-2 text-left transition-transform hover:scale-[1.03] ${
                    CATEGORY_META[el.category].cls
                  } ${selected.z === el.z ? 'ring-2 ring-accent-500' : ''}`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] opacity-75">
                    <span>{el.z}</span>
                    <span>{el.mass}</span>
                  </div>
                  <p className="text-base font-bold leading-tight">{el.sym}</p>
                  <p className="truncate text-[10px]">{el.name}</p>
                </button>
              ))}
            </div>
          </div>

          <div className={`h-fit space-y-3 rounded-2xl border p-4 text-xs ${CATEGORY_META[selected.category].cls}`}>
            <div className="flex items-center justify-between font-mono text-xs opacity-80">
              <span>Z = {selected.z}</span>
              <span>
                Chu kỳ {selected.period} • Nhóm {selected.group}
              </span>
            </div>
            <div>
              <p className="text-3xl font-bold leading-none">{selected.sym}</p>
              <p className="mt-1 text-base font-semibold">{selected.name}</p>
              <span className="mt-1.5 inline-block rounded-full border border-current/25 px-2 py-0.5 text-[11px] font-medium">
                {CATEGORY_META[selected.category].label}
              </span>
            </div>
            <div className="space-y-1.5 border-t border-current/20 pt-3 font-mono">
              <p>Nguyên tử khối: <strong>{selected.mass} amu</strong></p>
              <p>Số nơtron (ước tính): <strong>{approxNeutrons !== null ? approxNeutrons : '—'}</strong></p>
              <p>Cấu hình e: <strong>{selected.config}</strong></p>
              <p>Độ âm điện (Pauling): <strong>{selected.en}</strong></p>
              <p>Số oxi hóa phổ biến: <strong>{selected.ox}</strong></p>
              <p>Lớp electron: <strong>{bohrDetail.shells.join(' – ')}</strong> ({bohrDetail.valenceElectrons} e hóa trị)</p>
            </div>
            {bohrDetail.bohrSvg && (
              <div
                className="mx-auto flex h-36 w-36 items-center justify-center rounded-xl bg-slate-950/85 p-1"
                dangerouslySetInnerHTML={{ __html: bohrDetail.bohrSvg }}
              />
            )}
          </div>
        </div>
        </div>
      )}

      {tab === 'mindmap' && (
        <div className="grid gap-4 lg:grid-cols-[310px_1fr]">
          <div className="space-y-3 rounded-xl border border-line bg-surface p-4 text-xs">
            <h3 className="text-sm font-semibold text-ink">Chỉnh sửa nhánh Sơ đồ tư duy</h3>
            <div>
              <label className="label">Chủ đề trung tâm</label>
              <input
                className="input text-xs"
                value={mindmap.label}
                onChange={(e) => setMindmap((prev) => ({ ...prev, label: e.target.value }))}
              />
            </div>

            <div className="space-y-2 border-t border-line pt-3">
              <label className="label">Thêm nhánh mới vào</label>
              <select
                className="input text-xs"
                value={targetParentId}
                onChange={(e) => setTargetParentId(e.target.value)}
              >
                {flatNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <input
                className="input text-xs"
                placeholder="Tên nhánh kiến thức..."
                value={newBranchLabel}
                onChange={(e) => setNewBranchLabel(e.target.value)}
              />
              <textarea
                className="input min-h-[64px] text-xs"
                placeholder="Tóm tắt chi tiết (hiện khi bấm vào nhánh)..."
                value={newBranchSummary}
                onChange={(e) => setNewBranchSummary(e.target.value)}
              />
              <button type="button" onClick={addMindmapChild} className="btn-accent w-full text-xs">
                <Plus className="h-3.5 w-3.5" /> Thêm nhánh
              </button>
            </div>

            <div className="max-h-44 space-y-1 overflow-y-auto border-t border-line pt-3">
              <p className="font-medium text-ink-muted">Các nhánh hiện có</p>
              {flatNodes.slice(1).map((n) => (
                <div key={n.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface-muted/70 px-2.5 py-1.5">
                  <span className="truncate text-ink">{n.label}</span>
                  <button
                    type="button"
                    onClick={() => removeMindmapNode(n.id)}
                    className="text-ink-muted hover:text-status-danger"
                    title="Xóa nhánh"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <InteractiveMindmap data={mindmap} title={mindmap.label} height={440} />
        </div>
      )}

      {tab === 'scratch' && (
        <Suspense fallback={<p className="text-xs text-ink-muted">Đang tải bảng nháp...</p>}>
          <LazyScratchpad open onClose={() => setTab('table')} />
        </Suspense>
      )}

      {/* Formula & Atomic Relation Readout */}
      <div className="rounded-xl border border-line bg-surface p-3.5 text-xs">
        <p className="mb-1 font-semibold text-ink-muted">Hệ thức cấu tạo nguyên tử & Liên kết hóa học</p>
        <div className="overflow-x-auto text-sm text-ink">
          <MathText
            text={`$$Z = p = e = ${selected.z}, \\quad A \\approx Z + N ${approxNeutrons !== null ? `= ${selected.z} + ${approxNeutrons}` : ''}, \\quad \\Delta\\chi \\ge 1.7 \\Rightarrow \\text{Liên kết ion}$$`}
          />
        </div>
      </div>

      <LabQuickQuizCard
        labId="legacy-chemistry-periodic"
        subject="hoa_hoc"
        title="Kiểm tra nhanh Bảng tuần hoàn & Liên kết (+30 MLC · +40 EXP)"
        questions={CHEM_PERIODIC_QUIZ}
      />
    </div>
  );
}
