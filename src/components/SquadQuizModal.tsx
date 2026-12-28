import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  Flame,
  ImageDown,
  Loader2,
  LogIn,
  LogOut,
  Play,
  Plus,
  Share2,
  Sparkles,
  Trophy,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Question } from '../types';
import { OPTION_LETTERS } from '../lib/constants';
import { toBanglaDigits } from '../lib/bangladesh';
import { sanitizePublicDisplayName } from '../lib/gamification';
import { cleanExplanationText, countCategories, shuffleArray, stableQuestionId } from '../lib/parser';
import {
  advanceSquadRound,
  buildSquadRoomUrl,
  createSquadRoom,
  findSquadRoomByCode,
  joinSquadRoom,
  leaveSquadLobby,
  normalizeSquadCode,
  revealSquadRound,
  startSquadMatch,
  submitSquadAnswer,
  subscribeSquadPlayers,
  subscribeSquadRoom,
  type SquadPlayer,
  type SquadRoom,
} from '../lib/squadQuizApi';
import {
  downloadSquadPodiumCardBlob,
  renderSquadPodiumCardAsset,
} from '../lib/squadPodiumCard';
import type { UserRewardsState } from '../lib/xpShop';
import { FramedAvatar, TitleBadge } from './FramedAvatar';
import { MathText } from './MathText';

interface SquadQuizModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  user: User | null;
  username?: string;
  avatarUrl?: string;
  rewardsState: UserRewardsState;
  initialJoinCode?: string | null;
  onClearInitialCode?: () => void;
  onRequireLogin: () => void;
  onToast: (msg: string) => void;
}

const OPTION_THEMES = [
  {
    idle: 'border-emerald-500/35 bg-emerald-50/75 hover:border-emerald-600 hover:bg-emerald-100/80 dark:border-emerald-700/60 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/55',
    badge: 'bg-emerald-deep text-white',
  },
  {
    idle: 'border-amber-500/40 bg-amber-50/75 hover:border-amber-600 hover:bg-amber-100/80 dark:border-amber-700/60 dark:bg-amber-950/35 dark:hover:bg-amber-950/55',
    badge: 'bg-amber-700 text-white',
  },
  {
    idle: 'border-sky-500/35 bg-sky-50/75 hover:border-sky-600 hover:bg-sky-100/80 dark:border-sky-700/60 dark:bg-sky-950/35 dark:hover:bg-sky-950/55',
    badge: 'bg-sky-700 text-white',
  },
  {
    idle: 'border-rose-500/35 bg-rose-50/75 hover:border-rose-600 hover:bg-rose-100/80 dark:border-rose-700/60 dark:bg-rose-950/35 dark:hover:bg-rose-950/55',
    badge: 'bg-rose-700 text-white',
  },
];

function seededShuffleQuestion(q: Question, seedStr: string): Question {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) | 0;
  }
  const indices = q.opts.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) | 0;
    const j = Math.abs(seed) % (i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return {
    ...q,
    opts: indices.map((i) => q.opts[i]),
    ans: indices.indexOf(q.ans),
  };
}

