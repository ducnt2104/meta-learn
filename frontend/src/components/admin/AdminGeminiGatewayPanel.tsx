import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/contexts/ToastContext';
import {
  addAdminGeminiKeyV8,
  deleteAdminGeminiKeyV8,
  getAdminGeminiConfigV8,
  getAdminGeminiKeysV8,
  resetAdminGeminiKeyV8,
  testAdminGeminiGatewayV8,
  testAdminGeminiKeyV8,
  updateAdminGeminiConfigV8,
  type GeminiConfigV8,
  type GeminiGatewayTestReportV8,
  type GeminiKeyDiagnosticV8,
  type GeminiMaskedKeyV8,
  type GeminiPoolSummaryV8,
} from '@/lib/apiV6Admin';
import { formatDateTime, formatNumber } from '@/lib/format';

export const GEMINI_MODEL_PRESETS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.5-pro',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-3-flash-preview',
] as const;

export const DEFAULT_GEMINI_DIAGNOSTIC_PROMPT =
  'Phân tích ngắn gọn trong 2 câu tiếng Việt: Vì sao học sinh hay nhầm đạo hàm của sin(2x) và nêu công thức đúng.';

export function parseFallbackModelInput(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of raw.split(/[\n,;]+/)) {
    const cleaned = token
      .trim()
      .replace(/^models\//i, '')
      .replace(/^['"]+|['"]+$/g, '');
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

export interface FormattedGeminiKeyDiagnostic {
  id: string;
  maskedKey: string;
  label: string;
  statusBadge: string;
  tone: 'success' | 'warning' | 'danger';
  httpBadge: string;
  latencyLabel: string;
  modelLabel: string;
  errorReason: string;
}

export function formatGeminiDiagnosticRow(
  diag: GeminiKeyDiagnosticV8
): FormattedGeminiKeyDiagnostic {
  const statusUpper = String(diag.status || '').toUpperCase();
  const tone: 'success' | 'warning' | 'danger' = diag.ok
    ? 'success'
    : statusUpper === 'COOLDOWN' || diag.status_code === 429
    ? 'warning'
    : 'danger';

  const statusBadge = diag.ok
    ? 'Hoạt động tốt'
    : statusUpper === 'COOLDOWN' || diag.status_code === 429
    ? 'Giới hạn / Tạm nghỉ'
    : statusUpper === 'DEAD'
    ? 'Ngừng hoạt động'
    : 'Lỗi kết nối';

  const httpBadge =
    typeof diag.status_code === 'number' && diag.status_code > 0
      ? `HTTP ${diag.status_code}`
      : diag.ok
      ? 'HTTP 200'
      : 'NO_HTTP';

  const latencyLabel =
    typeof diag.latency_ms === 'number' && Number.isFinite(diag.latency_ms) && diag.latency_ms > 0
      ? `${formatNumber(Math.round(diag.latency_ms))} ms`
      : '—';

  return {
    id: diag.id,
    maskedKey: diag.masked_key || diag.masked || diag.id,
    label: diag.label || 'Gemini Key',
    statusBadge,
    tone,
    httpBadge,
    latencyLabel,
    modelLabel: diag.model_used || '—',
    errorReason: diag.error?.trim() || (diag.ok ? 'Không có lỗi' : 'Không rõ nguyên nhân'),
  };
}

export function formatGeminiTestSummary(report: GeminiGatewayTestReportV8): {
  headline: string;
  passedKeys: number;
  failedKeys: number;
  latencyLabel: string;
  modelUsed: string;
} {
  const keys = Array.isArray(report.keys) ? report.keys : [];
  const passedKeys = keys.filter((k) => k.ok).length;
  const failedKeys = keys.length - passedKeys;
  const latencyLabel =
    typeof report.latency_ms === 'number' && Number.isFinite(report.latency_ms)
      ? `${formatNumber(Math.round(report.latency_ms))} ms`
      : '0 ms';
  const modelUsed = report.model_used || report.primary_model || '—';
  const headline = report.ok
    ? `Kết nối Gemini AI thành công (${modelUsed} · ${latencyLabel})`
    : `Chẩn đoán Gemini AI phát hiện sự cố (${formatNumber(failedKeys)}/${formatNumber(
        keys.length
      )} khóa lỗi)`;

  return { headline, passedKeys, failedKeys, latencyLabel, modelUsed };
}

function getCooldownSeconds(k: GeminiMaskedKeyV8): number {
  if (typeof k.cooldown_remaining_seconds === 'number' && k.cooldown_remaining_seconds > 0) {
    return Math.ceil(k.cooldown_remaining_seconds);
  }
  if (typeof k.cooldown_until === 'number' && k.cooldown_until > 0) {
    const targetSec = k.cooldown_until > 1e12 ? k.cooldown_until / 1000 : k.cooldown_until;
    return Math.max(0, Math.ceil(targetSec - Date.now() / 1000));
  }
  if (typeof k.cooldown_until === 'string' && k.cooldown_until.trim()) {
    const ms = Date.parse(k.cooldown_until);
    if (Number.isFinite(ms)) {
      return Math.max(0, Math.ceil((ms - Date.now()) / 1000));
    }
  }
  return 0;
}

export const AdminGeminiGatewayPanel: React.FC<{
  onPoolChanged?: () => void;
}> = ({ onPoolChanged }) => {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [keys, setKeys] = useState<GeminiMaskedKeyV8[]>([]);
  const [summary, setSummary] = useState<GeminiPoolSummaryV8>({
    total: 0,
    healthy: 0,
    cooldown: 0,
    dead: 0,
  });
  const [config, setConfig] = useState<GeminiConfigV8 | null>(null);

  // Model & fallback chain editor state
  const [primaryModel, setPrimaryModel] = useState('gemini-2.5-flash');
  const [fastModel, setFastModel] = useState('gemini-2.5-flash');
  const [deepModel, setDeepModel] = useState('gemini-2.5-pro');
  const [fallbackText, setFallbackText] = useState(GEMINI_MODEL_PRESETS.join(', '));
  const [resetUnavailableCache, setResetUnavailableCache] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  // Key pool actions
  const [newApiKey, setNewApiKey] = useState('');
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [addingKey, setAddingKey] = useState(false);
  const [testingKeyId, setTestingKeyId] = useState<string | null>(null);
  const [resettingKeyId, setResettingKeyId] = useState<string | null>(null);
  const [deleteKeyTarget, setDeleteKeyTarget] = useState<GeminiMaskedKeyV8 | null>(null);

  // Live gateway test state
  const [testPrompt, setTestPrompt] = useState(DEFAULT_GEMINI_DIAGNOSTIC_PROMPT);
  const [resetBeforeTest, setResetBeforeTest] = useState(false);
  const [runningGatewayTest, setRunningGatewayTest] = useState(false);
  const [gatewayReport, setGatewayReport] = useState<GeminiGatewayTestReportV8 | null>(null);

  const loadGateway = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const [keysRes, cfgRes] = await Promise.allSettled([
          getAdminGeminiKeysV8(),
          getAdminGeminiConfigV8(),
        ]);
        if (keysRes.status === 'fulfilled') {
          const kList = keysRes.value.keys || [];
          setKeys(kList);
          if (keysRes.value.summary) {
            setSummary(keysRes.value.summary);
          } else {
            setSummary({
              total: kList.length,
              healthy: kList.filter((k) => k.status === 'HEALTHY').length,
              cooldown: kList.filter((k) => k.status === 'COOLDOWN').length,
              dead: kList.filter((k) => k.status === 'DEAD').length,
            });
          }
        }
        if (cfgRes.status === 'fulfilled') {
          const c = cfgRes.value;
          setConfig(c);
          setPrimaryModel(c.primary_model || c.model || 'gemini-2.5-flash');
          setFastModel(c.fast_model || c.primary_model || 'gemini-2.5-flash');
          setDeepModel(c.deep_model || 'gemini-2.5-pro');
          if (Array.isArray(c.fallback_models) && c.fallback_models.length > 0) {
            setFallbackText(c.fallback_models.join(', '));
          }
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Không tải được cấu hình Gemini Gateway.');
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void loadGateway(false);
  }, [loadGateway]);

  // Live cooldown countdown ticker when at least one key is cooling down
  const hasCooldown = useMemo(
    () => keys.some((k) => k.status === 'COOLDOWN' && getCooldownSeconds(k) > 0),
    [keys]
  );
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!hasCooldown) return;
    const t = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setTick((x) => x + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [hasCooldown]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackModels = parseFallbackModelInput(fallbackText);
    if (!primaryModel.trim()) {
      toast.warning('Vui lòng chọn hoặc nhập Primary Model hợp lệ.');
      return;
    }
    setSavingConfig(true);
    try {
      const updated = await updateAdminGeminiConfigV8({
        primary_model: primaryModel.trim(),
        fast_model: fastModel.trim() || primaryModel.trim(),
        deep_model: deepModel.trim() || primaryModel.trim(),
        fallback_models: fallbackModels.length > 0 ? fallbackModels : [primaryModel.trim()],
        reset_unavailable_cache: resetUnavailableCache,
      });
      setConfig(updated);
      setPrimaryModel(updated.primary_model);
      setFastModel(updated.fast_model);
      setDeepModel(updated.deep_model);
      setFallbackText((updated.fallback_models || []).join(', '));
      toast.success(`Đã lưu cấu hình model Gemini (${updated.primary_model})!`);
      onPoolChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật cấu hình Gemini.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRunGatewayTest = async () => {
    setRunningGatewayTest(true);
    try {
      const report = await testAdminGeminiGatewayV8({
        prompt: testPrompt.trim() || DEFAULT_GEMINI_DIAGNOSTIC_PROMPT,
        reset_keys_before_test: resetBeforeTest,
      });
      setGatewayReport(report);
      if (report.summary) {
        setSummary(report.summary);
      }
      if (report.ok) {
        toast.success(
          `Gemini hoạt động tốt (${report.model_used || primaryModel} · ${formatNumber(
            report.latency_ms
          )} ms).`
        );
      } else {
        toast.error(report.error || 'Chẩn đoán Gemini phát hiện lỗi kết nối.');
      }
      void loadGateway(true);
      onPoolChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể chạy kiểm tra kết nối Gemini.');
    } finally {
      setRunningGatewayTest(false);
    }
  };

  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newApiKey.trim()) return;
    setAddingKey(true);
    try {
      await addAdminGeminiKeyV8({
        key: newApiKey.trim(),
        label: newKeyLabel.trim() || undefined,
      });
      setNewApiKey('');
      setNewKeyLabel('');
      toast.success('Đã nạp nóng Gemini API Key vào pool!');
      await loadGateway(true);
      onPoolChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thêm API Key.');
    } finally {
      setAddingKey(false);
    }
  };

  const handleTestSingleKey = async (k: GeminiMaskedKeyV8) => {
    setTestingKeyId(k.id);
    try {
      const res = await testAdminGeminiKeyV8(k.id);
      if (res.key) {
        setKeys((prev) => prev.map((it) => (it.id === k.id ? { ...it, ...res.key } : it)));
      }
      if (res.summary) setSummary(res.summary);
      if (Array.isArray(res.keys) && res.keys.length > 0) {
        setGatewayReport({
          ok: res.ok,
          model_used: res.model_used,
          primary_model: primaryModel,
          fallback_models: res.fallback_models,
          latency_ms: res.latency_ms,
          sample_reply: res.sample_reply,
          error: res.error,
          summary: res.summary,
          keys: res.keys,
        });
      }
      if (res.ok) {
        toast.success(
          `Key ${k.masked_key} hoạt động tốt (${res.model_used || primaryModel} · ${formatNumber(
            res.latency_ms
          )} ms).`
        );
      } else {
        toast.error(
          `Key ${k.masked_key} lỗi (${res.status_code ? `HTTP ${res.status_code}` : 'ERR'}): ${
            res.error || 'Không hợp lệ'
          }`
        );
      }
      onPoolChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Kiểm tra key thất bại.');
    } finally {
      setTestingKeyId(null);
    }
  };

  const handleResetKey = async (k: GeminiMaskedKeyV8) => {
    setResettingKeyId(k.id);
    try {
      await resetAdminGeminiKeyV8(k.id);
      toast.success(`Đã khôi phục trạng thái khỏe cho key ${k.masked_key}.`);
      await loadGateway(true);
      onPoolChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi khôi phục key.');
    } finally {
      setResettingKeyId(null);
    }
  };

  const handleConfirmDeleteKey = async () => {
    if (!deleteKeyTarget) return;
    try {
      await deleteAdminGeminiKeyV8(deleteKeyTarget.id);
      toast.success(`Đã xóa key ${deleteKeyTarget.masked_key}.`);
      await loadGateway(true);
      onPoolChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi xóa API Key.');
    } finally {
      setDeleteKeyTarget(null);
    }
  };

  const appendPresetToFallback = (modelName: string) => {
    const current = parseFallbackModelInput(fallbackText);
    if (!current.includes(modelName)) {
      setFallbackText([...current, modelName].join(', '));
    }
  };

  const formattedDiagnostics = useMemo(
    () => (gatewayReport?.keys || []).map(formatGeminiDiagnosticRow),
    [gatewayReport]
  );
  const testSummary = useMemo(
    () => (gatewayReport ? formatGeminiTestSummary(gatewayReport) : null),
    [gatewayReport]
  );

  return (
    <div className="space-y-5 text-xs">
      {/* 1. Pool Status Overview KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="card p-4">
          <p className="text-[11px] text-ink-muted">Tổng Gemini Keys</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
            {formatNumber(summary.total)}
          </p>
        </div>
        <div className="card border-status-success/30 p-4">
          <p className="text-[11px] text-ink-muted">Đang khỏe (Healthy)</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-status-success">
            {formatNumber(summary.healthy)}
          </p>
        </div>
        <div className="card border-status-warning/30 p-4">
          <p className="text-[11px] text-ink-muted">Tạm nghỉ (Cooldown)</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-status-warning">
            {formatNumber(summary.cooldown)}
          </p>
        </div>
        <div className="card border-status-danger/30 p-4">
          <p className="text-[11px] text-ink-muted">Ngừng (Dead)</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-status-danger">
            {formatNumber(summary.dead)}
          </p>
        </div>
        <div className="card col-span-2 p-4 lg:col-span-1">
          <p className="text-[11px] text-ink-muted">Model hoạt động</p>
          <p
            className="mt-1 truncate font-mono text-sm font-bold text-accent-600"
            title={config?.active_model || primaryModel}
          >
            {config?.active_model || primaryModel}
          </p>
          <p className="mt-0.5 text-[10px] text-ink-muted">
            {formatNumber(parseFallbackModelInput(fallbackText).length)} model trong chuỗi dự phòng
          </p>
        </div>
      </div>

      {/* 2. Prominent Live Connection & Analysis Diagnostic Test */}
      <section className="card space-y-4 border-accent-500/35 bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-600/15 text-accent-600">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-ink">
                Chẩn đoán Kết nối & Phân tích AI Trực tiếp
              </h2>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Kiểm tra từng API Key trong pool và chạy thử một yêu cầu phân tích thật để xác minh
                model đang dùng, độ trễ phản hồi và mã lỗi HTTP chi tiết (401/403/404/429).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadGateway(false)}
            disabled={loading}
            className="btn-secondary min-h-[34px] px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Tải lại
          </button>
        </div>

        <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
          <div className="space-y-2">
            <label className="label">Câu hỏi kiểm tra phân tích thử gửi tới Gemini</label>
            <textarea
              rows={2}
              className="input text-xs"
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              placeholder={DEFAULT_GEMINI_DIAGNOSTIC_PROMPT}
            />
            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-ink-secondary">
              <input
                type="checkbox"
                checked={resetBeforeTest}
                onChange={(e) => setResetBeforeTest(e.target.checked)}
                className="rounded accent-accent-600"
              />
              Đặt lại toàn bộ key đang Cooldown/Dead về trạng thái khỏe trước khi chạy kiểm tra
            </label>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={runningGatewayTest}
              onClick={() => void handleRunGatewayTest()}
              className="btn-accent min-h-[44px] w-full px-5 text-xs font-bold lg:w-auto"
            >
              {runningGatewayTest ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Zap className="h-4 w-4" />
              )}
              {runningGatewayTest
                ? 'Đang kiểm tra kết nối...'
                : 'Kiểm tra kết nối & Phân tích thử'}
            </button>
          </div>
        </div>

        {/* Live Test Report Result */}
        {gatewayReport && testSummary && (
          <div className="space-y-3 rounded-xl border border-line bg-surface-muted/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {gatewayReport.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-status-success" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-status-danger" />
                )}
                <span className="text-xs font-bold text-ink">{testSummary.headline}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="badge-accent">Model: {testSummary.modelUsed}</span>
                <span className="badge-neutral">Độ trễ: {testSummary.latencyLabel}</span>
                <span className="badge-success">Đạt: {formatNumber(testSummary.passedKeys)}</span>
                {testSummary.failedKeys > 0 && (
                  <span className="badge-danger">Lỗi: {formatNumber(testSummary.failedKeys)}</span>
                )}
              </div>
            </div>

            {gatewayReport.sample_reply && (
              <div className="rounded-xl border border-status-success/30 bg-surface p-3">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-status-success">
                  Phản hồi phân tích thực tế từ Gemini
                </p>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink">
                  {gatewayReport.sample_reply}
                </p>
              </div>
            )}

            {gatewayReport.error && (
              <div className="rounded-xl border border-status-danger/35 bg-status-danger/10 p-3 text-xs text-status-danger">
                <strong>Chi tiết lỗi:</strong> {gatewayReport.error}
              </div>
            )}

            {/* Per-Key Diagnostic Table */}
            {formattedDiagnostics.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                <table className="w-full min-w-[620px] text-left text-xs">
                  <thead className="border-b border-line bg-surface-muted/70 text-[11px] text-ink-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">API Key</th>
                      <th className="px-3 py-2 font-medium">Trạng thái</th>
                      <th className="px-3 py-2 font-medium">Mã HTTP</th>
                      <th className="px-3 py-2 font-medium">Model phản hồi</th>
                      <th className="px-3 py-2 text-right font-medium">Độ trễ</th>
                      <th className="px-3 py-2 font-medium">Nguyên nhân / Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {formattedDiagnostics.map((row) => (
                      <tr key={row.id} className="hover:bg-surface-muted/25">
                        <td className="px-3 py-2">
                          <p className="font-mono font-bold text-ink">{row.maskedKey}</p>
                          <p className="text-[10px] text-ink-muted">{row.label}</p>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={
                              row.tone === 'success'
                                ? 'badge-success'
                                : row.tone === 'warning'
                                ? 'badge-warning'
                                : 'badge-danger'
                            }
                          >
                            {row.statusBadge}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-ink-secondary">
                          {row.httpBadge}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-ink-secondary">
                          {row.modelLabel}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-ink">
                          {row.latencyLabel}
                        </td>
                        <td className="max-w-[260px] px-3 py-2 text-[11px] text-ink-secondary">
                          {row.errorReason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. Model & Fallback Chain Configuration Editor */}
      <form onSubmit={handleSaveConfig} className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-accent-600" />
            <div>
              <h2 className="text-sm font-bold text-ink">
                Cấu hình Model Chính & Chuỗi Dự phòng (Fallback Chain)
              </h2>
              <p className="text-[11px] text-ink-muted">
                Áp dụng tức thì trong bộ nhớ máy chủ không cần khởi động lại (lưu Nhật ký Bất biến).
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Model chính (Primary)</label>
            <input
              list="gemini-model-presets"
              className="input font-mono text-xs"
              value={primaryModel}
              onChange={(e) => setPrimaryModel(e.target.value)}
              placeholder="gemini-2.5-flash"
              required
            />
          </div>
          <div>
            <label className="label">Model nhanh (Fast Tier)</label>
            <input
              list="gemini-model-presets"
              className="input font-mono text-xs"
              value={fastModel}
              onChange={(e) => setFastModel(e.target.value)}
              placeholder="gemini-2.5-flash"
            />
          </div>
          <div>
            <label className="label">Model chuyên sâu (Deep Tier)</label>
            <input
              list="gemini-model-presets"
              className="input font-mono text-xs"
              value={deepModel}
              onChange={(e) => setDeepModel(e.target.value)}
              placeholder="gemini-2.5-pro"
            />
          </div>
          <datalist id="gemini-model-presets">
            {GEMINI_MODEL_PRESETS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>

        <div className="space-y-2">
          <label className="label">Chuỗi Model dự phòng (theo thứ tự ưu tiên, cách bằng dấu phẩy)</label>
          <textarea
            rows={2}
            className="input font-mono text-xs"
            value={fallbackText}
            onChange={(e) => setFallbackText(e.target.value)}
            placeholder="gemini-2.5-flash, gemini-2.0-flash, gemini-2.5-pro..."
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold text-ink-muted">Thêm nhanh:</span>
            {GEMINI_MODEL_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => appendPresetToFallback(preset)}
                className="rounded-md border border-line bg-surface-muted px-2 py-0.5 font-mono text-[10px] text-ink-secondary transition hover:border-accent-500/50 hover:text-ink"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
            <input
              type="checkbox"
              checked={resetUnavailableCache}
              onChange={(e) => setResetUnavailableCache(e.target.checked)}
              className="rounded accent-accent-600"
            />
            Xóa danh sách model tạm lỗi (404 cache) ngay khi lưu
          </label>
          <button
            type="submit"
            disabled={savingConfig}
            className="btn-accent min-h-[38px] px-4 text-xs font-semibold"
          >
            {savingConfig ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Lưu cấu hình Model
          </button>
        </div>
      </form>

      {/* 4. Hot-Add Key & Live Key Pool Table */}
      <div className="space-y-4">
        <form onSubmit={handleAddKey} className="card grid gap-2.5 p-4 sm:grid-cols-[1fr_200px_auto]">
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-muted" />
            <input
              className="input pl-9 font-mono text-xs"
              value={newApiKey}
              onChange={(e) => setNewApiKey(e.target.value)}
              placeholder="Nhập Gemini API Key (AIza...) để nạp nóng..."
              required
            />
          </div>
          <input
            className="input text-xs"
            value={newKeyLabel}
            onChange={(e) => setNewKeyLabel(e.target.value)}
            placeholder="Nhãn gợi nhớ (tùy chọn)"
          />
          <button
            type="submit"
            disabled={addingKey}
            className="btn-accent min-h-[38px] px-4 text-xs font-semibold"
          >
            {addingKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Nạp Key
          </button>
        </form>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-bold text-ink">
              <Activity className="h-4 w-4 text-accent-600" />
              Danh sách Gemini API Keys ({formatNumber(keys.length)})
            </p>
            <span className="text-[11px] text-ink-muted">
              Khóa luôn được che một phần để đảm bảo bảo mật
            </span>
          </div>

          {/* Mobile Key Cards */}
          <div className="space-y-2.5 p-3 md:hidden">
            {loading ? (
              <p className="py-8 text-center text-ink-muted">Đang tải danh sách khóa...</p>
            ) : keys.length === 0 ? (
              <p className="py-8 text-center text-ink-muted">
                Chưa có Gemini API Key nào. Hãy nạp khóa mới ở ô phía trên.
              </p>
            ) : (
              keys.map((k) => {
                const cdSec = getCooldownSeconds(k);
                const totalCalls = k.total_calls ?? k.success_count + k.error_count;
                return (
                  <div
                    key={k.id}
                    className="space-y-2 rounded-xl border border-line bg-surface-muted/30 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-mono font-bold text-ink">{k.masked_key}</p>
                        {k.label && <p className="text-[10px] text-ink-muted">{k.label}</p>}
                      </div>
                      {k.status === 'HEALTHY' ? (
                        <span className="badge-success">Hoạt động</span>
                      ) : k.status === 'COOLDOWN' ? (
                        <span className="badge-warning font-mono">
                          Tạm nghỉ {cdSec > 0 ? `(${formatNumber(cdSec)}s)` : ''}
                        </span>
                      ) : (
                        <span className="badge-danger">Ngừng hoạt động</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between font-mono text-[11px] text-ink-secondary">
                      <span>
                        OK {formatNumber(k.success_count)}/{formatNumber(totalCalls)}
                        {k.error_count > 0 ? ` (${formatNumber(k.error_count)} lỗi)` : ''}
                      </span>
                      <span>
                        {k.avg_latency_ms > 0 ? `${formatNumber(Math.round(k.avg_latency_ms))} ms` : '—'}
                      </span>
                    </div>
                    {k.last_error && (
                      <p className="rounded-lg border border-status-danger/30 bg-status-danger/10 px-2 py-1 text-[10px] text-status-danger">
                        {k.last_error}
                      </p>
                    )}
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleTestSingleKey(k)}
                        disabled={testingKeyId === k.id}
                        className="btn-secondary min-h-[40px] text-xs"
                      >
                        <Zap className="h-3.5 w-3.5" /> Thử
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResetKey(k)}
                        disabled={resettingKeyId === k.id}
                        className="btn-secondary min-h-[40px] text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Khôi phục
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteKeyTarget(k)}
                        className="btn-secondary min-h-[40px] text-xs text-status-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Xóa
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Key Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-surface-muted/60 text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Khóa (Đã che) / Nhãn</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3 text-right font-medium">Thành công / Tổng</th>
                  <th className="px-4 py-3 text-right font-medium">Độ trễ TB (Gần nhất)</th>
                  <th className="px-4 py-3 font-medium">Lỗi gần nhất / Dùng lúc</th>
                  <th className="px-4 py-3 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                      Đang tải danh sách khóa AI...
                    </td>
                  </tr>
                ) : keys.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                      Chưa có Gemini API Key nào được cấu hình.
                    </td>
                  </tr>
                ) : (
                  keys.map((k) => {
                    const cdSec = getCooldownSeconds(k);
                    const totalCalls = k.total_calls ?? k.success_count + k.error_count;
                    return (
                      <tr key={k.id} className="hover:bg-surface-muted/25">
                        <td className="px-4 py-3">
                          <p className="font-mono font-bold text-ink">{k.masked_key}</p>
                          {k.label && <p className="text-[10px] text-ink-muted">{k.label}</p>}
                        </td>
                        <td className="px-4 py-3">
                          {k.status === 'HEALTHY' ? (
                            <span className="badge-success">Hoạt động</span>
                          ) : k.status === 'COOLDOWN' ? (
                            <span className="badge-warning font-mono">
                              Tạm nghỉ {cdSec > 0 ? `(${formatNumber(cdSec)}s)` : ''}
                            </span>
                          ) : (
                            <span className="badge-danger">Ngừng hoạt động</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          <span className="text-status-success">{formatNumber(k.success_count)}</span>
                          {' / '}
                          <span className="text-ink">{formatNumber(totalCalls)}</span>
                          {k.error_count > 0 && (
                            <span className="ml-1 text-[10px] text-status-danger">
                              ({formatNumber(k.error_count)} lỗi)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-secondary">
                          {k.avg_latency_ms > 0
                            ? `${formatNumber(Math.round(k.avg_latency_ms))} ms`
                            : '—'}
                          {typeof k.last_latency_ms === 'number' && k.last_latency_ms > 0 && (
                            <span className="ml-1 text-[10px] text-ink-muted">
                              ({formatNumber(k.last_latency_ms)} ms)
                            </span>
                          )}
                        </td>
                        <td className="max-w-[260px] px-4 py-3">
                          {k.last_error ? (
                            <p
                              className="truncate text-[11px] text-status-danger"
                              title={k.last_error}
                            >
                              {k.last_error}
                            </p>
                          ) : (
                            <p className="text-[11px] text-ink-muted">
                              {k.last_used_at ? formatDateTime(k.last_used_at) : 'Chưa phát sinh lỗi'}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleTestSingleKey(k)}
                              disabled={testingKeyId === k.id}
                              className="btn-secondary min-h-[30px] px-2.5 py-1 text-[11px]"
                              title="Kiểm tra riêng khóa này"
                            >
                              {testingKeyId === k.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Zap className="h-3 w-3" />
                              )}
                              Thử
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleResetKey(k)}
                              disabled={resettingKeyId === k.id}
                              className="btn-ghost px-2 py-1 text-[11px]"
                              title="Khôi phục trạng thái khỏe"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteKeyTarget(k)}
                              className="btn-ghost px-2 py-1 text-[11px] text-status-danger"
                              title="Xóa Key khỏi pool"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteKeyTarget)}
        title="Xóa Gemini API Key?"
        description={`Xóa khóa "${deleteKeyTarget?.masked_key || ''}" khỏi nhóm hoạt động?`}
        confirmLabel="Xóa khóa"
        destructive
        onConfirm={() => void handleConfirmDeleteKey()}
        onClose={() => setDeleteKeyTarget(null)}
      />
    </div>
  );
};
