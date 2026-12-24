import { CHAPTER_MAP } from '../data/chapters';
import type { Question, QuestionType } from '../types/quiz';

export interface MockExamSectionSpec {
  id: string;
  type: QuestionType;
  label: string;
  shortLabel: string;
  targetCount: number;
  pointsPerQuestion: number;
  isObjective: boolean;
}

export const MOCK_EXAM_SPECS: MockExamSectionSpec[] = [
  {
    id: 'sec-single',
    type: 'single_choice',
    label: '一、单项选择题',
    shortLabel: '单选',
    targetCount: 10,
    pointsPerQuestion: 2,
    isObjective: true,
  },
  {
    id: 'sec-tf',
    type: 'true_false',
    label: '二、判断题',
    shortLabel: '判断',
    targetCount: 10,
    pointsPerQuestion: 2,
    isObjective: true,
  },
  {
    id: 'sec-short',
    type: 'short_answer',
    label: '三、简答题',
    shortLabel: '简答',
    targetCount: 4,
    pointsPerQuestion: 5,
    isObjective: false,
  },
  {
    id: 'sec-essay',
    type: 'essay',
    label: '四、论述题',
    shortLabel: '论述',
    targetCount: 1,
    pointsPerQuestion: 15,
    isObjective: false,
  },
  {
    id: 'sec-material',
    type: 'material_analysis',
    label: '五、材料分析题',
    shortLabel: '材料分析',
    targetCount: 1,
    pointsPerQuestion: 25,
    isObjective: false,
  },
];

export interface MockExamItem {
  index: number; // 0-based across paper
  numberInSection: number; // 1-based inside section
  sectionId: string;
  sectionLabel: string;
  sectionShortLabel: string;
  points: number;
  isObjective: boolean;
  question: Question;
}

export interface MockExamPaper {
  paperId: string;
  createdAt: string;
  items: MockExamItem[];
  totalPoints: number;
  objectivePoints: number;
  subjectivePoints: number;
  durationSeconds: number; // default 90 min = 5400s
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 智能分层抽题：优先跨章分散、适当倾斜 core/high 权重及 A+ 题目，避免同章扎堆。
 */
function pickStratified(
  pool: Question[],
  count: number,
  usedIds: Set<string>,
  globalChapterCounts: Record<string, number>
): Question[] {
  const available = pool.filter((q) => !usedIds.has(q.id));
  if (available.length <= count) {
    return shuffle(available);
  }

  // Group by chapterId
  const byChapter = new Map<string, Question[]>();
  for (const q of shuffle(available)) {
    const arr = byChapter.get(q.chapterId) ?? [];
    arr.push(q);
    byChapter.set(q.chapterId, arr);
  }

  // Sort within each chapter: A+ slightly favored with randomized tie-break
  for (const [chId, list] of byChapter.entries()) {
    const aPlus = shuffle(list.filter((q) => q.priority === 'A+'));
    const rest = shuffle(list.filter((q) => q.priority !== 'A+'));
    // Interleave so A+ is front-loaded ~70% while still giving A/B coverage
    byChapter.set(chId, [...aPlus, ...rest]);
  }

  const picked: Question[] = [];
  const sectionChapterUsed = new Set<string>();

  const scoreChapter = (chId: string) => {
    const meta = CHAPTER_MAP[chId];
    const tierBonus = /^special_/i.test(chId)
      ? 0.4
      : meta?.priorityTier === 'core'
        ? 0.45
        : meta?.priorityTier === 'high'
          ? 0.35
          : meta?.priorityTier === 'standard'
            ? 0.15
            : 0;
    const globalPenalty = (globalChapterCounts[chId] ?? 0) * 0.3;
    const sectionPenalty = sectionChapterUsed.has(chId) ? 2.0 : 0;
    return tierBonus - globalPenalty - sectionPenalty + Math.random() * 0.8;
  };

  while (picked.length < count) {
    const nonEmptyChapters = Array.from(byChapter.entries())
      .filter(([, list]) => list.length > 0)
      .map(([chId]) => chId);

    if (nonEmptyChapters.length === 0) break;

    nonEmptyChapters.sort((a, b) => scoreChapter(b) - scoreChapter(a));
    const chosenCh = nonEmptyChapters[0];
    const chList = byChapter.get(chosenCh)!;
    const nextQ = chList.shift()!;
    picked.push(nextQ);
    sectionChapterUsed.add(chosenCh);
    globalChapterCounts[chosenCh] = (globalChapterCounts[chosenCh] ?? 0) + 1;
  }

  return picked;
}

export function generateMockExamPaper(allQuestions: Question[]): MockExamPaper {
  const usedIds = new Set<string>();
  const globalChapterCounts: Record<string, number> = {};
  const items: MockExamItem[] = [];
  let globalIdx = 0;

  for (const spec of MOCK_EXAM_SPECS) {
    const pool = allQuestions.filter((q) => q.type === spec.type);
    const selected = pickStratified(pool, spec.targetCount, usedIds, globalChapterCounts);
    selected.forEach((q, idx) => {
      usedIds.add(q.id);
      items.push({
        index: globalIdx,
        numberInSection: idx + 1,
        sectionId: spec.id,
        sectionLabel: spec.label,
        sectionShortLabel: spec.shortLabel,
        points: spec.pointsPerQuestion,
        isObjective: spec.isObjective,
        question: q,
      });
      globalIdx += 1;
    });
  }

  const objectivePoints = items
    .filter((it) => it.isObjective)
    .reduce((acc, it) => acc + it.points, 0);
  const subjectivePoints = items
    .filter((it) => !it.isObjective)
    .reduce((acc, it) => acc + it.points, 0);

  return {
    paperId: `mock-${Date.now()}`,
    createdAt: new Date().toISOString(),
    items,
    totalPoints: objectivePoints + subjectivePoints,
    objectivePoints,
    subjectivePoints,
    durationSeconds: 90 * 60,
  };
}

export function isObjectiveAnswerCorrect(question: Question, selectedKey?: string): boolean {
  if (!selectedKey) return false;
  const target = Array.isArray(question.answer)
    ? question.answer[0]?.trim()
    : String(question.answer).trim();
  return selectedKey.trim() === target;
}

export function formatDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
