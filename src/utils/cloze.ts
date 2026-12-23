export interface ClozeSegment {
  type: 'text' | 'blank';
  value: string;
  blankId?: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 将文本中匹配 keywords 数组的词组切分为可交互挖空块。
 * 优先匹配较长的关键词，避免短词破坏长短语。
 */
export function buildClozeSegments(
  text: string,
  keywords: string[],
  scopePrefix: string
): ClozeSegment[] {
  if (!text) return [];
  const cleaned = Array.from(
    new Set(
      keywords
        .map((k) => k.trim())
        .filter((k) => k.length >= 2)
    )
  ).sort((a, b) => b.length - a.length);

  if (cleaned.length === 0) {
    return [{ type: 'text', value: text }];
  }

  const pattern = new RegExp(`(${cleaned.map(escapeRegExp).join('|')})`, 'g');
  const parts = text.split(pattern);
  const segments: ClozeSegment[] = [];
  let blankSeq = 0;

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part) continue;
    // Odd indices in split with capturing group are matched keywords
    if (i % 2 === 1) {
      segments.push({
        type: 'blank',
        value: part,
        blankId: `${scopePrefix}-${blankSeq}`,
      });
      blankSeq += 1;
    } else {
      segments.push({ type: 'text', value: part });
    }
  }

  return segments;
}

/**
 * 精确收集一段多行文本中将生成的全部 blankId，用于一键“全显”。
 */
export function collectClozeBlankIds(
  text: string,
  keywords: string[],
  scopePrefix: string
): string[] {
  if (!text || !keywords || keywords.length === 0) return [];
  const ids: string[] = [];
  const lines = text.split('\n');
  lines.forEach((line, lineIdx) => {
    if (!line.trim()) return;
    const segments = buildClozeSegments(line, keywords, `${scopePrefix}-l${lineIdx}`);
    for (const seg of segments) {
      if (seg.type === 'blank' && seg.blankId) {
        ids.push(seg.blankId);
      }
    }
  });
  return ids;
}
