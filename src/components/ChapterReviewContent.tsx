import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Eye,
  EyeOff,
  Flame,
  GitBranch,
  Lightbulb,
  Search,
  Sparkles,
  Square,
  Table2,
  Volume2,
  X,
} from 'lucide-react';
import { CHAPTER_MAP } from '../data/chapters';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import {
  PRIORITY_TIER_META,
  type ChapterReview,
  type Priority,
  type ReviewProgressRecord,
} from '../types/quiz';
import { collectClozeBlankIds } from '../utils/cloze';
import { buildPointTtsScript } from '../utils/ttsEngine';
import { ClozeText } from './ClozeText';
import type { EnrichedConfusionCard } from './ConfusionDrawer';
import { MindMapTree } from './MindMapTree';

export type ReviewTab = 'points' | 'mindmap' | 'traps';

interface ChapterReviewContentProps {
  chapterId: string;
  review?: ChapterReview;
  reviewRecord?: ReviewProgressRecord;
  chapterConfusionCards: EnrichedConfusionCard[];
  compact?: boolean; // true inside QuizView drawer
  onTogglePointChecked: (chapterId: string, pointId: string) => void;
  onToggleChapterChecked: (chapterId: string) => void;
}

function priorityBadgeStyle(priority: Priority): string {
  if (priority === 'A+') {
    return 'border-[#F43F5E]/40 bg-[#F43F5E]/20 text-[#FDA4AF]';
  }
  if (priority === 'A') {
    return 'border-[#F59E0B]/40 bg-[#F59E0B]/20 text-[#FCD34D]';
  }
  return 'border-[#38BDF8]/30 bg-[#38BDF8]/15 text-[#7DD3FC]';
}

