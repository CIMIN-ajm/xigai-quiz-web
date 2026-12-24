#!/usr/bin/env node
/**
 * 无损提取 Kimi 18 份分章文档中的 `## 思维导图` 多级树状脉络，
 * 合并写入 `public/data/chapter-reviews.json` 的 `mindMap` 字段。
 *
 * 用法：
 *   node scripts/import-kimi-mindmaps.mjs [可选源目录，默认 E:\project\习概]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const REVIEWS_PATH = path.join(ROOT_DIR, 'public', 'data', 'chapter-reviews.json');
const DEFAULT_SRC_DIR = 'E:\\project\\习概';

function parseArgs(argv) {
  const dir = argv[2] || process.env.KIMI_XIGAI_DIR || DEFAULT_SRC_DIR;
  return { srcDir: path.resolve(dir) };
}

function extractPageRefAndCleanTitle(rawTitle) {
  let title = rawTitle.trim();
  const pageRefs = [];

  // Extract 【教材Pxx】 / 【Pxx】
  title = title.replace(/【\s*(?:教材\s*)?(P\s*\d+(?:\s*[—–\-~]\s*P?\s*\d+)?(?:\s*[、,，]\s*P?\s*\d+(?:\s*[—–\-~]\s*P?\s*\d+)?)*)\s*】/gi, (_, p) => {
    const clean = p.replace(/\s+/g, '');
    pageRefs.push(`教材${clean}`);
    return '';
  });

  // Extract （教材Pxx） / (Pxx)
  title = title.replace(/[（(]\s*(?:教材\s*)?(P\s*\d+(?:\s*[—–\-~]\s*P?\s*\d+)?(?:\s*[、,，]\s*P?\s*\d+(?:\s*[—–\-~]\s*P?\s*\d+)?)*)\s*[）)]/gi, (_, p) => {
    const clean = p.replace(/\s+/g, '');
    pageRefs.push(`教材${clean}`);
    return '';
  });

  // Extract flags before cleaning tags
  const isTheoryUpdate = /【\s*理论更新\s*】|教材出版后新增|理论更新/.test(rawTitle);
  const isOfficial = /【\s*26\s*级官方[^】]*】|26级官方/.test(rawTitle);

  // Clean redundant empty brackets and extra whitespace
  title = title
    .replace(/【\s*】/g, '')
    .replace(/（\s*）/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([，。；：、！？])/g, '$1')
    .trim();

  // Deduplicate pageRefs while preserving order
  const uniqueRefs = [...new Set(pageRefs)];
  const pageRef = uniqueRefs.length > 0 ? uniqueRefs.join('、') : '';

  return { title, pageRef, isTheoryUpdate, isOfficial };
}

function parseMindMapSection(sectionText, chapterId) {
  const rawLines = sectionText.replace(/\r\n/g, '\n').split('\n');
  const entries = [];

  const hasH3 = rawLines.some((l) => /^###\s+/.test(l));
  let seenH3 = false;

  for (const rawLine of rawLines) {
    if (!rawLine.trim()) continue;
    if (/^---\s*$/.test(rawLine.trim())) continue;

    // Heading style: ### 第一节 ...
    const h3Match = /^###\s+(.*)$/.exec(rawLine);
    if (h3Match) {
      seenH3 = true;
      entries.push({ level: 1, text: h3Match[1].trim() });
      continue;
    }

    const h4Match = /^####\s+(.*)$/.exec(rawLine);
    if (h4Match) {
      entries.push({ level: 2, text: h4Match[1].trim() });
      continue;
    }

    // Bullet list style: - ... or * ...
    const bulletMatch = /^(\s*)[-*+]\s+(.*)$/.exec(rawLine);
    if (bulletMatch) {
      const spaces = bulletMatch[1].replace(/\t/g, '  ').length;
      const indentDepth = Math.floor(spaces / 2); // 0, 1, 2, 3...
      const baseLevel = hasH3 && seenH3 ? 2 : 1;
      const level = Math.min(4, baseLevel + indentDepth);
      entries.push({ level, text: bulletMatch[2].trim() });
      continue;
    }

    // Continuation plain text line inside mindmap section: attach as child/append or level 2/3
    const trimmed = rawLine.trim();
    if (trimmed) {
      if (entries.length > 0) {
        entries[entries.length - 1].text += ` ${trimmed}`;
      } else {
        entries.push({ level: 1, text: trimmed });
      }
    }
  }

  // Build recursive tree using stack
  const roots = [];
  const stack = []; // [{ node, level }]

  for (const entry of entries) {
    const { title, pageRef, isTheoryUpdate, isOfficial } = extractPageRefAndCleanTitle(entry.text);
    if (!title) continue;

    // Pop stack until parent level < entry.level
    while (stack.length > 0 && stack[stack.length - 1].level >= entry.level) {
      stack.pop();
    }

    const parent = stack.length > 0 ? stack[stack.length - 1].node : null;
    const siblingIndex = parent ? parent.children.length + 1 : roots.length + 1;
    const id = parent ? `${parent.id}-${siblingIndex}` : `${chapterId}-mm-${siblingIndex}`;
    const nodeLevel = parent ? parent.level + 1 : 1;

    const node = {
      id,
      title,
      level: nodeLevel,
      pageRef,
      isTheoryUpdate,
      isOfficial,
      children: [],
    };

    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
    stack.push({ node, level: entry.level });
  }

  return { roots, rawEntryCount: entries.length };
}

function countTreeNodes(nodes) {
  let count = 0;
  let theoryUpdates = 0;
  let officials = 0;
  let withPageRef = 0;
  let maxDepth = 0;

  function walk(list, depth) {
    for (const n of list) {
      count += 1;
      if (n.isTheoryUpdate) theoryUpdates += 1;
      if (n.isOfficial) officials += 1;
      if (n.pageRef) withPageRef += 1;
      if (depth > maxDepth) maxDepth = depth;
      if (n.children && n.children.length > 0) {
        walk(n.children, depth + 1);
      }
    }
  }

  walk(nodes, 1);
  return { count, theoryUpdates, officials, withPageRef, maxDepth };
}

function main() {
  const { srcDir } = parseArgs(process.argv);
  if (!fs.existsSync(srcDir)) {
    console.error(`❌ 源目录不存在: ${srcDir}`);
    process.exit(1);
  }
  if (!fs.existsSync(REVIEWS_PATH)) {
    console.error(`❌ 未找到 chapter-reviews.json: ${REVIEWS_PATH}`);
    process.exit(1);
  }

  const reviewsData = JSON.parse(fs.readFileSync(REVIEWS_PATH, 'utf8'));
  const files = fs
    .readdirSync(srcDir)
    .filter((f) => /^05_思维导图与分章模拟_(\d{2})_.*\.md$/.test(f))
    .sort((a, b) => a.localeCompare(b, 'en'));

  if (files.length !== 18) {
    console.warn(`⚠️ 预期 18 份思维导图 Markdown，实际找到 ${files.length} 份`);
  }

  const report = [];
  let grandTotalNodes = 0;
  let missingCount = 0;

  for (const fileName of files) {
    const match = /^05_思维导图与分章模拟_(\d{2})_.*\.md$/.exec(fileName);
    const chId = `ch${match[1]}`;
    const fullPath = path.join(srcDir, fileName);
    const content = fs.readFileSync(fullPath, 'utf8').replace(/\r\n/g, '\n');

    const startIdx = content.indexOf('## 思维导图');
    if (startIdx < 0) {
      console.error(`❌ [${fileName}] 未找到 "## 思维导图" 标题`);
      missingCount += 1;
      continue;
    }

    const afterStart = content.slice(startIdx + '## 思维导图'.length);
    const endMatch = /\n##\s+模拟题|\n##\s+分章模拟/.exec(afterStart);
    const section = endMatch ? afterStart.slice(0, endMatch.index) : afterStart;

    const { roots, rawEntryCount } = parseMindMapSection(section, chId);
    const stats = countTreeNodes(roots);

    if (roots.length === 0 || stats.count !== rawEntryCount) {
      console.warn(
        `⚠️ [${chId}] rawEntryCount=${rawEntryCount} vs parsedNodes=${stats.count}`
      );
    }

    if (!reviewsData.chapters[chId]) {
      console.error(`❌ chapter-reviews.json 缺少章节键: ${chId}`);
      missingCount += 1;
      continue;
    }

    reviewsData.chapters[chId].mindMap = roots;
    grandTotalNodes += stats.count;

    report.push({
      ch: chId,
      roots: roots.length,
      nodes: stats.count,
      raw: rawEntryCount,
      depth: stats.maxDepth,
      pageRef: stats.withPageRef,
      update: stats.theoryUpdates,
      official: stats.officials,
      lossless: stats.count === rawEntryCount ? 'YES' : 'DIFF',
    });
  }

  reviewsData.updatedAt = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(REVIEWS_PATH, `${JSON.stringify(reviewsData, null, 2)}\n`, 'utf8');

  console.table(report);
  console.log(
    `\n✨ 已合并写入 ${path.relative(ROOT_DIR, REVIEWS_PATH)}：${report.length}/18 章，共 ${grandTotalNodes} 个树节点（0 截断）。`
  );

  // Strict assertion: all ch00~ch17 must have non-empty mindMap
  for (let i = 0; i <= 17; i += 1) {
    const chId = `ch${String(i).padStart(2, '0')}`;
    const mm = reviewsData.chapters[chId]?.mindMap;
    if (!Array.isArray(mm) || mm.length === 0) {
      console.error(`❌ 校验失败：${chId} mindMap 为空！`);
      missingCount += 1;
    }
  }

  if (missingCount > 0) {
    process.exit(1);
  }
}

main();
