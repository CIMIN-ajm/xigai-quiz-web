import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AudioEngineKind,
  EarDrillItem,
  PodcastManifest,
  PodcastTrack,
  SleepTimerMode,
  TtsRhythmMode,
} from '../types/quiz';
import { isTtsSupported, pickZhVoice, splitSentences } from '../utils/ttsEngine';

export const PODCAST_CACHE_NAME = 'xigai-podcast-audio-v1';
const PREF_KEY = 'xigai_audio_prefs_v1';

interface StoredAudioPrefs {
  lastTrackId?: string;
  rate?: number;
  loopSingle?: boolean;
  ttsRhythm?: TtsRhythmMode;
}

function loadPrefs(): StoredAudioPrefs {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoredAudioPrefs;
  } catch {
    return {};
  }
}

function savePrefs(prefs: StoredAudioPrefs) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export interface CacheProgressState {
  playlistId: string;
  done: number;
  total: number;
}

export interface AudioPlayerContextValue {
  manifest: PodcastManifest | null;
  manifestLoading: boolean;
  manifestError: string | null;

  // Engine state
  engine: AudioEngineKind;
  isPlaying: boolean;
  hasActiveMedia: boolean;
  activeTitle: string;
  activeSubtitle: string;
  activeScriptText: string;

  // MP3 state
  currentTrack: PodcastTrack | null;
  currentTime: number;
  duration: number;

  // TTS ear-drill state
  earDrillItems: EarDrillItem[];
  earDrillIndex: number;
  ttsRhythm: TtsRhythmMode;
  setTtsRhythm: (mode: TtsRhythmMode) => void;
  selfTestCountdown: number | null;
  ttsPhaseLabel: string;
  quickSpeakingId: string | null;
  ttsSupported: boolean;

  // Common playback settings
  rate: number;
  cycleRate: () => void;
  setRate: (r: number) => void;
  loopSingle: boolean;
  toggleLoopSingle: () => void;
  sleepTimer: SleepTimerMode;
  sleepRemainingSec: number | null;
  cycleSleepTimer: () => void;
  setSleepTimerMode: (mode: SleepTimerMode) => void;

  // Offline cache helper
  cachedFiles: Set<string>;
  cacheProgress: CacheProgressState | null;
  cachePlaylistOffline: (playlistId: string) => Promise<{ ok: number; fail: number }>;
  refreshCachedStatus: () => Promise<void>;

  // Actions
  playTrack: (trackId: string, queuePlaylistId?: string) => void;
  playChapterTrack: (chapterId: string) => boolean;
  playEarDrill: (items: EarDrillItem[], startIndex?: number) => void;
  speakQuickText: (id: string, title: string, text: string) => void;
  togglePlayPause: () => void;
  pauseAll: () => void;
  stopAll: () => void;
  playNext: () => void;
  playPrev: () => void;
  seekTo: (sec: number) => void;
  seekRelative: (deltaSec: number) => void;
}

const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(null);

const RATE_STEPS = [0.8, 1.0, 1.25, 1.5];
const SLEEP_STEPS: SleepTimerMode[] = ['off', '15', '30', 'track'];

function resolveAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  return `${import.meta.env.BASE_URL}${clean}`;
}

