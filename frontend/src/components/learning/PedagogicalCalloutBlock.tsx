import React, { useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Check,
  Copy,
  Lightbulb,
  Zap,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import type { PedagogicalCallout } from '@/curriculum/types';

const CALLOUT_META: Record<
  PedagogicalCallout['kind'],
  {
    badge: string;
    Icon: React.ComponentType<{ className?: string }>;
    wrapperCls: string;
    badgeCls: string;
  }
> = {
  formula: {
    badge: 'Định nghĩa & Công thức trọng tâm',
    Icon: BookMarked,
    wrapperCls:
      'border-l-4 border-l-accent-600 border-y border-r border-accent-500/30 bg-accent-500/5',
    badgeCls: 'bg-accent-500/15 text-accent-700 dark:text-accent-300',
  },
  intuition: {
    badge: 'Bản chất & Ví dụ đời sống',
    Icon: Lightbulb,
    wrapperCls:
      'border-l-4 border-l-emerald-500 border-y border-r border-emerald-500/30 bg-emerald-500/5',
    badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  trap: {
    badge: 'Lỗi sai thường gặp · Bẫy đề thi',
    Icon: AlertTriangle,
    wrapperCls:
      'border-l-4 border-l-amber-500 border-y border-r border-amber-500/35 bg-amber-500/10',
    badgeCls: 'bg-amber-500/20 text-amber-800 dark:text-amber-300',
  },
  tip: {
    badge: 'Mẹo giải nhanh & Tư duy ngược',
    Icon: Zap,
    wrapperCls:
      'border-l-4 border-l-violet-500 border-y border-r border-violet-500/30 bg-violet-500/5',
    badgeCls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  },
};

export const PedagogicalCalloutBlock: React.FC<{ callout: PedagogicalCallout }> = ({
  callout,
}) => {
  const [copied, setCopied] = useState(false);
  const meta = CALLOUT_META[callout.kind] || CALLOUT_META.intuition;
  const Icon = meta.Icon;

  const handleCopyFormula = async () => {
    const text = callout.copyableFormula || callout.content;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard denial in restricted contexts
    }
  };

  return (
    <aside className={`rounded-2xl p-4 sm:p-5 ${meta.wrapperCls}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${meta.badgeCls}`}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" />
          {meta.badge}
        </span>

        {callout.kind === 'formula' && (
          <button
            type="button"
            onClick={() => void handleCopyFormula()}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-secondary transition-colors hover:border-accent-500 hover:text-ink"
            title="Sao chép công thức"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Đã chép
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Chép công thức
              </>
            )}
          </button>
        )}
      </div>

      <h4 className="text-sm font-bold text-ink">
        <MathText text={callout.title} />
      </h4>
      <div className="mt-1.5 overflow-x-auto text-[15px] leading-[1.7] text-ink-secondary">
        <MathText text={callout.content} block />
      </div>
    </aside>
  );
};
