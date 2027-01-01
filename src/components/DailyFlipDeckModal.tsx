import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Layers,
  List,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { useBackHandler } from '../lib/backNavigation';
import { OPTION_LETTERS } from '../lib/constants';
import { shuffleArray } from '../lib/parser';
import {
  DAILY_FLIP_CARDS,
  FLIP_CATEGORY_META,
  getDailyMixCards,
  getDhakaDateKey,
  getMergedFlipCards,
  loadDailyFlipProgress,
  saveDailyFlipProgress,
  type DailyFlipCard,
  type DailyFlipDeckProgress,
  type FlipCardCategory,
} from '../lib/dailyFlipDeckData';
import type { Question, ReportMistakeTarget } from '../types';
import { CelebrationBurst } from './CelebrationBurst';
import { MathText } from './MathText';

export type SmartCardHubTab = 'daily' | 'bank';

interface DailyFlipDeckModalProps {
  open: boolean;
  onClose: () => void;
  onToast?: (msg: string) => void;
  initialTab?: SmartCardHubTab;
  questions?: Question[];
  allQuestions?: Question[];
  categoryLabel?: string;
  onReportMistake?: (target: ReportMistakeTarget) => void;
  onAwardDailyXp?: () => void;
}

type DeckFilter = 'daily15' | 'all' | 'review' | FlipCardCategory;

interface UndoSnapshot {
  progress: DailyFlipDeckProgress;
  index: number;
  filter: DeckFilter;
}

