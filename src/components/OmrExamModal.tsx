import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Award,
  Bookmark,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  Flag,
  ImageDown,
  Loader2,
  Lock,
  MinusCircle,
  Play,
  RotateCcw,
  Share2,
  Shuffle,
  Sparkles,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import { OPTION_LETTERS } from '../lib/constants';
import { formatScoreBn, SET_CODES, toBanglaDigits } from '../lib/bangladesh';
import {
  downloadExamResultCardBlob,
  renderExamResultCardAsset,
  renderOmrPracticeSheetAsset,
  shareExamResultCardBlob,
} from '../lib/examResultCard';
import {
  cleanExplanationText,
  countCategories,
  formatDuration,
  shuffleArray,
  shuffleQuestionOptions,
} from '../lib/parser';
import { MathText } from './MathText';
import type { ActiveSession, Question } from '../types';

export interface OmrExamModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  candidateName: string;
  bookmarkedIds?: string[];
  onToggleBookmark?: (id: string) => void;
  onRecordExamResult?: (params: {
    qs: Question[];
    picks: number[];
    neg: number;
    secs: number;
  }) => void;
  onToast?: (msg: string) => void;
}

type OmrPhase = 'setup' | 'exam' | 'result';
type MobilePane = 'booklet' | 'omr';
type ResultFilter = 'all' | 'wrong' | 'skipped' | 'correct';
type SourceMode = 'all' | 'categories' | 'bookmarks';

const QUESTION_COUNT_OPTIONS = [10, 20, 30, 50, 100, 200] as const;
const TIME_OPTIONS = [10, 20, 30, 60, 120, 0] as const;
const NEG_OPTIONS = [0, 0.25, 0.5] as const;

