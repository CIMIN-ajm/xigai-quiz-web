#!/usr/bin/env node
/**
 * 习概题库本地同步与清单生成脚本
 *
 * 用法示例：
 *   1. 从本地同步目录同步（推荐）：
 *      node scripts/sync-banks.mjs "G:\我的云端硬盘\gemini\2026-12_习概刷题网站\_AI_Workspace\02_Inputs\题库_QuestionBanks"
 *      或配置环境变量 XIGAI_BANKS_DIR 后直接执行：
 *      npm run sync:banks
 *   2. 仅根据当前 public/data/banks/*.json 重新校验并生成 manifest.json：
 *      node scripts/sync-banks.mjs --rebuild-manifest
 *   3. 附加 --clean 可移除目标目录中源目录已不存在的旧题库 JSON。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const TARGET_BANKS_DIR = path.join(ROOT_DIR, 'public', 'data', 'banks');
const MANIFEST_PATH = path.join(ROOT_DIR, 'public', 'data', 'manifest.json');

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

function parseArgs(argv) {
  const args = argv.slice(2);
  let sourceDir = process.env.XIGAI_BANKS_DIR || '';
  let rebuildOnly = false;
  let clean = false;

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (token === '--rebuild-manifest') {
      rebuildOnly = true;
    } else if (token === '--clean') {
      clean = true;
    } else if (token === '--source' || token === '-s') {
      sourceDir = args[i + 1] || '';
      i += 1;
    } else if (token === '--help' || token === '-h') {
      printUsage();
      process.exit(0);
    } else if (!token.startsWith('-') && !sourceDir) {
      sourceDir = token;
    }
  }

  return { sourceDir, rebuildOnly, clean };
}

function printUsage() {
  console.log(`
用法：
  node scripts/sync-banks.mjs <Drive题库目录路径> [--clean]
  node scripts/sync-banks.mjs --source <Drive题库目录路径> [--clean]
  node scripts/sync-banks.mjs --rebuild-manifest

环境变量：
  XIGAI_BANKS_DIR   默认题库源目录路径（未传参时自动读取）
`);
}

function validatePack(raw, fileName) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return ['顶层必须为 JSON 对象'];
  }

  const requiredStrings = ['schemaVersion', 'packId', 'chapterId', 'chapterTitle'];
  for (const key of requiredStrings) {
    if (typeof raw[key] !== 'string' || !raw[key].trim()) {
      errors.push(`缺少必填顶层字符串字段: ${key}`);
    }
  }
  if (typeof raw.chapterId === 'string' && raw.chapterId.trim() && !isValidChapterId(raw.chapterId)) {
    errors.push(`chapterId 格式不合法（应为 ch00~ch17 或 special_*）: ${raw.chapterId}`);
  }

  if (!Array.isArray(raw.questions)) {
    errors.push('缺少必填数组字段: questions');
  } else {
    const seenIds = new Set();
    raw.questions.forEach((q, idx) => {
      const prefix = `questions[${idx}]`;
      if (!q || typeof q !== 'object') {
        errors.push(`${prefix} 不是有效对象`);
        return;
      }
      if (typeof q.id !== 'string' || !q.id.trim()) {
        errors.push(`${prefix} 缺少有效 id`);
      } else if (seenIds.has(q.id)) {
        errors.push(`${prefix} 存在重复题目 id: ${q.id}`);
      } else {
        seenIds.add(q.id);
      }
      if (!VALID_TYPES.has(q.type)) {
        errors.push(`${prefix} (${q.id || 'unknown'}) 题型不合法: ${String(q.type)}`);
      }
      if (!VALID_PRIORITIES.has(q.priority)) {
        errors.push(`${prefix} (${q.id || 'unknown'}) 优先级不合法: ${String(q.priority)}`);
      }
      if (typeof q.stem !== 'string' || !q.stem.trim()) {
        errors.push(`${prefix} (${q.id || 'unknown'}) 缺少题干 stem`);
      }
      if (typeof q.chapterId === 'string' && q.chapterId.trim() && !isValidChapterId(q.chapterId)) {
        errors.push(`${prefix} (${q.id || 'unknown'}) chapterId 格式不合法: ${q.chapterId}`);
      }
      if (q.answer === undefined || q.answer === null || q.answer === '') {
        errors.push(`${prefix} (${q.id || 'unknown'}) 缺少标准答案 answer`);
      }
      if (!q.memoryLayers || typeof q.memoryLayers !== 'object') {
        errors.push(`${prefix} (${q.id || 'unknown'}) 缺少 memoryLayers`);
      }
    });
  }

  if (raw.confusionCards !== undefined && !Array.isArray(raw.confusionCards)) {
    errors.push('confusionCards 若存在必须为数组');
  }

  if (errors.length > 0) {
    return errors.map((e) => `[${fileName}] ${e}`);
  }
  return [];
}

function chapterOrder(chapterId = '') {
  const m = /^ch(\d+)$/i.exec(chapterId.trim());
  if (m) return Number.parseInt(m[1], 10);
  if (isSpecialChapterId(chapterId)) return 500;
  return 999;
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function main() {
  const { sourceDir, rebuildOnly, clean } = parseArgs(process.argv);
  ensureDir(TARGET_BANKS_DIR);

  const scanDir = rebuildOnly || !sourceDir ? TARGET_BANKS_DIR : path.resolve(sourceDir);

  if (!fs.existsSync(scanDir)) {
    console.error(`❌ 源目录不存在: ${scanDir}`);
    printUsage();
    process.exit(1);
  }

  const isCopyMode = path.resolve(scanDir) !== path.resolve(TARGET_BANKS_DIR);
  const jsonFiles = fs
    .readdirSync(scanDir)
    .filter((f) => f.toLowerCase().endsWith('.json') && f.toLowerCase() !== 'manifest.json')
    .sort((a, b) => a.localeCompare(b, 'en'));

  if (jsonFiles.length === 0) {
    console.warn(`⚠️ 目录中未找到任何 .json 题库文件: ${scanDir}`);
  }

  const copiedFileNames = new Set();
  const validationFailures = [];

  if (isCopyMode) {
    console.log(`📂 源目录: ${scanDir}`);
    console.log(`📦 目标目录: ${TARGET_BANKS_DIR}`);
    for (const fileName of jsonFiles) {
      const srcPath = path.join(scanDir, fileName);
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
      } catch (err) {
        validationFailures.push(`[${fileName}] JSON 解析失败: ${err.message}`);
        continue;
      }
      const errs = validatePack(parsed, fileName);
      if (errs.length > 0) {
        validationFailures.push(...errs);
        continue;
      }
      const destPath = path.join(TARGET_BANKS_DIR, fileName);
      fs.copyFileSync(srcPath, destPath);
      copiedFileNames.add(fileName);
      console.log(
        `  ✅ 已同步 ${fileName} (${parsed.packId} · ${parsed.questions.length} 题 · ${(parsed.confusionCards || []).length} 张易混卡)`
      );
    }

    if (clean) {
      const existing = fs.readdirSync(TARGET_BANKS_DIR).filter((f) => f.endsWith('.json'));
      for (const fileName of existing) {
        if (!copiedFileNames.has(fileName)) {
          fs.unlinkSync(path.join(TARGET_BANKS_DIR, fileName));
          console.log(`  🧹 已清理旧文件: ${fileName}`);
        }
      }
    }
  }

  // Rebuild manifest.json from all valid JSONs in public/data/banks/
  const allTargetFiles = fs
    .readdirSync(TARGET_BANKS_DIR)
    .filter((f) => f.toLowerCase().endsWith('.json'))
    .sort((a, b) => a.localeCompare(b, 'en'));

  const hasOfficialCh00 = allTargetFiles.includes('ch00_question_bank.json');
  const targetFiles = allTargetFiles.filter((f) => {
    if (hasOfficialCh00 && f === '_schema_and_demo_ch00.json') {
      console.log('ℹ️ 检测到正式导论题库 ch00_question_bank.json，已自动跳过示例包 _schema_and_demo_ch00.json');
      return false;
    }
    return true;
  });

  const packs = [];
  let totalQuestions = 0;
  let totalConfusionCards = 0;

  for (const fileName of targetFiles) {
    const fullPath = path.join(TARGET_BANKS_DIR, fileName);
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    } catch (err) {
      validationFailures.push(`[${fileName}] JSON 解析失败: ${err.message}`);
      continue;
    }
    const errs = validatePack(parsed, fileName);
    if (errs.length > 0) {
      validationFailures.push(...errs);
      continue;
    }

    const qCount = parsed.questions.length;
    const cCount = Array.isArray(parsed.confusionCards) ? parsed.confusionCards.length : 0;
    totalQuestions += qCount;
    totalConfusionCards += cCount;

    packs.push({
      packId: parsed.packId,
      file: `data/banks/${fileName}`,
      fileName,
      schemaVersion: parsed.schemaVersion,
      subject: parsed.subject || '习概',
      chapterId: parsed.chapterId,
      chapterTitle: parsed.chapterTitle,
      updatedAt: parsed.updatedAt || '',
      sourceNote: parsed.sourceNote || '',
      questionCount: qCount,
      confusionCardCount: cCount,
      isDemo: fileName.startsWith('_schema_and_demo') || parsed.packId.includes('demo'),
      isSpecial: isSpecialChapterId(parsed.chapterId),
    });
  }

  packs.sort((a, b) => {
    const diff = chapterOrder(a.chapterId) - chapterOrder(b.chapterId);
    if (diff !== 0) return diff;
    return a.packId.localeCompare(b.packId, 'en');
  });

  const manifest = {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    reviewFile: 'data/chapter-reviews.json',
    totalPacks: packs.length,
    totalQuestions,
    totalConfusionCards,
    packs,
  };

  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  console.log(`\n✨ 已生成题库清单: ${path.relative(ROOT_DIR, MANIFEST_PATH)}`);
  console.log(`   题库包: ${packs.length} 个 | 总题量: ${totalQuestions} 题 | 易混对照卡: ${totalConfusionCards} 张`);

  if (validationFailures.length > 0) {
    console.error('\n⚠️ 以下文件校验未通过（已跳过）：');
    for (const msg of validationFailures) {
      console.error(`   - ${msg}`);
    }
    process.exitCode = 1;
  }
}

main();
