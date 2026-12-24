import { useCallback, useEffect, useMemo, useState } from 'react';
import { AudioPlayerView } from './components/AudioPlayerView';
import { BankManagerView } from './components/BankManagerView';
import { ChapterReviewDrawer } from './components/ChapterReviewDrawer';
import { ChapterReviewView } from './components/ChapterReviewView';
import { ConfusionDrawer } from './components/ConfusionDrawer';
import { HomeDashboard } from './components/HomeDashboard';
import { MiniAudioBar } from './components/MiniAudioBar';
import { MockExamView } from './components/MockExamView';
import { QuizView } from './components/QuizView';
import { SplashScreen } from './components/SplashScreen';
import { SyncCenterModal } from './components/SyncCenterModal';
import { AudioPlayerProvider, useAudioPlayer } from './contexts/AudioPlayerContext';
import { CHAPTER_MAP } from './data/chapters';
import { useQuizApp } from './hooks/useQuizApp';
import type { ActiveSession, QuickMode } from './types/quiz';
import { buildQuestionQueue } from './utils/queue';

type Page = 'home' | 'quiz' | 'review' | 'mock_exam' | 'banks' | 'audio';

const MODE_TITLES: Record<QuickMode, string> = {
  review: '优先复习队列',
  wrong: '错题本（只刷“不会”）',
  recall25: '25级真题回忆专项',
  a_plus: 'A+ 高频考点专刷',
  objective: '客观题防坑专练',
  subjective: '主观题三层背诵',
  random10: '随机抽查 10 题',
  chapter: '章节专刷',
  starred: '错题与重点收藏',
};

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const handleSplashFinish = useCallback(() => setShowSplash(false), []);

  return (
    <AudioPlayerProvider>
      <AppShell />
      {showSplash && <SplashScreen onFinish={handleSplashFinish} />}
    </AudioPlayerProvider>
  );
}

