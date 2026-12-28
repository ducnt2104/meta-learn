import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { Rarity } from '@/catalog/types';
import type { ShopCurrencyFilter } from '@/lib/apiV6Shop';

export type ShopOwnershipFilter = 'all' | 'owned' | 'unowned' | 'equipped';
export type ShopSortOption = 'popular' | 'price_asc' | 'price_desc' | 'newest';

interface ShopFilterBottomSheetProps {
  open: boolean;
  onClose: () => void;
  rarityFilter: 'all' | Rarity;
  onRarityChange: (next: 'all' | Rarity) => void;
  ownershipFilter: ShopOwnershipFilter;
  onOwnershipChange: (next: ShopOwnershipFilter) => void;
  currencyFilter?: ShopCurrencyFilter;
  onCurrencyChange?: (next: ShopCurrencyFilter) => void;
  sortBy: ShopSortOption;
  onSortChange: (next: ShopSortOption) => void;
  onReset: () => void;
}

const RARITY_CHOICES: Array<{ id: 'all' | Rarity; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'common', label: 'C · Phổ thông' },
  { id: 'rare', label: 'R · Hiếm' },
  { id: 'epic', label: 'SR · Sử thi' },
  { id: 'legendary', label: 'S · Huyền thoại' },
  { id: 'mythic', label: 'SS · Thần thoại' },
  { id: 'supreme', label: 'SSS · Chí tôn' },
  { id: 'limited', label: 'Hữu hạn · LIMITED' },
];

const OWNERSHIP_CHOICES: Array<{ id: ShopOwnershipFilter; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'unowned', label: 'Chưa sở hữu' },
  { id: 'owned', label: 'Đã sở hữu' },
  { id: 'equipped', label: 'Đang dùng' },
];

const CURRENCY_CHOICES: Array<{ id: ShopCurrencyFilter; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'mlc', label: 'Chỉ MLC' },
  { id: 'mld', label: 'Có MLD' },
  { id: 'free', label: 'Miễn phí' },
];

const SORT_CHOICES: Array<{ id: ShopSortOption; label: string }> = [
  { id: 'popular', label: 'Nổi bật' },
  { id: 'price_asc', label: 'Giá thấp → cao' },
  { id: 'price_desc', label: 'Giá cao → thấp' },
  { id: 'newest', label: 'Độ hiếm cao nhất' },
];

export function ShopFilterBottomSheet({
  open,
  onClose,
  rarityFilter,
  onRarityChange,
  ownershipFilter,
  onOwnershipChange,
  currencyFilter = 'all',
  onCurrencyChange,
  sortBy,
  onSortChange,
  onReset,
}: ShopFilterBottomSheetProps) {
  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[90] flex items-end bg-zinc-950/55 md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Bộ lọc Cửa hàng"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up max-h-[85vh] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink">
            <SlidersHorizontal className="h-4 w-4 text-accent-600" />
            Bộ lọc & Sắp xếp
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
            aria-label="Đóng bộ lọc"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 text-xs">
          {/* Độ hiếm 7 cấp AAA */}
          <section className="space-y-2">
            <p className="font-semibold text-ink-secondary">Độ hiếm (C → SSS / Hữu hạn)</p>
            <div className="flex flex-wrap gap-2">
              {RARITY_CHOICES.map((opt) => {
                const active = rarityFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onRarityChange(opt.id)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 font-semibold transition-colors ${
                      active
                        ? 'border-accent-600 bg-accent-600 text-white'
                        : 'border-line bg-surface-muted/50 text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tiền tệ */}
          {onCurrencyChange && (
            <section className="space-y-2">
              <p className="font-semibold text-ink-secondary">Tiền tệ</p>
              <div className="grid grid-cols-2 gap-2">
                {CURRENCY_CHOICES.map((opt) => {
                  const active = currencyFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onCurrencyChange(opt.id)}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 font-semibold transition-colors ${
                        active
                          ? 'border-accent-600 bg-accent-600 text-white'
                          : 'border-line bg-surface-muted/50 text-ink-secondary hover:bg-surface-muted'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Trạng thái sở hữu */}
          <section className="space-y-2">
            <p className="font-semibold text-ink-secondary">Trạng thái</p>
            <div className="grid grid-cols-2 gap-2">
              {OWNERSHIP_CHOICES.map((opt) => {
                const active = ownershipFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onOwnershipChange(opt.id)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 font-semibold transition-colors ${
                      active
                        ? 'border-accent-600 bg-accent-600 text-white'
                        : 'border-line bg-surface-muted/50 text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Sắp xếp */}
          <section className="space-y-2">
            <p className="font-semibold text-ink-secondary">Sắp xếp theo</p>
            <div className="grid grid-cols-2 gap-2">
              {SORT_CHOICES.map((opt) => {
                const active = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSortChange(opt.id)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 font-semibold transition-colors ${
                      active
                        ? 'border-accent-600 bg-accent-600 text-white'
                        : 'border-line bg-surface-muted/50 text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="mt-6 flex items-center gap-2.5 border-t border-line pt-4">
          <button
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className="btn-secondary min-h-[44px] flex-1 text-xs font-semibold"
          >
            <RotateCcw className="h-4 w-4" />
            Đặt lại
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn-accent min-h-[44px] flex-1 text-xs font-semibold"
          >
            Xem kết quả
          </button>
        </div>
      </div>
    </div>
  );
}
