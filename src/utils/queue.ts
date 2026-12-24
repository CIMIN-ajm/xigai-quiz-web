import {
  OBJECTIVE_TYPES,
  SUBJECTIVE_TYPES,
  type MasteryStatus,
  type Priority,
  type Question,
  type QuestionProgress,
  type QuickMode,
} from '../types/quiz';

const STATUS_WEIGHT: Record<MasteryStatus, number> = {
  unknown: 0,
  fuzzy: 1,
  unseen: 2,
  mastered: 3,
};

const PRIORITY_WEIGHT: Record<Priority, number> = {
  'A+': 0,
  A: 1,
  B: 2,
};

export function getStatus(
  progress: Record<string, QuestionProgress>,
  questionId: string
): MasteryStatus {
  return progress[questionId]?.status ?? 'unseen';
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildQuestionQueue(
  allQuestions: Question[],
  progress: Record<string, QuestionProgress>,
  mode: QuickMode,
  chapterId?: string
): Question[] {
  let pool = [...allQuestions];

  if (mode === 'chapter' && chapterId) {
    pool = pool.filter((q) => q.chapterId === chapterId);
    // Keep natural chapter order, but float unknown/fuzzy first if already reviewed
    return pool.sort((a, b) => {
      const sa = STATUS_WEIGHT[getStatus(progress, a.id)];
      const sb = STATUS_WEIGHT[getStatus(progress, b.id)];
      if (sa !== sb) return sa - sb;
      return a.id.localeCompare(b.id, 'en');
    });
  }

  if (mode === 'wrong') {
    pool = pool.filter((q) => getStatus(progress, q.id) === 'unknown');
  } else if (mode === 'recall25') {
    pool = pool.filter((q) => (q.sourceTags || []).includes('25级回忆'));
  } else if (mode === 'a_plus') {
    pool = pool.filter((q) => q.priority === 'A+');
  } else if (mode === 'objective') {
    pool = pool.filter((q) => OBJECTIVE_TYPES.has(q.type));
  } else if (mode === 'subjective') {
    pool = pool.filter((q) => SUBJECTIVE_TYPES.has(q.type));
  } else if (mode === 'starred') {
    pool = pool.filter((q) => Boolean(progress[q.id]?.starred));
  } else if (mode === 'random10') {
    return shuffle(pool).slice(0, 10);
  }

  // Priority review queue: unknown -> fuzzy -> unseen -> mastered, tie-break by priority A+ -> A -> B
  return pool.sort((a, b) => {
    const sa = STATUS_WEIGHT[getStatus(progress, a.id)];
    const sb = STATUS_WEIGHT[getStatus(progress, b.id)];
    if (sa !== sb) return sa - sb;
    const pa = PRIORITY_WEIGHT[a.priority];
    const pb = PRIORITY_WEIGHT[b.priority];
    if (pa !== pb) return pa - pb;
    const ta = Date.parse(progress[a.id]?.lastReviewedAt || '') || 0;
    const tb = Date.parse(progress[b.id]?.lastReviewedAt || '') || 0;
    if (ta !== tb) return ta - tb;
    return a.id.localeCompare(b.id, 'en');
  });
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
