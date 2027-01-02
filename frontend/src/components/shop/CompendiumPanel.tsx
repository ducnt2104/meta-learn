import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Coins,
  Eye,
  Gem,
  Gift,
  Lock,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { ALL_SHOP_ITEMS } from '@/catalog';
import { getRarityMeta, type Rarity } from '@/catalog/types';
import {
  ACQUISITION_SOURCE_META,
  V7_EXPANDED_CATALOG,
  type AcquisitionSourceId,
} from '@/catalog/v7CatalogData';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { CategoryPreviewRenderer } from '@/effects/CategoryPreviewRenderer';
import { playSfx } from '@/effects/soundEngine';
import {
  claimCompendiumMilestoneV7,
  fetchCompendiumV7,
  getTierDisplayMetaV7,
  type CompendiumMilestone,
  type CompendiumResponseV7,
} from '@/lib/apiV7ShopSocial';
import { formatNumber } from '@/lib/format';
import { EXAM_THEME_PRESETS } from '@/types';

interface CompendiumEntryView {
  id: string;
  name: string;
  description: string;
  category: string;
  rarity: Rarity;
  source: AcquisitionSourceId;
  colors: [string, string, string];
  priceMlc: number;
  priceMld: number;
  tradeable: boolean;
}

const DEFAULT_MILESTONES: CompendiumMilestone[] = [
  { id: 'comp_10', threshold_percent: 10, title: 'Nhà Sưu Tầm Khởi Nguyên', reward_mlc: 500, reward_mld: 5, unlocked: false, claimed: false },
  { id: 'comp_25', threshold_percent: 25, title: 'Kho Báu Học Thuật', reward_mlc: 1200, reward_mld: 15, unlocked: false, claimed: false },
  { id: 'comp_50', threshold_percent: 50, title: 'Bậc Thầy Sưu Tập', reward_mlc: 2800, reward_mld: 35, reward_item_name: 'Huy Hiệu Bách Khoa Toàn Thư', unlocked: false, claimed: false },
  { id: 'comp_75', threshold_percent: 75, title: 'Huyền Thoại Thư Viện', reward_mlc: 5500, reward_mld: 75, reward_item_name: 'Khung Kim Cương Bảo Tàng', unlocked: false, claimed: false },
  { id: 'comp_100', threshold_percent: 100, title: 'Độc Tôn Siêu Việt', reward_mlc: 12000, reward_mld: 180, reward_item_name: 'Danh Hiệu Chủ Nhân Kho Báu SSS', unlocked: false, claimed: false },
];

const CATEGORY_LABELS_VI: Record<string, string> = {
  all: 'Tất cả danh mục',
  avatars: 'Ảnh đại diện',
  avatar_frames: 'Khung đại diện',
  titles: 'Danh hiệu',
  badges: 'Huy hiệu',
  backgrounds: 'Nền động',
  cursor_trails: 'Vệt con trỏ',
  ui_effects: 'Hiệu ứng giao diện',
  click_effects: 'Hiệu ứng chạm',
  task_effects: 'Hiệu ứng hoàn thành',
  sound_packs: 'Gói âm thanh',
  exam_theme: 'Phòng thi',
};

