import React, { useEffect, useMemo, useState } from 'react';
import { Cpu, Pause, Play, RotateCcw, StepForward, ToggleLeft } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { getWasmSync } from '@/lib/wasmRuntime';
import { useTheme } from '@/contexts/ThemeContext';

type LogicCpuMode = 'gates' | 'cpu_pipeline';
type CircuitPresetId = 'full_adder' | 'half_adder' | 'mux_2to1';

interface GateDef {
  id: string;
  kind: 'AND' | 'OR' | 'XOR' | 'NOT' | 'NAND';
  inputs: string[];
  x: number;
  y: number;
}

interface CircuitPreset {
  id: CircuitPresetId;
  label: string;
  inputs: string[];
  outputs: string[];
  gates: GateDef[];
}

interface RawLogicCircuitResponse {
  preset_id: CircuitPresetId;
  label: string;
  input_names: string[];
  output_names: string[];
  gates: GateDef[];
  signals: Record<string, boolean>;
  truth_table: Array<{ inputs: Record<string, number>; outputs: Record<string, number> }>;
}

const CIRCUITS: Record<CircuitPresetId, CircuitPreset> = (['full_adder', 'half_adder', 'mux_2to1'] as const).reduce(
  (acc, id) => {
    const res = JSON.parse(getWasmSync().lab_cs_logic_circuit_json(id, '{}', 1)) as RawLogicCircuitResponse;
    acc[id] = {
      id,
      label: res.label,
      inputs: res.input_names,
      outputs: res.output_names,
      gates: res.gates,
    };
    return acc;
  },
  {} as Record<CircuitPresetId, CircuitPreset>,
);

interface PipelineStageInfo {
  id: string;
  title: string;
  desc: string;
}

interface PipelineState {
  cycle: number;
  stages: PipelineStageInfo[];
  instructions: Array<{
    index: number;
    code: string;
    result: string;
    activeStage: string | null;
    retired: boolean;
  }>;
}

const DEFAULT_INPUT_BITS: Record<string, boolean> = {
  A: true,
  B: false,
  Cin: true,
  D0: true,
  D1: false,
  S: false,
};

