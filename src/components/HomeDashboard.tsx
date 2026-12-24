import React, { useMemo } from 'react';
import {
  ArrowRightLeft,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Flame,
  Headphones,
  HelpCircle,
  Layers,
  ListChecks,
  Shuffle,
  Sparkles,
  Star,
  Table2,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { CHAPTER_MAP, CHAPTERS } from '../data/chapters';
import {
  OBJECTIVE_TYPES,
  PRIORITY_TIER_META,
  SUBJECTIVE_TYPES,
  type ChapterReview,
  type LoadedPack,
  type Question,
  type QuestionProgress,
  type QuickMode,
  type ReviewProgressRecord,
} from '../types/quiz';

interface HomeDashboardProps {
  packs: LoadedPack[];
  questions: Question[];
  progress: Record<string, QuestionProgress>;
  chapterReviews: Record<string, ChapterReview>;
  reviewProgress: Record<string, ReviewProgressRecord>;
  reviewStats: {
    totalChapters: number;
    totalPoints: number;
    checkedPoints: number;
    checkedChapters: number;
  };
  stats: {
    total: number;
    mastered: number;
    fuzzy: number;
    unknown: number;
    unseen: number;
    starred: number;
    todayCount: number;
  };
  confusionCount: number;
  isOnline: boolean;
  onStartMode: (mode: QuickMode, chapterId?: string) => void;
  onStartPack: (packId: string) => void;
  onOpenChapterReview: (chapterId?: string) => void;
  onOpenMockExam: () => void;
  onOpenAudio: () => void;
  onOpenConfusion: () => void;
  onOpenBanks: () => void;
  onOpenSync: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  packs,
  questions,
  progress,
  chapterReviews,
  reviewProgress,
  reviewStats,
  stats,
  confusionCount,
  isOnline,
  onStartMode,
  onStartPack,
  onOpenChapterReview,
  onOpenMockExam,
  onOpenAudio,
  onOpenConfusion,
  onOpenBanks,
  onOpenSync,
}) => {
  const modeCounts = useMemo(() => {
    let aPlus = 0;
    let obj = 0;
    let subj = 0;
    let recall25 = 0;
    for (const q of questions) {
      if (q.priority === 'A+') aPlus += 1;
      if (OBJECTIVE_TYPES.has(q.type)) obj += 1;
      if (SUBJECTIVE_TYPES.has(q.type)) subj += 1;
      if ((q.sourceTags || []).includes('25级回忆')) recall25 += 1;
    }
    return {
      review: stats.unknown + stats.fuzzy + stats.unseen,
      aPlus,
      obj,
      subj,
      recall25,
      random10: Math.min(10, questions.length),
    };
  }, [questions, stats]);

  const chapterStats = useMemo(() => {
    const map: Record<
      string,
      { total: number; mastered: number; fuzzy: number; unknown: number }
    > = {};
    for (const ch of CHAPTERS) {
      map[ch.id] = { total: 0, mastered: 0, fuzzy: 0, unknown: 0 };
    }
    for (const q of questions) {
      if (!map[q.chapterId]) {
        map[q.chapterId] = { total: 0, mastered: 0, fuzzy: 0, unknown: 0 };
      }
      map[q.chapterId].total += 1;
      const st = progress[q.id]?.status ?? 'unseen';
      if (st === 'mastered') map[q.chapterId].mastered += 1;
      else if (st === 'fuzzy') map[q.chapterId].fuzzy += 1;
      else if (st === 'unknown') map[q.chapterId].unknown += 1;
    }
    return map;
  }, [questions, progress]);

  const specialPacks = useMemo(() => {
    const grouped = new Map<
      string,
      {
        packId: string;
        chapterId: string;
        chapterTitle: string;
        sourceNote: string;
        questionIds: Set<string>;
        cardIds: Set<string>;
        allMaterial: boolean;
      }
    >();

    for (const lp of packs) {
      if (!lp.enabled) continue;
      const chId = lp.pack.chapterId;
      if (CHAPTER_MAP[chId]) continue;

      let entry = grouped.get(lp.pack.packId);
      if (!entry) {
        entry = {
          packId: lp.pack.packId,
          chapterId: chId,
          chapterTitle: lp.pack.chapterTitle,
          sourceNote: lp.pack.sourceNote || '',
          questionIds: new Set<string>(),
          cardIds: new Set<string>(),
          allMaterial: true,
        };
        grouped.set(lp.pack.packId, entry);
      } else if (lp.source === 'local') {
        entry.chapterTitle = lp.pack.chapterTitle;
        if (lp.pack.sourceNote) entry.sourceNote = lp.pack.sourceNote;
      }

      for (const q of lp.pack.questions) {
        entry.questionIds.add(q.id);
        if (q.type !== 'material_analysis') {
          entry.allMaterial = false;
        }
      }
      for (const card of lp.pack.confusionCards || []) {
        entry.cardIds.add(card.id);
      }
    }

    return Array.from(grouped.values()).map((entry) => {
      const total = entry.questionIds.size;
      let mastered = 0;
      let fuzzy = 0;
      let unknown = 0;
      for (const qId of entry.questionIds) {
        const st = progress[qId]?.status ?? 'unseen';
        if (st === 'mastered') mastered += 1;
        else if (st === 'fuzzy') fuzzy += 1;
        else if (st === 'unknown') unknown += 1;
      }
      return {
        packId: entry.packId,
        chapterId: entry.chapterId,
        chapterTitle: entry.chapterTitle,
        sourceNote: entry.sourceNote,
        total,
        cardCount: entry.cardIds.size,
        allMaterial: entry.allMaterial,
        mastered,
        fuzzy,
        unknown,
      };
    });
  }, [packs, progress]);

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#E2E8F0] pb-10">
      {/* Top App Header */}
      <header className="sticky top-0 z-20 border-b border-[#1E293B] bg-[#0B1120]/90 backdrop-blur-md safe-top">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3.5 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/30 bg-[#131C31] text-[#38BDF8]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-sm font-bold tracking-tight text-[#E2E8F0] sm:text-lg">
                  习概闭卷刷题 · V2
                </h1>
                {!isOnline && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#10B981]">
                    <WifiOff className="h-3 w-3" />
                    离线
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-[#94A3B8] sm:text-xs">
                全18单元重点回顾 · 三层背诵 · 100分闭卷模拟
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenChapterReview()}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#10B981]/40 bg-[#10B981]/15 px-2 text-xs font-semibold text-[#6EE7B7] transition hover:bg-[#10B981]/25 active:scale-[0.98] sm:px-3"
              title="每章重点知识回顾"
            >
              <BookMarked className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">回顾</span>
              <span className="hidden sm:inline">重点回顾</span>
            </button>
            <button
              type="button"
              onClick={onOpenConfusion}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#131C31] px-2 text-xs font-medium text-[#E2E8F0] transition hover:border-[#38BDF8]/50 hover:text-[#38BDF8] active:scale-[0.98] sm:px-3"
              title="易混对照表"
            >
              <Table2 className="h-4 w-4 text-[#F59E0B]" />
              <span className="hidden sm:inline">易混对照</span>
              <span className="hidden rounded bg-[#0B1120] px-1.5 py-0.5 text-[11px] text-[#94A3B8] md:inline">
                {confusionCount}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenSync}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#131C31] px-2 text-xs font-medium text-[#E2E8F0] transition hover:border-[#38BDF8]/50 hover:text-[#38BDF8] active:scale-[0.98] sm:px-3"
              title="跨端进度同步"
            >
              <ArrowRightLeft className="h-4 w-4 text-[#38BDF8]" />
              <span className="hidden sm:inline">同步</span>
            </button>
            <button
              type="button"
              onClick={onOpenBanks}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-2.5 text-xs font-semibold text-[#38BDF8] transition hover:bg-[#38BDF8]/25 active:scale-[0.98] sm:px-3"
              title="题库管理"
            >
              <Database className="h-4 w-4" />
              <span className="hidden sm:inline">题库</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-3.5 pt-4 sm:px-4">
        {/* 1. Compact Stats Bar */}
        <section aria-label="刷题统计" className="grid grid-cols-5 gap-1.5 sm:gap-3">
          <StatTile
            label="总题数"
            value={stats.total}
            accent="text-[#E2E8F0]"
            icon={<Layers className="h-3.5 w-3.5 text-[#38BDF8]" />}
          />
          <StatTile
            label="已掌握"
            value={stats.mastered}
            accent="text-[#10B981]"
            icon={<CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />}
          />
          <StatTile
            label="模糊复测"
            value={stats.fuzzy}
            accent="text-[#F59E0B]"
            icon={<HelpCircle className="h-3.5 w-3.5 text-[#F59E0B]" />}
          />
          <StatTile
            label="不会重刷"
            value={stats.unknown}
            accent="text-[#F43F5E]"
            icon={<XCircle className="h-3.5 w-3.5 text-[#F43F5E]" />}
          />
          <StatTile
            label="今日已刷"
            value={stats.todayCount}
            accent="text-[#38BDF8]"
            icon={<Flame className="h-3.5 w-3.5 text-[#38BDF8]" />}
          />
        </section>

        {/* 2. Quick-Start Action Zone */}
        <section aria-label="快捷开刷">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#E2E8F0]">快捷开刷与闭卷模拟</h2>
            {stats.starred > 0 && (
              <button
                type="button"
                onClick={() => onStartMode('starred')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#F59E0B] hover:underline"
              >
                <Star className="h-3.5 w-3.5 fill-[#F59E0B]" />
                重点收藏 ({stats.starred})
              </button>
            )}
          </div>

          {/* Primary Dual CTAs: Priority Review Queue + 100-Point Mock Exam */}
          <div className="mb-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            <button
              type="button"
              disabled={stats.total === 0}
              onClick={() => onStartMode('review')}
              className="flex w-full items-center justify-between rounded-2xl border border-[#38BDF8]/40 bg-gradient-to-r from-[#131C31] via-[#152542] to-[#131C31] px-4 py-3.5 text-left shadow-card transition hover:border-[#38BDF8] active:scale-[0.99] disabled:opacity-40"
            >
              <div className="min-w-0 pr-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#38BDF8]/20 text-[#38BDF8]">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="text-base font-bold text-[#E2E8F0]">优先复习队列</span>
                  <span className="rounded-full bg-[#F43F5E]/20 px-2 py-0.5 text-[10px] font-medium text-[#FDA4AF]">
                    不会/模糊置顶
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  自动置顶「不会 ({stats.unknown})」与「模糊 ({stats.fuzzy})」，按 A+ 权重递进
                </p>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-lg font-bold tabular-nums text-[#38BDF8]">{stats.total}</div>
                <div className="text-[11px] text-[#94A3B8]">待复习 {modeCounts.review}</div>
              </div>
            </button>

            <button
              type="button"
              disabled={stats.total === 0}
              onClick={onOpenMockExam}
              className="flex w-full items-center justify-between rounded-2xl border border-[#F59E0B]/45 bg-gradient-to-r from-[#131C31] via-[#221F31] to-[#131C31] px-4 py-3.5 text-left shadow-card transition hover:border-[#F59E0B] active:scale-[0.99] disabled:opacity-40"
            >
              <div className="min-w-0 pr-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F59E0B]/20 text-[#F59E0B]">
                    <ClipboardCheck className="h-4 w-4" />
                  </span>
                  <span className="text-base font-bold text-[#E2E8F0]">模拟闭卷卷</span>
                  <span className="rounded-full bg-[#F59E0B]/20 px-2 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                    100分官方配比
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  单选10+判断10+简答4+论述1+材料1 · 计时自动判分与主观自评
                </p>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-lg font-bold tabular-nums text-[#FCD34D]">100分</div>
                <div className="text-[11px] text-[#94A3B8]">26题全真卷</div>
              </div>
            </button>
          </div>

          {/* 6 Secondary Quick-Start Cards (2x3 mobile, 3x2 tablet/desktop) */}
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
            <QuickButton
              title="错题本"
              desc="只刷「不会」精准清零"
              count={stats.unknown}
              badgeClass="bg-[#F43F5E]/20 text-[#FDA4AF] border-[#F43F5E]/40"
              icon={<XCircle className="h-4 w-4 text-[#F43F5E]" />}
              onClick={() => onStartMode('wrong')}
            />
            <QuickButton
              title="25级回忆专项"
              desc="七大主题高深度变式"
              count={modeCounts.recall25}
              badgeClass="bg-[#A855F7]/20 text-[#D8B4FE] border-[#A855F7]/40"
              icon={<Sparkles className="h-4 w-4 text-[#C084FC]" />}
              onClick={() => onStartMode('recall25')}
            />
            <QuickButton
              title="只刷 A+ 高频"
              desc="第一轮必拿主干考点"
              count={modeCounts.aPlus}
              badgeClass="bg-[#F43F5E]/15 text-[#FDA4AF] border-[#F43F5E]/30"
              icon={<Flame className="h-4 w-4 text-[#F43F5E]" />}
              onClick={() => onStartMode('a_plus')}
            />
            <QuickButton
              title="客观题防坑"
              desc="单选 · 判断 · 防混多选"
              count={modeCounts.obj}
              badgeClass="bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/30"
              icon={<ListChecks className="h-4 w-4 text-[#38BDF8]" />}
              onClick={() => onStartMode('objective')}
            />
            <QuickButton
              title="主观题背诵"
              desc="三层揭晓 + 挖空默背"
              count={modeCounts.subj}
              badgeClass="bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/30"
              icon={<BookOpen className="h-4 w-4 text-[#F59E0B]" />}
              onClick={() => onStartMode('subjective')}
            />
            <QuickButton
              title="随机抽查 10 题"
              desc="碎片时间闭卷自测"
              count={modeCounts.random10}
              badgeClass="bg-[#10B981]/15 text-[#6EE7B7] border-[#10B981]/30"
              icon={<Shuffle className="h-4 w-4 text-[#10B981]" />}
              onClick={() => onStartMode('random10')}
            />
            <QuickButton
              title="随身听背"
              desc="晓晓播客 + 错题耳磨TTS"
              count={stats.unknown > 0 ? `错${stats.unknown}` : '25集'}
              disabled={false}
              badgeClass="bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/40"
              icon={<Headphones className="h-4 w-4 text-[#38BDF8]" />}
              onClick={onOpenAudio}
            />
            <QuickButton
              title="每章重点回顾"
              desc={
                reviewStats.totalPoints > 0
                  ? `已背 ${reviewStats.checkedPoints}/${reviewStats.totalPoints} 核心考点`
                  : '18单元考点骨架与防坑'
              }
              count={`${reviewStats.totalChapters || 18}章`}
              disabled={false}
              badgeClass="bg-[#10B981]/15 text-[#6EE7B7] border-[#10B981]/35"
              icon={<BookMarked className="h-4 w-4 text-[#10B981]" />}
              onClick={() => onOpenChapterReview()}
            />
          </div>
        </section>

        {/* 2.5 Special Topic Training Zone (auto-detected non-ch00~ch17 packs) */}
        {specialPacks.length > 0 && (
          <section aria-label="专题特训">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#F59E0B]" />
                <h2 className="text-sm font-semibold text-[#E2E8F0]">专题特训</h2>
                <span className="rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FCD34D]">
                  时政 / 专项加练
                </span>
              </div>
              <span className="text-[11px] text-[#94A3B8]">
                独立于 18 章常规题库 · 自动收录配套防混卡
              </span>
            </div>

            <div
              className={`grid grid-cols-1 gap-2.5 ${
                specialPacks.length > 1 ? 'md:grid-cols-2' : ''
              }`}
            >
              {specialPacks.map((sp) => {
                const masteredPct = sp.total > 0 ? (sp.mastered / sp.total) * 100 : 0;
                const fuzzyPct = sp.total > 0 ? (sp.fuzzy / sp.total) * 100 : 0;
                const unknownPct = sp.total > 0 ? (sp.unknown / sp.total) * 100 : 0;
                const countLabel = sp.allMaterial
                  ? `${sp.total} 题 · 25 分材料大题`
                  : `${sp.total} 题`;

                return (
                  <button
                    key={sp.packId}
                    type="button"
                    disabled={sp.total === 0}
                    onClick={() => onStartPack(sp.packId)}
                    className="group flex w-full flex-col justify-between rounded-2xl border border-[#F59E0B]/55 bg-gradient-to-r from-[#131C31] via-[#1B223C] to-[#131C31] p-4 text-left shadow-card transition hover:border-[#38BDF8] active:scale-[0.99] disabled:opacity-40"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-[#F59E0B]/45 bg-[#F59E0B]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                            专题特训
                          </span>
                          <span className="rounded-md border border-[#38BDF8]/35 bg-[#38BDF8]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#7DD3FC]">
                            {countLabel}
                          </span>
                          {sp.cardCount > 0 && (
                            <span className="rounded-md border border-[#10B981]/35 bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#6EE7B7]">
                              {sp.cardCount} 张防混卡
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 text-sm font-bold leading-snug text-[#E2E8F0] sm:text-base">
                          {sp.chapterTitle}
                        </h3>
                        {sp.sourceNote && (
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#94A3B8]">
                            {sp.sourceNote}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-base font-bold tabular-nums text-[#FCD34D] sm:text-lg">
                          {Math.round(masteredPct)}%
                        </div>
                        <div className="text-[10px] text-[#94A3B8]">已掌握</div>
                      </div>
                    </div>

                    <div className="mt-3 w-full">
                      <div className="mb-1 flex items-center justify-between text-[10px] text-[#94A3B8]">
                        <span>
                          掌握 {sp.mastered} · 模糊 {sp.fuzzy} · 不会 {sp.unknown}
                        </span>
                        <span className="font-semibold text-[#38BDF8] group-hover:underline">
                          进入专刷 →
                        </span>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#0B1120]">
                        {sp.total > 0 && (
                          <>
                            <div
                              style={{ width: `${masteredPct}%` }}
                              className="bg-[#10B981] transition-all"
                            />
                            <div
                              style={{ width: `${fuzzyPct}%` }}
                              className="bg-[#F59E0B] transition-all"
                            />
                            <div
                              style={{ width: `${unknownPct}%` }}
                              className="bg-[#F43F5E] transition-all"
                            />
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. 18-Unit Dual-Entry Mastery Heatmap Grid */}
        <section aria-label="章节掌握度热力图">
          <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#E2E8F0]">
                导论 + 17 章双入口热力图
              </h2>
              <p className="text-xs text-[#94A3B8]">
                点卡片刷本章题目 · 点右上角书本图标直达「重点知识回顾」
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#94A3B8]">
              {(['core', 'high', 'standard', 'online'] as const).map((tier) => (
                <span key={tier} className="inline-flex items-center gap-1">
                  <span className={`h-2 w-2 rounded-full ${PRIORITY_TIER_META[tier].dotClass}`} />
                  {PRIORITY_TIER_META[tier].shortBadge}
                </span>
              ))}
            </div>
          </div>

          {/* Mobile 3 columns, Tablet/Desktop 6 columns */}
          <div className="grid grid-cols-3 gap-2 md:grid-cols-6 md:gap-2.5">
            {CHAPTERS.map((ch) => {
              const cStat = chapterStats[ch.id] || {
                total: 0,
                mastered: 0,
                fuzzy: 0,
                unknown: 0,
              };
              const hasQuestions = cStat.total > 0;
              const masteredPct = hasQuestions ? (cStat.mastered / cStat.total) * 100 : 0;
              const fuzzyPct = hasQuestions ? (cStat.fuzzy / cStat.total) * 100 : 0;
              const unknownPct = hasQuestions ? (cStat.unknown / cStat.total) * 100 : 0;

              const tier = chapterReviews[ch.id]?.priorityTier ?? ch.priorityTier;
              const tierMeta = PRIORITY_TIER_META[tier];
              const highlightBorder = hasQuestions
                ? tierMeta.borderClass
                : tierMeta.mutedBorderClass;

              const revRec = reviewProgress[ch.id];
              const revPtsCount = chapterReviews[ch.id]?.highYieldPoints?.length ?? 0;
              const revChecked =
                Boolean(revRec?.chapterChecked) ||
                (revPtsCount > 0 && (revRec?.checkedPointIds?.length ?? 0) >= revPtsCount);

              return (
                <div
                  key={ch.id}
                  className={`relative flex min-h-[112px] flex-col justify-between rounded-xl border p-2 transition ${highlightBorder} ${
                    hasQuestions
                      ? 'bg-[#131C31] shadow-card'
                      : 'bg-[#131C31]/45 opacity-70 hover:opacity-95'
                  }`}
                >
                  {/* Top Row: Chapter Label + Top-Right Book Icon Button for Chapter Review */}
                  <div className="flex items-start justify-between gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        hasQuestions ? onStartMode('chapter', ch.id) : onOpenBanks()
                      }
                      className="min-w-0 flex-1 text-left focus:outline-none"
                    >
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`text-xs font-bold leading-tight ${
                            hasQuestions ? 'text-[#E2E8F0]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {ch.shortLabel}
                        </span>
                        <span
                          className={`rounded border px-1 py-[1px] text-[9px] font-semibold leading-none ${tierMeta.badgeClass}`}
                        >
                          {tierMeta.shortBadge}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenChapterReview(ch.id)}
                      aria-label={`进入${ch.shortLabel}重点回顾与思维导图`}
                      title={`${ch.shortLabel} · 重点回顾 & 思维导图`}
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition active:scale-90 ${
                        revChecked
                          ? 'border-[#10B981]/60 bg-[#10B981]/20 text-[#6EE7B7]'
                          : 'border-[#1E293B] bg-[#0B1120]/90 text-[#38BDF8] hover:border-[#38BDF8]'
                      }`}
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Clickable Main Body -> Enter Chapter Quiz */}
                  <button
                    type="button"
                    onClick={() =>
                      hasQuestions ? onStartMode('chapter', ch.id) : onOpenBanks()
                    }
                    className="mt-1 flex flex-1 flex-col justify-between text-left focus:outline-none"
                  >
                    <p className="line-clamp-2 text-[11px] leading-snug text-[#94A3B8]">
                      {ch.title.replace(/^导论：/, '')}
                    </p>

                    <div className="mt-2 w-full">
                      <div className="mb-1 flex items-center justify-between text-[10px]">
                        {hasQuestions ? (
                          <>
                            <span className="font-medium text-[#E2E8F0]">
                              {cStat.total} 题
                            </span>
                            <span className="text-[#10B981]">
                              {Math.round(masteredPct)}%
                            </span>
                          </>
                        ) : (
                          <span className="text-[#64748B]">待导入</span>
                        )}
                      </div>
                      {/* Stacked green / amber / rose mastery progress bar */}
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#0B1120]">
                        {hasQuestions && (
                          <>
                            <div
                              style={{ width: `${masteredPct}%` }}
                              className="bg-[#10B981] transition-all"
                            />
                            <div
                              style={{ width: `${fuzzyPct}%` }}
                              className="bg-[#F59E0B] transition-all"
                            />
                            <div
                              style={{ width: `${unknownPct}%` }}
                              className="bg-[#F43F5E] transition-all"
                            />
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Quick bottom hint */}
        <footer className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#131C31]/70 px-3.5 py-2.5 text-xs text-[#94A3B8]">
          <span>纯前端离线 PWA · 刷题进度与重点回顾打卡均存于本机 IndexedDB</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenBanks}
              className="font-medium text-[#38BDF8] hover:underline"
            >
              导入新章节 JSON
            </button>
            <button
              type="button"
              onClick={onOpenSync}
              className="font-medium text-[#38BDF8] hover:underline"
            >
              导出跨端同步码
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
};

const StatTile: React.FC<{
  label: string;
  value: number;
  accent: string;
  icon: React.ReactNode;
}> = ({ label, value, accent, icon }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] px-1.5 py-2.5 text-center sm:px-3">
    <div className="flex items-center gap-1 text-[11px] text-[#94A3B8]">
      <span className="hidden sm:inline">{icon}</span>
      <span className="truncate">{label}</span>
    </div>
    <div className={`mt-0.5 text-base font-bold tabular-nums sm:text-xl ${accent}`}>
      {value}
    </div>
  </div>
);

const QuickButton: React.FC<{
  title: string;
  desc: string;
  count: number | string;
  disabled?: boolean;
  badgeClass: string;
  icon: React.ReactNode;
  onClick: () => void;
}> = ({ title, desc, count, disabled, badgeClass, icon, onClick }) => {
  const isDisabled = disabled ?? (typeof count === 'number' && count === 0);
  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={onClick}
      className="flex min-h-[76px] flex-col justify-between rounded-xl border border-[#1E293B] bg-[#131C31] p-3 text-left transition hover:border-[#38BDF8]/50 active:scale-[0.98] disabled:opacity-40"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[#E2E8F0] sm:text-sm">
          <span className="shrink-0">{icon}</span>
          <span className="truncate">{title}</span>
        </span>
        <span
          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${badgeClass}`}
        >
          {count}
        </span>
      </div>
      <p className="mt-1 truncate text-[11px] text-[#94A3B8]">{desc}</p>
    </button>
  );
};
