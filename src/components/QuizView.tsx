import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  HelpCircle,
  Lightbulb,
  PenLine,
  Sparkles,
  Square,
  Star,
  Table2,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import {
  OBJECTIVE_TYPES,
  QUESTION_TYPE_LABELS,
  type ActiveSession,
  type MasteryStatus,
  type Priority,
  type Question,
  type QuestionProgress,
} from '../types/quiz';
import { collectClozeBlankIds } from '../utils/cloze';
import { buildQuestionTtsScript } from '../utils/ttsEngine';
import { ClozeText } from './ClozeText';

interface QuizViewProps {
  session: ActiveSession;
  questionMap: Record<string, Question>;
  progress: Record<string, QuestionProgress>;
  confusionCount: number;
  onExit: () => void;
  onNavigate: (nextIndex: number) => void;
  onRateMastery: (
    questionId: string,
    status: MasteryStatus,
    options?: { isWrongAttempt?: boolean }
  ) => void;
  onToggleStar: (questionId: string) => void;
  onSaveSelfNote: (questionId: string, note: string) => void;
  onOpenConfusion: () => void;
  onOpenChapterReview: (chapterId: string) => void;
  hasChapterReview: (chapterId: string) => boolean;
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

function statusBadgeMeta(status: MasteryStatus) {
  if (status === 'mastered') {
    return { label: '已掌握', cls: 'bg-[#10B981]/20 text-[#6EE7B7] border-[#10B981]/40' };
  }
  if (status === 'fuzzy') {
    return { label: '模糊', cls: 'bg-[#F59E0B]/20 text-[#FCD34D] border-[#F59E0B]/40' };
  }
  if (status === 'unknown') {
    return { label: '不会', cls: 'bg-[#F43F5E]/20 text-[#FDA4AF] border-[#F43F5E]/40' };
  }
  return { label: '未刷', cls: 'bg-[#1E293B] text-[#94A3B8] border-[#334155]' };
}

export const QuizView: React.FC<QuizViewProps> = ({
  session,
  questionMap,
  progress,
  confusionCount,
  onExit,
  onNavigate,
  onRateMastery,
  onToggleStar,
  onSaveSelfNote,
  onOpenConfusion,
  onOpenChapterReview,
  hasChapterReview,
}) => {
  const audio = useAudioPlayer();
  const total = session.questionIds.length;
  const currentId = session.questionIds[session.currentIndex];
  const question = questionMap[currentId];
  const currentProgress = progress[currentId];
  const currentStatus: MasteryStatus = currentProgress?.status ?? 'unseen';
  const isObjective = question ? OBJECTIVE_TYPES.has(question.type) : false;

  // Objective state
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [showStandardInObj, setShowStandardInObj] = useState(false);

  // Subjective state
  const [materialExpanded, setMaterialExpanded] = useState(true);
  const [revealedLayer, setRevealedLayer] = useState<0 | 1 | 2 | 3>(0);
  const [clozeEnabled, setClozeEnabled] = useState(false);
  const [revealedBlanks, setRevealedBlanks] = useState<Set<string>>(new Set());
  const [showDraftBox, setShowDraftBox] = useState(false);
  const [draftText, setDraftText] = useState('');

  // Reset per-question ephemeral UI state when changing question
  useEffect(() => {
    setSelectedKeys([]);
    setSubmitted(false);
    setShowStandardInObj(false);
    setMaterialExpanded(true);
    setRevealedLayer(0);
    setRevealedBlanks(new Set());
    setDraftText(currentProgress?.selfNote ?? '');
    setShowDraftBox(Boolean(currentProgress?.selfNote));
  }, [currentId]);

  const correctAnswerSet = useMemo(() => {
    if (!question) return new Set<string>();
    if (Array.isArray(question.answer)) {
      return new Set(question.answer.map((a) => a.trim()));
    }
    return new Set([String(question.answer).trim()]);
  }, [question]);

  const isAnswerCorrect = useMemo(() => {
    if (!submitted || !question) return false;
    if (selectedKeys.length !== correctAnswerSet.size) return false;
    return selectedKeys.every((k) => correctAnswerSet.has(k));
  }, [submitted, question, selectedKeys, correctAnswerSet]);

  const handleSelectOption = useCallback(
    (key: string) => {
      if (!question || submitted) return;
      if (question.type === 'multi_choice') {
        setSelectedKeys((prev) =>
          prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
      } else {
        // single_choice or true_false: instant feedback!
        const nextSel = [key];
        setSelectedKeys(nextSel);
        setSubmitted(true);
        const correct = correctAnswerSet.has(key) && correctAnswerSet.size === 1;
        // Record wrong attempt automatically if missed (still allows manual override in thumb bar)
        if (!correct) {
          onRateMastery(question.id, 'unknown', { isWrongAttempt: true });
        } else if (currentStatus === 'unseen') {
          onRateMastery(question.id, 'mastered');
        }
      }
    },
    [question, submitted, correctAnswerSet, onRateMastery, currentStatus]
  );

  const handleSubmitMulti = useCallback(() => {
    if (!question || submitted || selectedKeys.length === 0) return;
    setSubmitted(true);
    const correct =
      selectedKeys.length === correctAnswerSet.size &&
      selectedKeys.every((k) => correctAnswerSet.has(k));
    if (!correct) {
      onRateMastery(question.id, 'unknown', { isWrongAttempt: true });
    } else if (currentStatus === 'unseen') {
      onRateMastery(question.id, 'mastered');
    }
  }, [question, submitted, selectedKeys, correctAnswerSet, onRateMastery, currentStatus]);

  const handleToggleBlank = useCallback((blankId: string) => {
    setRevealedBlanks((prev) => {
      const next = new Set(prev);
      if (next.has(blankId)) next.delete(blankId);
      else next.add(blankId);
      return next;
    });
  }, []);

  // Compute exact blank IDs for "全部显示" button
  const handleRevealAllBlanks = useCallback(() => {
    if (!question) return;
    const allIds = new Set<string>();
    const kws = question.memoryLayers.keywords || [];
    (question.memoryLayers.skeleton || []).forEach((line, idx) => {
      for (const id of collectClozeBlankIds(line, kws, `skel-${idx}`)) {
        allIds.add(id);
      }
    });
    if (question.memoryLayers.standardText) {
      for (const id of collectClozeBlankIds(question.memoryLayers.standardText, kws, 'std')) {
        allIds.add(id);
      }
    }
    setRevealedBlanks(allIds);
  }, [question]);

  const handleHideAllBlanks = useCallback(() => {
    setRevealedBlanks(new Set());
  }, []);

  const handleRateAndMaybeNext = useCallback(
    (status: MasteryStatus) => {
      if (!question) return;
      onRateMastery(question.id, status);
      if (session.currentIndex < total - 1) {
        onNavigate(session.currentIndex + 1);
      }
    },
    [question, onRateMastery, session.currentIndex, total, onNavigate]
  );

  // Keyboard shortcuts for tablet / desktop
  useEffect(() => {
    if (!question) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (session.currentIndex > 0) onNavigate(session.currentIndex - 1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (session.currentIndex < total - 1) onNavigate(session.currentIndex + 1);
        return;
      }

      if (isObjective && !submitted) {
        const idx = Number.parseInt(e.key, 10) - 1;
        if (idx >= 0 && idx < question.options.length) {
          e.preventDefault();
          handleSelectOption(question.options[idx].key);
          return;
        }
        if (e.key === 'Enter' && question.type === 'multi_choice' && selectedKeys.length > 0) {
          e.preventDefault();
          handleSubmitMulti();
          return;
        }
      }

      if (!isObjective && e.code === 'Space') {
        e.preventDefault();
        setRevealedLayer((prev) => (prev < 3 ? ((prev + 1) as 0 | 1 | 2 | 3) : 3));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    question,
    isObjective,
    submitted,
    session.currentIndex,
    total,
    onNavigate,
    handleSelectOption,
    handleSubmitMulti,
    selectedKeys.length,
  ]);

  if (!question) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B1120] p-6 text-center text-[#E2E8F0]">
        <p className="text-base font-medium">当前队列暂无可刷题目</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 rounded-xl bg-[#38BDF8] px-4 py-2 text-sm font-semibold text-[#0B1120]"
        >
          返回首页
        </button>
      </div>
    );
  }

  const stBadge = statusBadgeMeta(currentStatus);

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#E2E8F0] pb-44">
      {/* Top Info Bar */}
      <header className="sticky top-0 z-20 border-b border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md safe-top">
        <div className="mx-auto max-w-4xl px-3 py-2.5 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={onExit}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-95"
                aria-label="返回首页"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-semibold text-[#E2E8F0] sm:text-sm">
                    {session.title}
                  </span>
                  <span className="shrink-0 rounded-md bg-[#131C31] px-1.5 py-0.5 text-xs font-bold tabular-nums text-[#38BDF8]">
                    {session.currentIndex + 1}/{total}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold leading-none ${priorityBadgeStyle(
                      question.priority
                    )}`}
                  >
                    {question.priority}
                  </span>
                  <span className="rounded bg-[#1E293B] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#E2E8F0]">
                    {QUESTION_TYPE_LABELS[question.type]}
                  </span>
                  {question.pageRef && (
                    <span className="rounded bg-[#0F172A] px-1.5 py-0.5 text-[10px] leading-none text-[#94A3B8]">
                      {question.pageRef}
                    </span>
                  )}
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] leading-none ${stBadge.cls}`}>
                    {stBadge.label}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleStar(question.id)}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-95 ${
                  currentProgress?.starred
                    ? 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#F59E0B]'
                    : 'border-[#1E293B] bg-[#131C31] text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
                aria-label="收藏本题"
                title="收藏错题/重点"
              >
                <Star
                  className={`h-4 w-4 ${currentProgress?.starred ? 'fill-[#F59E0B]' : ''}`}
                />
              </button>
              {hasChapterReview(question.chapterId) && (
                <button
                  type="button"
                  onClick={() => onOpenChapterReview(question.chapterId)}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#38BDF8]/40 bg-[#131C31] px-2 text-xs font-medium text-[#7DD3FC] transition hover:border-[#38BDF8] active:scale-95 sm:px-2.5"
                  title="查看本章重点知识回顾（不丢失当前作答）"
                >
                  <BookOpen className="h-4 w-4" />
                  <span className="sm:hidden">回顾</span>
                  <span className="hidden sm:inline">本章回顾</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenConfusion}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#F59E0B]/35 bg-[#131C31] px-2 text-xs font-medium text-[#FCD34D] transition hover:border-[#F59E0B] active:scale-95 sm:px-2.5"
                title="全书易混对照表"
              >
                <Table2 className="h-4 w-4" />
                <span className="sm:hidden">易混</span>
                <span className="hidden sm:inline">易混对照</span>
                <span className="hidden rounded bg-[#0B1120] px-1 text-[10px] text-[#94A3B8] md:inline">
                  {confusionCount}
                </span>
              </button>
            </div>
          </div>

          {/* Progress strip */}
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#1E293B]">
            <div
              className="h-full bg-[#38BDF8] transition-all duration-300"
              style={{ width: `${((session.currentIndex + 1) / total) * 100}%` }}
            />
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-4xl space-y-4 px-3.5 pt-4 sm:px-4">
        {/* Source Tags & Chapter Subtitle */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[#94A3B8]">
            {question.chapterTitle}
          </span>
          {question.sourceTags.map((tag) => (
            <span
              key={tag}
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                tag.includes('官方')
                  ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                  : tag.includes('老师')
                    ? 'bg-[#F59E0B]/15 text-[#FCD34D]'
                    : tag.includes('加练')
                      ? 'bg-[#A855F7]/15 text-[#D8B4FE]'
                      : 'bg-[#1E293B] text-[#94A3B8]'
              }`}
            >
              {tag}
            </span>
          ))}
        </div>

        {/* Material Quote Box (for material_analysis or any question with material) */}
        {question.material && (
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
              {materialExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
            {materialExpanded && (
              <div className="border-t border-[#1E293B] px-4 py-3 text-sm leading-relaxed text-[#CBD5E1] whitespace-pre-line">
                {question.material}
              </div>
            )}
          </section>
        )}

        {/* Stem Card */}
        <article className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 shadow-card sm:p-5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1 text-[16px] font-semibold leading-relaxed text-[#E2E8F0] whitespace-pre-line sm:text-[17px]">
              {question.stem}
            </div>
            <button
              type="button"
              onClick={() => {
                const includeAns = isObjective ? submitted : revealedLayer >= 2;
                audio.speakQuickText(
                  `q-${question.id}`,
                  question.stem.slice(0, 24),
                  buildQuestionTtsScript(question, includeAns)
                );
              }}
              aria-label={
                audio.quickSpeakingId === `q-${question.id}` && audio.isPlaying
                  ? '停止朗读本题'
                  : '朗读本题'
              }
              title={
                (isObjective ? submitted : revealedLayer >= 2)
                  ? '朗读题干、答案与防坑要点'
                  : '朗读题干'
              }
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition active:scale-95 ${
                audio.quickSpeakingId === `q-${question.id}` && audio.isPlaying
                  ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                  : 'border-[#334155] bg-[#0B1120] text-[#94A3B8] hover:border-[#38BDF8]/60 hover:text-[#7DD3FC]'
              }`}
            >
              {audio.quickSpeakingId === `q-${question.id}` && audio.isPlaying ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </article>

        {/* Branch A: Objective Question Mode */}
        {isObjective ? (
          <section className="space-y-2.5">
            {question.options.map((opt, idx) => {
              const isSelected = selectedKeys.includes(opt.key);
              const isCorrectOpt = correctAnswerSet.has(opt.key);

              let cardStyle =
                'border-[#1E293B] bg-[#131C31] hover:border-[#38BDF8]/50 text-[#E2E8F0]';
              let keyStyle = 'border-[#334155] bg-[#0B1120] text-[#94A3B8]';

              if (!submitted && isSelected) {
                cardStyle = 'border-[#38BDF8] bg-[#38BDF8]/15 text-white';
                keyStyle = 'border-[#38BDF8] bg-[#38BDF8] text-[#0B1120]';
              } else if (submitted) {
                if (isCorrectOpt) {
                  cardStyle = 'border-[#10B981] bg-[#10B981]/15 text-[#ECFDF5]';
                  keyStyle = 'border-[#10B981] bg-[#10B981] text-[#0B1120]';
                } else if (isSelected && !isCorrectOpt) {
                  cardStyle = 'border-[#F43F5E] bg-[#F43F5E]/15 text-[#FFF1F2]';
                  keyStyle = 'border-[#F43F5E] bg-[#F43F5E] text-white';
                } else {
                  cardStyle = 'border-[#1E293B]/60 bg-[#131C31]/50 text-[#64748B]';
                }
              }

              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={submitted}
                  onClick={() => handleSelectOption(opt.key)}
                  className={`flex min-h-[54px] w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition active:scale-[0.99] ${cardStyle}`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${keyStyle}`}
                  >
                    {submitted && isCorrectOpt ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      opt.key
                    )}
                  </span>
                  <span className="flex-1 text-sm leading-snug sm:text-[15px]">
                    {opt.text}
                  </span>
                  <span className="hidden text-[11px] text-[#64748B] md:inline">
                    {idx + 1}
                  </span>
                </button>
              );
            })}

            {/* Multi-choice submit CTA */}
            {question.type === 'multi_choice' && !submitted && (
              <button
                type="button"
                disabled={selectedKeys.length === 0}
                onClick={handleSubmitMulti}
                className="mt-2 flex h-12 w-full items-center justify-center rounded-2xl bg-[#38BDF8] text-sm font-bold text-[#0B1120] transition hover:bg-[#7DD3FC] active:scale-[0.99] disabled:opacity-40"
              >
                确认提交（已选 {selectedKeys.join('、') || '0 项'}）
              </button>
            )}

            {/* 3-Segment Analysis Card after submission */}
            {submitted && (
              <div className="mt-4 space-y-3">
                {/* Result banner */}
                <div
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                    isAnswerCorrect
                      ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#6EE7B7]'
                      : 'border-[#F43F5E]/50 bg-[#F43F5E]/15 text-[#FDA4AF]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold">
                    {isAnswerCorrect ? (
                      <>
                        <CheckCircle2 className="h-5 w-5 text-[#10B981]" />
                        <span>回答正确！</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-5 w-5 text-[#F43F5E]" />
                        <span>回答有误，已自动标记为「不会」待复刷</span>
                      </>
                    )}
                  </div>
                  <div className="text-xs font-semibold">
                    标准答案：
                    <span className="ml-1 rounded bg-[#0B1120]/70 px-2 py-0.5 text-[#E2E8F0]">
                      {Array.isArray(question.answer)
                        ? question.answer.join('、')
                        : question.answer}
                    </span>
                  </div>
                </div>

                {/* Segment 1: Trap Note (Red box) */}
                {question.trapNote && (
                  <div className="rounded-2xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 p-4">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#FDA4AF]">
                      <AlertTriangle className="h-4 w-4 text-[#F43F5E]" />
                      易混防坑提醒
                    </div>
                    <p className="text-sm leading-relaxed text-[#FECDD3]">
                      {question.trapNote}
                    </p>
                  </div>
                )}

                {/* Segment 2: Mnemonic (Amber gold) */}
                {question.mnemonic && (
                  <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-4">
                    <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#FCD34D]">
                      <Lightbulb className="h-4 w-4 text-[#F59E0B]" />
                      一句话记忆锚点
                    </div>
                    <p className="text-sm font-semibold leading-relaxed text-[#FEF3C7]">
                      {question.mnemonic}
                    </p>
                  </div>
                )}

                {/* Segment 3: Summary + Skeleton + StandardText */}
                <div className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#38BDF8]">
                      教材核心表述与要点
                    </span>
                    {question.memoryLayers.standardText && (
                      <button
                        type="button"
                        onClick={() => setShowStandardInObj((v) => !v)}
                        className="text-xs text-[#94A3B8] hover:text-[#38BDF8]"
                      >
                        {showStandardInObj ? '收起完整原文' : '展开完整原文'}
                      </button>
                    )}
                  </div>
                  {question.memoryLayers.summary && (
                    <p className="text-sm font-medium leading-relaxed text-[#E2E8F0]">
                      {question.memoryLayers.summary}
                    </p>
                  )}
                  {question.memoryLayers.skeleton.length > 0 && (
                    <ul className="space-y-1.5 text-sm text-[#CBD5E1]">
                      {question.memoryLayers.skeleton.map((line, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]" />
                          <span className="leading-relaxed">{line}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {showStandardInObj && question.memoryLayers.standardText && (
                    <div className="rounded-xl border border-[#1E293B] bg-[#0B1120] p-3 text-sm leading-relaxed text-[#CBD5E1] whitespace-pre-line">
                      {question.memoryLayers.standardText}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        ) : (
          /* Branch B: Subjective Question Mode (3-Layer Progressive + Cloze) */
          <section className="space-y-3">
            {/* Optional self-recitation keyword scratchpad */}
            <div className="rounded-2xl border border-[#1E293B] bg-[#131C31]/80 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowDraftBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#E2E8F0]"
                >
                  <PenLine className="h-3.5 w-3.5 text-[#38BDF8]" />
                  <span>
                    {showDraftBox ? '收起自写关键词区' : '展开关键词自写区（可选，直接默背可跳过）'}
                  </span>
                </button>
                {showDraftBox && draftText !== (currentProgress?.selfNote ?? '') && (
                  <button
                    type="button"
                    onClick={() => onSaveSelfNote(question.id, draftText)}
                    className="rounded-lg bg-[#38BDF8]/20 px-2.5 py-1 text-xs font-semibold text-[#38BDF8]"
                  >
                    保存笔记
                  </button>
                )}
              </div>
              {showDraftBox && (
                <textarea
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onBlur={() => onSaveSelfNote(question.id, draftText)}
                  rows={3}
                  placeholder="默写核心踩分关键词（例如：总括句 + 一级要点），留空也可直接默背揭晓……"
                  className="mt-2.5 w-full rounded-xl border border-[#1E293B] bg-[#0B1120] p-3 text-sm text-[#E2E8F0] placeholder-[#475569] focus:border-[#38BDF8] focus:outline-none"
                />
              )}
            </div>

            {/* Progressive Reveal Controls + Cloze Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#1E293B] bg-[#131C31] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRevealedLayer((prev) =>
                      prev < 3 ? ((prev + 1) as 0 | 1 | 2 | 3) : 3
                    )
                  }
                  disabled={revealedLayer >= 3}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#38BDF8] px-3 text-xs font-bold text-[#0B1120] transition hover:bg-[#7DD3FC] active:scale-95 disabled:opacity-40"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {revealedLayer === 0
                    ? '揭晓第 1 层：关键词'
                    : revealedLayer === 1
                      ? '揭晓第 2 层：骨架'
                      : revealedLayer === 2
                        ? '揭晓第 3 层：规范表述'
                        : '已全部揭晓'}
                </button>
                <button
                  type="button"
                  onClick={() => setRevealedLayer((prev) => (prev === 3 ? 0 : 3))}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#0B1120] px-2.5 text-xs font-medium text-[#CBD5E1] hover:border-[#38BDF8]/50"
                >
                  {revealedLayer === 3 ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      全部隐藏
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      一键全开
                    </>
                  )}
                </button>
              </div>

              {/* Cloze Mode Toggle */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setClozeEnabled((v) => !v);
                    setRevealedBlanks(new Set());
                    if (revealedLayer < 2) setRevealedLayer(3);
                  }}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition active:scale-95 ${
                    clozeEnabled
                      ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FCD34D]'
                      : 'border-[#1E293B] bg-[#0B1120] text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  <span>挖空模式：{clozeEnabled ? '开' : '关'}</span>
                </button>
                {clozeEnabled && (
                  <>
                    <button
                      type="button"
                      onClick={handleHideAllBlanks}
                      className="h-9 rounded-xl border border-[#1E293B] bg-[#0B1120] px-2 text-[11px] text-[#94A3B8] hover:text-[#E2E8F0]"
                    >
                      全遮
                    </button>
                    <button
                      type="button"
                      onClick={handleRevealAllBlanks}
                      className="h-9 rounded-xl border border-[#1E293B] bg-[#0B1120] px-2 text-[11px] text-[#FCD34D] hover:border-[#F59E0B]/50"
                    >
                      全显
                    </button>
                  </>
                )}
              </div>
            </div>

            {revealedLayer === 0 && (
              <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131C31]/40 px-4 py-8 text-center">
                <p className="text-sm font-medium text-[#94A3B8]">
                  答案默认隐藏 · 先闭卷默背「1 句总括 + 一级要点」
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  点击上方「揭晓第 1 层」逐层自测，平板/电脑也可按 Space 空格键逐层展开
                </p>
              </div>
            )}

            {/* Layer 1: Keywords Pills */}
            {revealedLayer >= 1 && (
              <div className="rounded-2xl border border-[#F59E0B]/35 bg-[#131C31] p-4 shadow-card">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#FCD34D]">
                    第 1 层 · 踩分关键词锚点
                  </span>
                  <span className="text-[11px] text-[#94A3B8]">
                    共 {question.memoryLayers.keywords.length} 个词组
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {question.memoryLayers.keywords.map((kw, i) => (
                    <span
                      key={`${kw}-${i}`}
                      className="rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-1 text-xs font-semibold text-[#FDE68A]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
                {question.mnemonic && (
                  <div className="mt-3 flex items-start gap-1.5 rounded-xl bg-[#0B1120] px-3 py-2 text-xs text-[#FCD34D]">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                    <span>速记口诀：{question.mnemonic}</span>
                  </div>
                )}
              </div>
            )}

            {/* Layer 2: Summary + Skeleton */}
            {revealedLayer >= 2 && (
              <div className="rounded-2xl border border-[#38BDF8]/35 bg-[#131C31] p-4 shadow-card space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#38BDF8]">
                    第 2 层 · 1 句总括 + 分条踩分骨架
                  </span>
                  {clozeEnabled && (
                    <span className="text-[11px] text-[#F59E0B]">点击深色块单独翻开</span>
                  )}
                </div>

                {question.memoryLayers.summary && (
                  <div className="rounded-xl border border-[#38BDF8]/25 bg-[#0B1120] p-3 text-sm font-semibold leading-relaxed text-[#E2E8F0]">
                    {question.memoryLayers.summary}
                  </div>
                )}

                {question.memoryLayers.skeleton.length > 0 && (
                  <ul className="space-y-2 text-sm text-[#CBD5E1]">
                    {question.memoryLayers.skeleton.map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]" />
                        <div className="flex-1">
                          <ClozeText
                            text={line}
                            keywords={question.memoryLayers.keywords}
                            scopePrefix={`skel-${i}`}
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
            )}

            {/* Layer 3: Full Standard Text + Trap Note */}
            {revealedLayer >= 3 && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#10B981]/35 bg-[#131C31] p-4 shadow-card">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#6EE7B7]">
                      第 3 层 · 教材规范完整表述
                    </span>
                    {clozeEnabled && (
                      <span className="text-[11px] text-[#F59E0B]">
                        挖空自测中（点击翻开）
                      </span>
                    )}
                  </div>
                  <ClozeText
                    text={question.memoryLayers.standardText}
                    keywords={question.memoryLayers.keywords}
                    scopePrefix="std"
                    clozeEnabled={clozeEnabled}
                    revealedBlanks={revealedBlanks}
                    onToggleBlank={handleToggleBlank}
                    className="text-sm text-[#E2E8F0] sm:text-[15px]"
                  />
                </div>

                {question.trapNote && (
                  <div className="rounded-2xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 p-4">
                    <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#FDA4AF]">
                      <AlertTriangle className="h-4 w-4 text-[#F43F5E]" />
                      闭卷失分防坑提醒
                    </div>
                    <p className="text-sm leading-relaxed text-[#FECDD3]">
                      {question.trapNote}
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Fixed Bottom Thumb Operation Bar (Mobile single-hand friendly) */}
      <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md safe-bottom">
        <div className="mx-auto max-w-4xl px-3 pt-2.5 pb-2 sm:px-4">
          {/* 3 Mastery Self-Rating Big Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleRateAndMaybeNext('unknown')}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold transition active:scale-[0.97] ${
                currentStatus === 'unknown'
                  ? 'border-[#F43F5E] bg-[#F43F5E] text-white'
                  : 'border-[#F43F5E]/40 bg-[#F43F5E]/15 text-[#FDA4AF] hover:bg-[#F43F5E]/25'
              }`}
            >
              <XCircle className="h-4 w-4" />
              <span>不会</span>
            </button>
            <button
              type="button"
              onClick={() => handleRateAndMaybeNext('fuzzy')}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold transition active:scale-[0.97] ${
                currentStatus === 'fuzzy'
                  ? 'border-[#F59E0B] bg-[#F59E0B] text-[#0B1120]'
                  : 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FCD34D] hover:bg-[#F59E0B]/25'
              }`}
            >
              <HelpCircle className="h-4 w-4" />
              <span>模糊</span>
            </button>
            <button
              type="button"
              onClick={() => handleRateAndMaybeNext('mastered')}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold transition active:scale-[0.97] ${
                currentStatus === 'mastered'
                  ? 'border-[#10B981] bg-[#10B981] text-[#0B1120]'
                  : 'border-[#10B981]/40 bg-[#10B981]/15 text-[#6EE7B7] hover:bg-[#10B981]/25'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>已掌握</span>
            </button>
          </div>

          {/* Prev / Next Navigation Row */}
          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={session.currentIndex === 0}
              onClick={() => onNavigate(session.currentIndex - 1)}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-[#1E293B] bg-[#131C31] text-xs font-semibold text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-[0.98] disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
              上一题
            </button>
            <span className="hidden px-2 text-[11px] text-[#64748B] md:inline">
              快捷键：1-4 选答案 · Space 展开层 · ←/→ 切题
            </span>
            <button
              type="button"
              disabled={session.currentIndex >= total - 1}
              onClick={() => onNavigate(session.currentIndex + 1)}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-[#1E293B] bg-[#131C31] text-xs font-semibold text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-[0.98] disabled:opacity-35"
            >
              下一题
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
