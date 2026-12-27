import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getWasmSync } from '@/lib/wasmRuntime';

export const DEFAULT_PAGE_SIZES = [12, 24, 36] as const;

export interface PaginationComputation {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  offset: number;
  startItem: number;
  endItem: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export type PaginationToken = number | 'ellipsis-left' | 'ellipsis-right';

export function computePaginationState(
  rawPage: number,
  rawLimit: number,
  totalItems: number,
  explicitTotalPages?: number
): PaginationComputation {
  return JSON.parse(
    getWasmSync().compute_pagination_state_json(
      rawPage,
      rawLimit,
      totalItems,
      explicitTotalPages !== undefined,
      explicitTotalPages ?? 0
    )
  ) as PaginationComputation;
}

export function buildPaginationRange(
  currentPage: number,
  totalPages: number,
  siblingCount = 1
): PaginationToken[] {
  return JSON.parse(
    getWasmSync().build_pagination_range_json(currentPage, totalPages, siblingCount)
  ) as PaginationToken[];
}

export interface UsePaginationOptions {
  totalItems?: number;
  totalPages?: number;
  defaultPage?: number;
  defaultLimit?: number;
  allowedLimits?: readonly number[];
  pageParam?: string;
  limitParam?: string;
  syncUrl?: boolean;
  /** Set true while async data is still loading so deep-linked `?page=5` is not wiped before totals arrive. */
  isLoading?: boolean;
}

export interface UsePaginationResult extends PaginationComputation {
  setPage: (nextPage: number) => void;
  setLimit: (nextLimit: number) => void;
  resetPage: () => void;
  sliceItems: <T>(items: readonly T[]) => T[];
}

export function parsePositiveIntParam(raw: string | null): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function shouldClampUrlPage(
  isLoading: boolean,
  totalItems: number,
  explicitTotalPages?: number
): boolean {
  if (isLoading) return false;
  return explicitTotalPages !== undefined || totalItems > 0;
}

export function clampPageTarget(nextPage: number, totalPages: number): number | null {
  if (!Number.isFinite(nextPage)) return null;
  const safeTotal = Math.max(1, Number.isFinite(totalPages) ? Math.floor(totalPages) : 1);
  return Math.min(safeTotal, Math.max(1, Math.floor(nextPage)));
}

/**
 * URL-query-synced page-based pagination hook preserving all sibling search params (`cat`, `sort`, `q`, etc.).
 */
export function usePagination(options: UsePaginationOptions = {}): UsePaginationResult {
  const {
    totalItems = 0,
    totalPages: explicitTotalPages,
    defaultPage = 1,
    defaultLimit = 24,
    allowedLimits = DEFAULT_PAGE_SIZES,
    pageParam = 'page',
    limitParam = 'limit',
    syncUrl = true,
    isLoading = false,
  } = options;

  const [searchParams, setSearchParams] = useSearchParams();
  const [localPage, setLocalPage] = useState(defaultPage);
  const [localLimit, setLocalLimit] = useState(defaultLimit);

  const normalizeLimit = useCallback(
    (candidate: number): number => {
      if (allowedLimits.length === 0) return Math.max(1, candidate);
      if (allowedLimits.includes(candidate)) return candidate;
      return defaultLimit;
    },
    [allowedLimits, defaultLimit]
  );

  const rawPage = syncUrl
    ? parsePositiveIntParam(searchParams.get(pageParam)) ?? defaultPage
    : localPage;
  const rawLimit = syncUrl
    ? normalizeLimit(parsePositiveIntParam(searchParams.get(limitParam)) ?? defaultLimit)
    : normalizeLimit(localLimit);

  const state = useMemo(
    () => computePaginationState(rawPage, rawLimit, totalItems, explicitTotalPages),
    [rawPage, rawLimit, totalItems, explicitTotalPages]
  );

  const canClamp = shouldClampUrlPage(isLoading, totalItems, explicitTotalPages);

  // Clamp out-of-range URL page ONLY after totals are known so deep links like `?page=5` survive loading
  useEffect(() => {
    if (!canClamp) return;
    if (!syncUrl) {
      if (localPage !== state.page) setLocalPage(state.page);
      return;
    }
    const urlPage = parsePositiveIntParam(searchParams.get(pageParam));
    if (urlPage !== null && urlPage !== state.page) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (state.page <= 1) next.delete(pageParam);
          else next.set(pageParam, String(state.page));
          return next;
        },
        { replace: true }
      );
    }
  }, [canClamp, syncUrl, localPage, state.page, searchParams, pageParam, setSearchParams]);

  const setPage = useCallback(
    (nextPage: number) => {
      const clamped = clampPageTarget(nextPage, state.totalPages);
      if (clamped === null) return;
      if (!syncUrl) {
        setLocalPage(clamped);
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (clamped <= 1) next.delete(pageParam);
          else next.set(pageParam, String(clamped));
          return next;
        },
        { replace: true }
      );
    },
    [state.totalPages, syncUrl, pageParam, setSearchParams]
  );

  const setLimit = useCallback(
    (nextLimit: number) => {
      const valid = normalizeLimit(nextLimit);
      if (!syncUrl) {
        setLocalLimit(valid);
        setLocalPage(1);
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (valid === defaultLimit) next.delete(limitParam);
          else next.set(limitParam, String(valid));
          next.delete(pageParam);
          return next;
        },
        { replace: true }
      );
    },
    [normalizeLimit, syncUrl, defaultLimit, limitParam, pageParam, setSearchParams]
  );

  const resetPage = useCallback(() => {
    setPage(1);
  }, [setPage]);

  const sliceItems = useCallback(
    <T,>(items: readonly T[]): T[] => items.slice(state.offset, state.offset + state.limit),
    [state.offset, state.limit]
  );

  return {
    ...state,
    setPage,
    setLimit,
    resetPage,
    sliceItems,
  };
}
