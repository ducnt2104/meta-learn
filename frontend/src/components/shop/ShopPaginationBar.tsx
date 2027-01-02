import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CornerDownLeft,
  Loader2,
} from 'lucide-react';

export interface ShopPaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  /** Optional explicit displayed start/end item indices (supports Anti-Orphan Tail Coalescing). */
  displayStart?: number;
  displayEnd?: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
  onPrefetchPage?: (page: number) => void;
}

/**
 * Anti-Orphan Tail Coalescing pagination math:
 * If the final page would contain only 1 or 2 orphan items (e.g. 25 or 26 items at pageSize=24),
 * fold them into the preceding page so users never see "Hiển thị 25–25 / 25 · Trang 2/2".
 */
export function computeAntiOrphanPagination(totalItems: number, pageSize: number, requestedPage: number) {
  const safeTotalItems = Math.max(0, Math.floor(totalItems || 0));
  const safePageSize = Math.max(1, Math.floor(pageSize || 24));
  if (safeTotalItems <= safePageSize + 2) {
    return {
      totalPages: 1,
      currentPage: 1,
      sliceStart: 0,
      sliceEnd: safeTotalItems,
      displayStart: safeTotalItems === 0 ? 0 : 1,
      displayEnd: safeTotalItems,
    };
  }
  const rawPages = Math.ceil(safeTotalItems / safePageSize);
  const tailRemainder = safeTotalItems % safePageSize;
  const coalescedTail = tailRemainder > 0 && tailRemainder <= 2 && rawPages > 1;
  const totalPages = coalescedTail ? rawPages - 1 : rawPages;
  const currentPage = Math.max(1, Math.min(totalPages, Math.floor(requestedPage || 1)));
  const sliceStart = (currentPage - 1) * safePageSize;
  const sliceEnd =
    currentPage === totalPages
      ? safeTotalItems
      : Math.min(safeTotalItems, sliceStart + safePageSize);

  return {
    totalPages,
    currentPage,
    sliceStart,
    sliceEnd,
    displayStart: safeTotalItems === 0 ? 0 : sliceStart + 1,
    displayEnd: sliceEnd,
  };
}

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis-left');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < total - 1) pages.push('ellipsis-right');
  pages.push(total);
  return pages;
}

export const ShopPaginationBar: React.FC<ShopPaginationBarProps> = React.memo(
  ({
    currentPage,
    totalPages,
    totalItems,
    pageSize,
    displayStart,
    displayEnd,
    loading = false,
    onPageChange,
    onPrefetchPage,
  }) => {
    const [jumpValue, setJumpValue] = useState('');
    const computed = computeAntiOrphanPagination(totalItems, pageSize, currentPage);
    const safeTotal = Math.max(1, Math.min(totalPages, computed.totalPages));
    const safeCurrent = Math.max(1, Math.min(safeTotal, currentPage));
    const startItem =
      typeof displayStart === 'number'
        ? displayStart
        : totalItems === 0
        ? 0
        : (safeCurrent - 1) * pageSize + 1;
    const endItem =
      typeof displayEnd === 'number'
        ? displayEnd
        : safeCurrent === safeTotal
        ? totalItems
        : Math.min(totalItems, safeCurrent * pageSize);

    const pageTokens = useMemo(
      () => buildPageNumbers(safeCurrent, safeTotal),
      [safeCurrent, safeTotal]
    );

    const goTo = (target: number) => {
      const clamped = Math.max(1, Math.min(safeTotal, Math.floor(target)));
      if (clamped !== safeCurrent) {
        onPageChange(clamped);
      }
    };

    const handleJumpSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const parsed = Number.parseInt(jumpValue.trim(), 10);
      if (Number.isFinite(parsed) && parsed >= 1) {
        goTo(parsed);
        setJumpValue('');
      }
    };

    return (
      <nav
        aria-label="Phân trang Cửa hàng"
        className="card flex flex-col items-center justify-between gap-3 p-3.5 sm:flex-row sm:flex-wrap"
      >
        <p className="flex items-center gap-1.5 text-xs text-ink-muted">
          <span>
            Hiển thị{' '}
            <strong className="font-mono text-ink tabular-nums">
              {startItem}–{endItem}
            </strong>{' '}
            / <strong className="font-mono text-ink tabular-nums">{totalItems}</strong> vật phẩm
            {' · '}Trang{' '}
            <strong className="font-mono text-ink tabular-nums">
              {safeCurrent}/{safeTotal}
            </strong>
          </span>
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-600" />}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-1">
          <button
            type="button"
            disabled={safeCurrent <= 1}
            onClick={() => goTo(1)}
            onMouseEnter={() => safeCurrent > 1 && onPrefetchPage?.(1)}
            aria-label="Trang đầu"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronsLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Đầu</span>
          </button>

          <button
            type="button"
            disabled={safeCurrent <= 1}
            onClick={() => goTo(safeCurrent - 1)}
            onMouseEnter={() => safeCurrent > 1 && onPrefetchPage?.(safeCurrent - 1)}
            aria-label="Trang trước"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Trước</span>
          </button>

          {pageTokens.map((token) => {
            if (typeof token !== 'number') {
              return (
                <span
                  key={token}
                  className="inline-flex h-9 w-7 items-center justify-center text-xs font-bold text-ink-muted"
                >
                  …
                </span>
              );
            }
            const active = token === safeCurrent;
            return (
              <button
                key={token}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => goTo(token)}
                onMouseEnter={() => !active && onPrefetchPage?.(token)}
                className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border px-2.5 font-mono text-xs font-bold tabular-nums transition-colors ${
                  active
                    ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                    : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {token}
              </button>
            );
          })}

          <button
            type="button"
            disabled={safeCurrent >= safeTotal}
            onClick={() => goTo(safeCurrent + 1)}
            onMouseEnter={() => safeCurrent < safeTotal && onPrefetchPage?.(safeCurrent + 1)}
            aria-label="Trang sau"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Sau</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={safeCurrent >= safeTotal}
            onClick={() => goTo(safeTotal)}
            onMouseEnter={() => safeCurrent < safeTotal && onPrefetchPage?.(safeTotal)}
            aria-label="Trang cuối"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="hidden sm:inline">Cuối</span>
            <ChevronsRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Quick Page Jump Input */}
        {safeTotal > 1 && (
          <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5">
            <label htmlFor="shop-page-jump" className="text-[11px] font-medium text-ink-muted">
              Đi tới trang
            </label>
            <input
              id="shop-page-jump"
              type="number"
              min={1}
              max={safeTotal}
              value={jumpValue}
              onChange={(e) => setJumpValue(e.target.value)}
              placeholder={String(safeCurrent)}
              className="input h-9 w-16 px-2 text-center font-mono text-xs tabular-nums"
            />
            <button
              type="submit"
              aria-label="Chuyển đến trang đã nhập"
              className="btn-secondary h-9 px-2.5 text-xs font-semibold"
            >
              <CornerDownLeft className="h-3.5 w-3.5" />
            </button>
          </form>
        )}
      </nav>
    );
  }
);

ShopPaginationBar.displayName = 'ShopPaginationBar';

export default ShopPaginationBar;
