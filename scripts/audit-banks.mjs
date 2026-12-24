#!/usr/bin/env node
/**
 * 习概题库深度质量校验脚本（字段完整性、选项与答案匹配、跨包重 ID、易混卡列数校验）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BANKS_DIR = path.resolve(__dirname, '..', 'public', 'data', 'banks');

const VALID_TYPES = new Set([
  'single_choice',
  'true_false',
  'multi_choice',
  'short_answer',
  'essay',
  'material_analysis',
]);
const VALID_PRIORITIES = new Set(['A+', 'A', 'B']);

function isStandardChapterId(chapterId = '') {
  return /^ch(0\d|1[0-7])$/i.test(chapterId.trim());
}

function isSpecialChapterId(chapterId = '') {
  return /^special_[a-z0-9_-]+$/i.test(chapterId.trim());
}

function isValidChapterId(chapterId = '') {
  return isStandardChapterId(chapterId) || isSpecialChapterId(chapterId);
}

const allFiles = fs
  .readdirSync(BANKS_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort((a, b) => a.localeCompare(b, 'en'));

const hasOfficialCh00 = allFiles.includes('ch00_question_bank.json');
const files = allFiles.filter((f) => !(hasOfficialCh00 && f === '_schema_and_demo_ch00.json'));

const globalIds = new Map();
let totalQ = 0;
let totalC = 0;
const warnings = [];
const rows = [];

for (const f of files) {
  const full = path.join(BANKS_DIR, f);
  const size = fs.statSync(full).size;
  const pack = JSON.parse(fs.readFileSync(full, 'utf8'));
  const qs = Array.isArray(pack.questions) ? pack.questions : [];
  const cs = Array.isArray(pack.confusionCards) ? pack.confusionCards : [];
  totalQ += qs.length;
  totalC += cs.length;
  const byType = {};
  const byPrio = {};
  let packWarns = 0;

  if (!isValidChapterId(pack.chapterId || '')) {
    warnings.push(`[CH-ID] ${f}: invalid pack.chapterId=${JSON.stringify(pack.chapterId)}`);
    packWarns++;
  }

  for (const q of qs) {
    byType[q.type] = (byType[q.type] || 0) + 1;
    byPrio[q.priority] = (byPrio[q.priority] || 0) + 1;

    if (!VALID_TYPES.has(q.type)) {
      warnings.push(`[TYPE] ${f} ${q.id}: invalid type ${q.type}`);
      packWarns++;
    }
    if (!VALID_PRIORITIES.has(q.priority)) {
      warnings.push(`[PRIO] ${f} ${q.id}: invalid priority ${q.priority}`);
      packWarns++;
    }

    if (globalIds.has(q.id)) {
      warnings.push(`[DUP-ID] ${f}: ${q.id} also in ${globalIds.get(q.id)}`);
      packWarns++;
    } else {
      globalIds.set(q.id, f);
    }

    if (!isValidChapterId(q.chapterId || '')) {
      warnings.push(`[CH-ID] ${f} ${q.id}: invalid q.chapterId=${JSON.stringify(q.chapterId)}`);
      packWarns++;
    } else if (!isSpecialChapterId(pack.chapterId || '') && q.chapterId !== pack.chapterId) {
      warnings.push(`[CH-MISMATCH] ${f} ${q.id}: q.chapterId=${q.chapterId} vs pack=${pack.chapterId}`);
      packWarns++;
    }

    const opts = Array.isArray(q.options) ? q.options : [];
    const optKeys = new Set(opts.map((o) => o?.key));

    if (q.type === 'single_choice') {
      if (opts.length < 2) {
        warnings.push(`[OPTS] ${f} ${q.id}: single_choice has ${opts.length} options`);
        packWarns++;
      }
      if (typeof q.answer !== 'string' || !optKeys.has(q.answer)) {
        warnings.push(`[ANS] ${f} ${q.id}: single_choice answer=${JSON.stringify(q.answer)} not in [${[...optKeys]}]`);
        packWarns++;
      }
    } else if (q.type === 'true_false') {
      if (opts.length !== 2) {
        warnings.push(`[OPTS] ${f} ${q.id}: true_false has ${opts.length} options`);
        packWarns++;
      }
      if (typeof q.answer !== 'string' || !optKeys.has(q.answer)) {
        warnings.push(`[ANS] ${f} ${q.id}: true_false answer=${JSON.stringify(q.answer)} not in [${[...optKeys]}]`);
        packWarns++;
      }
    } else if (q.type === 'multi_choice') {
      if (opts.length < 2) {
        warnings.push(`[OPTS] ${f} ${q.id}: multi_choice has ${opts.length} options`);
        packWarns++;
      }
      if (!Array.isArray(q.answer) || q.answer.length === 0 || q.answer.some((a) => !optKeys.has(a))) {
        warnings.push(`[ANS] ${f} ${q.id}: multi_choice answer=${JSON.stringify(q.answer)} vs [${[...optKeys]}]`);
        packWarns++;
      }
    }

    const ml = q.memoryLayers || {};
    if (
      typeof ml.summary !== 'string' ||
      !ml.summary.trim() ||
      !Array.isArray(ml.keywords) ||
      ml.keywords.length === 0 ||
      !Array.isArray(ml.skeleton) ||
      ml.skeleton.length === 0 ||
      typeof ml.standardText !== 'string' ||
      !ml.standardText.trim()
    ) {
      warnings.push(
        `[MEM] ${f} ${q.id}: incomplete memoryLayers (summary=${!!ml.summary}, kw=${
          Array.isArray(ml.keywords) ? ml.keywords.length : '!'
        }, sk=${Array.isArray(ml.skeleton) ? ml.skeleton.length : '!'}, std=${!!ml.standardText})`
      );
      packWarns++;
    }

    if (!Array.isArray(q.sourceTags)) {
      warnings.push(`[TAGS] ${f} ${q.id}: sourceTags not array`);
      packWarns++;
    }
    if (typeof q.material !== 'string') {
      warnings.push(`[MAT] ${f} ${q.id}: material not string (${typeof q.material})`);
      packWarns++;
    }
    if (typeof q.trapNote !== 'string') {
      warnings.push(`[TRAP] ${f} ${q.id}: trapNote not string`);
      packWarns++;
    }
    if (typeof q.mnemonic !== 'string') {
      warnings.push(`[MNEM] ${f} ${q.id}: mnemonic not string`);
      packWarns++;
    }
  }

  for (const c of cs) {
    if (!c.id || !c.title || !Array.isArray(c.headers) || !Array.isArray(c.rows)) {
      warnings.push(`[CARD] ${f} ${c.id}: malformed confusionCard`);
      packWarns++;
    } else {
      for (const r of c.rows) {
        if (!Array.isArray(r) || r.length !== c.headers.length) {
          warnings.push(`[CARD-ROW] ${f} ${c.id}: row len ${r?.length} != headers len ${c.headers.length}`);
          packWarns++;
        }
      }
    }
  }

  rows.push({
    file: f,
    KB: (size / 1024).toFixed(1),
    packId: pack.packId,
    ch: pack.chapterId,
    Q: qs.length,
    C: cs.length,
    sc: byType.single_choice || 0,
    tf: byType.true_false || 0,
    mc: byType.multi_choice || 0,
    sa: byType.short_answer || 0,
    es: byType.essay || 0,
    ma: byType.material_analysis || 0,
    'A+': byPrio['A+'] || 0,
    A: byPrio.A || 0,
    B: byPrio.B || 0,
    warns: packWarns,
  });
}

console.table(rows);
const chapterPackCount = rows.filter((r) => isStandardChapterId(r.ch)).length;
const specialPackCount = rows.filter((r) => isSpecialChapterId(r.ch)).length;
console.log(
  `TOTAL: packs=${files.length} (chapters=${chapterPackCount}, special=${specialPackCount}), questions=${totalQ}, cards=${totalC}, warnings=${warnings.length}`
);
if (warnings.length > 0) {
  console.log('\n--- WARNINGS ---');
  for (const w of warnings) {
    console.log(w);
  }
  process.exitCode = 1;
}
