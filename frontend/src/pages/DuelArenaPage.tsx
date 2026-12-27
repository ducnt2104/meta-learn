import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Coins,
  Copy,
  Crown,
  Loader2,
  Play,
  RefreshCw,
  Swords,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { MathText } from '@/components/MathText';
import { AvatarRenderer } from '@/effects/AvatarRenderer';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib/api';
import { realtimeWs } from '@/lib/ws';

interface DuelQuestion {
  index: number;
  content: string;
  options: string[];
  correct_index?: number;
  subject?: string;
}

interface DuelPlayer {
  user_id: string;
  username: string;
  full_name: string;
  avatar?: string;
  avatar_frame?: string;
  elo_rating: number;
  score: number;
  correct_count: number;
  answered_indices: number[];
  finished: boolean;
  reward_mlc: number;
  elo_delta: number;
}

interface DuelRoom {
  id: string;
  room_code: string;
  title: string;
  subject: string;
  source_exam_code?: string | null;
  status: 'waiting' | 'active' | 'finished';
  host_id: string;
  total_questions: number;
  questions: DuelQuestion[];
  players: DuelPlayer[];
  winner_id?: string | null;
  is_draw: boolean;
}

export function DuelArenaPage() {
  const { roomCode } = useParams<{ roomCode?: string }>();
  const { user, isAuthenticated } = useAuth();
  const { refreshWallet, triggerTaskCelebration } = useEconomy();
  const navigate = useNavigate();
  const toast = useToast();

  const [duel, setDuel] = useState<DuelRoom | null>(null);
  const [activeRooms, setActiveRooms] = useState<DuelRoom[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [examCodeInput, setExamCodeInput] = useState('');
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [submittingAns, setSubmittingAns] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{ qIdx: number; correct: boolean } | null>(null);

  const loadDuel = useCallback(async (code: string) => {
    setLoading(true);
    try {
      const res = await api.get<{ duel: DuelRoom }>(`/api/duels/${encodeURIComponent(code)}`);
      setDuel(res.duel);
      if (user?.id) {
        const me = res.duel.players.find((p) => p.user_id === user.id);
        if (me) {
          const nextUnanswered = res.duel.questions.findIndex(
            (q) => !me.answered_indices.includes(q.index)
          );
          if (nextUnanswered >= 0) setCurrentQIdx(nextUnanswered);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tìm thấy phòng đấu.');
      navigate('/duel', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [navigate, toast, user?.id]);

  const loadLobby = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ duels: DuelRoom[] }>('/api/duels/active');
      setActiveRooms(res.duels || []);
    } catch {
      setActiveRooms([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (roomCode) {
      void loadDuel(roomCode);
    } else {
      setDuel(null);
      void loadLobby();
    }
  }, [roomCode, loadDuel, loadLobby]);

  // Subscribe to realtime WS duel events (`duel:state`, `duel:progress`, `duel:finished`)
  useEffect(() => {
    if (!roomCode) return;
    const wsRoom = `duel:${roomCode.toUpperCase()}`;
    realtimeWs.joinChannel(wsRoom);

    const onUpdate = (payload: DuelRoom) => {
      if (payload && payload.room_code?.toUpperCase() === roomCode.toUpperCase()) {
        setDuel(payload);
        if (payload.status === 'finished') {
          void refreshWallet();
          if (payload.winner_id && payload.winner_id === user?.id) {
            triggerTaskCelebration();
          }
        }
      }
    };
    const u1 = realtimeWs.on<DuelRoom>('duel:state', onUpdate);
    const u2 = realtimeWs.on<DuelRoom>('duel:progress', onUpdate);
    const u3 = realtimeWs.on<DuelRoom>('duel:finished', onUpdate);

    return () => {
      u1();
      u2();
      u3();
      realtimeWs.leaveChannel(wsRoom);
    };
  }, [roomCode, refreshWallet, triggerTaskCelebration, user?.id]);

  const handleCreateDuel = async () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để tạo phòng Thách đấu 1v1.');
      navigate('/login');
      return;
    }
    setCreating(true);
    try {
      const res = await api.post<{ duel: DuelRoom }>('/api/duels', {
        exam_code: examCodeInput.trim() || undefined,
      });
      toast.success(`Đã tạo phòng Thách đấu ${res.duel.room_code}!`);
      navigate(`/duel/${res.duel.room_code}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo phòng đấu.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinByCode = async (codeRaw: string) => {
    const clean = codeRaw.trim().toUpperCase();
    if (!clean) return;
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để tham gia phòng đấu.');
      navigate('/login');
      return;
    }
    try {
      const res = await api.post<{ duel: DuelRoom }>(`/api/duels/${encodeURIComponent(clean)}/join`, {});
      setDuel(res.duel);
      navigate(`/duel/${res.duel.room_code}`);
      toast.success('Đã vào phòng Thách đấu 1v1 — Trận đấu bắt đầu!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể vào phòng đấu này.');
    }
  };

  const handleAnswer = async (selectedIdx: number) => {
    if (!duel || submittingAns) return;
    const q = duel.questions[currentQIdx];
    if (!q) return;
    setSubmittingAns(true);
    try {
      const res = await api.post<{ is_correct: boolean; duel: DuelRoom }>(
        `/api/duels/${encodeURIComponent(duel.room_code)}/answer`,
        { question_index: q.index, selected_index: selectedIdx }
      );
      setDuel(res.duel);
      setLastFeedback({ qIdx: q.index, correct: res.is_correct });
      if (currentQIdx + 1 < res.duel.questions.length) {
        window.setTimeout(() => {
          setCurrentQIdx((i) => Math.min(res.duel.questions.length - 1, i + 1));
          setLastFeedback(null);
        }, 420);
      }
      if (res.duel.status === 'finished') {
        void refreshWallet();
        if (res.duel.winner_id === user?.id) triggerTaskCelebration();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi gửi đáp án.');
    } finally {
      setSubmittingAns(false);
    }
  };

  const copyInviteCode = (code: string) => {
    const url = `${window.location.origin}/duel/${code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    toast.success(`Đã sao chép link phòng đấu ${code}! Gửi cho bạn bè để thi ngay.`);
  };

  if (!roomCode) {
    return (
      <Layout>
        <div className="mx-auto max-w-4xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
                <Swords className="h-6 w-6 text-accent-600" />
                Đấu Trường Tri Thức 1v1
              </h1>
              <p className="mt-1 text-xs text-ink-muted">
                Tạo phòng từ bất kỳ mã đề nào hoặc đấu nhanh 10 câu. Thắng nhận +60 MLC, +20 Elo và +35 EXP Thú cưng!
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadLobby()}
              className="btn-secondary min-h-[40px] px-3 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Làm mới
            </button>
          </header>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="card space-y-3 p-5">
              <h2 className="text-sm font-bold text-ink">Tạo phòng Thách đấu 1v1 mới</h2>
              <p className="text-xs text-ink-muted">
                Để trống mã đề để dùng bộ 10 câu đấu nhanh tổng hợp, hoặc nhập mã đề thi bất kỳ.
              </p>
              <input
                type="text"
                value={examCodeInput}
                onChange={(e) => setExamCodeInput(e.target.value.toUpperCase())}
                placeholder="Mã đề thi (tùy chọn, VD: TOAN12)..."
                className="input min-h-[44px] font-mono text-xs uppercase"
              />
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreateDuel()}
                className="btn-accent min-h-[44px] w-full text-xs font-bold"
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
                Tạo phòng đấu 1v1 ngay
              </button>
            </section>

            <section className="card space-y-3 p-5">
              <h2 className="text-sm font-bold text-ink">Tham gia bằng mã phòng 6 ký tự</h2>
              <p className="text-xs text-ink-muted">
                Nhập mã phòng 6 ký tự từ bạn bè để vào thi đấu trực tiếp qua WebSocket.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="VD: K9M4P2"
                  className="input min-h-[44px] flex-1 font-mono text-sm uppercase tracking-widest"
                />
                <button
                  type="button"
                  disabled={!joinCode.trim()}
                  onClick={() => void handleJoinByCode(joinCode)}
                  className="btn-primary min-h-[44px] px-4 text-xs font-bold"
                >
                  <Play className="h-4 w-4" /> Vào ngay
                </button>
              </div>
            </section>
          </div>

          <section className="card space-y-3 p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Users className="h-4 w-4 text-accent-600" />
              Phòng đang mở & Trận gần đây ({activeRooms.length})
            </h2>
            {loading ? (
              <div className="flex items-center justify-center py-8 text-xs text-ink-muted">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Đang tải phòng đấu...
              </div>
            ) : activeRooms.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-muted">
                Chưa có phòng chờ nào. Hãy tạo phòng mới và mời bạn bè tham gia!
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {activeRooms.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-muted/40 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-accent-600/15 px-2 py-0.5 font-mono text-xs font-bold text-accent-600">
                          {r.room_code}
                        </span>
                        <span className="text-[11px] font-semibold text-ink-muted">
                          {r.status === 'waiting'
                            ? 'Đang chờ đối thủ'
                            : r.status === 'active'
                            ? 'Đang thi đấu'
                            : 'Đã kết thúc'}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-bold text-ink">{r.title}</p>
                      <p className="text-xs text-ink-muted">
                        Chủ phòng: {r.players[0]?.full_name || 'Học sinh'} · {r.total_questions} câu
                      </p>
                    </div>
                    {r.status === 'waiting' && !r.players.some((p) => p.user_id === user?.id) ? (
                      <button
                        type="button"
                        onClick={() => void handleJoinByCode(r.room_code)}
                        className="btn-accent min-h-[38px] shrink-0 px-3 text-xs font-bold"
                      >
                        Thách đấu
                      </button>
                    ) : (
                      <Link
                        to={`/duel/${r.room_code}`}
                        className="btn-secondary min-h-[38px] shrink-0 px-3 text-xs"
                      >
                        Vào xem
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </Layout>
    );
  }

  // Inside an active/waiting/finished Duel Room
  const me = duel?.players.find((p) => p.user_id === user?.id) || null;
  const isParticipant = Boolean(me);
  const currentQ = duel?.questions[currentQIdx];

  return (
    <Layout>
      <div className="mx-auto max-w-4xl space-y-5">
        {loading || !duel ? (
          <div className="card flex items-center justify-center py-16 text-sm text-ink-muted">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang kết nối phòng Thách đấu 1v1...
          </div>
        ) : (
          <>
            {/* Top Match Header & Live Scoreboard */}
            <section className="card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-accent-600 px-2.5 py-0.5 font-mono text-xs font-extrabold text-white">
                      MÃ: {duel.room_code}
                    </span>
                    <span className="text-xs font-semibold text-ink-muted">
                      {duel.status === 'waiting'
                        ? 'Đang chờ đối thủ vào phòng...'
                        : duel.status === 'active'
                        ? 'Đang thi đấu trực tiếp'
                        : 'Trận đấu đã kết thúc'}
                    </span>
                  </div>
                  <h1 className="mt-1 text-lg font-bold text-ink">{duel.title}</h1>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyInviteCode(duel.room_code)}
                    className="btn-secondary min-h-[38px] px-3 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" /> Sao chép link mời
                  </button>
                  <Link to="/duel" className="btn-ghost min-h-[38px] px-3 text-xs">
                    Về sảnh
                  </Link>
                </div>
              </div>

              {/* Live 2-Player Progress Bars */}
              <div className="grid gap-3 sm:grid-cols-2">
                {[0, 1].map((slotIdx) => {
                  const pl = duel.players[slotIdx];
                  if (!pl) {
                    return (
                      <div
                        key={slotIdx}
                        className="flex items-center justify-between rounded-2xl border border-dashed border-line bg-surface-muted/30 p-3.5 text-xs text-ink-muted"
                      >
                        <span>Đang chờ đối thủ tham gia...</span>
                        {!isParticipant && duel.status === 'waiting' && (
                          <button
                            type="button"
                            onClick={() => void handleJoinByCode(duel.room_code)}
                            className="btn-accent min-h-[36px] px-3 text-xs font-bold"
                          >
                            Tham gia ngay
                          </button>
                        )}
                      </div>
                    );
                  }
                  const progressPct = Math.round(
                    (pl.answered_indices.length / Math.max(1, duel.total_questions)) * 100
                  );
                  const isWin = duel.status === 'finished' && duel.winner_id === pl.user_id;
                  return (
                    <div
                      key={pl.user_id}
                      className={`space-y-2 rounded-2xl border p-3.5 ${
                        isWin
                          ? 'border-amber-500 bg-amber-500/10'
                          : 'border-line bg-surface-muted/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={`/u/${encodeURIComponent(pl.username)}`}
                          className="flex min-w-0 items-center gap-2.5"
                        >
                          <AvatarRenderer
                            size={36}
                            avatarId={pl.avatar}
                            frameId={pl.avatar_frame}
                            alt={pl.full_name}
                          />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 truncate text-sm font-bold text-ink">
                              {isWin && <Crown className="h-4 w-4 text-amber-500" />}
                              {pl.full_name}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              Elo {pl.elo_rating}
                              {duel.status === 'finished' && pl.elo_delta !== 0
                                ? ` (${pl.elo_delta > 0 ? '+' : ''}${pl.elo_delta})`
                                : ''}
                            </p>
                          </div>
                        </Link>
                        <div className="text-right font-mono">
                          <p className="text-base font-extrabold text-accent-600">{pl.score} đ</p>
                          <p className="text-[10px] text-ink-muted">
                            {pl.answered_indices.length}/{duel.total_questions} câu
                          </p>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            slotIdx === 0 ? 'bg-accent-600' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Finished Summary */}
            {duel.status === 'finished' ? (
              <section className="card space-y-4 p-6 text-center">
                <Trophy className="mx-auto h-12 w-12 text-amber-500" />
                <h2 className="text-xl font-extrabold text-ink">
                  {duel.is_draw
                    ? 'Hòa nhau kịch tính!'
                    : duel.winner_id === user?.id
                    ? 'Chúc mừng! Bạn đã chiến thắng!'
                    : 'Trận đấu đã khép lại!'}
                </h2>
                {me && (
                  <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1.5 text-amber-700 dark:text-amber-300">
                      <Coins className="h-4 w-4" /> +{me.reward_mlc} MLC
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-600/15 px-3 py-1.5 text-accent-600">
                      Elo {me.elo_delta >= 0 ? `+${me.elo_delta}` : me.elo_delta}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-emerald-700 dark:text-emerald-300">
                      Đúng {me.correct_count}/{duel.total_questions} câu
                    </span>
                  </div>
                )}
                <div className="flex justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleCreateDuel()}
                    className="btn-accent min-h-[42px] px-5 text-xs font-bold"
                  >
                    <Swords className="h-4 w-4" /> Tái đấu trận mới
                  </button>
                  <Link to="/duel" className="btn-secondary min-h-[42px] px-5 text-xs">
                    Về sảnh đấu trường
                  </Link>
                </div>
              </section>
            ) : duel.status === 'waiting' ? (
              <section className="card space-y-3 p-8 text-center">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-accent-600" />
                <h2 className="text-base font-bold text-ink">
                  Đang chờ đối thủ vào phòng ({duel.room_code})
                </h2>
                <p className="text-xs text-ink-muted">
                  Chia sẻ mã phòng <strong>{duel.room_code}</strong> hoặc gửi lời mời qua phòng Chat để bắt đầu ngay!
                </p>
              </section>
            ) : me && me.finished ? (
              <section className="card space-y-2 p-8 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
                <h2 className="text-base font-bold text-ink">
                  Bạn đã hoàn thành {duel.total_questions} câu ({me.score} điểm)!
                </h2>
                <p className="text-xs text-ink-muted">
                  Đang chờ đối thủ hoàn tất câu cuối cùng để tổng kết thưởng MLC & Elo...
                </p>
              </section>
            ) : isParticipant && currentQ ? (
              <section className="card space-y-4 p-5 sm:p-6">
                <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
                  <span>
                    Câu {currentQIdx + 1} / {duel.total_questions}
                  </span>
                  {currentQ.subject && <span>{currentQ.subject}</span>}
                </div>
                <div className="text-base font-semibold leading-relaxed text-ink">
                  <MathText text={currentQ.content} block />
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {currentQ.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={submittingAns}
                      onClick={() => void handleAnswer(idx)}
                      className="flex min-h-[52px] items-center gap-3 rounded-xl border border-line bg-surface p-3.5 text-left text-sm text-ink transition-colors hover:border-accent-500 hover:bg-accent-50/40 dark:hover:bg-accent-950/30"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-muted font-mono text-xs font-bold text-ink">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <MathText text={opt} />
                      </span>
                    </button>
                  ))}
                </div>
                {lastFeedback && lastFeedback.qIdx === currentQ.index && (
                  <p
                    className={`flex items-center gap-1.5 text-xs font-bold ${
                      lastFeedback.correct ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {lastFeedback.correct ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> Chính xác! +100 điểm
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" /> Chưa chính xác — sang câu tiếp theo!
                      </>
                    )}
                  </p>
                )}
              </section>
            ) : null}
          </>
        )}
      </div>
    </Layout>
  );
}

export default DuelArenaPage;
