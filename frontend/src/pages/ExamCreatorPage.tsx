import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Layers,
  Link2,
  Loader2,
  Lock,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  Save,
  ShieldAlert,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Wand2,
  XCircle,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { ExamQuestionEditor } from '@/components/ExamQuestionEditor';
import { SectionScoringPanel } from '@/components/SectionScoringPanel';
import { ImportPreviewModal, type UnifiedImportPreview } from '@/components/ImportPreviewModal';
import { MathText } from '@/components/MathText';
import {
  ExamSplitViewInspector,
  type SplitViewPublishPayload,
} from '@/components/exams/ExamSplitViewInspector';
import { ExamPublishSuccessModal } from '@/components/exams/ExamPublishSuccessModal';
import { ExamVariantExportModal } from '@/components/exams/ExamVariantExportModal';
import {
  DEFAULT_EXAM_BOUNTY_POOL,
  ExamBountyPoolPanel,
} from '@/components/exams/ExamBountyPoolPanel';
import { RankingConfigEditor } from '@/components/exams/RankingConfigEditor';
import {
  calculateRewardTiersEscrowTotals,
  type ExamBountyPoolV7,
} from '@/lib/apiV7TeacherAdmin';
import { LoadingSpinner } from '@/components/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { awardMetaLearnCoin, useEconomy } from '@/contexts/EconomyContext';
import {
  api,
  checkExamCode,
  downloadExamTemplate,
  exportExamPrint,
  parseExamFileV2,
  toFriendlyErrorMessage,
} from '@/lib/api';
import {
  ingestExamFiles,
  ingestRawExamText,
  type AutoBuiltExamDraft,
  type IngestProgress,
} from '@/lib/examFileIngest';
import {
  addPassageGroupToDraft,
  addSectionToDraft,
  assignQuestionToPassageGroup,
  assignQuestionToSection,
  createInitialExamDraft,
  hydrateDraftFromExam,
  mergeImportedIntoDraft,
  syncLegacyPassages,
  updateDraftConfig,
  type ExamDraftConfig,
  type ExamDraftState,
  type ExamStudioStep,
  type ImportMergeMode,
} from '@/lib/examDraftStore';
import { optionLetter } from '@/lib/format';
import { triggerDownload } from '@/lib/export';
import { createId } from '@/lib/id';
import { getWasmSync } from '@/lib/wasmRuntime';
import {
  EXAM_THEME_PRESETS,
  type AntiCheatConfigV8,
  type CodeAvailabilityResponse,
  type Difficulty,
  type Exam,
  type ExamParseV2Metadata,
  type ExamPassageGroup,
  type ExamSectionDef,
  type Question,
  type QuestionType,
  type ReadingPassage,
} from '@/types';
import type {
  ExamMode,
  ExamSection,
  LeaderboardConfig,
  QuestionBank,
  RankingCriterion,
  ReviewPolicy,
  ScoringRule,
  SectionScoringConfig,
  ShuffleGroupsMode,
  SubExamConfig,
  Visibility,
} from '@/types/v2';
import {
  normalizeRankingCriteria,
  rankingCriteriaToLegacyPriority,
  REVIEW_POLICY_LABELS,
  SECTION_LABELS,
  SECTION_SHORT_LABELS,
  SHUFFLE_GROUPS_LABELS,
  VISIBILITY_LABELS,
} from '@/types/v2';

type CreatorTab = 'upload' | 'ai' | 'manual';

const UNAMBIGUOUS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ACCEPTED_IMPORT_EXTENSIONS =
  '.docx,.xlsx,.pdf,.txt,.md,.json,.png,.jpg,.jpeg,.webp,.zip';

function generateAutoExamCode(len = 10): string {
  const bytes = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < len; i++) {
    out += UNAMBIGUOUS_ALPHABET[bytes[i] % UNAMBIGUOUS_ALPHABET.length];
  }
  return out;
}

