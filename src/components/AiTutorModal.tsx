import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookmarkPlus,
  Bot,
  Calculator,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Globe,
  History,
  Image as ImageIcon,
  ImagePlus,
  Lightbulb,
  Loader2,
  LogIn,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Question } from '../types';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  compressTutorImage,
  fetchTutorQuota,
  loadTutorThreads,
  saveReplyToStudyNotes,
  saveTutorThreads,
  streamTutorChat,
  type TutorImageAttachment,
  type TutorMessage,
  type TutorMode,
  type TutorQuota,
  type TutorThread,
} from '../lib/aiTutorApi';

export interface AiTutorSeedRequest {
  nonce: number;
  question?: Question | null;
  prompt?: string;
  mode?: TutorMode;
  autoSend?: boolean;
}

export interface AiTutorModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  onRequireLogin: () => void;
  seedRequest?: AiTutorSeedRequest | null;
  onToast: (msg: string) => void;
}

const MODE_OPTIONS: Array<{
  id: TutorMode;
  label: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'tutor', label: 'সব বিষয়', hint: 'BCS পূর্ণাঙ্গ ব্যাখ্যা ও প্রস্তুতি', Icon: Bot },
  { id: 'math', label: 'গণিত ও শর্টকাট', hint: 'ধাপে ধাপে + পরীক্ষার শর্টকাট', Icon: Calculator },
  { id: 'mnemonic', label: 'মনে রাখার টেকনিক', hint: 'ছন্দ, তালিকা ও কনফিউশন ক্লিয়ার', Icon: Lightbulb },
  { id: 'current', label: 'সাম্প্রতিক GK', hint: 'লাইভ সার্চসহ সাম্প্রতিক তথ্য', Icon: Globe },
];

const STARTER_PROMPTS: Array<{ label: string; mode: TutorMode; text: string }> = [
  {
    label: 'সংবিধান মনে রাখার ছন্দ',
    mode: 'mnemonic',
    text: 'বাংলাদেশের সংবিধানের ১১টি ভাগ ও গুরুত্বপূর্ণ অনুচ্ছেদগুলো মনে রাখার সহজ ছন্দ ও টেকনিক দাও।',
  },
  {
    label: 'শতকরা ও লাভ-ক্ষতি শর্টকাট',
    mode: 'math',
    text: 'BCS প্রিলির জন্য শতকরা ও লাভ-ক্ষতির সবচেয়ে গুরুত্বপূর্ণ ৩টি অঙ্কের নিয়ম ও শর্টকাট সূত্র উদাহরণসহ দেখাও।',
  },
  {
    label: 'English Preposition ও Tense',
    mode: 'tutor',
    text: 'BCS পরীক্ষায় বারবার আসা ৫টি কনফিউজিং Appropriate Preposition এবং Tense-এর সূক্ষ্ম পার্থক্য উদাহরণসহ বোঝাও।',
  },
  {
    label: 'সাম্প্রতিক বাংলাদেশ ও বিশ্ব',
    mode: 'current',
    text: 'সাম্প্রতিক বাংলাদেশ অর্থনীতি, জাতীয় অর্জন ও আন্তর্জাতিক শীর্ষ সম্মেলন থেকে BCS প্রিলির জন্য গুরুত্বপূর্ণ তথ্যগুলো সংক্ষেপে বলো।',
  },
];

const QUESTION_FOLLOWUP_CHIPS = [
  'উত্তরটি সহজ করে বিস্তারিত ব্যাখ্যা করো',
  'বাকি অপশনগুলো কেন ভুল তা বুঝিয়ে দাও',
  'এটি মনে রাখার সহজ শর্টকাট বা ছন্দ দাও',
  'একই টপিকে অনুরূপ ২টি MCQ অনুশীলন দাও',
];

