#!/usr/bin/env node
/**
 * 将 Kimi 已终审的：
 *   1. `07_25级真题回忆专项与变式训练.md` -> `public/data/banks/special_25recall_question_bank.json` (42题)
 *   2. `06_完整模拟卷_第一套.md` -> `public/data/banks/mock_kimi_set1_question_bank.json` (41题)
 *   3. `06_完整模拟卷_第二套.md` -> `public/data/banks/mock_kimi_set2_question_bank.json` (41题)
 * 转换为符合 `schemaVersion: "1.0"` 的标准 JSON 题库包。
 *
 * 严格遵循红线：
 *   - 多选题一律标注 `【防混多选加练】` 与 `"加练题型"`，绝不进入 100 分正式模拟考抽题池。
 *   - 25级回忆专项仅标 `"25级回忆"`，绝不写成“26级必考预测”。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const BANKS_DIR = path.join(ROOT_DIR, 'public', 'data', 'banks');
const DEFAULT_SRC_DIR = 'E:\\project\\习概';

const CHAPTER_TITLES = {
  ch00: '导论',
  ch01: '第一章',
  ch02: '第二章',
  ch03: '第三章',
  ch04: '第四章',
  ch05: '第五章',
  ch06: '第六章',
  ch07: '第七章',
  ch08: '第八章',
  ch09: '第九章',
  ch10: '第十章',
  ch11: '第十一章',
  ch12: '第十二章',
  ch13: '第十三章',
  ch14: '第十四章',
  ch15: '第十五章',
  ch16: '第十六章',
  ch17: '第十七章',
};

function inferChapterIdFromText(text = '') {
  const s = text;
  // Direct page-based mapping (367-page PDF textbook)
  const pMatch = /(?:教材\s*)?第?\s*(\d+)/.exec(s.match(/【[^】]*(?:P|第)\s*\d+[^】]*】/i)?.[0] || '');
  const pdfPage = pMatch ? Number.parseInt(pMatch[1], 10) : 0;
  if (pdfPage > 0) {
    if (pdfPage <= 13) return 'ch00';
    if (pdfPage <= 34) return 'ch01';
    if (pdfPage <= 56) return 'ch02';
    if (pdfPage <= 74) return 'ch03';
    if (pdfPage <= 90) return 'ch04';
    if (pdfPage <= 111) return 'ch05';
    if (pdfPage <= 134) return 'ch06';
    if (pdfPage <= 156) return 'ch07';
    if (pdfPage <= 182) return 'ch08';
    if (pdfPage <= 200) return 'ch09';
    if (pdfPage <= 224) return 'ch10';
    if (pdfPage <= 240) return 'ch11';
    if (pdfPage <= 259) return 'ch12';
    if (pdfPage <= 279) return 'ch13';
    if (pdfPage <= 296) return 'ch14';
    if (pdfPage <= 315) return 'ch15';
    if (pdfPage <= 337) return 'ch16';
    return 'ch17';
  }

  // Keyword fallback mapping
  if (/两个结合|两个确立|六个必须坚持|时代背景|当代中国马克思主义|二十一世纪马克思主义|三个重大时代课题/.test(s)) return 'ch00';
  if (/社会主要矛盾|四个全面|五位一体|两个没有变|社会主义初级阶段的基本国情|科学社会主义/.test(s)) return 'ch01';
  if (/两步走|2035|中国式现代化|中国梦|六个重大关系|人类文明新形态|十五五/.test(s)) return 'ch02';
  if (/党的领导|最大优势|最本质的特征|最高政治领导力量|四个意识/.test(s)) return 'ch03';
  if (/人民立场|人民至上|初心和使命|群众路线|江山就是人民/.test(s)) return 'ch04';
  if (/改革开放|全面深化改革|进一步全面深化改革|关键一招|制度型开放/.test(s)) return 'ch05';
  if (/新发展阶段|新发展理念|新发展格局|高质量发展|新质生产力|创新发展|协调发展|绿色发展|开放发展|共享发展/.test(s)) return 'ch06';
  if (/科技自立自强|基础研究|关键核心技术|教育、科技、人才|第一资源|三个第一/.test(s)) return 'ch07';
  if (/全过程人民民主|人民代表大会制度|基本政治制度|基层立法联系点|三全|三最|四个统一|政治参与/.test(s)) return 'ch08';
  if (/依法治国|法治道路|法治体系|总抓手/.test(s)) return 'ch09';
  if (/文化自信|意识形态|中华文明|核心价值观|文化强国/.test(s)) return 'ch10';
  if (/共建共治共享|社会治理|民生|就业|收入分配|三次分配/.test(s)) return 'ch11';
  if (/绿水青山|碳达峰|碳中和|生态文明|自然/.test(s)) return 'ch12';
  if (/国家安全|总体国家安全观|社会稳定/.test(s)) return 'ch13';
  if (/强军目标|人民军队|听党指挥|军魂/.test(s)) return 'ch14';
  if (/一国两制|台湾|祖国完全统一/.test(s)) return 'ch15';
  if (/大国外交|人类命运共同体|一带一路|共商共建共享/.test(s)) return 'ch16';
  if (/全面从严治党|自我革命|四个自我|不敢腐|历史周期率|5\+2|七个坚持/.test(s)) return 'ch17';
  return 'ch00';
}

function extractPageRef(text = '') {
  const m = /(?:教材\s*)?P\s*\d+(?:\s*[—–\-~]\s*P?\s*\d+)?(?:\s*[、,，]\s*P?\s*\d+(?:\s*[—–\-~]\s*P?\s*\d+)?)*|教材第?\s*\d+(?:\s*[—–\-~]\s*\d+)?\s*页/i.exec(text);
  if (!m) return '';
  let s = m[0].replace(/\s+/g, '');
  if (/^P/i.test(s)) s = `教材${s}`;
  if (/^第/.test(s)) s = `教材${s}`;
  return s;
}

function extractKeywords(text = '', maxCount = 6) {
  const candidates = [
    '两个结合', '第二个结合', '中国具体实际', '中华优秀传统文化', '规律性认识', '最大法宝',
    '又一次的思想解放', '文化根基', '创新空间', '两步走', '2035', '基本实现社会主义现代化',
    '社会主义现代化强国', '中等发达国家水平', '提前了15年', '新发展阶段', '历史方位',
    '社会主义初级阶段', '新发展理念', '指导原则', '新发展格局', '高质量发展', '新质生产力',
    '创新', '协调', '绿色', '开放', '共享', '第一动力', '内在要求', '必要条件', '必由之路', '本质要求',
    '全要素生产率', '共建共治共享', '基础', '关键', '目标', '社会治理共同体', '科技自立自强',
    '国家强盛之基', '安全之要', '基础研究', '新型举国体制', '关键核心技术', '揭榜挂帅',
    '全过程人民民主', '本质属性', '四个统一', '全链条', '全方位', '全覆盖', '最广泛', '最真实', '最管用',
    '人民代表大会制度', '五个中国特色', '四个全面', '五位一体', '总体国家安全观', '人民安全',
    '政治安全', '经济安全', '全面深化改革', '治理体系和治理能力现代化', '自我革命', '人民监督',
    '四个自我', '自我净化', '自我完善', '自我革新', '自我提高', '不敢腐', '不能腐', '不想腐',
    '全面从严治党', '5+2', '两个答案', '一国两制', '听党指挥', '文化自信', '就业', '三次分配',
    '关键一招', '根本政治立场', '最高政治领导力量', '最大优势', '最本质的特征', '总抓手', '总目标',
    '十五五', '关键时期', '第一资源', '第一生产力', '意识形态', '七个坚持',
  ];
  const found = [];
  for (const kw of candidates) {
    if (text.includes(kw) && !found.includes(kw)) {
      found.push(kw);
      if (found.length >= maxCount) break;
    }
  }
  if (found.length === 0) {
    const clean = text.replace(/[【】（）()，。；：、""“”‘’]/g, ' ').trim().split(/\s+/).filter((w) => w.length >= 2 && w.length <= 10);
    return clean.slice(0, 4);
  }
  return found;
}

function parseInlineOptions(blockLines) {
  const options = [];
  for (const line of blockLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Handle inline multiple options separated by full-width spaces: A. xxx　　B. yyy
    const parts = trimmed.split(/(?=(?:^|\s|　)[A-F][.、．]\s*)/);
    for (const part of parts) {
      const m = /^\s*([A-F])[.、．]\s*(.+?)\s*$/.exec(part);
      if (m) {
        options.push({ key: m[1], text: m[2].trim() });
      }
    }
  }
  return options;
}

function splitNumberedItems(sectionText) {
  const lines = sectionText.replace(/\r\n/g, '\n').split('\n');
  const items = [];
  let current = null;

  for (const line of lines) {
    const m = /^(\d+)[.、．]\s+(.*)$/.exec(line);
    if (m) {
      if (current) items.push(current);
      current = { num: Number.parseInt(m[1], 10), stemLines: [m[2].trim()], bodyLines: [] };
    } else if (current) {
      if (/^\s*[A-F][.、．]\s*/.test(line)) {
        current.bodyLines.push(line);
      } else if (line.trim()) {
        if (current.bodyLines.length === 0) {
          current.stemLines.push(line.trim());
        } else {
          current.bodyLines.push(line);
        }
      }
    }
  }
  if (current) items.push(current);
  return items;
}