export const SquadQuizModal: React.FC<SquadQuizModalProps> = ({
  open,
  onClose,
  questions,
  user,
  username,
  avatarUrl,
  rewardsState,
  initialJoinCode,
  onClearInitialCode,
  onRequireLogin,
  onToast,
}) => {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [room, setRoom] = useState<SquadRoom | null>(null);
  const [players, setPlayers] = useState<SquadPlayer[]>([]);

  // Join & Create Hub states
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [roomLabel, setRoomLabel] = useState('বিসিএস স্কোয়াড চ্যালেঞ্জ');
  const [subjectCat, setSubjectCat] = useState('সব বিষয়');
  const [qCount, setQCount] = useState<number>(10);
  const [secsPerQ, setSecsPerQ] = useState<number>(15);
  const [maxPlayers, setMaxPlayers] = useState<number>(10);

  // Live Gameplay states
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [localPick, setLocalPick] = useState<number | null>(null);
  const [submittingPick, setSubmittingPick] = useState(false);
  const [hostBusy, setHostBusy] = useState(false);
  const questionOpenedRef = useRef<{ qIdx: number; atMs: number }>({ qIdx: -1, atMs: 0 });
  const autoRevealGuardRef = useRef<number>(-1);
  const autoAdvanceGuardRef = useRef<number>(-1);

  // Podium PNG Card Preview
  const [podiumCardBusy, setPodiumCardBusy] = useState(false);
  const [podiumPreview, setPodiumPreview] = useState<{
    url: string;
    blob: Blob;
    filename: string;
  } | null>(null);

  const categories = useMemo(() => {
    const counts = countCategories(questions);
    return Object.entries(counts)
      .filter(([, count]) => count >= 5)
      .sort((a, b) => b[1] - a[1]);
  }, [questions]);

  const questionMap = useMemo(() => {
    const map = new Map<string, Question>();
    questions.forEach((q) => {
      map.set(stableQuestionId(q.cat, q.q), q);
    });
    return map;
  }, [questions]);

  const roomQuestions = useMemo(() => {
    if (!room) return [];
    return room.questionIds
      .map((qid, idx) => {
        const found = questionMap.get(qid);
        if (!found) return null;
        return seededShuffleQuestion(found, `${room.id}:${idx}:${qid}`);
      })
      .filter((x): x is Question => Boolean(x));
  }, [room, questionMap]);

  // Revoke podium preview blob URL on cleanup
  useEffect(() => {
    const url = podiumPreview?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [podiumPreview?.url]);

  // Prefill & auto-trigger lookup if opened via ?squad=XXXX link
  useEffect(() => {
    if (!open || !initialJoinCode) return;
    const clean = normalizeSquadCode(initialJoinCode);
    if (clean.length === 4) {
      setJoinCodeInput(clean);
      onClearInitialCode?.();
      if (user && !roomId) {
        void handleJoinByCode(clean);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialJoinCode, user]);

  // Subscribe to active room + players
  useEffect(() => {
    if (!open || !roomId) return;
    const unsubRoom = subscribeSquadRoom(roomId, (nextRoom) => {
      setRoom(nextRoom);
    });
    const unsubPlayers = subscribeSquadPlayers(roomId, (nextPlayers) => {
      setPlayers(nextPlayers);
    });
    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [open, roomId]);

  // Reset per-question local tracking when moving to a new question
  useEffect(() => {
    if (!room) return;
    if (room.status === 'question') {
      if (questionOpenedRef.current.qIdx !== room.currentQIdx) {
        questionOpenedRef.current = { qIdx: room.currentQIdx, atMs: Date.now() };
        setLocalPick(null);
        setSubmittingPick(false);
      }
    }
  }, [room?.id, room?.status, room?.currentQIdx]);

  // Tick timer smoothly during active question or reveal
  useEffect(() => {
    if (!open || !room) return;
    if (room.status !== 'question' && room.status !== 'reveal') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 150);
    return () => window.clearInterval(id);
  }, [open, room?.id, room?.status, room?.currentQIdx]);

  const isHost = Boolean(user && room && room.creatorUid === user.uid);
  const myPlayer = useMemo(
    () => (user ? players.find((p) => p.uid === user.uid) || null : null),
    [players, user],
  );

  const limitMs = (room?.secsPerQuestion || 15) * 1000;
  const elapsedMs = useMemo(() => {
    if (!room || room.status !== 'question') return 0;
    const baseStart =
      room.questionStartedAtMs > 0
        ? Math.min(room.questionStartedAtMs, questionOpenedRef.current.atMs || room.questionStartedAtMs)
        : questionOpenedRef.current.atMs || nowMs;
    return Math.max(0, nowMs - baseStart);
  }, [room, nowMs]);
  const remainingMs = Math.max(0, limitMs - elapsedMs);
  const remainingSecs = Math.ceil(remainingMs / 1000);
  const timeProgressPct = Math.max(0, Math.min(100, (remainingMs / limitMs) * 100));

  const answeredThisRoundCount = useMemo(() => {
    if (!room) return 0;
    return players.filter((p) => p.lastAnsweredQIdx >= room.currentQIdx).length;
  }, [players, room]);

  // Host automation: auto-reveal when everyone answered or timer expired
  useEffect(() => {
    if (!open || !room || !isHost || room.status !== 'question') return;
    if (autoRevealGuardRef.current === room.currentQIdx) return;

    const everyoneAnswered =
      players.length > 0 && answeredThisRoundCount >= players.length;
    const timeUp = remainingMs <= 0 && elapsedMs >= limitMs;

    if (everyoneAnswered || timeUp) {
      autoRevealGuardRef.current = room.currentQIdx;
      const delay = everyoneAnswered ? 650 : 150;
      const timer = window.setTimeout(() => {
        void revealSquadRound(room.id, room.currentQIdx).catch(() => {
          autoRevealGuardRef.current = -1;
        });
      }, delay);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [
    open,
    room,
    isHost,
    players.length,
    answeredThisRoundCount,
    remainingMs,
    elapsedMs,
    limitMs,
  ]);

  // Host automation: auto-advance to next question after 6s reveal (if not last or even to finish)
  useEffect(() => {
    if (!open || !room || !isHost || room.status !== 'reveal') return;
    if (autoAdvanceGuardRef.current === room.currentQIdx) return;

    const timer = window.setTimeout(() => {
      autoAdvanceGuardRef.current = room.currentQIdx;
      void advanceSquadRound(room).catch(() => {
        autoAdvanceGuardRef.current = -1;
      });
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [open, room, isHost]);

  // Escape key closes podium preview or full-page view when not in active play
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (podiumPreview) {
        e.preventDefault();
        setPodiumPreview(null);
      } else if (!room || room.status === 'finished') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, podiumPreview, room, onClose]);

  // Lock background page scroll while full-screen modal is open to prevent double scrollbars
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const handleJoinByCode = async (overrideCode?: string) => {
    const clean = normalizeSquadCode(overrideCode ?? joinCodeInput);
    if (clean.length !== 4) {
      setErrorMsg('অনুগ্রহ করে ৪-ডিজিটের রুম কোড লিখুন।');
      return;
    }
    if (!user) {
      onRequireLogin();
      return;
    }
    setErrorMsg('');
    setJoining(true);
    try {
      const found = await findSquadRoomByCode(clean);
      if (!found) {
        setErrorMsg(`কোড ${clean} দিয়ে কোনো সক্রিয় স্কোয়াড রুম পাওয়া যায়নি।`);
        return;
      }
      const joined = await joinSquadRoom({
        room: found,
        user,
        username,
        avatarUrl,
        equippedFrame: rewardsState.equippedFrame,
        equippedTitle: rewardsState.equippedTitle,
      });
      setRoom(joined);
      setRoomId(joined.id);
      autoRevealGuardRef.current = -1;
      autoAdvanceGuardRef.current = -1;
      onToast(`স্কোয়াড রুম #${joined.code}-এ যুক্ত হয়েছেন!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'রুমে যোগ দেওয়া যায়নি।');
    } finally {
      setJoining(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!user) {
      onRequireLogin();
      return;
    }
    setErrorMsg('');
    const pool =
      subjectCat === 'সব বিষয়'
        ? questions
        : questions.filter((q) => q.cat === subjectCat);
    const picked = shuffleArray(pool).slice(0, qCount);
    if (picked.length < 5) {
      setErrorMsg('এই বিষয়ে অন্তত ৫টি প্রশ্ন নেই — অন্য বিষয় বা "সব বিষয়" বাছাই করুন।');
      return;
    }
    setCreating(true);
    try {
      const created = await createSquadRoom({
        questions: picked,
        label: roomLabel.trim() || 'বিসিএস স্কোয়াড চ্যালেঞ্জ',
        subjectCat,
        secsPerQuestion: secsPerQ,
        maxPlayers,
        user,
        username,
        avatarUrl,
        equippedFrame: rewardsState.equippedFrame,
        equippedTitle: rewardsState.equippedTitle,
      });
      setRoom(created);
      setRoomId(created.id);
      autoRevealGuardRef.current = -1;
      autoAdvanceGuardRef.current = -1;
      onToast(`স্কোয়াড রুম তৈরি হয়েছে! কোড: ${created.code}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'স্কোয়াড রুম তৈরি করা যায়নি।');
    } finally {
      setCreating(false);
    }
  };

  const handleLeaveOrReset = async () => {
    if (room && user && room.status === 'lobby' && !isHost) {
      await leaveSquadLobby(room, user.uid);
    }
    setRoomId(null);
    setRoom(null);
    setPlayers([]);
    setLocalPick(null);
    setPodiumPreview(null);
    autoRevealGuardRef.current = -1;
    autoAdvanceGuardRef.current = -1;
  };

  const handleCopyInvite = async (includeLink: boolean) => {
    if (!room) return;
    const url = buildSquadRoomUrl(room.code);
    const text = includeLink
      ? `প্রজ্ঞাচর্চা স্কোয়াড কুইজ রুমে যোগ দিন!\nরুম কোড: ${room.code}\nবিষয়: ${room.subjectCat} (${toBanglaDigits(room.questionCount)} প্রশ্ন)\nলিংক: ${url}`
      : room.code;
    try {
      await navigator.clipboard.writeText(text);
      onToast(includeLink ? 'আমন্ত্রণ লিংক ও কোড কপি হয়েছে!' : `কোড ${room.code} কপি হয়েছে!`);
    } catch {
      onToast('কপি করা যায়নি, কোড দেখে শেয়ার করুন।');
    }
  };

  const handleNativeShare = async () => {
    if (!room) return;
    const url = buildSquadRoomUrl(room.code);
    const text = `প্রজ্ঞাচর্চা স্কোয়াড কুইজ রুমে যোগ দিন! রুম কোড: ${room.code} (${toBanglaDigits(room.questionCount)}টি প্রশ্ন)`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: room.label, text, url });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyInvite(true);
  };

  const handleStartMatch = async () => {
    if (!room || !isHost) return;
    setHostBusy(true);
    try {
      autoRevealGuardRef.current = -1;
      autoAdvanceGuardRef.current = -1;
      await startSquadMatch(room.id);
    } catch {
      onToast('ম্যাচ শুরু করতে সমস্যা হয়েছে।');
    } finally {
      setHostBusy(false);
    }
  };

  const handlePickOption = async (optIdx: number) => {
    if (!room || !myPlayer || room.status !== 'question') return;
    if (localPick !== null || myPlayer.lastAnsweredQIdx >= room.currentQIdx || submittingPick) {
      return;
    }
    const currentQ = roomQuestions[room.currentQIdx];
    if (!currentQ) return;

    setLocalPick(optIdx);
    setSubmittingPick(true);
    const responseMs = Math.max(250, Math.min(limitMs, elapsedMs));
    try {
      await submitSquadAnswer({
        room,
        player: myPlayer,
        qIdx: room.currentQIdx,
        pickedOpt: optIdx,
        correctOpt: currentQ.ans,
        responseMs,
      });
    } catch {
      setLocalPick(null);
      onToast('উত্তর জমা দিতে সমস্যা হয়েছে।');
    } finally {
      setSubmittingPick(false);
    }
  };

  const handleManualReveal = async () => {
    if (!room) return;
    setHostBusy(true);
    try {
      autoRevealGuardRef.current = room.currentQIdx;
      await revealSquadRound(room.id, room.currentQIdx);
    } finally {
      setHostBusy(false);
    }
  };

  const handleManualAdvance = async () => {
    if (!room) return;
    setHostBusy(true);
    try {
      autoAdvanceGuardRef.current = room.currentQIdx;
      await advanceSquadRound(room);
    } finally {
      setHostBusy(false);
    }
  };

  const handleBuildPodiumCard = async () => {
    if (!room || players.length === 0) return;
    setPodiumCardBusy(true);
    try {
      const rendered = await renderSquadPodiumCardAsset(room, players);
      setPodiumPreview({
        url: rendered.previewUrl,
        blob: rendered.blob,
        filename: rendered.filename,
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'পোডিয়াম কার্ড তৈরি করা যায়নি।');
    } finally {
      setPodiumCardBusy(false);
    }
  };

  const handleSharePodiumImage = async () => {
    if (!podiumPreview || !room) return;
    try {
      const file = new File([podiumPreview.blob], podiumPreview.filename, { type: 'image/png' });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({
          title: `${room.label} · প্রজ্ঞাচর্চা পোডিয়াম`,
          text: `স্কোয়াড রুম #${room.code}-এর চূড়ান্ত ফলাফল!`,
          files: [file],
        });
        return;
      }
    } catch {
      // Fallback to direct download
    }
    downloadSquadPodiumCardBlob(podiumPreview.blob, podiumPreview.filename);
    onToast('পোডিয়াম কার্ড PNG হিসেবে ডাউনলোড হয়েছে!');
  };

  const activeQ = room ? roomQuestions[room.currentQIdx] : undefined;
  const myAlreadyAnswered = Boolean(
    room && myPlayer && (localPick !== null || myPlayer.lastAnsweredQIdx >= room.currentQIdx),
  );
  const myEffectivePick =
    localPick !== null
      ? localPick
      : room && myPlayer && myPlayer.lastAnsweredQIdx === room.currentQIdx
        ? myPlayer.lastPickedOpt
        : -1;

  return createPortal(
    <div
      className="fixed inset-0 z-[85] flex h-[100dvh] w-full max-w-full flex-col bg-canvas text-ink overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="স্কোয়াড কুইজ রুম"
    >
      {/* Full-Width Top Header */}
      <header className="hero-surface shrink-0 border-b border-white/15 px-3 py-2.5 sm:px-6 sm:py-3.5 text-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <span className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-2xl bg-white/14 border border-white/20 text-[#f0d07a]">
              <Users className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm sm:text-lg font-extrabold truncate">
                  {room ? room.label : 'স্কোয়াড / গ্রুপ কুইজ রুম'}
                </h2>
                {room && (
                  <span className="rounded-lg bg-brass px-2 py-0.5 text-[11px] font-black text-[#11221c] tabular-nums">
                    #{room.code}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-white/80 truncate">
                {room
                  ? `${room.subjectCat} · ${toBanglaDigits(players.length)}/${toBanglaDigits(room.maxPlayers)} জন খেলোয়াড়`
                  : '৪–১০ জন বন্ধু মিলে ৪-ডিজিটের কোড দিয়ে লাইভ ফাস্ট-ফিঙ্গার ম্যাচ খেলুন'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {room && (
              <button
                type="button"
                onClick={() => void handleLeaveOrReset()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/12 px-3 text-xs font-bold text-white hover:bg-white/22 cursor-pointer"
                title="রুম থেকে বের হন"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">রুম ছাড়ুন</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/12 px-3 text-xs font-bold text-white hover:bg-white/22 cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">বন্ধ</span>
            </button>
          </div>
        </div>
      </header>

      {/* Full-Page Scrollable Stage */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
        <div className="mx-auto w-full max-w-5xl space-y-4 sm:space-y-6 min-w-0">
          {/* Sign-in Prompt if signed out */}
          {!user && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brass-line bg-brass-tint px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">স্কোয়াড রুমে খেলতে আগে লগইন করুন</p>
                <p className="text-xs text-ink-muted">
                  লাইভ স্কোর, পোডিয়াম কার্ড ও আপনার প্রোফাইল ফ্রেম দেখানোর জন্য ফ্রি একাউন্ট প্রয়োজন।
                </p>
              </div>
              <button
                type="button"
                onClick={onRequireLogin}
                className="btn-primary h-9 px-4 text-xs shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                লগইন করুন
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-bad-line bg-bad-bg px-4 py-3 text-xs font-semibold text-bad">
              {errorMsg}
            </div>
          )}

          {/* ==================== 1. JOIN OR CREATE HUB ==================== */}
          {!room && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Join by 4-Digit Code */}
              <section className="lg:col-span-5 surface-card rounded-3xl p-5 space-y-4 flex flex-col justify-between border-2 border-emerald-brand/25">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-tint px-3 py-1 text-[11px] font-extrabold text-emerald-deep">
                    <Zap className="h-3.5 w-3.5 text-emerald-brand" />
                    রুম কোড দিয়ে যোগ দিন
                  </div>
                  <h3 className="text-lg font-extrabold text-ink">
                    বন্ধুর ৪-ডিজিটের রুম কোড লিখুন
                  </h3>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    কোচিংয়ের ব্যাচ, হোস্টেল বা বন্ধুদের গ্রুপে শেয়ার করা ৪ সংখ্যার কোড বসিয়ে সরাসরি লাইভ লবিতে ঢুকে পড়ুন।
                  </p>

                  <div className="pt-1 space-y-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(normalizeSquadCode(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleJoinByCode();
                      }}
                      placeholder="যেমন: 4829"
                      className="w-full rounded-2xl border-2 border-line-strong bg-canvas px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.35em] text-ink focus:border-emerald-brand focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={joining || joinCodeInput.length < 4}
                      onClick={() => void handleJoinByCode()}
                      className="btn-primary w-full h-11 text-sm font-bold disabled:opacity-55"
                    >
                      {joining ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4 fill-current" />
                      )}
                      {joining ? 'রুম খোঁজা হচ্ছে…' : 'রুমে যোগ দিন'}
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-line bg-canvas/70 p-3.5 text-[11.5px] text-ink-muted space-y-1">
                  <p className="font-bold text-ink">ফাস্ট-ফিঙ্গার নিয়ম:</p>
                  <p>• প্রতি প্রশ্নে দ্রুত সঠিক উত্তর দিলে সর্বোচ্চ ১,২৫০ পয়েন্ট পাওয়া যায়</p>
                  <p>• টানা সঠিক উত্তরে স্ট্রিক বোনাস যোগ হয়</p>
                </div>
              </section>

              {/* Create New Squad Room */}
              <section className="lg:col-span-7 surface-card rounded-3xl p-4 sm:p-5 space-y-3 sm:space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-brass-tint px-3 py-1 text-[11px] font-extrabold text-warn border border-brass-line">
                    <Crown className="h-3.5 w-3.5 text-brass shrink-0" />
                    নতুন স্কোয়াড রুম তৈরি করুন
                  </div>
                  <span className="text-[11px] font-bold text-ink-soft">৪–১০ জন</span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">
                      ম্যাচের নাম
                    </label>
                    <input
                      type="text"
                      maxLength={50}
                      value={roomLabel}
                      onChange={(e) => setRoomLabel(e.target.value)}
                      placeholder="যেমন: হল রুম ২০২ নাইট ব্যাটল"
                      className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm font-semibold text-ink focus:border-emerald-brand focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">
                      বিষয় নির্বাচন
                    </label>
                    <select
                      value={subjectCat}
                      onChange={(e) => setSubjectCat(e.target.value)}
                      className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm font-semibold text-ink focus:border-emerald-brand focus:outline-none"
                    >
                      <option value="সব বিষয়">
                        সব বিষয় মিক্সড ({toBanglaDigits(questions.length)} প্রশ্ন)
                      </option>
                      {categories.map(([catName, count]) => (
                        <option key={catName} value={catName}>
                          {catName} ({toBanglaDigits(count)}টি প্রশ্ন)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-ink mb-1">
                        প্রশ্ন সংখ্যা
                      </label>
                      <div className="grid grid-cols-4 gap-1">
                        {[5, 10, 15, 20].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setQCount(n)}
                            className={`h-9 rounded-lg text-xs font-bold border transition cursor-pointer ${
                              qCount === n
                                ? 'bg-emerald-deep text-white border-emerald-deep'
                                : 'bg-canvas text-ink-muted border-line hover:border-emerald-brand'
                            }`}
                          >
                            {toBanglaDigits(n)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-ink mb-1">
                        প্রতি প্রশ্নে সময়
                      </label>
                      <div className="grid grid-cols-4 gap-1">
                        {[10, 15, 20, 30].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setSecsPerQ(sec)}
                            className={`h-9 rounded-lg text-xs font-bold border transition cursor-pointer ${
                              secsPerQ === sec
                                ? 'bg-emerald-deep text-white border-emerald-deep'
                                : 'bg-canvas text-ink-muted border-line hover:border-emerald-brand'
                            }`}
                          >
                            {toBanglaDigits(sec)}স
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-ink mb-1">
                        সর্বোচ্চ খেলোয়াড়
                      </label>
                      <div className="grid grid-cols-4 gap-1">
                        {[4, 6, 8, 10].map((mp) => (
                          <button
                            key={mp}
                            type="button"
                            onClick={() => setMaxPlayers(mp)}
                            className={`h-9 rounded-lg text-xs font-bold border transition cursor-pointer ${
                              maxPlayers === mp
                                ? 'bg-emerald-deep text-white border-emerald-deep'
                                : 'bg-canvas text-ink-muted border-line hover:border-emerald-brand'
                            }`}
                          >
                            {toBanglaDigits(mp)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="sticky bottom-0 z-10 -mx-4 -mb-4 rounded-b-3xl border-t border-line/70 bg-surface/95 px-4 py-3 backdrop-blur-sm sm:-mx-5 sm:-mb-5 sm:px-5 lg:static lg:mx-0 lg:mb-0 lg:rounded-none lg:border-t-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
                  <button
                    type="button"
                    disabled={creating || questions.length < 5}
                    onClick={() => void handleCreateRoom()}
                    className="btn-brass w-full min-h-11 py-2 text-sm font-extrabold disabled:opacity-55"
                  >
                    {creating ? (
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    ) : (
                      <Plus className="h-4 w-4 shrink-0" />
                    )}
                    {creating ? 'রুম তৈরি হচ্ছে…' : '৪-ডিজিটের রুম তৈরি করুন'}
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* ==================== 2. LIVE LOBBY ==================== */}
          {room && room.status === 'lobby' && (
            <div className="space-y-5">
              {/* Room Code & Share Banner */}
              <section className="hero-surface rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-[#f0d07a]">
                    <Sparkles className="h-3 w-3" />
                    লাইভ ওয়েটিং লবি
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-4xl sm:text-5xl font-black tracking-[0.2em] text-[#ffd95a]">
                      {room.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite(false)}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/25 bg-white/12 px-3 text-xs font-bold hover:bg-white/20 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      কোড কপি
                    </button>
                  </div>
                  <p className="text-xs text-white/85">
                    বন্ধুদের এই ৪-ডিজিটের কোডটি দিন অথবা সরাসরি আমন্ত্রণ লিংক পাঠান ({toBanglaDigits(room.questionCount)} প্রশ্ন · প্রতি প্রশ্ন {toBanglaDigits(room.secsPerQuestion)} সেকেন্ড)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite(true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/25 bg-white/12 px-3.5 text-xs font-bold text-white hover:bg-white/22 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    লিংক কপি
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="btn-brass h-10 px-4 text-xs font-extrabold"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    শেয়ার করুন
                  </button>
                </div>
              </section>

              {/* Player Roster Grid */}
              <section className="surface-card rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-ink flex items-center gap-2">
                    <Users className="h-4.5 w-4.5 text-emerald-brand" />
                    যোগ দেওয়া খেলোয়াড় ({toBanglaDigits(players.length)} / {toBanglaDigits(room.maxPlayers)})
                  </h3>
                  <span className="text-xs font-semibold text-ink-muted">
                    হোস্ট: {sanitizePublicDisplayName(room.creatorName)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {players.map((p) => {
                    const isRoomHost = p.uid === room.creatorUid;
                    const isMe = Boolean(user && p.uid === user.uid);
                    return (
                      <div
                        key={p.uid}
                        className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
                          isMe
                            ? 'border-emerald-brand/55 bg-emerald-tint/55'
                            : 'border-line bg-canvas/70'
                        }`}
                      >
                        <FramedAvatar
                          uid={p.uid}
                          displayName={p.displayName}
                          avatarUrl={p.avatarUrl}
                          frameId={p.equippedFrame}
                          sizeClass="h-11 w-11"
                          textClass="text-sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-ink truncate">
                              {p.displayName}
                              {isMe ? ' (আপনি)' : ''}
                            </span>
                            {isRoomHost && (
                              <span className="rounded-md bg-brass-tint border border-brass-line px-1.5 py-0.5 text-[10px] font-bold text-warn">
                                হোস্ট
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {p.username && (
                              <span className="text-[11px] font-semibold text-emerald-brand">
                                @{p.username}
                              </span>
                            )}
                            <TitleBadge titleId={p.equippedTitle} compact />
                          </div>
                        </div>
                        <CheckCircle2 className="h-4.5 w-4.5 text-ok shrink-0" />
                      </div>
                    );
                  })}

                  {Array.from({ length: Math.max(0, Math.min(4, room.maxPlayers - players.length)) }).map((_, i) => (
                    <div
                      key={`slot-${i}`}
                      className="flex items-center justify-center rounded-2xl border border-dashed border-line bg-canvas/35 p-3.5 text-xs font-medium text-ink-soft"
                    >
                      বন্ধুর অপেক্ষায়…
                    </div>
                  ))}
                </div>

                {/* Host Start Button or Waiting Indicator */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line">
                  <p className="text-xs text-ink-muted">
                    {isHost
                      ? players.length < 2
                        ? 'সবাই যোগ দিলে শুরু করুন (একা টেস্ট করতে চাইলে এখনই শুরু করতে পারেন)।'
                        : `${toBanglaDigits(players.length)} জন প্রস্তুত! এখনই ম্যাচ শুরু করতে পারেন।`
                      : `হোস্ট (${room.creatorName}) ম্যাচ শুরু করা মাত্রই সবার স্ক্রিনে প্রথম প্রশ্ন চলে আসবে!`}
                  </p>
                  {isHost && (
                    <button
                      type="button"
                      disabled={hostBusy}
                      onClick={() => void handleStartMatch()}
                      className="btn-primary h-11 px-6 text-sm font-extrabold"
                    >
                      {hostBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4 fill-current" />
                      )}
                      ম্যাচ শুরু করুন ({toBanglaDigits(players.length)} জন)
                    </button>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ==================== 3. ACTIVE QUESTION OR REVEAL ==================== */}
          {room && (room.status === 'question' || room.status === 'reveal') && activeQ && (
            <div className="space-y-4">
              {/* Top Question Status & Live Countdown Bar */}
              <section className="surface-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-emerald-tint px-2.5 py-1 text-emerald-deep">
                      প্রশ্ন {toBanglaDigits(room.currentQIdx + 1)} / {toBanglaDigits(room.questionCount)}
                    </span>
                    <span className="text-brass truncate max-w-[180px] sm:max-w-none">
                      {activeQ.cat}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-canvas border border-line px-2.5 py-1 text-ink-muted tabular-nums">
                      উত্তর দিয়েছে: {toBanglaDigits(answeredThisRoundCount)}/{toBanglaDigits(players.length)}
                    </span>
                    {room.status === 'question' ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono tabular-nums ${
                          remainingSecs <= 4
                            ? 'border-bad-line bg-bad-bg text-bad animate-pulse'
                            : 'border-brass-line bg-brass-tint text-warn'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {toBanglaDigits(remainingSecs)}সে.
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-ok-line bg-ok-bg px-2.5 py-1 text-ok">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        রাউন্ড ফলাফল
                      </span>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className={`h-full rounded-full transition-all duration-150 origin-left ${
                      remainingSecs <= 4 && room.status === 'question'
                        ? 'bg-bad'
                        : 'bg-emerald-brand'
                    }`}
                    style={{
                      width: room.status === 'question' ? `${timeProgressPct}%` : '100%',
                    }}
                  />
                </div>

                {/* Question Prompt */}
                <h3 className="pt-2 text-lg sm:text-xl font-bold leading-relaxed text-ink whitespace-pre-wrap">
                  <MathText text={activeQ.q} cat={activeQ.cat} />
                </h3>

                {/* 4 Kahoot-Style Tactile Options */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {activeQ.opts.map((opt, idx) => {
                    const isPicked = myEffectivePick === idx;
                    const isCorrectOpt = idx === activeQ.ans;
                    const reveal = room.status === 'reveal';
                    const theme = OPTION_THEMES[idx % OPTION_THEMES.length];

                    let cardCls = theme.idle;
                    if (reveal) {
                      if (isCorrectOpt) {
                        cardCls =
                          'border-2 border-ok bg-ok-bg text-ink shadow-[0_0_0_2px_rgba(22,163,74,0.2)]';
                      } else if (isPicked) {
                        cardCls = 'border-2 border-bad bg-bad-bg text-ink opacity-90';
                      } else {
                        cardCls = 'border-line bg-surface/55 opacity-55';
                      }
                    } else if (myAlreadyAnswered) {
                      cardCls = isPicked
                        ? 'border-2 border-emerald-brand bg-emerald-tint/85 ring-2 ring-emerald-brand/25'
                        : 'border-line bg-surface/60 opacity-60';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={room.status !== 'question' || myAlreadyAnswered || !myPlayer}
                        onClick={() => void handlePickOption(idx)}
                        className={`flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4 text-left transition-all ${
                          room.status === 'question' && !myAlreadyAnswered && myPlayer
                            ? 'cursor-pointer active:scale-[0.98]'
                            : 'cursor-default'
                        } ${cardCls}`}
                      >
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                            reveal && isCorrectOpt
                              ? 'bg-ok text-white'
                              : reveal && isPicked && !isCorrectOpt
                                ? 'bg-bad text-white'
                                : theme.badge
                          }`}
                        >
                          {OPTION_LETTERS[idx]}
                        </span>
                        <span className="flex-1 text-sm sm:text-[15px] font-semibold leading-snug text-ink">
                          <MathText text={opt} cat={activeQ.cat} />
                        </span>
                        {reveal && isCorrectOpt && (
                          <Check className="h-5 w-5 text-ok shrink-0 self-center" />
                        )}
                        {reveal && isPicked && !isCorrectOpt && (
                          <XCircle className="h-5 w-5 text-bad shrink-0 self-center" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Locked-in fast-finger feedback */}
                {room.status === 'question' && myAlreadyAnswered && myPlayer && (
                  <div className="rounded-2xl border border-emerald-brand/30 bg-emerald-tint/65 px-4 py-2.5 text-xs font-bold text-emerald-deep flex flex-wrap items-center justify-between gap-2">
                    <span>
                      আপনার উত্তর লক হয়েছে — সবার উত্তর বা সময় শেষ হওয়া পর্যন্ত অপেক্ষা করুন…
                    </span>
                    {myPlayer.lastAnsweredQIdx === room.currentQIdx && (
                      <span className="tabular-nums text-emerald-brand">
                        {(myPlayer.lastResponseMs / 1000).toFixed(1)} সে.
                      </span>
                    )}
                  </div>
                )}

                {/* Reveal Explanation & Next Step */}
                {room.status === 'reveal' && (
                  <div className="space-y-3 pt-2 border-t border-line">
                    {myPlayer && myPlayer.lastAnsweredQIdx === room.currentQIdx ? (
                      <div
                        className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-extrabold flex items-center justify-between gap-2 ${
                          myPlayer.lastAwardedPts > 0
                            ? 'border-ok-line bg-ok-bg text-ok'
                            : 'border-bad-line bg-bad-bg text-bad'
                        }`}
                      >
                        <span>
                          {myPlayer.lastAwardedPts > 0
                            ? `দারুণ! +${toBanglaDigits(myPlayer.lastAwardedPts)} পয়েন্ট (${(
                                myPlayer.lastResponseMs / 1000
                              ).toFixed(1)} সে.)`
                            : 'ইশ! এই রাউন্ডে উত্তরটি ভুল হয়েছে'}
                        </span>
                        {myPlayer.streak >= 2 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-900">
                            <Flame className="h-3.5 w-3.5 text-amber-600" />
                            {toBanglaDigits(myPlayer.streak)} স্ট্রিক!
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-warn-line bg-warn-bg px-4 py-2.5 text-xs font-bold text-warn">
                        সময় শেষ — এই প্রশ্নে কোনো উত্তর দেওয়া হয়নি।
                      </div>
                    )}

                    {cleanExplanationText(activeQ.exp) && (
                      <div className="rounded-2xl border border-brass-line bg-brass-tint px-4 py-3 text-xs sm:text-sm text-ink leading-relaxed">
                        <span className="font-extrabold text-warn mr-1.5">ব্যাখ্যা:</span>
                        <MathText text={cleanExplanationText(activeQ.exp)} cat={activeQ.cat} />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-ink-muted">
                        {isHost
                          ? '৬ সেকেন্ড পর স্বয়ংক্রিয়ভাবে পরের ধাপে যাবে…'
                          : 'হোস্ট পরের প্রশ্ন চালু করলে সাথে সাথেই শুরু হবে…'}
                      </span>
                      {isHost && (
                        <button
                          type="button"
                          disabled={hostBusy}
                          onClick={() => void handleManualAdvance()}
                          className="btn-primary h-10 px-5 text-xs font-extrabold"
                        >
                          {room.currentQIdx + 1 >= room.questionCount
                            ? 'চূড়ান্ত পোডিয়াম দেখুন'
                            : 'পরবর্তী প্রশ্ন →'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Host manual force reveal if someone stalled */}
                {room.status === 'question' && isHost && remainingSecs <= 0 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={hostBusy}
                      onClick={() => void handleManualReveal()}
                      className="btn-secondary h-9 px-4 text-xs"
                    >
                      ফলাফল দেখান
                    </button>
                  </div>
                )}
              </section>

              {/* Live Mini Standings */}
              <section className="surface-card rounded-3xl p-4 space-y-2.5">
                <h4 className="text-xs font-extrabold text-ink-muted flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 text-brass" />
                  লাইভ স্কোরবোর্ড
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {players.slice(0, 10).map((p, idx) => {
                    const answeredNow = p.lastAnsweredQIdx >= room.currentQIdx;
                    return (
                      <div
                        key={p.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas/65 px-3 py-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 text-xs font-black text-emerald-deep tabular-nums">
                            #{toBanglaDigits(idx + 1)}
                          </span>
                          <FramedAvatar
                            uid={p.uid}
                            displayName={p.displayName}
                            avatarUrl={p.avatarUrl}
                            frameId={p.equippedFrame}
                            sizeClass="h-8 w-8"
                            textClass="text-[10px]"
                            showFrameBadge={false}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-ink truncate">{p.displayName}</p>
                            <TitleBadge titleId={p.equippedTitle} compact />
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {room.status === 'question' && answeredNow && (
                            <span className="h-2 w-2 rounded-full bg-ok" title="উত্তর দিয়েছে" />
                          )}
                          <span className="text-xs font-black text-brass tabular-nums">
                            {toBanglaDigits(p.score)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* ==================== 4. FINAL PODIUM & PNG SHARE ==================== */}
          {room && room.status === 'finished' && (
            <div className="space-y-5">
              {/* Top 3 Visual Podium */}
              <section className="rounded-3xl border border-ok-line/60 bg-gradient-to-b from-[#d9f5e6] via-[#eafaf1] to-[#c7ecd8] dark:from-[#0f2920] dark:via-[#123328] dark:to-[#0c211a] p-5 sm:p-6">
                <div className="text-center mb-5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-deep px-3 py-1 text-[11px] font-bold text-[#ffd95a]">
                    <Trophy className="h-3.5 w-3.5" />
                    স্কোয়াড ম্যাচ সম্পন্ন!
                  </span>
                  <h3 className="mt-2 text-xl sm:text-2xl font-black text-emerald-deep dark:text-white">
                    বিজয়ী পোডিয়াম · রুম #{room.code}
                  </h3>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:gap-4 items-end max-w-2xl mx-auto">
                  {([
                    { player: players[1], rank: 2 as const, h: 'min-h-[115px]', order: 'order-1', grad: 'from-slate-100 to-slate-200 border-slate-300 dark:from-slate-800 dark:to-slate-900 dark:border-slate-700' },
                    { player: players[0], rank: 1 as const, h: 'min-h-[145px]', order: 'order-2', grad: 'from-amber-100 to-amber-200 border-amber-400 dark:from-amber-900/50 dark:to-amber-950/70 dark:border-amber-600' },
                    { player: players[2], rank: 3 as const, h: 'min-h-[100px]', order: 'order-3', grad: 'from-orange-100 to-orange-200 border-orange-300 dark:from-orange-950/50 dark:to-orange-950/80 dark:border-orange-700' },
                  ]).map(({ player, rank, h, order, grad }) =>
                    player ? (
                      <div key={player.uid} className={`${order} flex flex-col items-center`}>
                        <div className="mb-2 flex flex-col items-center">
                          {rank === 1 && (
                            <Crown className="h-6 w-6 text-amber-500 fill-amber-400 -mb-1 drop-shadow" />
                          )}
                          <FramedAvatar
                            uid={player.uid}
                            displayName={player.displayName}
                            avatarUrl={player.avatarUrl}
                            frameId={player.equippedFrame}
                            sizeClass={rank === 1 ? 'h-16 w-16 sm:h-20 sm:w-20' : 'h-13 w-13 sm:h-16 sm:w-16'}
                            textClass={rank === 1 ? 'text-lg' : 'text-sm'}
                          />
                        </div>
                        <div className={`w-full ${h} rounded-t-2xl border-2 bg-gradient-to-b ${grad} p-2.5 sm:p-3 flex flex-col items-center justify-between text-center`}>
                          <div className="w-full min-w-0">
                            <span className="text-[11px] font-black text-ink-muted">
                              {toBanglaDigits(rank)}ম স্থান
                            </span>
                            <p className="text-xs sm:text-sm font-extrabold text-ink truncate">
                              {player.displayName}
                            </p>
                            <TitleBadge titleId={player.equippedTitle} compact className="mt-0.5" />
                          </div>
                          <div className="mt-2">
                            <p className="text-sm sm:text-base font-black text-emerald-deep dark:text-[#ffd95a] tabular-nums">
                              {toBanglaDigits(player.score)} পয়েন্ট
                            </p>
                            <p className="text-[10.5px] font-semibold text-ink-muted tabular-nums">
                              সঠিক: {toBanglaDigits(player.correctCount)}/{toBanglaDigits(room.questionCount)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div key={`empty-${rank}`} className={`${order} h-24 rounded-t-2xl border border-dashed border-line opacity-40`} />
                    ),
                  )}
                </div>

                {/* Action buttons: Download / Share Podium Card */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={podiumCardBusy}
                    onClick={() => void handleBuildPodiumCard()}
                    className="btn-primary h-11 px-5 text-xs sm:text-sm font-extrabold"
                  >
                    {podiumCardBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImageDown className="h-4 w-4" />
                    )}
                    {podiumCardBusy ? 'পোডিয়াম কার্ড তৈরি হচ্ছে…' : 'পোডিয়াম কার্ড ডাউনলোড / শেয়ার (PNG)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLeaveOrReset()}
                    className="btn-secondary h-11 px-5 text-xs sm:text-sm"
                  >
                    নতুন স্কোয়াড ম্যাচ খেলুন
                  </button>
                </div>
              </section>

              {/* Complete Leaderboard */}
              <section className="surface-card rounded-3xl p-4 sm:p-5 space-y-2.5">
                <h4 className="text-sm font-extrabold text-ink">সকল অংশগ্রহণকারীর ফলাফল</h4>
                <div className="divide-y divide-line rounded-2xl border border-line bg-canvas/55 overflow-hidden">
                  {players.map((p, idx) => (
                    <div
                      key={p.uid}
                      className="flex items-center justify-between gap-3 px-4 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 text-sm font-black text-emerald-deep tabular-nums">
                          #{toBanglaDigits(idx + 1)}
                        </span>
                        <FramedAvatar
                          uid={p.uid}
                          displayName={p.displayName}
                          avatarUrl={p.avatarUrl}
                          frameId={p.equippedFrame}
                          sizeClass="h-9 w-9"
                          textClass="text-xs"
                          showFrameBadge={false}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-ink truncate">
                              {p.displayName}
                            </span>
                            <TitleBadge titleId={p.equippedTitle} compact />
                          </div>
                          <p className="text-[11px] text-ink-muted tabular-nums">
                            সঠিক {toBanglaDigits(p.correctCount)}/{toBanglaDigits(room.questionCount)}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-black text-brass tabular-nums shrink-0">
                        {toBanglaDigits(p.score)} পয়েন্ট
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>

      {/* Podium PNG Preview Sub-Modal */}
      {podiumPreview && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="পোডিয়াম কার্ড প্রিভিউ"
        >
          <div className="flex max-h-[92dvh] min-h-0 w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <span className="text-sm font-extrabold text-ink min-w-0 truncate">
                স্কোয়াড পোডিয়াম কার্ড প্রিভিউ
              </span>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    downloadSquadPodiumCardBlob(podiumPreview.blob, podiumPreview.filename);
                    onToast('পোডিয়াম কার্ড ডাউনলোড হয়েছে!');
                  }}
                  className="btn-primary h-9 px-3.5 text-xs shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  ডাউনলোড
                </button>
                <button
                  type="button"
                  onClick={() => void handleSharePodiumImage()}
                  className="btn-brass h-9 px-3.5 text-xs shrink-0"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  শেয়ার
                </button>
                <button
                  type="button"
                  onClick={() => setPodiumPreview(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line text-ink hover:bg-surface-subtle cursor-pointer"
                  aria-label="বন্ধ"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#eceae2] dark:bg-[#0d1613] p-3 sm:p-5 flex items-center justify-center">
              <img
                src={podiumPreview.url}
                alt="স্কোয়াড পোডিয়াম কার্ড"
                className="max-h-[calc(100dvh-180px)] w-auto max-w-full sm:max-w-[540px] rounded-xl border border-line shadow-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
};
