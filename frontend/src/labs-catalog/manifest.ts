import { getWasmSync } from '@/lib/wasmRuntime';
import {
  LAB_SUBJECTS,
  toManifestEntry,
  type LabCatalogItem,
  type LabManifestEntry,
  type LabSubjectId,
} from './types';
import { cacheSubjectCatalogOffline, getCachedSubjectCatalog, getSavedLabById } from './offlineStore';
import { buildLabsWasmSearchIndex } from './wasmBridge';
import { searchIndexBuild } from '@/lib/wasm';

const SUBJECT_CACHE = new Map<LabSubjectId, LabCatalogItem[]>();
const ITEM_CACHE = new Map<string, LabCatalogItem>();
let allLoadedPromise: Promise<LabCatalogItem[]> | null = null;
let wasmIndexBuilt = false;

export const SUBJECT_DEFAULT_COUNTS: Record<LabSubjectId, number> = {
  toan: 54,
  vat_li: 54,
  hoa_hoc: 54,
  sinh_hoc: 54,
  tin_hoc: 54,
  lich_su: 54,
  dia_li: 54,
  ngu_van: 56,
  tieng_anh: 54,
};

export function getSubjectCatalogSync(subject: LabSubjectId): LabCatalogItem[] {
  const hit = SUBJECT_CACHE.get(subject);
  if (hit) return hit;
  try {
    const raw = getWasmSync().labs_get_subject_json(subject);
    const loaded = JSON.parse(raw) as LabCatalogItem[];
    if (Array.isArray(loaded) && loaded.length > 0) {
      SUBJECT_CACHE.set(subject, loaded);
      for (const item of loaded) ITEM_CACHE.set(item.id, item);
      return loaded;
    }
  } catch {
    // fall through
  }
  return [];
}

export async function loadSubjectCatalog(subject: LabSubjectId): Promise<LabCatalogItem[]> {
  const hit = SUBJECT_CACHE.get(subject);
  if (hit) return hit;
  let loaded = getSubjectCatalogSync(subject);
  if (loaded.length === 0) {
    const offline = await getCachedSubjectCatalog(subject);
    if (offline) {
      loaded = offline;
      SUBJECT_CACHE.set(subject, loaded);
      for (const item of loaded) ITEM_CACHE.set(item.id, item);
    }
  } else {
    void cacheSubjectCatalogOffline(subject, loaded);
  }
  return loaded;
}

export async function loadSubjectManifest(subject: LabSubjectId): Promise<LabManifestEntry[]> {
  const items = await loadSubjectCatalog(subject);
  return items.map(toManifestEntry);
}

export async function loadSubjectsManifest(
  subjects: readonly LabSubjectId[]
): Promise<LabManifestEntry[]> {
  const chunks = await Promise.all(subjects.map((s) => loadSubjectCatalog(s)));
  return chunks.flat().map(toManifestEntry);
}

export function getLoadedSubjects(): LabSubjectId[] {
  return [...SUBJECT_CACHE.keys()];
}

export function getLoadedManifestEntries(): LabManifestEntry[] {
  const out: LabManifestEntry[] = [];
  for (const s of LAB_SUBJECTS) {
    const items = SUBJECT_CACHE.get(s.id);
    if (items) {
      for (const it of items) out.push(toManifestEntry(it));
    }
  }
  return out;
}

export async function loadAllLabsCatalog(): Promise<LabCatalogItem[]> {
  if (allLoadedPromise) return allLoadedPromise;
  allLoadedPromise = (async () => {
    const chunks = await Promise.all(LAB_SUBJECTS.map((s) => loadSubjectCatalog(s.id)));
    const flat = chunks.flat();
    if (!wasmIndexBuilt && flat.length > 0) {
      const searchDocs = flat.map((item) => ({
        id: item.id,
        title: item.title,
        description: `${item.chapter} ${item.summary}`,
        subject: item.subject,
        grade: String(item.grade),
        engine_type: item.engine_type,
        difficulty: item.difficulty,
        tags: item.tags,
      }));
      const [mainBuilt] = await Promise.all([
        buildLabsWasmSearchIndex(searchDocs),
        searchIndexBuild('labs_v3', searchDocs).catch(() => null),
      ]);
      wasmIndexBuilt = mainBuilt;
    }
    return flat;
  })();
  return allLoadedPromise;
}

