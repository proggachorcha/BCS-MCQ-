import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { toBanglaDigits } from '../../lib/bangladesh';
import { shuffleArray } from '../../lib/parser';

type PackId = 'history' | 'authors' | 'science';

interface PairDef {
  id: string;
  left: string;
  right: string;
}

const PACKS: Record<PackId, { label: string; desc: string; pairs: PairDef[] }> = {
  history: {
    label: 'সাল ও ঘটনা',
    desc: 'বাংলাদেশ ও ইতিহাসের গুরুত্বপূর্ণ সাল মিলিয়ে নিন',
    pairs: [
      { id: 'h1', left: '১৯৫২', right: 'ভাষা আন্দোলন' },
      { id: 'h2', left: '১৯৫৪', right: 'যুক্তফ্রন্ট নির্বাচন' },
      { id: 'h3', left: '১৯৬৬', right: 'ছয় দফা দাবি' },
      { id: 'h4', left: '১৯৬৯', right: 'গণ-অভ্যুত্থান' },
      { id: 'h5', left: '১৯৭১', right: 'মহান মুক্তিযুদ্ধ' },
      { id: 'h6', left: '১৯৭২', right: 'সংবিধান কার্যকর' },
    ],
  },
  authors: {
    label: 'লেখক ও রচনা',
    desc: 'জনপ্রিয় লেখক ও তাঁদের কালজয়ী বইয়ের জোড়া খুঁজুন',
    pairs: [
      { id: 'a1', left: 'রবীন্দ্রনাথ ঠাকুর', right: 'গীতাঞ্জলি' },
      { id: 'a2', left: 'কাজী নজরুল ইসলাম', right: 'অগ্নিবীণা' },
      { id: 'a3', left: 'মাইকেল মধুসূদন', right: 'মেঘনাদবধ কাব্য' },
      { id: 'a4', left: 'জসীম উদ্দীন', right: 'নকশী কাঁথার মাঠ' },
      { id: 'a5', left: 'জীবনানন্দ দাশ', right: 'রূপসী বাংলা' },
      { id: 'a6', left: 'মানিক বন্দ্যোপাধ্যায়', right: 'পদ্মা নদীর মাঝি' },
    ],
  },
  science: {
    label: 'আবিষ্কার ও বিজ্ঞানী',
    desc: 'বিজ্ঞানের গুরুত্বপূর্ণ আবিষ্কারের জোড়া মিলান',
    pairs: [
      { id: 's1', left: 'পেনিসিলিন', right: 'আলেকজান্ডার ফ্লেমিং' },
      { id: 's2', left: 'আপেক্ষিকতা তত্ত্ব', right: 'আলবার্ট আইনস্টাইন' },
      { id: 's3', left: 'মহাকর্ষ সূত্র', right: 'আইজ্যাক নিউটন' },
      { id: 's4', left: 'রেডিয়াম', right: 'ম্যারি কুরি' },
      { id: 's5', left: 'টেলিফোন', right: 'গ্রাহাম বেল' },
      { id: 's6', left: 'বৈদ্যুতিক বাল্ব', right: 'টমাস এডিসন' },
    ],
  },
};

interface CardNode {
  cardId: string;
  pairId: string;
  label: string;
  kind: 'left' | 'right';
}

const BEST_KEY = 'prg_memory_match_best_v1';

function readBestMoves(): Partial<Record<PackId, number>> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}') as Partial<Record<PackId, number>>;
  } catch {
    return {};
  }
}

function saveBestMoves(pack: PackId, moves: number): void {
  try {
    const cur = readBestMoves();
    if (!cur[pack] || moves < cur[pack]!) {
      cur[pack] = moves;
      localStorage.setItem(BEST_KEY, JSON.stringify(cur));
    }
  } catch {
    // ignore
  }
}