export function ExamCreatorPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { wallet } = useEconomy();
  const toast = useToast();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [exportingPrint, setExportingPrint] = useState<'docx' | 'html' | null>(null);
  const [variantModalOpen, setVariantModalOpen] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState<string | null>(null);
  // Unified 3-Step Exam Studio sharing ONE authoritative ExamDraftStore!
  const [studioStep, setStudioStep] = useState<ExamStudioStep>(() =>
    searchParams.get('mode') === 'upload' ? 2 : 1
  );
  const [activeTab, setActiveTab] = useState<CreatorTab>(() => {
    if (searchParams.get('mode') === 'upload') return 'upload';
    return isEditing ? 'manual' : 'upload';
  });
  const [importMergeMode, setImportMergeMode] = useState<ImportMergeMode>('append');
  const [uploadHighlight, setUploadHighlight] = useState(false);
  const dropZoneRef = useRef<HTMLDivElement | null>(null);
  const questionsListScrollRef = useRef<HTMLDivElement | null>(null);

  // Single authoritative ExamDraftStore state shared seamlessly across Steps 1, 2, and 3
  const [draft, setDraft] = useState<ExamDraftState>(() => createInitialExamDraft());
  const { config, sections, passageGroups, passages, questions } = draft;
  const {
    title,
    subject,
    grade,
    organization,
    schoolYear,
    originalCode,
    description,
    customSlug,
    durationMinutes,
    shuffleQuestions,
    shuffleOptions,
    shuffleTfItems,
    requireLogin,
    askClassName,
    maxAttempts,
    visibility,
    examMode,
    reviewPolicy,
    leaderboardConfig,
    rankingCriteria,
    subExamConfig,
    accessPassword,
    availableFrom,
    availableTo,
    antiCheat,
    scoringRule,
    sectionScoring,
    examThemeId,
    allowStudentTheme,
  } = config;

  const patchConfig = (patch: Partial<ExamDraftConfig>) =>
    setDraft((prev) => updateDraftConfig(prev, patch));

  const setTitle = (v: string) => patchConfig({ title: v });
  const setSubject = (v: string) => patchConfig({ subject: v });
  const setGrade = (v: string) => patchConfig({ grade: v });
  const setOrganization = (v: string) => patchConfig({ organization: v });
  const setSchoolYear = (v: string) => patchConfig({ schoolYear: v });
  const setOriginalCode = (v: string) => patchConfig({ originalCode: v });
  const setDescription = (v: string) => patchConfig({ description: v });
  const setCustomSlug = (v: string) => patchConfig({ customSlug: v });
  const setDurationMinutes = (v: number) => patchConfig({ durationMinutes: v });
  const setShuffleQuestions = (v: boolean) => patchConfig({ shuffleQuestions: v });
  const setShuffleOptions = (v: boolean) => patchConfig({ shuffleOptions: v });
  const setShuffleTfItems = (v: boolean) => patchConfig({ shuffleTfItems: v });
  const setRequireLogin = (v: boolean) => patchConfig({ requireLogin: v });
  const setAskClassName = (v: boolean) => patchConfig({ askClassName: v });
  const setMaxAttempts = (v: number) => patchConfig({ maxAttempts: v });
  const setVisibility = (v: Visibility) => patchConfig({ visibility: v });
  const setExamMode = (v: ExamMode) => patchConfig({ examMode: v });
  const setReviewPolicy = (v: ReviewPolicy) => patchConfig({ reviewPolicy: v });
  const setLeaderboardConfig = (
    updater: LeaderboardConfig | ((prev: LeaderboardConfig) => LeaderboardConfig)
  ) =>
    setDraft((prev) =>
      updateDraftConfig(prev, {
        leaderboardConfig:
          typeof updater === 'function' ? updater(prev.config.leaderboardConfig) : updater,
      })
    );
  const setRankingCriteria = (v: RankingCriterion[]) => patchConfig({ rankingCriteria: v });
  const setSubExamConfig = (
    updater: SubExamConfig | ((prev: SubExamConfig) => SubExamConfig)
  ) =>
    setDraft((prev) =>
      updateDraftConfig(prev, {
        subExamConfig:
          typeof updater === 'function' ? updater(prev.config.subExamConfig) : updater,
      })
    );
  const setAccessPassword = (v: string) => patchConfig({ accessPassword: v });
  const setAvailableFrom = (v: string) => patchConfig({ availableFrom: v });
  const setAvailableTo = (v: string) => patchConfig({ availableTo: v });
  const setAntiCheat = (v: AntiCheatConfigV8) => patchConfig({ antiCheat: v });
  const setScoringRule = (v: ScoringRule) => patchConfig({ scoringRule: v });
  const setSectionScoring = (
    updater: SectionScoringConfig | ((prev: SectionScoringConfig) => SectionScoringConfig)
  ) =>
    setDraft((prev) =>
      updateDraftConfig(prev, {
        sectionScoring:
          typeof updater === 'function' ? updater(prev.config.sectionScoring) : updater,
      })
    );
  const setExamThemeId = (v: string) => patchConfig({ examThemeId: v });
  const setAllowStudentTheme = (v: boolean) => patchConfig({ allowStudentTheme: v });
  const setQuestions = (updater: Question[] | ((prev: Question[]) => Question[])) =>
    setDraft((prev) => {
      const nextQs = typeof updater === 'function' ? updater(prev.questions) : updater;
      return {
        ...prev,
        questions: nextQs,
        passages: syncLegacyPassages(prev.passageGroups, nextQs),
      };
    });

  // New Section / Passage Group quick composer state in Step 2
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionDesc, setNewSectionDesc] = useState('');
  const [newPassageTitle, setNewPassageTitle] = useState('');
  const [newPassageContent, setNewPassageContent] = useState('');
  const [newPassageSectionId, setNewPassageSectionId] = useState('');
  const [newPassageShuffleInner, setNewPassageShuffleInner] = useState(false);

  const [codeCheck, setCodeCheck] = useState<CodeAvailabilityResponse | null>(null);
  const [checkingCode, setCheckingCode] = useState(false);
  const [redrawingFixed, setRedrawingFixed] = useState(false);
  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [bountyPool, setBountyPool] = useState<ExamBountyPoolV7>(DEFAULT_EXAM_BOUNTY_POOL);
  const [lockedBountyFunded, setLockedBountyFunded] = useState<number>(0);
  const [lockedBountyFundedMld, setLockedBountyFundedMld] = useState<number>(0);

  const questionSectionLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sections) {
      for (const qid of s.question_ids) {
        map.set(qid, s.id);
      }
    }
    return map;
  }, [sections]);

  // Batch point setter per Part
  const [batchPoints, setBatchPoints] = useState<Record<ExamSection, string>>({
    PART_I: '0.25',
    PART_II: '1',
    PART_III: '0.5',
    PART_IV: '2',
  });

  // Multi-file local ingest & Split-View Auto-Builder state
  const [rawPaste, setRawPaste] = useState('');
  const [autoEnrichOnImport, setAutoEnrichOnImport] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [ingestProgress, setIngestProgress] = useState<IngestProgress | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [importPreview, setImportPreview] = useState<UnifiedImportPreview | null>(null);
  const [autoBuiltDraft, setAutoBuiltDraft] = useState<AutoBuiltExamDraft | null>(null);
  const [publishedModal, setPublishedModal] = useState<{
    title: string;
    shareCode: string;
    questionCount: number;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const ingestAbortRef = useRef<AbortController | null>(null);

  // AI tab
  const [aiTopic, setAiTopic] = useState('');
  const [aiCount, setAiCount] = useState(10);
  const [aiDifficulty, setAiDifficulty] = useState<Difficulty>('medium');
  const [generatingAi, setGeneratingAi] = useState(false);

  const shouldVirtualizeQuestions = questions.length > 20;
  const questionVirtualizer = useVirtualizer({
    count: shouldVirtualizeQuestions ? questions.length : 0,
    getScrollElement: () => questionsListScrollRef.current,
    estimateSize: () => 340,
    overscan: 4,
  });

  // Honor ?mode=upload deep link -> jump cleanly to Step 2 Upload tab inside the Unified Studio!
  useEffect(() => {
    if (searchParams.get('mode') !== 'upload') return;
    setStudioStep(2);
    setActiveTab('upload');
    setUploadHighlight(true);
    const scrollTimer = window.setTimeout(() => {
      dropZoneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      dropZoneRef.current?.focus();
    }, 80);
    const clearTimer = window.setTimeout(() => setUploadHighlight(false), 2600);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [searchParams]);

  useEffect(() => {
    api
      .get<QuestionBank[]>('/api/banks')
      .then((res) => setBanks(Array.isArray(res) ? res : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      try {
        const res = await api.get<Exam>(`/api/exams/${id}`);
        if (!active) return;
        setDraft(hydrateDraftFromExam(res));
        if (res.bounty_pool) {
          const bp = res.bounty_pool as ExamBountyPoolV7;
          setBountyPool({
            ...DEFAULT_EXAM_BOUNTY_POOL,
            ...bp,
            reward_tiers: Array.isArray(bp.reward_tiers) ? bp.reward_tiers : [],
          });
          setLockedBountyFunded(bp.total_funded || 0);
          setLockedBountyFundedMld(bp.total_funded_mld || 0);
        } else {
          setBountyPool(DEFAULT_EXAM_BOUNTY_POOL);
          setLockedBountyFunded(0);
          setLockedBountyFundedMld(0);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Không tải được đề thi.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, toast]);

  // Live 300ms debounced custom code availability check
  useEffect(() => {
    const trimmed = customSlug.trim();
    if (!trimmed) {
      setCodeCheck(null);
      setCheckingCode(false);
      return;
    }
    let active = true;
    setCheckingCode(true);
    const timer = setTimeout(async () => {
      try {
        const res = await checkExamCode(trimmed, id);
        if (active) setCodeCheck(res);
      } catch {
        if (active) setCodeCheck(null);
      } finally {
        if (active) setCheckingCode(false);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [customSlug, id]);

  const handleDownloadTemplate = async (format: 'docx' | 'docx-sections' | 'xlsx' | 'json') => {
    setDownloadingTemplate(format);
    try {
      const blob =
        format === 'docx-sections'
          ? await api.downloadBlob('/api/exams/templates/docx-sections')
          : await downloadExamTemplate(format);
      const fname =
        format === 'docx-sections'
          ? 'mau-de-thi-phan-va-bai-doc-metalearn.docx'
          : `mau-de-thi-metalearn-a50.${format}`;
      triggerDownload(blob, fname);
      toast.success(
        format === 'docx-sections'
          ? 'Đã tải file mẫu (.docx) có Phần thi & Bài đọc hiểu / Cloze Test!'
          : `Đã tải tệp mẫu .${format.toUpperCase()} chuẩn Bộ GD&ĐT!`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được tệp mẫu.');
    } finally {
      setDownloadingTemplate(null);
    }
  };

  const handleExportPrint = async (format: 'docx' | 'html') => {
    if (!id) return;
    setExportingPrint(format);
    try {
      const blob = await exportExamPrint(id, format);
      const slug = customSlug.trim() || id;
      if (format === 'html') {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        triggerDownload(blob, `de-in-giay-${slug}.docx`);
      }
      toast.success(
        format === 'docx'
          ? 'Đã xuất tệp Word đề in giấy chuẩn Bộ GD&ĐT!'
          : 'Đã mở bản xem in giấy trong thẻ mới!'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không xuất được đề in giấy.');
    } finally {
      setExportingPrint(null);
    }
  };

  const processImportedFiles = async (filesInput: File[] | FileList) => {
    const files = Array.from(filesInput || []);
    if (files.length === 0) return;

    ingestAbortRef.current?.abort();
    const ctrl = new AbortController();
    ingestAbortRef.current = ctrl;

    setParsing(true);
    setIngestProgress({
      stage: 'reading',
      percent: 5,
      message: `Đang chuẩn bị đọc ${files.length} tệp đề thi...`,
    });

    try {
      const hasZip = files.some((f) => f.name.toLowerCase().endsWith('.zip'));
      if (hasZip && files.length === 1) {
        const res = (await parseExamFileV2(files[0], autoEnrichOnImport)) as unknown as {
          metadata?: ExamParseV2Metadata;
          sections?: ExamSectionDef[];
          passage_groups?: ExamPassageGroup[];
          passages?: ReadingPassage[];
          questions?: Question[];
          warnings?: string[];
          extracted_media_count?: number;
          missing_fields?: string[];
        };
        setImportPreview({
          metadata: res.metadata,
          sections: Array.isArray(res.sections) ? res.sections : [],
          passage_groups: Array.isArray(res.passage_groups) ? res.passage_groups : [],
          passages: Array.isArray(res.passages) ? res.passages : [],
          questions: Array.isArray(res.questions) ? res.questions : [],
          warnings: Array.isArray(res.warnings) ? res.warnings : [],
          extracted_media_count: res.extracted_media_count || 0,
          missing_fields: res.missing_fields || [],
          source: files[0].name,
        });
        toast.success(`Đã bóc tách ${res.questions?.length || 0} câu hỏi từ "${files[0].name}"!`);
        return;
      }

      const parsedDraft = await ingestExamFiles(files, {
        onProgress: setIngestProgress,
        signal: ctrl.signal,
        subjectHint: subject,
      });

      // Fallback cleanly to server parser if a single non-text file yielded 0 local questions
      if (parsedDraft.questions.length === 0 && files.length === 1 && navigator.onLine) {
        try {
          setIngestProgress({
            stage: 'ast_parse',
            percent: 90,
            message: 'Đang dùng máy chủ phân tích sâu định dạng tệp...',
          });
          const res = (await parseExamFileV2(files[0], autoEnrichOnImport)) as unknown as {
            metadata?: ExamParseV2Metadata;
            sections?: ExamSectionDef[];
            passage_groups?: ExamPassageGroup[];
            passages?: ReadingPassage[];
            questions?: Question[];
            warnings?: string[];
            extracted_media_count?: number;
            missing_fields?: string[];
          };
          if (Array.isArray(res.questions) && res.questions.length > 0) {
            setImportPreview({
              metadata: res.metadata,
              sections: Array.isArray(res.sections) ? res.sections : [],
              passage_groups: Array.isArray(res.passage_groups) ? res.passage_groups : [],
              passages: Array.isArray(res.passages) ? res.passages : [],
              questions: res.questions,
              warnings: Array.isArray(res.warnings) ? res.warnings : [],
              extracted_media_count: res.extracted_media_count || 0,
              missing_fields: res.missing_fields || [],
              source: files[0].name,
            });
            toast.success(`Đã bóc tách ${res.questions.length} câu hỏi từ "${files[0].name}"!`);
            return;
          }
        } catch {
          // keep local draft with warnings
        }
      }

      // Unified Studio: Open ImportPreviewModal directly inside Step 2 (NEVER reset Step 1 settings!)
      setImportPreview({
        metadata: parsedDraft.metadata as unknown as ExamParseV2Metadata,
        sections: parsedDraft.sections || [],
        passage_groups: parsedDraft.passage_groups || [],
        passages: parsedDraft.passages || [],
        questions: parsedDraft.questions || [],
        warnings: parsedDraft.warnings || [],
        extracted_media_count: parsedDraft.extractedMedia.length,
        confidence: parsedDraft.confidence,
        source: files.map((f) => f.name).join(', '),
      });
      toast.success(
        `Đã phân tích ${parsedDraft.questions.length} câu hỏi (${parsedDraft.sections?.length || 0} phần, ${parsedDraft.passage_groups?.length || 0} bài đọc) — toàn bộ cấu hình Bước 1 được giữ nguyên!`
      );
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        toast.info('Đã hủy quá trình phân tích tệp.');
      } else {
        toast.error(toFriendlyErrorMessage(err, 'Không thể đọc tệp đề thi lúc này.'));
      }
    } finally {
      setParsing(false);
      setIngestProgress(null);
      ingestAbortRef.current = null;
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await processImportedFiles(e.target.files);
    }
  };

  const handleDropFile = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processImportedFiles(e.dataTransfer.files);
    }
  };

  const handleParsePasted = async () => {
    if (!rawPaste.trim()) {
      toast.warning('Hãy dán nội dung đề thi trước.');
      return;
    }
    setParsing(true);
    try {
      const parsedDraft = await ingestRawExamText(rawPaste, 'Văn bản dán trực tiếp');
      setImportPreview({
        metadata: parsedDraft.metadata as unknown as ExamParseV2Metadata,
        sections: parsedDraft.sections || [],
        passage_groups: parsedDraft.passage_groups || [],
        passages: parsedDraft.passages || [],
        questions: parsedDraft.questions || [],
        warnings: parsedDraft.warnings || [],
        extracted_media_count: parsedDraft.extractedMedia.length,
        confidence: parsedDraft.confidence,
        source: 'Văn bản dán trực tiếp',
      });
      toast.success(
        `Đã dựng cấu trúc ${parsedDraft.questions.length} câu hỏi (${parsedDraft.sections?.length || 0} phần, ${parsedDraft.passage_groups?.length || 0} bài đọc) — giữ nguyên cấu hình Bước 1!`
      );
    } catch (err) {
      toast.error(toFriendlyErrorMessage(err, 'Không thể phân tích nội dung đề thi.'));
    } finally {
      setParsing(false);
    }
  };

  const applySplitViewPayload = (p: SplitViewPublishPayload) => {
    // Merge into unified ExamDraftStore WITHOUT overwriting teacher's Step 1 settings!
    setDraft((prev) =>
      mergeImportedIntoDraft(
        prev,
        {
          metadata: p.metadata,
          passages: p.passages || [],
          questions: p.questions || [],
        },
        importMergeMode
      )
    );
    setAutoBuiltDraft(null);
    setStudioStep(2);
    setActiveTab('manual');
    toast.success(
      `Đã đưa ${p.questions.length} câu hỏi vào đề thi (toàn bộ cấu hình Bước 1 được bảo toàn)!`
    );
  };

  const handleSplitViewPublishNow = async (p: SplitViewPublishPayload) => {
    const merged = mergeImportedIntoDraft(
      draft,
      {
        metadata: p.metadata,
        passages: p.passages || [],
        questions: p.questions || [],
      },
      importMergeMode
    );
    const payload = JSON.parse(
      getWasmSync().exam_creator_op_json(
        'build_save_payload',
        JSON.stringify({
          title: merged.config.title || p.metadata.title || 'Đề thi mới',
          subject: merged.config.subject || p.metadata.subject || '',
          grade: merged.config.grade || p.metadata.grade || '',
          organization: merged.config.organization || p.metadata.organization || '',
          schoolYear: merged.config.schoolYear || p.metadata.school_year || '',
          originalCode: merged.config.originalCode || p.metadata.original_code || '',
          description: merged.config.description,
          durationMinutes: Number(merged.config.durationMinutes) || 0,
          shuffleQuestions: merged.config.shuffleQuestions,
          shuffleOptions: merged.config.shuffleOptions,
          shuffleTfItems: merged.config.shuffleTfItems,
          requireLogin: merged.config.requireLogin,
          askClassName: merged.config.askClassName,
          maxAttempts: merged.config.maxAttempts,
          visibility: merged.config.visibility,
          examMode: merged.config.examMode,
          reviewPolicy: merged.config.reviewPolicy,
          leaderboardConfig: merged.config.leaderboardConfig,
          subExamConfig: merged.config.subExamConfig,
          antiCheat: merged.config.antiCheat,
          scoringRule: merged.config.scoringRule,
          sectionScoring: merged.config.sectionScoring,
          examThemeId: merged.config.examThemeId,
          allowStudentTheme: merged.config.allowStudentTheme,
          passages: merged.passages,
          questions: merged.questions,
          customSlug: merged.config.customSlug || p.metadata.custom_slug || '',
        })
      )
    ) as Record<string, unknown>;
    payload.sections = merged.sections;
    payload.passage_groups = merged.passageGroups;
    payload.anti_cheat_config = merged.config.antiCheat;

    const created = await api.post<Exam & { code?: string }>('/api/exams', payload);
    const resolvedCode = created?.share_code || created?.code || merged.config.customSlug || '';
    awardMetaLearnCoin({
      reason: 'create_content',
      idempotencyKey: `create_exam_${created?.id || Date.now()}`,
      label: 'Tạo đề thi mới (+35 MLC)',
    });
    setAutoBuiltDraft(null);
    setPublishedModal({
      title: String(payload.title),
      shareCode: resolvedCode,
      questionCount: merged.questions.length,
    });
    toast.success('Đã xuất bản đề thi & tạo phòng thi thành công!');
  };

  const handleGenerateAi = async () => {
    if (!aiTopic.trim()) {
      toast.warning('Nhập chủ đề để AI tạo đề.');
      return;
    }
    setGeneratingAi(true);
    try {
      const res = await api.post<{ title?: string; questions?: Question[] }>('/api/exams/generate-ai', {
        topic: aiTopic.trim(),
        count: aiCount,
        difficulty: aiDifficulty,
        duration_minutes: durationMinutes,
        subject: subject.trim() || undefined,
      });
      const list = res.questions || [];
      if (list.length === 0) {
        toast.warning('AI chưa trả về câu hỏi nào.');
        return;
      }
      if (!title.trim()) setTitle(res.title || `Kiểm tra: ${aiTopic.trim()}`);
      setQuestions((prev) => [
        ...prev,
        ...list.map((q) => ({
          ...q,
          id: q.id || createId('q'),
          question_type: q.question_type || 'MCQ_SINGLE',
          section: q.section || 'PART_I',
          points_centi: q.points_centi ?? 25,
        })),
      ]);
      toast.success(`Đã thêm ${list.length} câu hỏi!`);
      setActiveTab('manual');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi sinh đề AI.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const addQuestionByType = (qt: QuestionType) => {
    const created = JSON.parse(
      getWasmSync().exam_creator_op_json(
        'create_question',
        JSON.stringify({
          questionType: qt,
          id: createId('q'),
          rubId: createId('rub'),
          subject,
        })
      )
    ) as Question;
    setQuestions((prev) => [...prev, created]);
  };

  const applyBatchPointsForPart = (sec: ExamSection) => {
    const res = JSON.parse(
      getWasmSync().exam_creator_op_json(
        'batch_points',
        JSON.stringify({ questions, section: sec, rawPoints: batchPoints[sec] })
      )
    ) as {
      ok: boolean;
      warning?: string;
      questions?: Question[];
      updatedCount?: number;
      parsedPoints?: number;
      sectionLabel?: string;
    };
    if (!res.ok || !res.questions) {
      toast.warning(res.warning || 'Nhập số điểm hợp lệ (>= 0).');
      return;
    }
    setQuestions(res.questions);
    toast.success(
      `Đã cập nhật ${res.updatedCount ?? 0} câu thuộc ${res.sectionLabel || SECTION_SHORT_LABELS[sec]} thành ${res.parsedPoints} điểm/câu.`
    );
  };

  const handleSaveToBank = async (bankId: string, edited: Question[]) => {
    await api.post(`/api/banks/${bankId}/import-questions`, { questions: edited });
    toast.success(`Đã lưu ${edited.length} câu hỏi vào Ngân hàng!`);
  };

  const handleRankingCriteriaChange = (next: RankingCriterion[]) => {
    const clean = normalizeRankingCriteria(next);
    setRankingCriteria(clean);
    setLeaderboardConfig((prev) => ({
      ...prev,
      ranking_criteria: clean,
      priority_order: rankingCriteriaToLegacyPriority(clean),
      tie_breaker:
        clean.includes('earliest_submit') && !clean.includes('fastest_time')
          ? 'submitted_asc'
          : 'duration_asc',
    }));
  };

  const { sectionCounts, subExamSectionCounts } = JSON.parse(
    getWasmSync().exam_creator_op_json(
      'sub_exam_counts',
      JSON.stringify({ questions, subExamConfig })
    )
  ) as {
    sectionCounts: Record<ExamSection, number>;
    subExamSectionCounts: Record<ExamSection, number>;
  };

  const getGroupCount = (sec: ExamSection) =>
    subExamConfig.group_counts.find((g) => g.group_id === sec)?.count ?? 0;

  const setGroupCount = (sec: ExamSection, count: number) => {
    const clean = Math.max(0, Math.floor(count || 0));
    setSubExamConfig((prev) => {
      const rest = prev.group_counts.filter((g) => g.group_id !== sec);
      return {
        ...prev,
        group_counts: [...rest, { group_id: sec, count: clean }],
      };
    });
  };

  const handleMainSectionScoringChange = (next: SectionScoringConfig) => {
    setSectionScoring(next);
    if (Array.isArray(next.tf_tiers_milli) && next.tf_tiers_milli.length === 5) {
      setScoringRule({
        true_false_points_centi: next.tf_tiers_milli.map((m) =>
          Math.round(m / 10)
        ) as [number, number, number, number, number],
      });
    }
  };

  const applySectionScoringToQuestions = (perQuestionPointsMilli: Record<string, number>) => {
    let changed = 0;
    setQuestions((prev) =>
      prev.map((q) => {
        const milli = perQuestionPointsMilli[q.id];
        if (typeof milli === 'number' && Number.isFinite(milli)) {
          changed += 1;
          return { ...q, points_centi: Math.round(milli / 10) };
        }
        return q;
      })
    );
    toast.success(`Đã đồng bộ điểm theo phần cho ${changed} câu hỏi.`);
  };

  const handleRedrawFixed = async () => {
    if (!isEditing || !id) {
      setSubExamConfig((prev) => ({ ...prev, fixed_questions: true, fixed_question_ids: [] }));
      toast.info('Bộ câu hỏi cố định mới sẽ được rút tự động ngay khi bạn bấm Xuất bản.');
      return;
    }
    setRedrawingFixed(true);
    try {
      const res = await api.post<{ fixed_question_ids: string[]; count: number }>(
        `/api/exams/${id}/redraw-fixed-subexam`,
        {}
      );
      setSubExamConfig((prev) => ({
        ...prev,
        fixed_questions: true,
        fixed_question_ids: res.fixed_question_ids || [],
      }));
      toast.success(`Đã rút lại bộ đề con cố định mới (${res.count} câu)!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không rút lại được bộ câu cố định.');
    } finally {
      setRedrawingFixed(false);
    }
  };

  const handleSaveExam = async () => {
    const check = JSON.parse(
      getWasmSync().exam_creator_op_json(
        'validate_save',
        JSON.stringify({
          title,
          questions,
          customSlug,
          codeAvailable: !codeCheck || codeCheck.available,
          subExamConfig,
        })
      )
    ) as { ok: boolean; warning?: string | null };
    if (!check.ok) {
      toast.warning(check.warning || 'Vui lòng kiểm tra lại cấu hình đề thi.');
      return;
    }

    setSaving(true);
    try {
      const payload = JSON.parse(
        getWasmSync().exam_creator_op_json(
          'build_save_payload',
          JSON.stringify({
            title,
            subject,
            grade,
            organization,
            schoolYear,
            originalCode,
            description,
            durationMinutes: Number(durationMinutes) || 0,
            shuffleQuestions,
            shuffleOptions,
            shuffleTfItems,
            requireLogin,
            askClassName,
            maxAttempts,
            visibility,
            examMode,
            reviewPolicy,
            leaderboardConfig,
            subExamConfig,
            availableFromIso: availableFrom ? new Date(availableFrom).toISOString() : '',
            availableToIso: availableTo ? new Date(availableTo).toISOString() : '',
            antiCheat,
            scoringRule,
            sectionScoring,
            examThemeId,
            allowStudentTheme,
            passages,
            questions,
            customSlug,
          })
        )
      ) as Record<string, unknown>;

      if (accessPassword.trim()) {
        payload.access_password = accessPassword.trim();
      }
      // Always attach v8 hierarchical sections, passage_groups, and full anti-cheat guard config
      payload.sections = sections;
      payload.passage_groups = passageGroups;
      payload.passages = syncLegacyPassages(passageGroups, questions);
      payload.anti_cheat_config = antiCheat;
      const cleanRankingCriteria = normalizeRankingCriteria(rankingCriteria);
      payload.ranking_criteria = cleanRankingCriteria;
      payload.leaderboard_public = leaderboardConfig.enabled;
      payload.leaderboard_config = {
        enabled: leaderboardConfig.enabled,
        priority_order: rankingCriteriaToLegacyPriority(cleanRankingCriteria),
        tie_breaker:
          cleanRankingCriteria.includes('earliest_submit') &&
          !cleanRankingCriteria.includes('fastest_time')
            ? 'submitted_asc'
            : 'duration_asc',
        ranking_criteria: cleanRankingCriteria,
      };
      if (bountyPool.enabled || lockedBountyFunded > 0 || lockedBountyFundedMld > 0) {
        const mode = String(bountyPool.reward_mode || 'top_rank');
        if (mode === 'multi_tier') {
          const tiers = Array.isArray(bountyPool.reward_tiers) ? bountyPool.reward_tiers : [];
          if (tiers.length === 0) {
            toast.warning('Vui lòng thêm ít nhất 1 mốc thưởng hoặc chọn hình thức chia thưởng khác.');
            setSaving(false);
            return;
          }
          const totals = calculateRewardTiersEscrowTotals(tiers);
          const extraMlc = Math.max(0, totals.totalMlc - lockedBountyFunded);
          const extraMld = Math.max(0, totals.totalMld - lockedBountyFundedMld);
          if (extraMlc > Number(wallet.balance || 0) || extraMld > Number(wallet.mld_balance || 0)) {
            toast.warning('Số dư ví chưa đủ để ký quỹ cho toàn bộ các mốc thưởng đã cấu hình.');
            setSaving(false);
            return;
          }
          payload.bounty_pool = {
            ...bountyPool,
            total_funded: Math.max(lockedBountyFunded, totals.totalMlc),
            total_funded_mld: Math.max(lockedBountyFundedMld, totals.totalMld),
            max_winners: Math.max(1, totals.totalSlots),
          };
        } else {
          if (mode === 'top_rank') {
            const splitSum =
              bountyPool.jackpot_splits_pct[0] +
              bountyPool.jackpot_splits_pct[1] +
              bountyPool.jackpot_splits_pct[2];
            if (splitSum !== 100) {
              toast.warning('Tổng tỷ lệ chia thưởng chung cuộc Top 1/2/3 phải đúng bằng 100%.');
              setSaving(false);
              return;
            }
          }
          payload.bounty_pool = bountyPool;
        }
      }

      if (isEditing && id) {
        await api.patch(`/api/exams/${id}`, payload);
        toast.success('Đã cập nhật đề thi thành công!');
        navigate(user?.role === 'STUDENT' ? '/dashboard' : '/teacher');
      } else {
        const created = await api.post<Exam & { code?: string }>('/api/exams', payload);
        awardMetaLearnCoin({
          reason: 'create_content',
          idempotencyKey: `create_exam_${created?.id || Date.now()}`,
          label: 'Tạo đề thi mới (+35 MLC)',
        });
        const resolvedCode = created?.share_code || created?.code || customSlug.trim() || '';
        toast.success('Đã xuất bản đề thi mới thành công!');
        if (resolvedCode) {
          setPublishedModal({
            title: title.trim(),
            shareCode: resolvedCode,
            questionCount: questions.length,
          });
        } else {
          navigate(user?.role === 'STUDENT' ? '/dashboard' : '/teacher');
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu đề thi.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <LoadingSpinner label="Đang tải nội dung đề thi..." />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to={user?.role === 'STUDENT' ? '/dashboard' : '/teacher'}
              className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Quay lại
            </Link>
            <h1 className="text-2xl font-semibold text-ink">
              {isEditing ? 'Chỉnh sửa đề thi' : 'Tạo đề thi mới'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {questions.length > 0 && (
              <button
                type="button"
                onClick={() => setVariantModalOpen(true)}
                className="btn-secondary text-xs"
              >
                <Shuffle className="h-3.5 w-3.5" /> Trộn mã & In đề
              </button>
            )}
            {isEditing && id && (
              <>
                <button
                  type="button"
                  onClick={() => handleExportPrint('docx')}
                  disabled={exportingPrint !== null}
                  className="btn-secondary text-xs"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {exportingPrint === 'docx'
                    ? 'Đang xuất Word...'
                    : '🖨️ Xuất đề in giấy chuẩn Bộ GD&ĐT (.docx)'}
                </button>
                <button
                  type="button"
                  onClick={() => handleExportPrint('html')}
                  disabled={exportingPrint !== null}
                  className="btn-ghost text-xs"
                  title="Mở bản in giấy HTML trực tiếp trên trình duyệt"
                >
                  <Printer className="h-3.5 w-3.5" /> Xem bản in (HTML)
                </button>
              </>
            )}
            <button type="button" onClick={handleSaveExam} disabled={saving} className="btn-accent">
              <Save className="h-4 w-4" />
              {saving
                ? 'Đang lưu...'
                : isEditing
                ? 'Lưu thay đổi'
                : `Xuất bản (${questions.length} câu)`}
            </button>
          </div>
        </div>

        {/* Unified 3-Step Exam Studio Stepper (Shares ONE authoritative ExamDraftStore) */}
        <div className="card p-2">
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              {
                step: 1 as ExamStudioStep,
                title: 'Bước 1: Thông tin & Cấu hình thi',
                subtitle: `${durationMinutes === 0 ? 'Không giới hạn' : `${durationMinutes} phút`} · ${
                  shuffleQuestions ? 'Có trộn đề' : 'Giữ nguyên thứ tự'
                } · ${antiCheat.enabled ? 'Giám sát bật' : 'Tự do'}`,
                icon: SlidersHorizontal,
              },
              {
                step: 2 as ExamStudioStep,
                title: 'Bước 2: Nội dung & Phần thi',
                subtitle: `${questions.length} câu · ${sections.length} phần · ${passageGroups.length} bài đọc`,
                icon: Edit3,
              },
              {
                step: 3 as ExamStudioStep,
                title: 'Bước 3: Xem trước & Xuất bản',
                subtitle: 'Xem trước như thí sinh, kiểm tra watermark & đồng hồ',
                icon: Eye,
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = studioStep === item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setStudioStep(item.step)}
                  className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
                    active
                      ? 'border-accent-500 bg-accent-50/70 shadow-sm dark:bg-accent-950/35'
                      : 'border-transparent bg-surface-muted/40 hover:border-line hover:bg-surface-muted/80'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-accent-600 text-white'
                        : 'bg-surface text-ink-muted border border-line'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-xs font-bold ${
                        active ? 'text-accent-700 dark:text-accent-300' : 'text-ink'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-ink-muted">{item.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 1: Metadata & Settings */}
        <div className={studioStep === 1 ? 'card space-y-5 p-5' : 'hidden'}>
          <div className="grid gap-4 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="label">Tiêu đề đề thi</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Đề thi thử THPT — Toán học"
              />
            </div>
            <div>
              <label className="label">Môn học</label>
              <input
                className="input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Toán học"
              />
            </div>
            <div>
              <label className="label">Thời lượng (phút · 0 = Không giới hạn)</label>
              <input
                type="number"
                min={0}
                max={600}
                className="input tabular-nums"
                value={durationMinutes}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDurationMinutes(Number.isFinite(val) ? Math.max(0, Math.min(600, val)) : 0);
                }}
              />
              {durationMinutes === 0 && (
                <p className="mt-1 text-[11px] font-medium text-accent-600 dark:text-accent-400">
                  Không giới hạn thời gian làm bài
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="label text-xs">Đơn vị / Trường / Sở GD (tùy chọn)</label>
              <input
                className="input text-xs"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="VD: Sở GD&ĐT Đồng Nai — Trường THPT Nam Cát Tiên"
              />
            </div>
            <div>
              <label className="label text-xs">Năm học / Kỳ thi</label>
              <input
                className="input text-xs"
                value={schoolYear}
                onChange={(e) => setSchoolYear(e.target.value)}
                placeholder="VD: 2025-2026"
              />
            </div>
            <div>
              <label className="label text-xs">Mã đề gốc</label>
              <input
                className="input font-mono text-xs"
                value={originalCode}
                onChange={(e) => setOriginalCode(e.target.value)}
                placeholder="VD: 101"
              />
            </div>
          </div>

          {/* Unlimited Custom Code / URI with live 300ms availability check */}
          <div className="rounded-xl border border-line bg-surface-muted/40 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="label mb-0 flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-accent-600 dark:text-accent-400" />
                Mã phòng thi / Đường dẫn tùy chỉnh (không giới hạn độ dài)
              </label>
              <button
                type="button"
                onClick={() => setCustomSlug(generateAutoExamCode(10))}
                className="btn-secondary px-2.5 py-1 text-xs"
              >
                <Wand2 className="h-3.5 w-3.5" /> Sinh mã tự động
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex min-w-[260px] flex-1 items-center overflow-hidden rounded-lg border border-line bg-surface focus-within:border-accent-500 focus-within:ring-2 focus-within:ring-accent-500/20">
                <span className="border-r border-line bg-surface-muted px-3 py-2 font-mono text-xs text-ink-muted">
                  /exam/
                </span>
                <input
                  className="w-full bg-transparent px-3 py-2 font-mono text-sm text-ink outline-none"
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value)}
                  placeholder="vd: de-thi-giua-ki-1-toan-12-nam-2026 (để trống = sinh mã tự động)"
                />
              </div>

              {checkingCode && (
                <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang kiểm tra...
                </span>
              )}
              {!checkingCode && customSlug.trim() && codeCheck && (
                <span className={codeCheck.available ? 'badge-success' : 'badge-danger'}>
                  {codeCheck.available ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Có thể dùng ({codeCheck.normalized})
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5" /> Mã đã được sử dụng
                    </>
                  )}
                </span>
              )}
            </div>

            {!checkingCode && codeCheck && !codeCheck.available && codeCheck.suggestions?.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-ink-muted">Gợi ý mã khả dụng:</span>
                {codeCheck.suggestions.slice(0, 3).map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => setCustomSlug(sug)}
                    className="rounded-md border border-accent-300 bg-accent-50 px-2 py-0.5 font-mono text-xs font-semibold text-accent-700 hover:bg-accent-100 dark:border-accent-800 dark:bg-accent-950/60 dark:text-accent-300"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-3 text-xs">
            <div>
              <label className="label">Chế độ phòng</label>
              <select
                className="input text-xs"
                value={examMode}
                onChange={(e) => setExamMode(e.target.value as ExamMode)}
              >
                <option value="EXAM">Phòng thi (nghiêm ngặt)</option>
                <option value="PRACTICE">Luyện tập (gợi ý từng bước)</option>
              </select>
            </div>
            <div>
              <label className="label">Phạm vi hiển thị</label>
              <select
                className="input text-xs"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as Visibility)}
              >
                {(Object.keys(VISIBILITY_LABELS) as Visibility[]).map((v) => (
                  <option key={v} value={v}>
                    {VISIBILITY_LABELS[v]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Chính sách xem lại</label>
              <select
                className="input text-xs"
                value={reviewPolicy}
                onChange={(e) => setReviewPolicy(e.target.value as ReviewPolicy)}
              >
                {(Object.keys(REVIEW_POLICY_LABELS) as ReviewPolicy[]).map((r) => (
                  <option key={r} value={r}>
                    {REVIEW_POLICY_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dynamic Multi-Criteria Ranking Config */}
          <RankingConfigEditor
            criteria={rankingCriteria}
            onChange={handleRankingCriteriaChange}
            enabled={leaderboardConfig.enabled}
            onEnabledChange={(nextEnabled) =>
              setLeaderboardConfig((p) => ({ ...p, enabled: nextEnabled }))
            }
          />

          <div className="grid gap-3 md:grid-cols-4 text-xs">
            <div>
              <label className="label flex items-center gap-1">
                <Lock className="h-3 w-3" /> Mật khẩu vào thi (tùy chọn)
              </label>
              <input
                type="password"
                className="input text-xs"
                value={accessPassword}
                onChange={(e) => setAccessPassword(e.target.value)}
                placeholder={isEditing ? 'Để trống = giữ nguyên' : 'Không đặt mật khẩu'}
              />
            </div>
            <div>
              <label className="label">Số lượt làm (0 = Không giới hạn)</label>
              <input
                type="number"
                min={0}
                max={100}
                className="input font-mono text-xs"
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div>
              <label className="label">Mở đề từ</label>
              <input
                type="datetime-local"
                className="input text-xs"
                value={availableFrom}
                onChange={(e) => setAvailableFrom(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Đóng đề lúc</label>
              <input
                type="datetime-local"
                className="input text-xs"
                value={availableTo}
                onChange={(e) => setAvailableTo(e.target.value)}
              />
            </div>
          </div>

          {/* Default Exam Room Theme & Student Theme Permission */}
          <div className="space-y-3 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2">
                <Palette className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
                <div>
                  <p className="font-semibold text-ink">Giao diện phòng thi mặc định của đề</p>
                  <p className="text-[11px] text-ink-muted">
                    Chọn phong cách hiển thị chuẩn cho học sinh khi mở phòng thi này.
                  </p>
                </div>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={allowStudentTheme}
                  onChange={(e) => setAllowStudentTheme(e.target.checked)}
                  className="accent-accent-600"
                />
                <span>Cho phép học sinh dùng giao diện cá nhân</span>
              </label>
            </div>

            {!allowStudentTheme && (
              <p className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-50/70 px-3 py-1.5 text-[11px] font-medium text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/35 dark:text-amber-200">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                Khóa theo giao diện chuẩn của đề — học sinh sẽ làm bài đúng với chủ đề bạn chọn bên dưới.
              </p>
            )}

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {EXAM_THEME_PRESETS.map((theme) => {
                const selected = examThemeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => setExamThemeId(theme.id)}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                      selected
                        ? 'border-accent-600 bg-accent-50/70 ring-1 ring-accent-500/35 dark:bg-accent-950/40'
                        : 'border-line bg-surface hover:bg-surface-muted'
                    }`}
                  >
                    <div
                      className="flex h-9 w-11 shrink-0 items-end justify-end rounded-lg border border-black/15 p-1"
                      style={{
                        background: `linear-gradient(135deg, ${theme.colors[0]}, ${theme.colors[1]} 55%, ${theme.colors[2]})`,
                      }}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/80"
                        style={{ backgroundColor: theme.colors[2] }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">{theme.name}</p>
                      <p className="truncate text-[10px] text-ink-muted">{theme.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { label: 'Trộn câu trong từng Phần', checked: shuffleQuestions, set: setShuffleQuestions },
              { label: 'Trộn phương án (giữ ghim)', checked: shuffleOptions, set: setShuffleOptions },
              { label: 'Trộn 4 ý a/b/c/d Đ-S', checked: shuffleTfItems, set: setShuffleTfItems },
              { label: 'Bắt buộc đăng nhập', checked: requireLogin, set: setRequireLogin },
              { label: 'Bắt buộc nhập lớp', checked: askClassName, set: setAskClassName },
            ].map((item) => (
              <label
                key={item.label}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-ink-secondary"
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          {/* Sub-Exam & Group Shuffling */}
          <div className="space-y-4 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <Layers className="mt-0.5 h-4 w-4 text-accent-600 dark:text-accent-400" />
                <div>
                  <p className="font-semibold text-ink">Cấu hình Đề con & Trộn nhóm câu hỏi</p>
                  <p className="text-[11px] text-ink-muted">
                    Tạo đề con ngẫu nhiên từ đề gốc (VD: đề gốc 100 câu → mỗi học sinh làm 40 câu) và tự quy đổi điểm chính xác.
                  </p>
                </div>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={subExamConfig.enabled}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    setSubExamConfig((prev) => ({
                      ...prev,
                      enabled,
                      question_count:
                        enabled && prev.question_count <= 0 ? questions.length : prev.question_count,
                    }));
                  }}
                />
                <span>Bật chế độ đề con</span>
              </label>
            </div>

            {subExamConfig.enabled && (
              <div className="space-y-4 border-t border-line pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSubExamConfig((p) => ({ ...p, mode: 'total' }))}
                    className={`rounded-lg border px-3 py-1.5 font-medium transition-colors ${
                      subExamConfig.mode === 'total'
                        ? 'border-accent-500 bg-accent-600 text-white'
                        : 'border-line bg-surface text-ink-secondary'
                    }`}
                  >
                    Nhập số lượng câu
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubExamConfig((p) => ({ ...p, mode: 'by_group' }))}
                    className={`rounded-lg border px-3 py-1.5 font-medium transition-colors ${
                      subExamConfig.mode === 'by_group'
                        ? 'border-accent-500 bg-accent-600 text-white'
                        : 'border-line bg-surface text-ink-secondary'
                    }`}
                  >
                    Lấy theo nhóm / Phần
                  </button>
                </div>

                {subExamConfig.mode === 'total' ? (
                  <div className="space-y-1">
                    <label className="label">Số lượng câu mỗi đề con</label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, questions.length)}
                      className="input max-w-xs font-mono text-xs"
                      value={subExamConfig.question_count}
                      onChange={(e) =>
                        setSubExamConfig((p) => ({
                          ...p,
                          question_count: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                    />
                    <p className="text-[11px] text-ink-muted">
                      Từ 1 đến tổng số câu hiện có ({questions.length} câu).
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {(['PART_I', 'PART_II', 'PART_III', 'PART_IV'] as ExamSection[]).map((sec) => {
                      const avail = sectionCounts[sec];
                      const val = getGroupCount(sec);
                      const over = val > avail;
                      return (
                        <div key={sec} className="rounded-lg border border-line bg-surface p-2.5">
                          <label className="mb-1 flex items-center justify-between text-[11px] font-medium">
                            <span>{SECTION_SHORT_LABELS[sec]}</span>
                            <span className="font-mono text-ink-muted">/{avail}</span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={avail}
                            className={`input py-1 font-mono text-xs ${over ? 'border-rose-500' : ''}`}
                            value={val}
                            onChange={(e) => setGroupCount(sec, Number(e.target.value) || 0)}
                          />
                          {over && (
                            <p className="mt-1 text-[10px] text-rose-600">Vượt quá {avail} câu</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <SectionScoringPanel
                  compact
                  title="Cấu hình tính điểm cho Đề con (theo Phần)"
                  subtitle="Thiết lập tổng điểm từng phần hoặc điểm mỗi câu cho đề con rút ngẫu nhiên."
                  value={subExamConfig.section_scoring || sectionScoring}
                  sectionCounts={subExamSectionCounts}
                  onChange={(next, val) => {
                    setSubExamConfig((prev) => ({
                      ...prev,
                      section_scoring: next,
                      total_score:
                        typeof val?.total_max_points === 'number'
                          ? val.total_max_points
                          : prev.total_score,
                    }));
                  }}
                />

                <div className="space-y-2 rounded-lg border border-line bg-surface p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={subExamConfig.fixed_questions}
                        onChange={(e) =>
                          setSubExamConfig((p) => ({ ...p, fixed_questions: e.target.checked }))
                        }
                      />
                      <span>Cố định tập câu hỏi đề con</span>
                    </label>
                    {subExamConfig.fixed_questions && (
                      <button
                        type="button"
                        onClick={handleRedrawFixed}
                        disabled={redrawingFixed}
                        className="btn-secondary px-2.5 py-1 text-[11px]"
                      >
                        <RefreshCw className={`h-3 w-3 ${redrawingFixed ? 'animate-spin' : ''}`} />
                        Rút lại bộ câu cố định
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    {subExamConfig.fixed_questions
                      ? subExamConfig.fixed_question_ids.length > 0
                        ? `Đang cố định ${subExamConfig.fixed_question_ids.length} câu — mọi thí sinh làm chung tập này.`
                        : 'Tập câu cố định sẽ được rút tự động khi lưu đề.'
                      : 'Mỗi thí sinh nhận một tập câu hỏi ngẫu nhiên khác nhau.'}
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-3 border-t border-line pt-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <p className="font-semibold text-ink-secondary">Đảo vị trí nhóm</p>
                <div className="flex flex-wrap gap-3">
                  {(['none', 'all', 'by_set'] as ShuffleGroupsMode[]).map((mode) => (
                    <label key={mode} className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="radio"
                        name="shuffle_groups"
                        checked={subExamConfig.shuffle_groups === mode}
                        onChange={() => setSubExamConfig((p) => ({ ...p, shuffle_groups: mode }))}
                      />
                      <span>{SHUFFLE_GROUPS_LABELS[mode]}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex flex-col justify-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={subExamConfig.hide_group_titles}
                    onChange={(e) =>
                      setSubExamConfig((p) => ({ ...p, hide_group_titles: e.target.checked }))
                    }
                  />
                  <span>Ẩn tiêu đề nhóm khi học sinh làm bài</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={subExamConfig.restart_numbering_per_part}
                    onChange={(e) =>
                      setSubExamConfig((p) => ({
                        ...p,
                        restart_numbering_per_part: e.target.checked,
                      }))
                    }
                  />
                  <span>Đánh số lại từ Câu 1 ở mỗi phần</span>
                </label>
              </div>
            </div>
          </div>

          {/* Main Exam Section-Based Scoring Engine (2 Modes + Visible Part II Tiers) */}
          <SectionScoringPanel
            value={sectionScoring}
            sectionCounts={sectionCounts}
            questions={questions}
            onChange={handleMainSectionScoringChange}
            onApplyToQuestions={applySectionScoringToQuestions}
          />

          {/* Anti-Cheat Configuration */}
          <div className="rounded-xl border border-line bg-surface-muted/35 p-4 text-xs">
            <div className="mb-2.5 flex items-center gap-2 font-semibold text-ink">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              <span>Cấu hình Giám sát phòng thi</span>
            </div>
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={antiCheat.enabled}
                    onChange={(e) => setAntiCheat({ ...antiCheat, enabled: e.target.checked })}
                  />
                  Bật giám sát
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={antiCheat.track_tab_switch}
                    onChange={(e) =>
                      setAntiCheat({ ...antiCheat, track_tab_switch: e.target.checked })
                    }
                  />
                  Chuyển tab
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={antiCheat.track_blur}
                    onChange={(e) => setAntiCheat({ ...antiCheat, track_blur: e.target.checked })}
                  />
                  Rời cửa sổ
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={antiCheat.require_fullscreen}
                    onChange={(e) =>
                      setAntiCheat({ ...antiCheat, require_fullscreen: e.target.checked })
                    }
                  />
                  Toàn màn hình
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={antiCheat.block_copy_context}
                    onChange={(e) =>
                      setAntiCheat({ ...antiCheat, block_copy_context: e.target.checked })
                    }
                  />
                  Chặn sao chép / dán / chuột phải
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={antiCheat.detect_devtools_shortcuts !== false}
                    onChange={(e) =>
                      setAntiCheat({
                        ...antiCheat,
                        detect_devtools_shortcuts: e.target.checked,
                      })
                    }
                  />
                  Chặn phím tắt DevTools & chụp màn hình
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={antiCheat.show_watermark !== false}
                    onChange={(e) =>
                      setAntiCheat({ ...antiCheat, show_watermark: e.target.checked })
                    }
                  />
                  Hiển thị Watermark danh tính thí sinh
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={antiCheat.enforce_single_session !== false}
                    onChange={(e) =>
                      setAntiCheat({
                        ...antiCheat,
                        enforce_single_session: e.target.checked,
                      })
                    }
                  />
                  Khóa 1 phiên duy nhất (chặn mở 2 tab/thiết bị)
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5">
                  Giới hạn cảnh báo:
                  <input
                    type="number"
                    min={0}
                    max={50}
                    className="input w-16 py-1 font-mono text-xs"
                    value={antiCheat.max_violations ?? 0}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 0;
                      setAntiCheat({ ...antiCheat, max_violations: v > 0 ? v : null });
                    }}
                  />
                </label>
                <label className="inline-flex items-center gap-1.5">
                  Ân hạn nộp bài (giây):
                  <input
                    type="number"
                    min={5}
                    max={300}
                    className="input w-16 py-1 font-mono text-xs"
                    value={antiCheat.grace_buffer_seconds ?? 15}
                    onChange={(e) => {
                      const v = Math.max(5, Math.min(300, Number(e.target.value) || 15));
                      setAntiCheat({ ...antiCheat, grace_buffer_seconds: v });
                    }}
                  />
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={antiCheat.auto_submit_on_max}
                    onChange={(e) =>
                      setAntiCheat({ ...antiCheat, auto_submit_on_max: e.target.checked })
                    }
                  />
                  Tự nộp bài khi vượt ngưỡng
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(antiCheat.strict_timer_reject_late)}
                    onChange={(e) =>
                      setAntiCheat({
                        ...antiCheat,
                        strict_timer_reject_late: e.target.checked,
                      })
                    }
                  />
                  Từ chối bài nộp trễ quá ân hạn
                </label>
              </div>
            </div>
          </div>

          {/* Creator Bounty Pool Escrow & Settlement Configuration */}
          <ExamBountyPoolPanel
            examId={isEditing ? id : undefined}
            value={bountyPool}
            lockedFunded={lockedBountyFunded}
            lockedFundedMld={lockedBountyFundedMld}
            onChange={setBountyPool}
          />

          <div className="flex items-center justify-end border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setStudioStep(2)}
              className="btn-accent text-xs"
            >
              Tiếp tục sang Bước 2: Nội dung & Phần thi
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* STEP 2: Content, Sections, Passage Groups & Direct File Import (Never Resets Step 1 Config!) */}
        <div className={studioStep === 2 ? 'space-y-6' : 'hidden'}>
          {/* Official Template Downloads + Syntax Guide Strip */}
          <div className="card border-accent-200/80 bg-accent-50/40 p-4 dark:border-accent-900/60 dark:bg-accent-950/25 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Nhập trực tiếp vào đề thi đang mở (giữ nguyên toàn bộ cấu hình Bước 1)
                </h2>
                <p className="text-xs text-ink-muted">
                  Tải tệp mẫu hoặc dùng thẻ <code className="font-mono font-semibold">[PHAN: Tên phần]</code> và{' '}
                  <code className="font-mono font-semibold">[DOAN_VAN]...[/DOAN_VAN]</code> (thêm{' '}
                  <code className="font-mono font-semibold">khoa_thu_tu</code> cho Cloze Test hoặc{' '}
                  <code className="font-mono font-semibold">shuffle=true</code> cho Đọc hiểu).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('docx-sections')}
                  disabled={downloadingTemplate !== null}
                  className="btn-accent px-3 py-1.5 text-xs"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  {downloadingTemplate === 'docx-sections'
                    ? 'Đang tải...'
                    : 'Tải file mẫu (.docx) có Phần & Bài đọc'}
                  <Download className="h-3 w-3 opacity-80" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('docx')}
                  disabled={downloadingTemplate !== null}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <FileText className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  {downloadingTemplate === 'docx' ? 'Đang tải...' : 'Word (.docx) A50'}
                  <Download className="h-3 w-3 opacity-60" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('xlsx')}
                  disabled={downloadingTemplate !== null}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  {downloadingTemplate === 'xlsx' ? 'Đang tải...' : 'Excel (.xlsx)'}
                  <Download className="h-3 w-3 opacity-60" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('json')}
                  disabled={downloadingTemplate !== null}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <FileCode2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  {downloadingTemplate === 'json' ? 'Đang tải...' : 'Dữ liệu (.json)'}
                  <Download className="h-3 w-3 opacity-60" />
                </button>
              </div>
            </div>
          </div>

          {/* 3-Way Authoring Tabs inside Step 2 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line">
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'upload' as CreatorTab, label: 'Nhập tệp thông minh (Word/Excel/PDF/Ảnh)', icon: FileUp },
                { id: 'ai' as CreatorTab, label: 'Sinh đề bằng AI', icon: Sparkles },
                { id: 'manual' as CreatorTab, label: `Biên tập trực tiếp (${questions.length})`, icon: Edit3 },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                      activeTab === t.id
                        ? 'border-accent-600 text-accent-600 dark:border-accent-400 dark:text-accent-400'
                        : 'border-transparent text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>
            {questions.length > 0 && (
              <div className="flex items-center gap-1.5 pb-2 text-xs">
                <span className="text-ink-muted">Khi nhập tệp:</span>
                <select
                  className="rounded-lg border border-line bg-surface px-2 py-1 text-xs font-medium text-ink"
                  value={importMergeMode}
                  onChange={(e) => setImportMergeMode(e.target.value as ImportMergeMode)}
                >
                  <option value="append">Nối thêm câu hỏi</option>
                  <option value="replace">Thay thế câu hỏi (giữ cấu hình)</option>
                </select>
              </div>
            )}
          </div>

        {activeTab === 'upload' && (
          <div className="card space-y-4 p-5">
            {/* Drag & Drop Zone */}
            <div
              ref={dropZoneRef}
              tabIndex={-1}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDropFile}
              onClick={() => fileRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all outline-none ${
                isDragging || uploadHighlight
                  ? 'border-accent-500 bg-accent-50/70 ring-4 ring-accent-500/20 dark:bg-accent-950/35'
                  : 'border-line-strong bg-surface-muted/40 hover:border-accent-400'
              }`}
            >
              <input
                ref={fileRef}
                type="file"
                multiple
                accept={ACCEPTED_IMPORT_EXTENSIONS}
                onChange={handleUploadFile}
                className="hidden"
              />
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-50 text-accent-600 dark:bg-accent-950/60 dark:text-accent-400">
                {parsing ? <Loader2 className="h-6 w-6 animate-spin" /> : <Upload className="h-6 w-6" />}
              </div>
              <p className="text-sm font-semibold text-ink">
                {parsing
                  ? ingestProgress?.message || 'Đang đọc và dựng cấu trúc đề thi...'
                  : 'Kéo thả 1 hoặc nhiều tệp vào đây (hoặc nhấn để chọn)'}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Hỗ trợ Word (.docx), PDF (văn bản & ảnh scan), Excel/CSV, Văn bản/Markdown, Ảnh chụp đề (.png/.jpg/.webp) và gói .zip kèm ảnh.
              </p>
              {parsing && ingestProgress && (
                <div
                  className="mt-4 w-full max-w-md space-y-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full bg-accent-600 transition-all duration-200"
                      style={{ width: `${Math.max(6, ingestProgress.percent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-ink-muted">
                    <span>{ingestProgress.percent}%</span>
                    <button
                      type="button"
                      onClick={() => ingestAbortRef.current?.abort()}
                      className="font-semibold text-rose-600 hover:underline"
                    >
                      Hủy phân tích
                    </button>
                  </div>
                </div>
              )}
            </div>

            <textarea
              className="input min-h-[150px] font-mono text-xs leading-relaxed"
              value={rawPaste}
              onChange={(e) => setRawPaste(e.target.value)}
              placeholder={`Hoặc dán trực tiếp nội dung đề thi vào đây:\nPHẦN I. TRẮC NGHIỆM NHIỀU LỰA CHỌN\nCâu 1: ...\n*A. ...\nB. ...\nPHẦN II. ĐÚNG/SAI\nCâu 1: ...\n*a) ...\nb) ...\nPHẦN III. TRẢ LỜI NGẮN\nCâu 1: ...\n@DAP_AN: 12,5`}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={autoEnrichOnImport}
                  onChange={(e) => setAutoEnrichOnImport(e.target.checked)}
                />
                Tự động dùng AI bổ sung mô tả, gợi ý và lời giải còn thiếu ngay khi đọc tệp
              </label>
              <button
                type="button"
                onClick={handleParsePasted}
                disabled={parsing}
                className="btn-accent text-xs"
              >
                <FileUp className="h-3.5 w-3.5" />
                Phân tích & Mở màn hình duyệt
              </button>
            </div>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="card space-y-4 p-5">
            <textarea
              className="input min-h-[110px]"
              value={aiTopic}
              onChange={(e) => setAiTopic(e.target.value)}
              placeholder="Mô tả chủ đề, bài học hoặc yêu cầu kiến thức..."
            />
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="label">Số câu</label>
                <input
                  type="number"
                  min={3}
                  max={30}
                  className="input w-24"
                  value={aiCount}
                  onChange={(e) => setAiCount(Number(e.target.value) || 10)}
                />
              </div>
              <div>
                <label className="label">Độ khó</label>
                <select
                  className="input w-40"
                  value={aiDifficulty}
                  onChange={(e) => setAiDifficulty(e.target.value as Difficulty)}
                >
                  <option value="easy">Nhận biết / Dễ</option>
                  <option value="medium">Thông hiểu</option>
                  <option value="hard">Vận dụng</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleGenerateAi}
                disabled={generatingAi}
                className="btn-accent"
              >
                <Sparkles className="h-4 w-4" />
                {generatingAi ? 'Đang sinh câu hỏi...' : 'Tạo bộ câu hỏi AI'}
              </button>
            </div>
          </div>
        )}

          {/* Multi-Section & Passage-Group Manager inside Step 2 */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Sections Manager */}
            <div className="card space-y-3 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <Layers className="h-4 w-4 text-accent-600" />
                  <span>Các Phần thi tùy chỉnh ({sections.length})</span>
                </div>
                <span className="text-[11px] text-ink-muted">Thẻ Word: [PHAN: Tên phần]</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  className="input flex-1 py-1.5 text-xs"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  placeholder="VD: Phần 1 — Ngữ pháp & Từ vựng"
                />
                <input
                  className="input w-44 py-1.5 text-xs"
                  value={newSectionDesc}
                  onChange={(e) => setNewSectionDesc(e.target.value)}
                  placeholder="Mô tả ngắn (tùy chọn)"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newSectionTitle.trim()) {
                      toast.warning('Nhập tên Phần thi trước khi thêm.');
                      return;
                    }
                    setDraft((prev) => addSectionToDraft(prev, newSectionTitle, newSectionDesc));
                    setNewSectionTitle('');
                    setNewSectionDesc('');
                  }}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm Phần
                </button>
              </div>
              {sections.length > 0 && (
                <div className="space-y-1.5">
                  {sections.map((sec, sIdx) => (
                    <div
                      key={sec.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-muted/40 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink">
                          {sIdx + 1}. {sec.title}{' '}
                          <span className="font-normal text-ink-muted">
                            ({sec.question_ids.length} câu)
                          </span>
                        </p>
                        {sec.description && (
                          <p className="truncate text-[11px] text-ink-muted">{sec.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1 text-[11px]">
                          <input
                            type="checkbox"
                            checked={sec.shuffle_items}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                sections: prev.sections.map((item) =>
                                  item.id === sec.id
                                    ? { ...item, shuffle_items: e.target.checked }
                                    : item
                                ),
                              }))
                            }
                          />
                          Trộn trong phần
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              sections: prev.sections
                                .filter((item) => item.id !== sec.id)
                                .map((item, i) => ({ ...item, order: i })),
                            }))
                          }
                          className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                          title="Xóa Phần thi"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Passage Groups Manager (Reading Comprehension & Cloze Test) */}
            <div className="card space-y-3 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Nhóm Bài đọc / Cloze Test ({passageGroups.length})</span>
                </div>
                <span className="text-[11px] text-ink-muted">[DOAN_VAN]...[/DOAN_VAN]</span>
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    className="input flex-1 py-1.5 text-xs"
                    value={newPassageTitle}
                    onChange={(e) => setNewPassageTitle(e.target.value)}
                    placeholder="Tiêu đề bài đọc (VD: Bài đọc 1 — Cloze Test)"
                  />
                  {sections.length > 0 && (
                    <select
                      className="input w-40 py-1.5 text-xs"
                      value={newPassageSectionId}
                      onChange={(e) => setNewPassageSectionId(e.target.value)}
                    >
                      <option value="">Không gắn phần</option>
                      {sections.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <textarea
                  className="input min-h-[68px] text-xs"
                  value={newPassageContent}
                  onChange={(e) => setNewPassageContent(e.target.value)}
                  placeholder="Nhập nội dung đoạn văn đọc hiểu hoặc đoạn điền từ (1) ____ (2) ____ (hỗ trợ Markdown & LaTeX)..."
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={newPassageShuffleInner}
                      onChange={(e) => setNewPassageShuffleInner(e.target.checked)}
                    />
                    <span>
                      {newPassageShuffleInner
                        ? 'Cho phép trộn câu con (Đọc hiểu ý chính)'
                        : 'Khóa thứ tự câu con (Cloze Test (1)...(2)...)'}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newPassageContent.trim()) {
                        toast.warning('Nhập nội dung đoạn văn trước khi thêm.');
                        return;
                      }
                      setDraft((prev) =>
                        addPassageGroupToDraft(prev, {
                          title: newPassageTitle,
                          passageContent: newPassageContent,
                          sectionId: newPassageSectionId || null,
                          shuffleInnerQuestions: newPassageShuffleInner,
                        }).state
                      );
                      setNewPassageTitle('');
                      setNewPassageContent('');
                      setNewPassageShuffleInner(false);
                      toast.success('Đã thêm nhóm Bài đọc — bạn có thể gắn các câu hỏi con ngay bên dưới!');
                    }}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" /> Thêm Bài đọc
                  </button>
                </div>
              </div>
              {passageGroups.length > 0 && (
                <div className="space-y-1.5">
                  {passageGroups.map((pg) => (
                    <div
                      key={pg.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-300/50 bg-indigo-50/40 px-3 py-2 dark:border-indigo-800/50 dark:bg-indigo-950/25"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink">
                          {pg.title}{' '}
                          <span className="font-normal text-ink-muted">
                            ({pg.question_ids.length} câu gắn liền)
                          </span>
                        </p>
                        <p className="line-clamp-1 text-[11px] text-ink-muted">
                          {pg.passage_content}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              passageGroups: prev.passageGroups.map((item) =>
                                item.id === pg.id
                                  ? {
                                      ...item,
                                      shuffle_inner_questions: !item.shuffle_inner_questions,
                                    }
                                  : item
                              ),
                            }))
                          }
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold ${
                            pg.shuffle_inner_questions
                              ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-amber-400/60 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                          }`}
                          title="Bật cho bài Đọc hiểu ý chính; Khóa cho bài Cloze Test (1)...(2)..."
                        >
                          {pg.shuffle_inner_questions ? (
                            <>
                              <Unlock className="h-3 w-3" /> Trộn câu con
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" /> Khóa Cloze
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => {
                              const nextPgs = prev.passageGroups.filter((p) => p.id !== pg.id);
                              const nextQs = prev.questions.map((q) =>
                                q.passage_id === pg.id ? { ...q, passage_id: null } : q
                              );
                              return {
                                ...prev,
                                passageGroups: nextPgs,
                                questions: nextQs,
                                passages: syncLegacyPassages(nextPgs, nextQs),
                              };
                            })
                          }
                          className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                          title="Xóa Bài đọc"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Batch Points Per Part + Questions List */}
          <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-ink">
              Danh sách câu hỏi ({questions.length})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => addQuestionByType('MCQ_SINGLE')}
                className="btn-secondary text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Phần I (MCQ)
              </button>
              <button
                type="button"
                onClick={() => addQuestionByType('TRUE_FALSE_GROUP')}
                className="btn-secondary text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Phần II (Đ/S)
              </button>
              <button
                type="button"
                onClick={() => addQuestionByType('SHORT_ANSWER')}
                className="btn-secondary text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Phần III (Trả lời ngắn)
              </button>
              <button
                type="button"
                onClick={() => addQuestionByType('ESSAY')}
                className="btn-secondary text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Phần IV (Tự luận)
              </button>
            </div>
          </div>

          {questions.length > 0 && (
            <div className="card-muted flex flex-wrap items-center gap-3 p-3.5 text-xs">
              <span className="font-semibold text-ink">Đặt điểm nhanh theo Phần:</span>
              {(['PART_I', 'PART_II', 'PART_III'] as ExamSection[]).map((sec) => {
                if (sectionCounts[sec] === 0) return null;
                return (
                  <div
                    key={sec}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1"
                  >
                    <span className="font-medium text-ink-secondary">
                      {SECTION_SHORT_LABELS[sec]} ({sectionCounts[sec]}c):
                    </span>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      className="w-14 rounded border border-line bg-surface-muted px-1.5 py-0.5 font-mono text-xs text-ink"
                      value={batchPoints[sec]}
                      onChange={(e) =>
                        setBatchPoints((p) => ({ ...p, [sec]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => applyBatchPointsForPart(sec)}
                      className="font-semibold text-accent-600 hover:underline dark:text-accent-400"
                    >
                      Áp dụng
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {questions.length === 0 ? (
            <div className="card-muted p-8 text-center text-sm text-ink-muted">
              Chưa có câu hỏi nào. Hãy nhập tệp Word/Excel/PDF, sinh đề AI hoặc thêm câu hỏi theo từng Phần ở trên.
            </div>
          ) : shouldVirtualizeQuestions ? (
            <div className="space-y-3">
              {/* Quick-jump question navigator pills for large exams (>20 questions) */}
              <div className="card-muted flex items-center gap-1.5 overflow-x-auto px-3 py-2">
                <span className="shrink-0 text-[11px] font-semibold text-ink-muted">
                  Nhảy nhanh:
                </span>
                {questions.map((q, idx) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() =>
                      questionVirtualizer.scrollToIndex(idx, {
                        align: 'start',
                        behavior: 'smooth',
                      })
                    }
                    className="inline-flex h-7 min-w-[32px] shrink-0 items-center justify-center rounded-md border border-line bg-surface px-2 font-mono text-[11px] font-semibold text-ink-secondary transition-colors hover:border-accent-500 hover:text-accent-600"
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
              <div
                ref={questionsListScrollRef}
                className="max-h-[75vh] overflow-y-auto pr-1"
              >
                <div
                  style={{
                    height: `${questionVirtualizer.getTotalSize()}px`,
                    width: '100%',
                    position: 'relative',
                  }}
                >
                  {questionVirtualizer.getVirtualItems().map((vRow) => {
                    const q = questions[vRow.index];
                    if (!q) return null;
                    return (
                      <div
                        key={q.id}
                        data-index={vRow.index}
                        ref={questionVirtualizer.measureElement}
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          transform: `translateY(${vRow.start}px)`,
                          paddingBottom: '16px',
                        }}
                      >
                        <ExamQuestionEditor
                          question={q}
                          index={vRow.index}
                          sections={sections}
                          passageGroups={passageGroups}
                          currentSectionId={questionSectionLookup.get(q.id) ?? null}
                          onAssignSection={(secId) =>
                            setDraft((prev) => assignQuestionToSection(prev, q.id, secId))
                          }
                          onAssignPassageGroup={(pgId) =>
                            setDraft((prev) => assignQuestionToPassageGroup(prev, q.id, pgId))
                          }
                          onChange={(updated) =>
                            setQuestions((prev) =>
                              prev.map((item, i) => (i === vRow.index ? updated : item))
                            )
                          }
                          onDelete={() =>
                            setQuestions((prev) => prev.filter((_, i) => i !== vRow.index))
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, idx) => (
                <ExamQuestionEditor
                  key={q.id}
                  question={q}
                  index={idx}
                  sections={sections}
                  passageGroups={passageGroups}
                  currentSectionId={questionSectionLookup.get(q.id) ?? null}
                  onAssignSection={(secId) =>
                    setDraft((prev) => assignQuestionToSection(prev, q.id, secId))
                  }
                  onAssignPassageGroup={(pgId) =>
                    setDraft((prev) => assignQuestionToPassageGroup(prev, q.id, pgId))
                  }
                  onChange={(updated) =>
                    setQuestions((prev) => prev.map((item, i) => (i === idx ? updated : item)))
                  }
                  onDelete={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                />
              ))}
            </div>
          )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setStudioStep(1)}
              className="btn-secondary text-xs"
            >
              <ArrowLeft className="h-4 w-4" /> Quay lại Bước 1 (Cấu hình)
            </button>
            <button
              type="button"
              onClick={() => setStudioStep(3)}
              className="btn-accent text-xs"
            >
              Tiếp tục sang Bước 3: Xem trước như thí sinh
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* STEP 3: Live Student-Perspective Preview & Publish */}
        {studioStep === 3 && (
          <div className="space-y-5">
            {/* Exam Room Header Simulation */}
            <div className="card relative overflow-hidden p-5">
              {antiCheat.enabled && antiCheat.show_watermark !== false && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 grid grid-cols-3 gap-6 overflow-hidden opacity-[0.06] select-none"
                >
                  {Array.from({ length: 6 }).map((_, wi) => (
                    <div
                      key={wi}
                      className="flex items-center justify-center -rotate-24 font-mono text-xs font-bold whitespace-nowrap text-ink"
                    >
                      {user?.full_name || 'Thí sinh mẫu'} · {customSlug || 'PREVIEW'}
                    </div>
                  ))}
                </div>
              )}

              <div className="relative flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="badge-accent">Xem trước góc nhìn thí sinh</span>
                    {subject && <span className="badge-neutral">{subject}</span>}
                    {grade && <span className="badge-neutral">{grade}</span>}
                    <span className="badge-neutral">{VISIBILITY_LABELS[visibility]}</span>
                  </div>
                  <h2 className="text-xl font-bold text-ink">
                    {title.trim() || 'Chưa nhập tiêu đề đề thi'}
                  </h2>
                  {description && <p className="text-xs text-ink-muted">{description}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-muted/60 px-3 py-2 font-mono font-bold text-ink">
                    <Clock className="h-4 w-4 text-accent-600" />
                    {durationMinutes === 0 ? 'Không giới hạn' : `${durationMinutes}:00`}
                  </div>
                  {antiCheat.enabled && (
                    <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-50/70 px-3 py-2 font-semibold text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/35 dark:text-amber-200">
                      <ShieldAlert className="h-4 w-4" />
                      Giám sát bật
                      {antiCheat.require_fullscreen ? ' · Toàn màn hình' : ''}
                      {antiCheat.show_watermark !== false ? ' · Watermark' : ''}
                    </div>
                  )}
                </div>
              </div>

              <div className="relative mt-4 flex flex-wrap gap-2 text-xs">
                <span className="badge-neutral">Tổng {questions.length} câu hỏi</span>
                <span className="badge-neutral">
                  {shuffleQuestions ? 'Trộn câu theo Phần & Giữ chặt Bài đọc' : 'Giữ nguyên thứ tự câu'}
                </span>
                <span className="badge-neutral">
                  {shuffleOptions ? 'Trộn phương án A/B/C/D' : 'Giữ nguyên phương án'}
                </span>
                {sections.length > 0 && (
                  <span className="badge-accent">{sections.length} Phần thi</span>
                )}
                {passageGroups.length > 0 && (
                  <span className="badge-accent">{passageGroups.length} Nhóm bài đọc</span>
                )}
              </div>
            </div>

            {/* Live Student Question & Passage Rendering */}
            {questions.length === 0 ? (
              <div className="card-muted p-8 text-center text-sm text-ink-muted">
                Đề thi chưa có câu hỏi nào. Hãy quay lại Bước 2 để nhập tệp hoặc soạn câu hỏi.
              </div>
            ) : (
              <div className="space-y-4">
                {(() => {
                  const previewSections: Array<{
                    id: string;
                    title: string;
                    description?: string;
                    qs: Question[];
                  }> =
                    sections.length > 0
                      ? [
                          ...sections.map((s) => ({
                            id: s.id,
                            title: s.title,
                            description: s.description,
                            qs: questions.filter(
                              (q) => questionSectionLookup.get(q.id) === s.id
                            ),
                          })),
                          {
                            id: '__unassigned__',
                            title: 'Câu hỏi chưa gán Phần',
                            qs: questions.filter((q) => !questionSectionLookup.has(q.id)),
                          },
                        ].filter((s) => s.qs.length > 0)
                      : (['PART_I', 'PART_II', 'PART_III', 'PART_IV'] as ExamSection[])
                          .map((sec) => ({
                            id: sec,
                            title: SECTION_LABELS[sec],
                            qs: questions.filter((q) => (q.section || 'PART_I') === sec),
                          }))
                          .filter((s) => s.qs.length > 0);

                  let runningNum = 0;
                  return previewSections.map((sec) => (
                    <div key={sec.id} className="space-y-3">
                      <div className="rounded-xl border border-accent-200 bg-accent-50/60 px-4 py-2.5 text-sm font-semibold text-accent-900 dark:border-accent-900/60 dark:bg-accent-950/35 dark:text-accent-200">
                        {sec.title} ({sec.qs.length} câu)
                        {sec.description && (
                          <p className="mt-0.5 text-xs font-normal text-ink-muted">
                            {sec.description}
                          </p>
                        )}
                      </div>

                      {sec.qs.map((q, qLocalIdx) => {
                        runningNum += 1;
                        const prevPid = qLocalIdx > 0 ? sec.qs[qLocalIdx - 1]?.passage_id : null;
                        const pg =
                          q.passage_id && q.passage_id !== prevPid
                            ? passageGroups.find((p) => p.id === q.passage_id) || null
                            : null;
                        return (
                          <div key={q.id} className="space-y-3">
                            {pg && (
                              <div className="rounded-2xl border border-indigo-300/60 bg-indigo-50/40 p-4 dark:border-indigo-800/60 dark:bg-indigo-950/25">
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-800 dark:text-indigo-200">
                                    <BookOpen className="h-4 w-4" />
                                    {pg.title}
                                  </span>
                                  <span className="badge-neutral text-[10px]">
                                    {pg.shuffle_inner_questions
                                      ? 'Trộn câu con khi thi'
                                      : 'Khóa thứ tự câu con (Cloze)'}
                                  </span>
                                </div>
                                <MathText
                                  text={pg.passage_content}
                                  block
                                  className="text-sm leading-relaxed text-ink"
                                />
                              </div>
                            )}
                            <div className="card space-y-2.5 p-4 text-sm">
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-ink px-2 py-0.5 font-mono text-xs font-bold text-ink-inverse">
                                  Câu {runningNum}
                                </span>
                                <span className="text-xs text-ink-muted">
                                  {((q.points_centi ?? 25) / 100).toFixed(2)}đ
                                </span>
                              </div>
                              <MathText text={q.content} block className="text-ink" />
                              {(q.question_type || 'MCQ_SINGLE') === 'MCQ_SINGLE' && (
                                <div className="grid gap-2 sm:grid-cols-2">
                                  {(q.options || []).map((opt, oi) => (
                                    <div
                                      key={oi}
                                      className="rounded-lg border border-line bg-surface-muted/40 px-3 py-2 text-xs text-ink-secondary"
                                    >
                                      <strong className="mr-1.5 font-mono text-ink">
                                        {optionLetter(oi)}.
                                      </strong>
                                      <MathText text={opt} />
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ));
                })()}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setStudioStep(2)}
                className="btn-secondary text-xs"
              >
                <ArrowLeft className="h-4 w-4" /> Quay lại Bước 2 (Chỉnh sửa câu hỏi)
              </button>
              <button
                type="button"
                onClick={handleSaveExam}
                disabled={saving}
                className="btn-accent"
              >
                <Save className="h-4 w-4" />
                {saving
                  ? 'Đang xuất bản...'
                  : isEditing
                  ? 'Lưu thay đổi đề thi'
                  : `Xuất bản đề thi (${questions.length} câu)`}
              </button>
            </div>
          </div>
        )}
      </div>

      {autoBuiltDraft && (
        <ExamSplitViewInspector
          draft={autoBuiltDraft}
          banks={banks}
          onClose={() => setAutoBuiltDraft(null)}
          onApplyToEditor={applySplitViewPayload}
          onPublishNow={handleSplitViewPublishNow}
          onSaveToBank={handleSaveToBank}
        />
      )}

      {publishedModal && (
        <ExamPublishSuccessModal
          open={Boolean(publishedModal)}
          examTitle={publishedModal.title}
          shareCode={publishedModal.shareCode}
          questionCount={publishedModal.questionCount}
          dashboardPath={user?.role === 'STUDENT' ? '/dashboard' : '/teacher'}
          onClose={() => {
            setPublishedModal(null);
            navigate(user?.role === 'STUDENT' ? '/dashboard' : '/teacher');
          }}
        />
      )}

      {importPreview && (
        <ImportPreviewModal
          preview={importPreview}
          banks={banks}
          existingQuestionCount={questions.length}
          onClose={() => setImportPreview(null)}
          onSaveToExam={(edited, meta, opts) => {
            const chosenMode = opts?.mergeMode ?? importMergeMode;
            setDraft((prev) =>
              mergeImportedIntoDraft(
                prev,
                {
                  metadata: meta,
                  sections: opts?.sections,
                  passage_groups: opts?.passageGroups,
                  passages: opts?.passages,
                  questions: edited,
                },
                chosenMode
              )
            );
            setStudioStep(2);
            setActiveTab('manual');
            toast.success(
              chosenMode === 'replace'
                ? `Đã thay thế bằng ${edited.length} câu hỏi mới (giữ nguyên toàn bộ cấu hình Bước 1)!`
                : `Đã nối thêm ${edited.length} câu hỏi vào đề thi (giữ nguyên toàn bộ cấu hình Bước 1)!`
            );
          }}
          onSaveToBank={handleSaveToBank}
        />
      )}

      <ExamVariantExportModal
        open={variantModalOpen}
        onClose={() => setVariantModalOpen(false)}
        examId={isEditing ? id : undefined}
        examTitle={title || 'Đề thi mới'}
        organization={organization}
        schoolYear={schoolYear}
        subject={subject}
        durationMinutes={durationMinutes}
        passages={passages}
        localExam={
          questions.length > 0
            ? {
                id: id || 'draft-exam',
                title: title || 'Đề thi mới',
                questions,
                passages,
              }
            : null
        }
      />
    </Layout>
  );
}