function AppShell() {
  const app = useQuizApp();
  const audio = useAudioPlayer();
  const [page, setPage] = useState<Page>('home');
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [reviewChapterId, setReviewChapterId] = useState<string>('ch00');
  const [quizReviewDrawerChapterId, setQuizReviewDrawerChapterId] = useState<string | null>(null);
  const [confusionOpen, setConfusionOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const chapterQuestionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of app.activeQuestions) {
      counts[q.chapterId] = (counts[q.chapterId] ?? 0) + 1;
    }
    return counts;
  }, [app.activeQuestions]);

  const handleStartMode = useCallback(
    (mode: QuickMode, chapterId?: string) => {
      const list = buildQuestionQueue(app.activeQuestions, app.progress, mode, chapterId);
      if (list.length === 0) {
        if (mode === 'wrong') {
          showToast('当前暂无「不会」错题，太棒了！');
        } else {
          showToast('当前筛选条件下暂无题目，请先导入对应章节题库');
        }
        return;
      }
      const title =
        mode === 'chapter' && chapterId
          ? CHAPTER_MAP[chapterId]
            ? `${CHAPTER_MAP[chapterId].shortLabel} · ${CHAPTER_MAP[chapterId].title.replace(/^导论：/, '')}`
            : (app.allPacks.find((p) => p.pack.chapterId === chapterId)?.pack.chapterTitle ??
                chapterId)
          : MODE_TITLES[mode];
      setSession({
        title,
        mode,
        questionIds: list.map((q) => q.id),
        currentIndex: 0,
      });
      setQuizReviewDrawerChapterId(null);
      setPage('quiz');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [app.activeQuestions, app.allPacks, app.progress, showToast]
  );

  const handleStartPack = useCallback(
    (packId: string) => {
      const target = app.allPacks.find((p) => p.pack.packId === packId && p.enabled);
      if (!target || target.pack.questions.length === 0) {
        showToast('该专题题包暂无可用题目');
        return;
      }
      setSession({
        title: target.pack.chapterTitle,
        mode: 'chapter',
        questionIds: target.pack.questions.map((q) => q.id),
        currentIndex: 0,
      });
      setQuizReviewDrawerChapterId(null);
      setPage('quiz');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [app.allPacks, showToast]
  );

  const handleOpenChapterReview = useCallback((chapterId?: string) => {
    if (chapterId) {
      setReviewChapterId(chapterId);
    }
    setPage('review');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleOpenMockExam = useCallback(() => {
    if (app.activeQuestions.length === 0) {
      showToast('当前题库为空，无法生成模拟闭卷卷');
      return;
    }
    audio.pauseAll();
    setPage('mock_exam');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [app.activeQuestions.length, audio, showToast]);

  const handleOpenAudio = useCallback(() => {
    setPage('audio');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleListenChapter = useCallback(
    (chId: string) => {
      const ok = audio.playChapterTrack(chId);
      if (!ok) {
        showToast('本章音频暂未加载，可前往「随身听背」查看');
      }
      setPage('audio');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [audio, showToast]
  );

  useEffect(() => {
    if (page === 'mock_exam') {
      audio.pauseAll();
    }
  }, [page]);

  if (app.loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B1120] text-[#E2E8F0]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#1E293B] border-t-[#38BDF8]" />
        <p className="mt-3 text-sm text-[#94A3B8]">正在加载全18单元离线题库与重点回顾…</p>
      </div>
    );
  }

  return (
    <>
      {app.loadError && (
        <div className="border-b border-[#F43F5E]/40 bg-[#F43F5E]/15 px-4 py-2 text-center text-xs text-[#FDA4AF]">
          内置题库提示：{app.loadError}（仍可在「题库」页手动导入本地 JSON）
        </div>
      )}

      {page === 'home' && (
        <HomeDashboard
          packs={app.allPacks}
          questions={app.activeQuestions}
          progress={app.progress}
          chapterReviews={app.chapterReviews}
          reviewProgress={app.reviewProgress}
          reviewStats={app.reviewStats}
          stats={app.stats}
          confusionCount={app.activeConfusionCards.length}
          isOnline={app.isOnline}
          onStartMode={handleStartMode}
          onStartPack={handleStartPack}
          onOpenChapterReview={handleOpenChapterReview}
          onOpenMockExam={handleOpenMockExam}
          onOpenAudio={handleOpenAudio}
          onOpenConfusion={() => setConfusionOpen(true)}
          onOpenBanks={() => setPage('banks')}
          onOpenSync={() => setSyncOpen(true)}
        />
      )}

      {page === 'review' && (
        <ChapterReviewView
          chapterId={reviewChapterId}
          chapterReviews={app.chapterReviews}
          reviewProgress={app.reviewProgress}
          chapterQuestionCounts={chapterQuestionCounts}
          allConfusionCards={app.activeConfusionCards}
          onSelectChapter={setReviewChapterId}
          onStartChapterQuiz={(chId) => handleStartMode('chapter', chId)}
          onListenChapter={handleListenChapter}
          onTogglePointChecked={app.toggleReviewPointChecked}
          onToggleChapterChecked={app.toggleChapterReviewChecked}
          onOpenConfusion={() => setConfusionOpen(true)}
          onBackHome={() => setPage('home')}
        />
      )}

      {page === 'quiz' && session && (
        <QuizView
          session={session}
          questionMap={app.questionMap}
          progress={app.progress}
          confusionCount={app.activeConfusionCards.length}
          onExit={() => {
            setQuizReviewDrawerChapterId(null);
            setPage('home');
          }}
          onNavigate={(nextIdx) => {
            setSession((prev) => (prev ? { ...prev, currentIndex: nextIdx } : prev));
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onRateMastery={app.updateMastery}
          onToggleStar={app.toggleStar}
          onSaveSelfNote={app.saveSelfNote}
          onOpenConfusion={() => setConfusionOpen(true)}
          onOpenChapterReview={(chId) => setQuizReviewDrawerChapterId(chId)}
          hasChapterReview={(chId) => Boolean(app.chapterReviews[chId])}
        />
      )}

      {page === 'mock_exam' && (
        <MockExamView
          questions={app.activeQuestions}
          onExit={() => setPage('home')}
          onMarkQuestionsUnknown={app.markQuestionsUnknown}
          onOpenWrongBook={() => handleStartMode('wrong')}
          onToast={showToast}
        />
      )}

      {page === 'audio' && (
        <AudioPlayerView
          questions={app.activeQuestions}
          progress={app.progress}
          onBackHome={() => setPage('home')}
          onToast={showToast}
        />
      )}

      {page === 'banks' && (
        <BankManagerView
          packs={app.allPacks}
          storageEngine={app.storageEngine}
          onBack={() => setPage('home')}
          onOpenSync={() => setSyncOpen(true)}
          onImportPacks={app.importLocalPacks}
          onTogglePack={app.togglePackEnabled}
          onDeleteLocalPack={app.deleteLocalPack}
        />
      )}

      {/* Slide-over Chapter Review Drawer inside QuizView (preserves exact quiz state!) */}
      <ChapterReviewDrawer
        open={quizReviewDrawerChapterId !== null}
        chapterId={quizReviewDrawerChapterId ?? 'ch00'}
        review={
          quizReviewDrawerChapterId ? app.chapterReviews[quizReviewDrawerChapterId] : undefined
        }
        reviewRecord={
          quizReviewDrawerChapterId ? app.reviewProgress[quizReviewDrawerChapterId] : undefined
        }
        allConfusionCards={app.activeConfusionCards}
        onTogglePointChecked={app.toggleReviewPointChecked}
        onToggleChapterChecked={app.toggleChapterReviewChecked}
        onClose={() => setQuizReviewDrawerChapterId(null)}
      />

      <ConfusionDrawer
        open={confusionOpen}
        cards={app.activeConfusionCards}
        onClose={() => setConfusionOpen(false)}
      />

      <SyncCenterModal
        open={syncOpen}
        progress={app.progress}
        reviewProgress={app.reviewProgress}
        localPacks={app.localPacksOnly}
        onClose={() => setSyncOpen(false)}
        onApplySync={app.applySyncPayload}
        onResetProgress={app.resetProgress}
      />

      {page !== 'audio' && page !== 'mock_exam' && (
        <MiniAudioBar
          onOpenPlayer={handleOpenAudio}
          bottomOffsetClass={
            page === 'quiz'
              ? 'bottom-[116px]'
              : page === 'review'
                ? 'bottom-[74px]'
                : 'bottom-3'
          }
        />
      )}

      {toast && (
        <div className="fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-xl border border-[#38BDF8]/40 bg-[#131C31]/95 px-4 py-2 text-xs font-medium text-[#E2E8F0] shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </>
  );
}
