import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { toBanglaDigits } from '../../lib/bangladesh';
import { shuffleArray } from '../../lib/parser';
import {
  buildTimelineRounds,
  type BankTimelineEvent,
  type BankTimelineRound,
} from '../../lib/questionBankGames';
import type { Question } from '../../types';

type TimelineEvent = BankTimelineEvent;

const TIMELINE_ROUNDS: BankTimelineRound[] = [
  {
    id: 'bd-lib',
    title: 'বাংলাদেশের স্বাধীনতা ও রাজনৈতিক ইতিহাস',
    fromBank: false,
    events: [
      { id: 'e1', year: 1952, label: 'ভাষা আন্দোলন ও ২১শে ফেব্রুয়ারি' },
      { id: 'e2', year: 1954, label: 'যুক্তফ্রন্টের ঐতিহাসিক নির্বাচন' },
      { id: 'e3', year: 1966, label: 'ছয় দফা কর্মসূচি ঘোষণা' },
      { id: 'e4', year: 1969, label: 'গণ-অভ্যুত্থান' },
      { id: 'e5', year: 1971, label: 'মহান মুক্তিযুদ্ধ ও বিজয়' },
    ],
  },
  {
    id: 'british-in',
    title: 'ব্রিটিশ শাসনামল ও উপমহাদেশ',
    fromBank: false,
    events: [
      { id: 'b1', year: 1757, label: 'পলাশীর যুদ্ধ' },
      { id: 'b2', year: 1857, label: 'সিপাহী বিদ্রোহ' },
      { id: 'b3', year: 1905, label: 'বঙ্গভঙ্গ' },
      { id: 'b4', year: 1940, label: 'লাহোর প্রস্তাব' },
      { id: 'b5', year: 1947, label: 'দেশভাগ ও ব্রিটিশ শাসনের অবসান' },
    ],
  },
  {
    id: 'bd-modern',
    title: 'স্বাধীন বাংলাদেশের গুরুত্বপূর্ণ মাইলফলক',
    fromBank: false,
    events: [
      { id: 'm1', year: 1972, label: 'বাংলাদেশের সংবিধান কার্যকর' },
      { id: 'm2', year: 1974, label: 'জাতিসংঘের সদস্যপদ লাভ' },
      { id: 'm3', year: 1997, label: 'পার্বত্য চট্টগ্রাম শান্তিচুক্তি' },
      { id: 'm4', year: 1999, label: '২১শে ফেব্রুয়ারির আন্তর্জাতিক মাতৃভাষা স্বীকৃতি' },
      { id: 'm5', year: 2022, label: 'পদ্মা সেতু উদ্বোধন' },
    ],
  },
  {
    id: 'world-hist',
    title: 'বিশ্ব ইতিহাসের মোড় ঘোরানো ঘটনা',
    fromBank: false,
    events: [
      { id: 'w1', year: 1789, label: 'ফরাসি বিপ্লব' },
      { id: 'w2', year: 1914, label: 'প্রথম বিশ্বযুদ্ধ শুরু' },
      { id: 'w3', year: 1945, label: 'জাতিসংঘ প্রতিষ্ঠা' },
      { id: 'w4', year: 1969, label: 'মানুষের চাঁদে পদার্পণ' },
      { id: 'w5', year: 1989, label: 'বার্লিন প্রাচীরের পতন' },
    ],
  },
];

const BEST_KEY = 'prg_timeline_sort_best_v1';

