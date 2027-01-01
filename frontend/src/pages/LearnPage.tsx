import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  BookOpenCheck,
  Camera,
  CheckCircle2,
  Clock,
  FileUp,
  FlaskConical,
  Layers,
  Lightbulb,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { LearnSectionTabs } from '@/components/LearnSectionTabs';
import { AiRoadmapBuilderCard } from '@/components/learning/AiRoadmapBuilderCard';
import { LearningHubView } from '@/components/learning/LearningHubView';
import { WorkedExampleStepper } from '@/components/learning/WorkedExampleStepper';
import {
  getSavedLessonMistakes,
  removeSavedLessonMistake,
  type LessonCheckpointMistake,
} from '@/components/learning/InteractiveCheckpointDeck';
import { MathText } from '@/components/MathText';
import { MarkdownRichBlock } from '@/components/MarkdownRichBlock';
import { EmptyState } from '@/components/EmptyState';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  api,
  getAuthToken,
  getMistakesV2,
  getSocraticHint,
  photoToStudy,
  saveManualMistake,
} from '@/lib/api';
import {
  getCurriculumProgress,
  type CurriculumLessonProgressRecord,
} from '@/lib/apiV7Learning';
import {
  deleteLocalLearningPath,
  getLocalLearningPaths,
  saveLocalLearningPath,
} from '@/lib/indexedDb';
import { compressText } from '@/lib/wasm';
import { getWasmSync } from '@/lib/wasmRuntime';
import { difficultyLabel, formatDateTime, formatDurationSeconds, optionLetter } from '@/lib/format';
import {
  ALL_CURRICULUM_LESSONS,
  CURRICULUM_SUBJECTS,
  getLessonById,
  normalizeVietnameseText,
} from '@/curriculum';
import type {
  CurriculumGrade,
  CurriculumSubjectId,
  LearnWorkspaceMode,
} from '@/curriculum/types';
import type {
  DiagnosticQuestion,
  LearningPath,
  LibraryMatchItem,
  LibraryMatchResponse,
  PhotoToStudyResponse,
} from '@/types';
import type { MistakeNotebookEntry } from '@/types/v2';

const QUICK_TOPICS = [
  'Định luật Ôm & mạch điện song song',
  'Chuyển động ném xiên',
  'Hàm số bậc hai Parabol',
  'Tốc độ phản ứng hóa học',
];

const LEVELS = [
  { value: 'lost_root', label: 'Mất gốc', desc: 'Cần xây lại từ khái niệm cơ bản nhất' },
  { value: 'basic', label: 'Biết cơ bản', desc: 'Nhớ định nghĩa nhưng hay sai khi giải bài' },
  { value: 'intermediate', label: 'Khá', desc: 'Làm được bài chuẩn, cần hiểu sâu bản chất' },
  { value: 'advanced', label: 'Muốn nâng cao', desc: 'Chinh phục câu vận dụng cao & sáng tạo' },
];

const GOALS = [
  { value: 'understand', label: 'Hiểu bản chất', desc: 'Tập trung trực quan hóa & mô phỏng' },
  { value: 'classroom', label: 'Làm bài tập trên lớp', desc: 'Luyện kỹ năng giải nhanh, chắc công thức' },
  { value: 'exam_top', label: 'Ôn thi 9–10', desc: 'Phát hiện bẫy trắc nghiệm & lỗi sai tinh vi' },
];

const PHOTO_SUBJECTS = [
  'Toán học',
  'Vật lí',
  'Hóa học',
  'Sinh học',
  'Công nghệ',
  'Tin học',
  'Tiếng Anh',
];

type Stage = 'input' | 'onboarding' | 'diagnostic';
type GradeFilterValue = 'all' | 'THCS' | 'THPT' | `${CurriculumGrade}`;

function resolveWorkspaceMode(params: URLSearchParams): LearnWorkspaceMode {
  const tab = params.get('tab');
  const mode = params.get('mode');
  if (tab === 'examples') return 'examples';
  if (tab === 'practice' || tab === 'adaptive' || mode === 'adaptive') return 'practice';
  if (tab === 'mistakes') return 'mistakes';
  return 'theory';
}

