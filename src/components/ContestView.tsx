import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  Image as ImageIcon,
  Play,
  Share2,
  ShieldCheck,
  Trophy,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { SpeedBlitzModal } from './SpeedBlitzModal';
import {
  buildGoogleCalendarUrl,
  loadContestReminders,
  removeContestReminder,
  requestContestBrowserNotification,
  scheduleContestTimer,
} from '../lib/studyTools';
import type { User } from 'firebase/auth';
import type {
  Contest,
  ContestAnswerKeyItem,
  ContestAttempt,
  ContestQuestionFull,
  ContestRegistration,
  ContestResultEntry,
  ContestRollProfile,
  Question,
  ReportMistakeTarget,
} from '../types';
import {
  formatDhakaDateTime,
  formatDurationBn,
  formatPositionBn,
  formatScoreBn,
  getContestDurationMinutes,
  toBanglaDigits,
} from '../lib/bangladesh';
import {
  autoPublishDueContestsIfAdmin,
  buildContestShareUrl,
  fetchContestAnswerKey,
  fetchContestExamBundle,
  fetchContestResults,
  fetchContests,
  fetchMyAttempt,
  fetchMyRegistration,
  fetchPublishedContestPaper,
  fetchUserContestProfile,
  registerForContest,
} from '../lib/contestsApi';
import { ContestExamRunner } from './ContestExamRunner';
import { AdminContestPanel } from './AdminContestPanel';
import { OmrSheetModal } from './OmrSheetModal';
import { CertificateModal } from './CertificateModal';
import { QuestionPaperModal } from './QuestionPaperModal';
import { ContestPosterModal } from './ContestPosterModal';
import { RegistrationFormModal } from './RegistrationFormModal';
import { SocialShareModal, type SocialSharePayload } from './SocialShareModal';
import { useBackHandler } from '../lib/backNavigation';

interface ContestViewProps {
  user: User | null;
  username: string;
  isAdmin: boolean;
  bankQuestions: Question[];
  initialContestId?: string | null;
  onClearInitialContest?: () => void;
  onRequireLogin: () => void;
  onReportMistake?: (target: ReportMistakeTarget) => void;
  onToast: (msg: string) => void;
}

const TYPE_BN: Record<string, string> = {
  weekly: 'সাপ্তাহিক',
  monthly: 'মাসিক',
  special: 'বিশেষ',
  model: 'মডেল টেস্ট',
};