export const OmrExamModal: React.FC<OmrExamModalProps> = ({
  open,
  onClose,
  questions,
  candidateName,
  bookmarkedIds = [],
  onToggleBookmark,
  onRecordExamResult,
  onToast,
}) => {
  const catCounts = useMemo(() => countCategories(questions), [questions]);
  const allCats = useMemo(
    () =>
      Object.keys(catCounts).sort((a, b) => catCounts[b] - catCounts[a]),
    [catCounts],
  );
  const bookmarkSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);
  const bookmarkedQuestions = useMemo(
    () => questions.filter((q) => bookmarkSet.has(q.id)),
    [questions, bookmarkSet],
  );

  // Setup state
  const [phase, setPhase] = useState<OmrPhase>('setup');
  const [sourceMode, setSourceMode] = useState<SourceMode>('all');
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [minutesLimit, setMinutesLimit] = useState<number>(20);
  const [negMark, setNegMark] = useState<number>(0.5);
  const [setCode, setSetCode] = useState<string>('ক');
  // Always active by default per official BCS OMR exam rules
  const lockMode = true;
  const shuffleQs = true;

  // Live exam state
  const [examQs, setExamQs] = useState<Question[]>([]);
  const [picks, setPicks] = useState<number[]>([]);
  const [flagged, setFlagged] = useState<boolean[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [mobilePane, setMobilePane] = useState<MobilePane>('booklet');
  const [omrFilter, setOmrFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');
  const [startMs, setStartMs] = useState<number>(0);
  const [totalSecs, setTotalSecs] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [confirmFinishPrompt, setConfirmFinishPrompt] = useState<boolean>(false);
  const [confirmExitPrompt, setConfirmExitPrompt] = useState<boolean>(false);

  // Result state
  const [elapsedSecs, setElapsedSecs] = useState<number>(0);
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all');
  const [savingResultCard, setSavingResultCard] = useState<boolean>(false);
  const [savingOmrSheet, setSavingOmrSheet] = useState<boolean>(false);
  const [downloadPreview, setDownloadPreview] = useState<{
    url: string;
    blob: Blob;
    filename: string;
    kind: 'card' | 'omr';
  } | null>(null);

  const questionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const resultQuestionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const omrRowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const recordedRef = useRef<boolean>(false);

  // Initialize state cleanly whenever opened
  useEffect(() => {
    if (!open) return;
    setPhase('setup');
    setSourceMode('all');
    setSelectedCats(allCats.slice(0, 3));
    setConfirmFinishPrompt(false);
    setConfirmExitPrompt(false);
    setResultFilter('all');
    recordedRef.current = false;
    setDownloadPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, allCats]);

  useEffect(() => {
    return () => {
      if (downloadPreview) URL.revokeObjectURL(downloadPreview.url);
    };
  }, [downloadPreview]);

  const candidatePool = useMemo(() => {
    if (sourceMode === 'bookmarks') return bookmarkedQuestions;
    if (sourceMode === 'categories') {
      const set = new Set(selectedCats);
      return questions.filter((q) => set.has(q.cat));
    }
    return questions;
  }, [sourceMode, bookmarkedQuestions, selectedCats, questions]);

  const finalizeExam = useCallback(
    (force = false) => {
      if (phase !== 'exam') return;
      const answeredCount = picks.filter((p) => p >= 0).length;
      const unanswered = examQs.length - answeredCount;
      if (!force && unanswered > 0) {
        setConfirmFinishPrompt(true);
        return;
      }
      setConfirmFinishPrompt(false);
      setConfirmExitPrompt(false);
      const secs = Math.max(1, Math.floor((Date.now() - startMs) / 1000));
      setElapsedSecs(secs);
      setPhase('result');
      setResultFilter('all');
      if (!recordedRef.current) {
        recordedRef.current = true;
        onRecordExamResult?.({
          qs: examQs,
          picks,
          neg: negMark,
          secs,
        });
      }
    },
    [phase, picks, examQs, startMs, onRecordExamResult, negMark],
  );

  // Live countdown timer
  useEffect(() => {
    if (!open || phase !== 'exam' || totalSecs <= 0) return;
    const tick = () => {
      const rem = Math.max(0, totalSecs - Math.floor((Date.now() - startMs) / 1000));
      setTimeLeft(rem);
      if (rem <= 0) {
        onToast?.('সময় শেষ! আপনার OMR উত্তরপত্র স্বয়ংক্রিয়ভাবে জমা হয়েছে।');
        finalizeExam(true);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [open, phase, totalSecs, startMs, finalizeExam, onToast]);

  // Escape handler
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (phase === 'exam') {
        setConfirmExitPrompt((v) => !v);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, phase, onClose]);

  const startOmrExam = (customPool?: Question[]) => {
    const sourcePool = customPool || candidatePool;
    if (!sourcePool.length) {
      onToast?.('পরীক্ষার জন্য কোনো প্রশ্ন পাওয়া যায়নি।');
      return;
    }
    const basePool = shuffleQs ? shuffleArray(sourcePool) : sourcePool.slice();
    const chosen = customPool
      ? basePool
      : basePool.slice(0, Math.min(questionCount, basePool.length));
    const prepared = chosen.map((q) =>
      shuffleQs ? shuffleQuestionOptions(q) : { ...q, opts: [...q.opts] },
    );

    const secs =
      minutesLimit > 0
        ? (customPool
            ? Math.max(5, Math.ceil(prepared.length * 0.8))
            : minutesLimit) * 60
        : 0;

    setExamQs(prepared);
    setPicks(prepared.map(() => -1));
    setFlagged(prepared.map(() => false));
    setActiveIdx(0);
    setMobilePane('booklet');
    setOmrFilter('all');
    setStartMs(Date.now());
    setTotalSecs(secs);
    setTimeLeft(secs);
    setConfirmFinishPrompt(false);
    setConfirmExitPrompt(false);
    recordedRef.current = false;
    setPhase('exam');
  };

  const handleBubblePick = (qIdx: number, optIdx: number) => {
    if (phase !== 'exam') return;
    setActiveIdx(qIdx);
    const currentPick = picks[qIdx];
    if (lockMode && currentPick >= 0) {
      if (currentPick !== optIdx) {
        onToast?.('বলপেন লক চালু — ভরাট করা বৃত্ত আর বদলানো যাবে না।');
      }
      return;
    }
    setPicks((prev) => {
      const next = prev.slice();
      next[qIdx] = optIdx;
      return next;
    });
  };

  const jumpToQuestion = (idx: number, fromOmr = false) => {
    setActiveIdx(idx);
    if (fromOmr && window.innerWidth < 1024) {
      setMobilePane('booklet');
      window.setTimeout(() => {
        questionRefs.current[idx]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 60);
      return;
    }
    questionRefs.current[idx]?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
    omrRowRefs.current[idx]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  };

  const toggleFlag = (idx: number) => {
    setFlagged((prev) => {
      const next = prev.slice();
      next[idx] = !next[idx];
      return next;
    });
  };

  const answeredCount = useMemo(
    () => picks.filter((p) => p >= 0).length,
    [picks],
  );
  const flaggedCount = useMemo(
    () => flagged.filter(Boolean).length,
    [flagged],
  );

  // Evaluation calculations for Result phase
  const evaluation = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    const cm: Record<string, [number, number]> = {};
    examQs.forEach((q, i) => {
      const p = picks[i] ?? -1;
      cm[q.cat] = cm[q.cat] || [0, 0];
      cm[q.cat][1]++;
      if (p < 0) skipped++;
      else if (p === q.ans) {
        correct++;
        cm[q.cat][0]++;
      } else wrong++;
    });
    const negCut = wrong * negMark;
    const score = correct - negCut;
    const pct = examQs.length ? Math.round((correct / examQs.length) * 100) : 0;
    return { correct, wrong, skipped, negCut, score, pct, cm };
  }, [examQs, picks, negMark]);

  const omrSessionSummary = useMemo<ActiveSession>(
    () => ({
      live: false,
      done: true,
      exam: true,
      qs: examQs,
      pick: picks,
      flagged,
      i: 0,
      showExp: false,
      neg: negMark,
      total: totalSecs,
      start: startMs,
      secs: elapsedSecs,
      c: evaluation.correct,
      w: evaluation.wrong,
      s: evaluation.skipped,
      score: evaluation.score,
      max: examQs.length,
      cm: evaluation.cm,
    }),
    [examQs, picks, flagged, negMark, totalSecs, startMs, elapsedSecs, evaluation],
  );

  const handleOpenResultCard = async () => {
    if (savingResultCard || !examQs.length) return;
    setSavingResultCard(true);
    try {
      const asset = await renderExamResultCardAsset({
        session: omrSessionSummary,
        learnerName: candidateName,
        setCode,
      });
      setDownloadPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return {
          url: asset.previewUrl,
          blob: asset.blob,
          filename: asset.filename,
          kind: 'card',
        };
      });
    } catch {
      onToast?.('রেজাল্ট কার্ড তৈরি করা যায়নি।');
    } finally {
      setSavingResultCard(false);
    }
  };

  const handleOpenOmrSheetDownload = async () => {
    if (savingOmrSheet || !examQs.length) return;
    setSavingOmrSheet(true);
    try {
      const asset = await renderOmrPracticeSheetAsset({
        questions: examQs,
        picks,
        candidateName,
        setCode,
        negMark,
        elapsedSecs,
        score: evaluation.score,
        correct: evaluation.correct,
        wrong: evaluation.wrong,
        skipped: evaluation.skipped,
      });
      setDownloadPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return {
          url: asset.previewUrl,
          blob: asset.blob,
          filename: asset.filename,
          kind: 'omr',
        };
      });
    } catch {
      onToast?.('OMR উত্তরপত্র তৈরি করা যায়নি।');
    } finally {
      setSavingOmrSheet(false);
    }
  };

  const filteredResultIndices = useMemo(() => {
    const indices: number[] = [];
    examQs.forEach((q, i) => {
      const p = picks[i] ?? -1;
      if (resultFilter === 'all') indices.push(i);
      else if (resultFilter === 'wrong' && p >= 0 && p !== q.ans) indices.push(i);
      else if (resultFilter === 'skipped' && p < 0) indices.push(i);
      else if (resultFilter === 'correct' && p === q.ans) indices.push(i);
    });
    return indices;
  }, [examQs, picks, resultFilter]);

  // Quick range chips when exam has > 30 questions
  const rangeBlocks = useMemo(() => {
    if (examQs.length <= 30) return [];
    const blocks: { start: number; end: number; label: string }[] = [];
    const step = examQs.length > 100 ? 50 : 25;
    for (let s = 0; s < examQs.length; s += step) {
      const e = Math.min(examQs.length - 1, s + step - 1);
      blocks.push({
        start: s,
        end: e,
        label: `${toBanglaDigits(s + 1)}–${toBanglaDigits(e + 1)}`,
      });
    }
    return blocks;
  }, [examQs.length]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col bg-canvas text-ink overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="BCS OMR শিট প্র্যাকটিস মোড"
    >
      {/* ===================== PHASE 1: SETUP ===================== */}
      {phase === 'setup' && (
        <>
          <header className="shrink-0 border-b border-line bg-surface/95 backdrop-blur-md px-4 sm:px-6 py-3.5">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a] shadow-xs">
                  <FileCheck2 className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-ink truncate">
                    অফিশিয়াল BCS OMR প্র্যাকটিস মোড
                  </h2>
                  <p className="text-xs text-ink-muted truncate">
                    বাস্তব পরীক্ষার মতো বৃত্ত ভরাট, সেট কোড, বলপেন লক ও লাইভ উত্তরপত্র মূল্যায়ন
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-ink-muted hover:text-ink cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 sm:py-8">
            <div className="mx-auto max-w-4xl space-y-5">
              {/* Candidate + OMR Sheet Preview Banner */}
              <div className="rounded-3xl border border-[#d6c79c] bg-[#fbf6e6] p-5 text-[#1d231e] shadow-sm dark:border-[#32453a] dark:bg-[#19221d] dark:text-[#ece5d2]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-dashed border-[#c7b789] dark:border-[#32453a] pb-4">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16271f] px-3 py-0.5 text-[11px] font-bold text-[#f7f2e3] dark:bg-[#38c18c] dark:text-[#0c1a13]">
                      <Sparkles className="h-3 w-3" />
                      BCS প্রিলিমিনারি OMR শিট
                    </span>
                    <h3 className="text-base sm:text-lg font-extrabold tracking-tight">
                      পরীক্ষার্থী: {candidateName}
                    </h3>
                    <p className="text-xs opacity-75">
                      প্রশ্নপত্র ও OMR বৃত্ত পাশাপাশি সিঙ্ক থাকবে — প্রতিটি ভরাট করা উত্তর স্বয়ংক্রিয়ভাবে হিসাব হবে
                    </p>
                  </div>
                  {/* Authentic mini OMR bubble sample */}
                  <div className="shrink-0 rounded-2xl border border-[#cab98a] bg-white/70 px-4 py-2.5 dark:border-[#32453a] dark:bg-[#111915]">
                    <p className="text-[10px] font-bold uppercase tracking-wider opacity-70 mb-1.5 text-center">
                      নমুনা বৃত্ত ভরাট
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold tabular-nums opacity-75">০১</span>
                      {(['ক', 'খ', 'গ', 'ঘ'] as const).map((ltr, i) => (
                        <span
                          key={ltr}
                          className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold border ${
                            i === 1
                              ? 'border-[#16271f] bg-[#16271f] text-[#fbf6e6] dark:border-[#38c18c] dark:bg-[#38c18c] dark:text-[#0c1a13]'
                              : 'border-[#7a7159]/60 text-[#4a4435] dark:border-[#6a7b71] dark:text-[#b4c4ba]'
                          }`}
                        >
                          {ltr}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Set Code Selector inside OMR header */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-bold">প্রশ্নপত্র সেট কোড বেছে নিন:</div>
                  <div className="flex items-center gap-2">
                    {SET_CODES.map((code) => {
                      const active = setCode === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setSetCode(code)}
                          className={`flex h-9 w-11 items-center justify-center rounded-xl border text-sm font-extrabold transition cursor-pointer ${
                            active
                              ? 'border-[#16271f] bg-[#16271f] text-[#f7f2e3] shadow-xs dark:border-[#38c18c] dark:bg-[#38c18c] dark:text-[#0c1a13]'
                              : 'border-[#cab98a] bg-white/75 text-[#383326] hover:bg-white dark:border-[#32453a] dark:bg-[#111915] dark:text-[#d9e2dc]'
                          }`}
                        >
                          {code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Source & Categories */}
              <section className="surface-card rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-ink">১. প্রশ্নের উৎস নির্বাচন</h3>
                    <p className="text-xs text-ink-muted">
                      বর্তমান পুল: {toBanglaDigits(candidatePool.length)}টি প্রশ্ন প্রস্তুত
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSourceMode('all')}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        sourceMode === 'all'
                          ? 'border-emerald-deep bg-emerald-deep text-white'
                          : 'border-line bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      সব বিষয় ({toBanglaDigits(questions.length)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceMode('categories')}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        sourceMode === 'categories'
                          ? 'border-emerald-deep bg-emerald-deep text-white'
                          : 'border-line bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      নির্দিষ্ট বিষয় বাছাই
                    </button>
                    {bookmarkedQuestions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSourceMode('bookmarks')}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          sourceMode === 'bookmarks'
                            ? 'border-brass bg-brass text-white'
                            : 'border-line bg-canvas text-ink-muted hover:text-ink'
                        }`}
                      >
                        বুকমার্ক ({toBanglaDigits(bookmarkedQuestions.length)})
                      </button>
                    )}
                  </div>
                </div>

                {sourceMode === 'categories' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-ink-muted">একাধিক বিষয় ট্যাপ করে নির্বাচন করুন</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedCats(allCats)}
                          className="font-semibold text-emerald-brand hover:underline cursor-pointer"
                        >
                          সব নিন
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedCats([])}
                          className="font-semibold text-ink-soft hover:underline cursor-pointer"
                        >
                          মুছুন
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto p-1">
                      {allCats.map((cat) => {
                        const active = selectedCats.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() =>
                              setSelectedCats((prev) =>
                                prev.includes(cat)
                                  ? prev.filter((c) => c !== cat)
                                  : [...prev, cat],
                              )
                            }
                            className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                              active
                                ? 'border-emerald-brand bg-emerald-tint text-emerald-deep dark:bg-emerald-brand/25 dark:text-[#7de0b7]'
                                : 'border-line bg-canvas text-ink-muted hover:border-emerald-brand/40'
                            }`}
                          >
                            {cat} ({toBanglaDigits(catCounts[cat] || 0)})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Count, Timer, Negative, Ballpoint Lock */}
              <section className="surface-card rounded-3xl p-5 space-y-5">
                <h3 className="text-sm font-bold text-ink">২. পরীক্ষার নিয়ম ও OMR সেটিংস</h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Question Count */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-ink-muted">প্রশ্নের সংখ্যা</label>
                    <div className="flex flex-wrap gap-1.5">
                      {QUESTION_COUNT_OPTIONS.map((cnt) => {
                        const active = questionCount === cnt;
                        return (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => {
                              setQuestionCount(cnt);
                              if (cnt === 200) setMinutesLimit(120);
                              else if (cnt === 100) setMinutesLimit(60);
                              else if (cnt === 50) setMinutesLimit(30);
                              else if (cnt <= 30) setMinutesLimit(cnt);
                            }}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums transition cursor-pointer ${
                              active
                                ? 'border-emerald-deep bg-emerald-deep text-white'
                                : 'border-line bg-canvas text-ink-muted hover:text-ink'
                            }`}
                          >
                            {toBanglaDigits(cnt)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Time Limit */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-ink-muted">সময়সীমা</label>
                    <div className="flex flex-wrap gap-1.5">
                      {TIME_OPTIONS.map((min) => {
                        const active = minutesLimit === min;
                        return (
                          <button
                            key={min}
                            type="button"
                            onClick={() => setMinutesLimit(min)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums transition cursor-pointer ${
                              active
                                ? 'border-emerald-deep bg-emerald-deep text-white'
                                : 'border-line bg-canvas text-ink-muted hover:text-ink'
                            }`}
                          >
                            {min === 0 ? 'মুক্ত' : `${toBanglaDigits(min)} মি.`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Negative Marking */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-ink-muted">নেগেটিভ মার্ক</label>
                    <div className="flex flex-wrap gap-1.5">
                      {NEG_OPTIONS.map((neg) => {
                        const active = negMark === neg;
                        return (
                          <button
                            key={neg}
                            type="button"
                            onClick={() => setNegMark(neg)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums transition cursor-pointer ${
                              active
                                ? 'border-brass bg-brass text-white'
                                : 'border-line bg-canvas text-ink-muted hover:text-ink'
                            }`}
                          >
                            {neg === 0 ? 'নেই (০)' : `-${formatScoreBn(neg)}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Always-Active Standard BCS OMR Rules */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="flex items-start gap-3 rounded-2xl border border-emerald-brand/45 bg-emerald-tint/55 dark:bg-emerald-brand/15 p-3.5 text-left">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface border border-line text-emerald-brand">
                      <Lock className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-bold text-ink">বলপেন লক মোড</p>
                        <span className="rounded-md bg-emerald-deep px-1.5 py-0.5 text-[10px] font-bold text-white">
                          সর্বদা চালু
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-muted leading-snug">
                        একবার বৃত্ত ভরাট করলে আর পরিবর্তন করা যাবে না — আসল BCS পরীক্ষার নিয়ম
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-brass/45 bg-brass-tint/50 dark:bg-brass/15 p-3.5 text-left">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface border border-line text-brass">
                      <Shuffle className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-bold text-ink">প্রশ্ন ও অপশন শাফল</p>
                        <span className="rounded-md bg-brass px-1.5 py-0.5 text-[10px] font-bold text-white">
                          সর্বদা চালু
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-muted leading-snug">
                        প্রতিটি পরীক্ষার আগে প্রশ্নের ক্রম ও ক/খ/গ/ঘ অপশনগুলো স্বয়ংক্রিয়ভাবে নতুন করে সাজানো হয়
                      </p>
                    </div>
                  </div>
                </div>

                {/* Launch Button */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-line/70">
                  <p className="text-xs text-ink-muted tabular-nums">
                    মোট <strong className="text-ink">{toBanglaDigits(Math.min(questionCount, candidatePool.length))}টি</strong> প্রশ্ন ·{' '}
                    {minutesLimit > 0 ? `${toBanglaDigits(minutesLimit)} মিনিট` : 'সময়সীমা নেই'} · সেট <strong className="text-ink">{setCode}</strong>
                  </p>
                  <button
                    type="button"
                    disabled={candidatePool.length === 0}
                    onClick={() => startOmrExam()}
                    className="hero-surface inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-105 disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current text-[#f0d07a]" />
                    OMR পরীক্ষা শুরু করুন
                  </button>
                </div>
              </section>
            </div>
          </main>
        </>
      )}

      {/* ===================== PHASE 2: LIVE OMR EXAM HALL ===================== */}
      {phase === 'exam' && (
        <>
          {/* Sticky Top Exam Hall Header */}
          <header className="shrink-0 border-b border-line bg-surface/98 backdrop-blur-md px-3 sm:px-6 py-2.5">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a] font-extrabold text-sm">
                  {setCode}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-ink truncate">
                      BCS OMR পরীক্ষাকক্ষ
                    </h2>
                    <span className="hidden md:inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
                      <Lock className="h-3 w-3 text-emerald-brand" />
                      বলপেন লক
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-muted tabular-nums">
                    ভরাট: <strong className="text-ink">{toBanglaDigits(answeredCount)}</strong> / {toBanglaDigits(examQs.length)}
                    {flaggedCount > 0 && ` · রিভিউ: ${toBanglaDigits(flaggedCount)}`}
                    {negMark > 0 && ` · নেগেটিভ -${formatScoreBn(negMark)}`}
                  </p>
                </div>
              </div>

              {/* Timer & Controls */}
              <div className="flex items-center gap-2">
                {totalSecs > 0 ? (
                  <div
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs sm:text-sm font-extrabold tabular-nums ${
                      timeLeft <= 60
                        ? 'border-bad/50 bg-bad-bg text-bad animate-pulse'
                        : 'border-brass-line bg-brass-tint/70 text-warn'
                    }`}
                  >
                    <Timer className="h-4 w-4 shrink-0" />
                    <span>{formatDuration(timeLeft)}</span>
                  </div>
                ) : (
                  <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-1.5 text-xs font-semibold text-ink-muted">
                    <Clock className="h-3.5 w-3.5" />
                    মুক্ত সময়
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => finalizeExam(false)}
                  className="hero-surface inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-white transition hover:brightness-110 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#f0d07a]" />
                  <span>জমা দিন</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmExitPrompt((v) => !v)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-canvas text-ink-muted hover:text-bad cursor-pointer"
                  aria-label="পরীক্ষা বাতিল করুন"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Mobile View Switcher (< lg) */}
            <div className="mx-auto mt-2.5 flex lg:hidden max-w-md rounded-xl border border-line bg-canvas p-1 gap-1">
              <button
                type="button"
                onClick={() => setMobilePane('booklet')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                  mobilePane === 'booklet'
                    ? 'bg-emerald-deep text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                প্রশ্নপত্র ({toBanglaDigits(examQs.length)})
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('omr')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                  mobilePane === 'omr'
                    ? 'bg-[#16271f] text-[#f7f2e3] dark:bg-[#38c18c] dark:text-[#0c1a13] shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                OMR শিট ({toBanglaDigits(answeredCount)}/{toBanglaDigits(examQs.length)})
              </button>
            </div>

            {/* Inline Confirmation Bars (never window.confirm) */}
            {confirmFinishPrompt && (
              <div className="mx-auto mt-2.5 flex max-w-4xl flex-wrap items-center justify-between gap-2 rounded-xl border border-brass-line bg-brass-tint/85 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink tabular-nums">
                    ভরাট {toBanglaDigits(answeredCount)} · বাকি{' '}
                    {toBanglaDigits(examQs.length - answeredCount)}
                    {flaggedCount > 0 ? ` · রিভিউ ${toBanglaDigits(flaggedCount)}` : ''}
                  </span>
                  <span className="text-ink-muted">— উত্তরপত্র জমা দেবেন?</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const firstBlank = picks.findIndex((p) => p < 0);
                      setConfirmFinishPrompt(false);
                      if (firstBlank >= 0) {
                        setOmrFilter('unanswered');
                        jumpToQuestion(firstBlank, true);
                      }
                    }}
                    className="rounded-lg border border-brass-line bg-surface px-3 py-1.5 font-semibold text-warn hover:bg-brass-tint cursor-pointer"
                  >
                    বাকি প্রশ্ন দেখুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmFinishPrompt(false)}
                    className="rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold text-ink cursor-pointer"
                  >
                    ফিরে যান
                  </button>
                  <button
                    type="button"
                    onClick={() => finalizeExam(true)}
                    className="rounded-lg bg-emerald-deep px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    হ্যাঁ, জমা দিন
                  </button>
                </div>
              </div>
            )}

            {confirmExitPrompt && (
              <div className="mx-auto mt-2.5 flex max-w-4xl flex-wrap items-center justify-between gap-2 rounded-xl border border-bad/40 bg-bad-bg/85 px-3.5 py-2 text-xs">
                <span className="font-bold text-bad">
                  পরীক্ষা শেষ না করেই বের হয়ে গেলে এই চেষ্টাটি বাতিল হবে। বের হবেন?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmExitPrompt(false)}
                    className="rounded-lg border border-line bg-surface px-3 py-1 font-semibold text-ink cursor-pointer"
                  >
                    চালিয়ে যান
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg bg-bad px-3 py-1 font-bold text-white cursor-pointer"
                  >
                    বের হয়ে যান
                  </button>
                </div>
              </div>
            )}
          </header>

          {/* Split Body: Left Question Booklet + Right Official OMR Sheet */}
          <div className="flex-1 min-h-0 mx-auto w-full max-w-7xl grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_420px] gap-4 px-3 sm:px-6 py-3 sm:py-4 overflow-hidden">
            {/* LEFT PANE: QUESTION BOOKLET */}
            <div
              className={`min-h-0 overflow-y-auto pr-0.5 space-y-3.5 pb-20 lg:pb-6 ${
                mobilePane === 'omr' ? 'hidden lg:block' : 'block'
              }`}
            >
              {rangeBlocks.length > 0 && (
                <div className="sticky top-0 z-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-xl border border-line bg-surface/95 backdrop-blur-sm px-2.5 py-1.5">
                  <span className="text-[11px] font-bold text-ink-soft shrink-0">দ্রুত যান:</span>
                  {rangeBlocks.map((b) => (
                    <button
                      key={b.start}
                      type="button"
                      onClick={() => jumpToQuestion(b.start)}
                      className="shrink-0 rounded-lg border border-line bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:border-emerald-brand hover:text-ink cursor-pointer tabular-nums"
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              )}

              {examQs.map((q, idx) => {
                const picked = picks[idx];
                const isActive = activeIdx === idx;
                const isFlagged = flagged[idx];
                const isLocked = lockMode && picked >= 0;

                return (
                  <div
                    key={`${q.id}-${idx}`}
                    ref={(el) => {
                      questionRefs.current[idx] = el;
                    }}
                    onClick={() => setActiveIdx(idx)}
                    className={`surface-card rounded-2xl p-4 sm:p-5 transition ${
                      isActive
                        ? 'ring-2 ring-emerald-brand/55 border-emerald-brand/60'
                        : 'hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-emerald-deep px-2 text-xs font-extrabold text-white tabular-nums">
                          {toBanglaDigits(String(idx + 1).padStart(2, '0'))}
                        </span>
                        <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
                          {q.cat}
                        </span>
                        {picked >= 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-tint px-2 py-0.5 text-[11px] font-bold text-emerald-deep dark:bg-emerald-brand/20 dark:text-[#7de0b7]">
                            {isLocked && <Lock className="h-3 w-3" />}
                            ভরাট: {OPTION_LETTERS[picked]}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFlag(idx);
                        }}
                        className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition cursor-pointer ${
                          isFlagged
                            ? 'border-brass bg-brass-tint text-warn'
                            : 'border-line bg-canvas text-ink-soft hover:text-ink'
                        }`}
                        title="পরে দেখার জন্য চিহ্নিত করুন"
                      >
                        <Flag className={`h-3 w-3 ${isFlagged ? 'fill-current' : ''}`} />
                        <span className="hidden sm:inline">রিভিউ</span>
                      </button>
                    </div>

                    <div className="text-[14.5px] sm:text-[15.5px] font-semibold leading-relaxed text-ink mb-3.5">
                      <MathText text={q.q} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.opts.map((opt, oIdx) => {
                        const isPicked = picked === oIdx;
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBubblePick(idx, oIdx);
                            }}
                            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                              isPicked
                                ? 'border-[#16271f] bg-[#16271f]/8 text-ink ring-1 ring-[#16271f]/30 dark:border-[#38c18c] dark:bg-[#38c18c]/15'
                                : 'border-line bg-canvas/70 text-ink-muted hover:border-emerald-brand/50 hover:text-ink'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold transition ${
                                isPicked
                                  ? 'border-[#16271f] bg-[#16271f] text-[#fbf6e6] dark:border-[#38c18c] dark:bg-[#38c18c] dark:text-[#0c1a13]'
                                  : 'border-line-strong bg-surface text-ink-muted'
                              }`}
                            >
                              {OPTION_LETTERS[oIdx]}
                            </span>
                            <span className="min-w-0 flex-1 text-[13.5px] font-medium leading-snug">
                              <MathText text={opt} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Mobile bottom bar inside booklet */}
              <div className="lg:hidden pt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobilePane('omr')}
                  className="flex-1 rounded-xl border border-[#cab98a] bg-[#fbf6e6] py-2.5 text-xs font-extrabold text-[#16271f] dark:border-[#32453a] dark:bg-[#19221d] dark:text-[#ece5d2] cursor-pointer"
                >
                  OMR শিট দেখুন ({toBanglaDigits(answeredCount)}/{toBanglaDigits(examQs.length)})
                </button>
                <button
                  type="button"
                  onClick={() => finalizeExam(false)}
                  className="hero-surface rounded-xl px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  জমা দিন
                </button>
              </div>
            </div>

            {/* RIGHT PANE: OFFICIAL BCS OMR ANSWER SHEET */}
            <aside
              className={`min-h-0 flex flex-col rounded-3xl border-2 border-[#cbb988] bg-[#fbf6e6] text-[#1d231e] shadow-md overflow-hidden dark:border-[#33483c] dark:bg-[#18211c] dark:text-[#ece5d2] ${
                mobilePane === 'booklet' ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {/* OMR Paper Top Block */}
              <div className="shrink-0 border-b-2 border-dashed border-[#cbb988] dark:border-[#33483c] bg-[#f4ecd5] dark:bg-[#131b17] px-4 py-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wide opacity-80">
                    বিসিএস প্রিলি · OMR উত্তরপত্র
                  </span>
                  <span className="rounded-md bg-[#16271f] px-2 py-0.5 text-[11px] font-extrabold text-[#fbf6e6] dark:bg-[#38c18c] dark:text-[#0c1a13]">
                    সেট: {setCode}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] opacity-85">
                  <span className="truncate font-semibold">নাম: {candidateName}</span>
                  <span className="tabular-nums shrink-0 font-bold">
                    ভরাট: {toBanglaDigits(answeredCount)}/{toBanglaDigits(examQs.length)}
                  </span>
                </div>

                {/* Live OMR Fill Progress Bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e3d7b7] dark:bg-[#233229]">
                  <div
                    className="h-full rounded-full bg-[#16271f] dark:bg-[#38c18c] transition-all duration-200"
                    style={{
                      width: `${examQs.length ? Math.round((answeredCount / examQs.length) * 100) : 0}%`,
                    }}
                  />
                </div>

                {/* Quick OMR Row Filters */}
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#cbb988] bg-white/60 p-0.5 dark:border-[#33483c] dark:bg-[#101814]">
                  {(
                    [
                      { id: 'all', label: `সব (${toBanglaDigits(examQs.length)})` },
                      {
                        id: 'unanswered',
                        label: `বাকি (${toBanglaDigits(examQs.length - answeredCount)})`,
                      },
                      { id: 'flagged', label: `রিভিউ (${toBanglaDigits(flaggedCount)})` },
                    ] as const
                  ).map((tab) => {
                    const active = omrFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setOmrFilter(tab.id)}
                        className={`rounded-lg py-1 text-[10.5px] font-bold transition cursor-pointer tabular-nums ${
                          active
                            ? 'bg-[#16271f] text-[#fbf6e6] dark:bg-[#38c18c] dark:text-[#0c1a13]'
                            : 'text-[#453f30]/80 hover:text-[#16271f] dark:text-[#b4c4ba] dark:hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable OMR Bubbles Rows */}
              <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-1">
                {(() => {
                  const visibleIndices = examQs
                    .map((_, i) => i)
                    .filter((i) => {
                      if (omrFilter === 'unanswered') return picks[i] < 0;
                      if (omrFilter === 'flagged') return Boolean(flagged[i]);
                      return true;
                    });
                  if (visibleIndices.length === 0) {
                    return (
                      <div className="py-8 text-center text-xs font-semibold opacity-75">
                        {omrFilter === 'unanswered'
                          ? 'সবগুলো প্রশ্নের বৃত্ত ভরাট করা হয়েছে!'
                          : 'কোনো প্রশ্ন রিভিউ হিসেবে চিহ্নিত নেই।'}
                      </div>
                    );
                  }
                  return visibleIndices.map((idx) => {
                    const q = examQs[idx];
                    const picked = picks[idx];
                    const isActive = activeIdx === idx;
                    const isFlagged = flagged[idx];
                    const isLocked = lockMode && picked >= 0;

                    return (
                      <div
                        key={`${q.id}-omr-${idx}`}
                        ref={(el) => {
                          omrRowRefs.current[idx] = el;
                        }}
                        className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 transition ${
                          isActive
                            ? 'bg-[#e9dec0] ring-1 ring-[#16271f]/35 dark:bg-[#23332a] dark:ring-[#38c18c]/45'
                            : 'hover:bg-[#f2e9cf] dark:hover:bg-[#1f2c25]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => jumpToQuestion(idx, true)}
                          className="flex items-center gap-1.5 min-w-[54px] text-left cursor-pointer"
                          title="এই প্রশ্নে যান"
                        >
                          <span className="text-xs font-extrabold tabular-nums">
                            {toBanglaDigits(String(idx + 1).padStart(2, '0'))}
                          </span>
                          {isFlagged && (
                            <Flag className="h-3 w-3 text-[#b87c18] fill-current shrink-0" />
                          )}
                          {isLocked && (
                            <Lock className="h-2.5 w-2.5 opacity-60 shrink-0" />
                          )}
                        </button>

                        <div className="flex items-center gap-2 sm:gap-2.5">
                          {[0, 1, 2, 3].map((oIdx) => {
                            const optLabel = OPTION_LETTERS[oIdx];
                            const filled = picked === oIdx;
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                onClick={() => handleBubblePick(idx, oIdx)}
                                aria-label={`প্রশ্ন ${idx + 1} অপশন ${optLabel}`}
                                className={`flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full border-[1.5px] text-xs font-extrabold transition active:scale-90 cursor-pointer ${
                                  filled
                                    ? 'border-[#16271f] bg-[#16271f] text-[#fbf6e6] shadow-[inset_0_1px_2px_rgba(255,255,255,0.2)] ring-2 ring-[#16271f]/20 dark:border-[#38c18c] dark:bg-[#38c18c] dark:text-[#0c1a13] dark:ring-[#38c18c]/25'
                                    : 'border-[#73694f]/65 bg-white/80 text-[#453f30] hover:border-[#16271f] dark:border-[#6c7e74] dark:bg-[#101814] dark:text-[#c2d1c8] dark:hover:border-[#38c18c]'
                                }`}
                              >
                                {optLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

              {/* OMR Bottom Footer */}
              <div className="shrink-0 border-t border-[#cbb988] dark:border-[#33483c] bg-[#f4ecd5] dark:bg-[#131b17] px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold opacity-80 tabular-nums">
                  বাকি: {toBanglaDigits(examQs.length - answeredCount)}টি
                </span>
                <button
                  type="button"
                  onClick={() => finalizeExam(false)}
                  className="rounded-xl bg-[#16271f] px-4 py-2 text-xs font-bold text-[#fbf6e6] transition hover:brightness-110 dark:bg-[#38c18c] dark:text-[#0c1a13] cursor-pointer"
                >
                  OMR উত্তরপত্র জমা দিন
                </button>
              </div>
            </aside>
          </div>
        </>
      )}

      {/* ===================== PHASE 3: EVALUATION & SCANNED OMR REVIEW ===================== */}
      {phase === 'result' && (
        <>
          <header className="shrink-0 border-b border-line bg-surface/95 backdrop-blur-md px-4 sm:px-6 py-3">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a]">
                  <Award className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-ink truncate">
                    OMR মূল্যায়ন ও বিশ্লেষণ · সেট {setCode}
                  </h2>
                  <p className="text-xs text-ink-muted truncate">
                    পরীক্ষার্থী: {candidateName} · সময় লেগেছে: {formatDuration(elapsedSecs)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPhase('setup')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-ink hover:border-emerald-brand cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-emerald-brand" />
                  নতুন OMR
                </button>
                {evaluation.wrong + evaluation.skipped > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const missed = examQs.filter((q, i) => picks[i] !== q.ans);
                      startOmrExam(missed);
                    }}
                    className="btn-brass !min-h-0 h-9 px-3.5 text-xs font-bold"
                  >
                    <BookOpenCheck className="h-3.5 w-3.5" />
                    ভুল/বাদ ({toBanglaDigits(evaluation.wrong + evaluation.skipped)}) আবার দিন
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-canvas text-ink-muted hover:text-ink cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5">
            <div className="mx-auto max-w-7xl space-y-5">
              {/* Hero Score Summary */}
              <section className="hero-surface rounded-3xl p-5 sm:p-6 text-white space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    {(() => {
                      const pct = Math.min(100, Math.max(0, evaluation.pct));
                      const r = 34;
                      const circ = 2 * Math.PI * r;
                      const offset = circ - (pct / 100) * circ;
                      return (
                        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                          <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90" aria-hidden="true">
                            <circle
                              cx="42"
                              cy="42"
                              r={r}
                              fill="none"
                              stroke="rgba(255,255,255,0.16)"
                              strokeWidth="6.5"
                            />
                            <circle
                              cx="42"
                              cy="42"
                              r={r}
                              fill="none"
                              stroke="#f5d27b"
                              strokeWidth="6.5"
                              strokeLinecap="round"
                              strokeDasharray={circ}
                              strokeDashoffset={offset}
                            />
                          </svg>
                          <div className="absolute flex flex-col items-center leading-none">
                            <span className="text-base font-extrabold text-[#f7dc8e] tabular-nums">
                              {toBanglaDigits(pct)}%
                            </span>
                            <span className="mt-0.5 text-[9px] text-white/75">সঠিকতা</span>
                          </div>
                        </div>
                      );
                    })()}
                    <div className="space-y-1 min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#f0d07a]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        অফিশিয়াল স্ক্যানকৃত ফলাফল
                      </span>
                      <h3 className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                        প্রাপ্ত নম্বর: {formatScoreBn(evaluation.score)} / {toBanglaDigits(examQs.length)}
                      </h3>
                      <p className="text-xs sm:text-[13px] text-white/80 tabular-nums">
                        নেগেটিভ কাটা: -{formatScoreBn(evaluation.negCut)} · সময়: {formatDuration(elapsedSecs)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
                    <div className="rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-center">
                      <p className="text-[11px] text-white/75">সঠিক</p>
                      <p className="text-lg sm:text-xl font-extrabold text-[#7de0b7] tabular-nums">
                        {toBanglaDigits(evaluation.correct)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-center">
                      <p className="text-[11px] text-white/75">ভুল</p>
                      <p className="text-lg sm:text-xl font-extrabold text-[#f7a495] tabular-nums">
                        {toBanglaDigits(evaluation.wrong)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-center">
                      <p className="text-[11px] text-white/75">বাদ</p>
                      <p className="text-lg sm:text-xl font-extrabold text-[#f0d07a] tabular-nums">
                        {toBanglaDigits(evaluation.skipped)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Result Card & Scanned OMR Download Actions */}
                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-white/15">
                  <button
                    type="button"
                    disabled={savingResultCard}
                    onClick={() => void handleOpenResultCard()}
                    className="btn-brass !min-h-0 h-10 px-4 text-xs sm:text-[13px] font-bold disabled:opacity-60"
                  >
                    {savingResultCard ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImageDown className="h-4 w-4" />
                    )}
                    {savingResultCard ? 'রেজাল্ট কার্ড তৈরি হচ্ছে…' : 'রেজাল্ট কার্ড ডাউনলোড (PNG)'}
                  </button>
                  <button
                    type="button"
                    disabled={savingOmrSheet}
                    onClick={() => void handleOpenOmrSheetDownload()}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/25 bg-white/12 px-4 text-xs sm:text-[13px] font-bold text-white transition hover:bg-white/20 disabled:opacity-60 cursor-pointer"
                  >
                    {savingOmrSheet ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4 text-[#f0d07a]" />
                    )}
                    {savingOmrSheet ? 'OMR শিট তৈরি হচ্ছে…' : 'স্ক্যানকৃত OMR শিট ডাউনলোড (PNG)'}
                  </button>
                </div>
              </section>

              {/* Split Review: Scanned OMR Verification Sheet + Detailed Question Solutions */}
              <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
                {/* Scanned OMR Verification Sheet */}
                <aside className="rounded-3xl border-2 border-[#cbb988] bg-[#fbf6e6] text-[#1d231e] shadow-sm overflow-hidden dark:border-[#33483c] dark:bg-[#18211c] dark:text-[#ece5d2] lg:sticky lg:top-4">
                  <div className="border-b border-dashed border-[#cbb988] dark:border-[#33483c] bg-[#f4ecd5] dark:bg-[#131b17] px-4 py-3 space-y-1.5">
                    <p className="text-xs font-extrabold">স্ক্যানকৃত OMR উত্তরপত্র যাচাই</p>
                    <div className="flex flex-wrap items-center gap-3 text-[10.5px] font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-ok" /> সঠিক
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-bad" /> আপনার ভুল
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full border-2 border-ok" /> আসল উত্তর
                      </span>
                    </div>
                  </div>

                  <div className="max-h-[420px] lg:max-h-[62vh] overflow-y-auto px-3 py-2.5 space-y-1">
                    {examQs.map((q, idx) => {
                      const picked = picks[idx];
                      const isCorrect = picked === q.ans;
                      const isWrong = picked >= 0 && picked !== q.ans;

                      return (
                        <button
                          key={`${q.id}-res-omr-${idx}`}
                          type="button"
                          onClick={() => {
                            setResultFilter('all');
                            window.setTimeout(() => {
                              resultQuestionRefs.current[idx]?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'center',
                              });
                            }, 30);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 hover:bg-[#f2e9cf] dark:hover:bg-[#1f2c25] cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5 text-xs font-extrabold tabular-nums">
                            {toBanglaDigits(String(idx + 1).padStart(2, '0'))}
                            {isCorrect && <Check className="h-3.5 w-3.5 text-ok" />}
                            {isWrong && <X className="h-3.5 w-3.5 text-bad" />}
                            {picked < 0 && <MinusCircle className="h-3 w-3 text-[#b87c18]" />}
                          </span>

                          <div className="flex items-center gap-2">
                            {[0, 1, 2, 3].map((oIdx) => {
                              const isRealAns = q.ans === oIdx;
                              const isUserPick = picked === oIdx;
                              let cls =
                                'border-[#73694f]/45 bg-white/60 text-[#453f30]/75 dark:border-[#6c7e74]/50 dark:bg-[#101814] dark:text-[#b4c4ba]/70';
                              if (isUserPick && isRealAns) {
                                cls = 'border-ok bg-ok text-white';
                              } else if (isUserPick && !isRealAns) {
                                cls = 'border-bad bg-bad text-white line-through';
                              } else if (isRealAns) {
                                cls = 'border-2 border-ok bg-ok/15 text-ok font-extrabold';
                              }
                              return (
                                <span
                                  key={oIdx}
                                  className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-bold ${cls}`}
                                >
                                  {OPTION_LETTERS[oIdx]}
                                </span>
                              );
                            })}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </aside>

                {/* Detailed Question Review */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { id: 'all', label: `সব (${toBanglaDigits(examQs.length)})` },
                        { id: 'wrong', label: `ভুল (${toBanglaDigits(evaluation.wrong)})` },
                        { id: 'skipped', label: `বাদ (${toBanglaDigits(evaluation.skipped)})` },
                        { id: 'correct', label: `সঠিক (${toBanglaDigits(evaluation.correct)})` },
                      ] as { id: ResultFilter; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setResultFilter(f.id)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                          resultFilter === f.id
                            ? 'border-emerald-deep bg-emerald-deep text-white'
                            : 'border-line bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredResultIndices.length === 0 ? (
                    <div className="surface-card rounded-2xl p-8 text-center text-sm text-ink-muted">
                      এই ক্যাটাগরিতে কোনো প্রশ্ন নেই।
                    </div>
                  ) : (
                    filteredResultIndices.map((idx) => {
                      const q = examQs[idx];
                      const picked = picks[idx];
                      const isCorrect = picked === q.ans;
                      const isBookmarked = bookmarkSet.has(q.id);
                      const cleanedExp = cleanExplanationText(q.exp);

                      return (
                        <div
                          key={`${q.id}-rev-${idx}`}
                          ref={(el) => {
                            resultQuestionRefs.current[idx] = el;
                          }}
                          className="surface-card rounded-2xl p-4 sm:p-5 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`flex h-7 min-w-[28px] items-center justify-center rounded-lg px-2 text-xs font-extrabold text-white tabular-nums ${
                                  isCorrect
                                    ? 'bg-ok'
                                    : picked >= 0
                                      ? 'bg-bad'
                                      : 'bg-warn'
                                }`}
                              >
                                {toBanglaDigits(String(idx + 1).padStart(2, '0'))}
                              </span>
                              <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
                                {q.cat}
                              </span>
                              {isCorrect ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-ok">
                                  <CheckCircle2 className="h-3.5 w-3.5" /> সঠিক
                                </span>
                              ) : picked >= 0 ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-bad">
                                  <XCircle className="h-3.5 w-3.5" /> ভুল ({OPTION_LETTERS[picked]})
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-warn">
                                  <AlertTriangle className="h-3.5 w-3.5" /> উত্তর করা হয়নি
                                </span>
                              )}
                            </div>

                            {onToggleBookmark && (
                              <button
                                type="button"
                                onClick={() => onToggleBookmark(q.id)}
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                                  isBookmarked
                                    ? 'border-brass bg-brass-tint text-brass'
                                    : 'border-line bg-canvas text-ink-soft hover:text-ink'
                                }`}
                                aria-label="বুকমার্ক"
                              >
                                <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
                              </button>
                            )}
                          </div>

                          <div className="text-[14.5px] sm:text-[15.5px] font-semibold text-ink leading-relaxed">
                            <MathText text={q.q} />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.opts.map((opt, oIdx) => {
                              const isReal = q.ans === oIdx;
                              const isPicked = picked === oIdx;
                              let cls = 'border-line bg-canvas/60 text-ink-muted';
                              if (isReal) {
                                cls = 'border-ok bg-ok-bg text-ink font-semibold';
                              } else if (isPicked) {
                                cls = 'border-bad bg-bad-bg text-bad';
                              }
                              return (
                                <div
                                  key={oIdx}
                                  className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs sm:text-[13px] ${cls}`}
                                >
                                  <span
                                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                                      isReal
                                        ? 'bg-ok text-white'
                                        : isPicked
                                          ? 'bg-bad text-white'
                                          : 'border border-line-strong bg-surface text-ink-muted'
                                    }`}
                                  >
                                    {OPTION_LETTERS[oIdx]}
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <MathText text={opt} />
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          {cleanedExp && (
                            <div className="rounded-xl border border-emerald-brand/25 bg-emerald-tint/45 px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted dark:bg-emerald-brand/10">
                              <strong className="text-emerald-deep dark:text-[#7de0b7]">ব্যাখ্যা: </strong>
                              <MathText text={cleanedExp} />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </main>
        </>
      )}

      {/* Result Card / OMR Sheet Preview & Download Lightbox */}
      {downloadPreview && (
        <div
          className="modal-sheet-backdrop z-[70] bg-black/75"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              URL.revokeObjectURL(downloadPreview.url);
              setDownloadPreview(null);
            }
          }}
        >
          <div className="modal-sheet-panel flex w-full max-w-xl max-h-[92dvh] flex-col overflow-hidden rounded-3xl border border-brass-line bg-surface shadow-2xl">
            <div className="modal-sheet-handle shrink-0" />
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  {downloadPreview.kind === 'card'
                    ? 'অফিশিয়াল রেজাল্ট কার্ড প্রিভিউ'
                    : 'স্ক্যানকৃত OMR উত্তরপত্র প্রিভিউ'}
                </h3>
                <p className="text-[11px] text-ink-muted">
                  প্রজ্ঞাচর্চা সিল ও ক্রেডিটসহ হাই-রেজোলিউশন PNG
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(downloadPreview.url);
                  setDownloadPreview(null);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-ink-muted hover:text-ink cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto bg-canvas/80 p-4 flex items-center justify-center">
              <img
                src={downloadPreview.url}
                alt={
                  downloadPreview.kind === 'card'
                    ? 'অফিশিয়াল রেজাল্ট কার্ড'
                    : 'স্ক্যানকৃত OMR উত্তরপত্র'
                }
                className="max-h-[62dvh] w-auto rounded-2xl border border-line shadow-md object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-surface px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  void shareExamResultCardBlob(
                    downloadPreview.blob,
                    downloadPreview.filename,
                    omrSessionSummary,
                  ).then((res) => {
                    if (res === 'unsupported') {
                      downloadExamResultCardBlob(downloadPreview.blob, downloadPreview.filename);
                      onToast?.('সরাসরি ডিভাইসে ডাউনলোড করা হয়েছে।');
                    }
                  });
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-canvas px-4 text-xs font-bold text-ink hover:border-emerald-brand cursor-pointer"
              >
                <Share2 className="h-4 w-4 text-emerald-brand" />
                শেয়ার করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadExamResultCardBlob(downloadPreview.blob, downloadPreview.filename);
                  onToast?.(
                    downloadPreview.kind === 'card'
                      ? 'রেজাল্ট কার্ড ডাউনলোড হয়েছে!'
                      : 'OMR উত্তরপত্র ডাউনলোড হয়েছে!',
                  );
                }}
                className="hero-surface inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-xs font-bold text-white shadow-xs hover:brightness-110 cursor-pointer"
              >
                <Download className="h-4 w-4 text-[#f0d07a]" />
                ডাউনলোড করুন (PNG)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
};
