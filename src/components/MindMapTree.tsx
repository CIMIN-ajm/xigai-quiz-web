import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  GitBranch,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { MindMapNode } from '../types/quiz';
import { ClozeText } from './ClozeText';

interface MindMapTreeProps {
  chapterId: string;
  nodes: MindMapNode[];
  keywords: string[];
  clozeEnabled: boolean;
  revealedBlanks: ReadonlySet<string>;
  onToggleBlank: (blankId: string) => void;
}

function collectIds(nodes: MindMapNode[], predicate?: (n: MindMapNode) => boolean): string[] {
  const ids: string[] = [];
  const walk = (list: MindMapNode[]) => {
    for (const n of list) {
      if (!predicate || predicate(n)) {
        ids.push(n.id);
      }
      if (n.children && n.children.length > 0) {
        walk(n.children);
      }
    }
  };
  walk(nodes);
  return ids;
}

function filterTreeWithAncestors(
  nodes: MindMapNode[],
  query: string
): { filtered: MindMapNode[]; expandIds: string[]; matchCount: number } {
  const q = query.trim().toLowerCase();
  if (!q) {
    return { filtered: nodes, expandIds: [], matchCount: 0 };
  }

  const expandSet = new Set<string>();
  let matchCount = 0;

  const walk = (list: MindMapNode[]): MindMapNode[] => {
    const out: MindMapNode[] = [];
    for (const node of list) {
      const selfMatch =
        node.title.toLowerCase().includes(q) ||
        (node.pageRef || '').toLowerCase().includes(q);
      const childMatches = walk(node.children || []);
      if (selfMatch) matchCount += 1;
      if (selfMatch || childMatches.length > 0) {
        if (childMatches.length > 0) {
          expandSet.add(node.id);
        }
        out.push({
          ...node,
          children: childMatches.length > 0 ? childMatches : node.children,
        });
      }
    }
    return out;
  };

  const filtered = walk(nodes);
  return { filtered, expandIds: Array.from(expandSet), matchCount };
}

