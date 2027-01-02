// =========================================================================
// MetaLearn AI v9.0 — Unified VFX Scheduler & Shared Viewport Observer
// - Guarantees AT MOST ONE global `requestAnimationFrame` loop across all VFX
// - Auto-pauses when `document.hidden` or `metalearn:fx-pause` is active
// - Zero idle CPU: cancels rAF immediately when subscriber map empties
// - Shares ONE `IntersectionObserver` to pause offscreen Shop card animations
// =========================================================================

export type VfxTickCallback = (dtSec: number, nowMs: number) => void;

export interface VfxTaskOptions {
  /** Optional minimum frame interval in ms (e.g. 32ms for 30FPS mobile pacing). */
  minIntervalMs?: number;
  /** Priority order (lower runs earlier in the frame). Default 10. */
  priority?: number;
}

interface ScheduledVfxTask {
  id: string;
  cb: VfxTickCallback;
  minIntervalMs: number;
  priority: number;
  lastRunMs: number;
}

class UnifiedVfxScheduler {
  private readonly tasks = new Map<string, ScheduledVfxTask>();
  private orderedTasks: ScheduledVfxTask[] = [];
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private externalPaused = false;
  private listenersBound = false;

  private rebuildOrder(): void {
    this.orderedTasks = Array.from(this.tasks.values()).sort((a, b) => a.priority - b.priority);
  }

  private bindListeners(): void {
    if (this.listenersBound || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    this.listenersBound = true;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('metalearn:fx-pause', this.handleExternalPause);
  }

  private unbindListenersIfIdle(): void {
    if (!this.listenersBound || this.tasks.size > 0) return;
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    this.listenersBound = false;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('metalearn:fx-pause', this.handleExternalPause);
  }

  private isPausedNow(): boolean {
    if (this.externalPaused) return true;
    if (typeof document !== 'undefined' && document.hidden) return true;
    return false;
  }

  private handleVisibilityChange = (): void => {
    if (this.isPausedNow()) {
      this.stopLoop();
    } else {
      this.ensureRunning();
    }
  };

  private handleExternalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    this.externalPaused = paused;
    if (this.isPausedNow()) {
      this.stopLoop();
    } else {
      this.ensureRunning();
    }
  };

  private stopLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
  }

  private ensureRunning(): void {
    if (this.rafId !== null) return;
    if (this.tasks.size === 0 || this.isPausedNow()) return;
    if (typeof requestAnimationFrame !== 'function') return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.lastFrameMs = now;
    for (const task of this.orderedTasks) {
      task.lastRunMs = now;
    }
    this.rafId = requestAnimationFrame(this.frame);
  }

  private frame = (nowMs: number): void => {
    this.rafId = null;
    if (this.tasks.size === 0 || this.isPausedNow()) return;

    const globalDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    const snapshot = this.orderedTasks;
    for (let i = 0; i < snapshot.length; i += 1) {
      const task = snapshot[i];
      if (!this.tasks.has(task.id)) continue;
      if (task.minIntervalMs > 0 && nowMs - task.lastRunMs < task.minIntervalMs) {
        continue;
      }
      const taskDt =
        task.lastRunMs > 0
          ? Math.min(0.05, Math.max(0.001, (nowMs - task.lastRunMs) / 1000))
          : globalDt;
      task.lastRunMs = nowMs;
      try {
        task.cb(taskDt, nowMs);
      } catch {
        // Isolate callback errors so sibling VFX tasks never stall
      }
    }

    if (this.tasks.size > 0 && !this.isPausedNow() && typeof requestAnimationFrame === 'function') {
      this.rafId = requestAnimationFrame(this.frame);
    }
  };

  public subscribe(
    id: string,
    cb: VfxTickCallback,
    options: VfxTaskOptions = {},
  ): () => void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.tasks.set(id, {
      id,
      cb,
      minIntervalMs: Math.max(0, options.minIntervalMs ?? 0),
      priority: options.priority ?? 10,
      lastRunMs: now,
    });
    this.rebuildOrder();
    this.bindListeners();
    this.ensureRunning();

    return () => {
      this.unsubscribe(id);
    };
  }

  public updateTaskOptions(id: string, options: VfxTaskOptions): void {
    const existing = this.tasks.get(id);
    if (!existing) return;
    if (typeof options.minIntervalMs === 'number') {
      existing.minIntervalMs = Math.max(0, options.minIntervalMs);
    }
    if (typeof options.priority === 'number') {
      existing.priority = options.priority;
      this.rebuildOrder();
    }
  }

  public unsubscribe(id: string): void {
    if (!this.tasks.delete(id)) return;
    this.rebuildOrder();
    if (this.tasks.size === 0) {
      this.stopLoop();
      this.unbindListenersIfIdle();
    }
  }

  public getActiveTaskCount(): number {
    return this.tasks.size;
  }

  public isRunning(): boolean {
    return this.rafId !== null;
  }
}

export const vfxScheduler = new UnifiedVfxScheduler();

// =========================================================================
// Shared IntersectionObserver for Offscreen Shop Card VFX Pausing
// =========================================================================
type VisibilityCallback = (isVisible: boolean) => void;

const observedElements = new WeakMap<Element, Set<VisibilityCallback>>();
let sharedObserver: IntersectionObserver | null = null;

function getSharedIntersectionObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const visible = entry.isIntersecting || entry.intersectionRatio > 0;
          const el = entry.target;
          if (el instanceof HTMLElement) {
            el.classList.toggle('ml-offscreen-paused', !visible);
          }
          const listeners = observedElements.get(el);
          if (!listeners) continue;
          for (const fn of listeners) {
            try {
              fn(visible);
            } catch {
              // isolate listener errors
            }
          }
        }
      },
      { rootMargin: '120px 0px', threshold: 0.01 },
    );
  }
  return sharedObserver;
}

/**
 * Registers a DOM element with the single shared IntersectionObserver.
 * Automatically toggles `.ml-offscreen-paused` when scrolled outside the viewport
 * and invokes `onChange(visible)` so cards & mini-canvases consume 0 GPU offscreen.
 */
export function observeVfxViewport(
  el: Element | null,
  onChange?: VisibilityCallback,
): () => void {
  if (!el) return () => {};
  const obs = getSharedIntersectionObserver();
  if (!obs) {
    onChange?.(true);
    return () => {};
  }

  let set = observedElements.get(el);
  if (!set) {
    set = new Set();
    observedElements.set(el, set);
    obs.observe(el);
  }
  if (onChange) {
    set.add(onChange);
  }

  return () => {
    const current = observedElements.get(el);
    if (!current) return;
    if (onChange) current.delete(onChange);
    if (current.size === 0) {
      observedElements.delete(el);
      obs.unobserve(el);
      if (el instanceof HTMLElement) {
        el.classList.remove('ml-offscreen-paused');
      }
    }
  };
}
