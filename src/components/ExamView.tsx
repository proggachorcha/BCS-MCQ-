import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  Bookmark,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  Flag,
  ImageDown,
  Loader2,
  MinusCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  Swords,
  Timer,
  X,
  XCircle,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
} from 'lucide-react';
import { OPTION_LETTERS } from '../lib/constants';
import { formatScoreBn, PUBLIC_SITE_URL, toBanglaDigits } from '../lib/bangladesh';
import {
  downloadExamResultCardBlob,
  renderExamResultCardAsset,
} from '../lib/examResultCard';
import {
  cleanExplanationText,
  countCategories,
  formatDuration,
  stableQuestionId,
} from '../lib/parser';
import {
  buildReadyModelTestSets,
  loadReadyTestShuffleSeed,
  saveReadyTestShuffleSeed,
  type ReadyModelTestSet,
  type ReadyTestCompletion,
} from '../lib/bcsFeatures';
import { buildChallengeShareUrl, type ChallengePayload } from '../lib/studyTools';
import { buildChallengeRoomUrl, type LiveChallenge } from '../lib/challengesApi';
import { CelebrationBurst } from './CelebrationBurst';
import { MathText } from './MathText';
import { SocialShareModal, type SocialSharePayload } from './SocialShareModal';
import type {
  ActiveSession,
  ExamSetup,
  Question,
  ReportMistakeTarget,
} from '../types';

interface ExamViewProps {
  questions: Question[];
  setup: ExamSetup;
  onSetupChange: (next: ExamSetup) => void;
  session: ActiveSession | null;
  timeLeft: number;
  onStartSession: (customQuestions?: Question[]) => void;
  onPickOption: (optionIdx: number) => void;
  onToggleFlag: () => void;
  onNavigate: (index: number) => void;
  onToggleExp: () => void;
  onFinishSession: () => void;
  onQuitSession: () => void;
  onResetToSetup: () => void;
  onRetryMissed: () => void;
  onGoLibrary: () => void;
  onReportMistake?: (target: ReportMistakeTarget) => void;
  bookmarkedIds?: string[];
  onToggleBookmark?: (id: string) => void;
  onStartBookmarkExam?: (mode: 'practice' | 'exam') => void;
  mistakeIds?: string[];
  mistakeCount?: number;
  dueMistakeCount?: number;
  onOpenMistakeNotebook?: () => void;
  onOpenChallengeModal?: () => void;
  activeChallenge?: ChallengePayload | null;
  activeRoom?: LiveChallenge | null;
  onOpenScorecard?: (roomId: string, room?: LiveChallenge) => void;
  onClearActiveChallenge?: () => void;
  creatorName?: string;
  onToast?: (msg: string) => void;
  onStartBcs200Mock?: () => void;
  onOpenBcsSimulator?: () => void;
  onOpenSyllabus?: () => void;
  readyCompletions?: Record<string, ReadyTestCompletion>;
  onStartReadyModelTest?: (set: ReadyModelTestSet, mode: 'practice' | 'exam') => void;
  onOpenOmr?: () => void;
  onOpenBcsArchive?: () => void;
  onOpenAiTutor?: (question: Question) => void;
}

type ReviewFilter = 'all' | 'wrong' | 'skipped' | 'correct';

