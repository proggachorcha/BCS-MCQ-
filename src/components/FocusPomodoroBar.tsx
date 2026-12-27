import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Search,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getBangladeshDateKey, toBanglaDigits } from '../lib/bangladesh';

type PresetId = '25-5' | '50-10' | '15-3';
type Phase = 'focus' | 'break';

interface Preset {
  id: PresetId;
  label: string;
  focusMins: number;
  breakMins: number;
}

const PRESETS: Preset[] = [
  { id: '25-5', label: '২৫/৫', focusMins: 25, breakMins: 5 },
  { id: '50-10', label: '৫০/১০', focusMins: 50, breakMins: 10 },
  { id: '15-3', label: '১৫/৩', focusMins: 15, breakMins: 3 },
];

const STATS_STORAGE_KEY = 'prg_pomodoro_daily_v1';
const SOUND_STORAGE_KEY = 'prg_pomodoro_sound_v1';

function readTodayCompletedCount(): number {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date?: string; count?: number };
    if (parsed?.date === getBangladeshDateKey() && typeof parsed.count === 'number') {
      return Math.max(0, parsed.count);
    }
    return 0;
  } catch {
    return 0;
  }
}

function saveTodayCompletedCount(count: number): void {
  try {
    localStorage.setItem(
      STATS_STORAGE_KEY,
      JSON.stringify({ date: getBangladeshDateKey(), count }),
    );
  } catch {
    // ignore storage errors
  }
}

function playGentleChime(isBreakEnd: boolean): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = isBreakEnd ? [523.25, 659.25] : [659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.46);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // ignore audio context failures
  }
}

function formatClock(totalSecs: number): string {
  const safe = Math.max(0, Math.floor(totalSecs));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return toBanglaDigits(`${mm}:${ss}`);
}

export interface FocusPomodoroBarProps {
  open: boolean;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onClose: () => void;
  onOpenSearch: () => void;
  onToast?: (msg: string) => void;
}

