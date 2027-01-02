import type {
  DailyCheckinPayload,
  EarnCoinsPayload,
  EquipLoadoutPayload,
  ExamSessionSnapshot,
  LocalOutboxRecord,
  OutboxMutationKind,
  PendingCheatLogEvent,
  PurchaseItemPayload,
  SyncEngineStatus,
  SyncOutboxMutation,
  SyncOutboxResponse,
  UserWallet,
} from '@/types';
import { api, ApiError, getAuthToken, syncEconomyOutbox } from './api';
import {
  clearSyncOutbox,
  flushOfflinePomodoroSessions,
  getAllExamSessionSnapshots,
  getSyncOutboxMutations,
  loadExamSessionSnapshot,
  putSyncOutboxMutation,
  removeSyncOutboxMutations,
  saveExamSessionSnapshot,
  saveLocalWalletState,
} from './indexedDb';
import { flushSubmissionQueue } from './offlineQueue';
import { generateUuidV7 } from './uuidv7';
import { getWasmSync } from './wasmRuntime';

/** Exponential backoff schedule: 1s -> 2s -> 4s -> 8s -> 16s -> 30s -> 60s max (+ up to 25% jitter). */
export const BACKOFF_STEPS_MS = [1000, 2000, 4000, 8000, 16000, 30000, 60000] as const;
const MAX_BATCH_SIZE = 50;
const MAX_RETRY_ATTEMPTS = 12;

export interface OutboxSyncSnapshot {
  status: SyncEngineStatus;
  pendingCount: number;
  lastSyncedAtMs: number | null;
  lastError: string | null;
  isOnline: boolean;
}

export interface EnqueueOptions {
  /** Executed synchronously (<1ms) so UI updates immediately before storage/network completes. */
  optimisticApply?: () => void;
  /** Automatically trigger background flush if online & signed in (default: true). */
  autoFlush?: boolean;
  /** Optional explicit UUIDv7 override. */
  id?: string;
}

export interface EnqueueResult {
  id: string;
  record: LocalOutboxRecord;
  persisted: Promise<void>;
  flushPromise: Promise<SyncOutboxResponse | null> | null;
}

export interface OutboxErrorEvent {
  id: string;
  kind?: string;
  code?: string;
  item_id?: string;
  message: string;
}

type StatusListener = (snapshot: OutboxSyncSnapshot) => void;
type WalletListener = (wallet: UserWallet) => void;
type ErrorListener = (event: OutboxErrorEvent) => void;

const statusListeners = new Set<StatusListener>();
const walletListeners = new Set<WalletListener>();
const errorListeners = new Set<ErrorListener>();

let isFlushing = false;
let activeFlushPromise: Promise<SyncOutboxResponse | null> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let autoSyncUnsubscribe: (() => void) | null = null;

function readNavigatorOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

let snapshot: OutboxSyncSnapshot = {
  status: readNavigatorOnline() ? 'synced' : 'offline',
  pendingCount: 0,
  lastSyncedAtMs: null,
  lastError: null,
  isOnline: readNavigatorOnline(),
};

function deriveStatus(online: boolean, flushing: boolean, pendingCount: number): SyncEngineStatus {
  if (!online) return 'offline';
  if (flushing) return 'syncing';
  if (pendingCount > 0) return 'pending';
  return 'synced';
}

function emitSnapshot(partial: Partial<OutboxSyncSnapshot>): void {
  const isOnline = partial.isOnline ?? snapshot.isOnline;
  const pendingCount = partial.pendingCount ?? snapshot.pendingCount;
  const nextStatus = partial.status ?? deriveStatus(isOnline, isFlushing, pendingCount);

  snapshot = {
    ...snapshot,
    ...partial,
    isOnline,
    pendingCount,
    status: nextStatus,
  };

  for (const listener of statusListeners) {
    try {
      listener(snapshot);
    } catch {
      // isolate subscriber errors
    }
  }
}

function notifyWalletReconciled(wallet: UserWallet): void {
  for (const listener of walletListeners) {
    try {
      listener(wallet);
    } catch {
      // isolate subscriber errors
    }
  }
}