// Shows 1/x as a stacked fraction, like in a textbook.
const FRACTION =
  /(?<![\p{L}\p{N}\/.])((?:[0-9০-৯]+[a-z]?|[a-z])[²³]?|\([^()\/]+\))[ \t]*\/[ \t]*((?:[0-9০-৯]+[a-z]?|[a-z])[²³]?|\([^()\/]+\))(?![\p{L}\p{N}\/])/gu;

function renderFractions(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(FRACTION)) {
    out.push(text.slice(last, m.index));
    out.push(
      <span key={m.index} className="inline-flex flex-col items-center align-middle mx-0.5 leading-tight">
        <span className="px-1">{m[1]}</span>
        <span className="px-1 border-t border-current self-stretch text-center">{m[2]}</span>
      </span>,
    );
    last = (m.index ?? 0) + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

function renderInlineBoldAndCode(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-emerald-tint/70 px-1 py-0.5 font-mono text-[12px] text-emerald-deep dark:bg-emerald-brand/15 dark:text-emerald-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{renderFractions(part)}</React.Fragment>;
  });
}

function FormattedTutorMessage({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-ink">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
          const cleanHeading = line.replace(/^#{1,3}\s+/, '');
          return (
            <p key={idx} className="pt-1 text-[14px] font-bold text-emerald-deep dark:text-emerald-300">
              {renderInlineBoldAndCode(cleanHeading)}
            </p>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          const content = line.replace(/^[-*•]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-brand" />
              <div className="min-w-0 flex-1">{renderInlineBoldAndCode(content)}</div>
            </div>
          );
        }
        const numberedMatch = /^(\d+|[০-৯]+)[.)]\s+(.+)$/.exec(line);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="shrink-0 font-bold text-emerald-brand tabular-nums">
                {numberedMatch[1]}.
              </span>
              <div className="min-w-0 flex-1">{renderInlineBoldAndCode(numberedMatch[2])}</div>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBoldAndCode(line)}</p>;
      })}
    </div>
  );
}

