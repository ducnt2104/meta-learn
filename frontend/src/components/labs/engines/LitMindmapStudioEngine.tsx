import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, Feather, Network, RotateCcw, Sparkles, TrendingUp } from 'lucide-react';
import { getWasmSync } from '@/lib/wasmRuntime';
import type { LabCatalogItem, LabEngineProps } from '@/labs-catalog/types';

type LitMode = 'narrative_arc' | 'character_web' | 'poem_rhythm' | 'rhetoric_analyzer';

export interface ArcNode {
  id: string;
  stage: string;
  title: string;
  tension: number; // 0..100
  detail: string;
  quote: string;
}

export interface CharNode {
  id: string;
  name: string;
  role: string;
  traits: string;
  x: number;
  y: number;
  color: string;
}

export interface CharEdge {
  from: string;
  to: string;
  relation: string;
}

export interface PoemLine {
  words: Array<{ text: string; tone: 'B' | 'T'; rhyme?: boolean; caesuraAfter?: boolean }>;
}

export interface RhetoricSpan {
  id: string;
  phrase: string;
  device: string;
  effect: string;
}

export interface LitProfile {
  arcNodes: ArcNode[];
  charNodes: CharNode[];
  charEdges: CharEdge[];
  poemLines: PoemLine[];
  rhetorics: RhetoricSpan[];
}

export function buildLitProfile(item: LabCatalogItem): LitProfile {
  return JSON.parse(getWasmSync().lit_build_profile_json(JSON.stringify(item))) as LitProfile;
}

