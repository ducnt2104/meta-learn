import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

export type HandbookChapterId =
  | 'bat-dau-nhanh'
  | 'man-hinh-tinh-nang'
  | 'ai-va-toi-uu'
  | 'coin-va-cua-hang'
  | 'phim-tat-offline-faq';

export type HandbookChapterIcon = 'Compass' | 'LayoutGrid' | 'Sparkles' | 'Coins' | 'Keyboard';

export interface HandbookSpotlightLink {
  route: string;
  tourId: string;
  title?: string;
  description: string;
  tip?: string;
  interactive?: boolean;
}

export interface HandbookTopic {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  tip?: string;
  keywords: string[];
  spotlight?: HandbookSpotlightLink;
}

export interface HandbookChapter {
  id: HandbookChapterId;
  order: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  icon: HandbookChapterIcon;
  estimatedMinutes: number;
  topics: HandbookTopic[];
}

export interface HandbookSearchMatch {
  chapterId: HandbookChapterId;
  chapterTitle: string;
  chapterShortTitle: string;
  chapterOrder: number;
  topic: HandbookTopic;
  score: number;
  matchedFields: Array<'title' | 'summary' | 'keywords' | 'steps'>;
}

function loadHandbookChaptersSafe(): HandbookChapter[] {
  if (!isWasmMainReady()) return [];
  try {
    return JSON.parse(getWasmSync().handbook_chapters_json()) as HandbookChapter[];
  } catch {
    return [];
  }
}

export const HANDBOOK_CHAPTERS: HandbookChapter[] = loadHandbookChaptersSafe();

export const TOTAL_HANDBOOK_CHAPTERS = HANDBOOK_CHAPTERS.length;

const CHAPTER_MAP = new Map<string, HandbookChapter>(HANDBOOK_CHAPTERS.map((ch) => [ch.id, ch]));

export function getHandbookChapterById(id: string): HandbookChapter | undefined {
  return CHAPTER_MAP.get(id);
}

export function fuzzySearchHandbook(query: string): HandbookSearchMatch[] {
  const trimmed = (query || '').trim();
  if (!trimmed || !isWasmMainReady()) return [];
  try {
    return JSON.parse(getWasmSync().handbook_search_json(trimmed)) as HandbookSearchMatch[];
  } catch {
    return [];
  }
}
