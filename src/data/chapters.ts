import type { ChapterPriorityTier } from '../types/quiz';

export interface ChapterMeta {
  id: string;
  shortLabel: string;
  title: string;
  /** core: ch00-ch04; high: ch06/07/08/11; standard: ch05/09/13/17; online: ch10/12/14/15/16 */
  priorityTier: ChapterPriorityTier;
  weightBadge: string;
}

export const CHAPTERS: ChapterMeta[] = [
  {
    id: 'ch00',
    shortLabel: '导论',
    title: '导论：创立与科学体系',
    priorityTier: 'core',
    weightBadge: '核心',
  },
  {
    id: 'ch01',
    shortLabel: '第1章',
    title: '新时代坚持和发展中国特色社会主义',
    priorityTier: 'core',
    weightBadge: '核心',
  },
  {
    id: 'ch02',
    shortLabel: '第2章',
    title: '以中国式现代化全面推进民族复兴',
    priorityTier: 'core',
    weightBadge: '核心',
  },
  {
    id: 'ch03',
    shortLabel: '第3章',
    title: '坚持党的全面领导',
    priorityTier: 'core',
    weightBadge: '核心',
  },
  {
    id: 'ch04',
    shortLabel: '第4章',
    title: '坚持以人民为中心',
    priorityTier: 'core',
    weightBadge: '核心',
  },
  {
    id: 'ch05',
    shortLabel: '第5章',
    title: '全面深化改革开放',
    priorityTier: 'standard',
    weightBadge: '常规',
  },
  {
    id: 'ch06',
    shortLabel: '第6章',
    title: '推动高质量发展',
    priorityTier: 'high',
    weightBadge: '高权重',
  },
  {
    id: 'ch07',
    shortLabel: '第7章',
    title: '社会主义现代化建设的教育、科技、人才战略',
    priorityTier: 'high',
    weightBadge: '高权重',
  },
  {
    id: 'ch08',
    shortLabel: '第8章',
    title: '发展全过程人民民主',
    priorityTier: 'high',
    weightBadge: '高权重',
  },
  {
    id: 'ch09',
    shortLabel: '第9章',
    title: '全面依法治国',
    priorityTier: 'standard',
    weightBadge: '常规',
  },
  {
    id: 'ch10',
    shortLabel: '第10章',
    title: '建设社会主义文化强国',
    priorityTier: 'online',
    weightBadge: '线上',
  },
  {
    id: 'ch11',
    shortLabel: '第11章',
    title: '以保障和改善民生为重点加强社会建设',
    priorityTier: 'high',
    weightBadge: '高权重',
  },
  {
    id: 'ch12',
    shortLabel: '第12章',
    title: '建设社会主义生态文明',
    priorityTier: 'online',
    weightBadge: '线上',
  },
  {
    id: 'ch13',
    shortLabel: '第13章',
    title: '维护和塑造国家安全',
    priorityTier: 'standard',
    weightBadge: '常规',
  },
  {
    id: 'ch14',
    shortLabel: '第14章',
    title: '建设巩固国防和强大人民军队',
    priorityTier: 'online',
    weightBadge: '线上',
  },
  {
    id: 'ch15',
    shortLabel: '第15章',
    title: '坚持“一国两制”和推进祖国完全统一',
    priorityTier: 'online',
    weightBadge: '线上',
  },
  {
    id: 'ch16',
    shortLabel: '第16章',
    title: '中国特色大国外交和推动构建人类命运共同体',
    priorityTier: 'online',
    weightBadge: '线上',
  },
  {
    id: 'ch17',
    shortLabel: '第17章',
    title: '全面从严治党',
    priorityTier: 'standard',
    weightBadge: '常规',
  },
];

export const CHAPTER_MAP: Record<string, ChapterMeta> = Object.fromEntries(
  CHAPTERS.map((c) => [c.id, c])
);
