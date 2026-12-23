import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Upload,
  X,
} from 'lucide-react';
import {
  buildSyncPayload,
  decodeSyncInput,
  encodeSyncCode,
} from '../storage/syncCodec';
import type {
  MergeSummary,
  QuestionPack,
  QuestionProgress,
  ReviewProgressRecord,
  SyncPayload,
} from '../types/quiz';

interface SyncCenterModalProps {
  open: boolean;
  progress: Record<string, QuestionProgress>;
  reviewProgress?: Record<string, ReviewProgressRecord>;
  localPacks: QuestionPack[];
  onClose: () => void;
  onApplySync: (payload: SyncPayload) => MergeSummary;
  onResetProgress: () => void;
}

export const SyncCenterModal: React.FC<SyncCenterModalProps> = ({
  open,
  progress,
  reviewProgress,
  localPacks,
  onClose,
  onApplySync,
  onResetProgress,
}) => {
  const [includeLocalPacks, setIncludeLocalPacks] = useState(false);
  const [generatedCode, setGeneratedCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const progressCount = Object.keys(progress).length;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function generate() {
      const payload = buildSyncPayload(
        progress,
        includeLocalPacks ? localPacks : undefined,
        reviewProgress
      );
      const code = await encodeSyncCode(payload);
      if (!cancelled) {
        setGeneratedCode(code);
      }
    }
    void generate();
    return () => {
      cancelled = true;
    };
  }, [open, progress, reviewProgress, localPacks, includeLocalPacks]);

  if (!open) return null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg({
        type: 'error',
        text: '自动复制受浏览器权限限制，请手动长按下方同步码框全选复制。',
      });
    }
  };

  const handleDownloadJson = () => {
    const payload = buildSyncPayload(
      progress,
      includeLocalPacks ? localPacks : undefined,
      reviewProgress
    );
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xigai-quiz-sync-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const processImportText = async (raw: string) => {
    try {
      const payload = await decodeSyncInput(raw);
      const summary = onApplySync(payload);
      const packPart =
        summary.packsImported > 0 ? `，同步题库包 ${summary.packsImported} 个` : '';
      const reviewPart =
        summary.reviewChaptersMerged && summary.reviewChaptersMerged > 0
          ? `，合并重点回顾打卡 ${summary.reviewChaptersMerged} 章`
          : '';
      setStatusMsg({
        type: 'success',
        text: `合并成功：新增 ${summary.added} 条、更新 ${summary.updated} 条（保留本地较新 ${summary.keptExisting} 条${packPart}${reviewPart}）`,
      });
      setImportInput('');
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : '导入失败，请核对同步码或备份文件',
      });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await processImportText(text);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="手动跨端同步中心"
    >
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-[#1E293B] bg-[#0B1120] shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E293B] px-5 py-4">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-[#38BDF8]" />
            <div>
              <h2 className="text-base font-bold text-[#E2E8F0]">手动跨端进度同步</h2>
              <p className="text-xs text-[#94A3B8]">
                零服务器 · 通过同步码或 JSON 备份在手机、平板与电脑间合并进度
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#94A3B8] hover:text-white"
            aria-label="关闭同步窗口"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 safe-bottom">
          {statusMsg && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
                statusMsg.type === 'success'
                  ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#6EE7B7]'
                  : 'border-[#F43F5E]/50 bg-[#F43F5E]/15 text-[#FDA4AF]'
              }`}
            >
              {statusMsg.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F43F5E]" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Export Block */}
          <section className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#E2E8F0]">1. 导出本机进度</h3>
              <span className="text-xs text-[#94A3B8]">
                已记录 {progressCount} 题
              </span>
            </div>

            {localPacks.length > 0 && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={includeLocalPacks}
                  onChange={(e) => setIncludeLocalPacks(e.target.checked)}
                  className="h-4 w-4 rounded border-[#334155] bg-[#0B1120] accent-[#38BDF8]"
                />
                <span>
                  同时打包本地导入的 {localPacks.length} 个题库包（同步码会变长，建议大题库使用 JSON 文件导出）
                </span>
              </label>
            )}

            <textarea
              readOnly
              value={generatedCode}
              rows={3}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl border border-[#1E293B] bg-[#0B1120] p-2.5 font-mono text-[11px] text-[#7DD3FC] focus:border-[#38BDF8] focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopyCode}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#38BDF8] text-xs font-bold text-[#0B1120] transition hover:bg-[#7DD3FC] active:scale-[0.98]"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? '已复制同步码' : '一键复制同步码'}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0B1120] text-xs font-semibold text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-[0.98]"
              >
                <Download className="h-4 w-4 text-[#38BDF8]" />
                导出 JSON 备份
              </button>
            </div>
          </section>

          {/* Import Block */}
          <section className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#E2E8F0]">2. 导入并合并进度</h3>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                按每题 updatedAt 时间戳自动合并，仅保留较新掌握状态，不会覆盖更晚的刷题记录。
              </p>
            </div>

            <textarea
              value={importInput}
              onChange={(e) => setImportInput(e.target.value)}
              rows={3}
              placeholder="在此粘贴来自另一台设备的紧凑同步码（XG1Z:...）或 JSON 备份文本..."
              className="w-full rounded-xl border border-[#1E293B] bg-[#0B1120] p-2.5 font-mono text-xs text-[#E2E8F0] placeholder-[#475569] focus:border-[#38BDF8] focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void processImportText(importInput)}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#10B981] text-xs font-bold text-[#0B1120] transition hover:bg-[#34D399] active:scale-[0.98]"
              >
                合并粘贴内容
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0B1120] text-xs font-semibold text-[#E2E8F0] transition hover:border-[#10B981]/50 active:scale-[0.98]"
              >
                <Upload className="h-4 w-4 text-[#10B981]" />
                导入 JSON 文件
              </button>
            </div>
          </section>

          {/* Safe two-step progress reset */}
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#1E293B] bg-[#131C31]/60 px-4 py-3">
            <span className="text-xs text-[#94A3B8]">
              开始新一轮二刷前可清空本机掌握记录（不影响题库）
            </span>
            {!confirmReset ? (
              <button
                type="button"
                disabled={progressCount === 0}
                onClick={() => setConfirmReset(true)}
                className="rounded-lg border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-2.5 py-1 text-xs font-medium text-[#FDA4AF] hover:bg-[#F43F5E]/20 disabled:opacity-40"
              >
                重置本机进度
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                    setStatusMsg({
                      type: 'success',
                      text: '已清空本机刷题进度（可粘贴同步码随时恢复）',
                    });
                  }}
                  className="rounded-lg bg-[#F43F5E] px-2.5 py-1 text-xs font-bold text-white"
                >
                  确认清空
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-[#334155] px-2 py-1 text-xs text-[#94A3B8]"
                >
                  取消
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
