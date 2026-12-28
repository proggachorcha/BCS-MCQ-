import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  Layers,
  List,
  RotateCcw,
  Shuffle,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { OPTION_LETTERS } from '../lib/constants';
import { shuffleArray } from '../lib/parser';
import type { Question, ReportMistakeTarget } from '../types';
import { MathText } from './MathText';

interface FlashcardModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  categoryLabel?: string;
  onReportMistake?: (target: ReportMistakeTarget) => void;
}

export const FlashcardModal: React.FC<FlashcardModalProps> = ({
  open,
  onClose,
  questions,
  categoryLabel,
  onReportMistake,
}) => {
  const [shuffled, setShuffled] = useState(false);
  const [viewMode, setViewMode] = useState<'card' | 'oneliner'>('card');
  const [reviewOnlyMode, setReviewOnlyMode] = useState(false);
  const [deck, setDeck] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [knownIds, setKnownIds] = useState<Record<string, true>>({});
  const [reviewIds, setReviewIds] = useState<Record<string, true>>({});
  const [finished, setFinished] = useState(false);

  // Touch horizontal swipe tracking for mobile cards
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [swipeDx, setSwipeDx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Initialize deck whenever modal opens
  useEffect(() => {
    if (!open) return;
    const initial = shuffled ? shuffleArray(questions) : questions.slice();
    setDeck(initial);
    setReviewOnlyMode(false);
    setIndex(0);
    setRevealed(false);
    setShowOptions(false);
    setKnownIds({});
    setReviewIds({});
    setFinished(false);
    setSwipeDx(0);
    setIsDragging(false);
  }, [open, questions, shuffled]);

  const currentCard = deck[index] || null;
  const knownCount = useMemo(() => Object.keys(knownIds).length, [knownIds]);
  const reviewCount = useMemo(() => Object.keys(reviewIds).length, [reviewIds]);

  const goNext = () => {
    setSwipeDx(0);
    setIsDragging(false);
    if (index + 1 >= deck.length) {
      setFinished(true);
      return;
    }
    setIndex((i) => i + 1);
    setRevealed(false);
    setShowOptions(false);
  };

  const goPrev = () => {
    setSwipeDx(0);
    setIsDragging(false);
    if (finished) {
      setFinished(false);
      setIndex(Math.max(0, deck.length - 1));
      setRevealed(false);
      setShowOptions(false);
      return;
    }
    if (index <= 0) return;
    setIndex((i) => i - 1);
    setRevealed(false);
    setShowOptions(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      } else if (viewMode === 'card' && e.key === 'ArrowRight') {
        goNext();
      } else if (viewMode === 'card' && e.key === 'ArrowLeft') {
        goPrev();
      } else if (viewMode === 'card' && (e.key === ' ' || e.key === 'Enter') && !finished) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON') return;
        e.preventDefault();
        setRevealed((r) => !r);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const handleMarkKnown = () => {
    if (!currentCard) return;
    setKnownIds((prev) => ({ ...prev, [currentCard.id]: true }));
    setReviewIds((prev) => {
      if (!prev[currentCard.id]) return prev;
      const copy = { ...prev };
      delete copy[currentCard.id];
      return copy;
    });
    goNext();
  };

  const handleMarkReview = () => {
    if (!currentCard) return;
    setReviewIds((prev) => ({ ...prev, [currentCard.id]: true }));
    setKnownIds((prev) => {
      if (!prev[currentCard.id]) return prev;
      const copy = { ...prev };
      delete copy[currentCard.id];
      return copy;
    });
    goNext();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    const dy = e.touches[0].clientY - touchStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(dx) > 10) {
      setSwipeDx(Math.max(-140, Math.min(140, dx)));
    }
  };

  const handleTouchEnd = () => {
    const threshold = 68;
    const finalDx = swipeDx;
    touchStartRef.current = null;
    setIsDragging(false);
    setSwipeDx(0);
    if (finalDx >= threshold) {
      handleMarkKnown();
    } else if (finalDx <= -threshold) {
      handleMarkReview();
    }
  };

  const handleRestartAll = () => {
    const base = shuffled ? shuffleArray(questions) : questions.slice();
    setDeck(base);
    setReviewOnlyMode(false);
    setIndex(0);
    setRevealed(false);
    setShowOptions(false);
    setKnownIds({});
    setReviewIds({});
    setFinished(false);
    setSwipeDx(0);
  };

  const handleStartReviewOnly = () => {
    const missedDeck = questions.filter((q) => reviewIds[q.id]);
    if (!missedDeck.length) return;
    setDeck(shuffled ? shuffleArray(missedDeck) : missedDeck);
    setReviewOnlyMode(true);
    setIndex(0);
    setRevealed(false);
    setShowOptions(false);
    setFinished(false);
    setSwipeDx(0);
  };

  const progressPct =
    deck.length > 0
      ? Math.round(((finished ? deck.length : index + 1) / deck.length) * 100)
      : 0;

  const swipeCue =
    swipeDx > 24 ? 'known' : swipeDx < -24 ? 'review' : null;

  const modalUi = (
    <div
      className="modal-sheet-backdrop z-[80] bg-[#061811]/80"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="ফ্ল্যাশকার্ড রিভিশন"
    >
      <div className="modal-sheet-panel flex max-h-[92dvh] sm:max-h-[calc(100dvh-40px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="modal-sheet-handle shrink-0" />
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep">
              <Layers className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-ink">
                ফ্ল্যাশকার্ড রিভিশন {reviewOnlyMode ? '(পুনরায় দেখার তালিকা)' : ''}
              </h3>
              <p className="truncate text-[11.5px] text-ink-muted tabular-nums">
                {categoryLabel || 'সকল বিষয়'} · মোট {toBanglaDigits(deck.length)}টি কার্ড
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'card' ? 'oneliner' : 'card'))}
              className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[11.5px] font-bold transition cursor-pointer whitespace-nowrap ${
                viewMode === 'oneliner'
                  ? 'border-emerald-brand bg-emerald-tint text-emerald-deep dark:text-[#7de0b7]'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
              title="কার্ড বা ওয়ান-লাইনার মোড"
            >
              <List className="h-3.5 w-3.5" />
              {viewMode === 'oneliner' ? 'কার্ড মোড' : 'ওয়ান-লাইনার'}
            </button>
            <button
              type="button"
              onClick={() => setShuffled((s) => !s)}
              className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[11.5px] font-bold transition cursor-pointer whitespace-nowrap ${
                shuffled
                  ? 'border-emerald-brand bg-emerald-tint text-emerald-deep dark:text-[#7de0b7]'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
              title="কার্ড এলোমেলো করুন"
            >
              <Shuffle className="h-3.5 w-3.5" />
              এলোমেলো
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Status & Progress Bar (Card Mode) */}
        {deck.length > 0 && viewMode === 'card' && (
          <div className="border-b border-line bg-canvas px-4 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-ink tabular-nums">
                কার্ড {toBanglaDigits(Math.min(index + 1, deck.length))} /{' '}
                {toBanglaDigits(deck.length)}
              </span>
              <div className="flex items-center gap-3 text-[11.5px] font-semibold tabular-nums">
                <span className="text-ok">মনে আছে: {toBanglaDigits(knownCount)}</span>
                <span className="text-warn">আবার দেখবো: {toBanglaDigits(reviewCount)}</span>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className="h-full rounded-full bg-emerald-brand transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Main Card / One-liner Stage */}
        <div className="min-h-0 flex-1 overflow-auto bg-canvas p-4 sm:p-5">
          {!deck.length ? (
            <div className="rounded-2xl border border-line bg-surface p-10 text-center space-y-2.5">
              <Layers className="mx-auto h-8 w-8 text-ink-soft" />
              <p className="text-sm font-bold text-ink">
                রিভিশনের জন্য কোনো প্রশ্ন পাওয়া যায়নি।
              </p>
              <p className="text-xs text-ink-muted">
                বিষয় বা সার্চ ফিল্টার পরিবর্তন করে পুনরায় ফ্ল্যাশকার্ড খুলুন।
              </p>
            </div>
          ) : viewMode === 'oneliner' ? (
            <div className="space-y-2.5">
              {deck.slice(0, 200).map((item, idx) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-line bg-surface p-3.5 sm:p-4 space-y-2 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[11.5px] font-semibold text-ink-muted tabular-nums">
                        <span className="font-bold text-emerald-deep dark:text-[#7de0b7]">
                          {toBanglaDigits(idx + 1)}.
                        </span>{' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="text-brass font-bold">{item.cat}</span>
                      </p>
                      <h4 className="text-sm sm:text-[15px] font-bold leading-snug text-ink whitespace-pre-wrap">
                        <MathText text={item.q} cat={item.cat} />
                      </h4>
                    </div>
                    {onReportMistake && (
                      <button
                        type="button"
                        onClick={() =>
                          onReportMistake({
                            questionId: item.id,
                            questionCat: item.cat,
                            questionText: item.q,
                            questionRef: `ওয়ান-লাইনার · ${item.cat} · #${idx + 1}`,
                            source: 'library',
                          })
                        }
                        className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-bad-bg hover:text-bad cursor-pointer"
                        title="ভুল রিপোর্ট"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="rounded-lg border border-ok-line bg-ok-bg px-3 py-1.5 text-xs font-bold text-ok">
                    উত্তর:{' '}
                    <MathText
                      text={item.opts[item.ans] || ''}
                      cat={item.cat}
                    />
                  </div>
                  {item.exp && (
                    <div className="rounded-lg border border-brass-line bg-brass-tint px-3 py-1.5 text-xs leading-relaxed text-ink whitespace-pre-wrap">
                      <span className="font-bold text-[#7c5308] dark:text-brass">ব্যাখ্যা: </span>
                      <MathText text={item.exp} cat={item.cat} />
                    </div>
                  )}
                </article>
              ))}
              {deck.length > 200 && (
                <p className="text-center text-xs text-ink-muted py-2">
                  প্রথম {toBanglaDigits(200)}টি ওয়ান-লাইনার দেখানো হয়েছে — বিষয় ফিল্টার করে পড়ুন।
                </p>
              )}
            </div>
          ) : finished ? (
            <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8 text-center shadow-sm space-y-5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-tint text-emerald-deep">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-ink">
                  রিভিশন সেশন সম্পন্ন হয়েছে!
                </h4>
                <p className="mt-1 text-xs text-ink-muted tabular-nums">
                  মোট {toBanglaDigits(deck.length)}টি প্রশ্ন রিভিশন দিয়েছেন।
                </p>
              </div>

              <div className="mx-auto grid max-w-sm grid-cols-2 gap-3 text-center">
                <div className="rounded-xl border border-ok-line bg-ok-bg p-3">
                  <div className="text-[11px] font-semibold text-ok">মনে আছে</div>
                  <div className="mt-1 text-2xl font-bold text-ok tabular-nums">
                    {toBanglaDigits(knownCount)}
                  </div>
                </div>
                <div className="rounded-xl border border-warn-line bg-warn-bg p-3">
                  <div className="text-[11px] font-semibold text-warn">আবার দেখার বাকি</div>
                  <div className="mt-1 text-2xl font-bold text-warn tabular-nums">
                    {toBanglaDigits(reviewCount)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {reviewCount > 0 && (
                  <button
                    type="button"
                    onClick={handleStartReviewOnly}
                    className="btn-brass h-10 px-4 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    বাকি {toBanglaDigits(reviewCount)}টি আবার দেখুন
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRestartAll}
                  className="btn-primary h-10 px-4 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  শুরু থেকে পড়ুন
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary h-10 px-4 text-xs"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          ) : currentCard ? (
            <div className="space-y-2.5">
              {/* Mobile Swipe Live Feedback Pill */}
              <div className="flex items-center justify-between text-[11px] text-ink-soft px-1 sm:hidden">
                <span className={swipeCue === 'review' ? 'font-bold text-warn' : ''}>
                  ← আবার দেখবো
                </span>
                <span>ট্যাপ: উল্টান · সোয়াইপ: সিদ্ধান্ত</span>
                <span className={swipeCue === 'known' ? 'font-bold text-ok' : ''}>
                  মনে আছে →
                </span>
              </div>

              <div
                className="flashcard-scene select-none"
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                style={{
                  transform: `translate3d(${swipeDx}px, 0, 0) rotate(${swipeDx * 0.035}deg)`,
                  transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <div
                  className={`flashcard-inner ${revealed ? 'is-flipped' : ''}`}
                  style={{ display: 'grid' }}
                >
                  {/* FRONT FACE (Question) */}
                  <div
                    onClick={() => setRevealed(true)}
                    style={{ gridArea: '1 / 1' }}
                    className={`flashcard-face cursor-pointer rounded-2xl border bg-surface p-5 sm:p-7 shadow-[0_12px_30px_-14px_rgba(6,78,59,0.22)] flex flex-col justify-between gap-5 transition-colors ${
                      swipeCue === 'known'
                        ? 'border-ok ring-2 ring-ok/30'
                        : swipeCue === 'review'
                          ? 'border-warn ring-2 ring-warn/30'
                          : 'border-line hover:border-emerald-brand/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 text-ink-muted min-w-0">
                        <span className="font-bold text-emerald-deep dark:text-[#7de0b7] truncate">
                          {currentCard.cat}
                        </span>
                        {knownIds[currentCard.id] && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-ok">মনে আছে ✓</span>
                          </>
                        )}
                        {reviewIds[currentCard.id] && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-warn">আবার দেখবো</span>
                          </>
                        )}
                      </div>

                      {onReportMistake && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onReportMistake({
                              questionId: currentCard.id,
                              questionCat: currentCard.cat,
                              questionText: currentCard.q,
                              questionRef: `ফ্ল্যাশকার্ড · ${currentCard.cat} · #${index + 1}`,
                              source: 'library',
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-ink-soft hover:bg-bad-bg hover:text-bad"
                        >
                          <Flag className="h-3 w-3" />
                          রিপোর্ট
                        </button>
                      )}
                    </div>

                    <div className="min-h-[130px] flex flex-col justify-center">
                      <h4 className="text-lg sm:text-xl font-bold leading-relaxed text-ink whitespace-pre-wrap">
                        <MathText text={currentCard.q} cat={currentCard.cat} />
                      </h4>
                    </div>

                    <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-brand/40 bg-emerald-tint/35 px-4 py-3.5 text-xs font-bold text-emerald-deep dark:text-[#7de0b7]">
                      <Eye className="h-4 w-4" />
                      উত্তর ও ব্যাখ্যা দেখতে কার্ডে ট্যাপ করুন
                    </div>
                  </div>

                  {/* BACK FACE (Answer & Explanation) */}
                  <div
                    onClick={() => setRevealed(false)}
                    style={{ gridArea: '1 / 1' }}
                    className={`flashcard-face flashcard-face-back cursor-pointer rounded-2xl border bg-surface p-5 sm:p-7 shadow-[0_12px_30px_-14px_rgba(6,78,59,0.22)] flex flex-col justify-between gap-4 transition-colors ${
                      swipeCue === 'known'
                        ? 'border-ok ring-2 ring-ok/30'
                        : swipeCue === 'review'
                          ? 'border-warn ring-2 ring-warn/30'
                          : 'border-emerald-brand/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-ink-muted truncate">
                        {currentCard.cat}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRevealed(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-bold text-emerald-brand hover:bg-emerald-tint/50 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        প্রশ্নে ফিরুন
                      </button>
                    </div>

                    <div
                      className="space-y-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="rounded-xl border border-ok-line bg-ok-bg px-4 py-3">
                        <div className="text-[11px] font-bold text-ok/85">সঠিক উত্তর</div>
                        <div className="mt-1 flex items-baseline gap-2 text-[15.5px] font-bold text-ok">
                          <span>{OPTION_LETTERS[currentCard.ans]}.</span>
                          <span>
                            <MathText
                              text={currentCard.opts[currentCard.ans] || ''}
                              cat={currentCard.cat}
                            />
                          </span>
                        </div>
                      </div>

                      {currentCard.exp && (
                        <div className="rounded-xl border border-brass-line bg-brass-tint px-4 py-3 text-[13.5px] leading-relaxed text-ink whitespace-pre-wrap">
                          <span className="font-bold text-[#7c5308] dark:text-brass">ব্যাখ্যা: </span>
                          <MathText text={currentCard.exp} cat={currentCard.cat} />
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => setShowOptions((s) => !s)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-brand hover:text-emerald-deep cursor-pointer"
                        >
                          {showOptions ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          {showOptions ? 'সব অপশন লুকান' : 'সব অপশন দেখুন'}
                        </button>
                      </div>

                      {showOptions && (
                        <ul className="space-y-1.5 pt-1 text-[13.5px]">
                          {currentCard.opts.map((opt, oi) => (
                            <li
                              key={oi}
                              className={`flex items-baseline gap-2 rounded-lg px-3 py-1.5 ${
                                oi === currentCard.ans
                                  ? 'bg-ok-bg font-semibold text-ok'
                                  : 'bg-canvas text-ink-muted'
                              }`}
                            >
                              <span className="font-bold">{OPTION_LETTERS[oi]}.</span>
                              <span>
                                <MathText text={opt} cat={currentCard.cat} />
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Bottom Controls (Card Mode only) */}
        {deck.length > 0 && !finished && viewMode === 'card' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3">
            <button
              type="button"
              disabled={index === 0}
              onClick={goPrev}
              className="btn-secondary h-10 px-3 text-xs disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden min-[380px]:inline">আগেরটি</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleMarkReview}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-warn-line bg-warn-bg px-3.5 text-xs font-bold text-warn hover:brightness-95 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                আবার দেখবো
              </button>
              <button
                type="button"
                onClick={handleMarkKnown}
                className="btn-primary h-10 px-3.5 text-xs"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                মনে আছে
              </button>
            </div>

            <button
              type="button"
              onClick={goNext}
              className="btn-secondary h-10 px-3 text-xs"
            >
              <span className="hidden min-[380px]:inline">পরেরটি</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalUi, document.body) : modalUi;
};
