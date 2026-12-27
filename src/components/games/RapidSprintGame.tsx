import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Play, RotateCcw, Timer, Trophy, Zap } from 'lucide-react';
import type { HistoryEntry, Question } from '../../types';
import { OPTION_LETTERS } from '../../lib/constants';
import { toBanglaDigits } from '../../lib/bangladesh';
import { shuffleArray } from '../../lib/parser';

type SprintScope = 'all' | 'math' | 'english';

const BEST_KEY = 'prg_rapid_sprint_best_v1';
const DURATION_SECS = 60;

function readBestScores(): Record<SprintScope, number> {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return { all: 0, math: 0, english: 0 };
    const p = JSON.parse(raw) as Partial<Record<SprintScope, number>>;
    return {
      all: typeof p.all === 'number' ? p.all : 0,
      math: typeof p.math === 'number' ? p.math : 0,
      english: typeof p.english === 'number' ? p.english : 0,
    };
  } catch {
    return { all: 0, math: 0, english: 0 };
  }
}

function saveBestScore(scope: SprintScope, score: number): void {
  try {
    const cur = readBestScores();
    if (score > cur[scope]) {
      cur[scope] = score;
      localStorage.setItem(BEST_KEY, JSON.stringify(cur));
    }
  } catch {
    // ignore
  }
}

function matchesScope(q: Question, scope: SprintScope): boolean {
  if (scope === 'all') return true;
  const cat = (q.cat || '').toLowerCase();
  const text = (q.q || '').toLowerCase();
  if (scope === 'math') {
    return /গণিত|ম্যাথ|math|জ্যামিতি|পাটিগণিত|বীজগণিত|মানসিক দক্ষতা|mental/.test(cat + ' ' + text);
  }
  return /ইংরেজি|english|grammar|vocabulary|synonym|antonym|idiom/.test(cat + ' ' + text);
}

export interface RapidSprintGameProps {
  questions: Question[];
  onToast?: (msg: string) => void;
  onSaveSession?: (entry: HistoryEntry) => void;
}

