export type QuestionType =
  | 'single_choice'
  | 'true_false'
  | 'multi_choice'
  | 'short_answer'
  | 'essay'
  | 'material_analysis';

export type Priority = 'A+' | 'A' | 'B';

export type MasteryStatus = 'unseen' | 'unknown' | 'fuzzy' | 'mastered';

export type ChapterPriorityTier = 'core' | 'high' | 'standard' | 'online';

export interface QuestionOption {
  key: string;
  text: string;
}

export interface MemoryLayers {
  summary: string;
  keywords: string[];
  skeleton: string[];
  standardText: string;
}

export interface Question {
  id: string;
  chapterId: string;
  chapterTitle: string;
  type: QuestionType;
  priority: Priority;
  sourceTags: string[];
  pageRef: string;
  stem: string;
  material: string;
  options: QuestionOption[];
  answer: string | string[];
  memoryLayers: MemoryLayers;
  trapNote: string;
  mnemonic: string;
}

export interface ConfusionCard {
  id: string;
  title: string;
  tags: string[];
  headers: string[];
  rows: string[][];
}

export interface QuestionPack {
  schemaVersion: string;
  packId: string;
  subject: string;
  chapterId: string;
  chapterTitle: string;
  updatedAt: string;
  sourceNote: string;
  questions: Question[];
  confusionCards: ConfusionCard[];
}

export interface ManifestPackEntry {
  packId: string;
  file: string;
  fileName: string;
  schemaVersion: string;
  subject: string;
  chapterId: string;
  chapterTitle: string;
  updatedAt: string;
  sourceNote: string;
  questionCount: number;
  confusionCardCount: number;
  isDemo?: boolean;
  isSpecial?: boolean;
}

export interface BankManifest {
  schemaVersion: string;
  generatedAt: string;
  reviewFile?: string;
  totalPacks: number;
  totalQuestions: number;
  totalConfusionCards: number;
  packs: ManifestPackEntry[];
}

export interface LoadedPack {
  pack: QuestionPack;
  source: 'builtin' | 'local';
  fileName?: string;
  enabled: boolean;
  importedAt?: string;
  isDemo?: boolean;
}

export interface QuestionProgress {
  questionId: string;
  status: MasteryStatus;
  attempts: number;
  wrongCount: number;
  lastReviewedAt: string;
  updatedAt: string;
  starred?: boolean;
  selfNote?: string;
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD
  reviewedIds: string[];
}

/* ================= V2 Chapter Reviews Schema ================= */

export interface ReviewHighYieldPoint {
  id: string;
  title: string;
  priority: Priority;
  sourceTags?: string[];
  pageRef?: string;
  summary: string;
  keywords: string[];
  skeleton: string[];
  standardText?: string;
}

export interface ReviewTrap {
  wrong: string;
  correct: string;
  note: string;
}

export interface MindMapNode {
  id: string;
  title: string;
  level: number;
  pageRef?: string;
  isTheoryUpdate?: boolean;
  isOfficial?: boolean;
  children: MindMapNode[];
}

export interface ChapterReview {
  chapterId: string;
  chapterTitle: string;
  pageRange: string;
  priorityTier: ChapterPriorityTier;
  overview: string;
  highYieldPoints: ReviewHighYieldPoint[];
  traps: ReviewTrap[];
  officialAdditions: string[];
  memorizationTips: string[];
  mindMap?: MindMapNode[];
}

export interface ChapterReviewsFile {
  schemaVersion: string;
  updatedAt: string;
  chapters: Record<string, ChapterReview>;
}

export interface ReviewProgressRecord {
  checkedPointIds: string[];
  chapterChecked?: boolean;
  updatedAt: string;
}

/* ================= Cross-Device Sync ================= */

export interface SyncPayload {
  format: 'xigai-sync-v1';
  exportedAt: string;
  progress: Record<string, QuestionProgress>;
  localPacks?: QuestionPack[];
  reviewProgress?: Record<string, ReviewProgressRecord>;
}

