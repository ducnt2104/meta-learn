import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchAppBootstrap,
  invalidateAppBootstrap,
  peekAppBootstrap,
  type AppBootstrapResponse,
} from '@/lib/bootstrap';
import { hasMathDelimiters } from '@/components/MathText';
import { RealtimeWsClient } from '@/lib/ws';

type NodeFsModule = {
  readFileSync(filePath: string, encoding: 'utf-8'): string;
  existsSync(filePath: string): boolean;
};
type NodePathModule = {
  resolve(...paths: string[]): string;
  dirname(filePath: string): string;
};
type NodeUrlModule = {
  fileURLToPath(url: string): string;
};

const loadNodeBuiltin = async <T>(specifier: string): Promise<T> =>
  (await import(/* @vite-ignore */ specifier)) as T;

const fs = await loadNodeBuiltin<NodeFsModule>('node:fs');
const path = await loadNodeBuiltin<NodePathModule>('node:path');
const { fileURLToPath } = await loadNodeBuiltin<NodeUrlModule>('node:url');

const SRC_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRONTEND_ROOT = path.resolve(SRC_ROOT, '..');
const REPO_ROOT = path.resolve(FRONTEND_ROOT, '..');

function readRel(base: string, relPath: string): string {
  const full = path.resolve(base, relPath);
  expect(fs.existsSync(full), `Missing expected file ${relPath}`).toBe(true);
  return fs.readFileSync(full, 'utf-8');
}

function makeMockBootstrap(): AppBootstrapResponse {
  return {
    authenticated: true,
    server_time_ms: Date.now(),
    maintenance_mode: false,
    maintenance_message: '',
    broadcasts: [],
    user: {
      id: 'u_boot_1',
      username: 'hocsinh01',
      full_name: 'Nguyễn Minh An',
      email: 'an@metalearn.vn',
      role: 'STUDENT',
      is_active: true,
    },
    wallet: null,
    notifications: { unread_count: 2, items: [] },
    inbox: { unread_count: 1, unclaimed_count: 1 },
    pending_community_requests: 3,
    pinned_channels: [],
    classes_summary: [{ id: 'cls_1', name: 'Toán 12A1', subject: 'Toán học', grade: '12' }],
  };
}

describe('MetaLearn AI Phase 2 — Single /api/bootstrap Hydration & Deduplication', () => {
  afterEach(() => {
    invalidateAppBootstrap();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent F5 boot calls into 1 single fetch(/api/bootstrap) and shares cached result', async () => {
    invalidateAppBootstrap();
    const payload = makeMockBootstrap();
    let resolveResponse!: (res: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveResponse = resolve;
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    // Simulate AuthContext, EconomyContext, NotificationContext, and SystemBroadcastBanner all booting at once
    const p1 = fetchAppBootstrap();
    const p2 = fetchAppBootstrap();
    const p3 = fetchAppBootstrap();
    const p4 = fetchAppBootstrap();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bootstrap',
      expect.objectContaining({ method: 'GET' })
    );

    resolveResponse(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const [r1, r2, r3, r4] = await Promise.all([p1, p2, p3, p4]);
    expect(r1?.user?.id).toBe('u_boot_1');
    expect(r2).toBe(r1);
    expect(r3).toBe(r1);
    expect(r4).toBe(r1);
    expect(peekAppBootstrap()?.pending_community_requests).toBe(3);

    // Subsequent cascading effect call within startup TTL still makes 0 extra HTTP requests
    const r5 = await fetchAppBootstrap();
    expect(r5).toBe(r1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Explicit invalidation clears cache so next call hits network again
    invalidateAppBootstrap();
    expect(peekAppBootstrap()).toBeNull();
  });

  it('gracefully returns null on network or HTTP failure so contexts fall back cleanly', async () => {
    invalidateAppBootstrap();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Unavailable', { status: 503 }))
    );
    const failed = await fetchAppBootstrap();
    expect(failed).toBeNull();
    expect(peekAppBootstrap()).toBeNull();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Offline');
      })
    );
    const offline = await fetchAppBootstrap({ force: true });
    expect(offline).toBeNull();
  });
});