export async function loadLabsManifest(): Promise<LabManifestEntry[]> {
  const all = await loadAllLabsCatalog();
  return all.map(toManifestEntry);
}

export function inferSubjectFromLabId(labId: string): LabSubjectId | undefined {
  const lower = labId.trim().toLowerCase();
  const prefixes: Array<[string, LabSubjectId]> = [
    ['toan', 'toan'],
    ['math', 'toan'],
    ['vat_li', 'vat_li'],
    ['vatli', 'vat_li'],
    ['vat-li', 'vat_li'],
    ['phys', 'vat_li'],
    ['hoa_hoc', 'hoa_hoc'],
    ['hoahoc', 'hoa_hoc'],
    ['hoa-hoc', 'hoa_hoc'],
    ['chem', 'hoa_hoc'],
    ['sinh_hoc', 'sinh_hoc'],
    ['sinhhoc', 'sinh_hoc'],
    ['sinh-hoc', 'sinh_hoc'],
    ['bio', 'sinh_hoc'],
    ['tin_hoc', 'tin_hoc'],
    ['tinhoc', 'tin_hoc'],
    ['tin-hoc', 'tin_hoc'],
    ['cs_', 'tin_hoc'],
    ['lich_su', 'lich_su'],
    ['lichsu', 'lich_su'],
    ['lich-su', 'lich_su'],
    ['hist', 'lich_su'],
    ['dia_li', 'dia_li'],
    ['diali', 'dia_li'],
    ['dia-li', 'dia_li'],
    ['geo', 'dia_li'],
    ['ngu_van', 'ngu_van'],
    ['nguvan', 'ngu_van'],
    ['ngu-van', 'ngu_van'],
    ['lit', 'ngu_van'],
    ['tieng_anh', 'tieng_anh'],
    ['tienganh', 'tieng_anh'],
    ['tieng-anh', 'tieng_anh'],
    ['lang', 'tieng_anh'],
  ];
  for (const [pref, subj] of prefixes) {
    if (lower.startsWith(pref)) return subj;
  }
  return undefined;
}

export async function loadLabById(
  labId: string,
  subjectHint?: LabSubjectId
): Promise<LabCatalogItem | null> {
  const direct = ITEM_CACHE.get(labId);
  if (direct) return direct;

  try {
    const raw = getWasmSync().labs_get_item_json(labId);
    if (raw && raw !== 'null') {
      const parsed = JSON.parse(raw) as LabCatalogItem & { error?: string };
      if (parsed && parsed.id && !parsed.error) {
        ITEM_CACHE.set(parsed.id, parsed);
        return parsed;
      }
    }
  } catch {
    // fall through
  }

  const targetSubject = subjectHint ?? inferSubjectFromLabId(labId);
  if (targetSubject) {
    const list = await loadSubjectCatalog(targetSubject);
    const hit = list.find((i) => i.id === labId);
    if (hit) return hit;
  }

  const saved = await getSavedLabById(labId);
  if (saved) {
    ITEM_CACHE.set(saved.id, saved);
    return saved;
  }

  const all = await loadAllLabsCatalog();
  return all.find((i) => i.id === labId) ?? null;
}

export function getSubjectCountsFromManifest(
  entries: LabManifestEntry[]
): Record<LabSubjectId, number> {
  const counts: Record<LabSubjectId, number> = {
    toan: 0,
    vat_li: 0,
    hoa_hoc: 0,
    sinh_hoc: 0,
    tin_hoc: 0,
    lich_su: 0,
    dia_li: 0,
    ngu_van: 0,
    tieng_anh: 0,
  };
  for (const e of entries) {
    if (e.subject in counts) counts[e.subject] += 1;
  }
  return counts;
}