function normalizeVn(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export const CompendiumPanel: React.FC = () => {
  const { isOwned, getItemTier, applyWalletReconciliation, wallet } = useEconomy();
  const toast = useToast();

  const [serverData, setServerData] = useState<CompendiumResponseV7 | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | AcquisitionSourceId>('all');
  const [rarityFilter, setRarityFilter] = useState<'all' | Rarity>('all');
  const [ownedFilter, setOwnedFilter] = useState<'all' | 'owned' | 'unowned'>('all');
  const [visibleLimit, setVisibleLimit] = useState(36);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<CompendiumEntryView | null>(null);
  const [previewTier, setPreviewTier] = useState(1);

  const loadCompendium = useCallback(async (force = false) => {
    const res = await fetchCompendiumV7(force);
    if (res) setServerData(res);
  }, []);

  useEffect(() => {
    void loadCompendium(false);
  }, [loadCompendium]);

  const allItems = useMemo<CompendiumEntryView[]>(() => {
    const map = new Map<string, CompendiumEntryView>();

    for (const item of ALL_SHOP_ITEMS) {
      map.set(item.id, {
        id: item.id,
        name: item.name,
        description: item.description,
        category: item.category,
        rarity: item.rarity,
        source: 'shop',
        colors: ['#4F46E5', '#0EA5E9', '#EC4899'],
        priceMlc: item.price,
        priceMld: 0,
        tradeable: item.rarity === 'legendary' || item.rarity === 'mythic' || item.rarity === 'supreme',
      });
    }

    for (const ex of EXAM_THEME_PRESETS) {
      map.set(ex.id, {
        id: ex.id,
        name: ex.name,
        description: ex.description,
        category: 'exam_theme',
        rarity: ex.rarity,
        source: ex.priceMlc === 0 ? 'shop' : 'bundle',
        colors: ex.colors,
        priceMlc: ex.priceMlc,
        priceMld: 0,
        tradeable: false,
      });
    }

    for (const v7 of V7_EXPANDED_CATALOG) {
      map.set(v7.id, {
        id: v7.id,
        name: v7.name,
        description: v7.description,
        category: v7.category,
        rarity: v7.rarity,
        source: v7.acquisition_source,
        colors: v7.colors,
        priceMlc: v7.price_mlc,
        priceMld: v7.price_mld,
        tradeable: v7.tradeable,
      });
    }

    if (Array.isArray(serverData?.items)) {
      for (const s of serverData.items) {
        if (!s?.id || map.has(s.id)) continue;
        map.set(s.id, {
          id: s.id,
          name: s.name || s.id,
          description: s.description || 'Vật phẩm đặc biệt trong hệ thống MetaLearn AI.',
          category: s.category || 'badges',
          rarity: (s.rarity as Rarity) || 'rare',
          source: (s.acquisition_source as AcquisitionSourceId) || 'shop',
          colors: s.colors || ['#6366F1', '#38BDF8', '#F59E0B'],
          priceMlc: s.price_mlc ?? 0,
          priceMld: s.price_mld ?? 0,
          tradeable: Boolean(s.tradeable),
        });
      }
    }

    return Array.from(map.values());
  }, [serverData?.items]);

  const ownedCount = useMemo(
    () => allItems.filter((it) => it.priceMlc === 0 && it.priceMld === 0 && it.source === 'shop' ? true : isOwned(it.id)).length,
    [allItems, isOwned]
  );
  const collectionPct = useMemo(() => {
    if (typeof serverData?.collection_percent === 'number' && serverData.collection_percent > 0) {
      return Math.min(100, Math.round(serverData.collection_percent * 10) / 10);
    }
    if (allItems.length === 0) return 0;
    return Math.round((ownedCount / allItems.length) * 1000) / 10;
  }, [serverData?.collection_percent, ownedCount, allItems.length]);

  const milestones = useMemo<CompendiumMilestone[]>(() => {
    const base =
      Array.isArray(serverData?.milestones) && serverData.milestones.length > 0
        ? serverData.milestones
        : DEFAULT_MILESTONES;
    return base.map((m) => ({
      ...m,
      unlocked: m.unlocked || collectionPct >= m.threshold_percent,
    }));
  }, [serverData?.milestones, collectionPct]);

  const filteredItems = useMemo(() => {
    const q = normalizeVn(search);
    return allItems.filter((it) => {
      const owned = (it.priceMlc === 0 && it.priceMld === 0 && it.source === 'shop') || isOwned(it.id);
      if (categoryFilter !== 'all' && it.category !== categoryFilter) return false;
      if (sourceFilter !== 'all' && it.source !== sourceFilter) return false;
      if (rarityFilter !== 'all' && it.rarity !== rarityFilter) return false;
      if (ownedFilter === 'owned' && !owned) return false;
      if (ownedFilter === 'unowned' && owned) return false;
      if (q) {
        const hay = normalizeVn(`${it.name} ${it.description} ${ACQUISITION_SOURCE_META[it.source]?.label || ''}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, categoryFilter, sourceFilter, rarityFilter, ownedFilter, search, isOwned]);

  const handleClaimMilestone = async (m: CompendiumMilestone) => {
    if (claimingId || m.claimed || !m.unlocked) return;
    setClaimingId(m.id);
    try {
      const res = await claimCompendiumMilestoneV7(m.id);
      applyWalletReconciliation(res);
      playSfx('unlock');
      toast.success(`Đã nhận thưởng mốc sưu tầm ${m.threshold_percent}% (+${m.reward_mlc} MLC${m.reward_mld ? ` & +${m.reward_mld} MLD` : ''})!`);
      await loadCompendium(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể nhận thưởng mốc này lúc này.');
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Collection Progress & Milestones Header */}
      <section className="rounded-3xl border border-indigo-500/35 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/25 px-3 py-0.5 text-[11px] font-bold text-indigo-200">
              <BookOpen className="h-3.5 w-3.5" /> Thư Viện Vật Phẩm Toàn Hệ Thống
            </span>
            <h2 className="text-xl font-extrabold">
              Tiến độ Sưu tầm: {ownedCount} / {allItems.length} vật phẩm ({collectionPct}%)
            </h2>
            <p className="text-xs text-slate-300">
              Khám phá mọi vật phẩm từ Cửa hàng, Bộ Chủ Đề, Triệu hồi, Rương, Thẻ Học Tập Tháng, Sự kiện và Phù hiệu Giáo viên.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-right">
            <p className="text-[11px] text-indigo-200">Độ hoàn thiện</p>
            <p className="font-mono text-2xl font-extrabold text-amber-300">{collectionPct}%</p>
          </div>
        </div>

        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 via-indigo-400 to-amber-300 transition-all duration-500"
            style={{ width: `${Math.min(100, collectionPct)}%` }}
          />
        </div>

        {/* Milestone Reward Strip */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {milestones.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col justify-between rounded-2xl border p-3 ${
                m.claimed
                  ? 'border-emerald-400/40 bg-emerald-500/15'
                  : m.unlocked
                  ? 'border-amber-400/60 bg-amber-500/15'
                  : 'border-white/10 bg-white/5'
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-amber-300">Mốc {m.threshold_percent}%</span>
                  {m.claimed && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                </div>
                <p className="mt-0.5 text-xs font-bold text-white">{m.title}</p>
                <p className="mt-1 font-mono text-[11px] text-slate-200">
                  +{formatNumber(m.reward_mlc)} MLC{m.reward_mld > 0 ? ` · +${formatNumber(m.reward_mld)} MLD` : ''}
                </p>
                {m.reward_item_name && (
                  <p className="mt-0.5 text-[10px] text-fuchsia-200">✦ {m.reward_item_name}</p>
                )}
              </div>
              <div className="mt-2.5">
                {m.claimed ? (
                  <span className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-emerald-500/25 py-1.5 text-[11px] font-bold text-emerald-200">
                    <Check className="h-3.5 w-3.5" /> Đã nhận
                  </span>
                ) : m.unlocked ? (
                  <button
                    type="button"
                    disabled={claimingId === m.id}
                    onClick={() => void handleClaimMilestone(m)}
                    className="inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-lg bg-amber-400 px-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    {claimingId === m.id ? 'Đang nhận...' : 'Nhận thưởng'}
                  </button>
                ) : (
                  <span className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-white/10 py-1.5 text-[11px] font-medium text-slate-300">
                    <Lock className="h-3 w-3" /> Chưa đạt
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Filters */}
      <div className="card space-y-3 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleLimit(36);
              }}
              placeholder="Tìm vật phẩm theo tên, bộ sưu tập, nguồn nhận..."
              className="input min-h-[42px] pl-9 text-xs"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setVisibleLimit(36);
            }}
            aria-label="Lọc danh mục thư viện"
            className="h-[42px] rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink"
          >
            {Object.entries(CATEGORY_LABELS_VI).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value as 'all' | AcquisitionSourceId);
              setVisibleLimit(36);
            }}
            aria-label="Lọc nguồn sở hữu"
            className="h-[42px] rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink"
          >
            <option value="all">Nguồn nhận: Tất cả</option>
            {(Object.keys(ACQUISITION_SOURCE_META) as AcquisitionSourceId[]).map((src) => (
              <option key={src} value={src}>
                {ACQUISITION_SOURCE_META[src].label}
              </option>
            ))}
          </select>

          <select
            value={rarityFilter}
            onChange={(e) => {
              setRarityFilter(e.target.value as 'all' | Rarity);
              setVisibleLimit(36);
            }}
            aria-label="Lọc độ hiếm thư viện"
            className="h-[42px] rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink"
          >
            <option value="all">Độ hiếm: Tất cả</option>
            <option value="common">Phổ thông (C)</option>
            <option value="rare">Hiếm (R)</option>
            <option value="epic">Sử thi (SR)</option>
            <option value="legendary">Huyền thoại (S)</option>
            <option value="mythic">Thần thoại (SS)</option>
            <option value="supreme">Siêu Việt (SSS)</option>
            <option value="limited">Độc Bản Hữu Hạn</option>
          </select>

          <select
            value={ownedFilter}
            onChange={(e) => setOwnedFilter(e.target.value as 'all' | 'owned' | 'unowned')}
            aria-label="Lọc trạng thái sở hữu"
            className="h-[42px] rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink"
          >
            <option value="all">Tất cả ({allItems.length})</option>
            <option value="owned">Đã sở hữu ({ownedCount})</option>
            <option value="unowned">Chưa sở hữu ({Math.max(0, allItems.length - ownedCount)})</option>
          </select>
        </div>
        <p className="text-[11px] text-ink-muted">
          Hiển thị <strong>{Math.min(visibleLimit, filteredItems.length)}</strong> / {filteredItems.length} vật phẩm phù hợp.
        </p>
      </div>

      {/* Compendium Grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filteredItems.slice(0, visibleLimit).map((item) => {
          const owned = (item.priceMlc === 0 && item.priceMld === 0 && item.source === 'shop') || isOwned(item.id);
          const tier = owned ? getItemTier(item.id) : 1;
          const tierMeta = getTierDisplayMetaV7(tier);
          const rm = getRarityMeta(item.rarity);
          const srcMeta = ACQUISITION_SOURCE_META[item.source] ?? ACQUISITION_SOURCE_META.shop;

          return (
            <article
              key={item.id}
              className={`card flex flex-col justify-between p-3.5 transition-all hover:border-line-strong ${
                owned ? 'ring-1 ring-emerald-500/40' : 'opacity-90'
              }`}
              style={{ borderColor: rm.borderColor }}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: rm.bgTint, color: rm.color }}
                  >
                    {rm.label}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${srcMeta.badgeCls}`}>
                    {srcMeta.shortLabel}
                  </span>
                </div>

                <div className="relative">
                  <CategoryPreviewRenderer
                    itemId={item.id}
                    name={item.name}
                    category={item.category}
                    rarity={item.rarity}
                    colors={item.colors}
                    tier={tier}
                    active={owned}
                    reduceMotion={false}
                    graphicsTier={4}
                    currentUserAvatarId={wallet.equipped.avatar}
                    currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
                  />
                  {owned ? (
                    <span className="absolute right-2 top-2 z-10 inline-flex items-center gap-0.5 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10px] font-bold text-white">
                      <Check className="h-3 w-3" /> {tier >= 2 ? tierMeta.short : 'Đã có'}
                    </span>
                  ) : (
                    <span className="absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white">
                      <Lock className="h-3 w-3" />
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="truncate text-sm font-bold text-ink" title={item.name}>
                    {item.name}
                  </h3>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">{item.description}</p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                <div className="min-w-0 truncate text-[11px] font-semibold text-ink-secondary">
                  {item.priceMlc > 0 || item.priceMld > 0 ? (
                    <span className="inline-flex items-center gap-1 font-mono">
                      {item.priceMlc > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-amber-600">
                          <Coins className="h-3 w-3" />
                          {formatNumber(item.priceMlc)}
                        </span>
                      )}
                      {item.priceMld > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-sky-600">
                          <Gem className="h-3 w-3" />
                          {item.priceMld}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span>{srcMeta.label}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewItem(item);
                    setPreviewTier(tier);
                  }}
                  className="btn-secondary min-h-[36px] shrink-0 px-2.5 text-[11px] font-semibold"
                >
                  <Eye className="h-3.5 w-3.5" /> Xem trước
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filteredItems.length > visibleLimit && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleLimit((v) => v + 36)}
            className="btn-secondary min-h-[44px] px-6 text-xs font-bold"
          >
            Tải thêm vật phẩm ({filteredItems.length - visibleLimit} còn lại)
          </button>
        </div>
      )}

      {/* Live 2D/3D Tier 1..7 Preview Modal */}
      {previewItem && (
        <div
          style={{ zIndex: 'var(--z-modal, 50)' }}
          className="fixed inset-0 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewItem(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-accent-600">
                  {CATEGORY_LABELS_VI[previewItem.category] || 'Vật phẩm'}
                </p>
                <h3 className="truncate text-base font-extrabold text-ink">{previewItem.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Đóng xem trước"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-4">
              <CategoryPreviewRenderer
                itemId={previewItem.id}
                name={previewItem.name}
                category={previewItem.category}
                rarity={previewItem.rarity}
                colors={previewItem.colors}
                tier={previewTier}
                active
                reduceMotion={false}
                graphicsTier={5}
                currentUserAvatarId={wallet.equipped.avatar}
                currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
              />

              <div>
                <p className="mb-1.5 text-xs font-bold text-ink">Xem thử hào quang theo Bậc (1 → 7)</p>
                <div className="grid grid-cols-7 gap-1">
                  {[1, 2, 3, 4, 5, 6, 7].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPreviewTier(t)}
                      className={`min-h-[36px] rounded-lg border text-xs font-extrabold transition-colors ${
                        previewTier === t
                          ? 'border-fuchsia-500 bg-fuchsia-600 text-white'
                          : 'border-line bg-surface-muted/50 text-ink hover:bg-surface-muted'
                      }`}
                    >
                      B{t}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-xs leading-relaxed text-ink-secondary">{previewItem.description}</p>

              <div className="rounded-xl border border-line bg-surface-muted/40 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-bold text-ink">
                  <Award className="h-4 w-4 text-accent-600" />
                  Nguồn sở hữu: {ACQUISITION_SOURCE_META[previewItem.source]?.label}
                </p>
                <p className="mt-1 text-ink-muted">
                  {ACQUISITION_SOURCE_META[previewItem.source]?.hint}
                </p>
                {previewItem.tradeable && (
                  <p className="mt-1.5 flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" /> Hỗ trợ niêm yết & trao đổi trên Chợ P2P
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CompendiumPanel;
