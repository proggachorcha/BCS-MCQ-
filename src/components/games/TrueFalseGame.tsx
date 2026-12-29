import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flame, Play, RotateCcw, Timer, Trophy, X, Zap } from 'lucide-react';
import { toBanglaDigits } from '../../lib/bangladesh';
import { buildTrueFalseDeck, type BankTfStatement } from '../../lib/questionBankGames';
import type { Question } from '../../types';

interface TfStatement {
  text: string;
  answer: boolean;
  note: string;
}

const STATEMENTS: TfStatement[] = [
  { text: 'বাংলাদেশের সংবিধান কার্যকর হয় ১৬ ডিসেম্বর ১৯৭২ সালে।', answer: true, note: 'গণপরিষদে গৃহীত হয় ৪ নভেম্বর ১৯৭২ এবং কার্যকর হয় ১৬ ডিসেম্বর ১৯৭২।' },
  { text: 'বাংলাদেশের জাতীয় সংসদের আসন সংখ্যা ৩০০টি (সংরক্ষিত মহিলা আসনসহ)।', answer: false, note: 'মোট ৩৫০টি আসন (৩০০ সাধারণ + ৫০ সংরক্ষিত)।' },
  { text: 'রবীন্দ্রনাথ ঠাকুর ১৯১৩ সালে সাহিত্যে নোবেল পুরস্কার লাভ করেন।', answer: true, note: 'গীতাঞ্জলি (Song Offerings) কাব্যের জন্য।' },
  { text: 'পৃথিবীর দীর্ঘতম নদী আমাজন।', answer: false, note: 'দীর্ঘতম নীলনদ; প্রশস্ততম/জলপ্রবাহে বৃহত্তম আমাজন।' },
  { text: 'মানবদেহের সবচেয়ে বড় গ্রন্থি যকৃত (Liver)।', answer: true, note: 'এটি পিত্তরস নিঃসরণ করে ও বিপাকে সাহায্য করে।' },
  { text: 'সুন্দরবন ১৯৯৭ সালে ইউনেস্কো বিশ্ব ঐতিহ্যবাহী স্থান হিসেবে স্বীকৃতি পায়।', answer: true, note: 'এটি ৭৯৮তম বিশ্ব ঐতিহ্য।' },
  { text: 'মুক্তিযুদ্ধের সময় বাংলাদেশকে ১০টি সেক্টরে ভাগ করা হয়েছিল।', answer: false, note: 'মোট ১১টি সেক্টরে ভাগ করা হয়েছিল।' },
  { text: 'রক্তের লাল রঙের জন্য হিমোগ্লোবিন দায়ী।', answer: true, note: 'হিমোগ্লোবিনে আয়রন থাকে যা অক্সিজেন বহন করে।' },
  { text: 'জাতিসংঘের সদর দপ্তর জেনেভায় অবস্থিত।', answer: false, note: 'জাতিসংঘের সদর দপ্তর নিউইয়র্ক শহরে।' },
  { text: 'কাজী নজরুল ইসলামের প্রথম কাব্যগ্রন্থ "অগ্নিবীণা"।', answer: true, note: 'প্রকাশিত হয় ১৯২২ সালে।' },
  { text: 'শব্দের বেগ শূন্য মাধ্যমে সবচেয়ে বেশি।', answer: false, note: 'শূন্য মাধ্যমে শব্দ চলতে পারে না; কঠিন মাধ্যমে বেগ সবচেয়ে বেশি।' },
  { text: 'বাংলাদেশের বৃহত্তম জেলা রাঙামাটি।', answer: true, note: 'আয়তনের দিক থেকে রাঙামাটি সবচেয়ে বড় জেলা।' },
  { text: 'ভিটামিন সি-এর অভাবে রাতকানা রোগ হয়।', answer: false, note: 'রাতকানা হয় ভিটামিন এ-এর অভাবে; ভিটামিন সি-এর অভাবে স্কার্ভি হয়।' },
  { text: 'ভাষা আন্দোলনে প্রথম শহিদ মিনার তৈরি হয় ১৯৫২ সালের ২৩ ফেব্রুয়ারি।', answer: true, note: 'ঢাকা মেডিকেল কলেজের ছাত্ররা এটি নির্মাণ করেন।' },
];

