import React, { useMemo } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Home,
  PlayCircle,
  Table2,
} from 'lucide-react';
import { CHAPTERS, CHAPTER_MAP } from '../data/chapters';
import type { ChapterReview, ReviewProgressRecord } from '../types/quiz';
import { ChapterReviewContent } from './ChapterReviewContent';
import type { EnrichedConfusionCard } from './ConfusionDrawer';

interface ChapterReviewViewProps {
  chapterId: string;
  chapterReviews: Record<string, ChapterReview>;
  reviewProgress: Record<string, ReviewProgressRecord>;
  chapterQuestionCounts: Record<string, number>;
  allConfusionCards: EnrichedConfusionCard[];
  onSelectChapter: (nextChapterId: string) => void;
  onStartChapterQuiz: (chapterId: string) => void;
  onListenChapter: (chapterId: string) => void;
  onTogglePointChecked: (chapterId: string, pointId: string) => void;
  onToggleChapterChecked: (chapterId: string) => void;
  onOpenConfusion: () => void;
  onBackHome: () => void;
}

export const ChapterReviewView: React.FC<ChapterReviewViewProps> = ({
  chapterId,
  chapterReviews,
  reviewProgress,
  chapterQuestionCounts,
  allConfusionCards,
  onSelectChapter,
  onStartChapterQuiz,
  onListenChapter,
  onTogglePointChecked,
  onToggleChapterChecked,
  onOpenConfusion,
  onBackHome,
}) => {
  const currentIdx = Math.max(
    0,
    CHAPTERS.findIndex((c) => c.id === chapterId)
  );
  const currentMeta = CHAPTER_MAP[chapterId] ?? CHAPTERS[0];
  const prevChapter = currentIdx > 0 ? CHAPTERS[currentIdx - 1] : null;
  const nextChapter = currentIdx < CHAPTERS.length - 1 ? CHAPTERS[currentIdx + 1] : null;

  const chapterConfusionCards = useMemo(
    () => allConfusionCards.filter((c) => c.chapterId === chapterId),
    [allConfusionCards, chapterId]
  );

  const qCount = chapterQuestionCounts[chapterId] ?? 0;

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#E2E8F0] pb-28">
      {/* Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md safe-top">
        <div className="mx-auto max-w-5xl px-3 py-2.5 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-95"
                aria-label="返回首页"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                  <h1 className="truncate text-sm font-bold text-[#E2E8F0] sm:text-base">
                    每章重点知识回顾
                  </h1>
                </div>
                <p className="truncate text-[11px] text-[#94A3B8]">
                  {currentMeta.shortLabel} · {currentMeta.title.replace(/^导论：/, '')}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Prev / Next Chapter quick jump */}
              <button
                type="button"
                disabled={!prevChapter}
                onClick={() => prevChapter && onSelectChapter(prevChapter.id)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#CBD5E1] transition hover:border-[#38BDF8]/50 disabled:opacity-35"
                aria-label="上一章"
                title={prevChapter ? `上一章：${prevChapter.shortLabel}` : '已是第一章'}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={!nextChapter}
                onClick={() => nextChapter && onSelectChapter(nextChapter.id)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#CBD5E1] transition hover:border-[#38BDF8]/50 disabled:opacity-35"
                aria-label="下一章"
                title={nextChapter ? `下一章：${nextChapter.shortLabel}` : '已是最后一章'}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onListenChapter(chapterId)}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#38BDF8]/45 bg-[#38BDF8]/15 px-2.5 text-xs font-semibold text-[#7DD3FC] transition hover:bg-[#38BDF8]/25 active:scale-95"
                title="播放本章 A+ 必背播客"
              >
                <Headphones className="h-4 w-4" />
                <span className="hidden sm:inline">听本章</span>
              </button>
              <button
                type="button"
                onClick={onOpenConfusion}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#F59E0B]/35 bg-[#131C31] px-2.5 text-xs font-medium text-[#FCD34D] transition hover:border-[#F59E0B]"
                title="全书易混对照"
              >
                <Table2 className="h-4 w-4" />
                <span className="hidden sm:inline">全书易混</span>
              </button>
            </div>
          </div>

          {/* 18-Chapter Compact Horizontal Switcher */}
          <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {CHAPTERS.map((ch) => {
              const active = ch.id === chapterId;
              const rec = reviewProgress[ch.id];
              const ptsLen = chapterReviews[ch.id]?.highYieldPoints?.length ?? 0;
              const done =
                Boolean(rec?.chapterChecked) ||
                (ptsLen > 0 && (rec?.checkedPointIds?.length ?? 0) >= ptsLen);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    onSelectChapter(ch.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                      : done
                        ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#6EE7B7] hover:border-[#10B981]'
                        : 'border-[#1E293B] bg-[#131C31] text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  <span>{ch.shortLabel}</span>
                  {done && !active && <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="mx-auto max-w-5xl px-3.5 pt-4 sm:px-4">
        <ChapterReviewContent
          chapterId={chapterId}
          review={chapterReviews[chapterId]}
          reviewRecord={reviewProgress[chapterId]}
          chapterConfusionCards={chapterConfusionCards}
          onTogglePointChecked={onTogglePointChecked}
          onToggleChapterChecked={onToggleChapterChecked}
        />
      </main>

      {/* Fixed Bottom Thumb Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md safe-bottom">
        <div className="mx-auto grid max-w-5xl grid-cols-2 gap-2.5 px-3.5 py-3 sm:px-4">
          <button
            type="button"
            onClick={onBackHome}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#131C31] text-sm font-semibold text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-[0.98]"
          >
            <Home className="h-4 w-4 text-[#94A3B8]" />
            <span>返回首页</span>
          </button>
          <button
            type="button"
            disabled={qCount === 0}
            onClick={() => onStartChapterQuiz(chapterId)}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#38BDF8] text-sm font-bold text-[#0B1120] transition hover:bg-[#7DD3FC] active:scale-[0.98] disabled:opacity-40"
          >
            <PlayCircle className="h-4 w-4" />
            <span>去刷本章题目{qCount > 0 ? ` (${qCount}题)` : ''}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