export const CsLogicCpuEngine: React.FC<LabEngineProps> = ({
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

  const initial = useMemo<{ mode: LogicCpuMode; preset: CircuitPresetId }>(() => {
    const s = `${item.scene} ${item.title}`.toLowerCase();
    if (s.includes('cpu') || s.includes('pipeline') || s.includes('von_neumann') || s.includes('fetch') || s.includes('vi xử lý')) {
      return { mode: 'cpu_pipeline', preset: 'full_adder' };
    }
    if (s.includes('half_adder') || s.includes('bán phần')) return { mode: 'gates', preset: 'half_adder' };
    if (s.includes('mux') || s.includes('dồn kênh')) return { mode: 'gates', preset: 'mux_2to1' };
    return { mode: 'gates', preset: 'full_adder' };
  }, [item.scene, item.title]);

  const [mode, setMode] = useState<LogicCpuMode>(initial.mode);
  const [presetId, setPresetId] = useState<CircuitPresetId>(initial.preset);
  const [inputBits, setInputBits] = useState<Record<string, boolean>>({ ...DEFAULT_INPUT_BITS });

  // CPU Pipeline state
  const [cycle, setCycle] = useState(1);
  const [cpuPlaying, setCpuPlaying] = useState(false);

  useEffect(() => {
    setMode(initial.mode);
    setPresetId(initial.preset);
  }, [initial]);

  useEffect(() => {
    if (resetVersion !== undefined && resetVersion > 0) {
      setCpuPlaying(false);
      setCycle(1);
    }
  }, [resetVersion]);

  // Reflect numeric 0/1 params from catalog sliders if present
  const effectiveInputs = useMemo(() => {
    const next = { ...inputBits };
    const aliases: Record<string, string[]> = {
      A: ['A', 'a', 'inA', 'ina'],
      B: ['B', 'b', 'inB', 'inb'],
      Cin: ['Cin', 'cin', 'c_in'],
      D0: ['D0', 'd0', 'd0_val'],
      D1: ['D1', 'd1', 'd1_val'],
      S: ['S', 's', 'sel0', 'sel'],
    };
    (['A', 'B', 'Cin', 'D0', 'D1', 'S'] as const).forEach((k) => {
      for (const alias of aliases[k]) {
        if (alias in params) {
          next[k] = params[alias] >= 0.5;
          break;
        }
      }
    });
    return next;
  }, [inputBits, params]);

  const preset = CIRCUITS[presetId];

  const evalResult = useMemo(() => {
    const res = JSON.parse(
      getWasmSync().lab_cs_logic_circuit_json(presetId, JSON.stringify(effectiveInputs), cycle),
    ) as RawLogicCircuitResponse;
    return { signals: res.signals || {}, truth_table: res.truth_table || [] };
  }, [presetId, effectiveInputs, cycle]);

  const toggleBit = (name: string) => {
    const nextVal = !effectiveInputs[name];
    setInputBits((prev) => ({ ...prev, [name]: nextVal }));
    if (name in params) setParam(name, nextVal ? 1 : 0);
    else if (name.toLowerCase() in params) setParam(name.toLowerCase(), nextVal ? 1 : 0);
    onEngineEvent?.('input_toggled', { input: name, value: nextVal ? 1 : 0 });
  };

  useEffect(() => {
    if (effectiveReduce && cpuPlaying) {
      setCpuPlaying(false);
    }
  }, [effectiveReduce, cpuPlaying]);

  const effectiveCpuPlaying = shellPlaying !== undefined ? shellPlaying && cpuPlaying : cpuPlaying;

  useEffect(() => {
    if (mode !== 'cpu_pipeline' || !effectiveCpuPlaying || effectiveReduce) return;
    const delayMs = Math.round(950 / Math.max(0.25, timeScale));
    const id = window.setInterval(() => {
      setCycle((c) => (c >= 9 ? 1 : c + 1));
    }, delayMs);
    return () => window.clearInterval(id);
  }, [mode, effectiveCpuPlaying, effectiveReduce, timeScale]);

  const handleLocalReset = () => {
    setMode(initial.mode);
    setPresetId(initial.preset);
    setInputBits({ ...DEFAULT_INPUT_BITS });
    setCpuPlaying(false);
    setCycle(1);
    for (const p of item.preset_params) {
      setParam(p.key, p.default);
    }
  };

  const logicGateSvg = useMemo(
    () =>
      getWasmSync().lab_cs_logic_gate_svg_wasm(
        JSON.stringify(preset),
        JSON.stringify(evalResult.signals),
        isDark
      ),
    [preset, evalResult.signals, isDark]
  );

  const pipelineState = useMemo(
    () => JSON.parse(getWasmSync().lab_cs_cpu_pipeline_json(cycle)) as PipelineState,
    [cycle]
  );

  return (
    <div
      className={`w-full rounded-2xl border overflow-hidden ${
        isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      {/* Top Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b text-xs ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('gates')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium ${
              mode === 'gates'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : isDark
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            <ToggleLeft className="w-3.5 h-3.5" /> Mạch cổng Logic
          </button>
          <button
            type="button"
            onClick={() => setMode('cpu_pipeline')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium ${
              mode === 'cpu_pipeline'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : isDark
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" /> CPU Pipeline (5 tầng)
          </button>
        </div>

        {mode === 'gates' ? (
          <div className="flex items-center gap-1.5">
            <select
              value={presetId}
              onChange={(e) => setPresetId(e.target.value as CircuitPresetId)}
              className={`px-2 py-1 rounded-lg border text-[11px] ${
                isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
              }`}
            >
              {Object.values(CIRCUITS).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleLocalReset}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
              }`}
              title="Đặt lại mạch cổng logic"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={effectiveReduce}
              onClick={() => setCpuPlaying((p) => !p)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 text-slate-950 font-semibold disabled:opacity-40"
            >
              {cpuPlaying && !effectiveReduce ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {cpuPlaying && !effectiveReduce ? 'Dừng xung' : 'Chạy Clock'}
            </button>
            <button
              type="button"
              onClick={() => setCycle((c) => (c >= 9 ? 1 : c + 1))}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
              }`}
            >
              <StepForward className="w-3.5 h-3.5" /> +1 Xung
            </button>
            <button
              type="button"
              onClick={handleLocalReset}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
              }`}
              title="Đặt lại CPU Pipeline"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
            </button>
          </div>
        )}
      </div>

      {/* Main Content */}
      {mode === 'gates' ? (
        <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* Interactive SVG Circuit (compiled in Rust) */}
          <div className="lg:col-span-8">
            <div
              className={`w-full h-[255px] rounded-xl border overflow-hidden ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
              onClick={(e) => {
                const target = (e.target as Element | null)?.closest('[data-toggle-input]');
                const inp = target?.getAttribute('data-toggle-input');
                if (inp) toggleBit(inp);
              }}
              dangerouslySetInnerHTML={{ __html: logicGateSvg }}
            />
            <div className="mt-1.5 text-[11px] opacity-75">
              Nhấp trực tiếp vào các công tắc đầu vào ({preset.inputs.join(', ')}) để bật/tắt mức logic 0 / 1!
            </div>
          </div>

          {/* Live Truth Table */}
          <div className="lg:col-span-4 overflow-x-auto">
            <div className="text-xs font-bold mb-1.5">Bảng chân trị (Truth Table)</div>
            <table className="w-full border-collapse text-center font-mono text-[11px]">
              <thead>
                <tr className={isDark ? 'bg-slate-900' : 'bg-slate-100'}>
                  {preset.inputs.map((inp) => (
                    <th key={inp} className="p-1.5 border border-slate-700/30">
                      {inp}
                    </th>
                  ))}
                  {preset.outputs.map((out) => (
                    <th key={out} className="p-1.5 border border-slate-700/30 text-emerald-400">
                      {out}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {evalResult.truth_table.map((row, idx) => {
                  const isMatch = preset.inputs.every((k) => Boolean(row.inputs[k]) === Boolean(effectiveInputs[k]));
                  return (
                    <tr
                      key={idx}
                      onClick={() => {
                        const updated: Record<string, boolean> = { ...inputBits };
                        preset.inputs.forEach((k) => {
                          updated[k] = Boolean(row.inputs[k]);
                        });
                        setInputBits(updated);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isMatch
                          ? 'bg-emerald-500/25 font-bold text-emerald-300'
                          : isDark
                            ? 'hover:bg-slate-900'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      {preset.inputs.map((k) => (
                        <td key={k} className="p-1 border border-slate-700/25">
                          {row.inputs[k]}
                        </td>
                      ))}
                      {preset.outputs.map((o) => (
                        <td key={o} className="p-1 border border-slate-700/25 font-bold">
                          {row.outputs[o]}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Animated 5-Stage CPU Pipeline View */
        <div className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono">
              Chu kỳ xung nhịp (Clock Cycle): <span className="text-cyan-400 font-bold text-sm">T = {cycle}</span>
            </div>
            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">PC = 0x{(0x100 + Math.min(cycle - 1, 4) * 4).toString(16)}</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400">R1 = {cycle >= 5 ? 14 : 0}</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400">R2 = {cycle >= 6 ? 28 : 0}</span>
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400">R3 = {cycle >= 7 ? 42 : 0}</span>
              <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400">R4 = {cycle >= 8 ? 35 : 0}</span>
            </div>
          </div>

          {/* 5 Pipeline Stages Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {pipelineState.stages.map((st) => {
              const activeInst = pipelineState.instructions.find((ins) => ins.activeStage === st.id) ?? null;
              return (
                <div
                  key={st.id}
                  className={`p-2.5 rounded-xl border transition-all ${
                    activeInst
                      ? 'border-cyan-500 bg-cyan-500/15 shadow-sm'
                      : isDark
                        ? 'border-slate-800 bg-slate-900/50 opacity-60'
                        : 'border-slate-200 bg-slate-50 opacity-65'
                  }`}
                >
                  <div className="text-xs font-bold text-cyan-400">{st.title}</div>
                  <div className="text-[10px] opacity-75 mt-0.5 min-h-[28px]">{st.desc}</div>
                  <div
                    className={`mt-2 px-2 py-1 rounded font-mono text-[10px] font-semibold truncate ${
                      activeInst
                        ? isDark
                          ? 'bg-slate-950 text-emerald-300'
                          : 'bg-white text-emerald-700 border border-emerald-200'
                        : 'opacity-40'
                    }`}
                  >
                    {activeInst ? activeInst.code : 'NOP (rỗi)'}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pipeline Timing Matrix */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono text-[11px]">
              <thead>
                <tr className={isDark ? 'bg-slate-900' : 'bg-slate-100'}>
                  <th className="p-1.5 text-left">Lệnh hợp ngữ (Assembly)</th>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => (
                    <th key={c} className={`p-1.5 text-center ${c === cycle ? 'text-cyan-400 underline' : 'opacity-60'}`}>
                      T{c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pipelineState.instructions.map((inst) => (
                  <tr key={inst.code} className="border-t border-slate-700/20">
                    <td className="p-1.5 font-semibold whitespace-nowrap">{inst.code}</td>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => {
                      const stageIndex = c - 1 - inst.index;
                      const st = stageIndex >= 0 && stageIndex < 5 ? pipelineState.stages[stageIndex].id : '';
                      const isCurrent = c === cycle && st !== '';
                      return (
                        <td
                          key={c}
                          className={`p-1 text-center ${
                            isCurrent
                              ? 'bg-cyan-500 text-slate-950 font-bold rounded'
                              : st && c < cycle
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'opacity-40'
                          }`}
                        >
                          {st || '·'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default CsLogicCpuEngine;
