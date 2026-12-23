import React, { useMemo, useState } from 'react';
import { Search, Table2, X } from 'lucide-react';
import type { ConfusionCard } from '../types/quiz';

export interface EnrichedConfusionCard extends ConfusionCard {
  packTitle: string;
  chapterId: string;
}

interface ConfusionDrawerProps {
  open: boolean;
  cards: EnrichedConfusionCard[];
  onClose: () => void;
}

export const ConfusionDrawer: React.FC<ConfusionDrawerProps> = ({
  open,
  cards,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('全部');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of cards) {
      for (const t of c.tags || []) {
        set.add(t);
      }
    }
    return ['全部', ...Array.from(set)];
  }, [cards]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((card) => {
      if (selectedTag !== '全部' && !(card.tags || []).includes(selectedTag)) {
        return false;
      }
      if (!q) return true;
      const inTitle = card.title.toLowerCase().includes(q);
      const inTags = (card.tags || []).some((t) => t.toLowerCase().includes(q));
      const inHeaders = card.headers.some((h) => h.toLowerCase().includes(q));
      const inRows = card.rows.some((r) =>
        r.some((cell) => cell.toLowerCase().includes(q))
      );
      return inTitle || inTags || inHeaders || inRows;
    });
  }, [cards, query, selectedTag]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/65 backdrop-blur-xs md:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label="易混对照抽屉"
    >
      {/* Backdrop click to close */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Drawer Panel: Mobile bottom sheet, Tablet/Desktop right drawer */}
      <div className="relative z-10 flex h-[86vh] w-full flex-col rounded-t-3xl border-t border-[#1E293B] bg-[#0B1120] shadow-2xl md:h-full md:w-[540px] md:max-w-[90vw] md:rounded-none md:border-l md:border-t-0">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E293B] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Table2 className="h-5 w-5 text-[#F59E0B]" />
            <div>
              <h2 className="text-base font-bold text-[#E2E8F0]">
                易混定语与固定搭配对照
              </h2>
              <p className="text-xs text-[#94A3B8]">
                共 {filtered.length} / {cards.length} 张对照卡 · 随时核对不打断刷题
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#94A3B8] hover:text-white"
            aria-label="关闭易混对照"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Tag Filters */}
        <div className="space-y-2.5 border-b border-[#1E293B] px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索关键词（如：六个坚持、四个自信、基本方略）"
              className="h-10 w-full rounded-xl border border-[#1E293B] bg-[#131C31] pl-9 pr-8 text-sm text-[#E2E8F0] placeholder-[#64748B] focus:border-[#38BDF8] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  selectedTag === tag
                    ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                    : 'border-[#1E293B] bg-[#131C31] text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Cards List */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 safe-bottom">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#1E293B] p-8 text-center text-sm text-[#94A3B8]">
              未匹配到相关易混对照卡，请尝试更换搜索词或标签。
            </div>
          ) : (
            filtered.map((card) => (
              <section
                key={card.id}
                className="overflow-hidden rounded-2xl border border-[#1E293B] bg-[#131C31] shadow-card"
              >
                <div className="border-b border-[#1E293B] bg-[#18233C]/70 px-3.5 py-2.5">
                  <h3 className="text-sm font-bold text-[#E2E8F0]">{card.title}</h3>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {card.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-[#0B1120] px-1.5 py-0.5 text-[10px] text-[#94A3B8]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#1E293B] bg-[#0B1120]/70 text-[#38BDF8]">
                        {card.headers.map((h, i) => (
                          <th key={i} className="px-3 py-2 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]">
                      {card.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="align-top hover:bg-[#18233C]/40">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-3 py-2.5 leading-relaxed ${
                                cIdx === 0
                                  ? 'font-semibold text-[#FCD34D] whitespace-nowrap'
                                  : cIdx === row.length - 1
                                    ? 'text-[#FDA4AF]'
                                    : 'text-[#E2E8F0]'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
