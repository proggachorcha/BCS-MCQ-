import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flag, Play, RotateCcw, Swords, Trophy, User } from 'lucide-react';
import type { HistoryEntry, Question } from '../../types';
import { OPTION_LETTERS } from '../../lib/constants';
import { formatScoreBn, toBanglaDigits } from '../../lib/bangladesh';
import { shuffleArray } from '../../lib/parser';

interface GhostTarget {
  id: string;
  label: string;
  totalQ: number;
  targetScore: number;
  targetSecs: number;
  avgSecPerQ: number;
  accuracyPct: number;
}

export interface GhostDuelGameProps {
  questions: Question[];
  history: HistoryEntry[];
  onToast?: (msg: string) => void;
}

export const GhostDuelGame: React.FC<GhostDuelGameProps> = ({
  questions,
  history,
  onToast,
}) => {
  const ghostOptions = useMemo<GhostTarget[]>(() => {
    const fromHistory: GhostTarget[] = history
      .filter((h) => h.total >= 5)
      .slice(0, 6)
      .map((h, i) => {
        const secs = Math.max(h.secs || h.total * 12, h.total * 4);
        const acc = Math.round(((h.c || 0) / Math.max(1, h.total)) * 100);
        return {
          id: h.id || `hist-${i}`,
          label: `পুরোনো রেকর্ড (${h.d || 'সেশন'})`,
          totalQ: Math.min(15, h.total),
          targetScore: Math.round((h.score / Math.max(1, h.total)) * Math.min(15, h.total) * 100) / 100,
          targetSecs: Math.round((secs / Math.max(1, h.total)) * Math.min(15, h.total)),
          avgSecPerQ: Math.round((secs / Math.max(1, h.total)) * 10) / 10,
          accuracyPct: acc,
        };
      });

    const presets: GhostTarget[] = [
      {
        id: 'preset-easy',
        label: 'সহজ ছায়া-প্রতিদ্বন্দ্বী (৬০% সঠিক)',
        totalQ: 10,
        targetScore: 6,
        targetSecs: 120,
        avgSecPerQ: 12,
        accuracyPct: 60,
      },
      {
        id: 'preset-pro',
        label: 'কঠিন ছায়া-প্রতিদ্বন্দ্বী (৮০% সঠিক)',
        totalQ: 10,
        targetScore: 8,
        targetSecs: 85,
        avgSecPerQ: 8.5,
        accuracyPct: 80,
      },
    ];

    return [...fromHistory, ...presets];
  }, [history]);

  const [selectedId, setSelectedId] = useState<string>(() => ghostOptions[0]?.id || 'preset-easy');
  const activeGhost =
    ghostOptions.find((g) => g.id === selectedId) || ghostOptions[0];

  const [phase, setPhase] = useState<'ready' | 'racing' | 'done'>('ready');
  const [deck, setDeck] = useState<Question[]>([]);
  const [idx, setIdx] = useState(0);
  const [myScore, setMyScore] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (phase !== 'racing') return;
    const start = Date.now() - elapsed * 1000;
    timerRef.current = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 300);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const startDuel = () => {
    if (!questions.length) {
      onToast?.('প্রশ্নব্যাংকে কোনো প্রশ্ন পাওয়া যায়নি।');
      return;
    }
    const count = Math.min(activeGhost.totalQ, questions.length);
    setDeck(shuffleArray(questions).slice(0, count));
    setIdx(0);
    setMyScore(0);
    setCorrect(0);
    setWrong(0);
    setElapsed(0);
    setPicked(null);
    setPhase('racing');
  };

  const ghostLiveProgress = useMemo(() => {
    if (!activeGhost.targetSecs) return 0;
    return Math.min(100, Math.round((elapsed / activeGhost.targetSecs) * 100));
  }, [activeGhost.targetSecs, elapsed]);

  const ghostLiveScore = useMemo(() => {
    if (!deck.length || !activeGhost.targetSecs) return 0;
    const fraction = Math.min(1, elapsed / activeGhost.targetSecs);
    return Math.round(fraction * activeGhost.targetScore * 100) / 100;
  }, [activeGhost.targetScore, activeGhost.targetSecs, deck.length, elapsed]);

  const myProgress = deck.length
    ? Math.min(100, Math.round(((idx + (picked !== null ? 1 : 0)) / deck.length) * 100))
    : 0;

  const handlePick = (optIdx: number) => {
    if (picked !== null || !deck[idx]) return;
    setPicked(optIdx);
    const isOk = optIdx === deck[idx].ans;
    if (isOk) {
      setMyScore((s) => Math.round((s + 1) * 100) / 100);
      setCorrect((c) => c + 1);
    } else {
      setMyScore((s) => Math.round((s - 0.25) * 100) / 100);
      setWrong((w) => w + 1);
    }
  };

  const handleNext = () => {
    if (idx + 1 >= deck.length) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      setPhase('done');
    } else {
      setIdx((i) => i + 1);
      setPicked(null);
    }
  };

  const iWon =
    myScore > activeGhost.targetScore ||
    (myScore === activeGhost.targetScore && elapsed <= activeGhost.targetSecs);

  return (
    <div className="space-y-4">
      {phase === 'ready' && (
        <div className="rounded-2xl border border-line bg-canvas/60 p-5 sm:p-6 space-y-5">
          <div className="text-center space-y-1.5">
            <div className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-emerald-deep text-[#f0d07a]">
              <Swords className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-extrabold text-ink">নিজের সাথে ডুয়েল (Ghost Mode)</h3>
            <p className="text-xs sm:text-sm text-ink-muted max-w-md mx-auto">
              আপনার আগের পরীক্ষার স্কোর ও গতির ছায়ার (Ghost) সাথে লাইভ রেস করুন! প্রতিটি ভুলে -০.২৫ কাটা হবে।
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-2xl mx-auto">
            {ghostOptions.map((g) => {
              const active = g.id === activeGhost.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedId(g.id)}
                  className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-ok-line bg-emerald-tint text-emerald-deep'
                      : 'border-line bg-surface text-ink hover:border-line-strong'
                  }`}
                >
                  <p className="text-xs font-bold truncate">{g.label}</p>
                  <p className="text-[11px] text-ink-muted mt-1 tabular-nums">
                    {toBanglaDigits(g.totalQ)}টি প্রশ্ন · স্কোর {formatScoreBn(g.targetScore)} · সময় ~{toBanglaDigits(g.targetSecs)} সে.
                  </p>
                </button>
              );
            })}
          </div>

          <div className="text-center">
            <button type="button" onClick={startDuel} className="btn-primary h-11 px-6 text-sm">
              <Play className="h-4 w-4" />
              ডুয়েল শুরু করুন
            </button>
          </div>
        </div>
      )}

      {phase === 'racing' && deck[idx] && (
        <div className="space-y-4">
          {/* Live Ghost Track */}
          <div className="surface-card rounded-2xl p-4 space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="inline-flex items-center gap-1 text-emerald-deep">
                  <User className="h-3.5 w-3.5" />
                  আপনি ({formatScoreBn(myScore)})
                </span>
                <span className="tabular-nums text-ink-soft">
                  {toBanglaDigits(idx + 1)}/{toBanglaDigits(deck.length)} · {toBanglaDigits(elapsed)} সে.
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-emerald-brand transition-all duration-200"
                  style={{ width: `${myProgress}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="inline-flex items-center gap-1 text-brass">
                  <Flag className="h-3.5 w-3.5" />
                  Ghost রেকর্ড ({formatScoreBn(ghostLiveScore)} / {formatScoreBn(activeGhost.targetScore)})
                </span>
                <span className="tabular-nums text-ink-soft">
                  টার্গেট {toBanglaDigits(activeGhost.targetSecs)} সে.
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-brass transition-all duration-300"
                  style={{ width: `${ghostLiveProgress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Question */}
          <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
            <p className="text-[11px] font-semibold text-ink-soft">{deck[idx].cat || 'সাধারণ'}</p>
            <h4 className="text-base sm:text-lg font-bold text-ink leading-relaxed">{deck[idx].q}</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {deck[idx].opts.map((opt, oIdx) => {
                let tone =
                  'border-line bg-canvas/70 text-ink hover:border-emerald-brand hover:bg-emerald-tint/30';
                if (picked !== null) {
                  if (oIdx === deck[idx].ans) {
                    tone = 'border-ok-line bg-emerald-tint text-emerald-deep font-bold';
                  } else if (oIdx === picked) {
                    tone = 'border-bad bg-bad-bg text-bad';
                  } else {
                    tone = 'border-line/60 bg-canvas/40 text-ink-soft';
                  }
                }
                return (
                  <button
                    key={oIdx}
                    type="button"
                    disabled={picked !== null}
                    onClick={() => handlePick(oIdx)}
                    className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm cursor-pointer ${tone}`}
                  >
                    <span className="font-extrabold shrink-0">{OPTION_LETTERS[oIdx] || oIdx + 1})</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <div className="flex justify-end pt-1">
                <button type="button" onClick={handleNext} className="btn-primary h-9 px-5 text-xs">
                  {idx + 1 >= deck.length ? 'ফলাফল দেখুন' : 'পরের প্রশ্ন'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {phase === 'done' && (
        <div
          className={`rounded-2xl border p-6 text-center space-y-4 ${
            iWon ? 'border-ok-line bg-emerald-tint/45' : 'border-warn-line bg-warn-bg/50'
          }`}
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-deep text-[#f0d07a]">
            <Trophy className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-ink">
              {iWon ? 'জিতেছেন! Ghost রেকর্ড ভেঙে ফেলেছেন!' : 'দারুণ চেষ্টা! আরেকটু দ্রুত হলেই জিতবেন'}
            </h3>
            <p className="text-xs text-ink-muted mt-1">
              সঠিক: {toBanglaDigits(correct)} · ভুল: {toBanglaDigits(wrong)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
            <div className="rounded-xl border border-ok-line bg-surface p-3">
              <p className="text-xs font-bold text-emerald-deep">আপনার ফলাফল</p>
              <p className="text-xl font-extrabold text-ink tabular-nums mt-1">
                {formatScoreBn(myScore)}
              </p>
              <p className="text-[11px] text-ink-soft tabular-nums">{toBanglaDigits(elapsed)} সে.</p>
            </div>
            <div className="rounded-xl border border-warn-line bg-surface p-3">
              <p className="text-xs font-bold text-warn">Ghost রেকর্ড</p>
              <p className="text-xl font-extrabold text-ink tabular-nums mt-1">
                {formatScoreBn(activeGhost.targetScore)}
              </p>
              <p className="text-[11px] text-ink-soft tabular-nums">
                {toBanglaDigits(activeGhost.targetSecs)} সে.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={startDuel} className="btn-primary h-9 px-5 text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              আবার ডুয়েল করুন
            </button>
            <button type="button" onClick={() => setPhase('ready')} className="btn-secondary h-9 px-4 text-xs">
              অন্য রেকর্ড বাছুন
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