export const RapidSprintGame: React.FC<RapidSprintGameProps> = ({
  questions,
  onToast,
  onSaveSession,
}) => {
  const [scope, setScope] = useState<SprintScope>('math');
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [deck, setDeck] = useState<Question[]>([]);
  const [idx, setIdx] = useState(0);
  const [secsLeft, setSecsLeft] = useState(DURATION_SECS);
  const [score, setScore] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [feedback, setFeedback] = useState<{ picked: number; ok: boolean } | null>(null);
  const [bestScores, setBestScores] = useState<Record<SprintScope, number>>(() => readBestScores());
  const timerRef = useRef<number | null>(null);
  const nextTimerRef = useRef<number | null>(null);

  const pools = useMemo(() => {
    const math = questions.filter((q) => matchesScope(q, 'math'));
    const english = questions.filter((q) => matchesScope(q, 'english'));
    return {
      math,
      english,
      all: questions,
    };
  }, [questions]);

  const clearTimers = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (nextTimerRef.current) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const finishGame = useCallback(
    (finalScore: number, activeScope: SprintScope, totalAttempted: number, totalCorrect: number, totalWrong: number) => {
      clearTimers();
      setPhase('done');
      const prevBest = readBestScores()[activeScope];
      if (finalScore > prevBest) {
        saveBestScore(activeScope, finalScore);
        setBestScores(readBestScores());
        onToast?.(`নতুন হাই-স্কোর! ${toBanglaDigits(finalScore)} পয়েন্ট`);
      }

      if (totalAttempted > 0) {
        const entry: HistoryEntry = {
          d: Date.now(),
          mode: 'practice',
          total: totalAttempted,
          c: totalCorrect,
          w: totalWrong,
          s: 0,
          score: finalScore,
          neg: 0,
          secs: DURATION_SECS,
          cm: { [`র‍্যাপিড স্প্রিন্ট (${activeScope})`]: [totalCorrect, totalAttempted] },
        };
        onSaveSession?.(entry);
      }
    },
    [clearTimers, onToast, onSaveSession],
  );

  const scoreRef = useRef(0);
  scoreRef.current = score;

  const startSprint = (chosenScope: SprintScope = scope) => {
    const rawPool = pools[chosenScope].length >= 5 ? pools[chosenScope] : pools.all;
    if (!rawPool.length) {
      onToast?.('প্রশ্নব্যাংকে কোনো প্রশ্ন পাওয়া যায়নি।');
      return;
    }
    clearTimers();
    setScope(chosenScope);
    setDeck(shuffleArray(rawPool));
    setIdx(0);
    setSecsLeft(DURATION_SECS);
    setScore(0);
    scoreRef.current = 0;
    setCorrect(0);
    setWrong(0);
    setCombo(0);
    setMaxCombo(0);
    setFeedback(null);
    setPhase('playing');

    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const remain = Math.max(0, DURATION_SECS - elapsed);
      setSecsLeft(remain);
      if (remain <= 0) {
        finishGame(scoreRef.current, chosenScope, correct + wrong, correct, wrong);
      }
    }, 250);
  };

  const currentQ = deck[idx % Math.max(1, deck.length)];

  const handlePick = (optIdx: number) => {
    if (phase !== 'playing' || !currentQ || feedback) return;
    const isOk = optIdx === currentQ.ans;
    setFeedback({ picked: optIdx, ok: isOk });
    let nextCorrect = correct;
    let nextWrong = wrong;
    if (isOk) {
      const nextCombo = combo + 1;
      const bonus = nextCombo >= 3 ? Math.min(3, Math.floor(nextCombo / 3)) : 0;
      const gained = 10 + bonus * 5;
      setScore((s) => {
        const next = s + gained;
        scoreRef.current = next;
        return next;
      });
      nextCorrect = correct + 1;
      setCorrect(nextCorrect);
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
    } else {
      nextWrong = wrong + 1;
      setWrong(nextWrong);
      setCombo(0);
    }

    nextTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      setIdx((i) => i + 1);
    }, isOk ? 240 : 520);
  };

  const scopeTabs: { id: SprintScope; label: string; count: number }[] = [
    { id: 'math', label: 'গণিত ও মানসিক', count: pools.math.length },
    { id: 'english', label: 'ইংরেজি', count: pools.english.length },
    { id: 'all', label: 'মিশ্র সব', count: pools.all.length },
  ];

  const timePct = Math.max(0, Math.min(100, (secsLeft / DURATION_SECS) * 100));

  return (
    <div className="space-y-4">
      {phase === 'ready' && (
        <div className="rounded-2xl border border-line bg-canvas/60 p-5 sm:p-6 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-deep text-[#f0d07a] shadow-sm">
            <Zap className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-xl font-extrabold text-ink">৬০ সেকেন্ডের র‍্যাপিড স্প্রিন্ট</h3>
            <p className="text-xs sm:text-sm text-ink-muted max-w-md mx-auto">
              ১ মিনিটে যত বেশি সম্ভব সঠিক উত্তর দিন! পরপর ৩টি সঠিক উত্তরে কম্বো বোনাস পয়েন্ট যোগ হবে।
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-lg mx-auto">
            {scopeTabs.map((t) => {
              const active = scope === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setScope(t.id)}
                  className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-ok-line bg-emerald-tint text-emerald-deep'
                      : 'border-line bg-surface text-ink hover:border-line-strong'
                  }`}
                >
                  <p className="text-xs font-bold">{t.label}</p>
                  <p className="text-[11px] text-ink-soft mt-0.5 tabular-nums">
                    হাই-স্কোর: {toBanglaDigits(bestScores[t.id])}
                  </p>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => startSprint(scope)}
            className="btn-primary h-11 px-6 text-sm"
          >
            <Play className="h-4 w-4" />
            স্প্রিন্ট শুরু করুন (৬০ সে.)
          </button>
        </div>
      )}

      {phase === 'playing' && currentQ && (
        <div className="space-y-4">
          {/* HUD */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-canvas p-3">
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-sm font-extrabold tabular-nums ${
                  secsLeft <= 10
                    ? 'bg-bad-bg text-bad border border-bad/30'
                    : 'bg-emerald-deep text-[#f0d07a]'
                }`}
              >
                <Timer className="h-4 w-4" />
                {toBanglaDigits(secsLeft)} সে.
              </span>
              <span className="text-sm font-extrabold text-ink tabular-nums">
                স্কোর: {toBanglaDigits(score)}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
              {combo >= 2 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-warn-bg border border-warn-line px-2 py-1 text-warn">
                  <Flame className="h-3.5 w-3.5" />
                  কম্বো x{toBanglaDigits(combo)}
                </span>
              )}
              <span className="text-emerald-deep">✓ {toBanglaDigits(correct)}</span>
              <span className="text-bad">✕ {toBanglaDigits(wrong)}</span>
            </div>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-line">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                secsLeft <= 10 ? 'bg-bad' : 'bg-emerald-brand'
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>

          {/* Question Card */}
          <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-ink-soft">
              <span>{currentQ.cat || 'সাধারণ'}</span>
              <span>প্রশ্ন #{toBanglaDigits(idx + 1)}</span>
            </div>
            <h4 className="text-base sm:text-lg font-bold text-ink leading-relaxed">
              {currentQ.q}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currentQ.opts.map((opt, oIdx) => {
                let tone =
                  'border-line bg-canvas/70 text-ink hover:border-emerald-brand/60 hover:bg-emerald-tint/30';
                if (feedback) {
                  if (oIdx === currentQ.ans) {
                    tone = 'border-ok-line bg-emerald-tint text-emerald-deep font-bold';
                  } else if (oIdx === feedback.picked && !feedback.ok) {
                    tone = 'border-bad bg-bad-bg text-bad';
                  } else {
                    tone = 'border-line/60 bg-canvas/40 text-ink-soft';
                  }
                }
                return (
                  <button
                    key={oIdx}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() => handlePick(oIdx)}
                    className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left text-sm transition-colors cursor-pointer ${tone}`}
                  >
                    <span className="font-extrabold shrink-0">
                      {OPTION_LETTERS[oIdx] || oIdx + 1})
                    </span>
                    <span className="leading-snug">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => finishGame(scoreRef.current, scope, correct + wrong, correct, wrong)}
              className="btn-secondary h-9 px-3.5 text-xs"
            >
              এখনই শেষ করুন
            </button>
          </div>
        </div>
      )}

      {phase === 'done' && (
        <div className="rounded-2xl border border-ok-line bg-emerald-tint/35 p-6 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-deep text-[#f0d07a]">
            <Trophy className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-2xl font-extrabold text-ink tabular-nums">
              {toBanglaDigits(score)} পয়েন্ট
            </h3>
            <p className="text-xs text-ink-muted mt-1 tabular-nums">
              এই বিভাগের সেরা স্কোর: {toBanglaDigits(bestScores[scope])}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 max-w-sm mx-auto">
            <div className="rounded-xl border border-line bg-surface p-3">
              <p className="text-lg font-extrabold text-emerald-deep tabular-nums">
                {toBanglaDigits(correct)}
              </p>
              <p className="text-[11px] text-ink-muted">সঠিক</p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <p className="text-lg font-extrabold text-bad tabular-nums">
                {toBanglaDigits(wrong)}
              </p>
              <p className="text-[11px] text-ink-muted">ভুল</p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <p className="text-lg font-extrabold text-warn tabular-nums">
                x{toBanglaDigits(maxCombo)}
              </p>
              <p className="text-[11px] text-ink-muted">সেরা কম্বো</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => startSprint(scope)}
              className="btn-primary h-10 px-5 text-sm"
            >
              <RotateCcw className="h-4 w-4" />
              আবার খেলুন
            </button>
            <button
              type="button"
              onClick={() => setPhase('ready')}
              className="btn-secondary h-10 px-4 text-sm"
            >
              বিষয় বদলান
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
