import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Headphones,
  Loader2,
  Moon,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Timer,
  Volume2,
} from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import type { Question, QuestionProgress } from '../types/quiz';
import {
  buildEarDrillItems,
  formatBytesMB,
  formatDuration,
} from '../utils/ttsEngine';

type AudioTab = 'a-plus-core' | 'official-mnemonics' | 'traps-busters' | 'ear-drill';

interface AudioPlayerViewProps {
  questions: Question[];
  progress: Record<string, QuestionProgress>;
  onBackHome: () => void;
  onToast: (msg: string) => void;
}

const TAB_LABELS: { id: AudioTab; label: string }[] = [
  { id: 'a-plus-core', label: 'A+必背' },
  { id: 'official-mnemonics', label: '新增&口诀' },
  { id: 'traps-busters', label: '防坑排雷' },
  { id: 'ear-drill', label: '错题耳磨' },
];

export const AudioPlayerView: React.FC<AudioPlayerViewProps> = ({
  questions,
  progress,
  onBackHome,
  onToast,
}) => {
  const audio = useAudioPlayer();
  const [activeTab, setActiveTab] = useState<AudioTab>(() => {
    if (audio.engine === 'tts' && !audio.quickSpeakingId) return 'ear-drill';
    const plId = audio.currentTrack?.playlistId;
    if (
      plId === 'a-plus-core' ||
      plId === 'official-mnemonics' ||
      plId === 'traps-busters'
    ) {
      return plId;
    }
    return 'a-plus-core';
  });
  const [scriptExpanded, setScriptExpanded] = useState(false);
  const [includeFuzzy, setIncludeFuzzy] = useState(false);
  const [useAPlusFallback, setUseAPlusFallback] = useState(false);
  const [dimSaverOpen, setDimSaverOpen] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  // Sync tab when playing MP3 track directly from ChapterReviewView
  useEffect(() => {
    if (audio.engine === 'mp3' && audio.currentTrack) {
      const pid = audio.currentTrack.playlistId;
      if (
        pid === 'a-plus-core' ||
        pid === 'official-mnemonics' ||
        pid === 'traps-busters'
      ) {
        setActiveTab(pid);
      }
    }
  }, [audio.engine, audio.currentTrack?.id]);

  // WakeLock management for ultra-dark anti-mistouch screen saver
  useEffect(() => {
    if (!dimSaverOpen) {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      return;
    }
    let cancelled = false;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (cancelled) {
            void sentinel.release().catch(() => {});
          } else {
            wakeLockRef.current = sentinel;
          }
        })
        .catch(() => {
          // silently degrade if WakeLock unsupported/denied
        });
    }
    return () => {
      cancelled = true;
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [dimSaverOpen]);

  const playlistTracks = useMemo(() => {
    if (!audio.manifest || activeTab === 'ear-drill') return [];
    return audio.manifest.tracks.filter((t) => t.playlistId === activeTab);
  }, [audio.manifest, activeTab]);

  const playlistSummary = useMemo(() => {
    const totalSec = playlistTracks.reduce((acc, t) => acc + (t.durationSec || 0), 0);
    const totalBytes = playlistTracks.reduce((acc, t) => acc + (t.sizeBytes || 0), 0);
    const cachedCount = playlistTracks.filter((t) => audio.cachedFiles.has(t.file)).length;
    return { totalSec, totalBytes, cachedCount };
  }, [playlistTracks, audio.cachedFiles]);

  const wrongDrillItems = useMemo(
    () => buildEarDrillItems(questions, progress, includeFuzzy, false),
    [questions, progress, includeFuzzy]
  );

  const aPlusFallbackItems = useMemo(
    () => buildEarDrillItems(questions, progress, false, true),
    [questions, progress]
  );

  const effectiveDrillItems =
    wrongDrillItems.length > 0 && !useAPlusFallback
      ? wrongDrillItems
      : useAPlusFallback
        ? aPlusFallbackItems
        : [];

  const handleCacheCurrentPlaylist = async () => {
    if (activeTab === 'ear-drill') return;
    if (audio.cacheProgress) return;
    const res = await audio.cachePlaylistOffline(activeTab);
    if (res.fail === 0 && res.ok > 0) {
      onToast(`已离线缓存本播单 ${res.ok} 集，断网可锁屏连播`);
    } else if (res.ok > 0) {
      onToast(`已缓存 ${res.ok} 集，失败 ${res.fail} 集（请检查网络）`);
    } else {
      onToast('离线缓存失败，请确认当前网络与音频文件可访问');
    }
  };

  const sleepLabel = useMemo(() => {
    if (audio.sleepTimer === 'off') return '定时关';
    if (audio.sleepTimer === 'track') return '播完本集';
    if (audio.sleepRemainingSec !== null) {
      return formatDuration(audio.sleepRemainingSec);
    }
    return `${audio.sleepTimer}分`;
  }, [audio.sleepTimer, audio.sleepRemainingSec]);

  const isCachingThisTab =
    audio.cacheProgress !== null && audio.cacheProgress.playlistId === activeTab;

  const progressPct =
    audio.engine === 'mp3' && audio.duration > 0
      ? Math.min(100, (audio.currentTime / audio.duration) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#E2E8F0] pb-12">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md safe-top">
        <div className="mx-auto max-w-4xl px-3 py-2.5 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131C31] text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-95"
                aria-label="返回首页"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Headphones className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                  <h1 className="truncate text-sm font-bold sm:text-base">
                    随身听背 · 双引擎播客
                  </h1>
                </div>
                <p className="truncate text-[11px] text-[#94A3B8]">
                  晓晓高拟真 MP3 锁屏连播 + 离线错题耳磨 TTS
                </p>
              </div>
            </div>

            {activeTab === 'ear-drill' && (
              <button
                type="button"
                onClick={() => setDimSaverOpen(true)}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-[#334155] bg-[#131C31] px-2.5 text-xs font-medium text-[#CBD5E1] transition hover:border-[#38BDF8]"
              >
                <Moon className="h-3.5 w-3.5 text-[#FCD34D]" />
                <span>极暗屏保</span>
              </button>
            )}
          </div>

          {/* 4 Playlist Tabs */}
          <nav
            aria-label="播单切换"
            className="mt-2.5 grid grid-cols-4 gap-1 rounded-2xl border border-[#1E293B] bg-[#131C31] p-1"
          >
            {TAB_LABELS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex h-9 items-center justify-center rounded-xl px-1 text-[11px] font-bold transition sm:text-xs ${
                  activeTab === tab.id
                    ? 'bg-[#38BDF8] text-[#0B1120] shadow-sm'
                    : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                <span className="truncate">{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-3.5 pt-4 sm:px-4">
        {/* Blind-Op Main Player Card */}
        <section className="rounded-3xl border border-[#1E293B] bg-gradient-to-br from-[#131C31] via-[#15223B] to-[#131C31] p-4 shadow-card sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#7DD3FC]">
                  {audio.engine === 'tts' ? '实时 TTS 引擎' : '晓晓 MP3 播客'}
                </span>
                {audio.loopSingle && (
                  <span className="rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                    单集死磕中
                  </span>
                )}
                {audio.sleepTimer !== 'off' && (
                  <span className="rounded-md border border-[#10B981]/40 bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                    定时 {sleepLabel}
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-base font-bold leading-snug text-[#E2E8F0] sm:text-lg">
                {audio.activeTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">{audio.activeSubtitle}</p>
            </div>
          </div>

          {/* Self-test 4-second countdown banner (visible during TTS silent pause) */}
          {audio.selfTestCountdown !== null && (
            <div className="mt-3 flex items-center justify-center gap-3 rounded-2xl border border-[#F59E0B]/50 bg-[#F59E0B]/15 py-3 text-[#FCD34D]">
              <span className="text-xs font-semibold">思考默背</span>
              <span className="text-3xl font-black tabular-nums leading-none">
                {audio.selfTestCountdown}
              </span>
              <span className="text-xs font-semibold">秒后播报答案</span>
            </div>
          )}

          {/* MP3 Progress Bar */}
          {audio.engine === 'mp3' && (
            <div className="mt-4 space-y-1.5">
              <input
                type="range"
                min={0}
                max={Math.max(1, audio.duration)}
                step={1}
                value={Math.min(audio.currentTime, Math.max(1, audio.duration))}
                onChange={(e) => audio.seekTo(Number(e.target.value))}
                aria-label="播放进度"
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#0B1120] accent-[#38BDF8]"
                style={{
                  background: `linear-gradient(to right, #38BDF8 ${progressPct}%, #0B1120 ${progressPct}%)`,
                }}
              />
              <div className="flex items-center justify-between text-[11px] tabular-nums text-[#94A3B8]">
                <span>{formatDuration(audio.currentTime)}</span>
                <span>{formatDuration(audio.duration)}</span>
              </div>
            </div>
          )}

          {/* Oversized Blind-Op Controls (>= 64px play button) */}
          <div className="mt-5 flex items-center justify-center gap-3 sm:gap-5">
            <button
              type="button"
              disabled={audio.engine !== 'mp3'}
              onClick={() => audio.seekRelative(-10)}
              aria-label="后退10秒"
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#1E293B] bg-[#0B1120] text-[#CBD5E1] transition hover:border-[#38BDF8]/50 active:scale-95 disabled:opacity-30"
            >
              <RotateCcw className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={audio.playPrev}
              aria-label="上一集"
              className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#1E293B] bg-[#0B1120] text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-95"
            >
              <SkipBack className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={audio.togglePlayPause}
              aria-label={audio.isPlaying ? '暂停播放' : '开始播放'}
              className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#38BDF8] text-[#0B1120] shadow-lg shadow-[#38BDF8]/25 transition hover:bg-[#7DD3FC] active:scale-95"
            >
              {audio.isPlaying ? (
                <Pause className="h-8 w-8 fill-current" />
              ) : (
                <Play className="h-8 w-8 translate-x-0.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={audio.playNext}
              aria-label="下一集"
              className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#1E293B] bg-[#0B1120] text-[#E2E8F0] transition hover:border-[#38BDF8]/50 active:scale-95"
            >
              <SkipForward className="h-5 w-5" />
            </button>

            <button
              type="button"
              disabled={audio.engine !== 'mp3'}
              onClick={() => audio.seekRelative(10)}
              aria-label="前进10秒"
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#1E293B] bg-[#0B1120] text-[#CBD5E1] transition hover:border-[#38BDF8]/50 active:scale-95 disabled:opacity-30"
            >
              <RotateCw className="h-5 w-5" />
            </button>
          </div>

          {/* Secondary Utility Row: Loop, Rate, Sleep Timer */}
          <div className="mt-5 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={audio.toggleLoopSingle}
              className={`flex h-10 items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition active:scale-95 ${
                audio.loopSingle
                  ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FCD34D]'
                  : 'border-[#1E293B] bg-[#0B1120] text-[#94A3B8] hover:text-[#E2E8F0]'
              }`}
            >
              <Repeat1 className="h-4 w-4" />
              <span>{audio.loopSingle ? '单集循环' : '列表连播'}</span>
            </button>

            <button
              type="button"
              onClick={audio.cycleRate}
              className="flex h-10 items-center justify-center gap-1 rounded-xl border border-[#1E293B] bg-[#0B1120] text-xs font-semibold text-[#7DD3FC] transition hover:border-[#38BDF8]/50 active:scale-95"
            >
              <span>倍速</span>
              <span className="tabular-nums">{audio.rate.toFixed(audio.rate % 1 === 0 ? 1 : 2)}x</span>
            </button>

            <button
              type="button"
              onClick={audio.cycleSleepTimer}
              className={`flex h-10 items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition active:scale-95 ${
                audio.sleepTimer !== 'off'
                  ? 'border-[#10B981] bg-[#10B981]/20 text-[#6EE7B7]'
                  : 'border-[#1E293B] bg-[#0B1120] text-[#94A3B8] hover:text-[#E2E8F0]'
              }`}
            >
              <Timer className="h-4 w-4" />
              <span className="tabular-nums">{sleepLabel}</span>
            </button>
          </div>
        </section>

        {/* Collapsible Script / Transcript Card */}
        <section className="rounded-2xl border border-[#1E293B] bg-[#131C31]">
          <button
            type="button"
            onClick={() => setScriptExpanded((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-[#E2E8F0]"
          >
            <span className="inline-flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-[#38BDF8]" />
              当前播报文稿（点击{scriptExpanded ? '收起' : '展开对照'}）
            </span>
            {scriptExpanded ? (
              <ChevronUp className="h-4 w-4 text-[#94A3B8]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#94A3B8]" />
            )}
          </button>
          {scriptExpanded && (
            <div className="max-h-72 overflow-y-auto border-t border-[#1E293B] px-4 py-3 text-sm leading-relaxed text-[#CBD5E1] whitespace-pre-line">
              {audio.activeScriptText || '当前暂无可展开的文稿内容，请选择任意一集或错题开播。'}
            </div>
          )}
        </section>

        {/* Tab Body: MP3 Playlist vs TTS Ear-Drill */}
        {activeTab !== 'ear-drill' ? (
          <section className="space-y-3">
            {audio.manifestLoading ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#131C31] py-8 text-xs text-[#94A3B8]">
                <Loader2 className="h-4 w-4 animate-spin text-[#38BDF8]" />
                正在加载播客清单…
              </div>
            ) : audio.manifestError ? (
              <div className="rounded-2xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 p-4 text-xs text-[#FDA4AF]">
                {audio.manifestError}
              </div>
            ) : (
              <>
                {/* Wi-Fi One-Click Offline Cache Banner */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#10B981]/35 bg-[#131C31] px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#E2E8F0]">
                      共 {playlistTracks.length} 集 · {formatDuration(playlistSummary.totalSec)} ·{' '}
                      {formatBytesMB(playlistSummary.totalBytes)}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                      {isCachingThisTab && audio.cacheProgress
                        ? `正在缓存 ${audio.cacheProgress.done} / ${audio.cacheProgress.total} 集…`
                        : `已离线缓存 ${playlistSummary.cachedCount} / ${playlistTracks.length} 集`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isCachingThisTab || playlistTracks.length === 0}
                    onClick={handleCacheCurrentPlaylist}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition active:scale-95 disabled:opacity-60 ${
                      playlistSummary.cachedCount === playlistTracks.length &&
                      playlistTracks.length > 0
                        ? 'border border-[#10B981]/50 bg-[#10B981]/20 text-[#6EE7B7]'
                        : 'bg-[#10B981] text-[#0B1120] hover:bg-[#34D399]'
                    }`}
                  >
                    {isCachingThisTab ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : playlistSummary.cachedCount === playlistTracks.length &&
                      playlistTracks.length > 0 ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {playlistSummary.cachedCount === playlistTracks.length &&
                      playlistTracks.length > 0
                        ? '本播单已离线'
                        : '一键离线缓存本播单'}
                    </span>
                  </button>
                </div>

                {/* Track List */}
                <div className="space-y-2">
                  {playlistTracks.map((track, idx) => {
                    const isCurrent =
                      audio.engine === 'mp3' && audio.currentTrack?.id === track.id;
                    const isCached = audio.cachedFiles.has(track.file);
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => audio.playTrack(track.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition active:scale-[0.99] ${
                          isCurrent
                            ? 'border-[#38BDF8] bg-[#152542]'
                            : 'border-[#1E293B] bg-[#131C31] hover:border-[#38BDF8]/40'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold tabular-nums ${
                              isCurrent
                                ? 'bg-[#38BDF8] text-[#0B1120]'
                                : 'bg-[#0B1120] text-[#94A3B8]'
                            }`}
                          >
                            {isCurrent && audio.isPlaying ? (
                              <Volume2 className="h-4 w-4" />
                            ) : (
                              String(idx + 1).padStart(2, '0')
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`truncate text-sm font-semibold ${
                                  isCurrent ? 'text-[#7DD3FC]' : 'text-[#E2E8F0]'
                                }`}
                              >
                                {track.title}
                              </span>
                              {isCached && (
                                <span className="shrink-0 rounded-md border border-[#10B981]/40 bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#6EE7B7]">
                                  ✓ 已离线
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                              {track.subtitle} · {formatDuration(track.durationSec)} ·{' '}
                              {formatBytesMB(track.sizeBytes)}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-[#38BDF8]">
                          {isCurrent && audio.isPlaying ? '播放中' : '播放'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        ) : (
          /* Tab 4: Ear-Drill TTS Mode */
          <section className="space-y-3">
            {!audio.ttsSupported && (
              <div className="rounded-2xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 p-4 text-xs text-[#FDA4AF]">
                当前浏览器不支持 Web Speech API 语音朗读，建议使用 Safari / Chrome 打开，或切换至上方 MP3 播单。
              </div>
            )}

            {/* Rhythm & Filter Controls */}
            <div className="rounded-2xl border border-[#1E293B] bg-[#131C31] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#E2E8F0]">错题耳磨台（离线 TTS）</h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    自动分句防中断 · 读出你标记为「不会」的题目
                  </p>
                </div>
                <span className="rounded-full border border-[#F43F5E]/40 bg-[#F43F5E]/15 px-2.5 py-1 text-xs font-bold text-[#FDA4AF]">
                  {effectiveDrillItems.length} 题待磨
                </span>
              </div>

              {/* Rhythm Switch */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => audio.setTtsRhythm('continuous')}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    audio.ttsRhythm === 'continuous'
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#7DD3FC]'
                      : 'border-[#1E293B] bg-[#0B1120] text-[#94A3B8]'
                  }`}
                >
                  <div className="text-xs font-bold">连播磨耳朵</div>
                  <div className="mt-0.5 text-[10px] opacity-80">题干 → 0.8s → 答案 → 防坑</div>
                </button>
                <button
                  type="button"
                  onClick={() => audio.setTtsRhythm('selftest')}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    audio.ttsRhythm === 'selftest'
                      ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#FCD34D]'
                      : 'border-[#1E293B] bg-[#0B1120] text-[#94A3B8]'
                  }`}
                >
                  <div className="text-xs font-bold">间隔自测（4s留白）</div>
                  <div className="mt-0.5 text-[10px] opacity-80">题干 → 默背4秒 → 播报答案</div>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={includeFuzzy}
                    onChange={(e) => {
                      setIncludeFuzzy(e.target.checked);
                      setUseAPlusFallback(false);
                    }}
                    className="h-4 w-4 rounded border-[#334155] bg-[#0B1120] accent-[#F59E0B]"
                  />
                  同时包含「模糊」题
                </label>

                <button
                  type="button"
                  disabled={!audio.ttsSupported || effectiveDrillItems.length === 0}
                  onClick={() => audio.playEarDrill(effectiveDrillItems, 0)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#38BDF8] px-3.5 text-xs font-bold text-[#0B1120] transition hover:bg-[#7DD3FC] active:scale-95 disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>从第 1 题开磨</span>
                </button>
              </div>
            </div>

            {/* Empty Wrong Book Friendly Fallback */}
            {wrongDrillItems.length === 0 && !useAPlusFallback ? (
              <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131C31]/60 p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-[#E2E8F0]">
                  太棒了！当前暂无「不会」错题
                </p>
                <p className="text-xs text-[#94A3B8]">
                  你可以勾选上方「同时包含模糊题」，或一键改听全库 A+ 简答/论述高频题。
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setUseAPlusFallback(true);
                    if (aPlusFallbackItems.length > 0 && audio.ttsSupported) {
                      audio.playEarDrill(aPlusFallbackItems, 0);
                    }
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#F59E0B]/50 bg-[#F59E0B]/15 px-4 text-xs font-bold text-[#FCD34D] hover:bg-[#F59E0B]/25"
                >
                  一键改听全库 A+ 简答/论述（{aPlusFallbackItems.length} 题）
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {useAPlusFallback && (
                  <div className="flex items-center justify-between rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FCD34D]">
                    <span>当前播放：全库 A+ 简答/论述替代模式</span>
                    <button
                      type="button"
                      onClick={() => setUseAPlusFallback(false)}
                      className="underline"
                    >
                      切回错题本
                    </button>
                  </div>
                )}
                {effectiveDrillItems.map((item, idx) => {
                  const isCurrent =
                    audio.engine === 'tts' &&
                    !audio.quickSpeakingId &&
                    audio.earDrillItems[audio.earDrillIndex]?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => audio.playEarDrill(effectiveDrillItems, idx)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition active:scale-[0.99] ${
                        isCurrent
                          ? 'border-[#F59E0B] bg-[#221F31]'
                          : 'border-[#1E293B] bg-[#131C31] hover:border-[#38BDF8]/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-[#E2E8F0]">
                          {idx + 1}. {item.title}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                          {item.subtitle}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[#FCD34D]">
                        {isCurrent && audio.isPlaying ? '朗读中' : '开磨'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Ultra-Dark Anti-Mistouch Screen Saver Overlay (for TTS walking mode) */}
      {dimSaverOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-black p-8 text-[#64748B] select-none"
          onDoubleClick={() => setDimSaverOpen(false)}
        >
          <div className="text-center">
            <Moon className="mx-auto h-6 w-6 text-[#475569]" />
            <p className="mt-2 text-xs">极暗防误触屏保 · 防息屏中断 TTS</p>
            <p className="mt-1 text-sm font-medium text-[#94A3B8]">{audio.activeTitle}</p>
            {audio.selfTestCountdown !== null && (
              <p className="mt-4 text-5xl font-black tabular-nums text-[#F59E0B]/70">
                {audio.selfTestCountdown}
              </p>
            )}
          </div>

          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={audio.togglePlayPause}
              className="flex h-20 w-20 items-center justify-center rounded-full border border-[#334155] bg-[#0B1120] text-[#94A3B8] active:scale-95"
              aria-label={audio.isPlaying ? '暂停' : '继续'}
            >
              {audio.isPlaying ? (
                <Pause className="h-9 w-9" />
              ) : (
                <Play className="h-9 w-9 translate-x-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={audio.playNext}
              className="flex h-20 w-20 items-center justify-center rounded-full border border-[#334155] bg-[#0B1120] text-[#94A3B8] active:scale-95"
              aria-label="下一题"
            >
              <SkipForward className="h-9 w-9" />
            </button>
          </div>

          <div className="text-center text-xs text-[#475569]">
            <p>双击屏幕任意空白处解锁退出</p>
          </div>
        </div>
      )}
    </div>
  );
};