export const AudioPlayerProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  const [manifest, setManifest] = useState<PodcastManifest | null>(null);
  const [manifestLoading, setManifestLoading] = useState(true);
  const [manifestError, setManifestError] = useState<string | null>(null);

  const [engine, setEngine] = useState<AudioEngineKind>('mp3');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(
    initialPrefs.lastTrackId ?? null
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [rate, setRateState] = useState<number>(
    RATE_STEPS.includes(initialPrefs.rate ?? 1) ? (initialPrefs.rate ?? 1) : 1.0
  );
  const [loopSingle, setLoopSingle] = useState<boolean>(Boolean(initialPrefs.loopSingle));
  const [sleepTimer, setSleepTimer] = useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  // TTS state
  const [earDrillItems, setEarDrillItems] = useState<EarDrillItem[]>([]);
  const [earDrillIndex, setEarDrillIndex] = useState(0);
  const [ttsRhythm, setTtsRhythmState] = useState<TtsRhythmMode>(
    initialPrefs.ttsRhythm === 'selftest' ? 'selftest' : 'continuous'
  );
  const [selfTestCountdown, setSelfTestCountdown] = useState<number | null>(null);
  const [ttsPhaseLabel, setTtsPhaseLabel] = useState('');
  const [quickSpeakingId, setQuickSpeakingId] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickScript, setQuickScript] = useState('');

  // Cache state
  const [cachedFiles, setCachedFiles] = useState<Set<string>>(new Set());
  const [cacheProgress, setCacheProgress] = useState<CacheProgressState | null>(null);

  // Mutable refs for event handlers / TTS callbacks
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsRunTokenRef = useRef(0);
  const countdownTimerRef = useRef<number | null>(null);
  const sleepDeadlineRef = useRef<number | null>(null);
  const engineRef = useRef<AudioEngineKind>(engine);
  const rateRef = useRef<number>(rate);
  const loopSingleRef = useRef<boolean>(loopSingle);
  const sleepTimerRef = useRef<SleepTimerMode>(sleepTimer);
  const ttsRhythmRef = useRef<TtsRhythmMode>(ttsRhythm);
  const manifestRef = useRef<PodcastManifest | null>(manifest);
  const currentTrackIdRef = useRef<string | null>(currentTrackId);
  const earDrillItemsRef = useRef<EarDrillItem[]>(earDrillItems);
  const earDrillIndexRef = useRef<number>(earDrillIndex);

  engineRef.current = engine;
  rateRef.current = rate;
  loopSingleRef.current = loopSingle;
  sleepTimerRef.current = sleepTimer;
  ttsRhythmRef.current = ttsRhythm;
  manifestRef.current = manifest;
  currentTrackIdRef.current = currentTrackId;
  earDrillItemsRef.current = earDrillItems;
  earDrillIndexRef.current = earDrillIndex;

  const ttsSupported = isTtsSupported();

  // Persist user preferences
  useEffect(() => {
    savePrefs({
      lastTrackId: currentTrackId ?? undefined,
      rate,
      loopSingle,
      ttsRhythm,
    });
  }, [currentTrackId, rate, loopSingle, ttsRhythm]);

  // Clear countdown helper
  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setSelfTestCountdown(null);
  }, []);

  // Cancel any active speechSynthesis cleanly
  const cancelTts = useCallback(() => {
    ttsRunTokenRef.current += 1;
    clearCountdown();
    setTtsPhaseLabel('');
    if (isTtsSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, [clearCountdown]);

  // Check which MP3s are already cached in Cache Storage
  const refreshCachedStatus = useCallback(async (manifestOverride?: PodcastManifest | null) => {
    const m = manifestOverride ?? manifestRef.current;
    if (!m || typeof caches === 'undefined') return;
    try {
      const cache = await caches.open(PODCAST_CACHE_NAME);
      const next = new Set<string>();
      for (const track of m.tracks) {
        const url = new URL(resolveAssetUrl(track.file), window.location.href).href;
        const match = await cache.match(url);
        if (match) next.add(track.file);
      }
      setCachedFiles(next);
    } catch {
      // ignore cache API errors in private mode
    }
  }, []);

  // Load podcast-manifest.json on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setManifestLoading(true);
      try {
        const url = resolveAssetUrl('audio/podcast-manifest.json');
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) {
          throw new Error(`音频清单加载失败（HTTP ${res.status}）`);
        }
        const data = (await res.json()) as PodcastManifest;
        if (cancelled) return;
        setManifest(data);
        setManifestError(null);
        if (data.tracks.length > 0) {
          setCurrentTrackId((prev) =>
            prev && data.tracks.some((t) => t.id === prev) ? prev : data.tracks[0].id
          );
        }
        void refreshCachedStatus(data);
      } catch (err) {
        if (cancelled) return;
        setManifestError(
          err instanceof Error ? err.message : '音频播客清单尚未生成或无法访问'
        );
      } finally {
        if (!cancelled) setManifestLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshCachedStatus]);

  const currentTrack = useMemo(() => {
    if (!manifest || !currentTrackId) return null;
    return manifest.tracks.find((t) => t.id === currentTrackId) ?? null;
  }, [manifest, currentTrackId]);

  const currentEarItem = useMemo(() => {
    if (!earDrillItems.length) return null;
    return earDrillItems[Math.min(earDrillIndex, earDrillItems.length - 1)] ?? null;
  }, [earDrillItems, earDrillIndex]);

  // Speak a list of sentences sequentially using local Chinese voice
  const speakSentences = useCallback(
    (sentences: string[], token: number): Promise<boolean> => {
      return new Promise((resolve) => {
        if (!isTtsSupported() || sentences.length === 0) {
          resolve(token === ttsRunTokenRef.current);
          return;
        }
        const voices = window.speechSynthesis.getVoices();
        const voice = pickZhVoice(voices);
        let idx = 0;

        const next = () => {
          if (token !== ttsRunTokenRef.current) {
            resolve(false);
            return;
          }
          if (idx >= sentences.length) {
            resolve(true);
            return;
          }
          const utter = new SpeechSynthesisUtterance(sentences[idx]);
          idx += 1;
          utter.lang = voice?.lang || 'zh-CN';
          if (voice) utter.voice = voice;
          utter.rate = Math.min(1.8, Math.max(0.7, rateRef.current));
          utter.pitch = 1.0;

          utter.onend = () => {
            if (token !== ttsRunTokenRef.current) {
              resolve(false);
              return;
            }
            window.setTimeout(next, 60);
          };
          utter.onerror = () => {
            if (token !== ttsRunTokenRef.current) {
              resolve(false);
              return;
            }
            window.setTimeout(next, 80);
          };
          try {
            window.speechSynthesis.speak(utter);
          } catch {
            resolve(false);
          }
        };

        next();
      });
    },
    []
  );

  const waitMs = useCallback(
    (ms: number, token: number, showCountdownSec?: number): Promise<boolean> => {
      return new Promise((resolve) => {
        if (token !== ttsRunTokenRef.current) {
          resolve(false);
          return;
        }
        if (showCountdownSec && showCountdownSec > 0) {
          let remain = showCountdownSec;
          setSelfTestCountdown(remain);
          countdownTimerRef.current = window.setInterval(() => {
            if (token !== ttsRunTokenRef.current) {
              clearCountdown();
              resolve(false);
              return;
            }
            remain -= 1;
            if (remain <= 0) {
              clearCountdown();
              resolve(true);
            } else {
              setSelfTestCountdown(remain);
            }
          }, 1000);
          return;
        }
        window.setTimeout(() => {
          resolve(token === ttsRunTokenRef.current);
        }, ms);
      });
    },
    [clearCountdown]
  );

  // Stop MP3 element helper
  const pauseMp3 = useCallback(() => {
    const el = audioRef.current;
    if (el && !el.paused) {
      el.pause();
    }
  }, []);

  const pauseAll = useCallback(() => {
    pauseMp3();
    cancelTts();
    setQuickSpeakingId(null);
    setIsPlaying(false);
  }, [pauseMp3, cancelTts]);

  const stopAll = useCallback(() => {
    pauseMp3();
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
    }
    setCurrentTime(0);
    cancelTts();
    setQuickSpeakingId(null);
    setIsPlaying(false);
    setSleepTimer('off');
    sleepDeadlineRef.current = null;
    setSleepRemainingSec(null);
  }, [pauseMp3, cancelTts]);

  // Run ear-drill item sequence (continuous or 4s silent self-test)
  const runEarDrillItem = useCallback(
    async (items: EarDrillItem[], index: number) => {
      if (!items.length) return;
      const safeIdx = ((index % items.length) + items.length) % items.length;
      const item = items[safeIdx];

      pauseMp3();
      cancelTts();
      const token = ttsRunTokenRef.current;

      setEngine('tts');
      setQuickSpeakingId(null);
      setEarDrillItems(items);
      setEarDrillIndex(safeIdx);
      setIsPlaying(true);

      // Phase 1: Prompt
      setTtsPhaseLabel('正在朗读题干…');
      const ok1 = await speakSentences(splitSentences(item.promptText), token);
      if (!ok1) return;

      // Phase 2: Pause or 4-second silent self-test countdown
      if (ttsRhythmRef.current === 'selftest') {
        setTtsPhaseLabel('思考默背倒计时');
        const okWait = await waitMs(4000, token, 4);
        if (!okWait) return;
      } else {
        const okWait = await waitMs(800, token);
        if (!okWait) return;
      }

      // Phase 3: Answer
      if (item.answerText) {
        setTtsPhaseLabel('播报答案与核心要点…');
        const ok2 = await speakSentences(splitSentences(item.answerText), token);
        if (!ok2) return;
      }

      // Phase 4: Trap & mnemonic
      if (item.trapText) {
        setTtsPhaseLabel('防坑提醒与口诀…');
        const ok3 = await speakSentences(splitSentences(item.trapText), token);
        if (!ok3) return;
      }

      // End of track sleep timer check
      if (sleepTimerRef.current === 'track') {
        setSleepTimer('off');
        sleepDeadlineRef.current = null;
        setSleepRemainingSec(null);
        setIsPlaying(false);
        setTtsPhaseLabel('');
        return;
      }

      const okGap = await waitMs(900, token);
      if (!okGap) return;

      if (loopSingleRef.current) {
        void runEarDrillItem(items, safeIdx);
      } else if (safeIdx + 1 < items.length) {
        void runEarDrillItem(items, safeIdx + 1);
      } else {
        // Loop playlist cleanly
        void runEarDrillItem(items, 0);
      }
    },
    [pauseMp3, cancelTts, speakSentences, waitMs]
  );

  // Play an MP3 track by ID
  const playTrack = useCallback(
    (trackId: string) => {
      const m = manifestRef.current;
      if (!m) return;
      const track = m.tracks.find((t) => t.id === trackId);
      if (!track) return;

      cancelTts();
      setQuickSpeakingId(null);
      setEngine('mp3');
      setCurrentTrackId(track.id);

      const el = audioRef.current;
      if (!el) return;
      const nextUrl = new URL(resolveAssetUrl(track.file), window.location.href).href;
      if (el.src !== nextUrl) {
        el.src = nextUrl;
        el.currentTime = 0;
        setCurrentTime(0);
        setDuration(track.durationSec || 0);
      }
      el.playbackRate = rateRef.current;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          setIsPlaying(true);
        }).catch(() => {
          setIsPlaying(false);
        });
      }
    },
    [cancelTts]
  );

  const playChapterTrack = useCallback(
    (chapterId: string): boolean => {
      const m = manifestRef.current;
      if (!m) return false;
      const found = m.tracks.find(
        (t) => t.playlistId === 'a-plus-core' && t.chapterId === chapterId
      );
      if (!found) return false;
      playTrack(found.id);
      return true;
    },
    [playTrack]
  );

  const playEarDrill = useCallback(
    (items: EarDrillItem[], startIndex = 0) => {
      if (!items.length || !isTtsSupported()) return;
      void runEarDrillItem(items, startIndex);
    },
    [runEarDrillItem]
  );

  const speakQuickText = useCallback(
    (id: string, title: string, text: string) => {
      if (!isTtsSupported()) return;
      // Clicking the same item again toggles stop
      if (quickSpeakingId === id && isPlaying) {
        pauseAll();
        return;
      }

      pauseMp3();
      cancelTts();
      const token = ttsRunTokenRef.current;
      setEngine('tts');
      setQuickSpeakingId(id);
      setQuickTitle(title);
      setQuickScript(text);
      setTtsPhaseLabel('单条快捷朗读…');
      setIsPlaying(true);

      void speakSentences(splitSentences(text), token).then((finished) => {
        if (token !== ttsRunTokenRef.current) return;
        if (finished) {
          setIsPlaying(false);
          setQuickSpeakingId(null);
          setTtsPhaseLabel('');
        }
      });
    },
    [quickSpeakingId, isPlaying, pauseAll, pauseMp3, cancelTts, speakSentences]
  );

  const getAdjacentTrack = useCallback((delta: number): PodcastTrack | null => {
    const m = manifestRef.current;
    if (!m || !m.tracks.length) return null;
    const curr = m.tracks.find((t) => t.id === currentTrackIdRef.current);
    const sameList = curr
      ? m.tracks.filter((t) => t.playlistId === curr.playlistId)
      : m.tracks;
    if (!sameList.length) return null;
    const idx = curr ? Math.max(0, sameList.findIndex((t) => t.id === curr.id)) : 0;
    const nextIdx = (idx + delta + sameList.length) % sameList.length;
    return sameList[nextIdx];
  }, []);

  const playNext = useCallback(() => {
    if (engineRef.current === 'tts' && earDrillItemsRef.current.length > 0) {
      void runEarDrillItem(earDrillItemsRef.current, earDrillIndexRef.current + 1);
      return;
    }
    const next = getAdjacentTrack(1);
    if (next) playTrack(next.id);
  }, [getAdjacentTrack, playTrack, runEarDrillItem]);

  const playPrev = useCallback(() => {
    if (engineRef.current === 'tts' && earDrillItemsRef.current.length > 0) {
      void runEarDrillItem(earDrillItemsRef.current, earDrillIndexRef.current - 1);
      return;
    }
    const prev = getAdjacentTrack(-1);
    if (prev) playTrack(prev.id);
  }, [getAdjacentTrack, playTrack, runEarDrillItem]);

  const togglePlayPause = useCallback(() => {
    if (engineRef.current === 'tts') {
      if (isPlaying) {
        cancelTts();
        setQuickSpeakingId(null);
        setIsPlaying(false);
      } else if (earDrillItemsRef.current.length > 0) {
        void runEarDrillItem(earDrillItemsRef.current, earDrillIndexRef.current);
      } else if (currentTrackIdRef.current) {
        playTrack(currentTrackIdRef.current);
      }
      return;
    }

    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      return;
    }
    if (currentTrackIdRef.current) {
      playTrack(currentTrackIdRef.current);
    } else if (manifestRef.current?.tracks[0]) {
      playTrack(manifestRef.current.tracks[0].id);
    }
  }, [isPlaying, cancelTts, runEarDrillItem, playTrack]);

  const seekTo = useCallback((sec: number) => {
    const el = audioRef.current;
    if (!el || engineRef.current !== 'mp3') return;
    const target = Math.max(0, Math.min(el.duration || duration || sec, sec));
    el.currentTime = target;
    setCurrentTime(target);
  }, [duration]);

  const seekRelative = useCallback(
    (deltaSec: number) => {
      const el = audioRef.current;
      if (!el || engineRef.current !== 'mp3') return;
      seekTo(el.currentTime + deltaSec);
    },
    [seekTo]
  );

  const setRate = useCallback((nextRate: number) => {
    setRateState(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  }, []);

  const cycleRate = useCallback(() => {
    const idx = RATE_STEPS.indexOf(rateRef.current);
    const next = RATE_STEPS[(idx + 1) % RATE_STEPS.length];
    setRate(next);
  }, [setRate]);

  const toggleLoopSingle = useCallback(() => {
    setLoopSingle((v) => !v);
  }, []);

  const setSleepTimerMode = useCallback((mode: SleepTimerMode) => {
    setSleepTimer(mode);
    if (mode === '15' || mode === '30') {
      const mins = Number(mode);
      sleepDeadlineRef.current = Date.now() + mins * 60 * 1000;
      setSleepRemainingSec(mins * 60);
    } else {
      sleepDeadlineRef.current = null;
      setSleepRemainingSec(null);
    }
  }, []);

  const cycleSleepTimer = useCallback(() => {
    const idx = SLEEP_STEPS.indexOf(sleepTimerRef.current);
    setSleepTimerMode(SLEEP_STEPS[(idx + 1) % SLEEP_STEPS.length]);
  }, [setSleepTimerMode]);

  const setTtsRhythm = useCallback((mode: TtsRhythmMode) => {
    setTtsRhythmState(mode);
  }, []);

  // Sleep countdown interval
  useEffect(() => {
    if (sleepTimer !== '15' && sleepTimer !== '30') return;
    const id = window.setInterval(() => {
      if (!sleepDeadlineRef.current) return;
      const remain = Math.max(0, Math.ceil((sleepDeadlineRef.current - Date.now()) / 1000));
      setSleepRemainingSec(remain);
      if (remain <= 0) {
        pauseAll();
        setSleepTimer('off');
        sleepDeadlineRef.current = null;
        setSleepRemainingSec(null);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimer, pauseAll]);

  // Attach native <audio> element event listeners once
  useEffect(() => {
    const el = new Audio();
    el.preload = 'metadata';
    audioRef.current = el;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      if (engineRef.current === 'mp3') setIsPlaying(false);
    };
    const onTimeUpdate = () => setCurrentTime(el.currentTime || 0);
    const onLoadedMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
    };
    const onEnded = () => {
      if (sleepTimerRef.current === 'track') {
        setSleepTimer('off');
        sleepDeadlineRef.current = null;
        setSleepRemainingSec(null);
        setIsPlaying(false);
        return;
      }
      if (loopSingleRef.current) {
        el.currentTime = 0;
        void el.play().catch(() => setIsPlaying(false));
        return;
      }
      const next = getAdjacentTrack(1);
      if (next) playTrack(next.id);
      else setIsPlaying(false);
    };

    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('loadedmetadata', onLoadedMeta);
    el.addEventListener('ended', onEnded);

    return () => {
      el.pause();
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('loadedmetadata', onLoadedMeta);
      el.removeEventListener('ended', onEnded);
      audioRef.current = null;
    };
  }, [getAdjacentTrack, playTrack]);

  // Media Session API integration (lock screen + Bluetooth/wired headset controls)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    if (engine === 'mp3' && currentTrack && manifest) {
      const pl = manifest.playlists.find((p) => p.id === currentTrack.playlistId);
      const icon192 = new URL(resolveAssetUrl('icons/icon-192.png'), window.location.href).href;
      const icon512 = new URL(resolveAssetUrl('icons/icon-512.png'), window.location.href).href;
      try {
        ms.metadata = new MediaMetadata({
          title: currentTrack.title,
          artist: '习概随身听背 · 晓晓',
          album: pl?.title || '习概精华播客',
          artwork: [
            { src: icon192, sizes: '192x192', type: 'image/png' },
            { src: icon512, sizes: '512x512', type: 'image/png' },
          ],
        });
      } catch {
        // ignore unsupported metadata error
      }
    }

    try {
      ms.playbackState = isPlaying ? 'playing' : 'paused';
      ms.setActionHandler('play', () => togglePlayPause());
      ms.setActionHandler('pause', () => pauseAll());
      ms.setActionHandler('previoustrack', () => playPrev());
      ms.setActionHandler('nexttrack', () => playNext());
      ms.setActionHandler('seekbackward', (details) =>
        seekRelative(-(details.seekOffset || 10))
      );
      ms.setActionHandler('seekforward', (details) =>
        seekRelative(details.seekOffset || 10)
      );
    } catch {
      // ignore unsupported action handlers
    }
  }, [
    engine,
    currentTrack,
    manifest,
    isPlaying,
    togglePlayPause,
    pauseAll,
    playPrev,
    playNext,
    seekRelative,
  ]);

  // One-click Wi-Fi playlist offline caching
  const cachePlaylistOffline = useCallback(
    async (playlistId: string): Promise<{ ok: number; fail: number }> => {
      const m = manifestRef.current;
      if (!m || typeof caches === 'undefined') return { ok: 0, fail: 0 };
      const tracks = m.tracks.filter((t) => t.playlistId === playlistId);
      if (!tracks.length) return { ok: 0, fail: 0 };

      setCacheProgress({ playlistId, done: 0, total: tracks.length });
      let ok = 0;
      let fail = 0;

      try {
        const cache = await caches.open(PODCAST_CACHE_NAME);
        for (let i = 0; i < tracks.length; i += 1) {
          const track = tracks[i];
          const url = new URL(resolveAssetUrl(track.file), window.location.href).href;
          try {
            const existing = await cache.match(url);
            if (!existing) {
              const res = await fetch(url);
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              await cache.put(url, res.clone());
            }
            ok += 1;
            setCachedFiles((prev) => {
              const next = new Set(prev);
              next.add(track.file);
              return next;
            });
          } catch {
            fail += 1;
          }
          setCacheProgress({ playlistId, done: i + 1, total: tracks.length });
        }
      } finally {
        window.setTimeout(() => setCacheProgress(null), 1200);
      }
      return { ok, fail };
    },
    []
  );

  // Derived active display info
  const activeTitle = useMemo(() => {
    if (engine === 'tts') {
      if (quickSpeakingId) return quickTitle || '单条快捷朗读';
      return currentEarItem?.title || '错题耳磨 (TTS)';
    }
    return currentTrack?.title || '选择一集开始听背';
  }, [engine, quickSpeakingId, quickTitle, currentEarItem, currentTrack]);

  const activeSubtitle = useMemo(() => {
    if (engine === 'tts') {
      if (quickSpeakingId) return ttsPhaseLabel || 'TTS 实时朗读';
      return currentEarItem
        ? `${currentEarItem.subtitle}${ttsPhaseLabel ? ` · ${ttsPhaseLabel}` : ''}`
        : '离线 TTS 语音引擎';
    }
    return currentTrack?.subtitle || 'zh-CN-XiaoxiaoNeural';
  }, [engine, quickSpeakingId, ttsPhaseLabel, currentEarItem, currentTrack]);

  const activeScriptText = useMemo(() => {
    if (engine === 'tts') {
      if (quickSpeakingId) return quickScript;
      return currentEarItem?.scriptText || '';
    }
    return currentTrack?.scriptText || '';
  }, [engine, quickSpeakingId, quickScript, currentEarItem, currentTrack]);

  const hasActiveMedia = useMemo(() => {
    if (isPlaying) return true;
    if (engine === 'tts' && (quickSpeakingId || earDrillItems.length > 0)) return true;
    return engine === 'mp3' && currentTime > 0 && currentTrack !== null;
  }, [isPlaying, engine, quickSpeakingId, earDrillItems.length, currentTime, currentTrack]);

  const value: AudioPlayerContextValue = {
    manifest,
    manifestLoading,
    manifestError,
    engine,
    isPlaying,
    hasActiveMedia,
    activeTitle,
    activeSubtitle,
    activeScriptText,
    currentTrack,
    currentTime,
    duration,
    earDrillItems,
    earDrillIndex,
    ttsRhythm,
    setTtsRhythm,
    selfTestCountdown,
    ttsPhaseLabel,
    quickSpeakingId,
    ttsSupported,
    rate,
    cycleRate,
    setRate,
    loopSingle,
    toggleLoopSingle,
    sleepTimer,
    sleepRemainingSec,
    cycleSleepTimer,
    setSleepTimerMode,
    cachedFiles,
    cacheProgress,
    cachePlaylistOffline,
    refreshCachedStatus,
    playTrack,
    playChapterTrack,
    playEarDrill,
    speakQuickText,
    togglePlayPause,
    pauseAll,
    stopAll,
    playNext,
    playPrev,
    seekTo,
    seekRelative,
  };

  return (
    <AudioPlayerContext.Provider value={value}>
      {children}
    </AudioPlayerContext.Provider>
  );
};

export function useAudioPlayer(): AudioPlayerContextValue {
  const ctx = useContext(AudioPlayerContext);
  if (!ctx) {
    throw new Error('useAudioPlayer must be used within AudioPlayerProvider');
  }
  return ctx;
}
