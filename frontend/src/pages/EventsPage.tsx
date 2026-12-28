import React from 'react';
import { Flame } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { EventsHubContent } from '@/components/shop/EventsHubContent';

export const EventsPage: React.FC = () => {
  return (
    <Layout>
      <div className="space-y-5 pb-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold text-ink">
              <Flame className="h-6 w-6 text-amber-500" />
              Sự kiện MetaLearn
            </h1>
            <p className="mt-0.5 text-xs text-ink-muted">
              Cập nhật trực tiếp các sự kiện nhân đôi thưởng, đua top luyện đề và kho báu giới hạn toàn máy chủ.
            </p>
          </div>
        </header>

        <EventsHubContent />
      </div>
    </Layout>
  );
};

export default EventsPage;
