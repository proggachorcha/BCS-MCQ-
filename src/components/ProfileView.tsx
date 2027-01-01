import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  Award,
  BookOpenCheck,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Gamepad2,
  Gift,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MailWarning,
  MessageSquare,
  Printer,
  RefreshCw,
  Share2,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Star,
  Target,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { HistoryEntry } from '../types';
import { GoogleIcon } from './GoogleIcon';
import { MembershipCertificateModal } from './MembershipCertificateModal';
import { StudyInsightsSection, type StudyInsightsSummary } from './StudyInsightsSection';
import { MilestonePosterModal } from './MilestonePosterModal';
import { SocialShareModal, type SocialSharePayload } from './SocialShareModal';
import { StreakFreezeBadgesCard } from './StreakFreezeBadgesCard';
import { FramedAvatar, TitleBadge } from './FramedAvatar';
import { XpShopModal } from './XpShopModal';
import type { ArenaMode } from './StudyArenaModal';
import { compressProfilePhoto, isSafeAvatarUrl } from '../lib/avatarPresets';
import { useBackHandler } from '../lib/backNavigation';
import { getDefaultRewardsState, getShopFrameMeta, type UserRewardsState } from '../lib/xpShop';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  formatDurationCompact,
  getInitials,
  normalizeUsername,
  sanitizePublicDisplayName,
  validateUsername,
  type AchievementItem,
  type UserStats,
} from '../lib/gamification';
import { OWNER_ADMIN_EMAIL } from '../lib/firebase';
import {
  buildReferralShareUrl,
  CLAIMANT_REWARD_XP,
  REFERRER_REWARD_XP,
  type ReferralSummary,
} from '../lib/referralApi';

