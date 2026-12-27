import type { MotivationNextAction, MotivationSummaryResponse } from '@/lib/api';
import type { RpgLevelInfo } from '@/lib/format';
import { getWasmSync } from '@/lib/wasmRuntime';
import type { UserWallet } from '@/types';

export const TOTAL_CATALOG_FALLBACK = 1080;

export interface MotivationLoopMetrics {
  streakDays: number;
  levelInfo: RpgLevelInfo;
  mlcBalance: number;
  ownedItemsCount: number;
  totalCatalogCount: number;
  ownedCatalogPct: number;
  petId: string;
  petName: string;
  petStage: number;
  petMlcBonusPct: number;
  petExpBonusPct: number;
  petStreakShield: boolean;
  questsClaimableCount: number;
  questsCompletedToday: number;
  questsTotalToday: number;
  labsCompletedCount: number;
  examsCompletedCount: number;
  mistakesDueCount: number;
  joinedClassesCount: number;
  nextActions: MotivationNextAction[];
  source: 'server' | 'local';
}

export function buildMotivationMetrics(
  summary: MotivationSummaryResponse | null,
  wallet: UserWallet
): MotivationLoopMetrics {
  return JSON.parse(
    getWasmSync().build_motivation_metrics_json(
      JSON.stringify(summary),
      JSON.stringify(wallet)
    )
  ) as MotivationLoopMetrics;
}
