import React, { useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowRight,
  Award,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  GraduationCap,
  RefreshCw,
  RotateCcw,
  Search,
  Swords,
  Tags,
  Timer,
  Trash2,
  Upload,
  WifiOff,
  X,
  Pencil,
  AlertCircle,
  CheckCircle2,
  Flag,
  FilePlus2,
  Layers,
  Calculator,
  FileText,
  Film,
  Gamepad2,
  Gift,
  Grid2x2,
  Home,
  LayoutGrid,
  Leaf,
  List,
  Moon,
  Newspaper,
  ScrollText,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  Star,
  Sun,
} from 'lucide-react';
import heroBooksCapImg from '../assets/images/hero_books_cap.png';
import { OPTION_LETTERS } from '../lib/constants';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  countCategories,
  formatRelativeTime,
  normText,
  normalizeQuestionRow,
  splitOpts,
} from '../lib/parser';
import { parseSyncMessage } from '../lib/sync';
import type { UserStats } from '../lib/gamification';
import {
  loadContinueReading,
  loadLibFontScale,
  saveContinueReading,
  saveLibFontScale,
  type ContinueReadingState,
  type LibFontScale,
} from '../lib/studyTools';
import { ContestCountdownBanner } from './ContestCountdownBanner';
import { DailyChallengeCard } from './DailyChallengeCard';
import { ExamCountdownCard } from './ExamCountdownCard';
import { MathShortcutModal } from './MathShortcutModal';
import { DailyFlipDeckModal, type SmartCardHubTab } from './DailyFlipDeckModal';
import { loadDailyFlipProgress } from '../lib/dailyFlipDeckData';
import { MathText } from './MathText';
import type { ArenaMode } from './StudyArenaModal';
import type {
  ConfirmModalState,
  HistoryEntry,
  Question,
  ReportMistakeTarget,
  SyncState,
} from '../types';

interface LibraryViewProps {
  questions: Question[];
  sync: SyncState;
  syncing: boolean;
  isAdmin: boolean;
  currentUserId?: string;
  hasScript: boolean;
  sheetsConnected?: boolean;
  hasEditSheet?: boolean;
  onConnectSheets?: () => void;
  sessionCount: number;
  libCat: string;
  onLibCatChange: (cat: string) => void;
  libQ: string;
  onLibQChange: (query: string) => void;
  onSyncNow: () => void;
  onQuickStart: (mode: 'practice' | 'exam') => void;
  onOpenGuide: () => void;
  onSaveEdit: (id: string, updated: Question) => void;
  onDeleteQuestion: (id: string) => void;
  onDeleteCategory: (cat: string) => void;
  onAutoFixAll: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  onWipe: () => void;
  onConfirm: (state: ConfirmModalState) => void;
  onToast: (msg: string) => void;
  onGoAdmin: () => void;
  onReportMistake?: (target: ReportMistakeTarget) => void;
  onOpenSubmitQuestion?: () => void;
  userStats: UserStats;
  userRank: number | null;
  onGoContest: (contestId?: string) => void;
  onOpenAnimations: () => void;
  onOpenGames: () => void;
  onOpenBlog: () => void;
  onOpenStore?: () => void;
  highlightQuestionRequest?: { questionId: string; nonce: number } | null;
  bookmarkedIds: string[];
  onToggleBookmark: (id: string) => void;
  onStartBookmarkExam?: (mode: 'practice' | 'exam', customQs?: Question[], label?: string) => void;
  mistakeCount: number;
  dueMistakeCount?: number;
  onOpenMistakeNotebook: () => void;
  onStartDueRevision?: () => void;
  onOpenChallengeModal: () => void;
  dailyQuestionGoal: number;
  todayQuestionCount: number;
  onChangeDailyGoal: (goal: number) => void;
  appZoom?: number;
  onSetAppZoom?: (zoom: number) => void;
  onOpenSyllabus?: () => void;
  offlinePackCount?: number;
  offlineQueueCount?: number;
  onSaveOfflinePack?: () => void;
  onOpenRevisionBooklet?: () => void;
  onOpenBcsArchive?: () => void;
  onOpenWeaknessRadar?: () => void;
  onOpenStudyPlanner?: () => void;
  onOpenAiTutor?: (question?: Question) => void;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  syllabusCoverage?: { completed: number; total: number; pct: number };
  onOpenArena?: (mode: ArenaMode) => void;
  onOpenOmr?: () => void;
  onOpenBcsSimulator?: () => void;
  onOpenCheatSheets?: () => void;
  onSaveStudySession?: (entry: HistoryEntry) => void;
  themeMode?: 'light' | 'paper' | 'sage' | 'dark' | 'midnight';
  onSelectThemeMode?: (mode: 'light' | 'paper' | 'sage' | 'dark' | 'midnight') => void;
}

const PAGE_STEP = 60;