export const ExamView: React.FC<ExamViewProps> = ({
  questions,
  setup,
  onSetupChange,
  session,
  timeLeft,
  onStartSession,
  onPickOption,
  onToggleFlag,
  onNavigate,
  onToggleExp,
  onFinishSession,
  onQuitSession,
  onResetToSetup,
  onRetryMissed,
  onGoLibrary,
  onReportMistake,
  bookmarkedIds = [],
  onToggleBookmark,
  onStartBookmarkExam,
  mistakeIds = [],
  mistakeCount = 0,
  dueMistakeCount = 0,
  onOpenMistakeNotebook,
  onOpenChallengeModal,
  activeChallenge,
  activeRoom,
  onOpenScorecard,
  onClearActiveChallenge,
  creatorName = 'বন্ধু',
  onToast,
  onStartBcs200Mock,
  onOpenBcsSimulator,
  onOpenSyllabus,
  readyCompletions = {},
  onStartReadyModelTest,
  onOpenOmr,
  onOpenBcsArchive,
  onOpenAiTutor,
}) => {
  const [readyShuffleSeed, setReadyShuffleSeed] = useState<number>(() =>
    loadReadyTestShuffleSeed(),
  );
  const readyModelTests = useMemo(
    () => buildReadyModelTestSets(questions, readyShuffleSeed),
    [questions, readyShuffleSeed],
  );
  const [setupError, setSetupError] = useState('');
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [openReviewExp, setOpenReviewExp] = useState<Record<string, boolean>>({});
  const [celebrate, setCelebrate] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [cardPreview, setCardPreview] = useState<{
    url: string;
    blob: Blob;
    filename: string;
  } | null>(null);
  const [shareModalPayload, setShareModalPayload] = useState<SocialSharePayload | null>(null);
  const [navFilter, setNavFilter] = useState<string>('all');
  const [setupTab, setSetupTab] = useState<'custom' | 'ready' | 'special'>('custom');
  const [customSource, setCustomSource] = useState<'all' | 'mistakes' | 'bookmarks'>('all');
  const [examFontStep, setExamFontStep] = useState<0 | 1 | 2>(() => {
    try {
      const v = Number(localStorage.getItem('bcs_exam_font'));
      return v === 0 || v === 2 ? v : 1;
    } catch {
      return 1;
    }
  });
  const [navSheetOpen, setNavSheetOpen] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);

  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);
  const mistakeSet = useMemo(() => new Set(mistakeIds), [mistakeIds]);

  const setFontStep = (next: 0 | 1 | 2) => {
    setExamFontStep(next);
    try {
      localStorage.setItem('bcs_exam_font', String(next));
    } catch {
      // ignore storage errors
    }
  };

  const catCounts = useMemo(() => countCategories(questions), [questions]);
  const catNames = useMemo(
    () => Object.keys(catCounts).sort((a, b) => a.localeCompare(b, 'bn')),
    [catCounts],
  );

  const sessionCats = useMemo(() => {
    if (!session?.qs.length) return [];
    return Array.from(new Set(session.qs.map((q) => q.cat)));
  }, [session?.qs]);

  // Selected pool size
  const filteredSourceQuestions = useMemo(() => {
    if (customSource === 'mistakes') {
      return questions.filter((q) => mistakeSet.has(q.id));
    }
    if (customSource === 'bookmarks') {
      return questions.filter((q) => bookmarkedSet.has(q.id));
    }
    const selectedSet = new Set(setup.cats);
    return questions.filter((q) => selectedSet.has(q.cat));
  }, [questions, setup.cats, customSource, mistakeSet, bookmarkedSet]);

  const poolCount = filteredSourceQuestions.length;

  useEffect(() => {
    if (!session) {
      setSetupError('');
      setNavFilter('all');
      setNavSheetOpen(false);
      setSubmitConfirmOpen(false);
    }
  }, [session]);

  // Desktop keyboard shortcuts during active practice/exam sessions
  useEffect(() => {
    if (!session || session.done || submitConfirmOpen || navSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const currentQ = session.qs[session.i];
      if (!currentQ) return;
      const pickedNow = session.pick[session.i];
      const revealedNow = !session.exam && pickedNow >= 0;

      const key = e.key.toLowerCase();
      if (key >= '1' && key <= '4') {
        const idx = Number(key) - 1;
        if (idx < currentQ.opts.length && !revealedNow) {
          e.preventDefault();
          onPickOption(idx);
        }
        return;
      }
      if (key === 'n' || e.key === 'ArrowRight') {
        if (session.i < session.qs.length - 1) {
          e.preventDefault();
          onNavigate(session.i + 1);
        }
        return;
      }
      if (key === 'p' || e.key === 'ArrowLeft') {
        if (session.i > 0) {
          e.preventDefault();
          onNavigate(session.i - 1);
        }
        return;
      }
      if (key === 'b' && onToggleBookmark) {
        e.preventDefault();
        onToggleBookmark(currentQ.id);
        return;
      }
      if (key === 'f') {
        e.preventDefault();
        onToggleFlag();
        return;
      }
      if (e.key === 'Enter' && revealedNow && session.i < session.qs.length - 1) {
        e.preventDefault();
        onNavigate(session.i + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    session,
    submitConfirmOpen,
    navSheetOpen,
    onPickOption,
    onNavigate,
    onToggleBookmark,
    onToggleFlag,
  ]);

  useEffect(() => {
    if (session?.done) {
      setReviewFilter('all');
      setOpenReviewExp({});
      const pct = session.max ? Math.round((session.c / session.max) * 100) : 0;
      if (pct >= 80 && session.max >= 5) {
        setCelebrate(true);
        const timer = window.setTimeout(() => setCelebrate(false), 3200);
        return () => window.clearTimeout(timer);
      }
    } else {
      setCelebrate(false);
    }
    return undefined;
  }, [session?.done, session?.c, session?.max]);

  useEffect(() => {
    const url = cardPreview?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [cardPreview?.url]);

  // Empty question bank state
  if (!questions.length) {
    return (
      <div className="animate-soft-enter rounded-2xl border border-line bg-surface p-8 sm:p-10 text-center shadow-sm">
        <h2 className="text-xl font-bold text-ink">আগে প্রশ্নব্যাংক লোড করুন</h2>
        <p className="mt-2 text-sm text-ink-muted">
          পরীক্ষা বা অনুশীলন শুরু করতে লাইব্রেরি থেকে প্রশ্ন সিঙ্ক হওয়া পর্যন্ত অপেক্ষা করুন।
        </p>
        <button
          type="button"
          onClick={onGoLibrary}
          className="mt-5 rounded-xl bg-emerald-deep px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-hover transition-colors"
        >
          প্রশ্নব্যাংকে যান
        </button>
      </div>
    );
  }

  // ==================== 1. RUNNING SESSION ====================
  if (session && !session.done) {
    const q = session.qs[session.i];
    const picked = session.pick[session.i];
    const isFlagged = Boolean(session.flagged[session.i]);
    const isLast = session.i === session.qs.length - 1;
    const answeredCount = session.pick.filter((x) => x >= 0).length;
    const flaggedCount = session.flagged.filter(Boolean).length;
    const reveal = !session.exam && picked >= 0;
    const isLowTime = session.exam && timeLeft <= 60;
    const isMath = /গণিত|math/i.test(q.cat);
    const progressPct = ((session.i + 1) / session.qs.length) * 100;
    const unansweredCount = session.qs.length - answeredCount;
    const nextUnansweredIdx = (() => {
      if (unansweredCount === 0) return -1;
      for (let offset = 1; offset <= session.qs.length; offset++) {
        const candidate = (session.i + offset) % session.qs.length;
        if (session.pick[candidate] < 0) return candidate;
      }
      return -1;
    })();
    const questionTextCls =
      examFontStep === 0
        ? 'text-[16.5px] sm:text-[18px]'
        : examFontStep === 2
          ? 'text-[21px] sm:text-[24px]'
          : 'text-[19px] sm:text-[21px]';
    const optionTextCls =
      examFontStep === 0
        ? 'text-[14px]'
        : examFontStep === 2
          ? 'text-[17.5px]'
          : 'text-[15.5px]';
    const requestFinish = () => {
      if (session.exam) {
        setSubmitConfirmOpen(true);
      } else {
        onFinishSession();
      }
    };

    const renderNavigatorBody = (closeOnPick: boolean) => (
      <div className="space-y-3">
        {/* Zero-scroll 3-column Status Filter */}
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-canvas p-1">
          {(
            [
              { id: 'all', label: `সব (${toBanglaDigits(session.qs.length)})` },
              { id: 'unanswered', label: `বাকি (${toBanglaDigits(unansweredCount)})` },
              { id: 'flagged', label: `রিভিউ (${toBanglaDigits(flaggedCount)})` },
            ] as const
          ).map((chip) => {
            const active = navFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setNavFilter(chip.id)}
                className={`min-h-[34px] rounded-lg px-1.5 py-1 text-[10.5px] font-bold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                  active
                    ? 'bg-emerald-deep text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Subject Filter Select */}
        {sessionCats.length > 1 && (
          <select
            value={navFilter.startsWith('cat:') ? navFilter : 'all'}
            onChange={(e) => setNavFilter(e.target.value)}
            aria-label="বিষয় অনুযায়ী প্রশ্ন"
            className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink"
          >
            <option value="all">সব বিষয়</option>
            {sessionCats.map((c) => (
              <option key={c} value={`cat:${c}`}>
                {c}
              </option>
            ))}
          </select>
        )}

        {/* Number Grid */}
        <div className="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-5 gap-2 max-h-64 overflow-y-auto pr-0.5">
          {session.qs.map((itemQ, idx) => {
            if (navFilter === 'unanswered' && session.pick[idx] >= 0) return null;
            if (navFilter === 'flagged' && !session.flagged[idx]) return null;
            if (navFilter.startsWith('cat:') && itemQ.cat !== navFilter.slice(4)) return null;
            const isCurrent = idx === session.i;
            const isAns = session.pick[idx] >= 0;
            const fl = session.flagged[idx];
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onNavigate(idx);
                  if (closeOnPick) setNavSheetOpen(false);
                }}
                aria-label={`প্রশ্ন ${idx + 1}${isAns ? ' (উত্তর দেওয়া)' : ''}${fl ? ' (চিহ্নিত)' : ''}`}
                className={`relative h-10 rounded-xl border font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  isAns
                    ? 'border-emerald-brand bg-emerald-brand text-white'
                    : 'border-line bg-canvas/50 text-ink hover:border-line-strong'
                } ${isCurrent ? 'ring-2 ring-brass ring-offset-1' : ''}`}
              >
                {idx + 1}
                {fl && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-brass border border-white"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2.5 border-t border-line/70 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-emerald-brand" />
            উত্তর দেওয়া
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-line bg-canvas" />
            বাকি
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brass" />
            রিভিউ
          </span>
        </div>
      </div>
    );

    return (
      <div
        className={`animate-soft-enter ${
          session.exam
            ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_296px] gap-6 items-start'
            : 'mx-auto max-w-3xl space-y-4'
        }`}
      >
        {/* Main Question Stage */}
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-7 shadow-sm">
          {/* Compact Sticky Top Metadata, Timer & Progress Strip */}
          <div className="sticky top-2 z-20 -mx-1.5 sm:-mx-2 rounded-xl border border-line/80 bg-surface/95 px-3 py-2 backdrop-blur-sm shadow-[0_4px_14px_-6px_rgba(0,0,0,0.08)]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2 text-ink-muted min-w-0">
                <span className="font-semibold text-brass truncate max-w-[140px] sm:max-w-xs">{q.cat}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-xs font-bold tabular-nums text-ink shrink-0">
                  {session.i + 1}/{session.qs.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {session.exam && (
                  <div
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-mono font-semibold tabular-nums ${
                      isLowTime
                        ? 'border-bad-line bg-bad-bg text-bad'
                        : 'border-brass-line bg-brass-tint text-warn'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span>{formatDuration(timeLeft)}</span>
                    {isLowTime && <span className="font-sans hidden sm:inline">কম সময়</span>}
                  </div>
                )}

                {onToggleBookmark && (
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(q.id)}
                    aria-pressed={bookmarkedSet.has(q.id)}
                    aria-label={bookmarkedSet.has(q.id) ? 'বুকমার্ক সরান' : 'বুকমার্ক করুন'}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 sm:px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      bookmarkedSet.has(q.id)
                        ? 'border-brass bg-brass-tint text-warn'
                        : 'border-line bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${
                        bookmarkedSet.has(q.id) ? 'fill-current text-brass' : ''
                      }`}
                    />
                    <span className="hidden sm:inline">
                      {bookmarkedSet.has(q.id) ? 'বুকমার্কড' : 'বুকমার্ক'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleFlag}
                  aria-pressed={isFlagged}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 sm:px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isFlagged
                      ? 'border-brass bg-brass-tint text-warn'
                      : 'border-line bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span className="hidden min-[380px]:inline">
                    {isFlagged ? 'চিহ্নিত' : 'রিভিউ'}
                  </span>
                </button>

                {/* Compact Font Size Toggle */}
                <div className="hidden min-[420px]:inline-flex h-8 items-center rounded-lg border border-line bg-canvas p-0.5">
                  <button
                    type="button"
                    disabled={examFontStep === 0}
                    onClick={() => setFontStep(examFontStep === 2 ? 1 : 0)}
                    aria-label="লেখা ছোট করুন"
                    className="h-full rounded px-1.5 text-[11px] font-bold text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
                  >
                    A−
                  </button>
                  <button
                    type="button"
                    disabled={examFontStep === 2}
                    onClick={() => setFontStep(examFontStep === 0 ? 1 : 2)}
                    aria-label="লেখা বড় করুন"
                    className="h-full rounded px-1.5 text-[11px] font-bold text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
                  >
                    A+
                  </button>
                </div>

                {/* Mobile Navigator Sheet Trigger */}
                {session.exam && (
                  <button
                    type="button"
                    onClick={() => setNavSheetOpen(true)}
                    aria-label="প্রশ্ন তালিকা খুলুন"
                    className="lg:hidden inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-brand/35 bg-emerald-tint/65 px-2 text-xs font-bold text-emerald-deep cursor-pointer"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span className="hidden min-[460px]:inline">তালিকা</span>
                  </button>
                )}
              </div>
            </div>

            {/* Hairline Progress Bar */}
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-brand via-brass to-emerald-brand transition-transform duration-300 origin-left"
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
            </div>
          </div>

          {/* Question Text */}
          <h2 className={`exam-question-prose mt-6 ${questionTextCls} font-semibold text-ink whitespace-pre-wrap`}>
            <MathText text={q.q} cat={q.cat} />
          </h2>

          {/* Options */}
          <div className="mt-6 space-y-2.5">
            {q.opts.map((opt, idx) => {
              let containerCls =
                'border-line bg-surface text-ink hover:border-emerald-brand/50 hover:bg-emerald-tint/35';
              let badgeCls =
                'border-line-strong text-ink-muted bg-canvas';

              if (reveal) {
                if (idx === q.ans) {
                  containerCls = 'border-ok bg-ok-bg text-ink';
                  badgeCls = 'border-ok bg-ok text-white';
                } else if (idx === picked) {
                  containerCls = 'border-bad bg-bad-bg text-ink';
                  badgeCls = 'border-bad bg-bad text-white';
                } else {
                  containerCls = 'border-line bg-surface text-ink-muted opacity-75';
                }
              } else if (idx === picked) {
                containerCls = 'border-emerald-brand bg-emerald-tint text-ink';
                badgeCls = 'border-emerald-brand bg-emerald-brand text-white';
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={reveal}
                  onClick={() => onPickOption(idx)}
                  className={`flex w-full min-h-[54px] items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-colors duration-150 ${containerCls} ${
                    reveal && idx === q.ans && picked === q.ans ? 'animate-pop-correct' : ''
                  } ${
                    reveal && idx === picked && idx !== q.ans ? 'animate-shake-wrong' : ''
                  } ${
                    reveal ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold transition-colors ${badgeCls}`}
                  >
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className={`flex-1 min-w-0 ${optionTextCls} leading-[1.6]`}>
                    <MathText text={opt} cat={q.cat} />
                  </span>
                  {reveal && idx === q.ans && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-ok" />
                  )}
                  {reveal && idx === picked && idx !== q.ans && (
                    <XCircle className="h-5 w-5 shrink-0 text-bad" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Instant Feedback (Practice Mode) */}
          {reveal && (
            <div
              className={`mt-4 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold ${
                picked === q.ans
                  ? 'border-ok-line bg-ok-bg text-ok'
                  : 'border-bad-line bg-bad-bg text-bad'
              }`}
            >
              {picked === q.ans ? (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>সঠিক উত্তর! দারুণ হয়েছে।</span>
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>
                    ভুল উত্তর — সঠিক উত্তর {OPTION_LETTERS[q.ans]}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Expandable Explanation (Practice Mode) */}
          {(() => {
            const cleanExp = cleanExplanationText(q.exp);
            if (!reveal || !cleanExp) return null;
            return (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={onToggleExp}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-emerald-brand hover:bg-emerald-tint transition-colors"
                >
                  {session.showExp ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  {session.showExp
                    ? isMath
                      ? 'সমাধান লুকান'
                      : 'ব্যাখ্যা লুকান'
                    : isMath
                      ? 'সমাধান দেখুন'
                      : 'ব্যাখ্যা দেখুন'}
                </button>
                {session.showExp && (
                  <div className="mt-2.5 rounded-xl border border-brass-line bg-brass-tint px-4 py-3 text-[15px] leading-relaxed text-ink whitespace-pre-wrap">
                    <MathText text={cleanExp} cat={q.cat} />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Clear Selection (Exam) & Report Mistake Button (No answers revealed in live exam) */}
          {((session.exam && picked >= 0) || onReportMistake) && (
            <div className="mt-4 pt-3 border-t border-line/60 flex flex-wrap items-center justify-between gap-2">
              {session.exam && picked >= 0 ? (
                <button
                  type="button"
                  onClick={() => onPickOption(-1)}
                  className="text-xs font-semibold text-ink-soft hover:text-bad transition-colors cursor-pointer"
                >
                  উত্তর মুছুন
                </button>
              ) : (
                <span />
              )}

              {onReportMistake && (
                <button
                  type="button"
                  onClick={() =>
                    onReportMistake({
                      questionId: q.id,
                      questionCat: q.cat,
                      questionText: q.q,
                      questionRef: `${session.exam ? 'চলমান পরীক্ষা' : 'অনুশীলন'} · ${q.cat} · প্রশ্ন #${session.i + 1}`,
                      source: session.exam ? 'exam' : 'practice',
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-muted hover:border-bad-line hover:bg-bad-bg hover:text-bad transition-colors cursor-pointer"
                >
                  <Flag className="h-3 w-3" />
                  <span>ভুল রিপোর্ট</span>
                </button>
              )}
            </div>
          )}

          {/* Desktop Keyboard Hints */}
          <div className="hidden lg:flex items-center gap-4 mt-6 pt-4 border-t border-line/70 text-xs text-ink-soft">
            <span>
              <kbd className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
                A
              </kbd>
              –
              <kbd className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
                {OPTION_LETTERS[q.opts.length - 1]}
              </kbd>{' '}
              উত্তর নির্বাচন
            </span>
            <span>
              <kbd className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
                ←
              </kbd>{' '}
              <kbd className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
                →
              </kbd>{' '}
              আগের / পরের
            </span>
            <span>
              <kbd className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
                F
              </kbd>{' '}
              রিভিউ চিহ্ন
            </span>
          </div>

          {/* Navigation Controls */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={session.i === 0}
                onClick={() => onNavigate(session.i - 1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                আগের
              </button>

              {session.exam && unansweredCount > 0 && nextUnansweredIdx >= 0 && nextUnansweredIdx !== session.i && (
                <button
                  type="button"
                  onClick={() => onNavigate(nextUnansweredIdx)}
                  className="inline-flex items-center gap-1 rounded-xl border border-brass-line bg-brass-tint/60 px-3 py-2.5 text-xs font-bold text-warn hover:bg-brass-tint transition-colors whitespace-nowrap cursor-pointer"
                >
                  পরের খালি ({toBanglaDigits(unansweredCount)})
                </button>
              )}
            </div>

            {isLast ? (
              <button
                type="button"
                onClick={requestFinish}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-deep px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-hover transition-colors whitespace-nowrap cursor-pointer"
              >
                {session.exam ? 'জমা দিন (Submit)' : 'শেষ করুন (Finish)'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate(session.i + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-deep px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-hover transition-colors whitespace-nowrap cursor-pointer"
              >
                {!session.exam && picked < 0 ? 'বাদ দিন (Skip)' : 'পরের'}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          <p className="hidden lg:block mt-4 pt-3 border-t border-line/60 text-center text-[11px] font-medium text-ink-soft">
            দ্রুত অনুশীলন কিবোর্ড: ১–৪ উত্তর · N পরের · P আগের · B বুকমার্ক · F রিভিউ
          </p>
        </section>

        {/* Exam Mode Sticky Navigator Palette OR Practice Quit Action */}
        {session.exam ? (
          <aside className="hidden lg:block lg:sticky lg:top-6 rounded-2xl border border-line bg-surface p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">প্রশ্ন ন্যাভিগেটর</h3>
                <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                  {toBanglaDigits(answeredCount)} / {toBanglaDigits(session.qs.length)} উত্তর দেওয়া
                  {flaggedCount > 0 ? ` · ${toBanglaDigits(flaggedCount)} রিভিউ` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={requestFinish}
                className="rounded-xl bg-emerald-deep px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-hover transition-colors whitespace-nowrap cursor-pointer"
              >
                জমা দিন
              </button>
            </div>

            {renderNavigatorBody(false)}

            <button
              type="button"
              onClick={onQuitSession}
              className="w-full rounded-xl border border-bad-line bg-surface py-2 text-xs font-semibold text-bad hover:bg-bad-bg transition-colors cursor-pointer"
            >
              পরীক্ষা বাতিল করুন
            </button>
          </aside>
        ) : (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onQuitSession}
              className="rounded-xl border border-bad-line bg-surface px-4 py-2 text-xs font-semibold text-bad hover:bg-bad-bg transition-colors cursor-pointer"
            >
              সেশন বন্ধ করুন (End session)
            </button>
          </div>
        )}

        {/* Mobile Exam Navigator Bottom Sheet */}
        {session.exam && navSheetOpen && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setNavSheetOpen(false);
            }}
          >
            <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-4 shadow-xl space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-ink">প্রশ্ন তালিকা</h3>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {toBanglaDigits(answeredCount)} / {toBanglaDigits(session.qs.length)} উত্তর · {toBanglaDigits(unansweredCount)} বাকি
                    {flaggedCount > 0 ? ` · ${toBanglaDigits(flaggedCount)} রিভিউ` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNavSheetOpen(false)}
                  aria-label="বন্ধ করুন"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderNavigatorBody(true)}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setNavSheetOpen(false);
                    onQuitSession();
                  }}
                  className="rounded-xl border border-bad-line bg-surface py-2 text-xs font-semibold text-bad hover:bg-bad-bg cursor-pointer"
                >
                  পরীক্ষা বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNavSheetOpen(false);
                    requestFinish();
                  }}
                  className="rounded-xl bg-emerald-deep py-2 text-xs font-bold text-white hover:bg-emerald-hover cursor-pointer"
                >
                  জমা দিন
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

        {/* Submit Confirmation Dialog */}
        {session.exam && submitConfirmOpen && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSubmitConfirmOpen(false);
            }}
          >
            <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-xl space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-ink">পরীক্ষা জমা দেবেন?</h3>
                <p className="text-xs text-ink-muted">
                  জমা দেওয়ার আগে নিচের সারাংশ দেখে নিন।
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-ok-line bg-ok-bg px-2 py-2.5">
                  <p className="text-lg font-bold text-ok tabular-nums">{toBanglaDigits(answeredCount)}</p>
                  <p className="text-[10.5px] font-semibold text-ok">উত্তর দেওয়া</p>
                </div>
                <div className="rounded-xl border border-line bg-canvas px-2 py-2.5">
                  <p className="text-lg font-bold text-ink tabular-nums">{toBanglaDigits(unansweredCount)}</p>
                  <p className="text-[10.5px] font-semibold text-ink-muted">বাকি আছে</p>
                </div>
                <div className="rounded-xl border border-brass-line bg-brass-tint px-2 py-2.5">
                  <p className="text-lg font-bold text-warn tabular-nums">{toBanglaDigits(flaggedCount)}</p>
                  <p className="text-[10.5px] font-semibold text-warn">রিভিউ চিহ্ন</p>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                {unansweredCount > 0 && nextUnansweredIdx >= 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitConfirmOpen(false);
                      onNavigate(nextUnansweredIdx);
                    }}
                    className="w-full rounded-xl border border-brass-line bg-brass-tint/70 py-2.5 text-xs font-bold text-warn hover:bg-brass-tint cursor-pointer"
                  >
                    বাকি প্রশ্নগুলোতে যান ({toBanglaDigits(unansweredCount)}টি)
                  </button>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSubmitConfirmOpen(false)}
                    className="btn-secondary !min-h-0 h-10 text-xs font-semibold cursor-pointer"
                  >
                    ফিরে যান
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitConfirmOpen(false);
                      onFinishSession();
                    }}
                    className="btn-primary !min-h-0 h-10 text-xs font-bold cursor-pointer"
                  >
                    নিশ্চিত জমা দিন
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
      </div>
    );
  }

  // ==================== 2. RESULT SCREEN ====================
  if (session && session.done) {
    const pct = session.max ? Math.round((session.c / session.max) * 100) : 0;
    const filteredReview = session.qs
      .map((q, idx) => ({ q, idx, pick: session.pick[idx] }))
      .filter(({ q, pick }) => {
        if (reviewFilter === 'correct') return pick === q.ans;
        if (reviewFilter === 'wrong') return pick >= 0 && pick !== q.ans;
        if (reviewFilter === 'skipped') return pick < 0;
        return true;
      });

    const shareChallengeWithScore = async () => {
      const label = activeRoom?.label || activeChallenge?.l || '১-বনাম-১ কুইজ';
      const payload: ChallengePayload = {
        c: creatorName || 'বন্ধু',
        ids: session.qs.map((q) => stableQuestionId(q.cat, q.q)),
        sc: session.score,
        cr: session.c,
        t: session.max,
        l: label,
      };
      const url = activeRoom
        ? buildChallengeRoomUrl(activeRoom.id, payload)
        : buildChallengeShareUrl(payload);
      const text = activeRoom
        ? `প্রজ্ঞাচর্চা ১-বনাম-১ লাইভ চ্যালেঞ্জ (${label}, কোড: #${activeRoom.code}) — আমার স্কোর ${Number(session.score.toFixed(2))}! লাইভ স্কোরকার্ডে খেলুন: ${url}`
        : `প্রজ্ঞাচর্চায় আমি ${toBanglaDigits(session.max)}টি প্রশ্নে ${toBanglaDigits(session.c)}টি সঠিক (স্কোর ${Number(session.score.toFixed(2))}) পেয়েছি! পারলে হারিয়ে দেখাও: ${url}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: '১-বনাম-১ বিসিএস চ্যালেঞ্জ', text, url });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }
      setShareModalPayload({
        title: '১-বনাম-১ বিসিএস চ্যালেঞ্জ',
        text,
        url,
      });
    };

    const handleDownloadResultCard = async () => {
      if (savingCard) return;
      setSavingCard(true);
      try {
        const asset = await renderExamResultCardAsset({
          session,
          learnerName: creatorName || 'শিক্ষার্থী',
          challengeTitle: activeRoom?.label || activeChallenge?.l,
        });
        setCardPreview({
          url: asset.previewUrl,
          blob: asset.blob,
          filename: asset.filename,
        });
      } catch {
        onToast?.('রেজাল্ট কার্ড তৈরি করা যায়নি।');
      } finally {
        setSavingCard(false);
      }
    };

    const handleSharePreviewedCard = () => {
      if (!cardPreview) return;
      const pct = session.max ? Math.round((session.c / session.max) * 100) : 0;
      setShareModalPayload({
        title: 'প্রজ্ঞাচর্চা রেজাল্ট কার্ড',
        text: `প্রজ্ঞাচর্চায় আমার স্কোর: ${formatScoreBn(session.score)}/${toBanglaDigits(session.max)} (সঠিক ${toBanglaDigits(session.c)}টি, নির্ভুলতা ${toBanglaDigits(pct)}%)! প্রিলিমিনারি অনুশীলন ও মডেল টেস্ট দিন প্রজ্ঞাচর্চায়:`,
        url: PUBLIC_SITE_URL,
        imageBlob: cardPreview.blob,
        imageFilename: cardPreview.filename,
        imagePreviewUrl: cardPreview.url,
      });
    };

    const wonChallenge =
      activeChallenge && typeof activeChallenge.sc === 'number'
        ? session.score >= activeChallenge.sc
        : null;

    return (
      <div className="animate-soft-enter space-y-6">
        <CelebrationBurst active={celebrate} />

        {/* Live 1v1 Scorecard Banner */}
        {activeRoom && onOpenScorecard && (
          <section className="hero-surface rounded-2xl p-4 sm:p-5 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f5d27b]">
                <Swords className="h-4 w-4" />
                লাইভ ১-বনাম-১ রুম · #{activeRoom.code}
              </div>
              <h3 className="mt-1 text-base font-bold">
                {activeRoom.label} · {toBanglaDigits(activeRoom.questionCount)} প্রশ্ন
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenScorecard(activeRoom.id, activeRoom)}
                className="btn-brass !min-h-0 h-9 px-3.5 text-xs font-bold"
              >
                <BarChart3 className="h-4 w-4" />
                লাইভ স্কোরকার্ড দেখুন
              </button>
              {onClearActiveChallenge && (
                <button
                  type="button"
                  onClick={onClearActiveChallenge}
                  className="rounded-xl border border-white/25 bg-white/10 px-3 h-9 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              )}
            </div>
          </section>
        )}

        {/* Legacy URL-only 1v1 Comparison Card */}
        {!activeRoom && activeChallenge && typeof activeChallenge.sc === 'number' && (
          <section className="hero-surface rounded-2xl p-5 text-white flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f5d27b]">
                <Swords className="h-4 w-4" />
                ১-বনাম-১ চ্যালেঞ্জ ফলাফল
              </div>
              <h3 className="mt-1 text-lg font-bold">
                {session.score > activeChallenge.sc
                  ? `অভিনন্দন! আপনি ${activeChallenge.c}-কে হারিয়েছেন`
                  : session.score === activeChallenge.sc
                    ? `${activeChallenge.c}-এর সাথে সমান স্কোর (ড্র)!`
                    : `${activeChallenge.c} এগিয়ে আছেন — আবার চেষ্টা করুন!`}
              </h3>
              <p className="mt-0.5 text-xs text-white/80 tabular-nums">
                আপনি: {Number(session.score.toFixed(2))} · {activeChallenge.c}: {activeChallenge.sc} ({toBanglaDigits(session.max)}টি প্রশ্ন)
              </p>
            </div>
            <div className="flex items-center gap-2">
              {wonChallenge !== null && onClearActiveChallenge && (
                <button
                  type="button"
                  onClick={onClearActiveChallenge}
                  className="rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              )}
            </div>
          </section>
        )}

        {/* Summary Card with SVG Accuracy Ring */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-8 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-5">
              {/* Crisp Circular SVG Accuracy Ring */}
              {(() => {
                const r = 42;
                const circ = 2 * Math.PI * r;
                const offset = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;
                const strokeColor =
                  pct >= 75
                    ? 'var(--color-emerald-brand)'
                    : pct >= 45
                      ? 'var(--color-brass)'
                      : 'var(--color-bad)';
                return (
                  <div className="relative flex h-24 w-24 sm:h-28 sm:w-28 shrink-0 items-center justify-center">
                    <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
                      <circle
                        cx="50"
                        cy="50"
                        r={r}
                        fill="none"
                        stroke="var(--color-surface-subtle)"
                        strokeWidth="8.5"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={r}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="8.5"
                        strokeLinecap="round"
                        strokeDasharray={circ}
                        strokeDashoffset={offset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-lg sm:text-xl font-extrabold text-ink tabular-nums leading-none">
                        {toBanglaDigits(pct)}%
                      </span>
                      <span className="mt-0.5 text-[10px] font-semibold text-ink-soft">
                        নির্ভুলতা
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink-muted">
                  {session.exam ? 'মডেল টেস্টের ফলাফল' : 'অনুশীলনের ফলাফল'}
                </p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-4xl sm:text-5xl font-bold tracking-tight text-emerald-deep tabular-nums">
                    {formatScoreBn(Number(session.score.toFixed(2)))}
                  </span>
                  <span className="text-lg sm:text-xl font-medium text-ink-soft tabular-nums">
                    / {toBanglaDigits(session.max)}
                  </span>
                </div>
                <p className="mt-1.5 text-xs sm:text-sm text-ink-muted tabular-nums">
                  সময় {formatDuration(session.secs)}
                  {session.neg > 0 ? ` · প্রতি ভুলে −${formatScoreBn(session.neg)}` : ''}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 sm:min-w-[320px]">
              <div className="rounded-xl border border-ok-line bg-ok-bg px-3 py-3 text-center">
                <CheckCircle2 className="mx-auto h-4 w-4 text-ok mb-1" />
                <div className="text-xl sm:text-2xl font-bold text-ok tabular-nums">
                  {toBanglaDigits(session.c)}
                </div>
                <div className="text-xs font-medium text-ok">সঠিক</div>
              </div>
              <div className="rounded-xl border border-bad-line bg-bad-bg px-3 py-3 text-center">
                <XCircle className="mx-auto h-4 w-4 text-bad mb-1" />
                <div className="text-xl sm:text-2xl font-bold text-bad tabular-nums">
                  {toBanglaDigits(session.w)}
                </div>
                <div className="text-xs font-medium text-bad">ভুল</div>
              </div>
              <div className="rounded-xl border border-warn-line bg-warn-bg px-3 py-3 text-center">
                <MinusCircle className="mx-auto h-4 w-4 text-warn mb-1" />
                <div className="text-xl sm:text-2xl font-bold text-warn tabular-nums">
                  {toBanglaDigits(session.s)}
                </div>
                <div className="text-xs font-medium text-warn">বাদ</div>
              </div>
            </div>
          </div>

          {/* Category Breakdown */}
          <div className="mt-7 pt-6 border-t border-line">
            <h3 className="text-sm font-bold text-ink mb-4">বিষয়ভিত্তিক ফলাফল</h3>
            <div className="space-y-3.5">
              {Object.entries(session.cm).map(([cat, [correct, total]]) => {
                const ratio = total ? Math.round((correct / total) * 100) : 0;
                return (
                  <div key={cat}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span className="font-medium text-ink">{cat}</span>
                      <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
                        {correct}/{total} ({ratio}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                      <div
                        className="h-full rounded-full bg-emerald-brand transition-transform duration-300 origin-left"
                        style={{ transform: `scaleX(${ratio / 100})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Result Actions */}
          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={session.w + session.s === 0}
              onClick={onRetryMissed}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-deep px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-hover disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              ভুল ও বাদ প্রশ্ন আবার অনুশীলন
            </button>
            <button
              type="button"
              onClick={() => void shareChallengeWithScore()}
              className="btn-brass h-[42px] px-4 text-xs sm:text-sm"
            >
              <Share2 className="h-4 w-4" />
              বন্ধুকে চ্যালেঞ্জ পাঠান
            </button>
            <button
              type="button"
              disabled={savingCard}
              onClick={() => void handleDownloadResultCard()}
              className="inline-flex h-[42px] items-center gap-2 rounded-xl border border-emerald-brand/40 bg-emerald-tint px-4 text-xs sm:text-sm font-semibold text-emerald-deep hover:bg-emerald-brand/15 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {savingCard ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImageDown className="h-4 w-4" />
              )}
              {savingCard ? 'তৈরি হচ্ছে…' : 'রেজাল্ট কার্ড (PNG)'}
            </button>
            <button
              type="button"
              onClick={onResetToSetup}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap cursor-pointer"
            >
              নতুন পরীক্ষা সাজান
            </button>
          </div>
        </section>

        {/* Detailed Question Review */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h3 className="text-lg font-bold text-ink">প্রশ্ন ধরে ধরে পর্যালোচনা</h3>
            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const reviewWithExp = filteredReview.filter(({ q }) => Boolean(cleanExplanationText(q.exp)));
                if (!reviewWithExp.length) return null;
                const allOpen = reviewWithExp.every(({ q }) => Boolean(openReviewExp[q.id]));
                return (
                  <button
                    type="button"
                    onClick={() => {
                      if (allOpen) {
                        setOpenReviewExp({});
                      } else {
                        const next: Record<string, boolean> = {};
                        reviewWithExp.forEach(({ q }) => {
                          next[q.id] = true;
                        });
                        setOpenReviewExp(next);
                      }
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-emerald-brand/30 bg-emerald-tint/50 px-3 text-[11.5px] font-bold text-emerald-deep hover:bg-emerald-tint transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {allOpen ? 'সব ব্যাখ্যা বন্ধ করুন' : 'সব ব্যাখ্যা খুলুন'}
                  </button>
                );
              })()}
              <div className="flex flex-wrap gap-1 rounded-xl bg-surface-subtle p-1">
                {(
                  [
                    ['all', `সব (${session.qs.length})`],
                    ['wrong', `ভুল (${session.w})`],
                    ['skipped', `বাদ (${session.s})`],
                    ['correct', `সঠিক (${session.c})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReviewFilter(key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                      reviewFilter === key
                        ? 'bg-surface text-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredReview.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">
              এই বিভাগে কোনো প্রশ্ন নেই।
            </p>
          ) : (
            <div className="divide-y divide-line">
              {filteredReview.map(({ q, idx, pick }) => {
                const isSkipped = pick < 0;
                const isCorrect = pick === q.ans;
                const isExpOpen = Boolean(openReviewExp[q.id]);
                const isMath = /গণিত|math/i.test(q.cat);

                return (
                  <article key={`${q.id}-${idx}`} className="py-5 first:pt-1 last:pb-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-brass">{q.cat}</span>
                      <div className="flex items-center gap-2">
                        {onToggleBookmark && (
                          <button
                            type="button"
                            onClick={() => onToggleBookmark(q.id)}
                            aria-label="বুকমার্ক টগল"
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                              bookmarkedSet.has(q.id)
                                ? 'bg-brass-tint text-brass'
                                : 'text-ink-soft hover:bg-surface-subtle hover:text-brass'
                            }`}
                          >
                            <Bookmark
                              className={`h-3.5 w-3.5 ${bookmarkedSet.has(q.id) ? 'fill-current' : ''}`}
                            />
                          </button>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isSkipped
                              ? 'text-warn'
                              : isCorrect
                                ? 'text-ok'
                                : 'text-bad'
                          }`}
                        >
                          {isSkipped ? (
                            <>
                              <MinusCircle className="h-3.5 w-3.5" />
                              বাদ
                            </>
                          ) : isCorrect ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              সঠিক
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3.5 w-3.5" />
                              ভুল
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    <p className="mt-2 text-[16.5px] font-semibold leading-[1.65] text-ink whitespace-pre-wrap">
                      <span className="text-[15px] text-ink-soft mr-1.5 tabular-nums">
                        {idx + 1}.
                      </span>
                      <MathText text={q.q} cat={q.cat} />
                    </p>

                    <ul className="mt-3 space-y-1.5 text-[15px]">
                      {q.opts.map((opt, optIdx) => {
                        const ansOpt = optIdx === q.ans;
                        const wrongPick = optIdx === pick && !isCorrect;
                        return (
                          <li
                            key={optIdx}
                            className={`flex items-baseline gap-2.5 rounded-lg px-3 py-1.5 ${
                              ansOpt
                                ? 'bg-ok-bg text-ok font-semibold'
                                : wrongPick
                                  ? 'bg-bad-bg text-bad font-semibold'
                                  : 'text-ink-muted'
                            }`}
                          >
                            <span className="text-[14.5px] font-semibold shrink-0 w-5">
                              {OPTION_LETTERS[optIdx]}.
                            </span>
                            <span className="flex-1 min-w-0 leading-[1.6]">
                              <MathText text={opt} cat={q.cat} />
                              {wrongPick && (
                                <span className="ml-2 text-xs font-normal">
                                  (আপনার উত্তর)
                                </span>
                              )}
                            </span>
                            {ansOpt && <Check className="h-4 w-4 shrink-0 self-center" />}
                          </li>
                        );
                      })}
                    </ul>

                    {(() => {
                      const cleanExp = cleanExplanationText(q.exp);
                      if (!cleanExp && !onReportMistake && !onOpenAiTutor) return null;
                      return (
                        <div className="mt-3 pt-2.5 border-t border-line/60 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {cleanExp ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenReviewExp((prev) => ({
                                    ...prev,
                                    [q.id]: !prev[q.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-emerald-brand hover:underline cursor-pointer"
                              >
                                {isExpOpen ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                                {isMath ? 'সমাধান দেখুন' : 'ব্যাখ্যা দেখুন'}
                              </button>
                            ) : (
                              <span />
                            )}

                            <div className="flex items-center gap-2">
                              {onOpenAiTutor && (
                                <button
                                  type="button"
                                  onClick={() => onOpenAiTutor(q)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-brand hover:bg-emerald-tint/60 transition-colors cursor-pointer"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  <span>AI দিয়ে বুঝুন</span>
                                </button>
                              )}

                              {onReportMistake && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onReportMistake({
                                      questionId: q.id,
                                      questionCat: q.cat,
                                      questionText: q.q,
                                      questionRef: `ফলাফল রিভিউ · ${q.cat} · প্রশ্ন #${idx + 1}`,
                                      source: 'review',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-bad-bg hover:text-bad transition-colors cursor-pointer"
                                >
                                  <Flag className="h-3 w-3" />
                                  <span>ভুল রিপোর্ট</span>
                                </button>
                              )}
                            </div>
                          </div>
                          {cleanExp && isExpOpen && (
                            <div className="rounded-xl border border-brass-line bg-brass-tint px-3.5 py-2.5 text-sm leading-relaxed text-ink whitespace-pre-wrap">
                              <MathText text={cleanExp} cat={q.cat} />
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Result Card Preview Modal */}
        {cardPreview && typeof document !== 'undefined' && createPortal(
          <div
            className="modal-sheet-backdrop z-[80] bg-black/70"
            role="dialog"
            aria-modal="true"
            aria-label="রেজাল্ট কার্ড প্রিভিউ"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCardPreview(null);
            }}
          >
            <div className="modal-sheet-panel surface-card flex max-h-[calc(100dvh-20px)] sm:max-h-[calc(100dvh-40px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl">
              <div className="modal-sheet-handle shrink-0" />
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-3">
                <div className="min-w-0">
                  <h4 className="truncate text-sm font-bold text-ink">
                    রেজাল্ট কার্ড প্রিভিউ (৪:৪ HD PNG)
                  </h4>
                  <p className="text-[11px] text-ink-muted">
                    ডাউনলোড বা শেয়ার করার আগে কার্ডটি দেখে নিন
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      downloadExamResultCardBlob(cardPreview.blob, cardPreview.filename);
                      onToast?.('রেজাল্ট কার্ড PNG ডাউনলোড হয়েছে!');
                    }}
                    className="btn-primary !min-h-0 h-8 px-3 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    ডাউনলোড (PNG)
                  </button>
                  <button
                    type="button"
                    onClick={handleSharePreviewedCard}
                    className="btn-brass !min-h-0 h-8 px-3 text-xs"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    শেয়ার
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardPreview(null)}
                    aria-label="বন্ধ করুন"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="min-h-0 overflow-y-auto bg-[#eceae2] dark:bg-[#0d1613] p-3 sm:p-5 flex items-center justify-center">
                <img
                  src={cardPreview.url}
                  alt="রেজাল্ট কার্ড প্রিভিউ"
                  className="max-h-[calc(100dvh-165px)] w-auto max-w-[540px] object-contain rounded-xl border border-line shadow-lg"
                />
              </div>
            </div>
          </div>,
          document.body,
        )}

        <SocialShareModal
          open={Boolean(shareModalPayload)}
          payload={shareModalPayload}
          onClose={() => setShareModalPayload(null)}
          onToast={onToast}
        />
      </div>
    );
  }

  // ==================== 3. SETUP SCREEN ====================
  const toggleCat = (name: string) => {
    const exists = setup.cats.includes(name);
    const nextCats = exists
      ? setup.cats.filter((c) => c !== name)
      : [...setup.cats, name];
    onSetupChange({ ...setup, cats: nextCats });
    setSetupError('');
  };

  const handleLaunch = () => {
    if (!poolCount) {
      setSetupError(
        customSource === 'mistakes'
          ? 'ভুল খাতায় কোনো প্রশ্ন নেই।'
          : customSource === 'bookmarks'
            ? 'কোনো বুকমার্ক করা প্রশ্ন নেই।'
            : 'অন্তত একটি বিষয় (Category) নির্বাচন করুন।',
      );
      return;
    }
    setSetupError('');
    if (customSource === 'all') {
      onStartSession();
      return;
    }
    // Shuffle filtered mistake/bookmark pool and respect numeric limit
    const shuffled = [...filteredSourceQuestions].sort(() => Math.random() - 0.5);
    const limit = parseInt(setup.n, 10);
    const chosen = Number.isFinite(limit) && limit > 0 ? shuffled.slice(0, limit) : shuffled;
    onStartSession(chosen);
  };

  const targetCountDisplay = (() => {
    const parsed = parseInt(setup.n, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(parsed, poolCount);
    }
    return poolCount;
  })();

  const hasReadyTab = Boolean(onStartReadyModelTest && readyModelTests.length > 0);
  const hasSpecialTab = Boolean(
    ((onOpenBcsSimulator || onStartBcs200Mock) && questions.length > 0) ||
    (onOpenOmr && questions.length > 0) ||
    (onOpenBcsArchive && questions.length > 0),
  );
  const effectiveTab =
    setupTab === 'ready' && !hasReadyTab
      ? 'custom'
      : setupTab === 'special' && !hasSpecialTab
        ? 'custom'
        : setupTab;

  return (
    <div className="animate-soft-enter max-w-4xl space-y-5">
      <section className="surface-card rounded-3xl overflow-hidden">
        <div className="editorial-banner relative overflow-hidden p-5 sm:p-6 space-y-4 border-0 border-b border-brass-line/70 rounded-none">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-brass/12 dark:bg-brass/14"
          />
          <div className="relative space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-emerald-deep dark:text-[#7de0b7]">
              <ClipboardCheck className="h-3.5 w-3.5 text-emerald-brand dark:text-[#7de0b7] shrink-0" />
              <span>বিসিএস ও প্রিলিমিনারি পরীক্ষা</span>
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-emerald-deep dark:text-ink">
                পরীক্ষা ও অনুশীলন সাজান
              </h2>
              <span className="editorial-underline" />
            </div>
            <p className="text-xs sm:text-[13px] text-ink-muted max-w-xl">
              নিজের মতো কাস্টম পরীক্ষা, রেডি মডেল টেস্ট অথবা বিশেষ OMR ও গ্রুপ রুম বেছে নিন
            </p>
          </div>

          <div className={`relative grid w-full ${onOpenSyllabus ? 'grid-cols-2 sm:flex' : 'grid-cols-3 sm:flex'} gap-2 sm:w-auto sm:flex-wrap sm:items-center pt-0.5`}>
            {onStartBookmarkExam && (
              <button
                type="button"
                onClick={() => onStartBookmarkExam(setup.mode)}
                className="flex min-h-[38px] flex-row items-center justify-center gap-1.5 rounded-full border border-brass-line/80 bg-brass-tint/65 px-3 py-1.5 text-ink transition-all hover:border-brass hover:bg-surface active:scale-[0.97] cursor-pointer dark:bg-brass/15 dark:border-brass/35 dark:hover:bg-brass/25"
              >
                <Bookmark className={`h-3.5 w-3.5 text-brass shrink-0 ${bookmarkedIds.length ? 'fill-current' : ''}`} />
                <span className="truncate text-[12px] font-semibold leading-tight tabular-nums">
                  বুকমার্ক ({toBanglaDigits(bookmarkedIds.length)})
                </span>
              </button>
            )}
            {onOpenMistakeNotebook && (
              <button
                type="button"
                onClick={onOpenMistakeNotebook}
                className="flex min-h-[38px] flex-row items-center justify-center gap-1.5 rounded-full border border-bad/25 bg-surface/90 px-3 py-1.5 text-ink transition-all hover:border-bad/55 hover:bg-bad-bg/60 active:scale-[0.97] cursor-pointer dark:bg-surface"
              >
                <BookOpenCheck className="h-3.5 w-3.5 text-bad shrink-0" />
                <span className="truncate text-[12px] font-semibold leading-tight tabular-nums">
                  ভুল খাতা {dueMistakeCount > 0 ? `(আজ ${toBanglaDigits(dueMistakeCount)})` : `(${toBanglaDigits(mistakeCount)})`}
                </span>
              </button>
            )}
            {onOpenChallengeModal && (
              <button
                type="button"
                onClick={onOpenChallengeModal}
                className="flex min-h-[38px] flex-row items-center justify-center gap-1.5 rounded-full border border-brass-line/80 bg-brass-tint/65 px-3 py-1.5 text-ink transition-all hover:border-brass hover:bg-surface active:scale-[0.97] cursor-pointer dark:bg-brass/15 dark:border-brass/35 dark:hover:bg-brass/25"
              >
                <Swords className="h-3.5 w-3.5 text-brass shrink-0" />
                <span className="truncate text-[12px] font-semibold leading-tight">
                  <span className="sm:hidden">চ্যালেঞ্জ</span>
                  <span className="hidden sm:inline">লাইভ চ্যালেঞ্জ</span>
                </span>
              </button>
            )}
            {onOpenSyllabus && (
              <button
                type="button"
                onClick={onOpenSyllabus}
                className="flex min-h-[38px] flex-row items-center justify-center gap-1.5 rounded-full border border-emerald-brand/25 bg-surface/90 px-3 py-1.5 text-ink transition-all hover:border-emerald-brand/60 hover:bg-emerald-tint/60 active:scale-[0.97] cursor-pointer dark:bg-surface"
              >
                <ClipboardCheck className="h-3.5 w-3.5 text-emerald-brand shrink-0" />
                <span className="truncate text-[12px] font-semibold leading-tight">সিলেবাস</span>
              </button>
            )}
          </div>
        </div>

        {/* 3-Tab Switcher: Custom Exam · Ready Mocks · Special Modes */}
        <div className="px-4 sm:px-6 pt-4">
          <nav
            aria-label="পরীক্ষার ধরন"
            className="grid grid-cols-3 gap-1 rounded-2xl border border-line bg-canvas p-1"
          >
            <button
              type="button"
              onClick={() => setSetupTab('custom')}
              className={`min-h-[40px] rounded-xl px-2 py-1.5 text-[11.5px] sm:text-xs font-bold leading-tight text-center transition-all cursor-pointer ${
                effectiveTab === 'custom'
                  ? 'bg-emerald-deep text-white shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              কাস্টম পরীক্ষা
            </button>
            {hasReadyTab && (
              <button
                type="button"
                onClick={() => setSetupTab('ready')}
                className={`min-h-[40px] rounded-xl px-2 py-1.5 text-[11.5px] sm:text-xs font-bold leading-tight text-center transition-all cursor-pointer ${
                  effectiveTab === 'ready'
                    ? 'bg-emerald-deep text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                রেডি মক ({toBanglaDigits(readyModelTests.length)})
              </button>
            )}
            {hasSpecialTab && (
              <button
                type="button"
                onClick={() => setSetupTab('special')}
                className={`min-h-[40px] rounded-xl px-2 py-1.5 text-[11.5px] sm:text-xs font-bold leading-tight text-center transition-all cursor-pointer ${
                  effectiveTab === 'special'
                    ? 'bg-emerald-deep text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                বিশেষ মোড
              </button>
            )}
          </nav>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {/* TAB 1: CUSTOM EXAM */}
          {effectiveTab === 'custom' && (
            <>
              {/* Mode Selection */}
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-2">
                  মোড নির্বাচন করুন
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSetupChange({ ...setup, mode: 'practice' })}
                    className={`rounded-2xl border-2 px-3 py-3 text-left transition-all duration-150 cursor-pointer ${
                      setup.mode === 'practice'
                        ? 'border-emerald-brand bg-emerald-tint/60 shadow-[0_6px_18px_-8px_rgba(4,108,78,0.28)]'
                        : 'border-line bg-surface hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-[14px] font-bold text-ink">
                      <BookOpenCheck className={`h-4 w-4 shrink-0 ${setup.mode === 'practice' ? 'text-emerald-brand' : 'text-ink-soft'}`} />
                      <span>অনুশীলন</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSetupChange({ ...setup, mode: 'exam' })}
                    className={`rounded-2xl border-2 px-3 py-3 text-left transition-all duration-150 cursor-pointer ${
                      setup.mode === 'exam'
                        ? 'border-emerald-brand bg-emerald-tint/60 shadow-[0_6px_18px_-8px_rgba(4,108,78,0.28)]'
                        : 'border-line bg-surface hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-[14px] font-bold text-ink">
                      <Timer className={`h-4 w-4 shrink-0 ${setup.mode === 'exam' ? 'text-emerald-brand' : 'text-ink-soft'}`} />
                      <span>মডেল টেস্ট</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Question Source Filter: All Subjects · Mistakes · Bookmarks */}
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-2">
                  প্রশ্নের উৎস
                </label>
                <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-line bg-canvas p-1">
                  {(
                    [
                      { id: 'all', label: 'বিষয়ভিত্তিক' },
                      { id: 'mistakes', label: `ভুল প্রশ্ন (${toBanglaDigits(mistakeIds.length)})` },
                      { id: 'bookmarks', label: `বুকমার্ক (${toBanglaDigits(bookmarkedIds.length)})` },
                    ] as const
                  ).map((src) => {
                    const active = customSource === src.id;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => {
                          setCustomSource(src.id);
                          setSetupError('');
                        }}
                        className={`min-h-[38px] rounded-lg px-2 py-1.5 text-[11px] sm:text-xs font-bold leading-tight text-center transition-colors tabular-nums cursor-pointer ${
                          active
                            ? 'bg-emerald-deep text-white shadow-xs'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {src.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Categories (only for subject-based source) */}
              {customSource === 'all' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <label className="text-xs font-semibold text-ink-muted tabular-nums">
                      বিষয়সমূহ (নির্বাচিত: {toBanglaDigits(poolCount)}টি প্রশ্ন)
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSetupChange({ ...setup, cats: catNames })}
                        className="text-xs font-semibold text-emerald-brand hover:underline cursor-pointer"
                      >
                        সব বাছুন
                      </button>
                      <span aria-hidden="true" className="text-line-strong">·</span>
                      <button
                        type="button"
                        onClick={() => onSetupChange({ ...setup, cats: [] })}
                        className="text-xs font-semibold text-ink-muted hover:text-ink hover:underline cursor-pointer"
                      >
                        সব বাদ
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {catNames.map((name) => {
                      const checked = setup.cats.includes(name);
                      return (
                        <label
                          key={name}
                          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 cursor-pointer transition-colors ${
                            checked
                              ? 'border-emerald-brand/40 bg-emerald-tint/40'
                              : 'border-line bg-surface hover:bg-canvas'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCat(name)}
                            className="h-4 w-4 accent-emerald-brand shrink-0"
                          />
                          <span className="flex-1 min-w-0 truncate text-sm font-medium text-ink">
                            {name}
                          </span>
                          <span className="font-mono text-xs text-ink-muted tabular-nums shrink-0">
                            {toBanglaDigits(catCounts[name])}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Question Count Presets */}
              <div className="space-y-2">
                <label
                  htmlFor="exam-n"
                  className="block text-xs font-semibold text-ink-muted"
                >
                  প্রশ্ন সংখ্যা (এক ট্যাপে বাছাই অথবা লিখুন)
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {(['10', '25', '50', '100', ''] as const).map((val) => {
                    const active = setup.n === val;
                    return (
                      <button
                        key={val || 'all'}
                        type="button"
                        onClick={() => onSetupChange({ ...setup, n: val })}
                        className={`min-h-[38px] rounded-xl border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-deep bg-emerald-deep text-white'
                            : 'border-line bg-canvas text-ink-muted hover:border-emerald-brand/50 hover:text-ink'
                        }`}
                      >
                        {val ? toBanglaDigits(Number(val)) : 'সব'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Numeric Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="exam-n"
                    className="block text-xs font-semibold text-ink-muted mb-1"
                  >
                    নিজস্ব সংখ্যা (খালি = সব)
                  </label>
                  <input
                    id="exam-n"
                    type="number"
                    min={1}
                    max={poolCount || undefined}
                    placeholder={String(poolCount || 'সব')}
                    value={setup.n}
                    onChange={(e) => onSetupChange({ ...setup, n: e.target.value })}
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] tabular-nums text-ink focus:border-emerald-brand focus:outline-none"
                  />
                </div>

                {setup.mode === 'exam' && (
                  <>
                    <div>
                      <label
                        htmlFor="exam-min"
                        className="block text-xs font-semibold text-ink-muted mb-1"
                      >
                        সময়সীমা (মিনিট)
                      </label>
                      <input
                        id="exam-min"
                        type="number"
                        min={1}
                        placeholder="প্রশ্ন×১"
                        value={setup.min}
                        onChange={(e) => onSetupChange({ ...setup, min: e.target.value })}
                        className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] tabular-nums text-ink focus:border-emerald-brand focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="exam-neg"
                        className="block text-xs font-semibold text-ink-muted mb-1"
                      >
                        নেগেটিভ মার্ক (প্রতি ভুলে)
                      </label>
                      <input
                        id="exam-neg"
                        type="number"
                        min={0}
                        step={0.05}
                        value={setup.neg}
                        onChange={(e) => onSetupChange({ ...setup, neg: e.target.value })}
                        className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] tabular-nums text-ink focus:border-emerald-brand focus:outline-none"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs font-medium text-emerald-brand">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>প্রশ্ন ও অপশন স্বয়ংক্রিয়ভাবে এলোমেলো থাকে।</span>
              </div>

              {setupError && (
                <p className="rounded-xl border border-bad-line bg-bad-bg px-4 py-2.5 text-sm font-medium text-bad">
                  {setupError}
                </p>
              )}

              {/* Sticky Bottom Launch Bar */}
              <div className="sticky bottom-2 z-10 -mx-1 rounded-2xl border border-emerald-brand/25 bg-surface/95 p-2.5 shadow-lg backdrop-blur-sm">
                <button
                  type="button"
                  onClick={handleLaunch}
                  className="btn-primary h-12 w-full px-5 text-sm sm:text-base font-bold cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    এখনই শুরু করুন ({toBanglaDigits(targetCountDisplay)} প্রশ্ন)
                  </span>
                </button>
              </div>
            </>
          )}

          {/* TAB 2: READY MIXED MODEL TESTS */}
          {effectiveTab === 'ready' && onStartReadyModelTest && readyModelTests.length > 0 && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-emerald-deep dark:text-ink">
                    অটো রেডি মডেল টেস্ট
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    প্রতিদিন সব বিষয় মিলিয়ে ডুপ্লিকেট-মুক্ত মিক্সড সেট স্বয়ংক্রিয়ভাবে প্রস্তুত থাকে
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = readyShuffleSeed + 1;
                    setReadyShuffleSeed(next);
                    saveReadyTestShuffleSeed(next);
                    onToast?.('নতুন মিক্সড মডেল টেস্ট সেট তৈরি হয়েছে!');
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-brand/25 bg-surface px-3.5 text-xs font-semibold text-emerald-deep dark:text-ink-soft hover:border-emerald-brand/60 hover:bg-emerald-tint/40 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-emerald-brand" />
                  নতুন মিক্স
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {readyModelTests.map((set) => {
                  const done = readyCompletions[set.id];
                  return (
                    <div
                      key={set.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-canvas/55 p-4 transition hover:border-emerald-brand/45 hover:bg-surface"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-[13.5px] font-bold text-ink leading-snug">
                            {set.title}
                          </h4>
                          {done && (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-ok tabular-nums">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {formatScoreBn(done.score)}/{toBanglaDigits(done.max)}
                            </span>
                          )}
                        </div>
                        <p className="text-[11.5px] text-ink-muted leading-snug">
                          {set.subtitle}
                        </p>
                        <p className="text-[11px] font-semibold text-emerald-brand tabular-nums">
                          {toBanglaDigits(set.questionCount)} প্রশ্ন · {toBanglaDigits(set.durationMin)} মি. · {set.subjectsSummary}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onStartReadyModelTest(set, 'practice')}
                          className="btn-secondary h-9 px-3 text-xs cursor-pointer"
                        >
                          অনুশীলন
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartReadyModelTest(set, 'exam')}
                          className="btn-primary h-9 px-3 text-xs cursor-pointer"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          পরীক্ষা দিন
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: SPECIAL MODES GRID */}
          {effectiveTab === 'special' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {(onOpenBcsSimulator || onStartBcs200Mock) && questions.length > 0 && (
                <div className="hero-surface flex flex-col justify-between gap-4 rounded-2xl p-4 text-white">
                  <div className="space-y-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/18">
                      <Award className="h-5 w-5 text-[#f0d07a]" />
                    </div>
                    <div>
                      <h3 className="text-[14.5px] font-bold text-white leading-snug">
                        ২০০ নম্বরের বিসিএস সিমুলেটর ও কাস্টম সেট
                      </h3>
                      <p className="mt-1 text-xs text-white/80 tabular-nums">
                        {toBanglaDigits(Math.min(200, questions.length))} প্রশ্ন · পিএসসি বণ্টন বা নিজের পছন্দমতো বিষয়-কোটা
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenBcsSimulator || onStartBcs200Mock}
                    className="btn-brass w-full min-h-[40px] px-4 text-xs font-bold cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    সিমুলেটর খুলুন
                  </button>
                </div>
              )}

              {onOpenOmr && questions.length > 0 && (
                <div className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#cbb988] bg-[#fbf6e6] p-4 text-[#1d231e] shadow-xs dark:border-[#33483c] dark:bg-[#18211c] dark:text-[#ece5d2]">
                  <div className="space-y-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16271f] text-[#f7f2e3] dark:bg-[#38c18c] dark:text-[#0c1a13]">
                      <FileCheck2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-[14.5px] font-extrabold leading-snug">
                        অফিশিয়াল BCS OMR শিট প্র্যাকটিস
                      </h3>
                      <p className="mt-1 text-xs opacity-80 leading-snug">
                        প্রশ্নপত্র ও OMR বৃত্ত পাশাপাশি দেখে বলপেন লকসহ অনুশীলন করুন
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenOmr}
                    className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#16271f] px-4 text-xs font-bold text-[#fbf6e6] transition hover:brightness-110 dark:bg-[#38c18c] dark:text-[#0c1a13] cursor-pointer"
                  >
                    <FileCheck2 className="h-4 w-4" />
                    OMR মোড খুলুন
                  </button>
                </div>
              )}
              {onOpenBcsArchive && questions.length > 0 && (
                <div className="surface-card flex flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-4 text-ink shadow-xs">
                  <div className="space-y-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-tint border border-emerald-brand/25 text-emerald-brand">
                      <Archive className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-[14.5px] font-bold leading-snug">
                        BCS বিগত সালের আর্কাইভ
                      </h3>
                      <p className="mt-1 text-xs text-ink-soft leading-snug">
                        সালভিত্তিক প্রশ্ন, রিপিট বিশ্লেষণ ও বিষয়ভিত্তিক অনুশীলন ও প্রিন্ট
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenBcsArchive}
                    className="btn-secondary w-full min-h-[40px] px-4 text-xs font-bold cursor-pointer"
                  >
                    <Archive className="h-4 w-4" />
                    আর্কাইভ খুলুন
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
