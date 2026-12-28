import React from 'react';
import { Flame } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { EventMinigamesHub } from '@/components/events/EventMinigamesHub';
import { EventsHubContent } from '@/components/shop/EventsHubContent';

export const EventsPage: React.FC = () => {
  return (
    <Layout>
      <div className="space-y-6 pb-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold text-ink">
              <Flame className="h-6 w-6 text-amber-500" />
              Sự kiện & Minigame MetaLearn
            </h1>
            <p className="mt-0.5 text-xs text-ink-muted">
              Tham gia Đấu Trường Tốc Độ, Săn Boss Kiến Thức Toàn Server, Chuỗi Bất Bại và nhận thưởng sự kiện trực tiếp.
            </p>
          </div>
        </header>

        <EventMinigamesHub />

        <div className="border-t border-line pt-5">
          <EventsHubContent />
        </div>
      </div>
    </Layout>
  );
};

export default EventsPage;
