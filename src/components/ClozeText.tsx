import React, { useMemo } from 'react';
import { buildClozeSegments } from '../utils/cloze';

interface ClozeTextProps {
  text: string;
  keywords: string[];
  scopePrefix: string;
  clozeEnabled: boolean;
  revealedBlanks: ReadonlySet<string>;
  onToggleBlank: (blankId: string) => void;
  className?: string;
}

export const ClozeText: React.FC<ClozeTextProps> = ({
  text,
  keywords,
  scopePrefix,
  clozeEnabled,
  revealedBlanks,
  onToggleBlank,
  className = '',
}) => {
  const lines = useMemo(() => text.split('\n'), [text]);

  return (
    <div className={`space-y-2 ${className}`}>
      {lines.map((line, lineIdx) => {
        if (!line.trim()) {
          return <div key={`${scopePrefix}-empty-${lineIdx}`} className="h-1" />;
        }
        const segments = buildClozeSegments(line, keywords, `${scopePrefix}-l${lineIdx}`);
        return (
          <p key={`${scopePrefix}-line-${lineIdx}`} className="leading-relaxed">
            {segments.map((seg, segIdx) => {
              if (seg.type === 'text' || !seg.blankId) {
                return <React.Fragment key={segIdx}>{seg.value}</React.Fragment>;
              }

              if (!clozeEnabled) {
                return (
                  <span
                    key={seg.blankId}
                    className="rounded bg-[#F59E0B]/15 px-1 py-0.5 font-medium text-[#FCD34D]"
                  >
                    {seg.value}
                  </span>
                );
              }

              const isRevealed = revealedBlanks.has(seg.blankId);
              return (
                <button
                  key={seg.blankId}
                  type="button"
                  onClick={() => onToggleBlank(seg.blankId!)}
                  aria-label={isRevealed ? `重新遮住：${seg.value}` : '点击翻开挖空词'}
                  className={`mx-0.5 inline-flex items-center rounded-md border px-1.5 py-0.5 text-left align-baseline text-[0.95em] font-semibold transition active:scale-[0.97] ${
                    isRevealed
                      ? 'border-[#F59E0B]/60 bg-[#F59E0B]/20 text-[#FCD34D]'
                      : 'border-[#38BDF8]/40 bg-[#0B1120] text-transparent hover:border-[#38BDF8] select-none'
                  }`}
                >
                  <span className={isRevealed ? '' : 'opacity-0'}>{seg.value}</span>
                </button>
              );
            })}
          </p>
        );
      })}
    </div>
  );
};
