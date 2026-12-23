import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Flag,
  LayoutGrid,
  Lightbulb,
  Pause,
  Play,
  RefreshCw,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import type { Question } from '../types/quiz';
import {
  MOCK_EXAM_SPECS,
  formatDurationMMSS,
  generateMockExamPaper,
  isObjectiveAnswerCorrect,
  type MockExamItem,
  type MockExamPaper,
} from '../utils/mockExam';

interface MockExamViewProps {
  questions: Question[];
  onExit: () => void;
  onMarkQuestionsUnknown: (questionIds: string[]) => void;
  onOpenWrongBook: () => void;
  onToast: (msg: string) => void;
}

type ExamPhase = 'taking' | 'submitted';
type TimerMode = 'countdown' | 'stopwatch';

function getScorePresets(maxPoints: number): number[] {
  if (maxPoints === 5) return [0, 2, 3, 4, 5];
  if (maxPoints === 15) return [0, 6, 9, 12, 15];
  if (maxPoints === 25) return [0, 10, 15, 20, 25];
  return [0, Math.round(maxPoints * 0.6), maxPoints];
}

export const MockExamView: React.FC<MockExamViewProps> = ({
  questions,
  onExit,
  onMarkQuestionsUnknown,
  onOpenWrongBook,
  onToast,
}) => {
  const [paper, setPaper] = useState<MockExamPaper>(() => generateMockExamPaper(questions));
  const [phase, setPhase] = useState<ExamPhase>('taking');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [objectiveAnswers, setObjectiveAnswers] = useState<Record<string, string>>({});
  const [subjectiveDrafts, setSubjectiveDrafts] = useState<Record<string, string>>({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(new Set());
  const [subjectiveScores, setSubjectiveScores] = useState<Record<string, number>>({});
  const [timerMode, setTimerMode] = useState<TimerMode>('countdown');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerPaused, setTimerPaused] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [materialExpanded, setMaterialExpanded] = useState(true);
  const [expandedStdIds, setExpandedStdIds] = useState<Set<string>>(new Set());
  const [showWrongObjOnly, setShowWrongObjOnly] = useState(false);
  const [addedWeakQueue, setAddedWeakQueue] = useState(false);

  // Tick timer while taking exam
  useEffect(() => {
    if (phase !== 'taking' || timerPaused) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, timerPaused]);

  // Reset material box expanded state on question navigation
  useEffect(() => {
    setMaterialExpanded(true);
  }, [currentIdx]);

  const currentItem: MockExamItem | undefined = paper.items[currentIdx];

  const remainingSeconds = Math.max(0, paper.durationSeconds - elapsedSeconds);
  const timerDisplay =
    timerMode === 'countdown'
      ? formatDurationMMSS(remainingSeconds)
      : formatDurationMMSS(elapsedSeconds);

  const sectionGroups = useMemo(() => {
    return MOCK_EXAM_SPECS.map((spec) => ({
      spec,
      items: paper.items.filter((it) => it.sectionId === spec.id),
    })).filter((g) => g.items.length > 0);
  }, [paper]);

  const isItemAnswered = (item: MockExamItem): boolean => {
    if (item.isObjective) {
      return Boolean(objectiveAnswers[item.question.id]);
    }
    return Boolean((subjectiveDrafts[item.question.id] || '').trim());
  };

  const answeredCount = useMemo(
    () => paper.items.filter((it) => isItemAnswered(it)).length,
    [paper.items, objectiveAnswers, subjectiveDrafts]
  );

  // Post-submit scoring computations
  const gradingSummary = useMemo(() => {
    const objectiveItems = paper.items.filter((it) => it.isObjective);
    const subjectiveItems = paper.items.filter((it) => !it.isObjective);

    let objScore = 0;
    let objCorrectCount = 0;
    const wrongObjIds: string[] = [];

    for (const it of objectiveItems) {
      const ok = isObjectiveAnswerCorrect(it.question, objectiveAnswers[it.question.id]);
      if (ok) {
        objScore += it.points;
        objCorrectCount += 1;
      } else {
        wrongObjIds.push(it.question.id);
      }
    }

    let subjScore = 0;
    let subjGradedCount = 0;
    const lowSubjIds: string[] = [];

    for (const it of subjectiveItems) {
      const sc = subjectiveScores[it.question.id];
      if (typeof sc === 'number') {
        subjScore += sc;
        subjGradedCount += 1;
        if (sc < it.points * 0.6) {
          lowSubjIds.push(it.question.id);
        }
      } else {
        // Unscored subjective defaults to 0 until self-graded
        lowSubjIds.push(it.question.id);
      }
    }

    const sectionBreakdown = sectionGroups.map(({ spec, items }) => {
      const maxPts = items.reduce((s, it) => s + it.points, 0);
      const earnedPts = items.reduce((s, it) => {
        if (it.isObjective) {
          return s + (isObjectiveAnswerCorrect(it.question, objectiveAnswers[it.question.id]) ? it.points : 0);
        }
        return s + (subjectiveScores[it.question.id] ?? 0);
      }, 0);
      return {
        id: spec.id,
        shortLabel: spec.shortLabel,
        earnedPts,
        maxPts,
      };
    });

    const totalScore = objScore + subjScore;
    const weakIds = Array.from(new Set([...wrongObjIds, ...lowSubjIds]));

    return {
      objectiveItems,
      subjectiveItems,
      objScore,
      objCorrectCount,
      wrongObjIds,
      subjScore,
      subjGradedCount,
      totalScore,
      weakIds,
      sectionBreakdown,
    };
  }, [paper.items, objectiveAnswers, subjectiveScores, sectionGroups]);

  const handleRegenerate = () => {
    setPaper(generateMockExamPaper(questions));
    setPhase('taking');
    setCurrentIdx(0);
    setObjectiveAnswers({});
    setSubjectiveDrafts({});
    setFlaggedIds(new Set());
    setSubjectiveScores({});
    setElapsedSeconds(0);
    setTimerPaused(false);
    setConfirmSubmitOpen(false);
    setAddedWeakQueue(false);
    setExpandedStdIds(new Set());
    onToast('已按 26 级官方配比重新抽取 100 分模拟卷');
  };

  const handleSubmitPaper = () => {
    setConfirmSubmitOpen(false);
    setPhase('submitted');
    setTimerPaused(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddWeakToUnknown = () => {
    if (gradingSummary.weakIds.length === 0) {
      onToast('本卷全部达标，暂无错题或低分题需要加入！');
      return;
    }
    onMarkQuestionsUnknown(gradingSummary.weakIds);
    setAddedWeakQueue(true);
    onToast(`已将 ${gradingSummary.weakIds.length} 道错题/低分题加入「不会」重刷队列`);
  };

  const toggleFlag = (qId: string) => {
    setFlaggedIds((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  const toggleStd = (qId: string) => {
    setExpandedStdIds((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  if (paper.items.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B1120] p-6 text-center text-[#E2E8F0]">
        <p className="text-base font-semibold">当前题库不足，无法组成模拟卷</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 rounded-xl bg-[#38BDF8] px-4 py-2 text-sm font-bold text-[#0B1120]"
        >
          返回首页
        </button>
      </div>
    );
  }

  /* ===================== PHASE 2: SUBMITTED REPORT & GRADING ===================== */
  if (phase === 'submitted') {
    const pct = paper.totalPoints > 0 ? Math.round((gradingSummary.totalScore / paper.totalPoints) * 100) : 0;
    const gradeMeta =
      pct >= 85
        ? { label: '优秀冲刺', cls: 'border-[#10B981]/50 bg-[#10B981]/15 text-[#6EE7B7]' }
        : pct >= 75
          ? { label: '良好稳健', cls: 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#7DD3FC]' }
          : pct >= 60
            ? { label: '及格过线', cls: 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#FCD34D]' }
            : { label: '待强化复刷', cls: 'border-[#F43F5E]/50 bg-[#F43F5E]/15 text-[#FDA4AF]' };

    const visibleObjItems = showWrongObjOnly
      ? gradingSummary.objectiveItems.filter(
          (it) => !isObjectiveAnswerCorrect(it.question, objectiveAnswers[it.question.id])
        )
      : gradingSummary.objectiveItems;

    return (
      <div className="min-h-screen bg-[#0B1120] text-[#E2E8F0] pb-16">
        <header className="sticky top-0 z-20 border-b border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md safe-top">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExit}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#E2E8F0] hover:border-[#38BDF8]/50"
                aria-label="返回首页"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h1 className="text-sm font-bold text-[#E2E8F0] sm:text-base">
                  模拟闭卷成绩单与主观题自评
                </h1>
                <p className="text-[11px] text-[#94A3B8]">
                  用时 {formatDurationMMSS(elapsedSeconds)} · 共 {paper.items.length} 题（满分 {paper.totalPoints} 分）
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRegenerate}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-3 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>再考一套</span>
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-5xl space-y-5 px-3.5 pt-4 sm:px-4">
          {/* 100-Point Scoreboard Card */}
          <section className="rounded-2xl border border-[#38BDF8]/40 bg-gradient-to-br from-[#131C31] via-[#152542] to-[#131C31] p-4 shadow-card sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#38BDF8]/40 bg-[#0B1120] text-[#38BDF8]">
                  <Award className="h-7 w-7" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-3xl font-extrabold tabular-nums text-[#E2E8F0]">
                      {gradingSummary.totalScore}
                    </span>
                    <span className="text-sm text-[#94A3B8]">/ {paper.totalPoints} 分</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${gradeMeta.cls}`}>
                      {gradeMeta.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    客观题自动判分 <strong className="text-[#10B981]">{gradingSummary.objScore}/{paper.objectivePoints}</strong>
                    {' · '}
                    主观题自评估分 <strong className="text-[#F59E0B]">{gradingSummary.subjScore}/{paper.subjectivePoints}</strong>
                    （已评 {gradingSummary.subjGradedCount}/{gradingSummary.subjectiveItems.length} 题）
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddWeakToUnknown}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition active:scale-[0.98] ${
                    addedWeakQueue
                      ? 'border border-[#10B981]/50 bg-[#10B981]/20 text-[#6EE7B7]'
                      : 'bg-[#F43F5E] text-white hover:bg-[#FB7185]'
                  }`}
                >
                  {addedWeakQueue ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>已加入不会队列 ({gradingSummary.weakIds.length} 题)</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4" />
                      <span>一键将错题/低分题加入不会队列 ({gradingSummary.weakIds.length})</span>
                    </>
                  )}
                </button>

                {addedWeakQueue && (
                  <button
                    type="button"
                    onClick={onOpenWrongBook}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-3 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25"
                  >
                    立即刷错题本
                  </button>
                )}
              </div>
            </div>

            {/* 5-Section Score Breakdown */}
            <div className="mt-4 grid grid-cols-5 gap-1.5 sm:gap-2.5">
              {gradingSummary.sectionBreakdown.map((sec) => (
                <div
                  key={sec.id}
                  className="rounded-xl border border-[#1E293B] bg-[#0B1120]/75 px-2 py-2 text-center"
                >
                  <div className="truncate text-[11px] text-[#94A3B8]">{sec.shortLabel}</div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-[#E2E8F0] sm:text-base">
                    {sec.earnedPts}
                    <span className="text-[11px] font-normal text-[#64748B]">/{sec.maxPts}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Subjective Self-Grading Section (60 pts) — put first so user completes 100-pt score easily */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#FCD34D] sm:text-base">
                  第一步：主观题对照踩分骨架自评估分（共 {paper.subjectivePoints} 分）
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  对照下方关键词与分条要点点击估分按钮，上方 100 分总成绩将实时刷新
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {gradingSummary.subjectiveItems.map((it) => {
                const q = it.question;
                const score = subjectiveScores[q.id];
                const presets = getScorePresets(it.points);
                const stdOpen = expandedStdIds.has(q.id);
                const draft = (subjectiveDrafts[q.id] || '').trim();

                return (
                  <article
                    key={q.id}
                    className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 shadow-card space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded bg-[#F59E0B]/20 px-2 py-0.5 font-bold text-[#FCD34D]">
                            第 {it.index + 1} 题 · {it.sectionShortLabel}（{it.points}分）
                          </span>
                          <span className="rounded bg-[#0B1120] px-2 py-0.5 text-[#94A3B8]">
                            {q.chapterTitle}
                          </span>
                        </div>
                        <p className="mt-2 text-sm font-semibold leading-relaxed text-[#E2E8F0] sm:text-[15px]">
                          {q.stem}
                        </p>
                      </div>

                      <div className="shrink-0 rounded-xl border border-[#F59E0B]/40 bg-[#0B1120] px-3 py-1.5 text-center">
                        <div className="text-[10px] text-[#94A3B8]">自评得分</div>
                        <div className="text-base font-bold tabular-nums text-[#FCD34D]">
                          {typeof score === 'number' ? score : '--'} / {it.points}
                        </div>
                      </div>
                    </div>

                    {draft && (
                      <div className="rounded-xl border border-[#38BDF8]/25 bg-[#0B1120]/80 p-3 text-xs text-[#CBD5E1]">
                        <div className="mb-1 font-semibold text-[#38BDF8]">我的作答要点：</div>
                        <div className="whitespace-pre-line leading-relaxed">{draft}</div>
                      </div>
                    )}

                    {/* Reference Answer & Scoring Skeleton */}
                    <div className="rounded-xl border border-[#10B981]/30 bg-[#0B1120] p-3.5 space-y-2.5">
                      <div className="text-xs font-bold text-[#6EE7B7]">参考答案与踩分骨架</div>
                      {q.memoryLayers.summary && (
                        <p className="text-sm font-semibold text-[#E2E8F0]">{q.memoryLayers.summary}</p>
                      )}
                      {q.memoryLayers.keywords.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {q.memoryLayers.keywords.map((kw, i) => (
                            <span
                              key={i}
                              className="rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FDE68A]"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      )}
                      {q.memoryLayers.skeleton.length > 0 && (
                        <ul className="space-y-1 text-xs leading-relaxed text-[#CBD5E1] sm:text-sm">
                          {q.memoryLayers.skeleton.map((line, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {q.memoryLayers.standardText && (
                        <div>
                          <button
                            type="button"
                            onClick={() => toggleStd(q.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:underline"
                          >
                            {stdOpen ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" /> 收起教材规范全文
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" /> 展开教材规范全文
                              </>
                            )}
                          </button>
                          {stdOpen && (
                            <div className="mt-2 rounded-lg border border-[#1E293B] bg-[#131C31] p-3 text-xs leading-relaxed text-[#CBD5E1] whitespace-pre-line">
                              {q.memoryLayers.standardText}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Quick Self-Score Selector */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-medium text-[#94A3B8]">
                        点击估分（低于 {Math.ceil(it.points * 0.6)} 分将标为低分题）：
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {presets.map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              setSubjectiveScores((prev) => ({ ...prev, [q.id]: val }))
                            }
                            className={`h-8 min-w-[44px] rounded-lg border px-2 text-xs font-bold tabular-nums transition ${
                              score === val
                                ? 'border-[#F59E0B] bg-[#F59E0B] text-[#0B1120]'
                                : 'border-[#334155] bg-[#0B1120] text-[#CBD5E1] hover:border-[#F59E0B]/60'
                            }`}
                          >
                            {val}分
                          </button>
                        ))}
                        <input
                          type="number"
                          min={0}
                          max={it.points}
                          value={typeof score === 'number' ? score : ''}
                          placeholder="自定义"
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            if (!Number.isNaN(n)) {
                              const clamped = Math.max(0, Math.min(it.points, Math.round(n)));
                              setSubjectiveScores((prev) => ({ ...prev, [q.id]: clamped }));
                            }
                          }}
                          className="h-8 w-16 rounded-lg border border-[#334155] bg-[#0B1120] px-2 text-center text-xs text-[#E2E8F0] focus:border-[#38BDF8] focus:outline-none"
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Objective Auto-Graded Review (40 pts) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#38BDF8] sm:text-base">
                第二步：客观题自动判分复盘（答对 {gradingSummary.objCorrectCount}/{gradingSummary.objectiveItems.length} 题，得 {gradingSummary.objScore}/{paper.objectivePoints} 分）
              </h2>
              <button
                type="button"
                onClick={() => setShowWrongObjOnly((v) => !v)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  showWrongObjOnly
                    ? 'border-[#F43F5E] bg-[#F43F5E]/20 text-[#FDA4AF]'
                    : 'border-[#1E293B] bg-[#131C31] text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {showWrongObjOnly ? '只看错题：开' : '只看客观错题'}
              </button>
            </div>

            {visibleObjItems.length === 0 ? (
              <div className="rounded-2xl border border-[#10B981]/40 bg-[#10B981]/10 p-5 text-center text-sm font-semibold text-[#6EE7B7]">
                太棒了！客观题全部答对，零失误！
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {visibleObjItems.map((it) => {
                  const q = it.question;
                  const userAns = objectiveAnswers[q.id];
                  const ok = isObjectiveAnswerCorrect(q, userAns);
                  const stdAns = Array.isArray(q.answer) ? q.answer.join('、') : q.answer;
                  return (
                    <article
                      key={q.id}
                      className={`rounded-2xl border p-4 shadow-card space-y-2.5 ${
                        ok
                          ? 'border-[#10B981]/35 bg-[#131C31]'
                          : 'border-[#F43F5E]/45 bg-[#131C31]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#94A3B8]">
                          第 {it.index + 1} 题 · {it.sectionShortLabel} ({it.points}分)
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            ok
                              ? 'bg-[#10B981]/20 text-[#6EE7B7]'
                              : 'bg-[#F43F5E]/20 text-[#FDA4AF]'
                          }`}
                        >
                          {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                          {ok ? `+${it.points}分` : '0分'}
                        </span>
                      </div>
                      <p className="text-sm font-medium leading-relaxed text-[#E2E8F0]">{q.stem}</p>
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="text-[#94A3B8]">
                          我的作答：
                          <strong className={ok ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'}>
                            {userAns || '未作答'}
                          </strong>
                        </span>
                        <span className="text-[#94A3B8]">
                          标准答案：<strong className="text-[#6EE7B7]">{stdAns}</strong>
                        </span>
                      </div>
                      {q.trapNote && (
                        <div className="rounded-xl border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs leading-relaxed text-[#FECDD3]">
                          <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-[#F43F5E]" />
                          {q.trapNote}
                        </div>
                      )}
                      {q.mnemonic && (
                        <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3 py-2 text-xs leading-relaxed text-[#FEF3C7]">
                          <Lightbulb className="mr-1 inline h-3.5 w-3.5 text-[#F59E0B]" />
                          {q.mnemonic}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>
    );
  }

  /* ===================== PHASE 1: TAKING MOCK EXAM ===================== */
  const q = currentItem.question;
  const isFlagged = flaggedIds.has(q.id);

  const renderNavigatorGrid = (onPick?: () => void) => (
    <div className="space-y-3.5">
      {sectionGroups.map(({ spec, items }) => (
        <div key={spec.id}>
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#94A3B8]">
            <span>{spec.label}</span>
            <span>
              {items.length}×{spec.pointsPerQuestion}分
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {items.map((it) => {
              const active = it.index === currentIdx;
              const answered = isItemAnswered(it);
              const flagged = flaggedIds.has(it.question.id);
              return (
                <button
                  key={it.question.id}
                  type="button"
                  onClick={() => {
                    setCurrentIdx(it.index);
                    onPick?.();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`relative flex h-9 items-center justify-center rounded-lg border text-xs font-bold tabular-nums transition ${
                    active
                      ? 'border-[#38BDF8] bg-[#38BDF8] text-[#0B1120]'
                      : answered
                        ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#6EE7B7]'
                        : 'border-[#1E293B] bg-[#0B1120] text-[#94A3B8] hover:border-[#38BDF8]/50'
                  }`}
                >
                  {it.index + 1}
                  {flagged && (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#E2E8F0] pb-28">
      {/* Top Exam Bar */}
      <header className="sticky top-0 z-20 border-b border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md safe-top">
        <div className="mx-auto max-w-5xl px-3 py-2.5 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={onExit}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#E2E8F0] hover:border-[#38BDF8]/50"
                aria-label="退出模拟考"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-bold text-[#E2E8F0] sm:text-sm">
                    模拟闭卷卷（{paper.totalPoints}分）
                  </span>
                  <span className="shrink-0 rounded bg-[#131C31] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#38BDF8]">
                    {answeredCount}/{paper.items.length}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <button
                    type="button"
                    onClick={() =>
                      setTimerMode((m) => (m === 'countdown' ? 'stopwatch' : 'countdown'))
                    }
                    className="inline-flex items-center gap-1 font-mono font-semibold text-[#FCD34D] hover:underline"
                    title="点击切换倒计时/正计时"
                  >
                    <Clock className="h-3 w-3" />
                    <span>{timerMode === 'countdown' ? '倒计时' : '已用时'} {timerDisplay}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimerPaused((p) => !p)}
                    className="rounded bg-[#131C31] px-1.5 py-0.5 text-[10px] text-[#CBD5E1] hover:text-white"
                    aria-label={timerPaused ? '继续计时' : '暂停计时'}
                  >
                    {timerPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#131C31] px-2.5 text-xs font-medium text-[#E2E8F0] hover:border-[#38BDF8]/50 md:hidden"
              >
                <LayoutGrid className="h-4 w-4 text-[#38BDF8]" />
                <span>题卡</span>
              </button>
              <button
                type="button"
                onClick={handleRegenerate}
                className="hidden h-9 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#131C31] px-2.5 text-xs font-medium text-[#94A3B8] hover:border-[#38BDF8]/50 hover:text-[#E2E8F0] sm:inline-flex"
                title="重新抽卷"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>换卷</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#10B981] px-3 text-xs font-bold text-[#0B1120] transition hover:bg-[#34D399] active:scale-95"
              >
                <Send className="h-3.5 w-3.5" />
                <span>交卷</span>
              </button>
            </div>
          </div>

          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#1E293B]">
            <div
              className="h-full bg-[#F59E0B] transition-all duration-300"
              style={{ width: `${((currentIdx + 1) / paper.items.length) * 100}%` }}
            />
          </div>
        </div>
      </header>

      {/* Main Content: 1 col on mobile 390px, 2 cols (Question + Sticky 26-Q Card) on tablet/desktop 820px+ */}
      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-5 px-3.5 pt-4 sm:px-4 md:grid-cols-[minmax(0,1fr)_250px]">
        {/* Left/Main Question Column */}
        <div className="min-w-0 space-y-4">
          {/* Section & Question Meta */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2.5 py-1 text-xs font-bold text-[#FCD34D]">
                {currentItem.sectionLabel} · 第 {currentItem.index + 1} 题（{currentItem.points}分）
              </span>
              <span className="rounded-lg bg-[#131C31] px-2 py-1 text-[11px] text-[#94A3B8]">
                闭卷模式 · 交卷后统一判分
              </span>
            </div>

            <button
              type="button"
              onClick={() => toggleFlag(q.id)}
              className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition ${
                isFlagged
                  ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FCD34D]'
                  : 'border-[#1E293B] bg-[#131C31] text-[#94A3B8] hover:text-[#E2E8F0]'
              }`}
            >
              <Flag className={`h-3.5 w-3.5 ${isFlagged ? 'fill-[#F59E0B]' : ''}`} />
              <span>{isFlagged ? '已标记' : '标记待查'}</span>
            </button>
          </div>

          {/* Material Box if present */}
          {q.material && (
            <section className="rounded-2xl border border-[#1E293B] bg-[#0F172A] shadow-card">
              <button
                type="button"
                onClick={() => setMaterialExpanded((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#38BDF8]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <BookMarked className="h-4 w-4" />
                  背景材料（点击{materialExpanded ? '折叠' : '展开'}）
                </span>
                {materialExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {materialExpanded && (
                <div className="border-t border-[#1E293B] px-4 py-3 text-sm leading-relaxed text-[#CBD5E1] whitespace-pre-line">
                  {q.material}
                </div>
              )}
            </section>
          )}

          {/* Stem Card */}
          <article className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 shadow-card sm:p-5">
            <div className="text-[16px] font-semibold leading-relaxed text-[#E2E8F0] whitespace-pre-line sm:text-[17px]">
              {q.stem}
            </div>
          </article>

          {/* Answer Input Area */}
          {currentItem.isObjective ? (
            <section className="space-y-2.5">
              {q.options.map((opt) => {
                const selected = objectiveAnswers[q.id] === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setObjectiveAnswers((prev) => ({ ...prev, [q.id]: opt.key }))
                    }
                    className={`flex min-h-[54px] w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition active:scale-[0.99] ${
                      selected
                        ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                        : 'border-[#1E293B] bg-[#131C31] text-[#E2E8F0] hover:border-[#38BDF8]/50'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${
                        selected
                          ? 'border-[#38BDF8] bg-[#38BDF8] text-[#0B1120]'
                          : 'border-[#334155] bg-[#0B1120] text-[#94A3B8]'
                      }`}
                    >
                      {opt.key}
                    </span>
                    <span className="flex-1 text-sm leading-snug sm:text-[15px]">{opt.text}</span>
                  </button>
                );
              })}
            </section>
          ) : (
            <section className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#38BDF8]">闭卷作答区（建议分条列出要点与关键词）</span>
                <span className="text-[#64748B]">交卷后对照参考答案自评估分</span>
              </div>
              <textarea
                value={subjectiveDrafts[q.id] ?? ''}
                onChange={(e) =>
                  setSubjectiveDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                }
                rows={7}
                placeholder="在此输入你的总括句 + 分条要点（也可口头默背或纸笔作答后直接交卷估分）…"
                className="w-full rounded-xl border border-[#1E293B] bg-[#0B1120] p-3 text-sm leading-relaxed text-[#E2E8F0] placeholder-[#475569] focus:border-[#38BDF8] focus:outline-none"
              />
            </section>
          )}
        </div>

        {/* Right Sticky Navigator Panel on Tablet / Desktop (820px+) */}
        <aside className="hidden md:block">
          <div className="sticky top-24 rounded-2xl border border-[#1E293B] bg-[#131C31] p-3.5 shadow-card space-y-3">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-2">
              <span className="text-xs font-bold text-[#E2E8F0]">26 题分节答题卡</span>
              <span className="text-[11px] text-[#94A3B8]">
                已答 {answeredCount}/{paper.items.length}
              </span>
            </div>
            {renderNavigatorGrid()}
          </div>
        </aside>
      </main>

      {/* Bottom Prev / Next Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md safe-bottom">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2.5 px-3.5 py-3 sm:px-4">
          <button
            type="button"
            disabled={currentIdx <= 0}
            onClick={() => {
              setCurrentIdx((i) => Math.max(0, i - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex h-11 flex-1 items-center justify-center gap-1 rounded-xl border border-[#1E293B] bg-[#131C31] text-sm font-semibold text-[#E2E8F0] disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>上一题</span>
          </button>

          {currentIdx < paper.items.length - 1 ? (
            <button
              type="button"
              onClick={() => {
                setCurrentIdx((i) => Math.min(paper.items.length - 1, i + 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex h-11 flex-1 items-center justify-center gap-1 rounded-xl bg-[#38BDF8] text-sm font-bold text-[#0B1120] hover:bg-[#7DD3FC]"
            >
              <span>下一题</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#10B981] text-sm font-bold text-[#0B1120] hover:bg-[#34D399]"
            >
              <Send className="h-4 w-4" />
              <span>完成并交卷评分</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Navigator Sheet */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-xs md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="模拟卷答题卡"
        >
          <div className="absolute inset-0" onClick={() => setSheetOpen(false)} />
          <div className="relative z-10 max-h-[82vh] w-full overflow-y-auto rounded-t-3xl border-t border-[#1E293B] bg-[#0B1120] p-4 safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#E2E8F0]">26 题分节答题卡</h2>
                <p className="text-xs text-[#94A3B8]">
                  已作答 {answeredCount}/{paper.items.length} · 橙点为标记待查
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#94A3B8]"
                aria-label="关闭答题卡"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavigatorGrid(() => setSheetOpen(false))}
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {confirmSubmitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="确认交卷"
        >
          <div className="absolute inset-0" onClick={() => setConfirmSubmitOpen(false)} />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-[#1E293B] bg-[#131C31] p-5 shadow-2xl space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#E2E8F0]">确认现在交卷吗？</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                当前已作答 <strong className="text-[#38BDF8]">{answeredCount}</strong> / {paper.items.length} 题（客观题已答{' '}
                {paper.items.filter((it) => it.isObjective && objectiveAnswers[it.question.id]).length}/
                {paper.items.filter((it) => it.isObjective).length} 题）。交卷后客观题将立即自动判分，主观题可对照参考答案自评。
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="h-10 rounded-xl border border-[#334155] bg-[#0B1120] text-xs font-semibold text-[#CBD5E1]"
              >
                继续作答
              </button>
              <button
                type="button"
                onClick={handleSubmitPaper}
                className="h-10 rounded-xl bg-[#10B981] text-xs font-bold text-[#0B1120] hover:bg-[#34D399]"
              >
                确认交卷评分
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
