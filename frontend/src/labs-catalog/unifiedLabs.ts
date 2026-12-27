import { getWasmSync } from '@/lib/wasmRuntime';
import type { LabDifficulty, LabEngineType, LabManifestEntry, LabSubjectId } from './types';

export interface UnifiedLabMode {
  labId: string;
  shortLabel: string;
  entry: LabManifestEntry;
}

export interface UnifiedLabGroup {
  id: string;
  subject: LabSubjectId;
  title: string;
  subtitle: string;
  summary: string;
  engine_type: LabEngineType;
  grades: number[];
  difficulty: LabDifficulty;
  modes: UnifiedLabMode[];
  tags: string[];
  curated: boolean;
}

export function buildUnifiedLabGroups(entries: LabManifestEntry[]): UnifiedLabGroup[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const raw = getWasmSync().labs_build_unified_groups_json(JSON.stringify(entries));
  return JSON.parse(raw) as UnifiedLabGroup[];
}

export function findUnifiedGroupByLabId(
  groups: UnifiedLabGroup[],
  labId: string
): UnifiedLabGroup | undefined {
  return groups.find((g) => g.modes.some((m) => m.labId === labId));
}