export const ContestView: React.FC<ContestViewProps> = ({
  user,
  username,
  isAdmin,
  bankQuestions,
  initialContestId,
  onClearInitialContest,
  onRequireLogin,
  onReportMistake,
  onToast,
}) => {
  const [contests, setContests] = useState<Contest[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'list' | 'admin'>('list');
  const [profile, setProfile] = useState<ContestRollProfile | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [remindedIds, setRemindedIds] = useState<string[]>(() => loadContestReminders());
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!contests.length || !remindedIds.length) return;
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
    const now = Date.now();
    contests.forEach((c) => {
      if (remindedIds.includes(c.id) && c.startAtMs > now) {
        scheduleContestTimer(c, buildContestShareUrl(c.id));
      }
    });
  }, [contests, remindedIds]);

  const [myRegs, setMyRegs] = useState<Record<string, ContestRegistration | null>>({});
  const [myAttempts, setMyAttempts] = useState<Record<string, ContestAttempt | null>>({});

  // Registration modal
  const [regTarget, setRegTarget] = useState<Contest | null>(null);
  const [fullNameInput, setFullNameInput] = useState('');
  const [regBusy, setRegBusy] = useState(false);

  // Live Exam runner
  const [liveContest, setLiveContest] = useState<Contest | null>(null);

  // Merit list / Results modal
  const [resultContest, setResultContest] = useState<Contest | null>(null);
  const [meritList, setMeritList] = useState<ContestResultEntry[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);

  // OMR & Certificate modals
  const [omrContest, setOmrContest] = useState<Contest | null>(null);
  const [omrAnsKey, setOmrAnsKey] = useState<ContestAnswerKeyItem[]>([]);
  const [omrOptLists, setOmrOptLists] = useState<string[][] | undefined>(undefined);
  const [omrResult, setOmrResult] = useState<ContestResultEntry | undefined>(undefined);
  const [omrLoading, setOmrLoading] = useState(false);
  const [certContest, setCertContest] = useState<Contest | null>(null);
  const [certEntry, setCertEntry] = useState<ContestResultEntry | null>(null);

  // Published Question Paper & Answer Key modal
  const [paperContest, setPaperContest] = useState<Contest | null>(null);
  const [paperItems, setPaperItems] = useState<ContestQuestionFull[]>([]);
  const [paperBusyId, setPaperBusyId] = useState<string | null>(null);

  // Facebook Promo, Merit List & Personal Scorecard Poster modal
  const [posterState, setPosterState] = useState<{
    mode: 'promo' | 'merit' | 'scorecard';
    contest: Contest;
    meritEntries?: ContestResultEntry[];
    scorecardEntry?: ContestResultEntry;
    totalParticipants?: number;
  } | null>(null);

  // Registration Form / Admit Card modal (pre-filled or blank)
  const [regFormState, setRegFormState] = useState<{
    contest: Contest;
    registration?: ContestRegistration;
  } | null>(null);
  const [shareModalPayload, setShareModalPayload] = useState<SocialSharePayload | null>(null);

  // Contest Detail modal (holds all secondary contest actions inside)
  const [detailContest, setDetailContest] = useState<Contest | null>(null);
  const [activeMiniGame, setActiveMiniGame] = useState<'blitz' | null>(null);
  const [contestFilter, setContestFilter] = useState<'all' | 'active' | 'mine' | 'ended'>('all');

  useBackHandler(mode === 'admin', () => setMode('list'), 'contest-admin');
  useBackHandler(Boolean(detailContest), () => setDetailContest(null), 'contest-detail');
  useBackHandler(Boolean(regTarget), () => setRegTarget(null), 'contest-register');
  useBackHandler(Boolean(liveContest), () => setLiveContest(null), 'contest-live');
  useBackHandler(Boolean(resultContest), () => setResultContest(null), 'contest-results');
  useBackHandler(Boolean(omrContest), () => setOmrContest(null), 'contest-omr');
  useBackHandler(
    Boolean(certContest && certEntry),
    () => {
      setCertContest(null);
      setCertEntry(null);
    },
    'contest-cert',
  );
  useBackHandler(
    Boolean(paperContest),
    () => {
      setPaperContest(null);
      setPaperItems([]);
    },
    'contest-paper',
  );
  useBackHandler(Boolean(posterState), () => setPosterState(null), 'contest-poster');
  useBackHandler(Boolean(regFormState), () => setRegFormState(null), 'contest-regform');
  useBackHandler(Boolean(shareModalPayload), () => setShareModalPayload(null), 'contest-share');
  useBackHandler(Boolean(activeMiniGame), () => setActiveMiniGame(null), 'contest-minigame');

  const loadAll = async () => {
    setLoading(true);
    try {
      const list = await fetchContests(isAdmin);
      setContests(list);
      if (user) {
        const prof = await fetchUserContestProfile(user.uid);
        setProfile(prof);
        if (prof?.fullName) setFullNameInput(prof.fullName);
        else if (user.displayName) setFullNameInput(user.displayName);

        const regs: Record<string, ContestRegistration | null> = {};
        const atts: Record<string, ContestAttempt | null> = {};
        await Promise.all(
          list.slice(0, 20).map(async (c) => {
            const [r, a] = await Promise.all([
              fetchMyRegistration(c.id, user.uid),
              fetchMyAttempt(c.id, user.uid),
            ]);
            regs[c.id] = r;
            atts[c.id] = a;
          }),
        );
        setMyRegs(regs);
        setMyAttempts(atts);
      }
    } catch {
      onToast('প্রতিযোগিতার তথ্য লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, isAdmin]);

  // Live clock so resultAtMs / startAtMs / endAtMs transitions happen automatically without reload
  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 15_000);
    let exactTimer: number | undefined;
    const now = Date.now();
    const upcoming = contests
      .filter((c) => c.status === 'published')
      .flatMap((c) => [c.startAtMs, c.endAtMs, c.resultAtMs])
      .filter((t) => t > now && t - now <= 2 * 60 * 60 * 1000)
      .sort((a, b) => a - b);
    if (upcoming.length > 0) {
      exactTimer = window.setTimeout(() => setNowMs(Date.now()), Math.max(500, upcoming[0] - now + 400));
    }
    return () => {
      window.clearInterval(interval);
      if (exactTimer !== undefined) window.clearTimeout(exactTimer);
    };
  }, [contests, nowMs]);

  // Auto-publish due contests right when scheduled resultAtMs arrives while admin is viewing
  useEffect(() => {
    if (!isAdmin || !user || contests.length === 0) return;
    const hasDue = contests.some(
      (c) => c.status === 'published' && !c.resultsPublished && c.resultAtMs > 0 && nowMs >= c.resultAtMs,
    );
    if (!hasDue) return;
    let active = true;
    void autoPublishDueContestsIfAdmin(contests).then((titles) => {
      if (!active || titles.length === 0) return;
      onToast(
        `“${titles[0]}”${titles.length > 1 ? ` ও আরও ${titles.length - 1}টি` : ''} — ফলাফল, মেধাতালিকা ও সনদপত্র স্বয়ংক্রিয়ভাবে প্রকাশিত হয়েছে!`,
      );
      void loadAll();
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, user?.uid, contests, nowMs]);

  // Handle shareable deep link (?contest=<id>)
  useEffect(() => {
    if (!initialContestId || loading || contests.length === 0) return;
    const match = contests.find((c) => c.id === initialContestId && c.status === 'published');
    if (match) {
      setMode('list');
      setHighlightId(match.id);
      window.setTimeout(() => {
        const el = document.getElementById(`contest-card-${match.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
      window.setTimeout(() => setHighlightId(null), 5000);
      onClearInitialContest?.();
    }
  }, [initialContestId, loading, contests, onClearInitialContest]);

  const handleShareContest = async (c: Contest) => {
    const shareUrl = buildContestShareUrl(c.id);
    const title = `${c.title} — প্রজ্ঞাচর্চা`;
    const text = `প্রজ্ঞাচর্চার “${c.title}” প্রতিযোগিতায় অংশ নিন!`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title,
          text,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    setShareModalPayload({
      title,
      text,
      url: shareUrl,
    });
  };

  const handleOpenPublishedPaper = async (c: Contest) => {
    if (!isAdmin && !c.paperPublished) {
      onToast('অ্যাডমিন এখনো প্রশ্নপত্র ও উত্তরপত্র সবার জন্য প্রকাশ করেননি।');
      return;
    }
    setPaperBusyId(c.id);
    try {
      const merged = await fetchPublishedContestPaper(c.id);
      if (merged.length === 0) {
        onToast('প্রশ্নপত্র ও উত্তরপত্র এখনো পাওয়া যায়নি।');
        return;
      }
      setPaperItems(merged);
      setPaperContest(c);
    } catch {
      onToast('প্রশ্নপত্র ও উত্তরপত্র এখনো পাওয়া যায়নি।');
    } finally {
      setPaperBusyId(null);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !regTarget) return;
    setRegBusy(true);
    try {
      const created = await registerForContest(
        user,
        regTarget.id,
        fullNameInput,
        username || undefined,
      );
      setMyRegs((prev) => ({ ...prev, [regTarget.id]: created }));
      setProfile({
        uid: user.uid,
        fullName: created.fullName,
        username: created.username,
        roll: created.roll,
      });
      setRegTarget(null);
      onToast(`নিবন্ধন সফল হয়েছে! আপনার স্থায়ী রোল নম্বর: ${toBanglaDigits(created.roll)}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'নিবন্ধন করা যায়নি।');
    } finally {
      setRegBusy(false);
    }
  };

  const openResultsModal = async (c: Contest) => {
    const canSee = c.resultsPublished || Date.now() >= c.resultAtMs || isAdmin;
    if (!canSee) {
      onToast(`ফলাফল এখনো প্রকাশিত হয়নি। সম্ভাব্য সময়: ${formatDhakaDateTime(c.resultAtMs)}`);
      return;
    }
    setResultContest(c);
    setLoadingResults(true);
    try {
      const list = await fetchContestResults(c.id);
      setMeritList(list);
    } catch {
      setMeritList([]);
      onToast('ফলাফল এখনো প্রস্তুত হয়নি।');
    } finally {
      setLoadingResults(false);
    }
  };

  const openMyOmr = async (c: Contest) => {
    const att = myAttempts[c.id];
    if (!att) return;
    const revealed = c.resultsPublished || Date.now() >= c.resultAtMs;
    setOmrContest(c);
    setOmrLoading(true);
    setOmrAnsKey([]);
    setOmrResult(undefined);
    setOmrOptLists(undefined);
    try {
      const [bundle, key, resList] = await Promise.all([
        fetchContestExamBundle(c.id).catch(() => []),
        revealed ? fetchContestAnswerKey(c.id).catch(() => []) : Promise.resolve([]),
        revealed ? fetchContestResults(c.id).catch(() => []) : Promise.resolve([]),
      ]);
      if (bundle.length === c.questionCount) {
        setOmrOptLists(bundle.map((q) => q.opts));
      }
      if (revealed) {
        setOmrAnsKey(key);
        setOmrResult(resList.find((r) => r.uid === att.uid));
      }
    } finally {
      setOmrLoading(false);
    }
  };

  const openMyCertificate = async (c: Contest) => {
    if (!user) return;
    const revealed = c.resultsPublished || Date.now() >= c.resultAtMs;
    if (!revealed) return;
    const list = await fetchContestResults(c.id).catch(() => []);
    const mine = list.find((r) => r.uid === user.uid);
    if (!mine) {
      onToast('আপনার সনদপত্র এখনো প্রস্তুত হয়নি।');
      return;
    }
    setCertContest(c);
    setCertEntry(mine);
  };

  const openMyScorecard = async (c: Contest) => {
    if (!user) return;
    const revealed = c.resultsPublished || Date.now() >= c.resultAtMs;
    if (!revealed) return;
    const list = await fetchContestResults(c.id).catch(() => []);
    const mine = list.find((r) => r.uid === user.uid);
    if (!mine) {
      onToast('আপনার রেজাল্ট কার্ড এখনো প্রস্তুত হয়নি।');
      return;
    }
    setPosterState({
      mode: 'scorecard',
      contest: c,
      scorecardEntry: mine,
      totalParticipants: list.length,
    });
  };

  if (liveContest && user && myRegs[liveContest.id]) {
    return (
      <ContestExamRunner
        contest={liveContest}
        registration={myRegs[liveContest.id]!}
        existingAttempt={myAttempts[liveContest.id] || null}
        onFinished={(done) => {
          setMyAttempts((prev) => ({ ...prev, [liveContest.id]: done }));
          setLiveContest(null);
        }}
        onExit={() => setLiveContest(null)}
        onReportMistake={onReportMistake}
        onToast={onToast}
      />
    );
  }

  return (
    <section className="animate-soft-enter mx-auto max-w-4xl space-y-5 pb-10">
      {/* Header Banner */}
      <div className="editorial-banner relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-brass/12 dark:bg-brass/14"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-emerald-deep dark:text-[#7de0b7]">
              <Trophy className="h-3.5 w-3.5 text-brass shrink-0" />
              বাংলাদেশ সময় (BST) অনুযায়ী পরিচালিত
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-emerald-deep dark:text-ink">
                প্রতিযোগিতা (Contest)
              </h1>
              <span className="editorial-underline" />
            </div>
            <p className="text-xs sm:text-[13px] text-ink-muted max-w-xl">
              নিবন্ধন করে স্থায়ী ৬-অঙ্কের রোল নম্বর নিন, নির্ধারিত সময়ে পরীক্ষা দিন এবং OMR ও সনদপত্র সংগ্রহ করুন।
            </p>
          </div>
          {profile && (
            <div className="rounded-2xl border border-brass-line bg-gradient-to-br from-brass-tint/90 to-surface px-4 py-2.5 text-center shadow-xs dark:from-brass/20 dark:to-surface dark:border-brass/40">
              <div className="text-[10.5px] font-semibold text-ink-muted">আপনার স্থায়ী রোল</div>
              <div className="font-mono text-xl font-bold tracking-wider text-emerald-deep dark:text-[#f5d27b] tabular-nums">
                {toBanglaDigits(profile.roll)}
              </div>
            </div>
          )}
        </div>
        {isAdmin && (
          <div className="relative mt-4 flex flex-wrap gap-2 border-t border-brass-line/70 pt-3.5">
            <button
              type="button"
              onClick={() => setMode('list')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                mode === 'list'
                  ? 'hero-surface text-white border border-emerald-deep'
                  : 'border border-emerald-brand/25 bg-surface/90 text-ink hover:border-emerald-brand/50'
              }`}
            >
              পরীক্ষার্থীর ভিউ
            </button>
            <button
              type="button"
              onClick={() => setMode('admin')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                mode === 'admin'
                  ? 'bg-brass text-white border border-brass shadow-xs'
                  : 'border border-brass-line bg-brass-tint/70 text-ink hover:bg-surface dark:bg-brass/15 dark:border-brass/35'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              অ্যাডমিন পরিচালনা
            </button>
          </div>
        )}
      </div>

      {isAdmin && mode === 'admin' && user ? (
        <AdminContestPanel
          user={user}
          contests={contests}
          bankQuestions={bankQuestions}
          onRefreshContests={loadAll}
          onToast={onToast}
        />
      ) : loading ? (
        <div className="space-y-3.5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 rounded-2xl skeleton-shimmer" />
          ))}
        </div>
      ) : (() => {
        const publishedContests = contests.filter((c) => c.status === 'published');
        if (publishedContests.length === 0) {
          return (
            <div className="surface-card rounded-2xl p-10 text-center text-sm text-[var(--color-ink-muted)]">
              বর্তমানে কোনো প্রকাশিত প্রতিযোগিতা নেই। খুব শীঘ্রই নতুন প্রতিযোগিতা আসছে!
            </div>
          );
        }

        const formatCountdownBn = (diffMs: number): string => {
          const totalMins = Math.max(1, Math.ceil(diffMs / 60000));
          const days = Math.floor(totalMins / (60 * 24));
          const hrs = Math.floor((totalMins % (60 * 24)) / 60);
          const mins = totalMins % 60;
          if (days > 0) return `${toBanglaDigits(days)} দিন ${toBanglaDigits(hrs)} ঘণ্টা`;
          if (hrs > 0) return `${toBanglaDigits(hrs)} ঘণ্টা ${toBanglaDigits(mins)} মিনিট`;
          return `${toBanglaDigits(mins)} মিনিট`;
        };

        const countActive = publishedContests.filter((c) => nowMs <= c.endAtMs).length;
        const countMine = user
          ? publishedContests.filter((c) => Boolean(myRegs[c.id]) || Boolean(myAttempts[c.id])).length
          : 0;
        const countEnded = publishedContests.filter((c) => nowMs > c.endAtMs).length;

        const filteredContests = publishedContests.filter((c) => {
          if (contestFilter === 'active') return nowMs <= c.endAtMs;
          if (contestFilter === 'ended') return nowMs > c.endAtMs;
          if (contestFilter === 'mine') return Boolean(user && (myRegs[c.id] || myAttempts[c.id]));
          return true;
        });

        const tabs = [
          { id: 'all' as const, label: 'সব', count: publishedContests.length },
          { id: 'active' as const, label: 'চলমান/আসন্ন', count: countActive },
          { id: 'mine' as const, label: 'আমার', count: countMine },
          { id: 'ended' as const, label: 'শেষ', count: countEnded },
        ];

        return (
          <div className="space-y-3.5">
            {/* Zero-scroll 4-column Contest Filter Tabs */}
            <nav
              aria-label="প্রতিযোগিতা ফিল্টার"
              className="surface-card grid grid-cols-4 gap-1 rounded-2xl p-1"
            >
              {tabs.map((t) => {
                const active = contestFilter === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setContestFilter(t.id)}
                    className={`flex min-h-[42px] flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl px-1 sm:px-3 py-1.5 text-[10.5px] sm:text-xs font-bold leading-tight transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-deep text-white shadow-xs'
                        : 'text-ink-muted hover:bg-canvas/70 hover:text-ink'
                    }`}
                  >
                    <span className="truncate max-w-full">{t.label}</span>
                    <span
                      className={`text-[10px] font-semibold tabular-nums ${
                        active ? 'text-[#f0d07a]' : 'text-ink-soft'
                      }`}
                    >
                      ({toBanglaDigits(t.count)})
                    </span>
                  </button>
                );
              })}
            </nav>

            {filteredContests.length === 0 ? (
              <div className="surface-card rounded-2xl p-8 text-center space-y-2">
                <p className="text-sm font-medium text-ink-muted">
                  {contestFilter === 'mine' && !user
                    ? 'আপনার নিবন্ধিত প্রতিযোগিতা দেখতে আগে লগইন করুন।'
                    : contestFilter === 'mine'
                      ? 'আপনি এখনো কোনো প্রতিযোগিতায় নিবন্ধন করেননি।'
                      : 'এই বিভাগে বর্তমানে কোনো প্রতিযোগিতা নেই।'}
                </p>
                {contestFilter === 'mine' && !user && (
                  <button type="button" onClick={onRequireLogin} className="btn-primary !min-h-0 h-9 px-4 text-xs">
                    লগইন করুন
                  </button>
                )}
              </div>
            ) : (
              filteredContests.map((c) => {
                const now = nowMs;
                const reg = user ? myRegs[c.id] : null;
                const att = user ? myAttempts[c.id] : null;
                const isLive = now >= c.startAtMs && now <= c.endAtMs;
                const isUpcoming = now < c.startAtMs;
                const isEnded = now > c.endAtMs;
                const isRegOpen = now <= c.regDeadlineMs;
                const resultsVisible = c.resultsPublished || (c.resultAtMs > 0 && now >= c.resultAtMs);

                return (
                  <div
                    key={c.id}
                    id={`contest-card-${c.id}`}
                    onClick={() => setDetailContest(c)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDetailContest(c);
                      }
                    }}
                    className={`surface-card cursor-pointer rounded-2xl transition-all hover:border-[var(--color-emerald-brand)]/45 hover:shadow-md ${
                      isEnded ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'
                    } ${
                      highlightId === c.id
                        ? 'ring-2 ring-[var(--color-brass)] shadow-[0_0_0_6px_rgba(217,172,75,0.18)]'
                        : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold">
                        <span className="text-ink-muted">{TYPE_BN[c.type] || c.type}</span>
                        {isLive && (
                          <>
                            <span aria-hidden="true" className="text-line-strong">·</span>
                            <span className="inline-flex items-center gap-1 font-bold text-bad">
                              <Clock className="h-3 w-3 shrink-0" />
                              এখন চলছে
                            </span>
                          </>
                        )}
                        {isUpcoming && (
                          <>
                            <span aria-hidden="true" className="text-line-strong">·</span>
                            <span className="font-bold text-emerald-brand tabular-nums">
                              শুরু হতে বাকি {formatCountdownBn(c.startAtMs - now)}
                            </span>
                          </>
                        )}
                        {isEnded && (
                          <>
                            <span aria-hidden="true" className="text-line-strong">·</span>
                            <span className="text-ink-soft">সমাপ্ত</span>
                          </>
                        )}
                        {resultsVisible && (
                          <>
                            <span aria-hidden="true" className="text-line-strong">·</span>
                            <span className="inline-flex items-center gap-1 font-bold text-ok">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              ফলাফল প্রকাশিত
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="mt-1 text-base sm:text-lg font-bold text-emerald-deep leading-snug">
                        {c.title}
                      </h2>

                      {!isEnded && c.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-ink-muted">
                          {c.description}
                        </p>
                      )}
                    </div>

                    {isLive && c.endAtMs > c.startAtMs && (() => {
                      const livePct = Math.min(
                        100,
                        Math.max(4, Math.round(((now - c.startAtMs) / (c.endAtMs - c.startAtMs)) * 100)),
                      );
                      const minsLeft = Math.max(1, Math.ceil((c.endAtMs - now) / 60000));
                      return (
                        <div className="mt-3 rounded-xl border border-bad-line/70 bg-bad-bg/45 px-3 py-2 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-bold text-bad tabular-nums">
                            <span>লাইভ পরীক্ষার সময় চলছে</span>
                            <span>বাকি প্রায় {toBanglaDigits(minsLeft)} মিনিট</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                            <div
                              className="h-full rounded-full bg-bad origin-left transition-transform duration-500"
                              style={{ transform: `scaleX(${livePct / 100})` }}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    {isEnded ? (
                      <p className="mt-1.5 text-[11.5px] text-ink-muted tabular-nums">
                        {toBanglaDigits(c.questionCount)} প্রশ্ন · {formatDurationBn(getContestDurationMinutes(c))} · {formatDhakaDateTime(c.endAtMs)}
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-1.5 rounded-xl bg-canvas p-3 text-xs text-ink sm:grid-cols-2">
                        <div className="flex items-center gap-1.5">
                          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                          <span>শুরু: {formatDhakaDateTime(c.startAtMs)}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                          <span>শেষ: {formatDhakaDateTime(c.endAtMs)}</span>
                        </div>
                        <div className="tabular-nums">
                          <strong>প্রশ্ন:</strong> {toBanglaDigits(c.questionCount)}টি ({formatDurationBn(getContestDurationMinutes(c))}) · <strong>মান:</strong> {formatScoreBn(c.marksPerQuestion)} · <strong>নেগেটিভ:</strong> {formatScoreBn(c.negativeMark)}
                        </div>
                        <div>
                          <strong>নিবন্ধন শেষ:</strong> {formatDhakaDateTime(c.regDeadlineMs)}
                        </div>
                      </div>
                    )}

                    {/* Clean Action Bar with comfortable mobile touch targets */}
                    <div
                      className="mt-3 flex flex-wrap items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {!user ? (
                          !isEnded && (
                            <button
                              type="button"
                              onClick={onRequireLogin}
                              className="btn-primary !min-h-0 h-9 px-3.5 text-xs font-bold cursor-pointer"
                            >
                              লগইন করে অংশ নিন
                            </button>
                          )
                        ) : !reg && isRegOpen && !isEnded ? (
                          <button
                            type="button"
                            onClick={() => setRegTarget(c)}
                            className="btn-primary !min-h-0 h-9 px-3.5 text-xs font-bold cursor-pointer"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            নিবন্ধন করুন
                          </button>
                        ) : reg ? (
                          <span
                            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold ${
                              reg.status === 'approved'
                                ? 'bg-[var(--color-ok-bg)] text-[var(--color-ok)]'
                                : reg.status === 'rejected'
                                  ? 'bg-[var(--color-bad-bg)] text-[var(--color-bad)]'
                                  : 'bg-[var(--color-warn-bg)] text-[var(--color-warn)]'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            রোল {toBanglaDigits(reg.roll)} (
                            {reg.status === 'approved'
                              ? 'অনুমোদিত'
                              : reg.status === 'rejected'
                                ? 'প্রত্যাখ্যাত'
                                : 'অপেক্ষায়'}
                            )
                          </span>
                        ) : null}

                        {user && reg?.status === 'approved' && isLive && att?.status !== 'submitted' && (
                          <button
                            type="button"
                            onClick={() => setLiveContest(c)}
                            className="btn-primary !min-h-0 h-9 px-3.5 text-xs font-bold cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                            {att?.status === 'in_progress' ? 'পরীক্ষা চালিয়ে যান' : 'পরীক্ষায় প্রবেশ করুন'}
                          </button>
                        )}

                        {isEnded && resultsVisible && (
                          <button
                            type="button"
                            onClick={() => void openResultsModal(c)}
                            className="btn-secondary !min-h-0 h-9 px-3 text-xs font-bold cursor-pointer"
                          >
                            <Trophy className="h-3.5 w-3.5 text-brass" />
                            ফলাফল দেখুন
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {resultsVisible && user && att?.status === 'submitted' && (
                          <button
                            type="button"
                            onClick={() => void openMyCertificate(c)}
                            className="btn-brass !min-h-0 h-9 px-3 text-xs font-bold cursor-pointer"
                          >
                            <Award className="h-3.5 w-3.5" />
                            সনদপত্র
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailContest(c)}
                          className="inline-flex h-9 items-center gap-0.5 rounded-xl px-2.5 text-xs font-bold text-emerald-brand hover:bg-emerald-tint/60 transition-colors cursor-pointer"
                        >
                          সব অপশন
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {/* Compact Speed Blitz strip below contests so live exams come first */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-brass-line/85 bg-gradient-to-br from-brass-tint/65 via-surface to-surface px-3.5 py-2.5 shadow-xs dark:from-brass/12 dark:via-surface dark:to-surface dark:border-brass/30">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brass/15 text-[#9a6808] border border-brass-line dark:text-[#f5d27b] dark:border-brass/35">
                  <Zap className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-[13px] font-bold text-ink leading-tight">
                    স্পিড ব্লিটজ
                  </h3>
                  <p className="truncate text-[11px] text-ink-muted">
                    ৬০ সেকেন্ডে ১০টি MCQ স্পিড চ্যালেঞ্জ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveMiniGame('blitz')}
                className="btn-primary !min-h-0 h-8 shrink-0 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                খেলুন
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Contest Detail Modal (Secondary Options Inside) */}
      {detailContest && (() => {
        const c = detailContest;
        const now = nowMs;
        const reg = user ? myRegs[c.id] : null;
        const att = user ? myAttempts[c.id] : null;
        const isLive = now >= c.startAtMs && now <= c.endAtMs;
        const isEnded = now > c.endAtMs;
        const isRegOpen = now <= c.regDeadlineMs;
        const resultsVisible = c.resultsPublished || (c.resultAtMs > 0 && now >= c.resultAtMs);

        const modalUi = (
          <div
            className="modal-sheet-backdrop z-[70] bg-black/60"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDetailContest(null);
            }}
            role="dialog"
            aria-modal="true"
          >
            <div className="modal-sheet-panel surface-card flex max-h-[calc(100dvh-24px)] w-full max-w-xl flex-col overflow-hidden rounded-2xl">
              <div className="hero-surface flex items-start justify-between gap-3 px-5 py-4 text-white">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-bold">
                      {TYPE_BN[c.type] || c.type}
                    </span>
                    {isLive && (
                      <span className="rounded bg-red-500/85 px-2 py-0.5 text-[10px] font-bold text-white">
                        ● চলছে
                      </span>
                    )}
                    {resultsVisible && (
                      <span className="rounded bg-[#f5d27b] px-2 py-0.5 text-[10px] font-bold text-[#11221c]">
                        ফলাফল প্রকাশিত
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 text-base sm:text-lg font-bold leading-snug">
                    {c.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailContest(null)}
                  className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-5">
                {c.description && (
                  <p className="text-xs leading-relaxed text-[var(--color-ink-muted)]">
                    {c.description}
                  </p>
                )}

                <div className="grid gap-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] p-3 text-xs text-[var(--color-ink)] sm:grid-cols-2">
                  <div>
                    <span className="text-[var(--color-ink-muted)]">শুরু:</span>{' '}
                    <strong>{formatDhakaDateTime(c.startAtMs)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--color-ink-muted)]">শেষ:</span>{' '}
                    <strong>{formatDhakaDateTime(c.endAtMs)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--color-ink-muted)]">নিবন্ধন শেষ:</span>{' '}
                    <strong>{formatDhakaDateTime(c.regDeadlineMs)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--color-ink-muted)]">ফলাফল:</span>{' '}
                    <strong>{formatDhakaDateTime(c.resultAtMs)}</strong>
                  </div>
                  <div className="sm:col-span-2 border-t border-[var(--color-line)] pt-2">
                    <strong>প্রশ্ন:</strong> {toBanglaDigits(c.questionCount)}টি •{' '}
                    <strong>সময়:</strong> {formatDurationBn(getContestDurationMinutes(c))} •{' '}
                    <strong>প্রতি প্রশ্ন:</strong> {formatScoreBn(c.marksPerQuestion)} •{' '}
                    <strong>নেগেটিভ:</strong> {formatScoreBn(c.negativeMark)}
                  </div>
                </div>

                {/* Registration / Exam Entry Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-subtle)] p-3">
                  {!user ? (
                    <>
                      <span className="text-xs text-[var(--color-ink-muted)]">
                        অংশগ্রহণ করতে অনুগ্রহ করে লগইন করুন।
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setDetailContest(null);
                          onRequireLogin();
                        }}
                        className="btn-primary !min-h-0 h-8 px-3 text-xs"
                      >
                        লগইন করুন
                      </button>
                    </>
                  ) : !reg && isRegOpen && !isEnded ? (
                    <>
                      <span className="text-xs font-medium text-[var(--color-ink)]">
                        নিবন্ধন করে আপনার স্থায়ী রোল নম্বর সংগ্রহ করুন।
                      </span>
                      <button
                        type="button"
                        onClick={() => setRegTarget(c)}
                        className="btn-primary !min-h-0 h-8 px-3 text-xs"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        নিবন্ধন করুন
                      </button>
                    </>
                  ) : reg ? (
                    <div className="flex w-full flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                          reg.status === 'approved'
                            ? 'bg-[var(--color-ok-bg)] text-[var(--color-ok)]'
                            : reg.status === 'rejected'
                              ? 'bg-[var(--color-bad-bg)] text-[var(--color-bad)]'
                              : 'bg-[var(--color-warn-bg)] text-[var(--color-warn)]'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        রোল {toBanglaDigits(reg.roll)} (
                        {reg.status === 'approved'
                          ? 'অনুমোদিত'
                          : reg.status === 'rejected'
                            ? 'প্রত্যাখ্যাত'
                            : 'অনুমোদনের অপেক্ষায়'}
                        )
                      </span>

                      {reg.status === 'approved' && isLive && att?.status !== 'submitted' && (
                        <button
                          type="button"
                          onClick={() => {
                            setDetailContest(null);
                            setLiveContest(c);
                          }}
                          className="btn-primary !min-h-0 h-8 px-3 text-xs"
                        >
                          <Play className="h-3.5 w-3.5" />
                          {att?.status === 'in_progress'
                            ? 'পরীক্ষা চালিয়ে যান'
                            : 'পরীক্ষায় প্রবেশ করুন'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-[var(--color-ink-muted)]">
                      এই প্রতিযোগিতার নিবন্ধনের সময় শেষ হয়েছে।
                    </span>
                  )}
                </div>

                {/* All Contest Options */}
                <div>
                  <div className="mb-2 text-xs font-bold text-[var(--color-ink-muted)]">
                    প্রয়োজনীয় অপশন ও ডাউনলোড
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {reg && (
                      <button
                        type="button"
                        onClick={() => setRegFormState({ contest: c, registration: reg })}
                        className="btn-secondary !min-h-0 h-9 justify-start px-3 text-xs"
                      >
                        <FileText className="h-3.5 w-3.5 text-[var(--color-emerald-brand)]" />
                        নিবন্ধন ফরম (PDF/PNG)
                      </button>
                    )}

                    {user && att?.status === 'submitted' && (
                      <button
                        type="button"
                        onClick={() => void openMyOmr(c)}
                        className="btn-secondary !min-h-0 h-9 justify-start px-3 text-xs"
                      >
                        <ClipboardList className="h-3.5 w-3.5 text-[var(--color-emerald-brand)]" />
                        {resultsVisible ? 'আমার OMR (সঠিক উত্তরসহ)' : 'আমার OMR উত্তরপত্র'}
                      </button>
                    )}

                    {resultsVisible && (
                      <button
                        type="button"
                        onClick={() => void openResultsModal(c)}
                        className="btn-secondary !min-h-0 h-9 justify-start px-3 text-xs"
                      >
                        <Trophy className="h-3.5 w-3.5 text-[var(--color-brass)]" />
                        মেধাতালিকা দেখুন
                      </button>
                    )}

                    {(c.paperPublished || isAdmin) && (
                      <button
                        type="button"
                        disabled={paperBusyId === c.id}
                        onClick={() => void handleOpenPublishedPaper(c)}
                        className="btn-secondary !min-h-0 h-9 justify-start px-3 text-xs"
                      >
                        <FileText className="h-3.5 w-3.5 text-[var(--color-emerald-brand)]" />
                        {paperBusyId === c.id
                          ? 'খুলছে...'
                          : c.paperPublished
                            ? 'প্রশ্ন ও উত্তরপত্র (ডাউনলোড)'
                            : 'প্রশ্ন ও উত্তর (শুধু অ্যাডমিন)'}
                      </button>
                    )}

                    {resultsVisible && user && att?.status === 'submitted' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void openMyScorecard(c)}
                          className="btn-secondary !min-h-0 h-9 justify-start px-3 text-xs"
                        >
                          <ImageIcon className="h-3.5 w-3.5 text-[var(--color-emerald-brand)]" />
                          স্কোরকার্ড ছবি
                        </button>
                        <button
                          type="button"
                          onClick={() => void openMyCertificate(c)}
                          className="btn-brass !min-h-0 h-9 justify-start px-3 text-xs"
                        >
                          <Award className="h-3.5 w-3.5" />
                          আমার সনদপত্র (PDF/PNG)
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setPosterState({ mode: 'promo', contest: c })}
                      className="btn-secondary !min-h-0 h-9 justify-start px-3 text-xs"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-[var(--color-emerald-brand)]" />
                      প্রচার পোস্টার (ছবি)
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShareContest(c)}
                      className="btn-secondary !min-h-0 h-9 justify-start px-3 text-xs"
                    >
                      <Share2 className="h-3.5 w-3.5 text-[var(--color-emerald-brand)]" />
                      প্রতিযোগিতার লিংক শেয়ার
                    </button>

                    {now < c.startAtMs && (
                      <>
                        <a
                          href={buildGoogleCalendarUrl(c, buildContestShareUrl(c.id))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary !min-h-0 h-9 justify-start px-3 text-xs"
                        >
                          <CalendarClock className="h-3.5 w-3.5 text-[var(--color-brass)]" />
                          Google Calendar (ফ্রি অ্যালার্ম)
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            if (remindedIds.includes(c.id)) {
                              setRemindedIds(removeContestReminder(c.id));
                              onToast('রিমাইন্ডার বন্ধ করা হয়েছে।');
                              return;
                            }
                            const res = await requestContestBrowserNotification(c, buildContestShareUrl(c.id));
                            if (res === 'granted') {
                              setRemindedIds(loadContestReminders());
                              onToast('কোনো ফাইল ছাড়াই রিমাইন্ডার নোটিফিকেশন চালু হয়েছে ✓');
                            } else if (res === 'denied') {
                              onToast('ব্রাউজার নোটিফিকেশন বন্ধ আছে — Google Calendar ব্যবহার করুন।');
                            } else {
                              onToast('এই ব্রাউজার নোটিফিকেশন সাপোর্ট করে না — Google Calendar ব্যবহার করুন।');
                            }
                          }}
                          className={`!min-h-0 h-9 justify-start px-3 text-xs ${
                            remindedIds.includes(c.id)
                              ? 'btn-primary'
                              : 'btn-secondary'
                          }`}
                        >
                          <Bell className="h-3.5 w-3.5" />
                          {remindedIds.includes(c.id) ? 'রিমাইন্ডার চালু আছে ✓' : 'রিমাইন্ডার নোটিফিকেশন'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

        return typeof document !== 'undefined' ? createPortal(modalUi, document.body) : modalUi;
      })()}

      {/* Registration Modal */}
      {regTarget && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-sheet-backdrop z-[75] bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRegTarget(null);
          }}
        >
          <form
            onSubmit={handleRegister}
            className="modal-sheet-panel surface-card w-full max-w-md space-y-4 rounded-2xl p-5"
          >
            <div className="modal-sheet-handle" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--color-ink)]">
                প্রতিযোগিতায় নিবন্ধন
              </h3>
              <button type="button" onClick={() => setRegTarget(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--color-ink-muted)]">
              <strong>{regTarget.title}</strong> — নিবন্ধন করলে আপনি একটি স্থায়ী ৬-অঙ্কের অনন্য রোল নম্বর পাবেন (অন্য কোনো ইমেইল প্রকাশ হবে না)।
            </p>
            <div>
              <label className="mb-1 block text-xs font-bold">আপনার পূর্ণ নাম (সনদপত্রে মুদ্রিত হবে) *</label>
              <input
                value={fullNameInput}
                onChange={(e) => setFullNameInput(e.target.value)}
                required
                minLength={2}
                placeholder="আপনার পূর্ণ নাম লিখুন"
                className="w-full rounded-xl border border-[var(--color-line-strong)] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setRegFormState({ contest: regTarget })}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--color-emerald-deep)] underline hover:opacity-80"
              >
                <FileText className="h-3.5 w-3.5" />
                খালি নিবন্ধন ফরম (A4)
              </button>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRegTarget(null)} className="btn-secondary">
                  বাতিল
                </button>
                <button type="submit" disabled={regBusy} className="btn-primary">
                  {regBusy ? 'নিবন্ধন হচ্ছে...' : 'নিবন্ধন নিশ্চিত করুন'}
                </button>
              </div>
            </div>
          </form>
        </div>,
        document.body,
      )}

      {/* Merit List / Results Modal */}
      {resultContest && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-sheet-backdrop z-[75] bg-black/55"
          onClick={(e) => {
            if (e.target === e.currentTarget) setResultContest(null);
          }}
        >
          <div className="modal-sheet-panel surface-card flex max-h-[calc(100dvh-24px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl">
            <div className="hero-surface flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-white">
              <div className="min-w-0">
                <h3 className="text-base font-bold">{resultContest.title} — মেধাতালিকা</h3>
                <p className="text-[11px] text-white/80">
                  মোট অংশগ্রহণকারী: {toBanglaDigits(meritList.length)} জন
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {meritList.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setPosterState({
                        mode: 'merit',
                        contest: resultContest,
                        meritEntries: meritList,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#f5d27b] px-2.5 py-1.5 text-[11px] font-bold text-[#1a1303] hover:brightness-105"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    ছবি ডাউনলোড
                  </button>
                )}
                {(resultContest.paperPublished || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => void handleOpenPublishedPaper(resultContest)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-white/25"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    প্রশ্ন ও উত্তর
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setResultContest(null)}
                  className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="min-h-0 overflow-y-auto p-4">
              {loadingResults ? (
                <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">লোড হচ্ছে...</p>
              ) : meritList.length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">
                  {resultContest.resultsPublished
                    ? 'এই প্রতিযোগিতায় এখনো কোনো জমা পড়া উত্তরপত্র নেই।'
                    : 'ফলাফল প্রক্রিয়াধীন — অ্যাডমিন অনলাইনে এলেই অথবা প্রস্তুতি শেষ হলেই মেধাতালিকা ও সনদপত্র এখানে দেখাবে।'}
                </p>
              ) : (
                <div className="space-y-2">
                  {meritList.map((r) => {
                    const isMe = user?.uid === r.uid;
                    return (
                      <div
                        key={r.uid}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                          isMe
                            ? 'border-[var(--color-emerald-brand)] bg-[var(--color-emerald-tint)]'
                            : 'border-[var(--color-line)] bg-[var(--color-surface)]'
                        }`}
                      >
                        <div>
                          <span className="font-bold text-[var(--color-brass)]">
                            {formatPositionBn(r.rank)}
                          </span>{' '}
                          • <strong>{r.fullName}</strong>{' '}
                          {isMe && <span className="text-[var(--color-emerald-deep)] font-bold">(আপনি)</span>}
                          <div className="text-[11px] text-[var(--color-ink-muted)]">
                            রোল: {toBanglaDigits(r.roll)} • সঠিক: {toBanglaDigits(r.correct)} • ভুল: {toBanglaDigits(r.wrong)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-bold text-[var(--color-ink)]">
                            {formatScoreBn(r.score)} / {formatScoreBn(r.fullMarks)}
                          </div>
                          {isMe && (
                            <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
                              {myAttempts[resultContest.id]?.status === 'submitted' && (
                                <button
                                  type="button"
                                  onClick={() => void openMyOmr(resultContest)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--color-emerald-brand)] underline"
                                >
                                  <ClipboardList className="h-3 w-3" />
                                  OMR (সঠিক উত্তরসহ)
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setPosterState({
                                    mode: 'scorecard',
                                    contest: resultContest,
                                    scorecardEntry: r,
                                    totalParticipants: meritList.length,
                                  })
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-brass underline"
                              >
                                <ImageIcon className="h-3 w-3" />
                                স্কোরকার্ড ছবি
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCertContest(resultContest);
                                  setCertEntry(r);
                                }}
                                className="text-[11px] font-bold text-[var(--color-emerald-deep)] underline"
                              >
                                সনদপত্র ডাউনলোড
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* OMR Sheet Modal */}
      {omrContest && myAttempts[omrContest.id] && (
        <OmrSheetModal
          open={Boolean(omrContest)}
          onClose={() => setOmrContest(null)}
          contest={omrContest}
          attempt={myAttempts[omrContest.id]!}
          revealResults={omrContest.resultsPublished || Date.now() >= omrContest.resultAtMs}
          answerKey={omrAnsKey}
          result={omrResult}
          optionLists={omrOptLists}
          loading={omrLoading}
        />
      )}

      {/* Certificate Modal */}
      {certContest && certEntry && (
        <CertificateModal
          open={Boolean(certContest && certEntry)}
          onClose={() => {
            setCertContest(null);
            setCertEntry(null);
          }}
          contest={certContest}
          entry={certEntry}
        />
      )}

      {/* Published Question Paper & Answer Key Modal */}
      {paperContest && (
        <QuestionPaperModal
          open={Boolean(paperContest)}
          onClose={() => {
            setPaperContest(null);
            setPaperItems([]);
          }}
          contest={paperContest}
          questions={paperItems}
        />
      )}

      {/* Facebook Promo, Merit List & Personal Scorecard Poster Modal */}
      {posterState && (
        <ContestPosterModal
          open={Boolean(posterState)}
          mode={posterState.mode}
          contest={posterState.contest}
          meritEntries={posterState.meritEntries}
          scorecardEntry={posterState.scorecardEntry}
          totalParticipants={posterState.totalParticipants}
          onClose={() => setPosterState(null)}
          onToast={onToast}
        />
      )}

      {/* A4 Registration Form / Admit Card Modal */}
      {regFormState && (
        <RegistrationFormModal
          open={Boolean(regFormState)}
          onClose={() => setRegFormState(null)}
          contest={regFormState.contest}
          registration={regFormState.registration}
          onToast={onToast}
        />
      )}

      <SocialShareModal
        open={Boolean(shareModalPayload)}
        payload={shareModalPayload}
        onClose={() => setShareModalPayload(null)}
        onToast={onToast}
      />

      <SpeedBlitzModal
        open={activeMiniGame === 'blitz'}
        onClose={() => setActiveMiniGame(null)}
        questions={bankQuestions}
        onToast={onToast}
      />
    </section>
  );
};