function notifyOutboxError(event: OutboxErrorEvent): void {
  for (const listener of errorListeners) {
    try {
      listener(event);
    } catch {
      // isolate subscriber errors
    }
  }
}

function clearRetryTimer(): void {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function scheduleRetry(delayMs: number): void {
  clearRetryTimer();
  const safeDelay = Math.max(250, Math.min(delayMs, 60_000));
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flushOutbox();
  }, safeDelay);
}

/**
 * Computes exponential backoff delay (1s -> 2s -> 4s -> 8s -> 16s -> 30s -> 60s max) with 0..25% positive jitter.
 */
export function computeBackoffDelayMs(retryCount: number, rng: () => number = Math.random): number {
  const safeRetry = Math.max(0, Math.floor(retryCount || 0));
  const base = BACKOFF_STEPS_MS[Math.min(safeRetry, BACKOFF_STEPS_MS.length - 1)];
  const jitter = Math.round(base * 0.25 * Math.max(0, Math.min(1, rng())));
  return Math.min(60_000, base + jitter);
}

export function getOutboxSnapshot(): OutboxSyncSnapshot {
  return snapshot;
}

export function subscribeOutboxStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  listener(snapshot);
  return () => {
    statusListeners.delete(listener);
  };
}

export function onOutboxWalletReconciled(listener: WalletListener): () => void {
  walletListeners.add(listener);
  return () => {
    walletListeners.delete(listener);
  };
}

export function onOutboxError(listener: ErrorListener): () => void {
  errorListeners.add(listener);
  return () => {
    errorListeners.delete(listener);
  };
}

export async function refreshOutboxStatus(): Promise<OutboxSyncSnapshot> {
  const pending = await getSyncOutboxMutations();
  emitSnapshot({
    isOnline: readNavigatorOnline(),
    pendingCount: pending.length,
  });
  return snapshot;
}

/**
 * Queues a mutation with a monotonic UUIDv7 key, applies optimistic UI immediately (<16ms),
 * persists safely to local storage, and triggers background cloud sync when online & signed in.
 */
export function enqueueOutboxMutation(
  kind: OutboxMutationKind,
  payload: Record<string, unknown>,
  options?: EnqueueOptions
): EnqueueResult {
  const id = options?.id || generateUuidV7();
  const nowMs = Date.now();

  const normalizedPayload: Record<string, unknown> = { ...payload };
  if (
    (kind === 'earn' || kind === 'purchase' || kind === 'checkin') &&
    (typeof normalizedPayload.idempotency_key !== 'string' || !normalizedPayload.idempotency_key.trim())
  ) {
    normalizedPayload.idempotency_key = id;
  }

  const record: LocalOutboxRecord = {
    id,
    kind,
    payload: normalizedPayload,
    created_at_ms: nowMs,
    retry_count: 0,
    next_retry_at_ms: 0,
    status: 'pending',
  };

  // Optimistic UI runs synchronously before any async I/O
  if (options?.optimisticApply) {
    options.optimisticApply();
  }

  const online = readNavigatorOnline();
  emitSnapshot({
    isOnline: online,
    pendingCount: snapshot.pendingCount + 1,
    status: deriveStatus(online, isFlushing, snapshot.pendingCount + 1),
  });

  const persisted = putSyncOutboxMutation(record);

  let flushPromise: Promise<SyncOutboxResponse | null> | null = null;
  if (options?.autoFlush !== false && online && getAuthToken()) {
    flushPromise = persisted.then(() => flushOutbox());
  }

  return { id, record, persisted, flushPromise };
}

export function enqueueEarnMutation(
  payload: Omit<EarnCoinsPayload, 'idempotency_key'> & { idempotency_key?: string },
  options?: EnqueueOptions
): EnqueueResult {
  return enqueueOutboxMutation('earn', { ...payload }, options);
}

export function enqueueCheckinMutation(
  payload: DailyCheckinPayload = {},
  options?: EnqueueOptions
): EnqueueResult {
  return enqueueOutboxMutation('checkin', { ...payload }, options);
}

export function enqueuePurchaseMutation(
  payload: Omit<PurchaseItemPayload, 'idempotency_key'> & { idempotency_key?: string },
  options?: EnqueueOptions
): EnqueueResult {
  return enqueueOutboxMutation('purchase', { ...payload }, options);
}

