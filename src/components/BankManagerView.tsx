import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardPaste,
  Database,
  FileUp,
  HardDrive,
  Power,
  Trash2,
} from 'lucide-react';
import { CHAPTER_MAP } from '../data/chapters';
import type { LoadedPack, QuestionPack } from '../types/quiz';
import { validateQuestionBankJson } from '../utils/validator';

interface BankManagerViewProps {
  packs: LoadedPack[];
  storageEngine: string;
  onBack: () => void;
  onOpenSync: () => void;
  onImportPacks: (packs: { pack: QuestionPack; fileName?: string }[]) => {
    addedPacks: number;
    updatedPacks: number;
    totalQuestions: number;
  };
  onTogglePack: (packId: string) => void;
  onDeleteLocalPack: (packId: string) => void;
}

export const BankManagerView: React.FC<BankManagerViewProps> = ({
  packs,
  storageEngine,
  onBack,
  onOpenSync,
  onImportPacks,
  onTogglePack,
  onDeleteLocalPack,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    title: string;
    details: string[];
  } | null>(null);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const validEntries: { pack: QuestionPack; fileName?: string }[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];

    for (const file of files) {
      try {
        const text = await file.text();
        const res = validateQuestionBankJson(text, file.name);
        if (res.ok) {
          res.packs.forEach((p) => validEntries.push({ pack: p, fileName: file.name }));
          warnings.push(...res.warnings);
        } else {
          errors.push(...res.errors);
        }
      } catch (err) {
        errors.push(`${file.name}：读取失败 (${err instanceof Error ? err.message : '未知错误'})`);
      }
    }

    if (validEntries.length > 0) {
      const summary = onImportPacks(validEntries);
      setFeedback({
        type: errors.length > 0 ? 'error' : 'success',
        title: `导入成功：新增 ${summary.addedPacks} 包、更新 ${summary.updatedPacks} 包（共 ${summary.totalQuestions} 题，原有刷题进度已保留）`,
        details: [...errors, ...warnings],
      });
    } else {
      setFeedback({
        type: 'error',
        title: '题库校验未通过，未导入任何题目',
        details: errors,
      });
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handlePasteImport = () => {
    const trimmed = pasteText.trim();
    if (!trimmed) {
      setFeedback({
        type: 'error',
        title: '请先粘贴 JSON 题库文本',
        details: ['支持直接粘贴由习概题库 Skill 生成的标准章节 JSON 对象或数组。'],
      });
      return;
    }

    const res = validateQuestionBankJson(trimmed, '粘贴 JSON');
    if (!res.ok) {
      setFeedback({
        type: 'error',
        title: 'JSON 格式或字段校验未通过',
        details: res.errors,
      });
      return;
    }

    const summary = onImportPacks(
      res.packs.map((pack) => ({ pack, fileName: `${pack.packId}.json` }))
    );
    setPasteText('');
    setFeedback({
      type: 'success',
      title: `已导入并持久化：新增 ${summary.addedPacks} 包、更新 ${summary.updatedPacks} 包（共 ${summary.totalQuestions} 题）`,
      details: res.warnings,
    });
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#E2E8F0] pb-12">
      <header className="sticky top-0 z-20 border-b border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md safe-top">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#E2E8F0] hover:border-[#38BDF8]/50"
              aria-label="返回首页"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-base font-bold text-[#E2E8F0]">题库管理与即时导入</h1>
              <p className="text-xs text-[#94A3B8]">
                程序与题库分离 · 按题号 id 自动去重更新且不丢失掌握进度
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSync}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-3 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25"
          >
            <ArrowRightLeft className="h-4 w-4" />
            <span>跨端同步</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-4">
        {/* Feedback alert */}
        {feedback && (
          <div
            className={`rounded-2xl border p-4 ${
              feedback.type === 'success'
                ? 'border-[#10B981]/50 bg-[#10B981]/10 text-[#6EE7B7]'
                : 'border-[#F43F5E]/50 bg-[#F43F5E]/10 text-[#FDA4AF]'
            }`}
          >
            <div className="flex items-start gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
              ) : (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#F43F5E]" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{feedback.title}</p>
                {feedback.details.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs opacity-90">
                    {feedback.details.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Zero-deploy Instant Import Section */}
        <section className="grid gap-4 md:grid-cols-2">
          {/* Method 1: Multi-file JSON upload */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 shadow-card">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#E2E8F0]">
                <FileUp className="h-4 w-4 text-[#38BDF8]" />
                方式一：选择本地 .json 文件（支持多选）
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                可直接选中多个章节 JSON（如 ch02_question_bank.json、ch03_question_bank.json），导入后立即持久化到本机浏览器，断网可用。
              </p>
            </div>

            <div className="mt-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#38BDF8]/60 bg-[#38BDF8]/10 text-sm font-semibold text-[#38BDF8] transition hover:bg-[#38BDF8]/20 active:scale-[0.99]"
              >
                <FileUp className="h-4 w-4" />
                选择 JSON 题库文件
              </button>
            </div>
          </div>

          {/* Method 2: Paste JSON text */}
          <div className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 shadow-card">
            <div className="flex items-center gap-2 text-sm font-bold text-[#E2E8F0]">
              <ClipboardPaste className="h-4 w-4 text-[#F59E0B]" />
              方式二：粘贴 JSON 文本校验并导入
            </div>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={4}
              placeholder='粘贴标准题库 JSON（包含 packId / chapterId / questions[] 等字段）...'
              className="mt-2.5 w-full rounded-xl border border-[#1E293B] bg-[#0B1120] p-2.5 font-mono text-xs text-[#E2E8F0] placeholder-[#475569] focus:border-[#38BDF8] focus:outline-none"
            />
            <button
              type="button"
              onClick={handlePasteImport}
              className="mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#38BDF8] text-xs font-bold text-[#0B1120] transition hover:bg-[#7DD3FC] active:scale-[0.99]"
            >
              校验并导入题库
            </button>
          </div>
        </section>

        {/* Loaded Packs List */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="text-sm font-bold text-[#E2E8F0]">
                已加载题库包（{packs.length}）
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-[#94A3B8]">
              <HardDrive className="h-3.5 w-3.5 text-[#10B981]" />
              存储引擎：{storageEngine}
            </span>
          </div>

          <div className="space-y-2.5">
            {packs.map((item) => {
              const { pack } = item;
              return (
                <div
                  key={`${item.source}-${pack.packId}`}
                  className={`rounded-2xl border p-4 transition ${
                    item.enabled
                      ? 'border-[#1E293B] bg-[#131C31]'
                      : 'border-[#1E293B]/60 bg-[#131C31]/40 opacity-65'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[#0B1120] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#38BDF8]">
                          {pack.chapterId}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.source === 'builtin'
                              ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                              : 'bg-[#10B981]/15 text-[#6EE7B7]'
                          }`}
                        >
                          {item.source === 'builtin' ? '站点内置' : '本地导入'}
                        </span>
                        {!CHAPTER_MAP[pack.chapterId] && (
                          <span className="rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FCD34D]">
                            专题特训
                          </span>
                        )}
                        {item.isDemo && (
                          <span className="rounded-full bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FCD34D]">
                            验证样例
                          </span>
                        )}
                        <span className="text-[11px] text-[#64748B]">
                          {pack.packId}
                        </span>
                      </div>

                      <h3 className="mt-1.5 text-sm font-bold text-[#E2E8F0]">
                        {pack.chapterTitle}
                      </h3>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
                        <span>题目：{pack.questions.length} 题</span>
                        <span>易混卡：{pack.confusionCards.length} 张</span>
                        {pack.updatedAt && <span>更新：{pack.updatedAt}</span>}
                      </div>

                      {pack.sourceNote && (
                        <p className="mt-1.5 text-xs text-[#64748B]">{pack.sourceNote}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onTogglePack(pack.packId)}
                        className={`inline-flex h-9 items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition ${
                          item.enabled
                            ? 'border-[#10B981]/40 bg-[#10B981]/15 text-[#6EE7B7]'
                            : 'border-[#334155] bg-[#0B1120] text-[#94A3B8]'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        {item.enabled ? '已启用' : '已禁用'}
                      </button>

                      {item.source === 'local' && (
                        <button
                          type="button"
                          onClick={() => onDeleteLocalPack(pack.packId)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#F43F5E]/30 bg-[#F43F5E]/10 text-[#FDA4AF] hover:bg-[#F43F5E]/20"
                          title="删除本地导入题库"
                          aria-label={`删除 ${pack.packId}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
