import type { Question, QuestionMediaBlock } from '@/types';
import { getWasmSync } from './wasmRuntime';

export function extractExamMediaTags(input: string): {
  cleanText: string;
  blocks: QuestionMediaBlock[];
} {
  return JSON.parse(getWasmSync().extract_exam_media_tags_json(input || '')) as {
    cleanText: string;
    blocks: QuestionMediaBlock[];
  };
}

export function enrichQuestionsWithMediaTags(questions: Question[]): Question[] {
  return JSON.parse(
    getWasmSync().enrich_questions_media_tags_json(JSON.stringify(questions))
  ) as Question[];
}