export function enqueueEquipMutation(
  payload: EquipLoadoutPayload,
  options?: EnqueueOptions
): EnqueueResult {
  return enqueueOutboxMutation(
    'equip',
    {
      ...payload,
      updated_at_ms: payload.updated_at_ms ?? Date.now(),
    },
    options
  );
}

/**
 * Flushes pending local mutations to POST /api/economy/sync-outbox in chronological UUIDv7 order.
 * Safe against concurrent calls, network drops, and duplicate server delivery.
 */
export function flushOutbox(options?: { force?: boolean }): Promise<SyncOutboxResponse | null> {
  if (activeFlushPromise) return activeFlushPromise;

  const runner = (async (): Promise<SyncOutboxResponse | null> => {
    const online = readNavigatorOnline();
    const allPending = await getSyncOutboxMutations();

    if (!online) {
      emitSnapshot({ isOnline: false, pendingCount: allPending.length, status: 'offline' });
      return null;
    }

    if (allPending.length === 0) {
      clearRetryTimer();
      emitSnapshot({ isOnline: true, pendingCount: 0, status: 'synced', lastError: null });
      return null;
    }

    // Guests keep mutations safely queued locally until they sign in
    if (!getAuthToken()) {
      emitSnapshot({ isOnline: true, pendingCount: allPending.length, status: 'pending' });
      return null;
    }

    const nowMs = Date.now();
    const ready = options?.force
      ? allPending
      : allPending.filter((rec) => !rec.next_retry_at_ms || rec.next_retry_at_ms <= nowMs);

    if (ready.length === 0) {
      const soonestMs = allPending.reduce(
        (min, rec) => (rec.next_retry_at_ms > nowMs ? Math.min(min, rec.next_retry_at_ms) : min),
        Number.POSITIVE_INFINITY
      );
      if (Number.isFinite(soonestMs)) {
        scheduleRetry(soonestMs - nowMs);
      }
      emitSnapshot({ isOnline: true, pendingCount: allPending.length, status: 'pending' });
      return null;
    }

    const batch = ready.slice(0, MAX_BATCH_SIZE);
    const mutations: SyncOutboxMutation[] = batch.map((rec) => ({
      id: rec.id,
      kind: rec.kind,
      payload: rec.payload,
      created_at_ms: rec.created_at_ms,
    }));

    isFlushing = true;
    emitSnapshot({ isOnline: true, pendingCount: allPending.length, status: 'syncing' });

    try {
      const res = await syncEconomyOutbox({ mutations });
      const reconciled = JSON.parse(
        getWasmSync().outbox_reconcile_batch_json(
          JSON.stringify(batch),
          JSON.stringify(res),
          Date.now(),
          Math.random()
        )
      ) as {
        toRemove: string[];
        toUpdate: LocalOutboxRecord[];
        errorNotifications: OutboxErrorEvent[];
        nextScheduledDelayMs: number | null;
        latestError: string | null;
      };

      for (const notif of reconciled.errorNotifications) {
        notifyOutboxError(notif);
      }
      for (const upd of reconciled.toUpdate) {
        await putSyncOutboxMutation(upd);
      }
      if (reconciled.toRemove.length > 0) {
        await removeSyncOutboxMutations(reconciled.toRemove);
      }

      const nextScheduledDelay =
        typeof reconciled.nextScheduledDelayMs === 'number'
          ? reconciled.nextScheduledDelayMs
          : Number.POSITIVE_INFINITY;
      const latestError = reconciled.latestError;

      if (res.wallet) {
        await saveLocalWalletState(res.wallet);
        notifyWalletReconciled(res.wallet);
      }

      const remaining = await getSyncOutboxMutations();
      isFlushing = false;
      emitSnapshot({
        isOnline: readNavigatorOnline(),
        pendingCount: remaining.length,
        lastSyncedAtMs: Date.now(),
        lastError: latestError,
      });

      if (remaining.length > 0) {
        if (allPending.length > batch.length && nextScheduledDelay === Number.POSITIVE_INFINITY) {
          scheduleRetry(250);
        } else if (Number.isFinite(nextScheduledDelay)) {
          scheduleRetry(nextScheduledDelay);
        }
      } else {
        clearRetryTimer();
      }

      return res;
    } catch (err) {
      isFlushing = false;
      const errMessage = err instanceof Error ? err.message : 'Đồng bộ tạm gián đoạn';
      const isForbiddenOwnership =
        err instanceof ApiError && (err.code === 'ITEM_NOT_OWNED' || err.status === 403);
      const isAuthFailure = err instanceof ApiError && (err.status === 401 || err.status === 403);

      if (isForbiddenOwnership) {
        const errCode = err instanceof ApiError ? err.code : 'ITEM_NOT_OWNED';
        if (errCode === 'ITEM_NOT_OWNED') {
          await removeSyncOutboxMutations(batch.filter((r) => r.kind === 'equip').map((r) => r.id));
          notifyOutboxError({
            id: batch[0]?.id || 'equip',
            kind: 'equip',
            code: 'ITEM_NOT_OWNED',
            message: errMessage,
          });
        }
      }

      let minDelay = Number.POSITIVE_INFINITY;
      if (!isAuthFailure) {
        for (const rec of batch) {
          const delay = computeBackoffDelayMs(rec.retry_count);
          minDelay = Math.min(minDelay, delay);
          await putSyncOutboxMutation({
            ...rec,
            retry_count: rec.retry_count + 1,
            next_retry_at_ms: Date.now() + delay,
            last_error: errMessage,
            status: 'failed',
          });
        }
      }

      const remaining = await getSyncOutboxMutations();
      const stillOnline = readNavigatorOnline();
      emitSnapshot({
        isOnline: stillOnline,
        pendingCount: remaining.length,
        lastError: errMessage,
        status: !stillOnline ? 'offline' : remaining.length > 0 ? 'pending' : 'synced',
      });

      if (stillOnline && !isAuthFailure && Number.isFinite(minDelay)) {
        scheduleRetry(minDelay);
      }
      return null;
    } finally {
      activeFlushPromise = null;
    }
  })();

  activeFlushPromise = runner;
  return runner;
}

