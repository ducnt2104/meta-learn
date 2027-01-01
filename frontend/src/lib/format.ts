import type { UserRole, Difficulty } from '@/types';
import { getWasmSync, isWasmMainReady } from './wasmRuntime';

export function formatDurationSeconds(totalSec: number): string {
  if (isWasmMainReady()) {
    try {
      return getWasmSync().format_duration_seconds_wasm(totalSec);
    } catch {
      // fall through
    }
  }
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return h > 0
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  }).format(d);
}

export function formatScore(score: number | null | undefined): string {
  if (score === null || score === undefined || Number.isNaN(score)) return '—';
  return Number(score).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function roleLabel(role?: UserRole | string): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Quản trị cấp cao';
    case 'ADMIN':
      return 'Quản trị viên';
    case 'MODERATOR':
      return 'Kiểm duyệt viên';
    case 'TEACHER':
      return 'Giáo viên';
    case 'STUDENT':
      return 'Học sinh';
    default:
      return 'Thành viên';
  }
}

export function difficultyLabel(d?: Difficulty | string): string {
  switch (d) {
    case 'easy':
      return 'Cơ bản';
    case 'medium':
      return 'Thông hiểu';
    case 'hard':
      return 'Vận dụng';
    default:
      return 'Thông hiểu';
  }
}

export function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

export function getInitials(name?: string): string {
  if (!name) return 'ML';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

const VI_NUMBER_FORMATTER = new Intl.NumberFormat('vi-VN');

function toFiniteNumber(value: unknown, fallback = 0): number {
  const safeFallback =
    typeof fallback === 'number' && Number.isFinite(fallback) ? fallback : 0;
  if (value === null || value === undefined || typeof value === 'boolean') {
    return safeFallback;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : safeFallback;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return safeFallback;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : safeFallback;
  }
  return safeFallback;
}

/**
 * Safely formats any numeric or unknown value using `vi-VN` locale grouping.
 * Immune to `undefined`, `null`, `NaN`, `Infinity`, `-Infinity`, and non-numeric strings.
 */
export function formatNumber(value: unknown, fallback = 0): string {
  const safe = toFiniteNumber(value, fallback);
  return VI_NUMBER_FORMATTER.format(safe);
}

/**
 * Safely formats a currency value (e.g. `"68.500 MLC"`, `"688 MLD"`).
 * When `currency` is omitted or empty, returns the formatted number string alone.
 */
export function formatCurrency(
  value: unknown,
  currency?: string,
  fallback = 0
): string {
  const formatted = formatNumber(value, fallback);
  const unit = typeof currency === 'string' ? currency.trim() : '';
  return unit ? `${formatted} ${unit}` : formatted;
}

export function formatExactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '0';
  if (isWasmMainReady()) {
    try {
      return getWasmSync().format_exact_number_vi_wasm(value);
    } catch {
      // fall through
    }
  }
  return VI_NUMBER_FORMATTER.format(Math.round(toFiniteNumber(value, 0)));
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '0';
  if (isWasmMainReady()) {
    try {
      return getWasmSync().format_compact_number_wasm(value);
    } catch {
      // fall through
    }
  }
  const n = toFiniteNumber(value, 0);
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(n));
}

export interface RpgLevelInfo {
  level: number;
  exp: number;
  levelExpStart: number;
  nextLevelExp: number;
  expInLevel: number;
  expNeededInLevel: number;
  progressPct: number;
}

export function computeRpgLevel(rawExp: number | null | undefined): RpgLevelInfo {
  const exp = rawExp === null || rawExp === undefined ? 0 : rawExp;
  if (isWasmMainReady()) {
    try {
      return JSON.parse(getWasmSync().compute_rpg_level_json(exp)) as RpgLevelInfo;
    } catch {
      // fall through
    }
  }
  const safeExp = Math.max(0, Math.floor(Number(exp) || 0));
  const level = Math.max(1, Math.floor(Math.sqrt(safeExp / 100)) + 1);
  const levelExpStart = (level - 1) * (level - 1) * 100;
  const nextLevelExp = level * level * 100;
  const expInLevel = safeExp - levelExpStart;
  const expNeededInLevel = Math.max(1, nextLevelExp - levelExpStart);
  return {
    level,
    exp: safeExp,
    levelExpStart,
    nextLevelExp,
    expInLevel,
    expNeededInLevel,
    progressPct: Math.min(100, Math.round((expInLevel / expNeededInLevel) * 100)),
  };
}
