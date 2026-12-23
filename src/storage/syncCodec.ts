import type {
  MergeSummary,
  QuestionPack,
  QuestionProgress,
  ReviewProgressRecord,
  SyncPayload,
} from '../types/quiz';

const PREFIX_GZIP = 'XG1Z:';
const PREFIX_RAW = 'XG1:';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function gzipCompress(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([new Uint8Array(bytes)])
      .stream()
      .pipeThrough(new CompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

async function gzipDecompress(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持 Gzip 同步码解压，请改用 JSON 备份文件导入。');
  }
  const stream = new Blob([new Uint8Array(bytes)])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

export function buildSyncPayload(
  progress: Record<string, QuestionProgress>,
  localPacks?: QuestionPack[],
  reviewProgress?: Record<string, ReviewProgressRecord>
): SyncPayload {
  const payload: SyncPayload = {
    format: 'xigai-sync-v1',
    exportedAt: new Date().toISOString(),
    progress,
  };
  if (localPacks && localPacks.length > 0) {
    payload.localPacks = localPacks;
  }
  if (reviewProgress && Object.keys(reviewProgress).length > 0) {
    payload.reviewProgress = reviewProgress;
  }
  return payload;
}

export async function encodeSyncCode(payload: SyncPayload): Promise<string> {
  const json = JSON.stringify(payload);
  const utf8 = new TextEncoder().encode(json);
  const compressed = await gzipCompress(utf8);
  if (compressed && compressed.length < utf8.length) {
    return `${PREFIX_GZIP}${bytesToBase64Url(compressed)}`;
  }
  return `${PREFIX_RAW}${bytesToBase64Url(utf8)}`;
}

export async function decodeSyncInput(rawInput: string): Promise<SyncPayload> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('请输入同步码或粘贴 JSON 备份内容');
  }

  let jsonText = '';
  if (trimmed.startsWith('{')) {
    jsonText = trimmed;
  } else if (trimmed.startsWith(PREFIX_GZIP)) {
    const bytes = base64UrlToBytes(trimmed.slice(PREFIX_GZIP.length));
    const unzipped = await gzipDecompress(bytes);
    jsonText = new TextDecoder().decode(unzipped);
  } else if (trimmed.startsWith(PREFIX_RAW)) {
    const bytes = base64UrlToBytes(trimmed.slice(PREFIX_RAW.length));
    jsonText = new TextDecoder().decode(bytes);
  } else {
    // Try raw base64 fallback
    try {
      const bytes = base64UrlToBytes(trimmed);
      jsonText = new TextDecoder().decode(bytes);
    } catch {
      throw new Error('同步码格式无法识别：应以 XG1Z: 或 XG1: 开头，或为有效 JSON 文本');
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('同步内容解码后不是合法 JSON，请检查是否复制完整');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('同步数据结构异常：顶层必须为对象');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== 'xigai-sync-v1' || !obj.progress || typeof obj.progress !== 'object') {
    throw new Error('不是有效的习概刷题同步包（缺少 format=xigai-sync-v1 或 progress 字段）');
  }

  return obj as unknown as SyncPayload;
}

export function mergeProgressRecords(
  existing: Record<string, QuestionProgress>,
  incoming: Record<string, QuestionProgress>
): { merged: Record<string, QuestionProgress>; summary: Omit<MergeSummary, 'packsImported'> } {
  const merged: Record<string, QuestionProgress> = { ...existing };
  let added = 0;
  let updated = 0;
  let keptExisting = 0;

  for (const [qId, inc] of Object.entries(incoming)) {
    if (!inc || typeof inc !== 'object' || !inc.questionId) continue;
    const prev = merged[qId];
    if (!prev) {
      merged[qId] = inc;
      added += 1;
      continue;
    }
    const prevTime = Date.parse(prev.updatedAt || prev.lastReviewedAt || '') || 0;
    const incTime = Date.parse(inc.updatedAt || inc.lastReviewedAt || '') || 0;

    if (incTime > prevTime) {
      merged[qId] = {
        ...prev,
        ...inc,
        attempts: Math.max(prev.attempts || 0, inc.attempts || 0),
        wrongCount: Math.max(prev.wrongCount || 0, inc.wrongCount || 0),
        starred: inc.starred ?? prev.starred,
        selfNote: inc.selfNote || prev.selfNote,
      };
      updated += 1;
    } else {
      keptExisting += 1;
    }
  }

  return { merged, summary: { added, updated, keptExisting } };
}

export function mergeReviewProgressRecords(
  existing: Record<string, ReviewProgressRecord>,
  incoming?: Record<string, ReviewProgressRecord>
): { merged: Record<string, ReviewProgressRecord>; mergedCount: number } {
  if (!incoming || typeof incoming !== 'object') {
    return { merged: existing, mergedCount: 0 };
  }
  const merged: Record<string, ReviewProgressRecord> = { ...existing };
  let mergedCount = 0;

  for (const [chId, inc] of Object.entries(incoming)) {
    if (!inc || typeof inc !== 'object') continue;
    const prev = merged[chId];
    const incPts = Array.isArray(inc.checkedPointIds) ? inc.checkedPointIds : [];
    if (!prev) {
      merged[chId] = {
        checkedPointIds: Array.from(new Set(incPts)),
        chapterChecked: Boolean(inc.chapterChecked),
        updatedAt: inc.updatedAt || new Date().toISOString(),
      };
      mergedCount += 1;
      continue;
    }
    const prevTime = Date.parse(prev.updatedAt || '') || 0;
    const incTime = Date.parse(inc.updatedAt || '') || 0;
    const unionPts = Array.from(new Set([...(prev.checkedPointIds || []), ...incPts]));
    merged[chId] = {
      checkedPointIds: unionPts,
      chapterChecked: incTime > prevTime ? Boolean(inc.chapterChecked) : Boolean(prev.chapterChecked || inc.chapterChecked),
      updatedAt: incTime > prevTime ? inc.updatedAt : prev.updatedAt,
    };
    mergedCount += 1;
  }

  return { merged, mergedCount };
}