export const LitMindmapStudioEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  setParam,
  isDark,
  onEngineEvent,
  resetVersion,
  showAnnotations,
}) => {
  const initialMode: LitMode = useMemo(() => {
    const s = `${item.scene} ${item.title}`.toLowerCase();
    if (s.includes('character') || s.includes('nhân vật')) return 'character_web';
    if (s.includes('poem') || s.includes('rhythm') || s.includes('thơ') || s.includes('lục bát') || s.includes('vần') || s.includes('nhịp')) {
      return 'poem_rhythm';
    }
    if (s.includes('rhetoric') || s.includes('tu từ') || s.includes('biện pháp') || s.includes('ẩn dụ') || s.includes('nhân hóa')) {
      return 'rhetoric_analyzer';
    }
    return 'narrative_arc';
  }, [item.scene, item.title]);

  const profile = useMemo(() => buildLitProfile(item), [item]);
  const [mode, setMode] = useState<LitMode>(initialMode);
  const [selectedArcId, setSelectedArcId] = useState('1');
  const [selectedCharId, setSelectedCharId] = useState('c1');
  const [selectedRhetId, setSelectedRhetId] = useState('r1');
  const [showCaesura, setShowCaesura] = useState(showAnnotations ?? true);
  const [exportNote, setExportNote] = useState<string | null>(null);

  useEffect(() => {
    if (showAnnotations !== undefined) {
      setShowCaesura(showAnnotations);
    }
  }, [showAnnotations]);

  useEffect(() => {
    if (resetVersion !== undefined && resetVersion > 0) {
      setSelectedArcId(profile.arcNodes[0]?.id ?? '1');
      setSelectedCharId(profile.charNodes[0]?.id ?? 'c1');
      setSelectedRhetId(profile.rhetorics[0]?.id ?? 'r1');
      setExportNote(null);
    }
  }, [resetVersion, profile.arcNodes, profile.charNodes, profile.rhetorics]);

  useEffect(() => {
    setMode(initialMode);
    setSelectedArcId(profile.arcNodes[0]?.id ?? '1');
    setSelectedCharId(profile.charNodes[0]?.id ?? 'c1');
    setSelectedRhetId(profile.rhetorics[0]?.id ?? 'r1');
    setExportNote(null);
  }, [initialMode, item.id, profile.arcNodes, profile.charNodes, profile.rhetorics]);

  const handleLocalReset = () => {
    setMode(initialMode);
    setSelectedArcId(profile.arcNodes[0]?.id ?? '1');
    setSelectedCharId(profile.charNodes[0]?.id ?? 'c1');
    setSelectedRhetId(profile.rhetorics[0]?.id ?? 'r1');
    setShowCaesura(true);
    setExportNote(null);
    for (const p of item.preset_params) {
      setParam(p.key, p.default);
    }
  };

  const handleExportOutline = () => {
    const md = getWasmSync().lab_lit_export_markdown_wasm(
      JSON.stringify(item),
      JSON.stringify(profile)
    );
    try {
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${item.id || 'mindmap-ngu-van'}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportNote('Đã xuất tệp .md!');
    } catch (err) {
      console.warn('Mindmap file download fallback:', err);
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(md).then(
          () => setExportNote('Đã sao chép dàn ý!'),
          () => setExportNote('Không thể xuất tệp trên trình duyệt này.'),
        );
      } else {
        setExportNote('Trình duyệt không hỗ trợ tải tệp.');
      }
    }
    onEngineEvent?.('mindmap_exported', { labId: item.id });
  };

  // React to numeric stage slider if provided in catalog params
  useEffect(() => {
    const firstKey = Object.keys(params)[0];
    if (!firstKey) return;
    const spec = item.preset_params.find((p) => p.key === firstKey);
    if (!spec || spec.max <= spec.min) return;
    const norm = (params[firstKey] - spec.min) / (spec.max - spec.min);
    const idx = Math.max(0, Math.min(profile.arcNodes.length - 1, Math.round(norm * (profile.arcNodes.length - 1))));
    setSelectedArcId(profile.arcNodes[idx].id);
  }, [params, item.preset_params, profile.arcNodes]);

  const activeArc = profile.arcNodes.find((n) => n.id === selectedArcId) ?? profile.arcNodes[0];
  const activeChar = profile.charNodes.find((c) => c.id === selectedCharId) ?? profile.charNodes[0];
  const activeRhet = profile.rhetorics.find((r) => r.id === selectedRhetId) ?? profile.rhetorics[0];

  const arcSvg = useMemo(
    () => getWasmSync().lab_lit_arc_svg_wasm(JSON.stringify(profile.arcNodes), selectedArcId, isDark),
    [profile.arcNodes, selectedArcId, isDark]
  );

  const charWebSvg = useMemo(
    () =>
      getWasmSync().lab_lit_char_web_svg_wasm(
        JSON.stringify(profile.charNodes),
        JSON.stringify(profile.charEdges),
        selectedCharId,
        isDark
      ),
    [profile.charNodes, profile.charEdges, selectedCharId, isDark]
  );

  return (
    <div
      className={`w-full rounded-2xl border overflow-hidden ${
        isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      {/* Top Studio Tabs */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b text-xs ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-purple-50/60 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['narrative_arc', 'Biểu đồ cốt truyện', TrendingUp],
              ['character_web', 'Sơ đồ nhân vật', Network],
              ['poem_rhythm', 'Thanh điệu & Vần', Feather],
              ['rhetoric_analyzer', 'Biện pháp tu từ', Sparkles],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium ${
                mode === m
                  ? 'bg-purple-500 text-white font-semibold'
                  : isDark
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {exportNote && (
            <span className="text-[11px] font-semibold text-emerald-400">{exportNote}</span>
          )}
          <button
            type="button"
            onClick={handleExportOutline}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border ${
              isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
            }`}
            title="Xuất sơ đồ dàn ý Markdown"
          >
            <Download className="w-3.5 h-3.5" /> Xuất dàn ý
          </button>
          <button
            type="button"
            onClick={handleLocalReset}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border ${
              isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
            }`}
            title="Đặt lại sơ đồ Ngữ văn"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
          </button>
          <span className="text-[11px] font-medium opacity-75 hidden sm:inline-flex items-center gap-1 max-w-[180px] truncate">
            <BookOpen className="w-3.5 h-3.5 text-purple-400 shrink-0" /> {item.title}
          </span>
        </div>
      </div>

      {/* Main Interactive Literary Canvas */}
      <div className="p-4">
        {mode === 'narrative_arc' && (
          <div className="space-y-3">
            <div
              className={`w-full h-[225px] rounded-xl border overflow-hidden ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-purple-50/30 border-purple-200/70'
              }`}
              onClick={(e) => {
                const el = (e.target as Element | null)?.closest('[data-arc-id]');
                const id = el?.getAttribute('data-arc-id');
                if (id) {
                  const pt = profile.arcNodes.find((n) => n.id === id);
                  setSelectedArcId(id);
                  if (pt) onEngineEvent?.('node_selected', { id: pt.id, title: pt.title });
                }
              }}
              dangerouslySetInnerHTML={{ __html: arcSvg }}
            />

            <div
              className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-purple-50/40 border-purple-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-purple-400">
                  {activeArc.stage}: {activeArc.title}
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400">
                  Cao trào: {activeArc.tension}%
                </span>
              </div>
              <p className="leading-relaxed opacity-90">{activeArc.detail}</p>
              <p className="italic text-[11px] opacity-80 border-l-2 border-purple-500 pl-2.5">
                {activeArc.quote}
              </p>
            </div>
          </div>
        )}

        {mode === 'character_web' && (
          <div className="space-y-3">
            <div
              className={`w-full h-[235px] rounded-xl border overflow-hidden ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
              onClick={(e) => {
                const el = (e.target as Element | null)?.closest('[data-char-id]');
                const id = el?.getAttribute('data-char-id');
                if (id) {
                  const ch = profile.charNodes.find((c) => c.id === id);
                  setSelectedCharId(id);
                  if (ch) onEngineEvent?.('node_selected', { id: ch.id, name: ch.name });
                }
              }}
              dangerouslySetInnerHTML={{ __html: charWebSvg }}
            />

            <div
              className={`rounded-xl border p-3 text-xs space-y-1 ${
                isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="font-bold text-sm" style={{ color: activeChar.color }}>
                {activeChar.name} — {activeChar.role}
              </div>
              <p className="opacity-90">{activeChar.traits}</p>
            </div>
          </div>
        )}

        {mode === 'poem_rhythm' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400 font-bold">B</span> Thanh Bằng (ngang, huyền)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold">T</span> Thanh Trắc (sắc, hỏi, ngã, nặng)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-400 font-bold">Vần</span> Hiệp vần chân/lưng
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowCaesura((v) => !v)}
                className={`px-2 py-1 rounded-lg border text-[11px] ${
                  isDark ? 'border-slate-700' : 'border-slate-300'
                }`}
              >
                {showCaesura ? 'Ẩn ngắt nhịp (/)' : 'Hiện ngắt nhịp (/)'}
              </button>
            </div>

            <div
              className={`rounded-xl border p-4 space-y-3 ${
                isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-purple-50/30 border-purple-200/70'
              }`}
            >
              {profile.poemLines.map((line, lIdx) => (
                <div key={lIdx} className={`flex flex-wrap items-center gap-1.5 ${lIdx % 2 === 0 ? 'pl-4' : ''}`}>
                  {line.words.map((w, wIdx) => (
                    <React.Fragment key={wIdx}>
                      <span
                        className={`inline-flex flex-col items-center px-2 py-1 rounded-lg border ${
                          w.rhyme
                            ? 'border-amber-500 bg-amber-500/20'
                            : w.tone === 'B'
                              ? 'border-sky-500/35 bg-sky-500/10'
                              : 'border-rose-500/35 bg-rose-500/10'
                        }`}
                      >
                        <span className="text-sm font-semibold">{w.text}</span>
                        <span
                          className={`text-[9px] font-mono font-bold ${
                            w.rhyme ? 'text-amber-400' : w.tone === 'B' ? 'text-sky-400' : 'text-rose-400'
                          }`}
                        >
                          {w.tone}
                          {w.rhyme ? '·Vần' : ''}
                        </span>
                      </span>
                      {showCaesura && w.caesuraAfter && (
                        <span className="text-purple-400 font-bold px-0.5">/</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {mode === 'rhetoric_analyzer' && (
          <div className="space-y-3">
            <div
              className={`rounded-xl border p-4 space-y-2 ${
                isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="text-[11px] opacity-70 mb-1">Nhấp từng câu thơ để soi chiếu biện pháp tu từ & hiệu quả nghệ thuật:</div>
              {profile.rhetorics.map((r) => {
                const isSel = r.id === selectedRhetId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRhetId(r.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border transition-all text-sm font-medium ${
                      isSel
                        ? 'border-purple-500 bg-purple-500/20 text-purple-300'
                        : isDark
                          ? 'border-slate-800 bg-slate-950/60 hover:bg-slate-800'
                          : 'border-slate-200 bg-white hover:bg-purple-50/40'
                    }`}
                  >
                    “{r.phrase}”
                  </button>
                );
              })}
            </div>

            <div
              className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                isDark ? 'bg-slate-900/80 border-purple-500/40' : 'bg-purple-50/60 border-purple-200'
              }`}
            >
              <div className="font-bold text-purple-400">Biện pháp tu từ: {activeRhet.device}</div>
              <p className="leading-relaxed opacity-90">{activeRhet.effect}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LitMindmapStudioEngine;
