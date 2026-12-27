import { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, MapPin, Pause, Play, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { InteractiveMindmap } from '@/components/InteractiveMindmap';
import { useTheme } from '@/contexts/ThemeContext';
import { getWasmSync } from '@/lib/wasmRuntime';
import type { MindmapNode } from '@/types';
import { safeDiv } from './labMath';
import { LabQuickQuizCard, type QuickQuizQuestion } from './LabQuickQuizCard';

interface TimelineMilestone {
  id: string;
  year: string;
  title: string;
  era: string;
  location: string;
  summary: string;
  significance: string;
}

interface TimelineDeck {
  id: string;
  label: string;
  items: TimelineMilestone[];
}

const RAW_HISTORY_BUNDLE = JSON.parse(getWasmSync().lab_history_decks_json()) as {
  decks: TimelineDeck[];
  quiz: Array<{
    id: string;
    question: string;
    options: string[];
    answer_index: number;
    explanation: string;
  }>;
};

const PRESET_DECKS: TimelineDeck[] = RAW_HISTORY_BUNDLE.decks;
const HISTORY_QUIZ: QuickQuizQuestion[] = RAW_HISTORY_BUNDLE.quiz.map((q) => ({
  id: q.id,
  question: q.question,
  options: q.options,
  answerIndex: q.answer_index,
  explanation: q.explanation,
}));

export default function HistoryTimelineLab() {
  const { effectiveReducedMotion } = useTheme();
  const [deckId, setDeckId] = useState<string>('vn_modern');
  const [customItems, setCustomItems] = useState<TimelineMilestone[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'timeline' | 'mindmap'>('timeline');
  const [showAdd, setShowAdd] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [draft, setDraft] = useState({ year: '', title: '', era: '', location: '', summary: '', significance: '' });

  const items = useMemo(() => {
    if (deckId === 'custom') return customItems;
    const deck = PRESET_DECKS.find((d) => d.id === deckId) || PRESET_DECKS[0];
    return deck.items;
  }, [deckId, customItems]);

  const safeIdx = items.length > 0 ? Math.min(selectedIdx, items.length - 1) : 0;
  const active = items[safeIdx] || null;
  const timelinePct = items.length <= 1 ? 100 : Math.round(safeDiv(safeIdx, items.length - 1, 0) * 100);

  useEffect(() => {
    if (effectiveReducedMotion && playing) {
      setPlaying(false);
    }
  }, [effectiveReducedMotion, playing]);

  useEffect(() => {
    if (!playing || effectiveReducedMotion || items.length <= 1) return;
    const id = window.setInterval(() => {
      setSelectedIdx((prev) => {
        if (prev >= items.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1800);
    return () => window.clearInterval(id);
  }, [playing, effectiveReducedMotion, items.length]);

  const handleReset = () => {
    setPlaying(false);
    setDeckId('vn_modern');
    setSelectedIdx(0);
    setViewMode('timeline');
    setShowAdd(false);
  };

  const mindmapTree: MindmapNode = useMemo(() => {
    const label =
      deckId === 'custom'
        ? 'Dòng thời gian tùy chỉnh'
        : PRESET_DECKS.find((d) => d.id === deckId)?.label || 'Dòng thời gian Lịch sử';
    return {
      id: 'timeline_root',
      label,
      summary: `Tổng hợp ${items.length} cột mốc lịch sử trọng tâm theo trình tự thời gian.`,
      color_group: 'root',
      children: items.map((m, i) => ({
        id: m.id,
        label: `${m.year} — ${m.title}`,
        summary: `${m.summary}\n\nÝ nghĩa: ${m.significance}`,
        color_group: ['emerald', 'sky', 'amber', 'violet', 'rose'][i % 5],
        children: m.location
          ? [{ id: `${m.id}_loc`, label: `Địa điểm: ${m.location}`, summary: `Giai đoạn: ${m.era}`, children: [] }]
          : [],
      })),
    };
  }, [deckId, items]);

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.year.trim() || !draft.title.trim()) return;
    const item: TimelineMilestone = {
      id: `cm_${Date.now()}`,
      year: draft.year.trim(),
      title: draft.title.trim(),
      era: draft.era.trim() || 'Mốc tùy chỉnh',
      location: draft.location.trim() || '—',
      summary: draft.summary.trim() || 'Chưa có tóm tắt chi tiết.',
      significance: draft.significance.trim() || 'Ghi chú ôn tập cá nhân.',
    };
    if (deckId !== 'custom') {
      setCustomItems([...items, item]);
      setDeckId('custom');
      setSelectedIdx(items.length);
    } else {
      setCustomItems((prev) => [...prev, item]);
      setSelectedIdx(customItems.length);
    }
    setDraft({ year: '', title: '', era: '', location: '', summary: '', significance: '' });
    setShowAdd(false);
  };

  const handleDeleteCustom = (id: string) => {
    setCustomItems((prev) => prev.filter((x) => x.id !== id));
    setSelectedIdx(0);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {PRESET_DECKS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setDeckId(d.id);
                setSelectedIdx(0);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                deckId === d.id
                  ? 'border-accent-500 bg-accent-50 text-accent-700 dark:border-accent-600 dark:bg-accent-950/60 dark:text-accent-300'
                  : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
              }`}
            >
              {d.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setDeckId('custom');
              setSelectedIdx(0);
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              deckId === 'custom'
                ? 'border-accent-500 bg-accent-50 text-accent-700 dark:border-accent-600 dark:bg-accent-950/60 dark:text-accent-300'
                : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
            }`}
          >
            Dòng thời gian tự tạo ({customItems.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex rounded-lg bg-surface-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`rounded-md px-2.5 py-1 font-medium ${viewMode === 'timeline' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'}`}
            >
              Trục thời gian
            </button>
            <button
              type="button"
              onClick={() => setViewMode('mindmap')}
              className={`rounded-md px-2.5 py-1 font-medium ${viewMode === 'mindmap' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'}`}
            >
              Bản đồ kiến thức
            </button>
          </div>
          {viewMode === 'timeline' && items.length > 1 && (
            <button
              type="button"
              disabled={effectiveReducedMotion}
              onClick={() => {
                if (safeIdx >= items.length - 1) setSelectedIdx(0);
                setPlaying((p) => !p);
              }}
              className="btn-secondary min-h-[32px] px-2.5 py-1 text-xs disabled:opacity-45"
            >
              {playing && !effectiveReducedMotion ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing && !effectiveReducedMotion ? 'Dừng' : 'Tự chạy'}
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            className="btn-secondary min-h-[32px] px-2.5 py-1 text-xs"
            title="Đặt lại dòng thời gian"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
          </button>
          <button type="button" onClick={() => setShowAdd((v) => !v)} className="btn-accent min-h-[32px] px-2.5 py-1 text-xs">
            <Plus className="h-3.5 w-3.5" /> Thêm mốc sự kiện
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleAddMilestone} className="grid gap-2.5 rounded-xl border border-line bg-surface-muted/60 p-4 text-xs sm:grid-cols-3">
          <input className="input text-xs" placeholder="Thời gian (vd: 19/05/1941)" value={draft.year} onChange={(e) => setDraft({ ...draft, year: e.target.value })} required />
          <input className="input text-xs sm:col-span-2" placeholder="Tên sự kiện lịch sử..." value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required />
          <input className="input text-xs" placeholder="Giai đoạn / Chủ đề" value={draft.era} onChange={(e) => setDraft({ ...draft, era: e.target.value })} />
          <input className="input text-xs sm:col-span-2" placeholder="Địa điểm diễn ra" value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} />
          <textarea className="input min-h-[60px] text-xs sm:col-span-3" placeholder="Diễn biến chính..." value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} />
          <input className="input text-xs sm:col-span-2" placeholder="Ý nghĩa lịch sử..." value={draft.significance} onChange={(e) => setDraft({ ...draft, significance: e.target.value })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary min-h-[34px] text-xs">Hủy</button>
            <button type="submit" className="btn-primary min-h-[34px] text-xs">Lưu mốc</button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-muted/40 p-8 text-center text-sm text-ink-muted">
          Chưa có mốc sự kiện tùy chỉnh nào. Nhấn <strong>&ldquo;Thêm mốc sự kiện&rdquo;</strong> để tự xây dòng thời gian ôn tập.
        </div>
      ) : viewMode === 'mindmap' ? (
        <InteractiveMindmap data={mindmapTree} title={mindmapTree.label} height={420} />
      ) : (
        <div className="space-y-4">
          {/* Interactive Horizontal Scrubber */}
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="relative overflow-x-auto pb-2">
              <div className="relative flex min-w-max items-center gap-6 px-4 py-4">
                <div className="absolute left-6 right-6 top-1/2 h-0.5 -translate-y-1/2 bg-line-strong" />
                {items.map((m, idx) => {
                  const isSel = idx === safeIdx;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      className="relative z-10 flex flex-col items-center gap-2 text-center focus:outline-none"
                    >
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                          isSel ? 'bg-accent-600 text-white' : 'bg-surface-muted text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {m.year}
                      </span>
                      <span
                        className={`h-4 w-4 rounded-full border-2 transition-transform ${
                          isSel
                            ? 'scale-125 border-accent-600 bg-accent-500 ring-4 ring-accent-500/20'
                            : 'border-line-strong bg-surface hover:border-accent-500'
                        }`}
                      />
                      <span className={`max-w-[130px] truncate text-xs ${isSel ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
                        {m.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {items.length > 1 && (
              <div className="mt-2 flex items-center gap-3">
                <button
                  type="button"
                  disabled={safeIdx === 0}
                  onClick={() => setSelectedIdx((i) => Math.max(0, i - 1))}
                  className="btn-secondary min-h-[32px] px-2 py-1 text-xs"
                  aria-label="Mốc trước"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  min={0}
                  max={items.length - 1}
                  value={safeIdx}
                  onChange={(e) => setSelectedIdx(Number(e.target.value))}
                  className="flex-1 accent-accent-600"
                />
                <button
                  type="button"
                  disabled={safeIdx >= items.length - 1}
                  onClick={() => setSelectedIdx((i) => Math.min(items.length - 1, i + 1))}
                  className="btn-secondary min-h-[32px] px-2 py-1 text-xs"
                  aria-label="Mốc tiếp theo"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Selected Milestone Detail Card */}
          {active && (
            <div className="card space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="badge-accent font-mono">
                      <Calendar className="h-3 w-3" /> {active.year}
                    </span>
                    <span className="badge-neutral">{active.era}</span>
                    {active.location && (
                      <span className="badge-neutral">
                        <MapPin className="h-3 w-3" /> {active.location}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-ink">{active.title}</h3>
                </div>
                {deckId === 'custom' && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCustom(active.id)}
                    className="btn-ghost text-status-danger"
                    title="Xóa mốc này"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="reading-prose space-y-2 text-ink-secondary">
                <p>{active.summary}</p>
                <div className="rounded-xl border border-accent-200 bg-accent-50/50 p-3.5 text-ink dark:border-accent-900/60 dark:bg-accent-950/30">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-700 dark:text-accent-300">
                    <Sparkles className="h-3.5 w-3.5" /> Ý nghĩa & Ghi nhớ trọng tâm
                  </p>
                  <p className="mt-1">{active.significance}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Historical Metrics Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs">
        <span className="font-medium text-ink-secondary">
          Mốc hiện tại: <strong className="font-mono text-ink">{items.length > 0 ? `${safeIdx + 1}/${items.length}` : '0/0'}</strong>
          {active ? ` · ${active.year}` : ''}
        </span>
        <span className="font-mono text-ink-muted">
          Tiến độ trục lịch sử: <strong className="text-accent-600">{timelinePct}%</strong>
        </span>
      </div>

      <LabQuickQuizCard
        labId="legacy-history-timeline"
        subject="lich_su"
        title="Kiểm tra nhanh Dòng thời gian Lịch sử (+30 MLC · +40 EXP)"
        questions={HISTORY_QUIZ}
      />
    </div>
  );
}