let examFlushRetryTimer: ReturnType<typeof setTimeout> | null = null;
let examFlushAttempt = 0;

function buildAutosaveAnswersPayload(snapshot: ExamSessionSnapshot) {
  return JSON.parse(
    getWasmSync().exam_build_answer_payload_json(
      JSON.stringify(snapshot.answers),
      JSON.stringify(snapshot.questions)
    )
  ) as unknown[];
}

export interface ExamOutboxFlushResult {
  syncedSessions: number;
  syncedCheatLogs: number;
  syncedSubmissions: number;
  failed: number;
}

/**
 * Flushes pending offline exam session autosaves, buffered proctor cheat logs,
 * and queued offline exam submissions using exponential backoff on transient failures.
 */
export async function flushExamSessionOutbox(
  targetShareCode?: string
): Promise<ExamOutboxFlushResult> {
  if (!readNavigatorOnline() || !getAuthToken()) {
    return { syncedSessions: 0, syncedCheatLogs: 0, syncedSubmissions: 0, failed: 0 };
  }

  let syncedSessions = 0;
  let syncedCheatLogs = 0;
  let failed = 0;

  const snapshots = targetShareCode
    ? [await loadExamSessionSnapshot(targetShareCode)].filter(
        (x): x is ExamSessionSnapshot => Boolean(x)
      )
    : await getAllExamSessionSnapshots();

  for (const snap of snapshots) {
    if (!snap.attempt_id) continue;
    let dirty = snap.dirty_sync;
    const remainingCheatLogs: PendingCheatLogEvent[] = [];

    if (dirty) {
      try {
        await api.post(`/api/attempts/${snap.attempt_id}/autosave`, {
          answers: buildAutosaveAnswersPayload(snap),
          question_timings: Object.entries(snap.timings_ms || {}).map(([question_id, time_ms]) => ({
            question_id,
            time_ms,
          })),
          tab_switch_count: snap.tab_switch_count || 0,
        });
        dirty = false;
        syncedSessions += 1;
      } catch (err) {
        if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429) {
          dirty = false;
        } else {
          failed += 1;
        }
      }
    }

    for (const logEvt of snap.pending_cheat_logs || []) {
      try {
        await api.post(`/api/attempts/${snap.attempt_id}/cheat-log`, {
          event_type: logEvt.event_type,
          detail: logEvt.detail,
        });
        syncedCheatLogs += 1;
      } catch (err) {
        if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429) {
          // Terminal 4xx (attempt already submitted/expired) — drop cleanly
        } else {
          remainingCheatLogs.push({
            ...logEvt,
            retry_count: (logEvt.retry_count || 0) + 1,
          });
          failed += 1;
        }
      }
    }

    if (dirty !== snap.dirty_sync || remainingCheatLogs.length !== (snap.pending_cheat_logs || []).length) {
      await saveExamSessionSnapshot({
        ...snap,
        dirty_sync: dirty,
        pending_cheat_logs: remainingCheatLogs,
        updated_at_ms: Date.now(),
      });
    }
  }

  const subRes = await flushSubmissionQueue(undefined, { force: false });
  failed += subRes.failed;

  if (failed > 0 && readNavigatorOnline()) {
    const delay = computeBackoffDelayMs(examFlushAttempt);
    examFlushAttempt = Math.min(examFlushAttempt + 1, MAX_RETRY_ATTEMPTS);
    if (examFlushRetryTimer !== null) clearTimeout(examFlushRetryTimer);
    examFlushRetryTimer = setTimeout(() => {
      examFlushRetryTimer = null;
      void flushExamSessionOutbox(targetShareCode);
    }, delay);
  } else {
    examFlushAttempt = 0;
    if (examFlushRetryTimer !== null) {
      clearTimeout(examFlushRetryTimer);
      examFlushRetryTimer = null;
    }
  }

  return {
    syncedSessions,
    syncedCheatLogs,
    syncedSubmissions: subRes.synced,
    failed,
  };
}