function highlightText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'ig');
  const parts = text.split(re);
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={idx}
        className="rounded bg-[#F59E0B]/35 px-0.5 font-semibold text-[#FEF3C7]"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const MindMapTree: React.FC<MindMapTreeProps> = ({
  chapterId,
  nodes,
  keywords,
  clozeEnabled,
  revealedBlanks,
  onToggleBlank,
}) => {
  const [query, setQuery] = useState('');
  const [outlineOnly, setOutlineOnly] = useState(false);

  const defaultExpanded = useMemo(
    () => new Set(collectIds(nodes, (n) => n.level <= 2 && n.children.length > 0)),
    [nodes]
  );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(defaultExpanded);

  // Reset state when switching chapter
  useEffect(() => {
    setQuery('');
    setOutlineOnly(false);
    setExpandedIds(new Set(collectIds(nodes, (n) => n.level <= 2 && n.children.length > 0)));
  }, [chapterId, nodes]);

  const totalNodeCount = useMemo(() => collectIds(nodes).length, [nodes]);
  const updateCount = useMemo(
    () => collectIds(nodes, (n) => Boolean(n.isTheoryUpdate)).length,
    [nodes]
  );

  const { filtered, expandIds, matchCount } = useMemo(
    () => filterTreeWithAncestors(nodes, query),
    [nodes, query]
  );

  // When searching, auto-expand matching ancestor paths
  const activeExpanded = useMemo(() => {
    if (!query.trim()) return expandedIds;
    const merged = new Set(expandedIds);
    for (const id of expandIds) merged.add(id);
    return merged;
  }, [expandedIds, expandIds, query]);

  const toggleNode = useCallback((id: string) => {
    setOutlineOnly(false);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleOutlineOnly = useCallback(() => {
    setOutlineOnly(true);
    // Show level 1 & 2 only (expand level 1 so level 2 titles are visible, collapse level 2+)
    setExpandedIds(new Set(collectIds(nodes, (n) => n.level === 1 && n.children.length > 0)));
  }, [nodes]);

  const handleExpandAll = useCallback(() => {
    setOutlineOnly(false);
    setExpandedIds(new Set(collectIds(nodes, (n) => n.children.length > 0)));
  }, [nodes]);

  const handleCollapseAll = useCallback(() => {
    setOutlineOnly(false);
    setExpandedIds(new Set());
  }, []);

  const renderNode = (node: MindMapNode): React.ReactNode => {
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = activeExpanded.has(node.id);
    const isL1 = node.level === 1;
    const isL2 = node.level === 2;

    const theoryBorder = node.isTheoryUpdate
      ? 'border-l-2 border-l-[#F59E0B] bg-[#F59E0B]/8'
      : '';

    const titleNode = clozeEnabled && !query.trim() ? (
      <ClozeText
        text={node.title}
        keywords={keywords}
        scopePrefix={`mm-${node.id}`}
        clozeEnabled={clozeEnabled}
        revealedBlanks={revealedBlanks}
        onToggleBlank={onToggleBlank}
        className="inline"
      />
    ) : (
      highlightText(node.title, query)
    );

    if (isL1) {
      return (
        <div
          key={node.id}
          className={`overflow-hidden rounded-2xl border border-[#1E293B] bg-[#131C31] shadow-card ${theoryBorder}`}
        >
          <button
            type="button"
            onClick={() => hasChildren && toggleNode(node.id)}
            className="flex w-full items-start justify-between gap-2 bg-[#18233C]/85 px-3.5 py-3 text-left transition hover:bg-[#1E2B48]"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <span className="mt-0.5 shrink-0 text-[#38BDF8]">
                {hasChildren ? (
                  isExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )
                ) : (
                  <span className="mt-1.5 block h-2 w-2 rounded-full bg-[#38BDF8]" />
                )}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-sm font-bold leading-snug text-[#E2E8F0]">
                  {titleNode}
                </div>
                {(node.pageRef || node.isTheoryUpdate || node.isOfficial) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {node.pageRef && (
                      <span className="rounded bg-[#38BDF8]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#7DD3FC]">
                        {node.pageRef}
                      </span>
                    )}
                    {node.isTheoryUpdate && (
                      <span className="rounded border border-[#F59E0B]/45 bg-[#F59E0B]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                        理论更新
                      </span>
                    )}
                    {node.isOfficial && (
                      <span className="rounded border border-[#10B981]/40 bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#6EE7B7]">
                        26级官方
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
            {hasChildren && (
              <span className="shrink-0 rounded-md bg-[#0B1120] px-1.5 py-0.5 text-[10px] font-medium text-[#94A3B8]">
                {node.children.length}
              </span>
            )}
          </button>

          {hasChildren && isExpanded && (
            <div className="space-y-1.5 px-3 py-2.5 sm:px-4">
              {node.children.map((child) => renderNode(child))}
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        key={node.id}
        className={`relative border-l border-slate-700/70 pl-2.5 sm:pl-3 ${theoryBorder} ${
          node.isTheoryUpdate ? 'rounded-r-lg py-1 pr-1.5' : ''
        }`}
      >
        <div className="flex items-start gap-1.5 py-1">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => toggleNode(node.id)}
              className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[#38BDF8] transition hover:bg-[#1E293B]"
              aria-label={isExpanded ? '折叠节点' : '展开节点'}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          ) : (
            <span
              className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                isL2 ? 'bg-[#38BDF8]' : 'bg-[#64748B]'
              }`}
            />
          )}

          <div
            className="min-w-0 flex-1"
            onClick={() => hasChildren && toggleNode(node.id)}
          >
            <div
              className={`leading-relaxed break-words ${
                isL2
                  ? 'text-[13px] font-semibold text-[#E2E8F0] sm:text-sm cursor-pointer'
                  : 'text-xs text-[#CBD5E1] sm:text-[13px]'
              }`}
            >
              {titleNode}
            </div>
            {(node.pageRef || node.isTheoryUpdate || node.isOfficial || (hasChildren && !isExpanded)) && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {node.pageRef && (
                  <span className="rounded bg-[#38BDF8]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#7DD3FC]">
                    {node.pageRef}
                  </span>
                )}
                {node.isTheoryUpdate && (
                  <span className="rounded border border-[#F59E0B]/45 bg-[#F59E0B]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                    理论更新
                  </span>
                )}
                {node.isOfficial && (
                  <span className="rounded border border-[#10B981]/40 bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#6EE7B7]">
                    26级官方
                  </span>
                )}
                {hasChildren && !isExpanded && (
                  <span className="rounded bg-[#0B1120] px-1.5 py-0.5 text-[10px] text-[#64748B]">
                    含 {collectIds(node.children).length} 条要点
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-1">
            {node.children.map((child) => renderNode(child))}
          </div>
        )}
      </div>
    );
  };

  if (!nodes || nodes.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131C31]/40 p-6 text-center">
        <GitBranch className="mx-auto h-7 w-7 text-[#64748B]" />
        <p className="mt-2 text-sm text-[#94A3B8]">本章暂未加载思维导图树数据</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Control Bar */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleOutlineOnly}
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition active:scale-95 ${
                outlineOnly
                  ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                  : 'border-[#1E293B] bg-[#0B1120] text-[#CBD5E1] hover:border-[#38BDF8]/50'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" />
              只看大纲（1-2级）
            </button>
            <button
              type="button"
              onClick={handleExpandAll}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#1E293B] bg-[#0B1120] px-2.5 text-xs font-medium text-[#CBD5E1] transition hover:border-[#38BDF8]/50"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" />
              全部展开
            </button>
            <button
              type="button"
              onClick={handleCollapseAll}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#1E293B] bg-[#0B1120] px-2.5 text-xs font-medium text-[#94A3B8] transition hover:text-[#E2E8F0]"
            >
              <ChevronsDownUp className="h-3.5 w-3.5" />
              全部折叠
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
            <span>共 {totalNodeCount} 节点</span>
            {updateCount > 0 && (
              <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[#FCD34D]">
                含 {updateCount} 理论更新
              </span>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索思维导图节点（自动展开并高亮匹配路径）"
            className="h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B1120] pl-8 pr-8 text-xs text-[#E2E8F0] placeholder-[#64748B] focus:border-[#38BDF8] focus:outline-none sm:text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-white"
              aria-label="清空搜索"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {query.trim() && (
          <div className="text-[11px] text-[#7DD3FC]">
            已匹配 {matchCount} 个节点（已自动展开祖先路径）
          </div>
        )}
      </div>

      {/* Tree Body */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131C31]/40 p-6 text-center text-xs text-[#94A3B8]">
          未在思维导图中找到匹配「{query}」的节点。
        </div>
      ) : (
        <div className="space-y-3">{filtered.map((root) => renderNode(root))}</div>
      )}
    </div>
  );
};