function makeThreadId(): string {
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export const AiTutorModal: React.FC<AiTutorModalProps> = ({
  open,
  onClose,
  user,
  onRequireLogin,
  seedRequest,
  onToast,
}) => {
  const [threads, setThreads] = useState<TutorThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>('');
  const [mode, setMode] = useState<TutorMode>('tutor');
  const [draftInput, setDraftInput] = useState('');
  const [pinnedQuestion, setPinnedQuestion] = useState<Question | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [quota, setQuota] = useState<TutorQuota | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<TutorImageAttachment | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [sessionImagePreviews, setSessionImagePreviews] = useState<Record<string, string>>({});

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledSeedNonceRef = useRef<number>(0);

  // Hydrate persisted chat threads when modal opens or user changes
  useEffect(() => {
    if (!open) return;
    const loaded = loadTutorThreads(user?.uid);
    setThreads(loaded);
    if (loaded.length > 0 && !seedRequest) {
      setActiveThreadId(loaded[0].id);
      setMode(loaded[0].mode || 'tutor');
      setPinnedQuestion(loaded[0].questionContext || null);
    } else if (!seedRequest) {
      setActiveThreadId('');
      setPinnedQuestion(null);
    }
  }, [open, user?.uid, seedRequest]);

  // Fetch quota snapshot on open if signed in
  useEffect(() => {
    if (!open || !user) {
      setQuota(null);
      return;
    }
    let cancelled = false;
    void fetchTutorQuota()
      .then((q) => {
        if (!cancelled && q) setQuota(q);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  // Body scroll lock & Escape handler
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (historyOpen) {
          setHistoryOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, historyOpen]);

  // Cleanup active stream if closed
  useEffect(() => {
    if (!open && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setStreaming(false);
    }
  }, [open]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || null,
    [threads, activeThreadId],
  );

  const threadsRef = useRef(threads);
  threadsRef.current = threads;

  const persistThreads = useCallback(
    (updater: (prev: TutorThread[]) => TutorThread[]) => {
      setThreads((prev) => {
        const next = updater(prev);
        saveTutorThreads(user?.uid, next);
        return next;
      });
    },
    [user?.uid],
  );

  const scrollRafRef = useRef<number | null>(null);
  const scheduleScrollToBottom = useCallback(() => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
  }, []);

  const handlePickImageFile = useCallback(
    async (file: File | Blob | null) => {
      if (!file) return;
      if (file instanceof File && file.type && !file.type.startsWith('image/')) {
        onToast('অনুগ্রহ করে শুধু ছবি (JPG, PNG বা WebP) নির্বাচন করুন।');
        return;
      }
      setImageBusy(true);
      try {
        const compressed = await compressTutorImage(file);
        setPendingImage(compressed);
        window.setTimeout(() => inputRef.current?.focus(), 40);
      } catch (err) {
        onToast(
          err instanceof Error && err.message
            ? err.message
            : 'ছবিটি প্রসেস করা যায়নি। অন্য ছবি দিয়ে চেষ্টা করুন।',
        );
      } finally {
        setImageBusy(false);
      }
    },
    [onToast],
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      override?: {
        mode?: TutorMode;
        question?: Question | null;
        newThread?: boolean;
        image?: TutorImageAttachment | null;
      },
    ) => {
      const activeImage = override?.image !== undefined ? override.image : pendingImage;
      const typed = rawText.trim();
      if ((!typed && !activeImage) || streaming || imageBusy) return;

      if (!user) {
        onToast('AI টিউটর চ্যাট ব্যবহার করতে অনুগ্রহ করে লগইন করুন।');
        return;
      }

      const text =
        typed || 'ছবিতে থাকা প্রশ্ন বা অঙ্কটি বাংলায় ধাপে ধাপে সমাধান ও ব্যাখ্যা করো।';
      const targetMode = override?.mode || mode;
      const contextQ = override?.question !== undefined ? override.question : pinnedQuestion;
      const isStartingFresh = Boolean(override?.newThread) || !activeThread;

      const userMsgId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const userMsg: TutorMessage = {
        id: userMsgId,
        role: 'user',
        text,
        createdAt: Date.now(),
        mode: targetMode,
        hasImage: Boolean(activeImage),
      };
      if (activeImage?.previewUrl) {
        const preview = activeImage.previewUrl;
        setSessionImagePreviews((prev) => ({ ...prev, [userMsgId]: preview }));
      }
      const assistantId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const placeholderAssistant: TutorMessage = {
        id: assistantId,
        role: 'assistant',
        text: '',
        createdAt: Date.now(),
        mode: targetMode,
      };

      const threadId = isStartingFresh ? makeThreadId() : activeThread!.id;
      const priorHistory = isStartingFresh
        ? []
        : activeThread!.messages
            .filter((m) => !m.isError && m.text.trim())
            .slice(-10)
            .map((m) => ({ role: m.role, text: m.text }));

      const shortTitle = contextQ
        ? contextQ.q.slice(0, 42)
        : typed
          ? typed.slice(0, 42)
          : 'ছবি থেকে প্রশ্ন সমাধান';

      persistThreads((prev) => {
        if (isStartingFresh) {
          const created: TutorThread = {
            id: threadId,
            title: shortTitle,
            mode: targetMode,
            questionContext: contextQ || null,
            messages: [userMsg, placeholderAssistant],
            updatedAt: Date.now(),
          };
          return [created, ...prev];
        }
        return prev
          .map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  mode: targetMode,
                  questionContext: contextQ || t.questionContext || null,
                  messages: [...t.messages, userMsg, placeholderAssistant],
                  updatedAt: Date.now(),
                }
              : t,
          )
          .sort((a, b) => b.updatedAt - a.updatedAt);
      });

      setActiveThreadId(threadId);
      setDraftInput('');
      if (override?.image === undefined) {
        setPendingImage(null);
      }
      setStreaming(true);
      scheduleScrollToBottom();

      const controller = new AbortController();
      abortRef.current = controller;

      let accumulated = '';
      try {
        await streamTutorChat({
          message: text,
          mode: targetMode,
          history: priorHistory,
          questionContext: contextQ,
          image: activeImage
            ? { mimeType: activeImage.mimeType, data: activeImage.data }
            : undefined,
          signal: controller.signal,
          onDelta: (chunk) => {
            accumulated += chunk;
            setThreads((prev) =>
              prev.map((t) =>
                t.id === threadId
                  ? {
                      ...t,
                      messages: t.messages.map((m) =>
                        m.id === assistantId ? { ...m, text: accumulated } : m,
                      ),
                    }
                  : t,
              ),
            );
            scheduleScrollToBottom();
          },
          onSources: (sources) => {
            setThreads((prev) =>
              prev.map((t) =>
                t.id === threadId
                  ? {
                      ...t,
                      messages: t.messages.map((m) =>
                        m.id === assistantId ? { ...m, sources } : m,
                      ),
                    }
                  : t,
              ),
            );
          },
          onDone: (nextQuota) => {
            if (nextQuota) setQuota(nextQuota);
            saveTutorThreads(user?.uid, threadsRef.current);
          },
        });
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError');
        if (!isAbort) {
          const errMsg =
            err instanceof Error && err.message
              ? err.message
              : 'AI উত্তর আনতে সমস্যা হয়েছে।';
          persistThreads((prev) =>
            prev.map((t) =>
              t.id === threadId
                ? {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === assistantId
                        ? {
                            ...m,
                            text: accumulated ? `${accumulated}\n\n(${errMsg})` : errMsg,
                            isError: !accumulated,
                          }
                        : m,
                    ),
                  }
                : t,
            ),
          );
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setStreaming(false);
        saveTutorThreads(user?.uid, threadsRef.current);
      }
    },
    [
      streaming,
      imageBusy,
      pendingImage,
      user,
      mode,
      pinnedQuestion,
      activeThread,
      persistThreads,
      scheduleScrollToBottom,
      onToast,
    ],
  );

  const handleRetryMessage = useCallback(
    (errorMsgId: string) => {
      if (!activeThread || streaming) return;
      const msgs = activeThread.messages;
      const errIdx = msgs.findIndex((m) => m.id === errorMsgId);
      if (errIdx <= 0) return;
      const userMsg = msgs[errIdx - 1];
      if (userMsg && userMsg.role === 'user' && userMsg.text) {
        persistThreads((prev) =>
          prev.map((t) =>
            t.id === activeThread.id
              ? { ...t, messages: t.messages.filter((m) => m.id !== errorMsgId) }
              : t,
          ),
        );
        void sendMessage(userMsg.text, {
          mode: userMsg.mode || activeThread.mode,
          question: activeThread.questionContext,
        });
      }
    },
    [activeThread, streaming, persistThreads, sendMessage],
  );

  // Handle seedRequest when triggered from "AI দিয়ে বুঝুন" on a question card
  useEffect(() => {
    if (!open || !seedRequest) return;
    if (seedRequest.nonce === lastHandledSeedNonceRef.current) return;
    lastHandledSeedNonceRef.current = seedRequest.nonce;

    const nextMode = seedRequest.mode || 'tutor';
    setMode(nextMode);
    setPinnedQuestion(seedRequest.question || null);
    setActiveThreadId('');
    setHistoryOpen(false);

    if (seedRequest.autoSend && seedRequest.prompt && user) {
      const timer = window.setTimeout(() => {
        void sendMessage(seedRequest.prompt!, {
          mode: nextMode,
          question: seedRequest.question || null,
          newThread: true,
        });
      }, 60);
      return () => window.clearTimeout(timer);
    } else if (seedRequest.prompt) {
      setDraftInput(seedRequest.prompt);
    }
  }, [open, seedRequest, user, sendMessage]);

  if (!open) return null;

  const handleStartNewChat = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setStreaming(false);
    }
    setActiveThreadId('');
    setPinnedQuestion(null);
    setDraftInput('');
    setPendingImage(null);
    setHistoryOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 30);
  };

  const handleStopStream = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      onToast('কপি করা যায়নি।');
    }
  };

  const handleSaveNote = (msg: TutorMessage) => {
    const title = pinnedQuestion
      ? pinnedQuestion.q.slice(0, 55)
      : activeThread?.title || 'AI টিউটর নোট';
    const subject = pinnedQuestion?.cat || 'সাধারণ';
    saveReplyToStudyNotes({ title, subject, body: msg.text });
    onToast('বুকলেট ও নোট মেকারে সংরক্ষিত হয়েছে!');
  };

  const handleDeleteThread = (id: string) => {
    persistThreads((prev) => prev.filter((t) => t.id !== id));
    if (activeThreadId === id) {
      setActiveThreadId('');
      setPinnedQuestion(null);
    }
  };

  const currentMessages = activeThread?.messages || [];

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="প্রজ্ঞাচর্চা AI টিউটর"
    >
      <div className="relative flex h-[100dvh] sm:h-[90dvh] w-full max-w-4xl flex-col overflow-hidden sm:rounded-3xl border border-line bg-surface shadow-2xl">
        {/* Header */}
        <header className="hero-surface shrink-0 px-4 py-3 sm:px-5 sm:py-3.5 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/14 ring-1 ring-white/20">
                <Sparkles className="h-4.5 w-4.5 text-[#f0d07a]" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-[15px] sm:text-base font-bold leading-tight">
                  প্রজ্ঞাচর্চা AI টিউটর
                </h2>
                <p className="truncate text-[11px] text-white/80 tabular-nums">
                  {quota
                    ? `আজ বাকি ${toBanglaDigits(quota.remaining)} / ${toBanglaDigits(quota.limit)}টি বার্তা`
                    : 'BCS প্রিলি ও লিখিত সহকারী'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleStartNewChat}
                title="নতুন চ্যাট"
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-white/14 px-2.5 text-xs font-bold text-white hover:bg-white/22 cursor-pointer whitespace-nowrap"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">নতুন</span>
              </button>

              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                title="পূর্ববর্তী চ্যাট"
                className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-bold cursor-pointer whitespace-nowrap ${
                  historyOpen
                    ? 'bg-[#f0d07a] text-[#14251d]'
                    : 'bg-white/14 text-white hover:bg-white/22'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span className="tabular-nums">{toBanglaDigits(threads.length)}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="বন্ধ করুন"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/14 text-white hover:bg-white/24 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* Mode Selector Tabs */}
          <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {MODE_OPTIONS.map(({ id, label, Icon }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11.5px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#f0d07a] text-[#14251d] shadow-xs'
                      : 'bg-white/12 text-white/88 hover:bg-white/20'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Thread History Drawer (Optional Overlay inside Modal) */}
        {historyOpen && (
          <div className="shrink-0 max-h-60 overflow-y-auto border-b border-line bg-canvas/85 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-ink">সংরক্ষিত চ্যাটসমূহ ({toBanglaDigits(threads.length)})</p>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-xs font-semibold text-emerald-brand hover:underline cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
            {threads.length === 0 ? (
              <p className="text-xs text-ink-soft py-2">এখনো কোনো চ্যাট সংরক্ষিত হয়নি।</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {threads.map((t) => (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                      t.id === activeThreadId
                        ? 'border-emerald-brand bg-emerald-tint/50'
                        : 'border-line bg-surface'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveThreadId(t.id);
                        setMode(t.mode || 'tutor');
                        setPinnedQuestion(t.questionContext || null);
                        setHistoryOpen(false);
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="truncate text-xs font-bold text-ink">{t.title}</p>
                      <p className="text-[10.5px] text-ink-soft tabular-nums">
                        {toBanglaDigits(t.messages.length)} বার্তা
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(t.id)}
                      aria-label="মুছুন"
                      className="rounded-lg p-1 text-ink-soft hover:bg-bad-bg hover:text-bad cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pinned Question Context Card (when opened from a specific MCQ) */}
        {pinnedQuestion && (
          <div className="shrink-0 border-b border-brass-line bg-brass-tint/45 px-4 py-2.5 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-brass">
                আলোচ্য প্রশ্ন · {pinnedQuestion.cat}
              </p>
              <p className="line-clamp-2 text-xs font-semibold text-ink mt-0.5">
                {pinnedQuestion.q}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPinnedQuestion(null)}
              title="প্রসঙ্গ সরান"
              className="rounded-lg p-1 text-ink-soft hover:bg-surface cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Messages Body */}
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 space-y-4 bg-canvas/35"
        >
          {!user ? (
            <div className="mx-auto my-8 max-w-md rounded-2xl border border-line bg-surface p-6 text-center space-y-3 shadow-xs">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-tint text-emerald-brand">
                <Bot className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-ink">
                প্রজ্ঞাচর্চা AI টিউটর চালু করতে লগইন করুন
              </h3>
              <p className="text-xs text-ink-soft leading-relaxed">
                আপনার অ্যাকাউন্ট দিয়ে সাইন ইন করলে যেকোনো BCS প্রশ্ন, গণিত সমাধান, শর্টকাট ও চ্যাট ইতিহাস সংরক্ষিত থাকবে।
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireLogin();
                }}
                className="btn-primary inline-flex h-10 items-center gap-2 px-5 text-xs font-bold cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                লগইন / সাইন ইন করুন
              </button>
            </div>
          ) : currentMessages.length === 0 ? (
            <div className="mx-auto max-w-2xl space-y-5 py-3">
              <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-2 shadow-xs">
                <p className="text-xs font-bold text-emerald-brand">
                  {MODE_OPTIONS.find((m) => m.id === mode)?.hint}
                </p>
                <h3 className="text-base font-bold text-ink">
                  আজ কোন বিষয় বা প্রশ্ন নিয়ে আলোচনা করবেন?
                </h3>
                <p className="text-xs text-ink-soft leading-relaxed">
                  বাংলা, ইংরেজি, গণিত, সংবিধান, বিজ্ঞান বা যেকোনো BCS MCQ লিখে বা বই/খাতার অঙ্কের{' '}
                  <strong className="font-bold text-ink">ছবি তুলে/আপলোড করে</strong> পাঠান — সাথে সাথে ধাপে ধাপে সমাধান ও শর্টকাট পেয়ে যাবেন।
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brass-line bg-brass-tint/65 px-3 py-1.5 text-xs font-bold text-brass hover:bg-brass-tint transition-colors cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    ছবি থেকে অঙ্ক / প্রশ্ন সমাধান
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-1.5 text-xs font-bold text-ink-muted hover:border-emerald-brand hover:text-emerald-brand transition-colors cursor-pointer sm:hidden"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    ক্যামেরায় ছবি তুলুন
                  </button>
                </div>
              </div>

              {pinnedQuestion ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-ink-muted">এক ক্লিকে জিজ্ঞাসা করুন</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {QUESTION_FOLLOWUP_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => void sendMessage(chip)}
                        className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left text-xs font-semibold text-ink hover:border-emerald-brand hover:bg-emerald-tint/35 transition-colors cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-ink-muted">জনপ্রিয় প্রশ্ন দিয়ে শুরু করুন</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {STARTER_PROMPTS.map((sp) => (
                      <button
                        key={sp.label}
                        type="button"
                        onClick={() => {
                          setMode(sp.mode);
                          void sendMessage(sp.text, { mode: sp.mode, newThread: true });
                        }}
                        className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left transition-colors hover:border-emerald-brand hover:bg-emerald-tint/35 cursor-pointer"
                      >
                        <p className="text-xs font-bold text-emerald-brand">{sp.label}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11.5px] text-ink-soft">{sp.text}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              {currentMessages.map((msg) => {
                const isUser = msg.role === 'user';
                const isWaitingPlaceholder = !isUser && !msg.text && streaming;
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[92%] sm:max-w-[84%] rounded-2xl px-4 py-3 ${
                        isUser
                          ? 'bg-emerald-deep text-white shadow-xs'
                          : msg.isError
                            ? 'border border-bad-line bg-bad-bg text-bad'
                            : 'border border-line bg-surface shadow-xs'
                      }`}
                    >
                      {isUser ? (
                        <div className="space-y-2">
                          {sessionImagePreviews[msg.id] ? (
                            <img
                              src={sessionImagePreviews[msg.id]}
                              alt="প্রেরিত প্রশ্নের ছবি"
                              className="max-h-48 w-auto max-w-full rounded-xl border border-white/20 object-contain bg-white"
                            />
                          ) : msg.hasImage ? (
                            <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white/95">
                              <ImageIcon className="h-3.5 w-3.5" />
                              ছবি সংযুক্ত ছিল
                            </div>
                          ) : null}
                          <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">
                            {msg.text}
                          </p>
                        </div>
                      ) : isWaitingPlaceholder ? (
                        <div className="flex items-center gap-2 py-0.5 text-xs font-semibold text-emerald-deep dark:text-emerald-200">
                          <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-brand opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-brand" />
                          </span>
                          <span>AI টিউটর লিখছেন…</span>
                        </div>
                      ) : (
                        <>
                          <FormattedTutorMessage text={msg.text} />

                          {msg.sources && msg.sources.length > 0 && (
                            <div className="mt-3 pt-2 border-t border-line/60 space-y-1">
                              <p className="text-[10.5px] font-bold text-ink-soft">তথ্যসূত্র:</p>
                              <div className="flex flex-wrap gap-2">
                                {msg.sources.map((src) => (
                                  <a
                                    key={src.url}
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-brand hover:underline"
                                  >
                                    <ExternalLink className="h-3 w-3 shrink-0" />
                                    <span className="truncate max-w-[200px]">{src.title}</span>
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                          {!msg.isError && msg.text && (
                            <div className="mt-2.5 pt-2 border-t border-line/50 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-ink-soft">
                              <button
                                type="button"
                                onClick={() => void handleCopy(msg.id, msg.text)}
                                className="inline-flex items-center gap-1 hover:text-emerald-brand cursor-pointer"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-ok" />
                                    <span>কপি হয়েছে</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>কপি</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSaveNote(msg)}
                                className="inline-flex items-center gap-1 hover:text-brass cursor-pointer"
                              >
                                <BookmarkPlus className="h-3.5 w-3.5" />
                                <span>নোট মেকারে সেভ</span>
                              </button>
                            </div>
                          )}

                          {msg.isError && (
                            <div className="mt-2.5 pt-2 border-t border-bad-line/40 flex items-center gap-2 text-[11px] font-bold text-bad">
                              <button
                                type="button"
                                onClick={() => handleRetryMessage(msg.id)}
                                disabled={streaming}
                                className="inline-flex items-center gap-1.5 hover:underline cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                <span>পুনরায় চেষ্টা করুন</span>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Follow-up quick chips when pinnedQuestion is active and chat already started */}
              {pinnedQuestion && !streaming && currentMessages.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {QUESTION_FOLLOWUP_CHIPS.slice(1).map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void sendMessage(chip)}
                      className="rounded-xl border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-ink-muted hover:border-emerald-brand hover:text-emerald-brand cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input Composer */}
        {user && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(draftInput);
            }}
            className="shrink-0 border-t border-line bg-surface p-3 sm:px-5 sm:py-3.5"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                e.target.value = '';
                void handlePickImageFile(file);
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                e.target.value = '';
                void handlePickImageFile(file);
              }}
            />

            {(pendingImage || imageBusy) && (
              <div className="mb-2.5 flex items-center justify-between gap-2.5 rounded-2xl border border-emerald-brand/30 bg-emerald-tint/35 px-3 py-2">
                {imageBusy ? (
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-deep dark:text-emerald-200">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    ছবি প্রস্তুত করা হচ্ছে…
                  </div>
                ) : pendingImage ? (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      {pendingImage.previewUrl ? (
                        <img
                          src={pendingImage.previewUrl}
                          alt="প্রিভিউ"
                          className="h-12 w-12 shrink-0 rounded-xl border border-line object-cover bg-white"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface text-emerald-brand">
                          <ImageIcon className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">
                          ছবি যুক্ত হয়েছে (ফটো সলভার প্রস্তুত)
                        </p>
                        <p className="truncate text-[11px] text-ink-soft">
                          সরাসরি পাঠান অথবা ছবিটি নিয়ে প্রশ্ন লিখুন
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingImage(null)}
                      aria-label="ছবি সরান"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-surface hover:text-bad cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </>
                ) : null}
              </div>
            )}

            <div className="flex items-end gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={streaming || imageBusy}
                title="অঙ্ক বা প্রশ্নের ছবি আপলোড করুন"
                aria-label="ছবি আপলোড করুন"
                className="flex h-11 w-10 sm:w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-canvas/70 text-ink-muted hover:border-emerald-brand hover:text-emerald-brand disabled:opacity-40 cursor-pointer"
              >
                <ImagePlus className="h-4.5 w-4.5" />
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={streaming || imageBusy}
                title="ক্যামেরায় ছবি তুলুন"
                aria-label="ক্যামেরায় ছবি তুলুন"
                className="flex sm:hidden h-11 w-10 shrink-0 items-center justify-center rounded-2xl border border-line bg-canvas/70 text-ink-muted hover:border-emerald-brand hover:text-emerald-brand disabled:opacity-40 cursor-pointer"
              >
                <Camera className="h-4.5 w-4.5" />
              </button>

              <textarea
                ref={inputRef}
                value={draftInput}
                onChange={(e) => setDraftInput(e.target.value)}
                onPaste={(e) => {
                  const items = e.clipboardData?.items;
                  if (!items) return;
                  for (let i = 0; i < items.length; i++) {
                    if (items[i].type.startsWith('image/')) {
                      const file = items[i].getAsFile();
                      if (file) {
                        e.preventDefault();
                        void handlePickImageFile(file);
                        break;
                      }
                    }
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(draftInput);
                  }
                }}
                rows={2}
                maxLength={2000}
                placeholder={
                  pendingImage
                    ? 'ছবিটি সম্পর্কে কোনো নির্দেশনা থাকলে লিখুন (ঐচ্ছিক)…'
                    : 'প্রশ্ন লিখুন, স্ক্রিনশট পেস্ট করুন বা ছবি আপলোড করুন…'
                }
                className="min-h-[44px] max-h-32 flex-1 resize-none rounded-2xl border border-line bg-canvas/60 px-3.5 py-2.5 text-[13.5px] text-ink placeholder:text-ink-soft focus:border-emerald-brand focus:outline-none"
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={handleStopStream}
                  title="থামান"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-bad text-white hover:brightness-110 cursor-pointer"
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={(!draftInput.trim() && !pendingImage) || imageBusy}
                  title="পাঠান"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-deep text-white shadow-sm hover:brightness-110 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-4.5 w-4.5" />
                </button>
              )}
            </div>
            <p className="mt-1.5 text-[10.5px] text-ink-soft flex items-center justify-between gap-2">
              <span>Enter চাপলে মেসেজ যাবে · ছবি আপলোড/পেস্ট করলে AI সমাধান করবে</span>
              {pinnedQuestion && (
                <span className="truncate text-brass font-semibold">
                  প্রশ্ন সংযুক্ত আছে
                </span>
              )}
            </p>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
};
