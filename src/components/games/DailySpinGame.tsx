import React, { useEffect, useMemo, useState } from 'react';
import { Gift, Play, Sparkles, Trophy } from 'lucide-react';
import type { HistoryEntry, Question } from '../../types';
import { OPTION_LETTERS } from '../../lib/constants';
import { getBangladeshDateKey, toBanglaDigits } from '../../lib/bangladesh';
import { shuffleArray } from '../../lib/parser';

const SPIN_STORAGE_KEY = 'prg_daily_spin_v1';

interface SpinRecord {
  date: string;
  cat: string;
  count: number;
  bonusXp: number;
  completed: boolean;
  totalBonusXp: number;
  sessionAwarded?: boolean;
}

const WHEEL_COLORS = [
  '#0b4634',
  '#b48327',
  '#156047',
  '#8c5a18',
  '#1b7a5b',
  '#704914',
];

function loadSpinRecord(): SpinRecord | null {
  try {
    const raw = localStorage.getItem(SPIN_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SpinRecord;
  } catch {
    return null;
  }
}

function saveSpinRecord(rec: SpinRecord): void {
  try {
    localStorage.setItem(SPIN_STORAGE_KEY, JSON.stringify(rec));
  } catch {
    // ignore
  }
}

export interface DailySpinGameProps {
  questions: Question[];
  onToast?: (msg: string) => void;
  onSaveSession?: (entry: HistoryEntry) => void;
}

export const DailySpinGame: React.FC<DailySpinGameProps> = ({
  questions,
  onToast,
  onSaveSession,
}) => {
  const todayKey = getBangladeshDateKey();
  const [record, setRecord] = useState<SpinRecord | null>(() => loadSpinRecord());
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);

  // Surprise quiz state
  const [quizActive, setQuizActive] = useState(false);
  const [quizQs, setQuizQs] = useState<Question[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [quizDone, setQuizDone] = useState(false);

  const slices = useMemo(() => {
    const counts = new Map<string, number>();
    questions.forEach((q) => {
      const c = (q.cat || 'সাধারণ').trim();
      counts.set(c, (counts.get(c) || 0) + 1);
    });
    const top = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name]) => name);
    if (top.length < 4) {
      return ['বাংলা', 'ইংরেজি', 'গণিত', 'সাধারণ জ্ঞান', 'বিজ্ঞান', 'মিশ্র কুইজ'];
    }
    return top;
  }, [questions]);

  const spunToday = record?.date === todayKey;
  const totalBonusXp = record?.totalBonusXp ?? 0;

  const handleSpin = () => {
    if (spinning || spunToday || !slices.length) return;
    setSpinning(true);
    const chosenIdx = Math.floor(Math.random() * slices.length);
    const sliceDeg = 360 / slices.length;
    // Align chosen slice center under top pointer (0deg)
    const targetOffset = 360 - (chosenIdx * sliceDeg + sliceDeg / 2);
    const extraSpins = 360 * 5;
    setRotation((prev) => prev + extraSpins + targetOffset);

    window.setTimeout(() => {
      const chosenCat = slices[chosenIdx];
      const countChoices = [5, 7, 10];
      const count = countChoices[Math.floor(Math.random() * countChoices.length)];
      const bonusXp = count * 5 + (Math.random() > 0.5 ? 20 : 10);
      const nextRec: SpinRecord = {
        date: todayKey,
        cat: chosenCat,
        count,
        bonusXp,
        completed: false,
        totalBonusXp: record?.totalBonusXp ?? 0,
      };
      setRecord(nextRec);
      saveSpinRecord(nextRec);
      setSpinning(false);
      onToast?.(
        `আজকের সারপ্রাইজ: ${chosenCat} (${toBanglaDigits(count)}টি প্রশ্ন · +${toBanglaDigits(bonusXp)} বোনাস XP)`,
      );
    }, 2800);
  };

  const startSurpriseQuiz = () => {
    if (!record || record.date !== todayKey) return;
    const matched = questions.filter((q) => (q.cat || 'সাধারণ').trim() === record.cat);
    const pool = matched.length >= record.count ? matched : questions;
    if (!pool.length) {
      onToast?.('প্রশ্নব্যাংক এখনো লোড হয়নি।');
      return;
    }
    setQuizQs(shuffleArray(pool).slice(0, record.count));
    setQIdx(0);
    setPicked(null);
    setCorrectCount(0);
    setQuizDone(false);
    setQuizActive(true);
  };

  const handleAnswer = (optIdx: number) => {
    if (picked !== null || !quizQs[qIdx]) return;
    setPicked(optIdx);
    if (optIdx === quizQs[qIdx].ans) {
      setCorrectCount((c) => c + 1);
    }
  };

  // Self-heal: If user completed the spin today but session was not yet credited
  useEffect(() => {
    if (record?.completed && !record.sessionAwarded) {
      const updated: SpinRecord = {
        ...record,
        sessionAwarded: true,
      };
      setRecord(updated);
      saveSpinRecord(updated);

      const c = Math.max(1, Math.min(record.count, 4));
      const entry: HistoryEntry = {
        d: Date.now(),
        mode: 'practice',
        total: record.count,
        c,
        w: Math.max(0, record.count - c),
        s: 0,
        score: c,
        neg: 0,
        secs: record.count * 12,
        cm: { [record.cat]: [c, record.count] },
      };
      onSaveSession?.(entry);
      onToast?.(
        `স্পিন বোনাস +${toBanglaDigits(record.bonusXp)} XP অ্যাকাউন্টে যুক্ত হয়েছে!`,
      );
    }
  }, [record, onSaveSession, onToast]);

  const handleNext = () => {
    if (qIdx + 1 >= quizQs.length) {
      setQuizDone(true);
      if (record && !record.completed) {
        const nextBonus = (record.totalBonusXp || 0) + record.bonusXp;
        const updated: SpinRecord = {
          ...record,
          completed: true,
          totalBonusXp: nextBonus,
          sessionAwarded: true,
        };
        setRecord(updated);
        saveSpinRecord(updated);

        const earnedC = correctCount;
        const totalQ = quizQs.length;
        const entry: HistoryEntry = {
          d: Date.now(),
          mode: 'practice',
          total: totalQ,
          c: earnedC,
          w: Math.max(0, totalQ - earnedC),
          s: 0,
          score: earnedC,
          neg: 0,
          secs: Math.max(15, totalQ * 12),
          cm: { [record.cat]: [earnedC, totalQ] },
        };
        onSaveSession?.(entry);
        onToast?.(
          `সারপ্রাইজ চ্যালেঞ্জ সম্পন্ন! +${toBanglaDigits(record.bonusXp)} বোনাস XP অ্যাকাউন্টে যুক্ত হয়েছে!`,
        );
      }
    } else {
      setQIdx((i) => i + 1);
      setPicked(null);
    }
  };

  // Build SVG wheel wedge paths
  const wedges = useMemo(() => {
    const cx = 130;
    const cy = 130;
    const r = 122;
    const step = (2 * Math.PI) / slices.length;
    return slices.map((label, i) => {
      const a0 = -Math.PI / 2 + i * step;
      const a1 = a0 + step;
      const x0 = cx + r * Math.cos(a0);
      const y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1);
      const y1 = cy + r * Math.sin(a1);
      const largeArc = step > Math.PI ? 1 : 0;
      const path = `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${largeArc} 1 ${x1} ${y1} Z`;
      const mid = a0 + step / 2;
      const tx = cx + 74 * Math.cos(mid);
      const ty = cy + 74 * Math.sin(mid);
      const deg = (mid * 180) / Math.PI;
      const shortLabel = label.length > 12 ? label.slice(0, 11) + '…' : label;
      return {
        label: shortLabel,
        path,
        color: WHEEL_COLORS[i % WHEEL_COLORS.length],
        tx,
        ty,
        deg,
      };
    });
  }, [slices]);

  if (quizActive && quizQs.length > 0 && !quizDone) {
    const cur = quizQs[qIdx];
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-emerald-deep">
            সারপ্রাইজ কুইজ · {record?.cat}
          </span>
          <span className="tabular-nums text-ink-muted">
            {toBanglaDigits(qIdx + 1)} / {toBanglaDigits(quizQs.length)}
          </span>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
          <h4 className="text-base sm:text-lg font-bold text-ink leading-relaxed">{cur.q}</h4>
          <div className="grid grid-cols-1 gap-2.5">
            {cur.opts.map((opt, idx) => {
              let tone =
                'border-line bg-canvas/70 text-ink hover:border-emerald-brand hover:bg-emerald-tint/30';
              if (picked !== null) {
                if (idx === cur.ans) {
                  tone = 'border-ok-line bg-emerald-tint text-emerald-deep font-bold';
                } else if (idx === picked) {
                  tone = 'border-bad bg-bad-bg text-bad';
                } else {
                  tone = 'border-line/60 bg-canvas/40 text-ink-soft';
                }
              }
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={picked !== null}
                  onClick={() => handleAnswer(idx)}
                  className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm cursor-pointer ${tone}`}
                >
                  <span className="font-extrabold shrink-0">{OPTION_LETTERS[idx] || idx + 1})</span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
              <p className="text-xs text-ink-muted flex-1">
                {cur.exp ? cur.exp : picked === cur.ans ? 'সঠিক উত্তর!' : 'পরেরটি চেষ্টা করুন।'}
              </p>
              <button type="button" onClick={handleNext} className="btn-primary h-9 px-4 text-xs shrink-0">
                {qIdx + 1 >= quizQs.length ? 'ফলাফল দেখুন' : 'পরের প্রশ্ন'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (quizDone && record) {
    return (
      <div className="rounded-2xl border border-ok-line bg-emerald-tint/45 p-6 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-deep text-[#f0d07a]">
          <Trophy className="h-7 w-7" />
        </div>
        <div>
          <h3 className="text-xl font-extrabold text-ink">
            আজকের সারপ্রাইজ চ্যালেঞ্জ সম্পন্ন!
          </h3>
          <p className="text-sm text-emerald-deep font-bold mt-1 tabular-nums">
            সঠিক: {toBanglaDigits(correctCount)} / {toBanglaDigits(quizQs.length)} · +{toBanglaDigits(record.bonusXp)} বোনাস XP
          </p>
          <p className="text-xs text-ink-muted mt-1 tabular-nums">
            মোট অর্জিত স্পিন বোনাস XP: {toBanglaDigits(totalBonusXp)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setQuizActive(false);
            setQuizDone(false);
          }}
          className="btn-primary h-10 px-6 text-xs sm:text-sm font-bold cursor-pointer"
        >
          চাকায় ফিরে যান
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)] gap-6 items-center">
      {/* Wheel Stage */}
      <div className="relative mx-auto flex flex-col items-center">
        <div
          className="z-10 -mb-2.5 h-0 w-0 border-l-[11px] border-r-[11px] border-t-[20px] border-l-transparent border-r-transparent border-t-[#f0d07a] drop-shadow"
          aria-hidden="true"
        />
        <svg
          viewBox="0 0 260 260"
          className="h-[250px] w-[250px] sm:h-[264px] sm:w-[264px] rounded-full shadow-lg border-4 border-brass/70"
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: spinning ? 'transform 2.7s cubic-bezier(0.17, 0.67, 0.14, 0.99)' : 'none',
          }}
        >
          {wedges.map((w, i) => (
            <g key={i}>
              <path d={w.path} fill={w.color} stroke="#f7f2e3" strokeWidth="2" />
              <text
                x={w.tx}
                y={w.ty}
                fill="#fdfaf2"
                fontSize="10.5"
                fontWeight="700"
                textAnchor="middle"
                dominantBaseline="middle"
                transform={`rotate(${w.deg}, ${w.tx}, ${w.ty})`}
              >
                {w.label}
              </text>
            </g>
          ))}
          <circle cx="130" cy="130" r="22" fill="#f7f2e3" stroke="#b48327" strokeWidth="3" />
          <circle cx="130" cy="130" r="7" fill="#0b4634" />
        </svg>
      </div>

      {/* Info & Action Panel */}
      <div className="surface-card rounded-2xl p-5 space-y-4 text-center md:text-left">
        <div className="inline-flex items-center gap-1.5 rounded-lg bg-warn-bg border border-warn-line px-2.5 py-1 text-[11px] font-bold text-warn">
          <Gift className="h-3.5 w-3.5" />
          মোট স্পিন বোনাস XP: {toBanglaDigits(totalBonusXp)}
        </div>

        <div className="space-y-1">
          <h3 className="text-xl font-extrabold text-ink">ডেইলি স্পিন ও সারপ্রাইজ চ্যালেঞ্জ</h3>
          <p className="text-xs sm:text-sm text-ink-muted">
            প্রতিদিন ১ বার চাকা ঘুরিয়ে র‍্যান্ডম কোনো বিষয়ের ৫–১০টি প্রশ্নের কুইজ ও বোনাস XP জিতে নিন।
          </p>
        </div>

        {!spunToday ? (
          <button
            type="button"
            disabled={spinning}
            onClick={handleSpin}
            className="btn-primary h-11 px-6 text-sm w-full md:w-auto"
          >
            <Sparkles className="h-4 w-4" />
            {spinning ? 'চাকা ঘুরছে…' : 'আজকের চাকা ঘোরান!'}
          </button>
        ) : (
          <div className="rounded-xl border border-ok-line bg-emerald-tint/55 p-4 space-y-2.5">
            <p className="text-xs font-semibold text-emerald-deep">আজকের সারপ্রাইজ বিষয়</p>
            <p className="text-lg font-extrabold text-ink">{record.cat}</p>
            <p className="text-xs text-ink-muted tabular-nums">
              {toBanglaDigits(record.count)}টি প্রশ্ন · বোনাস +{toBanglaDigits(record.bonusXp)} XP
            </p>
            {record.completed ? (
              <p className="text-xs font-bold text-emerald-deep">
                ✓ আজকের চ্যালেঞ্জ সম্পন্ন! আগামীকাল আবার নতুন স্পিন পাবেন।
              </p>
            ) : (
              <button
                type="button"
                onClick={startSurpriseQuiz}
                className="btn-primary h-10 px-5 text-xs"
              >
                <Play className="h-4 w-4" />
                সারপ্রাইজ কুইজ শুরু করুন
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