function parseAnswerBlocks(sectionText) {
  const map = new Map();
  const lines = sectionText.replace(/\r\n/g, '\n').split('\n');
  let curNum = null;
  let curLines = [];

  for (const line of lines) {
    const m = /^\*\*(\d+)[.、．]\s*答案[：:]\s*([^*]+?)\*\*/.exec(line.trim());
    if (m) {
      if (curNum !== null) map.set(curNum, curLines.join('\n').trim());
      curNum = Number.parseInt(m[1], 10);
      curLines = [line.trim()];
    } else if (curNum !== null) {
      curLines.push(line);
    }
  }
  if (curNum !== null) map.set(curNum, curLines.join('\n').trim());
  return map;
}

function extractAnswerAndExplanation(rawBlock, type) {
  const m = /^\*\*\d+[.、．]\s*答案[：:]\s*([^*]+?)\*\*/.exec(rawBlock);
  const rawAns = m ? m[1].trim() : '';
  const body = rawBlock.slice(m ? m[0].length : 0).trim();
  const expText = body
    .replace(/^[-*]\s*解析[：:]\s*/gm, '')
    .replace(/^解析[：:]\s*/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim();

  let answer = rawAns;
  if (type === 'true_false') {
    answer = rawAns.includes('√') || rawAns === '对' || rawAns === '正确' ? '对' : '错';
  } else if (type === 'multi_choice') {
    answer = rawAns.replace(/[^A-F]/gi, '').toUpperCase().split('');
  } else if (type === 'single_choice') {
    answer = rawAns.replace(/[^A-F]/gi, '').toUpperCase().slice(0, 1);
  }
  return { answer, explanation: expText };
}

function buildRecall25Bank(srcDir) {
  const filePath = path.join(srcDir, '07_25级真题回忆专项与变式训练.md');
  if (!fs.existsSync(filePath)) return null;
  const txt = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');

  const questions = [];
  const sliceBetween = (startStr, endStr) => {
    const s = txt.indexOf(startStr);
    if (s < 0) return '';
    const after = txt.slice(s + startStr.length);
    const e = endStr ? after.indexOf(endStr) : -1;
    return e >= 0 ? after.slice(0, e) : after;
  };

  // Questions sections
  const scQSec = sliceBetween('### （一）单项选择题（14题，每题2分）', '### （二）判断题');
  const tfQSec = sliceBetween('### （二）判断题（14题，每题2分', '### （三）简答题');
  const saQSec = sliceBetween('### （三）简答题（7题，每题按5分训练）', '### （四）论述题');
  const esQSec = sliceBetween('### （四）论述题（5题，每题按15分训练）', '### （五）材料分析题');
  const maQSec = sliceBetween('### （五）材料分析题（2题', '## 四、参考答案');

  // Answers sections
  const ansStart = txt.indexOf('## 四、参考答案');
  const ansTxt = ansStart >= 0 ? txt.slice(ansStart) : '';
  const sliceAns = (startStr, endStr) => {
    const s = ansTxt.indexOf(startStr);
    if (s < 0) return '';
    const after = ansTxt.slice(s + startStr.length);
    const e = endStr ? after.indexOf(endStr) : -1;
    return e >= 0 ? after.slice(0, e) : after;
  };

  const scASec = parseAnswerBlocks(sliceAns('### （一）单项选择题答案与解析', '### （二）判断题答案与解析'));
  const tfASec = parseAnswerBlocks(sliceAns('### （二）判断题答案与解析', '### （三）简答题参考答案'));
  const saASec = sliceAns('### （三）简答题参考答案与踩分点', '### （四）论述题参考答案');
  const esASec = sliceAns('### （四）论述题参考答案与踩分点', '### （五）材料分析题参考答案');
  const maASec = sliceAns('### （五）材料分析题参考答案与踩分解析', null);

  // Helper to split #### numbered subjective answer sections
  const splitH4Answers = (sec) => {
    const map = new Map();
    const parts = sec.split(/\n(?=####\s+\d+[.、．])/).filter((p) => /^####\s+\d+/.test(p.trim()));
    for (const p of parts) {
      const m = /^####\s+(\d+)[.、．]\s*(.+)/.exec(p.trim());
      if (m) {
        map.set(Number.parseInt(m[1], 10), p.trim().slice(m[0].length).trim());
      }
    }
    return map;
  };

  const saAMap = splitH4Answers(saASec);
  const esAMap = splitH4Answers(esASec);
  const maAMap = splitH4Answers(maASec);

  // 14 Single Choice
  for (const item of splitNumberedItems(scQSec)) {
    const ansBlock = scASec.get(item.num) || '';
    const { answer, explanation } = extractAnswerAndExplanation(ansBlock, 'single_choice');
    const stem = item.stemLines.join(' ').trim();
    const opts = parseInlineOptions(item.bodyLines);
    const chId = inferChapterIdFromText(`${stem} ${explanation}`);
    const pageRef = extractPageRef(explanation);
    questions.push({
      id: `recall25-sc-${String(item.num).padStart(3, '0')}`,
      chapterId: chId,
      chapterTitle: `${CHAPTER_TITLES[chId]} · 25级回忆`,
      type: 'single_choice',
      priority: 'A+',
      sourceTags: ['25级回忆'],
      pageRef,
      stem,
      material: '',
      options: opts,
      answer,
      memoryLayers: {
        summary: explanation.split('。')[0] ? `${explanation.split('。')[0]}。` : explanation,
        keywords: extractKeywords(`${stem} ${explanation}`),
        skeleton: explanation.split(/[。；]/).map((s) => s.trim()).filter((s) => s.length >= 6).slice(0, 4),
        standardText: explanation,
      },
      trapNote: '25级往届回忆主题变式题，重点防范教材固定定语互换。',
      mnemonic: extractKeywords(`${stem} ${explanation}`, 3).join(' · ') || '回归教材原句',
    });
  }

  // 14 True/False
  for (const item of splitNumberedItems(tfQSec)) {
    const ansBlock = tfASec.get(item.num) || '';
    const { answer, explanation } = extractAnswerAndExplanation(ansBlock, 'true_false');
    const stem = item.stemLines.join(' ').trim();
    const chId = inferChapterIdFromText(`${stem} ${explanation}`);
    const pageRef = extractPageRef(explanation);
    questions.push({
      id: `recall25-tf-${String(item.num).padStart(3, '0')}`,
      chapterId: chId,
      chapterTitle: `${CHAPTER_TITLES[chId]} · 25级回忆`,
      type: 'true_false',
      priority: 'A+',
      sourceTags: ['25级回忆'],
      pageRef,
      stem,
      material: '',
      options: [
        { key: '对', text: '正确' },
        { key: '错', text: '错误' },
      ],
      answer,
      memoryLayers: {
        summary: explanation.split('。')[0] ? `${explanation.split('。')[0]}。` : explanation,
        keywords: extractKeywords(`${stem} ${explanation}`),
        skeleton: explanation.split(/[。；]/).map((s) => s.trim()).filter((s) => s.length >= 6).slice(0, 4),
        standardText: explanation,
      },
      trapNote: answer === '错' ? '高频概念错位/方向相反判断题，务必记准正确原句。' : '准确表述题，注意记牢核心定语避免反向怀疑。',
      mnemonic: extractKeywords(`${stem} ${explanation}`, 3).join(' · ') || '核对教材原句',
    });
  }

  // Subjective helper
  const pushSubjective = (items, ansMap, type, prefix, defaultTrap) => {
    for (const item of items) {
      const rawAns = ansMap.get(item.num) || '';
      const fullStem = [...item.stemLines, ...item.bodyLines].join('\n').trim();
      let material = '';
      let stem = fullStem;
      if (type === 'material_analysis') {
        const askIdx = fullStem.search(/\n?问[：:]/);
        if (askIdx >= 0) {
          material = fullStem.slice(0, askIdx).replace(/^【自编训练材料】\s*/, '').trim();
          stem = fullStem.slice(askIdx).trim();
        }
      }
      const chId = inferChapterIdFromText(`${stem} ${material} ${rawAns}`);
      const pageRef = extractPageRef(rawAns);

      const summaryLine =
        rawAns.match(/\*\*(?:1句总括|参考总括[^*]*)：?\*\*\s*(.+)/)?.[1]?.trim() ||
        rawAns.split('\n')[0]?.replace(/^[-*]\s*/, '').replace(/\*\*/g, '').trim() ||
        stem;

      const skeletonLines = rawAns
        .split('\n')
        .map((l) => l.trim().replace(/^[-*]\s*/, '').replace(/\*\*/g, ''))
        .filter((l) => l.length >= 6 && !/^踩分点/.test(l) && !/^踩分提示/.test(l) && !/^扣分/.test(l));

      const trapLine =
        rawAns.match(/\*\*(?:踩分提示|扣分[^*]*)：?\*\*\s*(.+)/)?.[1]?.trim() || defaultTrap;

      questions.push({
        id: `${prefix}-${String(item.num).padStart(3, '0')}`,
        chapterId: chId,
        chapterTitle: `${CHAPTER_TITLES[chId]} · 25级回忆`,
        type,
        priority: 'A+',
        sourceTags: ['25级回忆'],
        pageRef,
        stem,
        material,
        options: [],
        answer: summaryLine,
        memoryLayers: {
          summary: summaryLine,
          keywords: extractKeywords(`${stem} ${rawAns}`),
          skeleton: skeletonLines.slice(0, 8),
          standardText: rawAns.replace(/\*\*/g, '').trim(),
        },
        trapNote: trapLine,
        mnemonic: extractKeywords(`${stem} ${summaryLine}`, 4).join(' + ') || '总括 + 一级要点',
      });
    }
  };

  pushSubjective(splitNumberedItems(saQSec), saAMap, 'short_answer', 'recall25-sa', '简答题先写1句总括，再完整列出全部一级要点，勿只写关键词。');
  pushSubjective(splitNumberedItems(esQSec), esAMap, 'essay', 'recall25-es', '论述题需出现固定原句锚点并分条充分论证。');
  pushSubjective(splitNumberedItems(maQSec), maAMap, 'material_analysis', 'recall25-ma', '材料分析题须完成“理论定位→教材要点→材料对应→分析收束”，切忌只抄材料。');

  return {
    schemaVersion: '1.0',
    packId: 'xigai-2026-recall25',
    subject: '习概',
    chapterId: 'special_25recall',
    chapterTitle: '专题：25级真题回忆七大主题专项与变式训练（42题）',
    updatedAt: '2026-12-24',
    sourceNote: '源自 Kimi 已终审《07_25级真题回忆专项与变式训练.md》，共42题（单选14/判断14/简答7/论述5/材料2，不含多选）。仅作为往届高频主观题深度训练，不代表26级原题预测。',
    questions,
    confusionCards: [],
  };
}

function buildMockSetBank(srcDir, fileName, packId, chapterId, title, idPrefix, volLabel) {
  const filePath = path.join(srcDir, fileName);
  if (!fs.existsSync(filePath)) return null;
  const txt = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');

  const sliceBetween = (source, startRe, endRe) => {
    const s = startRe.exec(source);
    if (!s) return '';
    const after = source.slice(s.index + s[0].length);
    const e = endRe ? endRe.exec(after) : null;
    return e ? after.slice(0, e.index) : after;
  };

  const ansSplit = txt.search(/\n##\s+[AB]卷答案/);
  const qPart = ansSplit >= 0 ? txt.slice(0, ansSplit) : txt;
  const aPart = ansSplit >= 0 ? txt.slice(ansSplit) : '';

  const scQ = sliceBetween(qPart, /###\s+一、单项选择题[^\n]*\n/, /\n###\s+二、多项选择题/);
  const mcQ = sliceBetween(qPart, /###\s+二、多项选择题[^\n]*\n/, /\n###\s+三、判断题/);
  const tfQ = sliceBetween(qPart, /###\s+三、判断题[^\n]*\n/, /\n###\s+四、简答题/);
  const saQ = sliceBetween(qPart, /###\s+四、简答题[^\n]*\n/, /\n###\s+五、论述题/);
  const esQ = sliceBetween(qPart, /###\s+五、论述题[^\n]*\n/, /\n###\s+六、材料分析题/);
  const maQ = sliceBetween(qPart, /###\s+六、材料分析题[^\n]*\n/, null);

  const scA = parseAnswerBlocks(sliceBetween(aPart, /###\s+一、单项选择题答案[^\n]*\n/, /\n###\s+二、多项选择题答案/));
  const mcA = parseAnswerBlocks(sliceBetween(aPart, /###\s+二、多项选择题答案[^\n]*\n/, /\n###\s+三、判断题答案/));
  const tfA = parseAnswerBlocks(sliceBetween(aPart, /###\s+三、判断题答案[^\n]*\n/, /\n###\s+四、简答题规范答案/));
  const saASec = sliceBetween(aPart, /###\s+四、简答题规范答案[^\n]*\n/, /\n###\s+五、论述题规范答案/);
  const esASec = sliceBetween(aPart, /###\s+五、论述题规范答案[^\n]*\n/, /\n###\s+六、材料分析题规范答案/);
  const maASec = sliceBetween(aPart, /###\s+六、材料分析题规范答案[^\n]*\n/, null);

  const questions = [];

  // 15 Single Choice
  for (const item of splitNumberedItems(scQ)) {
    const { answer, explanation } = extractAnswerAndExplanation(scA.get(item.num) || '', 'single_choice');
    const stem = item.stemLines.join(' ').trim();
    const opts = parseInlineOptions(item.bodyLines);
    const chId = inferChapterIdFromText(`${stem} ${explanation}`);
    const tags = ['AI延伸'];
    if (/理论更新|十五五/.test(`${stem} ${explanation}`)) tags.push('理论更新');
    questions.push({
      id: `${idPrefix}-sc-${String(item.num).padStart(3, '0')}`,
      chapterId: chId,
      chapterTitle: `${CHAPTER_TITLES[chId]} · ${volLabel}`,
      type: 'single_choice',
      priority: 'A',
      sourceTags: tags,
      pageRef: extractPageRef(explanation),
      stem,
      material: '',
      options: opts,
      answer,
      memoryLayers: {
        summary: explanation.split('。')[0] ? `${explanation.split('。')[0]}。` : explanation,
        keywords: extractKeywords(`${stem} ${explanation}`),
        skeleton: explanation.split(/[。；]/).map((s) => s.trim()).filter((s) => s.length >= 6).slice(0, 4),
        standardText: explanation,
      },
      trapNote: '注意区分教材固定搭配定语，防范局部偷换。',
      mnemonic: extractKeywords(`${stem} ${explanation}`, 3).join(' · ') || '核对教材原文',
    });
  }

  // 10 Multi Choice (strictly tagged 加练题型 & 【防混多选加练】)
  for (const item of splitNumberedItems(mcQ)) {
    const { answer, explanation } = extractAnswerAndExplanation(mcA.get(item.num) || '', 'multi_choice');
    const rawStem = item.stemLines.join(' ').trim();
    const stem = rawStem.startsWith('【防混多选加练】') ? rawStem : `【防混多选加练】${rawStem}`;
    const opts = parseInlineOptions(item.bodyLines);
    const chId = inferChapterIdFromText(`${stem} ${explanation}`);
    const tags = ['加练题型'];
    if (/理论更新|26级官方|新质生产力|三中全会|五中全会/.test(`${stem} ${explanation}`)) tags.push('理论更新');
    questions.push({
      id: `${idPrefix}-mc-${String(item.num).padStart(3, '0')}`,
      chapterId: chId,
      chapterTitle: `${CHAPTER_TITLES[chId]} · ${volLabel}`,
      type: 'multi_choice',
      priority: 'A',
      sourceTags: tags,
      pageRef: extractPageRef(explanation),
      stem,
      material: '',
      options: opts,
      answer,
      memoryLayers: {
        summary: explanation.split('\n')[0] || explanation,
        keywords: extractKeywords(`${stem} ${explanation}`),
        skeleton: explanation.split('\n').map((s) => s.replace(/^[-*]\s*/, '').trim()).filter((s) => s.length >= 4 && !/^【/.test(s)).slice(0, 6),
        standardText: explanation,
      },
      trapNote: '26级正式卷面不含多选题，本题仅作定语防混与排除法加练，不会进入100分正式模拟卷。',
      mnemonic: extractKeywords(`${stem} ${explanation}`, 3).join(' · ') || '逐项核对边界',
    });
  }

  // 10 True/False
  for (const item of splitNumberedItems(tfQ)) {
    const { answer, explanation } = extractAnswerAndExplanation(tfA.get(item.num) || '', 'true_false');
    const stem = item.stemLines.join(' ').trim();
    const chId = inferChapterIdFromText(`${stem} ${explanation}`);
    questions.push({
      id: `${idPrefix}-tf-${String(item.num).padStart(3, '0')}`,
      chapterId: chId,
      chapterTitle: `${CHAPTER_TITLES[chId]} · ${volLabel}`,
      type: 'true_false',
      priority: 'A',
      sourceTags: ['AI延伸'],
      pageRef: extractPageRef(explanation),
      stem,
      material: '',
      options: [
        { key: '对', text: '正确' },
        { key: '错', text: '错误' },
      ],
      answer,
      memoryLayers: {
        summary: explanation.split('。')[0] ? `${explanation.split('。')[0]}。` : explanation,
        keywords: extractKeywords(`${stem} ${explanation}`),
        skeleton: explanation.split(/[。；]/).map((s) => s.trim()).filter((s) => s.length >= 6).slice(0, 4),
        standardText: explanation,
      },
      trapNote: answer === '错' ? '高频概念/定语互换错误题。' : '规范原句正确判断。',
      mnemonic: extractKeywords(`${stem} ${explanation}`, 3).join(' · ') || '核对教材原文',
    });
  }

  // 4 Short Answer
  const saParts = saASec.split(/\n(?=####\s+\d+[.、．])/).filter((p) => /^####\s+\d+/.test(p.trim()));
  const saAMap = new Map();
  for (const p of saParts) {
    const m = /^####\s+(\d+)[.、．]/.exec(p.trim());
    if (m) saAMap.set(Number.parseInt(m[1], 10), p.trim().replace(/^####[^\n]+\n/, '').trim());
  }
  for (const item of splitNumberedItems(saQ)) {
    const rawAns = saAMap.get(item.num) || '';
    const stem = item.stemLines.join(' ').trim();
    const chId = inferChapterIdFromText(`${stem} ${rawAns}`);
    const cleanStd = rawAns.replace(/\*\*/g, '').trim();
    const skel = cleanStd.split('\n').map((s) => s.replace(/^[-*]\s*/, '').trim()).filter((s) => s.length >= 6 && !/^模拟评分建议/.test(s) && !/^规范答案/.test(s));
    questions.push({
      id: `${idPrefix}-sa-${String(item.num).padStart(3, '0')}`,
      chapterId: chId,
      chapterTitle: `${CHAPTER_TITLES[chId]} · ${volLabel}`,
      type: 'short_answer',
      priority: 'A+',
      sourceTags: ['AI延伸'],
      pageRef: extractPageRef(rawAns),
      stem,
      material: '',
      options: [],
      answer: skel[0] || stem,
      memoryLayers: {
        summary: skel[0] || cleanStd.slice(0, 80),
        keywords: extractKeywords(`${stem} ${cleanStd}`),
        skeleton: skel.slice(0, 6),
        standardText: cleanStd,
      },
      trapNote: rawAns.match(/\*\*模拟评分建议[：:]\*\*\s*(.+)/)?.[1]?.trim() || '先总括再分点答全。',
      mnemonic: extractKeywords(`${stem} ${cleanStd}`, 4).join(' + '),
    });
  }

  // 1 Essay
  const esStem = esQ.replace(/\r\n/g, '\n').trim();
  const esClean = esASec.replace(/\*\*/g, '').trim();
  if (esStem) {
    const chId = inferChapterIdFromText(`${esStem} ${esClean}`);
    const skel = esClean.split('\n').map((s) => s.replace(/^[-*]\s*/, '').trim()).filter((s) => s.length >= 8 && !/^题目/.test(s) && !/^规范答案/.test(s) && !/^模拟评分建议/.test(s));
    questions.push({
      id: `${idPrefix}-es-001`,
      chapterId: chId,
      chapterTitle: `${CHAPTER_TITLES[chId]} · ${volLabel}`,
      type: 'essay',
      priority: 'A+',
      sourceTags: ['AI延伸'],
      pageRef: extractPageRef(esASec),
      stem: esStem,
      material: '',
      options: [],
      answer: skel[0] || esStem,
      memoryLayers: {
        summary: skel[0] || esClean.slice(0, 100),
        keywords: extractKeywords(`${esStem} ${esClean}`, 8),
        skeleton: skel.slice(0, 6),
        standardText: esClean,
      },
      trapNote: '论述题按15分展开，注意出现核心关键词与教材理论定位。',
      mnemonic: extractKeywords(`${esStem} ${esClean}`, 4).join(' + '),
    });
  }

  // 1 Material Analysis (combine 3 sub-questions into one 25-pt material_analysis)
  const maTrim = maQ.trim();
  if (maTrim) {
    const matMatch = /\*\*材料[：:]\*\*\s*([\s\S]+?)(?=\n\n1[.、．])/.exec(maTrim);
    const material = matMatch ? matMatch[1].trim() : '';
    const stem = matMatch ? maTrim.slice(matMatch.index + matMatch[0].length).trim() : maTrim;
    const maClean = maASec.replace(/^####\s+/gm, '').replace(/\*\*/g, '').trim();
    const chId = inferChapterIdFromText(`${material} ${stem} ${maClean}`);
    const skel = maClean.split('\n').map((s) => s.replace(/^[-*]\s*/, '').trim()).filter((s) => s.length >= 8 && !/^模拟评分建议/.test(s) && !/^规范答案/.test(s));
    questions.push({
      id: `${idPrefix}-ma-001`,
      chapterId: chId,
      chapterTitle: `${CHAPTER_TITLES[chId]} · ${volLabel}`,
      type: 'material_analysis',
      priority: 'A+',
      sourceTags: ['AI延伸'],
      pageRef: extractPageRef(maASec),
      stem,
      material,
      options: [],
      answer: skel[0] || stem,
      memoryLayers: {
        summary: skel[0] || maClean.slice(0, 100),
        keywords: extractKeywords(`${stem} ${maClean}`, 10),
        skeleton: skel.slice(0, 10),
        standardText: maClean,
      },
      trapNote: '25分材料分析题含3小问，须完成“理论定位→教材要点→材料结合”三层作答。',
      mnemonic: extractKeywords(`${stem} ${maClean}`, 4).join(' + '),
    });
  }

  return {
    schemaVersion: '1.0',
    packId,
    subject: '习概',
    chapterId,
    chapterTitle: title,
    updatedAt: '2026-12-24',
    sourceNote: `源自 Kimi 已终审《${fileName}》，共 ${questions.length} 题（单选15/防混多选10/判断10/简答4/论述1/材料1）。多选仅作防混加练，不进入100分正式模拟卷。`,
    questions,
    confusionCards: [],
  };
}

function main() {
  const srcDir = path.resolve(process.argv[2] || process.env.KIMI_XIGAI_DIR || DEFAULT_SRC_DIR);
  fs.mkdirSync(BANKS_DIR, { recursive: true });

  const outputs = [
    {
      file: 'special_25recall_question_bank.json',
      pack: buildRecall25Bank(srcDir),
    },
    {
      file: 'mock_kimi_set1_question_bank.json',
      pack: buildMockSetBank(
        srcDir,
        '06_完整模拟卷_第一套.md',
        'xigai-2026-mock-set1',
        'special_mock_kimi_a',
        '专题：Kimi 完整模拟卷（第一套 · A卷）',
        'mockA',
        '模拟A卷'
      ),
    },
    {
      file: 'mock_kimi_set2_question_bank.json',
      pack: buildMockSetBank(
        srcDir,
        '06_完整模拟卷_第二套.md',
        'xigai-2026-mock-set2',
        'special_mock_kimi_b',
        '专题：Kimi 完整模拟卷（第二套 · B卷）',
        'mockB',
        '模拟B卷'
      ),
    },
  ];

  for (const out of outputs) {
    if (!out.pack) {
      console.warn(`⚠️ 未找到源文件，已跳过: ${out.file}`);
      continue;
    }
    const outPath = path.join(BANKS_DIR, out.file);
    fs.writeFileSync(outPath, `${JSON.stringify(out.pack, null, 2)}\n`, 'utf8');
    const byType = {};
    for (const q of out.pack.questions) byType[q.type] = (byType[q.type] || 0) + 1;
    console.log(`✅ 已生成 ${out.file} (${out.pack.packId})：${out.pack.questions.length} 题`, byType);
  }
}

main();