export const MemoryMatchGame: React.FC = () => {
  const [pack, setPack] = useState<PackId>('history');
  const [seed, setSeed] = useState(0);
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [started, setStarted] = useState(false);
  const [bestMoves, setBestMoves] = useState<Partial<Record<PackId, number>>>(() => readBestMoves());
  const lockRef = useRef(false);

  const cards = useMemo<CardNode[]>(() => {
    const list: CardNode[] = [];
    PACKS[pack].pairs.forEach((p) => {
      list.push({ cardId: `${p.id}-L`, pairId: p.id, label: p.left, kind: 'left' });
      list.push({ cardId: `${p.id}-R`, pairId: p.id, label: p.right, kind: 'right' });
    });
    return shuffleArray(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack, seed]);

  const totalPairs = PACKS[pack].pairs.length;
  const completed = matched.length === totalPairs;

  useEffect(() => {
    if (!started || completed) return;
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [started, completed]);

  useEffect(() => {
    if (completed && moves > 0) {
      saveBestMoves(pack, moves);
      setBestMoves(readBestMoves());
    }
  }, [completed, moves, pack]);

  const resetBoard = (nextPack: PackId = pack) => {
    lockRef.current = false;
    setPack(nextPack);
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setElapsed(0);
    setStarted(false);
    setSeed((s) => s + 1);
  };

  const handleFlip = (card: CardNode) => {
    if (lockRef.current || completed) return;
    if (matched.includes(card.pairId) || flipped.includes(card.cardId)) return;
    if (!started) setStarted(true);

    const nextFlipped = [...flipped, card.cardId];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);
      const [firstId, secondId] = nextFlipped;
      const first = cards.find((c) => c.cardId === firstId);
      const second = cards.find((c) => c.cardId === secondId);
      if (first && second && first.pairId === second.pairId) {
        setMatched((prev) => [...prev, first.pairId]);
        setFlipped([]);
      } else {
        lockRef.current = true;
        window.setTimeout(() => {
          setFlipped([]);
          lockRef.current = false;
        }, 760);
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Pack Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(PACKS) as PackId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => resetBoard(id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                pack === id
                  ? 'border-ok-line bg-emerald-deep text-white'
                  : 'border-line bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              {PACKS[id].label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs font-bold tabular-nums text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            {toBanglaDigits(elapsed)} সে.
          </span>
          <span>চাল: {toBanglaDigits(moves)}</span>
          {bestMoves[pack] ? (
            <span className="inline-flex items-center gap-1 text-brass">
              <Trophy className="h-3.5 w-3.5" />
              সেরা: {toBanglaDigits(bestMoves[pack]!)} চাল
            </span>
          ) : null}
        </div>
      </div>

      <p className="text-xs text-ink-muted">{PACKS[pack].desc}</p>

      {/* Cards Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm:gap-3">
        {cards.map((card) => {
          const isMatched = matched.includes(card.pairId);
          const isOpen = isMatched || flipped.includes(card.cardId);
          return (
            <button
              key={card.cardId}
              type="button"
              onClick={() => handleFlip(card)}
              className={`min-h-[84px] sm:min-h-[96px] rounded-2xl border-2 p-2.5 text-center transition-all duration-150 flex flex-col items-center justify-center gap-1 cursor-pointer select-none ${
                isMatched
                  ? 'border-ok-line bg-emerald-tint text-emerald-deep shadow-xs'
                  : isOpen
                    ? card.kind === 'left'
                      ? 'border-brass bg-warn-bg text-ink'
                      : 'border-emerald-brand bg-surface text-ink'
                    : 'border-line-strong bg-emerald-deep text-[#f0d07a] hover:brightness-110 active:scale-[0.97]'
              }`}
            >
              {isOpen ? (
                <>
                  <span className="text-[10px] font-bold opacity-65">
                    {card.kind === 'left' ? 'সূত্র' : 'জোড়া'}
                  </span>
                  <span className="text-xs sm:text-[13px] font-bold leading-snug">
                    {card.label}
                  </span>
                </>
              ) : (
                <span className="text-xl font-extrabold opacity-80">?</span>
              )}
            </button>
          );
        })}
      </div>

      {completed ? (
        <div className="rounded-2xl border border-ok-line bg-emerald-tint/60 p-5 text-center space-y-2.5">
          <p className="inline-flex items-center gap-1.5 text-base font-extrabold text-emerald-deep">
            <Sparkles className="h-5 w-5" />
            অসাধারণ! সব {toBanglaDigits(totalPairs)}টি জোড়া মিলিয়েছেন!
          </p>
          <p className="text-xs text-ink-muted tabular-nums">
            মোট সময়: {toBanglaDigits(elapsed)} সেকেন্ড · মোট চাল: {toBanglaDigits(moves)}
          </p>
          <button
            type="button"
            onClick={() => resetBoard(pack)}
            className="btn-primary h-9 px-5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            আবার খেলুন
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 text-xs text-ink-soft">
          <span className="tabular-nums">
            মিলেছে: {toBanglaDigits(matched.length)} / {toBanglaDigits(totalPairs)} জোড়া
          </span>
          <button
            type="button"
            onClick={() => resetBoard(pack)}
            className="inline-flex items-center gap-1 font-semibold text-emerald-brand hover:underline cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            নতুন করে সাজান
          </button>
        </div>
      )}
    </div>
  );
};
