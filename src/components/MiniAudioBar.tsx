import React from 'react';
import { Headphones, Pause, Play, SkipForward, X } from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';

interface MiniAudioBarProps {
  onOpenPlayer: () => void;
  bottomOffsetClass?: string;
}

export const MiniAudioBar: React.FC<MiniAudioBarProps> = ({
  onOpenPlayer,
  bottomOffsetClass = 'bottom-3',
}) => {
  const audio = useAudioPlayer();

  if (!audio.hasActiveMedia) return null;

  return (
    <div
      className={`fixed inset-x-0 z-40 px-3 sm:px-4 pointer-events-none ${bottomOffsetClass}`}
      role="region"
      aria-label="随身听背迷你播放条"
    >
      <div className="pointer-events-auto mx-auto flex max-w-2xl items-center gap-2 rounded-2xl border border-[#38BDF8]/40 bg-[#131C31]/95 px-3 py-2 shadow-2xl backdrop-blur-md">
        <button
          type="button"
          onClick={onOpenPlayer}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              audio.isPlaying
                ? 'border-[#38BDF8]/60 bg-[#38BDF8]/20 text-[#38BDF8]'
                : 'border-[#334155] bg-[#0B1120] text-[#94A3B8]'
            }`}
          >
            <Headphones className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-bold text-[#E2E8F0]">
                {audio.activeTitle}
              </span>
              <span className="shrink-0 rounded bg-[#0B1120] px-1 py-0.5 text-[9px] font-semibold text-[#7DD3FC]">
                {audio.engine === 'tts' ? 'TTS' : 'MP3'}
              </span>
            </div>
            <p className="truncate text-[10px] text-[#94A3B8]">
              {audio.selfTestCountdown !== null
                ? `默背倒计时 ${audio.selfTestCountdown}s…`
                : audio.activeSubtitle}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              audio.togglePlayPause();
            }}
            aria-label={audio.isPlaying ? '暂停播放' : '继续播放'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#38BDF8] text-[#0B1120] transition active:scale-95"
          >
            {audio.isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px] fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              audio.playNext();
            }}
            aria-label="下一集"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B1120] text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-95"
          >
            <SkipForward className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              audio.stopAll();
            }}
            aria-label="关闭播放器"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-[#64748B] transition hover:text-[#F43F5E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
