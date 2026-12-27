import React, { useMemo, useRef, useState } from 'react';
import { Check, Eye, RotateCcw, Sparkles, X } from 'lucide-react';
import type { Question } from '../../types';
import { OPTION_LETTERS } from '../../lib/constants';
import { toBanglaDigits } from '../../lib/bangladesh';
import { shuffleArray } from '../../lib/parser';

type DeckSource = 'bookmarks' | 'mistakes' | 'random';

const STATS_KEY = 'prg_swipe_revision_stats_v1';

function readReviewedTotal(): number {
  try {
    return parseInt(localStorage.getItem(STATS_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function bumpReviewedTotal(): number {
  try {
    const next = readReviewedTotal() + 1;
    localStorage.setItem(STATS_KEY, String(next));
    return next;
  } catch {
    return 0;
  }
}

export interface SwipeRevisionDeckProps {
  questions: Question[];
  bookmarkedIds: string[];
  mistakeIds: string[];
}

export const SwipeRevisionDeck: React.FC<SwipeRevisionDeckProps> = ({
  questions,
  bookmarkedIds,
  mistakeIds,
}) => {
  const [source, setSource] = useState<DeckSource>(() =>
    bookmarkedIds.length > 0 ? 'bookmarks' : mistakeIds.length > 0 ? 'mistakes' : 'random',
  );
  const [queue, setQueue] = useState<Question[]>(() => {
    const byId = new Map(questions.map((q) => [q.id, q]));
    if (bookmarkedIds.length > 0) {
      return bookmarkedIds.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q));
    }
    if (mistakeIds.length > 0) {
      return mistakeIds.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q));
    }
    return shuffleArray(questions).slice(0, 15);
  });
  const [revealed, setRevealed] = useState(false);
  const [knownCount, setKnownCount] = useState(0);
  const [reviewLaterCount, setReviewLaterCount] = useState(0);
  const [totalReviewed, setTotalReviewed] = useState(() => readReviewedTotal());
  const [dragX, setDragX] = useState(0);
  const pointerStartX = useRef<number | null>(null);

  const counts = useMemo(() => {
    const idSet = new Set(questions.map((q) => q.id));
    return {
      bookmarks: bookmarkedIds.filter((id) => idSet.has(id)).length,
      mistakes: mistakeIds.filter((id) => idSet.has(id)).length,
      random: Math.min(15, questions.length),
    };
  }, [questions, bookmarkedIds, mistakeIds]);

  const loadDeck = (nextSource: DeckSource) => {
    const byId = new Map(questions.map((q) => [q.id, q]));
    let nextQs: Question[] = [];
    if (nextSource === 'bookmarks') {
      nextQs = bookmarkedIds.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q));
    } else if (nextSource === 'mistakes') {
      nextQs = mistakeIds.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q));
    } else {
      nextQs = shuffleArray(questions).slice(0, 15);
    }
    setSource(nextSource);
    setQueue(nextQs);
    setRevealed(false);
    setKnownCount(0);
    setReviewLaterCount(0);
    setDragX(0);
  };

  const current = queue[0];

  const handleDecision = (known: boolean) => {
    if (!current) return;
    setDragX(0);
    setRevealed(false);
    setTotalReviewed(bumpReviewedTotal());

    if (known) {
      setKnownCount((c) => c + 1);
      setQueue((prev) => prev.slice(1));
    } else {
      setReviewLaterCount((c) => c + 1);
      setQueue((prev) => {
        const rest = prev.slice(1);
        // Re-insert slightly later so learner gets to recall it again
        const insertAt = Math.min(rest.length, 2);
        return [...rest.slice(0, insertAt), current, ...rest.slice(insertAt)];
      });
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartX.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null) return;
    const dx = e.clientX - pointerStartX.current;
    setDragX(Math.max(-160, Math.min(160, dx)));
  };

  const onPointerUp = () => {
    if (pointerStartX.current === null) return;
    pointerStartX.current = null;
    if (dragX > 75) {
      handleDecision(true);
    } else if (dragX < -75) {
      handleDecision(false);
    } else {
      setDragX(0);
    }
  };

  const swipeTint =
    dragX > 35
      ? 'border-ok-line bg-emerald-tint/65'
      : dragX < -35
        ? 'border-warn-line bg-warn-bg/65'
        : 'border-line-strong bg-surface';

  return (
    <div className="space-y-4">
      {/* Deck Source Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'bookmarks', label: `বুকমার্ক (${toBanglaDigits(counts.bookmarks)})` },
              { id: 'mistakes', label: `ভুল খাতা (${toBanglaDigits(counts.mistakes)})` },
              { id: 'random', label: `মিশ্র (${toBanglaDigits(counts.random)})` },
            ] as { id: DeckSource; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => loadDeck(item.id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                source === item.id
                  ? 'border-ok-line bg-emerald-deep text-white'
                  : 'border-line bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs font-bold tabular-nums text-ink-muted">
          <span className="text-emerald-deep">✓ {toBanglaDigits(knownCount)}</span>
          <span className="text-warn">↺ {toBanglaDigits(reviewLaterCount)}</span>
          <span className="hidden sm:inline">মোট রিভিশন: {toBanglaDigits(totalReviewed)}</span>
        </div>
      </div>

      {!current ? (
        <div className="rounded-2xl border border-ok-line bg-emerald-tint/45 p-6 text-center space-y-3">
          <Sparkles className="mx-auto h-8 w-8 text-emerald-deep" />
          <h3 className="text-lg font-extrabold text-ink">
            {knownCount > 0 ? 'সব কার্ড সফলভাবে রিভিশন হয়েছে!' : 'এই ডেকে কোনো প্রশ্ন নেই'}
          </h3>
          <p className="text-xs text-ink-muted">
            {knownCount > 0
              ? `আপনি ${toBanglaDigits(knownCount)}টি তথ্য মনে রেখেছেন।`
              : 'বুকমার্ক বা ভুল খাতায় প্রশ্ন থাকলে সেগুলো এখানে দেখাবে; অথবা মিশ্র প্রশ্ন বেছে নিন।'}
          </p>
          <button
            type="button"
            onClick={() => loadDeck(source === 'random' || counts[source] > 0 ? source : 'random')}
            className="btn-primary h-9 px-5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {counts[source] > 0 ? 'আবার শুরু করুন' : 'মিশ্র ডেক লোড করুন'}
          </button>
        </div>
      ) : (
        <div className="max-w-lg mx-auto space-y-4">
          <p className="text-center text-[11.5px] text-ink-soft">
            কার্ড ডানে সোয়াইপ করলে <strong className="text-emerald-deep">মনে আছে</strong>, বামে সোয়াইপ করলে <strong className="text-warn">আবার দেখব</strong> · বাকি {toBanglaDigits(queue.length)}টি
          </p>

          {/* Draggable Card */}
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{
              transform: `translateX(${dragX}px) rotate(${dragX * 0.04}deg)`,
              transition: pointerStartX.current === null ? 'transform 160ms ease' : 'none',
            }}
            className={`relative touch-none select-none rounded-3xl border-2 p-5 sm:p-6 shadow-md space-y-4 cursor-grab active:cursor-grabbing ${swipeTint}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-emerald-brand">
                {current.cat || 'সাধারণ'}
              </span>
              {dragX > 35 && (
                <span className="text-xs font-extrabold text-emerald-deep">✓ মনে আছে</span>
              )}
              {dragX < -35 && (
                <span className="text-xs font-extrabold text-warn">↺ আবার দেখব</span>
              )}
            </div>

            <h4 className="text-base sm:text-lg font-bold text-ink leading-relaxed">
              {current.q}
            </h4>

            {revealed ? (
              <div className="rounded-2xl border border-ok-line bg-emerald-tint/60 p-4 space-y-1.5">
                <p className="text-xs font-bold text-emerald-deep">
                  সঠিক উত্তর: {OPTION_LETTERS[current.ans] || current.ans + 1}) {current.opts[current.ans]}
                </p>
                {current.exp && (
                  <p className="text-xs text-ink-muted leading-relaxed">{current.exp}</p>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setRevealed(true);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-emerald-brand/50 bg-emerald-tint/25 py-3.5 text-xs font-bold text-emerald-deep hover:bg-emerald-tint/45 cursor-pointer"
              >
                <Eye className="h-4 w-4" />
                উত্তর ও ব্যাখ্যা দেখুন
              </button>
            )}
          </div>

          {/* Explicit Swipe Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleDecision(false)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-warn-line bg-warn-bg text-sm font-bold text-warn hover:brightness-95 cursor-pointer"
            >
              <X className="h-4 w-4" />
              আবার দেখব
            </button>
            <button
              type="button"
              onClick={() => handleDecision(true)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-emerald-deep text-sm font-bold text-white hover:bg-emerald-hover cursor-pointer"
            >
              <Check className="h-4 w-4" />
              মনে আছে
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
