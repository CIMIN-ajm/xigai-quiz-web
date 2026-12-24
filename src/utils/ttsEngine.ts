import type {
  EarDrillItem,
  Question,
  QuestionProgress,
  ReviewHighYieldPoint,
} from '../types/quiz';

/**
 * Clean markdown, page references, and visual symbols so TTS sounds natural.
 */
export function cleanTextForTts(raw: string): string {
  if (!raw) return '';
  let text = raw;

  // Remove bracketed textbook page refs and visual markers
  text = text.replace(/【[^】]*(?:P|p|教材|页)[^】]*】/g, '');
  text = text.replace(/\[(?:[^\]]*(?:P|p|教材|页)[^\]]*)\]/g, '');
  text = text.replace(/[（(]\s*(?:教材\s*)?[Pp]\s*\d+(?:\s*[-–~—至]\s*\d+)?\s*[)）]/g, '');
  text = text.replace(/教材\s*[Pp]\s*\d+(?:\s*[-–~—至]\s*\d+)?/g, '');

  // Strip markdown formatting
  text = text.replace(/`([^`]*)`/g, '$1');
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/\*([^*]+)\*/g, '$1');
  text = text.replace(/#{1,6}\s+/g, '');

  // Convert circled numbers and comparison slashes
  const circled: Record<string, string> = {
    '①': '第一，',
    '②': '第二，',
    '③': '第三，',
    '④': '第四，',
    '⑤': '第五，',
    '⑥': '第六，',
    '⑦': '第七，',
    '⑧': '第八，',
    '⑨': '第九，',
    '⑩': '第十，',
  };
  for (const [k, v] of Object.entries(circled)) {
    text = text.split(k).join(v);
  }
  text = text.replace(/\s+vs\.?\s+/gi, ' 对比 ');
  text = text.replace(/([一-龥A-Za-z0-9])\s*\/\s*([一-龥A-Za-z0-9])/g, '$1与$2');
  text = text.replace(/[→⇒➔]/g, '，');
  text = text.replace(/[·•▪]/g, '，');
  text = text.replace(/\s{2,}/g, ' ');
  text = text.replace(/[，,]{2,}/g, '，');

  return text.trim();
}

/**
 * Split long Chinese text into short utterances to avoid Chrome mobile 15s cutoff bug.
 */
export function splitSentences(raw: string, maxLen = 78): string[] {
  const cleaned = cleanTextForTts(raw);
  if (!cleaned) return [];

  const rough = cleaned
    .split(/(?<=[。！？；\n])/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const part of rough) {
    if (part.length <= maxLen) {
      chunks.push(part);
      continue;
    }
    const subParts = part.split(/(?<=[，、：])/).filter(Boolean);
    let buf = '';
    for (const sp of subParts) {
      if ((buf + sp).length > maxLen && buf) {
        chunks.push(buf.trim());
        buf = sp;
      } else {
        buf += sp;
      }
    }
    if (buf.trim()) chunks.push(buf.trim());
  }
  return chunks.filter((c) => c.length > 0);
}

/**
 * Pick the best available local Chinese voice from speechSynthesis.
 */
export function pickZhVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const zh = voices.filter((v) => v.lang.toLowerCase().startsWith('zh'));
  if (!zh.length) return null;

  const preferKeywords = ['xiaoxiao', 'tingting', 'xiaoyi', 'yaoyao', 'huihui', 'chinese'];
  for (const kw of preferKeywords) {
    const found = zh.find((v) => v.name.toLowerCase().includes(kw) && v.localService);
    if (found) return found;
  }
  for (const kw of preferKeywords) {
    const found = zh.find((v) => v.name.toLowerCase().includes(kw));
    if (found) return found;
  }
  return zh.find((v) => v.lang.toLowerCase() === 'zh-cn' && v.localService)
    ?? zh.find((v) => v.lang.toLowerCase() === 'zh-cn')
    ?? zh[0];
}

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/**
 * Build spoken script for a single question (used by QuizView quick speaker button).
 */
export function buildQuestionTtsScript(q: Question, includeAnswer: boolean): string {
  const parts: string[] = [];
  parts.push(`${q.chapterTitle}。`);
  parts.push(q.stem);

  if (q.options && q.options.length > 0 && !includeAnswer) {
    const optLine = q.options.map((o) => `${o.key}，${o.text}`).join('；');
    parts.push(`选项：${optLine}。`);
  }

  if (includeAnswer) {
    const ansStr = Array.isArray(q.answer) ? q.answer.join('、') : String(q.answer || '');
    if (ansStr && q.options.length > 0) {
      parts.push(`参考答案：${ansStr}。`);
    }
    if (q.memoryLayers?.summary) {
      parts.push(`核心总括：${q.memoryLayers.summary}。`);
    }
    if (q.memoryLayers?.skeleton?.length) {
      parts.push(`要点骨架：${q.memoryLayers.skeleton.join('；')}。`);
    }
    if (q.trapNote) {
      parts.push(`防坑提示：${q.trapNote}。`);
    }
    if (q.mnemonic) {
      parts.push(`速记口诀：${q.mnemonic}。`);
    }
  }
  return cleanTextForTts(parts.join('\n'));
}

/**
 * Build spoken script for a single high-yield point card in ChapterReviewContent.
 */
export function buildPointTtsScript(chapterTitle: string, pt: ReviewHighYieldPoint): string {
  const parts: string[] = [
    `${chapterTitle}。`,
    `考点：${pt.title}。`,
  ];
  if (pt.summary) parts.push(`一句话总括：${pt.summary}。`);
  if (pt.skeleton?.length) parts.push(`记忆骨架：${pt.skeleton.join('；')}。`);
  if (pt.standardText) parts.push(`教材规范表述：${pt.standardText}`);
  return cleanTextForTts(parts.join('\n'));
}

/**
 * Build Ear-Drill playlist items from wrong ("unknown") and optionally "fuzzy" questions.
 * Returns empty array if none match (caller can offer A+ fallback).
 */
export function buildEarDrillItems(
  questions: Question[],
  progress: Record<string, QuestionProgress>,
  includeFuzzy: boolean,
  fallbackAPlus = false
): EarDrillItem[] {
  let target: Question[] = [];
  if (fallbackAPlus) {
    target = questions.filter(
      (q) =>
        q.priority === 'A+' &&
        (q.type === 'short_answer' || q.type === 'essay' || q.type === 'material_analysis')
    );
  } else {
    target = questions.filter((q) => {
      const st = progress[q.id]?.status;
      if (st === 'unknown') return true;
      if (includeFuzzy && st === 'fuzzy') return true;
      return false;
    });
  }

  return target.map((q) => {
    const promptParts = [`${q.chapterTitle}。`, q.stem];
    if (q.options && q.options.length > 0) {
      promptParts.push(q.options.map((o) => `${o.key}，${o.text}`).join('；'));
    }

    const ansParts: string[] = [];
    const ansRaw = Array.isArray(q.answer) ? q.answer.join('、') : String(q.answer || '');
    if (ansRaw && q.options && q.options.length > 0) {
      const correctTexts = (Array.isArray(q.answer) ? q.answer : [String(q.answer)])
        .map((k) => {
          const found = q.options.find((o) => o.key === k);
          return found ? `${k}，${found.text}` : k;
        })
        .join('；');
      ansParts.push(`正确答案：${correctTexts}。`);
    }
    if (q.memoryLayers?.keywords?.length) {
      ansParts.push(`关键词：${q.memoryLayers.keywords.join('、')}。`);
    }
    if (q.memoryLayers?.summary) {
      ansParts.push(`总括：${q.memoryLayers.summary}。`);
    } else if (q.memoryLayers?.skeleton?.length) {
      ansParts.push(`要点：${q.memoryLayers.skeleton.join('；')}。`);
    }

    const trapParts: string[] = [];
    if (q.trapNote) trapParts.push(`防坑提示：${q.trapNote}。`);
    if (q.mnemonic) trapParts.push(`口诀：${q.mnemonic}。`);

    const promptText = cleanTextForTts(promptParts.join('\n'));
    const answerText = cleanTextForTts(ansParts.join('\n'));
    const trapText = cleanTextForTts(trapParts.join('\n'));

    return {
      id: `tts-${q.id}`,
      title: q.stem.length > 36 ? `${q.stem.slice(0, 36)}…` : q.stem,
      subtitle: `${q.chapterTitle} · ${q.priority}`,
      promptText,
      answerText,
      trapText,
      scriptText: [promptText, answerText, trapText].filter(Boolean).join('\n\n'),
    };
  });
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function formatBytesMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