export const FocusPomodoroBar: React.FC<FocusPomodoroBarProps> = ({
  open,
  focusMode,
  onToggleFocusMode,
  onClose,
  onOpenSearch,
  onToast,
}) => {
  const [presetId, setPresetId] = useState<PresetId>('25-5');
  const [phase, setPhase] = useState<Phase>('focus');
  const [running, setRunning] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SOUND_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [completedToday, setCompletedToday] = useState<number>(() => readTodayCompletedCount());

  const activePreset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
  const initialSecs = (phase === 'focus' ? activePreset.focusMins : activePreset.breakMins) * 60;
  const [secsLeft, setSecsLeft] = useState<number>(initialSecs);
  const endTimeRef = useRef<number | null>(null);

  const toggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handlePhaseComplete = useCallback(
    (finishedPhase: Phase) => {
      setRunning(false);
      endTimeRef.current = null;
      if (soundOn) {
        playGentleChime(finishedPhase === 'break');
      }
      if (finishedPhase === 'focus') {
        const nextCount = readTodayCompletedCount() + 1;
        saveTodayCompletedCount(nextCount);
        setCompletedToday(nextCount);
        setPhase('break');
        setSecsLeft(activePreset.breakMins * 60);
        onToast?.(
          `ফোকাস সেশন সম্পন্ন! আজ মোট ${toBanglaDigits(nextCount)}টি সেশন। এবার ${toBanglaDigits(activePreset.breakMins)} মিনিট বিরতি নিন।`,
        );
      } else {
        setPhase('focus');
        setSecsLeft(activePreset.focusMins * 60);
        onToast?.('বিরতি শেষ! আবার মনোযোগ দিয়ে পড়াশোনা শুরু করতে পারেন।');
      }
    },
    [activePreset.breakMins, activePreset.focusMins, onToast, soundOn],
  );

  useEffect(() => {
    if (!running) {
      endTimeRef.current = null;
      return;
    }
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + secsLeft * 1000;
    }
    const timer = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const remain = Math.ceil((endTimeRef.current - Date.now()) / 1000);
      if (remain <= 0) {
        handlePhaseComplete(phase);
      } else {
        setSecsLeft(remain);
      }
    }, 350);
    return () => window.clearInterval(timer);
    // Intentionally exclude secsLeft so interval isn't recreated every tick
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, phase, handlePhaseComplete]);

  // Reset remaining time when user changes preset or switches phase manually
  const selectPreset = (nextId: PresetId) => {
    const nextPreset = PRESETS.find((p) => p.id === nextId) || PRESETS[0];
    setPresetId(nextId);
    setRunning(false);
    endTimeRef.current = null;
    setSecsLeft((phase === 'focus' ? nextPreset.focusMins : nextPreset.breakMins) * 60);
  };

  const switchPhase = (nextPhase: Phase) => {
    setPhase(nextPhase);
    setRunning(false);
    endTimeRef.current = null;
    setSecsLeft((nextPhase === 'focus' ? activePreset.focusMins : activePreset.breakMins) * 60);
  };

  const handleReset = () => {
    setRunning(false);
    endTimeRef.current = null;
    setSecsLeft((phase === 'focus' ? activePreset.focusMins : activePreset.breakMins) * 60);
  };

  const handleToggleRun = () => {
    if (running) {
      setRunning(false);
      endTimeRef.current = null;
    } else {
      if (secsLeft <= 0) {
        setSecsLeft(initialSecs);
        endTimeRef.current = Date.now() + initialSecs * 1000;
      } else {
        endTimeRef.current = Date.now() + secsLeft * 1000;
      }
      setRunning(true);
    }
  };

  // Show slim focus exit top bar whenever Focus Reading Mode is active
  const renderFocusTopBar = focusMode ? (
    <div className="no-print sticky top-2 z-30 mx-auto mb-3 max-w-4xl px-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ok-line bg-surface/95 px-3.5 py-2 shadow-sm backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-tint text-emerald-deep">
            <BookOpen className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-bold text-ink truncate">ফোকাস রিডিং মোড</span>
          <span className="hidden sm:inline text-[11px] text-ink-soft">· শান্ত পরিবেশে পড়ুন</span>
        </div>

        <div className="flex items-center gap-1.5">
          {open && (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 text-xs font-bold text-emerald-deep tabular-nums hover:border-emerald-brand/50 cursor-pointer"
              title="পমোডোরো টাইমার"
            >
              <Timer className="h-3.5 w-3.5" />
              {formatClock(secsLeft)}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-canvas px-2.5 text-xs font-semibold text-ink-muted hover:text-ink hover:border-line-strong cursor-pointer"
            title="খুঁজুন (Ctrl+K)"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">খুঁজুন</span>
          </button>
          <button
            type="button"
            onClick={onToggleFocusMode}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-deep px-3 text-xs font-semibold text-white hover:bg-emerald-hover cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>বের হন</span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  if (!open && !focusMode) return null;

  const progressPct =
    initialSecs > 0 ? Math.min(100, Math.max(0, ((initialSecs - secsLeft) / initialSecs) * 100)) : 0;

  return (
    <>
      {renderFocusTopBar}
      {open && (
        <aside
          aria-label="পমোডোরো টাইমার"
          className={`no-print fixed ${
            focusMode ? 'bottom-4' : 'bottom-[78px] lg:bottom-5'
          } right-3 sm:right-5 z-40 w-[calc(100vw-24px)] max-w-[300px]`}
        >
          {collapsed ? (
            <div className="ml-auto flex w-fit items-center gap-1.5 rounded-2xl border border-ok-line bg-surface/95 px-2.5 py-2 shadow-lg backdrop-blur-md">
              <button
                type="button"
                onClick={handleToggleRun}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-deep text-white hover:bg-emerald-hover cursor-pointer"
                title={running ? 'বিরতি' : 'শুরু'}
              >
                {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="flex flex-col items-start px-1 text-left cursor-pointer"
                title="বড় করে দেখুন"
              >
                <span className="text-[10px] font-semibold text-ink-soft leading-none">
                  {phase === 'focus' ? 'ফোকাস' : 'বিরতি'}
                </span>
                <span className="text-sm font-bold text-ink tabular-nums leading-tight">
                  {formatClock(secsLeft)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas cursor-pointer"
                title="খুলুন"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas cursor-pointer"
                title="বন্ধ করুন"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-line-strong bg-surface/98 p-3.5 shadow-[0_14px_38px_-14px_rgba(12,50,38,0.28)] backdrop-blur-md space-y-3">
              {/* Top Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      phase === 'focus'
                        ? 'bg-emerald-tint text-emerald-deep border border-ok-line'
                        : 'bg-warn-bg text-warn border border-warn-line'
                    }`}
                  >
                    <Timer className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink leading-tight truncate">
                      পমোডোরো টাইমার
                    </p>
                    <p className="text-[10.5px] text-ink-soft leading-tight tabular-nums">
                      আজ সম্পন্ন: {toBanglaDigits(completedToday)}টি সেশন
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={toggleSound}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink cursor-pointer"
                    title={soundOn ? 'শব্দ বন্ধ করুন' : 'শব্দ চালু করুন'}
                  >
                    {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCollapsed(true)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink cursor-pointer"
                    title="ছোট করুন"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink cursor-pointer"
                    title="বন্ধ করুন"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Phase Toggle */}
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1 border border-line">
                <button
                  type="button"
                  onClick={() => switchPhase('focus')}
                  className={`rounded-lg py-1.5 text-[11.5px] font-bold transition-colors cursor-pointer ${
                    phase === 'focus'
                      ? 'bg-emerald-deep text-white shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  ফোকাস ({toBanglaDigits(activePreset.focusMins)} মি.)
                </button>
                <button
                  type="button"
                  onClick={() => switchPhase('break')}
                  className={`rounded-lg py-1.5 text-[11.5px] font-bold transition-colors cursor-pointer ${
                    phase === 'break'
                      ? 'bg-brass text-emerald-deep shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  বিরতি ({toBanglaDigits(activePreset.breakMins)} মি.)
                </button>
              </div>

              {/* Timer Readout & Progress */}
              <div className="rounded-xl border border-line bg-canvas/70 px-3 py-2.5 text-center space-y-2">
                <p className="text-3xl font-extrabold tracking-tight text-ink tabular-nums leading-none">
                  {formatClock(secsLeft)}
                </p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      phase === 'focus' ? 'bg-emerald-brand' : 'bg-brass'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleRun}
                  className="btn-primary h-9 flex-1 text-xs"
                >
                  {running ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      বিরতি
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      {secsLeft < initialSecs ? 'চালিয়ে যান' : 'শুরু করুন'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn-secondary h-9 w-9 p-0 shrink-0"
                  title="রিসেট করুন"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onToggleFocusMode}
                  className={`inline-flex h-9 items-center justify-center rounded-xl border px-2.5 text-[11px] font-bold transition-colors shrink-0 cursor-pointer ${
                    focusMode
                      ? 'border-ok-line bg-emerald-tint text-emerald-deep'
                      : 'border-line bg-canvas text-ink-muted hover:text-ink'
                  }`}
                  title="ফোকাস রিডিং মোড চালু/বন্ধ"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Presets */}
              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                <span className="text-[10.5px] font-semibold text-ink-soft">প্রিসেট:</span>
                <div className="flex items-center gap-1">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectPreset(p.id)}
                      className={`rounded-lg border px-2 py-1 text-[10.5px] font-bold tabular-nums cursor-pointer ${
                        presetId === p.id
                          ? 'border-ok-line bg-emerald-tint text-emerald-deep'
                          : 'border-line bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      )}
    </>
  );
};