export function LearnPage() {
  const { isAuthenticated, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeMode = resolveWorkspaceMode(searchParams);

  // Preserve deep-links like `/learn?lesson=<id>` cleanly
  useEffect(() => {
    const lessonParam = searchParams.get('lesson')?.trim();
    if (!lessonParam) return;
    const targetMode = searchParams.get('mode');
    const targetSection = searchParams.get('section');
    const nextQuery = new URLSearchParams();
    if (
      targetMode === 'theory' ||
      targetMode === 'examples' ||
      targetMode === 'practice' ||
      targetMode === 'mistakes'
    ) {
      nextQuery.set('mode', targetMode);
    }
    if (targetSection) {
      nextQuery.set('section', targetSection);
    }
    const qs = nextQuery.toString();
    navigate(`/learn/lesson/${encodeURIComponent(lessonParam)}${qs ? `?${qs}` : ''}`, {
      replace: true,
    });
  }, [searchParams, navigate]);

  const handleSwitchMode = useCallback(
    (nextMode: LearnWorkspaceMode) => {
      if (nextMode === 'theory') {
        setSearchParams({});
      } else {
        setSearchParams({ tab: nextMode });
      }
    },
    [setSearchParams]
  );

  // ==================== ADAPTIVE DIAGNOSTIC STATE ====================
  const [stage, setStage] = useState<Stage>('input');
  const [topic, setTopic] = useState('');
  const [extractedText, setExtractedText] = useState('');
  const [sourceFilename, setSourceFilename] = useState<string | null>(null);
  const [compressInfo, setCompressInfo] = useState<{ saved: number; bytes: number } | null>(null);
  const [extracting, setExtracting] = useState(false);

  const [level, setLevel] = useState('basic');
  const [levelNote, setLevelNote] = useState('');
  const [goal, setGoal] = useState('understand');
  const [goalNote, setGoalNote] = useState('');
  const [anonymousShare, setAnonymousShare] = useState(false);
  const [startingDiagnostic, setStartingDiagnostic] = useState(false);
  const [cacheHint, setCacheHint] = useState<{ cached: boolean; tier?: string } | null>(null);
  const [streamExpected, setStreamExpected] = useState(8);
  const [streamingMore, setStreamingMore] = useState(false);
  const [streamSource, setStreamSource] = useState('');
  const streamAbortRef = useRef<AbortController | null>(null);

  // ==================== PHOTO-TO-STUDY STATE (MODE 2) ====================
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoSubject, setPhotoSubject] = useState('Toán học');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoResult, setPhotoResult] = useState<PhotoToStudyResponse | null>(null);
  const [savingPhotoNote, setSavingPhotoNote] = useState(false);

  // ==================== MODE 2: WORKED EXAMPLES BROWSER STATE ====================
  const [exSearch, setExSearch] = useState('');
  const [exGrade, setExGrade] = useState<GradeFilterValue>('all');
  const [exSubject, setExSubject] = useState<'all' | CurriculumSubjectId>('all');
  const [exLevel, setExLevel] = useState<'all' | 'co_ban' | 'van_dung'>('all');
  const [exLimit, setExLimit] = useState(6);

  // ==================== MODE 3: SPACED FLASHCARDS DECK STATE ====================
  const [fcSubject, setFcSubject] = useState<'all' | CurriculumSubjectId>('all');
  const [fcGrade, setFcGrade] = useState<GradeFilterValue>('all');
  const [fcIndex, setFcIndex] = useState(0);
  const [fcFlipped, setFcFlipped] = useState(false);
  const [fcRemembered, setFcRemembered] = useState<string[]>([]);
  const [fcReview, setFcReview] = useState<string[]>([]);

  // ==================== MODE 4: UNIFIED MISTAKES & FOCUS STATE ====================
  const [examMistakes, setExamMistakes] = useState<MistakeNotebookEntry[]>([]);
  const [examMistakeSummary, setExamMistakeSummary] = useState<{
    total: number;
    dueToday: number;
    mastered: number;
  }>({ total: 0, dueToday: 0, mastered: 0 });
  const [loadingMistakes, setLoadingMistakes] = useState(false);
  const [lessonMistakes, setLessonMistakes] = useState<LessonCheckpointMistake[]>([]);
  const [curriculumProgress, setCurriculumProgress] = useState<
    Record<string, CurriculumLessonProgressRecord>
  >({});

  // Socratic Hint during diagnostic practice
  const [hintMap, setHintMap] = useState<
    Record<string, { hints: string[]; step: number; hasNext: boolean }>
  >({});
  const [hintLoadingId, setHintLoadingId] = useState<string | null>(null);

  useEffect(() => {
    if (stage !== 'onboarding' || !topic.trim()) {
      setCacheHint(null);
      return;
    }
    const levelObj = LEVELS.find((l) => l.value === level);
    const goalObj = GOALS.find((g) => g.value === goal);
    let active = true;
    const t = window.setTimeout(() => {
      api
        .post<{ cached: boolean; tier?: string }>('/api/learning/warmup', {
          topic: topic.trim(),
          self_level: levelObj?.label || level,
          goal: goalObj?.label || goal,
        })
        .then((res) => {
          if (active) setCacheHint(res);
        })
        .catch(() => {
          if (active) setCacheHint(null);
        });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [stage, topic, level, goal]);

  useEffect(() => () => streamAbortRef.current?.abort(), []);

  // Diagnostic state
  const [activePath, setActivePath] = useState<LearningPath | null>(null);
  const [questions, setQuestions] = useState<DiagnosticQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [timingsMs, setTimingsMs] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [submittingDiag, setSubmittingDiag] = useState(false);
  const [relatedLabs, setRelatedLabs] = useState<LibraryMatchItem[]>([]);
  const questionStartRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef(false);
  const relatedLabReqRef = useRef(0);

  useEffect(() => {
    return () => {
      relatedLabReqRef.current += 1;
    };
  }, []);

  // Saved paths
  const [savedPaths, setSavedPaths] = useState<LearningPath[]>([]);
  const [loadingPaths, setLoadingPaths] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<LearningPath | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadPaths = useCallback(async () => {
    setLoadingPaths(true);
    try {
      const local = await getLocalLearningPaths();
      let remote: LearningPath[] = [];
      if (isAuthenticated) {
        try {
          const res = await api.get<LearningPath[] | { paths?: LearningPath[] }>(
            '/api/learning/paths'
          );
          remote = Array.isArray(res) ? res : res?.paths || [];
        } catch {
          // Offline fallback cleanly
        }
      }
      const merged = JSON.parse(
        getWasmSync().learn_path_op_json('merge_paths', JSON.stringify({ local, remote }))
      ) as LearningPath[];
      setSavedPaths(merged);
    } finally {
      setLoadingPaths(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (activeMode === 'practice') {
      void loadPaths();
    }
  }, [activeMode, loadPaths]);

  // Load Mode 4 data (Mistakes from exams + lesson checkpoints + lesson progress)
  useEffect(() => {
    if (activeMode !== 'mistakes') return;
    let alive = true;
    setLessonMistakes(getSavedLessonMistakes());
    getCurriculumProgress()
      .then((res) => {
        if (alive) setCurriculumProgress(res.items || {});
      })
      .catch(() => {
        // Non-blocking fallback
      });

    if (isAuthenticated) {
      setLoadingMistakes(true);
      getMistakesV2({ limit: 8 })
        .then((res) => {
          if (!alive) return;
          setExamMistakes(res.items || []);
          setExamMistakeSummary({
            total: res.total || 0,
            dueToday: res.due_today || 0,
            mastered: res.mastered_count || 0,
          });
        })
        .catch(() => {
          if (alive) setExamMistakes([]);
        })
        .finally(() => {
          if (alive) setLoadingMistakes(false);
        });
    } else {
      setExamMistakes([]);
      setExamMistakeSummary({ total: 0, dueToday: 0, mastered: 0 });
    }
    return () => {
      alive = false;
    };
  }, [activeMode, isAuthenticated]);

  // Filtered Worked Examples for Mode 2
  const filteredExamples = useMemo(() => {
    const normQ = normalizeVietnameseText(exSearch);
    const tokens = normQ ? normQ.split(' ') : [];
    const results: Array<{
      lessonId: string;
      lessonTitle: string;
      subjectLabel: string;
      grade: number;
      chapter: string;
      example: (typeof ALL_CURRICULUM_LESSONS)[number]['workedExamples'][number];
    }> = [];

    for (const l of ALL_CURRICULUM_LESSONS) {
      if (exSubject !== 'all' && l.subject !== exSubject) continue;
      if (exGrade === 'THCS' && l.educationLevel !== 'THCS') continue;
      if (exGrade === 'THPT' && l.educationLevel !== 'THPT') continue;
      if (
        exGrade !== 'all' &&
        exGrade !== 'THCS' &&
        exGrade !== 'THPT' &&
        l.grade !== Number(exGrade)
      ) {
        continue;
      }

      for (const ex of l.workedExamples) {
        if (exLevel !== 'all' && ex.level !== exLevel) continue;
        if (tokens.length > 0) {
          const hay = normalizeVietnameseText(
            `${l.title} ${l.chapter} ${l.subjectLabel} lop ${l.grade} ${ex.title} ${ex.problem}`
          );
          if (!tokens.every((t) => hay.includes(t))) continue;
        }
        results.push({
          lessonId: l.id,
          lessonTitle: l.title,
          subjectLabel: l.subjectLabel,
          grade: l.grade,
          chapter: l.chapter,
          example: ex,
        });
      }
    }
    return results;
  }, [exSearch, exGrade, exSubject, exLevel]);

  // Filtered Spaced Repetition Flashcards deck for Mode 3
  const flashcardDeck = useMemo(() => {
    const cards: Array<{
      key: string;
      lessonId: string;
      lessonTitle: string;
      subjectLabel: string;
      grade: number;
      front: string;
      back: string;
      tag?: string;
    }> = [];

    for (const l of ALL_CURRICULUM_LESSONS) {
      if (fcSubject !== 'all' && l.subject !== fcSubject) continue;
      if (fcGrade === 'THCS' && l.educationLevel !== 'THCS') continue;
      if (fcGrade === 'THPT' && l.educationLevel !== 'THPT') continue;
      if (
        fcGrade !== 'all' &&
        fcGrade !== 'THCS' &&
        fcGrade !== 'THPT' &&
        l.grade !== Number(fcGrade)
      ) {
        continue;
      }
      for (const c of l.flashcards) {
        cards.push({
          key: `${l.id}::${c.id}`,
          lessonId: l.id,
          lessonTitle: l.title,
          subjectLabel: l.subjectLabel,
          grade: l.grade,
          front: c.front,
          back: c.back,
          tag: c.tag,
        });
      }
    }
    return cards;
  }, [fcSubject, fcGrade]);

  const activeFlashcard =
    flashcardDeck.length > 0 ? flashcardDeck[fcIndex % flashcardDeck.length] : null;

  // Lessons needing focus/review for Mode 4
  const lessonsToReview = useMemo(() => {
    return Object.values(curriculumProgress)
      .filter(
        (rec) =>
          rec.status === 'in_progress' ||
          (typeof rec.checkpoint_score_pct === 'number' && rec.checkpoint_score_pct < 80) ||
          Boolean(rec.note?.trim())
      )
      .sort((a, b) => Date.parse(b.updated_at || '') - Date.parse(a.updated_at || ''))
      .map((rec) => ({ rec, lesson: getLessonById(rec.lesson_id) }))
      .filter(
        (item): item is { rec: CurriculumLessonProgressRecord; lesson: NonNullable<ReturnType<typeof getLessonById>> } =>
          Boolean(item.lesson)
      );
  }, [curriculumProgress]);

  const recordElapsedForCurrent = useCallback(() => {
    const q = questions[currentIdx];
    if (!q) return timingsMs;
    const elapsed = Math.max(0, Math.round(Date.now() - questionStartRef.current));
    questionStartRef.current = Date.now();
    const updated = { ...timingsMs, [q.id]: (timingsMs[q.id] || 0) + elapsed };
    setTimingsMs(updated);
    return updated;
  }, [questions, currentIdx, timingsMs]);

  const handleSubmitDiagnostic = useCallback(
    async (auto = false) => {
      if (!activePath || submittingDiag) return;
      const finalTimings = recordElapsedForCurrent();
      const reqToken = ++relatedLabReqRef.current;
      setSubmittingDiag(true);
      setRelatedLabs([]);
      api
        .get<LibraryMatchResponse>(
          `/api/library/match?q=${encodeURIComponent(activePath.topic)}&asset_type=INTERACTIVE_LAB&limit=3`,
          { skipAuth: true }
        )
        .then((res) => {
          if (relatedLabReqRef.current !== reqToken) return;
          const filtered = Array.isArray(res?.matches)
            ? res.matches.filter((m) => m.score >= 50)
            : [];
          if (filtered.length > 0) setRelatedLabs(filtered);
        })
        .catch((err) => {
          console.warn('Related lab suggestions skipped:', err);
        });

      try {
        const payload = {
          anonymous_author: anonymousShare,
          answers: questions.map((q) => ({
            question_id: q.id,
            selected_index: answers[q.id] ?? null,
            time_ms: finalTimings[q.id] || 0,
          })),
          timings_ms: finalTimings,
        };
        const updated = await api.post<LearningPath>(
          `/api/learning/diagnostic/${activePath.id}/submit`,
          payload
        );
        await saveLocalLearningPath(updated);
        toast.success(
          auto
            ? 'Hết 05:00 — Đã tự động nộp bài chẩn đoán và dựng báo cáo 4 lớp!'
            : 'Đã hoàn tất phân tích 4 lớp và tạo lộ trình học cá nhân hóa!'
        );
        navigate(`/learn/${updated.id}`, {
          state: { autoStream: true, anonymousAuthor: anonymousShare },
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Không thể nộp bài chẩn đoán');
      } finally {
        relatedLabReqRef.current += 1;
        setSubmittingDiag(false);
      }
    },
    [
      activePath,
      submittingDiag,
      recordElapsedForCurrent,
      questions,
      answers,
      toast,
      navigate,
      anonymousShare,
    ]
  );

  useEffect(() => {
    if (stage !== 'diagnostic') return;
    questionStartRef.current = Date.now();
    autoSubmittedRef.current = false;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleSubmitDiagnostic(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [stage, handleSubmitDiagnostic]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setSourceFilename(file.name);
    try {
      let textContent = '';
      if (file.type === 'text/plain' || file.name.toLowerCase().endsWith('.txt')) {
        textContent = await file.text();
      } else {
        const fd = new FormData();
        fd.append('file', file);
        const res = await api.post<{ text?: string; extracted_text?: string; summary?: string }>(
          '/api/learning/extract-document',
          fd
        );
        textContent = res.text || res.extracted_text || res.summary || '';
      }

      if (textContent) {
        const compressed = await compressText(textContent);
        setExtractedText(compressed.compressed);
        setCompressInfo({ saved: compressed.saved_percent, bytes: compressed.compressed_bytes });
        if (!topic.trim()) {
          setTopic(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
        }
        toast.success(`Đã trích xuất tài liệu "${file.name}"`);
      } else {
        toast.warning('Không đọc được văn bản từ tệp. Bạn có thể nhập chủ đề trực tiếp.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi trích xuất tài liệu');
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isAuthenticated) {
      if (photoInputRef.current) photoInputRef.current.value = '';
      toast.info('Vui lòng đăng nhập tài khoản để giải bài tập từ ảnh.');
      navigate('/login', { state: { from: '/learn?tab=examples' } });
      return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setPhotoResult(null);
    setPhotoLoading(true);
    try {
      const res = await photoToStudy(file, photoSubject, user?.grade_level || undefined);
      setPhotoResult(res);
      toast.success('Đã nhận diện đề bài và lập lời giải từng bước!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể phân tích ảnh bài tập lúc này.');
    } finally {
      setPhotoLoading(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleSavePhotoToMistakes = async () => {
    if (!photoResult) return;
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập tài khoản để lưu bài tập vào Sổ tay lỗi sai.');
      navigate('/login', { state: { from: '/learn?tab=examples' } });
      return;
    }
    setSavingPhotoNote(true);
    try {
      const snap = photoResult.suggested_mistake_snapshot;
      const photoResExtended = photoResult as PhotoToStudyResponse & { image_url?: string | null };
      if (isAuthenticated) {
        await saveManualMistake({
          subject: photoSubject,
          topic: (photoResult.key_concepts && photoResult.key_concepts[0]) || photoSubject,
          topic_tag: (photoResult.key_concepts || []).slice(0, 3).join(', '),
          question_content:
            snap?.content || photoResult.extracted_latex || `Bài tập từ ảnh (${photoSubject})`,
          question_image_url: snap?.image_url || photoResExtended.image_url || null,
          correct_answer_display:
            snap?.sample_answer ||
            (Array.isArray(snap?.accepted_answers) && snap.accepted_answers.length > 0
              ? snap.accepted_answers.join(' / ')
              : 'Xem lời giải chi tiết từng bước'),
          explanation_snapshot: photoResult.explanation_markdown || snap?.explanation || '',
          question_snapshot: snap || undefined,
        });
        if (snap?.content && !topic.trim()) {
          setTopic(`${photoSubject}: ${snap.content.slice(0, 60)}`);
        }
      }
      const localPath: LearningPath = {
        id: `photo_${Date.now()}`,
        topic: `Ôn tập từ ảnh (${photoSubject})`,
        subject: photoSubject,
        self_level: 'Tự ôn tập',
        goal: 'Hiểu bản chất',
        status: 'active',
        diagnostic_questions: [],
        diagnostic_report: null,
        modules: [
          {
            id: `mod_photo_${Date.now()}`,
            title: 'Lời giải chi tiết & Khái niệm trọng tâm',
            summary: (photoResult.key_concepts || []).join(' • '),
            content_markdown: `### Đề bài đã nhận diện\n${photoResult.extracted_latex}\n\n### Hướng dẫn giải từng bước\n${photoResult.explanation_markdown}`,
            mini_check: [],
            status: 'unlocked',
          },
        ],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        is_local_only: true,
      };
      await saveLocalLearningPath(localPath);
      await loadPaths();
      toast.success('Đã lưu bài tập vào Sổ tay lỗi sai của bạn!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu vào Sổ tay ôn tập');
    } finally {
      setSavingPhotoNote(false);
    }
  };

  const handleRequestSocraticHint = async (q: DiagnosticQuestion) => {
    const existing = hintMap[q.id];
    const nextStep = Math.min(3, (existing?.step || 0) + 1) as 1 | 2 | 3;
    setHintLoadingId(q.id);
    try {
      const res = await getSocraticHint({
        question_content: q.content,
        options: q.options,
        subject: activePath?.subject || activePath?.topic,
        grade_level: user?.grade_level,
        hint_step: nextStep,
      });
      setHintMap((prev) => ({
        ...prev,
        [q.id]: {
          hints: [...(prev[q.id]?.hints || []), res.hint],
          step: res.step,
          hasNext: res.has_next_step,
        },
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể tạo gợi ý lúc này.');
    } finally {
      setHintLoadingId(null);
    }
  };

  const handleStartOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() && !extractedText.trim()) {
      toast.warning('Hãy nhập chủ đề muốn học hoặc tải lên tài liệu học tập.');
      return;
    }
    setStage('onboarding');
  };

  const handleGenerateDiagnostic = async (skipCache = false) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập tài khoản để bắt đầu chẩn đoán và lưu lộ trình học tập.');
      navigate('/login', { state: { from: '/learn?tab=practice' } });
      return;
    }
    streamAbortRef.current?.abort();
    const ctrl = new AbortController();
    streamAbortRef.current = ctrl;

    setStartingDiagnostic(true);
    setStreamingMore(true);
    setStreamExpected(8);
    setStreamSource('');
    setHintMap({});

    const levelObj = LEVELS.find((l) => l.value === level);
    const goalObj = GOALS.find((g) => g.value === goal);
    const resolvedTopic = topic.trim() || sourceFilename || 'Chủ đề học tập';
    const selfLevelStr = `${levelObj?.label || level}${levelNote.trim() ? ` — ${levelNote.trim()}` : ''}`;
    const goalStr = `${goalObj?.label || goal}${goalNote.trim() ? ` — ${goalNote.trim()}` : ''}`;

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const tok = getAuthToken();
      if (tok) headers.Authorization = `Bearer ${tok}`;

      const resp = await fetch('/api/learning/onboarding-diagnostic/stream', {
        method: 'POST',
        headers,
        signal: ctrl.signal,
        body: JSON.stringify({
          topic: resolvedTopic,
          document_text: extractedText.slice(0, 6000),
          self_level: selfLevelStr,
          goal: goalStr,
          anonymous_author: anonymousShare,
          skip_cache: skipCache,
        }),
      });
      if (!resp.ok || !resp.body) {
        throw new Error('Không thể khởi tạo bài chẩn đoán lúc này. Vui lòng thử lại sau.');
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let enteredDiag = false;
      let pathId = '';
      const accQs: DiagnosticQuestion[] = [];

      const flushFrame = (rawFrame: string) => {
        let evName = 'message';
        let dataLine = '';
        for (const ln of rawFrame.split('\n')) {
          if (ln.startsWith('event:')) evName = ln.slice(6).trim();
          else if (ln.startsWith('data:')) dataLine += ln.slice(5).trim();
        }
        if (!dataLine) return;
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(dataLine);
        } catch {
          return;
        }

        if (evName === 'meta') {
          pathId = String(payload.path_id || '');
          setStreamExpected(Number(payload.expected_total || 8));
          setStreamSource(String(payload.source || ''));
          setSecondsLeft(Number(payload.time_limit_seconds || 300));
          const initialPath: LearningPath = {
            id: pathId,
            topic: String(payload.topic || resolvedTopic),
            self_level: selfLevelStr,
            goal: goalStr,
            current_level: selfLevelStr,
            learning_goal: goalStr,
            status: 'diagnostic_ready',
            diagnostic_questions: [],
            diagnostic_report: null,
            modules: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          setActivePath(initialPath);
          setQuestions([]);
          setAnswers({});
          setTimingsMs({});
          setCurrentIdx(0);
          relatedLabReqRef.current += 1;
          setRelatedLabs([]);
        } else if (evName === 'question') {
          const q = payload.question as DiagnosticQuestion | undefined;
          if (!q) return;
          accQs.push(q);
          setQuestions([...accQs]);
          if (!enteredDiag) {
            enteredDiag = true;
            setStartingDiagnostic(false);
            setStage('diagnostic');
          }
        } else if (evName === 'complete') {
          setStreamingMore(false);
          setStartingDiagnostic(false);
          const src = String(payload.source || '');
          setStreamSource(src);
          if (pathId) {
            const finalPath: LearningPath = {
              id: pathId,
              topic: resolvedTopic,
              self_level: selfLevelStr,
              goal: goalStr,
              current_level: selfLevelStr,
              learning_goal: goalStr,
              status: 'diagnostic_ready',
              diagnostic_questions: [...accQs],
              diagnostic_report: null,
              modules: [],
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
            saveLocalLearningPath(finalPath).catch((err) => {
              console.warn('Could not persist diagnostic path locally:', err);
            });
            api.post(`/api/learning/diagnostic/${pathId}/explain-batch`).catch((err) => {
              console.warn('Background diagnostic batch explain skipped:', err);
            });
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split('\n\n');
        buf = parts.pop() || '';
        for (const frame of parts) flushFrame(frame);
      }
      if (buf.trim()) flushFrame(buf);
      setStreamingMore(false);
      if (!enteredDiag) {
        toast.error('Chưa nhận được câu hỏi chẩn đoán. Vui lòng thử lại.');
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      toast.error(err instanceof Error ? err.message : 'Không thể khởi tạo bài chẩn đoán');
      setStreamingMore(false);
    } finally {
      setStartingDiagnostic(false);
    }
  };

  const goToQuestion = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= questions.length || nextIdx === currentIdx) return;
    recordElapsedForCurrent();
    setCurrentIdx(nextIdx);
  };

  const handleSelectOption = (qId: string, optIdx: number) => {
    setAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  const handleDeletePath = async () => {
    if (!deleteTarget) return;
    try {
      await deleteLocalLearningPath(deleteTarget.id);
      if (!deleteTarget.is_local_only) {
        await api.delete(`/api/learning/paths/${deleteTarget.id}`).catch((err) => {
          console.warn('Remote learning path deletion skipped:', err);
        });
      }
      setSavedPaths((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      toast.success('Đã xóa lộ trình học');
    } finally {
      setDeleteTarget(null);
    }
  };

  const markWorkspaceFlashcard = (status: 'remembered' | 'review') => {
    if (!activeFlashcard) return;
    if (status === 'remembered') {
      setFcRemembered((prev) =>
        prev.includes(activeFlashcard.key) ? prev : [...prev, activeFlashcard.key]
      );
      setFcReview((prev) => prev.filter((k) => k !== activeFlashcard.key));
    } else {
      setFcReview((prev) =>
        prev.includes(activeFlashcard.key) ? prev : [...prev, activeFlashcard.key]
      );
      setFcRemembered((prev) => prev.filter((k) => k !== activeFlashcard.key));
    }
    setFcFlipped(false);
    setFcIndex((i) => (flashcardDeck.length > 0 ? (i + 1) % flashcardDeck.length : 0));
  };

  // ==================== STAGE: ACTIVE 5-MIN DIAGNOSTIC ====================
  if (stage === 'diagnostic' && activePath && questions[currentIdx]) {
    const q = questions[currentIdx];
    const answeredCount = Object.keys(answers).length;
    const isUrgent = secondsLeft <= 60;
    const qHint = hintMap[q.id];

    return (
      <Layout>
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="card sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-3 shadow-sm">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                Chẩn đoán 5 phút: {activePath.topic}
              </p>
              <p className="text-xs text-ink-muted">
                Đã trả lời {answeredCount}/{questions.length} câu
                {streamingMore && (
                  <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-accent-50 px-2 py-0.5 text-[10px] font-semibold text-accent-700 dark:bg-accent-950/60 dark:text-accent-300">
                    <Sparkles className="h-2.5 w-2.5 animate-pulse" /> Sẵn sàng {questions.length}/
                    {Math.max(streamExpected, questions.length)} câu...
                  </span>
                )}
                {!streamingMore &&
                  (streamSource === 'memory_cache' || streamSource === 'mongo_cache') && (
                    <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Tải tức thì từ Kho kiến thức
                    </span>
                  )}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm font-semibold tabular-nums ${
                  isUrgent
                    ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'border-line bg-surface-muted text-ink'
                }`}
              >
                <Clock className="h-4 w-4" />
                {formatDurationSeconds(secondsLeft)}
              </div>
              <button
                type="button"
                onClick={() => void handleSubmitDiagnostic(false)}
                disabled={submittingDiag}
                className="btn-accent text-xs"
              >
                {submittingDiag ? 'Đang chấm...' : 'Nộp bài'}
              </button>
            </div>
          </div>

          {submittingDiag && relatedLabs.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs dark:border-amber-900/60 dark:bg-amber-950/35">
              <p className="mb-2 font-semibold text-amber-900 dark:text-amber-200">
                Mô phỏng liên quan có sẵn — mở xem ngay trong lúc hệ thống tổng hợp lộ trình:
              </p>
              <div className="flex flex-wrap gap-2">
                {relatedLabs.map((lab) => (
                  <a
                    key={lab.id}
                    href={`/library?lab=${encodeURIComponent(lab.slug || lab.id)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-surface px-2.5 py-1 font-medium text-ink hover:bg-amber-100 dark:border-amber-800"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    <span>{lab.title}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Question Palette */}
          <div className="flex flex-wrap gap-1.5">
            {questions.map((item, idx) => {
              const answered = answers[item.id] !== undefined;
              const isCurrent = idx === currentIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToQuestion(idx)}
                  className={`h-9 w-9 rounded-lg border font-mono text-xs font-semibold transition-colors ${
                    isCurrent
                      ? 'border-accent-600 bg-accent-600 text-white'
                      : answered
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Current Question Card */}
          <div className="card p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge-neutral font-mono">
                  Câu {currentIdx + 1}/{questions.length}
                </span>
                {q.difficulty && (
                  <span className="badge-accent">{difficultyLabel(q.difficulty)}</span>
                )}
                {(q.concept_tag || q.topic_tag) && (
                  <span className="badge-neutral">{q.concept_tag || q.topic_tag}</span>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleRequestSocraticHint(q)}
                disabled={hintLoadingId === q.id || (qHint && !qHint.hasNext)}
                className="btn-secondary min-h-[34px] px-3 py-1 text-xs"
              >
                <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                {hintLoadingId === q.id
                  ? 'Đang suy luận...'
                  : qHint
                  ? qHint.hasNext
                    ? `Gợi ý bước ${qHint.step + 1}`
                    : 'Đã hiển thị đủ 3 gợi ý'
                  : 'Gợi ý từng bước'}
              </button>
            </div>

            <div className="reading-prose font-medium text-ink">
              <MathText text={q.content} block />
            </div>

            {qHint && qHint.hints.length > 0 && (
              <div className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30">
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Gợi ý tư duy từng bước (không tiết lộ đáp án):
                </p>
                {qHint.hints.map((h, hi) => (
                  <div key={hi} className="reading-prose text-sm text-ink">
                    <strong className="font-mono text-xs text-amber-700 dark:text-amber-400">
                      Bước {hi + 1}:{' '}
                    </strong>
                    <MathText text={h} />
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              {q.options.map((opt, oi) => {
                const selected = answers[q.id] === oi;
                return (
                  <button
                    key={oi}
                    type="button"
                    onClick={() => handleSelectOption(q.id, oi)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-accent-500 bg-accent-50 text-ink dark:border-accent-600 dark:bg-accent-950/40'
                        : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:bg-surface-muted/60'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-semibold ${
                        selected
                          ? 'border-accent-600 bg-accent-600 text-white'
                          : 'border-line-strong bg-surface-muted text-ink-secondary'
                      }`}
                    >
                      {optionLetter(oi)}
                    </span>
                    <MathText text={opt} className="reading-prose min-w-0 flex-1" />
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
              <button
                type="button"
                className="btn-secondary"
                disabled={currentIdx === 0}
                onClick={() => goToQuestion(currentIdx - 1)}
              >
                Câu trước
              </button>
              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => goToQuestion(currentIdx + 1)}
                >
                  Câu tiếp theo
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-accent"
                  disabled={submittingDiag}
                  onClick={() => void handleSubmitDiagnostic(false)}
                >
                  {submittingDiag ? 'Đang phân tích...' : 'Hoàn tất & Xem báo cáo 4 lớp'}
                </button>
              )}
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  // ==================== STAGE: DIAGNOSTIC ONBOARDING ====================
  if (stage === 'onboarding') {
    return (
      <Layout>
        <div className="mx-auto max-w-2xl space-y-6">
          <div>
            <button
              type="button"
              onClick={() => setStage('input')}
              className="mb-3 text-xs font-medium text-ink-muted hover:text-ink"
            >
              ← Quay lại chỉnh chủ đề
            </button>
            <h1 className="text-2xl font-bold text-ink">Thiết lập nhanh lộ trình học</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Chủ đề: <strong className="text-ink">{topic}</strong>
              {sourceFilename ? ` (tài liệu: ${sourceFilename})` : ''}
            </p>
          </div>

          <div className="card space-y-6 p-5 sm:p-6">
            <div>
              <p className="mb-3 text-sm font-semibold text-ink">1. Mức độ hiện tại của bạn?</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {LEVELS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setLevel(item.value)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      level === item.value
                        ? 'border-accent-500 bg-accent-50/70 dark:border-accent-600 dark:bg-accent-950/40'
                        : 'border-line hover:border-line-strong'
                    }`}
                  >
                    <p className="text-sm font-semibold text-ink">{item.label}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{item.desc}</p>
                  </button>
                ))}
              </div>
              <input
                className="input mt-2.5"
                value={levelNote}
                onChange={(e) => setLevelNote(e.target.value)}
                placeholder="Ghi chú thêm (tùy chọn): vd. Em hay nhầm công thức nối tiếp với song song..."
              />
            </div>

            <div className="border-t border-line pt-5">
              <p className="mb-3 text-sm font-semibold text-ink">2. Mục tiêu học tập chính?</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {GOALS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setGoal(item.value)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      goal === item.value
                        ? 'border-accent-500 bg-accent-50/70 dark:border-accent-600 dark:bg-accent-950/40'
                        : 'border-line hover:border-line-strong'
                    }`}
                  >
                    <p className="text-sm font-semibold text-ink">{item.label}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{item.desc}</p>
                  </button>
                ))}
              </div>
              <input
                className="input mt-2.5"
                value={goalNote}
                onChange={(e) => setGoalNote(e.target.value)}
                placeholder="Ghi chú mục tiêu (tùy chọn): vd. Chuẩn bị kiểm tra 15 phút ngày mai..."
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface-muted/50 px-3.5 py-2.5 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={anonymousShare}
                onChange={(e) => setAnonymousShare(e.target.checked)}
              />
              <span>Ẩn danh tác giả khi tự động chia sẻ lên Thư viện chung</span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div className="text-xs text-ink-muted">
                <p>
                  Bước kế tiếp: Bài chẩn đoán <strong>05:00</strong>, hiện ngay câu hỏi đầu tiên.
                </p>
                {cacheHint?.cached && (
                  <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    Chủ đề đã có sẵn kiến thức nền — khởi động tức thì
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {cacheHint?.cached && (
                  <button
                    type="button"
                    onClick={() => void handleGenerateDiagnostic(true)}
                    disabled={startingDiagnostic}
                    className="btn-secondary text-xs"
                  >
                    Tạo bộ câu mới
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleGenerateDiagnostic(false)}
                  disabled={startingDiagnostic}
                  className="btn-accent shrink-0"
                >
                  <Sparkles className="h-4 w-4" />
                  {startingDiagnostic ? 'Đang mở Câu 1...' : 'Bắt đầu chẩn đoán 5 phút'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  // ==================== UNIFIED 4-MODE LEARNING WORKSPACE ====================
  return (
    <Layout>
      <div className="min-w-0 space-y-6 pb-8">
        <LearnSectionTabs />

        {/* MODE 1: TẠO LỘ TRÌNH HỌC VỚI AI + CÂY KIẾN THỨC GDPT 2018 */}
        {activeMode === 'theory' && (
          <div className="min-w-0 space-y-8">
            <AiRoadmapBuilderCard />
            <LearningHubView
              onOpenAdaptive={() => handleSwitchMode('practice')}
              onSwitchMode={handleSwitchMode}
            />
          </div>
        )}

        {/* MODE 2: VÍ DỤ MẪU & TƯ DUY GIẢI NHANH */}
        {activeMode === 'examples' && (
          <div className="min-w-0 space-y-6">
            <div>
              <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                <Lightbulb className="h-6 w-6 shrink-0 text-amber-500" />
                <span>Ví dụ mẫu & Tư duy giải nhanh</span>
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                Luyện từng dạng bài chuẩn chương trình GDPT 2018 theo gợi ý từng bước, hoặc chụp ảnh bài tập khó để xem hướng giải chi tiết.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)]">
              {/* Column A: Interactive Worked Examples Library */}
              <div className="min-w-0 space-y-4">
                <div className="card grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2">
                  <div className="relative min-w-0 sm:col-span-2">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                    <input
                      type="search"
                      value={exSearch}
                      onChange={(e) => {
                        setExSearch(e.target.value);
                        setExLimit(6);
                      }}
                      placeholder="Tìm dạng bài, ví dụ mẫu, công thức..."
                      className="input min-h-[42px] w-full pl-9 text-xs"
                    />
                  </div>
                  <select
                    value={exGrade}
                    onChange={(e) => {
                      setExGrade(e.target.value as GradeFilterValue);
                      setExLimit(6);
                    }}
                    aria-label="Lọc ví dụ theo khối lớp"
                    className="input min-h-[40px] w-full text-xs"
                  >
                    <option value="all">Tất cả lớp (6–12)</option>
                    <option value="THCS">THCS (Lớp 6–9)</option>
                    <option value="6">Lớp 6</option>
                    <option value="7">Lớp 7</option>
                    <option value="8">Lớp 8</option>
                    <option value="9">Lớp 9</option>
                    <option value="THPT">THPT (Lớp 10–12)</option>
                    <option value="10">Lớp 10</option>
                    <option value="11">Lớp 11</option>
                    <option value="12">Lớp 12</option>
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={exSubject}
                      onChange={(e) => {
                        setExSubject(e.target.value as 'all' | CurriculumSubjectId);
                        setExLimit(6);
                      }}
                      aria-label="Lọc ví dụ theo môn học"
                      className="input min-h-[40px] w-full text-xs"
                    >
                      <option value="all">Mọi môn</option>
                      {CURRICULUM_SUBJECTS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={exLevel}
                      onChange={(e) => {
                        setExLevel(e.target.value as 'all' | 'co_ban' | 'van_dung');
                        setExLimit(6);
                      }}
                      aria-label="Lọc ví dụ theo mức độ"
                      className="input min-h-[40px] w-full text-xs"
                    >
                      <option value="all">Mọi mức</option>
                      <option value="co_ban">Cơ bản</option>
                      <option value="van_dung">Vận dụng</option>
                    </select>
                  </div>
                </div>

                {filteredExamples.length === 0 ? (
                  <EmptyState
                    icon={Lightbulb}
                    title="Chưa tìm thấy ví dụ phù hợp"
                    description="Hãy thử đổi bộ lọc môn học, khối lớp hoặc xóa từ khóa tìm kiếm."
                  />
                ) : (
                  <div className="space-y-4">
                    {filteredExamples.slice(0, exLimit).map((item, idx) => (
                      <div key={`${item.lessonId}_${item.example.id}`} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                          <span className="min-w-0 truncate font-semibold text-ink-secondary">
                            {item.subjectLabel} · Lớp {item.grade} · {item.lessonTitle}
                          </span>
                          <Link
                            to={`/learn/lesson/${encodeURIComponent(item.lessonId)}?mode=examples`}
                            className="shrink-0 font-semibold text-accent-600 hover:underline dark:text-accent-400"
                          >
                            Mở bài gốc →
                          </Link>
                        </div>
                        <WorkedExampleStepper example={item.example} index={idx} />
                      </div>
                    ))}

                    {filteredExamples.length > exLimit && (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => setExLimit((n) => n + 6)}
                          className="btn-secondary min-h-[44px] px-5 text-xs font-semibold"
                        >
                          Xem thêm ví dụ ({filteredExamples.length - exLimit} ví dụ còn lại)
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Column B: Photo-to-Study Step-by-Step Solver */}
              <aside className="min-w-0 space-y-4">
                <div className="card flex flex-col justify-between space-y-4 p-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600 dark:bg-accent-950/60 dark:text-accent-400">
                          <Camera className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-base font-semibold text-ink">Chụp ảnh bài tập khó</h2>
                          <p className="text-xs text-ink-muted">
                            Nhận diện công thức & hướng dẫn giải từng bước
                          </p>
                        </div>
                      </div>
                      <select
                        className="input w-auto py-1 text-xs"
                        value={photoSubject}
                        onChange={(e) => setPhotoSubject(e.target.value)}
                        aria-label="Chọn môn học cho ảnh bài tập"
                      >
                        {PHOTO_SUBJECTS.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>

                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={photoLoading}
                      className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong bg-surface-muted/40 px-4 py-6 text-center transition-colors hover:border-accent-500 hover:bg-accent-50/30"
                    >
                      <Camera className="h-6 w-6 text-accent-600" />
                      <span className="text-sm font-medium text-ink">
                        {photoLoading
                          ? 'Đang đọc đề & phân tích công thức...'
                          : 'Tải ảnh hoặc chụp trực tiếp bài tập'}
                      </span>
                      <span className="text-xs text-ink-muted">
                        Hỗ trợ PNG, JPG, WEBP — công thức Toán, Lý, Hóa viết tay hoặc in
                      </span>
                    </button>

                    {photoPreviewUrl && (
                      <img
                        src={photoPreviewUrl}
                        alt="Ảnh bài tập đã tải lên"
                        className="max-h-44 w-full rounded-xl border border-line bg-surface-muted/30 object-contain"
                      />
                    )}
                  </div>

                  {photoResult && (
                    <div className="space-y-3 border-t border-line pt-4">
                      <div className="rounded-xl border border-line bg-surface-muted/50 p-3.5">
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                          Đề bài nhận diện
                        </p>
                        <MathText
                          text={photoResult.extracted_latex}
                          block
                          className="reading-prose text-ink"
                        />
                      </div>

                      {Array.isArray(photoResult.key_concepts) &&
                        photoResult.key_concepts.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {photoResult.key_concepts.map((c, i) => (
                              <span key={i} className="badge-accent">
                                {c}
                              </span>
                            ))}
                          </div>
                        )}

                      <div className="max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-4">
                        <MarkdownRichBlock markdown={photoResult.explanation_markdown} />
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleSavePhotoToMistakes()}
                        disabled={savingPhotoNote}
                        className="btn-accent w-full text-xs"
                      >
                        <BookmarkPlus className="h-4 w-4" />
                        {savingPhotoNote ? 'Đang lưu...' : 'Lưu vào Sổ tay lỗi sai'}
                      </button>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* MODE 3: LUYỆN TẬP THÍCH ỨNG & GHI NHỚ */}
        {activeMode === 'practice' && (
          <div className="min-w-0 space-y-7">
            <div>
              <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                <Layers className="h-6 w-6 shrink-0 text-accent-600" />
                <span>Luyện tập thích ứng & Ghi nhớ</span>
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                Ôn nhanh Thẻ ghi nhớ chủ động theo môn/lớp hoặc làm bài chẩn đoán 5 phút để tự động lập lộ trình bổ sung kiến thức hổng.
              </p>
            </div>

            {/* Section A: Spaced Repetition Flashcards Deck */}
            <section className="card space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
                    <Sparkles className="h-4 w-4 text-accent-600" />
                    Ôn nhanh Thẻ Ghi Nhớ Chủ Động
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Lật thẻ để tự kiểm tra công thức, khái niệm và bẫy đề thi trước khi vào phòng kiểm tra.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={fcGrade}
                    onChange={(e) => {
                      setFcGrade(e.target.value as GradeFilterValue);
                      setFcIndex(0);
                      setFcFlipped(false);
                    }}
                    aria-label="Lọc thẻ ghi nhớ theo lớp"
                    className="input min-h-[38px] w-auto text-xs"
                  >
                    <option value="all">Mọi lớp (6–12)</option>
                    <option value="THCS">THCS (6–9)</option>
                    <option value="6">Lớp 6</option>
                    <option value="7">Lớp 7</option>
                    <option value="8">Lớp 8</option>
                    <option value="9">Lớp 9</option>
                    <option value="THPT">THPT (10–12)</option>
                    <option value="10">Lớp 10</option>
                    <option value="11">Lớp 11</option>
                    <option value="12">Lớp 12</option>
                  </select>
                  <select
                    value={fcSubject}
                    onChange={(e) => {
                      setFcSubject(e.target.value as 'all' | CurriculumSubjectId);
                      setFcIndex(0);
                      setFcFlipped(false);
                    }}
                    aria-label="Lọc thẻ ghi nhớ theo môn"
                    className="input min-h-[38px] w-auto text-xs"
                  >
                    <option value="all">Tất cả 8 môn</option>
                    {CURRICULUM_SUBJECTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activeFlashcard ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                    <span>
                      Thẻ{' '}
                      <strong className="font-mono text-ink">
                        {(fcIndex % flashcardDeck.length) + 1}/{flashcardDeck.length}
                      </strong>{' '}
                      · {activeFlashcard.subjectLabel} · Lớp {activeFlashcard.grade}
                    </span>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                        Đã nhớ: {fcRemembered.length}
                      </span>
                      <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-800 dark:text-amber-300">
                        Ôn lại: {fcReview.length}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFcFlipped((v) => !v)}
                    className="flex min-h-[168px] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-accent-500/40 bg-gradient-to-br from-accent-500/5 to-transparent p-5 text-center transition-colors hover:border-accent-500"
                  >
                    <span className="mb-2 rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                      {fcFlipped
                        ? 'Mặt sau · Giải thích & Bản chất'
                        : activeFlashcard.tag || activeFlashcard.lessonTitle}
                    </span>
                    <div className="max-w-xl overflow-x-auto text-base font-semibold leading-relaxed text-ink">
                      <MathText
                        text={fcFlipped ? activeFlashcard.back : activeFlashcard.front}
                        block
                      />
                    </div>
                    <span className="mt-3 text-[11px] text-accent-600">
                      {fcFlipped ? 'Nhấn để xem lại câu hỏi' : 'Nhấn vào thẻ để lật đáp án'}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => markWorkspaceFlashcard('review')}
                        className="btn-secondary min-h-[42px] px-4 text-xs font-semibold text-amber-700 dark:text-amber-300"
                      >
                        Cần ôn lại
                      </button>
                      <button
                        type="button"
                        onClick={() => markWorkspaceFlashcard('remembered')}
                        className="btn-accent min-h-[42px] px-4 text-xs font-semibold"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Đã nhớ vững
                      </button>
                    </div>
                    <Link
                      to={`/learn/lesson/${encodeURIComponent(activeFlashcard.lessonId)}?mode=practice`}
                      className="text-xs font-semibold text-accent-600 hover:underline dark:text-accent-400"
                    >
                      Làm trạm kiểm tra bài này →
                    </Link>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-ink-muted">
                  Chưa có thẻ ghi nhớ cho lựa chọn lớp/môn này. Hãy chọn “Mọi lớp” hoặc “Tất cả 8 môn”.
                </p>
              )}
            </section>

            {/* Section B: 5-Minute Adaptive Diagnostic Form */}
            <form
              onSubmit={handleStartOnboarding}
              data-tour-id="learn-diagnostic-card"
              className="card space-y-5 p-5 sm:p-6"
            >
              <div>
                <h2 className="text-base font-extrabold text-ink">
                  Chẩn đoán lỗ hổng 5 phút & Lập lộ trình cá nhân
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Nhập chủ đề đang học hoặc tải tài liệu trên lớp để hệ thống kiểm tra nhanh và tạo bài ôn đúng chỗ yếu.
                </p>
              </div>

              <div>
                <label className="label" htmlFor="topic-input">
                  Bạn muốn kiểm tra và ôn chắc chủ đề nào?
                </label>
                <input
                  id="topic-input"
                  className="input py-2.5 text-base"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Ví dụ: Định luật Ôm và đoạn mạch mắc song song..."
                />
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {QUICK_TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTopic(t)}
                      className="rounded-full border border-line bg-surface-muted/60 px-3 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-accent-400 hover:bg-accent-50 hover:text-accent-700 dark:hover:bg-accent-950/40 dark:hover:text-accent-300"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-line pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-ink">
                      Hoặc tải tài liệu bài học (PDF, DOCX, TXT, Ảnh)
                    </p>
                    <p className="text-xs text-ink-muted">
                      Bám sát đúng đề cương bài học của bạn để tạo câu hỏi kiểm tra.
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={extracting}
                    className="btn-secondary text-xs"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {extracting ? 'Đang trích xuất...' : 'Chọn tài liệu'}
                  </button>
                </div>

                {sourceFilename && (
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                    <span className="flex items-center gap-2 truncate">
                      <FileUp className="h-3.5 w-3.5 shrink-0" />
                      <strong className="truncate">{sourceFilename}</strong>
                      {compressInfo && (
                        <span className="opacity-80">(tối ưu {compressInfo.saved}%)</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSourceFilename(null);
                        setExtractedText('');
                        setCompressInfo(null);
                      }}
                      className="ml-2 font-medium underline"
                    >
                      Gỡ bỏ
                    </button>
                  </div>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={anonymousShare}
                  onChange={(e) => setAnonymousShare(e.target.checked)}
                />
                Ẩn danh tác giả khi tự động chia sẻ lên Thư viện chung
              </label>

              <div className="flex justify-end">
                <button type="submit" className="btn-accent px-5">
                  Tiếp tục thiết lập
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>

            {/* Section C: Saved Learning Paths */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-ink">Lộ trình cá nhân đã lưu</h2>
                <span className="text-xs text-ink-muted">{savedPaths.length} lộ trình</span>
              </div>

              {loadingPaths ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[1, 2].map((i) => (
                    <div key={i} className="card h-28 animate-pulse bg-surface-muted" />
                  ))}
                </div>
              ) : savedPaths.length === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title="Chưa có lộ trình cá nhân nào"
                  description="Nhập một chủ đề phía trên để làm bài chẩn đoán 5 phút và nhận lộ trình ôn tập đầu tiên."
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {savedPaths.map((p) => {
                    const totalMod = p.modules?.length || 0;
                    const doneMod =
                      p.modules?.filter((m) => m.completed || m.status === 'completed').length || 0;
                    const pct =
                      totalMod > 0
                        ? Math.round((doneMod / totalMod) * 100)
                        : p.progress_percent || 0;

                    return (
                      <div key={p.id} className="card flex min-w-0 flex-col justify-between p-5">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="min-w-0 break-words text-base font-semibold text-ink">
                              {p.topic}
                            </h3>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="shrink-0 rounded p-1 text-ink-muted hover:bg-rose-50 hover:text-status-danger dark:hover:bg-rose-950/40"
                              title="Xóa lộ trình"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <span className="badge-neutral">
                              {p.self_level || p.current_level || 'Cơ bản'}
                            </span>
                            {p.status === 'completed' ? (
                              <span className="badge-success">
                                <CheckCircle2 className="h-3 w-3" /> Hoàn thành
                              </span>
                            ) : p.diagnostic_report ? (
                              <span className="badge-accent">{pct}% tiến độ</span>
                            ) : (
                              <span className="badge-warning">Sẵn sàng học</span>
                            )}
                          </div>
                        </div>

                        <div className="mt-4">
                          {totalMod > 0 && (
                            <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                              <div
                                className="h-full rounded-full bg-accent-600 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                          <div className="flex items-center justify-between text-xs text-ink-muted">
                            <span>{formatDateTime(p.updated_at || p.created_at)}</span>
                            <Link
                              to={`/learn/${p.id}`}
                              className="inline-flex items-center gap-1 font-semibold text-accent-600 hover:underline dark:text-accent-400"
                            >
                              Mở lộ trình <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* MODE 4: SỔ TAY LỖI SAI & ÔN TRỌNG TÂM */}
        {activeMode === 'mistakes' && (
          <div className="min-w-0 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                  <BookOpenCheck className="h-6 w-6 shrink-0 text-accent-600" />
                  <span>Sổ tay Lỗi sai & Ôn trọng tâm</span>
                </h1>
                <p className="mt-1 text-sm text-ink-muted">
                  Tổng hợp câu làm nhầm từ cả bài học lẫn bài thi để ôn tập có trọng tâm và không lặp lại lỗi cũ.
                </p>
              </div>
              <Link
                to="/mistakes"
                className="btn-accent min-h-[44px] px-4 text-xs font-bold shadow-sm"
              >
                Mở Sổ tay Lỗi sai đầy đủ <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Compact Real Overview Strip */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="card p-4">
                <p className="text-xs text-ink-muted">Câu thi đến hạn ôn hôm nay</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-accent-600 tabular-nums">
                  {examMistakeSummary.dueToday}
                </p>
                <p className="text-[11px] text-ink-muted">
                  Tổng {examMistakeSummary.total} câu đã lưu ({examMistakeSummary.mastered} đã vững)
                </p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-ink-muted">Câu làm nhầm từ bài học</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-rose-600 tabular-nums">
                  {lessonMistakes.length}
                </p>
                <p className="text-[11px] text-ink-muted">
                  Ghi nhận trực tiếp từ Trạm kiểm tra bài học
                </p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-ink-muted">Bài học đang ôn trọng tâm</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-amber-600 tabular-nums">
                  {lessonsToReview.length}
                </p>
                <p className="text-[11px] text-ink-muted">
                  Bài đang học dở, dưới 80% hoặc có ghi chú riêng
                </p>
              </div>
            </div>

            {/* Block 1: Exam & Practice Mistakes */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-ink">
                  Lỗi sai từ bài thi & luyện đề
                </h2>
                <Link
                  to="/mistakes"
                  className="text-xs font-semibold text-accent-600 hover:underline dark:text-accent-400"
                >
                  Ôn tập theo lịch lặp lại ngắt quãng →
                </Link>
              </div>

              {!isAuthenticated ? (
                <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-xs text-ink-secondary">
                  <span>
                    Đăng nhập tài khoản để xem và ôn toàn bộ câu làm sai được lưu tự động sau mỗi đề thi.
                  </span>
                  <Link to="/login" className="btn-secondary min-h-[38px] px-3 text-xs font-semibold">
                    Đăng nhập ngay
                  </Link>
                </div>
              ) : loadingMistakes ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[1, 2].map((i) => (
                    <div key={i} className="card h-28 animate-pulse bg-surface-muted" />
                  ))}
                </div>
              ) : examMistakes.length === 0 ? (
                <EmptyState
                  icon={BookOpenCheck}
                  title="Sổ tay bài thi đang sạch sẽ"
                  description="Khi bạn làm bài kiểm tra hoặc chụp ảnh bài tập lưu lại, các câu sai sẽ tự động xuất hiện ở đây."
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {examMistakes.map((entry) => (
                    <article
                      key={entry.id}
                      className="card flex min-w-0 flex-col justify-between gap-2.5 p-4 text-xs"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-accent-600">
                            {entry.subject}
                            {entry.topic_tag ? ` · ${entry.topic_tag}` : ''}
                          </span>
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            Sai {entry.wrong_count} lần
                          </span>
                        </div>
                        <div className="line-clamp-3 overflow-x-auto text-sm text-ink">
                          <MathText text={entry.question_snapshot?.content || entry.exam_title} />
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-line pt-2 text-[11px] text-ink-muted">
                        <span className="truncate">{entry.exam_title}</span>
                        <Link
                          to="/mistakes"
                          className="shrink-0 font-semibold text-accent-600 hover:underline dark:text-accent-400"
                        >
                          Ôn lại →
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Block 2: Lesson Checkpoint Mistakes */}
            <section className="space-y-3">
              <h2 className="text-base font-extrabold text-ink">
                Câu làm nhầm trong bài học ({lessonMistakes.length})
              </h2>
              {lessonMistakes.length === 0 ? (
                <div className="card p-4 text-xs text-ink-muted">
                  Chưa có câu làm nhầm nào từ Trạm kiểm tra bài học. Khi làm bài ở mục{' '}
                  <button
                    type="button"
                    onClick={() => handleSwitchMode('theory')}
                    className="font-semibold text-accent-600 hover:underline"
                  >
                    Lý thuyết & Tương tác
                  </button>
                  , các câu cần xem lại sẽ xuất hiện tại đây.
                </div>
              ) : (
                <div className="space-y-3">
                  {lessonMistakes.map((m) => (
                    <article
                      key={m.key}
                      className="card space-y-2 border-rose-500/35 bg-rose-500/5 p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-accent-700 dark:text-accent-300">
                          {m.subjectLabel} · Lớp {m.grade} · {m.lessonTitle}
                        </span>
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/learn/lesson/${encodeURIComponent(m.lessonId)}?mode=mistakes`}
                            className="font-semibold text-accent-600 hover:underline"
                          >
                            Mở bài học
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              removeSavedLessonMistake(m.lessonId, m.checkpointId);
                              setLessonMistakes((prev) =>
                                prev.filter((item) => item.key !== m.key)
                              );
                            }}
                            className="btn-secondary min-h-[30px] px-2.5 text-[11px]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Đã hiểu
                          </button>
                        </div>
                      </div>
                      <div className="overflow-x-auto text-sm font-semibold text-ink">
                        <MathText text={m.question} block />
                      </div>
                      <div className="rounded-xl bg-surface p-3 text-ink-secondary">
                        <p className="font-bold text-emerald-700 dark:text-emerald-300">
                          Đáp án đúng: <MathText text={m.correctSummary} />
                        </p>
                        {m.explanation && (
                          <div className="mt-1">
                            <MathText text={m.explanation} />
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Block 3: Focus Lessons & Personal Notes */}
            {lessonsToReview.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base font-extrabold text-ink">
                  Bài học cần củng cố & Ghi chú đã lưu
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {lessonsToReview.slice(0, 6).map(({ rec, lesson }) => (
                    <Link
                      key={lesson.id}
                      to={`/learn/lesson/${encodeURIComponent(lesson.id)}?mode=mistakes`}
                      className="card flex min-w-0 flex-col justify-between gap-2 p-4 transition-colors hover:border-accent-500"
                    >
                      <div className="space-y-1">
                        <p className="text-[11px] font-bold text-accent-600">
                          {lesson.subjectLabel} · Lớp {lesson.grade}
                        </p>
                        <p className="truncate text-sm font-bold text-ink">
                          <MathText text={lesson.title} />
                        </p>
                        {rec.note?.trim() && (
                          <p className="line-clamp-2 text-xs italic text-ink-muted">
                            Ghi chú: “{rec.note.trim()}”
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-between border-t border-line pt-2 text-[11px] text-ink-muted">
                        <span>
                          Tiến độ {rec.progress_pct}%
                          {typeof rec.checkpoint_score_pct === 'number'
                            ? ` · Kiểm tra ${rec.checkpoint_score_pct}%`
                            : ''}
                        </span>
                        <span className="font-semibold text-accent-600">Ôn trọng tâm →</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa lộ trình học?"
        description={`Bạn có chắc muốn xóa lộ trình "${deleteTarget?.topic || ''}"? Thao tác này không thể hoàn tác.`}
        confirmLabel="Xóa lộ trình"
        onConfirm={handleDeletePath}
        onClose={() => setDeleteTarget(null)}
      />
    </Layout>
  );
}