export const LibraryView: React.FC<LibraryViewProps> = ({
  questions,
  sync,
  syncing,
  isAdmin,
  currentUserId,
  hasScript,
  sheetsConnected = false,
  hasEditSheet = false,
  onConnectSheets,
  sessionCount,
  libCat,
  onLibCatChange,
  libQ,
  onLibQChange,
  onSyncNow,
  onQuickStart,
  onOpenGuide,
  onSaveEdit,
  onDeleteQuestion,
  onDeleteCategory,
  onAutoFixAll,
  onBackup,
  onRestore,
  onWipe,
  onConfirm,
  onToast,
  onGoAdmin,
  onReportMistake,
  onOpenSubmitQuestion,
  userStats,
  userRank,
  onGoContest,
  onOpenAnimations,
  onOpenGames,
  onOpenBlog,
  onOpenStore,
  highlightQuestionRequest,
  bookmarkedIds,
  onToggleBookmark,
  onStartBookmarkExam,
  mistakeCount,
  dueMistakeCount = 0,
  onOpenMistakeNotebook,
  onStartDueRevision,
  onOpenChallengeModal,
  dailyQuestionGoal,
  todayQuestionCount,
  onChangeDailyGoal,
  appZoom = 1,
  onSetAppZoom,
  onOpenSyllabus,
  offlinePackCount = 0,
  offlineQueueCount = 0,
  onSaveOfflinePack,
  onOpenRevisionBooklet,
  onOpenBcsArchive,
  onOpenWeaknessRadar,
  onOpenStudyPlanner,
  onOpenAiTutor,
  focusMode = false,
  onToggleFocusMode,
  syllabusCoverage,
  onOpenArena,
  onOpenOmr,
  onOpenBcsSimulator,
  onOpenCheatSheets,
  onSaveStudySession,
  themeMode = 'light',
  onSelectThemeMode,
}) => {
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [mathShortcutsOpen, setMathShortcutsOpen] = useState(false);
  const [smartCardHub, setSmartCardHub] = useState<{ open: boolean; tab: SmartCardHubTab }>({
    open: false,
    tab: 'daily',
  });
  const dailyFlipSnapshot = useMemo(() => loadDailyFlipProgress(), [smartCardHub.open]);
  const [libraryMode, setLibraryMode] = useState<'home' | 'bank'>('home');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [onlyWithExp, setOnlyWithExp] = useState(false);
  const [hideAnswers, setHideAnswers] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [libFontScale, setLibFontScale] = useState<LibFontScale>(() => loadLibFontScale());
  const [readingSettingsOpen, setReadingSettingsOpen] = useState(false);
  const readingSettingsRef = React.useRef<HTMLDivElement | null>(null);
  const [bankViewMode, setBankViewMode] = useState<'grid' | 'compact'>(() => {
    try {
      return localStorage.getItem('bcs_lib_view_mode') === 'compact' ? 'compact' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [shelfTab, setShelfTab] = useState<'tools' | 'games'>('tools');
  const [toolsOpen, setToolsOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('prg_home_tools_open') === '1';
    } catch {
      return false;
    }
  });
  const [toolQuery, setToolQuery] = useState('');
  const [dailyPanelOpen, setDailyPanelOpen] = useState(false);
  const [continueState, setContinueState] = useState<ContinueReadingState | null>(() =>
    loadContinueReading(),
  );
  const toggleToolsDrawer = (next?: boolean) => {
    setToolsOpen((prev) => {
      const target = typeof next === 'boolean' ? next : !prev;
      try {
        localStorage.setItem('prg_home_tools_open', target ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return target;
    });
  };
  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

  const handleSetViewMode = (mode: 'grid' | 'compact') => {
    setBankViewMode(mode);
    try {
      localStorage.setItem('bcs_lib_view_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  React.useEffect(() => {
    if (!readingSettingsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        readingSettingsRef.current &&
        !readingSettingsRef.current.contains(e.target as Node)
      ) {
        setReadingSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReadingSettingsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [readingSettingsOpen]);

  // Edit form controlled state
  const [editCat, setEditCat] = useState('');
  const [editQ, setEditQ] = useState('');
  const [editOpts, setEditOpts] = useState('');
  const [editAns, setEditAns] = useState('A');
  const [editExp, setEditExp] = useState('');
  const [editError, setEditError] = useState('');

  const catCounts = useMemo(() => countCategories(questions), [questions]);
  const catNames = useMemo(
    () => Object.keys(catCounts).sort((a, b) => a.localeCompare(b, 'bn')),
    [catCounts],
  );
  const effectiveCat = libCat && catCounts[libCat] ? libCat : '';
  const uncatCount = useMemo(
    () => questions.filter((q) => q.cat === 'Uncategorized').length,
    [questions],
  );
  const withExpCount = useMemo(
    () => questions.filter((q) => Boolean(q.exp && q.exp.trim())).length,
    [questions],
  );

  const filteredQuestions = useMemo(() => {
    const nq = normText(libQ);
    return questions.filter((q) => {
      if (onlyBookmarked && !bookmarkedSet.has(q.id)) return false;
      if (onlyWithExp && !(q.exp && q.exp.trim())) return false;
      if (effectiveCat && q.cat !== effectiveCat) return false;
      if (!nq) return true;
      return normText(q.q + ' ' + q.opts.join(' ') + ' ' + q.cat).includes(nq);
    });
  }, [questions, effectiveCat, libQ, onlyBookmarked, onlyWithExp, bookmarkedSet]);

  const handleSetFontScale = (scale: LibFontScale) => {
    setLibFontScale(scale);
    saveLibFontScale(scale);
    if (onSetAppZoom) {
      const targetZoom = scale === 'sm' ? 0.9 : scale === 'lg' ? 1.15 : 1;
      onSetAppZoom(targetZoom);
    }
    const label = scale === 'sm' ? 'ছোট' : scale === 'lg' ? 'বড়' : 'মাঝারি';
    onToast(`লেখার মাপ: ${label}`);
  };

  const handleTrackReading = (q: Question, idx: number) => {
    const state: ContinueReadingState = {
      cat: effectiveCat || q.cat,
      questionId: q.id,
      indexNumber: idx + 1,
      preview: q.q.slice(0, 72),
      updatedAt: Date.now(),
    };
    setContinueState(state);
    saveContinueReading(state);
  };

  const handleContinueJump = () => {
    if (!continueState) return;
    setLibraryMode('bank');
    setOnlyBookmarked(false);
    setOnlyWithExp(false);
    onLibQChange('');
    onLibCatChange(catCounts[continueState.cat] ? continueState.cat : '');
    const targetId = continueState.questionId;
    const pool = catCounts[continueState.cat]
      ? questions.filter((q) => q.cat === continueState.cat)
      : questions;
    const idx = pool.findIndex((q) => q.id === targetId);
    if (idx >= 0 && idx >= visibleLimit) {
      setVisibleLimit(idx + PAGE_STEP);
    }
    setHighlightedId(targetId);
    window.setTimeout(() => {
      const el = document.getElementById(`lib-q-${targetId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    window.setTimeout(() => {
      setHighlightedId((prev) => (prev === targetId ? null : prev));
    }, 3500);
  };

  React.useEffect(() => {
    if (!highlightQuestionRequest?.questionId) return;
    setLibraryMode('bank');
    const targetId = highlightQuestionRequest.questionId;
    const idx = filteredQuestions.findIndex((q) => q.id === targetId);
    if (idx >= 0 && idx >= visibleLimit) {
      setVisibleLimit(idx + PAGE_STEP);
    }
    setHighlightedId(targetId);
    setExpandedIds((prev) => ({ ...prev, [targetId]: true }));
    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`lib-q-${targetId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    const clearTimer = window.setTimeout(() => {
      setHighlightedId((prev) => (prev === targetId ? null : prev));
    }, 4500);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightQuestionRequest, filteredQuestions, visibleLimit]);

  const [syncStatus, syncMessage] = parseSyncMessage(sync.msg);

  const beginEdit = (q: Question) => {
    setEditingId(q.id);
    setEditCat(q.cat);
    setEditQ(q.q);
    setEditOpts(q.opts.join('\n'));
    setEditAns(OPTION_LETTERS[q.ans] || 'A');
    setEditExp(q.exp || '');
    setEditError('');
  };

  const handleCommitEdit = (original: Question) => {
    const cat = editCat.trim();
    if (!cat) {
      setEditError('Category দিন।');
      return;
    }
    const parsed = normalizeQuestionRow(
      {
        category: cat,
        question: editQ.trim(),
        options: splitOpts(editOpts),
        answer: editAns,
        explanation: editExp.trim(),
      },
      '',
    );
    if (typeof parsed === 'string') {
      setEditError(parsed);
      return;
    }
    const duplicate = questions.some(
      (x) =>
        x.id !== original.id &&
        normText(x.cat + '|' + x.q) === normText(parsed.cat + '|' + parsed.q),
    );
    if (duplicate) {
      setEditError('এই category-তে একই প্রশ্ন আগেই আছে।');
      return;
    }

    const doSave = () => {
      onSaveEdit(original.id, {
        ...original,
        cat: parsed.cat,
        q: parsed.q,
        opts: parsed.opts,
        ans: parsed.ans,
        exp: parsed.exp,
        auto: undefined,
      });
      setEditingId(null);
      setEditError('');
    };

    if (original.src === 'sheet' && !hasScript && !sheetsConnected) {
      onConfirm({
        message:
          'Sheet-এ লেখার setup নেই, তাই পরের sync-এ এই বদল ফিরে যেতে পারে। তবুও save করবেন?',
        confirmLabel: 'Save করুন',
        onConfirm: doSave,
      });
    } else {
      doSave();
    }
  };

  const toggleExp = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Loading / Empty state
  if (!questions.length) {
    return (
      <div className="animate-soft-enter space-y-5">
        <div className="rounded-2xl border border-line bg-surface p-8 sm:p-10 shadow-sm">
          {syncing ? (
            <div className="flex flex-col items-start gap-4">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-tint text-emerald-brand">
                <RefreshCw className="h-5 w-5 animate-spin" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-ink">
                  প্রশ্নব্যাংক লোড হচ্ছে…
                </h2>
                <p className="mt-1.5 text-sm text-ink-muted">
                  শেয়ার্ড Google Sheet থেকে সর্বশেষ প্রশ্ন, উত্তর ও সমাধান আনা হচ্ছে।
                </p>
              </div>
              <div className="mt-2 grid w-full grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-28 rounded-xl skeleton-shimmer"
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-xl">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-bad-bg text-bad mb-4">
                <AlertCircle className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold text-ink">
                এখনো কোনো প্রশ্ন লোড হয়নি
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {(syncStatus === 'er' && syncMessage) ||
                  'Google Sheet থেকে প্রশ্ন আনতে নিচের বাটনে চাপুন অথবা কিছুক্ষণ পর আবার চেষ্টা করুন।'}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onSyncNow}
                  className="btn-primary h-10 px-5 text-sm"
                >
                  <RefreshCw className="h-4 w-4" />
                  আবার চেষ্টা করুন
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onGoAdmin}
                    className="btn-secondary h-10 px-5 text-sm"
                  >
                    Admin প্যানেল
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const shown = filteredQuestions.slice(0, visibleLimit);
  const shownWithExpIds = shown.filter((q) => Boolean(q.exp && q.exp.trim())).map((q) => q.id);
  const allShownExpanded =
    shownWithExpIds.length > 0 && shownWithExpIds.every((id) => Boolean(expandedIds[id]));
  const topicFilterLabel = effectiveCat
    ? `${effectiveCat} বিষয়ের`
    : onlyBookmarked
      ? 'বুকমার্ক করা'
      : onlyWithExp
        ? 'ব্যাখ্যাসহ'
        : libQ.trim()
          ? 'খোঁজ করা'
          : 'নির্বাচিত';

  const handleToggleAllExp = () => {
    if (!shownWithExpIds.length) return;
    if (allShownExpanded) {
      setExpandedIds((prev) => {
        const next = { ...prev };
        for (const id of shownWithExpIds) delete next[id];
        return next;
      });
    } else {
      setExpandedIds((prev) => {
        const next = { ...prev };
        for (const id of shownWithExpIds) next[id] = true;
        return next;
      });
    }
  };

  return (
    <div className="animate-soft-enter space-y-5">
      {/* Top Mode Switcher: Clean Separation between Home & Tools vs Question Bank Reader */}
      <nav
        aria-label="লাইব্রেরি ভিউ নির্বাচন"
        className="surface-card flex items-center gap-1.5 rounded-2xl p-1.5"
      >
        <button
          type="button"
          onClick={() => setLibraryMode('home')}
          aria-current={libraryMode === 'home' ? 'page' : undefined}
          className={`flex flex-1 min-h-[42px] items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-bold whitespace-nowrap transition-all cursor-pointer ${
            libraryMode === 'home'
              ? 'bg-emerald-deep text-white shadow-xs'
              : 'text-ink-muted hover:bg-canvas/70 hover:text-ink'
          }`}
        >
          <Home className={`h-4 w-4 shrink-0 ${libraryMode === 'home' ? 'text-[#f0d07a]' : ''}`} />
          <span>ড্যাশবোর্ড ও টুলস</span>
        </button>
        <button
          type="button"
          onClick={() => setLibraryMode('bank')}
          aria-current={libraryMode === 'bank' ? 'page' : undefined}
          className={`flex flex-1 min-h-[42px] items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-bold whitespace-nowrap transition-all cursor-pointer ${
            libraryMode === 'bank'
              ? 'bg-emerald-deep text-white shadow-xs'
              : 'text-ink-muted hover:bg-canvas/70 hover:text-ink'
          }`}
        >
          <BookOpen className={`h-4 w-4 shrink-0 ${libraryMode === 'bank' ? 'text-[#f0d07a]' : ''}`} />
          <span>প্রশ্নব্যাংক</span>
          <span
            className={`text-[11px] font-semibold tabular-nums ${
              libraryMode === 'bank' ? 'text-white/80' : 'text-ink-soft'
            }`}
          >
            ({toBanglaDigits(questions.length)})
          </span>
        </button>
      </nav>

      {/* Slim Top Sync & Offline Status Bar */}
      <div className="surface-card flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-[11.5px] sm:px-3.5 sm:text-xs">
        <div className="flex min-w-0 items-center gap-1.5 text-ink-muted">
          <span className="truncate font-medium">
            সিঙ্ক: {formatRelativeTime(sync.last)}
          </span>
          {offlinePackCount > 0 && (
            <span className="hidden min-[380px]:inline shrink-0 font-semibold text-emerald-brand tabular-nums">
              · অফলাইন {toBanglaDigits(offlinePackCount)}
            </span>
          )}
          {offlineQueueCount > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-warn tabular-nums">
              <WifiOff className="h-[14px] w-[14px] shrink-0" strokeWidth={2} />
              {toBanglaDigits(offlineQueueCount)}
            </span>
          )}
          {syncStatus === 'er' && (
            <span className="shrink-0 font-semibold text-bad">· সমস্যা</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onSaveOfflinePack && (
            <button
              type="button"
              onClick={onSaveOfflinePack}
              title="অফলাইন প্যাক সেভ করুন"
              aria-label="অফলাইন প্যাক সেভ করুন"
              className="inline-flex h-7 min-w-7 items-center justify-center gap-1.5 rounded-lg border border-line bg-canvas/70 px-2 text-[11.5px] font-semibold text-ink hover:border-emerald-brand/50 hover:text-emerald-brand transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-emerald-brand shrink-0" strokeWidth={2} />
              <span className="hidden sm:inline">অফলাইন প্যাক</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSyncNow}
            disabled={syncing}
            className="inline-flex h-7 items-center justify-center gap-1.5 rounded-lg bg-emerald-deep px-2.5 text-[11.5px] font-bold text-white hover:bg-emerald-hover disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${syncing ? 'animate-spin' : ''}`} strokeWidth={2} />
            <span>{syncing ? 'সিঙ্ক…' : 'Sync'}</span>
          </button>
        </div>
      </div>

      {libraryMode === 'home' && (
        <div className="space-y-5">
      {/* Primary Editorial Hero Banner (matches the page's native parchment-brass-emerald system) */}
      <section className="editorial-banner relative overflow-hidden rounded-3xl px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-6">
          {/* Left Copy Column */}
          <div className="min-w-0 flex-1 py-0.5">
            {/* Unboxed Clean Kicker */}
            <div className="flex items-center gap-1.5 text-[11.5px] sm:text-[12.5px] font-bold text-emerald-brand dark:text-[#74e0b5]">
              <GraduationCap className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">প্রজ্ঞাচর্চা · বিসিএস প্রস্তুতি</span>
            </div>

            {/* Balanced Headline with app's signature editorial underline */}
            <h2 className="mt-1 inline-block text-[20px] min-[390px]:text-[22px] sm:text-[26px] md:text-[28px] font-extrabold leading-[1.2] tracking-tight text-emerald-deep dark:text-ink [text-wrap:balance]">
              আজকের প্রস্তুতি শুরু করুন
              <span className="editorial-underline" />
            </h2>

            {/* Calm Supporting Copy */}
            <p className="mt-1.5 max-w-lg text-[12px] sm:text-[13.5px] font-medium leading-snug text-ink-muted">
              বিষয়ভিত্তিক ব্যাখ্যাসহ অনুশীলন কিংবা সময়নিয়ন্ত্রিত মডেল টেস্ট বেছে নিন
            </p>

            {/* Clean Unboxed Inline Metadata (banner-compact, zero pill, zero dangling dividers) */}
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-[12.5px] font-semibold text-ink-muted tabular-nums">
              <span className="whitespace-nowrap">
                <strong className="font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                  {toBanglaDigits(questions.length.toLocaleString('en-US'))}
                </strong>{' '}
                প্রশ্ন
              </span>
              <span aria-hidden="true" className="text-brass/70">·</span>
              <span className="whitespace-nowrap">
                <strong className="font-extrabold text-emerald-deep dark:text-ink">
                  {toBanglaDigits(catNames.length)}
                </strong>{' '}
                বিষয়
              </span>
              <span aria-hidden="true" className="text-brass/70">·</span>
              <span className="whitespace-nowrap">
                <strong className="font-extrabold text-emerald-deep dark:text-ink">
                  {toBanglaDigits(sessionCount)}
                </strong>{' '}
                সেশন
              </span>
            </div>

            {/* Slim Inline Daily Progress Bar */}
            {dailyQuestionGoal > 0 && (
              <div className="mt-2.5 max-w-xs space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted tabular-nums">
                  <span>আজকের লক্ষ্য</span>
                  <span className="font-bold text-emerald-deep dark:text-[#f0d07a]">
                    {toBanglaDigits(todayQuestionCount)} / {toBanglaDigits(dailyQuestionGoal)}টি
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-deep/12 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-brand to-brass transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((todayQuestionCount / Math.max(1, dailyQuestionGoal)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Centered Medallion Framing Books & Cap Artwork */}
          <div className="shrink-0 flex items-center justify-center self-center">
            {!heroImgFailed ? (
              <div className="relative flex h-[96px] w-[96px] min-[400px]:h-[108px] min-[400px]:w-[108px] sm:h-[128px] sm:w-[128px] md:h-[138px] md:w-[138px] items-center justify-center rounded-full border border-brass/24 bg-gradient-to-br from-[#fffaf0]/92 via-[#f4efe0]/88 to-[#dfece0]/92 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_6px_16px_-8px_rgba(6,78,59,0.2)] dark:border-brass/25 dark:from-[#262319]/85 dark:via-[#1e261f]/85 dark:to-[#16271f]/90 select-none">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-[14%] left-[20%] right-[20%] h-[9%] rounded-[100%] bg-[#4a320b]/18 blur-[3px] dark:bg-black/45"
                />
                <img
                  src={heroBooksCapImg}
                  alt="বিসিএস প্রস্তুতির বই ও গ্র্যাজুয়েশন ক্যাপ"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="relative z-10 h-[84%] w-[84%] -translate-y-[2%] object-contain drop-shadow-[0_4px_10px_rgba(6,78,59,0.14)] select-none pointer-events-none"
                />
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="flex h-16 w-16 sm:h-24 sm:w-24 items-center justify-center rounded-full border border-brass/24 bg-surface/85 text-emerald-deep dark:text-[#74e0b5]"
              >
                <GraduationCap className="h-7 w-7 sm:h-11 sm:w-11" />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Primary Action Tiles (strong contrast beneath the light editorial hero) */}
      <section className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onQuickStart('practice')}
            className="group hero-surface flex items-center justify-between gap-3 rounded-2xl p-4 sm:p-5 text-left text-white transition-all duration-150 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.99] cursor-pointer"
          >
            <div className="min-w-0 flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/12 border border-white/15 text-[#f0d07a]">
                <BookOpenCheck className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="text-[16px] font-bold text-white leading-snug">
                  অনুশীলন শুরু করুন
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-white/80">
                  প্রতিটি উত্তরের পরেই সঠিক উত্তর ও সমাধান
                </p>
              </div>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/14 text-[#f0d07a] transition-transform duration-150 group-hover:translate-x-0.5">
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onQuickStart('exam')}
            className="group flex items-center justify-between gap-3 rounded-2xl border border-brass-line bg-gradient-to-br from-brass-tint/75 via-surface to-surface p-4 sm:p-5 text-left text-ink shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-brass/75 hover:shadow-[var(--shadow-card-hover)] active:translate-y-0 active:scale-[0.99] cursor-pointer"
          >
            <div className="min-w-0 flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brass-tint border border-brass-line text-warn">
                <Timer className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="text-[16px] font-bold text-ink leading-snug">
                  পূর্ণাঙ্গ মডেল টেস্ট
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                  ২৫টি প্রশ্ন · ২৫ মিনিট · প্রতি ভুলে ০.৫ কাটা
                </p>
              </div>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brass-tint text-warn border border-brass-line/70 transition-transform duration-150 group-hover:translate-x-0.5">
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>

        {/* Focus Card #3: Smart Card Hub (Daily Flip Deck + Bank Flashcards) */}
        <button
          type="button"
          onClick={() => setSmartCardHub({ open: true, tab: 'daily' })}
          className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-emerald-brand/35 bg-gradient-to-r from-emerald-tint/75 via-surface to-brass-tint/55 px-4 py-3.5 sm:px-5 text-left transition-all hover:border-emerald-brand hover:shadow-[var(--shadow-card-hover)] active:scale-[0.99] dark:from-emerald-deep/45 dark:via-surface dark:to-surface cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a] shadow-xs">
              <Layers className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-[15px] sm:text-[15.5px] font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                  স্মার্ট কার্ড হাব · ডেইলি ফ্লিপ ডেক
                </p>
                <span className="rounded-md bg-emerald-deep px-1.5 py-0.5 text-[10px] font-extrabold text-[#f0d07a] tabular-nums">
                  আজ {toBanglaDigits(Math.min(15, dailyFlipSnapshot.todayReviewedIds.length))}/১৫
                </span>
                <span className="rounded-md bg-brass-tint border border-brass-line px-1.5 py-0.5 text-[10px] font-extrabold text-[#7c5308] dark:text-[#f0d07a] tabular-nums">
                  +৭৫ XP
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs font-medium text-ink-muted">
                ইংরেজি উচ্চারণসহ ভোকাবুলারি, বাগধারা, বানান ও প্রশ্নব্যাংক ফ্ল্যাশকার্ড
              </p>
            </div>
          </div>
          <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-emerald-deep px-3 text-xs font-bold text-white transition-transform group-hover:translate-x-0.5">
            <span className="hidden sm:inline">শুরু করুন</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#f0d07a]" />
          </span>
        </button>

        {/* Companion Feature Row: 200-Mark BCS Simulator & Quick Cheat Sheets */}
        {(onOpenBcsSimulator || onOpenCheatSheets) && (
          <div
            className={`grid gap-3 ${
              onOpenBcsSimulator && onOpenCheatSheets ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {onOpenBcsSimulator && (
              <button
                type="button"
                onClick={onOpenBcsSimulator}
                className="group surface-card surface-card-interactive flex items-center justify-between gap-3 rounded-2xl border border-emerald-brand/28 px-4 py-3.5 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a]">
                    <Award className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] sm:text-sm font-extrabold text-ink truncate">
                      ২০০ মার্ক BCS সিমুলেটর ও কাস্টম সেট
                    </p>
                    <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
                      পিএসসি মানবণ্টন ও বিষয়ভিত্তিক কোটা বিল্ডার
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-emerald-brand transition-transform group-hover:translate-x-0.5" />
              </button>
            )}
            {onOpenCheatSheets && (
              <button
                type="button"
                onClick={onOpenCheatSheets}
                className="group surface-card surface-card-interactive flex items-center justify-between gap-3 rounded-2xl border border-brass-line px-4 py-3.5 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brass-tint border border-brass-line text-warn">
                    <FileSpreadsheet className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] sm:text-sm font-extrabold text-ink truncate">
                      কুইক ভিজ্যুয়াল চিট-শিট ও ছক
                    </p>
                    <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
                      সংবিধান, নদ-নদী, সংস্থা, ছদ্মনাম ও সূত্র একনজরে
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-brass transition-transform group-hover:translate-x-0.5" />
              </button>
            )}
          </div>
        )}

        {/* Smart Spaced Repetition Focus Card (3 · 7 · 14 days) */}
        {dueMistakeCount > 0 && (
          <div className="surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-brass-line bg-gradient-to-r from-brass-tint/45 via-surface to-surface px-4 py-3.5 sm:px-5">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brass-tint border border-brass-line text-warn">
                <RotateCcw className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11.5px] font-bold text-warn flex items-center gap-1.5">
                  <span>স্মার্ট রিভিশন সূচি (৩ · ৭ · ১৪ দিন)</span>
                </p>
                <p className="mt-0.5 text-sm font-bold text-ink">
                  আজকের রিভিশন: {toBanglaDigits(dueMistakeCount)}টি ভুল প্রশ্ন প্রস্তুত
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenMistakeNotebook}
                className="btn-secondary h-9 px-3 text-xs whitespace-nowrap"
              >
                তালিকা
              </button>
              <button
                type="button"
                onClick={onStartDueRevision || onOpenMistakeNotebook}
                className="btn-primary h-9 px-3.5 text-xs whitespace-nowrap"
              >
                রিভিশন শুরু
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Continue Reading */}
        {continueState && questions.some((q) => q.id === continueState.questionId) && (
          <button
            type="button"
            onClick={handleContinueJump}
            className="surface-card surface-card-interactive flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-brand">
                যেখান থেকে থেমেছিলেন · {continueState.cat}
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-ink">
                সর্বশেষ {toBanglaDigits(continueState.indexNumber)}নং প্রশ্ন থেকে আবার পড়ুন
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep">
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        )}

        {/* Direct Blog & Digital Store Spotlight Row */}
        <div
          className={`grid gap-3 ${
            onOpenStore ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          <button
            type="button"
            onClick={onOpenBlog}
            className="group w-full flex items-center justify-between gap-3 rounded-2xl border border-emerald-brand/28 bg-gradient-to-r from-[#eefaf2] via-surface to-[#fbf7ea] px-4 py-3.5 sm:px-5 sm:py-4 text-left text-ink shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-brand/65 hover:shadow-[var(--shadow-card-hover)] active:translate-y-0 active:scale-[0.99] dark:border-[#2a4a39] dark:from-[#12261c] dark:via-[#16261f] dark:to-[#1d231a] cursor-pointer"
          >
            <div className="min-w-0 flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-brand/25 bg-emerald-tint text-emerald-brand dark:border-[#34654d] dark:bg-[#1f4231] dark:text-[#6fdba8]">
                <Newspaper className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="text-[15.5px] sm:text-[16px] font-bold text-ink leading-snug">
                  ব্লগ ও প্রস্তুতি টিপস
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted truncate sm:whitespace-normal">
                  বিসিএস গাইডলাইন, শর্টকাট কৌশল ও বিষয়ভিত্তিক বিশ্লেষণ পড়ুন
                </p>
              </div>
            </div>
            <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-emerald-brand/30 bg-surface px-3.5 text-xs font-bold text-emerald-deep whitespace-nowrap transition-colors group-hover:border-emerald-brand group-hover:bg-emerald-brand group-hover:text-white dark:border-[#34654d] dark:bg-[#1a3327] dark:text-[#86e3b6] dark:group-hover:bg-emerald-brand dark:group-hover:text-white">
              <span>ব্লগ দেখুন</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </span>
          </button>

          {onOpenStore && (
            <button
              type="button"
              onClick={onOpenStore}
              className="group w-full flex items-center justify-between gap-3 rounded-2xl border border-brass-line bg-gradient-to-r from-[#fbf7ea] via-surface to-[#eefaf2] px-4 py-3.5 sm:px-5 sm:py-4 text-left text-ink shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-brass hover:shadow-[var(--shadow-card-hover)] active:translate-y-0 active:scale-[0.99] dark:border-[#4b3e22] dark:from-[#1f1c13] dark:via-[#18221c] dark:to-[#12261c] cursor-pointer"
            >
              <div className="min-w-0 flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brass/35 bg-emerald-deep text-[#f0d07a]">
                  <ShoppingBag className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[15.5px] sm:text-[16px] font-bold text-ink leading-snug">
                    ডিজিটাল স্টোর
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted truncate sm:whitespace-normal">
                    নোট ও গাইড PDF, প্রিমিয়াম কোর্স ও কমবো পাস
                  </p>
                </div>
              </div>
              <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-brass-line bg-brass-tint/70 px-3.5 text-xs font-bold text-emerald-deep whitespace-nowrap transition-colors group-hover:border-emerald-deep group-hover:bg-emerald-deep group-hover:text-white dark:border-[#5b4b28] dark:bg-[#2a2315] dark:text-[#f0d07a] dark:group-hover:bg-brass dark:group-hover:text-[#11221c]">
                <span>স্টোর দেখুন</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </span>
            </button>
          )}
        </div>

        {/* Collapsible & Searchable All-Tools & Games Drawer */}
        {(() => {
          const totalToolsCount =
            5 +
            (onOpenOmr ? 1 : 0) +
            (onOpenBcsSimulator ? 1 : 0) +
            (onOpenCheatSheets ? 1 : 0) +
            (onOpenSyllabus ? 1 : 0) +
            (onOpenBcsArchive ? 1 : 0) +
            (onOpenWeaknessRadar ? 1 : 0) +
            (onOpenStudyPlanner ? 1 : 0) +
            (onOpenRevisionBooklet ? 1 : 0) +
            (onOpenAiTutor ? 1 : 0);
          const queryNorm = normText(toolQuery.trim());
          const drawerExpanded = toolsOpen || queryNorm.length > 0;
          const matchesQuery = (...parts: string[]) =>
            !queryNorm || parts.some((p) => normText(p).includes(queryNorm));

          const toolItems = [
            onOpenAiTutor
              ? {
                  id: 'ai-tutor',
                  group: 'রিভিশন ও AI সহায়তা',
                  label: 'AI টিউটর',
                  sub: 'চ্যাট ও ছবি সমাধান',
                  onClick: () => onOpenAiTutor(),
                  Icon: Sparkles,
                  cardCls:
                    'border-emerald-brand/45 bg-emerald-tint/55 hover:border-emerald-brand hover:bg-emerald-tint/85',
                  iconCls: 'bg-emerald-deep text-[#f0d07a]',
                  titleCls: 'text-emerald-deep dark:text-emerald-200',
                }
              : null,
            onOpenCheatSheets
              ? {
                  id: 'cheat-sheets',
                  group: 'রিভিশন ও AI সহায়তা',
                  label: 'চিট-শিট ও ছক',
                  sub: 'সংবিধান, GK, সূত্র',
                  onClick: onOpenCheatSheets,
                  Icon: FileSpreadsheet,
                  cardCls:
                    'border-brass-line bg-brass-tint/45 hover:border-brass hover:bg-brass-tint/75',
                  iconCls: 'bg-brass-tint border border-brass-line text-warn',
                  titleCls: '',
                }
              : null,
            {
              id: 'mistakes',
              group: 'রিভিশন ও AI সহায়তা',
              label: 'ভুল খাতা',
              sub:
                dueMistakeCount > 0
                  ? `আজ ${toBanglaDigits(dueMistakeCount)}টি বাকি`
                  : `${toBanglaDigits(mistakeCount)}টি সংরক্ষিত`,
              onClick: onOpenMistakeNotebook,
              Icon: BookOpenCheck,
              cardCls:
                dueMistakeCount > 0
                  ? 'border-bad/45 bg-bad-bg/70 hover:border-bad/70 hover:bg-bad-bg/90'
                  : 'border-line bg-canvas/55 hover:border-bad/45 hover:bg-bad-bg/45',
              iconCls: 'bg-bad-bg border border-bad/25 text-bad',
              titleCls: '',
            },
            {
              id: 'bookmarks',
              group: 'রিভিশন ও AI সহায়তা',
              label: 'বুকমার্ক',
              sub: `${toBanglaDigits(bookmarkedIds.length)}টি প্রশ্ন`,
              onClick: () => onStartBookmarkExam?.('exam'),
              Icon: Bookmark,
              cardCls: 'border-line bg-canvas/55 hover:border-brass/70 hover:bg-brass-tint/45',
              iconCls: 'bg-brass-tint/70 border border-brass/30 text-brass',
              titleCls: '',
            },
            onOpenRevisionBooklet
              ? {
                  id: 'booklet',
                  group: 'রিভিশন ও AI সহায়তা',
                  label: 'বুকলেট ও নোট',
                  sub: 'PDF প্রিন্ট',
                  onClick: onOpenRevisionBooklet,
                  Icon: FileText,
                  cardCls: 'border-line bg-canvas/55 hover:border-brass/70 hover:bg-brass-tint/45',
                  iconCls: 'bg-brass-tint/70 border border-brass/30 text-brass',
                  titleCls: '',
                }
              : null,
            onOpenBcsSimulator
              ? {
                  id: 'bcs-sim',
                  group: 'পরীক্ষা ও অনুশীলন',
                  label: '২০০ মক সিমুলেটর',
                  sub: 'কাস্টম বিষয়-বণ্টন',
                  onClick: onOpenBcsSimulator,
                  Icon: Award,
                  cardCls:
                    'border-emerald-brand/40 bg-emerald-tint/40 hover:border-emerald-brand hover:bg-emerald-tint/70',
                  iconCls: 'bg-emerald-deep text-[#f0d07a]',
                  titleCls: '',
                }
              : null,
            onOpenOmr
              ? {
                  id: 'omr',
                  group: 'পরীক্ষা ও অনুশীলন',
                  label: 'OMR পরীক্ষা',
                  sub: 'বৃত্ত ভরাট',
                  onClick: onOpenOmr,
                  Icon: FileCheck2,
                  cardCls:
                    'border-[#cbb988] bg-[#fbf6e6] hover:border-emerald-brand dark:border-[#33483c] dark:bg-[#18211c]',
                  iconCls: 'bg-emerald-tint border border-emerald-brand/25 text-emerald-brand',
                  titleCls: '',
                }
              : null,
            {
              id: 'challenge',
              group: 'পরীক্ষা ও অনুশীলন',
              label: 'লাইভ চ্যালেঞ্জ',
              sub: 'বন্ধুর সাথে',
              onClick: onOpenChallengeModal,
              Icon: Swords,
              cardCls: 'border-line bg-canvas/55 hover:border-brass/70 hover:bg-brass-tint/45',
              iconCls: 'bg-brass-tint/70 border border-brass/30 text-brass',
              titleCls: '',
            },
            onOpenBcsArchive
              ? {
                  id: 'archive',
                  group: 'পরীক্ষা ও অনুশীলন',
                  label: 'BCS আর্কাইভ',
                  sub: 'বিগত সাল',
                  onClick: onOpenBcsArchive,
                  Icon: Archive,
                  cardCls:
                    'border-line bg-canvas/55 hover:border-emerald-brand/70 hover:bg-emerald-tint/45',
                  iconCls: 'bg-emerald-tint/80 border border-emerald-brand/25 text-emerald-brand',
                  titleCls: '',
                }
              : null,
            {
              id: 'math',
              group: 'পরীক্ষা ও অনুশীলন',
              label: 'ম্যাথ শর্টকাট',
              sub: 'দ্রুত সূত্র',
              onClick: () => setMathShortcutsOpen(true),
              Icon: Calculator,
              cardCls:
                'border-line bg-canvas/55 hover:border-emerald-brand/70 hover:bg-emerald-tint/45',
              iconCls: 'bg-emerald-tint/80 border border-emerald-brand/25 text-emerald-brand',
              titleCls: '',
            },
            onOpenWeaknessRadar
              ? {
                  id: 'radar',
                  group: 'ট্র্যাকিং, রুটিন ও ক্লাস',
                  label: 'উইকনেস রাডার',
                  sub: 'রেডিনেস স্কোর',
                  onClick: onOpenWeaknessRadar,
                  Icon: Activity,
                  cardCls: 'border-line bg-canvas/55 hover:border-brass/70 hover:bg-brass-tint/45',
                  iconCls: 'bg-brass-tint/70 border border-brass/30 text-brass',
                  titleCls: '',
                }
              : null,
            onOpenStudyPlanner
              ? {
                  id: 'planner',
                  group: 'ট্র্যাকিং, রুটিন ও ক্লাস',
                  label: 'স্টাডি প্ল্যানার',
                  sub: 'দৈনিক রুটিন',
                  onClick: onOpenStudyPlanner,
                  Icon: CalendarCheck2,
                  cardCls:
                    'border-line bg-canvas/55 hover:border-emerald-brand/70 hover:bg-emerald-tint/45',
                  iconCls: 'bg-emerald-tint/80 border border-emerald-brand/25 text-emerald-brand',
                  titleCls: '',
                }
              : null,
            onOpenSyllabus
              ? {
                  id: 'syllabus',
                  group: 'ট্র্যাকিং, রুটিন ও ক্লাস',
                  label: 'সিলেবাস',
                  sub: 'অগ্রগতি ট্র্যাক',
                  onClick: onOpenSyllabus,
                  Icon: ClipboardCheck,
                  cardCls:
                    'border-line bg-canvas/55 hover:border-emerald-brand/70 hover:bg-emerald-tint/45',
                  iconCls: 'bg-emerald-tint/80 border border-emerald-brand/25 text-emerald-brand',
                  titleCls: '',
                }
              : null,
            {
              id: 'animations',
              group: 'ট্র্যাকিং, রুটিন ও ক্লাস',
              label: 'অ্যানিমেশন',
              sub: 'ভিডিও ক্লাস',
              onClick: onOpenAnimations,
              Icon: Film,
              cardCls: 'border-line bg-canvas/55 hover:border-brass/70 hover:bg-brass-tint/45',
              iconCls: 'bg-brass-tint/70 border border-brass/30 text-brass',
              titleCls: '',
            },
          ].filter((x): x is NonNullable<typeof x> => Boolean(x));

          const gameItems = (
            [
              { id: 'spin', label: 'ডেইলি স্পিন', sub: 'বোনাস XP', Icon: Gift, tone: 'text-warn bg-warn-bg border-warn-line' },
              { id: 'sprint', label: 'র‍্যাপিড স্প্রিন্ট', sub: '৬০ সে. চ্যালেঞ্জ', Icon: Clock, tone: 'text-emerald-deep bg-emerald-tint border-ok-line' },
              { id: 'word', label: 'শব্দ ধাঁধা', sub: 'শূন্যস্থান পূরণ', Icon: SpellCheck, tone: 'text-emerald-brand bg-emerald-tint/60 border-ok-line' },
              { id: 'memory', label: 'মেমোরি ম্যাচ', sub: 'সাল ও লেখক', Icon: Grid2x2, tone: 'text-brass bg-brass-tint/50 border-brass-line' },
              { id: 'timeline', label: 'টাইমলাইন', sub: 'ইতিহাস ক্রম', Icon: Clock, tone: 'text-emerald-deep bg-emerald-tint border-ok-line' },
              { id: 'tf', label: 'সত্য/মিথ্যা', sub: '৫ সেকেন্ডে উত্তর', Icon: Swords, tone: 'text-warn bg-warn-bg border-warn-line' },
              { id: 'ghost', label: 'Ghost ডুয়েল', sub: 'নিজের সাথে রেস', Icon: Swords, tone: 'text-bad bg-bad-bg border-bad/25' },
              { id: 'swipe', label: 'সোয়াইপ কার্ড', sub: 'দ্রুত রিভিশন', Icon: Layers, tone: 'text-emerald-deep bg-emerald-tint border-ok-line' },
            ] as const
          ).filter((g) => matchesQuery(g.label, g.sub, 'গেম game'));

          const filteredToolItems = toolItems.filter((t) => matchesQuery(t.label, t.sub, t.group));

          return (
            <div className="surface-card rounded-2xl p-3.5 sm:p-4 space-y-3">
              {/* Collapsible Drawer Header Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep border border-emerald-brand/20">
                    <LayoutGrid className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-[13.5px] font-extrabold text-ink truncate">
                      সব স্টাডি টুলস ও গেমস
                    </h3>
                    <p className="text-[11px] text-ink-soft tabular-nums">
                      {toBanglaDigits(totalToolsCount)}টি টুল · {toBanglaDigits(9)}টি গেম ও প্রশ্নব্যাংক
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setLibraryMode('bank');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-line bg-canvas/70 px-2.5 text-[11.5px] font-bold text-emerald-brand hover:border-emerald-brand/50 transition-colors cursor-pointer"
                  >
                    <span>প্রশ্নব্যাংক</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleToolsDrawer()}
                    aria-expanded={drawerExpanded}
                    className={`inline-flex h-8 items-center gap-1 rounded-xl px-3 text-[11.5px] font-extrabold transition-colors cursor-pointer ${
                      drawerExpanded
                        ? 'bg-emerald-deep text-[#f0d07a]'
                        : 'border border-emerald-brand/35 bg-emerald-tint/60 text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#f0d07a]'
                    }`}
                  >
                    <span>{drawerExpanded ? 'বন্ধ করুন' : 'সব দেখুন'}</span>
                    {drawerExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Search Bar + Quick Pills when collapsed */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-soft" />
                  <input
                    type="text"
                    value={toolQuery}
                    onChange={(e) => setToolQuery(e.target.value)}
                    placeholder="যেকোনো টুল বা গেম খুঁজুন (যেমন: OMR, BCS, স্পিন, শর্টকাট)..."
                    className="w-full rounded-xl border border-line bg-canvas/65 pl-8 pr-8 py-1.5 text-xs text-ink placeholder:text-ink-soft focus:border-emerald-brand focus:outline-none"
                  />
                  {toolQuery && (
                    <button
                      type="button"
                      onClick={() => setToolQuery('')}
                      aria-label="খোঁজ মুছুন"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {!drawerExpanded && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                    {onOpenAiTutor && (
                      <button
                        type="button"
                        onClick={() => onOpenAiTutor()}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-emerald-brand/35 bg-emerald-tint/60 px-2.5 text-[11px] font-bold text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#f0d07a] cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        AI টিউটর
                      </button>
                    )}
                    {onOpenOmr && (
                      <button
                        type="button"
                        onClick={onOpenOmr}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-line bg-canvas/75 px-2.5 text-[11px] font-bold text-ink hover:border-emerald-brand/50 cursor-pointer"
                      >
                        <FileCheck2 className="h-3 w-3 text-emerald-brand" />
                        OMR
                      </button>
                    )}
                    {onOpenBcsArchive && (
                      <button
                        type="button"
                        onClick={onOpenBcsArchive}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-line bg-canvas/75 px-2.5 text-[11px] font-bold text-ink hover:border-emerald-brand/50 cursor-pointer"
                      >
                        <Archive className="h-3 w-3 text-emerald-brand" />
                        BCS
                      </button>
                    )}
                    {onOpenArena && (
                      <button
                        type="button"
                        onClick={onOpenGames}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-brass-line bg-brass-tint/55 px-2.5 text-[11px] font-bold text-[#7c5308] dark:text-[#f0d07a] cursor-pointer"
                      >
                        <Gamepad2 className="h-3 w-3" />
                        গেম ঘর
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Expanded Tools & Games Grid */}
              {drawerExpanded && (
                <div className="space-y-3.5 border-t border-line/70 pt-3">
                  {!queryNorm && onOpenArena && (
                    <div className="inline-flex rounded-xl border border-line bg-canvas p-0.5">
                      <button
                        type="button"
                        onClick={() => setShelfTab('tools')}
                        className={`rounded-lg px-3 py-1.5 text-[11.5px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                          shelfTab === 'tools'
                            ? 'bg-emerald-deep text-white shadow-xs'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        স্টাডি টুলস ({toBanglaDigits(totalToolsCount)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setShelfTab('games')}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11.5px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                          shelfTab === 'games'
                            ? 'bg-emerald-deep text-white shadow-xs'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
                        <span>মিনি-গেম ({toBanglaDigits(9)})</span>
                      </button>
                    </div>
                  )}

                  {(queryNorm || shelfTab === 'tools') && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {filteredToolItems.map((item) => {
                        const Icon = item.Icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={item.onClick}
                            className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-ink transition-all active:scale-[0.98] cursor-pointer ${item.cardCls}`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.iconCls}`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className={`truncate text-[12px] font-bold leading-tight ${item.titleCls}`}>
                                {item.label}
                              </p>
                              <p className="truncate text-[10.5px] text-ink-soft">{item.sub}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {onOpenArena && (queryNorm || shelfTab === 'games') && gameItems.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {gameItems.map(({ id, label, sub, Icon, tone }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onOpenArena(id)}
                            className="flex min-h-[48px] items-center gap-2 rounded-xl border border-line bg-canvas/65 px-2.5 py-2 text-left transition-colors hover:border-emerald-brand/60 hover:bg-emerald-tint/25 active:scale-[0.98] cursor-pointer"
                          >
                            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${tone}`}>
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[12px] font-bold text-ink truncate leading-tight">{label}</p>
                              <p className="text-[10.5px] text-ink-soft truncate">{sub}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={onOpenGames}
                        className="group hero-surface flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-white transition-all hover:brightness-110 active:scale-[0.99] cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Gamepad2 className="h-4 w-4 shrink-0 text-[#f0d07a]" />
                          <span className="truncate text-xs sm:text-[13px] font-bold">
                            গেম ঘর — সব গেমের তালিকা খুলুন
                          </span>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-[#f0d07a] transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  )}

                  {queryNorm && filteredToolItems.length === 0 && gameItems.length === 0 && (
                    <p className="py-4 text-center text-xs text-ink-soft">
                      "{toolQuery}" নামে কোনো টুল বা গেম পাওয়া যায়নি।
                    </p>
                  )}

                  {/* Quick Resource Actions tucked cleanly inside drawer */}
                  {!queryNorm && (
                    <div className="border-t border-line/70 pt-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                        <span className="font-bold text-ink">রিসোর্স ও দ্রুত অপশন</span>
                        <span className="tabular-nums">
                          {offlinePackCount > 0 ? `অফলাইন ${toBanglaDigits(offlinePackCount)}টি প্রশ্ন` : 'অধ্যয়ন সহায়ক'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {onOpenSubmitQuestion && (
                          <button
                            type="button"
                            onClick={onOpenSubmitQuestion}
                            className="btn-secondary w-full min-h-[36px] px-3 text-[11.5px]"
                          >
                            <FilePlus2 className="h-3.5 w-3.5 text-brass shrink-0" />
                            <span className="truncate">প্রশ্ন জমা দিন</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onOpenGuide}
                          className="btn-secondary w-full min-h-[36px] px-3 text-[11.5px]"
                        >
                          <FileDown className="h-3.5 w-3.5 text-emerald-brand shrink-0" />
                          <span className="truncate">PDF গাইড</span>
                        </button>
                        {onSaveOfflinePack && (
                          <button
                            type="button"
                            onClick={onSaveOfflinePack}
                            className="btn-secondary w-full min-h-[36px] px-3 text-[11.5px]"
                          >
                            <Download className="h-3.5 w-3.5 text-emerald-brand shrink-0" />
                            <span className="truncate">অফলাইন প্যাক</span>
                          </button>
                        )}
                        {onToggleFocusMode && (
                          <button
                            type="button"
                            onClick={onToggleFocusMode}
                            className={`w-full min-h-[36px] px-3 text-[11.5px] ${
                              focusMode
                                ? 'inline-flex items-center justify-center gap-1.5 rounded-xl border border-ok-line bg-emerald-tint font-semibold text-emerald-deep cursor-pointer'
                                : 'btn-secondary'
                            }`}
                            title="সাইডবার লুকিয়ে শান্ত পরিবেশে পড়ুন"
                          >
                            <BookOpen className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{focusMode ? 'ফোকাস চালু' : 'ফোকাস মোড'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </section>

      {/* Always-visible National Contest & Today's Goal Banner */}
      <ContestCountdownBanner
        userStats={userStats}
        userRank={userRank}
        dailyQuestionGoal={dailyQuestionGoal}
        todayQuestionCount={todayQuestionCount}
        onChangeDailyGoal={onChangeDailyGoal}
        onGoContest={onGoContest}
      />

      {/* Collapsible Daily Challenge & Exam Readiness Shelf */}
      <section className="surface-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-xs sm:text-[13px] font-bold text-ink truncate">
              আজকের চ্যালেঞ্জ প্রশ্ন ও প্রস্তুতি
            </h3>
            <p className="text-[11px] text-ink-soft tabular-nums">
              আজ: {toBanglaDigits(todayQuestionCount)} / {toBanglaDigits(dailyQuestionGoal)}টি প্রশ্ন
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDailyPanelOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-line bg-canvas/70 px-3 py-1.5 text-xs font-semibold text-emerald-brand hover:border-emerald-brand/50 hover:bg-emerald-tint/40 transition-colors shrink-0 cursor-pointer"
          >
            {dailyPanelOpen ? (
              <>
                <span>সংক্ষিপ্ত করুন</span>
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <span>বিস্তারিত দেখুন</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>

        {dailyPanelOpen && (
          <div className="space-y-4 pt-1 border-t border-line/70">
            <DailyChallengeCard
              questions={questions}
              onReportMistake={onReportMistake}
              bookmarkedIds={bookmarkedIds}
              onToggleBookmark={onToggleBookmark}
            />

            <ExamCountdownCard
              totalQuestions={questions.length}
              attemptedTotal={userStats.attemptedTotal}
              todayQuestionCount={todayQuestionCount}
              syllabusCoverage={syllabusCoverage}
              onOpenSyllabus={onOpenSyllabus}
              onStartPractice={() => onQuickStart('practice')}
            />
          </div>
        )}
      </section>

      {/* Admin Backup & Restore (kept cleanly on Home tab so Question Bank stays distraction-free) */}
      {isAdmin && (
        <section className="surface-card rounded-2xl p-5">
          <h3 className="text-sm font-bold text-ink">Backup ও ডেটা ব্যবস্থাপনা (Admin)</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onBackup}
              className="btn-secondary h-9 px-3.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Backup নামান
            </button>
            <label className="btn-secondary h-9 px-3.5 text-xs cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Restore
              <input
                type="file"
                accept=".json"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onRestore(file);
                    e.target.value = '';
                  } else {
                    onToast('কোনো ফাইল বাছাই করা হয়নি।');
                  }
                }}
              />
            </label>
            <button
              type="button"
              onClick={onWipe}
              className="btn-danger h-9 px-3.5 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              সব মুছুন
            </button>
          </div>
        </section>
      )}
        </div>
      )}

      {libraryMode === 'bank' && (
        <div className="space-y-4">
      {isAdmin && uncatCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn-line bg-warn-bg px-4 py-3 text-sm text-warn">
          <span className="font-medium">
            Category ছাড়া {uncatCount}টি প্রশ্ন রয়েছে।
          </span>
          <button
            type="button"
            onClick={onAutoFixAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-deep px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-hover transition-colors whitespace-nowrap"
          >
            <Tags className="h-3.5 w-3.5" />
            Auto ঠিক করুন
          </button>
        </div>
      )}

      {/* Compact Question Bank Search, Smart Filters & Reading Settings Toolbar */}
      <section id="question-bank-toolbar" className="surface-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        {/* Row 1: Search + Mobile-only Category Dropdown + Reading Settings Popover + View Mode Switch */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
            <input
              type="text"
              value={libQ}
              onChange={(e) => {
                onLibQChange(e.target.value);
                setVisibleLimit(PAGE_STEP);
              }}
              placeholder="প্রশ্ন, অপশন বা বিষয় খুঁজুন…"
              className="w-full h-10 rounded-xl border border-line bg-canvas/60 pl-10 pr-9 text-[14.5px] text-ink placeholder:text-ink-soft focus:border-emerald-brand focus:bg-surface focus:outline-none transition-colors"
            />
            {libQ && (
              <button
                type="button"
                onClick={() => onLibQChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-ink-soft hover:bg-surface-subtle hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Mobile-only category select (desktop shows horizontal category chips below) */}
            <select
              value={effectiveCat}
              onChange={(e) => {
                onLibCatChange(e.target.value);
                setVisibleLimit(PAGE_STEP);
              }}
              aria-label="বিষয় নির্বাচন"
              className="sm:hidden flex-1 min-w-0 h-10 rounded-xl border border-line bg-surface px-3 text-[13.5px] font-medium text-ink focus:border-emerald-brand focus:outline-none transition-colors"
            >
              <option value="">সব বিষয় ({questions.length})</option>
              {catNames.map((name) => (
                <option key={name} value={name}>
                  {name} ({catCounts[name]})
                </option>
              ))}
            </select>

            {/* Compact View Switch: Card Grid vs Compact List */}
            <div
              className="flex items-center rounded-xl border border-line bg-canvas/80 p-0.5 shrink-0"
              role="group"
              aria-label="তালিকার ধরন"
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('grid')}
                aria-pressed={bankViewMode === 'grid'}
                title="কার্ড ভিউ"
                aria-label="কার্ড ভিউ"
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  bankViewMode === 'grid'
                    ? 'bg-emerald-deep text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('compact')}
                aria-pressed={bankViewMode === 'compact'}
                title="কমপ্যাক্ট লিস্ট ভিউ"
                aria-label="কমপ্যাক্ট লিস্ট ভিউ"
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  bankViewMode === 'compact'
                    ? 'bg-emerald-deep text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>

            {/* Compact Reading Settings Popover (Theme + Font Size) */}
            <div ref={readingSettingsRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setReadingSettingsOpen((v) => !v)}
                aria-expanded={readingSettingsOpen}
                aria-label="রিডিং সেটিংস"
                title="থিম ও লেখার মাপ"
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  readingSettingsOpen
                    ? 'border-emerald-brand bg-emerald-tint text-emerald-deep'
                    : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" />
                <span className="hidden md:inline whitespace-nowrap">রিডিং সেটিংস</span>
              </button>

              {readingSettingsOpen && (
                <div className="absolute right-0 top-12 z-30 w-64 rounded-2xl border border-line bg-surface p-3.5 shadow-xl space-y-3.5">
                  {onSelectThemeMode && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-ink-soft">পড়ার থিম</p>
                      <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-canvas/80 p-1">
                        {(
                          [
                            { id: 'light', label: 'দিন', Icon: Sun },
                            { id: 'paper', label: 'পেপার', Icon: ScrollText },
                            { id: 'sage', label: 'সেজ', Icon: Leaf },
                            { id: 'dark', label: 'রাত', Icon: Moon },
                            { id: 'midnight', label: 'মিডনাইট', Icon: Star },
                          ] as const
                        ).map(({ id, label, Icon }) => {
                          const active = themeMode === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => onSelectThemeMode(id)}
                              aria-pressed={active}
                              className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                                id === 'midnight' ? 'col-span-2' : ''
                              } ${
                                active
                                  ? 'bg-emerald-deep text-white shadow-xs'
                                  : 'text-ink-muted hover:bg-surface hover:text-ink'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5 shrink-0" />
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-ink-soft">লেখার মাপ</p>
                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-canvas/80 p-1">
                      {(['sm', 'md', 'lg'] as const).map((sz) => {
                        const active = onSetAppZoom
                          ? sz === 'sm'
                            ? appZoom < 0.96
                            : sz === 'lg'
                              ? appZoom > 1.06
                              : appZoom >= 0.96 && appZoom <= 1.06
                          : libFontScale === sz;
                        return (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => handleSetFontScale(sz)}
                            aria-pressed={active}
                            aria-label={
                              sz === 'sm'
                                ? 'লেখা ছোট করুন'
                                : sz === 'md'
                                  ? 'লেখা স্বাভাবিক করুন'
                                  : 'লেখা বড় করুন'
                            }
                            className={`h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              active
                                ? 'bg-emerald-deep text-white shadow-xs'
                                : 'text-ink-muted hover:bg-surface hover:text-ink'
                            }`}
                          >
                            {sz === 'sm' ? 'A−' : sz === 'md' ? 'A' : 'A+'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {isAdmin && effectiveCat && (
              <button
                type="button"
                onClick={() => onDeleteCategory(effectiveCat)}
                className="btn-danger h-10 px-3 text-xs shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">বিষয় মুছুন</span>
              </button>
            )}
          </div>
        </div>
        {/* Row 2: Smart Filters (All / Bookmarked / With Explanation) + Desktop Category Chips */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-line/70 pt-2.5 -mx-1 px-1">
          <button
            type="button"
            onClick={() => {
              setOnlyBookmarked(false);
              setOnlyWithExp(false);
              onLibCatChange('');
              setVisibleLimit(PAGE_STEP);
            }}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-all duration-150 whitespace-nowrap tabular-nums cursor-pointer ${
              !effectiveCat && !onlyBookmarked && !onlyWithExp
                ? 'bg-emerald-deep text-white shadow-[0_2px_8px_-2px_rgba(6,78,59,0.4)]'
                : 'border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            সব ({toBanglaDigits(questions.length)})
          </button>
          <button
            type="button"
            onClick={() => {
              setOnlyBookmarked((v) => !v);
              setVisibleLimit(PAGE_STEP);
            }}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-all duration-150 whitespace-nowrap tabular-nums cursor-pointer ${
              onlyBookmarked
                ? 'bg-brass text-[#11221c] shadow-sm'
                : 'border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${onlyBookmarked ? 'fill-current' : ''}`} />
            বুকমার্কড ({toBanglaDigits(bookmarkedIds.length)})
          </button>
          <button
            type="button"
            onClick={() => {
              setOnlyWithExp((v) => !v);
              setVisibleLimit(PAGE_STEP);
            }}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-all duration-150 whitespace-nowrap tabular-nums cursor-pointer ${
              onlyWithExp
                ? 'bg-emerald-brand text-white shadow-sm'
                : 'border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            ব্যাখ্যাসহ ({toBanglaDigits(withExpCount)})
          </button>

          <span className="hidden sm:inline-block h-4 w-px bg-line mx-0.5 shrink-0" aria-hidden="true" />

          {catNames.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                onLibCatChange(name === effectiveCat ? '' : name);
                setVisibleLimit(PAGE_STEP);
              }}
              className={`hidden sm:inline-flex shrink-0 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-all duration-150 whitespace-nowrap tabular-nums cursor-pointer ${
                name === effectiveCat
                  ? 'bg-emerald-deep text-white shadow-[0_2px_8px_-2px_rgba(6,78,59,0.4)]'
                  : 'border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {name} ({toBanglaDigits(catCounts[name])})
            </button>
          ))}
        </div>

        {/* Row 3: Quick Study Toggles (Hide Answers + Expand/Collapse All Explanations) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setHideAnswers((v) => !v);
                setRevealedIds({});
              }}
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                hideAnswers
                  ? 'border-emerald-brand bg-emerald-tint text-emerald-deep'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {hideAnswers ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {hideAnswers ? 'উত্তর লুকানো' : 'উত্তর লুকিয়ে পড়ুন'}
            </button>

            {shownWithExpIds.length > 0 && (
              <button
                type="button"
                onClick={handleToggleAllExp}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:border-emerald-brand/50 hover:text-emerald-brand transition-colors cursor-pointer"
              >
                {allShownExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                {allShownExpanded ? 'সব ব্যাখ্যা বন্ধ করুন' : 'সব ব্যাখ্যা খুলুন'}
              </button>
            )}
          </div>

          <span className="text-[11.5px] font-medium text-ink-soft tabular-nums">
            {toBanglaDigits(filteredQuestions.length)}টি প্রশ্ন
          </span>
        </div>
      </section>

      {/* Question Bank Header with Direct Practice / Exam / Flashcard for Current Filtered Set */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink truncate">
            {effectiveCat
              ? effectiveCat
              : onlyBookmarked
                ? 'বুকমার্ক করা প্রশ্ন'
                : onlyWithExp
                  ? 'ব্যাখ্যাসহ প্রশ্ন'
                  : 'সকল প্রশ্ন'}
          </h3>
          <span className="text-[12.5px] font-medium text-ink-muted tabular-nums">
            {toBanglaDigits(filteredQuestions.length)}টি প্রশ্ন পাওয়া গেছে
          </span>
        </div>

        {filteredQuestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onStartBookmarkExam && (
              <>
                <button
                  type="button"
                  onClick={() => onStartBookmarkExam('practice', filteredQuestions, topicFilterLabel)}
                  className="btn-secondary h-9 px-3 text-xs whitespace-nowrap"
                >
                  <BookOpenCheck className="h-3.5 w-3.5 text-emerald-brand shrink-0" />
                  অনুশীলন
                </button>
                <button
                  type="button"
                  onClick={() => onStartBookmarkExam('exam', filteredQuestions, topicFilterLabel)}
                  className="btn-primary h-9 px-3 text-xs whitespace-nowrap"
                >
                  <Timer className="h-3.5 w-3.5 shrink-0" />
                  পরীক্ষা দিন
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setSmartCardHub({ open: true, tab: 'bank' })}
              className="btn-brass h-9 px-3 text-xs whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              স্মার্ট কার্ড ({toBanglaDigits(filteredQuestions.length)})
            </button>
          </div>
        )}
      </div>

      {/* Question Cards Grid */}
      {shown.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-10 text-center space-y-3">
          <svg
            viewBox="0 0 88 88"
            className="mx-auto h-16 w-16"
            aria-hidden="true"
          >
            <circle cx="40" cy="40" r="24" fill="var(--color-emerald-tint)" stroke="var(--color-emerald-brand)" strokeWidth="2.5" />
            <path d="M58 58l14 14" stroke="var(--color-brass)" strokeWidth="4" strokeLinecap="round" />
            <path d="M32 36h16M32 44h10" stroke="var(--color-emerald-brand)" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          <div className="space-y-1">
            <p className="text-base font-bold text-ink">
              {onlyBookmarked
                ? 'এখনো কোনো প্রশ্ন বুকমার্ক করা হয়নি'
                : 'এই অনুসন্ধানে কোনো প্রশ্ন পাওয়া যায়নি'}
            </p>
            <p className="text-xs sm:text-[13px] text-ink-muted max-w-md mx-auto leading-relaxed">
              {onlyBookmarked
                ? 'পড়ার সময় যেকোনো প্রশ্নের পাশে বুকমার্ক আইকনে চাপ দিলে সেটি স্থায়ীভাবে এখানে জমা থাকবে।'
                : 'অন্য কোনো শব্দ দিয়ে খুঁজুন অথবা ফিল্টার রিসেট করে সব প্রশ্ন দেখুন।'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setOnlyBookmarked(false);
              setOnlyWithExp(false);
              onLibCatChange('');
              onLibQChange('');
            }}
            className="btn-primary h-10 px-5 text-xs mx-auto"
          >
            {onlyBookmarked ? 'সব প্রশ্ন দেখুন' : 'সব ফিল্টার রিসেট করুন'}
          </button>
        </div>
      ) : (
        <div
          className={
            bankViewMode === 'compact'
              ? 'surface-card divide-y divide-line rounded-2xl overflow-hidden'
              : 'grid grid-cols-1 xl:grid-cols-2 gap-4'
          }
        >
          {shown.map((q, idx) => {
            if (editingId === q.id && isAdmin) {
              return (
                <div
                  key={q.id}
                  className="xl:col-span-2 rounded-2xl border border-emerald-brand/50 bg-surface p-5 sm:p-6 shadow-sm space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-brand">
                      প্রশ্ন সম্পাদনা
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="text-xs font-medium text-ink-muted hover:text-ink"
                    >
                      বাতিল
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-ink-muted mb-1.5">
                        Category
                      </label>
                      <input
                        type="text"
                        list="edit-cat-list"
                        value={editCat}
                        onChange={(e) => setEditCat(e.target.value)}
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                      />
                      <datalist id="edit-cat-list">
                        {catNames.map((n) => (
                          <option key={n} value={n} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink-muted mb-1.5">
                        সঠিক উত্তর (Ans)
                      </label>
                      <select
                        value={editAns}
                        onChange={(e) => setEditAns(e.target.value)}
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                      >
                        {[...'ABCDEF'].map((ch) => (
                          <option key={ch} value={ch}>
                            {ch}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink-muted mb-1.5">
                      প্রশ্ন (Que)
                    </label>
                    <textarea
                      rows={3}
                      value={editQ}
                      onChange={(e) => setEditQ(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink-muted mb-1.5">
                      অপশনসমূহ (প্রতি লাইনে একটি)
                    </label>
                    <textarea
                      rows={4}
                      value={editOpts}
                      onChange={(e) => setEditOpts(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink-muted mb-1.5">
                      ব্যাখ্যা / সমাধান (Definition)
                    </label>
                    <textarea
                      rows={3}
                      value={editExp}
                      onChange={(e) => setEditExp(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                    />
                  </div>

                  {q.src === 'sheet' && (
                    sheetsConnected ? (
                      <div className="flex items-center gap-2 rounded-xl border border-ok-line bg-ok-bg px-3.5 py-2 text-xs font-semibold text-ok">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>Google Sheet সরাসরি সংযুক্ত — Save চাপলে সরাসরি Sheet-এ প্রশ্নটি আপডেট হয়ে যাবে।</span>
                      </div>
                    ) : hasEditSheet ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brass-line bg-brass-tint px-3.5 py-2 text-xs text-[#6b4d12]">
                        <span>Google Sheet-এ সরাসরি আপডেট পাঠানোর জন্য সংযোগ দিন:</span>
                        {onConnectSheets && (
                          <button
                            type="button"
                            onClick={onConnectSheets}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-brass px-2.5 py-1 font-bold text-[#11221c] hover:bg-brass/80 transition-colors cursor-pointer"
                          >
                            Sheet কানেক্ট করুন
                          </button>
                        )}
                      </div>
                    ) : !hasScript ? (
                      <p className="rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs text-ink-muted">
                        💡 বদলটি এই ডিভাইসে থাকবে। সরাসরি Google Sheet-এ সংরক্ষণ চাইলে Admin প্যানেলে Edit Sheet যুক্ত করুন।
                      </p>
                    ) : null
                  )}

                  {editError && (
                    <p className="rounded-xl border border-bad-line bg-bad-bg px-3.5 py-2 text-xs font-medium text-bad">
                      {editError}
                    </p>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleCommitEdit(q)}
                      className="rounded-xl bg-emerald-deep px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-hover transition-colors"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink-muted hover:text-ink transition-colors"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              );
            }

            const isMath = /গণিত|math/i.test(q.cat);
            const isExpOpen = Boolean(expandedIds[q.id]);
            const isBookmarked = bookmarkedSet.has(q.id);
            const isAnswerVisible = !hideAnswers || Boolean(revealedIds[q.id]);
            const effectiveScale: LibFontScale = onSetAppZoom
              ? appZoom < 0.96
                ? 'sm'
                : appZoom > 1.06
                  ? 'lg'
                  : 'md'
              : libFontScale;
            const qTextSize =
              effectiveScale === 'sm'
                ? 'text-[0.95rem]'
                : effectiveScale === 'lg'
                  ? 'text-[1.1rem]'
                  : 'text-[1.03rem]';
            const optTextSize =
              effectiveScale === 'sm'
                ? 'text-[0.88rem]'
                : effectiveScale === 'lg'
                  ? 'text-[0.98rem]'
                  : 'text-[0.94rem]';

            const isHighlighted = highlightedId === q.id;
            const isCompact = bankViewMode === 'compact';
            return (
              <article
                id={`lib-q-${q.id}`}
                key={q.id}
                onClick={() => handleTrackReading(q, idx)}
                className={`${
                  isCompact
                    ? 'flex flex-col px-4 py-3 sm:px-5 sm:py-3.5 transition-colors hover:bg-canvas/45'
                    : 'surface-card surface-card-interactive flex flex-col rounded-2xl p-5 transition-all'
                } ${
                  isHighlighted
                    ? isCompact
                      ? 'bg-brass-tint/35 ring-2 ring-inset ring-brass'
                      : 'ring-2 ring-brass border-brass shadow-[0_0_0_4px_rgba(223,176,75,0.22)]'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[13px] text-ink-muted">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="tabular-nums text-ink-soft">
                      #{idx + 1}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-brass truncate">
                      {q.cat}
                    </span>
                    {q.auto && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-ink-soft">auto</span>
                      </>
                    )}
                    {q.submittedBy && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-emerald-brand">
                          Submitted by @{q.submittedBy}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleBookmark(q.id);
                      }}
                      aria-label={isBookmarked ? 'বুকমার্ক সরান' : 'বুকমার্ক করুন'}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                        isBookmarked
                          ? 'bg-brass-tint text-brass'
                          : 'text-ink-soft hover:bg-surface-subtle hover:text-brass'
                      }`}
                    >
                      <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            beginEdit(q);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-brand hover:bg-emerald-tint transition-colors"
                        >
                          <Pencil className="h-[14px] w-[14px] shrink-0" strokeWidth={2} />
                          সম্পাদনা
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteQuestion(q.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-bad hover:bg-bad-bg transition-colors"
                        >
                          <Trash2 className="h-[14px] w-[14px] shrink-0" strokeWidth={2} />
                          মুছুন
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <h4
                  className={`${isCompact ? 'mt-1.5' : 'mt-2.5'} ${qTextSize} font-semibold ${
                    isCompact ? 'leading-[1.5]' : 'leading-[1.65]'
                  } text-ink whitespace-pre-wrap`}
                >
                  <MathText text={q.q} cat={q.cat} />
                </h4>

                <ul
                  className={`${
                    isCompact
                      ? 'mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1'
                      : 'mt-3.5 space-y-1.5'
                  } ${optTextSize}`}
                >
                  {q.opts.map((opt, optIdx) => {
                    const isAns = isAnswerVisible && optIdx === q.ans;
                    return (
                      <li
                        key={optIdx}
                        onClick={() => {
                          if (hideAnswers && !revealedIds[q.id]) {
                            setRevealedIds((prev) => ({ ...prev, [q.id]: true }));
                          }
                        }}
                        className={`flex items-baseline gap-2 rounded-xl border ${
                          isCompact ? 'px-2.5 py-1' : 'px-3 py-2'
                        } transition-colors ${
                          isAns
                            ? 'border-ok-line/80 bg-ok-bg text-ok font-semibold'
                            : hideAnswers && !revealedIds[q.id]
                              ? 'border-transparent text-ink-muted hover:bg-surface-subtle cursor-pointer'
                              : 'border-transparent text-ink-muted'
                        }`}
                      >
                        <span
                          className={`${isCompact ? 'text-[13px]' : 'text-[14px]'} font-semibold shrink-0 w-4.5 ${
                            isAns ? 'text-ok' : 'text-ink-soft'
                          }`}
                        >
                          {OPTION_LETTERS[optIdx]}.
                        </span>
                        <span className="flex-1 min-w-0 leading-[1.6]">
                          <MathText text={opt} cat={q.cat} />
                        </span>
                        {isAns && (
                          <Check className="h-4 w-4 shrink-0 self-center text-ok" />
                        )}
                      </li>
                    );
                  })}
                </ul>

                {(q.exp || onReportMistake || onOpenAiTutor || (hideAnswers && !revealedIds[q.id])) && (
                  <div className="mt-3.5 pt-2.5 border-t border-line/60 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        {hideAnswers && !revealedIds[q.id] && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRevealedIds((prev) => ({ ...prev, [q.id]: true }));
                            }}
                            className="inline-flex h-8 items-center gap-1 text-[13px] font-semibold text-brass hover:underline cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            উত্তর দেখুন
                          </button>
                        )}
                        {q.exp ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExp(q.id);
                            }}
                            className="inline-flex h-8 items-center gap-1 text-[13px] font-semibold text-emerald-brand hover:text-emerald-deep transition-colors cursor-pointer"
                          >
                            {isExpOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                            {isMath
                              ? isExpOpen
                                ? 'সমাধান লুকান'
                                : 'সমাধান দেখুন'
                              : isExpOpen
                                ? 'ব্যাখ্যা লুকান'
                                : 'ব্যাখ্যা দেখুন'}
                          </button>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {onOpenAiTutor && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenAiTutor(q);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-brand hover:bg-emerald-tint/60 transition-colors cursor-pointer"
                          >
                            <Sparkles className="h-[13.5px] w-[13.5px] shrink-0" />
                            <span>AI ব্যাখ্যা</span>
                          </button>
                        )}

                        {onReportMistake && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onReportMistake({
                                questionId: q.id,
                                questionCat: q.cat,
                                questionText: q.q,
                                questionRef: `প্রশ্নব্যাংক · ${q.cat} · #${idx + 1}`,
                                source: 'library',
                              });
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-soft hover:bg-bad-bg hover:text-bad transition-colors cursor-pointer"
                          >
                            <Flag className="h-[14px] w-[14px] shrink-0" strokeWidth={2} />
                            <span>ভুল রিপোর্ট</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {q.exp && isExpOpen && (
                      <div className="rounded-xl border border-brass-line bg-brass-tint px-3.5 py-2.5 text-[14px] leading-relaxed text-ink whitespace-pre-wrap">
                        <MathText text={q.exp} cat={q.cat} />
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Load More Pagination */}
      {filteredQuestions.length > shown.length && (
        <div className="flex flex-col items-center gap-2.5 pt-2">
          <p className="text-xs text-ink-muted tabular-nums">
            দেখানো হচ্ছে {shown.length} / {filteredQuestions.length}টি প্রশ্ন
          </p>
          <button
            type="button"
            onClick={() => setVisibleLimit((v) => v + PAGE_STEP)}
            className="btn-secondary h-11 px-6 text-sm text-emerald-deep"
          >
            আরও প্রশ্ন দেখুন (+{Math.min(PAGE_STEP, filteredQuestions.length - shown.length)})
          </button>
        </div>
      )}

      {/* Back to Home & Tools quick footer */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={() => {
            setLibraryMode('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="btn-secondary h-9 px-4 text-xs"
        >
          <Home className="h-3.5 w-3.5" />
          ড্যাশবোর্ড ও টুলসে ফিরে যান
        </button>
      </div>
        </div>
      )}

      {/* Math Shortcut & Formula Flashcards Modal */}
      <MathShortcutModal
        open={mathShortcutsOpen}
        onClose={() => setMathShortcutsOpen(false)}
        onToast={onToast}
        isAdmin={isAdmin}
      />
      {/* Unified Smart Card Hub (Daily Vocab/Grammar + Question Bank Flashcards) */}
      <DailyFlipDeckModal
        open={smartCardHub.open}
        initialTab={smartCardHub.tab}
        onClose={() => setSmartCardHub((s) => ({ ...s, open: false }))}
        questions={filteredQuestions}
        allQuestions={questions}
        categoryLabel={
          effectiveCat || (libQ ? `খোঁজ: "${libQ}"` : 'সকল বিষয়')
        }
        onReportMistake={onReportMistake}
        onToast={onToast}
        onAwardDailyXp={() => {
          onSaveStudySession?.({
            d: Date.now(),
            mode: 'practice',
            total: 5,
            c: 5,
            w: 0,
            s: 0,
            score: 5,
            neg: 0,
            secs: 150,
            cm: { 'ভোকাবুলারি ও ব্যাকরণ': [5, 5] },
          });
        }}
      />
    </div>
  );
};
