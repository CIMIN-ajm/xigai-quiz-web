import { useCallback, useEffect, useMemo, useState } from 'react';
import { getStorageEngineLabel, storageGet, storageSet } from '../storage/idb';
import { mergeProgressRecords, mergeReviewProgressRecords } from '../storage/syncCodec';
import type {
  BankManifest,
  ChapterReview,
  ChapterReviewsFile,
  ConfusionCard,
  DailyActivity,
  LoadedPack,
  MasteryStatus,
  MergeSummary,
  Question,
  QuestionPack,
  QuestionProgress,
  ReviewProgressRecord,
  SyncPayload,
} from '../types/quiz';
import { getTodayKey } from '../utils/queue';

interface LocalPackRecord {
  pack: QuestionPack;
  importedAt: string;
  fileName?: string;
}

const STORAGE_KEYS = {
  localPacks: 'localPacks',
  disabledPackIds: 'disabledPackIds',
  progress: 'progress',
  dailyActivity: 'dailyActivity',
  reviewProgress: 'reviewProgress',
} as const;

export function useQuizApp() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [storageEngine, setStorageEngine] = useState('IndexedDB');
  const [builtinPacks, setBuiltinPacks] = useState<LoadedPack[]>([]);
  const [localPackRecords, setLocalPackRecords] = useState<LocalPackRecord[]>([]);
  const [disabledPackIds, setDisabledPackIds] = useState<string[]>([]);
  const [progress, setProgress] = useState<Record<string, QuestionProgress>>({});
  const [dailyActivity, setDailyActivity] = useState<DailyActivity>({
    date: getTodayKey(),
    reviewedIds: [],
  });
  const [chapterReviews, setChapterReviews] = useState<Record<string, ChapterReview>>({});
  const [reviewProgress, setReviewProgress] = useState<Record<string, ReviewProgressRecord>>({});
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Track online/offline status for PWA indicator
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Bootstrap builtin packs + chapter reviews + IndexedDB state
  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const [
          engineLabel,
          savedLocal,
          savedDisabled,
          savedProgress,
          savedDaily,
          savedReviewProgress,
        ] = await Promise.all([
          getStorageEngineLabel(),
          storageGet<LocalPackRecord[]>(STORAGE_KEYS.localPacks, []),
          storageGet<string[]>(STORAGE_KEYS.disabledPackIds, []),
          storageGet<Record<string, QuestionProgress>>(STORAGE_KEYS.progress, {}),
          storageGet<DailyActivity>(STORAGE_KEYS.dailyActivity, {
            date: getTodayKey(),
            reviewedIds: [],
          }),
          storageGet<Record<string, ReviewProgressRecord>>(STORAGE_KEYS.reviewProgress, {}),
        ]);

        if (cancelled) return;
        setStorageEngine(engineLabel);
        setLocalPackRecords(Array.isArray(savedLocal) ? savedLocal : []);
        setDisabledPackIds(Array.isArray(savedDisabled) ? savedDisabled : []);
        setProgress(savedProgress && typeof savedProgress === 'object' ? savedProgress : {});
        setReviewProgress(
          savedReviewProgress && typeof savedReviewProgress === 'object'
            ? savedReviewProgress
            : {}
        );

        const today = getTodayKey();
        if (savedDaily && savedDaily.date === today && Array.isArray(savedDaily.reviewedIds)) {
          setDailyActivity(savedDaily);
        } else {
          setDailyActivity({ date: today, reviewedIds: [] });
        }

        // Load builtin manifest & packs
        const manifestRes = await fetch('./data/manifest.json', { cache: 'no-cache' });
        if (!manifestRes.ok) {
          throw new Error(`无法加载内置题库清单 (HTTP ${manifestRes.status})`);
        }
        const manifest = (await manifestRes.json()) as BankManifest;

        // Fetch all packs and chapter-reviews.json in parallel for fast startup
        const reviewPath = manifest.reviewFile
          ? `./${manifest.reviewFile.replace(/^\.?\//, '')}`
          : './data/chapter-reviews.json';

        const packPromises = (manifest.packs || []).map(async (entry): Promise<LoadedPack | null> => {
          try {
            const packUrl = `./${entry.file.replace(/^\.?\//, '')}`;
            const res = await fetch(packUrl);
            if (!res.ok) return null;
            const pack = (await res.json()) as QuestionPack;
            return {
              pack,
              source: 'builtin',
              fileName: entry.fileName,
              enabled: true,
              isDemo: entry.isDemo,
            };
          } catch {
            return null;
          }
        });

        const reviewPromise = fetch(reviewPath)
          .then(async (res) => {
            if (!res.ok) return {};
            const data = (await res.json()) as ChapterReviewsFile;
            return data && data.chapters && typeof data.chapters === 'object'
              ? data.chapters
              : {};
          })
          .catch(() => ({} as Record<string, ChapterReview>));

        const [packResults, loadedReviews] = await Promise.all([
          Promise.all(packPromises),
          reviewPromise,
        ]);

        const loadedBuiltins = packResults.filter((p): p is LoadedPack => p !== null);

        if (!cancelled) {
          setBuiltinPacks(loadedBuiltins);
          setChapterReviews(loadedReviews);
          setLoadError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : '初始化题库失败');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const disabledSet = useMemo(() => new Set(disabledPackIds), [disabledPackIds]);

  // All packs (builtin + local, with enabled flag applied)
  const allPacks = useMemo<LoadedPack[]>(() => {
    const localIds = new Set(localPackRecords.map((r) => r.pack.packId));
    const list: LoadedPack[] = [];

    for (const bp of builtinPacks) {
      if (localIds.has(bp.pack.packId)) continue;
      list.push({
        ...bp,
        enabled: !disabledSet.has(bp.pack.packId),
      });
    }

    for (const lr of localPackRecords) {
      list.push({
        pack: lr.pack,
        source: 'local',
        fileName: lr.fileName,
        importedAt: lr.importedAt,
        enabled: !disabledSet.has(lr.pack.packId),
      });
    }

    return list.sort((a, b) => a.pack.chapterId.localeCompare(b.pack.chapterId, 'en'));
  }, [builtinPacks, localPackRecords, disabledSet]);

  // Deduplicated enabled questions by question.id (local packs overwrite builtin by id)
  const { activeQuestions, questionMap, activeConfusionCards } = useMemo(() => {
    const qMap = new Map<string, Question>();
    const cMap = new Map<string, ConfusionCard & { packTitle: string; chapterId: string }>();

    const ordered = [
      ...allPacks.filter((p) => p.enabled && p.source === 'builtin'),
      ...allPacks.filter((p) => p.enabled && p.source === 'local'),
    ];

    for (const lp of ordered) {
      for (const q of lp.pack.questions) {
        qMap.set(q.id, q);
      }
      for (const card of lp.pack.confusionCards || []) {
        cMap.set(card.id, {
          ...card,
          packTitle: lp.pack.chapterTitle,
          chapterId: lp.pack.chapterId,
        });
      }
    }

    const qList = Array.from(qMap.values());
    const qRecord: Record<string, Question> = Object.fromEntries(qMap.entries());
    return {
      activeQuestions: qList,
      questionMap: qRecord,
      activeConfusionCards: Array.from(cMap.values()),
    };
  }, [allPacks]);

  // Aggregate stats across active questions
  const stats = useMemo(() => {
    let mastered = 0;
    let fuzzy = 0;
    let unknown = 0;
    let unseen = 0;
    let starred = 0;

    for (const q of activeQuestions) {
      const rec = progress[q.id];
      const st = rec?.status ?? 'unseen';
      if (st === 'mastered') mastered += 1;
      else if (st === 'fuzzy') fuzzy += 1;
      else if (st === 'unknown') unknown += 1;
      else unseen += 1;
      if (rec?.starred) starred += 1;
    }

    const todayCount =
      dailyActivity.date === getTodayKey() ? dailyActivity.reviewedIds.length : 0;

    return {
      total: activeQuestions.length,
      mastered,
      fuzzy,
      unknown,
      unseen,
      starred,
      todayCount,
    };
  }, [activeQuestions, progress, dailyActivity]);

  // Aggregate review stats across chapters
  const reviewStats = useMemo(() => {
    const chapterList = Object.values(chapterReviews);
    let totalPoints = 0;
    let checkedPoints = 0;
    let checkedChapters = 0;

    for (const ch of chapterList) {
      const pts = ch.highYieldPoints || [];
      totalPoints += pts.length;
      const rec = reviewProgress[ch.chapterId];
      const checkedSet = new Set(rec?.checkedPointIds || []);
      let chCheckedCount = 0;
      for (const p of pts) {
        if (checkedSet.has(p.id)) chCheckedCount += 1;
      }
      checkedPoints += chCheckedCount;
      if (rec?.chapterChecked || (pts.length > 0 && chCheckedCount === pts.length)) {
        checkedChapters += 1;
      }
    }

    return {
      totalChapters: chapterList.length,
      totalPoints,
      checkedPoints,
      checkedChapters,
    };
  }, [chapterReviews, reviewProgress]);

  const recordTodayReview = useCallback((questionId: string) => {
    const today = getTodayKey();
    setDailyActivity((prev) => {
      const baseIds = prev.date === today ? prev.reviewedIds : [];
      if (baseIds.includes(questionId)) {
        return prev.date === today ? prev : { date: today, reviewedIds: baseIds };
      }
      const next: DailyActivity = {
        date: today,
        reviewedIds: [...baseIds, questionId],
      };
      void storageSet(STORAGE_KEYS.dailyActivity, next);
      return next;
    });
  }, []);

  const updateMastery = useCallback(
    (questionId: string, status: MasteryStatus, options?: { isWrongAttempt?: boolean }) => {
      const now = new Date().toISOString();
      setProgress((prev) => {
        const existing = prev[questionId];
        const nextRec: QuestionProgress = {
          questionId,
          status,
          attempts: (existing?.attempts ?? 0) + 1,
          wrongCount:
            (existing?.wrongCount ?? 0) +
            (options?.isWrongAttempt || status === 'unknown' ? 1 : 0),
          lastReviewedAt: now,
          updatedAt: now,
          starred: existing?.starred ?? false,
          selfNote: existing?.selfNote,
        };
        const next = { ...prev, [questionId]: nextRec };
        void storageSet(STORAGE_KEYS.progress, next);
        return next;
      });
      recordTodayReview(questionId);
    },
    [recordTodayReview]
  );

  const markQuestionsUnknown = useCallback((questionIds: string[]) => {
    if (questionIds.length === 0) return;
    const now = new Date().toISOString();
    setProgress((prev) => {
      const next = { ...prev };
      for (const qId of questionIds) {
        const existing = next[qId];
        next[qId] = {
          questionId: qId,
          status: 'unknown',
          attempts: (existing?.attempts ?? 0) + 1,
          wrongCount: (existing?.wrongCount ?? 0) + 1,
          lastReviewedAt: now,
          updatedAt: now,
          starred: existing?.starred ?? false,
          selfNote: existing?.selfNote,
        };
      }
      void storageSet(STORAGE_KEYS.progress, next);
      return next;
    });
    const today = getTodayKey();
    setDailyActivity((prev) => {
      const baseIds = prev.date === today ? prev.reviewedIds : [];
      const merged = Array.from(new Set([...baseIds, ...questionIds]));
      const next: DailyActivity = { date: today, reviewedIds: merged };
      void storageSet(STORAGE_KEYS.dailyActivity, next);
      return next;
    });
  }, []);

  const toggleStar = useCallback((questionId: string) => {
    const now = new Date().toISOString();
    setProgress((prev) => {
      const existing = prev[questionId];
      const nextRec: QuestionProgress = {
        questionId,
        status: existing?.status ?? 'unseen',
        attempts: existing?.attempts ?? 0,
        wrongCount: existing?.wrongCount ?? 0,
        lastReviewedAt: existing?.lastReviewedAt ?? '',
        updatedAt: now,
        starred: !existing?.starred,
        selfNote: existing?.selfNote,
      };
      const next = { ...prev, [questionId]: nextRec };
      void storageSet(STORAGE_KEYS.progress, next);
      return next;
    });
  }, []);

  const saveSelfNote = useCallback((questionId: string, note: string) => {
    const now = new Date().toISOString();
    setProgress((prev) => {
      const existing = prev[questionId];
      const nextRec: QuestionProgress = {
        questionId,
        status: existing?.status ?? 'unseen',
        attempts: existing?.attempts ?? 0,
        wrongCount: existing?.wrongCount ?? 0,
        lastReviewedAt: existing?.lastReviewedAt ?? '',
        updatedAt: now,
        starred: existing?.starred ?? false,
        selfNote: note,
      };
      const next = { ...prev, [questionId]: nextRec };
      void storageSet(STORAGE_KEYS.progress, next);
      return next;
    });
  }, []);

  const toggleReviewPointChecked = useCallback(
    (chapterId: string, pointId: string) => {
      const now = new Date().toISOString();
      setReviewProgress((prev) => {
        const existing = prev[chapterId];
        const currIds = existing?.checkedPointIds || [];
        const has = currIds.includes(pointId);
        const nextIds = has ? currIds.filter((id) => id !== pointId) : [...currIds, pointId];
        const totalInChapter = chapterReviews[chapterId]?.highYieldPoints?.length ?? 0;
        const allDone = totalInChapter > 0 && nextIds.length >= totalInChapter;
        const nextRec: ReviewProgressRecord = {
          checkedPointIds: nextIds,
          chapterChecked: has ? false : allDone || Boolean(existing?.chapterChecked),
          updatedAt: now,
        };
        const next = { ...prev, [chapterId]: nextRec };
        void storageSet(STORAGE_KEYS.reviewProgress, next);
        return next;
      });
    },
    [chapterReviews]
  );

  const toggleChapterReviewChecked = useCallback(
    (chapterId: string) => {
      const now = new Date().toISOString();
      setReviewProgress((prev) => {
        const existing = prev[chapterId];
        const pts = chapterReviews[chapterId]?.highYieldPoints || [];
        const currentlyChecked =
          Boolean(existing?.chapterChecked) ||
          (pts.length > 0 && (existing?.checkedPointIds?.length ?? 0) >= pts.length);
        const nextChecked = !currentlyChecked;
        const nextRec: ReviewProgressRecord = {
          checkedPointIds: nextChecked ? pts.map((p) => p.id) : [],
          chapterChecked: nextChecked,
          updatedAt: now,
        };
        const next = { ...prev, [chapterId]: nextRec };
        void storageSet(STORAGE_KEYS.reviewProgress, next);
        return next;
      });
    },
    [chapterReviews]
  );

  const importLocalPacks = useCallback(
    (incomingPacks: { pack: QuestionPack; fileName?: string }[]) => {
      const now = new Date().toISOString();
      let addedPacks = 0;
      let updatedPacks = 0;
      let totalQuestions = 0;

      setLocalPackRecords((prev) => {
        const map = new Map<string, LocalPackRecord>();
        for (const item of prev) {
          map.set(item.pack.packId, item);
        }
        for (const { pack, fileName } of incomingPacks) {
          totalQuestions += pack.questions.length;
          if (map.has(pack.packId)) {
            updatedPacks += 1;
          } else {
            addedPacks += 1;
          }
          map.set(pack.packId, {
            pack,
            fileName,
            importedAt: now,
          });
        }
        const next = Array.from(map.values());
        void storageSet(STORAGE_KEYS.localPacks, next);
        return next;
      });

      const incomingIds = new Set(incomingPacks.map((x) => x.pack.packId));
      setDisabledPackIds((prev) => {
        const filtered = prev.filter((id) => !incomingIds.has(id));
        if (filtered.length !== prev.length) {
          void storageSet(STORAGE_KEYS.disabledPackIds, filtered);
        }
        return filtered;
      });

      return { addedPacks, updatedPacks, totalQuestions };
    },
    []
  );

  const togglePackEnabled = useCallback((packId: string) => {
    setDisabledPackIds((prev) => {
      const exists = prev.includes(packId);
      const next = exists ? prev.filter((id) => id !== packId) : [...prev, packId];
      void storageSet(STORAGE_KEYS.disabledPackIds, next);
      return next;
    });
  }, []);

  const deleteLocalPack = useCallback((packId: string) => {
    setLocalPackRecords((prev) => {
      const next = prev.filter((r) => r.pack.packId !== packId);
      void storageSet(STORAGE_KEYS.localPacks, next);
      return next;
    });
    setDisabledPackIds((prev) => {
      const next = prev.filter((id) => id !== packId);
      void storageSet(STORAGE_KEYS.disabledPackIds, next);
      return next;
    });
  }, []);

  const applySyncPayload = useCallback(
    (payload: SyncPayload): MergeSummary => {
      const { merged, summary } = mergeProgressRecords(progress, payload.progress || {});
      setProgress(merged);
      void storageSet(STORAGE_KEYS.progress, merged);

      const { merged: mergedReviews, mergedCount: reviewChaptersMerged } =
        mergeReviewProgressRecords(reviewProgress, payload.reviewProgress);
      if (reviewChaptersMerged > 0) {
        setReviewProgress(mergedReviews);
        void storageSet(STORAGE_KEYS.reviewProgress, mergedReviews);
      }

      let packsImported = 0;
      if (Array.isArray(payload.localPacks) && payload.localPacks.length > 0) {
        const now = new Date().toISOString();
        setLocalPackRecords((prev) => {
          const map = new Map<string, LocalPackRecord>();
          for (const item of prev) map.set(item.pack.packId, item);
          for (const pack of payload.localPacks || []) {
            if (pack && pack.packId && Array.isArray(pack.questions)) {
              map.set(pack.packId, { pack, importedAt: now, fileName: `${pack.packId}.json` });
            }
          }
          const next = Array.from(map.values());
          void storageSet(STORAGE_KEYS.localPacks, next);
          return next;
        });
        packsImported = payload.localPacks.filter(
          (p) => p && p.packId && Array.isArray(p.questions)
        ).length;
      }

      return {
        ...summary,
        packsImported,
        reviewChaptersMerged,
      };
    },
    [progress, reviewProgress]
  );

  const resetProgress = useCallback(() => {
    const emptyProgress: Record<string, QuestionProgress> = {};
    const emptyDaily: DailyActivity = { date: getTodayKey(), reviewedIds: [] };
    const emptyReviews: Record<string, ReviewProgressRecord> = {};
    setProgress(emptyProgress);
    setDailyActivity(emptyDaily);
    setReviewProgress(emptyReviews);
    void storageSet(STORAGE_KEYS.progress, emptyProgress);
    void storageSet(STORAGE_KEYS.dailyActivity, emptyDaily);
    void storageSet(STORAGE_KEYS.reviewProgress, emptyReviews);
  }, []);

  const localPacksOnly = useMemo(
    () => localPackRecords.map((r) => r.pack),
    [localPackRecords]
  );

  return {
    loading,
    loadError,
    isOnline,
    storageEngine,
    allPacks,
    localPacksOnly,
    activeQuestions,
    questionMap,
    activeConfusionCards,
    chapterReviews,
    reviewProgress,
    reviewStats,
    progress,
    stats,
    updateMastery,
    markQuestionsUnknown,
    toggleStar,
    saveSelfNote,
    toggleReviewPointChecked,
    toggleChapterReviewChecked,
    importLocalPacks,
    togglePackEnabled,
    deleteLocalPack,
    applySyncPayload,
    resetProgress,
  };
}