/**
 * Attaches global online/offline/visibility auto-flush listeners once cleanly.
 * Returns an unsubscribe function to detach listeners.
 */
export function initOutboxAutoSync(): () => void {
  if (autoSyncUnsubscribe) return autoSyncUnsubscribe;
  if (typeof window === 'undefined') return () => {};

  const handleOnline = () => {
    clearRetryTimer();
    emitSnapshot({ isOnline: true });
    void flushOutbox({ force: true });
    void flushExamSessionOutbox();
    void flushSubmissionQueue(undefined, { force: true });
    void flushOfflinePomodoroSessions({ force: true });
  };

  const handleOffline = () => {
    clearRetryTimer();
    emitSnapshot({ isOnline: false, status: 'offline' });
  };

  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible' && readNavigatorOnline()) {
      void flushOutbox();
      void flushExamSessionOutbox();
      void flushOfflinePomodoroSessions();
    }
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  void refreshOutboxStatus().then((snap) => {
    if (snap.isOnline && getAuthToken()) {
      if (snap.pendingCount > 0) {
        void flushOutbox();
      }
      void flushExamSessionOutbox();
      void flushOfflinePomodoroSessions();
    }
  });

  autoSyncUnsubscribe = () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
    clearRetryTimer();
    if (examFlushRetryTimer !== null) {
      clearTimeout(examFlushRetryTimer);
      examFlushRetryTimer = null;
    }
    autoSyncUnsubscribe = null;
  };

  return autoSyncUnsubscribe;
}

/** Resets in-memory state and clears outbox storage (for unit tests). */
export async function resetOutboxForTests(): Promise<void> {
  clearRetryTimer();
  if (examFlushRetryTimer !== null) {
    clearTimeout(examFlushRetryTimer);
    examFlushRetryTimer = null;
  }
  examFlushAttempt = 0;
  isFlushing = false;
  activeFlushPromise = null;
  statusListeners.clear();
  walletListeners.clear();
  errorListeners.clear();
  await clearSyncOutbox();
  snapshot = {
    status: readNavigatorOnline() ? 'synced' : 'offline',
    pendingCount: 0,
    lastSyncedAtMs: null,
    lastError: null,
    isOnline: readNavigatorOnline(),
  };
}