const SECS_PER_Q = 5;
const BEST_KEY = 'prg_lightning_tf_best_v1';

function readBest(): number {
  try {
    return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

export interface TrueFalseGameProps {
  questions?: Question[];
}

export const TrueFalseGame: React.FC<TrueFalseGameProps> = ({ questions = [] }) => {
  const initialBuild = useMemo(
    () => buildTrueFalseDeck(questions, STATEMENTS, 16),
    [questions],
  );
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [deck, setDeck] = useState<BankTfStatement[]>(() => initialBuild.deck);
  const [idx, setIdx] = useState(0);
  const [secsLeft, setSecsLeft] = useState(SECS_PER_Q);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => readBest());
  const [feedback, setFeedback] = useState<{ ok: boolean; timeout?: boolean } | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const current = deck[idx];

  const handleAnswer = useCallback(
    (choice: boolean | null) => {
      if (feedback || phase !== 'playing' || !current) return;
      stopTimer();
      const ok = choice !== null && choice === current.answer;
      setFeedback({ ok, timeout: choice === null });

      if (ok) {
        setStreak((s) => {
          const next = s + 1;
          setBestStreak((b) => Math.max(b, next));
          setScore((sc) => {
            const nextSc = sc + 10 + Math.min(10, (next - 1) * 2);
            if (nextSc > bestScore) {
              setBestScore(nextSc);
              try {
                localStorage.setItem(BEST_KEY, String(nextSc));
              } catch {
                // ignore
              }
            }
            return nextSc;
          });
          return next;
        });
      } else {
        setStreak(0);
      }
    },
    [bestScore, current, feedback, phase, stopTimer],
  );

  useEffect(() => {
    if (phase !== 'playing' || feedback) return;
    setSecsLeft(SECS_PER_Q);
    const start = Date.now();
    timerRef.current = window.setInterval(() => {
      const remain = SECS_PER_Q - (Date.now() - start) / 1000;
      if (remain <= 0) {
        setSecsLeft(0);
        handleAnswer(null);
      } else {
        setSecsLeft(remain);
      }
    }, 100);
    return stopTimer;
  }, [phase, idx, feedback, handleAnswer, stopTimer]);

  useEffect(() => {
    if (phase === 'ready') {
      setDeck(initialBuild.deck);
    }
  }, [initialBuild, phase]);

  const startGame = () => {
    const fresh = buildTrueFalseDeck(questions, STATEMENTS, 16);
    setDeck(fresh.deck);
    setIdx(0);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setFeedback(null);
    setPhase('playing');
  };

  const nextQ = () => {
    if (idx + 1 >= deck.length) {
      stopTimer();
      setPhase('done');
    } else {
      setFeedback(null);
      setIdx((i) => i + 1);
    }
  };

  const pct = Math.max(0, Math.min(100, (secsLeft / SECS_PER_Q) * 100));

  return (
    <div className="space-y-4">
      {phase === 'ready' && (
        <div className="rounded-2xl border border-line bg-canvas/60 p-6 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-deep text-[#f0d07a]">
            <Zap className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-xl font-extrabold text-ink">ট্রু/ফলস বজ্রপাত</h3>
            <p className="text-xs sm:text-sm text-ink-muted max-w-md mx-auto">
              প্রতিটি তথ্যে মাত্র ৫ সেকেন্ড সময়! দ্রুত “সত্য” না “মিথ্যা” ট্যাপ করে টানা স্ট্রিক তৈরি করুন।
            </p>
            <p className="text-xs font-bold text-brass tabular-nums">
              সর্বোচ্চ স্কোর: {toBanglaDigits(bestScore)}
            </p>
            <p className="text-[11px] font-semibold text-ink-soft">
              {initialBuild.usingBank
                ? `প্রশ্নব্যাংক থেকে ${toBanglaDigits(initialBuild.bankPoolSize)}টি প্রশ্ন প্রস্তুত`
                : 'প্রশ্নব্যাংকে পর্যাপ্ত প্রশ্ন না থাকায় নমুনা সেট চালু আছে'}
            </p>
          </div>
          <button type="button" onClick={startGame} className="btn-primary h-11 px-6 text-sm">
            <Play className="h-4 w-4" />
            খেলা শুরু করুন
          </button>
        </div>
      )}

      {phase === 'playing' && current && (
        <div className="space-y-4 max-w-xl mx-auto">
          <div className="flex items-center justify-between gap-2 text-xs font-bold tabular-nums">
            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-deep px-3 py-1.5 text-[#f0d07a]">
              <Timer className="h-3.5 w-3.5" />
              {toBanglaDigits(Math.ceil(secsLeft))} সে.
            </span>
            <span className="inline-flex items-center gap-1 text-warn">
              <Flame className="h-3.5 w-3.5" />
              স্ট্রিক: {toBanglaDigits(streak)}
            </span>
            <span className="text-emerald-deep">স্কোর: {toBanglaDigits(score)}</span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-line">
            <div
              className={`h-full rounded-full transition-all duration-100 ${
                secsLeft <= 2 ? 'bg-bad' : 'bg-brass'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="surface-card rounded-3xl p-6 text-center space-y-5">
            <p className="text-[11px] font-bold text-ink-soft tabular-nums">
              বিবৃতি {toBanglaDigits(idx + 1)} / {toBanglaDigits(deck.length)}
              {current.category ? ` · ${current.category}` : current.fromBank ? ' · প্রশ্নব্যাংক' : ' · নমুনা'}
            </p>
            <h4 className="text-base sm:text-xl font-bold text-ink leading-relaxed">
              “{current.text}”
            </h4>

            {!feedback ? (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleAnswer(true)}
                  className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-emerald-deep text-sm font-extrabold text-white hover:bg-emerald-hover active:scale-95 transition-transform cursor-pointer"
                >
                  <Check className="h-4.5 w-4.5" />
                  সত্য
                </button>
                <button
                  type="button"
                  onClick={() => handleAnswer(false)}
                  className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl border-2 border-bad/45 bg-bad-bg text-sm font-extrabold text-bad hover:brightness-95 active:scale-95 transition-transform cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                  মিথ্যা
                </button>
              </div>
            ) : (
              <div
                className={`rounded-2xl border p-4 space-y-2 ${
                  feedback.ok
                    ? 'border-ok-line bg-emerald-tint/60'
                    : 'border-bad/30 bg-bad-bg'
                }`}
              >
                <p className={`text-sm font-extrabold ${feedback.ok ? 'text-emerald-deep' : 'text-bad'}`}>
                  {feedback.ok
                    ? '✓ সঠিক!'
                    : feedback.timeout
                      ? `সময় শেষ! সঠিক উত্তর: ${current.answer ? 'সত্য' : 'মিথ্যা'}`
                      : `ভুল! সঠিক উত্তর: ${current.answer ? 'সত্য' : 'মিথ্যা'}`}
                </p>
                <p className="text-xs text-ink-muted">{current.note}</p>
                <button type="button" onClick={nextQ} className="btn-primary h-9 px-5 text-xs mt-1">
                  {idx + 1 >= deck.length ? 'ফলাফল দেখুন' : 'পরেরটি ›'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {phase === 'done' && (
        <div className="rounded-2xl border border-ok-line bg-emerald-tint/45 p-6 text-center space-y-4">
          <Trophy className="mx-auto h-10 w-10 text-brass" />
          <div>
            <h3 className="text-2xl font-extrabold text-ink tabular-nums">
              {toBanglaDigits(score)} পয়েন্ট
            </h3>
            <p className="text-xs text-ink-muted mt-1 tabular-nums">
              সেরা টানা স্ট্রিক: {toBanglaDigits(bestStreak)} · অল-টাইম সেরা: {toBanglaDigits(bestScore)}
            </p>
          </div>
          <button type="button" onClick={startGame} className="btn-primary h-10 px-5 text-xs">
            <RotateCcw className="h-3.5 w-3.5" />
            আবার খেলুন
          </button>
        </div>
      )}
    </div>
  );
};