describe('MetaLearn AI Phase 2 — RealtimeWsClient after_id Catch-Up & chat:sync', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('tracks after_id per channel, sends chat:join with after_id on reconnect, and dispatches chat:sync', () => {
    class FakeWebSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      static instances: FakeWebSocket[] = [];

      url: string;
      readyState = FakeWebSocket.CONNECTING;
      sent: Array<Record<string, unknown>> = [];
      onopen: (() => void) | null = null;
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;

      constructor(url: string) {
        this.url = url;
        FakeWebSocket.instances.push(this);
      }

      send(raw: string): void {
        this.sent.push(JSON.parse(raw) as Record<string, unknown>);
      }

      close(): void {
        this.readyState = FakeWebSocket.CLOSED;
      }

      emitOpen(): void {
        this.readyState = FakeWebSocket.OPEN;
        this.onopen?.();
      }

      emitMessage(data: Record<string, unknown>): void {
        this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
      }

      emitClose(): void {
        this.readyState = FakeWebSocket.CLOSED;
        this.onclose?.();
      }
    }

    vi.stubGlobal('WebSocket', FakeWebSocket);
    vi.stubGlobal('window', {
      location: { protocol: 'https:', host: 'metalearn.vn' },
      addEventListener: vi.fn(),
    });

    const client = new RealtimeWsClient();
    const syncedPayloads: Array<Record<string, unknown>> = [];
    const unsubSync = client.on('chat:sync', (payload) => {
      syncedPayloads.push(payload);
    });

    client.connect('test-session-token');
    expect(FakeWebSocket.instances).toHaveLength(1);
    const ws1 = FakeWebSocket.instances[0];
    ws1.emitOpen();

    // Record loaded channel watermark & join channel
    client.recordChannelLastMessage('subject_toan', 'msg_100', 1_700_000_000_000);
    client.joinChannel('subject_toan');
    expect(ws1.sent.at(-1)).toEqual({
      type: 'chat:join',
      channel_id: 'subject_toan',
      after_id: 'msg_100',
      after_ms: 1_700_000_000_000,
    });

    // Incoming chat:message advances the watermark automatically
    ws1.emitMessage({
      type: 'chat:message',
      channel_id: 'subject_toan',
      payload: {
        id: 'msg_101',
        channel_id: 'subject_toan',
        content: 'Chào cả lớp!',
        created_at_ms: 1_700_000_005_000,
      },
    });
    expect(client.getChannelLastMessage('subject_toan')).toEqual({
      id: 'msg_101',
      tsMs: 1_700_000_005_000,
    });

    // Force reconnect (new socket) -> onopen MUST re-join with updated after_id = msg_101
    client.connect('test-session-token', { force: true });
    expect(FakeWebSocket.instances).toHaveLength(2);
    const ws2 = FakeWebSocket.instances[1];
    ws2.emitOpen();
    expect(ws2.sent).toContainEqual({
      type: 'chat:join',
      channel_id: 'subject_toan',
      after_id: 'msg_101',
      after_ms: 1_700_000_005_000,
    });

    // Server replays missed messages via chat:sync -> dispatched to listeners & updates watermark
    ws2.emitMessage({
      type: 'chat:sync',
      channel_id: 'subject_toan',
      payload: {
        channel_id: 'subject_toan',
        messages: [
          {
            id: 'msg_102',
            channel_id: 'subject_toan',
            content: 'Tin nhắn gửi lúc rớt mạng',
            created_at_ms: 1_700_000_009_000,
          },
        ],
      },
    });

    expect(syncedPayloads).toHaveLength(1);
    expect(client.getChannelLastMessage('subject_toan')?.id).toBe('msg_102');

    unsubSync();
    client.disconnect();
  });
});