export const ChapterReviewContent: React.FC<ChapterReviewContentProps> = ({
  chapterId,
  review,
  reviewRecord,
  chapterConfusionCards,
  compact = false,
  onTogglePointChecked,
  onToggleChapterChecked,
}) => {
  const audio = useAudioPlayer();
  const [clozeEnabled, setClozeEnabled] = useState(false);
  const [revealedBlanks, setRevealedBlanks] = useState<Set<string>>(new Set());
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'A+' | 'A' | 'B'>('ALL');
  const [query, setQuery] = useState('');
  const [expandedStandardIds, setExpandedStandardIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<ReviewTab>('points');

  // Reset search/blank reveal when switching chapters
  useEffect(() => {
    setRevealedBlanks(new Set());
    setExpandedStandardIds(new Set());
    setQuery('');
  }, [chapterId]);

  const chapterKeywords = useMemo(() => {
    const set = new Set<string>();
    for (const pt of review?.highYieldPoints || []) {
      for (const kw of pt.keywords || []) {
        if (kw && kw.trim().length >= 2) set.add(kw.trim());
      }
    }
    return Array.from(set);
  }, [review]);

  const mindMapCount = useMemo(() => {
    let count = 0;
    const walk = (nodes?: ChapterReview['mindMap']) => {
      if (!nodes) return;
      for (const n of nodes) {
        count += 1;
        walk(n.children);
      }
    };
    walk(review?.mindMap);
    return count;
  }, [review]);

  const chapterMeta = CHAPTER_MAP[chapterId];
  const tierKey = review?.priorityTier ?? chapterMeta?.priorityTier ?? 'standard';
  const tierMeta = PRIORITY_TIER_META[tierKey];

  const checkedPointSet = useMemo(
    () => new Set(reviewRecord?.checkedPointIds || []),
    [reviewRecord]
  );

  const allPoints = review?.highYieldPoints || [];
  const checkedCount = useMemo(
    () => allPoints.filter((p) => checkedPointSet.has(p.id)).length,
    [allPoints, checkedPointSet]
  );
  const isChapterChecked =
    Boolean(reviewRecord?.chapterChecked) ||
    (allPoints.length > 0 && checkedCount === allPoints.length);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredPoints = useMemo(() => {
    return allPoints.filter((pt) => {
      if (priorityFilter !== 'ALL' && pt.priority !== priorityFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      const inTitle = pt.title.toLowerCase().includes(normalizedQuery);
      const inSummary = pt.summary.toLowerCase().includes(normalizedQuery);
      const inKw = (pt.keywords || []).some((k) => k.toLowerCase().includes(normalizedQuery));
      const inSkel = (pt.skeleton || []).some((s) => s.toLowerCase().includes(normalizedQuery));
      const inStd = (pt.standardText || '').toLowerCase().includes(normalizedQuery);
      return inTitle || inSummary || inKw || inSkel || inStd;
    });
  }, [allPoints, priorityFilter, normalizedQuery]);

  const filteredTraps = useMemo(() => {
    const traps = review?.traps || [];
    if (!normalizedQuery) return traps;
    return traps.filter(
      (t) =>
        t.wrong.toLowerCase().includes(normalizedQuery) ||
        t.correct.toLowerCase().includes(normalizedQuery) ||
        t.note.toLowerCase().includes(normalizedQuery)
    );
  }, [review, normalizedQuery]);

  const filteredAdditions = useMemo(() => {
    const list = review?.officialAdditions || [];
    if (!normalizedQuery) return list;
    return list.filter((item) => item.toLowerCase().includes(normalizedQuery));
  }, [review, normalizedQuery]);

  const filteredTips = useMemo(() => {
    const list = review?.memorizationTips || [];
    if (!normalizedQuery) return list;
    return list.filter((item) => item.toLowerCase().includes(normalizedQuery));
  }, [review, normalizedQuery]);

  const handleToggleBlank = useCallback((blankId: string) => {
    setRevealedBlanks((prev) => {
      const next = new Set(prev);
      if (next.has(blankId)) next.delete(blankId);
      else next.add(blankId);
      return next;
    });
  }, []);

  const handleRevealAllBlanks = useCallback(() => {
    const ids = new Set<string>();
    for (const pt of filteredPoints) {
      const kws = pt.keywords || [];
      for (const id of collectClozeBlankIds(pt.summary, kws, `${pt.id}-sum`)) {
        ids.add(id);
      }
      (pt.skeleton || []).forEach((line, idx) => {
        for (const id of collectClozeBlankIds(line, kws, `${pt.id}-skel-${idx}`)) {
          ids.add(id);
        }
      });
      if (pt.standardText) {
        for (const id of collectClozeBlankIds(pt.standardText, kws, `${pt.id}-std`)) {
          ids.add(id);
        }
      }
    }
    setRevealedBlanks(ids);
  }, [filteredPoints]);

  const handleHideAllBlanks = useCallback(() => {
    setRevealedBlanks(new Set());
  }, []);

  const toggleStandardText = useCallback((pointId: string) => {
    setExpandedStandardIds((prev) => {
      const next = new Set(prev);
      if (next.has(pointId)) next.delete(pointId);
      else next.add(pointId);
      return next;
    });
  }, []);

  if (!review) {
    return (
      <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131C31]/50 p-6 text-center">
        <BookMarked className="mx-auto h-8 w-8 text-[#38BDF8]/70" />
        <p className="mt-2.5 text-sm font-semibold text-[#E2E8F0]">
          {chapterMeta ? `${chapterMeta.shortLabel} · ${chapterMeta.title}` : chapterId} 重点知识回顾暂未加载
        </p>
        <p className="mt-1 text-xs text-[#94A3B8]">
          请确认离线数据包 `data/chapter-reviews.json` 已就绪或刷新页面。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. Chapter Overview & Check-in Card */}
      <section className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#131C31] via-[#15223B] to-[#131C31] p-4 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${tierMeta.badgeClass}`}
              >
                {tierMeta.shortBadge}
              </span>
              {review.pageRange && (
                <span className="rounded-md border border-[#1E293B] bg-[#0B1120] px-2 py-0.5 text-[11px] font-medium text-[#94A3B8]">
                  教材 {review.pageRange}
                </span>
              )}
              <span className="rounded-md bg-[#0B1120] px-2 py-0.5 text-[11px] font-medium text-[#38BDF8]">
                已背 {checkedCount}/{allPoints.length} 考点
              </span>
            </div>
            <h2 className="mt-2 text-base font-bold leading-snug text-[#E2E8F0] sm:text-lg">
              {review.chapterTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onToggleChapterChecked(chapterId)}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition active:scale-95 ${
              isChapterChecked
                ? 'border-[#10B981]/60 bg-[#10B981]/20 text-[#6EE7B7]'
                : 'border-[#334155] bg-[#0B1120] text-[#CBD5E1] hover:border-[#10B981]/50 hover:text-[#6EE7B7]'
            }`}
          >
            {isChapterChecked ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                <span>本章已打卡</span>
              </>
            ) : (
              <>
                <Circle className="h-4 w-4 text-[#64748B]" />
                <span>打卡本章</span>
              </>
            )}
          </button>
        </div>

        <p className="mt-2.5 rounded-xl border border-[#1E293B] bg-[#0B1120]/70 px-3.5 py-2.5 text-sm leading-relaxed text-[#CBD5E1]">
          {review.overview}
        </p>
      </section>

      {/* 1.5 Segmented Tab Switcher: 核心考点 | 思维导图 | 防坑与新增 */}
      <nav
        aria-label="回顾视图切换"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-[#1E293B] bg-[#131C31] p-1"
      >
        <button
          type="button"
          onClick={() => setActiveTab('points')}
          className={`flex h-9 items-center justify-center gap-1 rounded-xl text-xs font-bold transition ${
            activeTab === 'points'
              ? 'bg-[#38BDF8] text-[#0B1120] shadow-sm'
              : 'text-[#94A3B8] hover:text-[#E2E8F0]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">核心考点</span>
          <span className="text-[10px] opacity-80">{allPoints.length}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('mindmap')}
          className={`flex h-9 items-center justify-center gap-1 rounded-xl text-xs font-bold transition ${
            activeTab === 'mindmap'
              ? 'bg-[#38BDF8] text-[#0B1120] shadow-sm'
              : 'text-[#94A3B8] hover:text-[#E2E8F0]'
          }`}
        >
          <GitBranch className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">思维导图</span>
          {mindMapCount > 0 && (
            <span className="text-[10px] opacity-80">{mindMapCount}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('traps')}
          className={`flex h-9 items-center justify-center gap-1 rounded-xl text-xs font-bold transition ${
            activeTab === 'traps'
              ? 'bg-[#38BDF8] text-[#0B1120] shadow-sm'
              : 'text-[#94A3B8] hover:text-[#E2E8F0]'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{compact ? '防坑' : '防坑与新增'}</span>
        </button>
      </nav>

      {/* 2. Cloze + Priority Filter + Search Control Toolbar */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Cloze Master Toggle */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setClozeEnabled((v) => !v);
                setRevealedBlanks(new Set());
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition active:scale-95 ${
                clozeEnabled
                  ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FCD34D]'
                  : 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#7DD3FC] hover:bg-[#38BDF8]/25'
              }`}
            >
              {clozeEnabled ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>一键挖空背诵：{clozeEnabled ? '开' : '关'}</span>
            </button>

            {clozeEnabled && (
              <>
                <button
                  type="button"
                  onClick={handleHideAllBlanks}
                  className="h-9 rounded-xl border border-[#1E293B] bg-[#0B1120] px-2.5 text-xs font-medium text-[#94A3B8] hover:text-[#E2E8F0]"
                >
                  全遮
                </button>
                <button
                  type="button"
                  onClick={handleRevealAllBlanks}
                  className="h-9 rounded-xl border border-[#F59E0B]/40 bg-[#0B1120] px-2.5 text-xs font-medium text-[#FCD34D] hover:border-[#F59E0B]"
                >
                  全显
                </button>
              </>
            )}
          </div>

          {/* Priority Filter: Quick "只看 A+ 必背" + A/B pills (only on points tab) */}
          {activeTab === 'points' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPriorityFilter((p) => (p === 'A+' ? 'ALL' : 'A+'))}
              className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition active:scale-95 ${
                priorityFilter === 'A+'
                  ? 'border-[#F43F5E] bg-[#F43F5E]/20 text-[#FDA4AF]'
                  : 'border-[#1E293B] bg-[#0B1120] text-[#CBD5E1] hover:border-[#F43F5E]/50'
              }`}
            >
              <Flame className="h-3.5 w-3.5 text-[#F43F5E]" />
              <span>只看 A+ 必背</span>
            </button>
            {(['ALL', 'A', 'B'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setPriorityFilter(tier)}
                className={`h-9 rounded-xl border px-2.5 text-xs font-semibold transition ${
                  priorityFilter === tier
                    ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                    : 'border-[#1E293B] bg-[#0B1120] text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {tier === 'ALL' ? '全部' : `${tier}级`}
              </button>
            ))}
          </div>
          )}
        </div>

        {/* Keyword Search (points & traps tabs; mindmap has its own integrated search) */}
        {activeTab !== 'mindmap' && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜本章考点、关键词、防坑定语或口诀…"
            className="h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B1120] pl-9 pr-8 text-xs text-[#E2E8F0] placeholder-[#64748B] focus:border-[#38BDF8] focus:outline-none sm:text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-white"
              aria-label="清空搜索"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        )}
      </section>

      {/* MindMap Tab Content */}
      {activeTab === 'mindmap' && (
        <MindMapTree
          chapterId={chapterId}
          nodes={review.mindMap || []}
          keywords={chapterKeywords}
          clozeEnabled={clozeEnabled}
          revealedBlanks={revealedBlanks}
          onToggleBlank={handleToggleBlank}
        />
      )}

      {/* 3. High-Yield Points Cards */}
      {activeTab === 'points' && (
      <section aria-label="核心考点清单" className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#E2E8F0]">
            <Sparkles className="h-4 w-4 text-[#38BDF8]" />
            <span>核心考点骨架</span>
            <span className="text-xs font-normal text-[#94A3B8]">
              ({filteredPoints.length}/{allPoints.length})
            </span>
          </h3>
          {clozeEnabled && (
            <span className="text-[11px] font-medium text-[#F59E0B]">
              点击深色块逐词翻开默背
            </span>
          )}
        </div>

        {filteredPoints.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131C31]/40 p-6 text-center text-xs text-[#94A3B8]">
            当前筛选条件下暂无匹配考点，可切换分级或清空搜索词。
          </div>
        ) : (
          <div className={compact ? 'space-y-3' : 'grid grid-cols-1 gap-3 md:grid-cols-2'}>
            {filteredPoints.map((pt, idx) => {
              const isChecked = checkedPointSet.has(pt.id);
              const isStdOpen = expandedStandardIds.has(pt.id);
              const keywords = pt.keywords || [];

              return (
                <article
                  key={pt.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 shadow-card transition ${
                    isChecked
                      ? 'border-[#10B981]/45 bg-[#131C31]/95'
                      : 'border-[#1E293B] bg-[#131C31]'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Point Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold leading-none ${priorityBadgeStyle(
                              pt.priority
                            )}`}
                          >
                            {pt.priority}
                          </span>
                          {pt.pageRef && (
                            <span className="rounded bg-[#0B1120] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#94A3B8]">
                              {pt.pageRef}
                            </span>
                          )}
                          {(pt.sourceTags || []).map((tag) => (
                            <span
                              key={tag}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium leading-none ${
                                tag.includes('官方')
                                  ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                                  : tag.includes('老师')
                                    ? 'bg-[#F59E0B]/15 text-[#FCD34D]'
                                    : 'bg-[#1E293B] text-[#94A3B8]'
                              }`}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        <h4 className="mt-1.5 text-sm font-bold leading-snug text-[#E2E8F0] sm:text-[15px]">
                          {idx + 1}. {pt.title}
                        </h4>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            audio.speakQuickText(
                              `pt-${pt.id}`,
                              pt.title,
                              buildPointTtsScript(review.chapterTitle, pt)
                            )
                          }
                          aria-label={
                            audio.quickSpeakingId === `pt-${pt.id}` && audio.isPlaying
                              ? '停止朗读本考点'
                              : '朗读本考点'
                          }
                          title="TTS 朗读本考点"
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition active:scale-95 ${
                            audio.quickSpeakingId === `pt-${pt.id}` && audio.isPlaying
                              ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                              : 'border-[#334155] bg-[#0B1120] text-[#94A3B8] hover:border-[#38BDF8]/50 hover:text-[#7DD3FC]'
                          }`}
                        >
                          {audio.quickSpeakingId === `pt-${pt.id}` && audio.isPlaying ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onTogglePointChecked(chapterId, pt.id)}
                          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold transition active:scale-95 ${
                            isChecked
                              ? 'border-[#10B981]/60 bg-[#10B981]/20 text-[#6EE7B7]'
                              : 'border-[#334155] bg-[#0B1120] text-[#94A3B8] hover:border-[#10B981]/50 hover:text-[#6EE7B7]'
                          }`}
                          aria-label={isChecked ? '取消本考点已背打卡' : '打卡本考点已背'}
                        >
                          {isChecked ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                          ) : (
                            <Circle className="h-3.5 w-3.5" />
                          )}
                          <span>{isChecked ? '已背' : '打卡'}</span>
                        </button>
                      </div>
                    </div>

                    {/* One-line Summary */}
                    {pt.summary && (
                      <div className="rounded-xl border border-[#38BDF8]/25 bg-[#0B1120] px-3 py-2.5 text-sm font-medium text-[#E2E8F0]">
                        <ClozeText
                          text={pt.summary}
                          keywords={keywords}
                          scopePrefix={`${pt.id}-sum`}
                          clozeEnabled={clozeEnabled}
                          revealedBlanks={revealedBlanks}
                          onToggleBlank={handleToggleBlank}
                        />
                      </div>
                    )}

                    {/* Keywords Pills (auto-muted when cloze is active to prevent spoilers) */}
                    {keywords.length > 0 && !clozeEnabled && (
                      <div className="flex flex-wrap gap-1.5">
                        {keywords.map((kw, kwIdx) => (
                          <span
                            key={`${pt.id}-kw-${kwIdx}`}
                            className="rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#FCD34D]"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Skeleton List */}
                    {pt.skeleton && pt.skeleton.length > 0 && (
                      <ul className="space-y-1.5 text-sm text-[#CBD5E1]">
                        {pt.skeleton.map((line, sIdx) => (
                          <li key={sIdx} className="flex items-start gap-2">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]" />
                            <div className="min-w-0 flex-1">
                              <ClozeText
                                text={line}
                                keywords={keywords}
                                scopePrefix={`${pt.id}-skel-${sIdx}`}
                                clozeEnabled={clozeEnabled}
                                revealedBlanks={revealedBlanks}
                                onToggleBlank={handleToggleBlank}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Expandable Standard Text */}
                  {pt.standardText && (
                    <div className="mt-3 border-t border-[#1E293B] pt-2.5">
                      <button
                        type="button"
                        onClick={() => toggleStandardText(pt.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#38BDF8] hover:text-[#7DD3FC]"
                      >
                        {isStdOpen ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>收起教材规范表述</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>展开教材规范表述</span>
                          </>
                        )}
                      </button>
                      {isStdOpen && (
                        <div className="mt-2 rounded-xl border border-[#10B981]/30 bg-[#0B1120] p-3 text-xs leading-relaxed text-[#CBD5E1] sm:text-sm">
                          <ClozeText
                            text={pt.standardText}
                            keywords={keywords}
                            scopePrefix={`${pt.id}-std`}
                            clozeEnabled={clozeEnabled}
                            revealedBlanks={revealedBlanks}
                            onToggleBlank={handleToggleBlank}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* 4. High-Frequency Traps (Wrong vs Correct + Note) */}
      {activeTab === 'traps' && filteredTraps.length > 0 && (
        <section aria-label="本章高频防坑对照" className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 px-0.5 text-sm font-bold text-[#FDA4AF]">
            <AlertTriangle className="h-4 w-4 text-[#F43F5E]" />
            <span>本章高频防坑对照</span>
            <span className="text-xs font-normal text-[#94A3B8]">({filteredTraps.length})</span>
          </h3>
          <div className={compact ? 'space-y-2.5' : 'grid grid-cols-1 gap-2.5 md:grid-cols-2'}>
            {filteredTraps.map((trap, idx) => (
              <div
                key={`trap-${idx}`}
                className="rounded-2xl border border-[#F43F5E]/35 bg-[#131C31] p-3.5 shadow-card space-y-2"
              >
                <div className="rounded-xl border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs leading-relaxed text-[#FECDD3] sm:text-sm">
                  <span className="mr-1.5 inline-block rounded bg-[#F43F5E]/30 px-1.5 py-0.5 text-[10px] font-bold text-[#FFF1F2]">
                    易错
                  </span>
                  <span className="line-through decoration-[#F43F5E]/70">{trap.wrong}</span>
                </div>
                <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-2 text-xs leading-relaxed text-[#D1FAE5] sm:text-sm">
                  <span className="mr-1.5 inline-block rounded bg-[#10B981]/30 px-1.5 py-0.5 text-[10px] font-bold text-[#ECFDF5]">
                    规范
                  </span>
                  <span className="font-semibold">{trap.correct}</span>
                </div>
                {trap.note && (
                  <p className="px-1 text-xs leading-relaxed text-[#94A3B8]">
                    <span className="font-semibold text-[#FCD34D]">防坑提示：</span>
                    {trap.note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. 26-Level Official Additions (Amber-highlighted when present) */}
      {activeTab === 'traps' && filteredAdditions.length > 0 && (
        <section
          aria-label="26级官方新增与理论更新"
          className="rounded-2xl border border-[#F59E0B]/55 bg-[#F59E0B]/10 p-4 shadow-card space-y-2.5"
        >
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#FCD34D]">
            <Sparkles className="h-4 w-4 text-[#F59E0B]" />
            <span>26级官方新增 / 全会理论增量</span>
          </h3>
          <ul className="space-y-2 text-xs leading-relaxed text-[#FEF3C7] sm:text-sm">
            {filteredAdditions.map((add, idx) => (
              <li
                key={`add-${idx}`}
                className="flex items-start gap-2 rounded-xl border border-[#F59E0B]/25 bg-[#0B1120]/65 px-3 py-2"
              >
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#F59E0B]/25 text-[11px] font-bold text-[#FCD34D]">
                  {idx + 1}
                </span>
                <span className="flex-1">{add}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 6. Memorization Tips */}
      {activeTab === 'traps' && filteredTips.length > 0 && (
        <section
          aria-label="考前速记口诀"
          className="rounded-2xl border border-[#10B981]/35 bg-[#131C31] p-4 shadow-card space-y-2"
        >
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#6EE7B7]">
            <Lightbulb className="h-4 w-4 text-[#10B981]" />
            <span>考前速记口诀</span>
          </h3>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[#E2E8F0] sm:text-sm">
            {filteredTips.map((tip, idx) => (
              <li key={`tip-${idx}`} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 7. Linked Chapter Confusion Cards */}
      {activeTab === 'traps' && chapterConfusionCards.length > 0 && (
        <section aria-label="本章联动易混对照表" className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 px-0.5 text-sm font-bold text-[#FCD34D]">
            <Table2 className="h-4 w-4 text-[#F59E0B]" />
            <span>本章题库联动 · 易混对照卡</span>
            <span className="text-xs font-normal text-[#94A3B8]">
              ({chapterConfusionCards.length})
            </span>
          </h3>
          <div className="space-y-3">
            {chapterConfusionCards.map((card) => (
              <div
                key={card.id}
                className="overflow-hidden rounded-2xl border border-[#1E293B] bg-[#131C31] shadow-card"
              >
                <div className="border-b border-[#1E293B] bg-[#18233C]/70 px-3.5 py-2">
                  <h4 className="text-xs font-bold text-[#E2E8F0] sm:text-sm">{card.title}</h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#1E293B] bg-[#0B1120]/70 text-[#38BDF8]">
                        {card.headers.map((h, i) => (
                          <th key={i} className="px-3 py-2 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]">
                      {card.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="align-top hover:bg-[#18233C]/40">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-3 py-2 leading-relaxed ${
                                cIdx === 0
                                  ? 'font-semibold text-[#FCD34D] whitespace-nowrap'
                                  : cIdx === row.length - 1
                                    ? 'text-[#FDA4AF]'
                                    : 'text-[#E2E8F0]'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
