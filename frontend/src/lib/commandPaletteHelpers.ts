import type { GlobalSearchResponse } from '@/lib/api';
import { getWasmSync } from '@/lib/wasmRuntime';
import type { LabManifestEntry } from '@/labs-catalog/types';
import type { UserRole } from '@/types';

export type PaletteGroupId =
  | 'lessons'
  | 'public_exams'
  | 'my_exams'
  | 'classes'
  | 'shop_items'
  | 'chat_rooms'
  | 'navigation'
  | 'utilities';

export interface PaletteNavDestination {
  id: string;
  label: string;
  to: string;
  keywords: string;
  authOnly?: boolean;
  roles?: UserRole[];
  iconKey:
    | 'dashboard'
    | 'profile'
    | 'community'
    | 'discover'
    | 'requests'
    | 'classes'
    | 'chat'
    | 'inbox'
    | 'library'
    | 'learn'
    | 'studio'
    | 'mistakes'
    | 'quests'
    | 'exams_public'
    | 'exams_mine'
    | 'exams_code'
    | 'exams_history'
    | 'exams_new'
    | 'banks'
    | 'shop'
    | 'settings'
    | 'guide'
    | 'about'
    | 'teacher'
    | 'admin';
}

export interface PaletteGroupItem {
  id: string;
  groupId: PaletteGroupId;
  groupLabel: string;
  label: string;
  meta?: string;
  url: string;
  badge?: string;
}

export const GROUP_LABELS: Record<PaletteGroupId, string> = {
  lessons: 'Bài học & Mô phỏng',
  public_exams: 'Đề thi Công khai & Mã đề',
  my_exams: 'Đề tôi đã tạo',
  classes: 'Lớp học',
  shop_items: 'Vật phẩm Cửa hàng',
  chat_rooms: 'Phòng Chat',
  navigation: 'Điều hướng nhanh',
  utilities: 'Tiện ích nhanh',
};

export const QUICK_NAV_DESTINATIONS: readonly PaletteNavDestination[] = JSON.parse(
  getWasmSync().cmd_quick_nav_destinations_json()
) as PaletteNavDestination[];

export function stripVnDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function normalizeLabUrl(rawUrl: string): string {
  return getWasmSync().cmd_normalize_lab_url_wasm(rawUrl);
}

export function detectExamCodeShortcut(
  rawQuery: string
): { code: string; url: string } | null {
  return JSON.parse(getWasmSync().cmd_detect_exam_code_json(rawQuery)) as {
    code: string;
    url: string;
  } | null;
}

export function filterQuickNavItems(
  query: string,
  isAuthenticated: boolean,
  role?: UserRole | null
): PaletteNavDestination[] {
  return JSON.parse(
    getWasmSync().cmd_filter_quick_nav_json(query, isAuthenticated, role || '')
  ) as PaletteNavDestination[];
}

export function buildGlobalSearchGroups(
  response: GlobalSearchResponse | null,
  localLabs: readonly LabManifestEntry[],
  query: string
): PaletteGroupItem[] {
  return JSON.parse(
    getWasmSync().cmd_build_global_search_groups_json(
      JSON.stringify(response),
      JSON.stringify(localLabs),
      query
    )
  ) as PaletteGroupItem[];
}
