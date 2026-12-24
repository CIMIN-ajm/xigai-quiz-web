import type {
  ConfusionCard,
  Priority,
  Question,
  QuestionPack,
  QuestionType,
} from '../types/quiz';

const VALID_TYPES = new Set<QuestionType>([
  'single_choice',
  'true_false',
  'multi_choice',
  'short_answer',
  'essay',
  'material_analysis',
]);

const VALID_PRIORITIES = new Set<Priority>(['A+', 'A', 'B']);
const STANDARD_OR_SPECIAL_CHAPTER_RE = /^(ch(0\d|1[0-7])|special_[a-z0-9_-]+)$/i;

export interface ValidationResult {
  ok: boolean;
  packs: QuestionPack[];
  errors: string[];
  warnings: string[];
}

function validateSinglePack(raw: unknown, label: string): {
  pack?: QuestionPack;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { errors: [`${label}：顶层必须是一个 JSON 对象`], warnings };
  }

  const obj = raw as Record<string, unknown>;
  const reqStr = (key: string, desc: string): string => {
    const val = obj[key];
    if (typeof val !== 'string' || !val.trim()) {
      errors.push(`${label}：缺少必填字段「${key}」（${desc}）`);
      return '';
    }
    return val.trim();
  };

  const schemaVersion = typeof obj.schemaVersion === 'string' && obj.schemaVersion.trim()
    ? obj.schemaVersion.trim()
    : '1.0';
  if (!obj.schemaVersion) {
    warnings.push(`${label}：未提供 schemaVersion，已默认按 1.0 处理`);
  }

  const packId = reqStr('packId', '题库包唯一标识');
  const chapterId = reqStr('chapterId', '章节或专题编号，如 ch00/ch01 或 special_2026_ma');
  if (chapterId && !STANDARD_OR_SPECIAL_CHAPTER_RE.test(chapterId)) {
    warnings.push(`${label}：chapterId「${chapterId}」不是标准 ch00~ch17 或 special_* 编号，将按专题包方式兼容导入`);
  }
  const chapterTitle = reqStr('chapterTitle', '章节或专题标题');
  const subject = typeof obj.subject === 'string' && obj.subject.trim() ? obj.subject.trim() : '习概';
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt.trim() : new Date().toISOString().slice(0, 10);
  const sourceNote = typeof obj.sourceNote === 'string' ? obj.sourceNote.trim() : '';

  if (!Array.isArray(obj.questions) || obj.questions.length === 0) {
    errors.push(`${label}：缺少必填数组字段「questions」或题目列表为空`);
    return { errors, warnings };
  }

  const normalizedQuestions: Question[] = [];
  const seenIds = new Set<string>();

  obj.questions.forEach((item, idx) => {
    const qLabel = `${label} 第 ${idx + 1} 题`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${qLabel}：题目格式不是有效对象`);
      return;
    }
    const q = item as Record<string, unknown>;
    const id = typeof q.id === 'string' ? q.id.trim() : '';
    if (!id) {
      errors.push(`${qLabel}：缺少必填字段「id」`);
      return;
    }
    if (seenIds.has(id)) {
      warnings.push(`${qLabel} (${id})：包内存在重复 id，已按后者覆盖`);
    }
    seenIds.add(id);

    const type = q.type as QuestionType;
    if (!VALID_TYPES.has(type)) {
      errors.push(`${qLabel} (${id})：题型「${String(q.type)}」不合法，支持 single_choice/true_false/multi_choice/short_answer/essay/material_analysis`);
      return;
    }

    const priority = (VALID_PRIORITIES.has(q.priority as Priority) ? q.priority : 'A') as Priority;
    if (!VALID_PRIORITIES.has(q.priority as Priority)) {
      warnings.push(`${qLabel} (${id})：优先级「${String(q.priority)}」不规范，已默认归为 A`);
    }

    const stem = typeof q.stem === 'string' ? q.stem.trim() : '';
    if (!stem) {
      errors.push(`${qLabel} (${id})：缺少必填字段「stem」（题干）`);
      return;
    }

    const answer = q.answer;
    if (
      answer === undefined ||
      answer === null ||
      (typeof answer === 'string' && !answer.trim()) ||
      (Array.isArray(answer) && answer.length === 0)
    ) {
      errors.push(`${qLabel} (${id})：缺少必填字段「answer」（标准答案）`);
      return;
    }

    const ml = (q.memoryLayers && typeof q.memoryLayers === 'object'
      ? q.memoryLayers
      : {}) as Record<string, unknown>;
    const summary = typeof ml.summary === 'string' ? ml.summary.trim() : '';
    const standardText = typeof ml.standardText === 'string' ? ml.standardText.trim() : '';
    const keywords = Array.isArray(ml.keywords)
      ? ml.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0).map((k) => k.trim())
      : [];
    const skeleton = Array.isArray(ml.skeleton)
      ? ml.skeleton.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
      : [];

    if (!summary && !standardText && skeleton.length === 0) {
      warnings.push(`${qLabel} (${id})：memoryLayers 记忆分层为空，已使用标准答案兜底展示`);
    }

    const options = Array.isArray(q.options)
      ? q.options
          .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
          .map((o) => ({
            key: String(o.key ?? '').trim(),
            text: String(o.text ?? '').trim(),
          }))
          .filter((o) => o.key && o.text)
      : [];

    if ((type === 'single_choice' || type === 'multi_choice') && options.length < 2) {
      errors.push(`${qLabel} (${id})：客观选择题至少需要 2 个有效 options 选项`);
      return;
    }

    const finalOptions =
      type === 'true_false' && options.length === 0
        ? [
            { key: '对', text: '正确' },
            { key: '错', text: '错误' },
          ]
        : options;

    normalizedQuestions.push({
      id,
      chapterId: typeof q.chapterId === 'string' && q.chapterId.trim() ? q.chapterId.trim() : chapterId,
      chapterTitle: typeof q.chapterTitle === 'string' && q.chapterTitle.trim() ? q.chapterTitle.trim() : chapterTitle,
      type,
      priority,
      sourceTags: Array.isArray(q.sourceTags)
        ? q.sourceTags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        : [],
      pageRef: typeof q.pageRef === 'string' ? q.pageRef.trim() : '',
      stem,
      material: typeof q.material === 'string' ? q.material.trim() : '',
      options: finalOptions,
      answer: Array.isArray(answer) ? answer.map((a) => String(a).trim()) : String(answer).trim(),
      memoryLayers: {
        summary: summary || (typeof answer === 'string' ? answer : ''),
        keywords,
        skeleton,
        standardText: standardText || summary || (typeof answer === 'string' ? answer : ''),
      },
      trapNote: typeof q.trapNote === 'string' ? q.trapNote.trim() : '',
      mnemonic: typeof q.mnemonic === 'string' ? q.mnemonic.trim() : '',
    });
  });

  const confusionCards: ConfusionCard[] = [];
  if (Array.isArray(obj.confusionCards)) {
    obj.confusionCards.forEach((c, idx) => {
      if (!c || typeof c !== 'object' || Array.isArray(c)) return;
      const card = c as Record<string, unknown>;
      const cid = typeof card.id === 'string' && card.id.trim() ? card.id.trim() : `${packId}-trap-${idx + 1}`;
      const title = typeof card.title === 'string' ? card.title.trim() : '';
      const headers = Array.isArray(card.headers) ? card.headers.map((h) => String(h)) : [];
      const rows = Array.isArray(card.rows)
        ? card.rows
            .filter((r): r is unknown[] => Array.isArray(r))
            .map((r) => r.map((cell) => String(cell ?? '')))
        : [];
      if (title && headers.length > 0 && rows.length > 0) {
        confusionCards.push({
          id: cid,
          title,
          tags: Array.isArray(card.tags) ? card.tags.map((t) => String(t)) : [chapterTitle],
          headers,
          rows,
        });
      }
    });
  }

  if (errors.length > 0) {
    return { errors, warnings };
  }

  return {
    pack: {
      schemaVersion,
      packId,
      subject,
      chapterId,
      chapterTitle,
      updatedAt,
      sourceNote,
      questions: normalizedQuestions,
      confusionCards,
    },
    errors,
    warnings,
  };
}

export function validateQuestionBankJson(rawText: string, sourceLabel = '粘贴内容'): ValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '语法错误';
    return {
      ok: false,
      packs: [],
      errors: [`${sourceLabel}：JSON 解析失败（${msg}），请检查逗号、引号或是否完整复制`],
      warnings: [],
    };
  }

  const items = Array.isArray(parsed) ? parsed : [parsed];
  const packs: QuestionPack[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  items.forEach((item, i) => {
    const label = items.length > 1 ? `${sourceLabel}[${i + 1}]` : sourceLabel;
    const res = validateSinglePack(item, label);
    errors.push(...res.errors);
    warnings.push(...res.warnings);
    if (res.pack) {
      packs.push(res.pack);
    }
  });

  return {
    ok: errors.length === 0 && packs.length > 0,
    packs,
    errors,
    warnings,
  };
}
