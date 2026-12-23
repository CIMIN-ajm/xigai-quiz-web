import React, { useMemo } from 'react';
import { BookOpen, X } from 'lucide-react';
import { CHAPTER_MAP } from '../data/chapters';
import type { ChapterReview, ReviewProgressRecord } from '../types/quiz';
import { ChapterReviewContent } from './ChapterReviewContent';
import type { EnrichedConfusionCard } from './ConfusionDrawer';

interface ChapterReviewDrawerProps {
  open: boolean;
  chapterId: string;
  review?: ChapterReview;
  reviewRecord?: ReviewProgressRecord;
  allConfusionCards: EnrichedConfusionCard[];
  onTogglePointChecked: (chapterId: string, pointId: string) => void;
  onToggleChapterChecked: (chapterId: string) => void;
  onClose: () => void;
}

export const ChapterReviewDrawer: React.FC<ChapterReviewDrawerProps> = ({
  open,
  chapterId,
  review,
  reviewRecord,
  allConfusionCards,
  onTogglePointChecked,
  onToggleChapterChecked,
  onClose,
}) => {
  const chapterConfusionCards = useMemo(
    () => allConfusionCards.filter((c) => c.chapterId === chapterId),
    [allConfusionCards, chapterId]
  );

  if (!open) return null;

  const meta = CHAPTER_MAP[chapterId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/70 backdrop-blur-xs md:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label="本章重点知识回顾抽屉"
    >
      {/* Backdrop */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Drawer Panel: Mobile bottom sheet, Tablet/Desktop right drawer */}
      <div className="relative z-10 flex h-[88vh] w-full flex-col rounded-t-3xl border-t border-[#1E293B] bg-[#0B1120] shadow-2xl md:h-full md:w-[580px] md:max-w-[92vw] md:rounded-none md:border-l md:border-t-0">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E293B] px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <BookOpen className="h-5 w-5 shrink-0 text-[#38BDF8]" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#E2E8F0] sm:text-base">
                本章重点回顾 · {meta?.shortLabel ?? chapterId}
              </h2>
              <p className="truncate text-xs text-[#94A3B8]">
                速查知识点与防坑对照 · 关闭后无缝回到当前题
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#131C31] px-2.5 text-xs font-semibold text-[#E2E8F0] hover:border-[#38BDF8]/50 hover:text-[#38BDF8]"
            aria-label="关闭本章回顾并返回原题"
          >
            <X className="h-4 w-4" />
            <span>回原题</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 safe-bottom">
          <ChapterReviewContent
            chapterId={chapterId}
            review={review}
            reviewRecord={reviewRecord}
            chapterConfusionCards={chapterConfusionCards}
            compact
            onTogglePointChecked={onTogglePointChecked}
            onToggleChapterChecked={onToggleChapterChecked}
          />
        </div>
      </div>
    </div>
  );
};
