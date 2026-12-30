import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Calendar,
  ChevronUp,
  Crown,
  Download,
  Flame,
  Image as ImageIcon,
  Lock,
  LogIn,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import leaderboardBannerImg from '../assets/images/leaderboard_trophy_banner_1798386535893.jpg';
import {
  getBangladeshMonthKey,
  getBangladeshMonthLabelBn,
  getBangladeshWeekKey,
  getBangladeshWeekRangeBn,
  toBanglaDigits,
} from '../lib/bangladesh';
import {
  renderLeaderboardPosterBlob,
  type LeaderboardPosterEntry,
} from '../lib/leaderboardPosterCard';
import { getRankBadgeMeta } from '../lib/studyTools';
import { FramedAvatar, TitleBadge } from './FramedAvatar';
import type { LeaderboardEntry } from '../types';

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  isAdmin?: boolean;
  currentUserId?: string | null;
  currentUserName?: string | null;
  currentUserUsername?: string | null;
  currentUserAvatarUrl?: string | null;
  currentUserFrame?: string | null;
  currentUserTitle?: string | null;
  currentUserXp: number;
  currentUserWeeklyXp?: number;
  currentUserMonthlyXp?: number;
  isSignedIn: boolean;
  onRefresh: () => void;
  onOpenLogin: () => void;
  onChallengePlayer?: (entry: LeaderboardEntry) => void;
  onToast?: (message: string) => void;
}

type LeaderboardScope = 'all' | 'weekly' | 'monthly';

function getEffectiveMonthlyXp(
  entry: LeaderboardEntry,
  currentWeekKey: string,
  currentMonthKey: string,
): number {
  if (entry.monthlyKey === currentMonthKey) {
    return entry.monthlyXp ?? 0;
  }
  if (
    !entry.monthlyKey &&
    entry.weeklyKey === currentWeekKey &&
    (entry.weeklyXp ?? 0) > 0 &&
    (!entry.updatedAtMs || getBangladeshMonthKey(entry.updatedAtMs) === currentMonthKey)
  ) {
    return entry.weeklyXp ?? 0;
  }
  return 0;
}

function triggerFileDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  entries,
  loading,
  isAdmin = false,
  currentUserId,
  currentUserName,
  currentUserUsername,
  currentUserAvatarUrl,
  currentUserFrame,
  currentUserTitle,
  currentUserXp,
  currentUserWeeklyXp = 0,
  currentUserMonthlyXp = 0,
  isSignedIn,
  onRefresh,
  onOpenLogin,
  onChallengePlayer,
  onToast,
}) => {
  const [scope, setScope] = useState<LeaderboardScope>('weekly');
  const [showAllList, setShowAllList] = useState(false);
  const [targetRankInput, setTargetRankInput] = useState<number>(1);
  const [posterBusy, setPosterBusy] = useState(false);
  const [posterPreview, setPosterPreview] = useState<{
    url: string;
    filename: string;
    blob: Blob;
    scopeTitle: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (posterPreview?.url) {
        URL.revokeObjectURL(posterPreview.url);
      }
    };
  }, [posterPreview]);

  const currentWeekKey = useMemo(() => getBangladeshWeekKey(), []);
  const currentMonthKey = useMemo(() => getBangladeshMonthKey(), []);
  const weekRangeBn = useMemo(() => getBangladeshWeekRangeBn(), []);
  const monthLabelBn = useMemo(() => getBangladeshMonthLabelBn(), []);

  const mergedEntries = useMemo(() => {
    if (!currentUserId) return entries;
    return entries.map((e) => {
      if (e.uid !== currentUserId) return e;
      const mergedXp = Math.max(e.xp, currentUserXp);
      const mergedWeeklyXp = Math.max(
        e.weeklyKey === currentWeekKey ? (e.weeklyXp ?? 0) : 0,
        currentUserWeeklyXp,
      );
      const mergedMonthlyXp = Math.max(
        getEffectiveMonthlyXp(e, currentWeekKey, currentMonthKey),
        currentUserMonthlyXp,
      );
      return {
        ...e,
        xp: mergedXp,
        weeklyXp: mergedWeeklyXp,
        weeklyKey: currentWeekKey,
        monthlyXp: mergedMonthlyXp,
        monthlyKey: currentMonthKey,
        avatarUrl: currentUserAvatarUrl || e.avatarUrl,
        equippedFrame: currentUserFrame ?? e.equippedFrame,
        equippedTitle: currentUserTitle ?? e.equippedTitle,
      };
    });
  }, [
    entries,
    currentUserId,
    currentUserXp,
    currentUserWeeklyXp,
    currentUserMonthlyXp,
    currentWeekKey,
    currentMonthKey,
    currentUserAvatarUrl,
    currentUserFrame,
    currentUserTitle,
  ]);

  const activeEntries = useMemo(() => {
    if (scope === 'all') {
      return mergedEntries
        .filter((e) => e.xp > 0)
        .sort(
          (a, b) =>
            b.xp - a.xp || b.accuracy - a.accuracy || b.correctTotal - a.correctTotal,
        );
    }
    if (scope === 'weekly') {
      return mergedEntries
        .filter((e) => e.weeklyKey === currentWeekKey && (e.weeklyXp ?? 0) > 0)
        .sort(
          (a, b) =>
            (b.weeklyXp ?? 0) - (a.weeklyXp ?? 0) ||
            b.xp - a.xp ||
            b.accuracy - a.accuracy,
        );
    }
    return mergedEntries
      .filter((e) => getEffectiveMonthlyXp(e, currentWeekKey, currentMonthKey) > 0)
      .sort(
        (a, b) =>
          getEffectiveMonthlyXp(b, currentWeekKey, currentMonthKey) -
            getEffectiveMonthlyXp(a, currentWeekKey, currentMonthKey) ||
          b.xp - a.xp ||
          b.accuracy - a.accuracy,
      );
  }, [scope, mergedEntries, currentWeekKey, currentMonthKey]);

  const scopeMeta = useMemo(() => {
    if (scope === 'weekly') {
      return {
        title: `চলতি সপ্তাহ (${weekRangeBn})`,
        subtitle: 'সাপ্তাহিক XP র‍্যাংকিং',
        xpUnit: 'সাপ্তাহিক XP',
        rankLabel: 'সাপ্তাহিক র‍্যাংক',
        Icon: Calendar,
      };
    }
    if (scope === 'monthly') {
      return {
        title: monthLabelBn,
        subtitle: 'মাসিক XP র‍্যাংকিং',
        xpUnit: 'মাসিক XP',
        rankLabel: 'মাসিক র‍্যাংক',
        Icon: BarChart3,
      };
    }
    return {
      title: 'সর্বকালীন তালিকা',
      subtitle: 'মোট অর্জিত XP র‍্যাংকিং',
      xpUnit: 'মোট XP',
      rankLabel: 'সর্বকালীন র‍্যাংক',
      Icon: Trophy,
    };
  }, [scope, weekRangeBn, monthLabelBn]);

  const getDisplayXp = (entry: LeaderboardEntry) => {
    if (scope === 'weekly') return entry.weeklyXp ?? 0;
    if (scope === 'monthly') {
      return getEffectiveMonthlyXp(entry, currentWeekKey, currentMonthKey);
    }
    return entry.xp;
  };

  const getScopeHighlightLine = (entry: LeaderboardEntry) => {
    if (scope === 'weekly') {
      return `সাপ্তাহিক · ${toBanglaDigits(entry.streak)} দিন স্ট্রিক`;
    }
    if (scope === 'monthly') {
      return `মাসিক · ${toBanglaDigits(entry.correctTotal)} সঠিক`;
    }
    return `মোট · ${toBanglaDigits(entry.accuracy)}% · ${toBanglaDigits(entry.sessionsCount)} সেশন`;
  };

  const myIndex = currentUserId
    ? activeEntries.findIndex((e) => e.uid === currentUserId)
    : -1;
  const myRank = myIndex >= 0 ? myIndex + 1 : null;
  const myXp =
    myIndex >= 0
      ? getDisplayXp(activeEntries[myIndex])
      : scope === 'weekly'
        ? currentUserWeeklyXp
        : scope === 'monthly'
          ? currentUserMonthlyXp
          : currentUserXp;

  const entryAbove = myIndex > 0 ? activeEntries[myIndex - 1] : null;
  const gapToAbove =
    entryAbove && myIndex >= 0
      ? Math.max(0, getDisplayXp(entryAbove) - myXp)
      : 0;

  const selfProfile = useMemo(() => {
    const matched = myIndex >= 0 ? activeEntries[myIndex] : null;
    return {
      uid: currentUserId || 'guest',
      displayName:
        matched?.displayName ||
        currentUserName?.trim() ||
        (isSignedIn ? 'আপনি' : 'অতিথি শিক্ষার্থী'),
      username: matched?.username || currentUserUsername || undefined,
      avatarUrl: matched?.avatarUrl || currentUserAvatarUrl || undefined,
      equippedFrame: matched?.equippedFrame ?? currentUserFrame ?? undefined,
      equippedTitle: matched?.equippedTitle ?? currentUserTitle ?? undefined,
    };
  }, [
    myIndex,
    activeEntries,
    currentUserId,
    currentUserName,
    currentUserUsername,
    currentUserAvatarUrl,
    currentUserFrame,
    currentUserTitle,
    isSignedIn,
  ]);

  // Precompute milestone targets & personal centered ladder for regular users
  const ladderData = useMemo(() => {
    if (activeEntries.length === 0) {
      return {
        aboveRows: [] as Array<{ rank: number; xp: number; gap: number; isTopSpotlight?: boolean }>,
        belowRows: [] as Array<{ rank: number; xp: number; lead: number }>,
        skippedAboveCount: 0,
        targetPresets: [] as Array<{ rank: number; label: string; targetXp: number; neededXp: number }>,
      };
    }

    const computeNeededToRank = (targetRank: number) => {
      const idx = Math.min(Math.max(0, targetRank - 1), activeEntries.length - 1);
      const targetXp = getDisplayXp(activeEntries[idx]);
      if (myRank !== null && myRank <= targetRank) {
        return { rank: targetRank, targetXp, neededXp: 0 };
      }
      const rawDiff = targetXp - myXp;
      // If tied or below, overtaking cleanly requires at least targetXp + 1 when someone else already holds that score
      const neededXp = rawDiff > 0 ? rawDiff : targetXp === myXp ? 1 : 0;
      return { rank: targetRank, targetXp, neededXp };
    };

    const rawPresets: Array<{ rank: number; label: string }> = [
      { rank: 1, label: '#১ শীর্ষ' },
    ];
    if (activeEntries.length >= 3) rawPresets.push({ rank: 3, label: 'টপ ৩' });
    if (activeEntries.length >= 5) rawPresets.push({ rank: 5, label: 'টপ ৫' });
    if (activeEntries.length >= 10) rawPresets.push({ rank: 10, label: 'টপ ১০' });
    if (myRank && myRank > 2) {
      const prevRank = myRank - 1;
      if (!rawPresets.some((p) => p.rank === prevRank)) {
        rawPresets.push({ rank: prevRank, label: `#${toBanglaDigits(prevRank)} ধাপ` });
      }
    }

    const targetPresets = rawPresets
      .filter((p) => p.rank <= activeEntries.length)
      .filter((p) => myRank === null || p.rank < myRank)
      .sort((a, b) => a.rank - b.rank)
      .map((p) => ({
        ...p,
        ...computeNeededToRank(p.rank),
      }));

    if (myIndex < 0) {
      // User isn't ranked yet in this scope: show #1 and the entry threshold above the user card
      const aboveRows: Array<{ rank: number; xp: number; gap: number; isTopSpotlight?: boolean }> = [];
      const firstXp = getDisplayXp(activeEntries[0]);
      aboveRows.push({
        rank: 1,
        xp: firstXp,
        gap: Math.max(1, firstXp - myXp),
        isTopSpotlight: true,
      });
      let skippedAboveCount = 0;
      if (activeEntries.length > 1) {
        const lastIdx = activeEntries.length - 1;
        const lastXp = getDisplayXp(activeEntries[lastIdx]);
        skippedAboveCount = Math.max(0, lastIdx - 1);
        aboveRows.push({
          rank: lastIdx + 1,
          xp: lastXp,
          gap: Math.max(1, lastXp - myXp),
        });
      }
      return {
        aboveRows,
        belowRows: [],
        skippedAboveCount,
        targetPresets,
      };
    }

    const aboveRows: Array<{ rank: number; xp: number; gap: number; isTopSpotlight?: boolean }> = [];
    let skippedAboveCount = 0;

    if (myIndex > 0) {
      if (myIndex > 2) {
        const topXp = getDisplayXp(activeEntries[0]);
        aboveRows.push({
          rank: 1,
          xp: topXp,
          gap: Math.max(0, topXp - myXp),
          isTopSpotlight: true,
        });
        skippedAboveCount = Math.max(0, myIndex - 3);
      }

      const startNearIdx = myIndex > 2 ? myIndex - 2 : 0;
      for (let i = startNearIdx; i < myIndex; i += 1) {
        const rowXp = getDisplayXp(activeEntries[i]);
        aboveRows.push({
          rank: i + 1,
          xp: rowXp,
          gap: Math.max(0, rowXp - myXp),
          isTopSpotlight: i === 0,
        });
      }
    }

    const belowRows: Array<{ rank: number; xp: number; lead: number }> = [];
    const endBelowIdx = Math.min(activeEntries.length - 1, myIndex + 2);
    for (let i = myIndex + 1; i <= endBelowIdx; i += 1) {
      const rowXp = getDisplayXp(activeEntries[i]);
      belowRows.push({
        rank: i + 1,
        xp: rowXp,
        lead: Math.max(0, myXp - rowXp),
      });
    }

    return {
      aboveRows,
      belowRows,
      skippedAboveCount,
      targetPresets,
    };
  }, [activeEntries, myIndex, myRank, myXp, scope, currentWeekKey, currentMonthKey]);

  const clampedTargetRank = useMemo(() => {
    if (activeEntries.length === 0) return 1;
    const maxAllowed = Math.max(1, myRank ? myRank - 1 : activeEntries.length);
    return Math.min(Math.max(1, targetRankInput), maxAllowed);
  }, [activeEntries.length, myRank, targetRankInput]);

  const selectedTargetSummary = useMemo(() => {
    if (activeEntries.length === 0) return null;
    const targetEntry = activeEntries[clampedTargetRank - 1];
    if (!targetEntry) return null;
    const targetXp = getDisplayXp(targetEntry);
    const diff = targetXp - myXp;
    const neededXp =
      myRank !== null && myRank <= clampedTargetRank
        ? 0
        : diff > 0
          ? diff
          : targetXp === myXp
            ? 1
            : 0;
    return {
      rank: clampedTargetRank,
      targetXp,
      neededXp,
    };
  }, [activeEntries, clampedTargetRank, myRank, myXp, scope, currentWeekKey, currentMonthKey]);

  const handleGeneratePoster = async (autoDownload = false) => {
    if (!isAdmin || activeEntries.length === 0 || posterBusy) return;
    setPosterBusy(true);
    try {
      const posterEntries: LeaderboardPosterEntry[] = activeEntries.slice(0, 10).map((e) => ({
        uid: e.uid,
        displayName: e.displayName,
        username: e.username,
        avatarUrl: e.avatarUrl,
        displayXp: getDisplayXp(e),
        highlightLine: getScopeHighlightLine(e),
        streak: e.streak,
        accuracy: e.accuracy,
        sessionsCount: e.sessionsCount,
        correctTotal: e.correctTotal,
        xp: e.xp,
      }));
      const result = await renderLeaderboardPosterBlob({
        scopeTitle: scopeMeta.title,
        scopeSubtitle: scopeMeta.subtitle,
        xpUnit: scopeMeta.xpUnit,
        participantCount: activeEntries.length,
        entries: posterEntries,
      });
      if (posterPreview?.url) {
        URL.revokeObjectURL(posterPreview.url);
      }
      if (autoDownload) {
        triggerFileDownload(result.url, result.filename);
        onToast?.('ফেসবুক শেয়ার ইমেজ ডাউনলোড হয়েছে!');
      }
      setPosterPreview({
        url: result.url,
        filename: result.filename,
        blob: result.blob,
        scopeTitle: scopeMeta.title,
      });
    } catch {
      onToast?.('লিডারবোর্ড ইমেজ তৈরি করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setPosterBusy(false);
    }
  };

  const handleSharePosterNative = async () => {
    if (!posterPreview) return;
    try {
      const file = new File([posterPreview.blob], posterPreview.filename, {
        type: 'image/png',
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `প্রজ্ঞাচর্চা লিডারবোর্ড · ${posterPreview.scopeTitle}`,
          text: `প্রজ্ঞাচর্চা লাইভ লিডারবোর্ড (${posterPreview.scopeTitle})`,
          files: [file],
        });
        return;
      }
    } catch {
      // User dismissed or native share unavailable; fallback to download
    }
    triggerFileDownload(posterPreview.url, posterPreview.filename);
    onToast?.('PNG ডাউনলোড হয়েছে — এখন সরাসরি Facebook-এ আপলোড করুন!');
  };

  const top3 = activeEntries.slice(0, 3);
  const restAll = activeEntries.slice(3);
  const restVisible = showAllList ? restAll : restAll.slice(0, 5);

  const renderPodiumColumn = (entry: LeaderboardEntry | undefined, rank: 1 | 2 | 3) => {
    if (!entry) {
      return (
        <div
          key={`empty-${rank}`}
          className="flex flex-col items-center justify-end min-w-0 opacity-40"
        >
          <div className="h-24 w-full rounded-t-3xl border border-dashed border-line bg-surface/60" />
          <div className="h-5 w-full rounded-b-xl bg-line/70" />
        </div>
      );
    }
    const isMe = Boolean(currentUserId && entry.uid === currentUserId);
    const shownXp = getDisplayXp(entry);

    const theme = {
      1: {
        order: 'order-2 z-10',
        avatarWrap: 'h-[78px] w-[78px] sm:h-[94px] sm:w-[94px] ring-[4px] ring-[#f2c14e] bg-gradient-to-b from-[#fff5cf] to-[#f4d47c]',
        crownColor: 'text-[#e8a817] fill-[#ffd55a]',
        crownBg: 'bg-gradient-to-b from-[#ffdf75] to-[#d99b18] text-[#452b00]',
        card: 'pt-10 pb-3.5 px-2 sm:px-3.5 rounded-t-[26px] border-2 border-[#f1ca63] bg-gradient-to-b from-[#fffdf4] via-[#fff7df] to-[#fbe8ad] dark:from-[#2b2413] dark:via-[#241e10] dark:to-[#1d170c]',
        pedestal: 'h-6 sm:h-7 rounded-xl bg-gradient-to-b from-[#f9d162] via-[#e2a827] to-[#b57f10] shadow-[0_6px_14px_rgba(181,127,16,0.38)]',
        xpPill: 'bg-gradient-to-r from-[#8f5e0c] via-[#b87b16] to-[#8f5e0c] text-white shadow-sm',
        minCardH: 'min-h-[126px] sm:min-h-[144px]',
      },
      2: {
        order: 'order-1',
        avatarWrap: 'h-[66px] w-[66px] sm:h-[80px] sm:w-[80px] ring-[3.5px] ring-[#9cb1c9] bg-gradient-to-b from-[#f3f7fb] to-[#d3dfec]',
        crownColor: 'text-[#8ea5be] fill-[#c3d3e3]',
        crownBg: 'bg-gradient-to-b from-[#dce6f0] to-[#8ca1b8] text-[#1e2e40]',
        card: 'pt-8 pb-3 px-2 sm:px-3 rounded-t-[24px] border-2 border-[#bdd0e3] bg-gradient-to-b from-[#ffffff] via-[#f4f8fc] to-[#dde8f2] dark:from-[#1d2c36] dark:via-[#17242c] dark:to-[#121d24]',
        pedestal: 'h-5 sm:h-6 rounded-xl bg-gradient-to-b from-[#c7d6e6] via-[#9ab0c7] to-[#6d8299] shadow-[0_5px_12px_rgba(74,97,122,0.3)]',
        xpPill: 'bg-gradient-to-r from-[#1e3a52] via-[#2b4f6e] to-[#1e3a52] text-white shadow-sm',
        minCardH: 'min-h-[108px] sm:min-h-[122px]',
      },
      3: {
        order: 'order-3',
        avatarWrap: 'h-[62px] w-[62px] sm:h-[74px] sm:w-[74px] ring-[3.5px] ring-[#d78f56] bg-gradient-to-b from-[#fdf1e6] to-[#eac19d]',
        crownColor: 'text-[#cc7c3c] fill-[#eab07d]',
        crownBg: 'bg-gradient-to-b from-[#f2ba8b] to-[#b5662c] text-[#3d1e07]',
        card: 'pt-8 pb-3 px-2 sm:px-3 rounded-t-[24px] border-2 border-[#e3b891] bg-gradient-to-b from-[#fffdf9] via-[#fdf3ea] to-[#f4dcc7] dark:from-[#2c1f16] dark:via-[#241912] dark:to-[#1d140e]',
        pedestal: 'h-4 sm:h-5 rounded-xl bg-gradient-to-b from-[#e0a26c] via-[#be7438] to-[#8f4e1c] shadow-[0_5px_12px_rgba(143,78,28,0.3)]',
        xpPill: 'bg-gradient-to-r from-[#7c3d12] via-[#a35622] to-[#7c3d12] text-white shadow-sm',
        minCardH: 'min-h-[98px] sm:min-h-[112px]',
      },
    }[rank];

    return (
      <div
        key={entry.uid}
        className={`${theme.order} flex flex-col items-center justify-end min-w-0`}
      >
        <div className="relative z-10 -mb-7 sm:-mb-8 flex flex-col items-center">
          <div className="relative -mb-2.5 z-20 flex flex-col items-center">
            <Crown className={`h-6 w-6 sm:h-7 sm:w-7 drop-shadow ${theme.crownColor}`} />
            <span
              className={`-mt-4 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] font-black leading-none shadow ${theme.crownBg}`}
            >
              {rank}
            </span>
          </div>
          <div
            className={`relative rounded-full p-1 shadow-lg ${theme.avatarWrap} ${
              isMe ? 'outline-2 outline-offset-2 outline-emerald-brand' : ''
            }`}
          >
            <FramedAvatar
              uid={entry.uid}
              displayName={entry.displayName}
              avatarUrl={entry.avatarUrl}
              frameId={entry.equippedFrame}
              sizeClass="h-full w-full"
              textClass={rank === 1 ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl'}
              badgeSizeClass="h-5 w-5 text-[10px]"
            />
          </div>
        </div>

        <div
          className={`w-full flex flex-col items-center justify-between text-center ${theme.card} ${theme.minCardH}`}
        >
          <div className="w-full min-w-0">
            <p className="text-[12px] sm:text-sm font-extrabold text-ink truncate leading-tight">
              {entry.displayName}
            </p>
            {entry.equippedTitle ? (
              <div className="mt-1 flex justify-center">
                <TitleBadge titleId={entry.equippedTitle} compact />
              </div>
            ) : (
              <p className="text-[10px] sm:text-[11px] font-semibold text-emerald-brand truncate mt-0.5">
                {entry.username ? `@${entry.username}` : getRankBadgeMeta(entry, rank).title}
              </p>
            )}
          </div>

          <div className="mt-2 flex flex-col items-center gap-1 w-full">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 sm:px-3 py-1 text-[10.5px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap ${theme.xpPill}`}
            >
              <Star className="h-3 w-3 text-[#ffd95a] fill-[#ffd95a] shrink-0" />
              {toBanglaDigits(shownXp.toLocaleString('en-US'))} XP
            </span>
            <p className="text-[9.5px] sm:text-[10.5px] font-semibold text-ink-muted truncate max-w-full tabular-nums">
              {getScopeHighlightLine(entry)}
            </p>
            {!isMe && onChallengePlayer && (
              <button
                type="button"
                onClick={() => onChallengePlayer(entry)}
                className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-surface/85 border border-line px-2 py-0.5 text-[10px] font-bold text-ink-muted hover:text-emerald-deep hover:border-emerald-brand cursor-pointer"
                title={`${entry.displayName}-কে চ্যালেঞ্জ করুন`}
              >
                <Swords className="h-2.5 w-2.5 text-brass" />
                চ্যালেঞ্জ
              </button>
            )}
          </div>
        </div>

        <div className={`w-[106%] -mt-0.5 ${theme.pedestal}`} />
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5 max-w-4xl mx-auto">
      {/* Rich Emerald Trophy Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#1a6e51] shadow-[0_14px_34px_-14px_rgba(6,78,59,0.55)] min-h-[154px] sm:min-h-[188px] flex items-center">
        <img
          src={leaderboardBannerImg}
          alt="লিডারবোর্ড ট্রফি"
          className="absolute inset-0 h-full w-full object-cover object-left"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#073a2b]/25 via-[#073a2b]/55 to-[#063325]/88"
        />

        {/* Top-right compact Refresh, Admin Image Export, & Sign-In buttons */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
          {isAdmin && activeEntries.length > 0 && (
            <button
              type="button"
              disabled={posterBusy}
              onClick={() => void handleGeneratePoster(false)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#ffd95a]/50 bg-[#112a21]/85 px-3 text-[11px] font-extrabold text-[#ffe483] backdrop-blur-xs shadow hover:bg-[#163a2e] disabled:opacity-60 cursor-pointer"
              title="FB-তে পোস্ট করার ভিজ্যুয়াল ছবি তৈরি করুন"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {posterBusy ? 'তৈরি হচ্ছে...' : 'FB পোস্ট ইমেজ'}
              </span>
              <span className="sm:hidden">FB ইমেজ</span>
            </button>
          )}
          {!isSignedIn && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-brass px-3 text-[11.5px] font-bold text-[#11221c] shadow hover:brightness-105 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              যুক্ত হোন
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            aria-label="রিফ্রেশ"
            title="রিফ্রেশ"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/12 text-white backdrop-blur-xs hover:bg-white/20 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Right-aligned Title & Golden Crown */}
        <div className="relative z-10 ml-auto w-[62%] sm:w-[58%] pr-5 sm:pr-10 py-6 text-center flex flex-col items-center justify-center">
          <Crown className="h-6 w-6 sm:h-8 sm:w-8 text-[#ffd95a] fill-[#f4b931] drop-shadow mb-0.5" />
          <h2 className="text-[28px] sm:text-[40px] font-black tracking-tight text-white leading-none drop-shadow-[0_3px_10px_rgba(0,0,0,0.45)]">
            লিডারবোর্ড
          </h2>
          <p className="mt-1.5 text-[12px] sm:text-[15px] font-semibold text-white/92 drop-shadow">
            শিখুন, খেলুন, এগিয়ে যান…
          </p>
          <span
            aria-hidden="true"
            className="mt-1.5 h-1 w-28 sm:w-40 rounded-full bg-gradient-to-r from-transparent via-[#ffd451] to-transparent"
          />
        </div>
      </section>

      {/* Rounded 3-Tab Segmented Switcher */}
      <div className="rounded-full border border-line-strong bg-surface p-1 shadow-xs grid grid-cols-3 divide-x divide-line/60">
        {(
          [
            { id: 'all', label: 'সর্বকালীন সেরা', Icon: Trophy },
            { id: 'weekly', label: 'এই সপ্তাহের সেরা', Icon: Calendar },
            { id: 'monthly', label: 'এই মাসের সেরা', Icon: BarChart3 },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = scope === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setScope(id);
                setShowAllList(false);
              }}
              className={`flex min-h-[40px] items-center justify-center gap-1 sm:gap-1.5 rounded-full px-1.5 sm:px-3 text-[11px] sm:text-[13px] font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-deep text-white shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${
                  active ? 'text-[#ffd451]' : 'text-ink-soft'
                }`}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Period Context Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-line bg-surface/90 px-3.5 py-2.5 text-xs shadow-2xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep">
            <scopeMeta.Icon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="font-extrabold text-ink truncate">{scopeMeta.title}</p>
            <p className="text-[11px] text-ink-muted truncate">{scopeMeta.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-emerald-deep tabular-nums shrink-0">
            <Users className="h-3.5 w-3.5 text-emerald-brand" />
            {toBanglaDigits(activeEntries.length)} জন অংশগ্রহণকারী
          </span>

          {isAdmin && activeEntries.length > 0 && (
            <button
              type="button"
              disabled={posterBusy}
              onClick={() => void handleGeneratePoster(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-ok-line bg-emerald-tint px-3 py-1 text-[11px] font-extrabold text-emerald-deep hover:bg-emerald-deep hover:text-white transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-3 w-3" />
              {posterBusy ? 'ইমেজ তৈরি হচ্ছে...' : 'ইমেজ ডাউনলোড (FB)'}
            </button>
          )}
        </div>
      </div>

      {loading && entries.length === 0 ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-48 rounded-2xl skeleton-shimmer" />
            ))}
          </div>
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 rounded-2xl skeleton-shimmer" />
            ))}
          </div>
        </div>
      ) : activeEntries.length === 0 ? (
        <div className="surface-card rounded-3xl p-10 text-center space-y-2.5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warn-bg text-brass border border-warn-line">
            <Trophy className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-ink">
            {scope === 'weekly'
              ? 'এই সপ্তাহে এখনো কেউ স্কোর করেনি'
              : scope === 'monthly'
                ? 'এই মাসে এখনো কেউ স্কোর করেনি'
                : 'এখনও কেউ র‍্যাংকিংয়ে যুক্ত হয়নি'}
          </h3>
          <p className="text-xs text-ink-muted max-w-sm mx-auto">
            একটি অনুশীলন বা মডেল টেস্ট শেষ করলেই আপনার অবস্থান এখানে যুক্ত হবে।
          </p>
        </div>
      ) : isAdmin ? (
        <>
          {/* ADMIN FULL VIEW: Dramatic Top-3 Podium Stage */}
          <section className="relative overflow-hidden rounded-3xl border border-ok-line/60 bg-gradient-to-b from-[#d9f5e6] via-[#eafaf1] to-[#c7ecd8] dark:from-[#0f2920] dark:via-[#123328] dark:to-[#0c211a] px-2.5 pt-6 pb-4 sm:px-6 sm:pt-8 sm:pb-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 h-48 w-64 rounded-full bg-[#fff5b8]/65 dark:bg-[#f2c14e]/15 blur-2xl"
            />
            <div className="relative z-10 grid grid-cols-3 gap-2 sm:gap-5 items-end max-w-2xl mx-auto">
              {renderPodiumColumn(top3[1], 2)}
              {renderPodiumColumn(top3[0], 1)}
              {renderPodiumColumn(top3[2], 3)}
            </div>
          </section>

          {/* ADMIN FULL VIEW: Other Top Players Card (#4+) */}
          {restAll.length > 0 && (
            <section className="surface-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-emerald-deep dark:text-ink">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-tint text-emerald-deep">
                    <Users className="h-4 w-4" />
                  </span>
                  অন্যান্য সেরা খেলোয়াড়
                </h3>
                {restAll.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllList((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-full border border-ok-line bg-emerald-tint px-3 py-1 text-[11.5px] font-bold text-emerald-deep hover:brightness-95 cursor-pointer"
                  >
                    <span>{showAllList ? 'সংক্ষিপ্ত' : 'সম্পূর্ণ তালিকা'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="divide-y divide-line rounded-2xl border border-line bg-canvas/55 overflow-hidden">
                {restVisible.map((entry, idx) => {
                  const rank = idx + 4;
                  const isMe = Boolean(currentUserId && entry.uid === currentUserId);
                  const shownXp = getDisplayXp(entry);
                  return (
                    <div
                      key={entry.uid}
                      className={`flex items-center gap-2.5 sm:gap-3.5 px-3 sm:px-4 py-2.5 sm:py-3 transition-colors ${
                        isMe ? 'bg-emerald-tint/70' : 'hover:bg-surface/80'
                      }`}
                    >
                      <span className="w-8 sm:w-9 shrink-0 text-center text-xs sm:text-sm font-black text-ink tabular-nums">
                        #{rank}
                      </span>

                      <div className="shrink-0">
                        <FramedAvatar
                          uid={entry.uid}
                          displayName={entry.displayName}
                          avatarUrl={entry.avatarUrl}
                          frameId={entry.equippedFrame}
                          sizeClass="h-10 w-10 sm:h-11 sm:w-11"
                          textClass="text-xs"
                          showFrameBadge={false}
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[13px] sm:text-sm font-extrabold text-ink truncate">
                            {entry.displayName}
                            {isMe ? ' (আপনি)' : ''}
                          </p>
                          <TitleBadge titleId={entry.equippedTitle} compact />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-ink-muted">
                          {entry.username && (
                            <span className="font-semibold text-emerald-brand truncate">
                              @{entry.username}
                            </span>
                          )}
                          <span className="hidden sm:inline-flex items-center gap-0.5 tabular-nums">
                            <Flame className="h-3 w-3 text-amber-500" />
                            {toBanglaDigits(entry.streak)} দিন
                          </span>
                          <span className="hidden sm:inline-flex items-center gap-0.5 tabular-nums">
                            <Target className="h-3 w-3 text-emerald-brand" />
                            {toBanglaDigits(entry.accuracy)}%
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-3 shrink-0 border-l border-line pl-2.5 sm:pl-3">
                        <div className="text-right">
                          <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold text-ink tabular-nums">
                            <Star className="h-4 w-4 text-[#f5b920] fill-[#ffd24d] shrink-0" />
                            {toBanglaDigits(shownXp.toLocaleString('en-US'))} XP
                          </span>
                          <p className="text-[10px] text-ink-muted leading-none mt-0.5">
                            {scopeMeta.xpUnit}
                          </p>
                        </div>

                        {!isMe && onChallengePlayer ? (
                          <button
                            type="button"
                            onClick={() => onChallengePlayer(entry)}
                            title={`${entry.displayName}-কে চ্যালেঞ্জ করুন`}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-tint text-emerald-deep border border-ok-line hover:bg-emerald-deep hover:text-white transition-colors cursor-pointer"
                          >
                            <TrendingUp className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-tint text-emerald-deep">
                            <TrendingUp className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      ) : (
        /* REGULAR USER PERSONAL VIEW: Centered User Rank Ladder (Privacy Protected) */
        <section className="space-y-4">
          {/* Quick XP Target Presets & Rank Goal Calculator */}
          <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep">
                  <Target className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-ink">
                    লক্ষ্য পূরণের XP হিসাব
                  </h3>
                  <p className="text-[11px] text-ink-muted">
                    কাঙ্ক্ষিত পজিশনে উঠতে আর কত XP প্রয়োজন তা দেখুন
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-tint border border-ok-line px-2.5 py-1 text-[10.5px] font-bold text-emerald-deep">
                <ShieldCheck className="h-3.5 w-3.5" />
                ব্যক্তিগত র‍্যাংক ভিউ
              </span>
            </div>

            {ladderData.targetPresets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {ladderData.targetPresets.map((preset) => {
                  const selected = clampedTargetRank === preset.rank;
                  return (
                    <button
                      key={preset.rank}
                      type="button"
                      onClick={() => setTargetRankInput(preset.rank)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition-all cursor-pointer tabular-nums ${
                        selected
                          ? 'bg-emerald-deep text-white border-emerald-deep shadow-xs'
                          : 'bg-canvas/80 text-ink border-line hover:border-emerald-brand'
                      }`}
                    >
                      <span>{preset.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                          selected
                            ? 'bg-white/20 text-[#ffd451]'
                            : 'bg-emerald-tint text-emerald-deep'
                        }`}
                      >
                        +{toBanglaDigits(preset.neededXp.toLocaleString('en-US'))} XP
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Specific Rank Checker Strip */}
            {(myRank === null || myRank > 1) && selectedTargetSummary && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-canvas/70 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-ink-muted">পজিশন পছন্দ:</span>
                  <div className="inline-flex items-center rounded-full border border-line bg-surface px-1 py-0.5">
                    <button
                      type="button"
                      aria-label="উপরের র‍্যাংক"
                      onClick={() => setTargetRankInput(Math.max(1, clampedTargetRank - 1))}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-ink hover:bg-emerald-tint cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-2 font-black text-emerald-deep tabular-nums">
                      #{toBanglaDigits(selectedTargetSummary.rank)}
                    </span>
                    <button
                      type="button"
                      aria-label="নিচের র‍্যাংক"
                      onClick={() =>
                        setTargetRankInput(
                          Math.min(
                            Math.max(1, myRank ? myRank - 1 : activeEntries.length),
                            clampedTargetRank + 1,
                          ),
                        )
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-full text-ink hover:bg-emerald-tint cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="font-bold text-ink tabular-nums">
                  #{toBanglaDigits(selectedTargetSummary.rank)} অবস্থানে যেতে{' '}
                  <span className="text-emerald-deep font-black">
                    আরও +{toBanglaDigits(selectedTargetSummary.neededXp.toLocaleString('en-US'))} XP
                  </span>{' '}
                  দরকার{' '}
                  <span className="text-ink-muted font-semibold">
                    (লক্ষ্য: {toBanglaDigits(selectedTargetSummary.targetXp.toLocaleString('en-US'))} XP)
                  </span>
                </p>
              </div>
            )}
          </div>

          {/* Centered Rank Ladder Container */}
          <div className="relative overflow-hidden rounded-3xl border border-ok-line/60 bg-gradient-to-b from-[#eafaf1] via-[#f7fcf9] to-[#e6f7ee] dark:from-[#0f2920] dark:via-[#122f25] dark:to-[#0c211a] p-4 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-emerald-deep dark:text-ink">
                <Sparkles className="h-4 w-4 text-brass" />
                আপনার র‍্যাংকিং অবস্থান
              </h3>
              <span className="text-[11px] font-semibold text-ink-muted">
                অন্যান্যদের গোপনীয়তা সংরক্ষিত
              </span>
            </div>

            {/* TOP SECTION: Ranks Above User (Anonymous Slots) */}
            {myRank === 1 ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#f1ca63] bg-gradient-to-r from-[#fff9e2] via-[#fffdf4] to-[#fff9e2] dark:from-[#2b2413] dark:to-[#241e10] px-4 py-2.5 text-xs font-extrabold text-[#8f5e0c] dark:text-[#ffd95a]">
                <Crown className="h-4 w-4 text-[#e8a817] fill-[#ffd55a]" />
                <span>অভিনন্দন! আপনি বর্তমানে এই তালিকার #১ শীর্ষে আছেন</span>
              </div>
            ) : (
              <div className="space-y-2">
                {ladderData.aboveRows.map((row, idx) => (
                  <React.Fragment key={`above-${row.rank}`}>
                    {idx === 1 && ladderData.skippedAboveCount > 0 && (
                      <div className="flex items-center justify-center gap-2 py-0.5 text-[11px] font-bold text-ink-muted tabular-nums">
                        <span className="h-px flex-1 bg-line/80" />
                        <span>• • আরও {toBanglaDigits(ladderData.skippedAboveCount)}টি ধাপ • •</span>
                        <span className="h-px flex-1 bg-line/80" />
                      </div>
                    )}
                    <div
                      className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors ${
                        row.isTopSpotlight
                          ? 'border-[#f1ca63] bg-[#fffdf5]/95 dark:bg-[#241e10]/80'
                          : 'border-line bg-surface/90'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black tabular-nums ${
                            row.rank === 1
                              ? 'bg-[#fff2c2] text-[#8f5e0c] border border-[#f1ca63]'
                              : 'bg-canvas text-ink border border-line'
                          }`}
                        >
                          #{toBanglaDigits(row.rank)}
                        </span>
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-canvas border border-line text-ink-muted">
                          {row.rank === 1 ? (
                            <Crown className="h-4 w-4 text-[#e8a817]" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 text-ink-soft" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-[13px] font-extrabold text-ink truncate">
                            {row.rank === 1
                              ? 'শীর্ষ অবস্থান (#১)'
                              : `প্রতিযোগী #${toBanglaDigits(row.rank)}`}
                          </p>
                          <p className="text-[11px] font-semibold text-ink-muted tabular-nums">
                            স্কোর: {toBanglaDigits(row.xp.toLocaleString('en-US'))} {scopeMeta.xpUnit}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="inline-flex items-center gap-1 rounded-full bg-warn-bg border border-warn-line px-2.5 py-1 text-[11px] font-extrabold text-brass tabular-nums">
                          <ArrowUp className="h-3 w-3" />
                          আরও +{toBanglaDigits(Math.max(1, row.gap).toLocaleString('en-US'))} XP
                        </span>
                      </div>
                    </div>
                  </React.Fragment>
                ))}
              </div>
            )}

            {/* CENTER SPOTLIGHT CARD: Always Centered User's Own Position & Photo */}
            <div className="relative rounded-3xl border-2 border-emerald-brand bg-gradient-to-r from-[#ffffff] via-[#f1fbf5] to-[#ffffff] dark:from-[#102e23] dark:via-[#153c2e] dark:to-[#102e23] p-4 sm:p-5 shadow-[0_12px_28px_-10px_rgba(6,78,59,0.38)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="relative shrink-0">
                    <FramedAvatar
                      uid={selfProfile.uid}
                      displayName={selfProfile.displayName}
                      avatarUrl={selfProfile.avatarUrl}
                      frameId={selfProfile.equippedFrame}
                      sizeClass="h-14 w-14 sm:h-16 sm:w-16"
                      textClass="text-lg"
                      badgeSizeClass="h-5 w-5 text-[10px]"
                    />
                    <span className="absolute -bottom-1 -right-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-emerald-deep px-1.5 text-[10px] font-black text-white ring-2 ring-surface tabular-nums">
                      {myRank ? `#${toBanglaDigits(myRank)}` : '—'}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-emerald-deep px-2 py-0.5 text-[9.5px] font-extrabold text-[#ffd451]">
                        আপনার অবস্থান
                      </span>
                      <TitleBadge titleId={selfProfile.equippedTitle} compact />
                    </div>
                    <p className="text-base sm:text-lg font-black text-ink truncate leading-tight">
                      {selfProfile.displayName}
                    </p>
                    <p className="text-xs font-semibold text-emerald-brand truncate">
                      {selfProfile.username
                        ? `@${selfProfile.username}`
                        : isSignedIn
                          ? scopeMeta.rankLabel
                          : 'লগইন করে আপনার অবস্থান সেভ করুন'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 ml-auto shrink-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-deep px-3.5 py-1.5 text-sm font-black text-white shadow tabular-nums">
                    <Star className="h-4 w-4 text-[#ffd95a] fill-[#ffd95a]" />
                    {toBanglaDigits(myXp.toLocaleString('en-US'))} XP
                  </span>
                  <p className="text-[11px] font-bold text-ink-muted tabular-nums">
                    {myRank
                      ? entryAbove
                        ? `#${toBanglaDigits(myRank - 1)}-এ যেতে আর ${toBanglaDigits(
                            Math.max(1, gapToAbove).toLocaleString('en-US'),
                          )} XP`
                        : 'আপনি এখন #১ অবস্থানে!'
                      : isSignedIn
                        ? 'তালিকায় ঢুকতে অনুশীলন শুরু করুন'
                        : 'র‍্যাংকিংয়ে যুক্ত হতে লগইন করুন'}
                  </p>
                </div>
              </div>

              {!isSignedIn && (
                <div className="mt-3 pt-3 border-t border-line flex justify-end">
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="btn-primary h-9 rounded-full px-4 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    লগইন করে অংশ নিন
                  </button>
                </div>
              )}
            </div>

            {/* BOTTOM SECTION: Ranks Below User (Anonymous Slots) */}
            {ladderData.belowRows.length > 0 ? (
              <div className="space-y-2">
                {ladderData.belowRows.map((row) => (
                  <div
                    key={`below-${row.rank}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface/85 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-canvas border border-line text-xs font-black text-ink-muted tabular-nums">
                        #{toBanglaDigits(row.rank)}
                      </span>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-canvas border border-line text-ink-soft">
                        <User className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-[13px] font-bold text-ink truncate">
                          প্রতিযোগী #{toBanglaDigits(row.rank)}
                        </p>
                        <p className="text-[11px] font-semibold text-ink-muted tabular-nums">
                          স্কোর: {toBanglaDigits(row.xp.toLocaleString('en-US'))} {scopeMeta.xpUnit}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-tint border border-ok-line px-2.5 py-1 text-[11px] font-bold text-emerald-deep shrink-0 tabular-nums">
                      আপনি +{toBanglaDigits(row.lead.toLocaleString('en-US'))} XP এগিয়ে
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-line bg-surface/70 px-4 py-3 text-center text-[11.5px] font-semibold text-ink-muted">
                {myRank
                  ? 'আপনার নিচে বর্তমানে আর কোনো র‍্যাংকিং ধাপ নেই।'
                  : 'যত বেশি সঠিক উত্তর দেবেন, আপনার র‍্যাংকিং ধাপ তত উপরে উঠবে!'}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Sticky Your Current Position Highlight Bar */}
      {activeEntries.length > 0 && (
        <section className="sticky bottom-[70px] md:bottom-4 z-20 rounded-2xl border border-ok-line bg-[#e4f7ec]/95 dark:bg-[#123328]/95 backdrop-blur-md px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-3 shadow-[0_8px_24px_-6px_rgba(6,78,59,0.28)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warn-bg border border-warn-line text-brass">
              <Trophy className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] sm:text-sm font-extrabold text-emerald-deep dark:text-ink truncate">
                আপনার অবস্থান · {scopeMeta.rankLabel}
              </p>
              <p className="text-[11px] text-ink-muted truncate tabular-nums">
                {myRank
                  ? `${toBanglaDigits(myXp.toLocaleString('en-US'))} ${scopeMeta.xpUnit}${
                      entryAbove
                        ? ` · উপরের ধাপে যেতে আর ${toBanglaDigits(Math.max(1, gapToAbove))} XP`
                        : ' · আপনি এখন শীর্ষে!'
                    }`
                  : isSignedIn
                    ? 'প্রথম একটি অনুশীলন শেষ করলেই আপনার অবস্থান যুক্ত হবে।'
                    : 'র‍্যাংকিংয়ে নাম তুলতে লগইন করুন।'}
              </p>
            </div>
          </div>

          {myRank ? (
            <span className="inline-flex h-9 sm:h-10 shrink-0 items-center gap-1 rounded-full bg-emerald-deep px-3.5 sm:px-4 text-sm font-black text-white tabular-nums shadow">
              #{toBanglaDigits(myRank)}
              <ChevronUp className="h-4 w-4 text-[#ffd451]" />
            </span>
          ) : !isSignedIn ? (
            <button
              type="button"
              onClick={onOpenLogin}
              className="btn-primary h-9 rounded-full px-4 text-xs shrink-0"
            >
              লগইন
            </button>
          ) : (
            <span className="inline-flex h-9 shrink-0 items-center rounded-full bg-surface px-3 text-xs font-bold text-ink-muted border border-line">
              তালিকাভুক্ত নয়
            </span>
          )}
        </section>
      )}

      {/* ADMIN-ONLY: Facebook Visual Screenshot Preview & Download Modal */}
      {isAdmin && posterPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="লিডারবোর্ড ফেসবুক শেয়ার ইমেজ প্রিভিউ"
        >
          <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep">
                  <ImageIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-ink truncate">
                    FB পোস্টের জন্য লিডারবোর্ড ইমেজ
                  </h3>
                  <p className="text-[11px] text-ink-muted truncate">
                    {posterPreview.scopeTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setPosterPreview(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-canvas text-ink hover:bg-emerald-tint cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-canvas/80 p-3 sm:p-4 flex justify-center">
              <img
                src={posterPreview.url}
                alt="লিডারবোর্ড শেয়ার কার্ড"
                className="w-full max-w-md rounded-2xl border border-line shadow-lg object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-4 py-3">
              <button
                type="button"
                onClick={() => setPosterPreview(null)}
                className="rounded-full border border-line bg-canvas px-4 py-2 text-xs font-bold text-ink hover:bg-surface cursor-pointer"
              >
                বন্ধ করুন
              </button>
              <button
                type="button"
                onClick={() => void handleSharePosterNative()}
                className="inline-flex items-center gap-1.5 rounded-full border border-ok-line bg-emerald-tint px-4 py-2 text-xs font-extrabold text-emerald-deep hover:brightness-95 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                শেয়ার করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerFileDownload(posterPreview.url, posterPreview.filename);
                  onToast?.('PNG ইমেজ ডাউনলোড হয়েছে!');
                }}
                className="btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                PNG ডাউনলোড করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