export const DailyFlipDeckModal: React.FC<DailyFlipDeckModalProps> = ({
  open,
  onClose,
  onToast,
  initialTab = 'daily',
  questions = [],
  allQuestions,
  categoryLabel,
  onReportMistake,
  onAwardDailyXp,
}) => {
  useBackHandler(open, onClose, 'daily-flip-deck');

  const [activeTab, setActiveTab] = useState<SmartCardHubTab>(initialTab);
  const todayKey = useMemo(() => getDhakaDateKey(), []);

  // ---------- TAB 1: Daily Vocabulary & Bangla Grammar Deck State ----------
  const [progress, setProgress] = useState<DailyFlipDeckProgress>(() => loadDailyFlipProgress());
  const [filter, setFilter] = useState<DeckFilter>('daily15');
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [celebrate, setCelebrate] = useState(false);
  const [speakingCardId, setSpeakingCardId] = useState<string | null>(null);
  const pointerStartX = useRef<number | null>(null);
  const pointerMoved = useRef(false);

  // ---------- TAB 2: Question Bank Flashcard Deck State ----------
  const [shuffled, setShuffled] = useState(false);
  const [viewMode, setViewMode] = useState<'card' | 'oneliner'>('card');
  const [reviewOnlyMode, setReviewOnlyMode] = useState(false);
  const [bankDeck, setBankDeck] = useState<Question[]>([]);
  const [bankIndex, setBankIndex] = useState(0);
  const [bankRevealed, setBankRevealed] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [knownIds, setKnownIds] = useState<Record<string, true>>({});
  const [reviewIds, setReviewIds] = useState<Record<string, true>>({});
  const [bankFinished, setBankFinished] = useState(false);
  const [bankUndoStack, setBankUndoStack] = useState<
    {
      index: number;
      knownIds: Record<string, true>;
      reviewIds: Record<string, true>;
      finished: boolean;
    }[]
  >([]);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [swipeDx, setSwipeDx] = useState(0);
  const [bankDragging, setBankDragging] = useState(false);

  const [dailyDeckSeedNonce, setDailyDeckSeedNonce] = useState(0);

  const bankSourceQuestions = allQuestions && allQuestions.length ? allQuestions : questions;
  const mergedPool = useMemo(
    () => getMergedFlipCards(bankSourceQuestions),
    [bankSourceQuestions],
  );

  const speechSupported =
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }
    setSpeakingCardId(null);
  }, []);

  const speakWord = useCallback(
    (card: DailyFlipCard) => {
      if (!speechSupported) {
        onToast?.('এই ব্রাউজারে অডিও উচ্চারণ সমর্থিত নয়।');
        return;
      }
      const cleanWord = (card.speechWord || card.front).replace(/\([^)]*\)/g, '').trim();
      if (!cleanWord) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(cleanWord);
        utterance.lang = 'en-US';
        utterance.rate = 0.9;
        utterance.onstart = () => setSpeakingCardId(card.id);
        utterance.onend = () => setSpeakingCardId(null);
        utterance.onerror = () => setSpeakingCardId(null);
        setSpeakingCardId(card.id);
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeakingCardId(null);
        onToast?.('শব্দটি উচ্চারণ করা যায়নি।');
      }
    },
    [onToast, speechSupported],
  );

  // Sync open state & initialize both tabs
  useEffect(() => {
    if (!open) {
      stopSpeech();
      return;
    }
    setActiveTab(initialTab);
    setProgress(loadDailyFlipProgress());
    setIndex(0);
    setFlipped(false);
    setDragX(0);
    setUndoStack([]);
    setCelebrate(false);
    setDailyDeckSeedNonce(0);
  }, [open, initialTab, stopSpeech]);

  useEffect(() => {
    if (!open) return;
    const initialBank = shuffled ? shuffleArray(questions) : questions.slice();
    setBankDeck(initialBank);
    setReviewOnlyMode(false);
    setBankIndex(0);
    setBankRevealed(false);
    setShowOptions(false);
    setKnownIds({});
    setReviewIds({});
    setBankFinished(false);
    setBankUndoStack([]);
    setSwipeDx(0);
    setBankDragging(false);
  }, [open, questions, shuffled]);

  useEffect(() => {
    if (!celebrate) return;
    const timer = window.setTimeout(() => setCelebrate(false), 2800);
    return () => window.clearTimeout(timer);
  }, [celebrate]);

  // Snapshot daily 15 mix from combined curated + live Question Bank pool
  const daily15Cards = useMemo(() => {
    const initial = loadDailyFlipProgress();
    const seed = dailyDeckSeedNonce > 0 ? `${todayKey}:refresh:${dailyDeckSeedNonce}` : todayKey;
    return getDailyMixCards(seed, initial.masteredIds, initial.reviewIds, 15, mergedPool);
  }, [todayKey, open, mergedPool, dailyDeckSeedNonce]);

  const deckCards: DailyFlipCard[] = useMemo(() => {
    if (filter === 'daily15') return daily15Cards;
    if (filter === 'all') return mergedPool;
    if (filter === 'review') {
      const reviewSet = new Set(progress.reviewIds);
      const list = mergedPool.filter((c) => reviewSet.has(c.id));
      return list.length ? list : mergedPool.slice(0, 15);
    }
    return mergedPool.filter((c) => c.category === filter);
  }, [daily15Cards, filter, mergedPool, progress.reviewIds]);

  const safeIndex = Math.min(index, Math.max(0, deckCards.length - 1));
  const currentCard = deckCards[safeIndex] || null;
  const masteredSet = useMemo(() => new Set(progress.masteredIds), [progress.masteredIds]);
  const reviewSet = useMemo(() => new Set(progress.reviewIds), [progress.reviewIds]);

  const dailyDoneCount = useMemo(
    () => daily15Cards.filter((c) => progress.todayReviewedIds.includes(c.id)).length,
    [daily15Cards, progress.todayReviewedIds],
  );
  const dailyComplete = dailyDoneCount >= daily15Cards.length;
  const dailyXpAwarded = progress.xpAwardedDateKey === todayKey;

  const commitProgress = (next: DailyFlipDeckProgress) => {
    setProgress(next);
    saveDailyFlipProgress(next);
  };

  const markCard = (known: boolean) => {
    if (!currentCard) return;
    stopSpeech();

    setUndoStack((prev) => [
      ...prev.slice(-19),
      {
        progress: {
          ...progress,
          masteredIds: [...progress.masteredIds],
          reviewIds: [...progress.reviewIds],
          todayReviewedIds: [...progress.todayReviewedIds],
        },
        index: safeIndex,
        filter,
      },
    ]);

    const id = currentCard.id;
    const nextMastered = new Set(progress.masteredIds);
    const nextReview = new Set(progress.reviewIds);
    const nextToday = new Set(progress.todayReviewedIds);

    if (known) {
      nextMastered.add(id);
      nextReview.delete(id);
    } else {
      nextReview.add(id);
      nextMastered.delete(id);
    }
    nextToday.add(id);

    const newTodayCount = daily15Cards.filter((c) => nextToday.has(c.id)).length;
    let nextStreak = progress.streakDays;
    let nextLastDate = progress.lastCompletedDate;
    let nextXpAwardedDateKey = progress.xpAwardedDateKey;

    if (newTodayCount >= daily15Cards.length) {
      const shouldAwardStreak = progress.lastCompletedDate !== todayKey;
      const shouldAwardXp = progress.xpAwardedDateKey !== todayKey;

      if (shouldAwardStreak) {
        const yesterdayKey = getDhakaDateKey(new Date(Date.now() - 86400000));
        nextStreak = progress.lastCompletedDate === yesterdayKey ? progress.streakDays + 1 : 1;
        nextLastDate = todayKey;
      }

      if (shouldAwardXp) {
        nextXpAwardedDateKey = todayKey;
        setCelebrate(true);
        onAwardDailyXp?.();
        onToast?.(
          `অভিনন্দন! আজকের ১৫টি কার্ড সম্পন্ন · +৭৫ বোনাস XP · স্ট্রিক ${toBanglaDigits(nextStreak)} দিন`,
        );
      } else if (shouldAwardStreak) {
        setCelebrate(true);
        onToast?.(`অভিনন্দন! আজকের ১৫টি কার্ড সম্পন্ন · স্ট্রিক ${toBanglaDigits(nextStreak)} দিন`);
      }
    }

    commitProgress({
      masteredIds: Array.from(nextMastered),
      reviewIds: Array.from(nextReview),
      streakDays: nextStreak,
      lastCompletedDate: nextLastDate,
      todayDateKey: todayKey,
      todayReviewedIds: Array.from(nextToday),
      xpAwardedDateKey: nextXpAwardedDateKey,
    });

    setFlipped(false);
    setDragX(0);
    if (safeIndex + 1 < deckCards.length) {
      setIndex(safeIndex + 1);
    } else {
      setIndex(0);
    }
  };

  const handleUndoDaily = () => {
    if (!undoStack.length) return;
    stopSpeech();
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    commitProgress(last.progress);
    setFilter(last.filter);
    setIndex(last.index);
    setFlipped(false);
    setDragX(0);
  };

  // ---------- TAB 2 Helpers ----------
  const currentBankCard = bankDeck[bankIndex] || null;
  const bankKnownCount = useMemo(() => Object.keys(knownIds).length, [knownIds]);
  const bankReviewCount = useMemo(() => Object.keys(reviewIds).length, [reviewIds]);

  const goNextBank = () => {
    setSwipeDx(0);
    setBankDragging(false);
    if (bankIndex + 1 >= bankDeck.length) {
      setBankFinished(true);
      return;
    }
    setBankIndex((i) => i + 1);
    setBankRevealed(false);
    setShowOptions(false);
  };

  const goPrevBank = () => {
    setSwipeDx(0);
    setBankDragging(false);
    if (bankFinished) {
      setBankFinished(false);
      setBankIndex(Math.max(0, bankDeck.length - 1));
      setBankRevealed(false);
      setShowOptions(false);
      return;
    }
    if (bankIndex <= 0) return;
    setBankIndex((i) => i - 1);
    setBankRevealed(false);
    setShowOptions(false);
  };

  const handleBankMarkKnown = () => {
    if (!currentBankCard) return;
    setBankUndoStack((prev) => [
      ...prev.slice(-19),
      { index: bankIndex, knownIds: { ...knownIds }, reviewIds: { ...reviewIds }, finished: bankFinished },
    ]);
    setKnownIds((prev) => ({ ...prev, [currentBankCard.id]: true }));
    setReviewIds((prev) => {
      if (!prev[currentBankCard.id]) return prev;
      const copy = { ...prev };
      delete copy[currentBankCard.id];
      return copy;
    });
    goNextBank();
  };

  const handleBankMarkReview = () => {
    if (!currentBankCard) return;
    setBankUndoStack((prev) => [
      ...prev.slice(-19),
      { index: bankIndex, knownIds: { ...knownIds }, reviewIds: { ...reviewIds }, finished: bankFinished },
    ]);
    setReviewIds((prev) => ({ ...prev, [currentBankCard.id]: true }));
    setKnownIds((prev) => {
      if (!prev[currentBankCard.id]) return prev;
      const copy = { ...prev };
      delete copy[currentBankCard.id];
      return copy;
    });
    goNextBank();
  };

  const handleUndoBank = () => {
    if (!bankUndoStack.length) return;
    const last = bankUndoStack[bankUndoStack.length - 1];
    setBankUndoStack((prev) => prev.slice(0, -1));
    setBankIndex(last.index);
    setKnownIds(last.knownIds);
    setReviewIds(last.reviewIds);
    setBankFinished(last.finished);
    setBankRevealed(false);
    setShowOptions(false);
    setSwipeDx(0);
  };

  const handleBankTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    setBankDragging(true);
  };

  const handleBankTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    const dy = e.touches[0].clientY - touchStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(dx) > 10) {
      setSwipeDx(Math.max(-140, Math.min(140, dx)));
    }
  };

  const handleBankTouchEnd = () => {
    const threshold = 68;
    const finalDx = swipeDx;
    touchStartRef.current = null;
    setBankDragging(false);
    setSwipeDx(0);
    if (finalDx >= threshold) {
      handleBankMarkKnown();
    } else if (finalDx <= -threshold) {
      handleBankMarkReview();
    }
  };

  const handleRestartBankAll = () => {
    const base = shuffled ? shuffleArray(questions) : questions.slice();
    setBankDeck(base);
    setReviewOnlyMode(false);
    setBankIndex(0);
    setBankRevealed(false);
    setShowOptions(false);
    setKnownIds({});
    setReviewIds({});
    setBankFinished(false);
    setBankUndoStack([]);
    setSwipeDx(0);
  };

  const handleStartBankReviewOnly = () => {
    const missedDeck = questions.filter((q) => reviewIds[q.id]);
    if (!missedDeck.length) return;
    setBankDeck(shuffled ? shuffleArray(missedDeck) : missedDeck);
    setReviewOnlyMode(true);
    setBankIndex(0);
    setBankRevealed(false);
    setShowOptions(false);
    setBankFinished(false);
    setSwipeDx(0);
  };

  // Keyboard bindings tailored to active tab
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (activeTab === 'daily') {
        if (e.key === ' ' || e.key === 'Enter') {
          if (tag === 'BUTTON') return;
          e.preventDefault();
          setFlipped((f) => !f);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          markCard(true);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          markCard(false);
        }
      } else if (viewMode === 'card') {
        if (e.key === 'ArrowRight') {
          goNextBank();
        } else if (e.key === 'ArrowLeft') {
          goPrevBank();
        } else if ((e.key === ' ' || e.key === 'Enter') && !bankFinished) {
          if (tag === 'BUTTON') return;
          e.preventDefault();
          setBankRevealed((r) => !r);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  const handleFilterChange = (nextFilter: DeckFilter) => {
    stopSpeech();
    setFilter(nextFilter);
    setIndex(0);
    setFlipped(false);
    setDragX(0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartX.current = e.clientX;
    pointerMoved.current = false;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null) return;
    const dx = e.clientX - pointerStartX.current;
    if (Math.abs(dx) > 6) pointerMoved.current = true;
    setDragX(Math.max(-130, Math.min(130, dx)));
  };

  const handlePointerEnd = () => {
    if (pointerStartX.current === null) return;
    const dx = dragX;
    pointerStartX.current = null;
    setIsDragging(false);
    if (dx > 75) {
      markCard(true);
    } else if (dx < -75) {
      markCard(false);
    } else {
      setDragX(0);
      if (!pointerMoved.current) {
        setFlipped((f) => !f);
      }
    }
  };

  const catMeta = currentCard ? FLIP_CATEGORY_META[currentCard.category] : null;
  const dailyPct = deckCards.length > 0 ? Math.round(((safeIndex + 1) / deckCards.length) * 100) : 0;
  const bankProgressPct =
    bankDeck.length > 0
      ? Math.round(((bankFinished ? bankDeck.length : bankIndex + 1) / bankDeck.length) * 100)
      : 0;
  const swipeCue = swipeDx > 24 ? 'known' : swipeDx < -24 ? 'review' : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="স্মার্ট কার্ড হাব"
    >
      <div
        className={`surface-card relative flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-line shadow-2xl ${
          activeTab === 'bank' ? 'max-w-2xl' : 'max-w-lg'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <CelebrationBurst active={celebrate} />

        {/* Unified Smart Card Hub Header */}
        <div className="hero-surface flex flex-col gap-3 px-4 py-3.5 sm:px-5 sm:py-4 text-white shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#f0d07a]">
                <Layers className="h-3.5 w-3.5" />
                স্মার্ট কার্ড হাব · দ্রুত মুখস্থ ও রিভিশন
              </span>
              <h3 className="mt-0.5 text-base sm:text-lg font-extrabold leading-snug">
                {activeTab === 'daily'
                  ? 'দৈনিক ১৫টি শব্দ ও ব্যাকরণ কার্ড'
                  : `প্রশ্নব্যাংক ফ্ল্যাশকার্ড ${reviewOnlyMode ? '(পুনরায় দেখা)' : ''}`}
              </h3>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 2-Tab Hub Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/25 p-1 border border-white/15">
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setActiveTab('daily');
              }}
              className={`rounded-lg px-2.5 py-1.5 text-[11.5px] sm:text-xs font-extrabold transition-all cursor-pointer truncate ${
                activeTab === 'daily'
                  ? 'bg-[#f0d07a] text-[#11221c] shadow-xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              দৈনিক ভোকাব ও ব্যাকরণ
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setActiveTab('bank');
              }}
              className={`rounded-lg px-2.5 py-1.5 text-[11.5px] sm:text-xs font-extrabold transition-all cursor-pointer truncate tabular-nums ${
                activeTab === 'bank'
                  ? 'bg-[#f0d07a] text-[#11221c] shadow-xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              প্রশ্নব্যাংক ({toBanglaDigits(questions.length)})
            </button>
          </div>

          {/* Tab-specific compact status strip */}
          {activeTab === 'daily' ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-white/90">
              <span className="inline-flex items-center gap-1 rounded-md bg-white/12 px-2 py-0.5 font-bold">
                <Flame className="h-3 w-3 text-[#f0d07a]" />
                স্ট্রিক: {toBanglaDigits(progress.streakDays)} দিন
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white/12 px-2 py-0.5 font-bold tabular-nums">
                <Trophy className="h-3 w-3 text-[#f0d07a]" />
                মুখস্থ: {toBanglaDigits(progress.masteredIds.length)}/{toBanglaDigits(mergedPool.length)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-[#f0d07a]/20 px-2 py-0.5 font-bold text-[#f0d07a] tabular-nums">
                আজ: {toBanglaDigits(dailyDoneCount)}/{toBanglaDigits(daily15Cards.length)}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold tabular-nums ${
                  dailyXpAwarded
                    ? 'bg-emerald-500/25 text-[#a7f3d0]'
                    : 'bg-white/12 text-[#fde68a]'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {dailyXpAwarded ? '+৭৫ XP অর্জিত ✓' : 'লক্ষ্য: +৭৫ XP'}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/85">
              <span className="truncate font-semibold tabular-nums">
                {categoryLabel || 'সকল বিষয়'} · মোট {toBanglaDigits(bankDeck.length)}টি প্রশ্ন
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setViewMode((m) => (m === 'card' ? 'oneliner' : 'card'))}
                  className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    viewMode === 'oneliner'
                      ? 'border-[#f0d07a] bg-[#f0d07a]/20 text-[#f0d07a]'
                      : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <List className="h-3 w-3" />
                  {viewMode === 'oneliner' ? 'কার্ড মোড' : 'ওয়ান-লাইনার'}
                </button>
                <button
                  type="button"
                  onClick={() => setShuffled((s) => !s)}
                  className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    shuffled
                      ? 'border-[#f0d07a] bg-[#f0d07a]/20 text-[#f0d07a]'
                      : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <Shuffle className="h-3 w-3" />
                  এলোমেলো
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ==================== TAB 1: DAILY VOCAB & BANGLA GRAMMAR ==================== */}
        {activeTab === 'daily' ? (
          <>
            {/* Category Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-line bg-canvas/55 px-4 py-2.5 shrink-0">
              {(
                [
                  { id: 'daily15', label: `আজকের ১৫ (${toBanglaDigits(dailyDoneCount)}/${toBanglaDigits(daily15Cards.length)})` },
                  { id: 'vocab', label: 'ভোকাবুলারি' },
                  { id: 'bagdhara', label: 'বাগধারা' },
                  { id: 'banan', label: 'বানান শুদ্ধি' },
                  { id: 'ek_kotha', label: 'এককথায় প্রকাশ' },
                  { id: 'lang_bank', label: 'বাংলা ও ইংরেজি' },
                  { id: 'review', label: `আবার পড়ব (${toBanglaDigits(progress.reviewIds.length)})` },
                  { id: 'all', label: `সব (${toBanglaDigits(mergedPool.length)})` },
                ] as { id: DeckFilter; label: string }[]
              ).map((item) => {
                const active = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleFilterChange(item.id)}
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-[11.5px] font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-deep text-[#f0d07a] shadow-xs'
                        : 'bg-surface border border-line text-ink-muted hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Card Stage */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {filter === 'daily15' && dailyComplete && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-brand/35 bg-emerald-tint/55 px-3.5 py-2.5 text-xs dark:bg-emerald-deep/30">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Sparkles className="h-4 w-4 shrink-0 text-emerald-brand" />
                    <span className="font-bold text-emerald-deep dark:text-[#f0d07a]">
                      আজকের ১৫টি কার্ড সম্পন্ন{dailyXpAwarded ? ' (+৭৫ XP যুক্ত হয়েছে)' : ''}! চাইলে নতুন ১৫টি লোড করুন।
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        stopSpeech();
                        setDailyDeckSeedNonce((n) => n + 1);
                        setIndex(0);
                        setFlipped(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-brand/40 bg-surface px-2.5 py-1 text-[11px] font-bold text-emerald-deep dark:text-[#f0d07a] cursor-pointer"
                    >
                      <Shuffle className="h-3 w-3" />
                      নতুন ১৫টি
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFilterChange('all')}
                      className="rounded-lg bg-emerald-deep px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      সব ({toBanglaDigits(mergedPool.length)})
                    </button>
                  </div>
                </div>
              )}

              {/* Progress Line + New Mix + Undo Button */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-ink-soft tabular-nums">
                  <span>
                    কার্ড {toBanglaDigits(safeIndex + 1)} / {toBanglaDigits(deckCards.length)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {filter === 'daily15' && !dailyComplete && mergedPool.length > 15 && (
                      <button
                        type="button"
                        onClick={() => {
                          stopSpeech();
                          setDailyDeckSeedNonce((n) => n + 1);
                          setIndex(0);
                          setFlipped(false);
                          onToast?.('প্রশ্নব্যাংক থেকে নতুন ১৫টি কার্ড লোড হয়েছে');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2 py-0.5 text-[11px] font-bold text-emerald-deep hover:border-emerald-brand/50 dark:text-[#f0d07a] cursor-pointer"
                        title="অন্য ১৫টি নতুন কার্ড নিন"
                      >
                        <Shuffle className="h-3 w-3" />
                        নতুন মিক্স
                      </button>
                    )}
                    {undoStack.length > 0 && (
                      <button
                        type="button"
                        onClick={handleUndoDaily}
                        className="inline-flex items-center gap-1 rounded-lg border border-brass-line bg-brass-tint/70 px-2 py-0.5 text-[11px] font-extrabold text-[#7c5308] hover:brightness-95 dark:text-[#f0d07a] cursor-pointer"
                      >
                        <Undo2 className="h-3 w-3" />
                        Undo
                      </button>
                    )}
                    <span className="hidden sm:inline">ট্যাপ করে উল্টান · ডানে/বামে সোয়াইপ</span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                  <div
                    className="h-full rounded-full bg-emerald-brand transition-all duration-300"
                    style={{ width: `${dailyPct}%` }}
                  />
                </div>
              </div>

              {/* Interactive Swipe + Flip Card */}
              {currentCard && catMeta && (
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                  style={{
                    transform: `translateX(${dragX}px) rotate(${dragX * 0.04}deg)`,
                    transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    touchAction: 'pan-y',
                  }}
                  className={`relative select-none cursor-pointer rounded-3xl border-2 p-5 sm:p-6 min-h-[250px] flex flex-col justify-between shadow-sm transition-colors ${
                    dragX > 45
                      ? 'border-emerald-brand bg-emerald-tint/40'
                      : dragX < -45
                        ? 'border-warn-line bg-warn-bg/50'
                        : flipped
                          ? 'border-emerald-brand/55 bg-gradient-to-br from-emerald-tint/40 via-surface to-brass-tint/35 dark:from-emerald-deep/35 dark:via-surface dark:to-surface'
                          : 'border-line bg-surface hover:border-emerald-brand/40'
                  }`}
                >
                  {/* Card Top Meta */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${catMeta.badgeCls}`}
                    >
                      {catMeta.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(currentCard.category === 'vocab' || Boolean(currentCard.speechWord)) && (
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            speakWord(currentCard);
                          }}
                          aria-label="ইংরেজি উচ্চারণ শুনুন"
                          title="উচ্চারণ শুনুন"
                          className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[10.5px] font-extrabold transition-colors cursor-pointer ${
                            speakingCardId === currentCard.id
                              ? 'border-emerald-brand bg-emerald-deep text-[#f0d07a]'
                              : 'border-emerald-brand/30 bg-emerald-tint/70 text-emerald-deep hover:bg-emerald-tint dark:bg-emerald-deep/40 dark:text-[#f0d07a]'
                          }`}
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>উচ্চারণ</span>
                        </button>
                      )}
                      {masteredSet.has(currentCard.id) && (
                        <span className="rounded-md bg-ok-bg px-2 py-0.5 text-[10px] font-extrabold text-ok border border-ok-line">
                          মুখস্থ
                        </span>
                      )}
                      {reviewSet.has(currentCard.id) && (
                        <span className="rounded-md bg-warn-bg px-2 py-0.5 text-[10px] font-extrabold text-warn border border-warn-line">
                          রিভিশন
                        </span>
                      )}
                      <span className="text-[10.5px] font-bold text-ink-soft">
                        {flipped ? 'উত্তর' : 'প্রশ্ন'}
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  {!flipped ? (
                    <div className="my-auto py-5 text-center space-y-2">
                      {currentCard.subtitle && (
                        <p className="text-[11px] font-bold tracking-wide text-emerald-brand">
                          {currentCard.subtitle}
                        </p>
                      )}
                      <h4
                        className={`font-extrabold text-ink leading-snug ${
                          currentCard.front.length > 65
                            ? 'text-base sm:text-lg'
                            : 'text-xl sm:text-2xl'
                        }`}
                      >
                        {currentCard.front}
                      </h4>
                      <p className="pt-2 text-[11.5px] font-semibold text-ink-soft">
                        উত্তর দেখতে কার্ডে ট্যাপ করুন
                      </p>
                    </div>
                  ) : (
                    <div className="my-auto py-4 text-center space-y-3">
                      <p className="text-xs font-semibold text-ink-soft line-clamp-2">
                        {currentCard.front}
                      </p>
                      <h4 className="text-xl sm:text-2xl font-extrabold text-emerald-deep dark:text-[#f0d07a] leading-snug">
                        {currentCard.answer}
                      </h4>
                      {currentCard.extra && (
                        <div className="mx-auto max-w-md rounded-2xl border border-line bg-canvas/75 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-ink-muted">
                          {currentCard.extra}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Card Bottom Hint */}
                  <div className="flex items-center justify-between text-[10.5px] font-semibold text-ink-soft">
                    <span>← বামে: আবার পড়ব</span>
                    <span>ডানে: মুখস্থ ✓ →</span>
                  </div>
                </div>
              )}

              {/* Action Controls */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setFlipped(false);
                    setIndex((i) => (i - 1 + deckCards.length) % deckCards.length);
                  }}
                  aria-label="আগের কার্ড"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas/70 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => markCard(false)}
                  className="flex flex-1 h-11 items-center justify-center gap-1.5 rounded-xl border border-warn-line bg-warn-bg/80 px-3 text-xs sm:text-sm font-extrabold text-warn hover:brightness-95 transition-all cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  আবার পড়ব
                </button>

                <button
                  type="button"
                  onClick={() => markCard(true)}
                  className="flex flex-1 h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-deep px-3 text-xs sm:text-sm font-extrabold text-[#f0d07a] hover:brightness-110 transition-all cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  মুখস্থ হয়েছে
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setFlipped(false);
                    setIndex((i) => (i + 1) % deckCards.length);
                  }}
                  aria-label="পরের কার্ড"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas/70 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          /* ==================== TAB 2: QUESTION BANK FLASHCARDS & ONE-LINER ==================== */
          <>
            {bankDeck.length > 0 && viewMode === 'card' && (
              <div className="border-b border-line bg-canvas px-4 py-2.5 space-y-2 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-ink tabular-nums">
                    কার্ড {toBanglaDigits(Math.min(bankIndex + 1, bankDeck.length))} /{' '}
                    {toBanglaDigits(bankDeck.length)}
                  </span>
                  <div className="flex items-center gap-2.5 text-[11.5px] font-semibold tabular-nums">
                    {bankUndoStack.length > 0 && (
                      <button
                        type="button"
                        onClick={handleUndoBank}
                        className="inline-flex items-center gap-1 rounded-lg border border-brass-line bg-brass-tint/70 px-2 py-0.5 text-[11px] font-extrabold text-[#7c5308] hover:brightness-95 dark:text-[#f0d07a] cursor-pointer"
                      >
                        <Undo2 className="h-3 w-3" />
                        Undo
                      </button>
                    )}
                    <span className="text-ok">মনে আছে: {toBanglaDigits(bankKnownCount)}</span>
                    <span className="text-warn">আবার দেখবো: {toBanglaDigits(bankReviewCount)}</span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className="h-full rounded-full bg-emerald-brand transition-all duration-200"
                    style={{ width: `${bankProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-auto bg-canvas p-4 sm:p-5">
              {!bankDeck.length ? (
                <div className="rounded-2xl border border-line bg-surface p-8 text-center space-y-3">
                  <Layers className="mx-auto h-8 w-8 text-ink-soft" />
                  <p className="text-sm font-bold text-ink">
                    প্রশ্নব্যাংকে রিভিশনের জন্য কোনো প্রশ্ন পাওয়া যায়নি।
                  </p>
                  <p className="text-xs text-ink-muted">
                    দৈনিক ভোকাবুলারি ও ব্যাকরণ কার্ড থেকে অনুশীলন করুন অথবা প্রশ্নব্যাংকের ফিল্টার পরিবর্তন করুন।
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('daily')}
                    className="btn-primary h-9 px-4 text-xs"
                  >
                    দৈনিক ভোকাব কার্ডে যান
                  </button>
                </div>
              ) : viewMode === 'oneliner' ? (
                <div className="space-y-2.5">
                  {bankDeck.slice(0, 200).map((item, idx) => (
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
                        <MathText text={item.opts[item.ans] || ''} cat={item.cat} />
                      </div>
                      {item.exp && (
                        <div className="rounded-lg border border-brass-line bg-brass-tint px-3 py-1.5 text-xs leading-relaxed text-ink whitespace-pre-wrap">
                          <span className="font-bold text-[#7c5308] dark:text-brass">ব্যাখ্যা: </span>
                          <MathText text={item.exp} cat={item.cat} />
                        </div>
                      )}
                    </article>
                  ))}
                  {bankDeck.length > 200 && (
                    <p className="text-center text-xs text-ink-muted py-2">
                      প্রথম {toBanglaDigits(200)}টি ওয়ান-লাইনার দেখানো হয়েছে — বিষয় ফিল্টার করে পড়ুন।
                    </p>
                  )}
                </div>
              ) : bankFinished ? (
                <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8 text-center shadow-sm space-y-5">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-tint text-emerald-deep">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-ink">রিভিশন সেশন সম্পন্ন হয়েছে!</h4>
                    <p className="mt-1 text-xs text-ink-muted tabular-nums">
                      মোট {toBanglaDigits(bankDeck.length)}টি প্রশ্ন রিভিশন দিয়েছেন।
                    </p>
                  </div>

                  <div className="mx-auto grid max-w-sm grid-cols-2 gap-3 text-center">
                    <div className="rounded-xl border border-ok-line bg-ok-bg p-3">
                      <div className="text-[11px] font-semibold text-ok">মনে আছে</div>
                      <div className="mt-1 text-2xl font-bold text-ok tabular-nums">
                        {toBanglaDigits(bankKnownCount)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-warn-line bg-warn-bg p-3">
                      <div className="text-[11px] font-semibold text-warn">আবার দেখার বাকি</div>
                      <div className="mt-1 text-2xl font-bold text-warn tabular-nums">
                        {toBanglaDigits(bankReviewCount)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    {bankReviewCount > 0 && (
                      <button
                        type="button"
                        onClick={handleStartBankReviewOnly}
                        className="btn-brass h-10 px-4 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        বাকি {toBanglaDigits(bankReviewCount)}টি আবার দেখুন
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleRestartBankAll}
                      className="btn-primary h-10 px-4 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      শুরু থেকে পড়ুন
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
              ) : currentBankCard ? (
                <div className="space-y-2.5">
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
                    onTouchStart={handleBankTouchStart}
                    onTouchMove={handleBankTouchMove}
                    onTouchEnd={handleBankTouchEnd}
                    style={{
                      transform: `translate3d(${swipeDx}px, 0, 0) rotate(${swipeDx * 0.035}deg)`,
                      transition: bankDragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    <div
                      className={`flashcard-inner ${bankRevealed ? 'is-flipped' : ''}`}
                      style={{ display: 'grid' }}
                    >
                      {/* FRONT FACE */}
                      <div
                        onClick={() => setBankRevealed(true)}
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
                              {currentBankCard.cat}
                            </span>
                            {knownIds[currentBankCard.id] && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-bold text-ok">মনে আছে ✓</span>
                              </>
                            )}
                            {reviewIds[currentBankCard.id] && (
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
                                  questionId: currentBankCard.id,
                                  questionCat: currentBankCard.cat,
                                  questionText: currentBankCard.q,
                                  questionRef: `ফ্ল্যাশকার্ড · ${currentBankCard.cat} · #${bankIndex + 1}`,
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
                            <MathText text={currentBankCard.q} cat={currentBankCard.cat} />
                          </h4>
                        </div>

                        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-brand/40 bg-emerald-tint/35 px-4 py-3.5 text-xs font-bold text-emerald-deep dark:text-[#7de0b7]">
                          <Eye className="h-4 w-4" />
                          উত্তর ও ব্যাখ্যা দেখতে কার্ডে ট্যাপ করুন
                        </div>
                      </div>

                      {/* BACK FACE */}
                      <div
                        onClick={() => setBankRevealed(false)}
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
                            {currentBankCard.cat}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setBankRevealed(false);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-bold text-emerald-brand hover:bg-emerald-tint/50 cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            প্রশ্নে ফিরুন
                          </button>
                        </div>

                        <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                          <div className="rounded-xl border border-ok-line bg-ok-bg px-4 py-3">
                            <div className="text-[11px] font-bold text-ok/85">সঠিক উত্তর</div>
                            <div className="mt-1 flex items-baseline gap-2 text-[15.5px] font-bold text-ok">
                              <span>{OPTION_LETTERS[currentBankCard.ans]}.</span>
                              <span>
                                <MathText
                                  text={currentBankCard.opts[currentBankCard.ans] || ''}
                                  cat={currentBankCard.cat}
                                />
                              </span>
                            </div>
                          </div>

                          {currentBankCard.exp && (
                            <div className="rounded-xl border border-brass-line bg-brass-tint px-4 py-3 text-[13.5px] leading-relaxed text-ink whitespace-pre-wrap">
                              <span className="font-bold text-[#7c5308] dark:text-brass">ব্যাখ্যা: </span>
                              <MathText text={currentBankCard.exp} cat={currentBankCard.cat} />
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
                              {currentBankCard.opts.map((opt, oi) => (
                                <li
                                  key={oi}
                                  className={`flex items-baseline gap-2 rounded-lg px-3 py-1.5 ${
                                    oi === currentBankCard.ans
                                      ? 'bg-ok-bg font-semibold text-ok'
                                      : 'bg-canvas text-ink-muted'
                                  }`}
                                >
                                  <span className="font-bold">{OPTION_LETTERS[oi]}.</span>
                                  <span>
                                    <MathText text={opt} cat={currentBankCard.cat} />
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
            {bankDeck.length > 0 && !bankFinished && viewMode === 'card' && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 shrink-0">
                <button
                  type="button"
                  disabled={bankIndex === 0}
                  onClick={goPrevBank}
                  className="btn-secondary h-10 px-3 text-xs disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden min-[380px]:inline">আগেরটি</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleBankMarkReview}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-warn-line bg-warn-bg px-3.5 text-xs font-bold text-warn hover:brightness-95 transition cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    আবার দেখবো
                  </button>
                  <button
                    type="button"
                    onClick={handleBankMarkKnown}
                    className="btn-primary h-10 px-3.5 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    মনে আছে
                  </button>
                </div>

                <button
                  type="button"
                  onClick={goNextBank}
                  className="btn-secondary h-10 px-3 text-xs"
                >
                  <span className="hidden min-[380px]:inline">পরেরটি</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};