export interface MergeSummary {
  added: number;
  updated: number;
  keptExisting: number;
  packsImported: number;
  reviewChaptersMerged?: number;
}

export type QuickMode =
  | 'review'
  | 'wrong'
  | 'recall25'
  | 'a_plus'
  | 'objective'
  | 'subjective'
  | 'random10'
  | 'chapter'
  | 'starred';

export interface ActiveSession {
  title: string;
  subtitle?: string;
  mode: QuickMode;
  questionIds: string[];
  currentIndex: number;
}

export const OBJECTIVE_TYPES: ReadonlySet<QuestionType> = new Set([
  'single_choice',
  'true_false',
  'multi_choice',
]);

export const SUBJECTIVE_TYPES: ReadonlySet<QuestionType> = new Set([
  'short_answer',
  'essay',
  'material_analysis',
]);

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: '单选题',
  true_false: '判断题',
  multi_choice: '防混多选',
  short_answer: '简答题',
  essay: '论述题',
  material_analysis: '材料分析',
};

export const PRIORITY_TIER_META: Record<
  ChapterPriorityTier,
  {
    label: string;
    shortBadge: string;
    badgeClass: string;
    borderClass: string;
    mutedBorderClass: string;
    dotClass: string;
  }
> = {
  core: {
    label: '核心底盘（导论-4章）',
    shortBadge: '核心',
    badgeClass: 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30',
    borderClass: 'border-[#38BDF8]/50 hover:border-[#38BDF8]',
    mutedBorderClass: 'border-[#38BDF8]/25 hover:border-[#38BDF8]/40',
    dotClass: 'bg-[#38BDF8]',
  },
  high: {
    label: '高权重（第6/7/8/11章）',
    shortBadge: '高权重',
    badgeClass: 'bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/35',
    borderClass: 'border-[#F59E0B]/50 hover:border-[#F59E0B]',
    mutedBorderClass: 'border-[#F59E0B]/25 hover:border-[#F59E0B]/40',
    dotClass: 'bg-[#F59E0B]',
  },
  standard: {
    label: '常规（第5/9/13/17章）',
    shortBadge: '常规',
    badgeClass: 'bg-[#10B981]/15 text-[#6EE7B7] border-[#10B981]/30',
    borderClass: 'border-[#10B981]/40 hover:border-[#10B981]',
    mutedBorderClass: 'border-[#10B981]/20 hover:border-[#10B981]/35',
    dotClass: 'bg-[#10B981]',
  },
  online: {
    label: '线上（第10/12/14/15/16章）',
    shortBadge: '线上',
    badgeClass: 'bg-[#1E293B] text-[#94A3B8] border-[#334155]',
    borderClass: 'border-[#334155] hover:border-[#38BDF8]/50',
    mutedBorderClass: 'border-[#1E293B]/70',
    dotClass: 'bg-[#64748B]',
  },
};

/* ================= V2.2 Audio Podcast & TTS Schema ================= */

export type AudioEngineKind = 'mp3' | 'tts';

export type SleepTimerMode = 'off' | '15' | '30' | 'track';

export type TtsRhythmMode = 'continuous' | 'selftest';

export interface PodcastPlaylist {
  id: string;
  title: string;
  subtitle: string;
  engine: AudioEngineKind;
}

export interface PodcastTrack {
  id: string;
  playlistId: string;
  chapterId?: string;
  title: string;
  subtitle: string;
  file: string;
  durationSec: number;
  sizeBytes: number;
  itemCount: number;
  scriptText: string;
}

export interface PodcastManifest {
  schemaVersion: string;
  voice: string;
  updatedAt: string;
  playlists: PodcastPlaylist[];
  tracks: PodcastTrack[];
}

export interface EarDrillItem {
  id: string;
  title: string;
  subtitle: string;
  promptText: string;
  answerText: string;
  trapText: string;
  scriptText: string;
}
