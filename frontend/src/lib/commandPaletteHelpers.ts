import type { GlobalSearchResponse } from '@/lib/api';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';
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

const EXTRA_QUICK_NAV: PaletteNavDestination[] = [
  {
    id: 'nav_events',
    label: 'Sự kiện & Minigame',
    to: '/events',
    keywords: 'su kien event minigame boss raid speed blitz 2x mlc mld qua tang dua top uu dai',
    iconKey: 'quests',
  },
  {
    id: 'nav_duel',
    label: 'Đấu trường Tri thức 1v1',
    to: '/duel',
    keywords: 'duel thach dau 1v1 elo quiz dau truong',
    iconKey: 'quests',
  },
  {
    id: 'nav_compendium',
    label: 'Thư viện Vật phẩm',
    to: '/compendium',
    keywords: 'thu vien vat pham compendium bo suu tap trang phuc danh hieu',
    iconKey: 'shop',
  },
  {
    id: 'nav_market',
    label: 'Chợ Trao đổi P2P',
    to: '/market',
    keywords: 'cho trao doi p2p market mua ban vat pham giao dich',
    iconKey: 'shop',
  },
  {
    id: 'nav_leaderboards',
    label: 'Bảng Xếp Hạng',
    to: '/leaderboards',
    keywords: 'bang xep hang bxh leaderboard top dau bang vinh danh',
    iconKey: 'community',
  },
  {
    id: 'nav_career',
    label: 'Định hướng nghề nghiệp',
    to: '/career',
    keywords: 'dinh huong nghe nghiep career compass holland riasec khoi thi to hop lo trinh hoc',
    authOnly: true,
    iconKey: 'discover',
  },
  {
    id: 'nav_focus',
    label: 'Tập trung Pomodoro & Đồng hồ học trực tiếp',
    to: '/focus',
    keywords: 'tap trung pomodoro nghiem ngat dong ho ban hoc truc tiep focus lockdown nhac hoc',
    iconKey: 'discover',
  },
];

function loadQuickNavDestinationsSafe(): PaletteNavDestination[] {
  let base: PaletteNavDestination[] = [];
  if (isWasmMainReady()) {
    try {
      base = JSON.parse(getWasmSync().cmd_quick_nav_destinations_json()) as PaletteNavDestination[];
    } catch {
      base = [];
    }
  }
  const seen = new Set(base.map((d) => d.to));
  return [...base, ...EXTRA_QUICK_NAV.filter((d) => !seen.has(d.to))];
}

export const QUICK_NAV_DESTINATIONS: readonly PaletteNavDestination[] =
  loadQuickNavDestinationsSafe();

export function stripVnDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function normalizeLabUrl(rawUrl: string): string {
  if (!isWasmMainReady()) return rawUrl || '/library';
  try {
    return getWasmSync().cmd_normalize_lab_url_wasm(rawUrl);
  } catch {
    return rawUrl || '/library';
  }
}

export function detectExamCodeShortcut(
  rawQuery: string
): { code: string; url: string } | null {
  if (!isWasmMainReady()) {
    const clean = (rawQuery || '').trim().split(/[?#]/)[0].trim();
    if (/^[A-Za-z0-9_-]{4,24}$/.test(clean)) {
      return { code: clean.toUpperCase(), url: `/exam/${encodeURIComponent(clean)}` };
    }
    return null;
  }
  try {
    return JSON.parse(getWasmSync().cmd_detect_exam_code_json(rawQuery)) as {
      code: string;
      url: string;
    } | null;
  } catch {
    return null;
  }
}

export function filterQuickNavItems(
  query: string,
  isAuthenticated: boolean,
  role?: UserRole | null
): PaletteNavDestination[] {
  if (!isWasmMainReady()) return [];
  try {
    return JSON.parse(
      getWasmSync().cmd_filter_quick_nav_json(query, isAuthenticated, role || '')
    ) as PaletteNavDestination[];
  } catch {
    return [];
  }
}

export function buildGlobalSearchGroups(
  response: GlobalSearchResponse | null,
  localLabs: readonly LabManifestEntry[],
  query: string
): PaletteGroupItem[] {
  if (!isWasmMainReady()) return [];
  try {
    return JSON.parse(
      getWasmSync().cmd_build_global_search_groups_json(
        JSON.stringify(response),
        JSON.stringify(localLabs),
        query
      )
    ) as PaletteGroupItem[];
  } catch {
    return [];
  }
}
