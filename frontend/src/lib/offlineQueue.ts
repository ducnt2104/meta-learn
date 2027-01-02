import { api, ApiError } from './api';
import { createId } from './id';
import {
  deleteExamDraft,
  getQueuedSubmissions,
  putQueuedSubmission,
  removeQueuedSubmission,
} from './indexedDb';
import { compressJsonPayload } from './wasm';
import type { QueuedSubmission, SubmissionResult } from '@/types';

const listeners = new Set<(count: number) => void>();
let lastCount = 0;
let flushing = false;
let queueRetryTimer: ReturnType<typeof setTimeout> | null = null;

/** Exponential backoff schedule: 1s, 2s, 4s, 8s, 16s, 30s, max 60s (+ 0..25% jitter). */
export const OFFLINE_QUEUE_BACKOFF_MS = [1000, 2000, 4000, 8000, 16000, 30000, 60000] as const;

type QueuedSubmissionWithRetry = QueuedSubmission & {
  next_retry_at_ms?: number;
};

export function computeOfflineBackoffMs(
  retryCount: number,
  rng: () => number = Math.random
): number {
  const safeRetry = Math.max(0, Math.floor(retryCount || 0));
  const base =
    OFFLINE_QUEUE_BACKOFF_MS[Math.min(safeRetry, OFFLINE_QUEUE_BACKOFF_MS.length - 1)];
  const jitter = Math.round(base * 0.25 * Math.max(0, Math.min(1, rng())));
  return Math.min(60_000, base + jitter);
}

function clearQueueRetryTimer(): void {
  if (queueRetryTimer !== null) {
    clearTimeout(queueRetryTimer);
    queueRetryTimer = null;
  }
}

function scheduleQueueRetry(
  delayMs: number,
  onSynced?: (item: QueuedSubmission, res: SubmissionResult) => void
): void {
  clearQueueRetryTimer();
  const safeDelay = Math.max(500, Math.min(60_000, delayMs));
  queueRetryTimer = setTimeout(() => {
    queueRetryTimer = null;
    void flushSubmissionQueue(onSynced);
  }, safeDelay);
}

function notify(count: number): void {
  lastCount = count;
  listeners.forEach((cb) => cb(count));
}

export function subscribeQueueCount(cb: (count: number) => void): () => void {
  listeners.add(cb);
  cb(lastCount);
  void refreshQueueCount();
  return () => {
    listeners.delete(cb);
  };
}

export async function refreshQueueCount(): Promise<number> {
  const items = await getQueuedSubmissions();
  notify(items.length);
  return items.length;
}

export async function enqueueOfflineSubmission(
  shareCode: string,
  studentName: string,
  payload: unknown
): Promise<QueuedSubmission> {
  const raw = JSON.stringify(payload);
  const compressed = await compressJsonPayload(raw);
  const item: QueuedSubmissionWithRetry = {
    id: createId('qsub'),
    share_code: shareCode.toUpperCase(),
    payload_json: compressed.minified,
    original_bytes: compressed.original_bytes,
    compressed_bytes: compressed.minified_bytes,
    student_name: studentName,
    created_at: Date.now(),
    retry_count: 0,
    next_retry_at_ms: 0,
  };
  await putQueuedSubmission(item);
  await refreshQueueCount();

  // Attempt Background Sync registration if supported
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const syncReg = reg as ServiceWorkerRegistration & {
        sync?: { register: (tag: string) => Promise<void> };
      };
      if (syncReg.sync) {
        await syncReg.sync.register('sync-exam-submissions');
      }
    } catch {
      // Fallback: flushed on 'online' event / exponential backoff retry timer
    }
  }

  // Arm exponential backoff retry immediately when online
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    scheduleQueueRetry(computeOfflineBackoffMs(0));
  }
  return item;
}

export async function flushSubmissionQueue(
  onSynced?: (item: QueuedSubmission, res: SubmissionResult) => void,
  options?: { force?: boolean }
): Promise<{ synced: number; failed: number; remaining: number }> {
  if (flushing || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    const rem = await refreshQueueCount();
    return { synced: 0, failed: 0, remaining: rem };
  }
  flushing = true;
  let synced = 0;
  let failed = 0;
  let minNextDelayMs = Number.POSITIVE_INFINITY;

  try {
    const items = (await getQueuedSubmissions()) as QueuedSubmissionWithRetry[];
    if (items.length === 0) {
      clearQueueRetryTimer();
    }
    const nowMs = Date.now();
    for (const item of items) {
      if (
        !options?.force &&
        typeof item.next_retry_at_ms === 'number' &&
        item.next_retry_at_ms > nowMs
      ) {
        minNextDelayMs = Math.min(minNextDelayMs, item.next_retry_at_ms - nowMs);
        continue;
      }
      try {
        const body = JSON.parse(item.payload_json);
        const res = await api.post<SubmissionResult>(
          `/api/public/exams/${item.share_code}/submit`,
          body
        );
        await removeQueuedSubmission(item.id);
        await deleteExamDraft(item.share_code);
        synced++;
        onSynced?.(item, res);
      } catch (err) {
        // Non-network 4xx validation/duplicate errors (except 429 rate-limit) shouldn't loop forever
        if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429) {
          await removeQueuedSubmission(item.id);
          failed++;
        } else {
          const delayMs = computeOfflineBackoffMs(item.retry_count);
          minNextDelayMs = Math.min(minNextDelayMs, delayMs);
          const updated: QueuedSubmissionWithRetry = {
            ...item,
            retry_count: item.retry_count + 1,
            next_retry_at_ms: Date.now() + delayMs,
            last_error: err instanceof Error ? err.message : 'Network error',
          };
          await putQueuedSubmission(updated);
          failed++;
        }
      }
    }
  } finally {
    flushing = false;
  }

  const remaining = await refreshQueueCount();
  if (remaining > 0 && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    const delay = Number.isFinite(minNextDelayMs)
      ? minNextDelayMs
      : computeOfflineBackoffMs(1);
    scheduleQueueRetry(delay, onSynced);
  } else if (remaining === 0) {
    clearQueueRetryTimer();
  }
  return { synced, failed, remaining };
}