interface ProfileViewProps {
  user: User | null;
  username?: string;
  stats: UserStats;
  userRank: number | null;
  avatarFailed: boolean;
  autoOpenPasswordForm?: boolean;
  onConsumeAutoOpenPasswordForm?: () => void;
  onAvatarError: () => void;
  onOpenLogin: () => void;
  onSignOut: () => void;
  onUpdateDisplayName: (newName: string) => Promise<void>;
  onClaimUsername: (rawUsername: string) => Promise<void>;
  onCheckUsernameAvailability: (rawUsername: string) => Promise<{
    clean: string;
    validError: string | null;
    available: boolean;
    ownedByMe: boolean;
  }>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onChangePasswordWithGoogle: (newPassword: string) => Promise<void>;
  onChangePasswordWithCurrent: (currentPassword: string, newPassword: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onGoLeaderboard: () => void;
  onGoExam: () => void;
  onGoHistory?: () => void;
  onOpenMistakeNotebook?: () => void;
  mistakeCount?: number;
  dueMistakeCount?: number;
  onOpenFeedback: () => void;
  onOpenSyllabus?: () => void;
  syllabusCoverage?: { completed: number; total: number; pct: number };
  history?: HistoryEntry[];
  onOpenRevisionBooklet?: () => void;
  bookmarkCount?: number;
  onOpenArena?: (mode?: ArenaMode) => void;
  onStartSubjectPractice?: (subject: string) => void;
  avatarUrl?: string;
  onUpdateAvatarUrl?: (nextAvatarUrl: string) => Promise<void>;
  rewardsState?: UserRewardsState;
  onUpdateRewardsState?: (next: UserRewardsState) => Promise<void>;
  referralSummary?: ReferralSummary | null;
  referralLoading?: boolean;
  pendingReferralCode?: string;
  onClaimReferralCode?: (code: string) => Promise<void>;
  isAdmin?: boolean;
  onGoAdmin?: () => void;
  onToast?: (msg: string) => void;
}

const ACHIEVEMENT_ICONS: Record<AchievementItem['icon'], typeof Trophy> = {
  flag: Flag,
  flame: Flame,
  target: Target,
  award: Award,
  trophy: Trophy,
  zap: Zap,
  star: Star,
  shield: Shield,
};

/**
 * Duolingo-inspired learner profile featuring level progress, streak flame,
 * 7-day activity calendar, subject mastery, achievements, and account security.
 */
export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  username,
  stats,
  userRank,
  avatarFailed,
  autoOpenPasswordForm,
  onConsumeAutoOpenPasswordForm,
  onAvatarError,
  onOpenLogin,
  onSignOut,
  onUpdateDisplayName,
  onClaimUsername,
  onCheckUsernameAvailability,
  onSendPasswordReset,
  onChangePasswordWithGoogle,
  onChangePasswordWithCurrent,
  onResendVerification,
  onRefreshVerification,
  onGoLeaderboard,
  onGoExam,
  onGoHistory,
  onOpenMistakeNotebook,
  mistakeCount = 0,
  dueMistakeCount = 0,
  onOpenFeedback,
  onOpenSyllabus,
  syllabusCoverage,
  history = [],
  onOpenRevisionBooklet,
  bookmarkCount = 0,
  onOpenArena,
  onStartSubjectPractice,
  avatarUrl,
  onUpdateAvatarUrl,
  rewardsState,
  onUpdateRewardsState,
  referralSummary,
  referralLoading = false,
  pendingReferralCode = '',
  onClaimReferralCode,
  isAdmin = false,
  onGoAdmin,
  onToast,
}) => {
  const effectiveRewards = rewardsState || getDefaultRewardsState();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [editingUsername, setEditingUsername] = useState(false);
  const [draftUsername, setDraftUsername] = useState('');
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [savingUsername, setSavingUsername] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [secNotice, setSecNotice] = useState('');
  const [secError, setSecError] = useState('');
  const [pwFormOpen, setPwFormOpen] = useState(false);
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [posterSummary, setPosterSummary] = useState<StudyInsightsSummary | null>(null);
  const [milestoneShare, setMilestoneShare] = useState<SocialSharePayload | null>(null);
  const [refCodeInput, setRefCodeInput] = useState(() => pendingReferralCode || '');
  const [refClaimBusy, setRefClaimBusy] = useState(false);
  const [refCopied, setRefCopied] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (pendingReferralCode && !refCodeInput) {
      setRefCodeInput(pendingReferralCode);
    }
  }, [pendingReferralCode, refCodeInput]);
  const [showAllSubjects, setShowAllSubjects] = useState(false);
  const [profileTab, setProfileTab] = useState<'performance' | 'rewards' | 'account'>(
    'performance',
  );
  const securitySectionRef = useRef<HTMLElement | null>(null);

  useBackHandler(shopOpen, () => setShopOpen(false), 'profile-xp-shop');
  useBackHandler(certOpen, () => setCertOpen(false), 'profile-cert');

  const hasGoogle = Boolean(user?.providerData.some((p) => p.providerId === 'google.com'));
  const hasPassword = Boolean(user?.providerData.some((p) => p.providerId === 'password'));

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResetCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resetCooldown]);

  useEffect(() => {
    if (autoOpenPasswordForm && user) {
      setProfileTab('account');
      setPwFormOpen(true);
      setSecError('');
      onConsumeAutoOpenPasswordForm?.();
      window.setTimeout(() => {
        securitySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  }, [autoOpenPasswordForm, user, onConsumeAutoOpenPasswordForm]);

  useEffect(() => {
    if (!editingUsername) return;
    const clean = normalizeUsername(draftUsername);
    if (!clean) {
      setUsernameStatus(null);
      setCheckingUsername(false);
      return;
    }
    const validErr = validateUsername(clean);
    if (validErr) {
      setUsernameStatus({ ok: false, text: validErr });
      setCheckingUsername(false);
      return;
    }
    if (username && clean === username) {
      setUsernameStatus({ ok: true, text: 'এটিই আপনার বর্তমান ইউজারনেম।' });
      setCheckingUsername(false);
      return;
    }
    let cancelled = false;
    setCheckingUsername(true);
    const timer = window.setTimeout(() => {
      void onCheckUsernameAvailability(clean).then((res) => {
        if (cancelled) return;
        setCheckingUsername(false);
        if (res.validError) {
          setUsernameStatus({ ok: false, text: res.validError });
        } else if (res.available) {
          setUsernameStatus({ ok: true, text: `@${res.clean} ব্যবহার করা যাবে ✓` });
        } else {
          setUsernameStatus({
            ok: false,
            text: `@${res.clean} আগেই নেওয়া হয়ে গেছে। অন্য একটি লিখুন।`,
          });
        }
      });
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [editingUsername, draftUsername, username, onCheckUsernameAvailability]);

  const displayName = user
    ? sanitizePublicDisplayName(user.displayName || user.email?.split('@')[0], 'শিক্ষার্থী')
    : 'অতিথি শিক্ষার্থী';
  const initials = getInitials(displayName);
  const unlockedCount = stats.achievements.filter((a) => a.unlocked).length;

  const startEditName = () => {
    setDraftName(displayName);
    setEditingName(true);
  };

  const saveName = async () => {
    const clean = draftName.trim();
    if (clean.length < 2) return;
    setSavingName(true);
    try {
      await onUpdateDisplayName(clean);
      setEditingName(false);
    } finally {
      setSavingName(false);
    }
  };

  const startEditUsername = () => {
    setDraftUsername(username || '');
    setUsernameStatus(null);
    setEditingUsername(true);
  };

  const saveUsername = async () => {
    const clean = normalizeUsername(draftUsername);
    const err = validateUsername(clean);
    if (err) {
      setUsernameStatus({ ok: false, text: err });
      return;
    }
    setSavingUsername(true);
    setUsernameStatus(null);
    try {
      await onClaimUsername(clean);
      setEditingUsername(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'ইউজারনেম সেভ করা যায়নি।';
      setUsernameStatus({ ok: false, text: msg });
    } finally {
      setSavingUsername(false);
    }
  };

  const handleResetPassword = async () => {
    if (!user?.email || resetCooldown > 0) return;
    setResetBusy(true);
    setSecNotice('');
    setSecError('');
    try {
      await onSendPasswordReset(user.email);
      setResetCooldown(60);
      setSecNotice(
        `রিসেট লিংক পাঠানো হয়েছে (${user.email})। একাধিক মেইল থাকলে অবশ্যই সর্বশেষ (সবার নিচের) ইমেইলের লিংকটি ওপেন করুন—অথবা নিচের "পাসওয়ার্ড সেট / পরিবর্তন" ফর্ম দিয়ে ইমেইল লিংক ছাড়াই সরাসরি পরিবর্তন করুন।`,
      );
    } finally {
      setResetBusy(false);
    }
  };

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecError('');
    setSecNotice('');
    if (!hasGoogle && !curPass) {
      setSecError('বর্তমান পাসওয়ার্ড লিখুন।');
      return;
    }
    if (newPass.length < 8) {
      setSecError('নতুন পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (newPass !== confirmPass) {
      setSecError('দুটি নতুন পাসওয়ার্ড একরকম হয়নি।');
      return;
    }
    setPwBusy(true);
    try {
      if (hasGoogle) {
        await onChangePasswordWithGoogle(newPass);
      } else {
        await onChangePasswordWithCurrent(curPass, newPass);
      }
      setCurPass('');
      setNewPass('');
      setConfirmPass('');
      setPwFormOpen(false);
      setSecNotice('পাসওয়ার্ড সফলভাবে আপডেট হয়েছে!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg) setSecError(msg);
    } finally {
      setPwBusy(false);
    }
  };

  const handleResendVerify = async () => {
    setVerifyBusy(true);
    try {
      await onResendVerification();
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRefreshVerify = async () => {
    setVerifyBusy(true);
    try {
      await onRefreshVerification();
    } finally {
      setVerifyBusy(false);
    }
  };

  return (
    <>
      <div className={`animate-soft-enter space-y-5 max-w-4xl ${certOpen ? 'no-print' : ''}`}>
      {/* Hero Profile Banner */}
      <section className="hero-surface rounded-3xl p-6 sm:p-7 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          {/* Avatar with Profile Pic Upload */}
          <div className="relative shrink-0 self-start">
            {(() => {
              const effectiveAvatar = isSafeAvatarUrl(avatarUrl)
                ? avatarUrl
                : user?.photoURL && !avatarFailed
                  ? user.photoURL
                  : '';
              return (
                <FramedAvatar
                  uid={user?.uid}
                  displayName={displayName}
                  avatarUrl={effectiveAvatar}
                  frameId={effectiveRewards.equippedFrame}
                  sizeClass="h-20 w-20"
                  textClass="text-2xl"
                  badgeSizeClass="h-6 w-6 text-[11px]"
                  showFrameBadge
                />
              );
            })()}
            <span className="absolute -bottom-1 -right-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-emerald-deep border border-[#f0d07a]/80 px-1.5 text-[10.5px] font-bold text-[#f0d07a] tabular-nums shadow">
              L{stats.level}
            </span>

            {user && onUpdateAvatarUrl && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setAvatarBusy(true);
                    compressProfilePhoto(file)
                      .then((dataUrl) => onUpdateAvatarUrl(dataUrl))
                      .then(() => onToast?.('প্রোফাইল ছবি আপডেট হয়েছে!'))
                      .catch((err) =>
                        onToast?.(
                          err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।',
                        ),
                      )
                      .finally(() => setAvatarBusy(false));
                  }}
                />
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => fileInputRef.current?.click()}
                  title="প্রোফাইল ছবি পরিবর্তন করুন"
                  aria-label="প্রোফাইল ছবি পরিবর্তন করুন"
                  className="absolute -bottom-1 -left-1 flex h-7 w-7 items-center justify-center rounded-full border border-[#f0d07a]/80 bg-surface text-emerald-deep shadow hover:bg-brass hover:text-[#11221c] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {avatarBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                </button>
                {isSafeAvatarUrl(avatarUrl) && (
                  <button
                    type="button"
                    disabled={avatarBusy}
                    onClick={() => {
                      setAvatarBusy(true);
                      onUpdateAvatarUrl('')
                        .then(() => onToast?.('কাস্টম প্রোফাইল ছবি মুছে ফেলা হয়েছে।'))
                        .catch(() => onToast?.('ছবি মোছা যায়নি।'))
                        .finally(() => setAvatarBusy(false));
                    }}
                    title="ছবি সরান"
                    aria-label="ছবি সরান"
                    className="absolute -top-1 -left-1 flex h-6 w-6 items-center justify-center rounded-full border border-white/40 bg-bad text-white shadow hover:brightness-110 disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </>
            )}
          </div>

          {/* Identity & Level XP Bar */}
          <div className="flex-1 min-w-0 space-y-2.5">
            {editingName ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void saveName();
                    if (e.key === 'Escape') setEditingName(false);
                  }}
                  autoFocus
                  maxLength={60}
                  className="rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 text-base font-bold text-white placeholder-white/60 focus:border-[#f0d07a] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingName || draftName.trim().length < 2}
                  onClick={() => void saveName()}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-brass px-3 text-xs font-bold text-[#11221c] hover:brightness-105 disabled:opacity-60 cursor-pointer"
                >
                  {savingName ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  সেভ
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                  aria-label="বাতিল"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h2 className="text-xl sm:text-2xl font-bold text-white leading-tight truncate">
                  {displayName}
                </h2>
                <TitleBadge titleId={effectiveRewards.equippedTitle} />
                {user && (
                  <button
                    type="button"
                    onClick={startEditName}
                    title="নাম বদলান"
                    aria-label="নাম বদলান"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/85 hover:bg-white/20 hover:text-white transition-colors cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Compact @username editor (only expands helper text when editing) */}
            {user && editingUsername && (
              <div className="space-y-1.5 max-w-md pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <AtSign className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#f0d07a]" />
                    <input
                      type="text"
                      value={draftUsername}
                      onChange={(e) => setDraftUsername(normalizeUsername(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void saveUsername();
                        if (e.key === 'Escape') setEditingUsername(false);
                      }}
                      autoFocus
                      maxLength={24}
                      placeholder="your_username (a-z, 0-9, _)"
                      className="w-full rounded-xl border border-white/25 bg-white/15 pl-8 pr-3 py-1.5 text-sm font-semibold text-white placeholder-white/55 focus:border-[#f0d07a] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={
                      savingUsername ||
                      checkingUsername ||
                      Boolean(validateUsername(draftUsername)) ||
                      (usernameStatus !== null && !usernameStatus.ok)
                    }
                    onClick={() => void saveUsername()}
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-brass px-3 text-xs font-bold text-[#11221c] hover:brightness-105 disabled:opacity-55 cursor-pointer"
                  >
                    {savingUsername ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    সেভ
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingUsername(false)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                    aria-label="বাতিল"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {checkingUsername ? (
                  <p className="text-[11px] text-white/80">যাচাই করা হচ্ছে…</p>
                ) : usernameStatus ? (
                  <p
                    className={`text-[11.5px] font-medium ${
                      usernameStatus.ok ? 'text-[#f0d07a]' : 'text-amber-200'
                    }`}
                  >
                    {usernameStatus.text}
                  </p>
                ) : (
                  <p className="text-[11px] text-white/70">
                    লিডারবোর্ডে ইমেইলের বদলে @{draftUsername || 'username'} দেখানো হবে।
                  </p>
                )}
              </div>
            )}

            {/* Single compact metadata line */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/80">
              <span>{stats.levelTitle}</span>
              {user && !editingUsername && (
                <>
                  <span aria-hidden="true">·</span>
                  {username ? (
                    <button
                      type="button"
                      onClick={startEditUsername}
                      title="ইউজারনেম পরিবর্তন করুন"
                      className="inline-flex items-center gap-1 font-semibold text-[#f0d07a] hover:underline cursor-pointer"
                    >
                      <span>@{username}</span>
                      <Edit3 className="h-3 w-3 opacity-80" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startEditUsername}
                      className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-medium text-[#f0d07a] hover:bg-white/20 transition-colors cursor-pointer"
                    >
                      <AtSign className="h-3 w-3" />
                      ইউজারনেম যোগ
                    </button>
                  )}
                </>
              )}
              {user?.email ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className="inline-flex items-center gap-1 text-white/70 truncate max-w-[230px]"
                    title="ইমেইল শুধু আপনি দেখছেন"
                  >
                    <Lock className="h-3 w-3 shrink-0 opacity-75" />
                    <span className="truncate">{user.email}</span>
                  </span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">·</span>
                  <span>লোকাল প্রগ্রেস</span>
                </>
              )}
            </div>

            {/* XP Progress Ring + Bar */}
            <div className="flex items-center gap-3 pt-1 max-w-md">
              {(() => {
                const pct = Math.min(100, Math.max(0, stats.levelProgress));
                const r = 15;
                const circ = 2 * Math.PI * r;
                const offset = circ - (pct / 100) * circ;
                return (
                  <div
                    className="relative flex h-10 w-10 shrink-0 items-center justify-center"
                    title={`লেভেল ${stats.level} (${pct}%)`}
                  >
                    <svg viewBox="0 0 38 38" className="h-full w-full -rotate-90" aria-hidden="true">
                      <circle
                        cx="19"
                        cy="19"
                        r={r}
                        fill="none"
                        stroke="rgba(255,255,255,0.18)"
                        strokeWidth="3.2"
                      />
                      <circle
                        cx="19"
                        cy="19"
                        r={r}
                        fill="none"
                        stroke="#f5d27b"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeDasharray={circ}
                        strokeDashoffset={offset}
                      />
                    </svg>
                    <span className="absolute text-[10px] font-extrabold text-[#f7dc8e] tabular-nums">
                      {toBanglaDigits(pct)}%
                    </span>
                  </div>
                );
              })()}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between text-[11.5px] font-semibold text-white/85 tabular-nums">
                  <span>লেভেল {toBanglaDigits(stats.level)} · {toBanglaDigits(stats.xp)} XP</span>
                  <span>পরবর্তী: {toBanglaDigits(stats.nextLevelXp)} XP</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#e3b857] to-[#f7dc8e] transition-all duration-500"
                    style={{ width: `${stats.levelProgress}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Primary Action */}
          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:self-center">
            {isAdmin && onGoAdmin && (
              <button
                type="button"
                onClick={onGoAdmin}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#f0d07a]/60 bg-[#f0d07a] px-4 text-xs sm:text-[13px] font-extrabold text-[#11221c] shadow-sm hover:brightness-95 transition-all cursor-pointer"
              >
                <Shield className="h-4 w-4" />
                Admin প্যানেল
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={onGoLeaderboard}
                className="btn-brass h-10 px-4 text-xs sm:text-[13px]"
              >
                <Trophy className="h-4 w-4" />
                র‍্যাংকিং দেখুন
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="btn-brass h-10 px-4 text-xs sm:text-[13px]"
              >
                <LogIn className="h-4 w-4" />
                লগইন / একাউন্ট খুলুন
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Email Verification Warning (only shown when Owner Admin email needs verification for Admin Panel) */}
      {user &&
        !user.emailVerified &&
        (user.email || '').trim().toLowerCase() === OWNER_ADMIN_EMAIL && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn-line bg-warn-bg px-5 py-4 text-warn">
            <div className="flex items-start gap-3 min-w-0">
              <MailWarning className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold text-sm">Admin প্যানেল অ্যাক্সেসের জন্য ইমেইল ভেরিফাই বাকি</p>
                <p className="mt-0.5">
                  Admin প্যানেল খুলতে আপনার ইমেইলে পাঠানো ভেরিফিকেশন লিংকে ক্লিক করুন অথবা Google দিয়ে লগইন করুন।
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleResendVerify()}
                className="btn-secondary h-9 px-3 text-xs"
              >
                আবার লিংক পাঠান
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleRefreshVerify()}
                className="btn-primary h-9 px-3 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${verifyBusy ? 'animate-spin' : ''}`} />
                ভেরিফাই হয়েছে
              </button>
            </div>
          </section>
        )}

      {/* Cross-Device App Password Setup Prompt for Google-only users */}
      {user && hasGoogle && !hasPassword && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ok-line bg-emerald-tint/65 px-5 py-4 text-emerald-deep">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a]">
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-sm text-emerald-deep">
                অন্য ডিভাইসে নিরাপদ লগইনের জন্য App Password সেট করুন
              </p>
              <p className="mt-0.5 text-ink-muted">
                আপনি Google দিয়ে লগইন করেছেন। একবার একটি আলাদা <strong>App Password</strong> সেট করে নিলে অন্য ফোন বা কম্পিউটারে আপনার Gmail লগইন না করেই শুধু ইমেইল + App Password দিয়ে ঢুকতে পারবেন।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setProfileTab('account');
              setPwFormOpen(true);
              setSecError('');
              window.setTimeout(() => {
                securitySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 100);
            }}
            className="btn-primary h-9 px-3.5 text-xs shrink-0"
          >
            <KeyRound className="h-3.5 w-3.5" />
            App Password সেট করুন
          </button>
        </section>
      )}

      {/* 4 Key Stat Tiles */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-warn-line/80 bg-gradient-to-br from-warn-bg/55 to-surface p-4 space-y-1.5 shadow-xs dark:from-warn/10 dark:to-surface dark:border-warn/25">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">বর্তমান স্ট্রিক</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-warn-bg text-warn border border-warn-line">
              <Flame className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-ink tabular-nums leading-none">
            {stats.streak} <span className="text-sm font-semibold text-ink-muted">দিন</span>
          </p>
          <p className="text-[11.5px] text-ink-soft tabular-nums">
            সর্বোচ্চ: {stats.bestStreak} দিন
          </p>
        </div>

        <div className="rounded-2xl border border-brass-line/80 bg-gradient-to-br from-brass-tint/65 to-surface p-4 space-y-1.5 shadow-xs dark:from-brass/12 dark:to-surface dark:border-brass/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">মোট XP</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brass-tint text-brass border border-brass-line">
              <Zap className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-ink tabular-nums leading-none">
            {stats.xp}
          </p>
          <p className="text-[11.5px] text-ink-soft tabular-nums">
            {stats.sessionsCount}টি সেশন
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-brand/25 bg-gradient-to-br from-emerald-tint/60 to-surface p-4 space-y-1.5 shadow-xs dark:from-emerald-brand/12 dark:to-surface dark:border-emerald-brand/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">গড় নির্ভুলতা</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-tint text-emerald-brand border border-ok-line">
              <Target className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-emerald-deep dark:text-[#7de0b7] tabular-nums leading-none">
            {stats.accuracy}%
          </p>
          <p className="text-[11.5px] text-ink-soft tabular-nums">
            {stats.correctTotal}/{stats.attemptedTotal} সঠিক
          </p>
        </div>

        <button
          type="button"
          onClick={onGoLeaderboard}
          className="surface-card surface-card-interactive rounded-2xl p-4 space-y-1.5 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">র‍্যাংকিং</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep border border-ok-line">
              <Trophy className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-ink tabular-nums leading-none">
            {userRank ? `#${userRank}` : '—'}
          </p>
          <p className="text-[11.5px] text-ink-soft tabular-nums">
            মোট সময়: {formatDurationCompact(stats.totalTimeSecs)}
          </p>
        </button>
      </section>

      {/* Organized Profile 3-Tab Navigation */}
      <nav
        aria-label="প্রোফাইল বিভাগসমূহ"
        className="surface-card grid grid-cols-3 gap-1 rounded-2xl p-1"
      >
        {(
          [
            { id: 'performance', label: 'আমার স্কোর ও র‍্যাংক', icon: Target },
            { id: 'rewards', label: 'অর্জন ও XP শপ', icon: ShoppingBag },
            { id: 'account', label: 'অ্যাকাউন্ট ও নিরাপত্তা', icon: Shield },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = profileTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setProfileTab(t.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[52px] sm:min-h-[42px] flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 rounded-xl px-1.5 sm:px-3 py-1.5 sm:py-2 text-[10.5px] sm:text-xs font-bold leading-tight text-center transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-deep text-white shadow-xs'
                  : 'text-ink-muted hover:bg-canvas/70 hover:text-ink'
              }`}
            >
              <Icon className={`h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0 ${active ? 'text-[#f0d07a]' : ''}`} />
              <span className="truncate max-w-full">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: Performance, Insights & Syllabus */}
      {profileTab === 'performance' && (
        <>
          {/* Quick Shortcuts: Exam History, Mistake Notebook & Revision Booklet */}
          {(onGoHistory || onOpenMistakeNotebook || onOpenRevisionBooklet || onOpenArena) && (
        <section
          className={`grid grid-cols-1 gap-3 ${
            [onGoHistory, onOpenMistakeNotebook, onOpenRevisionBooklet, onOpenArena].filter(Boolean).length === 3
              ? 'sm:grid-cols-2 lg:grid-cols-3'
              : 'sm:grid-cols-2'
          }`}
        >
          {onGoHistory && (
            <button
              type="button"
              onClick={onGoHistory}
              className="surface-card surface-card-interactive animate-card-rise stagger-1 flex items-center justify-between gap-3 rounded-2xl px-4.5 py-3.5 text-left active:scale-[0.985] transition-transform cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep border border-emerald-brand/20">
                  <History className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink truncate">পরীক্ষার ইতিহাস</p>
                  <p className="text-xs text-ink-muted tabular-nums">{stats.sessionsCount}টি সম্পন্ন সেশন দেখুন</p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-brand shrink-0">দেখুন ›</span>
            </button>
          )}
          {onOpenMistakeNotebook && (
            <button
              type="button"
              onClick={onOpenMistakeNotebook}
              className="surface-card surface-card-interactive animate-card-rise stagger-2 flex items-center justify-between gap-3 rounded-2xl px-4.5 py-3.5 text-left active:scale-[0.985] transition-transform cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bad-bg text-bad border border-bad/20">
                  <BookOpenCheck className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink truncate">ভুল খাতা ও স্মার্ট রিভিশন</p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {dueMistakeCount > 0
                      ? `আজকের রিভিশন ${dueMistakeCount}টি · মোট ${mistakeCount}টি প্রশ্ন`
                      : `${mistakeCount}টি ভুল প্রশ্ন রিভিশন সূচিতে`}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-brand shrink-0">খুলুন ›</span>
            </button>
          )}
          {onOpenRevisionBooklet && (
            <button
              type="button"
              onClick={onOpenRevisionBooklet}
              className="surface-card surface-card-interactive flex items-center justify-between gap-3 rounded-2xl px-4.5 py-3.5 text-left active:scale-[0.985] transition-transform cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warn-bg text-warn border border-warn-line">
                  <Printer className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink truncate">পার্সোনাল রিভিশন বুকলেট</p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    বুকমার্ক {toBanglaDigits(bookmarkCount)} · ভুল {toBanglaDigits(mistakeCount)} · PDF প্রিন্ট
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-brand shrink-0">PDF ›</span>
            </button>
          )}
          {onOpenArena && (
            <button
              type="button"
              onClick={() => onOpenArena('spin')}
              className="surface-card surface-card-interactive flex items-center justify-between gap-3 rounded-2xl px-4.5 py-3.5 text-left active:scale-[0.985] transition-transform cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep border border-ok-line">
                  <Gamepad2 className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink truncate">মজার অনুশীলন ও মিনি-গেম</p>
                  <p className="text-xs text-ink-muted truncate">
                    স্পিন · স্প্রিন্ট · হ্যাংম্যান · মেমোরি · ডুয়েল · সোয়াইপ
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-brand shrink-0">খেলুন ›</span>
            </button>
          )}
        </section>
      )}

      {/* 7-Day Activity Strip + Subject Mastery */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Weekly Streak Calendar */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-ink">গত ৭ দিনের অনুশীলন</h3>
            </div>
            <Flame className="h-5 w-5 text-amber-500 shrink-0" />
          </div>

          <div className="grid grid-cols-7 gap-2 pt-1">
            {stats.last7Days.map((day) => {
              const active = day.count > 0;
              return (
                <div key={day.key} className="flex flex-col items-center gap-1.5">
                  <div
                    className={`flex h-11 w-full items-center justify-center rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                      active
                        ? 'border-ok-line bg-emerald-deep text-[#f0d07a] shadow-[0_3px_10px_-3px_rgba(6,78,59,0.4)]'
                        : day.isToday
                          ? 'border-emerald-brand border-dashed bg-emerald-tint/40 text-emerald-deep'
                          : 'border-line bg-canvas text-ink-soft'
                    }`}
                  >
                    {active ? day.count : '—'}
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      day.isToday ? 'text-emerald-deep dark:text-[#7de0b7]' : 'text-ink-muted'
                    }`}
                  >
                    {day.labelBn}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onGoExam}
            className="btn-secondary h-10 w-full text-xs"
          >
            আজকের অনুশীলন শুরু করুন
          </button>
        </section>

        {/* Subject Mastery */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-ink">বিষয়ভিত্তিক দক্ষতা</h3>
              <p className="text-xs text-ink-muted">
                অনুশীলনের সঠিকতার ভিত্তিতে বিষয়ভিত্তিক অবস্থান
              </p>
            </div>
            {stats.subjectMastery.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllSubjects((v) => !v)}
                className="text-xs font-semibold text-emerald-brand hover:underline cursor-pointer shrink-0"
              >
                {showAllSubjects ? 'সংক্ষিপ্ত' : `সব (${stats.subjectMastery.length})`}
              </button>
            )}
          </div>

          {stats.subjectMastery.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line-strong bg-canvas/50 p-6 text-center text-xs text-ink-muted">
              এখনও কোনো সেশন শেষ করেননি। প্রথম পরীক্ষা দিলে এখানে আপনার বিষয়ভিত্তিক দক্ষতা দেখা যাবে।
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(showAllSubjects
                ? stats.subjectMastery
                : stats.subjectMastery.slice(0, 4)
              ).map((item) => {
                const isHigh = item.accuracy >= 75;
                const isMid = item.accuracy >= 45 && item.accuracy < 75;
                const barClass = isHigh
                  ? 'bg-emerald-brand'
                  : isMid
                    ? 'bg-brass'
                    : 'bg-ink-soft/45';
                const pctClass = isHigh
                  ? 'text-emerald-deep dark:text-[#7de0b7]'
                  : isMid
                    ? 'text-warn'
                    : 'text-ink-muted';
                return (
                  <div
                    key={item.subject}
                    className="rounded-xl border border-line/80 bg-canvas/55 px-3.5 py-2.5 space-y-2"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[13px] font-semibold text-ink truncate">
                        {item.subject}
                      </span>
                      <span className={`text-[13px] font-bold tabular-nums shrink-0 ${pctClass}`}>
                        {item.accuracy}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/70">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barClass}`}
                        style={{ width: `${Math.max(4, item.accuracy)}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-ink-soft tabular-nums">
                      {item.correct}/{item.total} সঠিক
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* 90-day Study Heatmap, BCS Readiness Meter & Negative Mark Radar */}
      <StudyInsightsSection
        history={history}
        stats={stats}
        syllabusPct={syllabusCoverage?.pct || 0}
        userRank={userRank}
        onGoExam={onGoExam}
        onStartSubjectPractice={onStartSubjectPractice}
        onOpenMilestonePoster={(summary) => setPosterSummary(summary)}
      />

      {/* BCS Syllabus Coverage */}
      {onOpenSyllabus && (
        <section className="surface-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep">
                  <ClipboardCheck className="h-4 w-4" />
                </span>
                <h3 className="text-base font-bold text-ink truncate">সিলেবাস ট্র্যাকার</h3>
              </div>
              <span className="text-xs font-bold text-emerald-deep tabular-nums">
                {toBanglaDigits(syllabusCoverage?.pct || 0)}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className="h-full rounded-full bg-emerald-brand transition-transform duration-300 origin-left"
                style={{
                  transform: `scaleX(${(syllabusCoverage?.pct || 0) / 100})`,
                }}
              />
            </div>
            <p className="text-xs text-ink-muted tabular-nums">
              {toBanglaDigits(syllabusCoverage?.completed || 0)}/
              {toBanglaDigits(syllabusCoverage?.total || 25)} অধ্যায় সম্পন্ন
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSyllabus}
            className="btn-secondary h-9 w-full sm:w-auto px-4 text-xs shrink-0"
          >
            বিসিএস সিলেবাস চেকলিস্ট খুলুন
          </button>
        </section>
      )}
        </>
      )}

      {/* TAB 2: XP Rewards Shop, Streak Freeze, Achievements & Certificate */}
      {profileTab === 'rewards' && (
        <>
          {onUpdateRewardsState && (
            <section className="rounded-3xl border border-brass-line/85 bg-gradient-to-br from-brass-tint/70 via-surface to-surface px-5 py-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-xs dark:from-brass/14 dark:via-surface dark:to-surface dark:border-brass/30">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-deep text-[#f0d07a] shadow-sm">
                  <ShoppingBag className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15.5px] font-bold text-emerald-deep dark:text-ink">
                      XP রিওয়ার্ডস শপ
                    </h3>
                    <span className="rounded-lg bg-brass-tint border border-brass-line px-2 py-0.5 text-[11px] font-extrabold text-warn tabular-nums">
                      {toBanglaDigits(Math.max(0, stats.xp - effectiveRewards.spentXp).toLocaleString('en-US'))} XP বাকি
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted truncate mt-0.5">
                    প্রোফাইল ফ্রেম ও বিশেষ টাইটেল · সক্রিয়: {getShopFrameMeta(effectiveRewards.equippedFrame).name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShopOpen(true)}
                className="btn-brass h-10 rounded-xl px-5 text-xs shrink-0 self-start sm:self-center"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                শপ খুলুন
              </button>
            </section>
          )}

          {/* Invite & Earn Referral Card */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a]">
                  <Gift className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-extrabold text-ink">
                    বন্ধু ইনভাইট ও বোনাস XP
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-muted leading-snug">
                    প্রতি বন্ধুর প্রথম জয়েনে আপনি পাবেন{' '}
                    <strong className="text-emerald-deep dark:text-[#7de0b7] tabular-nums">
                      +{toBanglaDigits(REFERRER_REWARD_XP)} XP
                    </strong>{' '}
                    এবং আপনার বন্ধু পাবেন{' '}
                    <strong className="text-warn tabular-nums">
                      +{toBanglaDigits(CLAIMANT_REWARD_XP)} XP
                    </strong>
                  </p>
                </div>
              </div>
              {referralSummary && (
                <div className="flex items-center gap-2 shrink-0 text-xs font-bold tabular-nums">
                  <span className="rounded-xl border border-emerald-brand/30 bg-emerald-tint/60 px-2.5 py-1 text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#7de0b7]">
                    <Users className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />
                    {toBanglaDigits(referralSummary.invitedCount)} জন
                  </span>
                  <span className="rounded-xl border border-brass-line bg-brass-tint/70 px-2.5 py-1 text-warn">
                    +{toBanglaDigits(referralSummary.totalBonusXp)} XP
                  </span>
                </div>
              )}
            </div>

            {user ? (
              referralLoading && !referralSummary ? (
                <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas/60 px-4 py-3 text-xs text-ink-muted">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-brand" />
                  <span>আপনার ইনভাইট কোড লোড হচ্ছে...</span>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {referralSummary?.myCode && (
                    <div className="rounded-2xl border border-emerald-brand/25 bg-emerald-tint/35 p-3.5 space-y-2.5 dark:bg-emerald-deep/20">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold text-ink-muted">আপনার নিজস্ব ইনভাইট কোড</p>
                          <p className="mt-0.5 font-mono text-lg font-extrabold tracking-wider text-emerald-deep dark:text-[#f0d07a]">
                            {referralSummary.myCode}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard
                                ?.writeText(referralSummary.myCode)
                                .then(() => {
                                  setRefCopied('code');
                                  onToast?.('রেফারেল কোড কপি হয়েছে!');
                                  window.setTimeout(() => setRefCopied(null), 1800);
                                })
                                .catch(() => onToast?.('কপি করা যায়নি।'));
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-[11px] font-bold text-ink hover:border-emerald-brand cursor-pointer"
                          >
                            {refCopied === 'code' ? (
                              <Check className="h-3.5 w-3.5 text-ok" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            কোড কপি
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const shareUrl = buildReferralShareUrl(referralSummary.myCode);
                              void navigator.clipboard
                                ?.writeText(shareUrl)
                                .then(() => {
                                  setRefCopied('link');
                                  onToast?.('ইনভাইট লিংক কপি হয়েছে!');
                                  window.setTimeout(() => setRefCopied(null), 1800);
                                })
                                .catch(() => onToast?.('লিংক কপি করা যায়নি।'));
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-xl bg-emerald-deep px-2.5 text-[11px] font-bold text-white hover:bg-emerald-hover cursor-pointer"
                          >
                            {refCopied === 'link' ? (
                              <Check className="h-3.5 w-3.5 text-[#f0d07a]" />
                            ) : (
                              <Share2 className="h-3.5 w-3.5 text-[#f0d07a]" />
                            )}
                            লিংক কপি
                          </button>
                          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                            <button
                              type="button"
                              onClick={() => {
                                const url = buildReferralShareUrl(referralSummary.myCode);
                                void navigator
                                  .share({
                                    title: 'প্রজ্ঞাচর্চা — বিসিএস প্রস্তুতি',
                                    text: `আমার ইনভাইট কোড ${referralSummary.myCode} ব্যবহার করে জয়েন করলে পাবে +${CLAIMANT_REWARD_XP} বোনাস XP!`,
                                    url,
                                  })
                                  .catch(() => {
                                    // ignore user cancel
                                  });
                              }}
                              className="inline-flex h-8 items-center gap-1 rounded-xl border border-brass-line bg-brass-tint/70 px-2.5 text-[11px] font-bold text-ink cursor-pointer"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                              শেয়ার
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Claim Referral Code Box or Already Claimed Banner */}
                  {referralSummary?.claim ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-ok-line bg-ok-bg px-3.5 py-2.5 text-xs text-ok">
                      <span className="font-semibold">
                        <CheckCircle2 className="inline h-4 w-4 mr-1.5 -mt-0.5" />
                        {referralSummary.claim.referrerName}-এর কোড ({referralSummary.claim.code}) ব্যবহার করে বোনাস পাওয়া গেছে
                      </span>
                      <span className="font-extrabold tabular-nums shrink-0">
                        +{toBanglaDigits(referralSummary.claim.rewardXp)} XP
                      </span>
                    </div>
                  ) : onClaimReferralCode ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = refCodeInput.trim();
                        if (!trimmed || refClaimBusy) return;
                        setRefClaimBusy(true);
                        void onClaimReferralCode(trimmed)
                          .then(() => setRefCodeInput(''))
                          .finally(() => setRefClaimBusy(false));
                      }}
                      className="rounded-xl border border-line bg-canvas/55 p-3 space-y-2"
                    >
                      <label
                        htmlFor="referral-claim-input"
                        className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink"
                      >
                        <UserPlus className="h-3.5 w-3.5 text-emerald-brand" />
                        <span>কারও ইনভাইট কোড আছে? (+{toBanglaDigits(CLAIMANT_REWARD_XP)} XP পাবেন)</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="referral-claim-input"
                          type="text"
                          value={refCodeInput}
                          onChange={(e) => setRefCodeInput(e.target.value.toUpperCase())}
                          placeholder="যেমন: PRG8K4M2"
                          maxLength={12}
                          className="h-9 flex-1 min-w-0 rounded-xl border border-line bg-surface px-3 font-mono text-xs font-bold uppercase tracking-wider text-ink placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:font-normal placeholder:text-ink-soft focus:border-emerald-brand focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={refClaimBusy || !refCodeInput.trim()}
                          className="btn-primary h-9 px-3.5 text-xs shrink-0 disabled:opacity-50"
                        >
                          {refClaimBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            'সংগ্রহ করুন'
                          )}
                        </button>
                      </div>
                    </form>
                  ) : null}

                  {/* Invited Friends List */}
                  {referralSummary && referralSummary.invitedFriends.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-ink-muted">
                        আপনার আমন্ত্রণে যোগ দিয়েছেন ({toBanglaDigits(referralSummary.invitedFriends.length)})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {referralSummary.invitedFriends.slice(0, 8).map((friend) => (
                          <div
                            key={friend.claimantUid}
                            className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas/50 px-3 py-2 text-xs"
                          >
                            <span className="font-semibold text-ink truncate">{friend.claimantName}</span>
                            <span className="shrink-0 font-extrabold text-emerald-deep dark:text-[#7de0b7] tabular-nums">
                              +{toBanglaDigits(friend.rewardXp)} XP
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas/55 px-4 py-3">
                <p className="text-xs text-ink-muted leading-snug">
                  {pendingReferralCode
                    ? `আপনার রেফারেল কোড (${pendingReferralCode}) সংরক্ষিত আছে — এখন লগইন করলেই +${toBanglaDigits(CLAIMANT_REWARD_XP)} বোনাস XP নিতে পারবেন!`
                    : 'লগইন করলে আপনার নিজস্ব ইনভাইট কোড তৈরি হবে এবং বন্ধুদের সাথে শেয়ার করে বোনাস XP পাবেন।'}
                </p>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="btn-primary h-9 px-3.5 text-xs shrink-0"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  লগইন করুন
                </button>
              </div>
            )}
          </section>

          {/* Daily Secret Badges & Streak Freeze */}
          <StreakFreezeBadgesCard
            streak={stats.streak}
            bestStreak={stats.bestStreak}
            sessionsCount={stats.sessionsCount}
            onToast={onToast}
          />

          {/* Achievements Grid */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-ink">অর্জন ও ব্যাজ</h3>
                <p className="text-xs text-ink-muted">
                  অনুশীলন চালিয়ে নতুন মাইলফলক আনলক করুন
                </p>
              </div>
              <span className="rounded-lg bg-emerald-tint border border-ok-line px-2.5 py-1 text-xs font-bold text-emerald-deep tabular-nums">
                {unlockedCount}/{stats.achievements.length} অর্জিত
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {stats.achievements.map((ach) => {
                const Icon = ACHIEVEMENT_ICONS[ach.icon];
                return (
                  <div
                    key={ach.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      ach.unlocked
                        ? 'border-brass-line bg-brass-tint/55'
                        : 'border-line bg-canvas/55 opacity-70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          ach.unlocked
                            ? 'bg-brass text-[#11221c] shadow-sm'
                            : 'bg-surface-subtle text-ink-soft'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink leading-snug">
                          {ach.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-muted leading-snug">
                          {ach.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Official Membership Certificate Card */}
          <section className="rounded-3xl border border-brass-line/85 bg-gradient-to-br from-brass-tint/75 via-surface to-surface p-6 space-y-4 shadow-xs dark:from-brass/14 dark:via-surface dark:to-surface dark:border-brass/30">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-deep text-[#f0d07a] shadow-sm">
                  <Award className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-[17px] font-bold text-emerald-deep dark:text-ink">
                    অফিসিয়াল সদস্যপদ সনদ
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                    {user
                      ? 'আপনার নাম ও যাচাইযোগ্য সনদ নম্বরসহ প্রজ্ঞাচর্চার ডিজিটাল সার্টিফিকেট প্রিভিউ ও ডাউনলোড করুন।'
                      : 'আপনার নিজস্ব নামে অফিসিয়াল সার্টিফিকেট তৈরি ও ডাউনলোড করতে আগে লগইন করুন।'}
                  </p>
                </div>
              </div>
              {user ? (
                <button
                  type="button"
                  onClick={() => setCertOpen(true)}
                  className="btn-brass h-10 rounded-xl px-5 text-xs shrink-0 self-start sm:self-center"
                >
                  <Download className="h-3.5 w-3.5" />
                  সনদ দেখুন ও ডাউনলোড
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="btn-secondary h-10 rounded-xl px-5 text-xs shrink-0 self-start sm:self-center"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  লগইন করুন
                </button>
              )}
            </div>
            <p className="text-xs text-ink-muted border-t border-brass-line/50 pt-3">
              প্রতিটি সনদে কিউআর/ভেরিফিকেশন আইডি থাকে, যা অ্যাপের ভেরিফিকেশন লিংক থেকে যাচাই করা যায়।
            </p>
          </section>
        </>
      )}

      {/* TAB 3: Account, Security & Contact Feedback */}
      {profileTab === 'account' && (
        <>
      <section ref={securitySectionRef} className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-ink">একাউন্ট ও নিরাপত্তা</h3>
          {hasPassword && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-tint border border-ok-line px-2.5 py-0.5 text-[11px] font-bold text-emerald-deep">
              <ShieldCheck className="h-3.5 w-3.5" />
              App Password সক্রিয়
            </span>
          )}
        </div>

        {user ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas/60 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink truncate">
                  {user.email}
                </p>
                <p className="text-[11.5px] text-ink-muted mt-0.5">
                  লগইন মাধ্যম:{' '}
                  {user.providerData
                    .map((p) => (p.providerId === 'google.com' ? 'Google' : 'ইমেইল + App Password'))
                    .join(' + ') || 'ইমেইল'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {user.email && (
                  <button
                    type="button"
                    onClick={() => {
                      setPwFormOpen((v) => !v);
                      setSecError('');
                    }}
                    className="btn-primary h-9 px-3 text-xs"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {hasPassword ? 'পাসওয়ার্ড পরিবর্তন' : 'App Password সেট করুন'}
                  </button>
                )}
                {user.email && (
                  <button
                    type="button"
                    disabled={resetBusy || resetCooldown > 0}
                    onClick={() => void handleResetPassword()}
                    className="btn-secondary h-9 px-3 text-xs"
                  >
                    {resetBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5" />
                    )}
                    {resetCooldown > 0
                      ? `${resetCooldown} সেকেন্ড অপেক্ষা করুন`
                      : 'রিসেট ইমেইল'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="btn-danger h-9 px-3.5 text-xs"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  লগআউট
                </button>
              </div>
            </div>

            {pwFormOpen && (
              <form
                onSubmit={(e) => void handleSaveNewPassword(e)}
                className="rounded-xl border border-line bg-canvas/80 p-4 space-y-3"
              >
                <p className="text-xs font-bold text-ink">
                  {hasGoogle
                    ? 'Google পপ-আপে যাচাই করে ইমেইল লিংক ছাড়াই সরাসরি নতুন পাসওয়ার্ড সেট করুন'
                    : 'বর্তমান পাসওয়ার্ড যাচাই করে নতুন পাসওয়ার্ড সেট করুন'}
                </p>

                {!hasGoogle && (
                  <input
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={curPass}
                    onChange={(e) => setCurPass(e.target.value)}
                    placeholder="বর্তমান পাসওয়ার্ড"
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="relative">
                    <input
                      type={showPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)"
                      className="w-full rounded-xl border border-line bg-surface pl-3.5 pr-9 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-ink cursor-pointer"
                      aria-label={showPw ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <input
                    type={showPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    placeholder="নতুন পাসওয়ার্ড পুনরায় লিখুন"
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={pwBusy}
                    className="btn-primary h-9 px-4 text-xs"
                  >
                    {pwBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : hasGoogle ? (
                      <GoogleIcon className="h-3.5 w-3.5" />
                    ) : null}
                    {hasGoogle ? 'Google যাচাই করে সেভ করুন' : 'পাসওয়ার্ড আপডেট করুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPwFormOpen(false);
                      setSecError('');
                    }}
                    className="btn-secondary h-9 px-3 text-xs"
                  >
                    বাতিল
                  </button>
                </div>
              </form>
            )}

            {secError && (
              <p className="rounded-xl border border-bad-line bg-bad-bg px-3.5 py-2.5 text-xs font-medium text-bad">
                {secError}
              </p>
            )}

            {secNotice && (
              <p className="flex items-start gap-2 rounded-xl border border-ok-line bg-ok-bg px-3.5 py-2.5 text-xs font-medium text-ok">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{secNotice}</span>
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas/60 px-4 py-4">
            <p className="text-xs text-ink-muted leading-relaxed">
              Google বা ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করলে আপনার স্ট্রিক, XP, প্রোফাইল ও পরীক্ষার ইতিহাস সব ডিভাইসে সেভ থাকবে এবং র‍্যাংকিংয়ে নাম দেখা যাবে।
            </p>
            <button
              type="button"
              onClick={onOpenLogin}
              className="btn-primary h-10 px-4 text-xs shrink-0"
            >
              <LogIn className="h-4 w-4" />
              লগইন করুন
            </button>
          </div>
        )}
      </section>

      {/* Contact & Feedback Card */}
      <section className="surface-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep">
            <MessageSquare className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-ink">যোগাযোগ ও মতামত</h3>
            <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
              প্রশ্নের ভুল সংশোধন, নতুন পরামর্শ বা যেকোনো সমস্যার কথা অ্যাডমিনকে পাঠান এবং উত্তর দেখুন।
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenFeedback}
          className="btn-primary h-9 px-3.5 text-xs shrink-0"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          মতামত পাঠান
        </button>
      </section>
        </>
      )}
      </div>

      {user && (
        <MembershipCertificateModal
          open={certOpen}
          user={user}
          username={username}
          onClose={() => setCertOpen(false)}
        />
      )}

      {onUpdateRewardsState && (
        <XpShopModal
          open={shopOpen}
          onClose={() => setShopOpen(false)}
          totalEarnedXp={stats.xp}
          rewardsState={effectiveRewards}
          displayName={displayName}
          uid={user?.uid}
          avatarUrl={
            isSafeAvatarUrl(avatarUrl)
              ? avatarUrl
              : user?.photoURL && !avatarFailed
                ? user.photoURL
                : ''
          }
          onSaveRewards={onUpdateRewardsState}
          onToast={onToast}
        />
      )}

      <MilestonePosterModal
        open={Boolean(posterSummary)}
        data={{
          displayName,
          username,
          level: stats.level,
          levelTitle: stats.levelTitle,
          readinessPct: posterSummary?.readinessPct ?? 0,
          streak: stats.streak,
          accuracy: stats.accuracy,
          solvedQuestions: stats.attemptedTotal,
          sessionsCount: stats.sessionsCount,
          rank: userRank,
          activeDays90: posterSummary?.activeDays90 ?? 0,
        }}
        onClose={() => setPosterSummary(null)}
        onShare={(payload) => {
          setPosterSummary(null);
          setMilestoneShare(payload);
        }}
        onToast={onToast}
      />

      <SocialShareModal
        open={Boolean(milestoneShare)}
        payload={milestoneShare}
        onClose={() => {
          if (milestoneShare?.imagePreviewUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(milestoneShare.imagePreviewUrl);
          }
          setMilestoneShare(null);
        }}
        onToast={onToast}
      />
    </>
  );
};