function readBest(): number {
  try {
    return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

export interface TimelineSortGameProps {
  questions?: Question[];
}

export const TimelineSortGame: React.FC<TimelineSortGameProps> = ({ questions = [] }) => {
  const [roundIdx, setRoundIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest());
  const built = useMemo(
    () => buildTimelineRounds(questions, TIMELINE_ROUNDS),
    [questions],
  );
  const rounds = built.rounds;
  const round = rounds[roundIdx % rounds.length];

  const [order, setOrder] = useState<TimelineEvent[]>(() =>
    shuffleArray(round.events),
  );
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setOrder(shuffleArray(round.events));
    setChecked(false);
  }, [round.id, round.events]);

  const sortedYears = useMemo(
    () => [...round.events].sort((a, b) => a.year - b.year),
    [round],
  );

  const move = (index: number, delta: -1 | 1) => {
    if (checked) return;
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    setOrder((prev) => {
      const next = prev.slice();
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const correctPositions = order.filter((ev, i) => ev.id === sortedYears[i]?.id).length;

  const handleCheck = () => {
    if (checked) return;
    setChecked(true);
    const earned = correctPositions * 10 + (correctPositions === order.length ? 25 : 0);
    setScore((prev) => {
      const next = prev + earned;
      if (next > best) {
        setBest(next);
        try {
          localStorage.setItem(BEST_KEY, String(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const nextRound = (newIdx = roundIdx + 1) => {
    const nextR = rounds[newIdx % rounds.length];
    setRoundIdx(newIdx);
    setOrder(shuffleArray(nextR.events));
    setChecked(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-ink">
            টাইমলাইন সাজানো: {round.title}
          </h3>
          <p className="text-xs text-ink-muted">
            পুরোনো থেকে নতুন (সাল অনুযায়ী) সঠিক ক্রমে সাজাতে তীর বাটন ব্যবহার করুন ·{' '}
            <span className="font-semibold text-ink-soft">
              {round.fromBank
                ? `প্রশ্নব্যাংক (${toBanglaDigits(built.bankEventsCount)}টি সালভিত্তিক প্রশ্ন)`
                : 'নমুনা রাউন্ড'}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
          <span className="text-emerald-deep">স্কোর: {toBanglaDigits(score)}</span>
          <span className="inline-flex items-center gap-1 text-brass">
            <Trophy className="h-3.5 w-3.5" />
            সেরা: {toBanglaDigits(best)}
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        {order.map((ev, i) => {
          const isRight = checked && ev.id === sortedYears[i]?.id;
          const isWrong = checked && !isRight;
          return (
            <div
              key={ev.id}
              className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors ${
                isRight
                  ? 'border-ok-line bg-emerald-tint/65'
                  : isWrong
                    ? 'border-bad/40 bg-bad-bg/65'
                    : 'border-line bg-surface'
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-xs font-black text-[#f0d07a] tabular-nums">
                {toBanglaDigits(i + 1)}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-ink leading-snug">{ev.label}</p>
                {checked && (
                  <p className={`text-[11.5px] font-bold mt-0.5 tabular-nums ${isRight ? 'text-emerald-deep' : 'text-bad'}`}>
                    সাল: {toBanglaDigits(ev.year)}
                    {isWrong ? ` (সঠিক ক্রমে #${toBanglaDigits(sortedYears.findIndex((s) => s.id === ev.id) + 1)})` : ' ✓'}
                  </p>
                )}
              </div>
              {!checked && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                    aria-label="উপরে নিন"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-ink hover:border-emerald-brand disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={i === order.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label="নিচে নিন"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-ink hover:border-emerald-brand disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!checked ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setOrder(shuffleArray(round.events))}
            className="btn-secondary h-10 px-4 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            এলোমেলো করুন
          </button>
          <button type="button" onClick={handleCheck} className="btn-primary h-10 px-5 text-sm">
            <CheckCircle2 className="h-4 w-4" />
            ক্রম যাচাই করুন
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-ok-line bg-emerald-tint/45 p-4 text-center space-y-2.5">
          <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-deep">
            <Sparkles className="h-4 w-4" />
            {correctPositions === order.length
              ? 'নিখুঁত! সবগুলো ঘটনা সঠিক ক্রমে সাজিয়েছেন!'
              : `${toBanglaDigits(correctPositions)} / ${toBanglaDigits(order.length)}টি সঠিক অবস্থানে আছে!`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => nextRound(roundIdx)}
              className="btn-secondary h-9 px-4 text-xs"
            >
              আবার সাজান
            </button>
            <button
              type="button"
              onClick={() => nextRound(roundIdx + 1)}
              className="btn-primary h-9 px-5 text-xs"
            >
              পরের টাইমলাইন ›
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