describe('MetaLearn AI Phase 2 — Fast MathText, Zero Polling, Virtual Chat & Leaf Timer Isolation', () => {
  it('fast-paths plain Vietnamese strings out of KaTeX and detects math delimiters accurately', () => {
    expect(hasMathDelimiters('Xin chào các bạn lớp 12A1, hôm nay ôn thi nhé!')).toBe(false);
    expect(hasMathDelimiters('Điểm trung bình 9.5/10 môn Vật lí')).toBe(false);
    expect(hasMathDelimiters('Giải phương trình $x^2 - 4 = 0$')).toBe(true);
    expect(hasMathDelimiters('Tính tích phân $$\\int_0^1 x^2 dx$$')).toBe(true);
    expect(hasMathDelimiters('Biểu thức \\(a + b = c\\)')).toBe(true);
    expect(hasMathDelimiters('Hệ thức \\[E = mc^2\\]')).toBe(true);

    const mathSrc = readRel(SRC_ROOT, 'components/MathText.tsx');
    expect(mathSrc).not.toMatch(/^import\s+katex\s+from\s+['"]katex['"]/m);
    expect(mathSrc).toContain("import('katex')");
    expect(mathSrc).toContain('hasMathDelimiters');
  });

  it('removes setInterval polling in NotificationContext and isolates Chat/Timer re-renders', () => {
    const notifSrc = readRel(SRC_ROOT, 'contexts/NotificationContext.tsx');
    expect(notifSrc).not.toContain('setInterval');
    expect(notifSrc).toContain('fetchAppBootstrap');
    expect(notifSrc).toContain('needsReconnectSync');

    const authSrc = readRel(SRC_ROOT, 'contexts/AuthContext.tsx');
    expect(authSrc).toContain('fetchAppBootstrap');
    expect(authSrc).toContain('invalidateAppBootstrap');

    const economySrc = readRel(SRC_ROOT, 'contexts/EconomyContext.tsx');
    expect(economySrc).toContain('fetchAppBootstrap');

    const bannerSrc = readRel(SRC_ROOT, 'components/SystemBroadcastBanner.tsx');
    expect(bannerSrc).toContain('fetchAppBootstrap');

    const adminSrc = readRel(SRC_ROOT, 'pages/AdminDashboardPage.tsx');
    expect(adminSrc).toContain('document.hidden');
    expect(adminSrc).toContain('visibilitychange');

    const chatSrc = readRel(SRC_ROOT, 'pages/ChatPage.tsx');
    expect(chatSrc).toContain('@tanstack/react-virtual');
    expect(chatSrc).toContain('useVirtualizer');
    expect(chatSrc).toContain('const ChatComposer = memo(');
    expect(chatSrc).toContain('const ChatMessageRow = memo(');
    expect(chatSrc).toContain('recordChannelLastMessage');
    expect(chatSrc).toContain("'chat:sync'");

    const focusSrc = readRel(SRC_ROOT, 'components/StudyFocusBar.tsx');
    expect(focusSrc).toContain('export const StudyFocusBar = memo(');
    expect(focusSrc).toContain('secondsLeftRef');
    expect(focusSrc).not.toContain('[running, mode, guardEnabled, secondsLeft, playAlertChime]');

    const examSrc = readRel(SRC_ROOT, 'pages/ExamRoomPage.tsx');
    expect(examSrc).toContain('const ExamTimerDisplay = memo(');
    expect(examSrc).toContain('<ExamTimerDisplay');
    expect(examSrc).not.toContain('setRemainingSec(');
    expect(examSrc).not.toContain('setElapsedSec(');
  });

  it('configures build-time .br/.gz pre-compression, removes recharts, and tunes Docker/Render', () => {
    const viteSrc = readRel(FRONTEND_ROOT, 'vite.config.ts');
    expect(viteSrc).toContain('precompressStaticPlugin');
    expect(viteSrc).toContain('brotliCompressSync');
    expect(viteSrc).toContain('BROTLI_PARAM_QUALITY');
    expect(viteSrc).toContain('gzipSync');

    const pkg = JSON.parse(readRel(FRONTEND_ROOT, 'package.json')) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.recharts).toBeUndefined();

    const dockerfile = readRel(REPO_ROOT, 'Dockerfile');
    expect(dockerfile).toContain("find dist -name '*.wasm'");
    expect(dockerfile).toContain("find dist -name '*.br'");
    expect(dockerfile).toContain("find dist -name '*.gz'");
    expect(dockerfile).toContain('MALLOC_ARENA_MAX=2');

    const renderYaml = readRel(REPO_ROOT, 'render.yaml');
    expect(renderYaml).toMatch(/MONGODB_MAX_POOL_SIZE[\s\S]*?value:\s*"(15|16|20)"/);
  });
});
